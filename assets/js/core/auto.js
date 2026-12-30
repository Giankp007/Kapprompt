/* Alles, was ein Auto hören lässt: Motoren (core/motorklang.js, gerechnet im Tonfaden), dazu Fahrtwind, Reifen, Aufprall
   und Wagen, die vorbeifahren. Jede Stimme verstummt von selbst, sobald eine Welt sie nicht mehr bedient. */
import { clamp, damp } from './util.js';
export class Auto {
  constructor(ton) {
    const c = this.c = ton.ctx;
    this.ziel = c.createGain();
    this.ziel.connect(ton.master);
    const h = c.createGain();
    h.gain.value = .09;
    this.ziel.connect(h).connect(ton.hall);
    this.S = {};
    c.audioWorklet?.addModule(new URL('./motorklang.js', import.meta.url)).then(() => (this.da = true)).catch((e) => console.warn('Motorklang', e));
    /* Aufprall: dumpfer Schlag, berstendes Blech, Splitter. Drei Fassungen, einmal gerechnet */
    const sr = c.sampleRate;
    this.schlag = [0, 1, 2].map((s) => {
      const n = sr * 1.3 | 0,
        b = c.createBuffer(1, n, sr),
        d = b.getChannelData(0),
        M = [283, 461, 655, 987, 1490, 2210, 3170].map((f) => [f * (.86 + Math.random() * .3) * 6.2832 / sr, .10 + Math.random() * .16, 7 + f / 170, Math.random() * 6]);
      let l = 0, l2 = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, w = Math.random() * 2 - 1;
        l += (w - l) * (.05 + .45 * Math.exp(-t * 16));
        l2 += (w - l2) * .6;
        let x = Math.sin(6.2832 * (42 * t + 2.6 * (1 - Math.exp(-t * 26)))) * Math.exp(-t * 11) * 1.1 + l * 2.6 * Math.exp(-t * 9) * (1 - Math.exp(-t * 900));
        for (const [f, a, k, p] of M) x += Math.sin(f * i + p) * a * Math.exp(-t * k);
        d[i] = x * .62;
      }
      for (let k = 0; k < 9 + s * 3; k++) {
        const o = sr * (.07 + Math.random() ** 1.6 * .95) | 0,
          f = 2400 + Math.random() * 4200,
          a = .05 + Math.random() * .13;
        for (let i = 0; i < 1800 && o + i < n; i++) d[o + i] += Math.sin(i * f * 6.2832 / sr) * a * Math.exp(-i / sr * (110 + Math.random() * 2));
      }
      return b;
    });
    /* Fahrtwind und quietschende Reifen */
    const rausch = (r = 1) => {
      const s = c.createBufferSource();
      s.buffer = ton.nb;
      s.loop = true;
      s.playbackRate.value = r;
      s.start(0, Math.random() * 3);
      return s;
    },
      bp = (f, q) => {
        const b = c.createBiquadFilter();
        b.type = 'bandpass';
        b.frequency.value = f;
        b.Q.value = q;
        return b;
      },
      g0 = () => {
        const g = c.createGain();
        g.gain.value = 0;
        return g;
      };
    this.wf = bp(500, .6);
    this.wind = g0();
    rausch(1.6).connect(this.wf).connect(this.wind).connect(this.ziel);
    this.reifen = g0();
    this.rf = [bp(960, 9), bp(1460, 11)];
    const rq = rausch(2.4);
    for (const f of this.rf) rq.connect(f).connect(this.reifen);
    this.ro = c.createOscillator();
    this.ro.type = 'triangle';
    this.ro.frequency.value = 900;
    const rg = c.createGain();
    rg.gain.value = .012;
    this.ro.connect(rg).connect(this.reifen);
    this.ro.start();
    this.reifen.connect(this.ziel);
    this.q = 0;
  }
  stimme(name, art) {
    if (!this.da) return null;
    if (this.S[name]) {
      this.S[name].frisch = 2;
      return this.S[name];
    }
    const c = this.c,
      n = new AudioWorkletNode(c, 'motorklang', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { art, saat: 1 + Math.random() * 1e8 | 0 } }),
      tp = c.createBiquadFilter(),
      pan = c.createStereoPanner(),
      g = c.createGain();
    tp.type = 'lowpass';
    tp.frequency.value = 18000;
    tp.Q.value = .4;
    n.connect(tp).connect(pan).connect(g).connect(this.ziel);
    const s = this.S[name] = { n, tp, pan, g, frisch: 2 };
    n.port.onmessage = (e) => s.knall?.(e.data);
    return s;
  }
  stell(s, P) { for (const k in P) s.n.parameters.get(k).value = P[k]; }
  /* Reihensechser auf dem Prüfstand */
  motor(da, P, knall) {
    const s = da || this.S.motor ? this.stimme('motor', 'sechs') : null;
    if (!s) return;
    s.knall = knall;
    this.stell(s, { ...P, da: da * (.42 + 1.55 * Math.exp(-(((P.uml || 0) / 1900) ** 2))) });
  }
  /* Rennen: der Wagen, dem die Kamera folgt, und die nächsten zwei daneben */
  renn(da, W, andere, dt) {
    const t = this.c.currentTime, s = this.stimme('renn', 'renn');
    if (!s) return;
    this.stell(s, { uml: W.uml, gas: W.gas, kappe: W.kappe, offen: 1, schub: .55, da: da * .23 });
    s.tp.frequency.setTargetAtTime(W.fern ? 2600 : 15000, t, .3);
    for (let i = 0; i < 2; i++) {
      const a = andere[i], o = a || this.S['renn' + i] ? this.stimme('renn' + i, 'renn') : null;
      if (!o) continue;
      if (!a) {
        this.stell(o, { da: 0 });
        continue;
      }
      this.stell(o, { uml: a.uml * a.dopp, gas: a.gas, kappe: 0, offen: 1, schub: 0, da: da * .36 * a.nah });
      o.pan.pan.setTargetAtTime(clamp(a.pan, -.85, .85), t, .04);
      o.tp.frequency.setTargetAtTime(900 + 9000 * a.nah * a.nah, t, .05);
    }
    const v = W.v / 105;
    this.wf.frequency.setTargetAtTime(320 + 900 * v, t, .1);
    this.wind.gain.setTargetAtTime(da * v * v * .34, t, .1);
    this.q = damp(this.q, W.quer, W.quer > this.q ? 16 : 7, dt);
    const f = 820 + 240 * this.q + 60 * Math.sin(t * 23) + 40 * Math.random();
    this.ro.frequency.setTargetAtTime(f, t, .02);
    this.rf[0].frequency.setTargetAtTime(f * 1.02, t, .02);
    this.rf[1].frequency.setTargetAtTime(f * 1.53, t, .02);
    this.reifen.gain.setTargetAtTime(da * this.q * .42, t, .03);
    this.fahrt = 2;
  }
  krach(v, pan, nah) {
    const c = this.c,
      t = c.currentTime,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      p = c.createStereoPanner(),
      g = c.createGain();
    s.buffer = this.schlag[Math.random() * 3 | 0];
    s.playbackRate.value = .82 + Math.random() * .4;
    b.type = 'lowpass';
    b.frequency.value = 500 + 11000 * nah * nah;
    p.pan.value = clamp(pan, -.9, .9);
    g.gain.value = v * .62;
    s.connect(b).connect(p).connect(g).connect(this.ziel);
    s.start(t);
  }
  /* einmal pro Bild: Was niemand mehr bedient, wird leise */
  ruhe() {
    const t = this.c.currentTime;
    for (const k in this.S) {
      const s = this.S[k];
      if (s.frisch > 0) s.frisch--;
      else if (s.frisch === 0) {
        s.frisch = -1;
        this.stell(s, { da: 0, gas: 0 });
      }
    }
    if (this.fahrt > 0 && !--this.fahrt) {
      this.wind.gain.setTargetAtTime(0, t, .1);
      this.reifen.gain.setTargetAtTime(0, t, .05);
    }
  }
}
