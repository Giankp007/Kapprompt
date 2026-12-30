/* 06 Kap: ein kleiner Steinbock mit echtem Fell. Schaut dich an, schläft ein, liest Handzeichen. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { t as ue } from '../core/sprache.js';
import { lerp, clamp, damp, smooth, mobile, rng, noise, reduce } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), AUGE = [.285, .175], AR = .165;
/* Körperform: Richtung -> Punkt */
function koerper(d) {
  const y = d.y, b = 1 + .10 * smooth(.1, -.7, y) - .05 * smooth(.3, 1, y);
  let r = .82;
  r += .085 * Math.exp(-((d.x / .30) ** 2) - ((y + .10) / .20) ** 2) * smooth(.2, .8, d.z);
  r += .03 * Math.exp(-(((Math.abs(d.x) - .55) / .22) ** 2) - ((y + .12) / .2) ** 2) * smooth(.1, .7, d.z);
  return V(d.x * r * b, Math.max(d.y * r * 1.06, -.78 + .06 * d.y), d.z * r * b * .94);
}
function fellteil(teil, geo, laenge) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    a[i * 2] = teil;
    a[i * 2 + 1] = typeof laenge === 'function' ? laenge(V().fromBufferAttribute(geo.attributes.position, i)) : laenge;
  }
  geo.setAttribute('teil', new THREE.BufferAttribute(a, 2));
  geo.deleteAttribute('uv');
  return geo;
}
/* gerilltes Horn */
function horn(s) {
  const c = new THREE.CatmullRomCurve3([V(.20 * s, .60, .16), V(.25 * s, .88, .13), V(.34 * s, 1.14, -.02), V(.45 * s, 1.30, -.28), V(.52 * s, 1.30, -.56)]),
    N = 150,
    K = 20,
    p = [],
    ix = [],
    F = c.computeFrenetFrames(N);
  for (let i = 0; i <= N; i++) {
    const f = i / N,
      o = c.getPointAt(f),
      w = Math.abs(Math.sin(f * 3.14159 * 10.5)) ** .6,
      r = lerp(.112, .022, f ** .85) * (1 + .15 * w * (1 - f * .6));
    for (let k = 0; k < K; k++) {
      const a = k / K * 6.2832, x = Math.cos(a) * r * .86, y = Math.sin(a) * r;
      p.push(o.x + F.normals[i].x * x + F.binormals[i].x * y, o.y + F.normals[i].y * x + F.binormals[i].y * y, o.z + F.normals[i].z * x + F.binormals[i].z * y);
      if (i < N) {
        const q = i * K + k, e = i * K + (k + 1) % K;
        ix.push(q, e, q + K, e, e + K, q + K);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
const LICHT = /* glsl */`const vec3 L1=vec3(-.52,.62,.59), L2=vec3(.70,.35,-.62), L3=vec3(-.78,.18,-.60);`;

export class Figur extends Welt {
  async init() {
    this.shift = .19;
    this.shiftY = .20;
    this.look = { exposure: 1.0, bloom: .35, radius: .7, threshold: 1.0, vig: .5 };
    this.camera.fov = 26;
    this.camera.near = .5;
    this.camera.far = 60;
    this.grund(0x0a141b, 0x070d13, 0x24495c, .38, .1);
    const R = this.stage.renderer;
    this.scene.environment = studio(R, [[-5, 5, 4, 5, 3, 0xe6f1f7, 5], [6, 3, -3, 2, 6, 0x9fd0ea, 6], [0, -4, 3, 8, 3, 0x8fb0c2, 1], [-6, 1, -4, 2, 5, 0xff9a6a, 3]], 0x0a1218);
    const k1 = new THREE.DirectionalLight(0xfff6ec, 2.6);
    k1.position.set(-5.2, 6.2, 5.9);
    const k2 = new THREE.DirectionalLight(0xa9dcff, 3.4);
    k2.position.set(7, 3.5, -6.2);
    this.scene.add(k1, k2);
    const K = this.kap = new THREE.Group();
    this.scene.add(K);
    /* Fell: viele dünne Hüllen über der Haut */
    const seg = mobile ? [72, 48] : [128, 84],
      kg = new THREE.SphereGeometry(1, ...seg),
      kp = kg.attributes.position;
    for (let i = 0; i < kp.count; i++) {
      const v = koerper(V().fromBufferAttribute(kp, i).normalize());
      kp.setXYZ(i, v.x, v.y, v.z);
    }
    kg.computeVertexNormals();
    for (let j = 0; j <= seg[1]; j++) {
      const a = j * (seg[0] + 1),
        b = a + seg[0],
        n = V().fromBufferAttribute(kg.attributes.normal, a).add(V().fromBufferAttribute(kg.attributes.normal, b)).normalize();
      kg.attributes.normal.setXYZ(a, n.x, n.y, n.z);
      kg.attributes.normal.setXYZ(b, n.x, n.y, n.z);
    }
    const ap = this.ap = [1, -1].map((s) => koerper(V(AUGE[0] * s, AUGE[1], .94).normalize()).multiplyScalar(.93)),
      np = koerper(V(0, -.02, 1).normalize()),
      sp = koerper(V(0, -.46, 1).normalize());
    const len = (p) => {
      let l = lerp(.20, .13, smooth(.2, .75, p.z));
      for (const e of ap) l *= lerp(.10, 1, smooth(AR * .92, AR * 2.0, p.distanceTo(e)));
      l *= lerp(.22, 1, smooth(.05, .30, p.distanceTo(np)));
      l *= lerp(.5, 1, smooth(.04, .16, Math.abs(p.y + .40)));
      return l * (1 + .25 * noise(p.x * 4, p.y * 4, p.z * 4));
    };
    const ell = (x, y, z, w = 28, h = 20) => {
      const g = new THREE.SphereGeometry(1, w, h);
      g.scale(x, y, z);
      g.computeVertexNormals();
      return g;
    };
    const fell = mergeGeometries([fellteil(0, kg, len), fellteil(1, ell(.125, .25, .125), .10), fellteil(2, ell(.125, .25, .125), .10), fellteil(3, ell(.24, .075, .11), .09), fellteil(4, ell(.24, .075, .11), .09), fellteil(5, ell(.105, .026, .03, 20, 12), .045), fellteil(6, ell(.105, .026, .03, 20, 12), .045)]);
    const N = this.schichten = mobile ? 18 : 40, fg = new THREE.InstancedBufferGeometry();
    fg.index = fell.index;
    for (const k of ['position', 'normal', 'teil']) fg.setAttribute(k, fell.attributes[k]);
    fg.setAttribute('h', new THREE.InstancedBufferAttribute(new Float32Array(N).map((_, i) => i / (N - 1)), 1));
    fg.instanceCount = N;
    this.T = Array.from({ length: 7 }, () => new THREE.Matrix4());
    this.u = {
      T: { value: this.T },
      t: { value: 0 },
      zug: { value: V(0, 0, 0) },
      dichte: { value: mobile ? 44 : 78 },
      scham: { value: 0 },
      auge: { value: ap },
      finger: { value: V(0, 0, 9) }
    };
    const fm = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      uniforms: this.u,
      alphaToCoverage: !mobile,
      vertexShader: `attribute vec2 teil; attribute float h; uniform mat4 T[7]; uniform float t; uniform vec3 zug,finger; varying vec3 vB,vN,vV,vK,vP; varying float vH,vA; varying float vT;
      void main(){ vB=position; vH=h; vT=teil.x; int i=int(teil.x+.5); mat4 M=T[i]; vec3 n=normalize(mat3(M)*normal), p=(M*vec4(position,1.)).xyz; vP=p; float l=teil.y; vA=l;
        float w=sin(p.x*3.1+t*1.3)*sin(p.y*2.7-t*.9+p.z*2.)*.30; vec3 g=vec3(w,-.62+w*.3,w*.4)+zug; float fd=distance(p,finger); g+=normalize(p-finger+1e-4)*1.5*exp(-fd*fd*9.); g-=n*dot(g,n)*.75; float b=h*h; p+=n*l*h*(1.-.18*b*min(1.,length(g))); p+=g*l*b*.62; vK=normalize(n+g*h*1.1); vec4 q=modelViewMatrix*vec4(p,1.); vN=normalize(mat3(modelMatrix)*n); vK=normalize(mat3(modelMatrix)*vK); vV=normalize(cameraPosition-(modelMatrix*vec4(p,1.)).xyz); gl_Position=projectionMatrix*q; }`,
      fragmentShader: `${LICHT} uniform float dichte,scham; uniform vec3 auge[2]; varying vec3 vB,vN,vV,vK,vP; varying float vH,vA,vT; float h1(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 N=normalize(vN),V=normalize(vV); const mat3 DR=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60); vec3 q=DR*vB*dichte*(vT>4.5?1.3:1.), i=floor(q); float r1=h1(i), r2=h1(i+7.7), r3=h1(i+3.1); float a=1.; if(vH>.001){ vec3 d=q-i-.5-(vec3(r1,r2,r3)-.5)*.42; vec3 bn=DR*normalize(vB); d-=bn*dot(d,bn); float hh=.50+.50*r2; float rad=.64*pow(max(0.,1.-vH/hh),.55); a=smoothstep(rad,rad*.45,length(d)); if(vH>hh||a<.12) discard; }
        vec3 schiefer=vec3(.060,.105,.150), hell=vec3(.74,.79,.82); float o=smoothstep(.20,.62,vP.y+abs(vP.x)*.18)*smoothstep(-.6,.5,vP.y); float ruecken=smoothstep(.34,-.18,vP.z); float maske=max(ruecken,smoothstep(.42,.60,vP.y+.10*sin(vP.x*9.)-.10*exp(-vP.x*vP.x*30.))); if(vT>.5&&vT<4.5) maske=vT<2.5?smoothstep(.05,-.25,-vB.y-.02):.8; if(vT>4.5) maske=1.; maske=smoothstep(.15,.85,maske+(r1-.5)*.35);
        vec3 c=mix(hell,schiefer*(1.+r3*.9),maske); c*=mix(.80,1.12,r2); float be=0.; for(int k=0;k<2;k++) be+=exp(-pow(distance(vP,auge[k]+vec3(0.,-.21,.03))/.105,2.)); if(vT<.5) c=mix(c,vec3(.95,.36,.26),be*(.22+scham*.5)*(1.-maske));
        float ao=mix(.26,1.,pow(vH,.8)); vec3 K=normalize(vK); float n1=max(0.,dot(N,L1)*.62+.38), k1=dot(K,L1), s1=pow(sqrt(max(0.,1.-pow(dot(K,normalize(L1+V)),2.))),26.); float n2=max(0.,dot(N,L2)*.7+.3), rim=pow(1.-max(0.,dot(N,V)),2.2);
        vec3 col=c*(vec3(1.,.95,.89)*n1*1.45*(.65+.35*sqrt(max(0.,1.-k1*k1)))+vec3(.16,.24,.30)*(.7+.5*N.y)+vec3(.35,.66,.95)*n2*.62); col+=vec3(.9,.95,1.)*s1*n1*.10*vH*(.4+c); col+=(vec3(.42,.80,1.10)*max(0.,dot(N,L2)+.45)+vec3(1.,.46,.22)*max(0.,dot(N,L3)+.25)*.8)*rim*vH*(.35+c)*1.15; float kin=smoothstep(-.25,-.95,vP.y); col*=ao*(1.-.45*kin); gl_FragColor=vec4(col,a); }`
    }));
    fm.frustumCulled = false;
    K.add(fm);
    /* Augen mit Iris, Lidern und Spiegelung */
    this.augen = ap.map((p, j) => {
      const g = new THREE.Group();
      g.position.copy(p);
      K.add(g);
      const u = { pup: { value: .34 }, t: this.u.t };
      const e = new THREE.Mesh(new THREE.SphereGeometry(AR, 48, 32), new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: 'varying vec3 o,n,w; void main(){ o=normalize(position); n=normalize(mat3(modelMatrix)*normal); vec4 q=modelMatrix*vec4(position,1.); w=normalize(cameraPosition-q.xyz); gl_Position=projectionMatrix*viewMatrix*q; }',
        fragmentShader: `${LICHT} varying vec3 o,n,w; uniform float pup,t; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 d=normalize(o), N=normalize(n), W=normalize(w); float r=acos(clamp(d.z,-1.,1.))/.86; float a=atan(d.y,d.x); float fa=ns(vec2(a*9.,r*3.))*.55+ns(vec2(a*26.,r*5.))*.45; vec3 iris=mix(vec3(.05,.26,.42),vec3(.42,.82,.98),smoothstep(.35,.95,r)*.55+fa*.5); iris=mix(iris,vec3(1.,.62,.28),smoothstep(.62,.36,r)*.65*fa); iris*=.45+.75*smoothstep(.5,-.7,d.y); vec3 c=mix(iris,vec3(.012,.022,.03),smoothstep(.86,1.,r)); c=mix(vec3(.004,.006,.009),c,smoothstep(pup,pup+.07,r+fa*.03)); c=mix(c,vec3(.66,.72,.76),smoothstep(1.,1.06,r)); float li=max(0.,dot(N,L1))*.75+.35; c*=li*smoothstep(1.25,.35,dot(N,vec3(0.,.72,-.1))+.15); vec3 q=reflect(-W,N); float s=smoothstep(.955,.975,dot(q,normalize(vec3(-.42,.60,.68)))); s+=.55*smoothstep(.990,.996,dot(q,normalize(vec3(.42,-.12,.90)))); float fr=.03+.5*pow(1.-max(0.,dot(N,W)),4.); c+=vec3(1.,.99,.96)*s*2.6+vec3(.30,.55,.72)*fr*smoothstep(-.2,.8,q.y); gl_FragColor=vec4(c,1.); }`
      }));
      g.add(e);
      const lm = new THREE.MeshStandardMaterial({ color: 0x7f97a6, roughness: 1, envMapIntensity: .5, side: THREE.DoubleSide }),
        o = new THREE.Mesh(new THREE.SphereGeometry(AR * 1.07, 40, 20, 0, 6.2832, 0, 1.5708), lm),
        q = new THREE.Mesh(new THREE.SphereGeometry(AR * 1.055, 40, 20, 0, 6.2832, 1.5708, 1.5708), lm);
      g.add(o, q);
      return { g, e, o, q, u };
    });
    const horm = new THREE.MeshPhysicalMaterial({ color: 0x4a4038, roughness: .52, clearcoat: .25, clearcoatRoughness: .5 }),
      schwarz = new THREE.MeshPhysicalMaterial({ color: 0x0d1114, roughness: .28, clearcoat: 1, clearcoatRoughness: .2 });
    this.hoerner = new THREE.Group();
    this.hoerner.add(new THREE.Mesh(horn(1), horm), new THREE.Mesh(horn(-1), horm));
    this.hoerner.children[1].material.side = THREE.DoubleSide;
    K.add(this.hoerner);
    const na = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), schwarz);
    na.scale.set(.074, .048, .045);
    na.position.copy(np).add(V(0, .015, .028));
    K.add(na);
    this.nase = na;
    this.mund = new THREE.Mesh(new THREE.TorusGeometry(.070, .0105, 10, 32, 3.14159), schwarz);
    this.mund.rotation.z = 3.14159;
    this.mund.position.copy(np).add(V(0, -.085, .012));
    K.add(this.mund);
    this.maul = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x4a1216, roughness: .5 }));
    this.maul.position.copy(np).add(V(0, -.115, -.004));
    K.add(this.maul);
    /* Schal, gestrickt */
    const wm = new THREE.MeshStandardMaterial({ color: 0xff5522, roughness: .95, envMapIntensity: .5 }),
      strick = (P, r, zu, flach = 1) => {
        const c = new THREE.CatmullRomCurve3(P, zu), M = zu ? 520 : 150, Q = 40, p = [], ix = [], L = c.getLength();
        for (let i = 0; i <= M; i++) {
          const f = i / M,
            o = c.getPointAt(f),
            T = c.getTangentAt(f),
            A = zu ? V(o.x, 0, o.z).normalize() : V(0, 0, 1),
            B = V().crossVectors(T, A).normalize(),
            a0 = V().crossVectors(B, T).normalize();
          for (let k = 0; k <= Q; k++) {
            const a = k / Q * 6.2832,
              m = Math.abs(Math.sin(f * L * 46 + Math.abs(((k / Q * 10) % 1) - .5) * 3.4)) * .5 + Math.abs(Math.cos(k / Q * 31.416)) * .5,
              R = r * (.86 + .22 * m);
            const x = Math.cos(a) * R * flach, y = Math.sin(a) * R * (zu ? 1.15 : 1.25);
            p.push(o.x + a0.x * x + B.x * y, o.y + a0.y * x + B.y * y, o.z + a0.z * x + B.z * y);
            if (i < M && k < Q) {
              const q = i * (Q + 1) + k;
              ix.push(q, q + 1, q + Q + 1, q + 1, q + Q + 2, q + Q + 1);
            }
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        return new THREE.Mesh(g, wm);
      };
    wm.side = THREE.DoubleSide;
    const ring = Array.from({ length: 24 }, (_, i) => {
      const a = i / 24 * 6.2832, d = V(Math.sin(a), -.44, Math.cos(a)).normalize(), q = koerper(d);
      return V(q.x * 1.045, -.40 + .035 * Math.cos(a * 2 + .4) - .02 * Math.cos(a), q.z * 1.045);
    });
    K.add(strick(ring, .092, true, .8));
    this.ende = new THREE.Group();
    this.ende.position.copy(sp).add(V(.30, .03, .03));
    this.ende.add(strick([V(0, 0, 0), V(.02, -.10, .075), V(.045, -.24, .07), V(.06, -.36, .03)], .085, false, .42), strick([V(-.06, .01, -.01), V(-.07, -.08, .05), V(-.08, -.19, .06), V(-.085, -.27, .035)], .080, false, .42));
    this.ende.add(new THREE.Mesh(new THREE.SphereGeometry(.105, 28, 20).scale(1, .85, .8), wm));
    K.add(this.ende);
    for (const s of [1, -1]) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), schwarz);
      h.scale.set(.15, .085, .19);
      h.position.set(.30 * s, -.90, .22);
      this.scene.add(h);
      (this.fuesse ||= []).push(h);
    }
    /* Schneeboden und Flocken */
    this.boden = new THREE.Mesh(new THREE.PlaneGeometry(26, 26, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { hoch: { value: 0 } },
      vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 p; uniform float hoch; float h(vec2 q){ vec3 v=fract(vec3(q.xyx)*.1031); v+=dot(v,v.yzx+33.33); return fract((v.x+v.y)*v.z); } float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float r=length(p.xz); float w=n(p.xz*1.7)*.5+n(p.xz*5.)*.25+n(p.xz*19.)*.12+n(p.xz*70.)*.13; vec3 c=mix(vec3(.05,.10,.135),vec3(.30,.40,.46),smoothstep(4.2,.2,length(p.xz-vec2(-.7,.8)))); c*=.72+.56*w; vec2 q=p.xz-vec2(.22,-.18); float s=exp(-dot(q*vec2(1.05,1.35),q*vec2(1.05,1.35))*1.5); c*=1.-s*.86*(1.-hoch*.6); float gl=step(.9965,h(floor(p.xz*150.))); c+=gl*vec3(.9,.95,1.)*.6*smoothstep(3.5,.5,r); gl_FragColor=vec4(c,smoothstep(6.8,1.6,r)*.95); }'
    }));
    this.boden.position.y = -.98;
    this.boden.renderOrder = -5;
    this.scene.add(this.boden);
    const r = rng(5),
      sn = mobile ? 90 : 220,
      fp = new Float32Array(sn * 3).map((_, i) => (r() - .5) * [9, 6, 7][i % 3]);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    this.fl = { t: this.u.t, h: { value: 900 } };
    const fo = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: this.fl,
      transparent: true,
      depthWrite: false,
      vertexShader: 'uniform float t,h; varying float a; void main(){ vec3 p=position; p.y=mod(p.y-t*(.22+.12*fract(position.x*7.))+3.,6.)-2.4; p.x+=sin(t*.5+position.z*3.)*.22; vec4 m=modelViewMatrix*vec4(p,1.); a=smoothstep(-1.,-.6,p.y)*smoothstep(3.4,2.4,p.y)*(.35+.5*fract(position.z*9.)); gl_PointSize=h*(.020+.022*fract(position.x*13.))/-m.z*1.6; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.80,.90,.96),smoothstep(1.,.1,d)*a*.75); }'
    }));
    fo.frustumCulled = false;
    this.scene.add(fo);
    /* Zustand */
    this.s = {
      yaw: 0,
      pitch: 0,
      ax: 0,
      ay: 0,
      sq: 1,
      sv: 0,
      y: 0,
      vy: 0,
      lid: 0,
      froh: 0,
      froh2: 0,
      staun: 0,
      schlaf: 0,
      mut: 0,
      roll: 0,
      rl: 0,
      armL: 0,
      armR: 0,
      wink: 0,
      faust: 0,
      scham: 0
    };
    this.blink = 2;
    this.bl = 0;
    this.letzte = performance.now();
    this.stups = 0;
    this.box = null;
    this.v = V();
    this.zugv = V();
    this.py = 0;
    this.ui();
  }
  ui() {
    const el = this.el,
      k = el.querySelector('[data-kamera]'),
      tx = this.kt = el.querySelector('[data-kameratext]');
    this.kb = k;
    k.addEventListener('click', () => (this.strom ? this.kameraAus() : this.kameraAn()));
    el.querySelector('[data-andere]').addEventListener('click', () => this.andere());
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,a,input') || !this.mitte) return;
      const d = Math.hypot(e.clientX - this.mitte[0], (e.clientY - this.mitte[1]) * .9);
      if (d < this.mitte[2]) this.anstupsen();
    });
    el.addEventListener('pointermove', (e) => {
      this.letzte = performance.now();
      if (this.mitte) el.style.cursor = Math.hypot(e.clientX - this.mitte[0], (e.clientY - this.mitte[1]) * .9) < this.mitte[2] && !e.target.closest('button,a') ? 'pointer' : '';
    }, { passive: true });
    new IntersectionObserver(([e]) => {
      this.imBild = e.isIntersecting;
      clearTimeout(this.zu);
      if (!e.isIntersecting && this.strom) this.zu = setTimeout(() => this.kameraAus(), 6000);
    }).observe(el);
  }
  anstupsen() {
    const s = this.s, n = performance.now();
    this.stups = n - (this.lst || 0) < 2200 ? this.stups + 1 : 1;
    this.lst = this.letzte = n;
    if (s.schlaf > .4) {
      s.vy = 2.4;
      s.staun = 1;
    }
    s.sv = -5.2;
    s.froh = 1;
    this.fz = 1.3;
    this.stage.ton?.ping(520 + this.stups * 70, .28, .10, 'triangle');
    if (this.stups >= 3) {
      this.stups = 0;
      s.vy = 4.3;
      s.scham = 1;
      this.stage.ton?.ping(990, .5, .09, 'triangle');
    }
  }
  zeichen(z) { // Antwort auf ein Handzeichen
    const s = this.s, T = this.stage.ton;
    this.letzte = performance.now();
    const A = {
      Open_Palm: [ue('Offene Hand. Er winkt zurück.'), () => {
        s.wink = 1;
        this.wz = 2.4;
        s.froh = .6;
        this.fz = 2.2;
        T?.ping(660, .4, .09, 'triangle');
      }],
      Thumb_Up: [ue('Daumen hoch. Er freut sich.'), () => {
        s.froh = 1;
        this.fz = 2.4;
        s.scham = 1;
        s.sv = -3;
        T?.ping(784, .5, .09, 'triangle');
      }],
      Victory: [ue('Victory. Darauf ein Freudensprung.'), () => {
        s.vy = 4.6;
        s.froh = 1;
        this.fz = 2;
        this.hoch = 1.1;
        T?.ping(880, .5, .1, 'triangle');
      }],
      Closed_Fist: [ue('Faust. Er hält seine dagegen.'), () => {
        s.faust = 1;
        this.qz = 1.6;
        s.sv = -1.5;
        T?.ping(262, .3, .14, 'triangle');
      }],
      Thumb_Down: [ue('Daumen runter. Das trifft ihn.'), () => {
        s.mut = 1;
        this.mz = 2.6;
        T?.ping(220, .8, .1, 'triangle');
      }],
      Pointing_Up: [ue('Er schaut, was da oben ist.'), () => {
        this.oben = 1.8;
        s.staun = .7;
      }],
      ILoveYou: [ue('Er dich auch.'), () => {
        s.scham = 1;
        s.froh = 1;
        this.fz = 2.5;
      }]
    }[z];
    if (!A) return;
    this.kt.textContent = A[0];
    A[1]();
  }
  async kameraAn() {
    const b = this.kb,
      t = this.kt,
      box = this.el.querySelector('[data-sucher]'),
      v = this.vid = box.querySelector('video'),
      c = this.ov = box.querySelector('canvas');
    if (!navigator.mediaDevices?.getUserMedia) {
      t.textContent = ue('Dieser Browser gibt keine Kamera frei. Anstupsen geht trotzdem.');
      return;
    }
    b.disabled = true;
    try {
      t.textContent = ue('Dein Browser fragt jetzt nach der Kamera.');
      const st = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          ...(this.geraet ? { deviceId: { exact: this.geraet } } : { facingMode: 'user' })
        },
        audio: false
      });
      // Die Freigabe kann erst eintreffen, wenn das Kapitel schon verlassen wurde.
      const rect = this.el.getBoundingClientRect();
      if (this.imBild === false || document.hidden || rect.bottom <= 0 || rect.top >= innerHeight) {
        st.getTracks().forEach((track) => track.stop());
        this.kameraAus();
        return;
      }
      this.strom = st;
      v.srcObject = st;
      await v.play();
      if (this.strom !== st) return;
      box.hidden = false;
      c.width = v.videoWidth || 640;
      c.height = v.videoHeight || 480;
      if (!this.hand) {
        t.textContent = ue('Einen Moment, die Handerkennung wird geladen (einmalig rund 22 MB).');
        const base = new URL('../../vendor/mediapipe/', import.meta.url).href,
          M = await import(base + 'vision_bundle.js'),
          f = await M.FilesetResolver.forVisionTasks(base + 'wasm'),
          o = {
            baseOptions: { modelAssetPath: base + 'gesture.task', delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: .45,
            minHandPresenceConfidence: .45,
            minTrackingConfidence: .45
          };
 /* CPU mit Absicht: auf der Grafikkarte bleiben Zeichen wie Victory unerkannt */ this.hand = await M.GestureRecognizer.createFromOptions(f, o);
      }
      if (!this.strom) return;
      t.textContent = ue('Los geht’s. Zeig ihm eine offene Hand.');
      b.textContent = ue('Kamera ausschalten');
      this.dunkel = 0;
      this.gesagt = false;
      const alle = (await navigator.mediaDevices.enumerateDevices()).filter((g) => g.kind === 'videoinput' && g.deviceId);
      if (this.strom !== st) return;
      this.el.querySelector('[data-andere]').hidden = alle.length < 2;
      this.alle = alle.map((g) => g.deviceId);
    } catch (e) {
      this.kameraAus();
      t.textContent = e?.name === 'NotAllowedError' ? ue('Ohne Erlaubnis bleibt die Kamera aus. Anstupsen geht trotzdem.') : e?.name === 'NotFoundError' ? ue('Ich finde keine Kamera. Anstupsen geht trotzdem.') : ['NotReadableError', 'AbortError'].includes(e?.name) ? ue('Die Kamera ist gerade von einem anderen Programm belegt. Schliess es und versuch es nochmals.') : ue('Die Handerkennung startet hier nicht. Anstupsen geht trotzdem.');
      if (!['NotAllowedError', 'NotFoundError', 'NotReadableError', 'AbortError'].includes(e?.name)) console.warn('Kamera:', e);
    } finally {
      b.disabled = false;
    }
  }
  kameraAus() {
    this.strom?.getTracks().forEach((x) => x.stop());
    this.strom = null;
    this.handort = null;
    if (this.vid) this.vid.srcObject = null;
    this.el.querySelector('[data-sucher]').hidden = true;
    this.kb.textContent = ue('Kamera einschalten');
    this.el.querySelector('[data-andere]').hidden = true;
    this.kt.textContent = ue('Kamera ist aus.');
  }
  andere() {
    const w = this.strom?.getVideoTracks()[0]?.getSettings().deviceId, l = this.alle || [], i = l.indexOf(w);
    if (l.length < 2) return;
    this.geraet = l[(i + 1) % l.length];
    this.kameraAus();
    this.kameraAn();
  }
  /* Kommt nur Schwarz an, liegt es fast immer an der Abdeckung */
  schwarz(v, n) {
    if (n - (this.ds || 0) < 500) return;
    this.ds = n;
    const c = this.dc ??= Object.assign(document.createElement('canvas'), { width: 16, height: 12 }),
      g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(v, 0, 0, 16, 12);
    const d = g.getImageData(0, 0, 16, 12).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    s /= 576;
    if (s < 7) {
      if (++this.dunkel === 3) {
        this.kt.textContent = ue('Ich sehe nur Schwarz. Ist die Abdeckung noch auf der Kamera?');
        this.gesagt = true;
      }
    } else {
      this.dunkel = 0;
      if (this.gesagt) {
        this.gesagt = false;
        this.kt.textContent = ue('Jetzt sehe ich dich. Zeig ihm eine offene Hand.');
      }
    }
  }
  sehen() {
    const v = this.vid, n = performance.now();
    if (!this.strom || !this.hand || v.readyState < 2 || n - (this.ls || 0) < (this.takt || 90)) return;
    this.ls = n;
    this.schwarz(v, n);
    let r;
    try {
      r = this.hand.recognizeForVideo(v, n);
    } catch {
      return;
    }
    this.dauer = performance.now() - n;
    this.takt = Math.min(400, Math.max(80, this.dauer * 5));
    const g = this.ov.getContext('2d'), W = this.ov.width, H = this.ov.height;
    g.clearRect(0, 0, W, H);
    const p = r.landmarks?.[0];
    if (!p) {
      this.handort = null;
      this.zg = null;
      this.zn = 0;
      return;
    }
    this.letzte = n;
    g.strokeStyle = '#ff7a48';
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (const k of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]) {
      g.beginPath();
      k.forEach((i, j) => g[j ? 'lineTo' : 'moveTo'](p[i].x * W, p[i].y * H));
      g.stroke();
    }
    g.fillStyle = '#e9f0f4';
    p.forEach((q) => {
      g.beginPath();
      g.arc(q.x * W, q.y * H, 5, 0, 7);
      g.fill();
    });
    this.handort = [1 - p[9].x * 2, 1 - p[9].y * 2];
    const z = r.gestures?.[0]?.[0];
    const na = z && z.score > .55 && z.categoryName !== 'None' ? z.categoryName : null;
    if (na && na === this.zg) {
      if (++this.zn === 4 && (na !== this.lz || n - (this.lzt || 0) > 3200)) {
        this.lz = na;
        this.lzt = n;
        this.zeichen(na);
      }
    } else {
      this.zg = na;
      this.zn = 0;
    }
  }
  get lebt() { return !!this.strom; }
  update({ p, dt, t, pointer, stage, vis }) {
    const s = this.s, u = this.u, D = (k, z, v) => (s[k] = reduce ? z : damp(s[k], z, v, dt));
    u.t.value = t;
    this.fl.h.value = stage.H;
    this.sehen();
    /* wach oder müde */
    const ruhe = (performance.now() - Math.max(this.letzte, stage.lastMove || 0)) / 1000,
      sch = ruhe > 14 && !this.strom && !reduce ? 1 : 0;
    if (!sch && s.schlaf > .75) {
      s.staun = 1;
      s.vy = 1.8;
    }
    D('schlaf', sch, sch ? .7 : 7);
    for (const [k, f] of [['fz', 'froh'], ['wz', 'wink'], ['qz', 'faust'], ['mz', 'mut']]) if (this[k] > 0) {
      this[k] -= dt;
    } else s[f] = damp(s[f], 0, 4, dt);
    s.staun = damp(s.staun, 0, 1.8, dt);
    s.scham = damp(s.scham, 0, .5, dt);
    u.scham.value = s.scham;
    this.hoch = Math.max(0, (this.hoch || 0) - dt);
    this.oben = Math.max(0, (this.oben || 0) - dt);
    /* Blick: Hand, sonst Zeiger, sonst umherschauen */
    const br = this.breit, mx = br ? this.shift * 2 : 0, my = br ? 0 : this.shiftY * 2;
    let zx, zy;
    if (this.handort) {
      zx = this.handort[0] * .9;
      zy = this.handort[1] * .7;
    } else if (ruhe < 5) {
      zx = clamp((stage.ptr.x - mx) * 1.15, -1.1, 1.1);
      zy = clamp((stage.ptr.y - my) * .9, -.9, .9);
    } else {
      zx = Math.sin(t * .37) * .5 + Math.sin(t * .91) * .2;
      zy = Math.sin(t * .53) * .25;
    }
    if (this.oben) zy = 1;
    if (s.schlaf > .3) {
      zx *= 1 - s.schlaf;
      zy = lerp(zy, -.35, s.schlaf);
    }
    if (s.mut > .1) zy = lerp(zy, -.7, s.mut);
    D('ax', zx, 13);
    D('ay', zy, 13);
    D('yaw', zx * .62, 3.6);
    D('pitch', -zy * .24, 3.6);
    D('roll', zx * -.07 + (s.froh > .4 ? Math.sin(t * 7) * .05 * s.froh : 0), 4);
    /* Hüpfen und Federn */
    const vy0 = s.vy;
    if (s.y > 0 || s.vy > 0) {
      s.vy -= 13 * dt;
      s.y += s.vy * dt;
      if (s.y <= 0) {
        s.y = 0;
        s.sv += s.vy * 1.1;
        s.vy = 0;
        if (vy0 < -1.5) stage.ton?.ping(180, .16, .10, 'triangle', false);
      }
    }
    s.sv += ((1 - s.sq) * 190 - s.sv * 11) * dt;
    s.sq = clamp(s.sq + s.sv * dt, .62, 1.3);
    const atem = Math.sin(t * lerp(1.9, 1.05, s.schlaf)) * lerp(.010, .022, s.schlaf),
      q = (s.sq + atem) * (1 + clamp(s.vy * .022, -.06, .10)),
      K = this.kap;
    K.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q));
    K.position.set(0, s.y - .92 * (1 - q) * .92 - s.schlaf * .05, 0);
    K.rotation.set(s.pitch + s.schlaf * .10, s.yaw, s.roll, 'YXZ');
    this.fuesse.forEach((f, i) => f.position.set(.30 * (i ? -1 : 1), -.90 + s.y * .94, .22));
    this.boden.material.uniforms.hoch.value = clamp(s.y * 1.4);
    /* Fell schwingt nach */
    const ge = (K.position.y - this.py) / dt;
    this.py = K.position.y;
    this.lyaw ??= s.yaw;
    const dy = (s.yaw - this.lyaw) / dt;
    this.lyaw = s.yaw;
    this.zugv.set(clamp(-dy * .25, -.8, .8), clamp(-ge * .34, -.9, 1.1), 0);
    u.zug.value.lerp(this.zugv, reduce ? 0 : 1 - Math.exp(-9 * dt));
    /* Lider, Pupillen */
    this.blink -= dt;
    if (this.blink < 0) {
      this.bl = 1;
      this.blink = 1.8 + Math.random() * 3.6;
    }
    this.bl = Math.max(0, this.bl - dt * 6.5);
    const zu = reduce ? 0 : Math.max(Math.sin(Math.min(1, this.bl) * 3.14159), s.schlaf),
      fr = clamp(s.froh + s.faust * .3),
      offen = lerp(-1.02 - s.staun * .25 + s.mut * .55, .62, zu);
    this.augen.forEach(({ e, o, q: un, u: au }, i) => {
      e.rotation.set(-s.ay * .42, clamp(s.ax * .78 - s.yaw * .5, -.55, .55) + (i ? .06 : -.06), 0, 'YXZ');
      o.rotation.x = offen + fr * .30 * (1 - zu);
      un.rotation.x = lerp(1.15, .12, fr) * (1 - zu) - zu * .55;
      o.rotation.z = (i ? -1 : 1) * s.mut * .3;
      au.pup.value = damp(au.pup.value, .33 + s.staun * .16 + s.froh * .06, 6, dt);
    });
    this.mund.scale.set(lerp(1, 1.35, s.froh), lerp(.62, 1.15, s.froh) * (1 - s.mut * 1.7), 1);
    const auf = clamp(s.staun * 1.2 + (s.froh > .85 ? .8 : 0) + s.schlaf * (.35 + .3 * Math.sin(t * 1.05)));
    this.maul.scale.set(.034 + auf * .014, .004 + auf * .040, .022);
    this.maul.visible = auf > .06;
    this.mund.visible = auf < .5 || s.froh > .5;
    this.ende.rotation.set(clamp(-ge * .10, -.5, .5) + Math.sin(t * 1.2) * .03, 0, clamp(-dy * .05, -.3, .3) + Math.sin(t * .9) * .03);
    /* Arme, Ohren, Brauen */
    D('armL', this.hoch ? 2.55 : s.faust > .2 ? 1.2 : s.froh * .7, 9);
    D('armR', s.wink > .2 ? 2.35 : this.hoch ? 2.55 : s.froh * .7, 9);
    const T = this.T,
      M = new THREE.Matrix4(),
      E = new THREE.Euler(),
      setz = (i, x, y, z, rx, ry, rz, oy = 0) => {
        T[i].makeRotationFromEuler(E.set(rx, ry, rz));
        if (oy) T[i].multiply(M.makeTranslation(0, oy, 0));
        T[i].elements[12] += x;
        T[i].elements[13] += y;
        T[i].elements[14] += z;
      };
    const wi = s.wink > .2 ? Math.sin(t * 11) * .35 * s.wink : 0;
    setz(1, -.74, -.10, .24, -.35 - s.faust * 1.05, 0, -.42 - s.armL * (1 - s.faust * .75), -.20);
    setz(2, .74, -.10, .24, -.35, 0, .42 + s.armR + wi, -.20);
    const oh = s.schlaf * .35 + s.mut * .5 - s.staun * .4 + Math.max(0, Math.sin(t * .8) - .97) * 9;
    setz(3, .80, .50, -.02, 0, -.3, .10 - oh + Math.sin(t * 1.1) * .03);
    setz(4, -.80, .50, -.02, 0, .3, -.10 + oh - Math.sin(t * 1.3) * .03);
    const bh = s.staun * .06 + s.froh * .025 - s.mut * .02;
    for (const i of [0, 1]) {
      const f = i ? -1 : 1, a = this.ap[i];
      setz(5 + i, a.x * 1.04, a.y + .235 + bh, a.z + .045, -.55, f * .28, f * (-.10 - s.mut * .42 + s.froh * .06));
    }
    if (ruhe < 4 && this.mitte) {
      const a = (stage.ptr.x - mx) / .62, b = (stage.ptr.y - my + .05) / 1.02;
      u.finger.value.set(clamp(a, -2, 2) * .95 * Math.cos(s.yaw), clamp(b, -2, 2) * .98, Math.sqrt(Math.max(0, 1 - a * a - b * b)) * .85 + .05);
    } else u.finger.value.set(0, 0, 9);
    const C = this.camera, d = br ? 7.1 : 11.6;
    C.position.set(pointer.x * .5 + Math.sin(t * .15) * .1, .42 + pointer.y * .2, d);
    C.lookAt(0, .12, 0);
    this.v.set(0, .05 + s.y, 0);
    C.updateMatrixWorld();
    this.v.project(C);
    this.mitte = [(this.v.x * .5 + .5) * stage.w, (.5 - this.v.y * .5) * stage.h, stage.h * (br ? .30 : .19)];
  }
}
