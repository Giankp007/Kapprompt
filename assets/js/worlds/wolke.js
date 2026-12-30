/* Film «Ich», Bild 3: Jedes Wort hat einen Ort. Erst die Karte des Wortschatzes (Qwen3-4B, auf drei Richtungen gedrückt),
   dann alle Stücke nach ihrem echten Abstand zu «Liebe», zuletzt Rechnen mit Wörtern, Zahl für Zahl (fastText). */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { L, zahl } from '../core/sprache.js';
import { wort, weg } from '../core/wortbild.js';
import { nebel } from '../core/nebel.js';
import { json, buffer, clamp, lerp, smooth, damp, mobile, reduce, rng, luft } from '../core/util.js';

const NB = mobile ? 60 : 120, ZE = 5, GR = 9.5, glatt = (s) => s.toLowerCase().trim();
export class Wolke extends Welt {
  async init() {
    this.film = true;
    this.look = { exposure: 1.05, bloom: .38, radius: .7, threshold: .85, vig: .5, ca: .002, grain: .045 };
    const S = this.scene, C = this.camera;
    C.fov = 38;
    C.near = .05;
    C.far = 120;
    this.shift = .222;
    this.shiftY = .17;
    this.grund(0x030509, 0x05070d, 0x0a1222, .35, .1);
    const l2 = L === 'el' ? 'en' : L, sf = L === 'de' ? '' : '-' + L;
    const [bf, sb, d, wd, wb] = await Promise.all([buffer('wolke.bin'), buffer(`wolke-${l2}.bin`), json('wolke.json'), json(`worte${sf}.json`), buffer(`worte${sf}.bin`)]);
    const N0 = bf.byteLength / 9,
      N = this.N = mobile ? 18000 : N0,
      q = new Uint16Array(bf, 0, N0 * 3),
      fa = new Uint8Array(bf, N0 * 6),
      si = new Uint8Array(sb),
      r = rng(8);
    this.ort = (i, v = new THREE.Vector3()) => v.set(q[i * 3] / 65535 - .5, q[i * 3 + 1] / 65535 - .5, q[i * 3 + 2] / 65535 - .5).multiplyScalar(2 * GR);
    const sim = (i) => si[i] / 230 - .1;
    let mi = 0;
    for (let i = 1; i < N0; i++) if (si[i] > si[mi]) mi = i;
    const M = this.M = this.ort(mi);
 /* der Ort von «Liebe» */ this.el.querySelector('[data-sterne]')?.replaceChildren(zahl(N));
    const A = new Float32Array(N * 3),
      B = new Float32Array(N * 3),
      F = new Float32Array(N * 3),
      Z = new Float32Array(N * 4),
      v = new THREE.Vector3(),
      pal = [[1, .42, .18], [.95, .74, .56], [.38, .60, 1]],
      farben = [[1.25, .34, .10], [1.15, .14, .34], [.62, .16, 1.15], [.12, .34, 1.35], [.08, .80, .92], [1.15, .72, .22]],
      ton = (v) => {
 /* jede Gegend der Wolke bekommt ihre Farbe, mit weichen Übergängen */ const w = (Math.atan2(v.y + Math.sin(v.x * .55) * 1.3, v.x + Math.cos(v.z * .5) * 1.2) / 6.2832 + .5 + v.z * .028 + v.length() * .02) * 6,
          a = ((Math.floor(w) % 6) + 6) % 6,
          f = smooth(.15, .85, w - Math.floor(w));
        return farben[a].map((x, k) => lerp(x, farben[(a + 1) % 6][k], f));
      };
    for (let i = 0; i < N; i++) {
      if (!(i & 8191)) await luft();
      this.ort(i, v);
      v.toArray(A, i * 3);
      const c = [fa[i * 3] / 255, fa[i * 3 + 1] / 255, fa[i * 3 + 2] / 255].map((x) => x ** 1.8),
        s = c[0] + c[1] + c[2] + .12;
      const o = ton(v);
      for (let k = 0; k < 3; k++) F[i * 3 + k] = lerp((c[0] * pal[0][k] + c[1] * pal[1][k] + c[2] * pal[2][k]) / s, o[k], .74);
      v.sub(M);
      const e = v.length() || 1, zu = r();
      v.divideScalar(e);
      v.x += (r() - .5) * .9;
      v.y += (r() - .5) * .9;
      v.z += (r() - .5) * .9;
      v.normalize();
      const ab = 1 - sim(i), rad = abstand(ab) * (ab > .9 ? 1 + (r() - .35) * .55 : 1);
      v.multiplyScalar(rad).add(M).toArray(B, i * 3);
      Z.set([zu, r(), r(), r()], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(A, 3));
    g.setAttribute('b', new THREE.BufferAttribute(B, 3));
    g.setAttribute('f', new THREE.BufferAttribute(F, 3));
    g.setAttribute('z', new THREE.BufferAttribute(Z, 4));
    this.val = new Float32Array(NB * ZE);
    const vt = this.vt = new THREE.DataTexture(this.val, NB, ZE, THREE.RedFormat, THREE.FloatType);
    vt.needsUpdate = true;
    this.u = {
      t: { value: 0 },
      um: { value: 0 },
      st: { value: 0 },
      px: { value: 900 },
      w: { value: vt },
      mitte: { value: M },
      br: { value: 1 },
      vs: { value: 1 },
      hell: { value: 1 },
      za: { value: new THREE.Vector4(1, 1, 1, 1) },
      ze: { value: 1 },
      welle: { value: new THREE.Vector4(-1, 0, 0, 0) }
    };
    const BAU = `uniform float br, vs; uniform sampler2D w; uniform vec3 mitte; uniform vec4 za; uniform float ze; float zv(float z){ return z<.5?za.x:z<1.5?za.y:z<2.5?za.z:z<3.5?za.w:ze; } vec3 stab(float i, float z){ return mitte+vec3(((i+.5)/${NB.toFixed(1)}-.5)*br,(${(2.24).toFixed(2)}-z*1.12-(z>2.5?.22:0.))*vs,0.); } float wert(float i, float z){ return texelFetch(w,ivec2(int(i),int(z)),0).r; }`;
    this.zy = (z) => (2.24 - z * 1.12 - (z > 2.5 ? .22 : 0)) * this.u.vs.value;
    const P = this.punkte = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 b,f; attribute vec4 z; uniform float t,um,st,px,hell; varying vec3 c; varying float a; ${BAU}
      void main(){ float e1=smoothstep(z.x*.45,z.x*.45+.55,um), e2=smoothstep(z.y*.5,z.y*.5+.5,st); vec3 p=mix(position,b,e1); vec3 m=p-mitte; float dreh=(1.-e1)*0.+sin(e1*3.1416)*.9; float cs=cos(dreh),sn=sin(dreh); m.xz=mat2(cs,-sn,sn,cs)*m.xz; p=mitte+m; p+=vec3(sin(t*.3+z.x*40.),cos(t*.27+z.y*40.),sin(t*.23+z.z*40.))*.035;
        float i=floor(z.z*${NB.toFixed(1)}), ro=floor(z.w*5.); vec3 s=stab(i,ro); s.y+=wert(i,ro)*fract(z.y*13.7); s.x+=(fract(z.x*17.3)-.5)*br/${NB.toFixed(1)}*.55; s.z+=(fract(z.x*7.1)-.5)*.05; vec3 bo=sin(e2*3.1416)*vec3(z.x-.5,z.y-.5,1.6*z.z)*1.6; p=mix(p,s,e2)+bo; vec4 mv=modelViewMatrix*vec4(p,1.); float d=-mv.z; gl_Position=projectionMatrix*mv; float g=(.50+pow(z.w,6.)*2.2+z.w*.5)*mix(1.,.45,e2); float gr=px*.040*g/d; gl_PointSize=clamp(gr,1.6,30.); float lw=length(m), ring=0.; for(int k=0;k<2;k++){ float r=fract(t*.19+float(k)*.09)*11.; ring+=exp(-pow((lw-r)*2.3,2.))*exp(-r*.20)*(k==0?1.:.6); } ring*=um*(1.-e2); /* Herzschlag: zwei Wellen laufen von der Mitte nach aussen */ gl_PointSize*=1.+ring*.9; a=hell*mix(.92,.22*zv(ro),e2)*(1.+ring*2.6)*smoothstep(.1,.9,d)*clamp(gr/1.6,.45,1.); c=f*(.8+.2*sin(t*(1.+z.z*2.)+z.w*60.)); c=mix(c,vec3(1.25,.50,.24),clamp(ring*.8,0.,.8)); c=mix(c,wert(i,ro)>0.?vec3(1.,.52,.22):vec3(.36,.58,1.),e2); }`,
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; float g=exp(-d*d*9.)*1.5+exp(-d*d*2.6)*.22-.018; if(g<0.) discard; gl_FragColor=vec4(c*g*a*1.35,1.); }'
    }));
    P.frustumCulled = false;
    S.add(P);
    /* Farbiger Nebel zwischen den Sternen: wenige grosse, weiche Flecken mit eigener Struktur */
    {
      const w = new THREE.Vector3(),
        F = Array.from({ length: mobile ? 9 : 20 }, () => {
          this.ort((r() * N) | 0, w);
          return [w.x, w.y, w.z, 4.2 + r() * 4.6, ...ton(w)];
        });
      this.nebel = nebel(F, this.u.t);
      S.add(this.nebel);
    }
    /* Stäbe: eine Zahl, ein Stab */
    const bg = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1);
    bg.index = pl.index;
    bg.setAttribute('position', pl.attributes.position);
    const id = new Float32Array(NB * ZE * 2);
    for (let i = 0; i < NB * ZE; i++) {
      id[i * 2] = i % NB;
      id[i * 2 + 1] = (i / NB) | 0;
    }
    bg.setAttribute('id', new THREE.InstancedBufferAttribute(id, 2));
    bg.instanceCount = NB * ZE;
    const bm = this.staebe = new THREE.Mesh(bg, new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec2 id; uniform float st; uniform vec4 welle; varying vec3 c; varying float a; varying vec2 v; ${BAU} void main(){ float h=wert(id.x,id.y); vec3 s=stab(id.x,id.y); float an=smoothstep(.72,1.,st); s.x+=position.x*br/${NB.toFixed(1)}*.62; s.y+=(position.y+.5)*(h+sign(h)*.012); v=vec2(position.x,position.y+.5); c=h>0.?vec3(1.10,.46,.17):vec3(.22,.46,1.05); float q=(id.x+.5)/${NB.toFixed(1)}; float w=exp(-pow((q-welle.x)*26.,2.))*welle.y; float triff=(id.y>.5&&id.y<1.5?welle.z:id.y>1.5&&id.y<2.5?welle.w:id.y>2.5&&id.y<3.5?1.:0.); c=mix(c,c*1.5+vec3(.9,.8,.62),w*triff); if(id.y>2.5){ float o=wert(id.x,id.y>3.5?3.:4.); float g=h*o>0.?min(abs(h),abs(o))/max(max(abs(h),abs(o)),.02):0.; c*=mix(1.,.22+1.35*g,ze); } a=an*zv(id.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(s,1.); }`,
      fragmentShader: 'varying vec3 c; varying float a; varying vec2 v; void main(){ gl_FragColor=vec4(c*(.30+.85*v.y*v.y)+c*smoothstep(.90,1.,v.y)*.9,a*.92); }'
    }));
    bm.frustumCulled = false;
    bm.renderOrder = 4;
    S.add(bm);
    /* Lichtstrich, der Zahl für Zahl durch die Reihen fährt */
    this.strich = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float a; void main(){ float x=(v.x-.5)*2.; gl_FragColor=vec4(vec3(1.,.80,.55)*(exp(-x*x*90.)*1.1+exp(-x*x*9.)*.12)*a*smoothstep(0.,.12,v.y)*smoothstep(1.,.88,v.y),1.); }'
    }));
    this.strich.renderOrder = 6;
    S.add(this.strich);
    /* Beschriftung */
    await luft();
    const frei = [];
    const sp = ['de', 'en', 'fr', 'el'].indexOf(L) + 1;
    this.karte = d.worte.filter(([i]) => {
      const x = this.ort(i);
      if (frei.some((y) => y.distanceTo(x) < .85)) return false;
      frei.push(x);
      return true;
    }).map((z) => {
      const i = z[0], s = wort(z[sp], { h: .30 });
      s.center.set(-.06, .5);
      this.ort(i, s.position);
      s.userData.o = 0;
      S.add(s);
      return s;
    });
    const ln = [],
      nah = this.nachbarn(wd, wb, { de: 'liebe', en: 'love', fr: 'amour', el: 'αγάπη' }[L], mobile ? 11 : 13);
    this.nah = nah.map(([w, s], k) => {
      const e = wort(w, { h: k ? .30 : .46, fett: k ? 560 : 680, leise: k ? String(Math.round(s * 100)) : '' }),
        ra = k ? abstand(1 - s) * 1.32 : 0,
        pl = Math.ceil(nah.length / 2) - 1,
        q = (k - 1) >> 1,
        y = clamp(((q & 1 ? 1 : -1) * ((q + 1) >> 1) + (k & 1 ? .22 : -.22)) / (pl / 2 + .35), -.96, .96),
        x = Math.sqrt(1 - y * y) * (k & 1 ? 1 : -1);
      e.position.set(x * ra, y * ra, 0).add(M);
      if (k) e.center.x = .5 - Math.sign(x) * .32;
 /* links und rechts verteilt, Abstand zur Mitte = Unähnlichkeit */ e.userData.o = 0;
      S.add(e);
      if (k) ln.push(M.x, M.y, M.z, 0, e.position.x, e.position.y, e.position.z, 1);
      return e;
    });
    const lg = new THREE.BufferGeometry(), li = new THREE.InterleavedBuffer(new Float32Array(ln), 4);
    lg.setAttribute('position', new THREE.InterleavedBufferAttribute(li, 3, 0));
    lg.setAttribute('s', new THREE.InterleavedBufferAttribute(li, 1, 3));
    this.linien = new THREE.LineSegments(lg, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 0 }, t: this.u.t },
      vertexShader: 'attribute float s; varying float v,z; void main(){ v=s; z=fract(position.x*3.7+position.y*5.3); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float v,z; uniform float a,t; void main(){ float q=fract(t*.32+floor(v+.0)*0.)*1.3; gl_FragColor=vec4(vec3(1.,.55,.28)*(.55+2.6*exp(-pow((v-q)*9.,2.)))*smoothstep(.10,.3,v)*smoothstep(1.,.72,v)*a*step(v,a*1.2),1.); }'
    }));
    this.linien.frustumCulled = false;
    S.add(this.linien);
    /* Rechnen */
    this.ix = new Map(wd.w.map((w, i) => [glatt(w), i]));
    this.erg = this.el.querySelector('[data-wergebnis]');
    this.reihe = Array.from({ length: ZE }, () => new Float32Array(NB));
    this.ziel = Array.from({ length: ZE }, () => new Float32Array(NB));
    this.sch = [];
    this.spiel = 0;
    this.lauf = -1;
    const kn = [...this.el.querySelectorAll('[data-wrechnung] button')];
    kn.forEach((k, i) => {
      k.addEventListener('click', () => {
        this.rechne(k.textContent);
        this.lauf = 0;
        this.stage.ton?.ping?.(520 + i * 70, .8, .07);
      });
    });
    this.rechne(kn[0].textContent);
    this.reihe.forEach((a, k) => a.set(this.ziel[k]));
    this.au = new THREE.Vector3();
    this.bl = new THREE.Vector3();
  }
  /* Vektoren auf Länge 1 bringen und die nächsten Wörter zu einem Wort suchen */
  nachbarn(wd, wb, w, wieviel) {
    const n = wd.w.length, D = this.D = wd.d, b8 = new Int8Array(wb), V = this.V = new Float32Array(n * D);
    this.W = wd.w;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < D; k++) s += b8[i * D + k] ** 2;
      s = Math.sqrt(s);
      for (let k = 0; k < D; k++) V[i * D + k] = b8[i * D + k] / s;
    }
    const a = wd.w.findIndex((x) => glatt(x) === w);
    return wd.w.map((x, i) => {
      let s = 0;
      for (let k = 0; k < D; k++) s += V[a * D + k] * V[i * D + k];
      return [x, s];
    }).sort((x, y) => y[1] - x[1]).slice(0, wieviel);
  }
  rechne(s) {
    const id = s.split(/\s*[−+]\s*/).map((w) => this.ix.get(glatt(w)));
    if (id.length !== 3 || id.some((i) => i === undefined)) return console.warn('Rechnung unbekannt', s);
    const { V, D, W } = this, [a, b, c] = id, z = new Float32Array(D);
    let l = 0;
    for (let k = 0; k < D; k++) {
      z[k] = V[a * D + k] - V[b * D + k] + V[c * D + k];
      l += z[k] ** 2;
    }
    l = Math.sqrt(l);
    let best = -1, e = 0;
    for (let i = 0; i < W.length; i++) {
      if (id.includes(i)) continue;
      let q = 0;
      for (let k = 0; k < D; k++) q += z[k] * V[i * D + k];
      if (q / l > best) {
        best = q / l;
        e = i;
      }
    }
    for (let k = 0; k < NB; k++) {
      this.ziel[0][k] = V[a * D + k];
      this.ziel[1][k] = V[b * D + k];
      this.ziel[2][k] = V[c * D + k];
      this.ziel[4][k] = V[e * D + k] * l;
    }
    this.erg.textContent = W[e];
    this.sch.forEach((m) => {
      m.userData.kissen.removeFromParent();
      m.userData.kissen.material.dispose();
      weg(m);
    });
    this.sch = [[W[a]], ['− ' + W[b]], ['+ ' + W[c]], ['='], [W[e], Math.round(best * 100) + ' %']].map(([w, x], k) => {
      const m = wort(w, { h: .40, fett: k === 4 ? 700 : 600, leise: x });
      m.center.set(0, .5);
      this.scene.add(m);
 /* dunkles Kissen, damit die Stäbe nicht durch die Schrift stechen */ const b = new THREE.Mesh(KISSEN, new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: { a: { value: 0 } },
        vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 v; uniform float a; void main(){ vec2 q=smoothstep(vec2(0.),vec2(.10,.42),v)*smoothstep(vec2(1.),vec2(.82,.58),v); gl_FragColor=vec4(.012,.016,.026,q.x*q.y*a*.93); }'
      }));
      b.renderOrder = 5;
      m.renderOrder = 7;
      this.scene.add(b);
      m.userData.kissen = b;
      return m;
    });
  }
  resize(w, h, s) {
    super.resize(w, h, s);
    if (this.u) {
      this.u.px.value = h * (this.stage.scale || 1);
      this.bw = this.breit ? 6.45 : Math.min(5.6, 2 * 15.8 * Math.tan(this.camera.fov * Math.PI / 360) * w / h * .87);
      this.u.br.value = this.bw;
      this.u.vs.value = this.breit ? 1 : .76;
      this.ordne(w, h);
    }
  }
  /* Nachbarwörter: auf schmalen Bildschirmen näher an die Mitte, damit auch lange Wörter ganz zu sehen sind */
  ordne(w, h) {
    const halb = 13.2 * Math.tan(this.camera.fov * Math.PI / 360) * w / h * .95,
      l = this.linien.geometry.attributes.position.data;
    this.nah.forEach((e, i) => {
      if (!i) return;
      const x = e.userData.x ??= e.position.x - this.M.x,
        z = this.breit ? Math.abs(x) : Math.max(.3, Math.min(Math.abs(x), halb - e.scale.x * .82));
      e.position.x = this.M.x + Math.sign(x) * z;
      const y = e.userData.y ??= e.position.y - this.M.y,
        eng = !this.breit && Math.abs(y) < .5 && z - e.scale.x * .18 < this.nah[0].scale.x / 2 + .08;
      e.position.y = this.M.y + (eng ? Math.sign(y) * .5 : y);
      l.array[(i - 1) * 8 + 5] = e.position.y;
      l.array[(i - 1) * 8 + 4] = e.position.x;
    });
    l.needsUpdate = true;
  }
  update({ p, dt, t, pointer, vis }) {
    const u = this.u,
      C = this.camera,
      br = this.breit,
      M = this.M,
      f = (a, b) => smooth(a, b, p),
      k = (v) => (reduce ? 1 : 1 - Math.exp(-v * dt));
    u.t.value = reduce ? 3 : t;
    const um = f(.25, .40), st = f(.55, .68);
    u.um.value = um;
    u.st.value = st;
    u.hell.value = lerp(1, .8, um) * (1 - .58 * f(.30, .37) * (1 - f(.57, .65))); /* solange die Nachbarwörter stehen, tritt die Wolke zurück */
    /* Kamera: auf die Wolke zu, hinein bis zu «Liebe», dann frontal vor die Zahlenreihen */
    const a = lerp(-.9, .12, f(0, .33)) + (reduce ? 0 : Math.sin(t * .11) * .05) + pointer.x * .07,
      d0 = lerp(30, 6.4, f(-.10, .30) ** .72),
      d1 = br ? 10.6 : 13.2,
      d2 = br ? 10.6 : 15.8,
      d = lerp(lerp(d0, d1, um), d2, st),
      ho = lerp(lerp(3.2, .5, f(0, .3)), .15, um) + pointer.y * .35,
      g = f(0, .26),
      z = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, 0, 0), M, g);
    z.y += st * (br ? -.02 : -.28);
    const w = a * (1 - st * .8);
    this.au.set(z.x + Math.sin(w) * d, z.y + ho, z.z + Math.cos(w) * d);
    C.position.copy(this.au);
    C.lookAt(z);
    /* Kartenwörter: nur die nahen lesen sich */
    for (const s of this.karte) {
      const e = C.position.distanceTo(s.position), o = smooth(1.2, 2.4, e) * smooth(13.5, 7, e) * (1 - f(.23, .29));
      s.userData.o += (o - s.userData.o) * k(6);
      s.material.opacity = s.userData.o * .85 * smooth(.80, 1, vis);
      s.visible = s.userData.o > .01;
    }
    this.nah.forEach((s, i) => {
      const o = (i ? f(.33 + i * .006, .385 + i * .006) : f(.27, .33)) * (1 - f(.545, .59));
      s.material.opacity = o;
      s.visible = o > .01;
    });
    this.linien.material.uniforms.a.value = f(.33, .44) * (1 - f(.545, .58));
    this.linien.visible = this.linien.material.uniforms.a.value > .01;
    /* Rechnung: beim Scrollen, nach einem Klick läuft sie von selbst noch einmal ab */
    let q = clamp((p - .68) / .22);
    if (this.lauf >= 0) {
      this.lauf += dt / (reduce ? .01 : 5.2);
      q = Math.min(1, this.lauf);
      if (p < .68) this.lauf = -1;
    }
    const mi = clamp(q / .40), pl = clamp((q - .42) / .40), fund = smooth(.84, .97, q);
    for (const z2 of [0, 1, 2, 4]) for (let i = 0; i < NB; i++) this.reihe[z2][i] += (this.ziel[z2][i] - this.reihe[z2][i]) * k(7);
    const hm = br ? 5.6 : 3.7, we = (x, i) => clamp((x * 1.12 - (i + .5) / NB) / .12), R = this.reihe;
    for (let i = 0; i < NB; i++) {
      R[3][i] = R[0][i] - R[1][i] * we(mi, i) + R[2][i] * we(pl, i);
      for (let z2 = 0; z2 < ZE; z2++) this.val[z2 * NB + i] = clamp(R[z2][i] * hm, br ? -.62 : -.44, br ? .62 : .44);
    }
    this.vt.needsUpdate = true;
    const m1 = mi > 0 && mi < 1, m2 = pl > 0 && pl < 1;
    u.welle.value.set((m2 ? pl : mi) * 1.12 - .06, m1 || m2 ? 1 : 0, m1 ? 1 : 0, m2 ? 1 : 0);
    u.za.value.set(lerp(1, .42, smooth(0, .1, q)), lerp(1, .32, smooth(.40, .46, q)), lerp(1, .32, smooth(.82, .9, q)), smooth(-.02, .03, q));
    u.ze.value = fund;
    const zy = this.zy,
      x0 = M.x - this.bw / 2,
      sx = x0 + u.welle.value.x * this.bw,
      o0 = m2 ? zy(2) + .5 : zy(1) + .5,
      o1 = zy(3) - .6;
    this.strich.position.set(sx, M.y + (o0 + o1) / 2, M.z + .02);
    this.strich.scale.set(.9, o0 - o1, 1);
    this.strich.material.uniforms.a.value = (m1 || m2 ? 1 : 0) * st;
    this.sch.forEach((m, i) => {
      const an = [u.za.value.x, u.za.value.y, u.za.value.z, u.za.value.w, fund][i],
        o = smooth(.80, 1, st) * (i < 3 ? .35 + an * .65 : an);
      m.material.opacity = o;
      m.visible = o > .01;
      const h = br ? .40 : .38;
      m.scale.set(m.userData.b * h / .40, h, 1);
      m.position.set(M.x - this.bw / 2 - .02, M.y + zy(i) + (br ? .58 : .47), M.z + .05);
      const b = m.userData.kissen;
      b.visible = m.visible;
      b.material.uniforms.a.value = o;
      b.scale.set(m.scale.x * 1.12 + .3, h * 1.75, 1);
      b.position.set(m.position.x + m.scale.x / 2 + .02, m.position.y, M.z + .04);
    });
    const nb = this.nebel;
    nb.material.uniforms.a.value = f(-.05, .06) * lerp(1, .30, um) * (1 - st);
    nb.visible = nb.material.uniforms.a.value > .01;
    this.staebe.visible = st > .7;
  }
}
const KISSEN = new THREE.PlaneGeometry(1, 1);
const abstand = (a) => 1.05 + Math.max(0, a - .28) ** 1.35 * 4.6; // aus Ähnlichkeit wird Entfernung: je fremder, desto weiter weg
