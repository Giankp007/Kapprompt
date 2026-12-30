/* Aequorea victoria, die Qualle mit dem Leuchtprotein: Schirm, Kanäle, Leuchtpunkte am Rand und Tentakel, alles im Vertex-Shader bewegt */
import * as THREE from 'three';
import { mobile, rng } from './util.js';

/* gemeinsame Form: u läuft vom Scheitel (0) zum Rand (1), w ist der Winkel. Der Schirm zieht sich zusammen und gleitet wieder auf */
export const puls = (t) => {
  const f = ((t * .30) % 1 + 1) % 1;
  return f < .26 ? .5 - .5 * Math.cos(f / .26 * Math.PI) : .5 + .5 * Math.cos((f - .26) / .74 * Math.PI);
};
const FORM = /* glsl */`
uniform float t; const float PI2=6.2831853;
float puls(float x){ float f=fract(x*.30); return f<.26?.5-.5*cos(f/.26*3.14159):.5+.5*cos((f-.26)/.74*3.14159); }
vec3 schirm(float u, float w){ float p=puls(t-u*.22), a=u*1.62; float r=sin(a)/.9988*(1.-p*.20*u*u)*(1.+.010*sin(w*48.)*smoothstep(.75,1.,u)); float y=.60*cos(min(a,1.5708))-.10*smoothstep(.82,1.,u)*(1.+p*.9)+p*.10*(1.-u*u); return vec3(cos(w)*r,y,sin(w)*r); }`;
export const rand = (w, t, v = new THREE.Vector3()) => {
  const p = puls(t - .22), r = Math.sin(1.62) / .9988 * (1 - p * .20) * (1 + .010 * Math.sin(w * 48));
  return v.set(Math.cos(w) * r, .60 * Math.cos(1.5708) - .10 * (1 + p * .9), Math.sin(w) * r);
};

