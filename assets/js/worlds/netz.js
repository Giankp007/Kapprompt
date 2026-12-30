/* 07 Ein echtes neuronales Netz, live gerechnet: Zeichnung rein, Neuronen feuern, Antwort raus. */
import * as THREE from 'three';
import { L, ORT, t, zahl, vorrat } from '../core/sprache.js';
import { Welt } from '../core/welt.js';
import { json, buffer, lerp, clamp, damp, mobile, smooth, reduce } from '../core/util.js';

const NAMEN = vorrat('netz') || {
  arrow: 'Pfeil',
  infinity: 'Unendlich',
  check: 'Häkchen',
  cross: 'Kreuz',
  percent: 'Prozent',
  hashtag: 'Hashtag',
  ampersand: 'Und-Zeichen',
  dollar: 'Dollar',
  paragraph: 'Paragraf',
  root: 'Wurzel',
  pi: 'Pi',
  omega: 'Omega',
  clover: 'Kleeblatt',
  rhombus: 'Raute',
  heart: 'Herz',
  eye: 'Auge',
  hand: 'Hand',
  triangle: 'Dreieck',
  square: 'Quadrat',
  circle: 'Kreis',
  rabbit: 'Hase',
  snake: 'Schlange',
  spider: 'Spinne',
  cactus: 'Kaktus',
  candle: 'Kerze',
  snowman: 'Schneemann',
  duck: 'Ente',
  elephant: 'Elefant',
  giraffe: 'Giraffe',
  ladder: 'Leiter',
  sword: 'Schwert',
  skull: 'Totenkopf',
  strawberry: 'Erdbeere',
  tent: 'Zelt',
  cat: 'Katze',
  dog: 'Hund',
  fish: 'Fisch',
  bird: 'Vogel',
  butterfly: 'Schmetterling',
  snail: 'Schnecke',
  house: 'Haus',
  tree: 'Baum',
  flower: 'Blume',
  sun: 'Sonne',
  cloud: 'Wolke',
  mountain: 'Berg',
  car: 'Auto',
  bicycle: 'Velo',
  airplane: 'Flugzeug',
  sailboat: 'Segelschiff',
  train: 'Zug',
  umbrella: 'Schirm',
  star: 'Stern',
  moon: 'Mond',
  lightning: 'Blitz',
  snowflake: 'Schneeflocke',
  apple: 'Apfel',
  banana: 'Banane',
  pizza: 'Pizza',
  ice_cream: 'Glace',
  cup: 'Tasse',
  guitar: 'Gitarre',
  key: 'Schlüssel',
  eyeglasses: 'Brille',
  clock: 'Uhr',
  light_bulb: 'Glühbirne',
  smiley_face: 'Smiley',
  crown: 'Krone',
  mushroom: 'Pilz',
  scissors: 'Schere',
  hat: 'Hut',
  book: 'Buch',
  envelope: 'Couvert',
  camera: 'Kamera'
};

