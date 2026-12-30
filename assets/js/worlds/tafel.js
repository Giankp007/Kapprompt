/* Film «Ich», Bild 1: Eine Frage an der Tafel. Die Kreide fährt echte Schriftzüge ab, danach zerfällt der Satz in Stücke, Nummern und Zahlenlisten. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { schreibe, breite, backe, takte, spitze, zug } from '../core/kreide.js';
import { L } from '../core/sprache.js';
import { json, clamp, lerp, smooth, damp, mobile, reduce, rng } from '../core/util.js';

const FELD = [-10, -5, 10, 8], KRITZEL = [-15, -9, 15, 11];
export const RAUSCH2 = /* glsl */`
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float f2(vec2 p){ return n2(p)*.5+n2(p*2.03+7.)*.27+n2(p*4.1+3.)*.15+n2(p*8.3+1.)*.08; }`;

/* Nachmittagslicht durch ein Sprossenfenster: sechs Scheiben, schräg auf die Tafel geworfen, dazu Laub, das sich im Wind bewegt */
const FENSTER = /* glsl */`uniform float zeit;
float fenster(vec2 p, float w){ vec2 q=vec2(p.x+p.y*.42-2.2+sin(zeit*.05)*.5,p.y-p.x*.10-2.6); vec2 g=vec2(4.7,4.5), z=abs(fract(q/g+vec2(.5,.0))-.5)*g, r=smoothstep(vec2(w+.10),vec2(w*.0-.02),g*.5-z-.16); float s=(1.-max(1.-smoothstep(.10-w*.3,.16+w,g.x*.5-z.x),1.-smoothstep(.10-w*.3,.16+w,g.y*.5-z.y))); return s*smoothstep(7.4+w,6.7-w,abs(q.x))*smoothstep(5.0+w,4.2-w,abs(q.y)); }
float laub(vec2 p){ vec2 q=p*.42+vec2(sin(zeit*.31)*.13+zeit*.012,cos(zeit*.23)*.09); float a=n2(q*1.5)*.55+n2(q*3.7+sin(zeit*.5)*.12)*.30+n2(q*8.3)*.15; return smoothstep(.40,.60,a); }`;
/* Weggewischte Skizzen aus den Kapiteln davor */
function skizzen() {
  const z = [],
    kreis = (x, y, r, q = 1, a = 0, b = 6.4) => {
      const p = [];
      for (let i = 0; i <= 40; i++) {
        const w = a + (b - a) * i / 40;
        p.push([x + Math.cos(w) * r, y + Math.sin(w) * r * q]);
      }
      z.push(p);
    },
    linie = (...p) => z.push(zug(p.map((e) => [...e, true])));
  kreis(-9.2, 3.2, 1.7);
  kreis(-9.2, 3.2, .16);
  kreis(9.4, 8.6, 1.3);
  linie([8.6, 8.9], [8.9, 9.1]);
  linie([9.9, 9.1], [10.2, 8.9]);
  linie([8.9, 8.1], [9.4, 7.9], [9.9, 8.1]);
  linie([-9.2, 3.2], [-8.5, 4.2]);
  linie([-9.2, 3.2], [-10.4, 3.9]);
  for (let i = 0; i < 12; i++) {
    const w = i * .5236;
    linie([-9.2 + Math.cos(w) * 1.45, 3.2 + Math.sin(w) * 1.45], [-9.2 + Math.cos(w) * 1.62, 3.2 + Math.sin(w) * 1.62]);
  }
  linie([4.6, -5.4], [6.2, -3.3], [6.9, -3.9], [8.1, -1.5], [8.9, -3.2], [9.5, -2.9], [11.4, -5.5]);
  linie([7.4, -2.8], [7.9, -3.3], [8.3, -2.7], [8.7, -3.2]);
  kreis(11.2, 4.6, 1.0);
  kreis(11.2, 4.6, 2.5, .22);
  kreis(11.2, 4.7, 1.5, 1, .3, 2.8);
  for (let k = 0; k < 5; k++) {
    const x = -5 + (k % 3) * 1.56 - (k > 2 ? .78 : 0), y = -5 - (k > 2 ? 1.35 : 0), p = [];
    for (let i = 0; i <= 6; i++) p.push([x + Math.sin(i * 1.0472) * .9, y + Math.cos(i * 1.0472) * .9, true]);
    z.push(zug(p));
  }
  linie([-13, -2.4], [-11, -2.4], [-11, -4], [-13, -4], [-13, -2.4]);
  kreis(-12.4, -3.1, .16);
  kreis(-11.6, -3.1, .16);
  linie([-12.4, -3.7], [-11.6, -3.7]);
  linie([-12, -2.4], [-12, -1.8]);
  kreis(-12, -1.65, .14);
  for (let k = 0; k < 3; k++) {
    const p = [];
    for (let i = 0; i <= 30; i++) p.push([1 + i * .22, 6.6 - k * .5 + Math.sin(i * .62 + k) * .17]);
    z.push(p);
  }
  return z;
}

