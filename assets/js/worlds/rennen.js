/* Fahren lernen: sechzig Rennwagen mit sieben Fühlern und kleinem neuronalem Netz. Training live im Worker, die Rennen mit derselben Physik auf der Seite. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { strecke, Feld, Zucht, FUEHLER, WEIT, HALB, DT, GENE } from '../core/rennwagen.js';
import { zahl } from '../core/sprache.js';
import { smooth, lerp, clamp, mobile, damp, reduce, rng, luft } from '../core/util.js';

const N = mobile ? 30 : 60,
  NAH = mobile ? 2 : 4,
  SPUR = mobile ? 20 : 30,
  FUNKEN = mobile ? 220 : 600,
  MAST = 90,
  PLAN = [[1, 1, 2, 3], [5, 8, 11, 14]];
const RAUSCH = /* glsl */`float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }`;
/* Licht der Masten, abwechselnd links und rechts der Strecke; ab = Abstand zweier Masten */
const MASTEN = /* glsl */`uniform float ab; float mast(float u, float lat){ float i=floor(u/ab+.5), s=mod(i,2.)<.5?1.:-1., d=u-i*ab; return exp(-d*d/900.)*(.30+.70*exp(-pow(lat-s*5.,2.)/55.)); }`;
/* Tempo als Farbe: blau langsam, orange schnell, weiss übertrieben */
const TEMPO = /* glsl */`vec3 tempo(float v){ return mix(mix(mix(vec3(.03,.16,1.),vec3(.10,.42,1.),smoothstep(.1,.40,v)),vec3(1.,.24,.04),smoothstep(.40,.50,v)),vec3(1.,.80,.50),smoothstep(.66,.98,v)); }`;
const FERN = /* glsl */`vec3 dunst(vec3 d){ return vec3(.0085,.0125,.021)+vec3(.030,.011,.004)*pow(.5+.5*dot(normalize(d.xz+1e-5),vec2(.62,-.78)),3.); } vec3 fernlicht(vec3 d){ float y=max(d.y,0.); return mix(vec3(.012,.018,.034),vec3(.030,.046,.082),exp(-y*4.))+vec3(.30,.095,.030)*exp(-y*12.)*(.18+.82*smoothstep(-.1,1.,dot(normalize(d.xz+1e-5),vec2(.62,-.78)))); }`;

/* Karosserie: eine Höhenlinie über dem Grundriss, dazu Heckflügel, Finne, Räder und Lampen.
   Lampe 1 Scheinwerfer, 2 Rücklicht, 3 glühende Bremsscheibe. rad = Nabe, lenkbar, dreht sich */