/* Das Netz selbst: drei Faltungsschichten, zwei volle Schichten */
class CNN {
  constructor(meta, buf) {
    const b = new Int8Array(buf);
    this.w = {};
    for (const l of meta.layers) {
      const n = l.shape.reduce((a, c) => a * c, 1), f = new Float32Array(n);
      for (let i = 0; i < n; i++) f[i] = b[l.o + i] * l.s;
      this.w[l.n] = f;
    }
    this.cats = meta.cats;
  }
  conv(x, ci, si, co, k, st, pd, W, B) {
    const so = Math.floor((si + 2 * pd - k) / st) + 1, o = new Float32Array(co * so * so);
    for (let c = 0; c < co; c++) for (let y = 0; y < so; y++) for (let q = 0; q < so; q++) {
      let v = B[c];
      const y0 = y * st - pd, x0 = q * st - pd;
      for (let i = 0; i < ci; i++) for (let a = 0; a < k; a++) {
        const yy = y0 + a;
        if (yy < 0 || yy >= si) continue;
        for (let b = 0; b < k; b++) {
          const xx = x0 + b;
          if (xx < 0 || xx >= si) continue;
          v += x[(i * si + yy) * si + xx] * W[((c * ci + i) * k + a) * k + b];
        }
      }
      o[(c * so + y) * so + q] = v > 0 ? v : 0;
    }
    return o;
  }
  dense(x, n, W, B, relu) {
    const m = x.length, o = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      let v = B[j];
      for (let i = 0; i < m; i++) if (x[i]) v += x[i] * W[j * m + i];
      o[j] = relu && v < 0 ? 0 : v;
    }
    return o;
  }
  lauf(x) {
    const w = this.w,
      a = this.conv(x, 1, 28, 16, 5, 2, 2, w['c1.weight'], w['c1.bias']),
      b = this.conv(a, 16, 14, 32, 5, 2, 2, w['c2.weight'], w['c2.bias']),
      c = this.conv(b, 32, 7, 48, 3, 1, 1, w['c3.weight'], w['c3.bias']),
      f = this.dense(c, 128, w['f1.weight'], w['f1.bias'], true),
      l = this.dense(f, this.cats.length, w['f2.weight'], w['f2.bias'], false);
    const m = Math.max(...l), e = l.map((v) => Math.exp(v - m)), s = e.reduce((p, q) => p + q, 0);
    return { x, a, b, c, f, l, p: e.map((v) => v / s) };
  }
  /* Ableitung: wie müsste sich jeder Bildpunkt ändern, damit das Netz eher das Ziel sieht? Dieselbe Rechnung rückwärts, wie beim Lernen */
  zurueck(r, ziel) {
    const w = this.w, K = this.cats.length, df = new Float32Array(128), dc = new Float32Array(2352);
    for (let j = 0; j < K; j++) {
      const d = (j === ziel ? 1 : 0) - r.p[j];
      for (let i = 0; i < 128; i++) if (r.f[i] > 0) df[i] += d * w['f2.weight'][j * 128 + i];
    }
    for (let i = 0; i < 128; i++) if (df[i]) for (let j = 0; j < 2352; j++) if (r.c[j] > 0) dc[j] += df[i] * w['f1.weight'][i * 2352 + j];
    const T = (d, so, inp, ci, si, k, st, pd, W) => {
      const g = new Float32Array(ci * si * si), co = d.length / (so * so);
      for (let c = 0; c < co; c++) for (let y = 0; y < so; y++) for (let q = 0; q < so; q++) {
        const v = d[(c * so + y) * so + q];
        if (!v) continue;
        for (let i = 0; i < ci; i++) for (let a = 0; a < k; a++) {
          const yy = y * st - pd + a;
          if (yy < 0 || yy >= si) continue;
          for (let b = 0; b < k; b++) {
            const xx = q * st - pd + b;
            if (xx < 0 || xx >= si) continue;
            const j = (i * si + yy) * si + xx;
            if (!inp || inp[j] > 0) g[j] += v * W[((c * ci + i) * k + a) * k + b];
          }
        }
      }
      return g;
    };
    return T(T(T(dc, 7, r.b, 32, 7, 3, 1, 1, w['c3.weight']), 7, r.a, 16, 14, 5, 2, 2, w['c2.weight']), 14, null, 1, 28, 5, 2, 2, w['c1.weight']);
  }
  /* Rückweg: welche Neuronen haben die Antwort getragen? Liste [Schicht, von, nach, Stärke] */
  spur(r, top) {
    const w = this.w,
      best = (n, k, fn) => {
        const l = [];
        for (let i = 0; i < n; i++) {
          const v = fn(i);
          if (v > 0) l.push([i, v]);
        }
        l.sort((p, q) => q[1] - p[1]);
        return l.slice(0, k);
      },
      L = [];
    const F = best(128, 14, (i) => r.f[i] * w['f2.weight'][top * 128 + i]),
      z3 = new Map(),
      z2 = new Map(),
      z1 = new Map();
    F.forEach(([i, v]) => {
      L.push([4, i, top, v / F[0][1]]);
    });
    F.forEach(([i, v]) => best(2352, 4, (j) => r.c[j] * w['f1.weight'][i * 2352 + j]).forEach(([j], k) => {
      const s = v / F[0][1] * (1 - k * .18);
      L.push([3, j, i, s]);
      z3.set(j, Math.max(z3.get(j) || 0, s));
    }));
    const quellen = (idx, so, inp, ci, si, k, st, pd, W) => {
      const c = (idx / (so * so)) | 0, y = ((idx / so) | 0) % so, q = idx % so, l = [];
      for (let i = 0; i < ci; i++) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        const yy = y * st - pd + a, xx = q * st - pd + b;
        if (yy < 0 || xx < 0 || yy >= si || xx >= si) continue;
        const j = (i * si + yy) * si + xx, v = inp[j] * W[((c * ci + i) * k + a) * k + b];
        if (v > 0) l.push([j, v]);
      }
      l.sort((p, q) => q[1] - p[1]);
      return l;
    };
    z3.forEach((s, i) => quellen(i, 7, r.b, 32, 7, 3, 1, 1, w['c3.weight']).slice(0, 3).forEach(([j], k) => {
      const t = s * (1 - k * .22);
      L.push([2, j, i, t]);
      z2.set(j, Math.max(z2.get(j) || 0, t));
    }));
    z2.forEach((s, i) => quellen(i, 7, r.a, 16, 14, 5, 2, 2, w['c2.weight']).slice(0, 2).forEach(([j], k) => {
      const t = s * (1 - k * .25);
      L.push([1, j, i, t]);
      z1.set(j, Math.max(z1.get(j) || 0, t));
    }));
    z1.forEach((s, i) => quellen(i, 14, r.x, 1, 28, 5, 2, 2, w['c1.weight']).slice(0, 2).forEach(([j], k) => L.push([0, j, i, s * (1 - k * .3)])));
    return L;
  }
}

