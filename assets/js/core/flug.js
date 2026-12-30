/* Was an der Kamera vorbeifliegt: Vögel, Kristalle, Tropfen. Dazu ein Rauschbild, aus dem sich Nebel und Wolken bedienen. */
import * as THREE from 'three';
import { rng } from './util.js';

/* 256 × 256 Zufallswerte. Der grüne Kanal ist der rote, um (37, 239) verschoben: So liefert ein einziger Zugriff zwei Schichten für räumliches Rauschen. */
let bild = null;
export function rauschbild() {
  if (bild) return bild;
  const N = 256,
    r = rng(77),
    a = new Float32Array(N * N).map(() => r()),
    d = new Uint16Array(N * N * 2),
    F = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    d[(y * N + x) * 2] = F(a[y * N + x]);
    d[(y * N + x) * 2 + 1] = F(a[((y - 239 + N) % N) * N + (x - 37 + N) % N]);
  }
  bild = new THREE.DataTexture(d, N, N, THREE.RGFormat, THREE.HalfFloatType);
  bild.wrapS = bild.wrapT = THREE.RepeatWrapping;
  bild.minFilter = bild.magFilter = THREE.LinearFilter;
  bild.needsUpdate = true;
  return bild;
}
export const RAUSCHEN = /* glsl */`
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return textureLod(rausch,(i+f+.5)/256.,0.).r; }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); vec2 a=textureLod(rausch,(i.xy+vec2(37.,239.)*i.z+f.xy+.5)/256.,0.).yx; return mix(a.x,a.y,f.z); }
float korn(vec2 f, float t){ return fract(52.9829189*fract(dot(f,vec2(.06711056,.00583715)))+fract(t*7.13)); }
`;

/* Vogelschwarm: ein Netz aus Rumpf und zwei zweiteiligen Flügeln, jeder Vogel eine Instanz.
   ort: GLSL, vec3 ort(float t, vec4 a) in Kameranähe; a sind vier Zufallszahlen des Vogels. schlag: GLSL, Flügelschlag -1..1 */
export function schwarm(n, ort, schlag, { spann = 1, saat = 3, uniforms = {} } = {}) {
  const P = [],
    tri = (...p) => P.push(...p.flat()),
    fl = (s) => {
      const A = [.05 * s, .02, -.20],
        B = [.05 * s, .02, .16],
        C = [.50 * s, .02, -.27],
        D = [.46 * s, .02, .07],
        E = [1.0 * s, .02, .10],
        F = [.80 * s, .02, .02];
      tri(A, B, C);
      tri(B, D, C);
      tri(C, D, F);
      tri(C, F, E);
    };
  fl(1);
  fl(-1);
  const R = [[0, .02, -.44], [.07, .0, -.16], [.06, .0, .18], [.13, .02, .46], [-.13, .02, .46], [-.06, .0, .18], [-.07, .0, -.16]];
  for (let i = 1; i < R.length - 1; i++) tri(R[0], R[i], R[i + 1]);
  for (let i = 1; i < 3; i++) tri([0, -.09, -.05], R[i], R[i + 1]);
  for (let i = 4; i < 6; i++) tri([0, -.09, -.05], R[i], R[i + 1]);
  const g = new THREE.InstancedBufferGeometry(), r = rng(saat);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => r()), 4));
  g.setAttribute('nr', new THREE.InstancedBufferAttribute(new Float32Array(n).map((_, i) => i), 1));
  g.instanceCount = n;
  const u = {
    t: { value: 0 },
    da: { value: 1 },
    spann: { value: spann },
    farbe: { value: new THREE.Vector3(.01, .01, .012) },
    durch: { value: new THREE.Vector3() },
    ...uniforms
  };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    vertexShader: `attribute vec4 a; attribute float nr; uniform float t, spann, da; varying float fl; ${Object.keys(uniforms).map((k) => `uniform ${uniforms[k].art || 'float'} ${k};`).join(' ')}
    ${ort}
    ${schlag}
    void main(){ vec3 o=ort(t,a), v=ort(t+.12,a)-o, w=ort(t+.24,a)-o-v*2.; vec3 z=-normalize(v+vec3(0.,0.,1e-6)), auf=normalize(vec3(0.,1.,0.)+w*7./max(dot(v,v),1e-7)*length(v)), x=normalize(cross(auf,z)), y=cross(z,x); float s=schlag(t,a), s2=schlag(t-.07,a); float ax=abs(position.x), i=min(ax,.48), b=max(ax-.48,0.); vec3 q=position; q.x=sign(position.x)*(i*cos(s*.62)+b*cos(s2*1.05)); q.y+=i*sin(s*.62)+b*sin(s2*1.05); fl=ax; gl_Position=projectionMatrix*viewMatrix*vec4(o+(x*q.x+y*q.y+z*q.z)*spann*.5*step(.001,da),1.); }`,
    fragmentShader: 'uniform vec3 farbe, durch; uniform float da; varying float fl; void main(){ gl_FragColor=vec4(farbe+durch*smoothstep(.15,.9,fl),da); }'
  }));
  m.frustumCulled = false;
  m.userData.u = u;
  return m;
}

/* Teilchen in einem Kasten um die Kamera, der endlos weiterläuft. Je schneller der Flug, desto länger die Striche. */
export function kristalle(n, kasten, { saat = 5, dicke = 1 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), r = rng(saat);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => r()), 4));
  g.instanceCount = n;
  const u = {
    t: { value: 0 },
    weg: { value: new THREE.Vector3() },
    zug: { value: new THREE.Vector3() },
    kasten: { value: kasten },
    da: { value: 0 },
    farbe: { value: new THREE.Vector3(1, 1, 1) },
    px: { value: .002 },
    asp: { value: 1.7 }
  };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 a; uniform vec3 weg, zug; uniform float kasten, da, t, px, asp; varying vec2 v; varying float k; void main(){ vec3 p=fract(a.xyz-weg/kasten)*kasten-kasten*.5; p+=vec3(sin(t*(.6+a.w)+a.x*30.),cos(t*(.5+a.y)+a.w*20.),sin(t*.7+a.z*9.))*kasten*.008; vec4 A=viewMatrix*vec4(p,1.), B=viewMatrix*vec4(p-zug,1.); float d=length(p); A.z=min(A.z,-.05); B.z=min(B.z,-.05); vec4 a1=projectionMatrix*A, b1=projectionMatrix*B; vec2 s=a1.xy/a1.w, e=b1.xy/b1.w, r=(e-s)*vec2(asp,1.); float l=length(r); vec2 ri=l>1e-5?r/l:vec2(0.,1.); float gr=(.5+a.w*a.w*1.6)*${dicke.toFixed(2)}; float w=max(px*1.1,gr*.0011*kasten/d*.5); l=max(l,w*2.); vec2 q=s*vec2(asp,1.)+ri*(position.y*l-w*(1.-position.y))+vec2(-ri.y,ri.x)*position.x*w; v=vec2(position.x,position.y); k=da*smoothstep(kasten*.5,kasten*.28,d)*smoothstep(kasten*.015,kasten*.06,d)*min(1.,w*6./l+.12)*(.35+.65*a.w)*step(A.z,-.06); gl_Position=vec4(q/vec2(asp,1.),0.,1.); }`,
    fragmentShader: 'uniform vec3 farbe; varying vec2 v; varying float k; void main(){ float y=v.y*2.-1.; float d=(1.-v.x*v.x)*(1.-y*y*y*y); gl_FragColor=vec4(farbe*d*k,1.); }'
  }));
  m.frustumCulled = false;
  m.userData.u = u;
  return m;
}
