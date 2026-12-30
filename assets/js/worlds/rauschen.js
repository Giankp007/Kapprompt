/* Bilder aus Rauschen: ein kleines mit Flow Matching trainiertes Netz, das hier auf der Grafikkarte rechnet.
   Jeder Punkt hat Ort und Farbe. Das Netz schätzt für jeden Punkt die Richtung zum Bild, 28 Schritte lang.
   Jeder Zwischenstand bleibt gespeichert, darum kann man mit dem Scrollen vor und zurück. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Welt } from '../core/welt.js';
import { t, zahl } from '../core/sprache.js';
import { json, buffer, lerp, clamp, damp, smooth, mobile, reduce, luft } from '../core/util.js';

const B = 256; // Punkte je Zeile; B * Zeilen = Zahl der Punkte
const KLEIN = 48, GROSS = 160;
const silu = (x) => x / (1 + Math.exp(-x));

/* Gemeinsamer Kopf der Rechenschritte: Kachel k enthält die Neuronen 4k bis 4k+3 aller Punkte */
const KOPF = /* glsl */`precision highp float; precision highp int; uniform highp sampler2D A,G; uniform int R,aktiv; uniform vec4 mal[64],plus[64]; out vec4 o; vec4 silu(vec4 x){ return x/(1.+exp(-x)); }
#define ANFANG ivec2 g=ivec2(gl_FragCoord.xy), k2=g/ivec2(${B},R), p=g-k2*ivec2(${B},R); if(p.y>=aktiv) discard;
`;

export class Rauschen extends Welt {
  async init() {
    this.shift = .19;
    this.shiftY = .17;
    this.look = { exposure: 1, bloom: .22, radius: .6, threshold: .92, vig: .42, grain: .03 };
    const C = this.camera;
    C.fov = 30;
    C.near = .5;
    C.far = 40;
    this.grund(0x040608, 0x0b1119, 0x1a2836, .38, .05);
    const [d, buf] = await Promise.all([json('rauschen.json'), buffer('rauschen.bin')]);
    this.d = d;
    this.W = d.W;
    this.S = d.schritte;
    this.R = mobile || this.stage.spar ? KLEIN : GROSS;
    this.N = this.R * B;
    this.lies(buf);
    await luft();
    this.rechenwerk();
    this.punkte();
    await luft();
    this.el.querySelectorAll('[data-werte]').forEach((e) => (e.textContent = zahl(d.werte)));
    this.el.querySelectorAll('[data-schritte]').forEach((e) => (e.textContent = this.S));
    this.eSchritt = this.el.querySelector('[data-schritt]');
    this.el.querySelectorAll('[data-anzahl]').forEach((e) => (e.textContent = zahl(this.N)));
    this.ding = 0;
    this.farbe = 0;
    this.saat = 7;
    this.s = 0;
    this.boden = this.d.boden[0];
    this.ton3 = new THREE.Color().fromArray(d.mittel[0][0]);
    this.licht = this.ton3.clone();
    this.beginne(true);
    this.ui();
  }

