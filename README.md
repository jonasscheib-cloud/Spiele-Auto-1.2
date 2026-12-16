# Spiele Auto 1.5 — Open-World 3D Desktop-App

Ein modulares Open-World-3D-Fahr- und Erkundungsspiel (Three.js + Vite + **Electron Desktop-App**) mit Vollbild-Modus (`F11`), eigenem App-Icon, dauerhaftem Speicherstand (`localStorage` + lokale Datei + JSON Export/Import) und Mehrsprachigkeit (**DE / EN / FR**).

## Desktop-App starten & bauen

```bash
# 1. Abhängigkeiten installieren
npm install

# 2. Eigenständige Desktop-App direkt starten (baut & öffnet das App-Fenster)
npm start

# 3. Schneller Start (falls dist/ bereits gebaut wurde)
npm run start:fast

# 4. Desktop-App als eigenständiges Paket bauen (Electron-Build in release/ + Spile-Auto.html)
npm run build
# Für fertige Installer (Windows .exe / Linux .AppImage):
npm run dist
```

> **Automatische Desktop-Verknüpfung:** Die Desktop-Verknüpfung **`Rennspiel (Auto)`** (inklusive `icon.ico` unter Windows bzw. `icon.png` unter Linux) wird beim **ersten Start** (`Spiele-Auto-Starter.exe`, `Start-Spiel.bat`, `Start-Spiel.sh`) sowie automatisch nach jedem `npm install` und `git pull` (über `postinstall`/`prepare` und die Git-Hooks `post-merge`/`post-checkout`) eingerichtet bzw. auf den aktuellen Projektordner aktualisiert. Optional kann sie jederzeit manuell über `Desktop-Icon-erstellen.bat` (Windows), `Desktop-Icon-erstellen.sh` (Linux) oder `npm run setup:shortcut` aktualisiert werden.


## Neue Features in Version 1.5

- **Eigenständige Desktop-App (Electron):** Startet direkt im eigenen Fenster mit App-Icon, `F11`-Vollbild-Option und nativen Datei-Dialogen für Speicherstand-Export/-Import.
- **Speicherstand & Statistiken (`src/saveManager.js`):** Automatisches Speichern von Geld, gekauften Fahrzeugen, Tuning-Stufen, Lackierung & sichtbaren Tuning-Teilen, Häusern/Geräten, Bestzeiten, Sammelobjekten sowie Statistiken (gefahrene km, gewonnene Rennen, erledigte Jobs, bester Sprung/Drift) – inkl. **JSON Export**, **Import** und **Zurücksetzen** im Einstellungsmenü.
- **Polizeistation & streifende Polizeiautos (`src/policeSystem.js`):** Polizeistation mit Parkplätzen, beleuchtetem `POLIZEI`-Schild, Minimap-Symbol und 4 ruhig patrouillierenden Streifenwagen (**ohne Verfolgung / ohne Fahndungslevel**) sowie ruhigem Patrouillen-Auftrag.
- **Dynamischer Verkehr & Fußgänger (`src/trafficAndPlanes.js`, `src/pedestrians.js`):** KI-Verkehr auf Autobahn, Verbindungsstraße, Stadt- und Dorfstraßen mit Sicherheitsabstand, Bremslichtern und Nacht-Scheinwerfern sowie 26 animierte Fußgänger auf Gehwegen, die bei Annäherung ausweichen.
- **Tiefere Fahrzeug-Physik & sichtbares Tuning (`src/vehicles.js`, `src/tuningParts.js`):**
  - Spürbare Antriebsarten: **RWD** (Sportwagen), **FWD** (A-Klasse) und **AWD** (G-Klasse, SUV, M-Klasse).
  - Dynamischer Reifengrip nach Untergrund (Asphalt, Sand, Matsch, Wald, Wasser) und Wetter (Regen).
  - **Turbo-Boost mit Cooldown** (`Shift`) inkl. HUD-Anzeige und Auspuff-Boost-Effekt.
  - Sichtbare 3D-Tuning-Teile in der Werkstatt: **Heckspoiler** (Serie / Lip / GT-Carbonflügel), **Felgen-Varianten** (Serie / Sport / Gold / Offroad) und **Scheinwerfer-Lichtfarbe** (Warmweiß / Xenon / Ice Blue / Amber).
