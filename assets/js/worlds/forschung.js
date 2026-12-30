/* Forschung: hunderttausend Tintenpunkte auf Papier. Jeder steht für 2000 Proteinformen, danach zeichnen dieselben Punkte
   eine Lunge, ein Muster aus gleich langen Linien, eine verkohlte Schriftrolle und die Erde. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { zahl } from '../core/sprache.js';
import { rng, noise, smooth, lerp, clamp, mobile, pixels, damp, reduce, luft } from '../core/util.js';

const N = mobile ? 40000 : 100000, JE = 2e8 / N, HAUFEN = Math.round(2.5e5 / JE), K = mobile ? 8 : 9, LANG = 26, HOCH = 7;

/* Umkehrung der Tonwertkurve der Bühne: welcher Lichtwert ergibt am Schluss genau diese Farbe? */
const kurve = (c) => {
  const rrt = (v) => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081),
    I = [[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]],
    O = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]],
    m = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  return m(O, m(I, c).map(rrt));
};
const licht = (hex) => {
  const z = new THREE.Color(hex), ziel = [z.r, z.g, z.b];
  let v = ziel.map((x) => x * 1.4 + .01);
  for (let i = 0; i < 500; i++) {
    const t = kurve(v);
    v = v.map((x, k) => clamp(x * Math.pow((ziel[k] + .004) / Math.max(.002, t[k] + .004), .6), 1e-4, 40));
  }
  return new THREE.Vector3(...v);
};

/* Tausend kleine Proteine: gewundene Fäden, in einer Kugel verteilt. In der Mitte bleibt Platz für den Haufen */
async function wolke(n) {
  const r = rng(21),
    A = new Float32Array(n * 4),
    JEDES = 100,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    m = new THREE.Vector3(),
    q = new THREE.Vector3(),
    g = () => (r() + r() + r() - 1.5) * .8;
  for (let i = 0; i < n; i++) {
    const k = i % JEDES;
    if (!k) {
      if (!(i % 8000)) await luft();
      const u = r() * 2 - 1, w = r() * 6.2832, s = Math.sqrt(1 - u * u), R = lerp(1.7, 9.4, Math.cbrt(r()));
      m.set(Math.cos(w) * s, u, Math.sin(w) * s).multiplyScalar(R);
      a.set(g(), g(), g()).normalize();
      m.addScaledVector(a, -.8);
    }
    if (!(k % 26)) {
      q.set(g(), g(), g()).normalize();
      a.lerp(q, k ? .85 : 0).normalize();
      if (k) a.addScaledVector(m, -.0).normalize();
      b.set(g(), g(), g()).cross(a).normalize();
      c.crossVectors(a, b);
    }
    const w = k * .52, e = k % 26 < 21 ? .19 : .05;
    m.addScaledVector(a, .052);
    A.set([m.x + (b.x * Math.cos(w) + c.x * Math.sin(w)) * e, m.y + (b.y * Math.cos(w) + c.y * Math.sin(w)) * e, m.z + (b.z * Math.cos(w) + c.z * Math.sin(w)) * e, .35 + .65 * r()], i * 4);
  }
  return A;
}

