/* ============================================================
   Bühne: ein Renderer, eine Leinwand für alle Welten.
   Jede Welt rendert in HDR, zwei Nachbarn lösen sich beim
   Scrollen ineinander auf, danach Bloom, Tonwert und Korn.
   ============================================================ */
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, damp, lerp, mobile, reduce, params, eile, luft } from './util.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, ...extra });

const MIX = /* glsl */`
varying vec2 vUv; uniform sampler2D a, b; uniform float t, asp, film; uniform vec2 zug; uniform vec3 rand;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  if (film > .5) { /* im Film: durch das alte Bild hindurch ins nächste fahren */
    float k = smoothstep(.22, .78, t), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), u = 1. - t; vec2 m = vUv - .5; vec3 A = vec3(0.), B = vec3(0.); const float N = ${mobile ? '10.' : '22.'};
    for (float i = 0.; i < N; i++) { float s = (i + j) / N; A += min(texture2D(a, .5 + m * (1. - zug.x * t * t * .50) * (1. - zug.x * t * .09 * s)).rgb, vec3(4.)); B += min(texture2D(b, .5 + m * (1. - zug.y * u * u * .20) * (1. - zug.y * u * .07 * s)).rgb, vec3(4.)); }
    A /= N; B /= N; gl_FragColor = vec4(mix(A, B, k) + (A + B) * k * (1. - k) * .7, 1.); return;
  }
  vec2 q = vUv * vec2(asp, 1.);
  float w = n(q*2.3)*.55 + n(q*6.1+7.)*.28 + n(q*17.+3.)*.17;
  float e = vUv.y * .62 + w * .5;                 // von unten nach oben, wie der Scroll
  float k = t * 1.36 - .18;
  float m = smoothstep(k - .07, k + .07, e);      // 1 = alte Welt
  float edge = m * (1. - m) * 4.;
  vec2 d = vec2(n(q*5.+t*2.)-.5, n(q*5.+9.)-.5) * edge * .05;
  vec3 c = mix(texture2D(b, vUv + d).rgb, texture2D(a, vUv + d).rgb, m);
  gl_FragColor = vec4(min(max(c, 0.), vec3(9.)) + rand * edge * edge * .55, 1.);
}`;

const DOF = /* glsl */`
varying vec2 vUv; uniform sampler2D a, z; uniform vec2 px; uniform float near, far, focus, ap, maxr;
float dist(vec2 u){ float d = texture2D(z, u).x * 2. - 1.; return 2. * near * far / (far + near - d * (far - near)); }
float coc(float d){ return clamp(abs(d - focus) / d * ap, 0., maxr); }
void main(){
  float d0 = dist(vUv), c0 = coc(d0); vec3 s = texture2D(a, vUv).rgb; float w = 1.; float r = .6;
  for (float i = 0.; i < 44.; i++) {
    float g = i * 2.39996; r += 1.15 * maxr / 44.;
    vec2 u = vUv + vec2(cos(g), sin(g)) * px * r; float d = dist(u), c = coc(d);
    if (d > d0) c = min(c, c0 * 2.);
    float m = smoothstep(r - .8, r + .8, c); s += mix(s / w, min(texture2D(a, u).rgb, vec3(14.)), m); w += 1.;
  }
  gl_FragColor = vec4(s / w, 1.);
}`;