- **Tag-Nacht-Zyklus mit Straßenlaternen & Gebäudelicht (`src/dayNightSystem.js`):** Flüssiger Sonnen-/Mondverlauf mit Sternenhimmel, Zeitgeschwindigkeit (`Pause / 1x / 3x`) und Tageszeit-Presets; Straßenlaternen (inkl. dynamischer Lichtquellen), Gebäudefenster und Fahrzeugscheinwerfer schalten bei Dämmerung & Nacht automatisch ein.
- **Neue Jobs & Nebenaktivitäten:**
  - **Abschleppdienst (`src/towService.js`):** Liegengebliebene Pannenfahrzeuge per `E` mit sichtbarer Abschleppstange anhängen und zur Werkstatt oder Polizeistation bringen.
  - **Zeitfahren (`src/timeTrials.js`):** 3 Zeitfahr-Strecken mit Checkpoints, Bestzeit-Speicherung und Prämien.
  - **Stunt-Herausforderungen (`src/jobsAndWeather.js`):** Sprünge (Rampen & Dünen) sowie Drift-Kombos mit Live-Bonus & Rekorden.
  - **Sammelobjekte (`src/collectibles.js`):** 15 versteckte 3D-Sammelobjekte in allen Biomen mit Fortschrittsanzeige (`★ X/15`) und Abschluss-Bonus.

## Projektstruktur

```text
electron/
  main.cjs               # Electron Hauptprozess (Fenster, F11 Vollbild, Save-IPC)
  preload.cjs            # Sichere desktopAPI Bridge
build/
  icon.png               # App-Icon
src/
  main.js                # Haupt-Einstiegspunkt & Game Loop
  saveManager.js         # Auto-Save, Statistiken, JSON Export/Import/Reset
  dayNightSystem.js      # Tag-Nacht-Zyklus, Sternenhimmel, Straßenlaternen
  policeSystem.js        # Polizeistation, Streifenwagen (ohne Verfolgung), Patrouillen-Job
  pedestrians.js         # Animierte Fußgänger mit Ausweichverhalten
  trafficAndPlanes.js    # KI-Verkehr (Abstand/Bremslicht) & Flugzeuge
  tuningParts.js         # 3D-Tuning-Teile (Spoiler, Felgen, Scheinwerferfarbe)
  vehicles.js            # Fahrzeug-Modelle, RWD/FWD/AWD-Physik, Turbo-Cooldown, Schaden
  garageAndUpgrades.js   # Werkstätten, Performance- & Optik-Tuning
  towService.js          # Abschleppdienst inkl. Abschleppstangen-Physik
  timeTrials.js          # 3 Zeitfahr-Strecken mit Bestzeiten
  collectibles.js        # 15 Sammelobjekte in allen Biomen
  jobsAndWeather.js      # Taxi/Kurier/VIP, Blitzer, Sprung- & Drift-Stunts, Regen
  races.js               # 4 KI-Rennen
  propertiesAndDealer.js # Autohaus & 4 kaufbare Häuser mit Geräten
  gasStations.js         # 3 Tankstellen mit Live-Tanken
  worldBuilder.js        # 1200×1200 3D-Inselwelt
  worldData.js           # Terrain, Biome, Straßen & Kollisionen
  minimap.js             # Interaktive Minimap & GPS-Routenplaner
  player.js              # Zu-Fuß- & First-Person-Steuerung
  audio.js               # Web-Audio Engine & SFX
  i18n.js / locales.json # Mehrsprachigkeit DE / EN / FR
```
