"""Kamers starten: eerst de verdieping, dan pas de startopdracht."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from types import SimpleNamespace
from typing import Any

from custom_components.robotstofzuiger import starten
from custom_components.robotstofzuiger.const import SIGNAAL_START
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import async_dispatcher_connect
import pytest

VACUUM = "vacuum.robot"
KAART = "select.kaart"
# Zoals de robot ze meldt: met een spatie erachter.
OPTIES = ["Begane grond", "Eerste verdieping "]


class Proef:
    """Een nagebootste robot in een echte Home Assistant-kern."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.opdrachten: list[tuple[str, Any]] = []
        self.fasen: list[str | None] = []
        self.navragen = 0
        self.wissel_fout: str | None = None
        self.start_fout: str | None = None
        # Wat de robot na de wissel meldt zodra er om gevraagd wordt.
        self.gemeld: str | None = None
        self.volgt = True
        entry = SimpleNamespace(
            async_create_background_task=lambda h, coro, naam: h.async_create_background_task(coro, naam)
        )
        self.start = starten.Kamerstart(hass, entry)  # type: ignore[arg-type]
        self.zet("docked", OPTIES[0])
        hass.services.async_register("select", "select_option", self._wissel)
        hass.services.async_register("vacuum", "send_command", self._opdracht)
        async_dispatcher_connect(hass, SIGNAAL_START, self._fase)

    def _fase(self, stand: dict[str, Any] | None) -> None:
        self.fasen.append(stand and stand["fase"])

    _fase._hass_callback = True  # type: ignore[attr-defined]

    def zet(self, vacuum: str, kaart: str) -> None:
        self.hass.states.async_set(VACUUM, vacuum)
        self.hass.states.async_set(KAART, kaart, {"options": OPTIES})

    async def _wissel(self, call: ServiceCall) -> None:
        self.opdrachten.append(("wissel", call.data["option"]))
        if self.volgt:
            self.gemeld = call.data["option"]
        if self.wissel_fout:
            raise HomeAssistantError(self.wissel_fout)

    async def _opdracht(self, call: ServiceCall) -> None:
        self.opdrachten.append((call.data["command"], call.data["params"]))
        if self.start_fout:
            raise HomeAssistantError(self.start_fout)

    async def navraag(self, hass: HomeAssistant, entity_id: str) -> None:
        self.navragen += 1
        if self.gemeld:
            hass.states.async_set(KAART, self.gemeld, {"options": OPTIES})

    def begin(self, verdieping: str = "Eerste verdieping", kamers: list[int] | None = None) -> None:
        self.start.start(VACUUM, KAART, verdieping, kamers or [17, 16], 2)

    async def tot(self, fase: str | None) -> None:
        async with asyncio.timeout(5):
            while (self.start.stand and self.start.stand["fase"]) != fase:
                await asyncio.sleep(0.005)


SCHOON = ("app_segment_clean", [{"segments": [17, 16], "repeat": 2}])


@pytest.fixture
def draai(tmp_path, monkeypatch) -> Callable[[Callable[[Proef], Awaitable[None]]], None]:
    monkeypatch.setattr(starten, "WISSEL_MAX_S", 0.3)
    monkeypatch.setattr(starten, "NAVRAAG_S", 0.05)

    def _draai(proef: Callable[[Proef], Awaitable[None]]) -> None:
        async def _hoofd() -> None:
            hass = HomeAssistant(str(tmp_path))
            p = Proef(hass)
            monkeypatch.setattr(starten, "async_update_entity", p.navraag)
            try:
                await proef(p)
            finally:
                await hass.async_stop(force=True)

        asyncio.run(_hoofd())

    return _draai


def test_wisselt_eerst_en_start_dan(draai):
    async def proef(p: Proef) -> None:
        p.begin()
        await p.tot("gestart")
        assert p.opdrachten == [("wissel", "Eerste verdieping "), SCHOON]
        assert p.fasen == ["wisselt", "start", "gestart"]

    draai(proef)


def test_goede_verdieping_start_meteen(draai):
    async def proef(p: Proef) -> None:
        p.zet("docked", "Eerste verdieping ")
        p.begin()
        await p.tot("gestart")
        assert p.opdrachten == [SCHOON]
        assert p.navragen == 0

    draai(proef)


def test_zonder_bevestiging_geen_start(draai):
    """Kamernummers van de verkeerde verdieping mogen nooit starten."""

    async def proef(p: Proef) -> None:
        p.volgt = False
        p.begin()
        await p.tot("fout")
        assert p.opdrachten == [("wissel", "Eerste verdieping ")]
        assert p.navragen > 1
        assert p.start.stand["tekst"] == "De robot wisselde niet naar Eerste verdieping"

    draai(proef)


def test_fout_bij_verversen_maar_wel_gewisseld(draai):
    async def proef(p: Proef) -> None:
        p.wissel_fout = "verversen mislukt"
        p.begin()
        await p.tot("gestart")
        assert p.opdrachten[-1] == SCHOON

    draai(proef)


def test_wisselfout_staat_in_de_melding(draai):
    async def proef(p: Proef) -> None:
        p.wissel_fout, p.volgt = "robot bezet", False
        p.begin()
        await p.tot("fout")
        assert "robot bezet" in p.start.stand["tekst"]

    draai(proef)


def test_startfout_en_opnieuw(draai):
    async def proef(p: Proef) -> None:
        p.start_fout = "geen antwoord"
        p.begin()
        await p.tot("fout")
        assert p.start.stand["tekst"] == "geen antwoord"
        assert p.start.stand["kamers"] == [17, 16]
        p.start_fout = None
        p.begin()
        await p.tot("gestart")

    draai(proef)


def test_melding_vervalt_zodra_de_robot_rijdt(draai):
    async def proef(p: Proef) -> None:
        p.begin()
        await p.tot("gestart")
        p.hass.states.async_set(VACUUM, "cleaning")
        await p.tot(None)

    draai(proef)


def test_annuleren_tijdens_wissel(draai):
    async def proef(p: Proef) -> None:
        p.volgt = False
        p.begin()
        await asyncio.sleep(0.05)
        assert p.start.bezig
        assert p.start.annuleer()
        p.zet("docked", "Eerste verdieping ")
        await asyncio.sleep(0.4)
        assert p.start.stand is None
        assert p.opdrachten == [("wissel", "Eerste verdieping ")]
        assert not p.start.annuleer()

    draai(proef)


@pytest.mark.parametrize(
    ("staat", "verdieping", "tekst"),
    [
        ("unavailable", "Begane grond", "niet bereikbaar"),
        ("cleaning", "Begane grond", "al aan het schoonmaken"),
        ("docked", "Kelder", "kent de verdieping Kelder niet"),
    ],
)
def test_weigert_meteen(draai, staat, verdieping, tekst):
    async def proef(p: Proef) -> None:
        p.zet(staat, "Eerste verdieping ")
        with pytest.raises(starten.StartFout, match=tekst):
            p.begin(verdieping)
        assert p.start.stand is None
        assert not p.opdrachten

    draai(proef)


def test_niet_dubbel(draai):
    async def proef(p: Proef) -> None:
        p.volgt = False
        p.begin()
        with pytest.raises(starten.StartFout, match="loopt nog"):
            p.begin()

    draai(proef)
