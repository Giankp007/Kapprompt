/* 02 Ein echtes Protein (GFP, Messdaten 1EMA): Fäden verbinden die Paare, die sich am Schluss nahe sind, die Perlenkette zieht sich
   daran in ihre Form, wird zum Band, beginnt zu leuchten. Daneben die Karte aller Paare, wie eine KI sie schätzt.
   Dann fährt die Kamera zurück: Es ist einer der Leuchtpunkte an einer Qualle. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { qualle, rand } from '../core/qualle.js';
import { json, rng, noise, smooth, lerp, clamp, mobile, damp } from '../core/util.js';

/* Charakter der Aminosäuren: meidet Wasser, mag Wasser, positiv, negativ */
const FARBE = (a) => ('KR'.includes(a) ? 0xff6a36 : 'DE'.includes(a) ? 0x2f86d6 : 'STNQYHC'.includes(a) ? 0x8fd0e4 : 0xe6edf0);

const V = (a) => new THREE.Vector3(...a);
export class Protein extends Welt {
  async init() {
    this.shift = .17;
    this.shiftY = .16;
    this.look = { exposure: 1.0, bloom: .5, radius: .7, threshold: .95, vig: .55 };
    this.camera.fov = 28;
    this.grund(0x0b1c25, 0x17333f, 0x2b5564, .35, .1);
    this.scene.fog = new THREE.FogExp2(0x16303b, .0030);
    const d = await json('gfp.json'), n = d.ca.length;
    this.n = n;
    this.ss = d.ss;
    this.aa = d.aa;
    this.ca = d.ca.map(V);
    this.o = d.o.map((v) => V(v).normalize());
    // gemessene Bandrichtung, geglättet
    const C = this.ca;
    {
      let v0 = null;
      this.NN = C.map((_, i) => {
        const T = this.rahmen(C, i)[0], v = this.o[i].clone();
        v.addScaledVector(T, -v.dot(T)).normalize();
        if (v0 && v0.dot(v) < 0) v.negate();
        return (v0 = v);
      });
      for (let i = 1; i < n - 1; i++) if (this.ss[i] !== 1) this.NN[i].multiplyScalar(2).add(this.NN[i - 1]).add(this.NN[i + 1]).normalize();
    }
    this.P = C.map((v) => v.clone());
    this.G = C.map((v) => v.clone());
    this.N = C.map(() => new THREE.Vector3(0, 1, 0));
    this.w = new Float32Array(n);
    // Endform: Pfeile und Schleifen geglättet, damit das Band ruhig liegt
    this.Z = C.map((v) => v.clone());
    {
      const G = this.Z, q = new THREE.Vector3();
      for (let r = 0; r < 2; r++) {
        let v = G[0].clone();
        for (let i = 1; i < n - 1; i++) {
          const k = this.ss[i] === 1 ? 0 : this.ss[i] === 2 ? .8 : r ? 0 : .7;
          q.copy(v).add(G[i + 1]).multiplyScalar(.5);
          v = G[i].clone();
          G[i].lerp(q, k * .5);
        }
      }
    }
    // Weg der losen Kette: eine flache Spirale rund um die Zielform, sie wird von innen her aufgewickelt
    {
      const p = [], N = 4.2;
      for (let i = 0; i <= 260; i++) {
        const x = i / 260 * N, a = .9 - x * 6.28319, r = 17 + 11 * smooth(0, .45, x) + x * 6.6;
        p.push(new THREE.Vector3(Math.cos(a) * r * 1.0, Math.sin(a) * r * .25 + 2.0 * Math.sin(a * 2.3 + x) + Math.cos(a) * r * .16, Math.sin(-a) * r * .92));
      }
      this.weg = new THREE.CatmullRomCurve3(p, false, 'centripetal');
    }
    this.weg.arcLengthDivisions = 1400;
    this.wl = this.weg.getLength();
    this.wt = Array.from({ length: 1000 }, (_, i) => this.weg.getPointAt(i / 999));
    // Band-Geometrie
    const sub = this.sub = mobile ? 5 : 8, ring = this.ring = mobile ? 8 : 12, m = this.m = (n - 1) * sub + 1;
    this.pos = new Float32Array(m * ring * 3);
    this.nrm = new Float32Array(m * ring * 3);
    const s = new Float32Array(m * ring), idx = [];
    for (let i = 0; i < m; i++) for (let k = 0; k < ring; k++) {
      s[i * ring + k] = i / (m - 1);
      if (i < m - 1) {
        const q = i * ring + k, w = i * ring + (k + 1) % ring;
        idx.push(q, w, q + ring, w, w + ring, q + ring);
      }
    }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    g.setIndex(idx);
    // Bandbreite und -dicke pro Rest (Faltblätter mit Pfeilspitze)
    this.bw = [];
    this.bh = [];
    for (let i = 0; i < n; i++) {
      const k = this.ss[i];
      let w = k === 2 ? 1.25 : k === 1 ? 1.5 : .34;
      if (k === 2 && this.ss[i + 1] !== 2) w = .5;
      else if (k === 2 && this.ss[i + 2] !== 2) w = 2.1;
      this.bw[i] = w;
      this.bh[i] = k ? .27 : .34;
    }
    this.uG = { value: 0 };
    this.uK = { value: new THREE.Vector3() };
    const mat = this.mat = new THREE.MeshPhysicalMaterial({
      color: 0xd3e0e7,
      roughness: .34,
      metalness: 0,
      clearcoat: .7,
      clearcoatRoughness: .25,
      sheen: .4,
      sheenColor: new THREE.Color(0x9fd0e0),
      side: THREE.DoubleSide
    });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uG = this.uG;
      sh.uniforms.uK = this.uK;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float s; varying float vS; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=s; vP=position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS; varying vec3 vP; uniform float uG; uniform vec3 uK;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(.50,.70,.84), vec3(1.04,1.0,.94), smoothstep(.0,1.,vS));')
        .replace('#include <emissivemap_fragment>', 'float dk=distance(vP,uK); totalEmissiveRadiance += vec3(.10,1.,.34)*uG*(exp(-dk*.20)*1.9+exp(-dk*.09)*.10);');
    };
    this.band = new THREE.Mesh(g, mat);
    this.band.frustumCulled = false;
    this.gr = new THREE.Group();
    this.gr.add(this.band);
    this.scene.add(this.gr);
    // Perlenkette: jede Aminosäure eine Kugel mit ihrem Buchstaben
    const farbe = new THREE.Color();
    this.perl = new THREE.InstancedMesh(new THREE.SphereGeometry(1, mobile ? 20 : 32, mobile ? 14 : 22), new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: .8, clearcoatRoughness: .2 }), n);
    for (let i = 0; i < n; i++) this.perl.setColorAt(i, farbe.set(FARBE(this.aa[i])));
    this.perl.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.perl.frustumCulled = false;
    this.gr.add(this.perl);
    await document.fonts.load('700 90px "Mona Sans"').catch(() => { });
    const ABC = 'ACDEFGHIKLMNPQRSTVWY', tc = document.createElement('canvas');
    tc.width = 640;
    tc.height = 512;
    const tg = tc.getContext('2d');
    tg.fillStyle = '#fff';
    tg.font = '720 92px "Mona Sans", sans-serif';
    tg.textAlign = 'center';
    tg.textBaseline = 'middle';
    [...ABC].forEach((b, i) => tg.fillText(b, (i % 5) * 128 + 64, (i / 5 | 0) * 128 + 68));
    const tt = new THREE.CanvasTexture(tc);
    tt.anisotropy = 8;
    const bg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    this.bo = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    bg.setAttribute('ort', this.bo);
    bg.setAttribute('bst', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).map((_, i) => {
      const a = this.aa[i / 3 | 0], k = ABC.indexOf(a);
      return i % 3 === 0 ? (k % 5) / 5 : i % 3 === 1 ? 1 - ((k / 5 | 0) + 1) / 4 : 'KRDE'.includes(a) ? 1 : 0;
    }), 3));
    bg.instanceCount = n;
    this.uB = { k: { value: tt } };
    this.bst = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      uniforms: this.uB,
      transparent: true,
      depthWrite: false,
      vertexShader: 'attribute vec4 ort; attribute vec3 bst; varying vec2 u; varying float h; void main(){ u=bst.xy+uv*vec2(.2,.25); h=bst.z; float r=ort.w; vec4 v=modelViewMatrix*vec4(ort.xyz,1.); v.xyz+=normalize(-v.xyz)*r*1.04; v.xy+=position.xy*r*1.5; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'uniform sampler2D k; varying vec2 u; varying float h; void main(){ float m=texture2D(k,u).a; if(m<.02) discard; gl_FragColor=vec4(mix(vec3(.012,.03,.045),vec3(1.4),h),m); }'
    }));
    this.bst.frustumCulled = false;
    this.bst.renderOrder = 3;
    this.gr.add(this.bst);
    // Chromophor: die Atome, die leuchten
    const cro = d.cro, kc = new THREE.Vector3();
    cro.forEach((x) => kc.add(V(x)));
    kc.divideScalar(cro.length);
    this.uK.value.copy(kc);
    this.atom = new THREE.InstancedMesh(new THREE.SphereGeometry(.42, 20, 14), new THREE.MeshStandardMaterial({ color: 0x3f8f57, emissive: 0x2bff77, emissiveIntensity: 0, roughness: .4 }), cro.length);
    const M = new THREE.Matrix4();
    cro.forEach((x, i) => this.atom.setMatrixAt(i, M.makeTranslation(x[0], x[1], x[2])));
    this.gr.add(this.atom);
    this.licht = new THREE.PointLight(0x3dff86, 0, 60, 1.6);
    this.licht.position.copy(kc);
    this.gr.add(this.licht);
    this.scene.environment = studio(this.stage.renderer, [[-6, 5, 4, 7, 3, 0xdcecf5, 3.6], [6, 2, 3, 2, 8, 0xbfd8e6, 2.4], [0, -6, 2, 9, 3, 0x20303a, 1.4], [2, 4, -7, 9, 2, 0x8fc0d8, 4], [-7, -1, -4, 2, 7, 0xff8a5a, 1.6]], 0x04070a);
    this.scene.environmentIntensity = .85;
    const L = new THREE.DirectionalLight(0xe9f3f8, 2.6);
    L.position.set(-20, 30, 30);
    this.scene.add(L);
    // schwebende Teilchen (Wasser)
    const q = rng(9), k = mobile ? 250 : 800, sp = new Float32Array(k * 3).map(() => (q() - .5) * 170);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.staub = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x6f94a6, size: .22, transparent: true, opacity: .5, depthWrite: false }));
    this.scene.add(this.staub);
    // Fäden: Paare, die in der Kette weit auseinander, in der Form aber Nachbarn sind
    {
      const L = [];
      for (let i = 0; i < n; i++) for (let j = i + 5; j < n; j++) if (this.Z[i].distanceTo(this.Z[j]) < 6.2) L.push([i, j]);
      const zu = rng(4);
      this.FD = L.filter((_, i) => zu() < (mobile ? .55 : .8));
      const k = this.FD.length, g = new THREE.BufferGeometry();
      this.fp = new Float32Array(k * 6);
      this.fl = new Float32Array(k * 2);
      const fr = new Float32Array(k * 2), fe = new Float32Array(k * 2);
      this.FD.forEach((_, i) => {
        fr[i * 2] = fr[i * 2 + 1] = zu();
        fe[i * 2 + 1] = 1;
      });
      g.setAttribute('position', new THREE.BufferAttribute(this.fp, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('l', new THREE.BufferAttribute(this.fl, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('r', new THREE.BufferAttribute(fr, 1));
      g.setAttribute('e', new THREE.BufferAttribute(fe, 1));
      this.uF = { q: { value: 0 }, k: { value: 0 }, t: { value: 0 } };
      this.faden = new THREE.LineSegments(g, new THREE.ShaderMaterial({
        uniforms: this.uF,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'attribute float l,r,e; uniform float q; varying float L,R,E,A; void main(){ L=l; R=r; E=e; A=smoothstep(r*.75,r*.75+.25,q); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float L,R,E,A; uniform float k,t; void main(){ float nah=smoothstep(34.,7.,L), z=abs(E-.5)*2.; if(z<1.-A) discard; float p=exp(-pow((fract(E*.5+t*.22+R*7.)-.5)*9.,2.)); vec3 c=mix(vec3(.30,.62,.95),vec3(1.,.40,.10),nah); gl_FragColor=vec4(c*(mix(.20,.80,nah)+p*mix(1.0,1.1,nah))*k,1.); }'
      }));
      this.faden.frustumCulled = false;
      this.faden.renderOrder = 4;
      this.gr.add(this.faden);
    }
    // Karte aller Paare: echte Abstände, am Anfang nur geraten
    {
      const c = this.karte = this.el.querySelector('.paare');
      if (c) {
        this.kg = c.getContext('2d');
        this.kb = this.kg.createImageData(n, n);
        const D = this.kd = new Float32Array(n * n),
          U = this.ku = new Float32Array(n * n),
          S = this.ks = new Float32Array(n * n);
        for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
          const d = C[i].distanceTo(C[j]), a = j - i, v = Math.exp(-((d / 13) ** 2)) + .25 * Math.exp(-d / 26);
          D[i * n + j] = D[j * n + i] = v;
          const u = .10 + .75 * Math.exp(-a / 7) + .32 * (noise(i * .055, j * .055, 3) + .6 * noise(i * .16, j * .16, 8));
          U[i * n + j] = U[j * n + i] = u;
          S[i * n + j] = S[j * n + i] = clamp(.5 + .55 * noise(i * .04 + 9, j * .04, 1) + .18 * noise(i * .5, j * .5, 5));
        }
        this.kq = -1;
      }
    }
    // Zielform aus Glas: zuerst nur eine Ahnung, dann immer schärfer
    this.f = -1;
    this.mo = -1;
    this.falte(1, 0, 1);
    const zg = new THREE.BufferGeometry();
    zg.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(), 3));
    zg.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(), 3));
    zg.setIndex(this.geo.index);
    this.glas = new THREE.Mesh(zg, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { k: { value: 1 }, t: { value: 0 }, w: { value: 1 } },
      vertexShader: 'varying vec3 n,v; varying float y; uniform float t,w; void main(){ vec3 o=position, a=vec3(sin(o.y*.21+t*1.1+o.z*.13),sin(o.z*.19-t*.9+o.x*.11),sin(o.x*.23+t*1.3+o.y*.09))*6.+vec3(sin(o.z*.9+t*2.1),sin(o.x*.8-t*1.7),sin(o.y*.85+t*1.9))*1.8; vec4 e=modelViewMatrix*vec4(o+a*w,1.); n=normalMatrix*normal; v=-e.xyz; y=position.y; gl_Position=projectionMatrix*e; }',
      fragmentShader: 'varying vec3 n,v; varying float y; uniform float k,t; void main(){ float f=1.-abs(dot(normalize(n),normalize(v))); float w=exp(-pow((y-mod(t*9.,90.)+45.)*.16,2.)); gl_FragColor=vec4(vec3(.36,.74,.92)*(pow(f,2.2)*.42+.018+w*.10)*k,1.); }'
    }));
    this.glas.frustumCulled = false;
    this.glas.renderOrder = 2;
    this.gr.add(this.glas);
    // Qualle: das Protein sitzt an ihrem Rand
    this.QR = 1500;
    this.qu = qualle();
    this.qu.scale.setScalar(this.QR);
    this.qu.rotation.set(.20, 0, -.26);
    this.qw = -.55;
    this.scene.add(this.qu);
    this.qo = new THREE.Vector3();
    this.zi = new THREE.Vector3();
    this.f = -1;
  }
  rahmen(P, i) { // Rahmen aus drei aufeinanderfolgenden Punkten
    const n = P.length, a = P[Math.max(0, i - 1)], b = P[i], c = P[Math.min(n - 1, i + 1)];
    const t = new THREE.Vector3().subVectors(c, a).normalize(),
      u = new THREE.Vector3().subVectors(b, a).add(new THREE.Vector3().subVectors(b, c));
    u.addScaledVector(t, -u.dot(t));
    if (u.lengthSq() < 1e-5) u.set(-t.y, t.x, 0);
    u.normalize();
    return [t, u, t.clone().cross(u)];
  }
  aufWeg(s, out) {
    const x = clamp(s / this.wl) * 998.99, i = x | 0;
    return out.lerpVectors(this.wt[i], this.wt[i + 1], x - i);
  }
  /* Die Kette wird Perle für Perle in ihre Endform gezogen. f = Fortschritt, a = Blickrichtung */
  falte(f, a, mo = 0) { // mo: 0 = Perlen, 1 = Band
    if (f === this.f && mo === this.mo && (f >= 1 || a === this.fa)) return;
    this.f = f;
    this.fa = a;
    this.mo = mo;
    const n = this.n,
      P = this.G,
      Z = this.Z,
      w = this.w,
      F = lerp(-7, n + 17, f),
      co = Math.cos(a),
      si = Math.sin(a),
      q = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const k = w[i] = 1 - smooth(0, 16, i - F);
      if (k >= 1) {
        P[i].copy(Z[i]);
        continue;
      }
      this.aufWeg(Math.max(0, i - F) * 3.8, q);
      const x = q.x * co + q.z * si, z = -q.x * si + q.z * co;
      P[i].set(lerp(x, Z[i].x, k), lerp(q.y, Z[i].y, k), lerp(z, Z[i].z, k));
    }
    // Abstände in der Übergangszone ausgleichen: die Kette reisst nie
    const u = Math.max(1, Math.floor(F)), o = Math.min(n - 1, u + 30);
    if (f > 0 && f < 1) for (let r = 0; r < 6; r++) for (let i = u; i <= o; i++) {
      q.subVectors(P[i], P[i - 1]);
      const l = q.length() || 1, d = (l - 3.8) / l * .5;
      q.multiplyScalar(d);
      if (i > u) {
        P[i - 1].add(q);
        P[i].sub(q);
      } else P[i].sub(q);
    }
    for (let i = 0; i < n; i++) {
      const k = smooth(.4, 1, w[i]);
      if (k >= 1) this.N[i].copy(this.NN[i]);
      else {
        const R = this.rahmen(P, i)[1];
        if (R.dot(this.NN[i]) < 0) R.negate();
        this.N[i].copy(R).lerp(this.NN[i], k).normalize();
      }
    }
    // Spline und Querschnitt
    const { sub, ring, pos, nrm } = this,
      T = new THREE.Vector3(),
      S = new THREE.Vector3(),
      U = new THREE.Vector3(),
      Q = new THREE.Vector3();
    const U0 = this.um ??= new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const y = clamp((Z[i].y + 24) / 48);
      U0[i] = smooth(0, 1, clamp((mo * 1.45 - y) / .45));
    }
    let last = null;
    const cen = [0, 0, 0];
    const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
      dc = (a, b, c, d, t) => .5 * ((c - a) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t);

    for (let j = 0; j < this.m; j++) {
      const i = Math.min(n - 2, (j / sub) | 0),
        t = j / sub - i,
        a = P[Math.max(0, i - 1)],
        b = P[i],
        c = P[i + 1],
        d = P[Math.min(n - 1, i + 2)];
      Q.set(cr(a.x, b.x, c.x, d.x, t), cr(a.y, b.y, c.y, d.y, t), cr(a.z, b.z, c.z, d.z, t));
      T.set(dc(a.x, b.x, c.x, d.x, t), dc(a.y, b.y, c.y, d.y, t), dc(a.z, b.z, c.z, d.z, t)).normalize();
      S.lerpVectors(this.N[i], this.N[i + 1], t);
      S.addScaledVector(T, -S.dot(T));
      if (S.lengthSq() < 1e-4) S.copy(last || U);
      S.normalize();
      U.crossVectors(T, S);
      last = S.clone();
      let bw = lerp(this.bw[i], this.bw[i + 1], t);
      if (this.ss[i] === 2 && this.bw[i] > 2) bw = lerp(2.1, .34, t);
      const en = clamp(Math.min(j, this.m - 1 - j) / (sub * .55)),
        fw = lerp(U0[i], U0[i + 1], t),
        kappe = Math.max(.02, Math.sqrt(1 - (1 - en) ** 2)),
        W = lerp(.42, bw, fw) * kappe,
        H = lerp(.42, lerp(this.bh[i], this.bh[i + 1], t), fw) * kappe;
      for (let k = 0; k < ring; k++) {
        const x = k / ring * 6.28319,
          co = Math.cos(x),
          si = Math.sin(x),
          sq = W > .6 ? .55 : 1,
          cx = Math.sign(co) * Math.abs(co) ** sq,
          sx = Math.sign(si) * Math.abs(si) ** sq,
          o = (j * ring + k) * 3;
        pos[o] = Q.x + S.x * cx * W + U.x * sx * H;
        pos[o + 1] = Q.y + S.y * cx * W + U.y * sx * H;
        pos[o + 2] = Q.z + S.z * cx * W + U.z * sx * H;
        const nx = co / W, ny = si / H, l = Math.hypot(nx, ny);
        nrm[o] = (S.x * nx + U.x * ny) / l;
        nrm[o + 1] = (S.y * nx + U.y * ny) / l;
        nrm[o + 2] = (S.z * nx + U.z * ny) / l;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
    const M = this.perl.instanceMatrix.array, O = this.bo.array;
    let da = false;
    for (let i = 0; i < n; i++) {
      const m = i * 16, l = i * 4, v = P[i], r = 1.55 * (1 - smooth(0, .8, U0[i]));
      if (r > .01) da = true;
      M[m] = M[m + 5] = M[m + 10] = r;
      M[m + 15] = 1;
      M[m + 12] = O[l] = v.x;
      M[m + 13] = O[l + 1] = v.y;
      M[m + 14] = O[l + 2] = v.z;
      O[l + 3] = r;
    }
    if (this.faden) {
      const F = this.fp, L = this.fl, D = this.FD;
      for (let i = 0; i < D.length; i++) {
        const a = P[D[i][0]], b = P[D[i][1]], o = i * 6;
        F[o] = a.x;
        F[o + 1] = a.y;
        F[o + 2] = a.z;
        F[o + 3] = b.x;
        F[o + 4] = b.y;
        F[o + 5] = b.z;
        L[i * 2] = L[i * 2 + 1] = a.distanceTo(b);
      }
      this.faden.geometry.attributes.position.needsUpdate = this.faden.geometry.attributes.l.needsUpdate = true;
    }
    this.perl.visible = this.bst.visible = da;
    this.perl.instanceMatrix.needsUpdate = this.bo.needsUpdate = true;
  }
  /* Karte malen: q = wie sicher sich die Schätzung schon ist */
  male(q) {
    if (!this.karte || Math.abs(q - this.kq) < .004) return;
    this.kq = q;
    const n = this.n, d = this.kb.data, D = this.kd, U = this.ku, S = this.ks;
    for (let i = 0, m = n * n; i < m; i++) {
      const k = smooth(S[i] * .8, S[i] * .8 + .2, q),
        v = clamp(U[i] * .55 * (1 - k) + D[i] * k),
        h = v * v,
        o = i * 4;
      d[o] = 9 + 245 * h;
      d[o + 1] = 15 + 96 * v + 88 * h * h;
      d[o + 2] = 22 + 168 * v * (1 - h * .72) + 60 * h * h;
      d[o + 3] = 255;
    }
    this.kg.putImageData(this.kb, 0, 0);
  }
  onresize(w, h) {
    this.qu.userData.punkt.value = h * this.stage.scale / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.qu.userData.U.px.value = 2 * Math.tan(this.camera.fov * Math.PI / 360) / (h * this.stage.scale);
  }
  update({ p, dt, t, pointer }) {
    const f = p >= .50 ? 1 : lerp(smooth(.215, .50, p), clamp((p - .215) / .285), .6),
      mo = clamp((p - .505) / .10),
      an = smooth(.585, .68, p),
      zo = smooth(.745, .925, p),
      fl = an * (1 + .05 * Math.sin(t * 2.1));
    this.uG.value = fl;
    this.atom.material.emissiveIntensity = fl * 5;
    this.atom.scale.setScalar(Math.max(.001, smooth(.52, .60, p)));
    this.licht.intensity = fl * 260;
    this.scene.environmentIntensity = lerp(2.1, .55, an);
    const gl = this.glas.material.uniforms;
    gl.k.value = lerp(.42, 1, smooth(.20, .34, p)) * smooth(.55, .40, p);
    gl.t.value = t;
    gl.w.value = 1 - smooth(.20, .40, p);
    const F = this.uF;
    F.q.value = clamp((p - .165) / .15);
    F.k.value = smooth(.56, .47, p);
    F.t.value = t;
    this.faden.visible = F.q.value > 0 && F.k.value > .01;
    if (p > .15 && p < .56) this.male(clamp((p - .23) / .19));
    this.glas.visible = gl.k.value > .01;
    /* Kamera: erst um die Form herum, dann in einem Zug zurück ins offene Meer */
    const nah = this.breit ? lerp(178, 116, smooth(.08, .48, p)) : lerp(236, 172, smooth(.08, .50, p)),
      weit = this.QR * (this.breit ? 5.6 : 9.4),
      rg = nah * Math.pow(weit / nah, zo),
      a = -.35 + Math.sin(t * .13) * .10 + smooth(.06, 1, p) * 2.5 + pointer.x * .3;
    this.falte(f, a, mo);
    const Q = this.qu, V = Q.userData.U;
    Q.visible = zo > .002;
    if (Q.visible) {
      V.t.value = t;
      V.k.value = smooth(.34, .70, zo);
      Q.userData.pk.value = smooth(.0, .3, zo) * lerp(1.1, .85, zo);
      rand(this.qw, t, this.qo).multiplyScalar(this.QR).applyEuler(Q.rotation);
      Q.position.copy(this.qo).negate();
      this.zi.copy(Q.position);
      this.zi.y -= this.QR * .46;
      this.zi.multiplyScalar(smooth(.28, 1, zo));
    } else this.zi.set(0, -13 * smooth(.40, .06, p) * (this.breit ? 1 : 0), 0);
    const C = this.camera, el = lerp(.085, -.13, zo) + pointer.y * .08;
    C.position.set(this.zi.x + Math.sin(a) * Math.cos(el) * rg, this.zi.y + Math.sin(el) * rg, this.zi.z + Math.cos(a) * Math.cos(el) * rg);
    C.lookAt(this.zi);
    C.near = Math.max(1, rg * .02);
    C.far = rg * 4 + 400;
    C.updateProjectionMatrix();
    /* Wasser: wird beim Leuchten dunkel, im Meer kommt Licht von oben */
    const H = this.hinter, m = zo;
    H.k.value = lerp(lerp(1, .22, an), 1, m);
    H.u.value.setHex(0x0b1c25).lerp(this.c1 ??= new THREE.Color(0x01060c), m);
    H.o.value.setHex(0x17333f).lerp(this.c2 ??= new THREE.Color(0x0a3346), m);
    H.l.value.setHex(0x2b5564).lerp(this.c3 ??= new THREE.Color(0x0f4a5e), m);
    H.c.value.set(lerp(.35, .30, m), lerp(.1, 1.15, m));
    this.scene.fog.density = .0030 * lerp(1, .35, smooth(.08, .3, p)) * 120 / rg;
    this.scene.fog.color.setHex(0x16303b).multiplyScalar(lerp(1, .22, an));
    this.staub.position.copy(this.zi);
    this.staub.scale.setScalar(rg / 120);
    this.staub.material.size = .22 * rg / 120;
    this.staub.rotation.y = -t * .01;
  }
}
