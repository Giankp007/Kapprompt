/* Fertige Tonspur zum Film. Sie liegt nur auf dem eigenen Rechner; ohne sie spielt die Partitur aus partitur.js auf demselben Taktraster.
   Im Film läuft sie nach Schnittplan, beim Scrollen von Hand wählt jede Szene ihren Abschnitt, gewechselt wird immer auf dem Schlag. */
import { TAKT } from './schnitt.js';
const ERSTER = .617,
  LOKAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname),
  DATEI = (n) => new URL(`../../ton/${n}.mp3`, import.meta.url); // Zeit des ersten Taktes in der Aufnahme
/* Reihenfolge der Abschnitte im Film, in Takten der Aufnahme: der dichte und der laute Teil laufen doppelt, damit man alles lesen kann */
const FOLGE = [[0, 14], [6, 26], [18, 26], [22, 34.6]];
/* Bassschläge der Aufnahme in Sekunden, gemessen. Auf ihnen zuckt das Bild */
const SCHLAEGE = [52.26, 52.98, 54.07, 54.8, 55.89, 56.44, 56.98, 57.71, 58.8, 59.88, 60.62, 61.71, 62.25, 63.53, 64.62, 65.7, 66.43, 67.52, 68.07, 68.61, 69.35, 70.44, 71.53, 72.25, 73.34, 73.89, 74.43, 75.16, 76.25, 76.52, 76.8, 77.35, 78.07, 79.16, 79.44, 79.7, 80.25, 80.98, 82.07, 82.35, 82.62, 83.16, 83.88, 84.25, 84.97, 85.25, 85.53, 86.08, 87.89, 88.17, 88.43, 88.98, 89.7, 90.79, 91.07, 91.35, 91.89, 92.61, 93.31, 93.7, 93.98, 94.25, 94.8, 95.53, 96.62, 96.9, 97.16, 97.71, 98.43],
  GROSS = { 52.98: 2, 64.62: 1.6, 76.25: 2, 87.89: 2.2 };
const zone = (id, p) => ({
  ich: [0, 6],
  'ich-lernen': [6, 14],
  'ich-orte': [6, 14],
  'ich-schichten': p > .665 ? [18, 26] : p > .46 ? [15, 18] : [6, 14],
  'ich-wort': [18, 22],
  'ich-abend': p > .80 ? [0, 4] : p > .515 ? [22, 26] : [18, 22],
  'ich-morgen': p > .365 ? [26, 34] : p > .12 ? [15, 18] : [0, 4],
  ende: p < .5 ? [30, 34] : null
}[id]);

