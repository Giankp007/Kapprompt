/* Strecke, Auto und kleines neuronales Netz der Rennwagen. Rechnet im Worker (Training) und auf der Seite (Anzeige) mit demselben Code.
   Jedes Auto kennt nur sieben Abstände zur Wand, sein Tempo, seine Drehung und wie stark es rutscht. Von der Strecke weiss es nichts.
   Einheit: Meter und Sekunden. */
export const DT = 1 / 60, FUEHLER = [-1.35, -.70, -.28, 0, .28, .70, 1.35], WEIT = 140, HALB = 7.5, VMAX = 112;
const EIN = 10, HID = 12;
export const GENE = (EIN + 1) * HID + (HID + 1) * 2;
/* Stützpunkte der Mittellinie, im Uhrzeigersinn von oben gesehen */
const PLAENE = {
  ring: [[-250, 168], [-120, 172], [20, 172], [160, 168], [262, 140], [296, 74], [250, 18], [168, 4], [104, -28], [118, -84], [196, -104], [282, -128], [292, -194], [220, -230], [110, -222], [20, -186], [-46, -124], [-96, -60], [-160, -46], [-196, -96], [-222, -164], [-290, -196], [-360, -160], [-378, -70], [-374, 40], [-340, 130]],
  oval: [[-130, 120], [0, 126], [140, 120], [246, 70], [262, -20], [214, -98], [120, -128], [0, -122], [-120, -128], [-216, -98], [-262, -20], [-240, 74]],
  pass: [[-170, 160], [-60, 166], [40, 152], [66, 104], [20, 74], [-70, 82], [-128, 52], [-104, 10], [-20, 12], [70, 28], [150, 86], [212, 142], [264, 104], [246, 34], [180, -14], [92, -44], [70, -92], [130, -120], [218, -108], [262, -152], [200, -196], [60, -186], [-60, -170], [-110, -118], [-50, -72], [-94, -36], [-190, -52], [-236, -120], [-292, -96], [-286, 10], [-226, 60], [-246, 128]],
};
export function strecke(name) {
  const P = PLAENE[name], n = P.length, roh = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40,
        f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      roh.push([f(0), f(1)]);
    }
  }
  let L = 0;
  const s = [0];
  for (let i = 1; i <= roh.length; i++) {
    const a = roh[i - 1], b = roh[i % roh.length];
    L += Math.hypot(b[0] - a[0], b[1] - a[1]);
    s.push(L);
  }
  const N = Math.round(L / 2),
    h = L / N,
    X = new Float32Array(N),
    Y = new Float32Array(N),
    U = new Float32Array(N),
    V = new Float32Array(N),
    K = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    const z = i * h;
    while (s[j + 1] < z) j++;
    const w = (z - s[j]) / (s[j + 1] - s[j]), a = roh[j], b = roh[(j + 1) % roh.length];
    X[i] = a[0] + (b[0] - a[0]) * w;
    Y[i] = a[1] + (b[1] - a[1]) * w;
  }
  for (let r = 0; r < 3; r++) {
    const x = X.slice(), y = Y.slice();
    for (let i = 0; i < N; i++) {
      let a = 0, b = 0;
      for (let k = -3; k <= 3; k++) {
        a += x[(i + k + N) % N];
        b += y[(i + k + N) % N];
      }
      X[i] = a / 7;
      Y[i] = b / 7;
    }
  }
  for (let i = 0; i < N; i++) {
    const a = (i + 1) % N, b = (i + N - 1) % N, l = Math.hypot(X[a] - X[b], Y[a] - Y[b]);
    U[i] = (X[a] - X[b]) / l;
    V[i] = (Y[a] - Y[b]) / l;
  }
  for (let i = 0; i < N; i++) {
    const a = (i + 1) % N, b = (i + N - 1) % N;
    K[i] = (U[b] * V[a] - V[b] * U[a]) / (2 * h);
  }
  /* Abstand zur Mittellinie auf einem Gitter von einem Meter: daraus lesen die Fühler die Wand ab */
  const R = 26,
    x0 = Math.floor(Math.min(...X)) - R,
    y0 = Math.floor(Math.min(...Y)) - R,
    B = Math.ceil(Math.max(...X)) + R - x0,
    H = Math.ceil(Math.max(...Y)) + R - y0,
    D = new Float32Array(B * H).fill(R),
    I = new Int16Array(B * H);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N,
      ex = X[j] - X[i],
      ey = Y[j] - Y[i],
      l = ex * ex + ey * ey,
      cx = Math.round(X[i] - x0),
      cy = Math.round(Y[i] - y0);
    for (let q = Math.max(0, cy - R); q < Math.min(H, cy + R); q++) for (let p = Math.max(0, cx - R); p < Math.min(B, cx + R); p++) {
      const a = p + x0 - X[i],
        b = q + y0 - Y[i],
        t = Math.max(0, Math.min(1, (a * ex + b * ey) / l)),
        d = Math.hypot(a - ex * t, b - ey * t),
        z = q * B + p;
      if (d < D[z]) {
        D[z] = d;
        I[z] = i;
      }
    }
  }
  const wand = (x, y) => {
    const a = x - x0, b = y - y0;
    if (a < 0 || b < 0 || a >= B - 1 || b >= H - 1) return -9;
    const p = a | 0, q = b | 0, u = a - p, v = b - q, z = q * B + p;
    return HALB - ((D[z] * (1 - u) + D[z + 1] * u) * (1 - v) + (D[z + B] * (1 - u) + D[z + B + 1] * u) * v);
  };
  return {
    name,
    N,
    h,
    L,
    X,
    Y,
    U,
    V,
    K,
    x0,
    y0,
    B,
    H,
    D,
    I,
    R,
    wand,
    ort: (x, y) => {
      const a = Math.round(x - x0), b = Math.round(y - y0);
      return a < 0 || b < 0 || a >= B || b >= H ? 0 : I[b * B + a];
    }
  };
}
/* Ein Feld aus n Autos. Sie sind Geister füreinander, nur die Wand zählt */
export class Feld {
  constructor(S, n) {
    this.S = S;
    this.n = n;
    for (const k of ['x', 'y', 'w', 'vx', 'vy', 'om', 'lenk', 'gas', 'weg', 'v', 'rutsch', 'runden', 'ende']) this[k] = new Float32Array(n);
    this.i0 = new Int32Array(n);
    this.tot = new Uint8Array(n);
    this.f = new Float32Array(n * 7);
    this.h = new Float64Array(HID);
    this.t = 0;
    this.tick = 0;
  }
  start(zufall, lang = 0) {
    const S = this.S;
    this.t = this.tick = 0;
    for (let i = 0; i < this.n; i++) {
      const q = lang ? ((i & 3) - 1.5) * 2.9 + (zufall() - .5) * .8 : (zufall() - .5) * 8,
        r = lang ? Math.round(lang - 2 - (i >> 2) * 2.6) : Math.floor(zufall() * 40);
      this.i0[i] = r;
      this.x[i] = S.X[r] - S.V[r] * q;
      this.y[i] = S.Y[r] + S.U[r] * q;
      this.w[i] = Math.atan2(S.V[r], S.U[r]) + (zufall() - .5) * .08;
      for (const k of ['vx', 'vy', 'om', 'lenk', 'gas', 'weg', 'v', 'rutsch', 'runden', 'ende']) this[k][i] = 0;
      this.tot[i] = 0;
    }
  }
  /* einen Fühler auslegen: in grossen Schritten, solange die Wand sicher weiter weg ist */
  fuehle(x, y, w) {
    const { wand } = this.S, c = Math.cos(w), s = Math.sin(w);
    let d = 0;
    for (let k = 0; k < 40; k++) {
      const z = wand(x + c * d, y + s * d);
      if (z < .12) break;
      d += z;
      if (d > WEIT) return WEIT;
    }
    return d;
  }
  denke(i, g) {
    const f = this.f, h = this.h, o = i * 7, x = this.x[i], y = this.y[i], w = this.w[i];
    for (let k = 0; k < 7; k++) f[o + k] = this.fuehle(x, y, w + FUEHLER[k]);
    const e = E;
    for (let k = 0; k < 7; k++) e[k] = Math.sqrt(f[o + k] / WEIT) * 2 - .8;
    e[7] = this.v[i] / 30 - 1.4;
    e[8] = this.om[i];
    e[9] = this.rutsch[i] * .12;
    let q = 0;
    for (let j = 0; j < HID; j++) {
      let s = g[q + EIN] * .6;
      for (let k = 0; k < EIN; k++) s += g[q + k] * e[k];
      h[j] = Math.tanh(s);
      q += EIN + 1;
    }
    for (let m = 0; m < 2; m++) {
      let s = g[q + HID] * .4;
      for (let j = 0; j < HID; j++) s += g[q + j] * h[j];
      q += HID + 1;
      if (m) this.gas[i] = Math.tanh(s + .35);
      else this.ziel = Math.tanh(s);
    }
    this.lenk[i] += (this.ziel - this.lenk[i]) * .5;
  }
  /* 1/60 Sekunde: Motor, Bremse, Reifen. Je schneller, desto mehr presst die Luft das Auto auf die Strasse */
  schritt(netze) {
    const S = this.S, denkt = !(this.tick++ & 1);
    this.t += DT;
    for (let i = 0; i < this.n; i++) {
      if (this.tot[i]) continue;
      if (denkt) this.denke(i, netze[i]);
      const w = this.w[i], c = Math.cos(w), s = Math.sin(w);
      let vf = this.vx[i] * c + this.vy[i] * s, vs = -this.vx[i] * s + this.vy[i] * c;
      const halt = 24 + .0062 * vf * vf, g = this.gas[i];
      vf += (g > 0 ? g * 27 * (1 - (vf / VMAX) ** 2) : g * (34 + .005 * vf * vf)) * DT;
      if (vf < 0) vf = 0;
      const m = halt * DT;
      vs -= Math.max(-m, Math.min(m, vs));
      vf -= Math.abs(vs) * .35 * DT;
      const om = Math.max(-halt * 1.18 / Math.max(vf, 6), Math.min(halt * 1.18 / Math.max(vf, 6), vf * Math.tan(this.lenk[i] * .42) / 2.9));
      this.om[i] += (om - this.om[i]) * .22;
      this.w[i] = w + this.om[i] * DT;
      this.vx[i] = c * vf - s * vs;
      this.vy[i] = s * vf + c * vs;
      this.x[i] += this.vx[i] * DT;
      this.y[i] += this.vy[i] * DT;
      this.v[i] = vf;
      this.rutsch[i] = vs;
      const k = S.ort(this.x[i], this.y[i]);
      let d = k - this.i0[i];
      if (d > S.N / 2) d -= S.N;
      if (d < -S.N / 2) d += S.N;
      if (Math.abs(d) < 12) this.weg[i] += d * S.h;
      this.i0[i] = k;
      if (S.wand(this.x[i], this.y[i]) < 1.05) {
        this.tot[i] = 1;
        this.ende[i] = this.t;
      } else if ((this.t > 3 && this.weg[i] < this.t * 2.2) || this.weg[i] < -8) {
        this.tot[i] = 2;
        this.ende[i] = this.t;
      }
    }
  }
  get lebt() {
    let n = 0;
    for (let i = 0; i < this.n; i++) n += !this.tot[i];
    return n;
  }
}
const E = new Float64Array(EIN);
/* Evolution: Die weitesten geben ihr Netz weiter, gemischt und leicht verändert */
export class Zucht {
  constructor(S, saat = 1, n = 120) {
    let s = saat | 0 || 1;
    this.z = () => {
      s |= 0;
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    this.n = n;
    this.gen = this.alter = 1;
    this.netze = Array.from({ length: n }, () => Float32Array.from({ length: GENE }, () => this.gauss() * .75));
    this.auf(S);
  }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.z())) * Math.cos(6.283185 * this.z()); }
  auf(S) {
    this.S = S;
    this.F = new Feld(S, this.n);
    this.F.start(this.z);
    this.best = 0;
  }
  dauer() { return Math.min(45, 14 + this.alter * .8); }
  /* ein Stück weiterrechnen; true, sobald die Generation fertig ist */
  weiter(ticks) {
    const F = this.F, T = this.dauer();
    for (let k = 0; k < ticks; k++) {
      F.schritt(this.netze);
      if (F.t > T || (!(k & 15) && !F.lebt)) return true;
    }
    return false;
  }
  neu() {
    const F = this.F,
      n = this.n,
      r = Array.from({ length: n }, (_, i) => i).sort((a, b) => this.wert(b) - this.wert(a));
    this.weg = F.weg[r[0]];
    this.tempo = this.weg / Math.max(1, F.tot[r[0]] ? F.ende[r[0]] : F.t);
    this.rang = r.map((i) => this.netze[i]);
    this.heil = F.lebt;
    const alt = this.rang, neu = [], oben = Math.round(n * .16), st = Math.max(.10, .5 * .985 ** this.alter);
    for (let i = 0; i < 5; i++) neu.push(alt[i]);
    while (neu.length < n) {
      const a = alt[Math.floor(this.z() ** 1.7 * oben)],
        b = alt[Math.floor(this.z() ** 1.7 * oben)],
        misch = this.z() < .5,
        g = new Float32Array(GENE),
        rate = this.z() < .25 ? .5 : .06;
      for (let k = 0; k < GENE; k++) {
        g[k] = misch && this.z() < .5 ? b[k] : a[k];
        if (this.z() < rate) g[k] += this.gauss() * st;
      }
      neu.push(g);
    }
    this.netze = neu;
    this.gen++;
    this.alter++;
    F.start(this.z);
  }
  wert(i) { return this.F.weg[i] * (this.F.tot[i] ? .92 : 1); }
}
