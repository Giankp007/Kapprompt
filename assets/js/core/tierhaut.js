/* Haut der Tiere: ein durchgehendes Netz je Art, 20 Knochen je Tier in einer Textur, Fell und Startdecke im Shader.
   Knochen: 0 Becken, 1 Brust, 2 und 3 Hals, 4 Kopf, 5 und 6 Schwanz, 7 Ohren, dann je Bein oben, unten, Huf (8 + Bein * 3) */
import * as THREE from 'three';
import { gunzip, clamp, lerp, damp } from './util.js';
import { ARTEN } from './laeufer.js';

export const BR = 24; // Breite der Knochentextur: 20 Knochen, dann Grösse/Bahn/Erster/Grau
export async function ladeTier(art) {
  const b = await gunzip(`tier-${art}.bin`),
    l = new Uint32Array(b, 0, 1)[0],
    k = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l))),
    g = new THREE.InstancedBufferGeometry();
  let o = 4 + l;
  const n = k.n;
  const nimm = (A, m) => {
    const a = new A(b, o, n * m);
    o += a.byteLength;
    return a;
  };
  g.setAttribute('position', new THREE.BufferAttribute(nimm(Int16Array, 4), 4, true));
  const nk = new THREE.InterleavedBuffer(nimm(Int8Array, 4), 4);
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nk, 3, 0, true));
  g.setAttribute('stoff', new THREE.InterleavedBufferAttribute(nk, 1, 3, false));
  g.setAttribute('fell', new THREE.BufferAttribute(nimm(Uint8Array, 4), 4, true));
  g.setAttribute('knochen', new THREE.BufferAttribute(nimm(Uint8Array, 4), 4, false));
  g.setAttribute('gewicht', new THREE.BufferAttribute(nimm(Uint8Array, 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, k.f * 3), 1));
  k.geo = g;
  k.A = ARTEN[art];
  return k;
}
const zahlen = () => {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 768;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '780 190px "Mona Sans"';
  g.letterSpacing = '-10px';
  for (let i = 0; i < 12; i++) g.fillText(String(i + 1), (i % 4) * 256 + 124, (i / 4 | 0) * 256 + 138);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
};
const HAUT = /* glsl */`
attribute vec4 knochen,gewicht; uniform highp sampler2D stell; uniform float mass;
void haut(inout vec3 p,inout vec3 n){ vec2 q=vec2(0.),m=vec2(0.); for(int i=0;i<4;i++){ vec4 k=texelFetch(stell,ivec2(int(knochen[i]+.5),gl_InstanceID),0); float w=gewicht[i]; q+=w*(vec2(k.x*p.x-k.y*p.y,k.y*p.x+k.x*p.y)+k.zw); m+=w*vec2(k.x*n.x-k.y*n.y,k.y*n.x+k.x*n.y); } vec4 a=texelFetch(stell,ivec2(20,gl_InstanceID),0); p=vec3(q,p.z*a.x+a.y); n=vec3(m,n.z*a.x); }`;
export function fell(n, wasser) {
  const daten = new Float32Array(BR * n * 4),
    stell = new THREE.DataTexture(daten, BR, n, THREE.RGBAFormat, THREE.FloatType);
  const u = {
    stell: { value: stell },
    mass: { value: 1 },
    art: { value: 0 },
    decke: { value: new THREE.Vector3() },
    num: { value: zahlen() },
    nm: { value: new THREE.Vector3(0, .05, .15) },
    nass: wasser.nass,
    tt: wasser.tt,
    nurOben: { value: 0 }
  };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .78, metalness: 0, sheen: .55, sheenRoughness: .55, sheenColor: new THREE.Color(0xffe9d6) });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HAUT}\nattribute vec4 fell; attribute float stoff; varying vec3 vR; varying vec4 vF; varying float vA; flat varying vec4 vI; varying float vW; uniform float nass,tt; vec3 hp,hn;`)
      .replace('#include <beginnormal_vertex>', 'hp=position*mass; hn=normal; vR=hp; vF=fell; vA=stoff; vI=texelFetch(stell,ivec2(20,gl_InstanceID),0); vI.y=float(gl_InstanceID); haut(hp,hn); vec3 objectNormal=normalize(hn);').replace('#include <begin_vertex>', 'vec3 transformed=hp; vW=hp.y; { float u=max(-hp.y,0.)*nass; transformed.y+=u*.20; transformed.x+=sin(hp.y*9.+tt*3.1+hp.z*5.)*.05*u; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vR; varying vec4 vF; varying float vA; flat varying vec4 vI; uniform int art; uniform vec3 decke,nm; varying float vW; uniform float nass,tt,nurOben; uniform sampler2D num; float fTuch=0.,fAuge=0.;
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i).x,h3(i+vec3(1,0,0)).x,f.x),mix(h3(i+vec3(0,1,0)).x,h3(i+vec3(1,1,0)).x,f.x),f.y),mix(mix(h3(i+vec3(0,0,1)).x,h3(i+vec3(1,0,1)).x,f.x),mix(h3(i+vec3(0,1,1)).x,h3(i+vec3(1,1,1)).x,f.x),f.y),f.z); }`).replace('#include <color_fragment>', `#include <color_fragment>
if(nurOben>.5&&vW<0.) discard;
{ vec3 q=vR, c=pow(max(vF.rgb,0.),vec3(2.2)); float muster=clamp(vF.a,0.,1.); float weit=length(vViewPosition), nah=smoothstep(16.,5.,weit), haar=n3(q*vec3(70.,190.,190.))*.6+n3(q*vec3(150.,420.,420.))*.4;
  fAuge=step(1.5,vA); float mitte=(decke.x+decke.y)*.5, unten=decke.z+.018*cos((q.x-mitte)/(decke.y-decke.x)*3.14159), aa=fwidth(q.x)+fwidth(q.y)+.0015;
  float tuch=smoothstep(-aa,aa,min(min(q.x-decke.x+.002,decke.y+.002-q.x),q.y-unten+.002)), gurt=smoothstep(aa,-aa,abs(q.x-mitte)-.017)*step(q.y,unten)*step(unten-.32,q.y); fTuch=max(tuch,gurt)*(1.-fAuge); float ra=max(max(decke.x-q.x,q.x-decke.y),unten-q.y), kante=(1.-tuch)*exp(-max(ra,0.)*150.);
  if(art==0){ vec2 g=q.xy*vec2(1.,1.12)/.062; float m=0.; g.x+=step(1.,mod(floor(g.y),2.))*.5; vec2 i=floor(g); vec3 r=h3(vec3(i,3.)); vec2 d=fract(g)-.5-(r.xy-.5)*.42; m=smoothstep(.30,.16,length(d*vec2(.9,1.15))*(1.15-.3*r.z)); c=mix(c,vec3(.80,.70,.55),m*muster*.88); }
  if(art==2){ vec3 g=q*vec3(1.,1.,1.)/mix(.135,.085,smoothstep(.45,1.1,q.y)); g+=(n3(q*22.)-.5)*.22; vec3 i=floor(g),f=fract(g); float a=9.,b=9.; vec3 id=vec3(0.); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 o=vec3(x,y,z),r=o+.15+.7*h3(i+o)-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=i+o; } else if(d<b) b=d; } float rand=sqrt(b)-sqrt(a), w=fwidth(rand); float fl=smoothstep(.09-w,.17+w,rand); vec3 fc=mix(vec3(.235,.070,.022),vec3(.36,.125,.040),h3(id+7.).x)*(.80+.35*smoothstep(.5,.1,sqrt(a))); c=mix(c,fc,fl*muster); }
  c*=mix(1.,.72+.56*haar,nah*.9)*(.93+.14*n3(q*14.))*(1.-.55*kante);
  if(fTuch>0.){ vec3 t=mix(vec3(.76,.78,.78),vec3(1.,.205,.040),vI.z); float seit=q.z>0.?1.:-1.; vec2 z=vec2((q.x-nm.x)*seit,q.y-nm.y)/nm.z+.5; float zi=0.; if(all(greaterThan(z,vec2(0.)))&&all(lessThan(z,vec2(1.)))){ float k=mod(vI.y,12.); vec2 uv=(vec2(mod(k,4.),2.-floor(k/4.))+z)/vec2(4.,3.); zi=textureGrad(num,uv,dFdx(q.xy)/nm.z/vec2(4.,3.),dFdy(q.xy)/nm.z/vec2(4.,3.)).a*smoothstep(.15,.5,abs(vNormal.z)+abs(q.z)*20.); }
    float in3=min(min(q.x-decke.x,decke.y-q.x),q.y-unten), sa=aa*.7, saum=smoothstep(.0075-sa,.0075+sa,in3)*smoothstep(.0175+sa,.0175-sa,in3); t*=mix(1.,.80+.20*smoothstep(0.,.006,in3),tuch); vec3 zc=mix(vec3(.018,.026,.034),vec3(1.),vI.z); t=mix(t,zc,max(zi,saum*tuch*.85)); t*=.93+.10*nah*sin(q.x*1500.)*sin(q.y*1500.); c=mix(c,t,fTuch); }
  c=mix(c,vec3(.004,.003,.004),fAuge); float g=dot(c,vec3(.3,.6,.1)); c=mix(c,vec3(g)*.55,vI.w*.62); c*=1.-.48*nass*smoothstep(.10,.01,vW); diffuseColor.rgb=c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(mix(roughnessFactor,.62,fTuch),.30,nass*smoothstep(.10,.01,vW)),.06,fAuge);')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif(vW<0.){ float w=-vW*3.2; vec3 k=exp(-vec3(1.15,.20,.16)*w); gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*k*1.15+vec3(.010,.135,.165)*(1.-exp(-w*.55)),nass); }');
  };
  const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  tiefe.onBeforeCompile = (s) => {
    s.uniforms.stell = u.stell;
    s.uniforms.mass = u.mass;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HAUT}`).replace('#include <begin_vertex>', 'vec3 transformed=position*mass, hn=vec3(0.,1.,0.); haut(transformed,hn);');
  };
  return {
    u,
    mat,
    tiefe,
    daten,
    stell,
    sheen: { reh: [.45, 0xffd9b8], dackel: [.28, 0xc97a4a], giraffe: [.40, 0xffe2b8] },
    texturen: [stell, u.num.value],
    art(k) {
      const [a, b] = this.sheen[k.art];
      mat.sheen = a;
      mat.sheenColor.set(b);
      u.mass.value = k.mass;
      u.art.value = { reh: 0, dackel: 1, giraffe: 2 }[k.art];
      u.decke.value.fromArray(k.decke);
      const y = { reh: .062, dackel: .035, giraffe: .105 }[k.art],
        s = { reh: .150, dackel: .115, giraffe: .200 }[k.art];
      u.nm.value.set((k.decke[0] + k.decke[1]) / 2, y, s);
    }
  };
}
/* Haltung eines Tiers in die Textur schreiben. T: Physik, X/Y: geglättete Punkte, s: Grösse beim Auftauchen */
export function haltung(E, i, k, a, X, Y, s, d, still) {
  const A = k.A,
    P = k.piv,
    T = a.T,
    o = i * BR * 4,
    m = a.m ??= {
      ko: 0,
      kv: 0,
      sw: 0,
      sv: 0,
      s2: 0,
      ow: 0,
      ov: 0,
      bg: 0,
      hu: new Float64Array(4),
      an: new Float64Array(4).fill(1),
      vy: 0,
      u: i * 1.7,
      ky: 1
    };
  const hx = X(0),
    hy = Y(0),
    sx = X(1),
    sy = Y(1),
    th = Math.atan2(sy - hy, sx - hx),
    mx = (hx + sx) / 2,
    L = A.hoch;
  m.u += d;
  const setz = (b, w, x, y, p) => {
    const c = Math.cos(w) * s, q = Math.sin(w) * s, e = o + b * 4;
    E[e] = c;
    E[e + 1] = q;
    E[e + 2] = mx + (x - mx) * s - (c * p[0] - q * p[1]);
    E[e + 3] = y * s - (q * p[0] + c * p[1]);
  };
  const ort = (b, p) => {
    const e = o + b * 4;
    return [mx + ((E[e] * p[0] - E[e + 1] * p[1] + E[e + 2]) - mx) / s, (E[e + 1] * p[0] + E[e] * p[1] + E[e + 3]) / s];
  }; // Punkt am Knochen, ohne Grösse
  const ob = [], un = [];
  for (let l = 0; l < 4; l++) {
    const r = l < 2 ? 0 : 1, q = 3 + l * 2;
    ob[l] = Math.atan2(X(q) - X(r), Y(r) - Y(q)) - A.H[l];
    un[l] = Math.atan2(X(q + 1) - X(q), Y(q) - Y(q + 1)) - A.H[l] - A.K[l];
  }
  if (d) {
    const vy = (T.vy[0] + T.vy[1]) / 2, ay = clamp((vy - m.vy) / Math.max(d, .008), -40, 40);
    m.vy = vy;
    const g = k.art === 'giraffe' ? .6 : 1, frei = T.tot ? 0 : 1; // Kopf ruhig halten, Schwanz und Ohren schwingen nach
    const zk = (T.tot ? -.45 : -th * .72 + clamp(vy * .09, -.22, .22) - clamp(T.vx[0] * .035, 0, .16)) * g + Math.sin(m.u * .9) * .03 * frei + Math.max(0, .20 - m.ky) * 4.5;
    m.kv += ((zk - m.ko) * 130 - m.kv * 17) * d;
    m.ko = clamp(m.ko + m.kv * d, -.9, 1.5);
    const zs = clamp(-vy * .22 + T.vx[0] * .09, -.7, .8) * frei + (k.art === 'dackel' ? Math.sin(m.u * 15) * .10 * frei : 0);
    m.sv += ((zs - m.sw) * 90 - m.sv * 8) * d;
    m.sw += m.sv * d;
    m.s2 = damp(m.s2, m.sw, 9, d);
    const w = k.art === 'dackel' ? 1 : .28, zo = clamp(-vy * .55 - ay * .010 - T.vx[0] * .05, -1.0, 1.0) * w;
    m.ov += ((zo - m.ow) * 120 - m.ov * 11) * d;
    m.ow = clamp(m.ow + m.ov * d, -1.1, 1.1);
    const bg = T.tot ? 0 : clamp(((ob[0] + ob[1]) - (ob[2] + ob[3])) * .11, -.13, .17);
    m.bg = damp(m.bg, bg, 16, d);
    for (let l = 0; l < 4; l++) {
      const an = T.kon[l] && !T.tot ? 1 : 0;
      m.an[l] = damp(m.an[l], an, 22, d);
      m.hu[l] = damp(m.hu[l], an ? clamp(-un[l], -.75, .75) : (l < 2 ? -.55 : -.70), an ? 26 : 13, d);
    }
  } else if (still) m.ko = -th * .6;
  setz(0, th + m.bg, hx, hy, P.hinten);
  setz(1, th - m.bg, sx, sy, P.vorne);
  let q = ort(1, P.hals1);
  const w1 = th - m.bg + m.ko * .6;
  setz(2, w1, q[0], q[1], P.hals1);
  q = ort(2, P.hals2);
  const w2 = w1 + m.ko * .4;
  setz(3, w2, q[0], q[1], P.hals2);
  q = ort(3, P.kopf);
  const w4 = w2 * .35 + m.ko * .1 + Math.sin(m.u * .7 + 2) * .03;
  setz(4, w4, q[0], q[1], P.kopf);
  m.ky = q[1] / Math.max(.4, L);
  q = ort(4, P.ohr);
  setz(7, w4 + m.ow, q[0], q[1], P.ohr);
  q = ort(0, P.schw1);
  setz(5, th + m.bg - m.sw, q[0], q[1], P.schw1);
  q = ort(5, P.schw2);
  setz(6, th + m.bg - m.sw - m.s2 * .8, q[0], q[1], P.schw2);
  for (let l = 0; l < 4; l++) {
    const v = l > 1, r = v ? 1 : 0, b = 8 + l * 3, e = 3 + l * 2, F = v ? k.fuss.v : k.fuss.h, G = v ? P.vh : P.hh;
    setz(b, ob[l], X(r), Y(r), v ? P.vorne : P.hinten);
    setz(b + 1, un[l], X(e), Y(e), v ? P.vu : P.hu);
    const w = un[l] + m.hu[l],
      g = ort(b + 1, G),
      c = Math.cos(w),
      z = Math.sin(w),
      n = m.an[l],
      fx = X(e + 1) + c * (G[0] - F[0]) - z * (G[1] - F[1]),
      fy = Y(e + 1) + z * (G[0] - F[0]) + c * (G[1] - F[1]);
    setz(b + 2, w, lerp(g[0], fx, n), lerp(g[1], fy, n), G);
  }
  E[o + 80] = s;
  E[o + 81] = a.z;
  E[o + 82] = a.erst ? 1 : 0;
  E[o + 83] = a.grau;
  return mx;
}
