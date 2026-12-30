"""Constanten voor de Robotstofzuiger-integratie."""

from __future__ import annotations

DOMAIN = "robotstofzuiger"

CONF_VACUUM = "vacuum"
CONF_NAAM = "naam"
# Per kaart (naam zonder spaties rondom): {"tonen": bool, "namen": {segment-id: naam}}
CONF_KAMERS = "kamers"

PANEEL_URL = "robotstofzuiger"
PANEEL_COMPONENT = "robotstofzuiger-panel"
PANEEL_STATISCH = "/robotstofzuiger_static"
PANEEL_TITEL = "Robotstofzuiger"
PANEEL_ICOON = "mdi:robot-vacuum"

# Rol in het paneel -> translation_key van de Roborock-entiteit.
ROLLEN: dict[str, str] = {
    "status": "status",
    "fout": "vacuum_error",
    "voortgang": "clean_percent",
    "kamer": "current_room",
    "duur": "cleaning_time",
    "oppervlakte": "cleaning_area",
    "start": "last_clean_start",
    "eind": "last_clean_end",
    "totaal_tijd": "total_cleaning_time",
    "totaal_aantal": "total_cleaning_count",
    "totaal_oppervlakte": "total_cleaning_area",
    "hoofdborstel": "main_brush_time_left",
    "zijborstel": "side_brush_time_left",
    "filter": "filter_time_left",
    "sensoren": "sensor_time_left",
    "bezig": "in_cleaning",
    "dweil_bevestigd": "mop_attached",
    "watertank": "water_box_attached",
    "watertekort": "water_shortage",
    "modus": "cleaning_mode",
    "dweilen": "mop_intensity",
    "route": "mop_mode",
    "kaart": "selected_map",
    "niet_storen": "dnd_switch",
    "niet_storen_van": "dnd_start_time",
    "niet_storen_tot": "dnd_end_time",
    "volume": "volume",
    "kinderslot": "child_lock",
    # Dock
    "dock_fout": "dock_error",
    "dock_fout_oplossen": "resolve_dock_error",
    "dock_leegmodus": "dust_collection_mode",
    "dock_borstel": "cleaning_brush_time_left",
    "dock_zeef": "strainer_time_left",
    "dock_drogen_resterend": "mop_drying_remaining_time",
    "dock_schoon_water": "clean_box_empty",
    "dock_vuil_water": "dirty_box_full",
    "dock_middel": "clean_fluid_empty",
    "dock_stofzak": "dust_emptying",
    "dock_wassen": "mop_washing",
    "dock_drogen": "mop_drying",
}

# Voortgang van een kamerstart (dispatcher), naar alle open panelen.
SIGNAAL_START = f"{DOMAIN}_start"

# Kaart- en kamerinformatie van de robot verandert zelden.
KAARTEN_CACHE_S = 600