/* Vorführung: ein paar gezeichnete Beispiele, Koordinaten 0..100 */
const bogen = (cx, cy, rx, ry, a, b, n = 26) => Array.from({ length: n + 1 }, (_, i) => {
  const t = lerp(a, b, i / n) * Math.PI / 180;
  return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry];
});
const DEMO = {
  heart: [[[50, 34], [46, 25], [38, 19], [28, 18], [19, 23], [14, 33], [15, 45], [22, 57], [34, 69], [50, 84], [66, 69], [78, 57], [85, 45], [86, 33], [81, 23], [72, 18], [62, 19], [54, 25], [50, 34]]],
  infinity: [Array.from({ length: 41 }, (_, i) => {
    const t = (i / 40 + .125) * Math.PI * 2, n = 1 + Math.sin(t) ** 2;
    return [50 + 37 * Math.cos(t) / n, 50 + 44 * Math.sin(t) * Math.cos(t) / n];
  })],
  house: [[[18, 50], [50, 20], [82, 50]], [[26, 45], [26, 84], [75, 85], [74, 44]], [[43, 84], [43, 62], [58, 62], [58, 84]]],
  fish: [[...bogen(44, 50, 30, 19, 18, 342)], [[72, 43], [90, 30], [89, 70], [72, 57]], bogen(28, 45, 2, 2, 0, 360, 8)],
  sailboat: [[[16, 68], [84, 68], [70, 84], [30, 84], [16, 68]], [[50, 68], [50, 16]], [[50, 18], [78, 60], [50, 60]], [[50, 24], [26, 60], [50, 60]]],
  umbrella: [[...bogen(50, 48, 36, 32, 180, 360), [74, 43], [62, 48], [50, 43], [38, 48], [26, 43], [14, 48]], [[50, 43], [50, 80], ...bogen(43, 80, 7, 7, 0, 170, 10)]],
  sun: [bogen(50, 50, 17, 17, 0, 360), ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
    return [[50 + c * 25, 50 + s * 25], [50 + c * 40, 50 + s * 40]];
  })],
  arrow: [[[14, 58], [84, 40]], [[64, 27], [84, 40], [70, 60]]],
  mushroom: [[...bogen(50, 48, 36, 30, 180, 360), [14, 48]], [[40, 48], [38, 82], [62, 82], [60, 48]]],
};

