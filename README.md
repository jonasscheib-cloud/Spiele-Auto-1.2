# Spiele Auto 1.3 — Open-World 3D

Ein Open-World-3D-Fahr- und Erkundungsspiel für den Browser (direkt offline startbar unter **Windows** und **Linux** mit Maus und Tastatur).

## Direkt starten (ohne Installation)

- **Windows:** Doppelklick auf **`Spile-Auto.html`** (oder **`Start-Spiel.bat`**).
- **Linux:** Doppelklick auf **`Spile-Auto.html`** oder im Terminal **`./Start-Spiel.sh`** ausführen.

## Features (Version 1.3)

- **5 Fahrzeuge mit eigener 3D-Optik & Fahrphysik:** Sportwagen, G-Klasse, A-Klasse, SUV und M-Klasse — alle mit Einzelrad-Federung, öffnenden Türen und eigenem Tankvolumen.
- **Zerstörbare Einzelteile:** Front-/Heckstoßstange, Motorhaube, Türen, Frontscheibe, Scheinwerfer, Reifen/Räder und Motor können bei Kollisionen beschädigt werden oder abfallen.
- **Vollständige Beleuchtung:** 3-stufige Scheinwerfer (`Aus` → `Abblendlicht` → `Fernlicht`, plus Nacht-Automatik), Rücklichter, Bremslichter sowie Blinker (`Q`/`Y`/`Z`) und Warnblinker (`H`).
- **Tanksystem & 3 Tankstellen:** Dynamischer Kraftstoffverbrauch, Tankanzeige im HUD sowie 3 Tankstellen (türkise Symbole auf der Minimap) zum **Volltanken** und **Komplettreparieren**.
- **3 befahrbare Werkstätten & 3 KI-Rennen:** Tuning (Motor, Turbo, Handling, Offroad, Lackierung) gegen Preisgeld aus KI-Rennen.
- **Einstellungsmenü (`P` / `Esc` / `⚙`) & Sprachen (`DE` / `EN` / `FR`):** Zentrale JSON-Lokalisierung (`src/locales.json`) für Deutsch, Englisch und Französisch mit sofortiger Umschaltung & Speicherung.
- **Soundeffekte (`src/audio.js`):** Dynamisches Motor-/Fahrgeräusch, Bremsquietschen, Tür-Sounds, Kollisions-Sounds, Blinker-Klicken, UI-Klicks sowie Tank-, Reparatur- und Renn-Sounds – im Einstellungsmenü regelbar.
- **1200×1200 Insel-Welt & Minimap-Routenplaner:** Stadt, Dorf, See, Wüste, Wald & Matsch, Flughafen, Autobahn und Klick-GPS auf der Minimap.

## Entwicklung (optional)

```bash
npm install
npm run dev
npm run build && node scripts/build-standalone.mjs
```
