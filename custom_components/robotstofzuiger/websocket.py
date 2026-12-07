"""Websocket-API voor het paneel."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback

from .const import CONF_KAMERS, CONF_NAAM, CONF_VACUUM, DOMAIN
from .ontdekking import ontdek

KAMER_INSTELLINGEN = vol.Schema(
    {
        str: {
            vol.Optional("tonen", default=True): bool,
            vol.Optional("namen", default=dict): {
                vol.All(vol.Coerce(str), vol.Match(r"^\d+$")): vol.All(str, vol.Length(max=40))
            },
        }
    }
)


@callback
def async_registreer(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_data)
    websocket_api.async_register_command(hass, ws_kamers_bewaren)


def _entry(hass: HomeAssistant) -> ConfigEntry | None:
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    return entries[0] if entries else None


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/data", vol.Optional("vernieuwen", default=False): bool}
)
@websocket_api.async_response
async def ws_data(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Entiteiten, routines en kaarten (met kamers) van de stofzuiger."""
    entry = _entry(hass)
    if entry is None:
        connection.send_error(msg["id"], "niet_geladen", "Robotstofzuiger is niet geladen")
        return
    vacuum = entry.data[CONF_VACUUM]
    gevonden = ontdek(hass, vacuum)
    cache = entry.runtime_data
    if msg["vernieuwen"]:
        cache.vergeet()
    kaarten = [dict(kaart) for kaart in await cache.kaarten(hass, vacuum)]
    afbeeldingen = gevonden.pop("afbeeldingen")
    # Kaartafbeelding bij elke kaart; zonder kamerinformatie alleen de afbeeldingen.
    if not kaarten:
        kaarten = [{"naam": naam, "flag": None, "kamers": []} for naam in afbeeldingen]
    for kaart in kaarten:
        kaart["afbeelding"] = afbeeldingen.get(kaart["naam"].strip())
    connection.send_result(
        msg["id"],
        {
            "naam": entry.options.get(CONF_NAAM) or entry.data.get(CONF_NAAM) or entry.title,
            **gevonden,
            "kaarten": kaarten,
            "kamerinstellingen": entry.options.get(CONF_KAMERS, {}),
        },
    )


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/kamers_bewaren", vol.Required("kamers"): dict}
)
@websocket_api.require_admin
@callback
def ws_kamers_bewaren(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Welke verdiepingen het paneel toont en hoe de kamers heten."""
    entry = _entry(hass)
    if entry is None:
        connection.send_error(msg["id"], "niet_geladen", "Robotstofzuiger is niet geladen")
        return
    try:
        kamers = KAMER_INSTELLINGEN(msg["kamers"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "ongeldig", str(err))
        return
    # Lege namen weglaten: dan geldt weer de naam van de robot.
    for instelling in kamers.values():
        instelling["namen"] = {k: v.strip() for k, v in instelling["namen"].items() if v.strip()}
    hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_KAMERS: kamers})
    connection.send_result(msg["id"], kamers)
