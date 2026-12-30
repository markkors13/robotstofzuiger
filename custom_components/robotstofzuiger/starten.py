"""Kamers schoonmaken: verdieping wisselen en daarna starten, vanuit Home Assistant.

Het paneel geeft één opdracht. De wissel van verdieping en de start lopen hier
op de achtergrond door, ook als de app intussen sluit of de telefoon vergrendelt.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
import logging
import time
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import ATTR_ENTITY_ID, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import (
    Context,
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
)
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.entity_component import async_update_entity
from homeassistant.helpers.event import async_track_state_change_event

from .const import SIGNAAL_START

_LOGGER = logging.getLogger(__name__)

FASE_WISSELT = "wisselt"
FASE_START = "start"
FASE_GESTART = "gestart"
FASE_FOUT = "fout"

# De Roborock-integratie ververst uit zichzelf elke 30 s; ruim één ronde wachten.
WISSEL_MAX_S = 45
# Tussendoor zelf om de stand vragen (Roborock staat dat eens per 10 s toe).
NAVRAAG_S = 10
# Zo lang blijft "de robot begint" staan als hij nog niet rijdt.
GESTART_TOON_S = 60
FOUT_TOON_S = 3600


class StartFout(HomeAssistantError):
    """Starten kan niet; de tekst is voor de gebruiker."""


class Kamerstart:
    """Voert één kamerstart tegelijk uit en meldt de voortgang."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self._hass = hass
        self._entry = entry
        self._taak: asyncio.Task[None] | None = None
        self.stand: dict[str, Any] | None = None

    @property
    def bezig(self) -> bool:
        return self.stand is not None and self.stand["fase"] in (FASE_WISSELT, FASE_START)

    @callback
    def _meld(self, stand: dict[str, Any] | None) -> None:
        self.stand = stand
        async_dispatcher_send(self._hass, SIGNAAL_START, stand)

    @callback
    def start(
        self,
        vacuum: str,
        kaart_entiteit: str | None,
        verdieping: str,
        kamers: list[int],
        herhalen: int,
        context: Context | None = None,
    ) -> None:
        """Begin op de achtergrond; weigert meteen als het niet kan."""
        if self.bezig:
            raise StartFout("De vorige start loopt nog")
        robot = self._hass.states.get(vacuum)
        if robot is None or robot.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            raise StartFout("De robot is niet bereikbaar")
        if robot.state == "cleaning":
            raise StartFout("De robot is al aan het schoonmaken")
        optie = self._wissel_optie(kaart_entiteit, verdieping)
        # Een oude melding (gestart of fout) staat nog te wachten.
        self._stop_taak()
        opdracht = {"kaart": verdieping, "kamers": kamers, "herhalen": herhalen}
        self._meld({"fase": FASE_WISSELT if optie else FASE_START, **opdracht})
        self._taak = self._entry.async_create_background_task(
            self._hass,
            self._voer_uit(vacuum, kaart_entiteit, optie, opdracht, context),
            "robotstofzuiger kamers starten",
        )

    @callback
    def annuleer(self) -> bool:
        """Breek af zolang de robot nog geen startopdracht heeft."""
        if self.stand is None or self.stand["fase"] != FASE_WISSELT:
            return False
        self._stop_taak()
        self._meld(None)
        return True

    @callback
    def _stop_taak(self) -> None:
        if self._taak is not None:
            self._taak.cancel()
            self._taak = None

    def _wissel_optie(self, kaart_entiteit: str | None, verdieping: str) -> str | None:
        """De te kiezen optie, of None als de verdieping al goed staat."""
        if kaart_entiteit is None:
            return None
        stand = self._hass.states.get(kaart_entiteit)
        if _is_verdieping(stand, verdieping):
            return None
        for optie in (stand.attributes.get("options") if stand else None) or []:
            if optie.strip() == verdieping.strip():
                return optie
        raise StartFout(f"De robot kent de verdieping {verdieping.strip()} niet")

    async def _voer_uit(
        self,
        vacuum: str,
        kaart_entiteit: str | None,
        optie: str | None,
        opdracht: dict[str, Any],
        context: Context | None,
    ) -> None:
        try:
            if optie is not None and kaart_entiteit is not None:
                await self._wissel(kaart_entiteit, optie, context)
                self._meld({"fase": FASE_START, **opdracht})
            await self._hass.services.async_call(
                "vacuum",
                "send_command",
                {
                    ATTR_ENTITY_ID: vacuum,
                    "command": "app_segment_clean",
                    "params": [{"segments": opdracht["kamers"], "repeat": opdracht["herhalen"]}],
                },
                blocking=True,
                context=context,
            )
        except Exception as err:  # noqa: BLE001 - het paneel moet elke fout tonen
            tekst = str(err) or type(err).__name__
            _LOGGER.warning("Kamers starten op %s mislukt: %s", opdracht["kaart"].strip(), tekst)
            self._meld({"fase": FASE_FOUT, "tekst": tekst, **opdracht})
            toon = FOUT_TOON_S
        else:
            self._meld({"fase": FASE_GESTART, **opdracht})
            toon = GESTART_TOON_S
        # De melding vervalt zodra de robot rijdt.
        await self._wacht_op(vacuum, lambda s: s is not None and s.state == "cleaning", toon)
        self._meld(None)

    async def _wissel(self, kaart_entiteit: str, optie: str, context: Context | None) -> None:
        """Laad de verdieping en wacht op bevestiging: kamernummers gelden per kaart."""
        fout: HomeAssistantError | None = None
        try:
            await self._hass.services.async_call(
                "select",
                "select_option",
                {ATTR_ENTITY_ID: kaart_entiteit, "option": optie},
                blocking=True,
                context=context,
            )
        except HomeAssistantError as err:
            # Roborock meldt ook een fout als alleen het verversen erna mislukt.
            fout = err
        if not await self._wacht_op(
            kaart_entiteit, lambda s: _is_verdieping(s, optie), WISSEL_MAX_S, navragen=True
        ):
            raise StartFout(
                f"De robot wisselde niet naar {optie.strip()}" + (f" ({fout})" if fout else "")
            )

    async def _wacht_op(
        self,
        entity_id: str,
        klaar: Callable[[State | None], bool],
        max_s: float,
        navragen: bool = False,
    ) -> bool:
        """Wacht tot de entiteit voldoet; False als dat te lang duurt."""
        gewijzigd = asyncio.Event()

        @callback
        def _gewijzigd(_event: Event[EventStateChangedData]) -> None:
            gewijzigd.set()

        stop = async_track_state_change_event(self._hass, entity_id, _gewijzigd)
        try:
            eind = time.monotonic() + max_s
            navraag = 0.0
            while not klaar(self._hass.states.get(entity_id)):
                nu = time.monotonic()
                if nu >= eind:
                    return False
                if navragen and nu >= navraag:
                    navraag = nu + NAVRAAG_S
                    try:
                        async with asyncio.timeout(eind - nu):
                            await async_update_entity(self._hass, entity_id)
                    except TimeoutError:
                        pass
                    continue
                gewijzigd.clear()
                try:
                    async with asyncio.timeout(min(eind, navraag if navragen else eind) - nu):
                        await gewijzigd.wait()
                except TimeoutError:
                    pass
            return True
        finally:
            stop()


def _is_verdieping(stand: State | None, verdieping: str) -> bool:
    return stand is not None and stand.state.strip() == verdieping.strip()
