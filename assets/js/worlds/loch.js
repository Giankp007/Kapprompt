/* Schwarzes Loch (Schwarzschild). Jeder Bildpunkt verfolgt einen Lichtstrahl rückwärts durch die gekrümmte Raumzeit.
   Längeneinheit = Radius des Ereignishorizonts. Bewegungsgleichung der Photonen: a = -1.5 h² r / |r|⁵. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Welt } from '../core/welt.js';
import { t as ue, zahl } from '../core/sprache.js';
import { smooth, lerp, clamp, mobile, damp, reduce } from '../core/util.js';

const RAUSCH = /* glsl */`
float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
/* Sternenhimmel mit Milchstrasse, einmal in eine Karte gerechnet */
const HIMMEL = /* glsl */`varying vec2 vUv; ${RAUSCH}
float fb(vec3 p){ return vn(p)*.5+vn(p*2.1+3.)*.25+vn(p*4.3+7.)*.125+vn(p*8.7+1.)*.0625+vn(p*17.+5.)*.031; }
void main(){ float a=(vUv.x-.5)*6.28319, b=(vUv.y-.5)*3.14159; vec3 d=vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b)); vec3 n=normalize(vec3(.42,.80,-.42)); float g=dot(d,n); vec3 c=vec3(.0016,.0024,.0038);
  float band=exp(-g*g*16.), kern=exp(-pow(length(d-normalize(cross(n,vec3(.1,.3,1.)))),2.)*2.2); float w=fb(d*3.2+2.), staub=smoothstep(.42,.72,fb(d*5.+vec3(9.,2.,4.))+exp(-g*g*220.)*.20*fb(d*9.));
  c+=mix(vec3(.030,.040,.058),vec3(.105,.070,.042),kern)*band*(.35+w*1.4)*(1.-staub*.85)*(1.+kern*2.4); c+=vec3(.05,.010,.018)*pow(fb(d*4.+20.),4.)*band*5.;
  for(int k=0;k<4;k++){ float s=34.*pow(1.95,float(k)); vec3 q=d*s, i=floor(q); for(int j=0;j<8;j++){ vec3 o=i+vec3(j&1,(j>>1)&1,(j>>2)&1); float r=h1(o+float(k)*31.); float dichte=.05+band*.16; if(r<dichte){ vec3 z=o+vec3(h1(o+1.7),h1(o+4.1),h1(o+8.3))-.5; float l=length(q-z); float hell=pow(h1(o+12.),9.)*26./(1.+float(k)*.7)+.35; float t=h1(o+21.); c+=mix(vec3(1.,.62,.36),mix(vec3(1.,.95,.88),vec3(.62,.78,1.),smoothstep(.4,1.,t)),smoothstep(0.,.4,t))*hell*exp(-l*l*(150./(1.+float(k)*.9)))*.55; } } }
  gl_FragColor=vec4(min(c,vec3(30.)),1.); }`;
const LOCH = /* glsl */`varying vec2 vUv; uniform mat4 iv,ip; uniform vec3 ro; uniform float t,blende,heiss; uniform sampler2D sky; uniform vec2 jit; ${RAUSCH}
/* Glut nach Temperatur (1 = 6000 K) */
vec3 glut(float T){ T=clamp(T,.1,4.); return vec3(1.,.13+.78*smoothstep(.25,2.3,T),.012+1.02*smoothstep(.75,3.1,T))*mix(1.,.86,smoothstep(1.6,3.2,T)); }
float streif(float r,float f,float k){ return vn(vec3(cos(f)*r*.55,sin(f)*r*.55,r*3.4+k))*.5+vn(vec3(cos(f)*r*1.5,sin(f)*r*1.5,r*9.+k))*.32+vn(vec3(cos(f)*r*3.4,sin(f)*r*3.4,r*24.+k))*.18; }
vec4 scheibe(vec3 q, vec3 n, float fein){ float r=length(q.xz); if(r<2.6||r>13.) return vec4(0.); float f=atan(q.z,q.x), om=.7071/pow(r,1.5)*2.4;
  /* unterschiedlich schnelle Umläufe, zwei überblendete Phasen damit sich nichts endlos aufwickelt */
  float T=26., a=fract(t/T), b=fract(t/T+.5), wa=1.-abs(a*2.-1.); float s=fein>.5?.56:streif(r,f+om*a*T,0.)*wa+streif(r,f+om*b*T,40.)*(1.-wa); s=smoothstep(.26,.78,s);
  float rand=smoothstep(2.75,3.25,r)*smoothstep(12.8,6.5,r); float v=sqrt(.5/(r-1.)); vec3 u=vec3(q.z,0.,-q.x)/r; float d=sqrt(1.-v*v)/(1.-v*dot(u,n)), g=d*sqrt(1.-1./r);
  float temp=1.95*pow(3./r,.72)*(.82+.36*s); vec3 c=glut(temp*g)*pow(g,3.2)*pow(3./r,1.75)*(.10+1.55*s*s)*heiss; float al=clamp(rand*(.30+.85*s),0.,.97); return vec4(c*rand,al); }