export class Netz extends Welt {
  async init() {
    this.shift = .23;
    this.shiftY = .20;
    this.look = { exposure: 1.05, bloom: .45, radius: .6, threshold: .85, vig: .5 };
    this.camera.fov = 27;
    this.camera.near = .5;
    this.camera.far = 80;
    this.grund(0x030608, 0x0a1319, 0x122630, .4, .1);
    const [meta, buf] = await Promise.all([json('netz.json'), buffer('netz.bin')]);
    this.cnn = new CNN(meta, buf);
    this.cats = meta.cats;
    /* Schichten als Tafeln entlang der x-Achse, Karten nebeneinander */
    const X = this.X = [-3.4, -1.35, .55, 2.2, 3.6, 4.75], ort = [], gr = [], art = [];
    this.start = [];
    const glas = [],
      tafel = (k, karten, spalten, n, zelle, luft) => {
        this.start[k] = ort.length / 3;
        const zeilen = Math.ceil(karten / spalten),
          b = n * zelle + luft,
          W = spalten * b - luft,
          H = zeilen * b - luft;
        if (k < 5) glas.push([X[k], k, W + .16, H + .16]);
        for (let m = 0; m < karten; m++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          ort.push(X[k], H / 2 - ((m / spalten) | 0) * b - (y + .5) * zelle, -W / 2 + (m % spalten) * b + (x + .5) * zelle);
          gr.push(zelle * .86);
          art.push(k);
        }
      };
    tafel(0, 1, 1, 28, .112, 0);
    tafel(1, 16, 4, 14, .060, .10);
    tafel(2, 32, 8, 7, .064, .085);
    tafel(3, 48, 8, 7, .058, .085);
    tafel(4, 128, 8, 1, .10, .12);
    this.nk = this.cats.length;
    this.eng = 60 / this.nk;
    tafel(5, this.nk, 1, 1, .055 * this.eng, .030 * this.eng);
    const N = this.N = ort.length / 3;
    this.start[6] = N;
    this.ziel = new Float32Array(N);
    this.akt = new Float32Array(N);
    this.ort = ort;
    const bx = new THREE.BoxGeometry(1, 1, 1);
    bx.translate(-.5, 0, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = bx.index;
    g.attributes.position = bx.attributes.position;
    g.attributes.normal = bx.attributes.normal;
    g.setAttribute('ort', new THREE.InstancedBufferAttribute(new Float32Array(ort), 3));
    g.setAttribute('gr', new THREE.InstancedBufferAttribute(new Float32Array(gr), 1));
    g.setAttribute('art', new THREE.InstancedBufferAttribute(new Float32Array(art), 1));
    g.setAttribute('akt', this.aA = new THREE.InstancedBufferAttribute(this.akt, 1).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = N;
    this.u = { t: { value: 0 }, welle: { value: 9 } };
    const zellen = (spiegel) => new THREE.ShaderMaterial({
      uniforms: this.u,
      side: spiegel ? THREE.BackSide : THREE.FrontSide,
      vertexShader: `${spiegel ? '#define SPIEGEL' : ''}
attribute vec3 ort; attribute float gr, akt, art; uniform float t, welle; varying vec3 c; void main(){ float a=clamp(akt,0.,1.); float w=exp(-pow((welle-art)*1.6,2.)); vec3 p=position*vec3(.012+a*(art<.5?.10:.26),gr*mix(.55,1.,smoothstep(0.,.25,a)),gr*mix(.55,1.,smoothstep(0.,.25,a)))+ort; vec3 n=normal; float l=.42+.58*max(0.,dot(n,normalize(vec3(-.75,.5,.45)))); vec3 kalt=mix(vec3(.022,.040,.052),vec3(.42,.66,.80),smoothstep(0.,.75,a)); vec3 heiss=vec3(1.7,.50,.17); c=mix(kalt,heiss*(.55+a*.8),smoothstep(.55,.95,a)*(art<.5?0.:1.)); if(art<.5) c=mix(vec3(.022,.040,.052),vec3(1.0,1.08,1.12),a); c*=l*(1.+w*1.1*step(.02,a)); c+=vec3(.10,.24,.34)*w*.16;
#ifdef SPIEGEL
c*=.34*smoothstep(1.4,-2.7,p.y); p.y=-5.5-p.y;
#endif
gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying vec3 c; void main(){ gl_FragColor=vec4(c,1.); }'
    }),
      M = new THREE.Mesh(g, zellen(false)),
      Ms = new THREE.Mesh(g, zellen(true));
    M.frustumCulled = Ms.frustumCulled = false;
    Ms.renderOrder = -2;
    this.gr = new THREE.Group();
    this.gr.add(M, Ms);
    this.scene.add(this.gr);
    /* Glastafel hinter jeder Schicht: Kante und Fläche leuchten auf, wenn die Rechnung durchläuft. Dazu das Licht auf dem Spiegelboden */
    glas.forEach(([x, k, W, H]) => {
      for (const sp of [0, 1]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateY(Math.PI / 2), new THREE.ShaderMaterial({
          uniforms: { welle: this.u.welle, t: this.u.t, k: { value: k }, g: { value: new THREE.Vector2(W, H) }, sp: { value: sp } },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'varying vec2 v; uniform float welle,t,k,sp; uniform vec2 g; void main(){ vec2 q=min(v,1.-v)*g; float r=min(q.x,q.y), w=exp(-pow((welle-k)*1.3,2.)); float rand=smoothstep(.022,.006,r)+exp(-r*16.)*.16; float glanz=smoothstep(.10,.0,abs(fract(v.x*.45+v.y*.55-t*.035)-.5))*.35; vec3 c=mix(vec3(.10,.26,.36),vec3(1.2,.48,.18),w*.75)*(rand*(.34+w*1.3)+.030+glanz*.05+w*.06); if(sp>.5) c*=.30*smoothstep(1.,.35,v.y); gl_FragColor=vec4(c,1.); }'
        }));
        m.position.set(x - .03, sp ? -5.5 : 0, 0);
        if (sp) m.scale.y = 1;
        m.renderOrder = sp ? -1 : 1;
        this.gr.add(m);
      }
    });
    {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 20).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        uniforms: { welle: this.u.welle },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 p; uniform float welle; void main(){ float x=-3.4+welle*1.65, d=length((p-vec2(.6,0.))*vec2(.62,1.)); vec2 g=abs(fract(p*1.25)-.5); float l=smoothstep(.485,.5,max(g.x,g.y)); vec3 c=vec3(.014,.034,.046)*exp(-d*d*.10)+vec3(.05,.12,.16)*l*exp(-d*d*.13)*.32+vec3(.60,.22,.08)*exp(-pow((p.x-x)*1.1,2.)-p.y*p.y*.22)*step(-.7,welle)*smoothstep(6.6,5.,welle)*.24; gl_FragColor=vec4(c,1.); }'
      }));
      m.position.y = -2.75;
      m.renderOrder = 0;
      this.gr.add(m);
    }
    /* Verbindungen: der Weg, der zur Antwort geführt hat */
    this.maxL = 1500;
    const lp = this.lp = new Float32Array(this.maxL * 6),
      la = this.la = new Float32Array(this.maxL * 4),
      lg = this.lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('a', new THREE.BufferAttribute(la, 2).setUsage(THREE.DynamicDrawUsage));
    lg.setDrawRange(0, 0);
    const Lm = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec2 a; varying vec2 v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float welle; varying vec2 v; void main(){ float w=exp(-pow((welle-v.y)*2.6,2.)); gl_FragColor=vec4(mix(vec3(.20,.38,.50),vec3(1.5,.55,.22),clamp(v.x*v.x+w*.5,0.,1.))*(v.x*v.x*.30+w*v.x*.8),1.); }'
    }));
    Lm.frustumCulled = false;
    this.gr.add(Lm);
    /* Antworten als Schrift */
    await document.fonts.load('600 40px "Mona Sans"', L === 'el' ? 'Ωλ' : 'Ab').catch(() => { });
    const zh = 64, c = document.createElement('canvas');
    const zz = Math.ceil(this.nk / 2);
    c.width = 1024;
    c.height = zz * zh;
    const q = c.getContext('2d');
    q.font = '600 44px "Mona Sans"';
    q.fillStyle = '#fff';
    q.textBaseline = 'middle';
    this.cats.forEach((k, i) => q.fillText(NAMEN[k] || k, (i % 2) * 512 + 6, ((i / 2) | 0) * zh + zh / 2));
    const tx = new THREE.CanvasTexture(c);
    tx.anisotropy = 8;
    tx.colorSpace = THREE.NoColorSpace;
    const sg = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1);
    pl.translate(.5, 0, 0);
    sg.index = pl.index;
    sg.attributes.position = pl.attributes.position;
    sg.attributes.uv = pl.attributes.uv;
    sg.setAttribute('uvo', new THREE.InstancedBufferAttribute(new Float32Array(this.cats.flatMap((_, i) => [(i % 2) * .5, 1 - (((i / 2) | 0) + 1) / zz])), 2));
    sg.setAttribute('lang', new THREE.InstancedBufferAttribute(new Float32Array(this.cats.map((k) => (q.measureText(NAMEN[k] || k).width + 8) / 64)), 1));
    sg.setAttribute('o', this.sO = new THREE.InstancedBufferAttribute(new Float32Array(this.nk * 4), 4).setUsage(THREE.DynamicDrawUsage));
    sg.instanceCount = this.nk;
    const S = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { m: { value: tx } },
      vertexShader: 'attribute vec2 uvo; attribute vec4 o; attribute float lang; varying vec2 v; varying float p; void main(){ v=uvo+uv*vec2(.5,' + (1 / zz).toFixed(6) + '); p=o.w; vec4 w=modelViewMatrix*vec4(o.x,o.y,0.,1.); vec4 e=projectionMatrix*(w+vec4((lang+.55)*o.z,0.,0.,0.)), e0=projectionMatrix*w; float x0=e0.x/e0.w, x1=e.x/e.w, k=clamp((.965-x0)/max(x1-x0,1e-4),.55,1.); /* lange Wörter werden kleiner statt in die Tafel zu rutschen */ w.xy+=vec2(position.x*8.+.55,position.y)*o.z*k; gl_Position=projectionMatrix*w; gl_Position.x-=max(0.,x0+(x1-x0)*k-.965)*gl_Position.w; }',
      fragmentShader: 'uniform sampler2D m; varying vec2 v; varying float p; void main(){ float a=texture2D(m,v).a; if(a<.02) discard; gl_FragColor=vec4(mix(vec3(.30,.38,.43),vec3(1.5,.62,.32),smoothstep(.04,.5,p))*a,a*(.55+.45*smoothstep(.0,.2,p))); }'
    }));
    S.frustumCulled = false;
    S.renderOrder = 5;
    this.gr.add(S);
    this.pw = new Float32Array(this.nk);
    this.pz = new Float32Array(this.nk);
    this.striche = [];
    this.demo = true;
    this.demoI = 0;
    this.demoT = 0;
    this.demoN = 0;
    this.kw = 0;
    this.ui();
    this.rechne();
  }
  ui() {
    const el = this.el, c = this.pad = el.querySelector('[data-malen]');
    this.pc = c.getContext('2d');
    this.tip = el.querySelector('[data-tipp]');
    const k = document.createElement('canvas');
    k.width = k.height = 28;
    this.kl = k.getContext('2d', { willReadFrequently: true });
    el.querySelector('[data-klassen]').textContent = this.cats.length;
    el.querySelector('[data-liste]').textContent = this.cats.map((n) => NAMEN[n] || n).sort((a, b) => a.localeCompare(b, ORT)).join(', ') + '.';
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100];
    };
    let zeichnet = false;
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.demo) {
        this.demo = false;
        this.striche = [];
      }
      zeichnet = true;
      try {
        c.setPointerCapture(e.pointerId);
      } catch { /* künstliche Zeiger */ }
      this.striche.push([pos(e)]);
      this.zeichne();
    });
    c.addEventListener('pointermove', (e) => {
      if (!zeichnet) return;
      const s = this.striche[this.striche.length - 1];
      (e.getCoalescedEvents?.() || [e]).concat(e).forEach((q) => {
        const p = pos(q), l = s[s.length - 1];
        if (Math.hypot(p[0] - l[0], p[1] - l[1]) > .7) s.push(p);
      });
      this.zeichne();
      this.offen = true;
    });
    const ende = () => {
      if (!zeichnet) return;
      zeichnet = false;
      this.offen = true;
      this.pause = performance.now();
    };
    c.addEventListener('pointerup', ende);
    c.addEventListener('pointercancel', ende);
    /* Täuschen: Ziele als Knöpfe, zwei kleine Bilder */
    this.tz = el.querySelector('[data-taeusch]');
    this.tb = [...el.querySelectorAll('[data-bildpaar] canvas')].map((c) => c.getContext('2d'));
    this.tu = [...el.querySelectorAll('[data-bildpaar] figcaption')];
    this.tt = el.querySelector('[data-taeuschtext]');
    this.ziele = ['pizza', 'skull', 'crown', 'snail', 'guitar', 'rabbit'].map((n) => this.cats.indexOf(n));
    this.tz.insertAdjacentHTML('beforeend', this.ziele.map((i) => `<button type="button" aria-pressed="false">${NAMEN[this.cats[i]] || this.cats[i]}</button>`).join(''));
    [...this.tz.querySelectorAll('button')].forEach((b, k) => b.addEventListener('click', () => {
      this.zi = this.ziele[k];
      this.stoere();
      this.stage.dirty = true;
    }));
    el.querySelector('[data-loeschen]').addEventListener('click', () => {
      this.demo = false;
      this.striche = [];
      this.zeichne();
      this.rechne();
    });
  }
  zeichne() {
    const g = this.pc, S = 560;
    g.clearRect(0, 0, S, S);
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 17;
    g.strokeStyle = '#e9f0f4';
    for (const s of this.striche) {
      g.beginPath();
      s.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * 5.6, y * 5.6));
      if (s.length === 1) g.lineTo(s[0][0] * 5.6 + .1, s[0][1] * 5.6);
      g.stroke();
    }
  }
  /* gleiche Aufbereitung wie im Training: auf die Zeichnung zuschneiden, 28 Pixel, Strichbreite 16/304 */
  raster(st) {
    const x = new Float32Array(784), P = st.flat();
    if (!P.length) return x;
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [q, r] of P) {
      a = Math.min(a, q);
      b = Math.min(b, r);
      c = Math.max(c, q);
      d = Math.max(d, r);
    }
    const m = Math.max(c - a, d - b, 12),
      f = 255 / m * 28 / 304,
      ox = 14 - (a + c) / 2 * f,
      oy = 14 - (b + d) / 2 * f,
      g = this.kl;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 28, 28);
    g.strokeStyle = '#fff';
    g.lineWidth = 16 * 28 / 304;
    g.lineCap = g.lineJoin = 'round';
    for (const s of st) {
      g.beginPath();
      s.forEach(([q, r], i) => g[i ? 'lineTo' : 'moveTo'](q * f + ox, r * f + oy));
      if (s.length === 1) g.lineTo(s[0][0] * f + ox + .01, s[0][1] * f + oy);
      g.stroke();
    }
    const e = g.getImageData(0, 0, 28, 28).data;
    for (let i = 0; i < 784; i++) x[i] = e[i * 4] / 255;
    return x;
  }
  rechne(bild) {
    const leer = !bild && !this.striche.length,
      r = this.r = this.cnn.lauf(bild || this.raster(this.striche)),
      S = this.start,
      Z = this.ziel;
    const setz = (k, v) => {
      let m = .6;
      for (let i = 0; i < v.length; i++) if (v[i] > m) m = v[i];
      for (let i = 0; i < v.length; i++) Z[S[k] + i] = leer ? 0 : k ? (v[i] / m) ** 1.15 : v[i];
    };
    setz(0, r.x);
    setz(1, r.a);
    setz(2, r.b);
    setz(3, r.c);
    setz(4, r.f);
    for (let i = 0; i < this.nk; i++) {
      Z[S[5] + i] = leer ? 0 : Math.sqrt(r.p[i]);
      this.pz[i] = leer ? 0 : r.p[i];
    }
    const o = [...r.p].map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
    this.top = o;
    if (leer) {
      this.lg.setDrawRange(0, 0);
      this.sag();
      return o;
    }
    const L = this.cnn.spur(r, o[0][1]).slice(0, this.maxL), P = this.ort;
    L.forEach(([k, a, b, s], i) => {
      const p = (S[k] + a) * 3, q = (S[k + 1] + b) * 3;
      if (k === 4) {
        this.lp.set([P[p] + .01, P[p + 1], P[p + 2], P[q] - .02, NaN, P[q + 2]], i * 6);
      } else this.lp.set([P[p] + .01, P[p + 1], P[p + 2], P[q] - .05, P[q + 1], P[q + 2]], i * 6);
      this.la.set([s, k, s, k + 1], i * 4);
    });
    this.lz = L;
    this.lg.setDrawRange(0, L.length * 2);
    this.lg.attributes.a.needsUpdate = true;
    if (!bild) this.sag();
    return o;
  }
  sag() {
    const n = (i) => NAMEN[this.cats[i]] || this.cats[i], o = this.top, pr = (v) => Math.round(v * 100);
    let h;
    if (!this.striche.length) h = '<strong>&nbsp;</strong>' + t('Fang einfach an. Ein Herz, ein Haus, ein Velo.');
    else if (o[0][0] < .34) h = `<strong>${t('Hm.')}</strong>` + t('Vielleicht {0}, vielleicht {1}. Zeichne weiter.', n(o[0][1]), n(o[1][1]));
    else h = `<strong>${n(o[0][1])}</strong>${o[1][0] > .02 ? t('{0} % sicher, danach {1} mit {2} %.', pr(o[0][0]), n(o[1][1]), pr(o[1][0])) : t('{0} % sicher.', pr(o[0][0]))}`;
    this.tip.setAttribute('aria-live', this.demo ? 'off' : 'polite');
    if (h !== this.lh) { this.lh = h; this.tip.innerHTML = h; }
  }
  /* Störung von vorn: gleiche Zeichnung, noch nichts verändert */
  stoere() {
    if (!this.striche.length || this.demo) this.striche = DEMO.house;
    this.x0 = this.raster(this.striche);
    this.dx = new Float32Array(784);
    this.runde = 0;
    this.eps = .06;
    this.stoert = true;
    const o = this.rechne(this.x0);
    this.vorher = o[0];
    if (this.zi === undefined || this.zi === o[0][1]) this.zi = this.ziele.find((i) => i !== o[0][1]);
    [...this.tz.querySelectorAll('button')].forEach((b, k) => b.setAttribute('aria-pressed', this.ziele[k] === this.zi));
    this.u.welle.value = -.6;
    this.paar();
  }
  /* Eine Runde: Ableitung nach den Bildpunkten, kleiner Schritt in diese Richtung, höchstens eps Helligkeit je Punkt */
  runden() {
    const g = this.cnn.zurueck(this.r, this.zi), x = new Float32Array(784);
    let m = 1e-9;
    for (const v of g) m = Math.max(m, Math.abs(v));
    this.eps = Math.min(.42, .06 + this.runde * .006);
    for (let i = 0; i < 784; i++) {
      const d = clamp(this.dx[i] + clamp(g[i] / m * 2.2, -1, 1) * .022, -this.eps, this.eps);
      x[i] = clamp(this.x0[i] + d);
      this.dx[i] = x[i] - this.x0[i];
    }
    this.runde++;
    this.rechne(x);
    if (this.r.p[this.zi] > .93 || this.runde > 70) {
      this.stoert = false;
      this.u.welle.value = -.6;
      this.stage.ton?.ping(320, .8, .07);
    }
    this.paar();
  }
  paar() {
    const n = (i) => NAMEN[this.cats[i]] || this.cats[i],
      pr = (v) => Math.round(v * 100),
      male = (g, x) => {
        const d = g.createImageData(28, 28);
        for (let i = 0; i < 784; i++) {
          const v = x(i);
          d.data.set([10 + v * 223, 16 + v * 224, 21 + v * 223, 255], i * 4);
        }
        g.putImageData(d, 0, 0);
      };
    male(this.tb[0], (i) => this.x0[i]);
    male(this.tb[1], (i) => clamp(this.x0[i] + this.dx[i]));
    const o = this.top[0];
    this.tu[0].innerHTML = `<b>${n(this.vorher[1])}</b> ${pr(this.vorher[0])} %`;
    this.tu[1].innerHTML = `<b>${n(o[1])}</b> ${pr(o[0])} %`;
    let s = 0, a = 0;
    for (const v of this.dx) {
      s = Math.max(s, Math.abs(v));
      a += Math.abs(v);
    }
    this.tt.textContent = this.stoert ? t('Runde {0}: Das Netz verrät selbst, welche Bildpunkte es umstimmen.', this.runde) : t('Nach {0} Runden getäuscht. Im Schnitt hat sich die Helligkeit eines Bildpunkts um {1} % verändert, höchstens um {2} %.', this.runde, zahl(Math.round(a / 7.84 * 10) / 10), pr(s));
  }
  probe() {
    return Object.entries(DEMO).map(([k, s]) => {
      const p = this.cnn.lauf(this.raster(s)).p, o = [...p].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      return `${k}: ${o.slice(0, 2).map(([v, i]) => this.cats[i] + ' ' + v.toFixed(2)).join(', ')}`;
    });
  }
  vorfuehren(dt) {
    const K = Object.keys(DEMO), S = DEMO[K[this.demoI % K.length]];
    if (reduce) {
      if (!this.striche.length) {
        this.striche = S;
        this.zeichne();
        this.offen = true;
      }
      return;
    }
    this.demoT += dt;
    if (this.demoT < 0) return;
    const lang = this.dl ??= S.map((s) => s.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 3), 0)),
      ges = lang.reduce((a, b) => a + b, 0),
      weg = this.demoT * 92;
    if (weg > ges + 92 * 3.2) {
      this.demoI++;
      this.dl = null;
      this.demoT = -.5;
      this.striche = [];
      this.zeichne();
      this.rechne();
      return;
    }
    if (this.fertig === this.demoI) return;
    const out = [];
    let r = weg;
    for (let i = 0; i < S.length && r > 0; i++) {
      const s = [S[i][0]];
      let q = r;
      for (let j = 1; j < S[i].length && q > 0; j++) {
        const a = S[i][j - 1], b = S[i][j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01, f = Math.min(1, q / l);
        s.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]);
        q -= l;
      }
      out.push(s);
      r -= lang[i];
    }
    this.striche = out;
    this.zeichne();
    this.offen = true;
    if (weg > ges) this.fertig = this.demoI;
  }
  update({ p, dt, t: zt, pointer, vis, stage }) {
    this.u.t.value = zt;
    this.kw += dt;
    const taeusch = p > .555;
    if (taeusch !== this.taeusch) {
      this.taeusch = taeusch;
      if (taeusch) this.stoere();
      else {
        this.stoert = false;
        if (this.demo) {
          this.striche = [];
          this.demoT = 0;
          this.fertig = this.dl = null;
        }
        this.zeichne();
        this.offen = true;
      }
    }
    if (!taeusch && this.demo && vis > .5 && p > .01) this.vorfuehren(dt);
    if (this.stoert && p > .60 && this.kw > .045 && this.u.welle.value > 3) {
      this.kw = 0;
      if (reduce) while (this.stoert) this.runden();
      else this.runden();
    }
    if (this.offen && !taeusch && this.kw > .06) {
      this.offen = false;
      this.kw = 0;
      const vor = this.top?.[0][1];
      this.rechne();
      if (this.u.welle.value > 5.6) this.u.welle.value = -.6;
      if (this.top[0][1] !== vor && this.top[0][0] > .5) stage.ton?.ping(520 + (this.top[0][1] % 8) * 60, .5, .07);
    }
    this.u.welle.value = Math.min(9, this.u.welle.value + dt * 5.2);
    const k = reduce ? 1 : 1 - Math.exp(-11 * dt), A = this.akt, Z = this.ziel;
    for (let i = 0; i < this.N; i++) A[i] += (Z[i] - A[i]) * k;
    this.aA.needsUpdate = true;
    /* Antwortliste: Sieger werden gross und schieben die anderen zur Seite */
    let H = 0;
    const o = this.sO.array, S = this.start[5], hoch = [];
    for (let i = 0; i < this.nk; i++) {
      this.pw[i] += (this.pz[i] - this.pw[i]) * k;
      hoch[i] = .082 * this.eng + this.pw[i] * .46;
      H += hoch[i];
    }
    let y = H / 2;
    const ia = this.gr.children[0].geometry.attributes.ort;
    for (let i = 0; i < this.nk; i++) {
      y -= hoch[i] / 2;
      o.set([this.X[5] + .04, y, hoch[i] * 1.02, this.pw[i]], i * 4);
      ia.setY(S + i, y);
      y -= hoch[i] / 2;
    }
    this.sO.needsUpdate = true;
    ia.needsUpdate = true;
    if (this.lz) {
      this.lz.forEach(([q, , b], i) => {
        if (q === 4) this.lp[i * 6 + 4] = o[b * 4 + 1];
      });
      this.lg.attributes.position.needsUpdate = true;
    }
    const br = this.breit,
      C = this.camera,
      a = lerp(-.80, -.50, p) + pointer.x * .14 + Math.sin(zt * .17) * .03,
      d = br ? (C.aspect > 1.95 ? 18.5 : 16.4) : 37;
    C.position.set(.7 + Math.sin(a) * d, 2.1 + pointer.y * 1.2 - p * .8, Math.cos(a) * d);
    C.lookAt(br ? .85 : .02, 0, 0);
  }
}
