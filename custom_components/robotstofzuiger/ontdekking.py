"""Zoek de entiteiten, routines, kaarten en kamers van de robotstofzuiger."""

from __future__ import annotations

import logging
import time
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er

from .const import KAARTEN_CACHE_S, ROLLEN

_LOGGER = logging.getLogger(__name__)


def _apparaten(hass: HomeAssistant, vacuum: str) -> list[dr.DeviceEntry]:
    """Het apparaat van de stofzuiger plus bijbehorende apparaten (het dock).

    Roborock maakt het dock aan als apart apparaat met identifier
    `<id van de robot>_dock`, zonder via_device.
    """
    entiteit = er.async_get(hass).async_get(vacuum)
    if entiteit is None or entiteit.device_id is None:
        return []
    apparaten = dr.async_get(hass)
    robot = apparaten.async_get(entiteit.device_id)
    if robot is None:
        return []
    ids = {waarde for _, waarde in robot.identifiers}
    gevonden = [robot]
    # Een apparaat hoort bij één config entry; config_entries is verouderd.
    entry_id = getattr(robot, "config_entry_id", None)
    entry_ids = [entry_id] if entry_id else list(robot.config_entries)
    kandidaten = {
        apparaat.id: apparaat
        for entry_id in entry_ids
        for apparaat in dr.async_entries_for_config_entry(apparaten, entry_id)
    }
    for apparaat in kandidaten.values():
        if apparaat.id == robot.id:
            continue
        if apparaat.via_device_id == robot.id or any(
            waarde.startswith(f"{basis}_") for _, waarde in apparaat.identifiers for basis in ids
        ):
            gevonden.append(apparaat)
    return gevonden


def ontdek(hass: HomeAssistant, vacuum: str) -> dict[str, Any]:
    """Rollen -> entity_id, plus routines en kaartafbeeldingen."""
    register = er.async_get(hass)
    sleutel_naar_rol = {sleutel: rol for rol, sleutel in ROLLEN.items()}
    entiteiten: dict[str, str] = {"vacuum": vacuum}
    routines: list[dict[str, str]] = []
    afbeeldingen: dict[str, str] = {}

    for apparaat in _apparaten(hass, vacuum):
        for item in er.async_entries_for_device(register, apparaat.id):
            if item.disabled_by is not None:
                continue
            rol = sleutel_naar_rol.get(item.translation_key or "")
            if rol and rol not in entiteiten:
                entiteiten[rol] = item.entity_id
                continue
            klasse = item.device_class or item.original_device_class
            if item.domain == "sensor" and klasse == "battery" and "accu" not in entiteiten:
                entiteiten["accu"] = item.entity_id
            elif item.domain == "image":
                afbeeldingen[(item.original_name or "").strip()] = item.entity_id
            elif (
                item.domain == "button"
                and item.entity_category is None
                and item.translation_key is None
            ):
                # Roborock maakt per routine uit de app een knop aan.
                routines.append(
                    {"entity_id": item.entity_id, "naam": item.name or item.original_name or item.entity_id}
                )

    routines.sort(key=lambda r: r["naam"].lower())
    return {"entiteiten": entiteiten, "routines": routines, "afbeeldingen": afbeeldingen}


class KaartenCache:
    """Kaarten met kamers via `roborock.get_maps`, een poosje bewaard."""

    def __init__(self) -> None:
        self._kaarten: list[dict[str, Any]] | None = None
        self._tijd = 0.0

    def vergeet(self) -> None:
        self._kaarten = None

    async def kaarten(self, hass: HomeAssistant, vacuum: str) -> list[dict[str, Any]]:
        if self._kaarten is not None and time.monotonic() - self._tijd < KAARTEN_CACHE_S:
            return self._kaarten
        if not hass.services.has_service("roborock", "get_maps"):
            return []
        try:
            antwoord = await hass.services.async_call(
                "roborock",
                "get_maps",
                target={"entity_id": vacuum},
                blocking=True,
                return_response=True,
            )
        except (HomeAssistantError, ValueError) as err:
            _LOGGER.debug("Kaarten ophalen mislukt: %s", err)
            # Oude gegevens houden is beter dan geen kamers.
            return self._kaarten or []
        kaarten = []
        for kaart in (antwoord or {}).get(vacuum, {}).get("maps", []):
            kamers = [
                {"id": int(segment), "naam": naam}
                for segment, naam in (kaart.get("rooms") or {}).items()
                if str(segment).isdigit()
            ]
            kamers.sort(key=lambda k: k["id"])
            kaarten.append({"naam": kaart.get("name", ""), "flag": kaart.get("flag"), "kamers": kamers})
        self._kaarten = kaarten
        self._tijd = time.monotonic()
        return kaarten

