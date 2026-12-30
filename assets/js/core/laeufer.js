/* Körper, Physik und kleines neuronales Netz der Vierbeiner. Laufen und Schwimmen. Rechnet im Worker (Training) und auf der Seite (Anzeige) mit demselben Code.
   Ebene Physik: 11 Massepunkte, 11 Stäbe, 8 Motoren. Punkte: 0 Hüfte, 1 Schulter, 2 Rücken, dann je Bein Knie und Fuss. */
export const N = 11, STEP = 1 / 60, SUB = 8;
/* Bauplan je Tierart: Rumpflänge, Ober- und Unterschenkel, dritter Rumpfpunkt (Schwerpunkt oben), Massen, Ruhewinkel, Motorkraft, Tempo der inneren Uhr */
const art = (o) => {
  o.RA = Math.hypot(o.LB / 2 + o.RX, o.RY);
  o.RB = Math.hypot(o.LB / 2 - o.RX, o.RY);
  o.hoch = o.LO * Math.cos(o.H[0]) + o.LU * Math.cos(o.H[0] + o.K[0]);
  o.SL = Float64Array.from([o.LB, o.RA, o.RB, ...Array(4).fill([o.LO, o.LU]).flat()]);
  o.WF = Float64Array.from([1 / o.M[0], 1 / o.M[1], 1 / o.M[2], ...Array(4).fill([1 / o.M[3], 1 / o.M[4]]).flat()]);
  return o;
};
export const ARTEN = {
  reh: art({
    LB: .9,
    LO: .36,
    LU: .37,
    RX: 0,
    RY: .2,
    M: [3, 3.4, 3, .55, .35],
    H: [.30, .30, -.34, -.34],
    K: [-.62, -.62, .62, .62],
    kraft: 1,
    daempf: 1,
    uhr: 1,
    bauch: .15,
    paddel: 95,
    bug: 7
  }),
  dackel: art({
    LB: .84,
    LO: .165,
    LU: .175,
    RX: .04,
    RY: .1,
    M: [2.6, 3.2, 2.4, .28, .18],
    H: [.42, .42, -.40, -.40],
    K: [-.80, -.80, .74, .74],
    kraft: .46,
    daempf: .30,
    uhr: 1.35,
    bauch: .115,
    paddel: 150,
    bug: 5
  }),
  giraffe: art({
    LB: .86,
    LO: .56,
    LU: .60,
    RX: .20,
    RY: .42,
    M: [3.2, 3.6, 2.4, .7, .45],
    H: [.24, .24, -.26, -.26],
    K: [-.48, -.48, .48, .48],
    kraft: 1.75,
    daempf: 2.2,
    uhr: .80,
    bauch: .19,
    paddel: 80,
    bug: 10
  }),
};
export const BODEN = { bahn: { g: 9.81, mu: .95 }, eis: { g: 9.81, mu: .13 }, mond: { g: 1.62, mu: .8 }, wasser: { g: 9.81, mu: .3, tief: 1.7 } };
/* Wasser: Spiegel bei y = 0, der Grund liegt tief darunter. Auftrieb trägt den Rumpf, die Beine sinken fast. Widerstand wirkt quer zum Bein viel stärker als längs: Daraus entsteht der Schub beim Paddeln. Hufe und Pfoten spreizen sich beim Zurückstossen und falten sich beim Vorholen, darum bremst der Weg nach vorn nur zu einem Fünftel. */
const LAGE = .10;
const DT = STEP / SUB,
  SA = Int8Array.from([0, 0, 1, 0, 3, 0, 5, 1, 7, 1, 9]),
  SB = Int8Array.from([1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
/* Netz: je eines für Vorder- und Hinterbeine, links und rechts teilen es sich. 11 Eingänge, 8 versteckte Neuronen, 2 Ausgänge */
const EIN = 11, HID = 8, NETZ = (EIN + 1) * HID + (HID + 1) * 2;
export const GENE = NETZ * 2 + 3;
export class Tier {
  constructor(a = 'reh') {
    this.A = ARTEN[a];
    this.x = new Float64Array(N);
    this.y = new Float64Array(N);
    this.vx = new Float64Array(N);
    this.vy = new Float64Array(N);
    this.px = new Float64Array(N);
    this.py = new Float64Array(N);
    this.kon = new Float64Array(4);
    this.soll = new Float64Array(8);
    this.h = new Float64Array(HID);
    this.start();
  }
  start(neig = 0, B = null) {
    const { x, y } = this,
      { LB, LO, LU, RX, RY, hoch, H: H0, K: K0 } = this.A,
      c = Math.cos(neig),
      s = Math.sin(neig);
    this.vx.fill(0);
    this.vy.fill(0);
    this.kon.fill(1);
    this.t = 0;
    this.ph = 0;
    this.tot = false;
    this.arbeit = 0;
    this.wipp = 0;
    this.liegt = 0;
    x[0] = -LB / 2 * c;
    y[0] = hoch - LB / 2 * s;
    x[1] = LB / 2 * c;
    y[1] = hoch + LB / 2 * s;
    x[2] = RX * c - RY * s;
    y[2] = hoch + RX * s + RY * c;
    for (let l = 0; l < 4; l++) {
      const r = l < 2 ? 0 : 1, a = H0[l], b = a + K0[l], k = 3 + l * 2;
      x[k] = x[r] + Math.sin(a) * LO;
      y[k] = y[r] - Math.cos(a) * LO;
      x[k + 1] = x[k] + Math.sin(b) * LU;
      y[k + 1] = y[k] - Math.cos(b) * LU;
      this.soll[l * 2] = H0[l];
      this.soll[l * 2 + 1] = K0[l];
    }
    let m = 9;
    for (let l = 0; l < 4; l++) m = Math.min(m, y[4 + l * 2]);
    if (B?.tief) m = hoch + LAGE;
    for (let i = 0; i < N; i++) y[i] -= m;
    if (B?.tief) this.kon.fill(0);
    return this;
  }
  get weg() { return (this.x[0] + this.x[1]) / 2; }
  get neigung() { return Math.atan2(this.y[1] - this.y[0], this.x[1] - this.x[0]); }
  /* ein Bild = 1/60 s: Netz fragen, dann acht kleine Physikschritte */
  schritt(g, B) {
    const { x, y, vx, vy, px, py, kon, soll, h } = this,
      { LB, LO, LU, SL, WF, H: H0, K: K0, kraft, daempf, uhr, bauch, hoch, paddel, bug } = this.A,
      tief = B.tief || 0,
      KA = 95 * kraft,
      KB = 75 * kraft,
      DA = 2.6 * daempf,
      DB = 1.5 * daempf,
      MA = (this.tot ? 3 : 34) * kraft,
      MB = (this.tot ? 2.5 : 28) * kraft,
      th = this.neigung,
      w = ((vy[1] - vy[0]) * Math.cos(th) - (vx[1] - vx[0]) * Math.sin(th)) / LB,
      vor = (vx[0] + vx[1]) / 2,
      auf = (vy[0] + vy[1]) / 2,
      hoehe = ((y[0] + y[1]) / 2 / hoch - (tief ? -LAGE / hoch : .92)) * .68;
    this.ph += (1.7 + 1.1 * Math.tanh(g[GENE - 3])) * uhr * 2 * Math.PI * STEP;
    const ver = Math.PI * (.5 + Math.tanh(g[GENE - 2])), lr = Math.PI * (1 + .5 * Math.tanh(g[GENE - 1]));
    for (let l = 0; l < 4; l++) {
      const o = l < 2 ? 0 : NETZ,
        r = l < 2 ? 0 : 1,
        k = 3 + l * 2,
        p = this.ph + (l & 1 ? lr : 0) + (l < 2 ? 0 : ver),
        a = Math.atan2(x[k] - x[r], y[r] - y[k]),
        b = Math.atan2(x[k + 1] - x[k], y[k] - y[k + 1]);
      const e0 = Math.sin(p) * 1.4,
        e1 = Math.cos(p) * 1.4,
        e2 = th * 2.5,
        e3 = w * .35,
        e4 = vor * .5,
        e5 = auf * .8,
        e6 = hoehe * 5,
        e7 = (a - th - H0[l]) * 1.2,
        e8 = (b - a - K0[l]) * 1.2,
        e9 = kon[l],
        e10 = Math.sin(p * 2);
      let q = o;
      for (let j = 0; j < HID; j++, q += EIN + 1) h[j] = Math.tanh(g[q] * e0 + g[q + 1] * e1 + g[q + 2] * e2 + g[q + 3] * e3 + g[q + 4] * e4 + g[q + 5] * e5 + g[q + 6] * e6 + g[q + 7] * e7 + g[q + 8] * e8 + g[q + 9] * e9 + g[q + 10] * e10 + g[q + 11] * .5);
      for (let m = 0; m < 2; m++) {
        let s = g[q + HID] * .3;
        for (let j = 0; j < HID; j++) s += g[q + j] * h[j];
        q += HID + 1;
        const z = (m ? K0[l] : H0[l]) + Math.tanh(s) * (m ? .62 : .72), i = l * 2 + m;
        this.wipp += Math.abs(z - soll[i]);
        soll[i] += (z - soll[i]) * .45;
      }
    }
    const G = B.g, mu = B.mu;
    kon.fill(0);
    for (let n = 0; n < SUB; n++) {
      const dx = x[1] - x[0],
        dy = y[1] - y[0],
        ph = Math.atan2(dy, dx),
        nx = -dy / LB,
        ny = dx / LB,
        om = ((vx[1] - vx[0]) * nx + (vy[1] - vy[0]) * ny) / LB;
      for (let i = 0; i < N; i++) vy[i] -= G * DT;
      for (let l = 0; l < 4; l++) {
        const r = l < 2 ? 0 : 1,
          k = 3 + l * 2,
          f = k + 1,
          ax = (x[k] - x[r]) / LO,
          ay = (y[k] - y[r]) / LO,
          bx = (x[f] - x[k]) / LU,
          by = (y[f] - y[k]) / LU,
          a = Math.atan2(ax, -ay),
          b = Math.atan2(bx, -by);
        const wa = ((vx[k] - vx[r]) * -ay + (vy[k] - vy[r]) * ax) / LO, wb = ((vx[f] - vx[k]) * -by + (vy[f] - vy[k]) * bx) / LU;
        let t1 = KA * (soll[l * 2] - (a - ph)) - DA * (wa - om),
          t2 = KB * (soll[l * 2 + 1] - (b - a)) - DB * (wb - wa);
        t1 = t1 > MA ? MA : t1 < -MA ? -MA : t1;
        t2 = t2 > MB ? MB : t2 < -MB ? -MB : t2;
        this.arbeit += (Math.abs(t1 * (wa - om)) + Math.abs(t2 * (wb - wa))) * DT;
        const fa = (t1 - t2) / LO * DT, fb = t2 / LU * DT, ft = t1 / LB * DT; // Drehmomente als Kräftepaare, Gegenmoment auf den Rumpf
        vx[k] += -ay * fa * WF[k];
        vy[k] += ax * fa * WF[k];
        vx[r] -= -ay * fa * WF[r];
        vy[r] -= ax * fa * WF[r];
        vx[f] += -by * fb * WF[f];
        vy[f] += bx * fb * WF[f];
        vx[k] -= -by * fb * WF[k];
        vy[k] -= bx * fb * WF[k];
        vx[1] -= nx * ft * WF[1];
        vy[1] -= ny * ft * WF[1];
        vx[0] += nx * ft * WF[0];
        vy[0] += ny * ft * WF[0];
      }
      if (tief) {
        for (let i = 0; i < N; i++) {
          const q = i < 2 ? bauch : i < 3 ? .12 : .05, s = Math.min(1, (q - y[i]) / (2 * q));
          if (s <= 0) continue;
          vy[i] += G * (i < 2 ? 1.86 : i < 3 ? 1.1 : .9) * s * DT;
          if (i < 3) {
            vx[i] /= 1 + bug * s * Math.abs(vx[i]) * WF[i] * DT;
            vy[i] /= 1 + bug * s * (5 * Math.abs(vy[i]) + 1.2) * WF[i] * DT;
          }
        }
        for (let s = 3; s < 11; s++) {
          const a = SA[s],
            b = SB[s],
            qx = (y[a] - y[b]) / SL[s],
            qy = (x[b] - x[a]) / SL[s],
            c = paddel * SL[s] * .5 * DT * (s & 1 ? .7 : 1.3);
          for (const e of s & 1 ? [b] : [a, b]) {
            if (y[e] > 0) continue;
            const v = vx[e] * qx + vy[e] * qy, f = c * (v * qx < 0 ? 1 : .22) * Math.abs(v) * WF[e], d = v * f / (1 + f);
            vx[e] -= d * qx;
            vy[e] -= d * qy;
          }
        }
      }
      for (let i = 0; i < N; i++) {
        px[i] = x[i];
        py[i] = y[i];
        x[i] += vx[i] * DT;
        y[i] += vy[i] * DT;
      }
      for (let it = 0; it < 4; it++) {
        for (let s = 0; s < 11; s++) {
          const a = SA[s],
            b = SB[s],
            ex = x[b] - x[a],
            ey = y[b] - y[a],
            d = Math.sqrt(ex * ex + ey * ey),
            c = (d - SL[s]) / (d * (WF[a] + WF[b]));
          x[a] += ex * c * WF[a];
          y[a] += ey * c * WF[a];
          x[b] -= ex * c * WF[b];
          y[b] -= ey * c * WF[b];
        }
        for (let i = 0; i < N; i++) {
          const r = (i < 2 ? bauch : i < 3 ? .04 : i & 1 ? .03 : 0) - tief;
          if (y[i] < r) {
            const t = (r - y[i]) * mu, d = x[i] - px[i];
            y[i] = r;
            x[i] = Math.abs(d) <= t ? px[i] : x[i] - Math.sign(d) * t;
            if (i > 3 && !(i & 1)) kon[(i - 4) >> 1] = 1;
            else if (i < 3) this.liegt++;
          }
        }
      }
      for (let i = 0; i < N; i++) { vx[i] = (x[i] - px[i]) / DT; vy[i] = (y[i] - py[i]) / DT; }
    }
    this.t += STEP;
    if (this.liegt > 6 || Math.abs(th) > 1.15) this.tot = true;
  }
  stoss(vx, vy) { for (let i = 0; i < 3; i++) { this.vx[i] += vx; this.vy[i] += vy; } }
}
/* Bewertung eines Versuchs: weit kommen, aufrecht bleiben, wenig zappeln */
export function versuch(T, g, B, dauer, stoss, neig) {
  T.start(neig, B);
  const n = Math.round(dauer / STEP);
  let schief = 0, tief = 0;
  for (let i = 0; i < n && !T.tot; i++) {
    if (stoss && i === (n >> 1)) T.stoss(stoss, Math.abs(stoss) * .3);
    T.schritt(g, B);
    schief += Math.abs(T.neigung);
    if (!B.tief) tief += Math.max(0, .72 - (T.y[0] + T.y[1]) / 2 / T.A.hoch) * .69;
  }
  T.punkte = Math.min(T.weg, dauer * 4.2) + T.t * .35 - (T.tot ? 1 : 0) - (T.arbeit * .0022 / T.A.kraft + T.wipp * .0035) * (B.tief ? .3 : 1) - schief * .012 - tief * .06;
  return T.punkte;
}
/* Evolutionsstrategie mit eigener Schrittweite je Gen (sep-CMA-ES) */
export class Evolution {
  constructor(saat = 1, pop = 48, tier = 'reh') {
    const n = GENE;
    this.s = saat >>> 0 || 1;
    this.pop = pop;
    this.mu = pop >> 1;
    this.w = Array.from({ length: this.mu }, (_, i) => Math.log(this.mu + .5) - Math.log(i + 1));
    const q = this.w.reduce((a, b) => a + b);
    this.w = this.w.map((v) => v / q);
    this.me = 1 / this.w.reduce((a, b) => a + b * b, 0);
    this.m = new Float64Array(n);
    this.C = new Float64Array(n).fill(1);
    this.sig = .45;
    this.ps = new Float64Array(n);
    this.pc = new Float64Array(n);
    this.cs = (this.me + 2) / (n + this.me + 5);
    this.ds = 1 + 2 * Math.max(0, Math.sqrt((this.me - 1) / (n + 1)) - 1) + this.cs;
    this.cc = (4 + this.me / n) / (n + 4 + 2 * this.me / n);
    const f = (n + 2) / 3;
    this.c1 = Math.min(.5, f * 2 / ((n + 1.3) ** 2 + this.me));
    this.cm = Math.min(.5, f * 2 * (this.me - 2 + 1 / this.me) / ((n + 2) ** 2 + this.me));
    this.chi = Math.sqrt(n) * (1 - 1 / (4 * n));
    this.gen = 0;
    this.Z = Array.from({ length: pop }, () => new Float64Array(n));
    this.T = new Tier(tier);
    this.best = null;
  }
  r() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  n() { return Math.sqrt(-2 * Math.log(1 - this.r())) * Math.cos(2 * Math.PI * this.r()); }
  probe(z, k = 1) {
    const g = new Float64Array(GENE);
    for (let i = 0; i < GENE; i++) g[i] = this.m[i] + this.sig * k * Math.sqrt(this.C[i]) * z[i];
    return g;
  }
  generation(B, dauer) {
    const n = GENE, L = [], st = this.gen > 12 ? (this.r() - .4) * 1.6 : 0, ne = (this.r() - .5) * .12;
    for (let k = 0; k < this.pop; k++) {
      const z = this.Z[k];
      for (let i = 0; i < n; i++) z[i] = k & 1 ? -this.Z[k - 1][i] : this.n();
      const g = this.probe(z), p = versuch(this.T, g, B, dauer, st, ne);
      L.push({ z, g, p, weg: this.T.weg, tot: this.T.tot });
    }
    L.sort((a, b) => b.p - a.p);
    let ps = 0;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let k = 0; k < this.mu; k++) v += this.w[k] * L[k].z[i];
      y[i] = v;
      const d = Math.sqrt(this.C[i]);
      this.m[i] += this.sig * d * v;
      this.ps[i] = (1 - this.cs) * this.ps[i] + Math.sqrt(this.cs * (2 - this.cs) * this.me) * v;
      ps += this.ps[i] ** 2;
    }
    ps = Math.sqrt(ps);
    const hs = ps / Math.sqrt(1 - (1 - this.cs) ** (2 * (this.gen + 1))) < (1.4 + 2 / (n + 1)) * this.chi ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt(this.C[i]);
      this.pc[i] = (1 - this.cc) * this.pc[i] + hs * Math.sqrt(this.cc * (2 - this.cc) * this.me) * d * y[i];
      let v = 0;
      for (let k = 0; k < this.mu; k++) v += this.w[k] * L[k].z[i] ** 2;
      this.C[i] = (1 - this.c1 - this.cm) * this.C[i] + this.c1 * this.pc[i] ** 2 + this.cm * this.C[i] * v;
    }
    this.sig *= Math.exp(Math.min(.6, this.cs / this.ds * (ps / this.chi - 1)));
    this.sig = Math.min(1.2, Math.max(.04, this.sig));
    this.gen++;
    return L;
  }
}