/* Lunge: Die Äste teilen sich immer dorthin, wo noch Lungenbläschen zu versorgen sind */
async function lunge(n) {
  const r = rng(5),
    A = new Float32Array(n * 4),
    halb = (y) => {
      const k = (y + .1) / 4.9;
      return Math.sqrt(Math.max(0, 1 - Math.abs(k) ** 2.5)) * (k > 0 ? 1 - .30 * k : 1);
    };
  const tief = (x, y, z, s) => { // 0 in der Mitte, 1 an der Haut, darüber draussen
    const w = Math.max(.001, halb(y)), cx = s * 2.95, bucht = s > 0 ? .75 * smooth(1.2, -2.6, y) : .2;
    let d = Math.hypot((x - cx) / (2.3 * w), z / (2.0 * w));
    if (x * s < .55 + bucht) d = Math.max(d, 1 + (.55 + bucht - x * s));
    const boden = -4.5 + 1.3 * Math.exp(-(((x - cx) / 1.5) ** 2) - z * z * .2);
    if (y < boden) d = Math.max(d, 1 + boden - y);
    return d;
  };
  const S = [], ziele = [];
  for (const s of [-1, 1]) {
    const Z = [];
    while (Z.length < (mobile ? 700 : 1500)) {
      const y = r() * 9.8 - 5, x = s * (2.95 + (r() * 2 - 1) * 2.4), z = (r() * 2 - 1) * 2.1;
      if (tief(x, y, z, s) < .95) Z.push([x, y, z]);
    }
    ziele.push(...Z);
    const wachs = (p, Z, R, tiefe) => {
      const m = [0, 1, 2].map((k) => Z.reduce((a, q) => a + q[k], 0) / Z.length),
        an = Z.length < 3 ? .9 : tiefe < 2 ? .42 : .5,
        e = p.map((v, k) => lerp(v, m[k], an));
      S.push([p, e, R]);
      if (Z.length < 2) return;
      let beste = null, bv = -1;
      for (let t = 0; t < 4; t++) {
        const w = [r() - .5, r() - .5, r() - .5],
          l = Math.hypot(...w),
          u = w.map((v) => v / l),
          P = Z.map((q) => (q[0] - m[0]) * u[0] + (q[1] - m[1]) * u[1] + (q[2] - m[2]) * u[2]),
          v = P.reduce((a, x) => a + x * x, 0);
        if (v > bv) {
          bv = v;
          beste = P;
        }
      }
      const I = Z.map((_, i) => i).sort((a, b) => beste[a] - beste[b]), h = I.length >> 1;
      wachs(e, I.slice(0, h).map((i) => Z[i]), Math.max(.022, R * .77), tiefe + 1);
      wachs(e, I.slice(h).map((i) => Z[i]), Math.max(.022, R * .77), tiefe + 1);
    };
    wachs([s * .15, 2.7, 0], Z, .36, 0);
    await luft();
  }
  S.push([[0, 6.9, 0], [0, 2.7, 0], .46]);
  const W = [], L = S.map(([a, b, R]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * (.13 + R * 1.9));
  let sum = 0;
  for (const l of L) W.push(sum += l);
  const narbe = (x, y, z) => {
    const s = Math.sign(x) || 1;
    const f = noise(x * .8 + 7, y * .8, z * .8) + .6 * noise(x * 2.1, y * 2.1 + 5, z * 2.1);
    return smooth(1.2, -3.8, y + f * 3.4 + (1 - Math.min(1, tief(x, y, z, s))) * 2.6) * (Math.abs(x) > .9 ? 1 : 0);
  };
  for (let i = 0; i < n; i++) {
    if (!(i & 8191)) await luft();
    const q = r();
    let x, y, z, t;
    if (q < .60) {
      const v = r() * sum;
      let a = 0, b = W.length - 1;
      while (a < b) {
        const m = (a + b) >> 1;
        W[m] < v ? (a = m + 1) : (b = m);
      }
      const [p, e, R] = S[a],
        k = r(),
        w = r() * 6.2832,
        d = [e[0] - p[0], e[1] - p[1], e[2] - p[2]],
        l = Math.hypot(...d) || 1,
        u = [-d[1] / l, d[0] / l, 0],
        ul = Math.hypot(...u) || 1,
        o = [d[1] / l * 0 - d[2] / l * u[1] / ul, d[2] / l * u[0] / ul, (d[0] * u[1] - d[1] * u[0]) / l / ul],
        ring = R > .2 ? 1 + .06 * Math.sin(k * l * 26) : 1,
        c = Math.cos(w) * R * ring,
        g = Math.sin(w) * R * ring;
      x = p[0] + d[0] * k + u[0] / ul * c + o[0] * g;
      y = p[1] + d[1] * k + u[1] / ul * c + o[1] * g;
      z = p[2] + d[2] * k + o[2] * g;
      t = lerp(.58, .96, smooth(.02, .22, R));
    }
    else if (q < .86) {
      const p = ziele[(r() * ziele.length) | 0], g = () => (r() + r() + r() - 1.5) * .22;
      x = p[0] + g();
      y = p[1] + g();
      z = p[2] + g();
      t = .30 + .25 * r();
    }
    else {
      const s = r() < .5 ? -1 : 1;
      let k = 0;
      do {
        y = r() * 9.8 - 5;
        const w = r() * 6.2832, h = halb(y);
        x = s * 2.95 + Math.cos(w) * 2.3 * h;
        z = Math.sin(w) * 2.0 * h;
        k = tief(x, y, z, s);
      } while (k > 1.12);
      t = .34;
    }
    const v = narbe(x, y, z);
    A.set([x, y - .6, z, v > .42 ? 1 + v : t], i * 4);
  }
  return A;
}

/* Schriftrolle: Buchstabenspuren in Spalten, zwei Wörter ganz. Beide stehen wirklich in der Rolle PHerc. 1667 */
async function schrift(n) {
  await document.fonts.load('600 40px "Mona Sans"', 'ΟΡΜΗ').catch(() => { });
  const r = rng(8),
    A = new Float32Array(n * 4),
    PX = 48,
    W = LANG * PX,
    H = HOCH * PX,
    mk = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.font = `600 ${PX * .60}px "Mona Sans", "Segoe UI", sans-serif`;
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      return g;
    },
    g = mk(),
    h = mk(),
    ABC = 'ΑΑΒΓΔΕΕΖΗΗΘΙΙΚΛΜΝΝΟΟΠΡϹϹΤΤΥΦΧΨΩ',
    BR = PX * .56,
    ZL = PX * .74,
    WORT = [[1, 2, 'ΟΡΜΗ', 2], [1, 5, 'ΦΡΟΝΗϹΙϹ', 0]];
  for (let s = 0; s < 5; s++) for (let z = 0; z < 8; z++) {
    const lang = 7 + (r() * 2.4 | 0);
    for (let k = 0; k < lang; k++) {
      const x = (.95 + s * 5.1) * PX + k * BR,
        y = .78 * PX + z * ZL,
        w = WORT.find((w) => w[0] === s && w[1] === z && k >= w[3] && k < w[3] + w[2].length);
      if (w) h.fillText(w[2][k - w[3]], x, y);
      else g.fillText(ABC[r() * ABC.length | 0], x + (r() - .5) * 3, y + (r() - .5) * 3);
    }
  }
  const spur = [], hell = [], G = g.getImageData(0, 0, W, H).data, Q = h.getImageData(0, 0, W, H).data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4 + 3;
    if (Q[k] > 120) hell.push(x, y);
    else if (G[k] > 120 && noise(x * .035, y * .035, 3) + .5 * noise(x * .12, y * .12, 9) > -.02) spur.push(x, y);
  }
  await luft();
  const riss = (u, v) => {
    const a = Math.min(v, HOCH - v);
    return a > .16 + .30 * Math.abs(noise(u * .9, v > 3 ? 5 : 1, 2)) + .14 * Math.abs(noise(u * 4, v > 3 ? 7 : 3, 4)) && noise(u * .42, v * .5, 11) < .46;
  };
  for (let i = 0; i < n; i++) {
    if (!(i & 8191)) await luft();
    const q = i / n;
    let u, v, t;
    if (q < .09) {
      const k = (r() * hell.length / 2 | 0) * 2;
      u = (hell[k] + r()) / PX;
      v = HOCH - (hell[k + 1] + r()) / PX;
      t = 2;
    } else if (q < .46) {
      const k = (r() * spur.length / 2 | 0) * 2;
      u = (spur[k] + r()) / PX;
      v = HOCH - (spur[k + 1] + r()) / PX;
      t = .95;
    }
    else {
      do {
        u = r() * LANG;
        v = r() * HOCH;
        if (r() < .5) v = Math.round(v * 11) / 11 + (r() - .5) * .02;
        else if (r() < .5) u = Math.round(u * 9) / 9 + (r() - .5) * .02;
      } while (!riss(u, v));
      t = .26 + .2 * r();
    }
    A.set([u, v - HOCH / 2, t, r()], i * 4);
  }
  return A;
}