function karosse(nx, nz, fein) {
  const P = [], C = [], L = [], I = [], Q = [], rad0 = [0, 0, 0, 0];
  let rad = rad0;
  const punkt = (x, y, z, c, l = 0) => {
    P.push(x, y, z);
    C.push(c, c, c);
    L.push(l);
    Q.push(...rad);
    return P.length / 3 - 1;
  },
    linie = (T, x) => {
      let i = 0;
      while (i < T.length - 2 && x > T[i + 1][0]) i++;
      return lerp(T[i][1], T[i + 1][1], smooth(T[i][0], T[i + 1][0], x));
    },
    g = (x, m, b, e = 2) => Math.exp(-(Math.abs((x - m) / b) ** e));
  const DACH = [[-2.4, .58], [-1.5, .64], [-.4, .60], [.8, .50], [1.5, .42], [2.05, .33], [2.4, .22]],
    breite = (x) => .97 * Math.max(.02, 1 - (Math.abs(x + .05) / 2.46) ** 9) ** .5;
  /* Höhe der Haut über der Strasse: Rumpf, vier Radhäuser, tiefe Luftkanäle neben der Nase, Kanzel mit langem Auslauf */
  const oben = (x, z) => {
    const a = Math.abs(z),
      k = .50 * (x > -.06 ? g(x, -.06, .84, 3) : g(x, -.06, 1.5, 2.6)) * g(a, 0, lerp(.24, .43, smooth(-1.7, -.2, x)), 3);
    return [linie(DACH, x) + (.29 * g(x, 1.40, .50) + .24 * g(x, -1.42, .62)) * g(a, .74, .20) - .17 * g(a, .45, .14) * smooth(-.1, .7, x) - .05 * g(a, .52, .12) * smooth(-.5, -1.3, x) + k, k];
  },
    reihe = [];
  for (let i = 0; i <= nx; i++) {
    const x = -2.4 + 4.8 * i / nx, W = breite(x);
    reihe.push([]);
    for (let j = 0; j <= nz; j++) {
      const t = j / nz * 2 - 1,
        z = W * Math.sin(t * Math.PI / 2 * .98),
        [y, k] = oben(x, z),
        rand = 1 - Math.abs(t) ** 7 * .42;
      reihe[i].push(punkt(x, .12 + (y - .12) * rand, z, 1));
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = reihe[i][j], b = reihe[i + 1][j], c = reihe[i][j + 1], d = reihe[i + 1][j + 1];
    I.push(a, c, b, b, c, d);
  }
  for (const s of [0, nz]) for (const [y0, z0, f0, y1, z1, f1] of [[1, 1, 1, .62, 1.005, 1], [.62, 1.005, .10, .10, .90, .02]]) for (let i = 0; i < nx; i++) {
    const a = reihe[i][s],
      b = reihe[i + 1][s],
      q = (k, h, w, f) => punkt(P[k * 3], .10 + (P[k * 3 + 1] - .10) * (h === .10 ? 0 : h), P[k * 3 + 2] * w, f),
      a1 = q(a, y0, z0, f0),
      b1 = q(b, y0, z0, f0),
      a2 = q(a, y1, z1, f1),
      b2 = q(b, y1, z1, f1);
    s ? I.push(a1, a2, b1, b1, a2, b2) : I.push(a1, b1, a2, b1, b2, a2);
  } // Flanke: oben Lack, darunter eingezogener Unterboden
  for (const i of [0, nx]) for (let j = 0; j < nz; j++) {
    const a = reihe[i][j],
      b = reihe[i][j + 1],
      q = (k) => punkt(P[k * 3], P[k * 3 + 1], P[k * 3 + 2], .1),
      u = (k) => punkt(P[k * 3], .10, P[k * 3 + 2], .02),
      a1 = q(a),
      b1 = q(b),
      a2 = u(a),
      b2 = u(b);
    i ? I.push(a1, a2, b1, b1, a2, b2) : I.push(a1, b1, a2, b1, b2, a2);
  }
  const nimm = (B, x, y, z, f, l = 0) => {
    const o = P.length / 3, p = B.attributes.position;
    for (let i = 0; i < p.count; i++) punkt(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z, f, l);
    for (const i of B.index.array) I.push(o + i);
  },
    kiste = (x, y, z, a, b, c, f, l = 0, kipp = 0) => {
      const B = new THREE.BoxGeometry(a, b, c);
      if (kipp) B.rotateZ(kipp);
      nimm(B, x, y, z, f, l);
    };
  /* Heckflügel mit Klappe, Finne, Splitter */
  kiste(-2.14, 1.03, 0, .36, .032, 1.86, .05, 0, -.10);
  kiste(-2.36, 1.10, 0, .17, .022, 1.86, .05, 0, -.42);
  for (const s of [-1, 1]) {
    kiste(-2.22, .97, s * .94, .46, .27, .022, .06);
    kiste(-2.02, .84, s * .34, .16, .38, .028, .05, 0, .28);
  }
  kiste(-1.44, .84, 0, 1.42, .30, .022, 1);
  kiste(2.26, .14, 0, .40, .024, 1.90, .04);
  /* Rücklicht als durchgehendes Band, Scheinwerfer */
  kiste(-2.41, .56, 0, .03, .04, 1.62, 1, 2);
  for (const s of [-1, 1]) {
    kiste(-2.41, .44, s * .74, .03, .18, .04, 1, 2);
    kiste(2.05, .46, s * .72, .16, .032, .24, 1, 1);
    kiste(2.15, .40, s * .74, .12, .028, .20, 1, 1);
  }
  /* Räder */
  for (const x of [1.40, -1.42]) for (const s of [-1, 1]) {
    rad = [x, .35, x > 0 ? 1 : 0, 1];
    const dreher = (p, n, f, l = 0) => {
      const G = new THREE.LatheGeometry(p.map(([r, h]) => new THREE.Vector2(r, h * s)), n).rotateX(Math.PI / 2);
      if (s < 0) {
        const q = G.index.array;
        for (let i = 0; i < q.length; i += 3) {
          const t = q[i];
          q[i] = q[i + 1];
          q[i + 1] = t;
        }
      }
      nimm(G, x, .35, s * .855, f, l);
    };
    if (!fein) {
      const R = new THREE.CylinderGeometry(.35, .35, .30, 18).rotateX(Math.PI / 2);
      nimm(R, x, .35, s * .87, .018);
    } else {
      dreher([[.21, -.15], [.33, -.15], [.352, -.11], [.352, .12], [.335, .155], [.265, .16], [.255, .14]], 40, .02);
      dreher([[.255, .14], [.262, .155], [.250, .162], [.235, .10], [.21, .02], [.02, .02]], 36, .10);
      dreher([[.045, .125], [.055, .11], [.055, .03]], 16, .8);
      dreher([[.001, .125], [.045, .125]], 16, .8);
      dreher([[.07, .045], [.185, .045], [.185, .03]], 32, .3, 3);
      for (let k = 0; k < 10; k++) {
        const B = new THREE.BoxGeometry(.21, .026, .035).translate(.145, 0, 0).rotateY(s * .16).rotateZ(k / 10 * 6.2832);
        nimm(B, x, .35, s * (.855 + .10), .62);
      }
    }
    rad = rad0;
  }
  if (fein) {
    for (const s of [-1, 1]) {
      for (const x of [1.40, -1.42]) {
        const T = new THREE.TorusGeometry(.385, .022, 6, 26, Math.PI * 1.02);
        nimm(T, x, .345, s * .955, .03);
      }
      kiste(0, .125, s * .955, 1.95, .07, .07, .03);
      kiste(-.02, .31, s * .945, 1.75, .018, .05, .03);
      kiste(-.52, .46, s * .925, .52, .17, .07, .006);
      for (let k = 0; k < 3; k++) kiste(-.34 - k * .17, .46, s * .955, .02, .17, .05, .10, 0, .3); // Schweller und Lufteinlass
      kiste(.66, .80, s * .66, .12, .065, .15, 1);
      kiste(.70, .765, s * .56, .05, .02, .16, .05);
      kiste(2.10, .30, s * .955, .30, .012, .10, .04, 0, .22);
      kiste(2.02, .42, s * .945, .30, .012, .06, .04, 0, .22); // Spiegel, Luftleitbleche
      kiste(1.98, .505, s * .60, .28, .014, .014, 1, 1);
      kiste(-2.44, .33, s * .17, .10, .001, .001, .02);
      const E = new THREE.CylinderGeometry(.062, .062, .16, 20, 1, true).rotateZ(Math.PI / 2);
      nimm(E, -2.40, .42, s * .14, .5);
      nimm(new THREE.CircleGeometry(.058, 20).rotateY(-Math.PI / 2), -2.44, .42, s * .14, .004);
    }
    kiste(-2.385, .36, 0, .05, .36, 1.62, .012);
    for (let k = -3; k <= 3; k++) kiste(-2.33, .175, k * .22, .16, .13, .014, .03);
    kiste(-2.30, .25, 0, .22, .014, 1.62, .03, 0, .16);
    kiste(-2.42, .30, 0, .02, .09, .05, 1, 2); // Heckblende, Diffusor, Regenlicht
    kiste(-.16, 1.085, 0, .34, .10, .24, .03, 0, .05);
    kiste(.02, 1.085, 0, .01, .075, .19, .002);
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) kiste(-.98 - k * .12, linie(DACH, -.98 - k * .12) + .035, s * .40, .075, .010, .20, .015, 0, .35); // Hutze, Kiemen
    kiste(2.36, .27, 0, .05, .11, .66, .006);
    for (const s of [-1, 1]) kiste(1.96, .325, s * .45, .34, .05, .16, .006, 0, -.18); // Nase
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  G.setAttribute('lampe', new THREE.Float32BufferAttribute(L, 1));
  if (fein) G.setAttribute('rad', new THREE.Float32BufferAttribute(Q, 4));
  G.setIndex(I);
  G.computeVertexNormals();
  return G;
}

export class Rennen extends Welt {
  async init() {
    this.shift = .15;
    this.shiftY = .13;
    this.look = { exposure: 1.12, bloom: .62, radius: .72, threshold: .82, vig: .48, ca: .0022, grain: .035, sat: 1.08 };
    const S = this.scene, C = this.camera;
    C.fov = 44;
    C.near = .3;
    C.far = 2600;
    this.zu = rng(9);
    S.environment = studio(this.stage.renderer, [[0, 9, 0, 26, 3, 0xe8f1ff, 3.4], [-7, 3, 5, 3, 9, 0xffa066, 2.6], [8, 3, -4, 4, 8, 0x8fb8ff, 2.2], [0, 2, 9, 16, 1, 0xffffff, 1.6]], 0x0a0f18);
    S.environmentIntensity = .85;
    const him = this.him = new THREE.Mesh(new THREE.SphereGeometry(2000, 40, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; ${RAUSCH} ${FERN} void main(){ vec3 q=normalize(d); vec3 c=fernlicht(q); vec2 a=normalize(q.xz+1e-6)*4.; float k=.030+.055*n2(a*1.6+20.)+.030*n2(a*4.7+60.)+.012*n2(a*15.+90.); float e=fwidth(q.y)+1e-4; c=mix(c,mix(dunst(q),vec3(.006,.009,.016),smoothstep(0.,.05,q.y)),smoothstep(k+e,k-e,q.y)); vec3 s=q*170., i=floor(s), f=fract(s)-.5; float h=h2(i.xy+i.z*17.); if(h>.976&&q.y>k) c+=vec3(.75,.86,1.)*pow(fract(h*937.),5.)*2.2*smoothstep(.22,.0,length(f))*smoothstep(.03,.3,q.y); gl_FragColor=vec4(c,1.); }`
    }));
    him.frustumCulled = false;
    him.renderOrder = -9;
    S.add(him);
    /* Boden: Asphalt, Randsteine, Linien, Wiese, alles aus dem Abstand zur Mittellinie. Halb durchsichtig, darunter liegt das Spiegelbild: nasse Strasse */
    this.uB = {
      gI: { value: null },
      mi: { value: null },
      ur: { value: new THREE.Vector4() },
      h: { value: 2 },
      ab: { value: MAST },
      spur: { value: null },
      heiss: { value: 1 },
      krach: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) },
      t: { value: 0 }
    };
    const bod = this.bod = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.uB,
      vertexShader: 'varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
      fragmentShader: `precision highp float; precision highp sampler2D; varying vec3 w; uniform sampler2D gI, mi, spur; uniform vec4 ur, krach[6]; uniform float h, heiss, t; ${RAUSCH} ${MASTEN} ${TEMPO} ${FERN}
void main(){ vec2 q=vec2(w.x,-w.z); vec3 bl=w-cameraPosition; float weit=length(bl), fw=max(length(dFdx(q)),length(dFdy(q))), nah=smoothstep(.9,.08,fw), idx=-1.; vec2 z=q-ur.xy; if(z.x>0.&&z.y>0.&&z.x<ur.z-1.&&z.y<ur.w-1.) idx=texelFetch(gI,ivec2(z+.5),0).r;
  float korn=n2(q*7.)*nah, gross=n2(q*.13)*.6+n2(q*.43)*.4; vec3 c=vec3(.0045,.0085,.0070)*(.45+gross*1.1+korn*.5); float a=1.;
  if(idx>=0.){ vec4 m=texelFetch(mi,ivec2(int(idx),0),0); float k=texelFetch(mi,ivec2(int(idx),1),0).r; vec2 d=q-m.xy; float al=dot(d,m.zw), lat=dot(d,vec2(-m.w,m.z)), u=idx*h+al, r=abs(lat), li=mast(u,lat);
    vec3 led=vec3(.50,.70,1.); float aus=smoothstep(${(HALB + .30).toFixed(2)},${(HALB + .10).toFixed(2)},r); c+=vec3(.10,.115,.10)*li*.26*(.5+gross)*smoothstep(25.,12.,r)+led*(.020*exp(-max(0.,r-${HALB.toFixed(2)})*.55)+.030*exp(-max(0.,r-${HALB.toFixed(2)})*.16)*smoothstep(26.,16.,r)*smoothstep(150.,560.,weit));
    vec3 as=vec3(.021,.024,.030)*(.72+.42*gross+.34*korn); as*=mix(1.,.62,exp(-pow(lat*.33,2.))); as*=.30+li*7.5; as+=led*.030*exp(-(${HALB.toFixed(2)}-r)*.85)*(1.+9.*smoothstep(150.,560.,weit)); as*=1.+.9*smoothstep(200.,600.,weit);
    float e=max(fw*.7,.012), s=smoothstep(.10+e,.10-e,abs(r-6.72)); as=mix(as,vec3(.34,.36,.38)*(.18+li*1.5),s*.85);
    float in_=lat*sign(k), kb=smoothstep(.0065,.0105,abs(k))*smoothstep(5.72-e,5.72+e,in_)*smoothstep(6.60+e,6.60-e,in_); float st=smoothstep(.5-e*.4,.5+e*.4,abs(fract(u/3.)-.5)*2.); as=mix(as,mix(vec3(.62,.07,.018),vec3(.50,.52,.54),st)*(.20+li*1.5),kb);
    if(u>88.&&u<91.2&&r<6.7) as=mix(as,vec3(mod(floor(u/.8)+floor((lat+20.)/.8),2.)*.62+.01)*(.4+li),smoothstep(.6,.1,fw));
    vec4 sp=texture2D(spur,z/ur.zw); float he=1.-exp(-sp.a*1.15); vec3 glut=tempo(sp.r/max(sp.a,1e-4))*he*he*heiss; as+=glut*(.62+.5*korn)*(1.+2.6*smoothstep(150.,560.,weit));
    for(int i=0;i<6;i++){ vec4 y=krach[i]; float o=length(q-y.xy); as+=vec3(1.,.16,.03)*y.z*exp(-o*o*.055)*.9; }
    c=mix(c,as,aus); float nass=smoothstep(.35,.72,n2(q*.17+4.)*.65+n2(q*.6)*.35); a=1.-aus*mix(.20,.52,nass)*(.45+.55*pow(1.-clamp(-normalize(bl).y,0.,1.),3.)); }
  float f=1.-exp(-pow(weit/900.,2.)*(1.-.72*smoothstep(.12,.6,-bl.y/weit))); c=mix(c,dunst(bl),f); gl_FragColor=vec4(c,mix(a,1.,f)); }`
    }));
    bod.renderOrder = 1;
    bod.frustumCulled = false;
    S.add(bod);
    const spg = this.spg = new THREE.Group();
    spg.scale.y = -1;
    S.add(spg);
    this.doppelt = (m) => {
      const k = m.clone();
      if (m.isInstancedMesh) {
        k.instanceMatrix = m.instanceMatrix;
        k.instanceColor = m.instanceColor;
      }
      k.frustumCulled = false;
      spg.add(k);
      return k;
    };
    /* Mauern mit Leuchtband, Pfeile aussen in engen Kurven */
    this.mMauer = new THREE.ShaderMaterial({
      uniforms: this.uB,
      side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 a; varying vec4 v; varying vec3 w; void main(){ v=a; w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec4 v; varying vec3 w; uniform vec4 krach[6]; uniform float t; ${RAUSCH} ${MASTEN} ${FERN} void main(){ float u=v.x, y=v.y, s=v.z, k=v.w, li=mast(u,s*7.), fw=fwidth(u); vec3 c=vec3(.060,.068,.080)*(.75+.4*n2(vec2(u*.8,y*3.)))*(.16+li*2.4); c*=1.-.6*smoothstep(.47,.5,abs(fract(u/4.)-.5))*smoothstep(1.5,.2,fw); float fy=min(fwidth(y),.2), band=smoothstep(.76-fy,.79+fy,y)*smoothstep(.93+fy,.90-fy,y); vec3 led=vec3(.46,.68,1.)*1.35;
      float eng=smoothstep(.010,.017,-k*s); float pf=fract(u/2.4*sign(k*s)*-1.*sign(s)+abs(y-.42)*1.1-t*1.6*0.); if(eng>.01&&y<.72&&y>.10){ float an=smoothstep(.42,.46,pf)*smoothstep(.98,.94,pf)*smoothstep(1.6,.4,fw); c=mix(c,vec3(1.35,.30,.05),an*eng); led=mix(led,vec3(1.6,.42,.08),eng); }
      c+=led*band; for(int i=0;i<6;i++){ vec4 z=krach[i]; float o=length(vec2(w.x,-w.z)-z.xy); c+=vec3(2.6,.35,.06)*z.z*exp(-o*o*.09); } vec3 bl=w-cameraPosition; float weit=length(bl), f=1.-exp(-pow(weit/900.,2.)*(1.-.72*smoothstep(.12,.6,-bl.y/weit))); gl_FragColor=vec4(mix(c,dunst(w-cameraPosition),f),1.); }`
    });
    this.mMast = new THREE.MeshStandardMaterial({ color: 0x1a2028, roughness: .6, metalness: .6 });
    this.mLampe = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 5.5, 6.2), side: THREE.DoubleSide });
    this.gMast = new THREE.CylinderGeometry(.10, .19, 15, 6).translate(0, 7.5, 0);
    this.gLampe = new THREE.PlaneGeometry(2.8, .8);
    await luft();
    /* Autos */
    /* Zwei Fassungen: ein schlichter Wagen für das Feld, ein ausgearbeiteter für die vier nächsten an der Kamera */
    const lack = (fein) => {
      const M = new THREE[fein ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial']({
        color: 0xffffff,
        vertexColors: true,
        roughness: fein ? .34 : .27,
        metalness: .45,
        ...(fein ? { clearcoat: 1, clearcoatRoughness: .07 } : {})
      });
      M.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float lampe; attribute vec4 zust; ${fein ? 'attribute vec4 rad; attribute vec2 roll;' : ''} varying float vL, vK, vN; varying vec4 vZ; varying vec3 vP, vWo; varying vec2 vF;`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${fein ? 'mat3 rd=mat3(1.); if(rad.w>.5){ float a=roll.x, b=roll.y*rad.z; rd=mat3(cos(b),0.,-sin(b),0.,1.,0.,sin(b),0.,cos(b))*mat3(cos(a),sin(a),0.,-sin(a),cos(a),0.,0.,0.,1.); objectNormal=rd*objectNormal; }' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvP=position; ${fein ? 'if(rad.w>.5){ vec3 m=vec3(rad.xy,sign(position.z)*.87); transformed=m+rd*(transformed-m); }' : ''} vL=lampe; vK=color.r; vZ=zust; { vec4 q=modelMatrix*instanceMatrix*vec4(0.,.6,0.,1.); vN=distance(q.xyz,cameraPosition); vWo=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vF=normalize(instanceMatrix[0].xz); }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vL, vK, vN; varying vec4 vZ; varying vec3 vP, vWo; varying vec2 vF; float glas=0.;')
          .replace('#include <color_fragment>', `#include <color_fragment>\nfloat weg=1.; if(vZ.z<.5&&vZ.w>.01){ float r=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); weg=1.-1.02*vZ.w; if(r>weg) discard; } diffuseColor.rgb*=mix(.10,1.,vZ.x); if(vK>.5&&vL<.5){ diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.17,.025)*mix(.10,1.,vZ.x),vZ.z);
  float e=max(fwidth(vP.x),.002)*1.2, z=abs(vP.z); { float ey=fwidth(vP.y)+.002, gu=.725-(vP.x+.4)*.083, vo=vP.x-(.80-.30*(vP.y-.62)), oben=smoothstep(gu-ey,gu+ey,vP.y)*smoothstep(-.66-e,-.66+e,vP.x+(vP.y-.75)*.5); float dach=smoothstep(.955-ey,.955+ey,vP.y)*smoothstep(.20+e,.20-e,vP.x), holm=smoothstep(.030+e,.030-e,abs(vP.x-.17-(vP.y-.8)*-.55))*step(.16,z); glas=oben*(1.-dach)*(1.-holm)*step(z,.60)*(1.-step(-.66,-vP.x-1.32)); } float st=smoothstep(.155+e,.155-e,z)-smoothstep(.115+e,.115-e,z)+smoothstep(.085+e,.085-e,z); vec3 zw=mix(vec3(.85,.88,.90),vec3(.025,.028,.032),step(.5,dot(diffuseColor.rgb,vec3(.33)))); zw=mix(zw,vec3(.90,.92,.94),vZ.z); diffuseColor.rgb=mix(diffuseColor.rgb,zw*mix(.10,1.,vZ.x),clamp(st,0.,1.)*.92*step(.45,vP.y));
  float fu=min(min(abs(vP.x-.80),abs(vP.x+.62)),min(abs(vP.x-1.98),abs(vP.x+2.02))); diffuseColor.rgb*=1.-.75*smoothstep(.006+e,.004,fu)*smoothstep(.03,.004,e); diffuseColor.rgb*=mix(.35,1.,smoothstep(.20,.36,vP.y)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.009,.012),glas); }`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(vK<.2) roughnessFactor=.62; roughnessFactor=mix(roughnessFactor,.06,glas);')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 e=normalize(vWo-cameraPosition), n=inverseTransformDirection(normal,viewMatrix), r=reflect(e,n); float f=.05+.95*pow(1.-clamp(dot(-e,n),0.,1.),4.), gl=vK>.5?1.:.12; float bd=exp(-pow((r.y-.09)/.045,2.)), li=pow(max(0.,1.-abs(fract(dot(vWo.xz,vF)/30.)-.5)*3.4),2.)*smoothstep(.45,.95,r.y); if(vWo.y<0.) weg*=.55; /* Lampen im nassen Asphalt gedämpft */ totalEmissiveRadiance+=(vec3(.46,.68,1.)*bd*.55*(f+.10)+vec3(.80,.88,1.)*li*.30*(f+.16))*gl*vZ.x; } if(vL>2.5&&vL<3.5) totalEmissiveRadiance+=vec3(1.,.22,.03)*(vZ.y*2.6)*vZ.x; else if(vL>1.5&&vL<2.5) totalEmissiveRadiance+=vec3(1.,.035,.012)*(.9+7.*vZ.y)*vZ.x*weg*weg; else if(vL>.5&&vL<1.5) totalEmissiveRadiance+=vec3(1.,.95,.84)*7.*vZ.x*weg*weg;`);
      };
      M.customProgramCacheKey = () => 'lack' + fein;
      return M;
    };
    const wagen = (G, M, n) => {
      const z = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      G.setAttribute('zust', z);
      const W = new THREE.InstancedMesh(G, M, n);
      W.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      W.frustumCulled = false;
      W.setColorAt(0, new THREE.Color(1, 1, 1));
      S.add(W);
      W.zwilling = this.doppelt(W);
      return [W, z];
    };
    [this.wagen, this.zust] = wagen(karosse(mobile ? 24 : 34, mobile ? 14 : 20), lack(false), N);
    const Gf = karosse(mobile ? 60 : 96, mobile ? 34 : 52, true);
    this.roll = new THREE.InstancedBufferAttribute(new Float32Array(NAH * 2), 2).setUsage(THREE.DynamicDrawUsage);
    Gf.setAttribute('roll', this.roll);
    [this.nahe, this.zustN] = wagen(Gf, lack(true), NAH);
    this.nahS = this.nahe.zwilling;
    this.rollt = new Float32Array(N);
    this.lenk = new Float32Array(N);
    this.D = new THREE.Object3D();
    this.F3 = new THREE.Color();
    await luft();
    /* Scheinwerfer auf der Strasse */
    const lg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0);
    this.kegel = new THREE.InstancedMesh(lg, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 v; varying vec3 c; void main(){ v=vec2(position.x,position.z*2.); c=instanceColor; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; varying vec3 c; void main(){ float b=.16+v.x*.62, q=v.y/b; float a=exp(-q*q*2.2)*smoothstep(0.,.10,v.x)*pow(max(0.,1.-v.x),1.7)*smoothstep(1.,.7,abs(v.y)); gl_FragColor=vec4(c*a,1.); }'
    }), N);
    this.kegel.frustumCulled = false;
    this.kegel.renderOrder = 3;
    this.kegel.setColorAt(0, new THREE.Color(0, 0, 0));
    S.add(this.kegel);
    /* Lichtspuren, Fühler, Treffpunkte, Funken */
    const add = (o) => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o }),
      dyn = (n, k) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage),
      mesh = (g, m, r) => {
        const o = new THREE.Mesh(g, m);
        o.frustumCulled = false;
        o.renderOrder = r;
        S.add(o);
        return o;
      };
    {
      const g = this.gS = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', dyn(N * SPUR * 2, 3));
      g.setAttribute('c', dyn(N * SPUR * 2, 3));
      for (let i = 0; i < N; i++) for (let k = 0; k < SPUR - 1; k++) {
        const a = (i * SPUR + k) * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      g.setIndex(idx);
      mesh(g, new THREE.ShaderMaterial(add({
        vertexShader: 'attribute vec3 c; varying vec3 v; void main(){ v=c; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 v; ${TEMPO} void main(){ float q=1.-abs(v.y); gl_FragColor=vec4(tempo(v.x)*v.z*(q*q*1.3+.1),1.); }`
      })), 4);
      this.hist = new Float32Array(N * SPUR * 3);
    }
    {
      const g = this.gR = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', dyn(7 * 4, 3));
      g.setAttribute('c', dyn(7 * 4, 4));
      for (let k = 0; k < 7; k++) idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2);
      g.setIndex(idx);
      mesh(g, new THREE.ShaderMaterial(add({
        depthTest: false,
        vertexShader: 'attribute vec4 c; varying vec4 v; void main(){ v=c; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec4 v; void main(){ float q=1.-abs(v.y); vec3 f=mix(vec3(1.,.16,.03),vec3(.26,.66,1.),smoothstep(.06,.42,v.x)); gl_FragColor=vec4(f*(pow(q,3.)*2.1+q*.35)*v.w*(.45+.55*v.z),1.); }'
      })), 5);
    }
    {
      const g = this.gL = new THREE.BufferGeometry();
      g.setAttribute('position', dyn(N * 14, 3));
      g.setAttribute('c', dyn(N * 14, 1));
      const o = new THREE.LineSegments(g, new THREE.ShaderMaterial(add({
        vertexShader: 'attribute float c; varying float v; void main(){ v=c; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(vec3(.24,.52,.95)*v,1.); }'
      })));
      o.frustumCulled = false;
      o.renderOrder = 4;
      S.add(o);
      this.linien = o;
    }
    const punkte = (n, r) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', dyn(n, 3));
      g.setAttribute('c', dyn(n, 4));
      const o = new THREE.Points(g, new THREE.ShaderMaterial(add({
        uniforms: { h: this.uH ??= { value: 900 } },
        vertexShader: 'attribute vec4 c; uniform float h; varying vec3 v; void main(){ v=c.rgb; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=c.a>0.?clamp(c.a*h/-m.z,2.2,60.):0.; }',
        fragmentShader: 'varying vec3 v; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(v*(exp(-d*d*7.)*1.3+exp(-d*d*2.4)*.16-.015),1.); }'
      })));
      o.frustumCulled = false;
      o.renderOrder = r;
      S.add(o);
      return g;
    };
    this.gT = punkte(7, 6);
    this.gF = punkte(FUNKEN, 6);
    this.gA = punkte(N, 5);
    this.fv = new Float32Array(FUNKEN * 3);
    this.fl = new Float32Array(FUNKEN);
    this.fi = 0;
    /* Wärmebild der gefahrenen Linien, von oben in eine Textur gezeichnet */
    const rt = this.rt = new THREE.WebGLRenderTarget(mobile ? 768 : 1536, mobile ? 512 : 1024, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.uB.spur.value = rt.texture;
    this.sS = new THREE.Scene();
    this.sC = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    {
      const g = this.gW = new THREE.BufferGeometry();
      g.setAttribute('position', dyn(N * 6, 3));
      g.setAttribute('c', dyn(N * 6, 2));
      const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        side: THREE.DoubleSide,
        vertexShader: 'attribute vec2 c; varying vec2 v; void main(){ v=c; gl_Position=projectionMatrix*vec4(position.xy,0.,1.); }',
        fragmentShader: 'varying vec2 v; void main(){ gl_FragColor=vec4(v.x*v.y,0.,0.,v.y); }'
      }));
      o.frustumCulled = false;
      o.renderOrder = 1;
      this.sS.add(o);
      const f = this.wisch = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.ZeroFactor,
        blendDst: THREE.SrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.SrcAlphaFactor,
        uniforms: { a: { value: 1 } },
        vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: 'uniform float a; void main(){ gl_FragColor=vec4(0.,0.,0.,a); }'
      }));
      f.frustumCulled = false;
      this.sS.add(f);
    }
    this.px = new Float32Array(N);
    this.py = new Float32Array(N);
    this.pw = new Float32Array(N);
    this.gesehen = new Uint8Array(N);
    this.hell = new Float32Array(N);
    this.gx = new Float32Array(N);
    this.gy = new Float32Array(N);
    this.P = new THREE.Vector3();
    this.Zi = new THREE.Vector3();
    this.off = new THREE.Vector3();
    this.dir = 0;
    this.kopf = 0;
    this.folge = -1;
    this.kn = 0;
    this.rest = 0;
    this.zeit = 0;
    this.runde = 0;
    this.nr = 0;
    this.stufe = 0;
    this.ray = new THREE.Raycaster();
    this.E = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    await luft();
    this.bahn('ring');
    this.ui();
    this.lerne(true);
    if (reduce) this.standbild = true;
  }
  /* Strecke aufbauen: Karten für den Boden, Mauern, Masten */
  bahn(name) {
    const S = this.S = strecke(name), { N: n, X, Y, U, V, K } = S, k = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let a = 0;
      for (let j = -6; j <= 6; j++) a += K[(i + j + n) % n];
      k[i] = a / 13;
    }
    this.k = k;
    const gi = new Float32Array(S.B * S.H);
    for (let i = 0; i < gi.length; i++) gi[i] = S.D[i] >= S.R - .01 ? -1 : S.I[i];
    const m = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      m.set([X[i], Y[i], U[i], V[i]], i * 4);
      m[n * 4 + i * 4] = k[i];
    }
    const tex = (d, w, h, f) => {
      const t = new THREE.DataTexture(d, w, h, f, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      return t;
    },
      u = this.uB;
    u.gI.value?.dispose();
    u.mi.value?.dispose();
    u.gI.value = tex(gi, S.B, S.H, THREE.RedFormat);
    u.mi.value = tex(m, n, 2, THREE.RGBAFormat);
    u.ur.value.set(S.x0, S.y0, S.B, S.H);
    u.h.value = S.h;
    const anz = Math.round(S.L / MAST / 2) * 2, ab = u.ab.value = S.L / anz;
    for (const o of this.bau || []) {
      o.removeFromParent();
      if (o.geometry?.userData.eigen) o.geometry.dispose();
    }
    this.bau = [];
    const P = [], A = [], I = [];
    for (const s of [-1, 1]) {
      const o = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const j = i % n;
        for (const [r, y] of [[HALB + .05, 0], [HALB + .12, .98], [HALB + .42, .98], [HALB + .55, 0]]) {
          P.push(X[j] - V[j] * s * r, y, -(Y[j] + U[j] * s * r));
          A.push(i * S.h, y, s, k[j]);
        }
      }
      for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) {
        const a = o + i * 4 + q, b = a + 4;
        I.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.userData.eigen = true;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4));
    g.setIndex(I);
    const w = new THREE.Mesh(g, this.mMauer);
    w.frustumCulled = false;
    this.scene.add(w);
    this.bau.push(w, this.doppelt(w));
    const ma = new THREE.InstancedMesh(this.gMast, this.mMast, anz),
      la = new THREE.InstancedMesh(this.gLampe, this.mLampe, anz),
      D = this.D;
    for (let i = 0; i < anz; i++) {
      const j = Math.round(i * ab / S.h) % n, s = i % 2 ? -1 : 1, x = X[j] - V[j] * s * 11, y = Y[j] + U[j] * s * 11;
      D.position.set(x, 0, -y);
      D.rotation.set(0, 0, 0);
      D.scale.setScalar(1);
      D.updateMatrix();
      ma.setMatrixAt(i, D.matrix);
      D.position.set(X[j] - V[j] * s * 10.4, 15, -(Y[j] + U[j] * s * 10.4));
      D.lookAt(X[j], 1, -Y[j]);
      D.updateMatrix();
      la.setMatrixAt(i, D.matrix);
    }
    ma.frustumCulled = la.frustumCulled = false;
    const st = new THREE.InstancedMesh(this.gStreif ??= new THREE.PlaneGeometry(1, 1), this.mStreif ??= new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: 'varying vec2 v; void main(){ v=uv; vec3 o=instanceMatrix[3].xyz; vec2 z=normalize(cameraPosition.xz-o.xz); vec3 q=o+vec3(z.y,0.,-z.x)*position.x*3.4; q.y=-15.+position.y*22.; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }',
      fragmentShader: 'varying vec2 v; void main(){ float x=(v.x-.5)*2., y=(v.y-.5)*2.; gl_FragColor=vec4(vec3(.62,.74,1.)*1.5*exp(-x*x*5.)*exp(-y*y*4.5)*smoothstep(1.,.7,abs(y)),1.); }'
    }), anz);
    for (let i = 0; i < anz; i++) {
      la.getMatrixAt(i, D.matrix);
      st.setMatrixAt(i, D.matrix);
    }
    st.frustumCulled = false;
    this.scene.add(ma, la, st);
    this.bau.push(ma, la, st);
    this.tor(name);
    this.sC.left = S.x0;
    this.sC.right = S.x0 + S.B;
    this.sC.bottom = S.y0;
    this.sC.top = S.y0 + S.H;
    this.sC.updateProjectionMatrix();
    this.leer = true;
    this.mx = S.x0 + S.B / 2;
    this.my = S.y0 + S.H / 2;
    this.F = new Feld(S, N);
    this.name = name;
  }
  /* Startbogen über der Linie */
  tor() {
    const S = this.S,
      i = 45,
      G = new THREE.Group(),
      kasten = (x, y, z, a, b, c, m) => {
        const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m);
        o.geometry.userData.eigen = true;
        o.position.set(x, y, z);
        G.add(o);
      },
      L = this.mTor ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, .62, .10) });
    for (const s of [-1, 1]) {
      kasten(0, 3.6, s * 8.9, .7, 7.2, .7, this.mMast);
      kasten(-.40, 3.6, s * 8.9, .06, 6.4, .16, L);
    }
    kasten(0, 7.3, 0, .9, 1.3, 18.5, this.mMast);
    kasten(-.49, 6.78, 0, .06, .14, 17.4, L);
    kasten(-.49, 7.82, 0, .06, .14, 17.4, L);
    G.position.set(S.X[i], 0, -S.Y[i]);
    G.rotation.y = Math.atan2(S.V[i], S.U[i]);
    this.scene.add(G);
    const K = G.clone();
    this.spg.add(K);
    for (const g of [G, K]) this.bau.push(g);
    for (const o of G.children) this.bau.push(o);
  }
  /* Training anstossen; ohne Worker rechnet die Seite selbst in kleinen Stücken */
  lerne(neu) {
    this.nr++;
    this.stand = new Map();
    this.neu = 0;
    this.versuche = 0;
    if (neu) {
      this.gen = 1;
      this.tempo = 0;
    }
    const d = { neu, strecke: this.name, saat: 1 + (Math.random() * 1e6 | 0), nr: this.nr };
    this.emp ??= ({ data: e }) => {
      if (e.nr !== this.nr) return;
      const Z = [];
      for (let i = 0; i < Math.min(N, e.netze.length / GENE); i++) Z.push(e.netze.subarray(i * GENE, (i + 1) * GENE));
      if (!this.neu) this.ab = e.gen;
      for (const g of this.stand.keys()) if (g > this.ab + 14 && g !== e.gen) this.stand.delete(g);
      this.stand.set(e.gen, Z);
      this.neu = e.gen;
      this.versuche = e.versuche;
      if (e.tempo) this.tempo = e.tempo;
      if (!this.netze) this.neueRunde();
    };
    if (this.wk === undefined) try {
      this.wk = new Worker(new URL('../core/renn-worker.js', import.meta.url), { type: 'module' });
      this.wk.onmessage = this.emp;
      this.wk.onerror = () => {
        this.wk = null;
        this.lerne(true);
      };
    } catch {
      this.wk = null;
    }
    if (this.wk) {
      this.wk.postMessage(d);
      return;
    }
    if (neu || !this.Z) this.Z = new Zucht(this.S, d.saat, 60);
    else {
      this.Z.alter = 10;
      this.Z.auf(this.S);
    }
    this.melde = () => {
      const Z = this.Z, a = new Float32Array(Z.n * GENE);
      Z.netze.forEach((g, i) => a.set(g, i * GENE));
      this.emp({ data: { nr: this.nr, gen: Z.gen, versuche: (Z.gen - 1) * Z.n, tempo: Z.tempo, netze: a } });
    };
    this.melde();
  }
  ui() {
    const el = this.el, alle = (s) => [...el.querySelectorAll(s)];
    this.tG = alle('[data-rgen]');
    this.tV = alle('[data-rversuche]');
    this.tK = alle('[data-rkmh]');
    this.tJ = alle('[data-rjetzt]');
    this.balken = alle('[data-fuehler] i');
    this.tN = alle('[data-rzahl]');
    this.tN.forEach((e) => (e.textContent = N));
    const neu = (name, von0) => {
      this.bahn(name);
      this.netze = null;
      this.lerne(von0);
      this.folge = -1;
      this.phase = 'ende';
      this.zeit = 9;
      this.an2 = null;
      if (reduce) this.standbild = true;
    };
    alle('[data-strecke]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.strecke === this.name) return;
      alle('[data-strecke]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      neu(b.dataset.strecke, false);
    }));
    el.querySelector('[data-rvergessen]')?.addEventListener('click', () => neu(this.name, true));
    el.addEventListener('click', (e) => {
      if (e.target.closest('button,a,input,fieldset') || !this.netze) return;
      this.ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, this.camera);
      const p = this.ray.ray.intersectPlane(this.E, new THREE.Vector3());
      if (!p) return;
      let b = -1, m = Math.max(7, p.distanceTo(this.camera.position) * .05);
      for (let i = 0; i < N; i++) {
        if (this.F.tot[i]) continue;
        const d = Math.hypot(this.F.x[i] - p.x, this.F.y[i] + p.z);
        if (d < m) {
          m = d;
          b = i;
        }
      }
      this.folge = this.folge >= 0 && b < 0 ? -1 : b;
      if (b >= 0) this.stage.ton?.ping?.(520, .4, .08);
    });
  }
  waehle() {
    const s = this.stufe, P = PLAN[s], g = P ? this.ab - 1 + P[Math.min(P.length - 1, this.rs++)] : this.neu;
    for (let k = Math.min(g, this.neu); k >= this.ab; k--) if (this.stand.has(k)) return k;
    return this.neu;
  }
  neueRunde() {
    if (!this.stand.size) return;
    if (this.rs === undefined) this.rs = 0;
    this.runde++;
    const g = this.gen = this.waehle();
    this.netze = this.stand.get(g);
    this.F.start(this.zu, Math.ceil(N / 4) * 2.6);
    this.phase = 'lauf';
    this.zeit = 0;
    this.rest = 0;
    this.aus = 0;
    this.gesehen.fill(0);
    this.hell.fill(1);
    this.fuehrt = 0;
    this.vor = 0;
    if (this.folge >= 0) this.folge = -1;
    const F = this.F;
    for (let i = 0; i < N; i++) {
      this.px[i] = this.gx[i] = F.x[i];
      this.py[i] = this.gy[i] = F.y[i];
      this.pw[i] = F.w[i];
      for (let k = 0; k < SPUR; k++) this.hist.set([F.x[i], F.y[i], 0], (i * SPUR + k) * 3);
      const h = this.zu();
      this.wagen.setColorAt(i, i ? this.F3.setHSL(h < .5 ? .60 : .08, .04 + .10 * this.zu(), h < .22 ? .78 : .16 + .38 * this.zu()) : this.F3.setRGB(.5, .52, .56));
    }
    this.wagen.instanceColor.needsUpdate = true;
    if (this.an2) {
      this.off.copy(this.an2).sub(this.ort3(0, this.P));
      if (this.off.length() > 42) this.off.set(0, 0, 0);
    }
    this.verwischt = 1;
  }
  ort3(i, v) { return v.set(this.gx[i], 0, -this.gy[i]); }
  funken(x, y, vx, vy, n) {
    const r = this.zu, p = this.gF.attributes.position.array;
    for (let k = 0; k < n; k++) {
      const i = this.fi++ % FUNKEN, a = r() * 6.283, s = 2 + r() * 11;
      p.set([x, .3 + r() * .5, -y], i * 3);
      this.fv.set([vx * .30 * r() + Math.cos(a) * s, 2 + r() * 9, -vy * .30 * r() + Math.sin(a) * s], i * 3);
      this.fl[i] = .6 + r() * .8;
    }
  }
  tick() {
    const F = this.F;
    this.px.set(F.x);
    this.py.set(F.y);
    this.pw.set(F.w);
    F.schritt(this.netze);
    for (let i = 0; i < N; i++) if (F.tot[i] && !this.gesehen[i]) {
      this.gesehen[i] = 1;
      if (F.tot[i] > 1) continue;
      const v = Math.hypot(F.vx[i], F.vy[i]);
      this.funken(F.x[i], F.y[i], F.vx[i], F.vy[i], Math.round((mobile ? 5 : 9) + v * (mobile ? .10 : .24)));
      this.uB.krach.value[this.kn++ % 6].set(F.x[i], F.y[i], Math.min(1, .35 + v / 60), 0);
      if (performance.now() - (this.ks || 0) > 70 && this.wan) {
        const c = this.camera,
          dx = F.x[i] - c.position.x,
          dz = -F.y[i] - c.position.z,
          d = Math.hypot(dx, dz),
          n = Math.exp(-d / 34) * (1 - .6 * (this.hochP || 0));
        if (n > .035) {
          this.ks = performance.now();
          this.stage.ton?.krach?.(n * (.20 + Math.min(1, v / 55) * .75), this.seite(dx, dz, d), n);
        }
      }
    }
  }
  /* das weiteste Auto, das noch fährt. Wechselt erst, wenn ein anderes klar vorn liegt */
  /* Steckt ein Wagen im führenden oder direkt vor der Kamera? Dann blendet er kurz aus (g > 1: bleibt etwas länger weg, damit nichts flackert) */
  imWeg(i, f, x, y, C, g) {
    const dx = x - this.gx[f],
      dy = y - this.gy[f],
      c = Math.cos(this.dir),
      s = Math.sin(this.dir),
      nk = Math.hypot(x - C.position.x, y + C.position.z, C.position.y - .6);
    return nk < 6.6 * g || Math.max(Math.abs(dx * c + dy * s) / 4.9, Math.abs(dy * c - dx * s) / 2) < g ? 1 : 0;
  }
  spitze() {
    const F = this.F;
    if (this.folge >= 0) {
      if (!F.tot[this.folge]) return this.folge;
      this.folge = -1;
    }
    let b = -1;
    for (let i = 0; i < N; i++) if (!F.tot[i] && (b < 0 || F.weg[i] > F.weg[b])) b = i;
    const a = this.fuehrt;
    if (b < 0) return a;
    if (F.tot[a] === 1 && this.phase === 'lauf') {
      this.sturz = (this.sturz || 0) + 1;
      if (performance.now() - (this.sturzT ??= performance.now()) < 650) return a;
    }
    this.sturzT = undefined;
    return !F.tot[a] && F.weg[b] < F.weg[a] + 60 ? a : b;
  }
  onresize(w, h) { this.uH.value = h * this.stage.scale / (2 * Math.tan(this.camera.fov * Math.PI / 360)); }
  get lebt() { return false; }
  update({ p, dt, t, pointer, vis, stage }) {
    const u = this.uB,
      F = this.F,
      C = this.camera,
      S = this.S,
      still = reduce,
      st = p < .235 ? 0 : p < .505 ? 1 : 2;
    u.t.value = t;
    if (st !== this.stufe) {
      const auf = st > this.stufe;
      this.stufe = st;
      this.rs = 0;
      if (auf && this.netze && (still || this.gen < this.neu)) {
        this.phase = 'ende';
        this.zeit = Math.max(0, .1);
        if (still) this.standbild = true;
      }
    }
    if (this.wk === null && vis > .02) {
      const a = performance.now();
      while (performance.now() - a < 4) if (this.Z.weiter(4)) {
        this.Z.neu();
        this.melde();
        break;
      }
    }
    const an = vis > .02 && !document.hidden;
    if (an !== this.wan) {
      this.wan = an;
      this.wk?.postMessage({ an });
    }
    if (an) {
      clearTimeout(this.ruh);
      this.ruh = setTimeout(() => {
        this.wan = false;
        this.wk?.postMessage({ an: false });
      }, 1500);
    }
    /* Runde */
    this.zeit += dt;
    if (this.standbild && this.stand.size) {
      this.standbild = false;
      this.neueRunde();
      for (let i = 0; i < (st ? 330 : 70); i++) {
        this.tick();
        if (!(i % 3)) this.spuren(1);
      }
    }
    if (this.netze && !still) {
      if (this.phase === 'lauf') {
        this.rest += Math.min(dt, .05);
        let n = 0;
        while (this.rest >= DT && n++ < 4) {
          this.rest -= DT;
          this.tick();
        }
        if (!F.lebt) this.aus += dt;
        if (this.aus > 1.0 || this.zeit > [10, 17, 38][st] || (st === 2 && this.zeit > 7 && this.neu > this.gen * 1.35 + 5 && this.folge < 0)) {
          this.phase = 'ende';
          this.zeit = 0;
        }
      } else if (this.zeit > .45) this.neueRunde();
    }
    const al = still || this.phase !== 'lauf' ? 1 : clamp(this.rest / DT);
    for (let i = 0; i < N; i++) {
      this.gx[i] = lerp(this.px[i], F.x[i], al);
      this.gy[i] = lerp(this.py[i], F.y[i], al);
    }
    const vorher = this.fuehrt,
      f = this.fuehrt = this.netze ? (this.phase === 'ende' ? vorher : this.spitze()) : 0,
      jetzt = this.ort3(f, this.P),
      sprung = !this.lz || this.lz.distanceTo(jetzt) > 42;
    (this.lz ??= new THREE.Vector3()).copy(jetzt);
    if (f !== vorher && this.an2) {
      this.off.copy(this.an2).sub(jetzt);
      if (this.off.length() > 42) this.off.set(0, 0, 0);
    }
 /* weit weg: Schnitt wie im Fernsehen, sonst gleitet die Kamera */ this.an2 ??= new THREE.Vector3();
    this.off.multiplyScalar(still ? 0 : Math.exp(-4.4 * dt));
    this.an2.copy(jetzt).add(this.off);
    const A = this.an2;
    /* Kamera: über dem Start, hinter dem Auto, dicht am Asphalt, zuletzt hoch über der Strecke */
    const v = F.v[f], ow = this.pw[f] + (F.w[f] - this.pw[f]) * al, ziel = F.tot[f] ? this.dir : ow;
    let dw = (ziel - this.dir) % 6.2832;
    if (dw > 3.1416) dw -= 6.2832;
    if (dw < -3.1416) dw += 6.2832;
    this.dir += dw * (still ? 1 : 1 - Math.exp(-4.2 * dt));
    if (sprung) this.dir = ow;
 /* neues Rennen oder Schnitt: Kamera steht sofort hinter dem Auto */ const mit = this.mit = damp(this.mit ?? 0, this.folge >= 0 ? 1 : 0, 2.2, still ? 9 : dt);
    const W = [[0, 34, .52, .50, 46, 9], [.16, 27, .42, .28, 46, 9], [.27, 11.5, .30, .20, 48, 5], [.40, 9.6, .24, -.16, 50, 5], [.52, 10.5, .16, .55, 58, 6], [.64, 7.6, .10, -.30, 66, 7], [.74, 9.0, .13, .35, 62, 7], [.86, 60, .60, .2, 44, 0]];
    let i = 0;
    while (i < W.length - 2 && p > W[i + 1][0]) i++;
    const q = smooth(W[i][0], W[i + 1][0], p),
      w = (k) => lerp(W[i][k], W[i + 1][k], q),
      hoch = smooth(.74, .86, p) * (1 - mit),
      nah = st === 2 && p < .8 ? 1 : 0;
    this.sw = damp(this.sw ?? 0, nah, 1, dt);
    const M2 = mit * smooth(.74, .86, p),
      D = lerp(w(1), 9.5, M2) * (this.breit ? 1 : 1.28),
      el = Math.max(.05, lerp(w(2), .20, M2) - pointer.y * .10),
      az = this.dir + Math.PI + lerp(w(3), -.2, M2) + Math.sin(t * .23) * .75 * this.sw * (still ? 0 : 1) - pointer.x * .5,
      vo = lerp(w(5), 5, M2),
      cx = Math.cos(this.dir),
      cy = Math.sin(this.dir);
    const zieh = still ? 0 : Math.min(3.2, v * .035) * this.sw;
    let ex = A.x + Math.cos(az) * Math.cos(el) * (D + zieh),
      ey = .75 + Math.sin(el) * D,
      ez = A.z - Math.sin(az) * Math.cos(el) * (D + zieh),
      bx = A.x + cx * vo,
      by = lerp(.9, .5, hoch),
      bz = A.z - cy * vo;
    {
      const X = this.S.ort(ex, -ez),
        a = S.X[X],
        b = S.Y[X],
        dx = ex - a,
        dy = -ez - b,
        l = dx * -S.V[X] + dy * S.U[X],
        g = 5.9;
      if (Math.abs(l) > g && D < 20 && Math.hypot(dx, dy) < 40) {
        const z = (Math.abs(l) - g) * Math.sign(l) * smooth(20, 12, D);
        ex += S.V[X] * z;
        ez += S.U[X] * z;
      }
    } // die Kamera bleibt innerhalb der Mauern
    if (hoch > 0) {
      const br = this.breit,
        asp = this.w0 = C.aspect,
        h0 = Math.tan(22 * Math.PI / 180),
        dreh = br ? 0 : Math.PI / 2,
        a = -.35 + pointer.x * .25 + (still ? 0 : Math.sin(t * .05) * .12) + dreh,
        e = .92 - pointer.y * .1,
        gr = br ? Math.max(S.H * .56 / h0, S.B * .93 / (h0 * asp)) : Math.max(S.B * .80 / h0, S.H * .60 / (h0 * asp)),
        R = gr * .98;
      const hx = this.mx + Math.sin(a) * Math.cos(e) * R,
        hy = Math.sin(e) * R,
        hz = -this.my + Math.cos(a) * Math.cos(e) * R,
        k = hoch;
      const o = k * k * (3 - 2 * k), sx = br ? -R * .055 : 0, sy = br ? 0 : R * .13;
      ex = lerp(ex, hx + Math.cos(a) * sx + Math.sin(a) * sy, o);
      ey = lerp(ey, hy, o);
      ez = lerp(ez, hz - Math.sin(a) * sx + Math.cos(a) * sy, o);
      bx = lerp(bx, this.mx + Math.cos(a) * sx + Math.sin(a) * sy, o);
      by = lerp(by, 0, o);
      bz = lerp(bz, -this.my - Math.sin(a) * sx + Math.cos(a) * sy, o);
    }
    const wackel = still ? 0 : this.sw * (1 - hoch) * clamp((v - 45) / 60) * .035;
    C.position.set(ex + Math.sin(t * 41) * wackel, ey + Math.sin(t * 53 + 1) * wackel, ez);
    C.up.set(0, 1, 0);
    C.lookAt(bx, by, bz);
    const fov = lerp(lerp(w(4), 52, M2), 44, hoch) + this.sw * (1 - hoch) * clamp(v / 105) * 9;
    if (Math.abs(fov - C.fov) > .02) {
      C.fov = fov;
      C.updateProjectionMatrix();
      this.onresize(stage.w, stage.h);
    }
    this.him.position.copy(C.position);
    /* Autos */
    let dicht = 0;
    for (let i = 0; i < N; i++) if (!F.tot[i] && Math.hypot(this.gx[i] - this.gx[f], this.gy[i] - this.gy[f]) < 26) dicht++;
    this.dicht = damp(this.dicht ?? 1, lerp(1 / (1 + Math.max(0, dicht - 1) * .16), 1, hoch), 5, still ? 9 : dt);
    const gr = lerp(1, 2.1, hoch),
      aus = this.phase === 'ende' ? smooth(.45, .05, this.zeit) : smooth(0, .35, still ? 1 : this.zeit),
      D3 = this.D,
      z = this.zust.array,
      pa = this.gA.attributes.position.array,
      ca = this.gA.attributes.c.array;
    const vorne = this.nahL ??= [];
    vorne.length = 0;
    if (hoch < .9) {
      vorne.push(f);
      const O = (this.ordn ??= []);
      O.length = 0;
      for (let i = 0; i < N; i++) if (i !== f) {
        const d = Math.hypot(this.gx[i] - C.position.x, this.gy[i] + C.position.z);
        if (d < 34) O.push([d, i]);
      }
      O.sort((a, b) => a[0] - b[0]);
      for (let k = 0; k < Math.min(O.length, NAH - 1); k++) vorne.push(O[k][1]);
    }
    this.nahe.count = Math.max(1, vorne.length);
    for (const o of [this.nahe, this.nahS]) if (o) {
      o.count = vorne.length;
      o.visible = vorne.length > 0;
    }
    for (let i = 0; i < N; i++) {
      const tot = F.tot[i];
      this.hell[i] = damp(this.hell[i], tot ? 0 : 1, 7, still ? 9 : dt);
      const w1 = this.pw[i] + (F.w[i] - this.pw[i]) * al, x = this.gx[i], y = this.gy[i], h = this.hell[i];
      D3.position.set(x, 0, -y);
      D3.rotation.set(0, w1, 0);
      D3.rotateX(clamp(F.om[i] * F.v[i] * .0009, -.05, .05) * h);
      const gross_ = this.netze ? Math.max(.001, gr * (tot > 1 ? h : 1) * (this.phase === 'ende' && !still ? Math.max(.001, aus) : 1)) : .001;
      D3.scale.setScalar(gross_);
      D3.updateMatrix();
      z.set([h, damp(z[i * 4 + 1], F.gas[i] < -.12 ? 1 : 0, 14, still ? 9 : dt), damp(z[i * 4 + 2], i === f ? 1 : 0, 6, still ? 9 : dt), i === f ? 0 : damp(z[i * 4 + 3], this.imWeg(i, f, x, y, C, z[i * 4 + 3] > .5 ? 1.2 : 1) * (1 - hoch), 11, still ? 9 : dt)], i * 4);
      this.rollt[i] = (this.rollt[i] - F.v[i] / .35 * dt * (F.v[i] > 28 ? .33 : 1)) % 6.2832;
      this.lenk[i] = damp(this.lenk[i], F.lenk[i] * .42, 9, still ? 9 : dt);
      {
        const k = vorne.indexOf(i);
        if (k >= 0) {
          this.nahe.setMatrixAt(k, D3.matrix);
          this.zustN.array.set(z.subarray(i * 4, i * 4 + 4), k * 4);
          this.wagen.getColorAt(i, this.F3);
          this.nahe.setColorAt(k, this.F3);
          this.roll.array[k * 2] = this.rollt[i];
          this.roll.array[k * 2 + 1] = this.lenk[i];
          D3.scale.setScalar(.0001);
          D3.updateMatrix();
        }
        this.wagen.setMatrixAt(i, D3.matrix);
      }
      D3.rotation.set(0, w1, 0);
      D3.position.set(x + Math.cos(w1) * 2.0 * gr, .035, -y - Math.sin(w1) * 2.0 * gr);
      D3.scale.set(24 * gr, 1, 9 * gr);
      D3.updateMatrix();
      this.kegel.setMatrixAt(i, D3.matrix);
      const l = h * aus * (i === f ? .55 : .085 * this.dicht) * (1 - hoch * .6) * (1 - z[i * 4 + 3]);
      this.kegel.setColorAt(i, this.F3.setRGB(l, l * .94, l * .82));
      const s = clamp(F.v[i] / 105), g = h * aus * hoch;
      pa.set([x, 1.2, -y], i * 3);
      ca.set(i === f ? [5 * g, 1.3 * g, .25 * g, 17 * hoch] : [1.5 * g, 1.7 * g, 2.1 * g, 9 * hoch], i * 4);
    }
    this.nahe.instanceMatrix.needsUpdate = this.zustN.needsUpdate = this.roll.needsUpdate = true;
    if (this.nahe.instanceColor) this.nahe.instanceColor.needsUpdate = true;
    this.wagen.instanceMatrix.needsUpdate = this.kegel.instanceMatrix.needsUpdate = this.kegel.instanceColor.needsUpdate = this.zust.needsUpdate = this.gA.attributes.position.needsUpdate = this.gA.attributes.c.needsUpdate = true;
    if (!still) this.spuren(dt);
    this.schweif(aus, hoch, gr, dt, still);
    this.strahlen(f, al, aus, hoch, smooth(.20, .29, p) * (1 - smooth(.50, .60, p)), mit);
    /* Funken und Glut an der Mauer */
    {
      const q = this.gF.attributes.position.array, c = this.gF.attributes.c.array;
      for (let i = 0; i < FUNKEN; i++) {
        const k = i * 3;
        if (this.fl[i] > 0) {
          const d = still ? 0 : dt;
          this.fl[i] -= d;
          this.fv[k + 1] -= 15 * d;
          for (let j = 0; j < 3; j++) q[k + j] += this.fv[k + j] * d;
          if (q[k + 1] < .04) {
            q[k + 1] = .04;
            this.fv[k + 1] *= -.35;
            this.fv[k] *= .6;
            this.fv[k + 2] *= .6;
          }
          const l = clamp(this.fl[i] * 1.6);
          c.set([2.6 * l, 1.05 * l * l, .28 * l * l * l, .16 + .10 * l], i * 4);
        } else c[i * 4 + 3] = 0;
      }
      this.gF.attributes.position.needsUpdate = this.gF.attributes.c.needsUpdate = true;
    }
    for (const k of u.krach.value) k.z = Math.max(0, k.z * Math.exp(-(still ? 0 : 2.4) * dt));
    this.schreibe(f, v, t);
    this.hochP = hoch;
    if (this.netze && !still && stage.ton?.an) this.klang(f, v, dt, hoch, vis > .4 && p > .015 && p < .99 ? 1 : 0, stage.ton);
  }
  seite(dx, dz, d) {
    const e = this.camera.matrixWorld.elements;
    return clamp((dx * e[0] + dz * e[2]) / Math.max(d, 4) * 1.1, -1, 1);
  }
  /* Klang des Rennens: Getriebe mit sechs Gängen, Reifen am Limit, Nachbarn mit Dopplereffekt */
  klang(f, v, dt, hoch, da, ton) {
    const F = this.F, tot = F.tot[f], C = this.camera, E = [21, 35, 50, 67, 86, 110];
    if (f !== this.kf) {
      this.kf = f;
      this.gang = 0;
      while (this.gang < 5 && v > E[this.gang] * .93) this.gang++;
      this.cut = 0;
    }
    let g = this.gang;
    this.cut = Math.max(0, this.cut - dt);
    if (g < 5 && v > E[g] * .985 && !this.cut) {
      g++;
      this.cut = .055;
    } else if (g > 0 && v < E[g - 1] * (F.gas[f] > .2 ? .70 : .82) && !this.cut) {
      g--;
      this.cut = .05;
      this.gab = .09;
    }
    this.gang = g;
    this.gab = Math.max(0, (this.gab || 0) - dt);
    const soll = tot ? 2600 : Math.max(3400 + 1600 * clamp(F.gas[f]), v / E[g] * 9500);
    this.uml = damp(this.uml ?? 4000, soll, tot ? 3 : 26, dt);
    const quer = tot ? 0 : clamp(smooth(.9, 4.5, Math.abs(F.rutsch[f])) * .8 + smooth(.94, 1.16, Math.abs(F.om[f] * v) / (24 + .0062 * v * v)) * .55) * smooth(7, 18, v);
    const A = (this.andere ??= []);
    A.length = 0;
    for (const [d, i] of this.ordn || []) {
      if (F.tot[i] || d > 34 || A.length > 1) continue;
      const dx = this.gx[i] - C.position.x,
        dz = -this.gy[i] - C.position.z,
        vr = ((F.vx[i] - F.vx[f]) * dx + (-F.vy[i] + F.vy[f]) * dz) / Math.max(d, 1),
        w = F.v[i],
        q = E.findIndex((e) => w < e * .985),
        k = q < 0 ? 5 : q;
      A.push({
        uml: Math.max(3600, w / E[k] * 9500),
        gas: clamp(F.gas[i]),
        dopp: clamp(1 / (1 + vr / 150), .7, 1.4),
        pan: this.seite(dx, dz, d),
        nah: smooth(34, 4, d) * (1 - hoch)
      });
    }
    ton.renn(da * (tot ? .30 : 1) * (1 - hoch * .62), {
      uml: this.uml,
      gas: this.cut ? 0 : Math.max(clamp(F.gas[f]), this.gab ? .8 : 0),
      kappe: this.cut && !this.gab ? 1 : 0,
      v: tot ? 0 : v,
      quer,
      fern: hoch > .5
    }, A, dt);
  }
  /* gefahrene Linien ins Wärmebild malen */
  spuren(dt) {
    const F = this.F,
      R = this.stage.renderer,
      q = this.gW.attributes.position.array,
      c = this.gW.attributes.c.array,
      S = this.S;
    let n = 0;
    for (let i = 0; i < N; i++) {
      const x = this.gx[i],
        y = this.gy[i],
        a = this.wx?.[i] ?? x,
        b = this.wy?.[i] ?? y,
        l = Math.hypot(x - a, y - b),
        tot = F.tot[i];
      if (this.phase === 'lauf' && !tot && l > .05 && l < 12) {
        const nx = -(y - b) / l * .72, ny = (x - a) / l * .72, s = clamp(F.v[i] / 105), k = .15 * 60 / N;
        for (const [e, o] of [[0, 1], [0, -1], [1, 1], [0, -1], [1, 1], [1, -1]]) {
          q.set([(e ? x : a) + nx * o, (e ? y : b) + ny * o, 0], n * 3);
          c.set([s, k], n * 2);
          n++;
        }
      }
    }
    this.wx ??= new Float32Array(N);
    this.wy ??= new Float32Array(N);
    this.wx.set(this.gx);
    this.wy.set(this.gy);
    this.gW.setDrawRange(0, n);
    this.gW.attributes.position.needsUpdate = this.gW.attributes.c.needsUpdate = true;
    this.wisch.material.uniforms.a.value = this.verwischt ? .72 : Math.exp(-dt * .05);
    this.verwischt = 0;
    const alt = R.autoClear, z = R.getRenderTarget();
    R.autoClear = false;
    R.setRenderTarget(this.rt);
    if (this.leer) {
      const o = new THREE.Color();
      R.getClearColor(o);
      const oa = R.getClearAlpha();
      R.setClearColor(0, 0);
      R.clear();
      R.setClearColor(o, oa);
      this.leer = false;
    }
    R.render(this.sS, this.sC);
    R.setRenderTarget(z);
    R.autoClear = alt;
  }
  /* Lichtband hinter jedem Auto */
  schweif(aus, hoch, gr, dt, still) {
    this.ht = (this.ht || 0) + dt;
    const F = this.F, H = this.hist, neu = this.ht > 1 / 40 || still;
    if (neu) {
      this.ht = 0;
      for (let i = 0; i < N; i++) {
        const o = i * SPUR * 3;
        H.copyWithin(o + 3, o, o + (SPUR - 1) * 3);
      }
    }
    const p = this.gS.attributes.position.array, c = this.gS.attributes.c.array;
    for (let i = 0; i < N; i++) {
      const o = i * SPUR * 3;
      H[o] = this.gx[i];
      H[o + 1] = this.gy[i];
      H[o + 2] = clamp(F.v[i] / 105);
      const b = (i === this.fuehrt ? .85 : .55) * lerp(1, 3.4, hoch),
        l = this.hell[i] * aus * (i === this.fuehrt ? lerp(.42, 1, hoch) : lerp(.34, .75, hoch) * this.dicht);
      for (let k = 0; k < SPUR; k++) {
        const a = o + k * 3, n = o + Math.min(SPUR - 1, k + 1) * 3, v = o + Math.max(0, k - 1) * 3;
        let dx = H[v] - H[n], dy = H[v + 1] - H[n + 1];
        const L = Math.hypot(dx, dy) || 1;
        dx /= L;
        dy /= L;
        const u = 1 - k / (SPUR - 1),
          w = b * (.35 + .65 * u),
          j = (i * SPUR + k) * 2,
          hell = L > .02 ? u * u * l * (k ? 1 : .2) * clamp(H[a + 2] * 3) : 0,
          hx = k ? 0 : -dx * 2.3 * gr,
          hy = k ? 0 : -dy * 2.3 * gr;
        for (const s of [0, 1]) {
          const q = (j + s) * 3, z = s ? 1 : -1;
          p[q] = H[a] + hx - dy * w * z;
          p[q + 1] = .56;
          p[q + 2] = -(H[a + 1] + hy + dx * w * z);
          c[q] = H[a + 2];
          c[q + 1] = z;
          c[q + 2] = hell;
        }
      }
    }
    this.gS.attributes.position.needsUpdate = this.gS.attributes.c.needsUpdate = true;
  }
  /* die sieben Fühler: gross beim führenden Auto, fein bei allen anderen */
  strahlen(f, al, aus, hoch, gross, mit) {
    const F = this.F,
      p = this.gR.attributes.position.array,
      c = this.gR.attributes.c.array,
      q = this.gT.attributes.position.array,
      d = this.gT.attributes.c.array,
      x = this.gx[f],
      y = this.gy[f],
      w = this.pw[f] + (F.w[f] - this.pw[f]) * al,
      st = this.hell[f] * aus * (.34 + .66 * Math.max(gross, mit)) * (1 - hoch * .7),
      b = lerp(.07, .13, gross) * (1 + hoch * 5);
    this.fz ??= new Float32Array(7);
    for (let k = 0; k < 7; k++) {
      const l = this.fz[k] = F.tot[f] ? this.fz[k] : F.f[f * 7 + k] || .01,
        a = w + FUEHLER[k],
        cx = Math.cos(a),
        cy = Math.sin(a),
        s = clamp(l / WEIT) ** .8,
        von = Math.min(1.6, l * .6);
      for (const [e, r] of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
        const j = (k * 4 + e * 2 + (r > 0 ? 1 : 0)), L = e ? l : von, B = b * (e ? 1.6 : .7);
        p.set([x + cx * L - cy * B * r, .50, -(y + cy * L + cx * B * r)], j * 3);
        c.set([s, r, e, st], j * 4);
      }
      const n = smooth(.42, .06, s), g = st * (l < WEIT - 1 ? 1 : 0);
      q.set([x + cx * l, .55, -(y + cy * l)], k * 3);
      d.set([(.4 + 2.2 * n) * g, (.9 - .3 * n) * g, (1.8 - 1.7 * n) * g, (.9 + .5 * n) * (1 + hoch * 4)], k * 4);
    }
    for (const g of [this.gR, this.gT]) g.attributes.position.needsUpdate = g.attributes.c.needsUpdate = true;
    const P = this.gL.attributes.position.array, A = this.gL.attributes.c.array;
    this.linien.visible = hoch < .98;
    if (this.linien.visible) {
      for (let i = 0; i < N; i++) {
        const a = this.hell[i] * aus * (1 - hoch) * (i === f ? 0 : (.085 + .05 * gross) * this.dicht),
          w1 = this.pw[i] + (F.w[i] - this.pw[i]) * al;
        for (let k = 0; k < 7; k++) {
          const j = (i * 7 + k) * 2, l = F.f[i * 7 + k], e = w1 + FUEHLER[k];
          P.set([this.gx[i], .45, -this.gy[i], this.gx[i] + Math.cos(e) * l, .45, -this.gy[i] - Math.sin(e) * l], j * 3);
          A[j] = a;
          A[j + 1] = a * .5;
        }
      }
      this.gL.attributes.position.needsUpdate = this.gL.attributes.c.needsUpdate = true;
    }
  }
  schreibe(f, v, t) {
    if (Math.abs(t - (this.st || -9)) < .08 && !reduce) return;
    this.st = t;
    const setz = (E, w) => {
      for (const e of E) if (e.textContent !== w) e.textContent = w;
    };
    setz(this.tG, zahl(this.gen || 1));
    setz(this.tV, zahl(((this.gen || 1) - 1) * 120));
    setz(this.tK, zahl(Math.round((this.tempo || 0) * 3.6)));
    setz(this.tJ, zahl(Math.round((this.F.tot[f] ? 0 : v) * 3.6)));
    this.balken.forEach((b, k) => {
      const s = clamp((this.fz?.[k] || 0) / WEIT) ** .6;
      b.style.transform = `scaleY(${Math.max(.03, s).toFixed(3)})`;
      b.style.background = s < .22 ? 'var(--glut)' : '';
    });
  }
}