const FIN = /* glsl */`
varying vec2 vUv; uniform sampler2D a; uniform vec2 px; uniform float exposure, time, vig, grain, ca, asp, bw, bars, sat, scharf, stoss; uniform vec3 lift, gain;
vec3 rrt(vec3 v){ vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
vec3 aces(vec3 c){
  const mat3 I = mat3(vec3(.59719,.07600,.02840), vec3(.35458,.90834,.13383), vec3(.04823,.01566,.83777));
  const mat3 O = mat3(vec3(1.60475,-.10208,-.00327), vec3(-.53108,1.10813,-.07276), vec3(-.07367,-.00605,1.07602));
  return clamp(O * rrt(I * c), 0., 1.);
}
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 d = vUv - .5; float r2 = dot(d * vec2(min(asp, 1.6), 1.), d * vec2(min(asp, 1.6), 1.));
  vec2 u = .5 + d * (1. - .016 * stoss), o = d * r2 * (ca + .010 * stoss); vec3 c = vec3(texture2D(a, u - o).r, texture2D(a, u).g, texture2D(a, u + o).b); /* stoss: Das Bild zuckt mit dem Bass */
  if (scharf > .01) { /* nachschärfen, ohne Säume: nie heller oder dunkler als die Nachbarn erlauben */
    vec3 m = texture2D(a, u).rgb, n = texture2D(a, u + vec2(0., px.y)).rgb, s = texture2D(a, u - vec2(0., px.y)).rgb, e = texture2D(a, u + vec2(px.x, 0.)).rgb, w = texture2D(a, u - vec2(px.x, 0.)).rgb;
    vec3 lo = min(m, min(min(n, s), min(e, w))), hi = max(m, max(max(n, s), max(e, w))), q = m + (m - (n + s + e + w) * .25) * scharf; c = max(c + clamp(q, lo - (hi - lo) * .12, hi + (hi - lo) * .12) - m, 0.); }
  c *= exposure * (1. + .11 * stoss) * (1. - vig * smoothstep(.12, .95, r2 * 1.9));
  c = aces(c); float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, sat * (1. - bw)); c = pow(max(c, 0.), vec3(1.) / gain) + lift * (1. - l) * (1. - l);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (h(gl_FragCoord.xy + fract(time) * 917.) - .5) * grain * (1.15 - l);
  float bh = max(0., (1. - asp / 2.39) * .5) * bars; c *= step(bh, vUv.y) * step(vUv.y, 1. - bh);
  gl_FragColor = vec4(c, 1.);
}`;