/* Erde: Punkte nach Land und Städten */
async function erde(n) {
  const { width: W, height: H, data } = await pixels('erde.png'), r = rng(5), A = new Float32Array(n * 4);
  let i = 0, k0 = 0;
  while (i < n) {
    if (!(++k0 & 8191)) await luft();
    const u = r() * 2 - 1,
      lon = r() * 360 - 180,
      lat = Math.asin(u) * 57.29578,
      k = (Math.min(H - 1, ((90 - lat) / 180 * H) | 0) * W + Math.min(W - 1, ((lon + 180) / 360 * W) | 0)) * 4,
      land = data[k] / 255,
      ort = data[k + 1] / 255;
    if (r() > .035 + land * .5 + ort * .8) continue;
    const a = lon / 57.29578, s = Math.sqrt(1 - u * u);
    A.set([Math.sin(a) * s, u, Math.cos(a) * s, ort > .35 && r() < .7 ? 1.4 + ort * .6 : .30 + land * .7], i * 4);
    i++;
  }
  return A;
}

const VERT = /* glsl */`
attribute vec4 z, a1, a2, a4, a5; attribute vec3 a3; attribute float alt;
uniform float s, t, px, auf, e; uniform vec2 u[${K}]; varying float vA, vO, vR; float g, a, o;
vec3 rY(vec3 p, float w){ float c=cos(w), q=sin(w); return vec3(c*p.x+q*p.z, p.y, c*p.z-q*p.x); }
vec3 form(float i){ o=0.; a=1.;
  if (i<.5) { g=alt>.5?.105:0.; o=alt; return rY(position,t*.10); }
  if (i<1.5) { if (alt>.5) { g=.085; o=1.; return rY(position,t*.10); } g=.056; a=a1.w; return rY(a1.xyz+vec3(0.,sin(t*.4+z.z)*.05,0.),t*.035); }
  if (i<2.5) { vec3 p=a2.xyz; o=step(1.,a2.w); a=o>.5?.95:a2.w; g=mix(.036,.052,o); float at=.5+.5*sin(t*1.15); p.xz*=1.+.045*at*smoothstep(3.5,-1.,p.y)*(1.-.5*o); p.y-=.16*at*smoothstep(1.,-4.,p.y); return rY(p,sin(t*.17)*.38); }
  if (i<3.5) { float m=a3.x; vec2 q=vec2(0.), mi=vec2(0.); for (int k=0;k<${K};k++) { q+=u[k]*mod(m,2.); mi+=u[k]*.5; m=floor(m*.5); } int d=int(a3.y+.5); for (int k=0;k<${K};k++) if (k==d) q+=u[k]*a3.z; q-=mi; float kn=step(a3.z,.0001), hier=a3.x; o=step(abs(hier-${K === 9 ? '170' : '85'}.),.5)+step(abs(hier+exp2(a3.y)-${K === 9 ? '170' : '85'}.),.5); o=min(o,1.); g=mix(mix(.046,.085,o),.17,kn); a=mix(.92,1.,max(o,kn)); return vec3(q*2.36,o*.02); }
  if (i<4.5) { float X=e*${LANG}., rem=${LANG}.-X, D=.11, R=sqrt(.10+rem*D/3.14159), v=a4.y, S=a4.x-X; vec3 p; o=step(1.5,a4.z); a=o>.5?1.:a4.z; g=o>.5?.060:mix(.040,.050,a4.z); if (S<=0.) p=vec3(a4.x,v,sin(a4.x*.8+v*.3)*.10+sin(a4.x*2.1-v)*.035); else { float r=sqrt(max(.02,R*R-S*D/3.14159)), f=6.28318*(R-r)/D; r*=1.+(.05*sin(f*3.+v*1.7)+.05*sin(v*2.3+f))*(1.-e*.6); p=vec3(X+r*sin(f),v,R-r*cos(f)); o*=.0; a*=.62+.3*step(cos(f),-.2); } p.x-=X*.5+R*.6; return p; }
  vec3 p=rY(a5.xyz,-.25+.5*sin(t*.05)); p=vec3(p.x,p.y*.93-p.z*.36,p.z*.93+p.y*.36); o=step(1.2,a5.w); a=(o>.5?1.:a5.w)*smoothstep(-.12,.22,p.z); g=mix(.050,.085,o*(a5.w-1.)); return p*7.3;
}
void main(){
  float i=min(floor(s),4.), f=s-i, m=smoothstep(0.,1.,clamp(f*1.55-z.x*.55,0.,1.)); vec3 p=form(i); float g0=g, a0=a, o0=o;
  if (m>0.) { vec3 q=form(i+1.); float b=m*(1.-m)*4.; p=mix(p,q,m)+vec3(sin(z.z+q.y*.6),cos(z.w+q.x*.5),sin(z.z*1.7+q.x*.4))*b*(i<.5?.5:1.15); g0=mix(g0,g,m); a0=mix(a0,a,m)*(1.-.25*b); o0=mix(o0,o,m); }
  vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float d=-v.z, gr=g0*(.75+.5*z.y)*px/d; vA=a0*min(1.,gr/1.5)*smoothstep(auf*1.6,auf*.7,d); vA*=step(.0005,g0); gl_PointSize=max(gr,1.5); vO=o0; vR=alt*(1.-smoothstep(.0,.25,s));
}`;
const FRAG = 'uniform vec3 tinte, glut, blatt; varying float vA, vO, vR; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q), a=smoothstep(.5,mix(.30,.47,vR),d)*vA; if(a<.012) discard; vec3 c=mix(tinte,glut,vO); if(vR>.01) c=mix(c,mix(blatt,c*mix(.55,1.35,smoothstep(.42,-.30,q.y+q.x*.5)),smoothstep(.45,.41,d)),vR); gl_FragColor=vec4(c,a); }';

