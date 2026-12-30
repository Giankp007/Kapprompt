import * as THREE from 'three';
import { rauschbild } from './flug.js';
/* Farbiger Nebel zwischen Sternen: wenige grosse, weiche Flecken mit eigener Struktur, immer der Kamera zugewandt.
   flecken: [x, y, z, Grösse, r, g, b]. uniforms.a blendet alles zusammen ein und aus */
export function nebel(flecken, t, kraft = .105) {
  const n = flecken.length,
    G = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1),
    o = new Float32Array(n * 4),
    c = new Float32Array(n * 4);
  flecken.forEach((f, k) => {
    o.set(f.slice(0, 4), k * 4);
    c.set([f[4], f[5], f[6], (k * 2.399) % 9], k * 4);
  });
  G.index = q.index;
  G.setAttribute('position', q.attributes.position);
  G.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4));
  G.setAttribute('c', new THREE.InstancedBufferAttribute(c, 4));
  G.instanceCount = n;
  const m = new THREE.Mesh(G, new THREE.ShaderMaterial({
    uniforms: { rausch: { value: rauschbild() }, t, a: { value: 1 }, kraft: { value: kraft } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 o,c; uniform float t; varying vec2 v; varying vec4 k; varying float d; void main(){ vec4 m=modelViewMatrix*vec4(o.xyz,1.); d=-m.z; float w=c.w+t*.012; m.xy+=mat2(cos(w),-sin(w),sin(w),cos(w))*position.xy*o.w; v=position.xy*2.; k=c; gl_Position=projectionMatrix*m; }',
    fragmentShader: 'varying vec2 v; varying vec4 k; varying float d; uniform highp sampler2D rausch; uniform float a,t,kraft; void main(){ float r=length(v); if(r>1.) discard; vec2 q=v*.012+k.w*.13; float n=texture2D(rausch,q).r*.5+texture2D(rausch,q*2.3+.2+t*.0002).r*.3+texture2D(rausch,q*5.1+.4).r*.2; float f=smoothstep(1.,.0,r); f*=f*smoothstep(.30,.78,n+f*.22); gl_FragColor=vec4(k.rgb*f*a*kraft*smoothstep(1.5,5.,d),1.); }'
  }));
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}
