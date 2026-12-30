/* Laufen und schwimmen lernen: Vierbeiner mit acht Motoren und kleinem neuronalem Netz. Training live im Worker, Rennen mit derselben Physik auf der Seite. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { Tier, Evolution, BODEN, STEP } from '../core/laeufer.js';
import { ladeTier, fell, haltung } from '../core/tierhaut.js';
import { Wasser, WELLE, TIEFE } from '../core/wasser.js';
import { zahl } from '../core/sprache.js';
import { smooth, lerp, clamp, mobile, damp, reduce, rng, luft } from '../core/util.js';

const PLAN = [1, 8, 26, 54, 90, 130, 180, 240], SPUR = .86;
/* Bildausschnitt je Tierart: Abstand, Blickhöhe, Greifhöhe, Versatz, Blickhöhe im Wasser */
const SICHT = { reh: [1, 1, .45, 0, .30], dackel: [.70, .56, .22, .75, .12], giraffe: [1.42, 1.95, .8, 0, 1.25] };
const ziffern = () => {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '760 190px "Mona Sans"';
  g.letterSpacing = '-8px';
  for (let i = 0; i < 16; i++) g.fillText(String(i * 5), (i % 8) * 256 + 128, (i >> 3) * 256 + 136);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 16;
  return t;
};

export class Lernen extends Welt {
  async init() {
    await document.fonts.load('760 90px "Mona Sans"').catch(() => { });
    this.shift = .17;
    this.shiftY = .13;
    this.look = { exposure: 1.05, bloom: .22, radius: .6, threshold: 1.1, vig: .5, ca: .002, sat: 1.05 };
    this.camera.fov = 32;
    this.camera.near = .2;
    this.camera.far = 260;
    const S = this.scene, n = this.n = mobile ? 8 : 12;
    S.environment = studio(this.stage.renderer, [[-6, 8, 4, 9, 4, 0xfff0e2, 3.2], [8, 4, 3, 3, 8, 0xcfe2f2, 2.2], [0, 4, -9, 14, 4, 0xffc9a0, 2.4]], 0x141a20);
    S.environmentIntensity = .75;
    /* Himmel: Abend über der Bahn, Eislicht, Mond ohne Luft. Um Bahn und Becken ein Stadion: Tribünen mit Publikum und Blitzlichtern, Dachkante, Flutlicht im Dunst */
    this.uF = {
      unten: { value: new THREE.Color() },
      oben: { value: new THREE.Color() },
      stern: { value: 0 },
      art: { value: new THREE.Vector3(1, 0, 0) },
      x0: { value: 0 },
      sicht: { value: 0 },
      rekord: { value: -9 },
      zif: { value: ziffern() },
      t: { value: 0 },
      breite: { value: n * SPUR / 2 }
    };
    const him = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.uF,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 d; uniform vec3 unten,oben,art; uniform float stern,t; float h(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } void main(){ vec3 q=normalize(d); float y=max(q.y,0.); vec3 c=mix(unten,oben,1.-exp(-y*3.4)); c+=unten*exp(-y*11.)*.55+vec3(.21,.062,.018)*art.x*exp(-y*24.)*(.35+.65*smoothstep(-.2,1.,dot(normalize(q.xz+1e-5),vec2(-.35,-.94)))); vec3 s=q*150.,i=floor(s); float r=h(i); vec3 z=i+.5; c+=stern*step(.985,r)*exp(-dot(s-z,s-z)*9.)*(r-.985)*160.; float st=smoothstep(.12,.40,art.x); if(st>.01&&q.y>-.02){ float a0=atan(q.x,q.z), az=a0*3.8197, bl=floor(az), fz=az-bl, gang=smoothstep(.0,.03,fz)*smoothstep(1.,.97,fz), hoch=.056+.011*step(.5,h(vec3(bl,3.,1.))), w=q.y/hoch; vec3 dunst=mix(vec3(1.,.72,.46),vec3(.62,.86,1.),smoothstep(1.,.42,art.x)); c+=dunst*.050*exp(-y*9.)*st;   if(w<1.){ float rg=floor(w*17.), sz=floor(az*46.+rg*.5); vec3 z=vec3(sz,rg,7.); float a=h(z), k=smoothstep(.05,.45,length(vec2(fract(az*46.+rg*.5)-.5,fract(w*17.)-.45)));     vec3 leute=mix(mix(vec3(.62,.16,.10),vec3(.12,.24,.50),step(.35,a)),vec3(.75,.68,.58),step(.68,a))*(1.-k)*step(.16,a)*(.05+.12*w)*gang; vec3 s=vec3(.010,.012,.016)+dunst*.010*w+leute; s+=vec3(1.2,1.3,1.5)*step(.9988,h(z+floor(t*2.5+a*9.)*vec3(.0,.0,13.)))*(1.-k)*1.6; s+=dunst*.32*smoothstep(.955,.985,w)*(.75+.25*gang); c=mix(c,s,st*smoothstep(-.02,.0,q.y)); }   { float dx=mod(a0+6.28318,.62832)-.31416; vec2 p=vec2(dx,q.y-.112); float mast=smoothstep(.0028,.0016,abs(dx))*step(q.y,.108)*step(hoch,q.y); c=mix(c,vec3(.008,.009,.012),mast*st); vec2 l=abs(p)-vec2(.019,.0095); float feld=step(max(l.x,l.y),0.); vec2 zl=fract(vec2(p.x/.038*6.,p.y/.019*3.))-.5; c+=st*dunst*(feld*(.35+2.6*exp(-dot(zl,zl)*16.))+.30*exp(-dot(p,p)*900.)+.085*exp(-dot(p,p)*70.)+.05*exp(-abs(p.y)*60.-p.x*p.x*40.)); } } gl_FragColor=vec4(c,1.); }'
    }));
    him.renderOrder = -90;
    him.frustumCulled = false;
    this.him = him;
    S.add(him);
    const sun = this.sun = new THREE.DirectionalLight(0xffe2c4, 3.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
    sun.shadow.bias = -.0006;
    sun.shadow.normalBias = .02;
    sun.shadow.radius = 3;
    S.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd4e6, 0x5a3a2a, .55);
    S.add(this.hemi);
    const wa = this.wa = new Wasser(S, this.stage.renderer, n, this.uF.breite.value, SPUR, this.uF);
    await luft();
    /* Boden: drei Beläge und Beckengrund in einem Shader, Bahnen, Meterlinien, Zahlen, Rekordlinie */
    const bm = this.bm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, transparent: true, envMap: S.environment });
    bm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uF, wa.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <project_vertex>', '#include <project_vertex>\nvB=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vB; uniform vec3 art,unten; uniform float x0,sicht,rekord,t,breite; uniform sampler2D zif; uniform vec4 koerper[${n}]; vec3 wFarbe=vec3(0.); float wWeg=0.; ${WELLE}
