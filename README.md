# Robotstofzuiger

Eigen zijbalkpaneel voor een Roborock-robotstofzuiger in Home Assistant, in dezelfde stijl als de Laadplanner.

- **Status**: accu, activiteit, meldingen (stofzuiger, dock, water), start/pauze/stop/dock/zoek, stand (modus, zuigkracht, dweilen, route), kaart per verdieping, dock-acties en laatste schoonmaak.
- **Kamers**: kamers van de gekozen verdieping kiezen (volgorde telt), 1–3×, starten via `vacuum.send_command` / `app_segment_clean`. Home Assistant wisselt zo nodig eerst van verdieping, wacht op bevestiging en start dan; dat loopt door als de app sluit; routines uit de Roborock-app (twee keer tikken).
- **Onderhoud**: uren tot onderhoud per onderdeel, water en dweil, totalen.
- **Instellingen**: niet storen (met tijden), volume, stofzak-leegmodus, kinderslot.

Entiteiten worden gevonden via het apparaat van de gekozen stofzuiger (en het bijbehorende dock) op `translation_key`; kaarten en kamers via `roborock.get_maps` (10 minuten bewaard).

## Installeren

Kopieer `custom_components/robotstofzuiger` naar `config/custom_components`, herstart Home Assistant en voeg de integratie *Robotstofzuiger* toe. Na een wijziging in alleen het paneel (JS) is herladen van de integratie genoeg.

## Licentie

[PolyForm Noncommercial 1.0.0](LICENSE): vrij te gebruiken, aan te passen en te delen voor privé- en ander niet-commercieel gebruik. Commercieel gebruik is niet toegestaan.
