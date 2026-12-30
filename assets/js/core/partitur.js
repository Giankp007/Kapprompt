/* Musik zum Film «Ich»: ein eigenes Stück für Synthesizer, 165 Schläge pro Minute, das Schlagzeug im halben Tempo.
   Dunkler Dauerton, schnelle Tonfolgen, deren Filter mit dem Scrollen aufgeht, dann der Bass mit gleitenden Tönen.
   Alles wird im Browser berechnet, es gibt keine Audiodateien. Das Scrollen wählt Stelle und Wucht, der Takt läuft
   von selbst. Die Frage (A, D, E) bleibt offen und löst sich erst mit dem Sonnenaufgang nach Fis auf: aus d-Moll wird D-Dur. */
import { clamp, lerp, smooth } from './util.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12), S = 60 / 165 / 2; // eine Achtel bei 165, zugleich ein Sechzehntel im halben Tempo
/* Akkord: Bass, Fläche, Tonvorrat */
const AK = {
  Dm: { b: 26, f: [50, 57, 62, 65], s: [62, 65, 69, 74, 77, 81] }, Bb: { b: 34, f: [53, 58, 62, 65], s: [62, 65, 70, 74, 77, 82] },
  F: { b: 29, f: [53, 57, 60, 65], s: [60, 65, 69, 72, 77, 81] }, C: { b: 36, f: [52, 55, 60, 67], s: [60, 64, 67, 72, 76, 79] },
  Gm: { b: 31, f: [50, 55, 58, 62], s: [62, 67, 70, 74, 79, 82] }, A: { b: 33, f: [52, 57, 61, 64], s: [61, 64, 69, 73, 76, 81] },
  D: { b: 26, f: [50, 57, 62, 66], s: [62, 66, 69, 74, 78, 81] }, Hm: { b: 35, f: [54, 59, 62, 66], s: [62, 66, 71, 74, 78, 83] },
  G: { b: 31, f: [50, 55, 59, 62], s: [62, 67, 71, 74, 79, 83] }, As: { b: 33, f: [52, 57, 62, 64], s: [62, 64, 69, 74, 76, 81] },
};
const FOLGE = {
  ich: ['Dm', 'Dm', 'Bb', 'Dm'], 'ich-lernen': ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'Dm', 'C'], 'ich-orte': ['F', 'Bb', 'F', 'C', 'Gm', 'Bb', 'F', 'C'], 'ich-schichten': ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'Dm', 'A'],
  'ich-wort': ['Gm', 'Dm', 'Gm', 'As'], 'ich-abend': ['Dm', 'Bb', 'F', 'C', 'Gm', 'Bb', 'Dm', 'C'], 'ich-morgen': ['D', 'D', 'Hm', 'G', 'D', 'A', 'G', 'A'], ende: ['D', 'G'],
};
/* Thema: je Takt [Einsatz in Sechzehnteln, Ton, Länge] */
const MOLL = [[[0, 69, 6], [6, 74, 6], [12, 76, 4]], [[0, 77, 12], [12, 76, 4]], [[0, 72, 6], [6, 77, 6], [12, 81, 4]], [[0, 79, 12], [12, 76, 4]], [[0, 74, 6], [6, 79, 6], [12, 82, 4]], [[0, 82, 6], [6, 81, 6], [12, 77, 4]], [[0, 81, 16]], [[0, 79, 8], [8, 76, 8]]];
const DUR = [[[0, 69, 6], [6, 74, 6], [12, 76, 4]], [[0, 78, 12], [12, 76, 4]], [[0, 74, 6], [6, 78, 6], [12, 81, 4]], [[0, 83, 16]], [[0, 81, 6], [6, 78, 6], [12, 74, 4]], [[0, 76, 12], [12, 73, 4]], [[0, 74, 6], [6, 79, 6], [12, 83, 4]], [[0, 81, 8], [8, 85, 8]]];
const FRAGE = [69, 74, 76], RATE = 32000;
/* Tonfolgen: Stufe im Akkord je Achtel. Die zweite läuft darüber, in Dreiergruppen gegen den Takt */
const LAUF = [0, 3, 2, 4, 1, 3, 5, 2, 0, 4, 2, 3, 1, 5, 4, 2], KREIS = [5, 3, 4];
/* Bass: [Achtel, Halbtöne über dem Grundton, Länge, Gleitzeit] */
const BASS = [[0, 0, 5, .004], [6, 0, 2.6, .004], [9, 12, 1.3, .03], [11, 7, 1.7, .05], [13, 0, 2.8, .09]],
  tiefton = (A) => (A.b < 31 ? A.b + 12 : A.b);

/* ---------- Instrumente ---------- */
const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(4711),
  OC = () => window.OfflineAudioContext || window.webkitOfflineAudioContext;
