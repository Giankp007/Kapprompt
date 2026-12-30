/* 04 Ein Raum, der zuhört. Licht in vier Gruppen vorberechnet (Pfadverfolgung), hier live gemischt. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Welt, textur } from '../core/welt.js';
import { L, t } from '../core/sprache.js';
import { VERSTEHT, glatt } from '../core/raumsprache.js';
import { gunzip, url, lerp, clamp, damp, smooth, mobile, rng, reduce, luft } from '../core/util.js';

/* Grundfarbe, Textur, Mittelwert der Textur, Rauheit, Kachelgrösse in Metern, eigene Farbe der Textur behalten */
const MAT = {
  boden: { f: [.42, .27, .16], t: 'boden', m: [.300, .165, .073], r: .42, k: 1.6, ton: 1, n: .8 }, eiche: { f: [.50, .34, .20], t: 'eiche', m: [.367, .215, .097], r: .55, k: 1.3, ton: 1, n: .8 },
  wolle: { f: [.62, .58, .52], t: 'wolle', m: [.246, .207, .166], r: .95, k: .55, ton: 0, n: 1.3 }, beton: { f: [.42, .42, .41], t: 'beton', m: [.148, .127, .098], r: .8, k: 2.2, ton: .15, n: .8 },
  leder: { f: [.23, .11, .05], t: 'leder', m: [.081, .023, .003], r: .5, k: .7, ton: .3, n: .7 }, teppich: { f: [.70, .66, .58], t: 'teppich', m: [.82, .659, .511], r: 1, k: .7, ton: 0, n: 1.4 },
  leinen: { f: [.60, .30, .18], t: 'leinen', m: [.292, .418, .624], r: .95, k: .4, ton: 0, n: 1 }, stahl: { f: [.03, .03, .035], r: .45, me: .6 }, stein: { f: [.13, .14, .15], r: .6 }, putz: { f: [.74, .72, .68], r: .95 }, blatt: { f: [.10, .17, .07], r: .55 }, messing: { f: [.62, .42, .16], r: .28, me: 1 },
  papier: { f: [.86, .80, .68], r: .9 }, keramik: { f: [.78, .76, .72], r: .35 }, dunkel: { f: [.05, .055, .06], r: .5 }, buch: { f: [.30, .12, .08], r: .8 }, glut: { f: [.02, .01, .01], r: 1 }, bild: { f: [.5, .5, .5], r: .8 },
};
const FARBEN = {
  rot: [.46, .045, .035],
  weinrot: [.22, .02, .035],
  blau: [.045, .13, .38],
  dunkelblau: [.035, .085, .23],
  hellblau: [.32, .52, .68],
  grün: [.06, .22, .10],
  dunkelgrün: [.025, .10, .055],
  olive: [.20, .21, .07],
  gelb: [.72, .47, .06],
  senf: [.55, .33, .05],
  orange: [.68, .20, .035],
  schwarz: [.022, .023, .026],
  weiss: [.80, .79, .76],
  grau: [.28, .29, .30],
  anthrazit: [.06, .065, .07],
  beige: [.60, .50, .38],
  braun: [.20, .10, .05],
  rosa: [.68, .33, .35],
  pink: [.70, .09, .28],
  violett: [.21, .07, .34],
  lila: [.30, .15, .42],
  türkis: [.05, .36, .36],
  creme: [.76, .69, .56]
};
const WORT = { wolle: 'Sofa', boden: 'Boden|Raum', putz: 'Wände', teppich: 'Teppich', leinen: 'Kissen', leder: 'Sessel' };
/* Flammen und Lampen: Farbe des Lichts */
const FEUER = {
  orange: [1, .44, .16],
  rot: [1.25, .10, .05],
  gelb: [1.05, .66, .12],
  grün: [.20, 1.15, .30],
  türkis: [.08, .95, 1.0],
  blau: [.12, .42, 1.6],
  violett: [.72, .20, 1.7],
  pink: [1.35, .16, .62],
  weiss: [1, .92, .84]
},
  LICHT = { ...FEUER, warm: [1, .72, .45], orange: [1.05, .46, .14], weiss: [.92, .93, .95] };
const FLAMME = {
  lila: 'violett',
  rosa: 'pink',
  hellblau: 'blau',
  dunkelblau: 'blau',
  dunkelgrün: 'grün',
  olive: 'grün',
  weinrot: 'rot',
  senf: 'gelb',
  creme: 'warm',
  beige: 'warm'
}; // was als Licht nächstverwandt ist
const STOFF = {
  rot: 'wie mit Strontium',
  grün: 'wie mit Borsäure',
  blau: 'wie mit Kupferchlorid',
  violett: 'wie mit Kalium',
  gelb: 'wie mit Kochsalz'
}; // Flammenfärbung aus dem Chemieunterricht
/* Tageszeiten: Anteile der Lichtgruppen, Tönung, Belichtung, Blick aus dem Fenster */
const ZEIT = {
  morgen: { tag: .55, abend: .7, tt: [1.06, .92, .80], at: [1, .84, .76], ex: 1.15, b: [.55, .45, 0], n: 0 },
  tag: { tag: 1, abend: 0, tt: [1, 1, 1], at: [1, 1, 1], ex: 1.12, b: [1, 0, 0], n: 0 },
  abend: { tag: 0, abend: .95, tt: [1, 1, 1], at: [1, .82, .86], ex: 1.12, b: [0, 1, 0], n: .1 },
  nacht: { tag: 0, abend: .12, tt: [1, 1, 1], at: [.45, .68, 1.25], ex: 1.5, b: [0, 0, 1], n: 1 }
};

