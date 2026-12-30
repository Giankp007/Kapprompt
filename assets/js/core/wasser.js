/* Wasser: Wellengleichung auf der Grafikkarte in einem Fenster, das mit der Kamera wandert. Jeder Körper verdrängt Wasser,
   daraus entstehen Bugwelle, Kielwasser und Ringe. Dazu Spiegelbild der Tiere, Brechung zum Grund, Lichtnetze und Schwimmleinen. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mobile, clamp } from './util.js';

export const TIEFE = 1.5;
const LX = 28, LZ = 14, NX = mobile ? 448 : 896, NZ = NX / 2, C = 1.3 / 60 / (LX / NX); // Wellen laufen 1.3 m/s

/* Von allen Stoffen geteilt, die Wasser kennen: Wellenhöhe, Gefälle, Lichtnetz */
export const WELLE = /* glsl */`
uniform sampler2D welle; uniform vec4 fen; uniform float nass,tt;
vec4 wsim(vec2 p){ vec2 u=(p-fen.xy)*fen.zw+.5, k=smoothstep(vec2(0.),vec2(.06),u)*smoothstep(vec2(1.),vec2(.94),u); return textureLod(welle,u,0.)*k.x*k.y; }
float wh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
vec2 wneig(vec2 p,float nah){ vec2 e=1./(fen.zw*vec2(textureSize(welle,0))), g=vec2(wsim(p+vec2(e.x,0.)).r-wsim(p-vec2(e.x,0.)).r,wsim(p+vec2(0.,e.y)).r-wsim(p-vec2(0.,e.y)).r)/(2.*e);
  vec2 q=p+vec2(wn(p*.7+tt*.11),wn(p*.7+9.-tt*.09))*1.3; float a=.34, k=2.6; for(int i=0;i<6;i++){ vec2 r=vec2(cos(a),sin(a)); g+=r*cos(dot(q,r)*k+tt*sqrt(k*9.81)*.42)*.017*mix(1.,nah,float(i)/5.); a+=2.17; k*=1.63; } return g; }
float netzlicht(vec2 p){ vec2 q=mod(p*2.1,6.2832)-250.,i=q; float c=1.; for(int n=0;n<4;n++){ float t=tt*.55*(1.-3.5/float(n+1)); i=q+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x)); c+=1./length(vec2(q.x/(sin(i.x+t)/.005),q.y/(cos(i.y+t)/.005))); } c=1.17-pow(c/4.,1.4); return pow(abs(c),8.); }`;
/* Himmel als Funktion der Blickrichtung, gleich wie in der Welt */
const HIMMEL = /* glsl */`uniform vec3 unten,oben,art; vec3 himmel(vec3 q){ float y=max(q.y,0.); vec3 c=mix(unten,oben,1.-exp(-y*3.4)); return c+unten*exp(-y*11.)*.55+vec3(.21,.062,.018)*art.x*exp(-y*24.)*(.35+.65*smoothstep(-.2,1.,dot(normalize(q.xz+1e-5),vec2(-.35,-.94)))); }`;

