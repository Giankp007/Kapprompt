/* Kleinstes Sprachmodell: sagt aus sechs Buchstaben den nächsten voraus. Eine verborgene Schicht, Adam, alles von Hand. */
export class Namen {
  constructor(liste, saat = 5) {
    let s = saat;
    const r = this.r = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
      n = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.2832 * r());
    this.liste = new Set(liste.map((x) => x.toLowerCase()));
    const Z = this.Z = ['.', ...new Set([...liste.join('').toLowerCase()].sort())],
      V = this.V = Z.length,
      K = this.K = 6,
      E = this.E = 10,
      H = this.H = 96,
      X = K * E;
    const zi = new Map(Z.map((c, i) => [c, i]));
    const x = [], y = [];
    for (const w of liste) {
      let c = new Array(K).fill(0);
      for (const b of w.toLowerCase() + '.') {
        x.push(...c);
        const i = zi.get(b);
        y.push(i);
        c = [...c.slice(1), i];
      }
    }
    this.x = Uint8Array.from(x);
    this.y = Uint8Array.from(y);
    this.N = y.length;
    const G = this.G = [V * E, X * H, H, H * V, V], o = this.o = [];
    let a = 0;
    for (const g of G) {
      o.push(a);
      a += g;
    }
    this.anzahl = a;
    this.p = new Float32Array(a);
    this.g = new Float32Array(a);
    this.m = new Float32Array(a);
    this.v = new Float32Array(a);
    const f = (k, z) => {
      for (let i = 0; i < G[k]; i++) this.p[o[k] + i] = n() * z;
    };
    f(0, .8);
    f(1, 1.4 / Math.sqrt(X));
    f(3, .05);
    this.t = 0;
    this.fehler = Math.log(V);
    this.inp = new Float32Array(X);
    this.h = new Float32Array(H);
    this.l = new Float32Array(V);
    this.dh = new Float32Array(H);
  }
  vor(c, b) { // Kontext c ab Stelle b -> Wahrscheinlichkeiten in this.l
    const { K, E, H, V, p, o, inp, h, l } = this, X = K * E;
    for (let k = 0; k < K; k++) {
      const q = o[0] + c[b + k] * E;
      for (let e = 0; e < E; e++) inp[k * E + e] = p[q + e];
    }
    for (let j = 0; j < H; j++) {
      let s = p[o[2] + j];
      const q = o[1] + j * X;
      for (let i = 0; i < X; i++) s += p[q + i] * inp[i];
      h[j] = Math.tanh(s);
    }
    let m = -1e9;
    for (let v = 0; v < V; v++) {
      let s = p[o[4] + v];
      const q = o[3] + v * H;
      for (let j = 0; j < H; j++) s += p[q + j] * h[j];
      l[v] = s;
      if (s > m) m = s;
    }
    let z = 0;
    for (let v = 0; v < V; v++) z += l[v] = Math.exp(l[v] - m);
    for (let v = 0; v < V; v++) l[v] /= z;
  }
  schritt(B = 32, lr = .004) {
    const { K, E, H, V, p, g, m, v: vv, o, inp, h, l, dh, x, y } = this, X = K * E;
    g.fill(0);
    let L = 0;
    for (let b = 0; b < B; b++) {
      const n = (this.r() * this.N) | 0, zi = y[n];
      this.vor(x, n * K);
      L -= Math.log(l[zi] + 1e-9);
      l[zi] -= 1;
      dh.fill(0);
      for (let v = 0; v < V; v++) {
        const d = l[v];
        g[o[4] + v] += d;
        const q = o[3] + v * H;
        for (let j = 0; j < H; j++) {
          g[q + j] += d * h[j];
          dh[j] += d * p[q + j];
        }
      }
      for (let j = 0; j < H; j++) {
        const d = dh[j] * (1 - h[j] * h[j]);
        g[o[2] + j] += d;
        const q = o[1] + j * X;
        for (let i = 0; i < X; i++) {
          g[q + i] += d * inp[i];
        }
        dh[j] = d;
      }
      for (let k = 0; k < K; k++) {
        const q = o[0] + x[n * K + k] * E;
        for (let e = 0; e < E; e++) {
          let s = 0;
          const i = k * E + e;
          for (let j = 0; j < H; j++) s += dh[j] * p[o[1] + j * X + i];
          g[q + e] += s;
        }
      }
    }
    this.t++;
    const t = this.t, c1 = 1 - .9 ** t, c2 = 1 - .99 ** t;
    for (let i = 0; i < p.length; i++) {
      const d = g[i] / B + p[i] * 2e-5;
      m[i] = m[i] * .9 + d * .1;
      vv[i] = vv[i] * .99 + d * d * .01;
      p[i] -= lr * (m[i] / c1) / (Math.sqrt(vv[i] / c2) + 1e-8);
    }
    L /= B;
    this.fehler += (L - this.fehler) * (t < 60 ? .08 : .012);
    return L;
  }
  erfinde(warm = .8, rr = this.r) { // ein neuer Name, Buchstabe für Buchstabe gewürfelt
    let c = new Array(this.K).fill(0), w = '';
    for (let i = 0; i < 13; i++) {
      this.vor(c, 0);
      let z = 0;
      const q = this.l;
      for (let v = 0; v < this.V; v++) z += q[v] = q[v] ** (1 / warm);
      let r = rr() * z, k = 0;
      while (k < this.V - 1 && (r -= q[k]) > 0) k++;
      if (!k) {
        if (w.length > 2) break;
        continue;
      }
      w += this.Z[k];
      c = [...c.slice(1), k];
    }
    return w[0].toUpperCase() + w.slice(1);
  }
}
