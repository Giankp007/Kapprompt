/* Handschrift aus Strichen: jeder Buchstabe ist ein Weg, den die Kreide wirklich abfährt.
   Grundlinie 0, kleine Buchstaben bis .55, grosse bis 1. «|» setzt neu an, «!» ist eine Ecke. */
import * as THREE from 'three';
import { rng } from './util.js';

const G = {
  a: '.56 .46,.46 .28,.55 .08,.36 .08,.14 .22,0 .38,.10 .46,.42|.47,.55 .45,.2 .5,.03 .57,.03', b: '.50 .1,1.05 .08,.5 .09,.02|.09,.36 .28,.55 .46,.40 .45,.14 .27,0 .09,.08', c: '.46 .42,.44 .26,.55 .07,.36 .08,.12 .24,0 .43,.10',
  d: '.55 .44,.44 .26,.55 .07,.34 .09,.1 .24,0 .40,.14 .46,.44|.48,1.05 .46,.4 .50,.02', e: '.48 .08,.28 .42,.33 .38,.50 .24,.55 .08,.38 .08,.14 .24,0 .44,.10', f: '.38 .40,.98 .28,1.05 .18,.88 .17,.4 .16,0|.02,.52 .36,.55',
  g: '.52 .44,.44 .26,.55 .07,.36 .09,.14 .24,.04 .40,.18 .46,.5|.47,.55 .46,0 .38,-.32 .2,-.38 .06,-.26', h: '.50 .1,1.05 .08,.5 .08,0|.08,.34 .26,.55 .42,.44 .43,.2 .44,0', i: '.22 .1,.55 .09,.2 .12,0|.13,.80 .14,.78', k: '.48 .1,1.05 .08,0|.42,.55 .1,.25|.18,.32 .44,0',
  l: '.24 .1,1.05 .08,.3 .14,.02 .22,.02', m: '.70 .08,.55 .08,0|.08,.36 .22,.55 .33,.44 .34,0|.34,.36 .48,.55 .6,.44 .62,0', n: '.50 .08,.55 .08,0|.08,.34 .26,.55 .42,.42 .43,0', o: '.52 .28,.55 .08,.38 .09,.12 .26,0 .46,.16 .46,.40 .28,.55', p: '.52 .09,.55 .08,0 .09,-.40|.09,.36 .28,.55 .46,.4 .44,.12 .26,0 .09,.10',
  r: '.38 .08,.55 .08,0|.08,.32 .2,.52 .36,.52', s: '.42 .38,.47 .22,.55 .09,.42 .22,.29 .37,.16 .24,0 .05,.07', t: '.38 .2,.9 .17,.3 .22,.03 .36,.04|.02,.56 .38,.60', u: '.54 .08,.55 .08,.18 .22,0 .40,.14 .44,.5|.45,.55 .43,.2 .5,.02', v: '.46 .04,.55 .22,0! .42,.55', w: '.66 .04,.55 .17,0! .32,.42! .46,0! .62,.55',
  x: '.46 .06,.55 .42,0|.42,.55 .05,0', y: '.50 .06,.55 .1,.24 .24,.14 .4,.3|.46,.55 .38,.05 .24,-.3 .06,-.38', z: '.50 .06,.54 .42,.55! .06,.02! .46,.02',
  A: '.66 .04,0 .34,1! .62,0|.15,.36 .52,.36', E: '.56 .5,1 .1,.98! .08,.02! .52,0|.1,.52 .42,.53', Q: '.80 .4,1 .1,.76 .08,.26 .36,0 .68,.24 .68,.76 .4,1|.44,.26 .78,-.08', S: '.54 .5,.88 .3,1.02 .1,.84 .24,.58 .46,.38 .42,.1 .2,0 .04,.14', U: '.66 .08,1 .07,.3 .28,0 .54,.2 .58,1', V: '.62 .04,1 .3,0! .6,1.02', W: '.94 .04,1 .24,0! .46,.78! .66,0! .92,1.02', Y: '.62 .05,1 .32,.5|.62,1 .32,.5 .28,0',
  'Τ': '.66 .02,.98 .66,1|.35,1 .33,0', 'Ο': '.76 .4,1 .1,.76 .08,.26 .36,0 .68,.24 .68,.76 .4,1', 'Κ': '.62 .1,1 .08,0|.56,1 .1,.45|.22,.55 .6,0',
  'α': '.58 .48,.55 .36,.2 .2,0 .07,.16 .08,.4 .24,.55 .38,.36 .44,.06 .54,.02', 'ε': '.44 .38,.47 .2,.55 .08,.43 .22,.30 .07,.15 .2,0 .4,.08', 'η': '.50 .03,.48 .09,.54 .08,0|.08,.34 .26,.55 .42,.42 .42,-.36', 'ι': '.28 .1,.55 .09,.15 .19,.01 .28,.06', 'μ': '.56 .1,.55 .06,-.38|.09,.2 .22,0 .4,.14 .45,.55|.45,.55 .43,.15 .52,.02', 'ν': '.46 .04,.55 .22,0! .42,.55',
  'ο': '.52 .28,.55 .08,.38 .09,.12 .26,0 .46,.16 .46,.40 .28,.55', 'π': '.60 .02,.5 .56,.55|.17,.5 .13,0|.42,.53 .4,.1 .5,.02', 'ρ': '.52 .07,-.4 .08,.2 .2,.52 .4,.48 .46,.22 .28,0 .1,.1', 'σ': '.56 .54,.55 .28,.55 .08,.38 .09,.12 .26,0 .44,.16 .42,.40 .30,.54', 'ς': '.46 .42,.47 .24,.55 .07,.36 .12,.14 .34,.04 .36,-.14 .24,-.24', 'φ': '.62 .18,.52 .07,.32 .14,.06 .34,.02 .55,.18 .52,.44 .38,.54 .30,.38 .27,-.36',
  0: '.52 .26,1 .06,.7 .07,.25 .26,0 .46,.3 .45,.75 .26,1', 1: '.34 .06,.78 .24,1! .22,0', 2: '.52 .06,.78 .24,1 .44,.8 .34,.5 .05,.02! .5,.03', 3: '.50 .08,.92 .3,1 .42,.8 .2,.55! .44,.38 .36,.06 .06,.06', 4: '.54 .34,1 .04,.34! .52,.34|.38,.6 .36,0', 5: '.50 .46,1 .12,1! .1,.58! .32,.62 .46,.34 .3,.02 .05,.08', 6: '.50 .4,.98 .14,.66 .06,.26 .24,0 .45,.2 .36,.46 .1,.34', 7: '.50 .05,.98 .48,1! .2,0|.14,.5 .42,.52', 8: '.50 .40,.86 .24,1 .1,.8 .26,.55 .44,.28 .26,0 .07,.22 .22,.5 .42,.76 .40,.86', 9: '.48 .42,.7 .24,.5 .07,.7 .22,.98 .42,.86 .42,.5 .32,0',
  '?': '.50 .06,.82 .2,1.02 .42,.94 .44,.74 .26,.54 .22,.28|.22,.03 .235,.01', '.': '.22 .09,.02 .105,0', ',': '.22 .11,.04 .06,-.14', ';': '.26 .13,.44 .145,.42|.13,.05 .07,-.14', '-': '.36 .04,.3 .32,.31', '−': '.42 .05,.46 .38,.47', '’': '.18 .11,1.02 .07,.82', '…': '.62 .09,.02 .105,0|.29,.02 .305,0|.49,.02 .505,0', '[': '.28 .24,1.1 .08,1.09! .08,-.14! .24,-.16', ']': '.28 .04,1.1 .2,1.09! .2,-.14! .04,-.16', ' ': '.40',
};
const zusatz = {
  'ä': ['a', '.16,.80 .175,.78|.38,.80 .395,.78'],
  'ü': ['u', '.16,.80 .175,.78|.38,.80 .395,.78'],
  'ö': ['o', '.16,.80 .175,.78|.38,.80 .395,.78'],
  'é': ['e', '.24,.70 .38,.88'],
  'ê': ['e', '.12,.70 .25,.86! .38,.70'],
  'ά': ['α', '.26,.70 .36,.90'],
  'έ': ['ε', '.22,.70 .32,.90'],
  'ί': ['ι', '.10,.72 .20,.92'],
  'ό': ['ο', '.26,.70 .36,.90'],
  'ή': ['η', '.24,.70 .34,.90']
};
for (const k in zusatz) G[k] = G[zusatz[k][0]] + '|' + zusatz[k][1];
const zeichen = {},
  lies = (c) => zeichen[c] ||= (() => {
    const s = G[c] || G['-'], i = s.indexOf(' '), b = +(i < 0 ? s : s.slice(0, i));
    return {
      b,
      z: i < 0 ? [] : s.slice(i + 1).split('|').map((w) => w.split(' ').map((p) => {
        const e = p.endsWith('!'), [x, y] = (e ? p.slice(0, -1) : p).split(',').map(Number);
        return [x, y, e];
      }))
    };
  })();

