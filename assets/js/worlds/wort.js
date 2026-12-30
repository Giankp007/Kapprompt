/* Film «Ich», Bild 5: Der Baum der möglichen Sätze. Jeder Ast ist ein Wort, das Qwen3-4B an dieser Stelle wirklich für möglich hält,
   seine Dicke die Wahrscheinlichkeit. Jede Ebene ist kleiner als die vorige, darum fliegt die Kamera endlos hinein. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { L, t as ue, zahl } from '../core/sprache.js';
import { rauschbild, RAUSCHEN } from '../core/flug.js';
import { json, clamp, lerp, smooth, damp, mobile, reduce, rng } from '../core/util.js';

/* Farbwörter färben ihren Ast, und das zuletzt gewählte den Abendhimmel im nächsten Bild */
export const FARBEN = {
  rot: 'rot rote roten roter rotes tiefrot blutrot red rouge rouges κόκκινος κόκκινο ερυθρός',
  orange: 'orange orangen orangé amber πορτοκαλί',
  gold: 'gold golden goldenen goldene goldener or doré dorée feuer fire feu yellow gelb jaune χρυσό χρυσός κίτρινος φωτεινός',
  rosa: 'rosa pink rose roses ροζ',
  violett: 'violett violet violette lila purple pourpre mauve magenta μωβ',
  blau: 'blau blaue blauen tiefblau dunkelblau blue bleu bleue μπλε γαλάζιος γαλανός',
  gruen: 'grün green vert πράσινος',
  dunkel: 'dunkel dunkler schwarz dark darker black noir sombre μαύρος σκοτεινός'
};
const TON = {
  rot: [1.5, .16, .10],
  orange: [1.5, .50, .10],
  gold: [1.45, .88, .22],
  rosa: [1.45, .42, .66],
  violett: [.86, .38, 1.35],
  blau: [.22, .52, 1.5],
  gruen: [.32, 1.1, .5],
  dunkel: [.30, .36, .55]
},
  NACH = new Map(Object.entries(FARBEN).flatMap(([f, w]) => w.split(' ').map((x) => [x, f])));
const UNTER = .44, SATZ = /^[.,!]$/;

/* Abendhimmel hinter dem Baum: Er nimmt die Farbe des letzten Farbworts an. Darunter Hügel und ein stiller See */
const ABEND = /* glsl */`varying vec2 v; uniform highp sampler2D rausch; uniform vec3 farbe; uniform float t, asp, roll, hor, land, breit; ${RAUSCHEN}
vec3 oben(vec2 q){ float y=max(q.y,0.), x=q.x-.42*breit; vec3 c=mix(vec3(.0045,.0065,.0165),vec3(.0125,.0085,.0230),exp(-y*1.9)); vec3 g=farbe*mix(1.,.75,smoothstep(.0,.6,y)); c+=g*(.150*exp(-y*4.2)+.070*exp(-y*1.5)); c+=mix(g,vec3(1.1,.72,.38),.60)*.34*exp(-(x*x*1.9+y*y*9.)*1.7);
  vec2 w=vec2(q.x*.9+t*.006,y*5.2/(1.+y*.8)); w+=(n2(w*1.3+2.)-.5)*.5; float f=n2(w*vec2(1.6,1.4))*.5+n2(w*vec2(3.7,3.3)+4.)*.3+n2(w*vec2(8.,7.4))*.2, k=smoothstep(.46,.80,f)*smoothstep(.02,.16,y)*exp(-y*.55); c=mix(c,g*(.055+.250*exp(-y*2.2)+.30*exp(-(x*x*1.6+y*y*5.)*1.6))+vec3(.004,.004,.008),k*.85);
  vec2 s=q*46., i=floor(s); float h=h2(i+7.); c+=vec3(.75,.86,1.)*step(.972,h)*pow(h2(i+3.),4.)*.55*smoothstep(.16,.02,length(fract(s)-.5-(vec2(h2(i+1.),h2(i+2.))-.5)*.6))*smoothstep(.45,1.15,y)*(.7+.3*sin(t*(1.+h2(i)*3.)+h*400.)); return c; }
float kamm(float x, float s){ return n2(vec2(x*s,s))*.55+n2(vec2(x*s*2.3,s+3.))*.28+n2(vec2(x*s*5.1,s+9.))*.12+n2(vec2(x*s*12.,s+5.))*.05; }
void main(){ vec2 q=vec2(v.x*asp,v.y); float a=cos(roll), b=sin(roll); q=mat2(a,b,-b,a)*q; q.y-=hor; vec3 c=oben(q);
  if(land>.002){ vec3 l=c; if(q.y<0.){ float d=-q.y, w=(n2(vec2(q.x*3.4/(d+.12),t*.35-6./(d+.10)))-.5)*(.03+d*.16)+(n2(vec2(q.x*11./(d+.10),t*.6-17./(d+.08)))-.5)*.05*smoothstep(0.,.2,d); vec2 r=vec2(q.x+w*.35,d*.92+w); l=oben(max(r,vec2(-9.,0.)))*.52; float h=.030+.085*kamm(r.x,1.1)*smoothstep(.0,.55,abs(r.x-.5*breit)+.12); l=mix(l,vec3(.0035,.0035,.0065)+farbe*.004,smoothstep(.012,-.004,r.y-h)*.85); }
    float h1=.050+.150*kamm(q.x+3.,.8)*smoothstep(.0,.8,abs(q.x-.5*breit)+.15), h0=.030+.085*kamm(q.x,1.1)*smoothstep(.0,.55,abs(q.x-.5*breit)+.12); if(q.y>=0.){ l=mix(l,l*.42+farbe*.012,smoothstep(.004,-.004,q.y-h1)); l=mix(l,vec3(.0030,.0032,.0060)+farbe*.006*exp(-q.y*30.),smoothstep(.003,-.003,q.y-h0)); } l+=farbe*.020*exp(-abs(q.y)*26.); c=mix(c,l,land); }
  c*=mix(1.,.40+.60*smoothstep(-1.05*asp,-.05,v.x*asp),breit); gl_FragColor=vec4(c,1.); }`;

