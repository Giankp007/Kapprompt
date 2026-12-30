/* Verbrennungsmotor als AudioWorklet, Probe für Probe gerechnet:
   Jeder Zylinder stösst einen Druckstoss in sein Krümmerrohr, die Rohre werfen ihn zurück, Turbine und Schalldämpfer
   nehmen die Höhen weg, offener Auspuff lässt sie durch. Dazu Ansaugluft, Ventiltrieb, Turbolader, Abblasventil und Schubknallen. */
const TAU = Math.PI * 2, TAB = 2048, SIN = new Float32Array(TAB + 1), STOSS = new Float32Array(TAB + 1);
for (let i = 0; i <= TAB; i++) {
  const x = i / TAB;
  SIN[i] = Math.sin(x * Math.PI);
  STOSS[i] = (1 - Math.exp(-x * 90)) * Math.exp(-x * 10.5) * 1.35;
}

class Rohr { // Verzögerung mit Zwischenwerten
  constructor(n) {
    this.d = new Float32Array(n);
    this.n = n;
    this.i = 0;
  }
  lies(v) {
    let k = this.i - v;
    if (k < 0) k += this.n;
    const a = k | 0, f = k - a, b = a + 1 >= this.n ? 0 : a + 1;
    return this.d[a] * (1 - f) + this.d[b] * f;
  }
  schreib(x) { this.d[this.i] = x; if (++this.i >= this.n) this.i = 0; }
}
class Band { // Bandpass, Mitte jederzeit verschiebbar
  constructor(f, q) { this.a = this.b = 0; this.stell(f, q); }
  stell(f, q) {
    this.g = Math.tan(Math.PI * Math.min(f, sampleRate * .45) / sampleRate);
    this.k = 1 / q;
    this.n = 1 / (1 + this.g * (this.g + this.k));
  }
  auf(x) {
    const v = (this.a + this.g * (x - this.b)) * this.n, w = this.b + this.g * v;
    this.a = 2 * v - this.a;
    this.b = 2 * w - this.b;
    return v * this.k;
  }
}
const ART = {
  /* Reihensechser mit zwei Turbos: Zylinder 1–3 und 4–6 blasen je in einen Lader */
  sechs: {
    off: [0, 480, 240, 600, 120, 360],
    bank: [0, 0, 0, 1, 1, 1],
    kr: .46,
    rohr: 2.7,
    max: 7200,
    turbo: 1,
    heul: .10,
    haerte: 1.0,
    laut: 1
  },
  /* Rennmotor: V8 mit flacher Kurbelwelle, frei saugend, dreht bis 9800 */
  renn: {
    off: [0, 450, 270, 180, 630, 540, 90, 360],
    bank: [0, 1, 1, 0, 1, 0, 1, 0].map((_, i) => i % 2),
    kr: .36,
    rohr: 1.5,
    max: 9800,
    turbo: 0,
    heul: .34,
    haerte: 1.5,
    laut: .92
  },
};
class Motorklang extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = (name, d, a, b) => ({ name, defaultValue: d, minValue: a, maxValue: b, automationRate: 'k-rate' });
    return [k('uml', 860, 200, 16000), k('gas', 0, 0, 1), k('lade', 0, 0, 2.5), k('offen', .3, 0, 1), k('kappe', 0, 0, 1), k('schub', 0, 0, 1), k('ventil', 0, 0, 2), k('klopf', 0, 0, 1), k('da', 0, 0, 4)];
  }
  constructor({ processorOptions: o = {} }) {
    super();
    const A = this.A = ART[o.art] || ART.sechs, n = this.n = A.off.length, sr = sampleRate;
    this.off = A.off.map((x) => 1 - x / 720);
    this.lx = new Float32Array(n).fill(1);
    this.a = new Float32Array(n);
    this.last = new Float32Array(n);
    this.eig = A.off.map((_, i) => 1 + .055 * Math.sin(i * 2.4 + 1));
    this.s = o.saat || 4711;
    this.kr = A.off.map(() => new Rohr(512));
    this.kl = A.off.map((_, i) => 2 * A.kr * (1 + .13 * Math.sin(i * 1.9 + .4)) / 560 * sr);
    this.kt = new Float32Array(n);
    this.haupt = new Rohr(2048);
    this.hl = 2 * A.rohr / 530 * sr;
    this.an = new Rohr(1024);
    this.al = 2 * .34 / 350 * sr;
    this.t1 = this.t2 = this.ht = this.at = this.m1 = this.m2 = this.o1 = this.env = this.dc = this.dx = this.pe = this.pn = this.nl = this.nh = 0;
    this.ph = 0;
    this.u = 860;
    this.g = 0;
    this.vor = 0;
    this.sprit = 0;
    this.bov = 0;
    this.bt = 0;
    this.tp = 0;
    this.da = 0;
    this.k1 = this.kn = 0;
    this.b1 = new Band(620, 1.1);
    this.b2 = new Band(2500, 1.3);
    this.b3 = new Band(3000, 1.0);
    this.v1 = new Band(2700, 11);
    this.v2 = new Band(4600, 14);
    this.kb = new Band(6400, 16);
    this.koerper = new Band(118, 1.4);
    this.leer = 0;
  }
  zuf() {
    this.s = (Math.imul(this.s, 1664525) + 1013904223) | 0;
    return (this.s >>> 0) / 4294967296;
  }
  process(_, [aus], P) {
    const L = aus[0], R = aus[1] || L, sr = sampleRate, A = this.A, n = this.n, da = P.da[0];
    if (da < .0005 && this.da < .0005) {
      if (this.leer++ > 200) return true;
    } else this.leer = 0;
    const uz = P.uml[0],
      gz = P.gas[0],
      lade = P.lade[0] * A.turbo,
      offen = P.offen[0],
      kappe = P.kappe[0] > .5,
      schub = P.schub[0],
      ventil = P.ventil[0],
      klopf = P.klopf[0],
      ub = 1 - Math.exp(-1 / (.012 * sr)),
      gb = 1 - Math.exp(-1 / (.018 * sr)),
      db = 1 - Math.exp(-1 / (.03 * sr));
    const hoch = Math.min(1.2, uz / A.max), last = this.g * (.72 + .28 * hoch) * (1 + lade * .22), leise = 1 - hoch;
    this.b1.stell((A.turbo ? 420 : 520) + 760 * hoch, .9);
    this.b2.stell(1700 + lade * 1500, 1.2);
    this.b3.stell(ventil > 1.5 ? 1250 : 2300 + this.bov * 2600, ventil > 1.5 ? 1.5 : .9);
    const kT = 1 - Math.exp(-TAU * (A.turbo ? 1300 + 3600 * last : 5200) / sr),
      kM = 1 - Math.exp(-TAU * (430 + 900 * last + 500 * hoch) / sr),
      kO = 1 - Math.exp(-TAU * (2600 + 5200 * last) / sr),
      rr = A.turbo ? .50 : .42,
      pe = Math.exp(-1 / (.0021 * sr)),
      pn = Math.exp(-1 / (.0085 * sr)),
      bd = Math.exp(-1 / ((ventil > 1.5 ? .34 : .16) * sr)),
      spd = Math.exp(-1 / (1.35 * sr)),
      tf = (2300 + 5600 * lade) / sr;
    if (this.vor > .45 && gz < .25 && lade > .25) { this.bov = Math.min(1, lade * .75); this.bt = 0; }
    this.vor = gz;
    for (let j = 0; j < L.length; j++) {
      this.u += (uz - this.u) * ub;
      this.g += (gz - this.g) * gb;
      this.da += (da - this.da) * db;
      const g = this.g, schieb = g < .06 && this.u > 1700;
      let ph = this.ph + this.u / 120 / sr;
      if (ph >= 1) ph -= 1;
      this.ph = ph;
      const w = this.zuf() * 2 - 1;
      this.nl += (w - this.nl) * .12;
      this.nh = w - this.nl;
      if (g > .3) this.sprit += (1 - this.sprit) * 1.6e-5 * (1 + lade); else this.sprit *= spd;
      let b0 = 0, b1 = 0, zu = 0, tick = 0;
      for (let i = 0; i < n; i++) {
        let x = ph + this.off[i];
        if (x >= 1) x -= 1;
        if (x < this.lx[i]) { // Auslass öffnet: neues Arbeitsspiel
          const streu = .05 + .22 * leise * leise * (1 - g);
          let v = kappe ? 0 : schieb ? .035 + .05 * schub : (.15 + .85 * g * (1 + lade * .30));
          if (kappe) this.sprit = Math.min(1, this.sprit + .035);
          this.a[i] = v * this.eig[i] * (1 + (this.zuf() - .5) * 2 * streu);
          tick += .5 + this.zuf() * .5;
          if (schub > .01 && (schieb || kappe) && this.sprit > .06) {
            const q = (kappe ? .30 : .17) * schub * this.sprit * Math.min(1, this.u / 4200);
            if (this.zuf() < q) {
              const h = (.25 + .75 * this.zuf() ** 1.7) * (.45 + .55 * schub) * (.5 + .5 * this.sprit);
              this.pe += h * 2.6;
              this.pn += h * 1.5;
              if (h > .22) this.port.postMessage(h);
            }
          }
          if (klopf > 0 && g > .5 && this.zuf() < klopf * .5) this.kn = .5 + this.zuf() * .5;
        }
        this.lx[i] = x;
        let v = 0, e = 0;
        if (x < .36) {
          const k = x * (TAB / .36) | 0;
          v = SIN[k];
          e = this.a[i] * STOSS[k] + .085 * v * hoch;
        } else {
          const y = x - .47;
          if (y > 0 && y < .34) zu += SIN[y * (TAB / .34) | 0];
        }
        const r = this.kr[i], z = r.lies(this.kl[i]);
        this.kt[i] += (z - this.kt[i]) * .5;
        const s = e - this.kt[i] * (.80 - .52 * v);
        r.schreib(s);
        if (A.bank[i]) b1 += s;
        else b0 += s;
      }
      /* Turbinen, Hauptrohr mit offenem Ende, Schalldämpfer oder freier Weg */
      this.t1 += (b0 - this.t1) * kT;
      this.t2 += (b1 - this.t2) * kT;
      let y = this.t1 + this.t2 * .93;
      this.env += (Math.abs(y) - this.env) * .004;
      const p = this.pe * 1.0 + this.nl * 3.2 * this.pn + w * this.pn * .35;
      this.pe *= pe;
      this.pn *= pn;
      y += (this.nl * 2.4 + this.nh * .22) * this.env * (.07 + .19 * last) + p;
      const hz = this.haupt.lies(this.hl);
      this.ht += (hz - this.ht) * .34;
      y -= this.ht * rr;
      this.haupt.schreib(y);
      this.dc += (y - this.dc) * .0011;
      y -= this.dc;
      this.m1 += (y - this.m1) * kM;
      this.m2 += (this.m1 - this.m2) * kM;
      const d = y - this.dx;
      this.dx = y;
      this.o1 += ((y * .62 + d * (1.4 + 3.4 * last) * A.haerte) - this.o1) * kO;
      let ex = this.m2 * (1.25 - .45 * offen) + this.koerper.auf(y) * .55 + this.o1 * offen * .95 + p * .22 * offen;
      ex = Math.tanh(ex * (.62 + .5 * last) + .06) - .06;
      /* Ansaugung, Ventiltrieb, Lader */
      const luft = zu * (this.nl * 1.7 + this.nh * .15) * (.10 + g * hoch * .9), az = this.an.lies(this.al);
      this.at += (az - this.at) * .5;
      const as = zu * g * hoch * A.heul * .6 + luft * .5 - this.at * .62;
      this.an.schreib(as);
      const ans = this.b1.auf(as) * (A.turbo ? .55 : 1.15);
      this.k1 = tick;
      const vt = (this.v1.auf(tick * 1.5) * .9 + this.v2.auf(tick) * .7) * (.16 + .10 * hoch);
      this.tp += tf * (1 + .004 * this.nl);
      if (this.tp > 1) this.tp -= 1;
      const pf = SIN[(this.tp < .5 ? this.tp * 2 : (this.tp - .5) * 2) * TAB | 0] * (this.tp < .5 ? 1 : -1) * lade * lade * .010 * (.25 + .75 * g),
        rausch = this.b2.auf(w) * lade * (.05 + .13 * g) * .42;
      let ab = 0;
      if (this.bov > .002) {
        this.bt += 1 / sr;
        const fl = ventil > 1.5 ? Math.max(0, SIN[((this.bt * (30 - this.bt * 16)) % 1 + 1) % 1 * TAB | 0]) ** 3 * 2.4 : Math.min(1, this.bt * 60);
        ab = this.b3.auf(w) * this.bov * fl * (ventil > 1.5 ? 1.5 : ventil > .5 ? 1.25 : .30);
        this.bov *= bd;
      }
      const kk = this.kb.auf(this.kn * (this.kn > 0 ? w : 0)) * 1.4;
      this.kn *= .994;
      const mitte = ex * .62 * A.laut + ans * .5, seit = vt + pf + rausch + ab + kk;
      L[j] = (mitte + seit * .9 + ans * .12) * this.da;
      R[j] = (mitte + seit * .62 - ans * .12) * this.da;
    }
    return true;
  }
}
registerProcessor('motorklang', Motorklang);
