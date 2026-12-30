/* 01 Gehirn aus Lichtpunkten, das zur Erde wird. 09 Die Punkte finden sich zum Zeichen. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { rauschbild, RAUSCHEN } from '../core/flug.js';
import { rng, noise, smooth, lerp, clamp, mobile, pixels, damp, reduce, url, luft } from '../core/util.js';

/* Hülle eines Gehirns: Richtung -> Radius, dazu Furchen */
async function hirn(n) {
  const r = rng(11), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), val = new Float32Array(n);
  const huelle = (x, y, z) => { // x links/rechts, y oben, z vorne
    let R = 1 / Math.sqrt((x / .66) ** 2 + (y / (y > 0 ? .70 : .50)) ** 2 + (z / .90) ** 2);
    const a = Math.abs(x);
    R *= 1 - .26 * Math.exp(-((x / .055) ** 2)) * smooth(-.55, .15, y + Math.abs(z) * .25);        // Längsspalte
    R += .13 * Math.exp(-(((a - .72) / .3) ** 2) - ((y + .42) / .24) ** 2 - ((z - .22) / .42) ** 2);  // Schläfenlappen
    R *= 1 - .10 * Math.exp(-(((y + .12 + z * .22) / .06) ** 2)) * smooth(.45, .75, a) * smooth(-.4, .1, z); // Sylvische Furche
    return R;
  };
  const furche = (x, y, z) => {
    const w = .55,
      a = noise(x * 2.1 + 5, y * 2.1, z * 2.1) * w,
      b = noise(x * 2.1, y * 2.1 + 9, z * 2.1) * w,
      c = noise(x * 2.1, y * 2.1, z * 2.1 + 3) * w;
    const k = noise((x + a) * 4.6, (y + b) * 4.6, (z + c) * 4.6) + .32 * noise((x + b) * 9.5, (y + c) * 9.5, (z + a) * 9.5);
    return 1 - Math.exp(-((k / .085) ** 2)); // 0 in der Furche, 1 auf der Windung
  };
  const P = (d) => {
    const f = furche(d[0], d[1], d[2]), R = huelle(d[0], d[1], d[2]) * (.915 + .085 * f);
    return [d[0] * R, d[1] * R + .10, d[2] * R, f];
  };
  const nn = (v) => { const l = Math.hypot(...v) || 1; return v.map((k) => k / l); };
  let i = 0, k0 = 0;
  while (i < n) {
    if (!(++k0 & 1023)) await luft();
    const q = r();
    let p, N, f;
    if (q < .84) {
      const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u), d = [Math.cos(a) * s, u, Math.sin(a) * s];
      p = P(d);
      f = p[3];
      if (r() > .16 + .84 * f) continue;
      const t = nn([-d[2], 0, d[0] + 1e-4]), b = [d[1] * t[2], d[2] * t[0] - d[0] * t[2], -d[1] * t[0]], e = .012;
      const p1 = P(nn(d.map((k, j) => k + t[j] * e))), p2 = P(nn(d.map((k, j) => k + b[j] * e)));
      const A = [p1[0] - p[0], p1[1] - p[1], p1[2] - p[2]], B = [p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]];
      N = nn([A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]);
      if (N[0] * d[0] + N[1] * d[1] + N[2] * d[2] < 0) N = N.map((k) => -k);
    } else if (q < .95) { // Kleinhirn mit feinen Lamellen
      const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u), d = [Math.cos(a) * s, u, Math.sin(a) * s];
      const l = Math.sin(u * 46 + noise(d[0] * 3, d[1] * 3, d[2] * 3) * 3),
        m = 1 - .22 * Math.exp(-((d[0] / .12) ** 2));
      f = smooth(-.7, .5, l);
      if (r() > .15 + .85 * f) continue;
      p = [d[0] * .43 * m, d[1] * .235 * (1 + l * .02) - .43, d[2] * .30 - .56];
      N = nn([d[0] / .43, d[1] / .235, d[2] / .3]);
    } else { // Hirnstamm
      const v = r(), a = r() * 6.2832, R = lerp(.125, .07, v);
      p = [Math.cos(a) * R, -.36 - v * .52, Math.sin(a) * R - .17 - v * .14];
      N = [Math.cos(a), 0, Math.sin(a)];
      f = .55 + .45 * Math.sin(v * 50);
    }
    pos.set([p[0], p[1], p[2]], i * 3);
    nor.set(N, i * 3);
    val[i] = f;
    i++;
  }
  return { pos, nor, val };
}