export class Buehne {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.autoClear = true;
    r.info.autoReset = true;
    this.fest = params.has('q') ? +params.get('q') : 0;
    this.aus = Math.min(devicePixelRatio || 1, mobile ? 1.6 : 1.75); // so fein ist die Leinwand; gerechnet wird je nach Leistung gröber oder feiner
    this.maxDpr = mobile ? this.aus : Math.max(this.aus, 1.3);
    this.scale = this.fest || (mobile ? Math.min(this.aus, 1.25) : Math.min(this.aus, 1.5));
    /* Sparstufen für schwache Grafikchips: 1 = halbe Kantenglättung und gröberer Schein, 2 = ohne Kantenglättung, halbe Schritte in Wolken und Nebel.
       uSpar teilen sich die Welten: Anteil der Rechenschritte, den ein Shader noch machen soll */
    this.spar = 0;
    this.uSpar = { value: 1 };
    this.zaeh = 0;
    {
      let n = '';
      try {
        const g = r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info');
        n = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER));
      } catch { }
      this.chip = n;
      if (!this.fest && !mobile && /Iris|UHD|HD Graphics|Radeon\(TM\) (Vega|Graphics)|Vega \d+ |SwiftShader|Basic Render/i.test(n) && !/Arc|RTX|GTX|RX \d/i.test(n)) {
        this.scale = Math.min(this.scale, .9);
        this.spar = 1;
      }
    } // im Prozessor eingebaute Grafik: gleich sparsam anfangen, statt erst zu stocken
    this.items = [];
    this.pointer = new THREE.Vector2();
    this.ptr = new THREE.Vector2();
    this.t = 0;
    this.last = 0;
    this.quad = new FullScreenQuad();
    this.mMix = pass({
      a: { value: null },
      b: { value: null },
      t: { value: 0 },
      asp: { value: 1 },
      film: { value: 0 },
      zug: { value: new THREE.Vector2(1, 1) },
      rand: { value: new THREE.Color(1.0, .3, .1) }
    }, MIX);
    this.mDof = pass({
      a: { value: null },
      z: { value: null },
      px: { value: new THREE.Vector2() },
      near: { value: .1 },
      far: { value: 100 },
      focus: { value: 5 },
      ap: { value: 1 },
      maxr: { value: 10 }
    }, DOF);
    this.mFin = pass({
      stoss: { value: 0 },
      a: { value: null },
      px: { value: new THREE.Vector2() },
      scharf: { value: .2 },
      exposure: { value: 1 },
      time: { value: 0 },
      vig: { value: .5 },
      grain: { value: .035 },
      ca: { value: .003 },
      asp: { value: 1 },
      bw: { value: 0 },
      bars: { value: 0 },
      sat: { value: 1 },
      lift: { value: new THREE.Vector3() },
      gain: { value: new THREE.Vector3(1, 1, 1) }
    }, FIN);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .5, .6, 1);
    this.look = { scharf: .2, exposure: 1, bloom: .4, radius: .6, threshold: 1, vig: .5, sat: 1, bw: 0, bars: 0, ca: .003, grain: .035 };
    const mk = (depth, samples) => {
      const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
      if (depth) {
        t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
      }
      return t;
    };
    this.mk = mk;
    const s = this.proben();
    this.rA = mk(true, s);
    this.rB = mk(true, s);
    this.rA2 = mk(false, 0);
    this.rB2 = mk(false, 0);
    this.rM = mk(false, 0);
    this.rW = mk(true, s);
    this.rW.setSize(96, 48);
    addEventListener('pointermove', (e) => {
      this.ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
      this.lastMove = performance.now();
    }, { passive: true });
    addEventListener('resize', () => this.resize());
    this.times = [];
    this.resize();
  }

  proben() { return this.spar > 1 ? 0 : this.spar || mobile ? 2 : 4; }
  stufe(n) {
    if (n === this.spar) return;
    const vor = this.proben();
    this.spar = n;
    this.uSpar.value = n > 1 ? .5 : n ? .75 : 1;
    this.zaeh = 0;
    if (this.proben() !== vor) for (const k of ['rA', 'rB']) {
      this[k].depthTexture?.dispose();
      this[k].dispose();
      this[k] = this.mk(true, this.proben());
    }
    this.resize();
  }

  add(section, loader) { this.items.push({ el: section, loader, world: null, state: 0, p: 0, raw: 0, top: 1e9, h: 0 }); }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(this.fest || this.aus);
    this.renderer.setSize(w, h, false);
    const W = Math.max(2, Math.round(w * this.scale)), H = Math.max(2, Math.round(h * this.scale));
    this.W = W;
    this.H = H;
    for (const r of [this.rA, this.rB, this.rA2, this.rB2, this.rM]) r.setSize(W, H);
    const bl = this.spar ? 3 : 2;
    this.bloom.setSize(W / bl, H / bl);
    this.dirty = true;
    for (const i of this.items) if (i.world) this.fit(i.world);
  }
  fit(world) {
    const c = world.camera;
    if (c?.isPerspectiveCamera) {
      c.aspect = this.w / this.h;
      c.updateProjectionMatrix();
    }
    world.resize?.(this.w, this.h, this.scale);
  }

  async load(i) {
    if (i.state) return i.ready;
    i.state = 1;
    const t0 = performance.now();
    i.ready = (async () => {
      try {
        const World = await i.loader();
        const w = new World(this, i.el);
        await w.init();
        this.fit(w);
        if (!w.eigen) await this.vor(w.scene, w.camera);
        await this.probe(w);
        i.world = w;
        i.state = 2;
        i.ms = Math.round(performance.now() - t0);
        this.dirty = true;
        i.el.classList.add('bereit');
      } catch (e) {
        i.state = 3;
        i.el.classList.add('ohne-3d');
        console.warn('Welt lädt nicht:', i.el.id, e);
      }
    })();
    return i.ready;
  }

  /* Shader für genau das Ziel übersetzen, in das später gezeichnet wird. Sonst übersetzt der Treiber beim ersten Bild alles noch einmal. */
  async vor(scene, camera) {
    const R = this.renderer, a = R.getRenderTarget();
    R.setRenderTarget(this.rW);
    const p = R.compileAsync(scene, camera);
    R.setRenderTarget(a);
    await Promise.race([p, new Promise((r) => setTimeout(r, 15000))]);
  } // manche Treiber melden nie «fertig». Dann übersetzt das erste Zeichnen den Rest
  /* Texturen einzeln hochladen, dann einmal klein und unsichtbar zeichnen: Beim Hinscrollen ist alles schon auf der Grafikkarte */
  async probe(w) {
    const R = this.renderer,
      T = new Set(),
      nimm = (v) => {
        if (v?.isTexture && !v.isRenderTargetTexture && v.image) T.add(v);
      };
    w.scene.traverse((o) => {
      for (const m of [o.material].flat()) if (m) {
        for (const k in m) nimm(m[k]);
        if (m.uniforms) for (const k in m.uniforms) nimm(m.uniforms[k]?.value);
      }
    });
    w.texturen?.forEach(nimm);
    for (const t of T) { try { R.initTexture(t); } catch { } await luft(0); }
    const frei = [];
    w.scene.traverse((o) => {
      if (o.frustumCulled && (o.isMesh || o.isPoints || o.isLine)) {
        frei.push(o);
        o.frustumCulled = false;
      }
    });
    await luft(0);
    try {
      w.update({ p: 0, dt: .001, t: this.t, pointer: this.pointer, vis: 0, stage: this });
      if (w.eigen) w.render(R, this.rW, this);
      else {
        R.setRenderTarget(this.rW);
        R.render(w.scene, w.camera);
      }
    } finally {
      R.setRenderTarget(null);
      for (const o of frei) o.frustumCulled = true;
    }
    await luft(0);
  }

  measure() {
    const vh = innerHeight;
    for (const i of this.items) {
      const r = i.el.getBoundingClientRect();
      i.top = r.top;
      i.h = r.height;
      const range = r.height - vh;
      i.raw = range > 10 ? clamp(-r.top / range) : clamp(1 - (r.top + r.height) / (vh + r.height));
      i.vis = r.top < vh && r.bottom > 0;
    }
  }

  start() {
    if (reduce) for (const e of ['pointerdown', 'pointermove', 'pointerup', 'keyup', 'click', 'submit']) addEventListener(e, () => {
      this.dirty = true;
    }, { passive: true });
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  frame(now) {
    const dtRaw = (now - this.last) / 1000;
    this.last = now;
    if (document.hidden) return;
    const dt = clamp(dtRaw, 0.001, .05);
    this.measure();
    const vh = innerHeight;
    const da = this.items.find((i) => !i.state && i.top < vh && i.top + i.h > 0);
    eile.ms = !this.gezeigt ? 40 : da || this.wartet ? 14 : 5;
    if (da) {
      this.wartet = this.load(da).finally(() => {
        this.wartet = null;
      });
    } // jemand schaut schon hin: grössere Häppchen
    else if (this.gezeigt && !this.laedt && !this.wartet) {
      const a = this.items.findIndex((i) => i.top + i.h > vh * .5),
        n = this.items.find((i, k) => !i.state && k >= a - 1 && k <= a + (this.nachUhr ? 8 : mobile ? 1 : 3));
      if (n) this.laedt = this.load(n).finally(() => {
        setTimeout(() => {
          this.laedt = null;
        }, 250);
      });
    } // sonst die nächsten Kapitel in Ruhe vorbereiten, eines nach dem anderen
    const vis = this.items.filter((i) => i.vis);
    for (const i of vis) {
      const s = (1 - clamp((vh - i.top - i.h) / (vh * .16))).toFixed(2);
      if (s !== i.schatten) {
        i.schatten = s;
        i.el.style.setProperty('--schatten', s);
      }
    } // Textschatten vor dem Überblenden ausblenden
    const z = this.items[this.items.length - 1], hoch = Math.min(0, Math.round(z.top + z.h - vh));
    if (hoch !== this.hoch) {
      this.hoch = hoch;
      this.canvas.style.transform = hoch ? `translate3d(0,${hoch}px,0)` : '';
    } // am Seitenende mit dem Text mitlaufen
    this.onframe?.(this.items, dt);
    if (this.nachUhr) this.measure(); // Film nach Musik: ohne Nachlauf
    let act = vis.filter((i) => i.world);
    this.canvas.classList.toggle('warte', vis.length > 0 && !act.length);
    if (!act.length) return;
    let moved = this.dirty;
    this.dirty = false;
    for (const i of act) {
      const o = i.p;
      i.p = reduce || this.nachUhr ? i.raw : damp(i.p, i.raw, 7, dt);
      if (Math.abs(i.p - i.raw) < 1e-5) i.p = i.raw;
      if (i.p !== o) moved = true;
    }
    if (!reduce) {
      this.t += dt;
      this.pointer.x = damp(this.pointer.x, this.ptr.x, 5, dt);
      this.pointer.y = damp(this.pointer.y, this.ptr.y, 5, dt);
    }
    else {
      this.t = 4;
      if (moved) this.nach = 60;
      if (!(this.nach-- > 0) && !act.some((i) => i.world.lebt)) return;
    } // ruhige Darstellung: nur nach einer Eingabe kurz nachrechnen, dann Standbild
    act = act.slice(0, 2);
    const A = act[0], B = act[1];
    const t = B ? clamp(1 - B.top / vh) : 0;
    const R = this.renderer;
    const wach = act.some((i) => i.world.lebt),
      ctx = (i) => ({ p: i.p, dt: reduce && !wach ? .05 : dt, t: this.t, pointer: this.pointer, vis: B ? (i === A ? 1 - t : t) : 1, stage: this });
    const draw = (i, rt, rt2) => {
      const w = i.world;
      w.update(ctx(i));
      if (w.eigen) w.render(R, rt, this); else { R.setRenderTarget(rt); R.render(w.scene, w.camera); }
      const d = w.dof;
      if (!d || d.ap < .05 || mobile) return rt;
      const u = this.mDof.uniforms;
      u.a.value = rt.texture;
      u.z.value = rt.depthTexture;
      u.px.value.set(1 / this.W, 1 / this.H);
      u.near.value = w.camera.near;
      u.far.value = w.camera.far;
      u.focus.value = d.focus;
      const k = this.H / 1000;
      u.ap.value = d.ap * k;
      u.maxr.value = (d.max || 14) * k;
      this.blit(this.mDof, rt2);
      return rt2;
    };
    const vA = t < .995 || !B, vB = B && t > .005;
    let src;
    const tA = vA ? draw(A, this.rA, this.rA2) : null;
    const tB = vB ? draw(B, this.rB, this.rB2) : null;
    const u = this.mMix.uniforms;
    u.asp.value = this.w / this.h;
    u.film.value = A.world.film && B?.world.film ? 1 : 0;
    u.zug.value.set(A.world.zug ?? 1, B?.world.zug ?? 1);
 /* 0: diese Welt fliegt selbst, das Bild bleibt ungezoomt */ u.rand.value.setRGB(1, .3, .1).multiplyScalar(1 / Math.max(1, lerp(A.world.look?.exposure ?? 1, B?.world.look?.exposure ?? 1, t))); // Glutrand bei Nachtbelichtung nicht überstrahlen
    if (tA && tB) {
      u.a.value = tA.texture;
      u.b.value = tB.texture;
      u.t.value = t;
    } else {
      u.a.value = u.b.value = (tA || tB).texture;
      u.t.value = 0;
    }
    this.blit(this.mMix, this.rM);
    src = this.rM;
    const L = this.look,
      la = (A.world.look || {}),
      lb = B ? (B.world.look || {}) : la,
      D = { scharf: .2, exposure: 1, bloom: .4, radius: .6, threshold: 1, vig: .5, sat: 1, bw: 0, bars: 0, ca: .003, grain: .035 };
    for (const k in D) L[k] = lerp(la[k] ?? D[k], lb[k] ?? D[k], t);
    const Z = [0, 0, 0], O = [1, 1, 1], li = la.lift || Z, l2 = lb.lift || Z, ga = la.gain || O, g2 = lb.gain || O;
    this.bloom.strength = L.bloom;
    this.bloom.radius = L.radius;
    this.bloom.threshold = L.threshold;
    if (L.bloom > .01) this.bloom.render(R, null, src, dt, false);
    const f = this.mFin.uniforms;
    f.a.value = src.texture;
    f.exposure.value = L.exposure;
    f.stoss.value = !reduce && A.world.film ? Math.min(2, this.ton?.puls() || 0) : 0;
    f.time.value = reduce ? 0 : this.t;
    f.vig.value = L.vig;
    f.grain.value = L.grain;
    f.ca.value = L.ca;
    f.asp.value = this.w / this.h;
    f.bw.value = L.bw;
    f.bars.value = L.bars;
    f.sat.value = L.sat;
    f.scharf.value = L.scharf + clamp((this.aus - this.scale) * .9, 0, .45);
    f.px.value.set(1 / this.W, 1 / this.H);
    f.lift.value.set(lerp(li[0], l2[0], t), lerp(li[1], l2[1], t), lerp(li[2], l2[2], t));
    f.gain.value.set(lerp(ga[0], g2[0], t), lerp(ga[1], g2[1], t), lerp(ga[2], g2[2], t));
    this.blit(this.mFin, null);
    this.gezeigt = true;
    if (!this.fest && !reduce) this.adapt(dtRaw);
  }
  blit(mat, rt) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(rt);
    this.quad.render(this.renderer);
  }

  /* Bildrate beobachten und Auflösung nachführen */
  adapt(dt) {
    if (dt > .25) { this.times.length = 0; return; }
    this.times.push(dt);
    const z = this.times.length;
    if (z !== 12 && z < 50) return;
    const s = [...this.times].sort((a, b) => a - b), m = s[z >> 1];
    if (z === 12 && m < .032) return;
    this.times.length = 0; // stockt es deutlich, nicht erst nach 50 Bildern reagieren
    let n = this.scale;
    if (m > .0225) n = Math.max(this.spar > 1 ? .5 : mobile ? .7 : .66, Math.min(n, this.aus * 1.05) * (m > .032 ? Math.max(.6, Math.sqrt(.018 / m)) : .84));
    else if (n > this.aus && m > (this.takt || .02) * 1.25) {
      n = this.aus;
      this.maxDpr = this.aus;
    } // feiner als der Bildschirm nur, solange es gratis ist
    else if (m < .0125 && this.last > (this.gebremst || 0)) {
      this.takt = m;
      n = n < this.aus - .03 ? Math.min(this.aus, n * 1.15) : this.maxDpr;
    }
    if (m > .0225) {
      this.pause = Math.min(180000, (this.pause || 7500) * 2);
      this.gebremst = this.last + this.pause;
    } // nach einem Einbruch erst warten, dann vorsichtig wieder schärfer
    if (m > .0225 && n < .9 && !this.spar) {
      this.scale = Math.max(n, .8);
      this.stufe(1);
      return;
    } // zuerst sparsamer rechnen, dann erst unschärfer werden
    if (m > .0225 && this.spar === 1 && this.scale <= (mobile ? .72 : .68) && ++this.zaeh > 1) { this.stufe(2); return; }
    if (this.spar > 1 && this.scale >= this.aus - .04 && m < .0125) { this.stufe(1); return; }
    if (Math.abs(n - this.scale) > .03) { this.scale = n; this.resize(); }
  }
}

/* Studio-Umgebung aus Softboxen für Spiegelungen, ohne HDR-Datei */
export function studio(renderer, boxes, bg = 0x05070a) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(bg);
  for (const [x, y, z, w, h, c, i] of boxes) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  }
  const g = new THREE.PMREMGenerator(renderer), e = g.fromScene(s, .012).texture;
  g.dispose();
  return e;
}
