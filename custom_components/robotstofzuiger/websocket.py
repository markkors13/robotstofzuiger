"""Websocket-API voor het paneel."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from .const import CONF_KAMERS, CONF_NAAM, CONF_VACUUM, DOMAIN, SIGNAAL_START
from .ontdekking import ontdek
from .starten import StartFout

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
    websocket_api.async_register_command(hass, ws_kamers_starten)
    websocket_api.async_register_command(hass, ws_start_annuleren)
    websocket_api.async_register_command(hass, ws_start_volgen)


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
    cache = entry.runtime_data.kaarten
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


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/kamers_starten",
        vol.Required("kaart"): vol.All(str, vol.Length(min=1)),
        vol.Required("kamers"): vol.All([vol.All(int, vol.Range(min=0))], vol.Length(min=1)),
        vol.Optional("herhalen", default=1): vol.All(int, vol.Range(min=1, max=3)),
    }
)
@callback
def ws_kamers_starten(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Wissel zo nodig van verdieping en maak de kamers schoon."""
    entry = _entry(hass)
    if entry is None:
        connection.send_error(msg["id"], "niet_geladen", "Robotstofzuiger is niet geladen")
        return
    vacuum = entry.data[CONF_VACUUM]
    start = entry.runtime_data.start
    try:
        start.start(
            vacuum,
            ontdek(hass, vacuum)["entiteiten"].get("kaart"),
            msg["kaart"],
            msg["kamers"],
            msg["herhalen"],
            connection.context(msg),
        )
    except StartFout as err:
        connection.send_error(msg["id"], "niet_gestart", str(err))
        return
    connection.send_result(msg["id"], start.stand)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/start_annuleren"})
@callback
def ws_start_annuleren(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Breek de start af; False als de robot de opdracht al heeft."""
    entry = _entry(hass)
    connection.send_result(msg["id"], entry is not None and entry.runtime_data.start.annuleer())


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/start_volgen"})
@callback
def ws_start_volgen(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Stuur de voortgang van een start, ook aan een paneel dat later opent."""

    @callback
    def _stuur(stand: dict[str, Any] | None) -> None:
        connection.send_event(msg["id"], stand)

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, SIGNAAL_START, _stuur)
    connection.send_result(msg["id"])
    entry = _entry(hass)
    _stuur(entry.runtime_data.start.stand if entry else None)
