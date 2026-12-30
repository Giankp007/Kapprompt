# Kapprompt

Die Website von [kapprompt.ch](https://kapprompt.ch). Sie erklärt künstliche Intelligenz nicht, sie zeigt sie: Jede Szene ist Code und wird im Browser gerechnet, zwei KI-Modelle laufen direkt auf dem Gerät der Besucher, und mehrere winzige werden dort beim Zuschauen trainiert.

Es gibt keine Videos, keine gekauften 3D-Modelle, keine Cookies und keine Verbindung zu fremden Servern. Alles gibt es auf Deutsch, Englisch, Französisch und Griechisch.

## Die Kapitel

| Kapitel | Was man sieht | Datei |
| --- | --- | --- |
| Start | 120 000 Punkte werden vom Gehirn zur Erde | `worlds/kosmos.js` |
| Protein | eine Perlenkette faltet sich zu GFP (PDB 1EMA), dazu die Paarübersicht der 228 dargestellten Positionen; das Protein leuchtet und wird zum Lichtpunkt einer Qualle | `worlds/protein.js`, `core/qualle.js` |
| Forschung | 100 000 Tintenpunkte auf Papier (Handy: 40 000) zeigen, was KI gerade in der Forschung leistet: Proteinformen, Lunge, Mathematik, verkohlte Schriftrolle, Erde | `worlds/forschung.js` |
| Uhrwerk | automatische Uhr aus 154 Teilen mit Rotor, 21 Steinen, echten Übersetzungen und Schliffen, zeigt die echte Zeit | `worlds/uhr.js` |
| Motor | Reihensechszylinder mit zwei Turbos im Schnitt, mit Gaspedal, Motorsteuerung (Stages, Ladedruck, Begrenzer, Abblasventil, Schubabschaltung, Launch Control), Leistungskurve und gerechnetem Klang; lässt sich auch beim Gasgeben drehen | `worlds/motor.js`, `core/auto.js`, `core/motorklang.js` |
| Raum | Wohnzimmer, das auf Sätze und Knöpfe reagiert: Zeit, Regen, Gewitter, Schnee, Feuerfarbe, Lampen, Stoffe | `worlds/raum.js` |
| Bilder | ein mit Flow Matching trainiertes Netz macht aus Rauschen acht Dinge in sieben Farben, Schritt für Schritt auf der Grafikkarte; 14 der 56 Kombinationen kamen im Training nie vor | `worlds/rauschen.js` |
| Figur | Kap folgt der Maus und erkennt Handzeichen über die Kamera | `worlds/figur.js` |
| Netz | neuronales Netz erkennt 74 gezeichnete Dinge und Zeichen und zeigt seine Neuronen; danach lässt es sich mit kaum sichtbaren Änderungen täuschen | `worlds/netz.js` |
| Laufen lernen | Reh, Dackel oder Giraffe lernen per Evolution laufen und schwimmen, Training live im Worker, Wellen auf der Grafikkarte | `worlds/lernen.js`, `core/laeufer.js`, `core/tierhaut.js`, `core/wasser.js` |
| Fahren lernen | 60 Rennwagen (Handy: 30) mit sieben Abstandsfühlern lernen per Evolution fahren, erst in die Wand, dann mit Vollgas; drei Strecken, Mitfahren per Klick | `worlds/rennen.js`, `core/rennwagen.js`, `core/renn-worker.js` |
| Raumzeit | Schwarzes Loch, Lichtwege nach Schwarzschild | `worlds/loch.js` |
| Kino | ein Tag am Matterhorn aus amtlichen Höhendaten, mit Regiepult | `worlds/alpen.js` |
| Ich | Film in sieben Bildern: was in einem Sprachmodell passiert, bevor es antwortet | siehe unten |
| Schluss | die Punkte vom Anfang werden zum Logo, das über dem Rand eines Planeten aufgeht | `worlds/kosmos.js` |

## Der Film «Ich»

Sieben Abschnitte, die in der Leiste als ein Kapitel zählen (`data-teil="ich"`). Welten mit `film = true` blenden weich ineinander über. «Automatisch scrollen mit Musik» lässt das Kapitel von selbst weiterrollen. Klick ins Bild, Leertaste oder die kleine Taste unten rechts halten es an, «Weiter» macht an derselben Stelle weiter. Eigenes Scrollen hält es ebenfalls an. Das Scrollen folgt der Uhr der Musik: `core/schnitt.js` legt für jeden Takt fest, welche Stelle zu sehen ist (54 Takte zu 2.909 Sekunden, rund 2:40 Minuten), und bei jedem Bassschlag zuckt das Bild kurz mit.

| Bild | Was man sieht | Datei |
| --- | --- | --- |
| Tafel | die Frage in Kreide, zerlegt in Stücke, Nummern und die ersten Zahlen | `worlds/tafel.js`, `core/kreide.js` |
| Gebirge | Matterhorn aus Sätzen, Lichtspuren laufen das echte Gefälle hinab; auf den Wegweisern erfindet ein Netz, das gerade lernt, Ortsnamen in der gewählten Sprache | `worlds/gebirge.js`, `core/namen.js`, `core/namen-worker.js`, `data/orte-*.txt` |
| Wolke | 40 000 Wortstücke, Nähe zu «Liebe», Rechnen mit Wörtern | `worlds/wolke.js` |
| Webstuhl | Aufmerksamkeit in 36 Schichten als Gewebe, ein Wort lässt sich tauschen | `worlds/webstuhl.js` |
| Wort | Baum der möglichen nächsten Wörter, mit Würfeln und Temperatur | `worlds/wort.js` |
| Abend | fünf Zeilen Programm schalten einen Sonnenuntergang ein: räumliche Wolken, vier Bergketten, Segelboote und Gänse, dann die Antwort | `worlds/abend.js`, `core/flug.js` |
| Morgen | Flug durch den Nebel in den Sonnenaufgang am Matterhorn, mit Schneefahne und Lawinen, aus denselben Höhendaten | `worlds/morgen.js`, `core/gelaende.js` |

Die Zahlen stammen aus Qwen3-4B (Variante «Heretic», Apache-2.0) und wurden einmal vorab gerechnet: `data/ich-*.json` (Stücke, Zahlen, Aufmerksamkeit), `data/baum-*.json` (nächste Wörter), `data/wolke*` (Karte und Ähnlichkeiten). Vier Dinge sind ausgewählt oder vereinfacht: Die Sätze im Webstuhl wurden so gewählt, dass die Antwort deutlich kippt. Im Webstuhl und im Wortbaum fehlen unsinnige und fremdsprachige Stücke. Die Nachbarn von «Liebe» und die Rechnung mit Wörtern nutzen die fastText-Vektoren des Kapitels «Sprache», damit jede Sprache nur eigene Wörter zeigt. Die griechische Punktwolke ordnet sich um das englische «love», weil das Modell griechische Wörter in Stücke zerlegt.

Die Musik ist ein eigenes Stück für Synthesizer und entsteht live in `core/partitur.js`: Das Scrollen wählt die Stelle, der Takt läuft von selbst. Auf der veröffentlichten Seite gibt es keine Audiodateien.

Zum Ansehen auf dem eigenen Rechner kann eine fertige Tonspur unter `assets/ton/` liegen (`film-rund.mp3` entschärft, `film.mp3` Original). `core/tonspur.js` lädt sie nur auf localhost, und `.gitignore` hält sie aus dem Repo heraus. Das eigene Stück hört man dort mit `?musik=eigen`.

## Fahren lernen

`core/rennwagen.js` enthält Strecken, Fahrphysik, Netz und Evolution und läuft unverändert im Worker (Training, viel schneller als in Echtzeit) und auf der Seite (die Rennen, die man sieht). Ein Netz bekommt zehn Werte: sieben Abstände zur Wand, Tempo, Drehung und Rutschen. Heraus kommen Lenkung und Gas oder Bremse. Pro Generation fahren 120 Autos, bewertet wird nur die gefahrene Strecke. Nach rund 50 Generationen fahren sie auf dem Rundkurs etwa 250 km/h im Schnitt. Eine neue Strecke braucht nur Stützpunkte in `PLAENE` und einen Knopf mit `data-strecke`; sie muss auf den ersten 90 Metern gerade sein, dort steht das Feld.

## Bilder aus Rauschen

`worlds/rauschen.js` rechnet ein kleines mit Flow Matching trainiertes Netz Schicht für Schicht in Texturen auf der Grafikkarte. Jeder Punkt hat drei Zahlen für den Ort und drei für die Farbe. In 28 Schritten entsteht zuerst die Form, dann die Farbe; alle Zwischenstände bleiben gespeichert, darum läuft das Bild beim Zurückscrollen wieder auseinander. Die Werte liegen in `data/rauschen.bin` (463 894 Zahlen, halbe Genauigkeit), Aufbau und Zeitpläne in `data/rauschen.json`. Trainiert wurde einmal vorab an Punktwolken der eigenen Szenen und des Matterhorns, in neunzehn Farben, von denen sieben zur Wahl stehen.

## KI-Schilder

Jedes Kapitel trägt oben ein Schild (`<details class="ki">`): welches Gebiet der KI man sieht, was gezeigt wird, was daran wirklich KI ist und die Quellen. Wo etwas Physik oder normale Programmierung ist, steht das auch so da. Quellenlinks (`data-eigen`) werden nicht übersetzt.

## Forschung

Jede Zahl im Kapitel hat neben sich einen Link zur Quelle. Wer eine Zahl ändert, prüft sie dort nach und passt den Satz in allen vier Sprachen an. Beim Laborhaufen und bei der Proteinwolke steht jeder Punkt für gleich viele Formen (2 000, auf dem Handy 5 000), damit der Vergleich stimmt. Lunge, Punktmuster und Schriftrolle sind Zeichnungen aus dem Programm, keine Messdaten.

## Ton

`core/ton.js` mischt alles zusammen, der Regler neben dem Ton-Knopf steuert die Lautstärke und startet bei 70 Prozent. Motor und Rennwagen rechnet ein Audio-Worklet (`core/motorklang.js`) Zündung für Zündung, `core/auto.js` füttert es mit Drehzahl, Last und Ladedruck. Es gibt keine Aufnahmen.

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

**Sparstufen für schwache Grafikchips** (`stufe()` in `core/buehne.js`): Stufe 1 halbiert die Kantenglättung und rechnet den Lichtschein gröber, Stufe 2 schaltet die Kantenglättung ab und halbiert die Schritte in Wolken und Nebel. Erkennt die Bühne eine im Prozessor eingebaute Grafik, beginnt sie mit Stufe 1. Shader mit teuren Schleifen lesen dafür `stage.uSpar` (Anteil der Schritte). Zum Anschauen in der Konsole: `__buehne.stufe(2)`.

### Rundgang im Code

Wer den Code zum ersten Mal anschaut, kommt in dieser Reihenfolge am besten durch:

1. **`index.html`**: jedes Kapitel ist ein `<section class="welt" data-welt="…">`. `data-welt` nennt die Datei in `worlds/`, `--h` die Scrollhöhe. Darin liegen die Texte als `.schritt`, `data-von` und `data-bis` sagen, von wo bis wo im Kapitel (0 bis 1) sie zu sehen sind.
2. **`assets/js/app.js`**: verbindet alles, also Kapitelleiste, Texte, Ton-Knopf und das automatische Scrollen (`filmStart`, `filmStopp`, `filmWeiter`).
3. **`assets/js/core/buehne.js`**: die Bühne. Lädt die Welten, zeichnet sie, blendet über und regelt die Auflösung.
4. **`assets/js/core/welt.js`**: die Vorlage, von der jede Welt erbt. `init()` baut die Szene einmal auf, `update()` läuft bei jedem Bild.
5. **`assets/js/worlds/loch.js`**: eine der kürzeren Welten und darum ein guter Einstieg. Danach `abend.js`: Die fünf Zeilen in `ZEILE` stehen genau so auf der Seite und im Programm, `ERKLAERT` enthält die Erklärungen dazu.

Der lange Text in Backticks (`` ` ``) mit `void main()` ist GLSL, die Sprache der Grafikkarte. Er wird für jeden Bildpunkt gerechnet.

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
- **Rechnen mit Wörtern im Film:** jede Sprache hat eigene Wörter und Vektoren (`data/worte*.json` und `.bin`).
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

Höhenmodell und Luftbild © swisstopo. Gelände in Italien: Terrain Tiles auf AWS (Mapzen, enthält Copernicus-Daten). Gebäude und Bahn © OpenStreetMap-Mitwirkende (ODbL). Küsten und Städte: Natural Earth. Protein: PDB 1EMA. Wortvektoren: fastText (CC BY-SA 3.0). Sprachmodell für den Film: Qwen3-4B (Apache-2.0). Zeichnungen: Quick, Draw! (CC BY 4.0), Herzen und Zeichen aus HASYv2 (Martin Thoma, ODbL). Oberflächen: Poly Haven (CC0). Three.js (MIT), MediaPipe (Apache-2.0), Mona Sans und Roboto Flex (SIL OFL).

© 2026 Kapprompt, ein Projekt von Gian Kappeler