export class Raum extends Welt {
  async init() {
    this.shift = 0;
    this.camera.fov = 40;
    this.camera.near = .1;
    this.camera.far = 60;
    this.look = { exposure: .7, bloom: .32, radius: .7, threshold: 1.5, vig: .5, sat: 1.04 };
    this.scene.background = new THREE.Color(0x020304);
    const R = this.stage.renderer,
      lade = (n, srgb, kachel) => textur('raum/' + n + '.webp', srgb, !!kachel).then((t) => {
        if (kachel) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 8;
        } else t.anisotropy = 4;
        return t;
      });
    const mitT = Object.values(MAT).filter((m) => m.t),
      [glb, lt, la, lw, bt, ba, bn, ...tx] = await Promise.all([gunzip('raum/raum.bin').then((b) => new GLTFLoader().parseAsync(b, '')), lade('raum-tag'), lade('raum-abend'), lade('raum-warm'), lade('blick-tag', 1), lade('blick-abend', 1), lade('blick-nacht', 1), ...mitT.flatMap((m) => [lade('t-' + m.t, 1, 1), lade('n-' + m.t, 0, 1)])]);
    this.texturen = [lt, la, lw];
    mitT.forEach((m, i) => {
      m.map = tx[i * 2];
      m.nrm = tx[i * 2 + 1];
    });
    const U = this.U = {
      lt: { value: lt },
      la: { value: la },
      lw: { value: lw },
      wt: { value: new THREE.Vector3(1, 1, 1) },
      wa: { value: new THREE.Vector3() },
      wl: { value: 0 },
      wf: { value: 0 },
      fc: { value: new THREE.Vector3(...FEUER.orange) },
      lc: { value: new THREE.Vector3(...LICHT.warm) },
      t: { value: 0 },
      spieg: { value: 1 }
    };
    const LM = /* glsl */`
      vec3 e_t=pow(texture2D(lt,vLm).rgb,vec3(2.2))*8., e_a=pow(texture2D(la,vLm).rgb,vec3(2.2))*4.; vec2 e_w=pow(texture2D(lw,vLm).rg,vec2(2.2))*vec2(6.,3.);
      vec3 dF=normalize(vec3(-.75,1.5,-3.)-vWp), dL=normalize(vec3(.3,1.85,-.4)-vWp), dK=normalize(vec3(2.6,.86,-1.3)-vWp); vec3 nW=inverseTransformDirection(normal,viewMatrix), gW=inverseTransformDirection(nonPerturbedNormal,viewMatrix), dn=nW-gW;
      vec3 licht=(e_t*wt+e_a*wa)*max(.25,1.+dot(dn,dF)*1.35)+lc*e_w.x*wl*max(.25,1.+dot(dn,dL)*1.2)+fc*e_w.y*wf*max(.25,1.+dot(dn,dK)*1.4);
      irradiance+=licht*PI; float hl=dot(licht,vec3(.3,.5,.2)); vec3 sp=getIBLRadiance(geometryViewDir,normal,material.roughness); radiance+=sp*(licht/(hl+.05)*.5+.5)*min(hl*1.6,1.6)*spieg;`;
    this.mats = {};
    const vs = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vLm; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLm=uv1; vWp=(modelMatrix*vec4(position,1.)).xyz;');
    };
    const bau = (n) => {
      const d = MAT[n],
        m = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: d.r,
          metalness: d.me || 0,
          side: ['blatt', 'papier', 'leinen'].includes(n) ? THREE.DoubleSide : THREE.FrontSide
        });
      if (d.t) {
        m.map = d.map;
        m.normalMap = d.nrm;
        m.normalScale.setScalar(d.n);
        d.map.repeat.setScalar(1 / d.k);
        d.nrm.repeat.setScalar(1 / d.k);
      }
      const u = {
        ...U,
        grund: { value: new THREE.Vector3(...d.f) },
        mittel: { value: new THREE.Vector3(...(d.m || [1, 1, 1])) },
        ton: { value: d.ton ?? 1 }
      };
      this.mats[n] = { m, u, ziel: new THREE.Vector3(...d.f), norm: new THREE.Vector3(...d.f), ton: d.ton ?? 1 };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        vs(sh);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLm; varying vec3 vWp; uniform sampler2D lt,la,lw; uniform vec3 wt,wa,grund,mittel,fc,lc; uniform float wl,wf,t,spieg,ton;').replace('#include <map_fragment>', d.t ? 'vec3 tx=texture2D(map,vMapUv).rgb/mittel; tx=mix(vec3(dot(tx,vec3(.33))),tx,ton); diffuseColor.rgb=tx*grund;' : n === 'bild' ? '#ifdef USE_MAP\ndiffuseColor.rgb=texture2D(map,vMapUv).rgb;\n#endif' : 'diffuseColor.rgb=grund;').replace('#include <lights_fragment_maps>', LM)
          .replace('#include <emissivemap_fragment>', n === 'papier' ? 'totalEmissiveRadiance+=lc*vec3(1.,.89,.73)*wl*(vWp.y>1.4?2.3:.0);' : n === 'glut' ? 'float gl=.5+.5*sin(vWp.x*61.+t*1.7)*sin(vWp.z*53.-t*1.3)*sin(vWp.y*90.); totalEmissiveRadiance+=fc*fc*vec3(3.4,3.2,3.4)*wf*gl*gl*2.;' : '');
      };
      m.customProgramCacheKey = () => n + (d.t ? 't' : '');
      return m;
    };
    const gemalt = await this.bild();
    const g = this.gr = glb.scene;
    const weg = [];
    g.traverse((o) => {
      if (!o.isMesh) return;
      const n = o.material.name, m = bau(n);
      if (n === 'bild') m.map = gemalt;
      o.material = m;
      weg.push(o);
    });
    this.scene.add(g);
    this.teile = weg;
    /* Blick aus dem Fenster: unendlich weit weg, wandert mit der Kamera */
    this.uF = {
      a: { value: bt },
      b: { value: ba },
      c: { value: bn },
      w: { value: new THREE.Vector3(1, 0, 0) },
      schnee: { value: 0 },
      wolk: { value: 0 },
      regen: { value: 0 },
      blitz: { value: 0 },
      bs: { value: 0 },
      hell: { value: 1 },
      t: U.t,
      nacht: { value: 0 }
    };
    const f = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3), new THREE.ShaderMaterial({
      uniforms: this.uF,
      vertexShader: 'varying vec3 d; varying vec2 q; void main(){ vec4 w=modelMatrix*vec4(position,1.); d=w.xyz-cameraPosition; q=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 d; varying vec2 q; uniform sampler2D a,b,c; uniform vec3 w; uniform float schnee,wolk,regen,blitz,bs,hell,t,nacht; float h1(vec2 p){ vec3 v=fract(vec3(p.xyx)*.1031); v+=dot(v,v.yzx+33.33); return fract((v.x+v.y)*v.z); }
      float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(vec2(i,3.7)),h1(vec2(i+1.,3.7)),f)-.5; }
      vec3 blick(vec2 r, float un){ vec2 u=vec2((r.x+.175)/.90+.5, .5-(r.y-.005)/.428); u=clamp(u,.002,.998); return texture2D(a,u,un).rgb*w.x*1.75+texture2D(b,u,un).rgb*w.y*2.1+texture2D(c,u,un).rgb*w.z*.34; }
      /* Tropfen, die an der Scheibe hinunterlaufen: xy = Ablenkung des Blicks, z = freie Bahn */
      vec3 bahn(vec2 p, float s, float k){ vec2 z=p*vec2(s,s*.24); float sp=floor(z.x), v=h1(vec2(sp,k)); z.y+=t*(.10+.16*v)+v*17.; vec2 id=floor(z), g=vec2(fract(z.x)-.5,fract(z.y)); float n=h1(id+k*7.); if(n<.38) return vec3(0.); float T=t*(.5+n*.7)+n*40., y=.42+.34*sin(T+sin(T+sin(T)*.5)), x=(n-.69)*1.1+sin(p.y*23.+n*30.)*.07;
        vec2 e=(g-vec2(x,y))*vec2(1.,4.17); e.y*=e.y>0.?.72:1.05; float l=length(e), gr=.11+.07*h1(id+k), m=smoothstep(gr,gr*.72,l); float oben=step(y,g.y)*smoothstep(1.,y,g.y), sp2=smoothstep(.075*sqrt(max(oben,0.))+.012,.0,abs(g.x-x))*oben;
        float pr=fract(g.y*13.+n*5.)-.5; vec2 e2=vec2(g.x-x-sin(floor(g.y*13.)*9.)*.02,pr*4.17/13.); float m2=smoothstep(.052,.030,length(e2))*oben*step(gr*.4,g.y-y); return vec3(e/gr*m+e2/.052*m2*.8, max(m,max(m2,sp2*.8))); }
      vec3 perlen(vec2 p, float s){ vec2 z=p*s, id=floor(z), g=fract(z)-.5; float n=h1(id), n2=h1(id+9.1); vec2 e=g-(vec2(n,n2)-.5)*.6; float le=fract(t*.05*(.5+n)+n2), r=.05+.22*n2*n2; r*=smoothstep(0.,.08,le)*smoothstep(1.,.86,le)*step(.35,n); float l=length(e); float m=smoothstep(r,r*.65,l)*step(.001,r); return vec3(e/max(r,.001)*m,m); }
      void main(){ vec2 r=d.xy/-d.z; vec3 tr=vec3(0.); float klar=1.; if(regen>.01){ tr=bahn(q,9.,1.)+bahn(q+3.7,15.,2.)*.9; vec3 p1=perlen(q,34.)+perlen(q+1.3,62.)*.8; tr+=p1*(1.-clamp(tr.z,0.,1.)); klar=clamp(tr.z,0.,1.); r-=tr.xy*.060*regen; }
      vec3 x=mix(blick(r,0.),blick(r,3.2)*.5+blick(r+vec2(.006,.004),3.6)*.5,regen*(1.-klar)*.85); float l=dot(x,vec3(.3,.5,.2)); float me=dot(vec3(1.25,.52,.045),w); x=mix(x,vec3(l*.35+me*.52)*vec3(.94,.98,1.05),wolk*mix(.92,.62,regen)); x*=mix(vec3(1.),vec3(.40,.47,.56),regen);
      if(regen>.01){ float s=0.; for(int k=0;k<4;k++){ float i=float(k); vec2 z=vec2(r.x+r.y*(.05+.015*i),r.y)*vec2(120.+i*70.,1.5+i*.8); float sp=floor(z.x), o=h1(vec2(sp,i)); z.y+=t*(4.6+i*.7+o*1.5)+o*19.; float y=fract(z.y), o2=h1(vec2(sp,floor(z.y)+i*5.)); s+=smoothstep(.30,.04,abs(fract(z.x)-.5))*smoothstep(0.,.04,y)*smoothstep(.30,.05,y)*step(.52,o2)*(.8-i*.10); } x+=vec3(.80,.92,1.05)*s*regen*(me*.13+.010+blitz*.10); x+=vec3(.86,.94,1.)*klar*max(0.,tr.y)*regen*(me*.10+.02); }
      if(blitz>.002){ x+=vec3(.55,.66,1.)*blitz*(.10+.55*smoothstep(-.05,.18,r.y))*(1.+x*3.); float y=r.y, px=(h1(vec2(bs,1.))-.62)*.62+n1(y*26.+bs*9.)*.085+n1(y*83.+bs*5.)*.028+n1(y*240.+bs)*.010; float dd=abs(r.x-px), fu=smoothstep(.0,.04,y); x+=vec3(.75,.82,1.)*blitz*fu*(.0011/(dd+.0006)+.010/(dd+.03)); float ax=px+(.12-y)*(.5+h1(vec2(bs,4.))*.9)*step(y,.12)+n1(y*110.+bs*3.)*.016; x+=vec3(.7,.8,1.)*blitz*fu*step(y,.12)*.00045/(abs(r.x-ax)+.0007); }
      if(schnee>.01){ float s=0.; for(int k=0;k<4;k++){ float i=float(k), sc=5.+i*4.; vec2 z=(k<2?q*1.1:r*7.)*sc*.55; z.y+=t*(1.1+i*.3); z.x+=sin(t*.6+i*2.+q.y*2.)*.35+t*.2; vec2 e=floor(z), g=fract(z)-.5; float o=h1(e+i*17.); s+=smoothstep(.12,.02,length(g-(vec2(h1(e+3.),h1(e+7.))-.5)*.6))*step(.4,o)*(.9-i*.12); } x+=vec3(.9,.95,1.)*s*schnee*(me*.7+.10); } gl_FragColor=vec4(x*hell,1.); }`
    }));
    f.position.set(-.75, 1.45, -3.42);
    this.scene.add(f);
    /* Feuer */
    this.feuer = new THREE.Mesh(new THREE.PlaneGeometry(.74, .66), new THREE.ShaderMaterial({
      uniforms: { t: U.t, k: U.wf, fc: U.fc },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 v; void main(){ v=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-c.xyz)); gl_Position=projectionMatrix*viewMatrix*vec4(c.xyz+r*position.x+vec3(0.,position.y,0.),1.); }',
      fragmentShader: 'varying vec2 v; uniform vec3 fc; uniform float t,k; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ vec2 p=vec2((v.x-.5)*2.,v.y); float w=n(vec2(p.x*2.,p.y*2.-t*1.5))-.5; p.x+=w*.42*p.y; float f=0.; for(int i=0;i<4;i++){ float o=float(i)*.36-.54, hh=.42+.36*n(vec2(t*1.3+float(i)*9.,float(i)))-abs(o)*.25; vec2 q=vec2((p.x-o)/(.24*(1.-p.y/hh*.85)+.001),p.y/hh); float z=n(vec2(p.x*7.+o*9.,p.y*4.6-t*3.1))*.7+n(vec2(p.x*15.,p.y*9.-t*4.7))*.3; float a=(1.-q.x*q.x)*step(q.y,1.)*(1.-q.y)*1.5; f=max(f,smoothstep(.20,.85,a+z*.55-.18)*smoothstep(0.,.10,p.y)); } f*=smoothstep(1.,.75,abs(v.x-.5)*2.); vec3 c=mix(fc*fc*vec3(1.4,.85,.6),fc*vec3(3.0,3.0,2.0)+vec3(.6,.35,.08),smoothstep(.25,1.,f)); gl_FragColor=vec4(c*f*k*1.15,1.); }'
    }));
    this.feuer.position.set(2.70, .99, -1.40);
    this.feuer.renderOrder = 5;
    this.scene.add(this.feuer);
    /* Staub im Licht */
    const r = rng(3), sn = mobile ? 80 : 260, sp = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) sp.set([-3 + r() * 5, .2 + r() * 2.3, -2.6 + r() * 4], i * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.staub = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: { t: U.t, k: { value: 1 }, h: { value: 900 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float t,h; varying float a; void main(){ vec3 p=position+vec3(sin(t*.11+position.y*9.),sin(t*.09+position.x*7.),cos(t*.1+position.z*8.))*.16; vec4 m=viewMatrix*vec4(p,1.); a=.4+.6*sin(t*.7+position.x*40.); gl_PointSize=h*.0042/-m.z; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'uniform float k; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.92,.8)*smoothstep(1.,0.,d)*a*a*k*.32,1.); }'
    }));
    this.scene.add(this.staub);
    this.z = {
      tag: 1,
      abend: 0,
      tt: [1, 1, 1],
      at: [1, 1, 1],
      ex: 1.12,
      b: [1, 0, 0],
      n: 0,
      lampen: 0,
      feuer: 0,
      schnee: 0,
      wolk: 0,
      regen: 0,
      fc: FEUER.orange,
      lc: LICHT.warm
    };
    this.w = null;
    this.bl = 0;
    this.bn = 5;
    this.flack = 1;
    /* Umgebung für Spiegelungen: der Raum selbst, einmal rundum fotografiert */
    const vor = new THREE.Scene();
    vor.background = new THREE.Color(0x15181a);
    const box = (x, y, z, w, h, c, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 1.1, 0);
      vor.add(m);
    };
    box(-.75, 1.45, -3, 4.6, 2.2, 0xdfeaf2, 2.6);
    box(0, 2.8, 0, 7, 6, 0xb9ab98, .5);
    box(0, 0, 0, 7, 6, 0x6a4a30, .45);
    box(-4, 1.4, 0, 6, 2.6, 0xa39c90, .35);
    box(4, 1.4, 0, 6, 2.6, 0x9a9488, .35);
    box(0, 1.4, 4.5, 7, 2.6, 0x8d857a, .25);
    box(2.6, .9, -1.3, .5, .5, 0xff8a40, 1.6);
    const pm = new THREE.PMREMGenerator(R);
    this.scene.environment = pm.fromScene(vor, .01).texture;
    pm.dispose();
    this.ui();
  }
  /* Bild an der Wand: Höhenlinien des Gipfels */
  async bild() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 704;
    const g = c.getContext('2d');
    g.fillStyle = '#d9d2c4';
    g.fillRect(0, 0, 1024, 704);
    g.fillStyle = '#e8e3d8';
    g.fillRect(58, 58, 908, 588);
    g.save();
    g.beginPath();
    g.rect(58, 58, 908, 588);
    g.clip();
    const H = (x, y) => {
      const a = Math.atan2(y - 330, x - 560),
        d = Math.hypot(x - 560, (y - 330) * 1.15) / 330,
        grat = Math.pow(Math.abs(Math.cos(a * 2 + .5)), 3) * .22;
      return 1.1 - d * (1.05 - grat) + .035 * Math.sin(x * .021 + y * .013) + .02 * Math.sin(y * .043 - x * .017);
    };
    const st = 6;
    for (let l = 0; l < 22; l++) {
      await luft();
      const v = -.55 + l * .073;
      g.beginPath();
      g.lineWidth = l % 5 ? 1.7 : 3.6;
      g.strokeStyle = l > 17 ? '#c2532b' : '#2b3a42';
      for (let y = 40; y < 664; y += st) for (let x = 40; x < 984; x += st) {
        const a = H(x, y) - v, b = H(x + st, y) - v, d = H(x, y + st) - v, e = H(x + st, y + st) - v, p = [];
        if (a * b < 0) p.push([x + st * a / (a - b), y]);
        if (d * e < 0) p.push([x + st * d / (d - e), y + st]);
        if (a * d < 0) p.push([x, y + st * a / (a - d)]);
        if (b * e < 0) p.push([x + st, y + st * b / (b - e)]);
        if (p.length >= 2) {
          g.moveTo(...p[0]);
          g.lineTo(...p[1]);
        }
      }
      g.stroke();
    }
    g.restore();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  ui() {
    const el = this.el, f = el.querySelector('[data-raumform]'), i = f.querySelector('input');
    this.aw = el.querySelector('[data-raumantwort]');
    const sag = (r) => {
      this.aw.textContent = r;
      if (r) this.stage.ton?.ping(494, .8, .07);
      this.zeige();
    };
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      sag(this.hoere(i.value));
      i.select();
    });
    const css = ([r, g, b]) => {
      const k = (v) => Math.round(255 * Math.min(1, v) ** (1 / 2.2));
      return `rgb(${k(r)},${k(g)},${k(b)})`;
    },
      topf = (c) => {
        const m = Math.max(...c);
        return css(c.map((v) => v / m * .95));
      };
    for (const s of el.querySelectorAll('[data-farben]')) {
      const art = s.dataset.farben;
      for (const n of s.dataset.liste.split(' ')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.setz = `${art}:${n}`;
        b.className = n === 'aus' ? '' : 'topf';
        if (n === 'aus') b.textContent = t('aus');
        else {
          b.style.setProperty('--f', art === 'feuer' ? topf(FEUER[n]) : art === 'lampen' ? topf(LICHT[n]) : n === 'normal' ? css(MAT[art].f) : css(FARBEN[n]));
          b.title = t(n === 'normal' ? 'wie am Anfang' : n);
          b.setAttribute('aria-label', b.title);
        }
        s.append(b);
      }
    }
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-setz]');
      if (!b) return;
      if (b.dataset.setz === 'zufall') sag(this.zufall());
      else if (b.dataset.setz === 'neu') {
        this.w = null;
        sag(t('Alles wieder wie am Anfang.'));
      } else sag(this.setz(...b.dataset.setz.split(':')));
    });
    this.zeige();
    if (!reduce) {
      const V = ['Gewitter, Feuer blau', 'Schneenacht, Sofa grün, Feuer an', 'Regen am Abend, Lampen rosa', 'Morgen, Nebel, Boden hell', 'Mitternacht, Lampen aus, nur Feuer', 'gemütlich, Kissen rot'].map((x) => t(x));
      let k = 0;
      setInterval(() => {
        if (!i.value && document.activeElement !== i) i.placeholder = V[++k % V.length];
      }, 3200);
    }
  }
  stand() {
    return this.w ||= { zeit: 'abend', wetter: 'klar', lampen: 1, feuer: 1, ff: 'orange', lf: 'warm', farben: {}, name: {} };
  }
  setz(art, n) {
    const w = this.stand();
    if (art === 'zeit') {
      w.zeit = n;
      w.lampen = n === 'tag' || n === 'morgen' ? 0 : w.lampen || 1;
      return t({ nacht: 'Nacht', abend: 'Abend', morgen: 'Morgen', tag: 'Tag' }[n]) + '.';
    }
    if (art === 'wetter') {
      w.wetter = n;
      return t({
        klar: 'Klarer Himmel.',
        regen: 'Regen an der Scheibe.',
        gewitter: 'Gewitter zieht auf.',
        schnee: 'Es schneit.',
        nebel: 'Nebel im Tal.'
      }[n]);
    }
    if (art === 'feuer') {
      w.feuer = n === 'aus' ? 0 : 1;
      if (w.feuer) w.ff = n;
      return this.sage(!w.feuer ? [t('Feuer aus')] : [t('{0} {1}', t('Feuer'), t(n)), ...(STOFF[n] ? [t(STOFF[n])] : [])]);
    }
    if (art === 'lampen') {
      w.lampen = n === 'aus' ? 0 : w.lampen || 1;
      if (w.lampen) w.lf = n;
      return this.sage([w.lampen ? t('{0} {1}', t('Lampen'), t(n)) : t('Lampen aus')]);
    }
    if (n === 'normal') {
      delete w.farben[art];
      delete w.name[art];
      return t('{0} wie am Anfang.', t(WORT[art]));
    }
    w.farben[art] = FARBEN[n];
    w.name[art] = n;
    return this.sage([t('{0} {1}', t(WORT[art]), t(n))]);
  }
  zufall() {
    const z = (l) => l[(Math.random() * l.length) | 0];
    this.w = null;
    const w = this.stand();
    w.zeit = z(['abend', 'nacht', 'nacht', 'tag', 'morgen']);
    w.wetter = z(['regen', 'gewitter', 'schnee', 'klar', 'nebel']);
    const hell = w.zeit === 'tag' || w.zeit === 'morgen';
    w.lampen = hell ? 0 : z([1, 1, .4]);
    w.lf = z(['warm', 'warm', 'pink', 'türkis', 'violett']);
    w.feuer = 1;
    w.ff = z(['orange', 'blau', 'grün', 'violett', 'rot']);
    this.setz('wolle', z(['rot', 'dunkelgrün', 'dunkelblau', 'senf', 'violett', 'normal']));
    this.setz('putz', z(['normal', 'normal', 'olive', 'dunkelblau', 'weinrot']));
    this.setz('teppich', z(['normal', 'anthrazit', 'türkis']));
    const s = [t({ nacht: 'Nacht', abend: 'Abend', morgen: 'Morgen', tag: 'Tag' }[w.zeit]), t({ regen: 'Regen', gewitter: 'Gewitter', schnee: 'Schnee', klar: 'klarer Himmel', nebel: 'Nebel' }[w.wetter]), t('{0} {1}', t('Feuer'), t(w.ff))];
    if (w.name.wolle) s.push(t('{0} {1}', t('Sofa'), t(w.name.wolle)));
    return this.sage(s);
  }
  zeige() {
    const w = this.w || { zeit: 'abend', wetter: 'klar', lampen: 1, feuer: 1, ff: 'orange', lf: 'warm', name: {} };
    this.el.querySelectorAll('[data-setz]').forEach((b) => {
      const [a, n] = b.dataset.setz.split(':');
      if (!n) return;
      b.setAttribute('aria-pressed', a === 'zeit' ? w.zeit === n : a === 'wetter' ? w.wetter === n : a === 'feuer' ? (w.feuer ? w.ff === n : n === 'aus') : a === 'lampen' ? (w.lampen ? w.lf === n : n === 'aus') : (w.name[a] || 'normal') === n);
    });
  }
  /* Satz verstehen: zuerst in der Sprache der Seite, sonst in einer der anderen */
  hoere(satz) {
    const s = glatt(satz).replace(/[.!?;:]/g, ',').trim();
    if (!s) return '';
    for (const l of [L, ...Object.keys(VERSTEHT).filter((x) => x !== L)]) {
      const r = this.deute(s, VERSTEHT[l]);
      if (r) return r;
    }
    return t('Das habe ich nicht verstanden. Versuch «Gewitter, Feuer blau» oder «Sofa rot».');
  }
  deute(s, X) {
    const erster = (o, c) => Object.keys(o).find((k) => o[k].test(c)),
      dinge = (c) => Object.keys(X.ding).filter((k) => X.ding[k].test(c));
    if (X.neu.test(s) && !dinge(s).length) {
      this.w = null;
      return t('Alles wieder wie am Anfang.');
    }
    if (X.zufall.test(s)) return this.zufall();
    const vorher = this.w, w = this.stand(), ja = [], nenne = (k, f) => t('{0} {1}', t(k), t(f));
    let zeit = null, stoff = null, offen = [], zuletzt = null;
    const kuschel = X.kuschel.test(s);
    if (kuschel) {
      w.zeit = 'nacht';
      w.lampen = .75;
      w.feuer = 1;
      ja.push(t('gemütlich, also Nacht mit Feuer und Lampen'));
    }
    const faerbe = (l, f, n = f) => l.forEach((k) => {
      w.farben[k] = FARBEN[f];
      w.name[k] = f;
      ja.push(nenne(WORT[k], n));
    });
    const teile = s.replace(X.ohne, ', $&').replace(X.trenn, ',').split(',').map((c) => c.trim()).filter(Boolean);
    /* Tageszeit zuerst: sie schaltet die Lampen, alles Weitere darf das wieder ändern */
    for (const c of teile) if (!zeit) zeit = erster(X.zeit, c) || (!dinge(c).length && !X.feuer.test(c) && !X.lampe.test(c) && X.finster.test(c) ? 'nacht' : null);
    if (zeit) {
      w.zeit = zeit;
      if (!kuschel) {
        w.lampen = zeit === 'tag' || zeit === 'morgen' ? 0 : 1;
        ja.push(t({ nacht: 'Nacht', abend: 'Abend', morgen: 'Morgen', tag: 'Tag' }[zeit]));
      }
    }
    let wetter = null;
    for (const c of teile) {
      const k = erster(X.wetter, c);
      if (k && (!wetter || wetter === 'klar')) {
        const weg = k !== 'klar' && X.nein.test(c);
        if (weg && wetter) continue;
        wetter = weg ? 'klar' : k;
        w.wetter = wetter;
      }
    }
    if (wetter) ja.push(t({ gewitter: 'Gewitter', schnee: 'Schneefall', regen: 'Regen', nebel: 'trüb draussen', klar: 'klarer Himmel' }[wetter]));
    for (const c of teile) {
      const dg = dinge(c),
        fl = X.feuer.test(c),
        la = X.lampe.test(c) || (!!X.licht && !fl && !dg.length && X.licht.test(c)),
        nein = X.nein.test(c),
        fa = erster(X.farbe, c),
        F = FLAMME[fa] || fa;
      if (fl) {
        w.feuer = nein ? 0 : 1;
        const f = w.feuer && FEUER[F] ? F : null;
        if (f) w.ff = f;
        ja.push(!w.feuer ? t('Feuer aus') : f ? nenne('Feuer', f) : t('Feuer an'));
        if (f && STOFF[f]) stoff = STOFF[f];
        if (X.nur.test(c)) {
          w.lampen = 0;
          ja.push(t('sonst kein Licht'));
        }
      }
      if (la) {
        const f = LICHT[F] ? F : null;
        w.lampen = nein ? 0 : X.schwach.test(c) ? .35 : X.stark.test(c) ? 1.6 : 1;
        if (w.lampen && f) w.lf = f;
        ja.push(!w.lampen ? t('Lampen aus') : w.lampen < .5 ? t('Lampen gedimmt') : f ? nenne('Lampen', f) : t('Lampen an'));
      }
      if (fl || la) continue;
      if (dg.length && X.normal.test(c)) {
        dg.forEach((k) => {
          delete w.farben[k];
          delete w.name[k];
          ja.push(t('{0} wie am Anfang.', t(WORT[k])).replace(/\.$/, ''));
        });
        continue;
      }
      const f = FARBEN[fa] ? [fa] : dg.length && X.hell.test(c) ? ['creme', 'hell'] : dg.length && X.dunkel.test(c) ? ['anthrazit', 'dunkel'] : null;
      if (dg.length && !f) {
        zuletzt ? faerbe(dg, ...zuletzt) : offen.push(...dg);
        continue;
      } // «Sofa und Teppich rot», «rotes Sofa und Teppich»
      if (f && (dg.length || offen.length || !erster(X.zeit, c) && !erster(X.wetter, c))) {
        faerbe([...offen, ...dg].length ? [...offen, ...dg] : ['wolle'], ...f);
        offen = [];
        zuletzt = f;
      }
    }
    const u = [...new Set(ja)];
    if (!u.length) {
      this.w = vorher;
      return null;
    }
    return this.sage([...u, ...(stoff && u.length < 3 ? [t(stoff)] : [])]);
  }
  sage(l) {
    const o = (L === 'de' ? l : l.map((x) => x.toLocaleLowerCase(L))).join(', ');
    return o[0].toLocaleUpperCase(L) + o.slice(1) + '.';
  }
  update({ p, dt, t, pointer, stage, vis }) {
    const U = this.U;
    U.t.value = t;
    if (p < .6 && this.w && p > 0) {
      this.w = null;
      this.aw.textContent = '';
      this.zeige();
    }
    /* Ziel: Scrollstand oder das, was gesagt wurde */
    let Z;
    if (this.w) {
      const w = this.w;
      const nass = w.wetter === 'regen' || w.wetter === 'gewitter';
      Z = {
        ...ZEIT[w.zeit],
        lampen: w.lampen,
        feuer: w.feuer,
        schnee: w.wetter === 'schnee' ? 1 : 0,
        wolk: { klar: 0, nebel: 1, schnee: .9, regen: .8, gewitter: .95 }[w.wetter],
        regen: nass ? 1 : 0,
        fc: FEUER[w.ff],
        lc: LICHT[w.lf]
      };
    } else {
      const k = smooth(.28, .42, p),
        a = ZEIT.tag,
        b = ZEIT.abend,
        L = (x, y) => (Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], k)) : lerp(x, y, k));
      Z = {
        tag: L(a.tag, b.tag),
        abend: L(a.abend, b.abend),
        tt: b.tt,
        at: b.at,
        ex: L(a.ex, b.ex),
        b: L(a.b, b.b),
        n: L(a.n, b.n),
        lampen: smooth(.36, .42, p),
        feuer: smooth(.40, .48, p),
        schnee: 0,
        wolk: 0,
        regen: 0,
        fc: FEUER.orange,
        lc: LICHT.warm
      };
    }
    const z = this.z, s = reduce ? 1 : 1 - Math.exp(-(this.w ? 3.2 : 9) * dt);
    for (const k in z) if (Array.isArray(z[k])) z[k] = z[k].map((v, i) => lerp(v, Z[k][i], s));
    else z[k] = lerp(z[k], Z[k], s);
    this.flack = damp(this.flack, .82 + .36 * Math.random() * (.6 + .4 * Math.sin(t * 9)), 9, dt);
    const fl = reduce ? 1 : this.flack, tr = 1 - z.wolk * .55 - z.regen * .12;
    U.wt.value.set(...z.tt).multiplyScalar(z.tag * tr);
    if (z.wolk > .01) {
      const c = z.wolk;
      U.wt.value.x *= lerp(1, .86, c);
      U.wt.value.z *= lerp(1, 1.12, c);
    }
    U.wa.value.set(...z.at).multiplyScalar(z.abend * tr);
    U.wl.value = z.lampen * 1.05;
    U.wf.value = z.feuer * 1.7 * fl;
    U.fc.value.set(...z.fc);
    U.lc.value.set(...z.lc);
    /* Gewitter: alle paar Sekunden ein Blitz mit kurzem Nachzucken, der Donner kommt später */
    const gw = this.w?.wetter === 'gewitter' && !reduce && vis > .5;
    if (gw && t > this.bn) {
      this.bn = t + 6 + Math.random() * 7;
      this.b0 = t;
      this.uF.bs.value = Math.floor(Math.random() * 997);
      const s = .4 + Math.random() * 1.8;
      setTimeout(() => this.stage.ton?.donner?.(1.1 - s * .25), s * 1000);
    }
    if (!gw) this.bn = Math.max(this.bn, t + 1.2);
    const bz = t - (this.b0 ?? -9),
      bl = bz < 1.2 ? Math.exp(-bz * 9) * .8 + (bz > .16 ? Math.exp(-(bz - .16) * 5) * .55 : 0) : 0;
    this.uF.blitz.value = bl;
    if (bl > .002) {
      U.wt.value.x += bl * .42;
      U.wt.value.y += bl * .52;
      U.wt.value.z += bl * .85;
    }
    for (const k in this.mats) {
      const m = this.mats[k], f = this.w?.farben[k];
      m.ziel.set(...(f || m.norm.toArray()));
      m.u.grund.value.lerp(m.ziel, reduce ? 1 : 1 - Math.exp(-3.5 * dt));
      const zt = f ? 0 : m.ton;
      m.u.ton.value = lerp(m.u.ton.value, zt, reduce ? 1 : 1 - Math.exp(-3.5 * dt));
    }
    const F = this.uF;
    F.w.value.set(...z.b);
    F.schnee.value = z.schnee;
    F.wolk.value = z.wolk;
    F.regen.value = z.regen;
    F.nacht.value = z.n;
    this.feuer.visible = z.feuer > .02;
    this.staub.material.uniforms.k.value = z.tag * (1 - z.wolk);
    this.staub.material.uniforms.h.value = stage.H;
    this.look.exposure = z.ex * lerp(1, 1.35, z.wolk * z.tag) * (z.n > .5 ? lerp(2.5, .82, clamp(z.lampen + z.feuer * .2)) : 1);
    if (stage.ton) {
      stage.ton.feuerAn = z.feuer > .5;
      stage.ton.regenAn = z.regen;
    }
    const br = this.breit,
      C = this.camera,
      e = smooth(0, .6, p),
      j = smooth(.58, .74, p),
      L = (a, b, c) => lerp(lerp(a, b, e), c, j);
    C.position.set(L(.75, .05, .85) + pointer.x * .24, L(1.5, 1.38, 1.62) + pointer.y * .10, br ? L(4.15, 3.7, 4.2) : 4.3);
    C.lookAt((br ? L(-.05, .2, -.42) : L(-.3, .6, -.35 + (reduce ? -.6 : Math.sin(t * .28) * 1.9))) + pointer.x * .1, L(1.10, 1.08, .80) + pointer.y * .03, -1.2);
    C.fov = br ? lerp(42, 50, j) : 58;
    const w = stage.w, h = stage.h;
    C.setViewOffset(w, h, 0, h * (br ? .13 : .10) * j, w, h); // im letzten Schritt rückt der Raum nach oben, darunter liegt das Pult
  }
}