export class Wort extends Welt {
  async init() {
    this.film = true;
    this.zug = .35;
    this.look = { exposure: 1.05, bloom: .42, radius: .75, threshold: .8, vig: .55, ca: .002, grain: .045 };
    const C = this.camera;
    C.fov = 36;
    C.near = .0006;
    C.far = 200;
    this.shift = .19;
    this.shiftY = .12;
    this.uH = {
      rausch: { value: rauschbild() },
      farbe: { value: new THREE.Vector3(1.5, .5, .2) },
      t: { value: 0 },
      asp: { value: 1.6 },
      roll: { value: 0 },
      hor: { value: -.46 },
      land: { value: 1 },
      breit: { value: 1 }
    };
    const hi = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uH,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: ABEND
    }));
    hi.frustumCulled = false;
    hi.renderOrder = -100;
    this.scene.add(hi);
    this.baeume = await json(`baum-${L}.json`);
    try {
      await document.fonts.load('600 40px "Mona Sans"', L === 'el' ? 'Ωλά' : 'Aä');
    } catch { }
    const e = this.el;
    this.f = {
      zweige: e.querySelector('[data-zweige]'),
      band: e.querySelector('[data-satzband]'),
      wurf: e.querySelector('[data-wuerfeln]'),
      warm: e.querySelector('[data-warm]'),
      neu: e.querySelector('[data-anfang]')
    };
    this.wurfText = this.f.wurf.textContent;
    this.T = 1;
    this.nr = 0;
    this.zufall = rng(Date.now() & 65535);
    this.uA = {
      t: { value: 0 },
      wachs: { value: 0 },
      T: { value: 1 },
      weg: { value: new Array(8).fill(-1) },
      puls: { value: 0 },
      fok: { value: 1 },
      li: { value: 0 }
    };
    this.uW = {
      karte: { value: null },
      wachs: this.uA.wachs,
      aktiv: { value: -1 },
      offen: { value: 0 },
      h: { value: 900 },
      vb: { value: 1 },
      li: this.uA.li
    };
    this.baue(0);
    this.o = new THREE.Vector3();
    this.s = 0;
    this.lauf = 0;
    this.v = new THREE.Vector3();
    this.f.wurf.addEventListener('click', () => {
      if (this.wuerfelt) return;
      if (this.fertig) return this.waehle([]);
      const k = this.kinder();
      if (!k.length) return;
      const w = this.gewichte(k), ges = w.reduce((a, b) => a + b, 0);
      let r = this.zufall() * ges, z = 0;
      while (z < k.length - 1 && (r -= w[z]) > 0) z++;
      this.wuerfelt = { z, t: 0, n: -1 };
    });
    this.f.warm.addEventListener('input', () => {
      this.T = +this.f.warm.value;
      this.prozente();
    });
    this.f.neu.addEventListener('click', () => {
      this.nr = (this.nr + 1) % this.baeume.length;
      this.baue(this.nr);
      this.stage.ton?.ping?.(480, .7, .06);
    });
  }
  /* Baum in eine Ebene mit etwas Tiefe legen: das wahrscheinlichste Kind wächst geradeaus, die anderen fächern sich auf */
  baue(nr) {
    const [satz, kinder] = this.baeume[nr], r = rng(11 + nr), K = this.K = [];
    this.satz = satz;
    const neu = (w, p, par, tiefe, pos, wi, s, z, ph) => {
      const k = { i: K.length, w, p, par, tiefe, pos, wi, s, z, ph, kinder: [] };
      K.push(k);
      return k;
    };
    const wurzel = neu('', 1, null, 0, [0, 0, 0], 0, 1, 0, 1);
    const wachse = (el, liste) => {
      const n = liste.length;
      if (!n) return;
      const q = [...liste.keys()], reihe = [];
      q.forEach((i) => (i % 2 ? reihe.push(i) : reihe.unshift(i)));
      const breit = Math.min(2.5, .50 * n + (n > 1 ? .25 : 0)),
        g = reihe.map((i) => .55 + (liste[i][1] / liste[0][1]) ** .4),
        sum = g.reduce((a, b) => a + b);
      let a = -breit / 2;
      const mitte = 0;
      reihe.forEach((i, j) => {
        const [w, p, un] = liste[i], b = breit * g[j] / sum, wi = el.wi + a + b / 2 + mitte;
        a += b;
        const le = el.s * (2.35 + (j % 2) * .55 + r() * .22),
          z = el.pos[2] + el.s * (r() - .5) * 1.1,
          k = neu(w, p / 10000, el, el.tiefe + 1, [el.pos[0] + Math.sin(wi) * le, el.pos[1] + Math.cos(wi) * le, z], el.wi + (wi - el.wi) * .55, el.s * UNTER * (.80 + .35 * (p / liste[0][1]) ** .5), i, liste[0][1] / 10000);
        k.f = TON[NACH.get(w.toLowerCase())] || null;
        if (!k.f && el.f && el.tiefe) k.f = el.f;
        el.kinder.push(k);
        if (un) wachse(k, un);
      });
      el.kinder.sort((x, y) => y.p - x.p);
    };
    wachse(wurzel, kinder);
    this.wurzel = wurzel;
    this.pfad = [wurzel];
    this.fertig = false;
    /* Beispielweg fürs Scrollen: der wahrscheinlichste, der sechs Wörter weit kommt */
    let best = null;
    const such = (k, q, w) => {
      if (k.tiefe === 6 || !k.kinder.length) {
        if (k.tiefe >= 5 && (!best || q > best[0])) best = [q, w];
        return;
      }
      for (const c of k.kinder) if (!/^[.!]$/.test(c.w) || k.tiefe >= 4) such(c, q * c.p, [...w, c]);
    };
    such(wurzel, 1, [wurzel]);
    this.beispiel = best ? best[1] : [wurzel, wurzel.kinder[0]];
    /* Äste als gebogene Bänder */
    const n = 10, P = [], Q = [], A = [], F = [], I = [];
    for (const k of K) {
      const e = k.par,
        start = e ? e.pos : [0, -2.6, 0],
        w0 = e ? e.wi : 0,
        s = e ? e.s : 1,
        [x0, y0, z0] = start,
        [x3, y3, z3] = k.pos,
        le = Math.hypot(x3 - x0, y3 - y0),
        x1 = x0 + Math.sin(w0) * le * .45,
        y1 = y0 + Math.cos(w0) * le * .45,
        x2 = x3 - Math.sin(k.wi) * le * .30,
        y2 = y3 - Math.cos(k.wi) * le * .30;
      const be = (a, b, c, d, u) => a * (1 - u) ** 3 + 3 * b * u * (1 - u) ** 2 + 3 * c * u * u * (1 - u) + d * u ** 3,
        f = k.f || [1.05, .74, .46];
      for (let j = 0; j <= n; j++) {
        const u = j / n,
          u2 = Math.min(1, u + .02),
          u1 = Math.max(0, u - .02),
          x = be(x0, x1, x2, x3, u),
          y = be(y0, y1, y2, y3, u),
          z = lerp(z0, z3, u),
          dx = be(x0, x1, x2, x3, u2) - be(x0, x1, x2, x3, u1),
          dy = be(y0, y1, y2, y3, u2) - be(y0, y1, y2, y3, u1),
          l = Math.hypot(dx, dy) || 1,
          o = P.length / 3;
        for (const v of [-1, 1]) {
          P.push(x, y, z);
          Q.push(-dy / l * v, dx / l * v, u, v);
          A.push(e ? k.p : 1, e ? k.ph : 1, k.tiefe + (k.kinder.length ? 0 : .5), s);
          F.push(f[0], f[1], f[2], k.i);
        }
        if (j) I.push(o - 2, o - 1, o, o, o - 1, o + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 4));
    g.setAttribute('a', new THREE.Float32BufferAttribute(A, 4));
    g.setAttribute('f', new THREE.Float32BufferAttribute(F, 4));
    g.setIndex(I);
    if (this.aeste) {
      this.aeste.geometry.dispose();
      this.aeste.geometry = g;
    } else {
      this.aeste = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.uA,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 q,a,f; uniform float T,wachs,fok,li; uniform float weg[8]; varying vec4 v; varying vec3 c; varying float z,d,al; void main(){ float r=pow(max(a.x,1e-4)/max(a.y,1e-4),1./T); float ti=floor(a.z), blatt=step(.2,fract(a.z)); float dick=a.w*(.010+.085*r*sqrt(a.y))*mix(1.,.62*sqrt(max(0.,1.-q.z*q.z*q.z)),blatt); vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; float mind=d*.0011; al=min(1.,dick/mind); dick=max(dick,mind); vec2 no=normalize((modelViewMatrix*vec4(q.xy,0.,0.)).xy+1e-6); m.xy+=no*dick*mix(1.25,.85,q.z); z=0.; for(int i=0;i<8;i++) if(abs(weg[i]-f.w)<.5) z=1.; v=vec4(q.z,q.w,ti,r); c=f.rgb; gl_Position=projectionMatrix*m; al*=mix(1.,smoothstep(-.75,.02,gl_Position.x/gl_Position.w)*.88+.12,li); }`,
        fragmentShader: `varying vec4 v; varying vec3 c; varying float z,d,al; uniform float t,wachs,puls; void main(){ float da=clamp(wachs-v.z+1.,0.,1.); if(v.x>da) discard; float quer=sqrt(max(0.,1.-v.y*v.y)); float kern=pow(quer,3.); float kopf=exp(-(da-v.x)*9.)*step(da,.999); float fa=0., dick=smoothstep(.12,.03,fwidth(v.y)); if(dick>.01){ for(int k=0;k<5;k++){ float g=float(k)*1.2566+v.x*(3.2+v.z*.4)+v.z*2.; fa+=smoothstep(.22,.0,abs(v.y-sin(g)*.86))*(.45+.55*cos(g)); } fa=clamp(fa,0.,1.6); } vec3 o=c*(.10+.62*sqrt(v.w))*(quer*.45+kern*.75)*mix(1.,.50+.95*fa,dick); o=mix(o,c*(quer*.8+kern*1.5)+vec3(.5,.42,.30)*kern*mix(1.,.35+.9*fa,dick),z*.8); o+=c*z*exp(-pow((fract(t*.55-v.z*.5)*1.5-v.x-.2)*5.,2.))*1.6*kern; o+=vec3(1.4,1.1,.7)*kopf*kern; gl_FragColor=vec4(o*al,1.); }`
      }));
      this.aeste.frustumCulled = false;
      this.scene.add(this.aeste);
    }
    /* Leuchtende Blätter an den letzten Zweigen, einige lösen sich und sinken */
    const bl = [], bf = [], bs = [], je = mobile ? 4 : 9;
    for (const k of K) {
      if (k.kinder.length || !k.par) continue;
      const f = k.f || [1.05, .74, .46], s = k.par.s;
      for (let j = 0; j < je; j++) {
        const w = r() * 6.283, d = s * (.10 + r() * .95);
        bl.push(k.pos[0] + Math.cos(w) * d - Math.sin(k.wi) * s * .5, k.pos[1] + Math.sin(w) * d * .8 - Math.cos(k.wi) * s * .5, k.pos[2] + (r() - .5) * s * 1.6);
        bf.push(f[0], f[1], f[2], s);
        bs.push(r(), r(), k.tiefe, r());
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(bl, 3));
    lg.setAttribute('f', new THREE.Float32BufferAttribute(bf, 4));
    lg.setAttribute('z', new THREE.Float32BufferAttribute(bs, 4));
    if (this.laub) {
      this.laub.geometry.dispose();
      this.laub.geometry = lg;
    } else {
      this.laub = new THREE.Points(lg, new THREE.ShaderMaterial({
        uniforms: { t: this.uA.t, wachs: this.uA.wachs, li: this.uA.li, h: this.uW.h, vb: this.uW.vb },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 f,z; uniform float t,wachs,li,h,vb; varying vec3 c; varying vec2 w; void main(){ vec3 p=position; float los=step(.80,z.w), q=fract(t*(.05+.05*z.x)+z.y)*los; p+=vec3(sin(t*(.5+z.x)+z.y*40.)*.10+q*sin(t*1.3+z.x*30.)*.35,cos(t*(.4+z.y)+z.x*40.)*.07-q*3.2,0.)*f.w; vec4 m=modelViewMatrix*vec4(p,1.); float g=h*vb*f.w*(.085+.13*z.x*z.x)/-m.z; c=f.rgb*(.65+.95*z.y)*smoothstep(z.z-.2,z.z+.6,wachs)*(1.-q*q)*smoothstep(.5,2.2,g)*(.75+.25*sin(t*(1.+z.x*2.)+z.y*50.))*smoothstep(.02,.10,-m.z/max(f.w,1e-4)); gl_PointSize=clamp(g*2.2,1.5,34.); c*=min(1.,34./(g*2.2)); float a=z.x*6.28+t*(.3+z.y)*(1.+los*2.); w=vec2(cos(a),sin(a)); gl_Position=projectionMatrix*m; c*=mix(1.,smoothstep(-.75,.05,gl_Position.x/gl_Position.w)*.9+.1,li); if(c.r+c.g+c.b<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
        fragmentShader: `varying vec3 c; varying vec2 w; void main(){ vec2 p=gl_PointCoord*2.-1.; p=vec2(p.x*w.x-p.y*w.y,p.x*w.y+p.y*w.x); float b=abs(p.y)-.46*(1.-p.x*p.x), a=smoothstep(.10,-.12,b)*smoothstep(1.,.85,abs(p.x)); float s=exp(-dot(p,p)*5.)*.35; gl_FragColor=vec4(c*(a*.85+s)*smoothstep(1.,.7,length(p)),1.); }`
      }));
      this.laub.frustumCulled = false;
      this.laub.renderOrder = 3;
      this.scene.add(this.laub);
    }
    this.schreibe();
    this.waehle([], true);
  }
  /* Alle Wörter des Baums in ein Bild schreiben, jeder Knoten zeigt seinen Ausschnitt */
  schreibe() {
    const B = mobile ? 2048 : 4096, h = mobile ? 44 : 60, cv = document.createElement('canvas');
    cv.width = B;
    const c = cv.getContext('2d'), f = `600 ${h * .66}px "Mona Sans","Segoe UI",sans-serif`;
    c.font = f;
    const M = new Map();
    let x = 4, y = 0;
    for (const k of this.K) {
      if (!k.w || M.has(k.w)) continue;
      const w = Math.ceil(c.measureText(k.w).width) + 10;
      if (x + w > B) {
        x = 4;
        y += h;
      }
      M.set(k.w, [x, y, w]);
      x += w + 2;
    }
    const H = cv.height = Math.min(4096, 2 ** Math.ceil(Math.log2(y + h)));
    c.font = f;
    c.fillStyle = '#fff';
    c.textBaseline = 'alphabetic';
    for (const [w, [a, b]] of M) c.fillText(w, a + 4, b + h * .70);
    const T = new THREE.CanvasTexture(cv);
    T.colorSpace = THREE.NoColorSpace;
    T.anisotropy = 4;
    this.uW.karte.value?.dispose();
    this.uW.karte.value = T;
    const n = this.K.length - 1,
      g = new THREE.InstancedBufferGeometry(),
      pl = new THREE.PlaneGeometry(1, 1),
      O = new Float32Array(n * 4),
      U = new Float32Array(n * 4),
      D = new Float32Array(n * 4);
    this.K.slice(1).forEach((k, i) => {
      const [a, b, w] = M.get(k.w);
      O.set([...k.pos, k.par.s], i * 4);
      U.set([a / B, 1 - (b + h) / H, w / B, h / H], i * 4);
      D.set([k.tiefe, k.par.i, w / h, k.f ? Object.values(TON).indexOf(k.f) : -1], i * 4);
    });
    g.index = pl.index;
    g.setAttribute('position', pl.attributes.position);
    for (const [a, b] of [['o', O], ['r', U], ['e', D]]) g.setAttribute(a, new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = n;
    if (this.worte) {
      this.worte.geometry.dispose();
      this.worte.geometry = g;
    } else {
      this.worte = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.uW,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        vertexShader: `attribute vec4 o,r,e; uniform float wachs,aktiv,offen,h,vb,li; varying vec2 u; varying float a; void main(){ vec4 m=modelViewMatrix*vec4(o.xyz,1.); float g=o.w*.27, px=g*h*vb/-m.z; g*=min(1.,46./px); px=min(px,46.); a=smoothstep(7.,13.,px)*smoothstep(e.x-.15,e.x,wachs)*.92; if(abs(e.y-aktiv)<.5) a*=1.-offen; else if(offen>.5) a*=.62; m.xy+=vec2(position.x*g*e.z,(position.y+.62)*g); u=r.xy+(position.xy+.5)*r.zw; gl_Position=projectionMatrix*m; a*=mix(1.,smoothstep(-.42,.02,gl_Position.x/gl_Position.w),li); if(a<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
        fragmentShader: 'varying vec2 u; varying float a; uniform sampler2D karte; void main(){ float t=texture2D(karte,u).a; if(t<.02) discard; gl_FragColor=vec4(vec3(.93,.95,.97),t*a); }'
      }));
      this.worte.frustumCulled = false;
      this.worte.renderOrder = 5;
      this.scene.add(this.worte);
    }
  }
  kinder() { return this.pfad[this.pfad.length - 1].kinder; }
  gewichte(k) {
    const g = k.map((x) => x.p ** (1 / this.T)),
      a = g.reduce((x, y) => x + y, 0);
    // Anzeige und Los verwenden dieselbe Verteilung über die sichtbaren Optionen.
    return g.map((x) => a ? x / a : 1 / k.length);
  }
  prozente() {
    const k = this.kinder(), w = this.gewichte(k);
    k.forEach((x, i) => {
      const e = this.kn?.[i]?.querySelector('small');
      if (e) e.textContent = w[i] >= .0095 ? `${zahl(Math.round(w[i] * 100))} %` : '< 1 %';
    });
  }
  waehle(pfad, still) {
    this.pfad = [this.wurzel, ...pfad];
    const l = this.pfad[this.pfad.length - 1];
    this.fertig = !l.kinder.length || /^[.!]$/.test(l.w);
    this.f.wurf.textContent = this.fertig ? ue('Von vorn') : this.wurfText;
    const f = pfad.map((k) => NACH.get(k.w.toLowerCase())).filter(Boolean).pop();
    if (f) this.stage.himmelwort = f;
    else if (!still && !pfad.length) this.stage.himmelwort = null;
    const Z = this.f.zweige;
    Z.textContent = '';
    this.kn = this.fertig ? [] : l.kinder.map((k) => {
      const b = document.createElement('button'), s = document.createElement('small');
      b.type = 'button';
      b.append(k.w === '.' ? ue('Punkt') : k.w === ',' ? ue('Komma') : k.w === '!' ? '!' : k.w, s);
      b.addEventListener('click', () => {
        if (this.wuerfelt) return;
        this.waehle([...this.pfad.slice(1), k]);
      });
      Z.append(b);
      return b;
    });
    this.kb = null;
    this.prozente();
    if (!still) this.stage.ton?.ping?.(440 * 2 ** ([0, 3, 5, 7, 10, 12, 15][Math.min(6, pfad.length)] / 12), 1.1, .08);
    this.bandstand = null;
  }
  resize(w, h, s) {
    super.resize(w, h, s);
    if (this.uW) {
      this.uW.h.value = h;
      this.uW.vb.value = 1 / (2 * Math.tan(this.camera.fov * Math.PI / 360));
      this.kb = null;
    }
  }
  update({ p, dt, t, pointer, stage }) {
    const C = this.camera,
      br = this.breit,
      f = (a, b) => smooth(a, b, p),
      k = (v) => (reduce ? 1 : 1 - Math.exp(-v * dt));
    this.uA.t.value = reduce ? .4 : t;
    this.uA.li.value = br ? 1 : 0;
    this.uA.T.value += (this.T - this.uA.T.value) * k(8);
    this.uA.wachs.value = reduce ? 6 : lerp(.2, 6.2, f(-.02, .24));
    const spiel = p > .605;
    /* Welcher Weg, wie weit: erst beim Scrollen das Beispiel, dann die eigene Wahl */
    if (spiel !== this.spiel) {
      this.spiel = spiel;
      if (spiel) this.waehle([], true);
      this.bandstand = null;
    }
    const weg = spiel ? this.pfad : this.beispiel,
      z = spiel ? weg.length - 1 : clamp((p - .335) / .23) * (weg.length - 1),
      ebene = Math.min(weg.length - 1, Math.floor(z + .001));
    this.s = damp(this.s, z, spiel ? 3.6 : 12, reduce ? 9 : dt);
    const s = Math.min(this.s, weg.length - 1),
      i = Math.min(weg.length - 1, Math.floor(s)),
      j = Math.min(weg.length - 1, i + 1),
      u = smooth(0, 1, s - i),
      a = weg[i],
      b = weg[j];
    for (let q = 0; q < 8; q++) this.uA.weg.value[q] = weg[q] && q <= (spiel ? weg.length : ebene) && (q || spiel || z > 0) ? weg[q].i : -1;
    const gr = a.s * (b.s / a.s) ** u,
      win = lerp(a.wi, b.wi, u),
      fx = (n) => n.pos[0] + Math.sin(n.wi) * n.s * (br ? 1.30 : 1.35),
      fy = (n) => n.pos[1] + Math.cos(n.wi) * n.s * (br ? 1.30 : 1.35),
      ganz = 1 - f(.27, .37),
      dn = br ? 6.6 : 10.2,
      d = gr * lerp(dn, br ? 9.8 : 14, ganz),
      sch = reduce ? 0 : 1;
    const X = lerp(fx(a), fx(b), u), Y = lerp(fy(a), fy(b), u) + ganz * .55, Zt = lerp(a.pos[2], b.pos[2], u);
    this.o.set(X, Y, Zt);
    const sx = (pointer.x * .10 + Math.sin(t * .19) * .035 * sch) * d + ganz * d * .16,
      sy = (pointer.y * .07 + Math.sin(t * .23) * .02 * sch) * d;
    C.up.set(Math.sin(win), Math.cos(win), 0);
    C.position.set(X + Math.cos(win) * sx + Math.sin(win) * sy, Y - Math.sin(win) * sx + Math.cos(win) * sy, Zt + d);
    C.lookAt(this.o);
    C.updateMatrixWorld();
    /* Himmel: Die Farbe folgt dem Farbwort auf dem Weg, das Land bleibt beim Hineinfliegen zurück */
    const uH = this.uH,
      wf = weg.slice(1, (spiel ? weg.length : ebene + 1)).map((n) => n.f).filter(Boolean).pop() || [1.5, .52, .20],
      hk = k(2.2);
    this.hf ||= [...wf];
    for (let q = 0; q < 3; q++) this.hf[q] = reduce ? wf[q] : lerp(this.hf[q], wf[q], hk);
    uH.farbe.value.set(...this.hf);
    uH.t.value = reduce ? 5 : t;
    uH.asp.value = C.aspect;
    uH.breit.value = br ? 1 : 0;
    uH.roll.value = -win;
    uH.land.value = 1 - smooth(.25, 1.7, this.s);
    uH.hor.value = (br ? -.46 : -.06) - pointer.y * .015;
    const an = f(.63, .69), ruhig = Math.abs(this.s - z) < .06;
    this.uW.offen.value = spiel ? an : 0;
    this.uW.aktiv.value = spiel ? weg[weg.length - 1].i : -1;
    /* Knöpfe sitzen auf den echten Astspitzen */
    const Q = this.f.zweige;
    Q.style.opacity = spiel && ruhig ? an.toFixed(2) : 0;
    Q.style.visibility = spiel && an > .3 ? 'visible' : 'hidden';
    if (spiel && this.kn.length) {
      const W = stage.w, H = stage.h;
      if (!this.kb) this.kb = this.kn.map((e) => [e.offsetWidth, e.offsetHeight]);
      const o = this.kinder().map((n, q) => {
        const v = this.v.fromArray(n.pos).project(C);
        return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H, ...this.kb[q], q];
      });
      const L0 = br ? W * .46 : 8, oben = br ? 84 : 128;
      for (const e of o) e[0] = clamp(e[0], L0 + e[2] / 2, W - 14 - e[2] / 2);
      o.sort((m, n) => n[1] - m[1]);
      for (let m = 1; m < o.length; m++) for (let r2 = 0; r2 < 3; r2++) for (let n = 0; n < m; n++) if (Math.abs(o[m][0] - o[n][0]) < (o[m][2] + o[n][2]) / 2 + 6 && Math.abs(o[m][1] - o[n][1]) < o[m][3] + 5) o[m][1] = o[n][1] - o[m][3] - 5;
      const mi = Math.min(...o.map((e) => e[1]));
      const ma = Math.max(...o.map((e) => e[1])),
        sch2 = br ? Math.min(Math.max(0, oben + 20 - mi), Math.max(0, H - 104 - ma)) || Math.min(0, H - 104 - ma) : Math.max(0, oben + 20 - mi);
      for (const e of o) this.kn[e[4]].style.transform = `translate(${(e[0] - e[2] / 2).toFixed(1)}px,${(e[1] + sch2 - e[3] / 2).toFixed(1)}px)`;
    }
    if (this.wuerfelt) {
      const w = this.wuerfelt;
      w.t += dt;
      const n = Math.floor((1 - (1 - Math.min(1, w.t / 1.15)) ** 2) * 11);
      if (n !== w.n && this.kn.length) {
        w.n = n;
        this.kn.forEach((e, q) => e.classList.toggle('an', q === (w.t >= 1.1 ? w.z : (n * 5 + 1) % this.kn.length)));
        if (w.t < 1.1) stage.ton?.ping?.(300 + n * 22, .12, .03);
      }
      if (w.t > 1.5 || reduce) {
        const c = this.kinder()[w.z];
        this.wuerfelt = null;
        this.waehle([...this.pfad.slice(1), c]);
      }
    }
    /* Der Satz bis hierhin */
    const st = (spiel ? weg.length - 1 : ebene) + (spiel ? 'x' : '');
    if (st !== this.bandstand) {
      this.bandstand = st;
      const B = this.f.band;
      B.textContent = '';
      const w = weg.slice(1, (spiel ? weg.length : ebene + 1));
      B.append(this.satz);
      let e = null;
      for (const x of w) {
        const y = document.createElement('b');
        y.textContent = (SATZ.test(x.w) ? '' : ' ') + x.w;
        if (x.f && NACH.has(x.w.toLowerCase())) y.style.color = `rgb(${x.f.map((v) => Math.round(clamp(v / 1.5 * .75 + .25) * 255)).join(',')})`;
        B.append(y);
        e = y;
      }
      if (!e || !/^[.!]$/.test(w[w.length - 1].w)) B.append(' …');
      e?.classList.add('frisch');
    }
    this.f.band.style.opacity = f(.02, .08) * (1 - f(.985, 1) * .0);
  }
}