export class Wasser {
  constructor(scene, renderer, n, breite, spur, uF) {
    this.R = renderer;
    this.S = scene;
    this.n = n;
    this.breite = breite;
    this.TR = 2 * n + 8;
    this.tropfen = [];
    this.rest = 0;
    this.erst = true;
    const mk = () => new THREE.WebGLRenderTarget(NX, NZ, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = mk();
    this.b = mk();
    this.sp = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const v4 = (k) => Array.from({ length: k }, () => new THREE.Vector4(0, 0, 0, 0));
    this.jetzt = v4(n);
    this.vor = v4(n);
    this.tr = v4(this.TR);
    this.u = {
      welle: { value: this.a.texture },
      fen: { value: new THREE.Vector4(0, 0, 1 / LX, 1 / LZ) },
      nass: { value: 0 },
      tt: { value: 0 },
      koerper: { value: this.jetzt }
    };
    this.quad = new FullScreenQuad(this.mS = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        alt: { value: null },
        fen: this.u.fen,
        ruck: { value: new THREE.Vector2() },
        j: { value: this.jetzt },
        v: { value: this.vor },
        tr: { value: this.tr }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */`
varying vec2 vUv; uniform sampler2D alt; uniform vec4 fen; uniform vec2 ruck; uniform vec4 j[${n}],v[${n}],tr[${this.TR}];
float kap(vec2 p,vec4 k){ float x=clamp(p.x,min(k.x,k.y),max(k.x,k.y)); vec2 d=(p-vec2(x,k.z))*vec2(.8,1.); return exp(-dot(d,d)*48.); }
vec4 S(vec2 u){ return (u.x<0.||u.y<0.||u.x>1.||u.y>1.)?vec4(0.):texture2D(alt,u); }
void main(){ vec2 e=1./vec2(${NX}.,${NZ}.), u=vUv+ruck, p=(vUv-.5)/fen.zw+fen.xy; vec4 o=S(u),l=S(u-vec2(e.x,0.)),r=S(u+vec2(e.x,0.)),a=S(u-vec2(0.,e.y)),b=S(u+vec2(0.,e.y)); float m=(l.r+r.r+a.r+b.r)*.25;
  float g=o.g+(m-o.r)*${(4 * C * C).toFixed(4)}; g*=.988; float h=(o.r+g)*.9985, s=mix(o.b,(l.b+r.b+a.b+b.b)*.25,.16)*.982;
  for(int i=0;i<${n};i++){ if(abs(p.y-j[i].z)>.6) continue; float d=kap(p,j[i]), w=j[i].w; h+=(kap(p,v[i])-d)*.15*w; s+=d*w*clamp(abs(j[i].y-v[i].y)*60.-.25,0.,1.6)*.034; }
  for(int i=0;i<${this.TR};i++){ if(tr[i].z<=0.) continue; vec2 d=(p-tr[i].xy)/tr[i].z; float q=dot(d,d); if(q<9.){ float w=exp(-q*2.); h-=tr[i].w*w*(1.-q*1.2); s+=abs(tr[i].w)*w*7.; } }
  vec2 k=smoothstep(vec2(0.),vec2(.05),vUv)*smoothstep(vec2(1.),vec2(.95),vUv); float rand=mix(.93,1.,k.x*k.y); gl_FragColor=vec4(clamp(h,-.25,.25)*rand,clamp(g,-.2,.2)*rand,clamp(s,0.,1.4),1.); }`
    }));
    /* Oberfläche: nur was das Wasser hinzufügt (Spiegelung, Schaum, Glanz), der Grund scheint durch */
    const m = this.mO = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        ...this.u,
        unten: uF.unten,
        oben: uF.oben,
        art: uF.art,
        spiegel: { value: this.sp.texture },
        gr: { value: new THREE.Vector2(1, 1) },
        br: { value: breite }
      },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`
varying vec3 vW; ${WELLE} ${HIMMEL} uniform sampler2D spiegel; uniform vec2 gr; uniform float br;
void main(){ vec2 p=vW.xz; vec3 V=cameraPosition-vW; float d=length(V); V/=d; float nah=1./(1.+d*d*.007); vec2 g=wneig(p,nah)*mix(.35,1.,nah); vec3 N=normalize(vec3(-g.x,1.,-g.y));
  float nv=max(dot(N,V),.03), F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; vec3 h=himmel(normalize(R)); vec4 m=texture2D(spiegel,gl_FragCoord.xy/gr+vec2(N.x,N.z*1.6)*.13); h=h*(1.-m.a)+m.rgb*.95;
  vec3 L=normalize(vec3(-.55,.42,-.72)); vec2 fk=(vec2(wn(p*37.+tt*1.1),wn(p*37.+7.-tt*.9))-.5)*.42*nah+(vec2(wn(p*83.-tt*1.3),wn(p*83.+3.+tt))-.5)*.30*nah; vec3 G=normalize(vec3(R.x+fk.x,R.y,R.z+fk.y)); float gl=pow(max(dot(G,L),0.),2600.)*1.9+pow(max(dot(G,normalize(vec3(.5,.62,-.6))),0.),3000.)*1.2;
  float s=wsim(p).b, f1=wn(p*26.+tt*.25),f2=wn(p*61.-tt*.3), blas=smoothstep(.34,.95,s*1.25+(f1*.6+f2*.4-.5)*.75*smoothstep(.02,.3,s)); vec3 sch=vec3(.62,.74,.78)*(.72+.4*f2);
  vec3 c=h*F+vec3(1.,.84,.66)*gl*(F+.12)*1.3; float a=F; c=mix(c,sch,blas*.82); a=mix(a,1.,blas*.82);
  float nb=1.-exp(-d*d*.0011); c=mix(c,himmel(vec3(-V.x,0.,-V.z)),nb); a=mix(a,1.,nb); gl_FragColor=vec4(c,a)*nass; }`
    });
    this.fl = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), m);
    this.fl.renderOrder = 3;
    this.fl.frustumCulled = false;
    scene.add(this.fl);
    /* Schwimmleinen zwischen den Bahnen, wippen mit den Wellen */
    const PER = this.per = 2.04,
      K = 12,
      LANG = mobile ? 14 : 20,
      g = new THREE.LatheGeometry([[.010, -.076], [.034, -.064], [.042, -.03], [.042, .03], [.034, .064], [.010, .076]].map(([x, y]) => new THREE.Vector2(x, y)), mobile ? 8 : 12);
    g.rotateZ(Math.PI / 2);
    const lm = new THREE.MeshStandardMaterial({ roughness: .34 });
    lm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WELLE}`).replace('#include <project_vertex>', '{ vec2 mw=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz; transformed.y+=wsim(mw).r*1.1+sin(mw.x*1.7+mw.y*2.3+tt*1.6)*.008; }\n#include <project_vertex>');
    };
    const L = this.leinen = new THREE.InstancedMesh(g, lm, (n + 1) * LANG * K),
      M = new THREE.Matrix4(),
      W = new THREE.Color(0xe9eef0),
      O = new THREE.Color(0xff4a16),
      B = new THREE.Color(0x0d6fa0);
    let i = 0;
    for (let l = 0; l <= n; l++) for (let q = 0; q < LANG * K; q++) {
      M.makeTranslation((q - LANG * K * .42) * PER / K, 0, -breite + l * spur);
      L.setMatrixAt(i, M);
      const aussen = l === 0 || l === n;
      L.setColorAt(i++, aussen ? O : (q / 6 | 0) % 2 ? W : B);
    }
    L.frustumCulled = false;
    L.receiveShadow = true;
    scene.add(L);
  }
  groesse(w, h) {
    this.sp.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
    this.mO.uniforms.gr.value.set(w, h);
  }
  /* Tropfen oder Tritt: Ring an (x, z) mit Radius r und Stärke s */
  stoer(x, z, r, s) { if (this.tropfen.length < 160) this.tropfen.push([x, z, r, s]); }
  /* tiere: Funktion, die Körper i als [Hüfte x, Schulter x, z, Eintauchen 0..1] liefert */
  schritt(cx, dt, tiere) {
    this.rest = Math.min(this.rest + dt, .05);
    const R = this.R, ziel = R.getRenderTarget(), auto = R.autoClear;
    let k = 0;
    R.autoClear = false;
    while (this.rest >= 1 / 60 && k++ < 3) {
      this.rest -= 1 / 60;
      const f = this.u.fen.value, dx = LX / NX, nx = Math.round(cx / dx) * dx;
      this.mS.uniforms.ruck.value.set((nx - f.x) / LX, 0);
      f.x = nx;
      for (let i = 0; i < this.n; i++) {
        const [a, b, z, w] = tiere(i), j = this.jetzt[i], v = this.vor[i];
        v.copy(j);
        j.set(a, b, z, w);
        if (Math.abs(j.y - v.y) > .4 || v.w === 0) {
          v.set(a, b, z, w);
        }
      } // neu aufgestellt: keine Welle vom Sprung
      for (let i = 0; i < this.TR; i++) {
        const t = this.tropfen.shift();
        if (t) this.tr[i].set(...t); else this.tr[i].z = 0;
      }
      this.mS.uniforms.alt.value = this.a.texture;
      R.setRenderTarget(this.b);
      this.quad.render(R);
      [this.a, this.b] = [this.b, this.a];
      this.u.welle.value = this.a.texture;
    }
    R.autoClear = auto;
    R.setRenderTarget(ziel);
  }
  leeren() {
    const R = this.R, z = R.getRenderTarget(), c = R.getClearColor(new THREE.Color()), a = R.getClearAlpha();
    R.setClearColor(0, 0);
    for (const t of [this.a, this.b, this.sp]) {
      R.setRenderTarget(t);
      R.clear();
    }
    R.setClearColor(c, a);
    R.setRenderTarget(z);
  }
  /* Spiegelbild: gespiegelte Gruppe auf Ebene 1 mit derselben Kamera zeichnen, Sonne für diesen Durchgang ebenfalls gespiegelt */
  spiegeln(gruppe, cam, sonne, himmel) {
    const R = this.R,
      S = this.S,
      ziel = R.getRenderTarget(),
      hg = S.background,
      c = R.getClearColor(this.c ??= new THREE.Color()).clone(),
      a = R.getClearAlpha(),
      sa = R.shadowMap.autoUpdate,
      y = sonne.position.y;
    gruppe.visible = true;
    S.background = null;
    R.setClearColor(0, 0);
    R.shadowMap.autoUpdate = false;
    cam.layers.set(1);
    sonne.position.y = -y;
    himmel.position.y = -1;
    R.setRenderTarget(this.sp);
    R.render(S, cam);
    gruppe.visible = false;
    S.background = hg;
    R.setClearColor(c, a);
    R.shadowMap.autoUpdate = sa;
    cam.layers.set(0);
    sonne.position.y = y;
    himmel.position.y = 1;
    R.setRenderTarget(ziel);
  }
  zeigen(nass, cx, t) {
    const an = nass > .01 || this.erst;
    this.erst = false;
    this.u.nass.value = nass;
    this.u.tt.value = t;
    this.fl.visible = this.leinen.visible = an;
    this.fl.position.set(Math.round(cx / 10) * 10, 0, 0);
    this.leinen.position.set(Math.round(cx / this.per) * this.per, -1.1 * (1 - clamp(nass)) ** 2, 0);
    return an;
  }
}
