# Spile Auto — Open-World 3D

Ein Open-World-3D-Fahr- und Erkundungsspiel für den Browser (direkt startbar unter **Windows** und **Linux** mit Maus und Tastatur).

## Direkt starten (ohne Installation)

- **Windows:** Doppelklick auf **`Spile-Auto.html`** (oder **`Start-Spiel.bat`**).
- **Linux:** Doppelklick auf **`Spile-Auto.html`** oder im Terminal **`./Start-Spiel.sh`** ausführen.

Das Spiel öffnet sich direkt im Standard-Browser (Chrome, Chromium, Edge oder Firefox) — komplett offline spielbar.

## Features

- **5 Zonen auf einer offenen 3D-Map**:
  - **Stadt** (Nordwesten): Straßennetz, Hochhäuser mit beleuchteten Fenstern bei Nacht, Stadtpark mit Brunnen
  - **Wüste** (Nordosten): Sanddünen mit Drift-Physik, Kakteen, Felsen, Oase und Sprungschanzen
  - **Wald & Matschiger Wald** (Südwesten): Bäume, Waldwege, Forsthaus und tiefe Matsch-Zonen (normale Autos bleiben langsam, der **Offroader 4x4** fährt problemlos durch)
  - **Flughafen** (Südosten): Landebahn mit Beleuchtung, Terminal, Tower mit drehendem Radar, Hangars und startende/landende Flugzeuge
  - **Autobahn**: 4-spurige Autobahn quer über die gesamte Karte mit Leitplanken, blauen Schildern, Beleuchtung und KI-Verkehr
- **Werkstätten & Tuning-System**: 2 Werkstätten auf der Map (orange Symbole auf der Minimap), um Motor, Turbo/Boost, Reifen/Lenkung, Offroad-Fahrwerk und Lackierung für Geld (`€`) zu verbessern (Spielstand wird automatisch gespeichert)
- **Rennen gegen 3 KI-Autos**: 3 Rennstrecken (Autobahn-Sprint, Wüsten-Rallye, Wald- & Matsch-Cup — grüne Symbole auf der Minimap) mit Checkpoints, Live-Platzierung und Preisgeld (extra Siegesbonus für Platz 1!)
- **4 fahrbare Fahrzeuge** zum freien Wechseln: Sportwagen, Offroader 4x4, Wüsten-Buggy und Stadtauto
- **Ein- & Aussteigen**: Jederzeit aussteigen, herumlaufen, sprinten und springen
- **Tag/Nacht-Wechsel** mit Scheinwerfern und Bremslichtern
- **Live-Minimap** mit allen Biomen, Werkstätten, Rennstarts, Fahrzeugen, KI-Verkehr und Flugzeugen

## Steuerung (Maus & Tastatur)

| Taste | Aktion |
| --- | --- |
| `W` `A` `S` `D` oder Pfeiltasten | Fahren / Laufen |
| Maus bewegen | Kamera drehen / Umsehen |
| Mausrad | Kamera zoomen |
| `Leertaste` | Handbremse (Drift) / Springen (zu Fuß) |
| `Shift` | Boost (im Auto) / Sprinten (zu Fuß) |
| `E` (oder `F`) | Aus dem Auto aussteigen / In nahes Auto einsteigen |
| `L` | Scheinwerfer an / aus |
| `T` | Tageszeit vorspulen |
| `C` | Kamera-Ansicht wechseln |
| `R` | Fahrzeug aufrichten |
| `Esc` | Mauszeiger wieder freigeben |

## Entwicklung (optional)

```bash
npm install
npm run dev
npm run build && node scripts/build-standalone.mjs
```
