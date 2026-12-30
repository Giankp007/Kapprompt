/* 03 Mechanische Uhr: vollständig aus Code, läuft in Echtzeit, zerlegt sich beim Scrollen.
   Automat mit Rotor auf Kugellager, zwei Wechselrädern und kleiner Sekunde, 21 Steine, 3 Hz. Zähnezahlen, Achsabstände und Eingriffe stimmen wie bei einem echten Werk. */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { t as ue } from '../core/sprache.js';
import { rng, smooth, lerp, clamp, mobile, reduce, luft } from '../core/util.js';

const TAU = Math.PI * 2, G = Math.PI / 180, { cos, sin, hypot, atan2, sqrt } = Math;

/* ---------- Formen ---------- */
/* Umriss aus Bögen { m:[x,y], r, a, b } (Grad) und Ecken [x, y, Rundung] */
function umriss(teile) {
  const P = teile.map((q) => {
    if (Array.isArray(q)) return [q];
    const n = Math.max(3, Math.ceil(Math.abs(q.b - q.a) / (mobile ? 5 : 2.5))), o = [];
    for (let i = 0; i <= n; i++) {
      const w = lerp(q.a, q.b, i / n) * G;
      o.push([q.m[0] + cos(w) * q.r, q.m[1] + sin(w) * q.r]);
    }
    return o;
  }),
    o = [];
  P.forEach((s, i) => {
    if (s.length > 1 || !s[0][2]) { o.push(...s); return; }
    const [x, y, r] = s[0],
      v = P[(i + P.length - 1) % P.length].at(-1),
      n = P[(i + 1) % P.length][0],
      lv = hypot(v[0] - x, v[1] - y),
      ln = hypot(n[0] - x, n[1] - y),
      ev = [(v[0] - x) / lv, (v[1] - y) / lv],
      en = [(n[0] - x) / ln, (n[1] - y) / ln];
    const halb = Math.acos(Math.max(-1, Math.min(1, ev[0] * en[0] + ev[1] * en[1]))) / 2,
      d = Math.min(r / Math.tan(halb), lv * .48, ln * .48),
      a = [x + ev[0] * d, y + ev[1] * d],
      b = [x + en[0] * d, y + en[1] * d];
    for (let k = 0; k <= 8; k++) {
      const f = k / 8, u = (1 - f) * (1 - f), w = 2 * f * (1 - f);
      o.push([u * a[0] + w * x + f * f * b[0], u * a[1] + w * y + f * f * b[1]]);
    }
  });
  return o;
}
const pfad = (pts, K = THREE.Shape) => new K(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const kreis = (x, y, r, K = THREE.Path) => {
  const p = new K();
  p.absarc(x, y, r, 0, TAU, false);
  return p;
};
/* Platte mit angliertem Rand: Gruppe 0 = Fläche, Gruppe 1 = polierte Kante */
function platte(shape, dick, fase, kurve = 24) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: dick - fase * 2,
    bevelEnabled: true,
    bevelSize: fase,
    bevelThickness: fase,
    bevelOffset: -fase,
    bevelSegments: 1,
    curveSegments: kurve
  });
  g.translate(0, 0, fase - dick / 2);
  return toCreasedNormals(g, .6);
}
/* Zahnrad nach Teilkreis rp: gewölbte Zahnköpfe, Schenkel mit runden Ecken */
function rad(z, rp, dick, { schenkel = 0, nabe = .2, kranz = .84, breit = .09, kopf = 1.15, fuss = 1.45, zahn = .46, fase = .006, spitz = false } = {}) {
  const m = 2 * rp / z, ra = rp + kopf * m, rf = rp - fuss * m, st = TAU / z, p = [], w = zahn / 2;
  const prof = spitz ? [[.02, rf], [.34, rf], [.46, rp + (ra - rp) * .55], [.44, ra - .1 * m], [.60, ra], [.64, rp + (ra - rp) * .3]] : [[.5 - w - .10, rf], [.5 - w, rp - .35 * m], [.5 - w * .92, rp], [.5 - w * .62, rp + (ra - rp) * .62], [.5 - w * .2, ra], [.5 + w * .2, ra], [.5 + w * .62, rp + (ra - rp) * .62], [.5 + w * .92, rp], [.5 + w, rp - .35 * m], [.5 + w + .10, rf]];
  for (let i = 0; i < z; i++) for (const [f, r] of prof) { const a = (i + f) * st; p.push([cos(a) * r, sin(a) * r]); }
  const s = pfad(p);
  if (schenkel) for (const f of fenster(schenkel, rf * kranz, rp * nabe, rp * breit)) s.holes.push(f);
  return platte(s, dick, Math.min(fase, dick * .3), 6);
}
/* Durchbrüche zwischen den Schenkeln */
function fenster(n, ri, rn, b) {
  const o = [];
  for (let k = 0; k < n; k++) {
    const a0 = k / n * 360,
      a1 = (k + 1) / n * 360,
      wi = Math.asin(b / 2 / ri) / G,
      wn = Math.asin(Math.min(.9, b * .75 / rn)) / G,
      e = 4,
      r = ri * .12,
      P = (r0, w) => [cos(w * G) * r0, sin(w * G) * r0, r];
    o.push(pfad(umriss([P(ri, a0 + wi), { m: [0, 0], r: ri, a: a0 + wi + e * 2.2, b: a1 - wi - e * 2.2 }, P(ri, a1 - wi), P(rn, a1 - wn), { m: [0, 0], r: rn, a: a1 - wn - 3, b: a0 + wn + 3 }, P(rn, a0 + wn)]), THREE.Path));
  }
  return o;
}
const zyl = (r, h, n = 40, r2 = r) => {
  const g = new THREE.CylinderGeometry(r2, r, h, n);
  g.rotateX(Math.PI / 2);
  return g;
};
/* Drehteil. Querschnitt [Radius, Höhe] aussen hoch, oben nach innen: Aussenseite zeigt nach +z */
const dreh = (p, n = 128) => {
  const g = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
  g.rotateX(Math.PI / 2);
  return g;
};
const kanten = (p, n) => toCreasedNormals(dreh(p, n), .5);
/* Schraubenkopf mit echtem Schlitz: zwei gewölbte Hälften über einem dunklen Grund */
function schraubenkopf(r, h = r * .5) {
  const b = r * .13, w = Math.asin(b / r), pts = [];
  for (let i = 0; i <= 26; i++) {
    const a = lerp(w, Math.PI - w, i / 26);
    pts.push([cos(a) * r, sin(a) * r]);
  }
  const g = new THREE.ExtrudeGeometry(pfad(pts), {
    depth: h - r * .1,
    bevelEnabled: true,
    bevelSize: r * .12,
    bevelThickness: r * .1,
    bevelOffset: -r * .12,
    bevelSegments: 2,
    steps: 1
  }),
    q = g.attributes.position;
  for (let i = 0; i < q.count; i++) if (q.getZ(i) > h * .5) q.setZ(i, q.getZ(i) - (q.getX(i) ** 2 + q.getY(i) ** 2) / r * .16);
  const n = toCreasedNormals(g, .5), u = n.clone();
  u.rotateZ(Math.PI);
  return mergeGeometries([n, u]);
}
/* Geschliffene Leiste mit Dachkante: Indizes und Zeiger */
function dach(rand, first, h, sockel) { // rand: Punkte im Gegenuhrzeigersinn, first: zwei Firstpunkte
  const v = [],
    T = (a, b, c) => v.push(...a, ...b, ...c),
    R = rand.map(([x, y]) => [x, y, sockel]),
    U = rand.map(([x, y]) => [x, y, 0]),
    F = first.map(([x, y]) => [x, y, h]),
    nah = (p) => hypot(p[0] - F[0][0], p[1] - F[0][1]) < hypot(p[0] - F[1][0], p[1] - F[1][1]) ? 0 : 1;
  R.forEach((a, i) => {
    const j = (i + 1) % R.length, b = R[j], fa = nah(a), fb = nah(b);
    T(a, b, F[fb]);
    if (fa !== fb) T(a, F[fb], F[fa]);
    T(U[i], U[j], b);
    T(U[i], b, a);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
  g.computeVertexNormals();
  return g;
}
const draht = (pts, r, flach = 1, n = 60) => {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z = 0]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), n, r, 8);
  if (flach !== 1) {
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) * flach);
    g.computeVertexNormals();
  }
  return g;
};

/* ---------- Schliffe ----------
   Echte Schliffe sind feine Riefen. Sie haben kaum Tiefe, sie lenken das Licht quer zur Riefe ab.
   Jede Art liefert: ac/al = Lage quer und längs zur Riefe, gA/gL = deren Ableitung nach dem Ort. */