const rechne = (sek, bau, sr = RATE) => {
  const c = new (OC())(2, Math.ceil(sek * sr), sr);
  bau(c, c.destination);
  return c.startRendering();
};
const filter = (c, type, f, Q = .7, gain = 0) => {
  const b = c.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = Q;
  b.gain.value = gain;
  return b;
};
const kette = (...k) => { k.reduce((a, b) => (a.connect(b), b)); return k[0]; };
const rausch = (c, sek) => {
  const b = c.createBuffer(2, Math.ceil(sek * c.sampleRate), c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource();
  s.buffer = b;
  return s;
};
/* Gruppe: viele leicht verstimmte Stimmen mit eigenem Vibrato, quer über die Bühne verteilt */
function gruppe(c, ziel, m, sek, { n, art = 'sawtooth', streu, vib, breite = .9, v }) {
  for (let i = 0; i < n; i++) {
    const o = c.createOscillator(),
      g = c.createGain(),
      p = c.createStereoPanner(),
      l = c.createOscillator(),
      lg = c.createGain();
    o.type = art;
    o.frequency.value = hz(m);
    o.detune.value = (rnd() * 2 - 1) * streu;
    l.frequency.value = 4.5 + rnd() * 1.5;
    lg.gain.value = vib * (.6 + rnd() * .8);
    l.connect(lg).connect(o.detune);
    g.gain.value = v / Math.sqrt(n) * (.7 + rnd() * .6);
    p.pan.value = (n > 1 ? i / (n - 1) * 2 - 1 : 0) * breite;
    o.connect(g).connect(p).connect(ziel);
    o.start(rnd() * .02);
    l.start();
  }
}
const VON = .7, BIS = 4.2, BLENDE = .6;
const schleife = (b) => {
  const sr = b.sampleRate, X = Math.floor(BLENDE * sr), e = Math.floor(BIS * sr), a = Math.floor(VON * sr);
  for (let k = 0; k < b.numberOfChannels; k++) {
    const d = b.getChannelData(k);
    for (let i = 0; i < X; i++) {
      const w = i / X * Math.PI / 2;
      d[e - X + i] = d[e - X + i] * Math.cos(w) + d[a - X + i] * Math.sin(w);
    }
  }
  b.endlos = true;
  return b;
};
const BAU = {
  /* Fläche: neun Sägezähne je Ton, breit verstimmt */
  pad: [[38, 45, 52, 59, 66, 73, 80, 87], (m) => rechne(4.6, (c, z) => {
    const e = filter(c, 'lowpass', 9500, .3), g = c.createGain();
    gruppe(c, e, m, 4.6, { n: 9, streu: 24, vib: 2, breite: 1, v: .5 });
    g.gain.value = .5;
    kette(e, filter(c, 'highpass', Math.max(60, hz(m) * .9)), g, z);
  }).then(schleife)],
  chor: [[45, 52, 59, 66, 73, 80], (m) => rechne(4.6, (c, z) => {
    const e = c.createGain(), a = c.createGain();
    gruppe(c, e, m, 4.6, { n: 9, streu: 17, vib: 17, v: .8 });
    a.gain.value = 1.15;
    for (const [f, Q, v] of [[680, 5, 1], [1090, 7, .55], [2650, 8, .22], [3400, 8, .12]]) {
      const g = c.createGain();
      g.gain.value = v;
      e.connect(filter(c, 'bandpass', f, Q)).connect(g);
      g.connect(a);
      const b = filter(c, 'bandpass', f, Q);
      e.connect(b).connect(g);
    }
    const t = filter(c, 'lowpass', hz(m) * 1.4, .5), tg = c.createGain();
    tg.gain.value = .34;
    kette(e, t, tg, a);
    a.connect(z);
  }).then(schleife)],
  /* Zupfton der Tonfolgen: hart im Anschlag, das Filter klappt sofort zu */
  zupf: [[50, 57, 64, 71, 78, 85, 92], (m) => rechne(.9, (c, z) => {
    const l = filter(c, 'lowpass', 11000, 2.2), g = c.createGain();
    l.frequency.setValueAtTime(11000, .004);
    l.frequency.exponentialRampToValueAtTime(Math.max(700, hz(m) * 2), .20);
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.5, .003);
    g.gain.exponentialRampToValueAtTime(.16, .12);
    g.gain.exponentialRampToValueAtTime(.0001, .85);
    for (const [k, art, a, q, p] of [[1, 'sawtooth', .34, -11, -.8], [1, 'sawtooth', .34, 11, .8], [1, 'square', .20, 0, 0], [2, 'sawtooth', .16, 4, .2]]) {
      const o = c.createOscillator(), h = c.createGain(), s = c.createStereoPanner();
      o.type = art;
      o.frequency.value = hz(m) * k;
      o.detune.value = q;
      h.gain.value = a;
      s.pan.value = p;
      o.connect(h).connect(s).connect(l);
      o.start();
    }
    kette(l, g, z);
  })],
  /* Glas: ein Sinus, der einen anderen verbiegt. Spielt die Frage */
  glas: [[57, 66, 75, 84, 93], (m) => rechne(4, (c, z) => {
    const f = hz(m), g = c.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.5, .004);
    g.gain.exponentialRampToValueAtTime(.12, .7);
    g.gain.exponentialRampToValueAtTime(.0001, 3.9);
    for (const [q, p] of [[-4, -.5], [4, .5]]) {
      const o = c.createOscillator(), x = c.createOscillator(), i = c.createGain(), s = c.createStereoPanner();
      o.frequency.value = f;
      o.detune.value = q;
      x.frequency.value = f * 3.5;
      i.gain.setValueAtTime(f * 2.4, 0);
      i.gain.exponentialRampToValueAtTime(f * .02, .9);
      x.connect(i).connect(o.frequency);
      s.pan.value = p;
      o.connect(s).connect(g);
      o.start();
      x.start();
    }
    g.connect(z);
  }, 44100)],
};
const SCHLAG = {
  kick: () => rechne(.62, (c, z) => {
    const o = c.createOscillator(), g = c.createGain(), w = c.createWaveShaper(), k = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) k[i] = Math.tanh((i / 512 - 1) * 1.15) / Math.tanh(1.15) * .92;
    w.curve = k;
 /* rund statt hart */ o.frequency.setValueAtTime(410, 0);
    o.frequency.exponentialRampToValueAtTime(118, .022);
    o.frequency.exponentialRampToValueAtTime(49, .11);
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.95, .0015);
    g.gain.setValueAtTime(.95, .07);
    g.gain.exponentialRampToValueAtTime(.0001, .56);
    kette(o, g, w, z);
    o.start();
    const r = rausch(c, .03), h = c.createGain();
    h.gain.setValueAtTime(.5, 0);
    h.gain.exponentialRampToValueAtTime(.001, .014);
    kette(r, filter(c, 'highpass', 2400), h, z);
    r.start();
  }, 44100),
  klatsch: () => rechne(.7, (c, z) => {
    const r = rausch(c, .7), g = c.createGain();
    g.gain.setValueAtTime(0, 0);
    for (const t of [0, .011, .023]) {
      g.gain.setValueAtTime(.7, t);
      g.gain.exponentialRampToValueAtTime(.12, t + .010);
    }
    g.gain.setValueAtTime(.85, .034);
    g.gain.exponentialRampToValueAtTime(.06, .17);
    g.gain.exponentialRampToValueAtTime(.0001, .66);
    kette(r, filter(c, 'highpass', 620), filter(c, 'peaking', 1700, .9, 9), g, z);
    r.start();
    const o = c.createOscillator(), h = c.createGain();
    o.frequency.setValueAtTime(265, 0);
    o.frequency.exponentialRampToValueAtTime(172, .06);
    h.gain.setValueAtTime(.42, 0);
    h.gain.exponentialRampToValueAtTime(.0001, .15);
    kette(o, h, z);
    o.start();
  }, 44100),
  hut: () => rechne(.09, (c, z) => {
    const r = rausch(c, .09), g = c.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.42, .0016);
    g.gain.exponentialRampToValueAtTime(.0001, .07);
    kette(r, filter(c, 'highpass', 7600, .6), g, z);
    r.start();
  }, 44100),
  offen: () => rechne(.42, (c, z) => {
    const r = rausch(c, .42), g = c.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.34, .002);
    g.gain.exponentialRampToValueAtTime(.0001, .34);
    kette(r, filter(c, 'highpass', 6400, .8), filter(c, 'peaking', 9000, 1, 5), g, z);
    r.start();
  }, 44100),
  tief: () => rechne(4.5, (c, z) => {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(74, 0);
    o.frequency.exponentialRampToValueAtTime(29, 2.4);
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.75, .012);
    g.gain.exponentialRampToValueAtTime(.0001, 4.3);
    kette(o, g, z);
    o.start();
    const r = rausch(c, 4), rg = c.createGain(), l = filter(c, 'lowpass', 5200, .5);
    l.frequency.exponentialRampToValueAtTime(130, 1.8);
    rg.gain.setValueAtTime(.32, 0);
    rg.gain.exponentialRampToValueAtTime(.0001, 3.4);
    kette(r, l, rg, z);
    r.start();
  }, 44100),
  becken: () => rechne(4, (c, z) => {
    const r = rausch(c, 4), g = c.createGain(), h = filter(c, 'highpass', 3600, .5);
    g.gain.setValueAtTime(0, 0);
    g.gain.linearRampToValueAtTime(.34, .006);
    g.gain.exponentialRampToValueAtTime(.07, .5);
    g.gain.exponentialRampToValueAtTime(.0001, 3.9);
    kette(r, h, filter(c, 'peaking', 7600, 1.2, 5), g, z);
    r.start();
  }, 44100),
  tick: () => rechne(.12, (c, z) => {
    const r = rausch(c, .1), g = c.createGain();
    g.gain.setValueAtTime(.5, 0);
    g.gain.exponentialRampToValueAtTime(.0001, .045);
    kette(r, filter(c, 'bandpass', 5200, 2.2), g, z);
    r.start();
  }, 44100),
};
/* Grosser Raum: 5 Sekunden Nachhall, die Höhen verklingen zuerst */
function saal(c) {
  const n = Math.floor(c.sampleRate * 5),
    b = c.createBuffer(2, n, c.sampleRate),
    vor = Math.floor(c.sampleRate * .024);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k);
    let y = 0;
    for (let i = vor; i < n; i++) {
      const t = (i - vor) / c.sampleRate, a = Math.exp(-t * 7) * .62 + .06;
      y += ((Math.random() * 2 - 1) - y) * a;
      d[i] = y / Math.sqrt(a) * Math.exp(-t * 1.55) * Math.min(1, t * 60);
    }
  }
  return b;
}
/* Eine Stimme, die durchläuft und von Ton zu Ton gleitet: Bass und Melodie */
class Stimme {
  constructor(c, ziel, { saegen, streu, dreck, Q = 1, sub = 0 }) {
    this.o = [];
    this.f = filter(c, 'lowpass', 200, Q);
    this.g = c.createGain();
    this.g.gain.value = 0;
    const m = c.createGain(), w = c.createWaveShaper(), k = new Float32Array(1025);
    m.gain.value = .5 / Math.sqrt(saegen);
    for (let i = 0; i < 1025; i++) k[i] = Math.tanh((i / 512 - 1) * dreck);
    w.curve = k;
    for (let i = 0; i < saegen; i++) {
      const o = c.createOscillator(), p = c.createStereoPanner();
      o.type = 'sawtooth';
      o.detune.value = saegen > 1 ? (i / (saegen - 1) * 2 - 1) * streu : 0;
      p.pan.value = saegen > 1 ? (i / (saegen - 1) * 2 - 1) * .7 : 0;
      o.connect(p).connect(m);
      o.start();
      this.o.push(o);
    }
    kette(m, this.f, w, this.g, ziel);
    if (sub) {
      const o = c.createOscillator(), h = c.createGain();
      h.gain.value = sub;
      o.connect(h).connect(this.g);
      o.start();
      this.o.push(o);
    }
  }
  note(m, t, d, v, { gleit = .004, zu = 300, auf = 2000, klapp = .16 } = {}) {
    for (const o of this.o) o.frequency.setTargetAtTime(hz(m), t, gleit);
    this.g.gain.setTargetAtTime(v, t, .006);
    this.g.gain.setTargetAtTime(0, t + Math.max(.02, d), .035);
    this.f.frequency.setTargetAtTime(auf, t, .012);
    this.f.frequency.setTargetAtTime(zu, t + .05, klapp);
  }
}

