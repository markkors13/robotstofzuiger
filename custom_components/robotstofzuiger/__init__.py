"""Robotstofzuiger: eigen zijbalkpaneel voor een (Roborock-)robotstofzuiger."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import inspect
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import (
    DOMAIN,
    PANEEL_COMPONENT,
    PANEEL_ICOON,
    PANEEL_STATISCH,
    PANEEL_TITEL,
    PANEEL_URL,
    SIGNAAL_START,
)
from .ontdekking import KaartenCache
from .starten import Kamerstart
from .websocket import async_registreer as async_registreer_websocket

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

FRONTEND_MAP = Path(__file__).parent / "frontend"
PANEEL_BESTAND = "robotstofzuiger-panel.js"


@dataclass
class Gegevens:
    """Wat er zolang de integratie geladen is wordt bijgehouden."""

    kaarten: KaartenCache
    start: Kamerstart


type RobotstofzuigerConfigEntry = ConfigEntry[Gegevens]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Websocket-commando's en het statische pad (één keer per HA-run)."""
    async_registreer_websocket(hass)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(PANEEL_STATISCH, str(FRONTEND_MAP), cache_headers=False)]
    )
    return True


async def _async_registreer_paneel(hass: HomeAssistant) -> None:
    versie = (await async_get_integration(hass, DOMAIN)).version
    # Hash van het bestand in de URL: na elke wijziging laden browser en
    # Companion-app het nieuwe paneel.
    inhoud = await hass.async_add_executor_job((FRONTEND_MAP / PANEEL_BESTAND).read_bytes)
    versie = f"{versie}-{hashlib.sha256(inhoud).hexdigest()[:10]}"
    extra = {}
    # Het paneel regelt de statusbalk-ruimte zelf.
    if "handle_safe_area" in inspect.signature(panel_custom.async_register_panel).parameters:
        extra["handle_safe_area"] = True
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEEL_URL,
        webcomponent_name=PANEEL_COMPONENT,
        sidebar_title=PANEEL_TITEL,
        sidebar_icon=PANEEL_ICOON,
        module_url=f"{PANEEL_STATISCH}/{PANEEL_BESTAND}?v={versie}",
        require_admin=False,
        **extra,
    )


async def async_setup_entry(hass: HomeAssistant, entry: RobotstofzuigerConfigEntry) -> bool:
    """Registreer het paneel."""
    entry.runtime_data = Gegevens(KaartenCache(), Kamerstart(hass, entry))
    # Geen herlaad bij gewijzigde opties: het paneel leest naam en
    # kamerinstellingen bij elke aanvraag opnieuw.
    await _async_registreer_paneel(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: RobotstofzuigerConfigEntry) -> bool:
    """Haal het paneel weg."""
    frontend.async_remove_panel(hass, PANEEL_URL, warn_if_unknown=False)
    # Een lopende start stopt mee; open panelen moeten dat weten.
    async_dispatcher_send(hass, SIGNAAL_START, None)
    return True
