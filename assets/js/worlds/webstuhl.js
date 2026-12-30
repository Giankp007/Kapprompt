/* Film «Ich», Bild 4: Ein Satz als Gewebe. Jedes Wort ist ein Kettfaden, jeder Schuss ist echte Aufmerksamkeit aus Qwen3-4B:
   Schicht, Wort, beachtetes Wort, Stärke. Oben steht, was das Modell nach jeder Schicht antworten würde. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { L, t as ue, zahl } from '../core/sprache.js';
import { wort, weg } from '../core/wortbild.js';
import { rauschbild, RAUSCHEN } from '../core/flug.js';
import { json, clamp, lerp, smooth, damp, mobile, reduce, rng } from '../core/util.js';

const SCH = 36, DY = .235, SEG = mobile ? 18 : 30;
export class Webstuhl extends Welt {
  async init() {
    this.film = true;
    this.look = { exposure: 1.05, bloom: .40, radius: .75, threshold: .8, vig: .55, ca: .002, grain: .045 };
    const S = this.scene, C = this.camera;
    C.fov = 36;
    C.near = .05;
    C.far = 90;
    this.shift = .16;
    this.shiftY = .14;
    this.grund(0x04060a, 0x030407, 0x141a26, .35, -.15);
    const d = this.d = (await json(`ich-${L}.json`)).web,
      n = this.n = d.satz[0].length,
      H = this.H = SCH * DY,
      quer = mobile && innerWidth < innerHeight;
    this.quer = quer;
    /* Wörter: nebeneinander als Satz, auf dem Handy hochkant. Ihr Platz bestimmt, wo die Fäden stehen */
    this.w = [0, 1].map((k) => d.satz[k].map((w) => {
      const m = wort(w, { h: quer ? .46 : .34, fett: 600 });
      if (quer) {
        m.material.rotation = Math.PI / 2;
      }
      S.add(m);
      return m;
    }));
    const br = d.satz[0].map((_, i) => (quer ? .56 : Math.max(this.w[0][i].userData.b, this.w[1][i].userData.b) + .06)),
      ges = br.reduce((a, b) => a + b),
      x = this.x = [];
    let a = -ges / 2;
    for (const b of br) {
      x.push(a + b / 2);
      a += b;
    }
    this.B = ges;
    this.w.forEach((r) => r.forEach((m, i) => {
      m.position.set(x[i], quer ? -.35 - m.userData.b / 2 : -.42, .02);
      m.renderOrder = 6;
    }));
    const nom = d.nom.map((w) => d.satz[0].findIndex((y) => y.startsWith(w))),
      adj = d.satz[0].findIndex((y, i) => y !== d.satz[1][i]);
    this.nom = nom;
    this.adj = adj;
    const GEM = `uniform float front, t; float fach(float y, float g){ return g*.30*smoothstep(0.,2.6,y-front)*smoothstep(${(H + 3).toFixed(2)},${(H - .5).toFixed(2)},y)*.9; }`;
    this.u = {
      front: { value: 0 },
      t: { value: 0 },
      mix2: { value: 0 },
      wahl: { value: 0 },
      hell: { value: 1 },
      nom: { value: new THREE.Vector2(nom[0], nom[1]) }
    };
    /* Werkstatt dahinter: weitere Webstühle in der Unschärfe, warmes Licht auf Höhe der Webkante, kühles Oberlicht */
    this.u.rausch = { value: rauschbild() };
    const wand = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShaderMaterial({
      uniforms: this.u,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec2 p; void main(){ vec4 w=modelMatrix*vec4(position,1.); p=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec2 p; uniform float front,t; uniform highp sampler2D rausch; ${RAUSCHEN}
      float reihe(float x, float s, float b){ float i=floor(x/s), f=abs(fract(x/s)-.5)*s; return smoothstep(b,.0,abs(f-(h2(vec2(i,s))-.5)*s*.3))*(.35+.65*h2(vec2(i,s+3.))); }
      void main(){ float y=p.y-front, n=n2(p*.16+vec2(t*.02,-t*.012))*.6+n2(p*.41+5.)*.4; vec3 warm=vec3(1.,.46,.17)*exp(-y*y*.030)*exp(-p.x*p.x*.0035), kalt=vec3(.22,.36,.80)*exp(-pow((y-8.5)*.15,2.)); float f=reihe(p.x+sin(p.y*.11)*.3,1.35,.42)*.75+reihe(p.x*1.02+7.,2.9,.95)*.6, q=reihe(p.y+3.,.8,.34)*smoothstep(1.,-3.,y)*reihe(p.x+2.,9.,3.6);
        vec3 c=vec3(.0040,.0052,.0088)+(warm*.052+kalt*.022)*(.35+.9*n)+(warm*.120+kalt*.050)*f*(.4+.6*n)+warm*q*.10; gl_FragColor=vec4(c,1.); }`
    }));
    wand.position.set(0, H / 2, -7.5);
    wand.renderOrder = -50;
    wand.frustumCulled = false;
    S.add(wand);
    /* Fasern in der Luft, sie leuchten im Licht der Webkante auf */
    {
      const N = mobile ? 90 : 300,
        r = rng(17),
        A = new Float32Array(N * 4).map(() => r()),
        G = new THREE.BufferGeometry();
      G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      G.setAttribute('f', new THREE.BufferAttribute(A, 4));
      this.uF = { t: this.u.t, front: this.u.front, px: { value: 900 } };
      const m = new THREE.Points(G, new THREE.ShaderMaterial({
        uniforms: this.uF,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 f; uniform float t,front,px; varying float a,w; void main(){ vec3 s=vec3(${(ges + 7).toFixed(1)},13.,8.); vec3 p=(fract(f.xyz+vec3(sin(t*.11+f.w*30.)*.03+t*.006,t*(.010+.012*f.w),cos(t*.09+f.x*30.)*.04))-.5)*s; p.y+=front+1.; p.z+=1.2; vec4 m=modelViewMatrix*vec4(p,1.); float d=-m.z, y=p.y-front; a=(exp(-y*y*.10)+.16)*(.3+.7*f.w)*smoothstep(.3,1.6,d)*(.6+.4*sin(t*(.7+f.y)+f.z*50.))*smoothstep(6.5,4.5,abs(y-1.)); w=f.w*6.28+t*(.2+f.x*.5); gl_PointSize=clamp(px*(.010+.034*f.w*f.w*f.w)/d,1.5,30.); gl_Position=projectionMatrix*m; }`,
        fragmentShader: 'varying float a,w; void main(){ vec2 p=gl_PointCoord*2.-1.; p=vec2(p.x*cos(w)-p.y*sin(w),p.x*sin(w)+p.y*cos(w)); float k=exp(-(p.x*p.x*3.+pow(p.y+p.x*p.x*.5,2.)*26.)); gl_FragColor=vec4(vec3(1.,.70,.42)*k*a*.62*smoothstep(1.,.7,length(p)),1.); }'
      }));
      m.frustumCulled = false;
      m.renderOrder = 7;
      S.add(m);
    }
    /* Kettfäden */
    const kp = [], ks = [], ki = [];
    for (let i = 0; i < n; i++) for (let k = 0; k <= 70; k++) {
      const y = -.12 + (H + 2.6) * k / 70, o = kp.length / 3;
      for (const e of [-1, 1]) {
        kp.push(x[i], y, 0);
        ks.push(e, i, i % 2 ? 1 : -1);
      }
      if (k) ki.push(o - 2, o - 1, o, o, o - 1, o + 1);
    }
    const kg = new THREE.BufferGeometry();
    kg.setAttribute('position', new THREE.Float32BufferAttribute(kp, 3));
    kg.setAttribute('s', new THREE.Float32BufferAttribute(ks, 3));
    kg.setIndex(ki);
    const kette = new THREE.Mesh(kg, new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec3 s; varying vec3 v; varying float y,d; ${GEM} void main(){ v=s; y=position.y; vec3 p=position; p.z+=fach(y,s.z); vec4 m=modelViewMatrix*vec4(p,1.); d=-m.z; m.x+=s.x*.021*max(1.,d*.08); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec3 v; varying float y,d; uniform float front,t,wahl; uniform vec2 nom; void main(){ float q=v.x; float rund=sqrt(max(0.,1.-q*q)); float dr=.62+.38*pow(.5+.5*sin(y*62.+q*3.4+v.y*2.),.7)+.10*sin(y*173.-q*6.); rund*=.72+.55*smoothstep(-.9,.5,-q); float fertig=smoothstep(front+.25,front-.4,y); vec3 c=mix(vec3(.10,.125,.17),vec3(.40,.42,.46),fertig)*rund*dr; float z=mix(step(abs(v.y-nom.x),.5),step(abs(v.y-nom.y),.5),wahl); c+=vec3(1.4,.62,.22)*z*rund*(.18+.75*fertig*smoothstep(${(H * .35).toFixed(1)},${H.toFixed(1)},front)); c+=vec3(1.,.72,.42)*exp(-pow((y-front)*3.4,2.))*.55*rund; gl_FragColor=vec4(c,smoothstep(1.,.86,abs(q))*smoothstep(${(H + 2.4).toFixed(2)},${(H + .6).toFixed(2)},y)); }`
    }));
    kette.frustumCulled = false;
    S.add(kette);
    /* Schussfäden: von dem Wort, das schaut, zu dem, das beachtet wird */
    const sp = [], sa = [], sb = [], si = [];
    d.faden.forEach((b64, var_) => {
      const f = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), z = new Array(SCH).fill(0);
      for (let i = 0; i < f.length; i += 4) {
        const [l, von, zu, g] = [f[i], f[i + 1], f[i + 2], f[i + 3] / 255];
        if (von >= n || zu >= n) continue;
        const nr = z[l]++,
          y = (l + .18 + (nr % 9) * .085) * DY,
          h = Math.min(2.6, .16 + Math.abs(x[von] - x[zu]) * .24) * (nr % 2 ? -1 : 1),
          wichtig = (zu === nom[0] || zu === nom[1] || zu === adj) && von > nom[1] ? 1 : 0;
        for (let k = 0; k <= SEG; k++) {
          const s = k / SEG, o = sp.length / 3;
          for (const e of [-1, 1]) {
            sp.push(lerp(x[von], x[zu], s), y - Math.sin(s * Math.PI) * .05, Math.sin(s * Math.PI) * h);
            sa.push(s, l, g, e);
            sb.push(var_, wichtig, zu === nom[0] ? 0 : zu === nom[1] ? 1 : 2);
          }
          if (k) si.push(o - 2, o - 1, o, o, o - 1, o + 1);
        }
      }
    });
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute('a', new THREE.Float32BufferAttribute(sa, 4));
    sg.setAttribute('b', new THREE.Float32BufferAttribute(sb, 3));
    sg.setIndex(si);
    const schuss = new THREE.Mesh(sg, new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 a; attribute vec3 b; varying vec4 v; varying vec3 w; varying float d; uniform float front; void main(){ v=a; w=b; vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; m.y+=a.w*(.010+.016*a.z*a.z)*max(1.,d*.09); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec4 v; varying vec3 w; varying float d; uniform float front,mix2,wahl,t,hell; void main(){ float an=1.-abs(w.x-mix2); if(an<.01) discard; float l=front/${DY.toFixed(2)}-v.y; float zug=clamp(l/1.6,0.,1.); if(v.x>zug) discard; float frisch=exp(-max(0.,l-.6)*.55); float quer=1.-v.w*v.w; float g=v.z*v.z; vec3 kalt=vec3(.26,.42,.78), warm=vec3(1.35,.62,.22); vec3 c=mix(kalt,warm,w.y*.85+(1.-w.y)*frisch*.65); float kopf=exp(-pow((v.x-zug)*9.,2.))*step(zug,.999)*2.2; float puls=.85+.15*sin(t*2.2-v.x*6.+v.y); gl_FragColor=vec4(c*quer*(g*(.20+.95*frisch+.42*w.y)*puls+kopf*g)*an*hell,1.); }`
    }));
    schuss.frustumCulled = false;
    schuss.renderOrder = 2;
    S.add(schuss);
    /* Webblatt an der Webkante */
    this.blatt = new THREE.Mesh(new THREE.PlaneGeometry(ges + .8, .5), new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 1 }, t: this.u.t },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; uniform float a,t; void main(){ float y=(v.y-.5)*2.; float s=.5+.5*sin(t*1.9); float w=exp(-pow((v.x-s)*9.,2.)); float r=smoothstep(0.,.08,v.x)*smoothstep(1.,.92,v.x); gl_FragColor=vec4(vec3(1.,.70,.40)*(exp(-y*y*220.)*(.35+2.2*w)+exp(-y*y*12.)*.10*(.4+w*1.6))*r*a,1.); }'
    }));
    this.blatt.renderOrder = 4;
    S.add(this.blatt);
    /* Vermutungen je Schicht */
    this.tipp = [0, 1].map((k) => d.linse[k].map(([w, q], i) => {
      const letzte = i > SCH - 8,
        voll = letzte ? d.nom.find((y) => y.toLowerCase().startsWith(w.toLowerCase())) : null;
      const z = /^[_…␣.]+$/.test(w) ? '…' : voll || w,
        m = wort(z, { h: .46, fett: 680, leise: z === '…' ? '' : (q < 1 ? '<1' : zahl(q)) + ' %' });
      m.center.set(quer ? 1.05 : -.04, .5);
      m.renderOrder = 9;
      S.add(m);
      m.userData.wort = z;
      m.userData.q = q;
      return m;
    }));
    const e = this.el;
    this.f = { schicht: e.querySelector('[data-schicht]'), tipp: e.querySelector('[data-tipp]'), satz: e.querySelector('[data-kippsatz]') };
    this.kn = [...e.querySelectorAll('[data-kipp]')];
    this.kn.forEach((b, i) => {
      b.textContent = d.adj[i];
      b.addEventListener('click', () => {
        if (this.wahl === i) return;
        this.setze(i);
        this.neu = 0;
        this.stage.ton?.ping?.(i ? 700 : 520, .8, .07);
      });
    });
    this.setze(0);
    this.neu = 9;
    this.fr = 0;
    this.au = new THREE.Vector3();
    this.bl = new THREE.Vector3();
  }
  resize(w, h, s) {
    super.resize(w, h, s);
    if (this.uF) this.uF.px.value = h * (this.stage.scale || 1);
  }
  setze(i) {
    this.wahl = i;
    const d = this.d, p = d.p[i], g = p[0] > p[1] ? 0 : 1;
    this.kn.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    const f = this.f.satz;
    f.textContent = '';
    const s = d.satz[i], b = document.createElement('b');
    b.textContent = `${d.nom[g]} (${zahl(Math.round(p[g] * 100))} %)`;
    f.append(s.join(' ').replace(/ ([,.])/g, '$1') + ' ', b, '. ', ue('Das andere Wort kommt nur noch auf {0} %.', zahl(Math.round(p[1 - g] * 100))));
    this.u.wahl.value = g;
  }
  update({ p, dt, t, pointer }) {
    const u = this.u,
      C = this.camera,
      br = this.breit,
      H = this.H,
      f = (a, b) => smooth(a, b, p),
      k = (v) => (reduce ? 1 : 1 - Math.exp(-v * dt));
    u.t.value = reduce ? 2 : t;
    this.neu += dt / (reduce ? .01 : 3.4);
    let l = lerp(0, 6, f(.02, .28)) + 30 * clamp((p - .29) / .33);
    if (this.neu < 1 && p > .62) l = SCH * smooth(0, 1, this.neu);
    if (p < .62) this.neu = 9;
    if (p < .60 && this.wahl && p > .05) this.setze(0);
    this.fr += (l - this.fr) * k(9);
    const fr = this.fr * DY;
    u.front.value = fr;
    u.mix2.value = damp(u.mix2.value, this.wahl, 8, reduce ? 1 : dt);
    this.blatt.position.set(0, fr, .05);
    this.blatt.material.uniforms.a.value = smooth(0, .4, fr) * (1 - smooth(H - .4, H, fr) * .7);
    const i = clamp(Math.ceil(this.fr) - 1, 0, SCH - 1), vz = this.tipp[this.wahl], x1 = this.x[this.n - 1];
    this.tipp.forEach((r, v) => r.forEach((m, j) => {
      const an = v === this.wahl && j === i && this.fr > .4 ? 1 : 0;
      m.visible = !!an;
      if (an) {
        m.material.opacity = f(.26, .33);
        m.position.set(this.quer ? this.B / 2 : x1 + .16, fr + .34, .1);
        const g = i > SCH - 3 ? 1.35 : 1;
        m.scale.set(m.userData.b * g, .46 * g, 1);
      }
    }));
    if (this.li !== i || this.lw !== this.wahl) {
      this.li = i;
      this.lw = this.wahl;
      this.f.schicht.textContent = i + 1;
      const wo = vz[i].userData.wort;
      this.f.tipp.textContent = wo === '…' ? '…' : `${wo} (${vz[i].userData.q < 1 ? '<1' : zahl(vz[i].userData.q)} %)`;
    }
    this.w.forEach((r, v) => r.forEach((m, j) => {
      const gleich = j !== this.adj && this.d.satz[0][j] === this.d.satz[1][j];
      m.material.opacity = gleich ? (v ? 0 : 1) : v ? u.mix2.value : 1 - u.mix2.value;
      m.visible = m.material.opacity > .01;
      const z = j === this.nom[u.wahl.value] && this.fr > SCH * .8;
      m.material.color.setRGB(z ? 1.5 : .92, z ? .95 : .96, z ? .62 : 1);
    }));
    /* Kamera: unten am Satz, dann mit der Webkante in die Höhe, zuletzt das ganze Tuch */
    const hoch = f(.27, .36),
      ganz = f(.60, .74),
      sch = reduce ? 0 : Math.sin(t * .13) * .35,
      B = this.B,
      tan = Math.tan(C.fov * Math.PI / 360),
      as = C.aspect,
      d0 = br ? Math.max(8.2, B / 2 / (tan * as) * 1.0) : B / 2 / (tan * as) * 1.10,
      dg = br ? Math.max((H + 3.4) / 2 / tan, (B + 1.6) / 2 / (tan * as) / .60) : Math.max((H + 6) / 2 / tan, B / 2 / (tan * as) * 1.12);
    const tief = br ? .95 : 0,
      lies = br ? lerp(-B * .22, B * .20, f(.02, .24)) : 0,
      rx = br ? B * .5 - 1.7 : 0,
      A = new THREE.Vector3(lerp(lies - 1.6, rx + 1.4, hoch) + sch, lerp(lerp(-1.1, .2, f(0, .25)) - tief, fr - 2.4, hoch), d0 * (br ? lerp(.80, 1.0, hoch) : 1)),
      Z = new THREE.Vector3(lerp(lies, rx, hoch), lerp(lerp(.15, .55, f(0, .25)) - tief, fr - .35, hoch), 0);
    A.lerp(new THREE.Vector3(2.6 + sch + (br ? .5 : 0), H * .5 - .4, dg), ganz);
    Z.lerp(new THREE.Vector3(br ? .5 : 0, H * .5 + (br ? .15 : -1), 0), ganz);
    A.x += pointer.x * .8;
    A.y += pointer.y * .4;
    const q = this.erst ? k(5) : 1;
    this.erst = true;
    this.au.lerp(A, q);
    this.bl.lerp(Z, q);
    C.position.copy(this.au);
    C.lookAt(this.bl);
    C.updateMatrixWorld();
    const m = vz[i];
    if (m.visible) {
      const v = this.pv ||= new THREE.Vector3();
      v.copy(m.position);
      v.x += m.scale.x * (1 - m.center.x);
      const z = v.clone().project(C).x, rand = 1 - 2 * 26 / this.stage.w;
      if (z > rand) m.position.x -= (z - rand) * tan * as * C.position.distanceTo(v);
    } // das Wort am Rand bleibt lesbar
  }
}