let RIEFE;
function riefen() {
  const W = 128, H = 512, r = rng(5), d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const a = r(), b = r(), f = r() * TAU, k = 1 + (r() * 3 | 0);
    for (let x = 0; x < W; x++) {
      const u = .5 + .5 * sin(x / W * TAU * k + f),
        v = (a * (.55 + .45 * u) + b * .45 * (1 - u)) * 255,
        i = (y * W + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(d, W, H);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
const f1 = (x) => {
  const s = String(+x.toFixed(5));
  return /[.e]/.test(s) ? s : s + '.';
};
const ART = {
  kreis: ({ k = 14 }) => `float r=length(P.xy)+1e-4; float w=atan(P.y,P.x); ac=r*${f1(k)}; gA=vec3(P.xy/r,0.)*${f1(k)}; al=w*.4775; gL=vec3(-P.y,P.x,0.)/(r*r)*.4775;`,
  sonne: ({ n = 3 }) => `float r=length(P.xy)+1e-3; float w=atan(P.y,P.x); ac=w*${f1(n / TAU)}; gA=vec3(-P.y,P.x,0.)/(r*r)*${f1(n / TAU)}; al=r*.35; gL=vec3(P.xy/r,0.)*.35;`,
  spirale: ({ n = 2, k = .5, r = .25 }) => `float r=length(P.xy)+1e-3; float w=atan(P.y,P.x), s=r>${f1(r)}?1.:-1.; ac=w*${f1(n / TAU)}+s*log(r)*${f1(k)}; gA=(vec3(-P.y,P.x,0.)/r*${f1(n / TAU)}+s*vec3(P.xy/r,0.)*${f1(k)})/r; al=r*.8; gL=vec3(P.xy/r,0.)*.8; hell*=1.-.35*smoothstep(.012,.0,abs(r-${f1(r)}));`,
  mantel: ({ k = 12 }) => `ac=P.z*${f1(k)}; gA=vec3(0.,0.,${f1(k)}); if(abs(normalize(cross(dFdx(vOp),dFdy(vOp))).z)>.6){ float r=length(P.xy); ac=r*${f1(k)}; gA=vec3(P.xy/r,0.)*${f1(k)}; } float r2=dot(P.xy,P.xy); al=atan(P.y,P.x)*.955; gL=vec3(-P.y,P.x,0.)/r2*.955;`,
  genf: ({ k = 11, w = .2, a = 28 }) => `vec2 e=vec2(${f1(cos(a * G))},${f1(sin(a * G))}), q=vec2(-e.y,e.x); float s=dot(P.xy,q)/${f1(w)}, id=floor(s), u=(s-id-.5)*${f1(w)}, o=u+${f1(w * .30)}, h=sqrt(${f1(w * w * 3.2)}-o*o); ac=(dot(P.xy,e)-h)*${f1(k)}+id*.37; gA=vec3(e+q*o/h*1.15,0.)*${f1(k)}; al=u*2.+id*.31; gL=vec3(q,0.)*2.; hell*=1.-u*${f1(.34 / w)}-.10*smoothstep(${f1(w * .47)},${f1(w * .5)},abs(u));`,
  rund: ({ k = 11, w = .15 }) => `float r=length(P.xy)+1e-4, a=atan(P.x,-P.y); vec2 q=P.xy/r, e=vec2(-q.y,q.x); float id=floor(r/${f1(w)}), u=r-(id+.5)*${f1(w)}, o=u+${f1(w * .30)}, h=sqrt(${f1(w * w * 3.2)}-o*o), m=(id+.5)*${f1(w)}; ac=(a*m-h)*${f1(k)}+id*.37; gA=vec3(e*m/r+q*o/h*1.15,0.)*${f1(k)}; al=u*2.+id*.31; gL=vec3(q,0.)*2.; hell*=1.-u*${f1(.30 / w)}-.10*smoothstep(${f1(w * .47)},${f1(w * .5)},abs(u));`,
  perl: ({ k = 26, d = .078 }) => `vec2 g=P.xy/${f1(d)}, i0=floor(g), q=vec2(.01); float best=-1e9; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=i0+vec2(float(i),float(j))+.5; c.x+=.5*mod(c.y-.5,2.)-.25; vec2 v=(g-c)*${f1(d)}; float o=c.y*97.+c.x; if(dot(v,v)<${f1((d * .98) ** 2)}&&o>best){ best=o; q=v; } } float r=length(q)+1e-4; ac=r*${f1(k)}+best*.13; gA=vec3(q/r,0.)*${f1(k)}; al=atan(q.y,q.x)*.318; gL=vec3(-q.y,q.x,0.)/(r*r)*.318; float fe=smoothstep(${f1(d * .24)},${f1(d * .07)},max(length(dFdx(P.xy)),length(dFdy(P.xy)))); hell*=mix(.93,mix(.80,1.,smoothstep(${f1(d * .98)},${f1(d * .88)},r))*(.92+.08*smoothstep(0.,${f1(d * .1)},r)),fe); gA*=fe; gA.x+=1e-3;`,
};
/* Schliff auf ein Material legen; dazu wahlweise Gravur (goldgefüllt) und Kontaktschatten der Teile darüber */
function schleife(m, art, o = {}) {
  const { korn = .5, neig = .05, tinte = '.55,.33,.11', gravur = null, spiegel = 1, schatten = null, staerke = null } = o,
    key = 'uhr' + art + JSON.stringify({ ...o, gravur: !!gravur, schatten: !!schatten, staerke: 0 });
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    s.uniforms.uRiefe = { value: RIEFE };
    if (gravur) s.uniforms.uGravur = { value: gravur };
    if (schatten) {
      s.uniforms.uSchatten = { value: schatten };
      s.uniforms.uStaerke = staerke;
    }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp; varying vec3 vA; varying vec3 vB; varying vec3 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position; vA=(modelViewMatrix*vec4(1.,0.,0.,0.)).xyz; vB=(modelViewMatrix*vec4(0.,1.,0.,0.)).xyz; vC=(modelViewMatrix*vec4(0.,0.,1.,0.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOp; varying vec3 vA; varying vec3 vB; varying vec3 vC; uniform sampler2D uRiefe; ${gravur ? 'uniform sampler2D uGravur;' : ''} ${schatten ? 'uniform sampler2D uSchatten; uniform float uStaerke;' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec3 P=vOp, gA=vec3(0.), gL=vec3(0.), quer; float ac=0., al=0., hell=1., korn;
{ ${ART[art](o)} }
{ vec3 dx=dFdx(vOp), dy=dFdy(vOp); korn=textureGrad(uRiefe,vec2(al,ac),vec2(dot(gL,dx),dot(gA,dx)),vec2(dot(gL,dy),dot(gA,dy))).r-.42; }
quer=normalize(gA.x*vA+gA.y*vB+gA.z*vC); diffuseColor.rgb*=hell*(1.+korn*${f1(korn)}); roughnessFactor=clamp(roughnessFactor+korn*.10,.04,1.);
${gravur ? `vec2 gu=vec2(.5${spiegel > 0 ? '-' : '+'}vOp.x*.25,.5+vOp.y*.25); float gr=texture2D(uGravur,gu).r; vec2 gk=vec2(texture2D(uGravur,gu+vec2(.0007,0.)).r-texture2D(uGravur,gu-vec2(.0007,0.)).r,texture2D(uGravur,gu+vec2(0.,.0007)).r-texture2D(uGravur,gu-vec2(0.,.0007)).r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${tinte}),gr); roughnessFactor=mix(roughnessFactor,.42,gr);` : ''}
${schatten ? 'diffuseColor.rgb*=1.-texture2D(uSchatten,vec2(.5+vOp.x*.25,.5+vOp.y*.25)).r*uStaerke;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize(normal+quer*korn*${f1(neig)}${gravur ? `+(${spiegel > 0 ? '-' : ''}gk.x*vA+gk.y*vB)*.22` : ''});`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_ANISOTROPY\n{ vec3 T=normalize(quer-normal*dot(quer,normal)); material.anisotropyT=T; material.anisotropyB=normalize(cross(normal,T)); }\n#endif');
  };
  return m;
}

/* Ledernarbung: kleine gewölbte Felder mit feinen Furchen dazwischen */
async function narbe() {
  const S = 256,
    N = 20,
    r = rng(11),
    px = Array.from({ length: N * N }, () => [r(), r(), r()]),
    H = new Float32Array(S * S),
    F = new Uint8Array(S * S * 4),
    D = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++, (y & 31) || await luft()) for (let x = 0; x < S; x++) {
    const u = x / S * N, v = y / S * N, iu = Math.floor(u), iv = Math.floor(v);
    let a = 9, b = 9, c = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = px[(iv + j + N) % N * N + (iu + i + N) % N],
        d = hypot(iu + i + .15 + q[0] * .7 - u, iv + j + .15 + q[1] * .7 - v);
      if (d < a) {
        b = a;
        a = d;
        c = q[2];
      } else if (d < b) b = d;
    }
    const h = smooth(0, .34, b - a), k = y * S + x;
    H[k] = h * (.8 + c * .4);
    const l = 150 + h * 80 + c * 25;
    F[k * 4] = F[k * 4 + 1] = F[k * 4 + 2] = l;
    F[k * 4 + 3] = 255;
  }
  const at = (x, y) => H[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * 1.5,
      ny = (at(x, y - 1) - at(x, y + 1)) * 1.5,
      l = hypot(nx, ny, 1),
      i = (y * S + x) * 4;
    D[i] = (nx / l * .5 + .5) * 255;
    D[i + 1] = (ny / l * .5 + .5) * 255;
    D[i + 2] = (1 / l * .5 + .5) * 255;
    D[i + 3] = 255;
  }
  return [D, F].map((d, i) => {
    const t = new THREE.DataTexture(d, S, S);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    if (i) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  });
}

/* ---------- Zeichnungen ---------- */
const leinwand = (S) => {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  return [c, g];
};
const bildtex = (c, farbe) => {
  const t = new THREE.CanvasTexture(c);
  if (farbe) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
};
/* Schrift auf einem Bogen; oben = lesbar von aussen betrachtet */
function bogen(g, text, R, mitte, sperr, unten = false) {
  const w = [...text].map((c) => g.measureText(c).width + sperr), sum = w.reduce((a, b) => a + b, 0);
  let a = mitte - (unten ? -1 : 1) * sum / 2 / R;
  [...text].forEach((c, i) => {
    const h = w[i] / 2 / R * (unten ? -1 : 1);
    a += h;
    g.save();
    g.rotate(a);
    g.translate(0, -R);
    if (unten) g.rotate(Math.PI);
    g.fillText(c, 0, 0);
    g.restore();
    a += h;
  });
}
function zifferblatt() {
  const S = mobile ? 1024 : 2048,
    [c, g] = leinwand(S),
    R = S / 2,
    v = g.createRadialGradient(0, 0, R * .1, 0, 0, R);
  v.addColorStop(0, '#17558a');
  v.addColorStop(.6, '#0f4070');
  v.addColorStop(.9, '#0a2b4e');
  v.addColorStop(1, '#071f3a');
  g.fillStyle = v;
  g.fillRect(-R, -R, S, S);
  for (let i = 0; i < 300; i++) {
    if (i % 25 === 0) continue;
    const h = i % 5 === 0;
    g.save();
    g.rotate(i / 300 * TAU);
    g.fillStyle = h ? '#e8f0f4' : 'rgba(208,222,230,.6)';
    g.fillRect(-S * (h ? .0012 : .0006), -R * .965, S * (h ? .0024 : .0012), R * (h ? .036 : .019));
    g.restore();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#eef4f7';
  g.font = `640 ${S * .028}px "Mona Sans"`;
  if ('letterSpacing' in g) g.letterSpacing = `${S * .002}px`;
  g.fillText('KAPPROMPT', 0, -R * .44);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  g.font = `560 ${S * .0135}px "Mona Sans"`;
  g.fillStyle = '#c3d2dc';
  if ('letterSpacing' in g) g.letterSpacing = `${S * .0032}px`;
  g.fillText('AUTOMATIC', S * .0016, -R * .372);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  return bildtex(c, true);
}
function sekundenblatt() {
  const S = 512, [c, g] = leinwand(S), R = S / 2;
  g.fillStyle = '#0d3a66';
  g.fillRect(-R, -R, S, S);
  g.strokeStyle = '#dbe6ec';
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate(i / 60 * TAU);
    g.lineWidth = i % 5 ? 1.5 : 3;
    g.beginPath();
    g.moveTo(0, -R * .93);
    g.lineTo(0, -R * (i % 5 ? .86 : .79));
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#dbe6ec';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 46px "Mona Sans"';
  for (const [t, x, y] of [['60', 0, -.60], ['15', .60, 0], ['30', 0, .60], ['45', -.60, 0]]) g.fillText(t, x * R, y * R + 2);
  return bildtex(c, true);
}
/* Gravuren von hinten gesehen: Brücken und Bodenring teilen sich ein Blatt von 4 x 4 Einheiten */
function gravurblatt() {
  const S = mobile ? 1024 : 2048, [c, g] = leinwand(S), E = S / 4;
  g.fillStyle = '#000';
  g.fillRect(-S / 2, -S / 2, S, S);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `640 ${E * .115}px "Mona Sans"`;
  bogen(g, 'KAPPROMPT', E * 1.29, -69 * G, E * .018);
  g.font = `560 ${E * .068}px "Mona Sans"`;
  bogen(g, '21 RUBIS', E * 1.12, -69 * G, E * .012);
  g.font = `560 ${E * .056}px "Mona Sans"`;
  bogen(g, '21 600 A/h', E * 1.005, -69 * G, E * .008);
  g.font = `600 ${E * .082}px "Mona Sans"`;
  const z = ue('gerechnet, nicht gefertigt').toUpperCase();
  bogen(g, 'KAPPROMPT.CH', E * 1.795, 0, E * .03);
  bogen(g, z, E * 1.795, Math.PI, E * .022, true);
  bogen(g, '3 HZ', E * 1.795, 90 * G, E * .03);
  bogen(g, '21 RUBIS', E * 1.795, -90 * G, E * .03);
  return bildtex(c);
}
/* Gravur auf der Schwungmasse, eigenes Blatt, weil sie sich mitdreht */
function rotorblatt() {
  const S = mobile ? 1024 : 2048, [c, g] = leinwand(S), E = S / 4;
  g.fillStyle = '#000';
  g.fillRect(-S / 2, -S / 2, S, S);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `660 ${E * .135}px "Mona Sans"`;
  bogen(g, 'KAPPROMPT', E * 1.415, Math.PI, E * .045, true);
  g.font = `560 ${E * .070}px "Mona Sans"`;
  bogen(g, 'AUTOMATIC', E * 1.42, Math.PI + 53 * G, E * .022, true);
  bogen(g, '21 RUBIS', E * 1.42, Math.PI - 53 * G, E * .022, true);
  return bildtex(c);
}
/* Weicher Schatten der Räder und Brücken auf der Werkplatte */
function kontakt(formen) {
  const S = 512, [c, g] = leinwand(S), E = S / 4;
  g.fillStyle = '#000';
  g.fillRect(-S / 2, -S / 2, S, S);
  g.scale(1, -1);
  for (const [pts, weich, a, inv] of formen) {
    g.save();
    g.shadowColor = `rgba(${inv ? '0,0,0' : '255,255,255'},${a})`;
    g.shadowBlur = weich * E;
    g.shadowOffsetX = S * 2;
    g.fillStyle = '#fff';
    g.translate(-S * 2, 0);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x * E, y * E) : g.moveTo(x * E, y * E)));
    g.fill();
    g.restore();
  }
  return bildtex(c);
}

/* ---------- Räderwerk ---------- */
const MITTE = [0, 0], SEK = [0, -.79], ZU = (p, r, w) => [p[0] + cos(w * G) * r, p[1] + sin(w * G) * r];
const R_FASS = .72, R_MIN = .52, R_KLEIN = .44, R_SEK = .36, FASS = ZU(MITTE, R_FASS * (1 + 12 / 96), 127);
const KLEIN = (() => {
  const a = R_MIN * (1 + 10 / 80), b = R_KLEIN * (1 + 10 / 75), d = .79, y = -(a * a - b * b + d * d) / (2 * d);
  return [sqrt(a * a - y * y), y];
})();
const HEMM = ZU(SEK, R_SEK * (1 + 8 / 72), 200),
  R_HEMM = .235,
  ZUG = [-.8, .6],
  ANKER = [HEMM[0] + ZUG[0] * .276, HEMM[1] + ZUG[1] * .276],
  UNRUH = [HEMM[0] + ZUG[0] * .59, HEMM[1] + ZUG[1] * .59];
const KRON = ZU(FASS, .42 * (1 + 38 / 54), 20);
/* Automatik: Rotortrieb in der Mitte, zwei Wechselräder, das erste treibt über seinen Trieb das Sperrrad */
const R_ROT = .13,
  R_WECH = .205,
  WE1 = (() => {
    const a = R_ROT + R_WECH,
      b = .42 * (1 + 8 / 54),
      d = hypot(...FASS),
      x = (a * a - b * b + d * d) / (2 * d),
      y = -sqrt(Math.max(0, a * a - x * x)),
      e = [FASS[0] / d, FASS[1] / d];
    return [e[0] * x - e[1] * y, e[1] * x + e[0] * y];
  })(),
  R_UNTEN = .228,
  WE2 = ZU(MITTE, R_ROT + R_WECH, atan2(WE1[1], WE1[0]) / G - 2 * Math.asin(R_UNTEN / (R_ROT + R_WECH)) / G);
/* Drehlage des zweiten Rades, damit Zahn auf Lücke trifft */
const eingriff = (c1, z1, o1, c2, z2) => {
  const a = atan2(c2[1] - c1[1], c2[0] - c1[0]), n = (a - o1) / (TAU / z1) - .5;
  return (a + Math.PI + TAU / z2 * n) % TAU;
};

export class Uhr extends Welt {
  async init() {
    await document.fonts.load('620 40px "Mona Sans"').catch(() => { });
    RIEFE ||= riefen();
    this.shift = .19;
    this.shiftY = .17;
    this.look = { exposure: 1.0, bloom: .10, radius: .45, threshold: 2.2, vig: .5, ca: .002 };
    this.camera.fov = 24;
    this.camera.near = .3;
    this.camera.far = 60;
    this.grund(0x05080a, 0x0c1318, 0x1c2a33, .4, .15);
    const R = this.stage.renderer;
    this.scene.environment = studio(R, [[-5, 6, 5, 6, 3, 0xf2f7fa, 3.0], [6.5, 2, 5, 1.6, 7, 0xdfeaf1, 4], [-7, -2, 3, 1.4, 7, 0xbfd6e4, 2.2], [0, -7, 4, 8, 1.6, 0x8fa9b8, 1.6], [1.5, 3.2, 9, 7, 3.4, 0xffffff, 1.0], [-3.4, -1.6, 9, 2.6, 5, 0xeaf2f7, .7], // vorn
    [4.6, 4.4, -8, 6.5, 4.6, 0xfbf6ef, 2.6], [-6.4, 1.2, -7, 1.7, 8, 0xe2edf4, 3.4], [-1.2, -6.2, -7, 7, 1.7, 0xffe3cc, 1.5], [-1.7, -.9, -9, 3.6, 3.4, 0xf3f7fb, 1.15], [-3, -7, 1, 6, 1, 0xff9a6a, 2.4], [0, 9, -1, 9, 3.4, 0xeef4f8, 2.2], [9, .5, -2.4, 2.6, 7, 0xf4f7f9, 2.2], [-9, 1, -2.4, 2.2, 6, 0xdce9f1, 1.8], [1, -9, -2.4, 6, 2, 0xf6e6d8, 1.3]], 0x07090b);
    this.scene.environmentIntensity = 1;
    const key = this.key = new THREE.SpotLight(0xf6f8fa, 230, 40, .40, .5, 2);
    this.scene.add(key, key.target);
    if (!mobile) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 6;
      key.shadow.camera.far = 20;
      key.shadow.bias = -.0003;
      key.shadow.normalBias = .005;
      key.shadow.radius = 2.5;
    }
    const rim = this.rim = new THREE.DirectionalLight(0x9cc4dc, 1.2);
    rim.position.set(6, -2, -6);
    this.scene.add(rim);
    const [leder, lederF] = await narbe();
    const gravur = gravurblatt(), rotorG = rotorblatt();
    await luft();

    /* Umrisse der Brücken. Die Naht zwischen beiden ist eine gemeinsame Linie mit 0.05 Abstand, der Ausschnitt folgt der Unruh. */
    const AR = 1.66, FREI = .5, au = (w, r = 0, R0 = AR) => [cos(w * G) * R0, sin(w * G) * R0, r];
    const U1 = umriss([{ m: MITTE, r: AR, a: 176, b: 57 }, au(53.4, .05), [.655, .665, .22], [.165, .335, .18], [-.30, .215, .12], [-.50, -.045, .06], { m: UNRUH, r: FREI, a: 66, b: 116 }, [-1.12, -.085, .05], au(180.6, .06)]);
    const U2 = umriss([{ m: MITTE, r: AR, a: 48.8, b: -114 }, au(-118, .05), [UNRUH[0] + cos(-82 * G) * FREI, UNRUH[1] + sin(-82 * G) * FREI, .05], { m: UNRUH, r: FREI, a: -74, b: -10 }, [UNRUH[0] + FREI * 1.02, UNRUH[1] + .03, .05], [-.215, -.27, .16], [-.185, .145, .12], [.175, .27, .18], [.70, .60, .22], au(52, .05)]);
    const kw = atan2(UNRUH[1], UNRUH[0]) / G + 360,
      e1 = [cos(kw * G), sin(kw * G)],
      e2 = [-e1[1], e1[0]],
      ko = (l, q, r) => [e1[0] * l + e2[0] * q, e1[1] * l + e2[1] * q, r];
    const U3 = umriss([{ m: MITTE, r: AR, a: kw - 15, b: kw + 15 }, au(kw + 17.5, .05), au(kw + 17, .05, 1.49), ko(1.27, .125, .10), { m: UNRUH, r: .16, a: kw + 100, b: kw + 260 }, ko(1.27, -.125, .10), au(kw - 17, .05, 1.49), au(kw - 17.5, .05)]);
    const rund = ([x, y], r, n = 40) => Array.from({ length: n }, (_, i) => [x + cos(i / n * TAU) * r, y + sin(i / n * TAU) * r]);
    this.staerke = { value: 1 };
    const schatten = kontakt([[U1, .20, .62], [U2, .20, .62], [rund(FASS, .74), .12, .8], [rund(KLEIN, .45), .10, .5], [rund(HEMM, .2), .08, .5], [rund(UNRUH, .40), .22, .42], [U3.slice(0, 40), .1, .5]]);
    await luft();

    /* Werkstoffe */
    const P = (o) => new THREE.MeshPhysicalMaterial(o),
      S = (o, art, opt) => schleife(P({ metalness: 1, anisotropy: .8, ...o }), art, opt);
    const M = this.M = {
      stahl: P({ color: 0xc9cfd3, metalness: 1, roughness: .10 }), kante: P({ color: 0xe6e8e9, metalness: 1, roughness: .13 }), gehaeuse: S({ color: 0xb4bbc0, roughness: .26, anisotropy: .7 }, 'mantel', { k: 9, korn: .45 }), glanz: P({ color: 0xc6ccd0, metalness: 1, roughness: .075 }),
      platine: S({ color: 0xb4b3ad, roughness: .34, anisotropy: .45 }, 'perl', { schatten, staerke: this.staerke, neig: .03 }), bruecke: S({ color: 0xd3d3cf, roughness: .30, anisotropy: .62 }, 'genf', { gravur }), boden: S({ color: 0x959ca1, roughness: .24 }, 'kreis', { gravur, k: 8, korn: .3 }),
      rad: S({ color: 0xe0b468, roughness: .25, anisotropy: .7 }, 'kreis', { k: 12 }), radkante: P({ color: 0xecc27a, metalness: 1, roughness: .16 }), fass: S({ color: 0xd8ab60, roughness: .26 }, 'kreis', { k: 7, korn: .4 }), gold: P({ color: 0xe9b95e, metalness: 1, roughness: .13 }), reif: P({ color: 0xeab37c, metalness: 1, roughness: .14 }), reifm: S({ color: 0xeab37c, roughness: .20, anisotropy: .6 }, 'kreis', { k: 16, korn: .35 }),
      rotor: S({ color: 0xced1d2, roughness: .27, anisotropy: .66 }, 'rund', {}), masse: S({ color: 0xdfa557, roughness: .24, anisotropy: .7 }, 'kreis', { k: 9, korn: .35, gravur: rotorG, tinte: '.075,.038,.016' }), wechsel: S({ color: 0xa3122c, roughness: .26, anisotropy: .6, clearcoat: .4, clearcoatRoughness: .15 }, 'kreis', { k: 16, korn: .3 }),
      sperr: S({ color: 0xc6cbce, roughness: .22 }, 'spirale', { r: .255 }), sperrk: S({ color: 0xc6cbce, roughness: .22 }, 'spirale', { r: .18 }), fein: S({ color: 0xb9c0c4, roughness: .22, anisotropy: .6 }, 'kreis', { k: 20 }),
      blau: P({ color: 0x264cae, metalness: 1, roughness: .20, clearcoat: .5, clearcoatRoughness: .08 }), feder: P({ color: 0x2a5be6, metalness: .45, roughness: .34, specularIntensity: .4, side: THREE.DoubleSide }), zugfeder: P({ color: 0x8f9aa3, metalness: 1, roughness: .24, side: THREE.DoubleSide }), schlitz: P({ color: 0x07090c, metalness: .6, roughness: .6 }),
      rubin: P({
        color: 0xc80a32,
        metalness: 0,
        roughness: .04,
        clearcoat: 1,
        clearcoatRoughness: .02,
        emissive: 0xc00828,
        emissiveIntensity: .55,
        specularIntensity: 1,
        ior: 1.77
      }),
      palette: P({
        color: 0xa8062a,
        metalness: 0,
        roughness: .14,
        clearcoat: .35,
        clearcoatRoughness: .1,
        specularIntensity: .5,
        emissive: 0xb00624,
        emissiveIntensity: .22
      }),
      blatt: S({ map: zifferblatt(), metalness: .62, roughness: .36, anisotropy: .85, clearcoat: .5, clearcoatRoughness: .06 }, 'sonne', { n: 4, korn: .3, neig: .03 }), sekblatt: S({ map: sekundenblatt(), metalness: .62, roughness: .34 }, 'kreis', { k: 5, korn: .7 }), dunkel: P({ color: 0x12181c, metalness: .9, roughness: .35 }),
      zeiger: P({ color: 0xf1f4f5, metalness: .92, roughness: .24 }), glut: P({ color: 0xff5a24, metalness: .2, roughness: .32, emissive: 0xff4a14, emissiveIntensity: .3 }), glas: P({ color: 0xffffff, metalness: 0, roughness: .02, transparent: true, opacity: .05, envMapIntensity: .8, depthWrite: false }),
      leder: P({
        color: 0x9a4f28,
        map: lederF,
        normalMap: leder,
        normalScale: new THREE.Vector2(.8, .8),
        roughness: .5,
        sheen: .35,
        sheenRoughness: .5,
        sheenColor: new THREE.Color(0xc98a5a)
      }), futter: P({ color: 0xc9a27a, normalMap: leder, normalScale: new THREE.Vector2(.4, .4), roughness: .8 }), naht: P({ color: 0xe9dcc4, roughness: .8 }),
    };
    // Rubin leuchtet am Rand auf, weil das Licht im Stein bleibt
    M.rubin.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=.22+1.5*pow(1.-abs(dot(normal,normalize(vViewPosition))),1.3);');
    };
    await luft();

    const W = this.uhr = new THREE.Group();
    this.scene.add(W);
    this.lagen = [];
    this.teile = 0;
    this.raeder = [];
    // Lage: Gruppe mit Explosionsweg entlang der Achse
    const lage = (z, weg, ord = 0) => {
      const g = new THREE.Group();
      g.position.z = z;
      W.add(g);
      this.lagen.push({ g, z, weg, ord });
      return g;
    };
    const teil = (g, geo, m, x = 0, y = 0, z = 0, n = 1) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = m !== M.glas;
      g.add(o);
      this.teile += n;
      return o;
    };
    const hinten = (geo) => geo.rotateY(Math.PI); // Drehteil nach hinten richten

    /* Gehäuse: Mantel gebürstet, Lünette und Anstösse poliert */
    const geh = lage(0, 0);
    teil(geh, kanten([[1.80, -.63], [2.00, -.63], [2.07, -.57], [2.10, -.48], [2.10, .13], [2.07, .20], [1.99, .24], [1.80, .24], [1.80, -.63]], 200), M.gehaeuse);
    {
      const s = pfad(umriss([[1.69, .19, 0], [1.93, .19, .2], [2.36, 0, .35], [2.62, -.42, .05], [2.52, -.50, .06], [2.12, -.45, .3], [1.69, -.50, 0]])),
        e = new THREE.ExtrudeGeometry(s, { depth: .20, bevelEnabled: true, bevelSize: .03, bevelThickness: .035, bevelSegments: 2, curveSegments: 8 });
      e.translate(0, 0, -.10);
      const a = toCreasedNormals(e, .45);
      a.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
      for (const sy of [1, -1]) {
        for (const x of [-.93, .93]) {
          const l = teil(geh, a, M.glanz, x, 0, 0);
          if (sy < 0) l.rotation.z = Math.PI;
        }
        const st = new THREE.CylinderGeometry(.035, .035, 1.7, 14);
        st.rotateZ(Math.PI / 2);
        teil(geh, st, M.stahl, 0, sy * 2.33, -.20);
      }
    }
    const kr = this.krone = new THREE.Group();
    kr.position.set(2.1, 0, -.16);
    geh.add(kr);
    {
      const g = rad(40, .27, .22, { kopf: .5, fuss: .8, zahn: .62, fase: .03 });
      g.rotateY(Math.PI / 2);
      teil(kr, g, M.stahl, .22);
      const k = dreh([[.235, 0], [.21, .025], [.10, .035], [0, .036]].reverse().reverse().map(([x, y]) => [x, y]), 40);
      k.rotateY(Math.PI / 2);
      teil(kr, k, M.glanz, .32, 0, 0, 0);
      const w = zyl(.12, .16, 24);
      w.rotateY(Math.PI / 2);
      teil(kr, w, M.stahl, .05, 0, 0, 0);
      const h = zyl(.045, 1.0, 16);
      h.rotateY(Math.PI / 2);
      teil(kr, h, M.stahl, -.45);
    }
    const lun = lage(.24, 1.15, 5);
    teil(lun, kanten([[1.80, 0], [2.03, 0], [2.035, .03], [1.96, .115], [1.87, .15], [1.81, .13], [1.765, .03], [1.80, 0]], 220), M.glanz);
    const glas = lage(.30, 1.75, 6);
    teil(glas, dreh([[1.775, -.04], [1.775, .04], [1.70, .085], [1.45, .125], [1.0, .16], [.5, .175], [0, .18]], 128), M.glas).renderOrder = 5;

    /* Lederband: gewölbt, mit Naht. Rutscht beim Zerlegen aus dem Bild. */
    this.band = [1, -1].map((sy) => {
      const g = new THREE.Group();
      geh.add(g);
      const N = 48,
        K = 14,
        L = 4.6,
        v = [],
        uv = [],
        ix = [],
        hoch = (y) => -.13 - .045 * y * y,
        br = (y) => .74 - .10 * smooth(0, 3, y),
        dick = (y) => .085 - .025 * smooth(.3, 1.6, y),
        lauf = Array.from({ length: K * 2 + 2 }, (_, k) => (k <= K ? [k / K * 2 - 1, 1] : [1 - (k - K - 1) / K * 2, -1]));
      for (let i = 0; i <= N; i++) {
        const y = i / N * L;
        for (const [q, o] of lauf) {
          const w = 1 - q ** 4 * .8;
          v.push(q * br(y) * (o > 0 ? 1 : .985), y, hoch(y) + (o > 0 ? dick(y) * w : -.045));
          uv.push(q * .5 * br(y), y * .5);
        }
      }
      const m = lauf.length;
      const oben = [], unten = [];
      for (let i = 0; i < N; i++) for (let k = 0; k < m; k++) {
        const a = i * m + k, b = i * m + (k + 1) % m;
        (k < K || k === m - 1 || k === K ? oben : unten).push(a, b, a + m, b, b + m, a + m);
      }
      const G2 = new THREE.BufferGeometry();
      G2.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      G2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      G2.setIndex([...oben, ...unten]);
      G2.addGroup(0, oben.length, 0);
      G2.addGroup(oben.length, unten.length, 1);
      G2.computeVertexNormals();
      teil(g, G2, [M.leder, M.futter]);
      const st = [],
        O = new THREE.Object3D(),
        punkt = (x, y, quer) => {
          const q = x / br(y);
          O.position.set(x, y, hoch(y) + dick(y) * (1 - q ** 4 * .8) + .004);
          O.rotation.set(quer ? 0 : -.09 * y, 0, quer ? Math.PI / 2 : 0);
          O.updateMatrix();
          st.push(O.matrix.clone());
        };
      for (let y = .16; y < L; y += .105) for (const s of [-1, 1]) punkt(s * (br(y) - .075), y);
      for (let x = -.6; x < .61; x += .105) punkt(x, .13, true);
      const I = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.0125, .052, 3, 6), M.naht, st.length);
      st.forEach((q, i) => I.setMatrixAt(i, q));
      I.receiveShadow = true;
      I.frustumCulled = false;
      g.add(I);
      g.position.set(0, sy * 2.26, -.04);
      if (sy < 0) g.rotation.z = Math.PI;
      g.userData.sy = sy;
      return g;
    });
    await luft();

    /* Zifferblatt: Sonnenschliff, vertiefte kleine Sekunde, facettierte Indizes */
    const bl = lage(.12, .62, 4);
    {
      const s = kreis(0, 0, 1.80, THREE.Shape);
      s.holes.push(kreis(0, SEK[1], .375));
      const g = new THREE.ShapeGeometry(s, 96), q = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) / 3.6 + .5, q.getY(i) / 3.6 + .5);
      teil(bl, g, M.blatt, 0, 0, .021);
    }
    teil(bl, new THREE.CircleGeometry(.375, 80), M.sekblatt, 0, SEK[1], -.004);
    teil(bl, kanten([[.392, .018], [.388, .027], [.372, .024], [.366, -.004]], 90), M.zeiger, 0, SEK[1], 0, 0);
    teil(bl, zyl(1.80, .02, 128), M.dunkel, 0, 0, -.016, 0);
    {
      const ind = (w, L) => dach([[-w, -L], [w, -L], [w, L], [-w, L]], [[0, -L + w * .8], [0, L - w * .8]], .07, .035),
        lang = ind(.036, .165),
        kurz = ind(.031, .13);
      for (let i = 0; i < 12; i++) {
        if (i === 6) continue;
        const a = i / 12 * TAU;
        for (const o of i ? [0] : [-.05, .05]) {
          const q = teil(bl, i % 3 ? kurz : lang, M.zeiger, sin(a) * 1.49 + cos(a) * o, cos(a) * 1.49 - sin(a) * o, .021);
          q.rotation.z = -a;
        }
      }
    }
    /* Zeiger: Dauphine mit Grat */
    const ze = lage(.18, .92, 5),
      dauphin = (L, b, tief) => dach([[0, -tief], [b, L * .13], [0, L], [-b, L * .13]], [[0, L * .13], [0, L * .13 + .001]], .034, .010),
      nabe = (g, r, z, m = M.zeiger) => teil(g, kanten([[r, -.02], [r, .022], [r * .8, .034], [0, .036]], 40), m, 0, 0, z, 0);
    this.hStd = new THREE.Group();
    teil(this.hStd, dauphin(.96, .088, .24), M.zeiger);
    nabe(this.hStd, .085, .02);
    this.hMin = new THREE.Group();
    this.hMin.position.z = .055;
    teil(this.hMin, dauphin(1.42, .070, .28), M.zeiger);
    nabe(this.hMin, .07, .02);
    nabe(this.hMin, .03, .05, M.stahl);
    this.hSek = new THREE.Group();
    this.hSek.position.set(...SEK, -.03);
    teil(this.hSek, dach([[-.011, -.10], [.011, -.10], [.004, .32], [-.004, .32]], [[0, -.09], [0, .31]], .016, .009), M.glut);
    nabe(this.hSek, .028, .01, M.glut);
    ze.add(this.hStd, this.hMin, this.hSek);

    /* Werkplatte mit Perlschliff und Steinen */
    const pl = lage(-.03, .24, 3);
    {
      const s = kreis(0, 0, 1.74, THREE.Shape);
      for (const [p, r] of [[KLEIN, .075], [SEK, .075], [HEMM, .065], [MITTE, .09], [UNRUH, .09], [ANKER, .05]]) s.holes.push(kreis(...p, r));
      teil(pl, platte(s, .14, .016, 100), [M.platine, M.kante]);
    }
    /* Stein in Goldfassung mit Ölsenkung und Zapfen; Blick von hinten */
    const stein = (g, [x, y], z, r, zapfen = true) => {
      teil(g, hinten(kanten([[r * 1.62, -.05], [r * 1.62, -.004], [r * 1.52, .004], [r * 1.22, .004], [r * 1.02, -.012], [r * 1.02, -.05]], 44)), M.gold, x, y, z, 0);
      teil(g, hinten(dreh([[r * 1.02, -.03], [r * .98, -.006], [r * .82, .004], [r * .62, .002], [r * .40, -.012], [r * .22, -.03]], 40)), M.rubin, x, y, z);
      if (zapfen) teil(g, hinten(dreh([[r * .22, -.05], [r * .2, -.018], [r * .1, -.008], [0, -.006]], 16)), M.glanz, x, y, z, 0);
    };
    for (const [p, r] of [[MITTE, .054], [KLEIN, .046], [SEK, .046], [HEMM, .04], [ANKER, .03], [UNRUH, .054]]) stein(pl, p, -.066, r, false);
    teil(pl, zyl(.075, .014, 40), M.gold, ...UNRUH, .044, 0);
    teil(pl, dreh([[.052, 0], [.050, .010], [.03, .016], [0, .018]], 36), M.rubin, ...UNRUH, .050);

    /* Räder: Welle, Rad, Trieb. dreh = Umdrehungen pro Sekunde, von vorn gegen den Uhrzeiger positiv */
    const welle = (g, [x, y], z, w) => {
      const q = new THREE.Group();
      q.position.set(x, y, z);
      g.add(q);
      this.raeder.push({ q, w });
      return q;
    },
      sch = { schenkel: 5, nabe: .22, kranz: .90, breit: .085 };
    const trieb = (q, z, rp, h, dz, o) => {
      teil(q, rad(z, rp, h, { kopf: .85, fuss: 1.4, zahn: .38, fase: .005 }), M.stahl, 0, 0, dz).rotation.z = o;
    };
    const rw = lage(0, -.62, 2), rw2 = lage(0, -1.05, 2), bolz = (q, L, dz = 0) => teil(q, zyl(.02, L, 14), M.stahl, 0, 0, dz, 0);
    const fh = welle(rw, FASS, -.15, 1 / 28800);
    {
      const s = pfad(rund(MITTE, .655, 90));
      teil(fh, rad(96, R_FASS, .06, { fase: .008 }), [M.fass, M.radkante]);
      teil(fh, hinten(kanten([[.665, 0], [.665, .135], [.652, .148], [.628, .148], [.618, .138], [.618, .0]], 110)), M.fass, 0, 0, 0, 0);
      teil(fh, hinten(kanten([[.13, 0], [.13, .15], [.115, .16], [0, .16]], 40)), M.fein);
    }
    {
      const n = mobile ? 420 : 760, v = [], ix = [];
      for (let i = 0; i <= n; i++) {
        const a = i / n * TAU * 9.5, r = lerp(.14, .60, (i / n) ** .8), x = cos(a) * r, y = sin(a) * r;
        v.push(x, y, 0, x, y, -.12);
        if (i < n) {
          const k = i * 2;
          ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      const F = new THREE.BufferGeometry();
      F.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      F.setIndex(ix);
      F.computeVertexNormals();
      teil(fh, F, M.zugfeder, 0, 0, -.02).castShadow = false;
    }
    const mr = welle(rw2, MITTE, -.24, -1 / 3600);
    trieb(mr, 12, R_FASS / 8, .09, .09, eingriff(FASS, 96, 0, MITTE, 12));
    teil(mr, rad(80, R_MIN, .036, sch), [M.rad, M.radkante]);
    bolz(mr, .36);
    const kl = welle(rw, KLEIN, -.16, 1 / 450);
    teil(kl, rad(75, R_KLEIN, .034, sch), [M.rad, M.radkante]);
    trieb(kl, 10, R_MIN / 8, .09, -.07, eingriff(MITTE, 80, 0, KLEIN, 10));
    bolz(kl, .34, -.05);
    const se = welle(rw2, SEK, -.30, -1 / 60);
    teil(se, rad(72, R_SEK, .032, sch), [M.rad, M.radkante]);
    trieb(se, 10, R_KLEIN / 7.5, .09, .13, eingriff(KLEIN, 75, 0, SEK, 10));
    bolz(se, .36, .06);
    const tip = 143.1301 - 31.5, st20 = TAU / 20, hr = this.ankerrad = welle(rw, HEMM, -.20, 0);
    {
      const g = rad(20, R_HEMM * .90, .026, { schenkel: 4, nabe: .24, kranz: .86, breit: .10, kopf: 1.1, fuss: 1.6, fase: .004, spitz: true });
      teil(hr, g, [M.fein, M.stahl]).rotation.z = tip * G - .6 * st20;
    }
    trieb(hr, 8, R_SEK / 9, .10, -.10, eingriff(SEK, 72, 0, HEMM, 8));
    bolz(hr, .30, -.04);
    await luft();
    /* Anker mit zwei Steinen, darüber seine kleine Brücke */
    const ak = this.anker = new THREE.Group();
    ak.position.set(...ANKER, -.20);
    rw.add(ak);
    {
      const s = pfad(umriss([[-.150, -.075, .01], [-.118, -.105, .01], [-.05, -.034, .04], [.05, -.034, .04], [.118, -.105, .01], [.150, -.075, .01], [.055, .040, .05], [.017, .06, .03], [.012, .19, .01], [.036, .245, .008], [.020, .25, .004], [0, .222, .01], [-.020, .25, .004], [-.036, .245, .008], [-.012, .19, .01], [-.017, .06, .03], [-.055, .040, .05]]));
      teil(ak, platte(s, .026, .005), M.glanz);
      for (const x of [-1, 1]) teil(ak, new THREE.BoxGeometry(.030, .062, .030), M.palette, x * .125, -.078, -.002).rotation.z = x * .72;
      teil(ak, zyl(.013, .16, 12), M.stahl, 0, 0, 0, 0);
    }
    const aw = atan2(.8, .6);
    this.ankerbruecke = (schr) => {
      const q = new THREE.Group();
      q.position.set(...ANKER, 0);
      q.rotation.z = aw;
      rw.add(q);
      const s = pfad(umriss([{ m: [.215, 0], r: .058, a: -120, b: 120 }, [.12, .036, .05], { m: MITTE, r: .064, a: 50, b: 130 }, [-.12, .036, .05], { m: [-.215, 0], r: .058, a: 60, b: 300 }, [-.12, -.036, .05], { m: MITTE, r: .064, a: 230, b: 310 }, [.12, -.036, .05]]));
      s.holes.push(kreis(0, 0, .046));
      teil(q, platte(s, .036, .008, 30), [M.fein, M.kante], 0, 0, -.265);
      stein(q, MITTE, -.275, .026);
      for (const x of [-.215, .215]) {
        teil(q, zyl(.045, .15, 24), M.stahl, x, 0, -.175, 0);
        schr(q, [x, 0], -.276, .034, M.blau, x * 9);
      }
    };
    /* Unruh: Reif mit zwei Schenkeln und Regulierschrauben, gebläute Spirale */
    const UZ = -.345, ug = lage(0, -1.62, 1), un = this.unruh = new THREE.Group();
    un.position.set(...UNRUH, UZ);
    ug.add(un);
    {
      const s = kreis(0, 0, .385, THREE.Shape);
      for (const f of fenster(2, .342, .062, .05)) s.holes.push(f);
      teil(un, platte(s, .056, .010, 64), [M.reifm, M.reif]);
      const kopf = mergeGeometries([zyl(.011, .030, 10), zyl(.0245, .026, 18).translate(0, 0, .022)]);
      kopf.rotateY(Math.PI / 2);
      const ritz = new THREE.BoxGeometry(.006, .050, .007);
      for (let k = 0; k < 16; k++) {
        const a = (k + .5) / 16 * TAU;
        if (Math.abs(sin(a * 2 + .4)) < .12) continue;
        const q = teil(un, kopf, k % 4 === 1 ? M.stahl : M.reif, cos(a) * .394, sin(a) * .394);
        q.rotation.z = a;
        const n = teil(un, ritz, M.schlitz, cos(a) * .4275, sin(a) * .4275, 0, 0);
        n.rotation.z = a;
        n.rotateX(k * 1.7);
      }
      teil(un, kanten([[.055, -.05], [.055, .05], [.045, .058], [0, .058]], 32), M.glanz);
      teil(un, zyl(.092, .018, 40), M.stahl, 0, 0, .085);
      const hs = new THREE.BoxGeometry(.018, .018, .05);
      teil(un, hs, M.rubin, cos(-36.87 * G) * .07, sin(-36.87 * G) * .07, .115);
      teil(un, zyl(.012, .34, 12), M.glanz, 0, 0, -.01, 0);
    }
    {
      const n = this.spN = mobile ? 320 : 560, v = new Float32Array((n + 1) * 6), ix = [];
      for (let i = 0; i < n; i++) {
        const k = i * 2;
        ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
      const F = this.spirale = new THREE.BufferGeometry();
      F.setAttribute('position', new THREE.BufferAttribute(v, 3).setUsage(THREE.DynamicDrawUsage));
      F.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(v.length), 3).setUsage(THREE.DynamicDrawUsage));
      F.setIndex(ix);
      const s = teil(ug, F, M.feder, ...UNRUH, UZ - .075);
      s.frustumCulled = false;
      s.castShadow = false;
    }

    /* Brücken: Genfer Streifen, breite polierte Kanten, Senkungen für Steine und Schrauben */
    const kopfe = new Map(),
      schr = (g, [x, y], z, r = .062, m = M.blau, w = x * 7 + y * 5) => {
        if (!kopfe.has(r)) kopfe.set(r, [hinten(schraubenkopf(r)), hinten(new THREE.CircleGeometry(r * .92, 28))]);
        const [a, b] = kopfe.get(r);
        const q = teil(g, a, m, x, y, z);
        q.rotation.z = w;
        const n = teil(g, b, M.schlitz, x, y, z - r * .2, 0);
        n.castShadow = false;
      };
    this.ankerbruecke(schr);
    const BZ = -.39,
      bruecke = (g, pts, loecher, z = BZ, dick = .09, fase = .022) => {
        const s = pfad(pts);
        for (const [p, r] of loecher) s.holes.push(kreis(...p, r));
        return teil(g, platte(s, dick, fase, 40), [M.bruecke, M.kante], 0, 0, z);
      },
      OB = BZ - .045,
      stift = (g, p) => teil(g, hinten(kanten([[.026, 0], [.026, .006], [.018, .012], [0, .013]], 24)), M.gold, ...p, OB);
    const br = lage(0, -1.42, 1), s2 = [[1.36, .52], [1.10, -1.02], [.14, -1.47]];
    bruecke(br, U2, [[MITTE, .094], [KLEIN, .081], [SEK, .081], [HEMM, .070], ...s2.map((p) => [p, .070])]);
    for (const [p, r] of [[MITTE, .054], [KLEIN, .046], [SEK, .046], [HEMM, .039]]) stein(br, p, OB + .010, r);
    s2.forEach((p) => schr(br, p, OB + .024));
    [[1.50, .22], [1.30, -.80], [-.22, -1.52]].forEach((p) => stift(br, p));
    const br1 = lage(0, -2.05, 0), s1 = [[-1.42, .40], [-.42, 1.47], [.62, 1.20]];
    bruecke(br1, U1, [...s1.map((p) => [p, .070])]);
    s1.forEach((p) => schr(br1, p, OB + .024));
    [[-1.50, .13], [-.66, 1.42], [.80, 1.23]].forEach((p) => stift(br1, p));
    /* Aufzug: Sperrrad und Kronrad mit doppeltem Sonnenschliff, Sperrklinke mit Feder */
    const az = lage(0, -2.45, 0), AZ = OB - .024;
    this.sperr = new THREE.Group();
    this.sperr.position.set(...FASS, AZ);
    az.add(this.sperr);
    teil(this.sperr, rad(54, .42, .04, { fase: .007, kopf: .85, fuss: 1.1, zahn: .5 }), [M.sperr, M.kante]);
    teil(this.sperr, hinten(kanten([[.115, 0], [.115, .026], [.10, .036], [0, .036]], 40)), M.fein);
    schr(this.sperr, MITTE, -.030, .078, M.blau, .6);
    this.kron = new THREE.Group();
    this.kron.position.set(...KRON, AZ);
    az.add(this.kron);
    this.kronO = eingriff(FASS, 54, 0, KRON, 38);
    teil(this.kron, rad(38, .42 * 38 / 54, .04, { fase: .007, kopf: .85, fuss: 1.1, zahn: .5 }), [M.sperrk, M.kante]);
    teil(this.kron, hinten(kanten([[.10, 0], [.10, .026], [.088, .036], [0, .036]], 40)), M.fein);
    schr(this.kron, MITTE, -.030, .066, M.blau, 1.9);
    {
      const p = ZU(FASS, .60, 152), kl2 = this.klinke = new THREE.Group();
      kl2.position.set(...p, AZ);
      az.add(kl2);
      teil(kl2, platte(pfad(umriss([[-.075, .05, .05], [-.06, -.07, .05], [.05, -.08, .05], [.19, -.115, .01], [.165, -.055, .02], [.06, .06, .05]])), .036, .007), [M.fein, M.kante]).rotation.z = -.35;
      schr(kl2, MITTE, -.022, .044, M.blau, .4);
      teil(az, draht([[p[0] - .02, p[1] + .30], [p[0] + .10, p[1] + .34], [p[0] + .15, p[1] + .24], [p[0] + .09, p[1] + .13], [p[0] + .02, p[1] + .07]], .011, 1), M.stahl, 0, 0, AZ);
      schr(az, [p[0] - .03, p[1] + .30], OB - .005, .036, M.blau, 1.1);
    }
    /* Unruhkloben mit Rücker, Schwanenhals und Stosssicherung */
    const KZ = -.505, KO = KZ - .04, fuss = ko(1.565, .13).slice(0, 2), s3 = [fuss];
    {
      const s = pfad(U3);
      s.holes.push(kreis(...fuss, .070), kreis(...UNRUH, .088));
      teil(ug, platte(s, .08, .020, 40), [M.bruecke, M.kante], 0, 0, KZ);
      const f = pfad(umriss([{ m: MITTE, r: AR - .012, a: kw - 15, b: kw + 15 }, au(kw + 15, .05, 1.53), au(kw - 15, .05, 1.53)]));
      teil(ug, platte(f, .36, .01, 24), M.fein, 0, 0, KZ + .21, 0);
    }
    s3.forEach((p) => schr(ug, p, KO + .024));
    for (const q of [-.30, .33]) teil(ug, hinten(kanten([[.024, 0], [.024, .006], [.016, .012], [0, .013]], 24)), M.gold, ...ko(1.575, q).slice(0, 2), KO);
    {
      const [x, y] = UNRUH;
      teil(ug, hinten(kanten([[.088, -.05], [.088, .006], [.078, .014], [.060, .014], [.050, .002], [.050, -.05]], 48)), M.gold, x, y, KO);
      teil(ug, hinten(dreh([[.050, -.02], [.049, -.002], [.040, .006], [.02, .0085], [0, .009]], 40)), M.rubin, x, y, KO);
      teil(ug, zyl(.03, .02, 24), M.rubin, x, y, KZ + .03); // Deckstein und Lochstein
      const ly = [];
      for (let i = 0; i <= 20; i++) {
        const a = lerp(-58, 238, i / 20) * G;
        ly.push([cos(a) * .066, sin(a) * .066]);
      }
      ly.unshift([.017, .012], [.014, -.012], [.017, -.034], [.026, -.050]);
      ly.push([-.026, -.050], [-.017, -.034], [-.014, -.012], [-.017, .012]);
      const l = teil(ug, draht(ly, .0052, 1, 90), M.gold, x, y, KO - .015);
      l.rotation.z = kw * G + 1.2; // Leierfeder
      const rk = new THREE.Group();
      rk.position.set(x, y, KO - .010);
      rk.rotation.z = kw * G + .10;
      ug.add(rk);
      const s = pfad(umriss([{ m: MITTE, r: .122, a: 14, b: 166 }, [-.19, .020, .02], [-.255, .018, .006], [-.255, -.018, .006], [-.19, -.020, .02], { m: MITTE, r: .122, a: 194, b: 346 }, [.20, -.017, .03], [.385, -.006, .004], [.385, .006, .004], [.20, .017, .03]]));
      s.holes.push(kreis(0, 0, .096));
      teil(rk, platte(s, .020, .005, 40), M.glanz);
      for (const d of [-.008, .008]) teil(rk, zyl(.004, .11, 8), M.gold, -.246, d, .06, 0);
      const h = (l0, q) => [...ko(l0, q).slice(0, 2), KO - .012];
      teil(ug, draht([h(1.60, -.12), h(1.60, -.21), h(1.52, -.26), h(1.40, -.235), h(1.34, -.15), h(1.343, -.05), h(1.372, .012), h(1.388, .030)], .0135, 1, 70).translate(0, 0, 0), M.glanz);
      schr(ug, h(1.595, -.10).slice(0, 2), KO - .002, .040, M.blau, .8);
      const sr = new THREE.CylinderGeometry(.017, .017, .10, 16);
      const q = teil(ug, sr, M.stahl, ...h(1.40, .105));
      q.rotation.z = kw * G;
      const kp = teil(ug, new THREE.CylinderGeometry(.027, .027, .02, 20), M.blau, ...h(1.40, .155), 0);
      kp.rotation.z = kw * G;
      teil(ug, new THREE.BoxGeometry(.05, .04, .035), M.fein, ...h(1.40, .095)).rotation.z = kw * G;
      const sp = ZU(UNRUH, .262, kw - 180 + 52);
      teil(ug, zyl(.018, .11, 14), M.stahl, ...sp, UZ - .10);
      teil(ug, platte(pfad(umriss([[-.02, -.022, .015], [.20, -.016, .01], [.20, .016, .01], [-.02, .022, .015]])), .018, .004), M.glanz, ...sp, KO + .055).rotation.z = atan2(UNRUH[1] - sp[1], UNRUH[0] - sp[0]);
    }
    await luft();

    /* Automatik: Wechselräder (oben rot eloxiert, unten Stahl) und Rotor aus Stahl mit goldener Schwungmasse auf Kugellager */
    const au2 = lage(0, -2.70, 0), WZ = AZ - .062;
    this.wechsel = [WE1, WE2].map((p, i) => {
      const o = new THREE.Group(), u = new THREE.Group();
      for (const [q, z] of [[u, WZ + .012], [o, WZ - .018]]) {
        q.position.set(...p, z);
        au2.add(q);
      }
      teil(u, rad(44, R_UNTEN, .022, { schenkel: 5, nabe: .34, kranz: .90, breit: .10, fase: .004 }), [M.fein, M.stahl]);
      teil(o, rad(40, R_WECH, .022, { schenkel: 7, nabe: .42, kranz: .84, breit: .13, fase: .005 }), [M.wechsel, M.wechsel]);
      if (!i) teil(u, rad(8, .42 * 8 / 54, .05, { kopf: .85, fuss: 1.2, zahn: .42, fase: .005 }), M.stahl, 0, 0, .030);
      teil(au2, zyl(.030, .13, 18), M.stahl, ...p, WZ + .03, 0);
      stein(au2, p, WZ - .032, .032);
      stein(au2, p, WZ + .05, .032, false);
      return { o, u, o0: eingriff(MITTE, 25, 0, p, 40), u0: i ? eingriff(WE1, 44, 0, WE2, 44) : 0 };
    });
    const RZ = -.632, ro = lage(0, -3.05, 0), rt = this.rotor = new THREE.Group();
    rt.position.z = RZ;
    ro.add(rt);
    this.rw = -.4;
    this.rv = 0;
    this.auf2 = 0;
    {
      const st = (r, w) => [cos(w * G) * r, sin(w * G) * r],
        s = pfad(umriss([{ m: MITTE, r: 1.30, a: -175, b: -5 }, [...st(1.13, -4), .05], [...st(.34, 14), .10], { m: MITTE, r: .27, a: 32, b: 148 }, [...st(.34, 166), .10], [...st(1.13, -176), .05]]));
      s.holes.push(kreis(0, 0, .158));
      for (const [a, b] of [[-166, -128], [-119, -94], [-86, -61], [-52, -14]]) s.holes.push(pfad(umriss([[...st(1.17, a), .06], { m: MITTE, r: 1.17, a: a + 6, b: b - 6 }, [...st(1.17, b), .06], [...st(.42, b - (b - a) * .14), .04], [...st(.42, a + (b - a) * .14), .04]]), THREE.Path));
      teil(rt, platte(s, .036, .010, 80), [M.rotor, M.kante]);
      const g = pfad(umriss([{ m: MITTE, r: 1.585, a: -176.5, b: -3.5 }, [...st(1.585, -2.2), .03], [...st(1.255, -2.8), .03], { m: MITTE, r: 1.255, a: -5, b: -175 }, [...st(1.255, -177.2), .03], [...st(1.585, -177.8), .03]]));
      teil(rt, platte(g, .085, .016, 110), [M.masse, M.gold], 0, 0, -.012);
      for (const w of [-172, -123.5, -90, -56.5, -8]) {
        const [x, y] = st(1.255 - .055, w);
        schr(rt, [x, y], -.014, .030, M.blau, w);
      } // Schwungmasse verschraubt
      teil(rt, rad(25, R_ROT, .034, { kopf: .85, fuss: 1.2, zahn: .44, fase: .005 }), M.stahl, 0, 0, WZ - .018 - RZ);
      teil(rt, hinten(kanten([[.185, -.02], [.185, .022], [.176, .032], [.142, .032], [.132, .020], [.132, -.02]], 72)), M.fein, 0, 0, 0);
    } // Aussenring des Kugellagers
    {
      const kf = this.kaefig = new THREE.Group();
      kf.position.z = RZ - .012;
      ro.add(kf);
      teil(kf, zyl(.132, .006, 48), M.schlitz, 0, 0, .012, 0);
      const k = new THREE.SphereGeometry(.0205, 20, 14);
      for (let i = 0; i < 9; i++) teil(kf, k, M.glanz, cos(i / 9 * TAU) * .108, sin(i / 9 * TAU) * .108, 0);
      teil(ro, hinten(kanten([[.085, -.03], [.085, .024], [.076, .034], [.0, .034]], 60)), M.fein, 0, 0, RZ);
      teil(ro, zyl(.05, .17, 24), M.stahl, 0, 0, RZ + .10, 0);
      schr(ro, MITTE, RZ - .024, .052, M.blau, .9);
    }
    await luft();

    /* Boden: Ring mit Gravur und Saphirglas */
    const bo = lage(-.63, -3.55, 0);
    teil(bo, hinten(kanten([[2.00, 0], [2.00, .035], [1.95, .085], [1.66, .115], [1.63, .105], [1.62, .0]], 200)), M.boden);
    teil(bo, hinten(dreh([[1.625, .02], [1.62, .09], [1.2, .112], [.6, .124], [0, .128]], 100)), M.glas).renderOrder = 6;
    for (let i = 0; i < 4; i++) {
      const a = (i + .5) / 4 * TAU;
      schr(bo, [cos(a) * 1.80, sin(a) * 1.80], -.088, .046, M.stahl);
    }
    /* Zeigerwerk vorn auf der Platte */
    {
      const g = lage(.055, .42, 4), v = welle(g, MITTE, 0, -1 / 3600), z = .34, wx = [z * .62, z * .785];
      const d = hypot(...wx), r1 = d * 12 / 48, r2 = d * 36 / 48;
      teil(v, rad(12, r1, .05, { kopf: .85, zahn: .4, fase: .005 }), M.stahl);
      const w = welle(g, wx, 0, 1 / 10800);
      teil(w, rad(36, r2, .022, { schenkel: 3, nabe: .3, breit: .14, kranz: .85 }), [M.rad, M.radkante]).rotation.z = eingriff(MITTE, 12, 0, wx, 36);
      const h = welle(g, MITTE, .03, -1 / 43200);
      teil(h, rad(40, .30, .02), [M.rad, M.radkante]);
      teil(h, zyl(.06, .06, 28), M.rad, 0, 0, .02, 0);
    }

    this.el.querySelectorAll('[data-teile]').forEach((e) => (e.textContent = this.teile));
    this.dof = { focus: 12, ap: 0, max: 15 };
    this.rollen(0);
    this.v = new THREE.Vector3();
    this.takt = 0;
  }
  /* Spirale: die Windungen atmen mit der Unruh, das äussere Ende bleibt fest */
  spule(phi) {
    const n = this.spN,
      v = this.spirale.attributes.position.array,
      m = this.spirale.attributes.normal.array,
      e = this.spEnde;
    for (let i = 0; i <= n; i++) {
      const f = i / n,
        a = e - (1 - f) * TAU * 11 + phi * (1 - f),
        r = (.046 + .214 * f) * (1 - phi * .02 * sin(f * 3.14)),
        c = cos(a),
        s = sin(a),
        k = i * 6;
      v[k] = v[k + 3] = c * r;
      v[k + 1] = v[k + 4] = s * r;
      v[k + 2] = -.017;
      v[k + 5] = .017;
      m[k] = m[k + 3] = c;
      m[k + 1] = m[k + 4] = s;
    }
    this.spirale.attributes.position.needsUpdate = this.spirale.attributes.normal.needsUpdate = true;
  }
  /* Rotor in Lage w: Kugelkäfig läuft halb so schnell mit, die oberen Wechselräder folgen in beide Richtungen, die unteren drehen dank Freilauf immer gleich herum und spannen die Feder */
  rollen(d) {
    this.rw += d;
    this.auf2 += Math.abs(d) * 25 / 40;
    this.rotor.rotation.z = this.rw;
    this.kaefig.rotation.z = this.rw * .45;
    const [a, b] = this.wechsel, u = this.auf2;
    a.o.rotation.z = a.o0 - this.rw * 25 / 40;
    b.o.rotation.z = b.o0 - this.rw * 25 / 40;
    a.u.rotation.z = u;
    b.u.rotation.z = b.u0 - u;
    this.sperr.rotation.z = -u * 8 / 54;
    this.kron.rotation.z = this.kronO + u * 8 / 38;
    this.klinke.rotation.z = -.05 * Math.abs(sin(u * 4));
  }
  get spEnde() { return this._e ??= atan2(UNRUH[1], UNRUH[0]) - Math.PI + 52 * G; }
  update({ p, dt, t, pointer, stage, vis }) {
    const now = new Date(),
      sek = now.getSeconds() + now.getMilliseconds() / 1000,
      tag = now.getHours() * 3600 + now.getMinutes() * 60 + sek;
    // 3 Hz: Alle Räder rücken in Sechstelsekunden vor, dazwischen hält der Anker sie fest
    const halb = Math.floor(tag * 6), u = tag * 6 - halb, ruck = smooth(0, .24, u), sp = (halb + ruck) / 6;
    this.hStd.rotation.z = -tag / 43200 * TAU;
    this.hMin.rotation.z = -tag / 3600 * TAU;
    this.hSek.rotation.z = -sp / 60 * TAU;
    for (const r of this.raeder) if (r.w) r.q.rotation.z = (sp * r.w * TAU) % TAU;
    this.ankerrad.rotation.z = (halb % 40 + ruck) / 40 * TAU;
    const sw = sin(tag * 3 * TAU);
    this.unruh.rotation.z = sw * 4.4;
    this.spule(sw * 4.4);
    const seite = halb % 2 ? 1 : -1;
    this.anker.rotation.z = 53.1301 * G + lerp(-seite, seite, smooth(0, .14, u)) * .095;
    if (halb !== this.takt) {
      this.takt = halb;
      if (p > .02 && vis > .5) stage.ton?.klick(halb % 2 ? 3900 : 3300, smooth(.5, .72, p) * .16 + .05, 9);
    }
    // Zerlegen, dann im Drehen wieder zusammensetzen: Die Nahaufnahme zeigt das laufende Werk
    const auf = smooth(.21, .42, p) * (1 - smooth(.555, .69, p));
    for (const l of this.lagen) l.g.position.z = l.z + l.weg * smooth(l.ord * .04, .72 + l.ord * .045, auf) * 1.02;
    this.krone.position.x = 2.1 + auf * .55;
    this.staerke.value = 1 - smooth(0, .25, auf);
    const weg = smooth(0, .55, auf) * 5.5;
    for (const b of this.band) {
      b.position.y = b.userData.sy * (2.26 + weg);
      b.visible = weg < 5.4;
    }
    // Rotor: In der Nahaufnahme gibt er die Unruh frei, danach läuft er rundum. Jede Bewegung von Maus, Finger oder Seite gibt ihm Schwung, sein Gewicht zieht ihn nach unten.
    {
      const park = smooth(.60, .67, p) * (1 - smooth(.83, .89, p)),
        frei = smooth(.83, .90, p),
        dx = pointer.x - (this.px ?? pointer.x),
        dp = p - (this.pp ?? p);
      this.px = pointer.x;
      this.pp = p;
      const n = 3, h = Math.min(dt, .05) / n, dreh = this.dreh ??= 1;
      if (reduce) this.rollen(118 * G + (1 - park) * (p - .76) * 14 - this.rw);
      else {
        this.rv += (dx * 5 + dp * 26) * (1 - park * .8);
        if (Math.abs(this.rv) > 1.2 && park < .5) this.dreh = Math.sign(this.rv);
        let weg2 = 0;
        for (let i = 0; i < n; i++) {
          const hang = this.rw + weg2 - Math.PI / 2, soll = 118 * G;
          this.rv += h * (park * (-16 * sin((this.rw + weg2 - soll)) - 5 * this.rv) + (1 - park) * ((dreh * lerp(1.1, 2.7, frei) - this.rv) * 1.1 - 2.6 * frei * cos(hang)));
          this.rv = clamp(this.rv, -11, 11);
          weg2 += this.rv * h;
        }
        this.rollen(weg2);
      }
    }
    // Licht wandert mit nach hinten
    const h = smooth(.40, .60, p), nah = smooth(.60, .70, p) * (1 - smooth(.85, .95, p));
    this.key.position.set(lerp(-5, 5.5, h), lerp(7, 6.5, h), lerp(9, -8.5, h));
    this.key.angle = lerp(.40, .25, h);
    this.key.intensity = lerp(350, 190, h);
    this.rim.position.z = lerp(-6, 5, h);
    // Kamerafahrt: Front, Seite, von hinten hinein in die Unruh, zurück
    const [ux, uy] = UNRUH,
      K = [[0, .10, .14, 14.2, .1, 0, 0], [.17, .34, .20, 13.2, .1, 0, .1], [.36, .84, .26, 16.9, 0, 0, -.75], [.55, 2.25, .22, 16.2, 0, 0, -1.0], [.70, 2.74, .10, 4.9, ux + .30, uy + .10, -.42], [.85, 3.02, -.06, 4.1, ux + .22, uy + .16, -.42], [.95, 2.98, .12, 11.4, 0, 0, -.3], [1.01, 3.04, .10, 11, 0, 0, -.3]];
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i],
      b = K[i + 1],
      k = smooth(a[0], b[0], p),
      q = (j) => lerp(a[j], b[j], k),
      az = q(1) + pointer.x * .16 + sin(t * .22) * .035,
      el = q(2) - pointer.y * .10,
      d = q(3) * (this.breit ? 1 : 1.5);
    this.v.set(q(4), q(5), q(6));
    this.camera.position.set(this.v.x + sin(az) * cos(el) * d, this.v.y + sin(el) * d, this.v.z + cos(az) * cos(el) * d);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.v);
    this.dof.focus = d - nah * .05;
    this.dof.ap = lerp(9, 60, nah);
    this.dof.max = lerp(8, 16, nah);
  }
}