float bh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float bn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return bn(p)*.5+bn(p*2.03+7.)*.25+bn(p*4.1+3.)*.125+bn(p*8.3+1.)*.0625; }
float strich(float d,float b,float w){ w*=.8; return 1.-smoothstep(b-w,b+w,abs(d)); }
float krater(vec2 p){ float h=0.; for(int k=0;k<4;k++){ float s=.16*pow(1.9,float(k)); vec2 q=p*s+float(k)*17.,i=floor(q); for(int a=0;a<9;a++){ vec2 o=i+vec2(a%3-1,a/3-1); float r=bh(o+3.); if(r<.55) continue; vec2 z=o+.5+(vec2(bh(o+5.),bh(o+9.))-.5)*.7; float d=length(q-z)/(.14+.24*bh(o+1.)); h+=(smoothstep(1.25,1.,d)*smoothstep(.55,1.,d)*.55-smoothstep(1.,.2,d)*.75)/s*.16; } } return h; }
float lh=0.;`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 q=vB.xz; if(nass>.002&&vB.y<-.02){ vec3 bl=vB-cameraPosition; vec2 s0=cameraPosition.xz+bl.xz*(cameraPosition.y/-bl.y); float e=length(vec3(s0.x,0.,s0.y)-cameraPosition); vec2 g=wneig(s0,1./(1.+e*e*.007)); vec3 r=refract(normalize(bl),normalize(vec3(-g.x,1.,-g.y)),.88); wWeg=vB.y/min(r.y,-.12); q=s0+r.xz*wWeg; }
  float korn=bn(q*90.), weich=fbm(q*.8), fern=smoothstep(60.,10.,length(vViewPosition)); vec3 a=mix(vec3(.300,.062,.028),vec3(.40,.095,.042),korn*.7*fern+weich*.45)*(.82+.3*fbm(q*vec2(.25,3.)));
  float weit=smoothstep(34.,37.,length(vec2(q.x-cameraPosition.x,q.y*1.6))), innen=smoothstep(.02,-.02,abs(q.y)-breite-.30)*(1.-weit); /* weiter hinten beginnt der Rasen */ a=mix(mix(vec3(.020,.032,.026),vec3(.016,.046,.020)*(.8+.35*step(.5,fract(q.x*.09))),weit)*(.6+weich*1.1+korn*.5*fern),a,innen);
  float riss=pow(1.-abs(fbm(q*1.1+fbm(q*.6)*2.)*2.13-1.),26.); vec3 e=mix(vec3(.018,.070,.105),vec3(.060,.16,.21),weich)+vec3(.35,.55,.62)*riss*.5+vec3(.30,.42,.48)*pow(bn(q*vec2(1.4,70.)),7.)*.5*fern;
  float g=fbm(q*2.3); vec3 m=vec3(.135,.130,.124)*(.55+g*.95)*(.86+.28*korn*fern); diffuseColor.rgb=a*art.x+e*art.y+m*art.z; lh=(krater(q)*1.5+fbm(q*5.)*.06*fern)*art.z+korn*.0022*fern*art.x;
  if(nass>.002){ vec2 k=abs(fract(q/.25)-.5)*.25, fw=fwidth(q); float fuge=max(smoothstep(.121-fw.x*.7,.1235,k.x),smoothstep(.121-fw.y*.7,.1235,k.y))*smoothstep(.16,.03,max(fw.x,fw.y)); float ton=bh(floor(q/.25)); vec3 b=vec3(.055,.40,.47)*(.86+.22*ton)*(1.-.35*fuge); float md=abs(mod(q.y+breite,${SPUR.toFixed(3)})-${(SPUR / 2).toFixed(3)}); b=mix(b,vec3(.010,.075,.16),smoothstep(.075+fw.y,.075-fw.y,md)*.9); diffuseColor.rgb=mix(diffuseColor.rgb,b,smoothstep(0.,.5,nass)); wFarbe.xy=q; }
  float x=q.x-x0, dl=mod(q.y+breite+${(SPUR / 2).toFixed(3)},${SPUR.toFixed(3)})-${(SPUR / 2).toFixed(3)}, w=0.; float da=step(-.05,x)*smoothstep(sicht*46.,sicht*46.-5.,x)*step(.001,sicht);
  w=max(w,strich(dl,.022,fwidth(q.y))*step(abs(q.y),breite+.05)*(1.-weit*art.x)*(art.x*.95+.35*(1.-art.x))); w=max(w,strich(x,.05,fwidth(q.x))*step(abs(q.y),breite)*sicht); float m5=x-floor(x/5.+.5)*5.; w=max(w,strich(m5,.028,fwidth(q.x))*step(abs(q.y),breite)*da*.8*step(.5,x)); float m1=x-floor(x+.5); w=max(w,strich(m1,.016,fwidth(q.x))*step(breite,q.y)*step(q.y,breite+.22)*da);
  float nz=floor(x/5.+.5); vec2 z=vec2(m5/1.5+.5,(breite+1.15-q.y)/1.5+.5); if(nz>=0.&&nz<16.&&z.x>0.&&z.x<1.&&z.y>0.&&z.y<1.){ vec2 u=(vec2(mod(nz,8.),1.-floor(nz/8.))+z)/vec2(8.,2.); w=max(w,textureLod(zif,u,clamp(log2(max(length(dFdx(q)),length(dFdy(q)))*170.),0.,5.)).a*da); }
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.82,.82),w*.92); float rk=strich(x-rekord,.045,fwidth(q.x))*step(abs(q.y),breite)*step(.5,rekord)*sicht; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.30,.09),rk); diffuseColor.a=mix(1.,.80,art.y); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.88,.30,art.y);').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 px=dFdx(vB),pz=dFdy(vB); float hx=dFdx(lh),hy=dFdy(lh); vec3 r1=cross(pz,vec3(0.,1.,0.)),r2=cross(vec3(0.,1.,0.),px); float det=dot(px,r1); vec3 nw=normalize(abs(det)*vec3(0.,1.,0.)-sign(det)*(hx*r1+hy*r2)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
if(nass>.002){ vec2 q=wFarbe.xy; vec2 e=vec2(.09,0.); float hm=wsim(q).r, lap=(wsim(q+e.xy).r+wsim(q-e.xy).r+wsim(q+e.yx).r+wsim(q-e.yx).r-4.*hm)/.0081; float licht=.62+netzlicht(q*.62)*.55+netzlicht(q.yx*.41+3.)*.35+clamp(-lap*.45,-.35,2.2), sch=1.;
  for(int i=0;i<${n};i++){ vec4 k=koerper[i]; vec2 d=vec2(q.x-.25-clamp(q.x-.25,k.x,k.y),(q.y+.22-k.z)*1.25); sch*=1.-.62*k.w*exp(-dot(d,d)*13.); }
  float becken=smoothstep(breite+1.5,breite-.1,abs(q.y)); vec3 w=diffuseColor.rgb*licht*sch*1.35*exp(-vec3(.42,.075,.055)*wWeg)*mix(.05,1.,becken)+vec3(.004,.040,.052)*(1.-exp(-wWeg*.5))*mix(.35,1.,becken); gl_FragColor.rgb=mix(gl_FragColor.rgb,w,smoothstep(0.,.6,nass)); }
else { float d=length(vB.xz-cameraPosition.xz); gl_FragColor.rgb=mix(gl_FragColor.rgb,unten*mix(1.55,.85,art.x)+vec3(.058,.050,.030)*art.x*(.35+.65*smoothstep(-.2,1.,dot(normalize(vB.xz-cameraPosition.xz),vec2(-.35,-.94)))),(1.-exp(-d*d*mix(mix(.0017,.0005,art.x),.00012,art.z)))); }`);
    };
    const bod = this.bod = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), bm);
    bod.receiveShadow = true;
    bod.renderOrder = 2;
    S.add(bod);
    await luft();
    /* Tiere: eine Haut für alle, Haltung kommt aus der Physik */
    this.art = 'reh';
    this.bau = { reh: await ladeTier('reh') };
    const F = this.fell = fell(n, wa.u);
    this.texturen = [...(this.texturen || []), ...F.texturen];
    this.spg = new THREE.Group();
    this.spg.scale.y = -1;
    this.netz = [0, 1].map((k) => {
      const m = new THREE.Mesh(this.bau.reh.geo, F.mat);
      m.frustumCulled = false;
      if (!k) {
        m.castShadow = m.receiveShadow = true;
        m.customDepthMaterial = F.tiefe;
        S.add(m);
      } else {
        m.layers.enable(1);
        this.spg.add(m);
      }
      return m;
    });
    S.add(this.spg);
    sun.layers.enable(1);
    this.hemi.layers.enable(1);
    wa.leeren();
    this.bau.reh.geo.instanceCount = n;
    F.art(this.bau.reh);
    this.sD = 1;
    this.sY = 1;
    await luft();
    /* Staub und Splitter unter den Füssen */
    const N = this.sn = mobile ? 200 : 600;
    this.sp = new Float32Array(N * 3).fill(-9);
    this.sv = new Float32Array(N * 3);
    this.sl = new Float32Array(N);
    this.si = 0;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('l', new THREE.BufferAttribute(this.sl, 1).setUsage(THREE.DynamicDrawUsage));
    this.staub = new THREE.Points(sg, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { c: { value: new THREE.Color() }, h: { value: 800 } },
      vertexShader: 'attribute float l; varying float a; uniform float h; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); a=l; gl_Position=projectionMatrix*m; gl_PointSize=clamp(h*.030/-m.z,1.,14.); }',
      fragmentShader: 'varying float a; uniform vec3 c; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c,smoothstep(.5,.25,d)*min(a*2.,1.)); }'
    }));
    this.staub.frustumCulled = false;
    this.staub.renderOrder = 5;
    S.add(this.staub);
    this.tiere = Array.from({ length: n }, (_, i) => ({
      T: new Tier(),
      g: null,
      z: (i - (n - 1) / 2) * SPUR,
      x: new Float64Array(11),
      y: new Float64Array(11),
      grau: 0,
      auf: 0,
      kon: new Float64Array(4)
    }));
    this.zu = rng(5);
    this.boden = 'bahn';
    this.nr = 1;
    this.runde = 0;
    this.x0 = 0;
    this.cx = 1.5;
    this.cv = 0;
    this.phase = 'warte';
    this.zeit = 0;
    this.rest = 0;
    this.rekord = 0;
    this.weit = 0;
    this.netze = null;
    this.versuche = 0;
    this.arbeiter();
    this.farben(1);
    this.ui();
    this.V = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
    this.E = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.45);
    const w0 = new Evolution(3);
    this.netze = this.tiere.map(() => {
      const z = new Float64Array(w0.m.length);
      for (let i = 0; i < z.length; i++) z[i] = w0.n();
      return w0.probe(z, 1.5);
    });
    this.neueRunde();
    if (reduce) {
      this.standbild = true;
    }
  }
  arbeiter() {
    const emp = ({ data: d }) => {
      if (d.nr !== this.nr) return;
      this.gen = d.gen;
      if (d.gen || this.runde > 1) this.netze = d.netze;
      this.versuche = d.versuche;
      this.weit = Math.max(this.weit, d.weit);
    };
    try {
      this.wk = new Worker(new URL('../core/lern-worker.js', import.meta.url), { type: 'module' });
      this.wk.onmessage = emp;
      this.wk.onerror = () => {
        this.wk = null;
      };
      this.wk.postMessage({ neu: true, saat: 1 + (Math.random() * 1e6 | 0), boden: this.boden, art: this.art, nr: this.nr });
    } catch {
      this.wk = null;
    }
  }
  ui() {
    const q = (s) => this.el.querySelector(s);
    this.aV = this.el.querySelectorAll('[data-versuche]');
    this.aW = this.el.querySelectorAll('[data-weit]');
    this.aR = q('[data-runde]');
    const setz = this.setz = (b, neu, selbst) => {
      if (selbst !== true) this.frei = 30;
      this.boden = b;
      this.nr++;
      this.weit = this.rekord = 0;
      this.runde = neu ? 0 : 2;
      this.el.querySelectorAll('[data-boden]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.boden === b));
      this.wk?.postMessage(neu ? { neu: true, saat: 1 + (Math.random() * 1e6 | 0), boden: b, art: this.art, nr: this.nr } : { boden: b, nr: this.nr });
      if (neu) {
        this.versuche = 0;
        const w0 = new Evolution(1 + (Math.random() * 1e6 | 0));
        this.netze = this.tiere.map(() => {
          const z = new Float64Array(w0.m.length);
          for (let i = 0; i < z.length; i++) z[i] = w0.n();
          return w0.probe(z, 1.5);
        });
      }
      this.phase = 'ende';
      this.zeit = 0;
      this.basis = neu ? 0 : this.gen || 0;
    };
    this.el.querySelectorAll('[data-tier]').forEach((b) => b.addEventListener('click', () => this.wechsle(b.dataset.tier)));
    this.el.querySelectorAll('[data-boden]').forEach((b) => b.addEventListener('click', () => setz(b.dataset.boden, false)));
    q('[data-vergessen]')?.addEventListener('click', () => setz(this.boden, true));
    q('[data-schubs]')?.addEventListener('click', () => this.tiere.forEach((a) => this.schubs(a, this.zu() < .5 ? -1 : 1)));
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('button,a,input,fieldset')) return;
      this.ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, this.camera);
      const p = this.ray.ray.intersectPlane(this.E, this.V);
      if (!p) return;
      if (this.boden === 'wasser') {
        this.wa.stoer(p.x, p.z, .17, .06);
        this.spritz(p.x, p.z, 14, 0, 1.5);
        this.stage.ton?.ping(320 + this.zu() * 120, .3, .08);
      }
      let b = null, m = 1.1;
      for (const a of this.tiere) {
        const d = Math.hypot(a.T.weg + this.x0 - p.x, (a.z - p.z) * 1.1);
        if (d < m) {
          m = d;
          b = a;
        }
      }
      if (b) this.schubs(b, b.T.weg + this.x0 > p.x ? 1 : -1);
    });
  }
  /* Das Kapitel flutet die Bahn beim Scrollen; ab der Bedienung entscheidet, wer davorsitzt */
  flut(p) {
    const z = p < .47 ? 'bahn' : p > .515 && p < .745 ? 'wasser' : null;
    if (!z || z === this.boden || this.ort === z) {
      if (z) this.ort = z;
      return;
    }
    this.ort = z;
    if ((z === 'wasser') === (this.boden === 'wasser')) return;
    this.setz(z, false, true);
    if (reduce && !(this.frei > 0)) {
      this.neueRunde();
      this.standbild = true;
    }
  }
  /* andere Tierart: neuer Körper, neues Hirn, alles beginnt von vorn */
  async wechsle(art) {
    if (art === this.wahl || (art === this.art && !this.wahl)) return;
    this.wahl = art;
    const zeig = (x) => this.el.querySelectorAll('[data-tier]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tier === x));
    zeig(art);
    try {
      this.bau[art] ??= await ladeTier(art);
    } catch {
      this.wahl = null;
      zeig(this.art);
      return;
    }
    if (this.wahl !== art) return;
    this.wahl = null;
    this.art = art;
    this.neuArt = true;
    this.ev = null;
    this.setz(this.boden, true);
  }
  koerper() {
    const k = this.bau[this.art];
    k.geo.instanceCount = this.n;
    this.netz.forEach((m) => (m.geometry = k.geo));
    this.fell.art(k);
    this.tiere.forEach((a) => {
      a.T = new Tier(this.art);
      a.m = null;
      a.g0 = null;
    });
    this.neuArt = false;
  }
  /* Wasserfläche nachführen: Wellen rechnen, Spiegelbild zeichnen */
  wasser(t, d, pointer) {
    const wa = this.wa;
    if (!wa.zeigen(this.nass, this.cx, t)) {
      this.leer = true;
      return;
    }
    if (this.leer) {
      this.leer = false;
      wa.leeren();
    }
    const z = this.zg ??= new THREE.Vector3(),
      v = Math.hypot(pointer.x - (this.px ?? pointer.x), pointer.y - (this.py ?? pointer.y));
    this.px = pointer.x;
    this.py = pointer.y;
    if (d && v > .002) {
      this.camera.updateMatrixWorld();
      this.ray.setFromCamera(pointer, this.camera);
      if (this.ray.ray.intersectPlane(this.E, z)) wa.stoer(z.x, z.z, .10, Math.min(.012, v * .5));
    } // der Mauszeiger zieht eine Spur
    if (d) wa.schritt(this.cx, d, (i) => {
      const a = this.tiere[i], T = a.T;
      return [T.x[0] + this.x0, T.x[1] + this.x0, a.z, clamp((.3 - (T.y[0] + T.y[1]) / 2) / .3) * a.auf];
    });
    else wa.jetzt.forEach((k, i) => {
      const a = this.tiere[i], T = a.T;
      k.set(T.x[0] + this.x0, T.x[1] + this.x0, a.z, 1);
    });
    this.fell.u.nurOben.value = 1;
    this.camera.updateMatrixWorld();
    wa.spiegeln(this.spg, this.camera, this.sun, this.hemi);
    this.fell.u.nurOben.value = 0;
  }
  /* ruhige Darstellung: nach einem Klick laufen sie eine Weile, sonst steht das Bild */
  get lebt() { return this.frei > 0; }
  schubs(a, r) {
    this.frei = 14;
    if (a.T.tot) return;
    const k = this.boden === 'mond' ? .75 : 1;
    a.T.stoss(r * 2.1 * k, 1.5 * k);
    this.stage.ton?.ping(170 + this.zu() * 60, .25, .12);
    if (this.boden === 'wasser') {
      this.wa.stoer(a.T.weg + this.x0, a.z, .30, .05);
      this.spritz(a.T.weg + this.x0, a.z, 24, r, 1.7);
    }
  }
  neueRunde() {
    if (this.neuArt) this.koerper();
    this.runde++;
    this.phase = 'bereit';
    this.zeit = 0;
    this.x0 = this.cx - 1.2;
    const N = this.netze;
    this.tiere.forEach((a, i) => {
      a.g = N[(i + this.n - (this.n >> 1) - 2) % this.n % N.length];
      a.erst = a.g === N[0] && this.runde > 1;
      a.T.start((this.zu() - .5) * .06, BODEN[this.boden]);
      a.x.set(a.T.x);
      a.y.set(a.T.y);
      a.grau = 0;
      a.auf = -i * .035;
      a.m = null;
      a.lebt = true;
    });
    this.gelaufen = 0;
    const ziel = PLAN[Math.min(this.runde, PLAN.length - 1)];
    if (!this.wk && this.runde > 1) {
      this.ev ??= new Evolution(7, 48, this.art);
      for (let k = 0; k < 3; k++) {
        const L = this.ev.generation(BODEN[this.boden], 3);
        this.netze = L.map((l) => l.g);
        this.versuche += this.ev.pop;
      }
    } // ohne Worker: kurz zwischen den Runden üben
    this.wk?.postMessage({ bis: (this.basis || 0) + ziel, an: true });
  }
  farben(k) {
    const B = this.boden,
      F = {
        bahn: [0x1a2e3d, 0x04080d, .10, 1, 0, 0, 3.7, 0xffe0c0, .7, .8, 0x8a4a2c],
        eis: [0x1d4354, 0x050d16, .25, 0, 1, 0, 2.6, 0xd8ecff, .7, .8, 0xcfe8f2],
        mond: [0x050506, 0x010102, 1, 0, 0, 1, 3.5, 0xffffff, .05, .26, 0x8b8782],
        wasser: [0x1f4c63, 0x050d18, .35, .42, 0, 0, 3.5, 0xffe2c4, .95, .85, 0xf2fafc]
      }[B],
      u = this.uF,
      C = this.fc ??= new THREE.Color();
    u.unten.value.lerp(C.set(F[0]), k);
    u.oben.value.lerp(C.set(F[1]), k);
    u.stern.value = lerp(u.stern.value, F[2], k);
    u.art.value.set(lerp(u.art.value.x, F[3], k), lerp(u.art.value.y, F[4], k), lerp(u.art.value.z, F[5], k));
    this.sun.intensity = lerp(this.sun.intensity, F[6], k);
    this.sun.color.lerp(C.set(F[7]), k);
    this.hemi.intensity = lerp(this.hemi.intensity, F[8], k);
    this.scene.environmentIntensity = lerp(this.scene.environmentIntensity, F[9], k);
    this.staub.material.uniforms.c.value.lerp(C.set(F[10]).multiplyScalar(.6), k);
    this.hemi.groundColor.lerp(C.set(B === 'wasser' ? 0x1fb4c4 : 0x5a3a2a), k);
    const nw = this.wa.u.nass.value, nz = B === 'wasser' ? 1 : 0;
    this.nass = Math.abs(nw - nz) < .004 ? nz : lerp(nw, nz, k);
    this.spg.visible = u.art.value.y > .02 && this.nass < .02;
    this.bm.envMapIntensity = lerp(.8, .12, u.art.value.y);
  }
  onresize(w, h) {
    this.wa.groesse(this.stage.W, this.stage.H);
    this.staub.material.uniforms.h.value = h * this.stage.scale / (2 * Math.tan(this.camera.fov * Math.PI / 360));
  }
  schritt() {
    const B = BODEN[this.boden];
    for (const a of this.tiere) {
      a.x.set(a.T.x);
      a.y.set(a.T.y);
      if (a.T.tot) {
        if (a.lebt) {
          a.lebt = false;
        }
        a.g0 ??= new Float64Array(a.g.length);
        a.T.schritt(a.g0, B);
      } else a.T.schritt(this.phase === 'lauf' ? a.g : (a.g0 ??= new Float64Array(a.g.length)), B);
      const T = a.T;
      if (B.tief) {
        this.nassSchritt(a, T);
        continue;
      }
      for (let l = 0; l < 4; l++) {
        const f = 4 + l * 2;
        if (T.kon[l] && !a.kon[l]) {
          const v = -(T.y[f] - a.y[f]) / STEP + Math.abs(T.vx[0]);
          if (v > 1.2) this.spritz(T.x[f] + this.x0, a.z + (l & 1 ? .1 : -.1), Math.min(4, 1 + v | 0), T.vx[0]);
        }
        a.kon[l] = T.kon[l];
      }
    }
  }
  /* im Wasser: Tritte wühlen auf, was die Oberfläche durchbricht, spritzt */
  nassSchritt(a, T) {
    for (let l = 0; l < 4; l++) {
      const f = 4 + l * 2,
        y = T.y[f],
        v = Math.hypot(T.vx[f], T.vy[f]),
        x = T.x[f] + this.x0,
        z = a.z + (l & 1 ? .09 : -.09);
      if (v < 1.2) continue;
      if (y > -.03 !== a.y[f] > -.03) {
        this.spritz(x, z, Math.min(6, 1 + v | 0), T.vx[0], .55 + v * .16);
        this.wa.stoer(x, z, .08, Math.min(.022, v * .006));
      } else if (y > -.42 && this.zu() < .22) this.wa.stoer(x, z, .11, Math.min(.012, v * .0028) * (1 + y * 1.8));
    }
    const v = (T.vy[0] + T.vy[1]) / 2, m = (T.y[0] + T.y[1]) / 2, p = v < -.8 && m < .12;
    if (p && !a.platsch) {
      this.spritz(T.weg + this.x0, a.z, 16, T.vx[0], 1.4);
      this.wa.stoer(T.weg + this.x0, a.z, .28, .045);
    }
    a.platsch = p;
  }
  spritz(x, z, n, v, k = 1) {
    const r = this.zu;
    for (let k = 0; k < n; k++) {
      const i = this.si++ % this.sn;
      this.sp.set([x, .02, z + (r() - .5) * .08], i * 3);
      this.sv.set([((r() - .6) * .9 - v * .10) * k, (.5 + r() * 1.1) * k, (r() - .5) * .8 * k], i * 3);
      this.sl[i] = 1;
    }
  }
  update({ p, dt, t, pointer, vis }) {
    if (vis > .3) this.flut(p);
    const nassan = this.boden === 'wasser';
    if (reduce && this.frei > 0) this.frei -= dt;
    const still = reduce && !(this.frei > 0), u = this.uF, d = still ? 0 : dt;
    this.zeit += d;
    if (this.standbild) {
      this.standbild = false;
      this.phase = 'lauf';
      for (let i = 0; i < 40; i++) this.schritt();
    }
    this.farben(still ? 1 : 1 - Math.exp(-d * 2.6));
    /* Runde: aufstellen, rennen, abräumen */
    if (this.phase === 'bereit' && this.zeit > (this.runde < 3 ? 1.0 : .8)) { this.phase = 'lauf'; this.zeit = 0; }
    if (this.phase === 'lauf' && !still) {
      this.rest += Math.min(d, .05);
      let n = 0;
      while (this.rest >= STEP && n++ < 4) {
        this.rest -= STEP;
        this.schritt();
      }
      const leb = this.tiere.filter((a) => !a.T.tot).length;
      if (!leb) this.aus = (this.aus || 0) + d;
      else this.aus = 0;
      if (this.aus > 1.1 || this.zeit > (this.runde < 2 ? 5 : this.runde < 5 ? 6.5 : 10)) {
        this.phase = 'ende';
        this.zeit = 0;
        this.aus = 0;
      }
    }
    if (this.phase === 'bereit' && nassan && !still) {
      this.rest += Math.min(d, .05);
      let n = 0;
      while (this.rest >= STEP && n++ < 4) {
        this.rest -= STEP;
        this.schritt();
      }
      for (const a of this.tiere) {
        a.T.t = a.T.ph = a.T.arbeit = 0;
      }
    } // treiben, bis es losgeht
    if (this.phase === 'ende' && this.zeit > .45) this.neueRunde();
    for (const a of this.tiere) {
      if (a.T.t > .5) this.rekord = Math.max(this.rekord, a.T.weg);
    }
    u.x0.value = this.x0;
    u.sicht.value = damp(u.sicht.value, this.phase === 'ende' ? 0 : 1, this.phase === 'ende' ? 9 : 2.4, still ? 9 : d);
    u.rekord.value = this.rekord;
    u.t.value = t;
    /* Tiere zeichnen, zwischen zwei Rechenschritten gemittelt */
    const al = this.phase === 'lauf' || (this.phase === 'bereit' && nassan && !still) ? clamp(this.rest / STEP) : 1,
      F = this.fell,
      KB = this.bau[this.neuArt ? this.fellArt : this.art],
      vorn = [];
    this.fellArt = KB.art;
    this.tiere.forEach((a, i) => {
      const T = a.T, X = (k) => lerp(a.x[k], T.x[k], al) + this.x0, Y = (k) => lerp(a.y[k], T.y[k], al);
      if (this.phase === 'ende') a.auf = damp(a.auf, 0, 12, d);
      else a.auf = Math.min(1, a.auf + d * 2.6 + (still ? 1 : 0));
      const f = clamp(a.auf), s = f * f * (3 - 2 * f) * (1 + Math.sin(f * Math.PI) * .12) + 1e-3;
      a.grau = damp(a.grau, T.tot && this.phase === 'lauf' ? 1 : 0, 3, d);
      const mx = haltung(F.daten, i, KB, a, X, Y, s, d, still);
      vorn.push(T.tot ? mx - 3 : mx);
    });
    F.stell.needsUpdate = true;
    const G = BODEN[this.boden].g;
    for (let i = 0; i < this.sn; i++) if (this.sl[i] > 0) {
      this.sl[i] = Math.max(0, this.sl[i] - d * (G < 3 ? .55 : 1.5));
      const k = i * 3;
      this.sv[k + 1] -= G * d;
      for (let j = 0; j < 3; j++) this.sp[k + j] += this.sv[k + j] * d;
      if (nassan && this.sp[k + 1] < 0) {
        this.sl[i] = 0;
        this.sp[k + 1] = -9;
        if (this.zu() < .5) this.wa.stoer(this.sp[k], this.sp[k + 2], .045, .006);
      } else if (!nassan && this.sp[k + 1] < .01) {
        this.sp[k + 1] = .01;
        this.sv[k] *= .5;
        this.sv[k + 1] *= -.2;
        this.sv[k + 2] *= .5;
      }
    }
    this.staub.geometry.attributes.position.needsUpdate = this.staub.geometry.attributes.l.needsUpdate = true;
    /* Kamera begleitet die Spitzengruppe */
    vorn.sort((a, b) => b - a);
    const zx = Math.max(this.x0 + 1.2, vorn[0] * .4 + vorn[2] * .35 + vorn[4] * .25 + .5);
    this.cx = still ? zx : Math.max(this.cx, damp(this.cx, zx, 2.6, d) + 0);
    if (!still && this.cx > zx + .4) this.cx = damp(this.cx, zx, 1.2, d);
    {
      const Z = SICHT[this.art];
      this.sD = damp(this.sD, Z[0], 2.4, still ? 9 : d);
      this.sY = damp(this.sY, nassan ? Z[4] : Z[1], 2.4, still ? 9 : d);
      this.sX = damp(this.sX || 0, this.breit ? Z[3] : 0, 2.4, still ? 9 : d);
      this.E.constant = nassan ? -.05 : -Z[2];
    }
    const K = [[0, .62, .16, 9.2, .55], [.20, .50, .20, 9.8, .55], [.34, .95, .15, 10.4, .55], [.47, .50, .26, 11.0, .5], [.60, .66, .30, 8.4, .5], [.72, .48, .33, 9.2, .45], [.82, .38, .34, 11.8, .4], [1, .30, .36, 12.8, .3]];
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i],
      b = K[i + 1],
      k = smooth(a[0], b[0], p),
      az = lerp(a[1], b[1], k) + pointer.x * .30,
      el = Math.max(.05, lerp(a[2], b[2], k) - pointer.y * .10),
      D = lerp(a[3], b[3], k) * (this.breit ? 1 : 1.45) * this.sD,
      ty = lerp(a[4], b[4], k) * this.sY,
      C = this.camera;
    const bx = this.cx - this.sX;
    C.position.set(bx + Math.sin(az) * Math.cos(el) * D, ty + Math.sin(el) * D, Math.cos(az) * Math.cos(el) * D + 1.4);
    C.lookAt(bx, ty, .3);
    this.him.position.copy(C.position);
    this.bod.position.set(Math.round(this.cx / 10) * 10, -TIEFE * smooth(0, .85, this.nass), 0);
    this.wasser(t, still ? 0 : d, pointer);
    this.sun.target.position.set(this.cx, 0, 0);
    this.sun.position.set(this.cx - 7, this.boden === 'mond' ? 6 : 9, 9);
    /* Zähler */
    const v = zahl(this.versuche);
    if (v !== this.lv) {
      this.lv = v;
      this.aV.forEach((e) => (e.textContent = v));
    }
    const w = zahl(Math.max(0, this.rekord), 1);
    if (w !== this.lw) {
      this.lw = w;
      this.aW.forEach((e) => (e.textContent = w));
    }
    if (this.aR && this.lr !== this.runde) {
      this.lr = this.runde;
      this.aR.textContent = this.runde;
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
  }
}
