# Kapprompt

Die Website von [kapprompt.ch](https://kapprompt.ch). Sie erklärt künstliche Intelligenz nicht, sie zeigt sie: Jede Szene ist Code und wird im Browser gerechnet, zwei KI-Modelle laufen direkt auf dem Gerät der Besucher.

Es gibt keine Videos, keine gekauften 3D-Modelle, keine Cookies und keine Verbindung zu fremden Servern. Alles gibt es auf Deutsch, Englisch, Französisch und Griechisch.

## Die Kapitel

| Kapitel | Was man sieht | Datei |
| --- | --- | --- |
| Start | 120 000 Punkte werden vom Gehirn zur Erde | `worlds/kosmos.js` |
| Protein | eine Perlenkette faltet sich zu GFP (PDB 1EMA), leuchtet und wird zum Lichtpunkt einer Qualle | `worlds/protein.js`, `core/qualle.js` |
| Uhrwerk | automatische Uhr aus 154 Teilen mit Rotor, 21 Steinen, echten Übersetzungen und Schliffen, zeigt die echte Zeit | `worlds/uhr.js` |
| Motor | Reihensechszylinder mit zwei Turbos im Schnitt, mit Gaspedal und gerechnetem Klang | `worlds/motor.js` |
| Raum | Wohnzimmer, das auf Sätze und Knöpfe reagiert: Zeit, Regen, Gewitter, Schnee, Feuerfarbe, Lampen, Stoffe | `worlds/raum.js` |
| Sprache | rund 600 Wörter pro Sprache nach Bedeutung geordnet, mit Wortrechner | `worlds/worte.js` |
| Figur | Kap folgt der Maus und erkennt Handzeichen über die Kamera | `worlds/figur.js` |
| Netz | neuronales Netz erkennt 60 gezeichnete Dinge und zeigt seine Neuronen | `worlds/netz.js` |
| Laufen lernen | Reh, Dackel oder Giraffe lernen per Evolution laufen und schwimmen, Training live im Worker, Wellen auf der Grafikkarte | `worlds/lernen.js`, `core/laeufer.js`, `core/tierhaut.js`, `core/wasser.js` |
| Raumzeit | Schwarzes Loch, Lichtwege nach Schwarzschild | `worlds/loch.js` |
| Kino | ein Tag am Matterhorn aus amtlichen Höhendaten, mit Regiepult | `worlds/alpen.js` |
| Schluss | die Punkte vom Anfang werden zum Logo | `worlds/kosmos.js` |

## Aufbau

```
index.html            alle Texte auf Deutsch und alle Kapitel
impressum.html        Impressum
datenschutz.html      Datenschutz
404.html              Fehlerseite
version/6-26/         Fassung vom Juni 2026, über den Schalter im Kopf erreichbar
assets/
  css/seite.css       gesamte Gestaltung
  js/app.js           Texte, Kapitelleiste, Ton-Knopf
  js/core/            Bühne (Renderer, Überblendung, Nachbearbeitung), Ton, Sprache, Hilfen
  js/sprache/         Wörterbücher Englisch, Französisch, Griechisch
  js/worlds/          eine Datei pro Welt
  data/               Gelände, Protein, Wörter, Netz, Wohnzimmer, Tiere
  vendor/             Three.js und MediaPipe, lokal abgelegt
  fonts/              Mona Sans, griechische Buchstaben aus Roboto Flex
```

Es gibt keinen Build und kein npm. Eine Bühne (`core/buehne.js`) zeichnet alle Welten auf dieselbe Leinwand, bereitet die nächsten Kapitel in kleinen Häppchen vor (`luft()` in `core/util.js`) und senkt die Auflösung, wenn das Gerät nicht nachkommt.

## Sprachen

Deutsch steht direkt in den Seiten, die anderen Sprachen in `assets/js/sprache/`. Der Schlüssel ist immer der deutsche Satz, der Wert die Übersetzung:

| Datei | gilt für |
| --- | --- |
| `en.js`, `fr.js`, `el.js` | Hauptseite, samt Meldungen aus den Kapiteln |
| `*-blatt.js` | Impressum, Datenschutz, Fehlerseite |
| `*-juni.js` | Fassung vom Juni 2026 |

- **Text ändern:** den deutschen Satz in der Seite und denselben Schlüssel in allen drei Wörterbüchern anpassen. Fehlt eine Übersetzung, bleibt der Satz deutsch stehen; `window.__fehlt` in der Konsole listet alle Lücken.
- **Welche Sprache erscheint:** zuerst `?lang=en` in der Adresse, sonst die Sprache des Browsers, sonst Englisch. Suchmaschinen sehen Deutsch. Gespeichert wird nichts, die Wahl wandert in den Links mit.
- **Eingaben im Raum:** `core/raumsprache.js` versteht die Sätze in allen vier Sprachen, gross oder klein, mit oder ohne Akzente.
- **Wortkarte:** jede Sprache hat eigene Wörter und Vektoren (`data/worte*.json` und `.bin`).
- **In den Welten:** `t('deutscher Satz')` und `zahl(n)` aus `core/sprache.js`.

## Lokal ansehen

```bash
python -m http.server 8000
```

Danach <http://localhost:8000> öffnen. Direkt als Datei geht es nicht, weil Browser ES-Module nur über einen Server laden.

Für Tests: `?lang=de` legt die Sprache fest, `?einzeln` lädt nur die sichtbare Welt, `?q=1.2` hält die Auflösung fest.

## Veröffentlichen

Jeder Push auf `main` geht über Vercel direkt auf kapprompt.ch.

## Rücksicht

- `prefers-reduced-motion`: Die Szenen stehen still und ändern sich nur beim Scrollen oder nach einer Eingabe.
- Kamera: startet nur auf Klick, das Bild bleibt im Browser. Die Handerkennung (rund 22 MB) wird erst dann geladen.
- MediaPipe ist angepasst: Der Versand von Nutzungsstatistiken an Google ist entfernt, siehe `assets/vendor/mediapipe/GEAENDERT.txt`. Bei einem Update muss das wieder gemacht werden.

## Daten und Lizenzen

Höhenmodell und Luftbild © swisstopo. Gelände in Italien: Terrain Tiles auf AWS (Mapzen, enthält Copernicus-Daten). Gebäude und Bahn © OpenStreetMap-Mitwirkende (ODbL). Küsten und Städte: Natural Earth. Protein: PDB 1EMA. Wortvektoren: fastText (CC BY-SA 3.0). Zeichnungen: Quick, Draw! (CC BY 4.0), Herzen aus HASYv2 (Martin Thoma, ODbL). Oberflächen: Poly Haven (CC0). Three.js (MIT), MediaPipe (Apache-2.0), Mona Sans und Roboto Flex (SIL OFL).

© 2026 Kapprompt, ein Projekt von Gian Kappeler
