/* Film «Ich», Bild 2: Ein Gebirge aus Sätzen. Gelände rund ums Matterhorn aus amtlichen Höhendaten, Lichtspuren per Gradientenabstieg,
   Wegweiser mit Ortsnamen, die ein kleines Netz im Hintergrund gerade lernt. Einheit: Kilometer. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { L, t as ue, zahl } from '../core/sprache.js';
import { hoehen } from '../core/gelaende.js';
import { rauschbild, RAUSCHEN } from '../core/flug.js';
import { json, get, clamp, lerp, smooth, damp, mobile, reduce, rng, luft } from '../core/util.js';

const F = [-.8194, .5732], R = [-.5732, -.8194], M = [1.86, -1.94], BR = 11.6, TI = 12.4; // Blick von Zermatt zum Matterhorn
const zuW = (u, z) => [M[0] + u * R[0] - z * F[0], M[1] + u * R[1] - z * F[1]];
export class Gebirge extends Welt {
  async init() {
    this.film = true;
    this.zug = 0;
    this.look = { exposure: 1.12, bloom: .42, radius: .72, threshold: .8, vig: .55, ca: .002, grain: .05, sat: 1.05 };
    const S = this.scene, C = this.camera;
    C.fov = 36;
    C.near = .02;
    C.far = 40;
    this.shift = .10;
    this.shiftY = .12;
    const [d, orte, [hW, gW]] = await Promise.all([json(`ich-${L}.json`), get(`orte-${L}.txt`).then((r) => r.text()), hoehen()]);
    this.h = (u, z) => hW(...zuW(u, z));
    this.g = (u, z) => gW(...zuW(u, z));
    const h = this.h, r = rng(4);
    const rand = (u, z) => {
      const [x, y] = zuW(u, z);
      return smooth(8.15, 7.0, Math.max(Math.abs(x), Math.abs(y))) * smooth(BR / 2, BR / 2 - .9, Math.abs(u));
    };
    /* Dunkles Gelände, das die hinteren Zeilen verdeckt */
    const nx = mobile ? 200 : 330,
      nz = mobile ? 210 : 350,
      gp = new Float32Array(nx * nz * 3),
      gn = new Float32Array(nx * nz),
      gi = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let k = 0;
    const mond = new THREE.Vector3(.62, .50, .25).normalize(),
      licht = (u, z) => {
        const e = .035, a = h(u - e, z) - h(u + e, z), b = h(u, z - e) - h(u, z + e), l = Math.hypot(a, 2 * e, b);
        return Math.max(0, (a * mond.x + 2 * e * mond.y + b * mond.z) / l);
      };
    for (let j = 0; j < nz; j++) {
      await luft();
      for (let i = 0; i < nx; i++) {
        const u = (i / (nx - 1) - .5) * BR, z = (j / (nz - 1) - .5) * TI, o = j * nx + i;
        gp[o * 3] = u;
        gp[o * 3 + 1] = h(u, z) - .006;
        gp[o * 3 + 2] = z;
        gn[o] = licht(u, z) * rand(u, z);
        if (i < nx - 1 && j < nz - 1) {
          gi[k++] = o;
          gi[k++] = o + nx;
          gi[k++] = o + 1;
          gi[k++] = o + 1;
          gi[k++] = o + nx;
          gi[k++] = o + nx + 1;
        }
      }
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    gg.setAttribute('l', new THREE.BufferAttribute(gn, 1));
    gg.setIndex(new THREE.BufferAttribute(gi, 1));
    this.u = {
      t: { value: 0 },
      tex: { value: null },
      neig: { value: new THREE.Vector2(1, 0) },
      lese: { value: 0 },
      kugel: { value: new THREE.Vector4(0, 0, 0, 0) },
      dunkel: { value: 1 },
      rausch: { value: rauschbild() },
      dunst: { value: 1 },
      pol: { value: new THREE.Vector3(1, 0, 0) },
      ze: { value: new THREE.Vector3(0, 0, -1) }
    };
    const nebel = `uniform highp sampler2D rausch; uniform float dunst; ${RAUSCHEN} float neb(float d){ return exp(-max(0.,d-1.5)*.075); }
      /* Talnebel im Mondlicht: füllt die Senken, franst an den Hängen aus und zieht langsam talwärts */
      float senke(vec3 p, float t, float d){ vec2 q=p.xz*.62+vec2(t*.010,t*.017); float n=n2(q)*.55+n2(q*2.3+4.+t*.012)*.28+n2(q*5.3-t*.02)*.17; float o=2.02+(n-.5)*1.05; return smoothstep(o+.16,o-.34,p.y)*smoothstep(1.1,3.6,d)*dunst; }
      vec3 dunstfarbe(vec3 p, float t){ return mix(vec3(.030,.046,.082),vec3(.120,.165,.250),n2(p.xz*1.7+vec2(t*.02,0.))*n2(p.xz*.8+3.)*1.6); }`;
    S.add(new THREE.Mesh(gg, new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'attribute float l; varying float a,d; varying vec3 p; void main(){ a=l; p=position; vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying float a,d; varying vec3 p; uniform vec4 kugel; uniform float dunkel, t; ${nebel} void main(){ vec3 c=vec3(.0022,.0036,.0068)+vec3(.014,.023,.043)*a*a; c=mix(c,vec3(.020,.032,.058)*a,smoothstep(2.7,3.7,p.y)*smoothstep(.35,.75,a)); float q=length(p-kugel.xyz); c+=vec3(1.,.55,.16)*kugel.w*.10/(1.+q*q*70.); c=mix(vec3(.007,.0125,.0250),c,neb(d)); float s=senke(p,t,d); c=mix(c,dunstfarbe(p,t)*(1.+vec3(3.,1.5,.4)*kugel.w*.5/(1.+q*q*9.)),s*.80); gl_FragColor=vec4(c*dunkel,1.); }`
    })));
    /* Satzzeilen als Streifen, von hinten nach vorn */
    const Z = 24, AW = mobile ? 2048 : 4096, AH = AW / 2, cv = document.createElement('canvas');
    cv.width = AW;
    cv.height = AH;
    const c = cv.getContext('2d'), ho = AH / Z;
    try {
      await document.fonts.load('500 40px "Mona Sans"', L === 'el' ? 'Ωλά' : 'Aä');
    } catch { }
    c.fillStyle = '#fff';
    c.textBaseline = 'alphabetic';
    c.font = `540 ${ho * .70}px "Mona Sans",sans-serif`;
    const sa = [...d.saetze];
    let q = 0;
    for (let z = 0; z < Z; z++) {
      const w = [];
      let b = 0;
      for (; ;) {
        const s = sa[q++ % sa.length], m = c.measureText(s).width + ho * .9;
        if (b + m > AW * .99 && w.length) {
          q--;
          break;
        }
        w.push([s, m]);
        b += m;
        if (w.length > 12) break;
      }
      const zu = (AW - b) / w.length;
      let x = zu / 2;
      for (const [s, m] of w) {
        c.fillText(s, x, z * ho + ho * .74);
        x += m + zu;
      }
    }
    const T = this.u.tex.value = new THREE.CanvasTexture(cv);
    T.wrapS = THREE.RepeatWrapping;
    T.anisotropy = 8;
    T.colorSpace = THREE.NoColorSpace;
    T.minFilter = THREE.LinearMipmapLinearFilter;
    const zl = this.zl = mobile ? 118 : 190,
      zx = mobile ? 210 : 360,
      abst = TI / zl,
      th = abst * .86,
      bk = th * AW / ho,
      vp = [],
      vu = [],
      vi = [],
      vl = [];
    for (let j = 0; j < zl; j++) {
      if (!(j & 7)) await luft();
      const z = -TI / 2 + (j + .5) * abst, zeile = Math.floor(r() * Z), aus = r();
      let len = 0, ph = 0;
      for (let i = 0; i < zx; i++) {
        const u = (i / (zx - 1) - .5) * BR, y = h(u, z);
        if (i) len += Math.min(.09, Math.hypot(BR / (zx - 1), (y - ph) * .5));
        ph = y;
        const li = licht(u, z), a = rand(u, z), o = vp.length / 3;
        for (let e = 0; e < 2; e++) {
          vp.push(u, y, z);
          vu.push(len / bk + aus, zeile, e);
          vl.push(li, a, j / zl + aus * .0);
        }
        if (i) vi.push(o - 2, o, o - 1, o - 1, o, o + 1);
      }
    }
    const zg = new THREE.BufferGeometry();
    zg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
    zg.setAttribute('b', new THREE.Float32BufferAttribute(vu, 3));
    zg.setAttribute('l', new THREE.Float32BufferAttribute(vl, 3));
    zg.setIndex(vi);
    const zm = new THREE.Mesh(zg, new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec3 b,l; uniform vec2 neig; varying vec3 v,k,p; varying float d; void main(){ v=b; k=l; vec3 q=position; q.y+=b.z*${th.toFixed(4)}*neig.x; q.z-=b.z*${th.toFixed(4)}*neig.y; p=q; vec4 m=modelViewMatrix*vec4(q,1.); d=-m.z; m.z+=.004*d; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec3 v,k,p; varying float d; uniform sampler2D tex; uniform float t,lese,dunkel; uniform vec4 kugel; ${nebel} float h1(float x){ return fract(sin(x*91.7)*4731.3); } void main(){ float zl=${Z.toFixed(1)}; vec2 u=vec2(v.x,1.-(v.y+1.-clamp(v.z,.012,.988))/zl); float a=texture2D(tex,u).r; if(a<.01) discard; float id=floor(k.z*${zl}.+.5);
        float n=pow(k.x,1.35), hoch=smoothstep(2.4,4.2,p.y); vec3 c=mix(vec3(.030,.052,.098),vec3(.62,.80,1.06),n)*(.62+.85*hoch);
        /* gelesen wird Zeile für Zeile: ein warmer Schein wandert durch die Sätze */
        float w=fract(v.x*1.0-t*(.030+.05*h1(id))+h1(id+7.)), an=step(.62,h1(id+3.)); float s=smoothstep(.0,.02,w)*smoothstep(.26,.05,w)*an*lese; c+=vec3(1.50,.80,.30)*s*(.35+n*.8);
        float q=length(p-kugel.xyz); c+=vec3(1.5,.85,.30)*kugel.w*.55/(1.+q*q*46.); float nah=smoothstep(.10,.34,d); float du=senke(p,t,d); gl_FragColor=vec4(mix(c*neb(d),dunstfarbe(p,t),du*.55)*dunkel,a*k.y*nah*(1.-du*.66)); }`
    }));
    zm.frustumCulled = false;
    zm.renderOrder = 2;
    S.add(zm);
    /* Himmel: Milchstrasse mit Dunkelwolken und Sternfeldern, Nachthimmelsleuchten am Horizont, Mondschein hinter dem Berg, ab und zu eine Sternschnuppe */
    const hi = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.ShaderMaterial({
      uniforms: this.u,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 m=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=m.xyww; }',
      fragmentShader: `varying vec3 d; uniform float t; uniform vec3 pol, ze; uniform highp sampler2D rausch; ${RAUSCHEN} float hs(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float w3(vec3 p){ return n3(p)*.50+n3(p*2.1+3.)*.26+n3(p*4.4+7.)*.14+n3(p*9.1+1.)*.10; }
      void main(){ vec3 e=normalize(d); vec3 c=mix(vec3(.0105,.0190,.0370),vec3(.0016,.0028,.0078),smoothstep(-.02,.55,e.y)); c+=vec3(.012,.0165,.0125)*exp(-pow((e.y-.16)*6.,2.)); float m=max(0.,dot(e,normalize(vec3(.50,.16,-1.)))); c+=vec3(.020,.032,.055)*pow(m,7.)+vec3(.03,.045,.07)*pow(m,60.);
        /* Band der Milchstrasse, schräg über den Berg gelegt */
        float b=dot(e,pol), l=max(0.,dot(e,ze)), wo=w3(e*7.+2.), br=mix(.10,.20,pow(l,6.)), band=exp(-pow(abs(b)/br,1.5)*(1.9-1.2*wo)); vec3 el=e+(vec3(n3(e*9.),n3(e*9.+5.),n3(e*9.+9.))-.5)*.10; float staub=smoothstep(.46,.62,w3(el*15.+11.)+.17*exp(-pow((b+.015)/.038,2.))-.06), fein=w3(el*38.);
        vec3 mw=mix(vec3(.26,.38,.86),vec3(1.10,.72,.52),smoothstep(.25,.95,band)*pow(l,3.))*(band*band*.75+band*.25)*(.25+1.1*wo*wo+1.5*fein*fein); mw*=1.-.80*staub*smoothstep(.10,.6,band); mw+=vec3(1.,.20,.42)*band*pow(max(0.,w3(e*19.+31.)-.56),2.)*9.; c+=mw*.135*smoothstep(-.14,.02,e.y);
        for(int k=0;k<3;k++){ float s=k==0?105.:k==1?190.:330.; vec3 q=e*s,i=floor(q),f=fract(q)-.5; float h=hs(i+float(k)*31.), dicht=(k==0?.012:k==1?.018:.034)*(1.+band*(k==2?9.:3.)*(1.-staub*.85)); if(h>1.-dicht){ vec3 r=vec3(hs(i+1.3),hs(i+2.7),hs(i+5.1))-.5; float g=pow(fract(h*9371.),k==2?2.:5.); c+=mix(vec3(.66,.80,1.),vec3(1.,.80,.58),step(.72,fract(h*517.)))*(g*(k==0?7.5:4.)+.22)*smoothstep(k==0?.15:.13,.0,length(f-r*.5))*(.78+.22*sin(t*(1.+fract(h*77.)*4.)+h*600.))*smoothstep(-.12,.03,e.y); } }
        float T=t*.11, n=floor(T), f=fract(T)*9.; if(f<1.){ vec3 a=normalize(vec3(h2(vec2(n,1.))*1.3-.5,.42+.3*h2(vec2(n,2.)),-1.)), r=normalize(vec3(.7*(h2(vec2(n,3.))-.35),-.42,.05)); vec3 q=e-a-r*f*.45; float lg=dot(q,-r), ab=length(q+r*lg); c+=vec3(.9,.95,1.)*1.5*smoothstep(.0026,.0,ab)*smoothstep(-.002,.003,lg)*exp(-max(lg,0.)*13.)*sin(f*3.1416); }
        gl_FragColor=vec4(c,1.); }`
    }));
    hi.renderOrder = -10;
    S.add(hi);
    /* Gradientenabstieg mit etwas Schwung, genau wie beim Lernen */
    const ab = (u, z, n, mo = .94, st = .0022) => {
      const o = [];
      let vx = 0, vz = 0;
      for (let i = 0; i < n; i++) {
        o.push(u, z);
        const e = .016,
          a = (this.g(u + e, z) - this.g(u - e, z)) / (2 * e),
          b = (this.g(u, z + e) - this.g(u, z - e)) / (2 * e);
        vx = vx * mo - a * st;
        vz = vz * mo - b * st;
        const s = Math.hypot(vx, vz);
        if (s > .03) {
          vx *= .03 / s;
          vz *= .03 / s;
        }
        u += vx;
        z += vz;
        if (mo > .95 && z > 3.5) break;
      }
      return o;
    };
    const gip = [-(-1.646 - M[0]) * .5732 - (.518 - M[1]) * .8194, (-1.646 - M[0]) * .8194 - (.518 - M[1]) * .5732];
    this.gip = gip;
 /* Die Milchstrasse steigt vom Gipfel nach links oben, einmal für den Blick aus dem Tal, einmal für das Schlussbild */ this.band = [[.76, h(.75, 3.9) + .3, 4.1], ENDE[0]].map(([x, y, z]) => {
      const a = new THREE.Vector3(gip[0] - x, h(...gip) - y, gip[1] - z).normalize(),
        b = a.clone().add(new THREE.Vector3(-.42, .62, 0)).normalize();
      return [new THREE.Vector3().crossVectors(a, b).normalize(), a.lerp(b, .22).normalize()];
    });
    const spuren = [];
    let haupt = null, best = -9;
    for (let i = 0; i < 9; i++) {
      const w = -.2 - i * .22, o = ab(gip[0] + Math.cos(w) * .20, gip[1] + Math.sin(w) * .20, 2600, .985, .0008);
      await luft();
      if (o[o.length - 1] > best) {
        best = o[o.length - 1];
        haupt = o;
      }
      if (i % 2) spuren.push(ab(o[0], o[1], 900));
    }
    for (let i = 0; i < (mobile ? 34 : 64); i++) {
      const u = (r() - .5) * 9.4, z = (r() - .5) * 10;
      if (rand(u, z) < .8) continue;
      if (!(i & 3)) await luft();
      spuren.push(ab(u, z, 760));
    }
    const sp = [],
      sn = [],
      ss = [],
      si = [],
      linie = (o, id, art, hoch, w) => {
        const n = o.length / 2, L2 = [0];
        for (let i = 1; i < n; i++) L2.push(L2[i - 1] + Math.hypot(o[i * 2] - o[i * 2 - 2], o[i * 2 + 1] - o[i * 2 - 1]));
        const ges = L2[n - 1];
        if (ges < .8) return;
        const st = 4;
        for (let i = 0; i < n; i += st) {
          const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
          const dx = o[b * 2] - o[a * 2],
            dz = o[b * 2 + 1] - o[a * 2 + 1],
            l = Math.hypot(dx, dz) || 1,
            y = Math.max(h(o[i * 2], o[i * 2 + 1]), this.g(o[i * 2], o[i * 2 + 1])) + hoch,
            q = sp.length / 3;
          for (const e of [-1, 1]) {
            sp.push(o[i * 2], y, o[i * 2 + 1]);
            sn.push(-dz / l * e * w, dx / l * e * w, e);
            ss.push(L2[i], ges, id, art);
          }
          if (i) si.push(q - 2, q, q - 1, q - 1, q, q + 1);
        }
      };
    spuren.forEach((o) => linie(o, r(), 0, .028, .013));
    linie(haupt, 0, 1, .032, .018);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    lg.setAttribute('n', new THREE.Float32BufferAttribute(sn, 3));
    lg.setAttribute('s', new THREE.Float32BufferAttribute(ss, 4));
    lg.setIndex(si);
    this.uL = { t: { value: 0 }, an: { value: 0 }, kopf: { value: 0 }, haupt: { value: 0 }, fuell: { value: 0 } };
    const lm = new THREE.Mesh(lg, new THREE.ShaderMaterial({
      uniforms: this.uL,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 n; attribute vec4 s; varying vec4 v; varying float e,d; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; float w=max(1.,d*.22); vec3 q=position+vec3(n.x,0.,n.y)*w; v=s; e=n.z; m=modelViewMatrix*vec4(q,1.); m.z+=.012*d; gl_Position=projectionMatrix*m; }',
      fragmentShader: `varying vec4 v; varying float e,d; uniform float t,an,kopf,haupt,fuell; void main(){ float quer=exp(-e*e*3.5); vec3 c=vec3(0.); if(v.w<.5){ float lauf=fract(t*(.050+.03*fract(v.z*7.3))+v.z)*(v.y+2.2), z=lauf-v.x; float g=z>0.?exp(-z*1.5):exp(z*60.); float ein=smoothstep(0.,.3,v.x+.02)*smoothstep(0.,.5,v.y-v.x); c=vec3(1.9,.98,.30)*(g*1.25+.055)*ein*an*(1.-haupt*.72)*step(v.x,fuell*(v.y+1.)); } else { float z=kopf-v.x; float g=z>0.?(.30+1.3*exp(-z*2.4)):0.; c=vec3(2.2,1.10,.32)*g*haupt; } gl_FragColor=vec4(c*quer*exp(-max(0.,d-2.)*.05),1.); }`
    }));
    lm.renderOrder = 3;
    lm.frustumCulled = false;
    S.add(lm);
    /* Hauptspur als Kurve, Kugel und Wegweiser */
    const n = haupt.length / 2;
    this.hp = haupt;
    this.hs = [0];
    for (let i = 1; i < n; i++) this.hs.push(this.hs[i - 1] + Math.hypot(haupt[i * 2] - haupt[i * 2 - 2], haupt[i * 2 + 1] - haupt[i * 2 - 1]));
    this.hl = this.hs[n - 1];
    this.bei = (s) => {
      let a = 0, b = n - 1;
      while (b - a > 1) {
        const m = (a + b) >> 1;
        this.hs[m] > s ? (b = m) : (a = m);
      }
      const f = clamp((s - this.hs[a]) / (this.hs[b] - this.hs[a] || 1));
      return [lerp(haupt[a * 2], haupt[b * 2], f), lerp(haupt[a * 2 + 1], haupt[b * 2 + 1], f)];
    };
    this.kugel = new THREE.Sprite(new THREE.SpriteMaterial({
      map: (() => {
        const k = document.createElement('canvas');
        k.width = k.height = 64;
        const x = k.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, '#fff');
        g.addColorStop(.22, 'rgba(255,214,140,.95)');
        g.addColorStop(.42, 'rgba(255,150,50,.28)');
        g.addColorStop(1, 'rgba(255,120,20,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(k);
      })(),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      color: new THREE.Color(4, 3, 2)
    }));
    this.kugel.renderOrder = 6;
    S.add(this.kugel);
    this.schilder(orte);
    this.zeilen = ['[data-nschritt]', '[data-nfehler]', '[data-nname]', '[data-nzahl]'].map((s) => this.el.querySelector(s));
    const W = this.W = new Worker(new URL('../core/namen-worker.js', import.meta.url), { type: 'module' });
    W.onmessage = ({ data: e }) => {
      const [a, b, c, z] = this.zeilen;
      if (e.zahlen && z) z.textContent = zahl(e.zahlen);
      if (a) a.textContent = zahl(e.t);
      if (b) b.textContent = zahl(e.fehler, 2);
      if (c) c.textContent = e.name;
      if (e.halt >= 0) this.male(e.halt, e.name, e.fehler, e.t);
    };
    W.onerror = (e) => console.warn('Namen lernen nicht', e.message);
    W.postMessage({ liste: orte.trim().split(/\s+/) });
    this.an = false;
    this.auge = new THREE.Vector3();
    this.blick = new THREE.Vector3();
  }
  /* Gelbe Wanderwegweiser. Die Tafeln teilen sich ein Bild, das Netz schreibt sie der Reihe nach voll */
  schilder() {
    const n = 8, cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 2048;
    this.sc = cv.getContext('2d');
    const T = this.sT = new THREE.CanvasTexture(cv);
    T.anisotropy = 8;
    T.colorSpace = THREE.SRGBColorSpace;
    this.sg = [];
    const wo = (this.breit ? [.07, .143, .467, .646, .772, .857, .922, .985] : [.12, .174, .397, .56, .66, .755, .82, .875]).map( /* so gesetzt, dass sich die Schilder im Schlussbild nicht verdecken */(x) => x * this.hl);
    const holz = new THREE.MeshBasicMaterial({ color: new THREE.Color(.040, .046, .056) }), P = [], U = [], I = [];
    const bx = .52, by = .13;
    for (const [x, y] of [[0, by / 2], [0, -by / 2], [bx, by / 2], [bx, -by / 2], [bx + .075, 0]]) {
      P.push(x - .30, y, .012);
    }
    for (let i = 0; i < n; i++) {
      const G = new THREE.Group(), s = wo[i], [x, z] = this.bei(s), y = this.h(x, z);
      G.position.set(x, y, z);
      const pf = new THREE.Mesh(new THREE.CylinderGeometry(.0085, .0095, .40, 10), holz);
      pf.position.y = .19;
      G.add(pf);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      const v0 = 1 - i / n, v1 = 1 - (i + 1) / n, b = bx / (bx + .075);
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, v0, 0, v1, b, v0, b, v1, 1, (v0 + v1) / 2], 2));
      g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: T, transparent: true, side: THREE.DoubleSide }));
      m.position.y = .36;
      G.add(m);
      G.userData = { s, m, a: 0 };
      G.traverse((o) => {
        o.renderOrder = 5;
      });
      this.scene.add(G);
      this.sg.push(G);
      this.male(i, '', null, 0, true);
    }
  }
  male(i, name, fehler, schritt, leer) {
    if (this.sg[i]) this.sg[i].userData.da = !leer; // Wegweiser erscheinen erst, wenn das Netz so weit ist
    const c = this.sc, y = i * 256;
    c.save();
    c.beginPath();
    c.rect(0, y, 1024, 256);
    c.clip();
    c.fillStyle = leer ? '#6d5a10' : '#f2c200';
    c.fillRect(0, y, 1024, 256);
    c.strokeStyle = 'rgba(20,16,0,.85)';
    c.lineWidth = 0;
    if (!leer) {
      c.fillStyle = '#15130a';
      c.textBaseline = 'alphabetic';
      let g = 132;
      do {
        c.font = `680 ${g}px "Mona Sans",sans-serif`;
        g -= 6;
      } while (c.measureText(name).width > 800 && g > 60);
      c.fillText(name, 44, y + 134);
      c.font = '560 60px "Mona Sans",sans-serif';
      c.fillText(schritt ? ue('nach {0} Versuchen', zahl(schritt)) : ue('noch nichts gelernt'), 48, y + 216);
    }
    c.restore();
    this.sT.needsUpdate = true;
  }
  update({ p, dt, t, pointer, vis }) {
    const u = this.u, C = this.camera, br = this.breit, V = (a) => new THREE.Vector3(...a), ss = smooth;
    u.t.value = reduce ? 6 : t;
    {
      const [a, b] = this.band[p < .55 ? 0 : 1];
      u.pol.value.copy(a);
      u.ze.value.copy(b);
    }
    const an = vis > .02;
    if (an !== this.an) {
      this.an = an;
      clearTimeout(this.aus);
      this.W.postMessage({ an: true });
    }
    if (this.an) {
      clearTimeout(this.aus);
      this.aus = setTimeout(() => {
        this.an = false;
        this.W.postMessage({ an: false });
      }, 4000);
    }
    let zur;
    const fahrt = ss(.62, .86, p),
      kopf = lerp(.02, this.sg[7].userData.s + .25, clamp((p - .60) / .27)),
      [kx, kz] = this.bei(kopf),
      ky = this.h(kx, kz) + .06;
    zur = ss(.84, .985, p);
    this.kugel.position.set(kx, ky, kz);
    const H = ss(.585, .64, p);
    this.kugel.material.opacity = H;
    u.kugel.value.set(kx, ky + .03, kz, H);
    u.lese.value = 1 - ss(.30, .42, p) * .75;
    const l = this.uL;
    l.t.value = reduce ? 7.3 : t;
    l.an.value = ss(.27, .38, p);
    l.fuell.value = reduce ? 1 : ss(.27, .48, p);
    l.haupt.value = H;
    l.kopf.value = kopf;
    /* Kameraweg: im Zeilenmeer, über dem Tal, dann rückwärts vor der Kugel her talwärts */
    const h = this.h,
      A = [[0, V([.95, h(.95, 5.2) + .20, 5.2]), V([.55, h(.7, 3.6) + .35, 2.6])], [.11, V([.75, h(.75, 3.9) + .26, 3.9]), V([.35, h(.5, 1.6) + .55, .8])], [.27, V([.35, h(.35, 2.0) + .62, 2.0]), V([.55, 3.05, -2.4])], [.46, V([2.9, 5.4, 4.6]), V([.75, 2.45, -1.7])], [.60, V([3.6, 5.05, 2.2]), V([1.2, 2.9, -2.6])]];
    let a, b;
    if (p <= .60) {
      let i = 0;
      while (i < A.length - 2 && p > A[i + 1][0]) i++;
      const f = clamp((p - A[i][0]) / (A[i + 1][0] - A[i][0])),
        cr = (k) => {
          const w = (j) => A[clamp(j, 0, A.length - 1)][k], [x0, x1, x2, x3] = [w(i - 1), w(i), w(i + 1), w(i + 2)];
          return new THREE.Vector3().addScaledVector(x0, -.5 * f + f * f - .5 * f ** 3).addScaledVector(x1, 1 - 2.5 * f * f + 1.5 * f ** 3).addScaledVector(x2, .5 * f + 2 * f * f - 1.5 * f ** 3).addScaledVector(x3, -.5 * f * f + .5 * f ** 3);
        };
      a = cr(1);
      b = cr(2);
    }
    else {
      const e = Math.min(kopf + lerp(.7, 1.05, fahrt), this.hl),
        [x, z] = this.bei(e),
        f = ss(.60, .72, p),
        ab = lerp(1.9, 1.25, fahrt),
        zi = V([kx + lerp(1.2, .15, fahrt), ky + lerp(1.15, .42, fahrt), Math.max(kz + ab, z + .35)]);
      zi.y = Math.max(zi.y, h(zi.x, zi.z) + .34);
      a = A[4][1].clone().lerp(zi, f);
      b = A[4][2].clone().lerp(V([lerp(kx + .16, this.gip[0], .20), ky + lerp(.05, .30, fahrt), kz - .2]), f);
      const E = br ? ENDE : ENDE_HOCH;
      a.lerp(V(E[0]), zur);
      b.lerp(V(E[1]), zur);
      const auf = reduce ? 0 : 1 - vis;
      if (auf > 0) {
        a.y += auf * auf * 1.6;
        a.z += auf * .8;
        b.y += ss(0, 1, auf) * 16;
      }
      /* Abgang: hinauf in den Nachthimmel */
    }
    a.y = Math.max(a.y, h(a.x, a.z) + .16);
    const k = !this.erst || reduce ? 1 : 1 - Math.exp(-5 * dt);
    this.erst = true;
    this.auge.lerp(a, k);
    this.blick.lerp(b, k);
    const w = reduce ? 0 : 1, di = this.auge.distanceTo(this.blick);
    C.position.copy(this.auge);
    C.position.x += (pointer.x * .035 + Math.sin(t * .17) * .010 * w) * di;
    C.position.y += (pointer.y * .02 + Math.sin(t * .23) * .006 * w) * di;
    C.lookAt(this.blick);
    const ne = clamp(-(this.blick.y - this.auge.y) / di);
    u.neig.value.set(Math.max(.55, 1 - ne * .55), ne * .95);
    const kd = C.position.distanceTo(this.kugel.position);
    this.kugel.scale.setScalar(.10 + kd * .055);
    const weg = p > .5 ? ss(.72, .97, vis) : 1; /* Schilder dürfen weder Kopfzeile noch Text noch einander verdecken; das jüngste hat Vorrang */
    C.updateMatrixWorld();
    const tan = Math.tan(C.fov * Math.PI / 360), belegt = [], o = this.oV ||= new THREE.Vector3();
    for (let i = this.sg.length - 1; i >= 0; i--) {
      const G = this.sg[i],
        d = G.userData,
        e = C.position.distanceTo(G.position),
        s = (br ? 1 : .64) * clamp(e / lerp(2.1, 3.1, zur), .42, 3.4),
        hx = .34 * s / (e * tan * C.aspect),
        hy = .075 * s / (e * tan);
      o.copy(G.position);
      o.y += .36 * s;
      o.project(C);
      const k = [o.x - hx, o.x + hx, o.y - hy, o.y + hy];
      d.frei = o.z < 1 && k[3] < .85 && (br || k[0] > -1) && !(br && k[0] < -.06 && k[2] < .08) && !belegt.some((b) => k[0] < b[1] && k[1] > b[0] && k[2] < b[3] && k[3] > b[2]);
      if (d.frei && d.da && kopf > d.s - .02) belegt.push(k);
    }
    for (const G of this.sg) {
      const d = G.userData, da = d.da && d.frei && kopf > d.s - .02 ? 1 : 0;
      d.a = reduce ? da : damp(d.a, da, 6, dt);
      const e = d.a, s = Math.max(.001, e * (1 + Math.sin(e * Math.PI) * .10));
      G.scale.setScalar(s * (br ? 1 : .64) * clamp(C.position.distanceTo(G.position) / lerp(2.1, 3.1, zur), .42, 3.4));
      G.visible = e > .01;
      G.rotation.y = Math.atan2(C.position.x - G.position.x, C.position.z - G.position.z) * .75;
      d.m.material.color.setScalar(.95 * exp(C.position.distanceTo(G.position)));
      d.m.material.opacity = weg;
      G.visible &&= weg > .01;
    }
  }
}
const ENDE = [[-1.7, 4.5, 7.7], [-.95, 2.55, -1]],
  ENDE_HOCH = [[-.2, 5.1, 9.3], [1.0, 1.75, -1]],
  exp = (d) => Math.exp(-Math.max(0, d - 1.5) * .09);