export class Forschung extends Welt {
  async init() {
    this.shift = .19;
    this.shiftY = .17;
    this.look = { exposure: 1, bloom: 0, vig: 0, grain: .012, ca: 0, sat: 1, scharf: 0 };
    this.camera.fov = 30;
    this.scene.background = null;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { c: { value: licht(0xe9f0f4) } },
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor=vec4(c,1.); }'
    }));
    m.frustumCulled = false;
    m.renderOrder = -10;
    this.scene.add(m);
    await luft();
    const g = new THREE.BufferGeometry(),
      r = rng(3),
      pos = new Float32Array(N * 3),
      alt = new Float32Array(N),
      z = new Float32Array(N * 4),
      a3 = new Float32Array(N * 3),
      LIN = K * 2 ** (K - 1),
      JL = Math.floor(N / LIN);
    /* Haufen: dicht gepackt wie Kugeln in einer Schale */
    const H = [];
    for (let k = 0; H.length < HAUFEN; k++) {
      const y = Math.floor(k / 400) * .105, x = (r() - .5) * 1.5, q = (r() - .5) * 1.5;
      if (Math.hypot(x, q) < .62 - y * .9 && H.every((h) => Math.hypot(h[0] - x, h[1] - y, h[2] - q) > .10)) H.push([x, y, q]);
      if (k > 6000) {
        H.push([(r() - .5) * .8, r() * .3, (r() - .5) * .8]);
      }
    }
    for (let i = 0; i < N; i++) {
      const h = H[i % HAUFEN];
      pos.set([h[0], h[1] - .22, h[2]], i * 3);
      alt[i] = i < HAUFEN ? 1 : 0;
      z.set([r(), r(), r() * 6.2832, r() * 6.2832], i * 4);
      const l = i % LIN, d = l % K, b = Math.floor(l / K), lo = b & ((1 << d) - 1), T = Math.floor(i / LIN);
      a3.set([((b >> d) << (d + 1)) | lo, d, T >= JL ? r() : T / JL], i * 3);
    }
    await luft();
    const [w, l, s, e] = [await wolke(N), await lunge(N), await schrift(N), await erde(N)];
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    for (const [n, a, k] of [['alt', alt, 1], ['z', z, 4], ['a1', w, 4], ['a2', l, 4], ['a3', a3, 3], ['a4', s, 4], ['a5', e, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
    this.U = {
      s: { value: 0 },
      t: { value: 0 },
      px: { value: 1 },
      auf: { value: 40 },
      e: { value: .03 },
      u: { value: Array.from({ length: K }, () => new THREE.Vector2()) },
      tinte: { value: licht(0x16222b) },
      glut: { value: licht(0xe8430c) },
      blatt: { value: licht(0xe9f0f4) }
    };
    const P = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false }));
    P.frustumCulled = false;
    this.scene.add(P);
    for (const e of this.el.querySelectorAll('[data-je]')) e.textContent = zahl(JE);
  }
  onresize(w, h) { this.U.px.value = h * this.stage.scale / (2 * Math.tan(this.camera.fov * Math.PI / 360)); }
  update({ p, t, pointer }) {
    const U = this.U, TK = [[.125, .215], [.345, .425], [.535, .605], [.72, .785], [.885, .945]];
    let s = 0;
    for (const [a, b] of TK) s += clamp((p - a) / (b - a));
    U.s.value = s;
    U.t.value = t;
    /* neun Richtungen: erst Gitter, dann aufgefächert. Jede Linie bleibt dabei gleich lang */
    const o = smooth(.603, .672, p);
    U.u.value.forEach((v, k) => {
      const w = lerp(k % 2 ? Math.PI / 2 : 0, Math.PI * (k + .5) / K, o) + o * t * .02;
      v.set(Math.cos(w), Math.sin(w));
    });
    U.e.value = lerp(.02, this.breit ? .50 : .42, smooth(.745, .84, p));
    const D = this.breit ? [6.6, 33, 27, 32, 28, 35] : [8.4, 47, 47, 60, 41, 62],
      i = Math.min(4, Math.floor(s)),
      f = smooth(0, 1, s - i),
      d = D[i] * Math.pow(D[i + 1] / D[i], f) * (1 - .05 * smooth(0, 1, p)),
      rolle = smooth(3.3, 4, s) * smooth(5, 4.4, s),
      C = this.camera;
    U.auf.value = d + 9;
    const az = pointer.x * .14 + rolle * -.20,
      el = pointer.y * .07 + lerp(.16, .0, smooth(1.1, 2, s)) + rolle * .10;
    C.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    C.lookAt(0, .55 * smooth(4, 5, s), 0);
    C.near = d * .1;
    C.far = d * 3;
    C.updateProjectionMatrix();
  }
}