void main(){
  vec2 px=vUv*2.-1.+jit; vec4 e=ip*vec4(px,1.,1.); vec3 rd=normalize(mat3(iv)*(e.xyz/e.w)); float R=length(ro); vec3 rr=ro/R;
  /* ruhender Beobachter: Richtung ins Koordinatensystem des Lochs umrechnen */
  float cr=dot(rd,rr); vec3 v=rr*cr+(rd-rr*cr)/sqrt(max(1e-4,1.-1./R)); vec3 p=ro; float hh=dot(cross(p,v),cross(p,v)); vec3 c=vec3(0.); float tr=1.; bool weg=false; float zahl=0.;
  vec3 a=-1.5*hh*p/pow(dot(p,p),2.5);
  for(int i=0;i<SCHR;i++){ float r2=dot(p,p), r=sqrt(r2); if(r<1.004){ tr=0.; break; } if(r>16.&&dot(p,v)>0.){ weg=true; break; }
    float d=clamp((r-.92)*.115,.012,1e3); d=r>14.?max(d,(r-13.6)*.5):min(d,.05+abs(p.y)*.5+max(0.,r-13.)); d=max(d,.018);
    vec3 v2=v+a*d*.5, q=p+v2*d; vec3 a2=-1.5*hh*q/pow(dot(q,q),2.5); vec3 v3=v2+a2*d*.5;
    if(p.y*q.y<0.){ float k=p.y/(p.y-q.y); vec3 s=mix(p,q,k); vec4 z=scheibe(s,-normalize(mix(v,v3,k)),step(1.5,zahl)); zahl+=1.; c+=tr*z.rgb; tr*=1.-z.a; if(tr<.02) break; }
    float dr=length(q.xz); c+=tr*vec3(1.,.42,.16)*exp(-abs(q.y)*7.)*smoothstep(2.6,3.4,dr)*smoothstep(11.,4.,dr)*d*.012*heiss;
    p=q; v=v3; a=a2; }
  vec3 w=normalize(v); vec2 u=vec2(atan(w.x,w.z)/6.28319+.5,asin(clamp(w.y,-1.,1.))/3.14159+.5); vec2 gx=dFdx(u), gy=dFdy(u); gx.x-=floor(gx.x+.5); gy.x-=floor(gy.x+.5); vec3 st=textureGrad(sky,u,gx,gy).rgb;
  float bl=weg?1.:0.; float dk=sqrt(1.-1./max(R,1.001)); c+=tr*bl*st/pow(max(dk,.25),1.5); gl_FragColor=vec4(min(c,vec3(24.))*blende,1.); }`;

export class Loch extends Welt {
  async init() {
    this.eigen = true;
    this.shift = .13;
    this.shiftY = .16;
    this.look = { exposure: 1.05, bloom: .62, radius: .85, threshold: .9, vig: .35, ca: .003, grain: .04, sat: 1.05 };
    this.camera.fov = 38;
    this.camera.near = .01;
    this.camera.far = 200;
    const R = this.stage.renderer;
    const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fs = (u, f, d) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, defines: d || {}, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad();
    const W = mobile ? 2048 : 4096;
    this.sky = new THREE.WebGLRenderTarget(W, W / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.sky.texture.wrapS = THREE.RepeatWrapping;
    this.sky.texture.anisotropy = 4;
    this.mH = fs({}, HIMMEL);
    this.u = {
      iv: { value: new THREE.Matrix4() },
      ip: { value: new THREE.Matrix4() },
      ro: { value: new THREE.Vector3() },
      t: { value: 0 },
      blende: { value: 1 },
      heiss: { value: 1 },
      sky: { value: this.sky.texture },
      jit: { value: new THREE.Vector2() }
    };
    this.mL = fs(this.u, LOCH, { SCHR: mobile ? 130 : 230 });
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.rt = rt();
    this.v0 = rt();
    this.v1 = rt();
    this.mB = fs({ a: { value: null } }, 'varying vec2 vUv; uniform sampler2D a; void main(){ gl_FragColor=texture2D(a,vUv); }');
    this.mV = fs({ a: { value: this.rt.texture }, b: { value: null }, k: { value: 1 } }, 'varying vec2 vUv; uniform sampler2D a,b; uniform float k; void main(){ gl_FragColor=mix(texture2D(b,vUv),texture2D(a,vUv),k); }');
    this.alt = new THREE.Vector3();
    this.bild = 0;
    const vs = new THREE.Scene();
    for (const m of [this.mH, this.mL, this.mB, this.mV]) {
      const q = new THREE.Mesh(this.quad._mesh.geometry, m);
      q.frustumCulled = false;
      vs.add(q);
    }
    await this.stage.vor(vs, this.camera);
    this.fps = this.el.querySelector('[data-fps]');
    this.dehn = this.el.querySelectorAll('[data-dehnung]');
    this.takt = [];
    this.V = new THREE.Vector3();
    this.neu = true;
  }
  resize(w, h, s) {
    super.resize(w, h);
    const k = mobile ? .5 : .62;
    for (const r of [this.rt, this.v0, this.v1]) r.setSize(Math.max(2, Math.round(w * s * k)), Math.max(2, Math.round(h * s * k)));
    this.bild = 0;
  }
  update({ p, dt, t, pointer }) {
    const K = [[0, 30, .30, .5], [.14, 25, .16, .2], [.34, 18, .075, -.25], [.52, 13.5, .40, -.7], [.66, 9.5, .16, -1.15], [.78, 6.2, .13, -1.55], [.85, 2.5, .22, -1.95], [.91, 1.14, .30, -2.15], [.955, 1.012, .31, -2.2], [1, 1.0002, .31, -2.25]];
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i],
      b = K[i + 1],
      f = clamp((p - a[0]) / (b[0] - a[0])),
      k = p > .8 ? f : f * f * (3 - 2 * f),
      r = 1 + Math.exp(lerp(Math.log(a[1] - 1), Math.log(b[1] - 1), k)),
      el = lerp(a[2], b[2], k) - pointer.y * .16,
      az = lerp(a[3], b[3], k) + pointer.x * .34 + t * .008;
    this.r = r;
    const C = this.camera, e = clamp(el, -.9, 1.3);
    C.position.set(Math.sin(az) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(az) * Math.cos(e) * r);
    C.up.set(Math.sin(-.14) * Math.cos(az), Math.cos(.14), Math.sin(.14) * Math.sin(az)).normalize();
    const zur = smooth(.815, .895, p);
    C.fov = (this.breit ? 38 : 54) + smooth(6, 1.4, r) * 30;
    C.lookAt(0, 0, 0);
    C.rotateY(zur * Math.PI + (zur > .5 ? pointer.x * .5 : 0));
 /* letzter Blick zurück */ C.updateProjectionMatrix();
    C.updateMatrixWorld();
    const u = this.u;
    u.t.value = t;
    u.iv.value.copy(C.matrixWorld);
    u.ip.value.copy(C.projectionMatrixInverse);
    u.ro.value.copy(C.position);
    u.heiss.value = lerp(1.0, .55, smooth(8, 3, r));
    this.look.bloom = lerp(.62, .34, smooth(9, 3, r));
    if (this.dehn) {
      const m = 60 / Math.sqrt(1 - 1 / r),
        h = Math.floor(m / 60),
        mi = Math.floor(m % 60),
        s = h >= 48 ? ue('{0} Tage', zahl(Math.floor(h / 24))) : ue('{0} h {1} min', h, String(mi).padStart(2, '0'));
      if (s !== this.ld) {
        this.ld = s;
        this.dehn.forEach((x) => (x.textContent = s));
      }
    }
    if (this.fps && !reduce) {
      const n = performance.now();
      this.takt.push(n);
      while (this.takt.length > 90) this.takt.shift();
      if (n - (this.lf || 0) > 500 && this.takt.length > 20) {
        this.lf = n;
        this.fps.textContent = Math.round((this.takt.length - 1) / (n - this.takt[0]) * 1000);
      }
    }
  }
  render(R, ziel) {
    if (this.neu) {
      this.neu = false;
      this.quad.material = this.mH;
      R.setRenderTarget(this.sky);
      this.quad.render(R);
    }
    const C = this.camera,
      wg = C.position.distanceTo(this.alt) / this.r + Math.abs(C.quaternion.x - (this.qx || 0)) + Math.abs(C.quaternion.y - (this.qy || 0));
    this.alt.copy(C.position);
    this.qx = C.quaternion.x;
    this.qy = C.quaternion.y;
    const n = this.bild++ % 8, j = this.u.jit.value;
    j.set((((n * 5) % 8) / 8 - .4375) * 2 / this.rt.width, (((n * 3) % 8) / 8 - .4375) * 2 / this.rt.height);
    this.quad.material = this.mL;
    R.setRenderTarget(this.rt);
    this.quad.render(R); // mehrere Bilder mitteln: glättet den feinen Photonenring
    [this.v0, this.v1] = [this.v1, this.v0];
    this.mV.uniforms.b.value = this.v0.texture;
    this.mV.uniforms.k.value = this.bild < 2 ? 1 : clamp(.16 + wg * 90, .16, 1);
    this.quad.material = this.mV;
    R.setRenderTarget(this.v1);
    this.quad.render(R);
    this.mB.uniforms.a.value = this.v1.texture;
    this.quad.material = this.mB;
    R.setRenderTarget(ziel);
    this.quad.render(R);
  }
}