export class Tafel extends Welt {
  async init() {
    this.film = true;
    this.zug = .35;
    this.look = { exposure: 1.05, bloom: .16, radius: .5, threshold: 1, vig: .62, ca: .003, grain: .05, sat: 1 };
    this.camera.fov = 34;
    this.camera.near = .1;
    this.camera.far = 80;
    const S = this.scene, R = this.stage.renderer;
    const d = (await json(`ich-${L}.json`)).frage, n = this.n = d.stuecke.length, h = 1.9, st = d.stuecke, ganz = d.text;
    /* Frage in der Mitte; jedes Stück weiss, wo es anfängt und wohin es nachher rückt */
    const B = breite(ganz, h), x0 = -B / 2, y0 = 4.9, frage = schreibe(ganz, x0, y0, h, { saat: 11 });
    this.x0 = x0;
    this.B = B;
    let vor = '';
    const w = n > 5 ? 1.95 : n > 4 ? 2.6 : 3.1, a0 = 3.6 - w * (n - 1) / 2;
    this.st = st.map((s, k) => {
      const a = x0 + (vor ? breite(vor, h) + .1 * h : 0) + (s[0] === ' ' ? .5 * h : 0);
      vor += s;
      const e = x0 + breite(vor, h) + .05 * h;
      return { a: a - .05 * h, e, ziel: a0 + k * w };
    });
    for (let k = 0; k < n - 1; k++) this.st[k].e = this.st[k + 1].a = (this.st[k].e + this.st[k + 1].a) / 2;
    const nr = [], li = [], hi = n > 5 ? .44 : .56, hl = n > 5 ? .21 : .28;
    d.id.forEach((id, k) => {
      const x = this.st[k].ziel, s = String(id);
      nr.push(zug([[x - w * .36, 1.98, 1], [x - w * .36, 1.86, 1], [x + w * .36, 1.86, 1], [x + w * .36, 1.98, 1]], 2));
      nr.push(...schreibe(s, x - breite(s, hi) / 2, 1.02, hi, { saat: id }));
    });
    d.id.forEach((id, k) => {
      const x = this.st[k].ziel;
      li.push(zug([[x, .86], [x + .01, .46]]), zug([[x - .1, .58, 1], [x, .44, 1], [x + .1, .58, 1]]));
      d.e[k].slice(0, 8).forEach((v, i) => {
        const s = (v < 0 ? '−' : '') + Math.abs(v).toFixed(4), b = breite('0.0000', hl);
        li.push(...schreibe(s, x + b / 2 - breite(s, hl), -.05 - i * .47, hl, { saat: i * 9 + k }));
      });
      li.push(...schreibe('…', x - .1, -.02 - 8 * .47, hl));
    });
    this.z = [...takte(frage, .001, .5), ...takte(nr, .502, .7), ...takte(li, .702, 1, .05)];
    const W = mobile ? 2048 : 4096;
    const f = this.rt = backe(R, this.z, FELD, W, W * .65 | 0, .15),
      g = this.rk = backe(R, takte(skizzen()), KRITZEL, 1024, 1024 * 2 / 3 | 0, .30);
    const st4 = Array.from({ length: 8 }, (_, k) => {
      const s = this.st[Math.min(k, n - 1)];
      return new THREE.Vector4(s.a, s.e, s.ziel, k < n ? 1 : 0);
    });
    this.u = {
      f: { value: f.texture },
      g: { value: g.texture },
      F: { value: new THREE.Vector4(...FELD) },
      K: { value: new THREE.Vector4(...KRITZEL) },
      st: { value: st4 },
      wann: { value: 0 },
      teil: { value: 0 },
      y0: { value: y0 },
      spitz: { value: new THREE.Vector3(0, 0, 1) },
      achse: { value: new THREE.Vector3() },
      licht: { value: new THREE.Vector4(0, 0, 8, 1) },
      zeit: { value: 0 },
      tol: { value: 0 }
    };
    const T = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 w; uniform sampler2D f,g; uniform vec4 F,K,st[8],licht; uniform float wann,teil,y0,tol; uniform vec3 spitz,achse; ${RAUSCH2}
${FENSTER}
vec2 feld(vec2 p){ vec2 u=(p-F.xy)/(F.zw-F.xy); if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) return vec2(0.); return texture2D(f,u).rg; }
/* Kreideauftrag: nur dort, wo der raue Schiefer die Kreide abreibt */
float auftrag(vec2 q, vec2 p){ vec2 e=feld(q); if(e.x<.004) return 0.; float s=texture2D(f,(q-F.xy)/(F.zw-F.xy)).g; if(s>wann) return 0.; float b=s<.501?.068:s<.701?.030:.0155, d=(1.-e.x)*.15/b; float k=n2(p*62.)*.45+n2(p*171.+9.)*.35+n2(p*430.+4.)*.2; float rand=smoothstep(1.18,.55,d+(n2(p*36.)-.5)*.55); float fein=smoothstep(.02,.25,fwidth(p.x)*40.); float korn=mix(smoothstep(.24+.30*d*d,.58+.24*d,k+.10),.80,fein); return rand*korn; }
void main(){ vec2 p=w.xy; float a=0.;
  if(teil<=0.) a=auftrag(p,p); else { for(int k=0;k<8;k++){ if(st[k].w<.5) break; float m=(st[k].x+st[k].y)*.5, z=mix(1.,.60,teil), X=mix(m,st[k].z,teil); vec2 q=vec2((p.x-X)/z+m,(p.y-mix(y0,2.25,teil))/z+y0); if(q.x>st[k].x&&q.x<st[k].y&&q.y>y0-1.2) a=max(a,auftrag(q,p)); } if(p.y<2.3) a=max(a,auftrag(p,p)); }
  /* Schiefer: feines Korn, bogenförmige Schwammspuren, eingetrockneter Kreidestaub und ein paar Kratzer, dazu Skizzen von vorher */
  vec2 za=p-vec2(-7.,-19.), zb=p-vec2(15.,24.); float ra=length(za), rb=length(zb), wa=atan(za.x,za.y), wb=atan(zb.x,-zb.y), welche=smoothstep(.42,.60,n2(p*.16+3.));
  float bogen=mix(n2(vec2(wa*7.,ra*1.7))*.55+n2(vec2(wa*16.,ra*6.5))*.30+n2(vec2(wa*34.,ra*21.))*.15,n2(vec2(wb*8.,rb*1.4))*.55+n2(vec2(wb*18.,rb*7.1))*.30+n2(vec2(wb*37.,rb*23.))*.15,welche), wolke=n2(p*.23+8.)*.6+n2(p*.61)*.4;
  float staub=smoothstep(.34,.80,bogen*.62+wolke*.42), korn=n2(p*74.)*.6+n2(p*190.)*.4; vec2 gu=(p+(vec2(n2(p*.9),n2(p*.9+5.))-.5)*.22-K.xy)/(K.zw-K.xy); float alt=texture2D(g,gu,1.6).r; alt=smoothstep(.62,.95,alt)*(.35+.65*bogen)*smoothstep(.30,.62,n2(p*7.)*.5+korn*.3+bogen*.35);
  vec3 b=mix(vec3(.0100,.0150,.0142),vec3(.0300,.0385,.0360),staub); b*=.80+.40*korn; float kr=smoothstep(.985,1.,n2(vec2(dot(p,vec2(.94,.34))*.35+7.,dot(p,vec2(-.34,.94))*19.))); b+=vec3(.030,.034,.033)*kr*korn; b+=vec3(.050,.057,.054)*alt;
  /* Streiflicht mit Schatten der Kreide */
  vec2 l=p-licht.xy; float weich=.16+licht.z*.012, fe=fenster(p,weich)*mix(.42,1.,laub(p)), hell=licht.w*exp(-dot(l,l)/(licht.z*licht.z*2.2))*(.46+.95*fe); float sch=1.; if(spitz.z<.5){ vec2 A=spitz.xy, D=achse.xy; float kk=clamp(dot(p-A,D)/dot(D,D),0.,1.), dd=length(p-A-D*kk), wz=.035+kk*.16; sch=smoothstep(.085-wz*.5,.085+wz,dd); sch=mix(1.,sch,(1.-kk*.45)*(1.-spitz.z*2.)); }
  vec3 li=mix(vec3(1.10,1.12,1.10),vec3(2.10,1.30,.74),fe)*hell*mix(.16,1.,sch)+vec3(.10,.13,.18); vec3 o=b*li*1.9+mix(vec3(.80,.79,.75),vec3(.9),n2(p*300.)*.3)*a*li*.80; o+=b*vec3(1.,.8,.6)*hell*pow(n2(p*150.),5.)*3.; o+=vec3(.030,.0165,.0065)*fe*hell*(.55+.45*korn); gl_FragColor=vec4(o,1.); }`
    }));
    S.add(T);
    /* Kreidestück und Staub */
    const kg = new THREE.CylinderGeometry(.078, .086, 1.7, 28, 6, false), kp = kg.attributes.position, r = rng(5);
    for (let i = 0; i < kp.count; i++) {
      const x = kp.getX(i), y = kp.getY(i), z = kp.getZ(i);
      if (y > .84) {
        kp.setXYZ(i, x * .82, y - .03 + x * .35, z * .82);
      } else kp.setXYZ(i, x * (1 + (r() - .5) * .03), y, z * (1 + (r() - .5) * .03));
    }
    kg.translate(0, -.85, 0);
    kg.computeVertexNormals();
    this.kreide = new THREE.Mesh(kg, new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 n,p; void main(){ n=normalize(mat3(modelMatrix)*normal); p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 n,p; ${RAUSCH2} void main(){ float l=max(0.,dot(normalize(n),normalize(vec3(-.62,.50,.60)))); float k=.88+.18*n2(p.xy*46.)+.10*n2(vec2(atan(p.x,p.z)*9.,p.y*70.)); vec3 c=vec3(.84,.82,.78)*k*(vec3(1.45,1.22,.98)*(l*1.05+.07)+vec3(.08,.11,.15)); gl_FragColor=vec4(c,1.); }`
    }));
    this.kreide.up.set(0, 0, 1);
    S.add(this.kreide);
    this.achse = new THREE.Vector3(.60, -.52, .61).normalize();
    this.kreide.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), this.achse);
    const N = this.N = mobile ? 160 : 420;
    this.sp = new Float32Array(N * 3).fill(99);
    this.sv = new Float32Array(N * 3);
    this.sl = new Float32Array(N);
    this.si = 0;
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', this.sA = new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('l', this.lA = new THREE.BufferAttribute(this.sl, 1).setUsage(THREE.DynamicDrawUsage));
    this.uS = { px: { value: 900 } };
    const sm = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: this.uS,
      transparent: true,
      depthWrite: false,
      vertexShader: 'attribute float l; uniform float px; varying float a; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); a=clamp(l,0.,1.); gl_PointSize=l>0.?clamp(px*.012*(.5+fract(l*37.)*.9)/-m.z,1.2,14.):0.; gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying float a; void main(){ vec2 c=gl_PointCoord-.5; gl_FragColor=vec4(vec3(.95,.86,.74),smoothstep(.5,.1,length(c))*a*.75); }'
    }));
    sm.frustumCulled = false;
    S.add(sm);
    /* Staub schwebt im Lichtbündel zwischen Fenster und Tafel */
    const nf = mobile ? 110 : 320, fa = new Float32Array(nf * 4), fr = rng(21);
    for (let i = 0; i < fa.length; i++) fa[i] = fr();
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nf * 3), 3));
    fg.setAttribute('f', new THREE.BufferAttribute(fa, 4));
    this.uF = { zeit: this.u.zeit, px: this.uS.px, mitte: { value: new THREE.Vector3() }, weit: { value: new THREE.Vector3(8, 5, 4) } };
    const fm = new THREE.Points(fg, new THREE.ShaderMaterial({
      uniforms: this.uF,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 f; uniform float px; uniform vec3 mitte,weit; varying float a; ${RAUSCH2}
${FENSTER} void main(){ vec3 s=weit*2., o=f.xyz*s+vec3(zeit*.05+sin(zeit*.21+f.w*40.)*.18,sin(zeit*.17+f.x*30.)*.2-zeit*.03,sin(zeit*.13+f.y*50.)*.15); vec3 p=mitte+(fract((o-mitte)/s)-.5)*s; p.z=.25+(p.z-mitte.z+weit.z)*.5; vec4 m=modelViewMatrix*vec4(p,1.); float d=-m.z; vec2 w=p.xy+vec2(-.42,-.10)*p.z*.6; a=fenster(w,.35)*laub(w)*(.25+.75*f.w*f.w)*smoothstep(.15,.9,d)*(.65+.35*sin(zeit*(.6+f.x)+f.y*60.)); gl_PointSize=clamp(px*(.006+.016*f.w*f.w)/d,1.3,26.); gl_Position=projectionMatrix*m; if(a<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.80,.52)*a*.95*smoothstep(.5,.08,r),1.); }'
    }));
    fm.frustumCulled = false;
    fm.renderOrder = 4;
    S.add(fm);
    this.T = new THREE.Vector3();
    this.o = new THREE.Vector3();
    this.ziel = new THREE.Vector3();
    this.wr = rng(9);
    this.alt = -1;
    this.dof = { focus: 5, ap: 0, max: 12 };
  }
  resize(w, h, s) {
    super.resize(w, h, s);
    if (this.uS) this.uS.px.value = h * (this.stage.scale || 1);
  }
  update({ p, dt, t, pointer, stage }) {
    const u = this.u, C = this.camera, br = this.breit;
    u.zeit.value = reduce ? 12 : t;
    const wa = p < .5 ? .5 * smooth(-.02, .43, p) ** .92 : p < .56 ? .5 : .5 + .5 * clamp((p - .575) / .37),
      teil = smooth(.475, .575, p);
    u.wann.value = p > .945 ? 1.01 : wa;
    u.teil.value = teil < .001 ? 0 : teil > .999 ? 1 : teil;
    spitze(this.z, clamp(wa, .001, 1), this.T);
    /* Kreide: beim Schreiben am Strich, zwischen den Kapiteln des Tafelbilds abgehoben */
    const heb = smooth(.43, .47, p) * (1 - smooth(.565, .585, p)) + smooth(.945, .97, p) + (1 - smooth(-.01, .02, p)) * 0,
      K = this.kreide;
    K.position.set(this.T.x + heb * 1.6, this.T.y - heb * 1.1, this.T.z + heb * 2.2 + .004);
    const zit = reduce ? 0 : .015;
    K.rotation.z += 0;
    u.spitz.value.set(K.position.x, K.position.y, Math.min(.49, K.position.z * .6));
    if (heb > .5) u.spitz.value.z = 1;
    const A = this.achse, len = 1.7;
    u.achse.value.set(A.x * len + A.z * len * .92, A.y * len - A.z * len * .66, 0);
    K.visible = heb < .98;
    const fein = p > .7 ? .5 : p > .56 ? .72 : 1;
    K.scale.setScalar(damp(K.scale.x, fein, 5, dt));
    /* Staub rieselt, solange geschrieben wird */
    const dv = Math.abs(wa - this.alt);
    this.alt = wa;
    if (dv > 1e-5 && dv < .1 && this.T.z < .02 && !reduce) {
      const z = Math.min(9, 1 + dv * 900);
      for (let k = 0; k < z; k++) {
        const i = this.si++ % this.N, q = this.wr;
        this.sp.set([this.T.x + (q() - .5) * .08, this.T.y + (q() - .5) * .08, .03], i * 3);
        this.sv.set([(q() - .5) * .35, -q() * .3, .1 + q() * .45], i * 3);
        this.sl[i] = .55 + q() * .45;
      }
      stage.ton?.kratz?.(Math.min(1, dv * 260));
    } else stage.ton?.kratz?.(0);
    for (let i = 0; i < this.N; i++) {
      if (this.sl[i] <= 0) continue;
      const j = i * 3;
      this.sv[j + 1] -= 2.1 * dt;
      this.sv[j] *= 1 - dt;
      this.sv[j + 2] *= 1 - 1.5 * dt;
      for (let c = 0; c < 3; c++) this.sp[j + c] += this.sv[j + c] * dt;
      this.sl[i] -= dt * .42;
    }
    this.sA.needsUpdate = this.lA.needsUpdate = true;
    /* Kamera: zuerst ganz nah an der Kreide, dann zurück, bis der Satz und später die Spalten Platz haben */
    const tan = Math.tan(C.fov * Math.PI / 360),
      as = C.aspect,
      weg = (hw, hh) => Math.max(hw / (tan * as), hh / tan),
      auf = smooth(.10, .44, p),
      nah = br ? 3.6 : 5.2,
      d1 = weg(this.B / 2 / (br ? .80 : .92), 2.9),
      n = this.n,
      xl = this.st[0].ziel,
      xr = this.st[n - 1].ziel,
      rd = n > 5 ? 1.2 : 1.7,
      d2 = br ? weg((xr + rd - xl + rd) / 2 / .52, 4.55) : weg((xr - xl) / 2 + rd + .1, 4.2),
      d = lerp(lerp(nah, d1, auf), d2, teil),
      hb = d * tan * as,
      hh = d * tan;
    const mx = lerp(this.T.x + .35, 0, auf),
      my = lerp(this.T.y - (br ? .15 : .9), 4.9 + (br ? -.55 : -hh * .30), auf),
      x2 = br ? xr + rd - hb : (xl + xr) / 2,
      y2 = br ? 4.75 - hh : 6.35 - hh;
    this.ziel.set(lerp(mx, x2, teil), lerp(my, y2, teil), 0);
    const f = reduce || p < .002 ? 1 : 1 - Math.exp(-(6 + auf * 4) * dt);
    if (this.erst) {
      this.o.lerp(this.ziel, f);
    } else {
      this.o.copy(this.ziel);
      this.erst = true;
    }
    const neig = (1 - auf) * (1 - teil), schw = reduce ? 0 : 1;
    C.position.set(this.o.x - .9 * neig + pointer.x * .22 * d / 8 + Math.sin(t * .23) * .05 * schw, this.o.y - 1.15 * neig + pointer.y * .16 * d / 8 + Math.sin(t * .31) * .04 * schw, d * (1 - .10 * neig));
    C.up.set(.05 * neig, 1, 0);
    C.lookAt(this.o.x, this.o.y, 0);
    this.uF.mitte.value.set(this.o.x, this.o.y, d * .4);
    this.uF.weit.value.set(hb * 1.25, hh * 1.25, d * .4);
    u.licht.value.set(this.o.x - hb * .10, this.o.y + hh * .25, lerp(d * .78, d * .80, teil), 1.12);
    this.dof.focus = C.position.distanceTo(this.T);
    this.dof.ap = neig * 26;
  }
}