/* Weicher Zug durch die Stützpunkte, an Ecken wird neu begonnen */
export function zug(p, n = 7) {
  const o = [p[0].slice(0, 2)];
  let a = 0;
  for (let e = 1; e < p.length; e++) if (p[e][2] || e === p.length - 1) {
    const t = p.slice(a, e + 1), g = (i) => t[Math.max(0, Math.min(t.length - 1, i))];
    for (let i = 0; i < t.length - 1; i++) {
      const A = g(i - 1), B = g(i), C = g(i + 1), D = g(i + 2), m = t.length < 3 ? 2 : n;
      for (let k = 1; k <= m; k++) {
        const u = k / m,
          v = u * u,
          w = v * u,
          q = (j) => .5 * (2 * B[j] + (C[j] - A[j]) * u + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * v + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * w);
        o.push([q(0), q(1)]);
      }
    }
    a = e;
  }
  return o;
}
export const breite = (s, h = 1, weit = .10) => {
  let x = 0;
  for (const c of s) x += lies(c).b + weit;
  return (x - weit) * h;
};
/* Text in Züge verwandeln: linke untere Ecke x,y, Höhe eines Grossbuchstabens h */
export function schreibe(s, x, y, h = 1, { wackel = 1, saat = 3, weit = .10 } = {}) {
  const r = rng(saat + s.length * 7), aus = [];
  let cx = x;
  for (const c of s) {
    const g = lies(c),
      w = (r() - .5) * .07 * wackel,
      sk = 1 + (r() - .5) * .07 * wackel,
      dy = (r() - .5) * .05 * wackel;
    for (const z of g.z) aus.push(zug(z).map(([a, b]) => [cx + (a * sk + b * (.10 + w)) * h, y + (b * sk + dy) * h]));
    cx += (g.b + weit) * h;
  }
  return aus;
}
/* Züge zu einem Feld backen: R = Abstand zur Kreidespur, G = Zeitpunkt, an dem die Kreide dort war */
export function backe(R, zuege, feld, W, H, rad, typ = THREE.HalfFloatType) {
  let n = 0;
  for (const z of zuege) n += z.p.length - 1;
  const a = new Float32Array(n * 4), t = new Float32Array(n * 2);
  let i = 0;
  for (const z of zuege) for (let k = 1; k < z.p.length; k++, i++) {
    a.set([...z.p[k - 1], ...z.p[k]], i * 4);
    t.set([z.t[k - 1], z.t[k]], i * 2);
  }
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = q.index;
  g.attributes.position = q.attributes.position;
  g.setAttribute('s', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('w', new THREE.InstancedBufferAttribute(t, 2));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { f: { value: new THREE.Vector4(...feld) }, r: { value: rad } },
    vertexShader: 'attribute vec4 s; attribute vec2 w; uniform vec4 f; uniform float r; varying vec2 p; varying vec4 v; varying vec2 z; void main(){ vec2 d=s.zw-s.xy; float l=length(d); d=l>1e-6?d/l:vec2(1.,0.); vec2 n=vec2(-d.y,d.x); p=mix(s.xy,s.zw,position.x+.5)+d*position.x*2.*r+n*position.y*2.*r; v=s; z=w; gl_Position=vec4((p-f.xy)/(f.zw-f.xy)*2.-1.,0.,1.); }',
    fragmentShader: 'varying vec2 p,z; varying vec4 v; uniform float r; void main(){ vec2 d=v.zw-v.xy; float k=clamp(dot(p-v.xy,d)/max(dot(d,d),1e-9),0.,1.), e=length(p-v.xy-d*k)/r; if(e>1.) discard; gl_FragDepth=e; gl_FragColor=vec4(1.-e,mix(z.x,z.y,k),0.,1.); }'
  });
  const M = new THREE.Mesh(g, m);
  M.frustumCulled = false;
  const S = new THREE.Scene();
  S.add(M);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: typ, format: THREE.RGFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  rt.texture.anisotropy = 8;
  const alt = R.getRenderTarget(), f = new THREE.Color();
  R.getClearColor(f);
  const fa = R.getClearAlpha();
  R.setRenderTarget(rt);
  R.setClearColor(0x000000, 0);
  R.clear();
  R.render(S, new THREE.Camera());
  R.setRenderTarget(alt);
  R.setClearColor(f, fa);
  g.dispose();
  m.dispose();
  return rt;
}
/* Zeit entlang aller Züge verteilen; Absetzen der Kreide braucht auch einen Moment */
export function takte(zuege, a = 0, b = 1, luft = .22) {
  let L = 0, vor = null;
  const roh = zuege.map((p) => {
    if (vor) L += luft * Math.hypot(p[0][0] - vor[0], p[0][1] - vor[1]) + .04;
    const t = [L];
    for (let k = 1; k < p.length; k++) {
      L += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]) + .002;
      t.push(L);
    }
    vor = p[p.length - 1];
    return { p, t };
  });
  for (const z of roh) z.t = z.t.map((t) => a + (b - a) * t / L);
  return roh;
}
/* Wo ist die Kreide zum Zeitpunkt t? Gibt Ort und Abstand zur Tafel zurück */
export function spitze(z, t, o) {
  for (let i = 0; i < z.length; i++) {
    const { p, t: T } = z[i], n = T.length - 1;
    if (t <= T[n]) {
      if (t < T[0]) {
        const v = i ? z[i - 1] : null,
          a = v ? v.p[v.p.length - 1] : p[0],
          ta = v ? v.t[v.t.length - 1] : T[0] - .01,
          k = Math.min(1, Math.max(0, (t - ta) / Math.max(1e-6, T[0] - ta)));
        return o.set(a[0] + (p[0][0] - a[0]) * k, a[1] + (p[0][1] - a[1]) * k, Math.sin(k * Math.PI) * .10);
      }
      let k = 1;
      while (k < n && T[k] < t) k++;
      const f = (t - T[k - 1]) / Math.max(1e-6, T[k] - T[k - 1]);
      return o.set(p[k - 1][0] + (p[k][0] - p[k - 1][0]) * f, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * f, 0);
    }
  }
  const e = z[z.length - 1].p;
  return o.set(...e[e.length - 1], 0);
}
