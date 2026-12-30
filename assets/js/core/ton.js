/* Klang: alles live erzeugt. Standardmässig aus. */
import { t } from './sprache.js';
import { damp, clamp, smooth } from './util.js';
import { Partitur } from './partitur.js';
import { Tonspur } from './tonspur.js';
import { Auto } from './auto.js';
import { TAKT } from './schnitt.js';
export class Ton {
  constructor(btn, regler) {
    this.btn = btn;
    this.an = false;
    this.wert = .7;
    if (regler) {
      const setz = () => {
        regler.style.setProperty('--v', regler.value + '%');
        this.stelle(regler.value / 100);
      };
      regler.addEventListener('input', setz);
      setz();
    }
    this.schlaege = [];
    this.t0 = null;
    btn.addEventListener('click', () => this.schalten());
  }
  /* Lautstärke: das Ohr hört in Stufen von Dezibel, darum steigt der Wert nicht gerade, sondern mit einer Potenz */
  stelle(v) {
    this.wert = v;
    this.laut?.gain.setTargetAtTime(v ** 1.8, this.ctx.currentTime, .04);
  }
  schalten() {
    if (!this.ctx) this.bau();
    this.an = !this.an;
    this.ctx.resume();
    this.master.gain.setTargetAtTime(this.an ? .8 : 0, this.ctx.currentTime, .35);
    this.direkt.gain.setTargetAtTime(this.an ? .92 : 0, this.ctx.currentTime, this.an ? .05 : .35);
    this.btn.setAttribute('aria-pressed', this.an);
    this.btn.lastElementChild.textContent = t(this.an ? 'Ton aus' : 'Ton an');
  }
  bau(ctx) {
    const c = this.ctx = ctx || new AudioContext(), m = this.master = c.createGain();
    m.gain.value = 0;
    const k = this.komp = c.createDynamicsCompressor();
    const aus = c.createGain();
    aus.gain.value = .42; // danach weiche Grenze: bis 0.7 unverändert, darüber sanft gegen 0.97, damit kein Knall übersteuert
    const gr = c.createWaveShaper(), gk = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) {
      const x = (i / 1024 - 1) * 2, a = Math.abs(x);
      gk[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27));
    }
    gr.curve = gk;
    const laut = this.laut = c.createGain();
    laut.gain.value = this.wert ** 1.8;
    laut.connect(c.destination);
    m.connect(k).connect(aus).connect(gr).connect(laut);
    this.direkt = c.createGain();
    this.direkt.gain.value = 0;
    this.direkt.connect(laut); // fertige Tonspur, am Kompressor vorbei
    // Raumhall aus Rauschen
    const L = c.sampleRate * 3.2, ir = c.createBuffer(2, L, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2);
    }
    this.hall = c.createConvolver();
    this.hall.buffer = ir;
    const hg = c.createGain();
    hg.gain.value = .5;
    this.hall.connect(hg).connect(m);
    // Fläche
    this.flaeche = c.createGain();
    this.flaeche.gain.value = 0;
    this.filter = c.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 420;
    this.filter.Q.value = .6;
    this.flaeche.connect(this.filter);
    this.filter.connect(m);
    this.filter.connect(this.hall);
    this.osc = [0, 1, 2, 3].map((i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = i % 2 ? 'triangle' : 'sawtooth';
      o.detune.value = (i - 1.5) * 7;
      g.gain.value = i % 2 ? .11 : .045;
      o.connect(g).connect(this.flaeche);
      o.start();
      return o;
    });
    // Wind / Feuer aus Rauschen
    const nb = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0);
    let b = 0;
    for (let i = 0; i < nd.length; i++) {
      b = b * .985 + (Math.random() * 2 - 1) * .12;
      nd[i] = b;
    }
    const quelle = () => {
      const s = c.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      s.start(0, Math.random() * 3);
      return s;
    };
    this.wind = c.createGain();
    this.wind.gain.value = 0;
    this.wf = c.createBiquadFilter();
    this.wf.type = 'bandpass';
    this.wf.frequency.value = 420;
    this.wf.Q.value = .8;
    quelle().connect(this.wf).connect(this.wind).connect(m);
    this.feuer = c.createGain();
    this.feuer.gain.value = 0;
    const ff = c.createBiquadFilter();
    ff.type = 'lowpass';
    ff.frequency.value = 260;
    quelle().connect(ff).connect(this.feuer).connect(m); // Regen: helles Prasseln plus dumpfes Rauschen
    const wb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), wd = wb.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = (Math.random() * 2 - 1) * (.35 + .65 * Math.random() ** 6);
    const rq = c.createBufferSource();
    rq.buffer = wb;
    rq.loop = true;
    this.regen = c.createGain();
    this.regen.gain.value = 0;
    const r1 = c.createBiquadFilter(), r2 = c.createBiquadFilter(), rg = c.createGain();
    r1.type = 'bandpass';
    r1.frequency.value = 5200;
    r1.Q.value = .5;
    r2.type = 'lowpass';
    r2.frequency.value = 700;
    rg.gain.value = .8;
    rq.connect(r1).connect(this.regen);
    rq.connect(r2).connect(rg).connect(this.regen);
    this.regen.connect(m);
    rq.start();
    // Kreide: rauhes Rauschen, solange an der Tafel geschrieben wird
    this.kreide = c.createGain();
    this.kreide.gain.value = 0;
    for (const [h, q, g] of [[1900, 2.2, .5], [4300, 1.6, 1]]) {
      const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain();
      s.buffer = wb;
      s.loop = true;
      b.type = 'bandpass';
      b.frequency.value = h;
      b.Q.value = q;
      v.gain.value = g;
      s.connect(b).connect(v).connect(this.kreide);
      s.start(0, h / 4000);
    }
    this.kreide.connect(m);
    this.kreide.connect(this.hall);
    this.film = new Partitur(this);
    this.spur = new Tonspur(this);
    this.nb = nb;
    this.auto = new Auto(this);
    this.pegel = { fl: 0, wi: 0, fe: 0, re: 0 };
  }
  /* Film nach Uhr: Takt 0 liegt kurz in der Zukunft, danach zählt nur noch die Uhr der Soundkarte */
  async filmAn(J = null) {
    if (!this.an) this.schalten();
    this.pause = false;
    await this.ctx.resume();
    await Promise.race([this.spur.fertig, new Promise((r) => setTimeout(r, 4000))]);
    for (let i = 0; i < 40 && !this.spur.da && !this.film.K.glas; i++) await new Promise((r) => setTimeout(r, 50));
    this.t0 = this.ctx.currentTime + (J === null ? .72 : .15 - J * TAKT);
    if (this.spur.da) this.spur.film(this.t0, J !== null);
    else this.film.film(this.t0);
  } // mit J: mitten im Film einsteigen, der Takt bleibt derselbe
  filmAus() {
    this.pause = true;
    this.t0 = null;
    this.vor = null;
    this.spur?.halt();
  } // Pause heisst auch: Musik still, bis es weitergeht oder man den Film verlässt
  hoerzeit() { return this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0); }
  get takt() { return this.t0 === null ? null : (this.hoerzeit() - this.t0) / TAKT; }
  /* Wie stark gerade ein Schlag nachklingt: 1 auf der grossen Trommel, 2 an den grossen Stellen */
  puls() {
    if (!this.an || !this.schlaege.length) return 0;
    const t = this.hoerzeit();
    let s = 0;
    this.schlaege = this.schlaege.filter((x) => x[0] > t - 2);
    for (const [z, v] of this.schlaege) if (z <= t) s = Math.max(s, v * Math.exp((z - t) * (v > 1.2 ? 3.2 : 7.5)));
    return s;
  }
  /* kurzer Klang: Frequenz, Dauer, Lautstärke, Art */
  kratz(v) {
    if (!this.an) return;
    this.kreide.gain.setTargetAtTime(v * (.035 + .075 * Math.random() ** 2), this.ctx.currentTime, .018);
  }
  ping(f = 660, d = .5, v = .1, art = 'sine', hall = true) {
    if (!this.an) return;
    if (this.spur.lauf) f = this.spur.rein(f);
    else if (this.film.da) f = this.film.rein(f);
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = art;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g);
    g.connect(this.master);
    if (hall) g.connect(this.hall);
    o.start(t);
    o.stop(t + d + .05);
  }
  klick(f = 3200, v = .16, q = 7) {
    if (!this.an) return;
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.nb;
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.setValueAtTime(v * 9, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + .045);
    s.connect(b).connect(g);
    g.connect(this.master);
    g.connect(this.hall);
    s.start(t, Math.random() * 3, .07);
  }
  donner(v = .8) {
    if (!this.an) return;
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.nb;
    s.playbackRate.value = .55;
    b.type = 'lowpass';
    b.frequency.setValueAtTime(900, t);
    b.frequency.exponentialRampToValueAtTime(90, t + 1.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 5, t + .05);
    for (let i = 1; i < 6; i++) g.gain.linearRampToValueAtTime(v * (3.6 - i * .55) * (.5 + Math.random() * .7), t + i * .42);
    g.gain.exponentialRampToValueAtTime(.001, t + 4.4);
    s.connect(b).connect(g);
    g.connect(this.master);
    g.connect(this.hall);
    s.start(t, Math.random(), 4.5);
  }
  /* Autos: siehe auto.js */
  motor(da, P, knall) { if (this.an) this.auto.motor(da, P, knall); }
  renn(da, W, andere, dt) { if (this.an) this.auto.renn(da, W, andere, dt); }
  krach(v, pan, nah) { if (this.an) this.auto.krach(v, pan, nah); }
  schritt(items, dt) {
    if (!this.an) return;
    const i = items.find((q) => q.top <= innerHeight * .5 && q.top + q.h > innerHeight * .5),
      id = i?.el.id,
      p = i?.raw || 0,
      t = this.ctx.currentTime;
    if (this.pause && !/^(ich|ende)/.test(id || '')) this.pause = false;
    const [vi, vp] = this.pause ? ['', 0] : this.vor || [id, p],
      spur = !this.pause && this.spur.da && (this.t0 === null || this.spur.plan) && this.spur.schritt(id, p),
      film = this.film.schritt(spur ? '' : vi, vp) || spur;
    if (id !== 'ich') this.kreide.gain.setTargetAtTime(0, t, .03);
    const A = {
      start: [55, 1.5, 2, 3],
      koennen: [65.4, 1.5, 2.25, 3],
      uhr: [49, 1.5, 2, 2.667],
      motor: [36.7, 2, 3, 4],
      loch: [32.7, 1.5, 2, 2.12],
      forschung: [58.3, 1.5, 2, 2.52],
      lernen: [65.4, 1.5, 2.25, 2.997],
      rennen: [43.7, 1.5, 2, 3],
      raum: [58.3, 1.498, 2.245, 2.997],
      rauschen: [73.4, 1.335, 2, 2.67],
      figur: [65.4, 1.26, 2, 3],
      netz: [55, 1.5, 2.25, 3.37],
      kino: [41.2, 1.5, 2.38, 3],
      ende: [65.4, 1.5, 2.5, 4]
    }[id] || this.A || [55, 1.5, 2, 3];
    this.A = A;
    this.osc.forEach((o, k) => o.frequency.setTargetAtTime(A[0] * (k ? A[k] : 1), t, 1.2));
    this.filter.frequency.setTargetAtTime(280 + p * 900 + (id === 'kino' ? 500 * Math.sin(p * 3.14) : 0), t, .6);
    this.auto.ruhe();
    const g = this.pegel;
    g.fl = damp(g.fl, film ? 0 : id ? (id === 'uhr' ? .30 : id === 'motor' ? .10 : .55) : .15, 1.5, dt);
    g.wi = damp(g.wi, id === 'kino' ? .27 + .22 * Math.sin(p * 9) ** 2 : id === 'raum' ? .06 : 0, 1.2, dt);
    g.fe = damp(g.fe, this.feuerAn && id === 'raum' ? 1.1 : 0, 2, dt);
    g.re = damp(g.re, id === 'raum' ? (this.regenAn || 0) * .085 : 0, 1.6, dt);
    this.regen.gain.setTargetAtTime(g.re, t, .1);
    this.flaeche.gain.setTargetAtTime(g.fl, t, .1);
    this.wind.gain.setTargetAtTime(g.wi * (1 + .5 * Math.sin(t * .7) * Math.sin(t * .31)), t, .2);
    this.wf.frequency.setTargetAtTime(360 + 260 * Math.sin(t * .43) * Math.sin(t * .17), t, .3);
    this.feuer.gain.setTargetAtTime(g.fe, t, .1);
    if (g.fe > .4 && Math.random() < dt * 7) this.klick(900 + Math.random() * 2600, .05 + Math.random() * .12, 3);
  }
}