export function qualle() {
  const U = { t: { value: 0 }, k: { value: 0 }, px: { value: 1 } },
    g = new THREE.Group(),
    add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide },
    z = rng(11);
  /* Schirm aus zwei Häuten */
  const n = mobile ? 40 : 64, m = mobile ? 120 : 220, uv = [], ix = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    uv.push(i / n, j / m, 0);
    if (i < n && j < m) {
      const q = i * (m + 1) + j;
      ix.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(uv, 3));
  sg.setIndex(ix);
  const haut = (dick, innen) => new THREE.ShaderMaterial({
    ...add,
    uniforms: { ...U, d: { value: dick } },
    vertexShader: `${FORM} uniform float d; varying vec3 n,v; varying vec2 q; void main(){ float u=max(position.x,.002), w=position.y*PI2; vec3 p=schirm(u,w), a=schirm(u+.004,w)-schirm(u-.004,w), b=schirm(u,w+.01)-schirm(u,w-.01); n=normalize(normalMatrix*cross(b,a)); p*=1.-d*(1.-.75*u*u); vec4 e=modelViewMatrix*vec4(p,1.); v=-e.xyz; q=vec2(u,w); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `uniform float k; varying vec3 n,v; varying vec2 q; float linie(float x,float b){ float f=abs(fract(x)-.5), w=fwidth(x); return (1.-smoothstep(b,b+max(w,.02)*1.4,.5-f))*min(1.,b*2.2/max(w,.001)); }
      void main(){ float f=1.-abs(dot(normalize(n),normalize(v))), u=q.x; vec3 c=vec3(0.); ${innen ? `float ka=linie(q.y*88./6.2831853,.075)*smoothstep(.30,.36,u)*smoothstep(1.,.93,u); float ma=exp(-pow((u-.33)*46.,2.)); c+=vec3(.20,.62,.70)*ka*(.10+.24*f)+vec3(.45,.75,.80)*ma*.16+vec3(.10,.26,.34)*smoothstep(.33,.0,u)*.18;` : 'c+=vec3(.30,.66,.86)*(pow(f,3.2)*.85+.022)+vec3(.55,.85,1.)*pow(f,9.)*.8;'} c+=vec3(.05,1.,.36)*exp(-(1.-u)*17.)*${innen ? '.34' : '.20'}; gl_FragColor=vec4(c*k,1.); }`
  });
  for (const [d, i] of [[.045, true], [0, false]]) {
    const s = new THREE.Mesh(sg, haut(d, i));
    s.frustumCulled = false;
    s.renderOrder = 6;
    g.add(s);
  }
  /* Tentakel als feine Bänder, dazu gekräuselte Lippen am Mund */
  const T = mobile ? 60 : 104, L = mobile ? 34 : 56, tp = [], ta = [], ti = [];
  const band = (w, len, br, art, ph) => {
    const o = tp.length / 3;
    for (let s = 0; s <= L; s++) for (const e of [-1, 1]) {
      tp.push(w, s / L, e);
      ta.push(len, br, ph, art);
    }
    for (let s = 0; s < L; s++) {
      const q = o + s * 2;
      ti.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  };
  for (let i = 0; i < T; i++) band((i + z() * .5) / T * 6.2831853, .7 + z() ** 1.6 * 2.3, .0026 + z() * .0018, 0, z() * 6.28);
  for (let i = 0; i < 14; i++) band(i / 14 * 6.2831853, .34 + z() * .2, .05, 1, z() * 6.28);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  tg.setAttribute('art', new THREE.Float32BufferAttribute(ta, 4));
  tg.setIndex(ti);
  const te = new THREE.Mesh(tg, new THREE.ShaderMaterial({
    ...add,
    uniforms: U,
    vertexShader: `${FORM} attribute vec4 art; varying float a; varying vec2 q; vec3 weg(float s){ float w=position.x; vec3 o; vec2 e=vec2(cos(w),sin(w)); if(art.w<.5){ o=schirm(1.,w); float p=puls(t-.22-s*1.1); o.y-=art.x*(s+.10*s*(1.-p)); o.xz+=e*((.16-.30*p)*s*exp(-s*1.2)+.05*sin(s*5.-t*.9+art.z)*s); o.xz+=vec2(sin(s*4.2-t*.62+art.z+w*2.),cos(s*3.6-t*.55+art.z*1.7))*.085*s*(1.+s); o.x-=.16*s*s; } else { o=schirm(.33,w)*vec3(.62,.86,.62); o.y-=art.x*s; o.xz+=e*(.05*sin(s*9.-t*1.1+art.z)-.10*s); } return o; }
    void main(){ float s=position.y; vec3 p=weg(s), d=weg(s+.012)-p; vec4 e=modelViewMatrix*vec4(p,1.); vec3 r=normalize(cross(mat3(modelViewMatrix)*d,e.xyz)); float b=art.y*(art.w<.5?mix(1.,.35,s):(.6+.4*sin(s*22.+art.z)))*length(modelViewMatrix[0].xyz); b=max(b,px*-e.z*.55); e.xyz+=r*b*position.z; a=art.y*length(modelViewMatrix[0].xyz)/b; q=vec2(s,art.w); gl_Position=projectionMatrix*e; }`.replace('uniform float t;', 'uniform float t,px;'),
    fragmentShader: 'uniform float k; varying float a; varying vec2 q; void main(){ float s=q.x; vec3 c=q.y<.5?mix(vec3(.10,1.,.42)*.9,vec3(.22,.55,.74)*.34,smoothstep(0.,.10,s))*pow(1.-s,1.3):vec3(.30,.62,.72)*.10*(1.-s); gl_FragColor=vec4(c*a*k,1.); }'
  }));
  te.frustumCulled = false;
  te.renderOrder = 7;
  g.add(te);
  /* Leuchtpunkte am Rand: hier sitzt das Protein */
  const P = T * 2, pw = new Float32Array(P * 3);
  for (let i = 0; i < P; i++) pw.set([i / P * 6.2831853, .7 + z() * .6, z()], i * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pw, 3));
  const pu = new THREE.Points(pg, new THREE.ShaderMaterial({
    ...add,
    uniforms: { ...U, k: { value: 0 }, h: { value: 900 } },
    vertexShader: `${FORM} uniform float h; varying float a; void main(){ vec4 e=modelViewMatrix*vec4(schirm(.992,position.x),1.); float s=length(modelViewMatrix[0].xyz); a=.75+.25*sin(t*1.3+position.z*40.); gl_PointSize=clamp(h*.050*position.y*s/-e.z,2.,90.); gl_Position=projectionMatrix*e; }`,
    fragmentShader: 'uniform float k; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; float f=exp(-d*d*5.)-.007; gl_FragColor=vec4(vec3(.16,1.9,.70)*max(f,0.)*a*k*1.25+vec3(.9)*exp(-d*d*40.)*k,1.); }'
  }));
  pu.frustumCulled = false;
  pu.renderOrder = 8;
  g.add(pu);
  g.userData = { U, punkt: pu.material.uniforms.h, pk: pu.material.uniforms.k };
  return g;
}