export class Partitur {
  constructor(ton) {
    const c = this.c = ton.ctx;
    this.tonwerk = ton;
    this.komp = ton.komp;
    this.n = 0;
    this.next = 0;
    this.ak = AK.Dm;
    this.da = false;
    this.K = {};
    this.start = {};
    this.erst = '';
    this.aus = c.createGain();
    this.aus.gain.value = 0;
    const k = c.createDynamicsCompressor();
    k.threshold.value = -16;
    k.ratio.value = 3;
    k.knee.value = 10;
    k.attack.value = .008;
    k.release.value = .16;
    this.bus = c.createGain();
    kette(this.bus, filter(c, 'highpass', 32), filter(c, 'highshelf', 3000, .7, 6), k, this.aus, ton.master);
    /* Pumpe: Bei jedem Schlag der grossen Trommel weicht alles andere kurz zurück */
    this.pumpe = c.createGain();
    this.pumpe.connect(this.bus);
    this.nass = c.createConvolver();
    this.nass.buffer = saal(c);
    const ng = c.createGain();
    ng.gain.value = .8;
    kette(this.nass, filter(c, 'highpass', 180), ng, this.pumpe);
    /* Echo: drei Achtel, abwechselnd links und rechts */
    this.echo = c.createGain();
    const l = c.createDelay(2),
      r = c.createDelay(2),
      lp = c.createStereoPanner(),
      rp = c.createStereoPanner(),
      fb = c.createGain();
    l.delayTime.value = r.delayTime.value = S * 3;
    lp.pan.value = -.85;
    rp.pan.value = .85;
    fb.gain.value = .46;
    kette(this.echo, filter(c, 'highpass', 420), l, filter(c, 'lowpass', 5200, .3), r, fb, l);
    l.connect(lp).connect(this.pumpe);
    r.connect(rp).connect(this.pumpe);
    /* Gruppen: [direkt, Hall, Echo] */
    this.sp = Object.fromEntries(Object.entries({
      drone: [.40, .2, 0],
      pad: [2.4, .8, 0],
      chor: [.75, .8, 0],
      zupf: [3.6, .9, 1.5],
      glas: [.85, .8, .5],
      lead: [2, .9, .9],
      bass: [.50, 0, 0],
      schlag: [.56, .04, 0],
      huete: [3.4, .4, 0],
      klatsch: [1.7, 1.2, 0]
    }).map(([n, [t, h, e]]) => {
      const g = c.createGain(), z = ['schlag', 'huete', 'klatsch', 'glas'].includes(n) ? this.bus : this.pumpe;
      g.gain.value = t;
      const zu = (v, ziel) => {
        if (!v) return;
        const w = c.createGain();
        w.gain.value = v * .5;
        g.connect(w).connect(ziel);
      };
      g.connect(z);
      zu(h, this.nass);
      zu(e, this.echo);
      return [n, g];
    }));
    this.tor = c.createGain();
    this.tor.connect(this.sp.pad); // zerhackt die Fläche im Takt
    this.bass = new Stimme(c, this.sp.bass, { saegen: 3, streu: 12, dreck: 1.8, Q: 1.4, sub: .34 });
    this.lead = new Stimme(c, this.sp.lead, { saegen: 5, streu: 17, dreck: 1.1, Q: 1 });
    /* Dauerton: Grundton, Quinte darüber und ein langsam wanderndes Filter */
    this.dg = c.createGain();
    this.dg.gain.value = 0;
    this.df = filter(c, 'lowpass', 240, 2.4);
    const lfo = c.createOscillator(), lt = c.createGain();
    lfo.frequency.value = .09;
    lt.gain.value = 700;
    lfo.connect(lt).connect(this.df.detune);
    lfo.start();
    for (const [m, a, art, q, p] of [[38, .62, 'sine', 0, 0], [38, .26, 'sawtooth', -7, -.6], [38, .26, 'sawtooth', 7, .6], [57, .13, 'sawtooth', -5, .5], [57, .13, 'sawtooth', 6, -.5]]) {
      const o = c.createOscillator(), g = c.createGain(), s = c.createStereoPanner();
      o.type = art;
      o.frequency.value = hz(m);
      o.detune.value = q;
      g.gain.value = a;
      s.pan.value = p;
      kette(o, g, s, art === 'sine' ? this.dg : this.df);
      o.start();
    }
    this.df.connect(this.dg).connect(this.sp.drone);
    /* Bandrauschen, ganz leise, und Rauschen, das vor einem Einsatz mit dem Scrollen ansteigt */
    const b = rausch(c, 3), bg = c.createGain();
    b.loop = true;
    bg.gain.value = .013;
    kette(b, filter(c, 'highpass', 1200), filter(c, 'lowpass', 9000), bg, this.bus);
    b.start();
    const w = this.wind = rausch(c, 3);
    w.loop = true;
    this.wf = filter(c, 'bandpass', 300, 1.1);
    this.wg = c.createGain();
    this.wg.gain.value = 0;
    kette(w, this.wf, this.wg, this.bus);
    this.wg.connect(this.nass);
    w.start();
    this.fertig = this.stimme();
  }
  async stimme() { // Instrumente nacheinander ausrechnen, das Wichtigste zuerst
    const nimm = async (n) => {
      const [m, f] = BAU[n], o = [];
      for (let i = 0; i < m.length; i += 3) o.push(...await Promise.all(m.slice(i, i + 3).map(async (x) => [x, await f(x)])));
      this.K[n] = o;
    };
    await nimm('glas');
    await Promise.all(Object.entries(SCHLAG).map(async ([n, f]) => {
      this.K[n] = [[0, await f()]];
    }));
    for (const n of ['zupf', 'pad', 'chor']) await nimm(n);
  }
  /* Ein Ton: nächstliegenden Klang nehmen und auf die Höhe ziehen */
  ton(art, m, t, v, { pan = 0, an = 0, d = 0, aus = .5, hell = 0 } = {}) {
    const K = this.K[art];
    if (!K || v < .003) return;
    let b = K[0];
    for (const x of K) if (Math.abs(x[0] - m) < Math.abs(b[0] - m)) b = x;
    const c = this.c, s = c.createBufferSource(), g = c.createGain(), B = b[1];
    s.buffer = B;
    s.playbackRate.value = 2 ** ((m - b[0]) / 12);
    let e = s;
    if (hell) {
      const l = filter(c, 'lowpass', hell, art === 'zupf' ? 1.8 : .5);
      s.connect(l);
      e = l;
    }
    e.connect(g);
    let z = g;
    if (pan) {
      z = c.createStereoPanner();
      z.pan.value = clamp(pan, -1, 1);
      g.connect(z);
    }
    z.connect(art === 'pad' ? this.tor : this.sp[art]);
    if (an || d) {
      g.gain.value = 0;
 /* sonst rutscht vor dem Einsatz ein einzelner Wert mit voller Lautstärke durch und knackt */ g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + (an || .006));
    } else g.gain.value = v;
    if (d) {
      g.gain.setValueAtTime(v, t + Math.max(d, an || .006));
      g.gain.linearRampToValueAtTime(0, t + Math.max(d, an) + aus);
    }
    if (B.endlos) {
      s.loop = true;
      s.loopStart = VON;
      s.loopEnd = BIS;
      s.start(t, VON + Math.random() * 1.8);
    } else s.start(t);
    if (d) s.stop(t + Math.max(d, an) + aus + .05); // stoppen geht erst nach dem Start
  }
  hau(art, t, v, pan = 0) {
    const K = this.K[art];
    if (!K || v < .01) return;
    const c = this.c, s = c.createBufferSource(), g = c.createGain();
    s.buffer = K[0][1];
    s.playbackRate.value = art === 'kick' ? 1 : .98 + Math.random() * .04;
    g.gain.value = v;
    let z = g;
    if (pan) {
      z = c.createStereoPanner();
      z.pan.value = pan;
      g.connect(z);
    }
    s.connect(g);
    z.connect(this.sp[{ klatsch: 'klatsch', becken: 'klatsch', hut: 'huete', offen: 'huete', tick: 'huete' }[art] || 'schlag']);
    s.start(t);
    if (art === 'kick') {
      this.schlag(t, v);
      const p = this.pumpe.gain;
      p.setTargetAtTime(1 - .72 * Math.min(1, v * 1.1), t, .005);
      p.setTargetAtTime(1, t + .075, .085);
    }
  }

  /* ---------- Sätze ---------- */
  frage(k, takt, t, v, dur) {
    const g = takt % 2 ? -1 : [0, 6, 12].indexOf(k);
    if (g >= 0) {
      const m = dur && g === 2 ? 78 : FRAGE[g];
      this.ton('glas', m, t, v, { pan: g * .3 - .3 });
      this.ton('glas', m + 12, t, v * .3);
    }
  }
  /* Alle Spuren auf einmal. Jede Szene sagt nur, wie viel sie wovon will */
  satz(k, takt, A, t, n, { drone = 0, dunkel = 0, pad = 0, hell = 3000, tor = 0, lauf = 0, auf = .5, kreis = 0, bass = 0, schlag = 0, huete = schlag, voll = 0, lead = 0, T = MOLL, chor = 0 }) {
    if (k % 4 === 0) {
      this.dg.gain.setTargetAtTime(drone * .42, t, .5);
      this.df.frequency.setTargetAtTime(lerp(150, 1500, dunkel), t, .6);
    }
    const D = S * 16;
    this.tor.gain.setTargetAtTime(tor ? lerp(1, [1, .10, .75, .10, .9, .10, 1, .5, .10, .9, .10, .75, 1, .10, .8, .3][k], tor) : 1, t, .007);
    if (pad && k === 0) {
      A.f.forEach((m, i) => {
        this.ton('pad', m, t, pad * .15, { an: .05, d: D, aus: .35, hell, pan: (i / 3 - .5) * .9 });
        this.ton('pad', m + 12, t, pad * .085, { an: .05, d: D, aus: .35, hell: hell * 1.4, pan: (.5 - i / 3) * .9 });
      });
    }
    if (chor && k === 0) A.f.slice(1).forEach((m, i) => this.ton('chor', m + (i ? 0 : 12), t, chor * .16, { an: .4, d: D, aus: 1, pan: (i - 1) * .6 }));
    if (lauf) {
      const i = LAUF[k], h = 420 * 24 ** auf;
      this.ton('zupf', A.s[i], t, lauf * .24 * (k % 4 ? k % 2 ? .62 : .8 : 1), { hell: h, pan: (k % 2 - .5) * .9 });
      if (auf > .55 && k % 2 === 0) this.ton('zupf', A.s[i] - 12, t, lauf * .13, { hell: h * .7 });
    }
    if (kreis) this.ton('zupf', A.s[KREIS[n % 3]] + 12, t, kreis * .13 * (n % 3 ? .7 : 1), { hell: 2200 + 7000 * auf, pan: [-.8, 0, .8][n % 3] });
    if (bass) for (const [e, m, l, gl] of BASS) if (e === k && (bass > .45 || e < 7)) this.bass.note(tiefton(A) + m, t, l * S, bass * .34, { gleit: gl, zu: 190 + 420 * bass, auf: 700 + 4600 * bass, klapp: .13 });
    if (schlag) {
      if (voll > .5 ? k % 4 === 0 : k === 0 || k === 10 || (k === 6 && takt % 2 === 1)) this.hau('kick', t, schlag * (k ? .84 : .95) * .72);
      if (schlag > .4 && k === 8) this.hau('klatsch', t, schlag * .50);
      if (voll > .5 && takt % 4 === 3 && k > 11) this.hau('klatsch', t, schlag * (.10 + (k - 11) * .06));
    }
    if (huete) {
      if (k % 2 === 0) this.hau('hut', t, huete * (k % 4 === 2 ? .40 : .24), k % 8 < 4 ? .35 : -.35);
      else if (huete > .6) this.hau('hut', t, huete * .13, -.2);
      if (huete > .6 && k === 14) this.hau('offen', t, huete * .30, .25);
      if (huete > .7 && takt % 2 && k > 12) this.hau('hut', t + S / 2, huete * .2, .5);
    }
    if (lead) for (const [e, m, l] of T[takt % T.length]) if (e === k) this.lead.note(m, t, l * S * .96, lead * .15, { gleit: e ? .03 : .012, zu: 1700, auf: 5200, klapp: .3 });
  }
  schlag(t, v) { this.tonwerk.schlaege.push([t, v]); }
  /* Film: Takt 0 beginnt zur Zeit t0 */
  film(t0) {
    const i = Math.max(0, Math.ceil((this.c.currentTime + .06 - t0) / S));
    this.next = t0 + i * S;
    this.n = this.n0 = 0;
    this.ein = i % 16;
    this.start = {};
    this.erst = '';
  } // mitten im Stück: der Takt läuft dort weiter, wo er stehen blieb
  einschlag(t, v) {
    this.schlag(t, .6 + v * 1.2);
    this.hau('tief', t, v * .62);
    this.hau('becken', t, v * .55);
    this.hau('kick', t, v * .8);
  }

  /* Klänge aus den Szenen (Knöpfe, Würfel) auf den laufenden Akkord ziehen, damit nichts danebenliegt */
  rein(f) {
    const m = 69 + 12 * Math.log2(f / 440);
    let b = m, w = 99;
    for (const s of this.ak.s) for (let o = -24; o <= 36; o += 12) {
      const d = Math.abs(s + o - m);
      if (d < w) {
        w = d;
        b = s + o;
      }
    }
    return hz(b);
  }
  /* Eine Stelle im Film, an der die Musik einsetzt: auf den nächsten Schlag gerundet. Zurückscrollen macht sie wieder scharf */
  ab(name, da, weg, n) {
    if (weg) this.start[name] = undefined;
    if (this.start[name] === undefined && da && n % 4 === 0) this.start[name] = n;
    return this.start[name] === undefined ? -1 : n - this.start[name];
  }

  spiel(n, t, id, p) {
    if (id !== this.erst && (!this.erst || (n - this.n0) % 4 === 0)) {
      this.erst = id;
      if (id !== 'ende' || this.start.sonne === undefined) this.n0 = n - (this.ein || 0);
      this.ein = 0;
 /* der Schluss läuft im Takt des Sonnenaufgangs weiter */ if (id !== 'ich-abend') this.start.hoehe = undefined;
      if (id !== 'ich-morgen' && id !== 'ende') this.start.sonne = undefined;
      this.start.tal = this.start.kipp = undefined;
    } /* neue Szene: auf dem nächsten Schlag beginnt ein neuer Takt */
    if (id !== this.erst) p = 1;
    id = this.erst;
    n -= this.n0;
    const f = FOLGE[id];
    let k = n % 16, takt = Math.floor(n / 16), A = this.ak = AK[f[takt % f.length]];
    const ruck = (s) => {
      if (s < 0) return;
      n = s;
      k = s % 16;
      takt = Math.floor(s / 16);
      A = this.ak = AK[f[takt % f.length]];
    },
      los = (o) => this.satz(k, takt, A, t, n, o); /* ab einem Einsatz zählt der Takt neu */
    if (id === 'ich') { // Kreide: der Dauerton, die Frage, und ganz hinten läuft es schon
      const q = smooth(.42, 1, p);
      this.frage(k, takt, t, .34);
      los({ drone: .8 + .2 * p, dunkel: .10 + .35 * p, lauf: q * .7, auf: .06 + .34 * q, huete: q * .35 });
    } else if (id === 'ich-lernen') { // über die Berge: das Filter geht auf. Dann ins Tal, mit allem
      const q = smooth(.02, .58, p), tal = this.ab('tal', p > .60, p < .55, n);
      ruck(tal);
      if (n === 0) this.einschlag(t, tal < 0 ? .55 : 1);
      if (tal < 0) los({
        drone: 1 - smooth(0, .45, q),
        dunkel: .4 + .5 * q,
        lauf: .85,
        auf: .30 + .55 * q,
        pad: .25 + .55 * q,
        hell: 500 + 5200 * q,
        tor: smooth(.25, .5, p),
        huete: .25 + .5 * q,
        schlag: p > .24 ? .30 + .25 * q : 0
      });
      else los({ lauf: .9, auf: .92, kreis: .7, pad: .85, hell: 7200, tor: .35, bass: 1, schlag: 1, lead: tal >= 64 ? .8 : .45 });
    } else if (id === 'ich-orte') { // Weite: Fläche, Echo, kein Schlagzeug. Sobald gerechnet wird, kommt der Puls zurück
      const r = smooth(.60, .70, p);
      if (n === 0) this.einschlag(t, .5);
      if (r < .5) this.frage(k, takt, t, .20 * (1 - r));
      los({
        drone: .30 * (1 - r),
        dunkel: .5,
        lauf: .60 + .3 * r,
        auf: .48 + .3 * r,
        kreis: .55,
        pad: .60 + .2 * r,
        hell: 2600 + 3200 * r,
        tor: r * .8,
        chor: .5 * (1 - r),
        bass: r * .62,
        schlag: r * .62,
        huete: .16 + r * .6
      });
    } else if (id === 'ich-schichten') { // Weben: mit jeder Schicht eine Spur mehr, bis alles steht
      const h = clamp((p - .10) / .52), kipp = this.ab('kipp', p > .665, p < .60, n);
      ruck(kipp);
      if (n === 0) this.einschlag(t, kipp < 0 ? .45 : 1);
      if (kipp < 0) los({
        drone: .9 * (1 - smooth(.05, .35, h)),
        dunkel: .2 + .7 * h,
        lauf: .55 + .35 * h,
        auf: .18 + .66 * h,
        kreis: smooth(.45, 1, h) * .7,
        pad: .3 + .5 * h,
        hell: 500 + 5600 * h,
        tor: 1,
        bass: h > .3 ? .25 + .45 * h : 0,
        schlag: h > .15 ? .3 + .5 * h : 0,
        huete: .15 + .75 * h
      });
      else los({ lauf: .9, auf: .95, kreis: .8, pad: .9, hell: 7600, tor: .5, bass: 1, schlag: 1, voll: 1, lead: .7 });
    } else if (id === 'ich-wort') { // Würfeln: alles hält den Atem an, und es zieht an
      const z = smooth(.52, .97, p);
      if (n === 0) this.einschlag(t, .55);
      if (k % 4 === 0 || Math.random() < .16) this.ton('glas', A.s[Math.floor(Math.random() * 6)] + (Math.random() < .3 ? 12 : 0), t, .12 + Math.random() * .12, { pan: Math.random() * 1.4 - .7 });
      if (k % 2 === 0) this.hau('tick', t, .20, k % 4 ? .5 : -.5);
      los({
        drone: .7 * (1 - smooth(.1, .5, z)),
        dunkel: .15 + .6 * z,
        lauf: .30 + .6 * z,
        auf: .12 + .72 * z,
        pad: .22 + .55 * z,
        hell: 420 + 5600 * z,
        tor: 1,
        bass: z > .15 ? .2 + .35 * z : .28,
        schlag: .3 + .4 * z,
        huete: .2 + .7 * z
      });
    } else if (id === 'ich-abend') { // jede Zeile Programm bringt eine Spur dazu, dann die grosse Stelle über dem Wasser
      const zeile = clamp(Math.floor((p - .222) / .068) + 1, 0, 5),
        w = zeile / 5,
        h = this.ab('hoehe', p > .515, p < .46, n),
        nacht = smooth(.735, .80, p),
        v = 1 - nacht;
      if (h >= 0 && v > .02) {
        ruck(h);
        if (h === 0) this.einschlag(t, 1.1);
        los({
          drone: .7 * nacht,
          lauf: .95 * v,
          auf: .96,
          kreis: .85 * v,
          pad: v,
          hell: 8500,
          tor: .25,
          bass: v,
          schlag: v > .4 ? v : 0,
          voll: h >= 64 ? 1 : 0,
          lead: v,
          chor: .7 * v
        });
      }
      else if (nacht <= .5) {
        if (!zeile) this.frage(k, takt, t, .26);
        los({
          drone: .9 * (1 - w),
          dunkel: .15 + .5 * w,
          pad: zeile > 0 ? .3 + .4 * w : 0,
          hell: 700 + 4600 * w,
          tor: zeile > 2 ? .8 : 0,
          lauf: zeile > 1 ? .4 + .45 * w : 0,
          auf: .15 + .65 * w,
          kreis: zeile > 3 ? .5 : 0,
          huete: zeile > 2 ? .3 + .3 * w : 0,
          schlag: zeile > 3 ? .5 : 0,
          bass: zeile > 4 ? .5 : 0
        });
      }
      else {
        A = this.ak = AK.Dm;
        const g = this.ab('frage', p > .845, p < .81, n);
        if (g >= 0) this.frage(g % 16, Math.floor(g / 16), t, .40);
        los({ drone: .85, dunkel: .06 });
      }
    } else { // Sonnenaufgang: die Frage löst sich nach Dur, und alles, was da ist, spielt
      const s = this.ab('sonne', (id === 'ich-morgen' && p > .365) || id === 'ende', id === 'ich-morgen' && p < .30, n);
      if (s < 0) {
        A = this.ak = AK[p > .24 ? 'As' : 'Dm'];
        const q = smooth(.05, .36, p);
        this.frage(k, takt, t, .34 - .1 * q);
        los({
          drone: 1 - smooth(.25, .75, q),
          dunkel: .06 + .9 * q,
          pad: .75 * q,
          hell: 400 + 7000 * q * q,
          tor: smooth(.3, .8, q),
          lauf: .85 * q,
          auf: .05 + .85 * q,
          kreis: q > .6 ? .5 : 0,
          huete: q * .8,
          chor: .5 * q
        });
        if (q > .55 && k % (q > .85 ? 1 : 2) === 0) this.hau('klatsch', t, .05 + (q - .55) * .34);
      }
      else {
        const aus = id === 'ende' ? smooth(.30, .04, p) : 1;
        k = s % 16;
        takt = Math.floor(s / 16);
        n = s;
        if (s === 0) this.einschlag(t, 1.2);
        if (id !== 'ende') this.schluss = 0;
        if (aus > .25) {
          A = this.ak = AK[FOLGE['ich-morgen'][takt % 8]];
          los({
            lauf: .95 * aus,
            auf: .98,
            kreis: .9 * aus,
            pad: 1.05 * aus,
            hell: 9500,
            tor: .2,
            bass: aus,
            schlag: aus,
            voll: s >= 64 ? 1 : 0,
            lead: 1.1 * aus,
            T: DUR,
            chor: aus
          });
        }
        else {
          A = this.ak = AK.D;
          if (!this.schluss) {
            this.schluss = 1;
            this.einschlag(t, .7);
          }
          this.frage(k, takt, t, .30, true);
          los({ drone: .7, dunkel: .25, pad: .4, hell: 2200, chor: .4 });
        }
      }
    }
  }
  schritt(id, p) {
    const t = this.c.currentTime, da = !!this.K.glas && (id === 'ende' ? this.da || p > .12 : !!FOLGE[id]);
    if (da !== this.da) {
      this.da = da;
      this.aus.gain.setTargetAtTime(da ? .68 : 0, t, da || this.tonwerk.pause ? .12 : .9);
      if (!da) {
        this.dg.gain.setTargetAtTime(0, t, .9);
      }
      this.komp.ratio.setTargetAtTime(da ? 1.5 : 12, t, .5);
      this.komp.threshold.setTargetAtTime(da ? -12 : -24, t, .5);
 /* im Film darf es leise und laut sein */ if (da) {
        this.next = t + .08;
        this.n = this.n0 = 0;
        this.start = {};
        this.erst = '';
        if (id === 'ende') this.start.sonne = -16;
      }
    }
    if (!da) {
      this.wg.gain.setTargetAtTime(0, t, .3);
      return false;
    }
    if (this.next < t - .25) this.next = t + .05; // nach einer Pause (anderer Tab) neu einsetzen
    const zug = {
      ich: [.72, 1],
      'ich-lernen': [.42, .60],
      'ich-schichten': [.48, .665],
      'ich-wort': [.66, 1],
      'ich-abend': [.38, .515],
      'ich-morgen': [.12, .365]
    }[id],
      q = zug && p < zug[1] ? smooth(zug[0], zug[1], p) : 0;
    this.wg.gain.setTargetAtTime(q * q * .20, t, q ? .12 : .05);
    this.wf.frequency.setTargetAtTime(260 + 6200 * q * q, t, .1);
    while (this.next < t + .18) this.spiel(this.n++, Math.max(t, this.next), id, p), this.next += S;
    return true;
  }
}