  /* Gewichte: halbgenaue Zahlen, für die Grafikkarte zu je vier Ausgängen gebündelt */
  lies(buf) {
    const H = new Uint16Array(buf), F = THREE.DataUtils.fromHalfFloat;
    const w = {};
    let o = 0;
    for (const [n, f] of this.d.form) {
      const l = f.reduce((a, b) => a * b, 1);
      w[n] = H.subarray(o, o + l);
      o += l;
    }
    const zahlen = (n) => Float32Array.from(w[n], F);
    this.c = {};
    for (const n of ['B', 'ein.bias', 'aus.bias', 'd.weight', 'f.weight', 'zt.weight', 'zt.bias', 'k1.weight', 'k1.bias', 'k2.weight', 'k2.bias', ...Array.from({ length: this.d.T }, (_, i) => `mit.${i}.bias`)]) this.c[n] = zahlen(n);
    const karte = (n, aus, ein, je = 4) => {
      const h = Math.ceil(aus / je), a = new Uint16Array(ein * h * 4), q = w[n];
      for (let r = 0; r < aus; r++) for (let i = 0; i < ein; i++) a[((r / je | 0) * ein + i) * 4 + r % je] = q[r * ein + i];
      const x = new THREE.DataTexture(a, ein, h, THREE.RGBAFormat, THREE.HalfFloatType);
      x.needsUpdate = true;
      return x;
    };
    this.g = [karte('ein.weight', this.W, 6 + 2 * this.d.F), ...Array.from({ length: this.d.T }, (_, i) => karte(`mit.${i}.weight`, this.W, this.W)), karte('aus.weight', 6, this.W, 3)];
    this.texturen = this.g;
  }
  /* Vorgabe und Zeitpunkt drehen an jeder Schicht: Faktor und Versatz je Neuron, für alle Punkte gleich */
  vorgabe(z) {
    const c = this.c, K = this.d.K, W = this.W, T = this.d.T, e = [z];
    for (let i = 0; i < 8; i++) e.push(Math.sin(z * 2 ** i * Math.PI / 2));
    for (let i = 0; i < 8; i++) e.push(Math.cos(z * 2 ** i * Math.PI / 2));
    let h = new Float32Array(K);
    for (let k = 0; k < K; k++) {
      let s = c['d.weight'][this.ding * K + k] + c['f.weight'][this.farbe * K + k] + c['zt.bias'][k];
      for (let i = 0; i < 17; i++) s += c['zt.weight'][k * 17 + i] * e[i];
      h[k] = silu(s);
    }
    const h2 = new Float32Array(K);
    for (let k = 0; k < K; k++) {
      let s = c['k1.bias'][k];
      for (let i = 0; i < K; i++) s += c['k1.weight'][k * K + i] * h[i];
      h2[k] = h[k] + silu(s);
    }
    const M = [], G = c['k2.weight'], bi = c['k2.bias'];
    for (let l = 0; l <= T; l++) {
      const mal = new Float32Array(W), plus = new Float32Array(W), b = l ? c[`mit.${l - 1}.bias`] : c['ein.bias'];
      for (let q = 0; q < 2; q++) for (let i = 0; i < W; i++) {
        const r = (l * 2 + q) * W + i;
        let s = bi[r];
        for (let k = 0; k < K; k++) s += G[r * K + k] * h2[k];
        if (q) plus[i] = b[i] * mal[i] + s;
        else mal[i] = 1 + s;
      }
      M.push([mal, plus]);
    }
    return M;
  }
  rechenwerk() {
    const { W, R, S } = this,
      k4 = W / 4,
      ziel = (w, h) => new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
        generateMipmaps: false
      });
    this.X = [ziel(B * 2, R), ziel(B * 2, R)];
    this.H = [ziel(B * 8, R * Math.ceil(k4 / 8)), ziel(B * 8, R * Math.ceil(k4 / 8))];
    this.weg = ziel(B * 2, R * (S + 2)); // jede Zeile ein Zwischenstand, zuletzt das vorige Bild
    const U = this.uR = {
      A: { value: null },
      G: { value: null },
      R: { value: R },
      aktiv: { value: R },
      mal: { value: new Float32Array(256) },
      plus: { value: new Float32Array(256) },
      Bf: { value: this.c.B },
      dt: { value: [0, 0] },
      q: { value: [0, 0] },
      X: { value: null },
      saat: { value: 1 }
    };
    const m = (f) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: U,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: KOPF + f
    });
    this.m = {
      ein: m(`uniform vec3 Bf[${this.d.F}]; void main(){ ANFANG int k=k2.y*8+k2.x; vec3 x=texelFetch(A,p,0).xyz, c=texelFetch(A,p+ivec2(${B},0),0).xyz; vec4 s=x.x*texelFetch(G,ivec2(0,k),0)+x.y*texelFetch(G,ivec2(1,k),0)+x.z*texelFetch(G,ivec2(2,k),0)+c.x*texelFetch(G,ivec2(3,k),0)+c.y*texelFetch(G,ivec2(4,k),0)+c.z*texelFetch(G,ivec2(5,k),0); for(int i=0;i<${this.d.F};i++){ float w=dot(Bf[i],x); s+=sin(w)*texelFetch(G,ivec2(6+i,k),0)+cos(w)*texelFetch(G,ivec2(${6 + this.d.F}+i,k),0); } o=silu(s*mal[k]+plus[k]); }`),
      mit: m(`void main(){ ANFANG int k=k2.y*8+k2.x; vec4 s=vec4(0.); for(int j=0;j<${k4};j++){ vec4 h=texelFetch(A,p+ivec2((j&7)*${B},(j>>3)*R),0); int i=j*4; s+=h.x*texelFetch(G,ivec2(i,k),0)+h.y*texelFetch(G,ivec2(i+1,k),0)+h.z*texelFetch(G,ivec2(i+2,k),0)+h.w*texelFetch(G,ivec2(i+3,k),0); } o=texelFetch(A,g,0)+silu(s*mal[k]+plus[k]); }`),
      aus: m(`uniform highp sampler2D X; uniform float dt[2],q[2]; void main(){ ANFANG int k=k2.x; vec3 s=plus[k].xyz; for(int j=0;j<${k4};j++){ vec4 h=texelFetch(A,p+ivec2((j&7)*${B},(j>>3)*R),0); int i=j*4; s+=h.x*texelFetch(G,ivec2(i,k),0).xyz+h.y*texelFetch(G,ivec2(i+1,k),0).xyz+h.z*texelFetch(G,ivec2(i+2,k),0).xyz+h.w*texelFetch(G,ivec2(i+3,k),0).xyz; } vec3 x=texelFetch(X,g,0).xyz; o=vec4(x+(s+q[k]*x)*dt[k],1.); }`),
      ab: m('void main(){ ANFANG o=texelFetch(A,ivec2(g.x,p.y),0); }'),
      zufall: m('uniform int saat; uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; } void main(){ ANFANG vec3 a=(vec3(pcg(uvec3(g,saat*2)))+.5)/4294967296., b=(vec3(pcg(uvec3(g,saat*2+1)))+.5)/4294967296.; vec3 r=sqrt(-2.*log(a)); o=vec4(clamp(r*cos(6.2831853*b),-4.,4.),1.); }'),
    };
    this.quad = new FullScreenQuad();
  }
  /* Einen Rechenschritt zeichnen. teil: nur ein Stück davon, damit schwache Grafikchips nicht stocken */
  zeichne(mat, rt, y = 0, h = rt.height, teil = 0, von = 1) {
    const r = this.stage.renderer, alt = r.getRenderTarget(), ac = r.autoClear;
    r.autoClear = false;
    rt.viewport.set(0, y, rt.width, h);
    rt.scissorTest = true;
    const a = Math.floor(h * teil / von), b = Math.floor(h * (teil + 1) / von);
    rt.scissor.set(0, y + a, rt.width, b - a);
    r.setRenderTarget(rt);
    this.quad.material = mat;
    mat.uniformsNeedUpdate = true;
    this.quad.render(r);
    r.setRenderTarget(alt);
    r.autoClear = ac;
  }
  /* Neues Bild: Zufall würfeln, dann Schritt für Schritt. sofort: ohne Übergang vom alten Bild */
  beginne(sofort) {
    const U = this.uR;
    this.aktiv = this.stage.spar ? Math.min(KLEIN, this.R) : this.R;
    if (!sofort) {
      U.aktiv.value = this.R;
      U.A.value = this.X[0].texture;
      this.zeichne(this.m.ab, this.weg, (this.S + 1) * this.R, this.R);
      this.zeit = -1;
    } else this.zeit = 0;
    U.aktiv.value = this.aktiv;
    U.saat.value = this.saat;
    this.zeichne(this.m.zufall, this.X[0]);
    U.A.value = this.X[0].texture;
    this.zeichne(this.m.ab, this.weg, 0, this.R);
    this.fertig = 0;
    this.phase = 0;
    this.teil = 0;
    this.neu = true;
    this.uP.n.value = this.aktiv * B;
    for (const g of this.netzp) g.geometry.setDrawRange(0, this.aktiv * B);
    this.striche.geometry.setDrawRange(0, Math.min(this.nStrich, this.aktiv * B >> 3) * 2);
  }
  /* Ein Stück weiterrechnen: Eingang, verdeckte Schichten, Ausgang, ablegen */
  weiter() {
    if (this.fertig >= this.S) return false;
    const U = this.uR, T = this.d.T, i = this.fertig, z = this.d.zeiten, von = this.stage.spar || mobile ? 2 : 1;
    if (!this.phase && !this.teil) this.M = this.vorgabe(z[i]);
    /* Orte sind früher fertig als Farben, darum zwei Zeitpläne */
    if (this.phase <= T) {
      const l = this.phase;
      if (!this.teil) {
        U.mal.value.set(this.M[l][0]);
        U.plus.value.set(this.M[l][1]);
      }
      U.A.value = (l ? this.H[(l + 1) % 2] : this.X[0]).texture;
      U.G.value = this.g[l];
      this.zeichne(l ? this.m.mit : this.m.ein, this.H[l % 2], 0, undefined, this.teil, l ? von : 1);
      if (l && ++this.teil < von) return true;
      this.teil = 0;
      this.phase++;
      return true;
    }
    const s0 = this.d.s0;
    [this.d.orte, this.d.farbz].forEach((T, k) => {
      const t0 = T[i];
      U.dt.value[k] = T[i + 1] - t0;
      U.q.value[k] = (t0 * s0 - (1 - t0)) / (t0 * t0 * s0 + (1 - t0) ** 2);
    });
    const b = this.c['aus.bias'];
    U.plus.value.fill(0);
    U.plus.value.set([b[0], b[1], b[2], 0, b[3], b[4], b[5], 0]);
    U.A.value = this.H[T % 2].texture;
    U.G.value = this.g[T + 1];
    U.X.value = this.X[0].texture;
    this.zeichne(this.m.aus, this.X[1]);
    this.X.reverse();
    U.A.value = this.X[0].texture;
    U.X.value = null;
    this.fertig++;
    this.zeichne(this.m.ab, this.weg, this.fertig * this.R, this.R);
    this.phase = 0;
    return this.fertig < this.S;
  }

  /* Punkte zeichnen: Ort und Farbe kommen aus den Zwischenständen */
  punkte() {
    const N = this.N, G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N), 1));
    G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9);
    this.uP = {
      weg: { value: this.weg.texture },
      R: { value: this.R },
      S: { value: this.S },
      s: { value: 0 },
      n: { value: N },
      px: { value: 900 },
      t: { value: 0 },
      boden: { value: -1 },
      auf: { value: 0 },
      wuchs: { value: 1 }
    };
    const HOL = /* glsl */`uniform highp sampler2D weg; uniform int R,S; uniform float s,n,t,px,boden,auf,wuchs;
void hol(int i,int k,out vec3 p,out vec3 c){ ivec2 q=ivec2(i%${B},i/${B}+k*R); p=texelFetch(weg,q,0).xyz/${this.d.os.toFixed(1)}; c=texelFetch(weg,q+ivec2(${B},0),0).xyz/${this.d.cs}+.5; }
void ort(int i,float z,out vec3 p,out vec3 c){ vec3 a,b,ca,cb; if(z<0.){ hol(i,S+1,a,ca); hol(i,0,b,cb); float h=fract(float(i)*.61803), f=smoothstep(h*.35,.65+h*.35,z+1.); p=mix(a,b,f); c=mix(ca,cb,f); p+=normalize(a+vec3(.001,.2,.0))*sin(f*3.14159)*(.25+.5*h); } else { float k=clamp(z,0.,1.)*float(S), i0=min(floor(k),float(S-1)); hol(i,int(i0),a,ca); hol(i,int(i0)+1,b,cb); float f=k-i0; p=mix(a,b,f); c=mix(ca,cb,f); } }
/* Die Tonkurve der Bühne rückwärts, damit die Farben des Netzes so ankommen, wie es sie ausgibt */
vec3 licht(vec3 c){ c=pow(clamp(c,.004,.985),vec3(2.2)); const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602), I=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); vec3 y=clamp(inverse(O)*c,.0005,.94), a=1.-.983729*y, b=.0245786-.432951*y, d=-(.000090537+.238081*y); return max(inverse(I)*((-b+sqrt(max(b*b-4.*a*d,0.)))/(2.*a)),0.); }`;
    const mat = (spiegel) => new THREE.ShaderMaterial({
      uniforms: this.uP,
      transparent: spiegel,
      vertexShader: `${HOL} varying vec4 vC; varying float vF; void main(){ vec3 p,c; ort(gl_VertexID,s,p,c); float roh=s<0.?smoothstep(-1.,-.2,s):1.-smoothstep(0.,.9,s); float h=fract(float(gl_VertexID)*.75487766); p+=roh*.035*sin(vec3(1.3,1.7,1.1)*t+h*40.+p.yzx*2.); vC=vec4(licht(mix(c,clamp(c,.12,.72),roh)),1.); vF=roh;
        ${spiegel ? 'float u=p.y-boden; vC.a=auf*.34*smoothstep(1.5,-.05,u)*step(-.02,u); p.y=boden-u; vC.rgb*=.55;' : ''}
        vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=max(1.2,px*wuchs*mix(4.3,2.6,roh)/sqrt(n)/-m.z*(.8+.4*h)); ${spiegel ? 'if(vC.a<.01) gl_Position=vec4(2.);' : 'vC.rgb*=mix(1.,smoothstep(8.2,4.2,-m.z)*1.15,roh);'} }`,
      fragmentShader: `varying vec4 vC; varying float vF; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; gl_FragColor=vec4(vC.rgb*mix(1.-.10*d,1.15-.75*d,vF),vC.a); }`
    });
    const P = new THREE.Points(G, mat(false)), Q = new THREE.Points(G.clone(), mat(true));
    Q.renderOrder = -2;
    this.netzp = [P, Q];
    for (const o of this.netzp) o.frustumCulled = false;
    this.scene.add(P, Q);
    /* Schein am Boden in der Farbe des Dings */
    this.uB = { f: { value: new THREE.Color() }, a: { value: 0 } };
    const bo = this.fleck = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.uB,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform vec3 f; uniform float a; void main(){ float r=length(v*vec2(1.,1.15)); gl_FragColor=vec4(f*a*(exp(-r*r*9.)*.16+exp(-r*r*34.)*.10)*smoothstep(1.,.7,r),1.); }'
    }));
    bo.renderOrder = -3;
    bo.frustumCulled = false;
    this.scene.add(bo);
    /* Spuren: woher ein Punkt in den letzten anderthalb Schritten kam */
    this.nStrich = mobile ? 1500 : 5200;
    const L = new THREE.BufferGeometry();
    L.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.nStrich * 2), 1));
    L.boundingSphere = G.boundingSphere;
    this.striche = new THREE.LineSegments(L, new THREE.ShaderMaterial({
      uniforms: this.uP,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `${HOL} varying vec4 vC; void main(){ int i=(gl_VertexID>>1)*8; float e=float(gl_VertexID&1), z=max(0.,s-e*2.4/float(S)); vec3 p,c; ort(i,z,p,c); vC=vec4(licht(c)*(1.-e)*.9,1.)*smoothstep(0.,.06,s)*smoothstep(.98,.55,s); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); if(s<=0.||s>=.98) gl_Position=vec4(2.); }`,
      fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor=vC; }'
    }));
    this.striche.frustumCulled = false;
    this.scene.add(this.striche);
  }

  ui() {
    const el = this.el, W = this.d;
    this.felder = ['ding', 'farbe'].map((n) => [...el.querySelectorAll(`[data-${n}] button`)]);
    this.txt = el.querySelector('[data-rauschtext]');
    this.felder.forEach((L, q) => L.forEach((b, i) => b.addEventListener('click', () => {
      if (q) this.farbe = i;
      else this.ding = i;
      this.los();
    })));
    el.querySelector('[data-neu]').addEventListener('click', () => this.los());
    this.sagen();
  }
  los() {
    this.selbst = true;
    this.saat = 1 + (Math.random() * 1e6 | 0);
    this.sagen();
    this.beginne(false);
    this.stage.ton?.ping(300 + this.ding * 40, .7, .06);
    this.stage.dirty = true;
  }
  sagen() {
    const { ding, farbe, d } = this, [D, F] = this.felder;
    D.forEach((b, i) => b.setAttribute('aria-pressed', i === ding));
    F.forEach((b, i) => b.setAttribute('aria-pressed', i === farbe));
    const nie = d.nie.some(([a, b]) => a === ding && b === farbe),
      n = D[ding].textContent,
      f = F[farbe].textContent;
    this.txt.textContent = !farbe ? t('So sah das Ding im Training aus. Gib ihm eine andere Farbe.') : nie ? t('«{0}, {1}» kam im Training nie vor. Das Netz kennt beides nur einzeln und setzt es selbst zusammen.', n, f) : t('«{0}, {1}» war im Training dabei. {2} von {3} Kombinationen fehlten dort mit Absicht.', n, f, d.nie.length, d.dinge.length * d.farben.length);
  }
  get lebt() { return this.fertig < this.S || (this.frei && this.zeit < 1); }
  onresize(w, h) { this.hoehe = h; }
  update({ p, dt, t: zt, pointer, stage, vis }) {
    const U = this.uP, S = this.S, frei = this.frei = p > .615;
    if (vis > .01 || this.neu) {
      this.neu = false;
      const mal = reduce ? 40 : stage.spar || mobile ? 1 : 2;
      for (let i = 0; i < mal && this.weiter(); i++);
    }
    /* Beim ersten Mal im Bedienfeld zeigt das Kapitel von selbst eine Kombination, die nie im Training war */
    if (frei && p > .68 && vis > .9 && !this.selbst && this.fertig === S) {
      this.selbst = true;
      [this.ding, this.farbe] = this.d.nie[0];
      this.saat = 11;
      this.sagen();
      this.beginne(false);
    }
    /* Beim Scrollen zählt die Stelle, im Bedienfeld die Zeit: -1 bis 0 zerfällt das alte Bild, 0 bis 1 entsteht das neue */
    const bereit = this.fertig / S;
    this.zeit = !frei || reduce ? 1 : this.zeit < 0 ? Math.min(0, this.zeit + dt / .75) : Math.min(1, this.zeit + dt / 2.7, bereit);
    const soll = this.s = this.zeit < 0 ? this.zeit : Math.min(frei ? this.zeit : clamp((p - .25) / .33), bereit);
    U.s.value = soll;
    const n = Math.min(S, Math.max(0, Math.round(soll * S)));
    if (n !== this.nr && this.eSchritt) {
      this.nr = n;
      this.eSchritt.textContent = n;
    }
    /* Farbe des Raums folgt dem Ding */
    const form = smooth(.35, .95, soll), k = 1 - Math.exp(-2.4 * dt);
    this.ton3.fromArray(this.d.mittel[this.ding][this.farbe]);
    this.licht.lerp(this.ton3, reduce ? 1 : k);
    this.boden = reduce ? this.d.boden[this.ding] : damp(this.boden, this.d.boden[this.ding], 4, dt);
    this.uB.f.value.copy(this.licht);
    this.uB.a.value = form;
    this.fleck.position.y = this.boden;
    this.look.bloom = .22 * clamp(1.12 - (this.licht.r * .3 + this.licht.g * .55 + this.licht.b * .25) * 2.6 * form, .16, 1);
 /* helle Dinge nicht überstrahlen */ const h = this.hinter;
    h.l.value.setRGB(lerp(.020, .010 + this.licht.r * .085, form), lerp(.034, .014 + this.licht.g * .085, form), lerp(.050, .020 + this.licht.b * .085, form));
    U.t.value = zt;
    U.auf.value = form;
    U.boden.value = this.boden;
    const br = this.breit, C = this.camera;
    U.px.value = this.hoehe / (2 * Math.tan(C.fov * Math.PI / 360));
    U.wuchs.value = 1;
    const w = lerp(zt * .10, 0, smooth(.0, .5, soll)) % 6.2832,
      a = (w > Math.PI ? w - 6.2832 : w) + Math.sin(zt * .23) * .42 * form + pointer.x * .30 - .06,
      e = .17 + pointer.y * .10,
      r = (br ? 5.7 : lerp(7.2, 8.9, smooth(.60, .68, p))) - .25 * smooth(.62, 1, p);
    C.position.set(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r - .02, Math.cos(a) * Math.cos(e) * r);
    C.lookAt(0, br ? -.03 : lerp(.23, .08, smooth(.60, .68, p)), 0);
  }
}