export class Tonspur {
  constructor(ton) {
    this.ton = ton;
    this.c = ton.ctx;
    this.aus = this.c.createGain();
    this.aus.gain.value = 0;
    this.aus.connect(ton.direkt);
    this.B = {};
    this.wahl = 'film-rund';
    this.lauf = null;
    this.fertig = LOKAL ? this.laden('film-rund').then((d) => d || this.laden(this.wahl = 'film')) : Promise.resolve();
  }
  /* Zum Vergleichen auf dem eigenen Rechner: entschärfte Aufnahme, Original oder das eigene Stück */
  get b() { return this.B[this.wahl]; }
  get da() { return !!this.b; }
  async nimm(w) {
    if (w !== 'eigen' && !this.B[w]) await this.laden(w);
    this.halt();
    this.wahl = w;
  }
  async laden(n) {
    try {
      const r = await fetch(DATEI(n));
      if (!r.ok) return false;
      this.B[n] = await this.c.decodeAudioData(await r.arrayBuffer());
      return true;
    } catch {
      return false;
    }
  }
  /* Ein Stück ab Takt j zur Zeit t, mit kurzer Blende; das vorige hört dort auf */
  stueck(j, t, bis) {
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), B = .014, ab = ERSTER + j * TAKT;
    s.buffer = this.b;
    s.connect(g).connect(this.aus);
    const v = ab > .05 ? B : 0, los = Math.max(c.currentTime, t - v);
    g.gain.setValueAtTime(v ? 0 : 1, los);
    if (v) g.gain.linearRampToValueAtTime(1, Math.max(t, los + B));
    s.start(los, Math.max(0, ab - v + los - (t - v)));
 /* zu spät dran: mittendrin einsteigen, der Takt bleibt */ if (this.lauf) {
      const { g: h, s: a } = this.lauf;
      const w = Math.max(t, c.currentTime + .003);
      h.gain.setValueAtTime(1, w - .002);
      h.gain.linearRampToValueAtTime(0, w + B);
      a.stop(w + B + .01);
    }
    const e = bis ? ERSTER + bis * TAKT : 1e9;
    for (const x of SCHLAEGE) if (x >= ab - .02 && x < e - .02) this.ton.schlaege.push([t + x - ab, GROSS[x] || .8]);
    this.lauf = { s, g, j, t, bis };
    return this.lauf;
  }
  still(t = this.c.currentTime) {
    if (this.lauf) {
      this.lauf.s.stop(t + .6);
      this.lauf = null;
    }
    this.plan = null;
    this.ton.schlaege = this.ton.schlaege.filter((x) => x[0] < t);
  }
  halt() {
    const t = this.c.currentTime;
    this.aus.gain.cancelScheduledValues(0);
    this.aus.gain.setTargetAtTime(0, t, .06);
    if (this.lauf) {
      try {
        this.lauf.s.stop(t + .4);
      } catch { }
      this.lauf = null;
    }
    this.plan = null;
    this.ton.schlaege = this.ton.schlaege.filter((x) => x[0] < t);
  }
  film(t0, sanft) {
    this.still();
    this.aus.gain.cancelScheduledValues(0);
    this.aus.gain.setTargetAtTime(1, this.c.currentTime, sanft ? .09 : .02);
    this.plan = { t0, i: 0, J: 0 };
  }
  schritt(id, p) {
    const t = this.c.currentTime, P = this.plan;
    if (P) {
      while (P.i < FOLGE.length) {
        const [a, b] = FOLGE[P.i], z = P.t0 + P.J * TAKT;
        if (z > t + 1.5) break;
        if (z + (b - a) * TAKT > t) this.stueck(P.i ? a : -ERSTER / TAKT, P.i ? z : P.t0 - ERSTER, b);
        P.J += b - a;
        P.i++;
      }
      return true;
    }
    const z = zone(id, p);
    if (z === undefined || (z === null && !this.lauf)) {
      if (this.lauf) {
        this.aus.gain.setTargetAtTime(0, t, .5);
        this.still(t + 1.5);
      }
      return false;
    }
    if (z === null) {
      this.aus.gain.setTargetAtTime(0, t, 1.1);
      if (this.aus.gain.value < .01) this.still();
      return true;
    }
    this.aus.gain.setTargetAtTime(1, t, .15);
    const L = this.lauf;
    if (!L) {
      this.stueck(z[0], t + .06, z[1]);
      return true;
    }
    if (L.t > t) return true;
    const j = L.j + (t - L.t) / TAKT,
      drin = j >= z[0] - .02 && j < z[1],
      ziel = drin ? z[1] : Math.ceil(j * 4 + .1) / 4,
      wann = L.t + (ziel - L.j) * TAKT;
    if (wann < t + .12) {
      this.ton.schlaege = this.ton.schlaege.filter((x) => x[0] < wann);
      this.stueck(z[0], Math.max(wann, t + .02), z[1]);
    }
    return true;
  }
  /* Klänge aus den Szenen auf die Tonart der Aufnahme ziehen: gis-Moll */
  rein(f) {
    const m = 69 + 12 * Math.log2(f / 440);
    let b = m, w = 99;
    for (let k = Math.round(m) - 2; k <= m + 2; k++) if ([1, 3, 4, 6, 8, 10, 11].includes(k % 12) && Math.abs(k - m) < w) {
      w = Math.abs(k - m);
      b = k;
    }
    return 440 * 2 ** ((b - 69) / 12);
  }
}