/* Erde: Punkte nach Küsten und Städten verteilt. r = Land, g = Lichter */
async function erde(n, img) {
  const r = rng(5),
    dir = new Float32Array(n * 3),
    art = new Float32Array(n * 2),
    { width: W, height: H, data } = img;
  let i = 0, tries = 0, k0 = 0;
  while (i < n) {
    if (!(++k0 & 4095)) await luft();
    const u = r() * 2 - 1, lon = r() * 360 - 180, lat = Math.asin(u) * 57.29578;
    const k = (Math.min(H - 1, ((90 - lat) / 180 * H) | 0) * W + Math.min(W - 1, ((lon + 180) / 360 * W) | 0)) * 4,
      land = data[k] / 255,
      city = data[k + 1] / 255;
    if (r() > .085 + land * .55 + city * 1.2 && tries++ < n * 40) continue;
    const a = lon / 57.29578, s = Math.sqrt(1 - u * u);
    dir.set([Math.sin(a) * s, u, Math.cos(a) * s], i * 3);
    art.set([land, city], i * 2);
    i++;
  }
  return { dir, art };
}

/* Zeichen aus dem Logo abtasten */
async function zeichen(n) {
  const im = new Image();
  im.src = new URL('../../img/logo.png', import.meta.url).href;
  await im.decode();
  const S = 300, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data, list = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (d[(y * S + x) * 4 + 3] > 140) list.push(x, y, d[(y * S + x) * 4 + 1] / 255);
  const r = rng(3), pos = new Float32Array(n * 3), v = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = ((r() * list.length / 3) | 0) * 3;
    pos.set([(list[k] + r() - S / 2) / S * 2.1, -(list[k + 1] + r() - S / 2) / S * 2.1, (r() - .5) * .09], i * 3);
    v[i] = list[k + 2];
  }
  return { pos, v };
}

const VERT = /* glsl */`
attribute vec3 hp, hn, ed, zp; attribute float hv, zv; attribute vec2 ea; attribute vec4 rnd;
uniform float t, morph, dpr, px, spinH, spinE, tilt, ende, wach; uniform vec3 sonne; uniform vec2 maus;
varying vec3 vC; varying float vA;
mat3 rY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
void main(){
  float d = rnd.x; float m = smoothstep(d*.55, d*.55+.45, morph);
  // Gehirn
  mat3 H = rX(.12) * rY(spinH); vec3 b = H * hp, bn = H * hn; float atem = 1. + .008*sin(t*1.3);
  float puls = 0.;
  for (int i=0;i<5;i++){ float f=float(i); vec3 q = vec3(sin(f*2.4+floor(t*.23+f*.37)*4.1)*.55, .1+cos(f*1.7+floor(t*.23+f*.37)*2.3)*.45, sin(f*3.9+floor(t*.23+f*.37)*1.3)*.75); float r = distance(hp,q) + .05*sin(hp.x*21.+hp.z*17.), w = fract(t*.23+f*.37)*2.2; puls += exp(-(r-w)*(r-w)/.002) * (1.-w/2.2) * smoothstep(0.,.12,w); }
  // Erde
  mat3 E = rX(tilt) * rY(spinE); vec3 en = E * ed; vec3 e = en * (1. + rnd.w*.004);
  // Reise dazwischen
  float mid = m*(1.-m)*4.; vec3 w = vec3(sin(hp.y*5.+rnd.y*6.3+t*.7), cos(hp.z*4.+rnd.z*6.3), sin(hp.x*6.+rnd.x*9.+t*.4));
  vec3 p = mix(b*atem, e, m) + w*mid*(.22+rnd.y*.5); vec3 n = normalize(mix(bn, en, m));
  float z = smoothstep(rnd.y*.5, rnd.y*.5+.5, ende); vec3 zz = rY(maus.x*.35) * zp; p = mix(p, zz, z) + w*z*(1.-z)*1.8;
  vec4 mv = modelViewMatrix * vec4(p,1.); vec3 V = normalize(-mv.xyz), Nv = normalize(normalMatrix*n); float f = dot(Nv,V);
  // Farben
  float key = max(0., dot(n, normalize(vec3(-.55,.75,.45)))), rim = pow(1.-clamp(f,0.,.999), 2.5);
  vec3 cb = mix(vec3(.035,.07,.10), vec3(.55,.74,.86), pow(clamp(hv,.001,1.),2.2)*(.10+key*1.05)) + vec3(.12,.30,.42)*rim*.9; cb += vec3(2.6,.62,.16)*puls*(.35+hv)*1.5;
  float tag = smoothstep(-.12,.22, dot(en, sonne)); float ps = ea.y*(1.-tag);
  vec3 ce = mix(vec3(.02,.055,.085), vec3(.40,.56,.62), smoothstep(.3,.7,ea.x)) * (.16+tag*1.05) + vec3(2.8,1.05,.32)*ps*1.35 + vec3(.05,.2,.3)*rim*.5;
  vec3 cz = mix(mix(vec3(.03,.13,.95), vec3(.10,.62,1.25), smoothstep(-1.,.8,zp.y)), vec3(.80,1.05,1.20), zv*zv*.8) * 1.55; cz += vec3(1.9,.52,.12)*smoothstep(-.45,-1.08,zp.y)*.9; cz *= 1. + 1.6*exp(-pow((zp.x*.8+zp.y*.6-(fract(t*.11)*6.-3.))*3.2,2.)); /* Morgenlicht von unten, ein Glanz läuft darüber */
  vC = mix(mix(cb*.30,ce*.21,m), cz*.34, z) * (1.+mid*1.4);
  float vor = mix(smoothstep(-.05,.30,f), smoothstep(-.02,.18,f), m); vA = mix(mix(vor,.5,mid), .85, z) * wach;
  float s = mix(.0085+hv*.0045+puls*.006, mix(.0072,.0108,ea.x)+ps*.006, m); s = mix(s,.0085,z) * (.75+rnd.z*.5);
  gl_PointSize = max(1.15*px, s * projectionMatrix[1][1] * dpr / -mv.z); gl_Position = projectionMatrix * mv;
}`;
const FRAG = 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.28,d)*vA; if (a<.01) discard; gl_FragColor = vec4(vC*a,a); }';

export class Kosmos extends Welt {
  async init() {
    const schluss = this.el.id === 'ende';
    this.schluss = this.film = schluss;
 /* Übergabe aus dem Film «Ich»: weich überblenden */ const n = mobile ? 34000 : schluss ? 60000 : 120000;
    this.shift = schluss ? 0 : .19;
    this.shiftY = schluss ? .12 : .17;
    this.look = { exposure: 1.05, bloom: .42, radius: .7, threshold: .85, vig: .45 };
    this.camera.fov = 30;
    this.camera.position.set(0, 0, 5.4);
    this.scene.background = new THREE.Color(0x030507);
    const h = await hirn(n),
      e = await erde(n, await pixels('erde.png')),
      z = schluss ? await zeichen(n) : { pos: new Float32Array(n * 3), v: new Float32Array(n) };
    const r = rng(2), rnd = new Float32Array(n * 4).map(() => r()), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(h.pos, 3));
    g.setAttribute('hp', new THREE.BufferAttribute(h.pos, 3));
    g.setAttribute('hn', new THREE.BufferAttribute(h.nor, 3));
    g.setAttribute('hv', new THREE.BufferAttribute(h.val, 1));
    g.setAttribute('ed', new THREE.BufferAttribute(e.dir, 3));
    g.setAttribute('ea', new THREE.BufferAttribute(e.art, 2));
    g.setAttribute('zp', new THREE.BufferAttribute(z.pos, 3));
    g.setAttribute('zv', new THREE.BufferAttribute(z.v, 1));
    g.setAttribute('rnd', new THREE.BufferAttribute(rnd, 4));
    this.u = {
      t: { value: 0 },
      morph: { value: 0 },
      dpr: { value: 1 },
      px: { value: 1 },
      spinH: { value: 0 },
      spinE: { value: 0 },
      tilt: { value: .5 },
      ende: { value: 0 },
      wach: { value: 0 },
      sonne: { value: new THREE.Vector3(-.75, .28, .6).normalize() },
      maus: { value: new THREE.Vector2() }
    };
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor
    }));
    this.pts.frustumCulled = false;
    this.gr = new THREE.Group();
    this.gr.add(this.pts);
    this.scene.add(this.gr);
    // Atmosphäre und dunkler Kern
    const karte = await new THREE.TextureLoader().loadAsync(url('erde.png'));
    karte.wrapS = THREE.RepeatWrapping;
    karte.anisotropy = 8;
    karte.minFilter = THREE.LinearFilter;
    karte.generateMipmaps = false;
    this.kern = new THREE.Mesh(new THREE.SphereGeometry(.985, 96, 64), new THREE.ShaderMaterial({
      uniforms: { a: { value: 0 }, s: this.u.sonne, k: { value: karte }, spinE: this.u.spinE, tilt: this.u.tilt },
      transparent: true,
      vertexShader: 'varying vec3 n,o,v; void main(){ o=normal; vec4 w=modelMatrix*vec4(position,1.); n=normalize(mat3(modelMatrix)*normal); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform float a,spinE,tilt; uniform vec3 s; uniform sampler2D k; varying vec3 n,o,v;
      void main(){ vec3 N=normalize(n), q=normalize(o); float c=cos(tilt), z=sin(tilt); q=vec3(q.x, c*q.y+z*q.z, -z*q.y+c*q.z); c=cos(spinE); z=sin(spinE); q=vec3(c*q.x-z*q.z, q.y, z*q.x+c*q.z);
        vec2 u=vec2(atan(q.x,q.z)/6.28319+.5, asin(clamp(q.y,-1.,1.))/3.14159+.5); vec2 m=textureLod(k,u,0.).rg; float land=smoothstep(.42,.58,m.r), kueste=smoothstep(.12,.5,m.r)*(1.-smoothstep(.5,.88,m.r));
        float d=smoothstep(-.15,.9,dot(N,s)), f=clamp(dot(N,normalize(v)),0.,1.); vec3 H=normalize(normalize(v)+s); vec3 wasser=mix(vec3(.002,.005,.009),vec3(.006,.026,.046),d)+vec3(.10,.17,.20)*pow(max(0.,dot(N,H)),60.)*d;
        vec3 t=mix(wasser, mix(vec3(.006,.012,.016),vec3(.055,.090,.100),d), land)+vec3(.05,.12,.15)*kueste*(.15+d*.5); t+=vec3(.9,.36,.10)*m.g*m.g*(1.-d)*.35; gl_FragColor=vec4(t*(.35+.65*f),a); }`
    }));
    this.kern.renderOrder = 1;
    this.luft = new THREE.Mesh(new THREE.SphereGeometry(1.16, 96, 64), new THREE.ShaderMaterial({
      uniforms: { a: { value: 0 }, s: this.u.sonne },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 n,v; void main(){ n=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float a; uniform vec3 s; varying vec3 n,v; void main(){ float f=pow(clamp(-dot(n,v)*1.55,0.,1.),4.2); float d=smoothstep(-.35,.75,dot(-n*-1.,s)); gl_FragColor=vec4(vec3(.16,.48,.72)*f*(.12+d*1.25)*a,1.); }'
    }));
    this.luft.renderOrder = 2;
    this.pts.renderOrder = 3;
    this.gr.add(this.kern, this.luft); // feste Reihenfolge: sonst verdeckt der Kern je nach Drehung die Kontinente
    // Ostschweiz
    this.ort = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      uniforms: { t: this.u.t, a: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*.34; gl_Position=projectionMatrix*c; }',
      fragmentShader: 'uniform float t,a; varying vec2 u; void main(){ float r=length(u), w=fract(t*.45); float k=smoothstep(.075,.05,r)*3.+exp(-(r-w)*(r-w)/.0008)*(1.-w)*1.3; gl_FragColor=vec4(vec3(1.,.40,.16)*k*a,1.); }'
    }));
    this.ort.renderOrder = 4;
    this.gr.add(this.ort);
    // ferne Sterne
    const sn = mobile ? 500 : 1400, sp = new Float32Array(sn * 3), q = rng(8);
    for (let i = 0; i < sn; i++) {
      const u = q() * 2 - 1, a = q() * 6.28, s = Math.sqrt(1 - u * u);
      sp.set([Math.cos(a) * s * 60, u * 60, Math.sin(a) * s * 60], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stern = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x7d97a8, size: 1.3, sizeAttenuation: false, transparent: true, opacity: .5 }));
    this.scene.add(this.stern);
    this.dreh = 0;
    /* Schluss: Das Zeichen geht über dem Rand eines dunklen Planeten auf */
    if (schluss) {
      this.uR = { asp: { value: 1.6 }, hor: { value: -.31 }, a: { value: 0 }, t: this.u.t, rausch: { value: rauschbild() } };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms: this.uR,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
        fragmentShader: `varying vec2 v; uniform float asp,hor,a,t; uniform highp sampler2D rausch; ${RAUSCHEN}
      void main(){ vec2 q=vec2(v.x*asp,v.y-hor); float R=3.4, r=length(q+vec2(0.,R))-R, s=exp(-q.x*q.x*1.7), w=atan(q.x,q.y+.22); vec3 c=vec3(0.);
        if(r>0.){ c=vec3(.05,.26,.95)*exp(-r*7.5)*(.16+.30*s)+vec3(1.,.40,.11)*exp(-r*17.)*s*.62+vec3(1.,.80,.55)*exp(-r*70.)*(s*1.5+.10); float st=n2(vec2(w*9.+t*.05,t*.07))*.6+n2(vec2(w*23.-t*.06,3.))*.4; c+=mix(vec3(1.,.50,.20),vec3(.20,.48,1.),smoothstep(0.,.7,r))*smoothstep(.40,.85,st)*exp(-r*2.5)*exp(-w*w*.9)*.16; }
        else { float b=n2(q*vec2(2.2,5.)+3.)*.6+n2(q*vec2(6.,13.))*.4; c=vec3(.10,.30,.85)*exp(r*26.)*(.10+.34*s)+vec3(1.,.42,.13)*exp(r*60.)*s*.5; vec2 g=q*vec2(95.,95./(.18+abs(r)*1.4)*.35), i=floor(g); float h=h2(i); c+=vec3(1.,.58,.24)*step(.955,h)*smoothstep(.52,.70,b)*exp(-dot(fract(g)-.5,fract(g)-.5)*14.)*exp(r*2.6)*.34*(.7+.3*sin(t*2.+h*900.)); }
        gl_FragColor=vec4(c*a,1.); }`
      }));
      m.frustumCulled = false;
      m.renderOrder = -5;
      this.scene.add(m);
    }
  }
  onresize(w, h) { this.hoehe = h; }
  update({ p, dt, t, pointer, stage }) {
    const u = this.u;
    u.t.value = t;
    u.dpr.value = stage.H / 2;
    u.px.value = stage.H / 900;
    if (!reduce) this.dreh += dt;
    u.wach.value = damp(u.wach.value, 1, 1.6, dt);
    const m = this.schluss ? 1 : smooth(.16, .62, p);
    u.morph.value = m;
    u.maus.value.copy(pointer);
    u.spinH.value = -1.02 + p * 1.1 + Math.sin(this.dreh * .22) * .16;
    // Schweiz (9.0° O, 47.4° N) zum Schluss nach vorne drehen
    const LON = 9.05 / 57.29578, LAT = 47.45 / 57.29578, a = smooth(.55, .95, p);
    u.spinE.value = this.schluss ? -LON + this.dreh * .05 : -LON + lerp(-2.3, -.10, a) + Math.sin(this.dreh * .15) * .04;
    u.tilt.value = this.schluss ? .5 : lerp(.25, LAT * .72, a);
    const e = smooth(.35, .8, m);
    this.kern.material.uniforms.a.value = e * (1 - (this.schluss ? smooth(.0, .3, p) : 0));
    this.luft.material.uniforms.a.value = this.kern.material.uniforms.a.value;
    this.kern.visible = this.luft.visible = this.kern.material.uniforms.a.value > .02;
    const S = Math.sin,
      C = Math.cos,
      x = S(LON) * C(LAT),
      y = S(LAT),
      z = C(LON) * C(LAT),
      se = u.spinE.value,
      x1 = C(se) * x + S(se) * z,
      z1 = -S(se) * x + C(se) * z,
      ti = u.tilt.value;
    this.ort.position.set(x1, C(ti) * y - S(ti) * z1, S(ti) * y + C(ti) * z1);
    this.ort.material.uniforms.a.value = this.schluss ? 0 : smooth(.72, .9, p);
    this.ort.visible = this.ort.material.uniforms.a.value > .01;
    if (this.schluss) {
      u.ende.value = smooth(.12, .82, p);
      this.uR.a.value = smooth(.22, .78, p);
      this.uR.asp.value = this.camera.aspect;
      this.uR.hor.value = (this.breit ? -.31 : -.16) + pointer.y * .012;
      const k = lerp(1, .74, u.ende.value);
      this.gr.scale.setScalar(k);
      this.gr.position.y = this.breit ? u.ende.value * .46 : 0;
    }
    this.gr.rotation.set(-pointer.y * .10, pointer.x * .16, 0);
    const br = this.breit;
    const nah = this.schluss ? 6.4 : lerp(5.0, 4.55, smooth(.5, 1, p));
    this.camera.position.z = br ? nah : nah * 1.62;
    this.camera.position.y = .02;
    this.camera.lookAt(0, 0, 0);
    this.stern.rotation.y = t * .004;
  }
}
