/* Reihensechszylinder mit zwei Turbos, vollständig aus Code. Bohrung, Hub und Zündfolge wie beim S58 aus dem BMW M3.
   1 Einheit = 100 mm. Kurbelwelle entlang x (vorne = +x), Schnittebene z = 0, Auslass und Turbos bei -z. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { t as ue, zahl } from '../core/sprache.js';
import { rng, smooth, lerp, clamp, mobile, damp, reduce, luft } from '../core/util.js';

const TAU = Math.PI * 2, GR = Math.PI / 180, R = .45, L = 1.445, DECK = 2.24, HUB = .095;
const X = (i) => (2.5 - i) * .92, ZUEND = [0, 480, 240, 600, 120, 360]; // Zündzeitpunkt je Zylinder in Grad Kurbelwinkel: 1-5-3-6-2-4
const EIN = 468, AUS = 252; // grösster Ventilhub Einlass und Auslass
/* Modell der Leistung: Drehmoment eines 3,0-Liter-Saugmotors, dazu vier Ausbaustufen. Serie trifft 510 PS und 650 Nm wie der S58, der Rest ist gerechnet */
const SAUG = [[800, 120], [2000, 250], [3000, 290], [4500, 312], [5500, 300], [6250, 260], [7200, 222], [8200, 185], [9000, 140]];
const STUFEN = [{
  druck: 1.7,
  grenze: 7200,
  sicher: 1.9,
  spul: [1300, 2750],
  kopf: 1,
  nm: 650,
  eile: 2.6,
  text: 'Serie: So verlässt der Motor das Werk. Leise, sauber und auf lange Haltbarkeit ausgelegt.'
}, {
  druck: 2,
  grenze: 7200,
  sicher: 2.2,
  spul: [1300, 2850],
  kopf: 1,
  nm: 760,
  eile: 2.6,
  text: 'Stage 1: nur neue Software. Mehr Ladedruck, frühere Zündung, sonst bleibt alles gleich.'
}, {
  druck: 2.3,
  grenze: 7500,
  sicher: 2.6,
  spul: [1500, 3200],
  kopf: 1.02,
  nm: 860,
  eile: 2.8,
  text: 'Stage 2: Die Katalysatoren sind weg. Das Abgas strömt freier, und es knallt lauter. Auf der Strasse ist das verboten.'
}, {
  druck: 2.9,
  grenze: 8200,
  sicher: 3.2,
  spul: [2400, 4600],
  kopf: 1.16,
  nm: 1000,
  eile: 1.5,
  text: 'Stage 3: grosse Lader, verstärkte Innereien. Unten passiert lange nichts, dann alles auf einmal. Das nennt man Turboloch.'
}];
const kolben = (a) => R * Math.cos(a) + Math.sqrt(L * L - (R * Math.sin(a)) ** 2);
const mod = (a, m) => ((a % m) + m) % m;
const hub = (phi, spitze) => {
  let d = mod(phi - spitze + 360, 720) - 360;
  return Math.abs(d) < 126 ? Math.cos(d / 126 * Math.PI / 2) ** 2 : 0;
};
const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

/* Formen */
const dreh = (p, n = 48) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n); // Achse y
const achseX = (g) => g.rotateZ(-Math.PI / 2);
const zylX = (r, h, n = 40, r2 = r) => achseX(new THREE.CylinderGeometry(r2, r, h, n));
const kasten = (w, h, d, r = .04, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
const form = (p, loch = []) => {
  const s = new THREE.Shape(p.map(([a, b]) => new THREE.Vector2(a, b)));
  for (const l of loch) s.holes.push(l);
  return s;
};
const kreis = (x, y, r) => {
  const h = new THREE.Path();
  h.absarc(x, y, r, 0, TAU, true);
  return h;
};
const zieh = (s, t, f = .02, c = 20) => new THREE.ExtrudeGeometry(s, { depth: t - f * 2, bevelEnabled: f > 0, bevelSize: f, bevelThickness: f, bevelOffset: -f, bevelSegments: 2, curveSegments: c }).translate(0, 0, -t / 2 + f);
const laengs = (p, l, f = .03, loch) => zieh(form(p.map(([z, y]) => [-z, y]), loch), l, f, 10).rotateY(Math.PI / 2); // Profil (z,y) entlang x
const rohr = (p, r, n = 60, k = 18) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), false, 'centripetal'), n, r, k, false);
/* Turbogehäuse: Schnecke mit wachsendem Querschnitt, Achse x */
const schnecke = (R0, r0, r1, aus, n = 90, k = 22) => {
  const v = [],
    ix = [],
    P = (i) => {
      const f = i / n;
      if (f < .8) {
        const a = f / .8 * TAU * .98;
        const r = lerp(r0, r1, f / .8), q = R0 + r * .55;
        return [Math.cos(a) * q, Math.sin(a) * q, r, a];
      }
      const a = TAU * .98, q = R0 + r1 * .55, t = (f - .8) / .2 * aus;
      return [Math.cos(a) * q - Math.sin(a) * t, Math.sin(a) * q + Math.cos(a) * t, r1, a];
    };
  for (let i = 0; i <= n; i++) {
    const [y, z, r, a] = P(i);
    for (let j = 0; j <= k; j++) {
      const b = j / k * TAU;
      v.push(Math.sin(b) * r, y + Math.cos(a) * Math.cos(b) * r, z + Math.sin(a) * Math.cos(b) * r);
      if (i < n && j < k) {
        const q = i * (k + 1) + j;
        ix.push(q, q + k + 1, q + 1, q + 1, q + k + 1, q + k + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
};
/* Verdichterrad mit verwundenen Schaufeln, Achse x */
const laufrad = (r, h, n) => {
  const g = [achseX(dreh([[.001, h * .62], [r * .16, h * .6], [r * .2, h * .3], [r * .42, h * .02], [r, -h * .32], [r, -h * .4], [.001, -h * .4]], 40))];
  for (let i = 0; i < n; i++) {
    const v = [], ix = [], kurz = i % 2;
    for (let a = 0; a <= 12; a++) for (let b = 0; b <= 5; b++) {
      const f = a / 12,
        y = lerp(kurz ? h * .2 : h * .5, -h * .3, f),
        ri = lerp(r * .19, r * .95, f ** 2.4),
        ra = lerp(r * .72, r, f ** 3),
        q = lerp(ri, ra, b / 5),
        w = i / n * TAU + (1 - f) ** 2 * .9 + f * f * -.45;
      v.push(y + (f > .75 ? (b / 5) * h * .12 * (f - .75) * 4 : 0), Math.cos(w) * q, Math.sin(w) * q);
      if (a < 12 && b < 5) {
        const k = a * 6 + b;
        ix.push(k, k + 6, k + 1, k + 1, k + 6, k + 7);
      }
    }
    const s = new THREE.BufferGeometry();
    s.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    s.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
    s.setIndex(ix);
    s.computeVertexNormals();
    g.push(s);
  }
  return vereint(g);
};
const vereint = (l) => {
  const g = mergeGeometries(l.map((q) => {
    const n = q.index ? q.toNonIndexed() : q;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    return n;
  }));
  return g;
};
/* Gusshaut und feiner Schliff als Normalmap */
const haut = (S, stark, fein) => {
  const r = rng(7), H = new Float32Array(S * S), d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) H[i] = r();
  for (let k = 0; k < fein; k++) {
    const q = H.slice();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += q[((y + b + S) % S) * S + (x + a + S) % S];
      H[y * S + x] = s / 9;
    }
  }
  const at = (x, y) => H[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * stark,
      ny = (at(x, y - 1) - at(x, y + 1)) * stark,
      l = Math.hypot(nx, ny, 1),
      i = (y * S + x) * 4;
    d[i] = (nx / l * .5 + .5) * 255;
    d[i + 1] = (ny / l * .5 + .5) * 255;
    d[i + 2] = (1 / l * .5 + .5) * 255;
    d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.repeat.set(fein ? 4.2 : 2.4, fein ? 4.2 : 2.4);
  t.needsUpdate = true;
  return t;
};
const schrift = () => {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.font = '700 92px "Mona Sans"';
  g.letterSpacing = '14px';
  g.fillText('KAPPROMPT', 40, 68);
  g.font = '520 58px "Mona Sans"';
  g.letterSpacing = '4px';
  g.textAlign = 'right';
  g.fillText(ue('Reihensechs 3.0'), 2000, 70);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 16;
  return t;
};

export class Motor extends Welt {
  async init() {
    await document.fonts.load('700 92px "Mona Sans"').catch(() => { });
    this.shift = .15;
    this.shiftY = .15;
    this.look = { exposure: 1.02, bloom: .34, radius: .6, threshold: 1.25, vig: .5, ca: .0025 };
    this.camera.fov = 26;
    this.camera.near = .3;
    this.camera.far = 80;
    const S = this.scene;
    S.environment = studio(this.stage.renderer, [[-5, 7, 5, 8, 2.4, 0xeef5f9, 3.6], [7, 3, 5, 1.4, 8, 0xd8e8f2, 5], [-8, 0, 3, 1.4, 8, 0xbfd6e4, 3], [0, -7, 4, 9, 1.4, 0x8099a8, 1.4], [2, 4, -9, 12, 2.2, 0xd5e6f0, 5.5], [-9, 3, -5, 1.6, 8, 0xe2eef5, 5], [-6, -4, -7, 6, 1, 0xff9460, 1.2]], 0x050709);
    S.environmentIntensity = 1.05;
    const key = new THREE.SpotLight(0xf3f8fb, 400, 40, .46, .6, 2);
    key.position.set(5, 10, 9);
    key.target.position.set(0, 1.4, 0);
    S.add(key, key.target);
    if (!mobile) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 5;
      key.shadow.camera.far = 24;
      key.shadow.bias = -.0005;
      key.shadow.normalBias = .02;
      key.shadow.radius = 3;
    }
    const h2 = this.heck = new THREE.SpotLight(0xe6f1f8, 950, 40, .5, .7, 2);
    h2.position.set(6, 7, -11);
    h2.target.position.set(0, 1.2, 0);
    S.add(h2, h2.target);
    const guss = haut(256, 5, 2), fein = haut(256, 1.6, 0);
    await luft();
    const P = (o) => new THREE.MeshPhysicalMaterial(o), N = (k) => new THREE.Vector2(k, k);
    /* Verbrennung leuchtet auf Kolben und Laufbuchsen: Stärke je Zylinder */
    this.uV = { value: new Float32Array(6) };
    this.uHeiss = { value: 0 };
    this.uS = { value: 3.2 };
    const brand = (m) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uV = this.uV;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw4=instanceMatrix*w4;\n#endif\nvW=(modelMatrix*w4).xyz; }');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uV[6];').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float q=2.5-vW.x/.92; int k=int(clamp(floor(q+.5),0.,5.)); float d=2.26-vW.y; totalEmissiveRadiance+=vec3(1.,.36,.09)*uV[k]*exp(-max(d,0.)*3.4)*step(vW.y,2.4)*1.5; }');
      };
      return m;
    };
    const hitze = (m) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uH = this.uHeiss;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uH;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float a=smoothstep(-.75,-1.5,vW.z); float g=uH*(.35+.65*a)*smoothstep(-2.6,-1.9,vW.z)*mix(.30,1.,smoothstep(-.9,1.0,vW.y))*mix(.75,1.,smoothstep(-3.2,-2.2,vW.x)); float f=.16+.84*pow(clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),1.4); float fl=.72+.28*sin(vW.x*9.+sin(vW.y*7.)*1.3)*sin(vW.y*5.+vW.z*6.); totalEmissiveRadiance+=mix(vec3(.55,.018,.002),vec3(1.,.20,.028),smoothstep(.45,1.05,g))*g*g*g*.62*f*fl; diffuseColor.rgb*=1.-g*.45; }');
      };
      return m;
    };
    const M = this.M = {
      alu: P({ color: 0xa3adb3, metalness: .92, roughness: .42, normalMap: guss, normalScale: N(.26) }), alud: P({ color: 0x59626a, metalness: .85, roughness: .48, normalMap: guss, normalScale: N(.34) }), stahl: P({ color: 0xc6ced3, metalness: 1, roughness: .17 }), matt: P({ color: 0x8f989e, metalness: 1, roughness: .36, normalMap: fein, normalScale: N(.2) }),
      kolben: brand(P({ color: 0xd3dade, metalness: 1, roughness: .27 })), buchse: brand(P({ color: 0x9ea8ae, metalness: 1, roughness: .28, side: THREE.DoubleSide, normalMap: fein, normalScale: N(.12) })), pleuel: P({ color: 0x737d84, metalness: 1, roughness: .33 }), kurbel: P({ color: 0xb4bec4, metalness: 1, roughness: .24 }),
      deckel: P({ color: 0x14181b, metalness: .3, roughness: .5, normalMap: guss, normalScale: N(.9), clearcoat: .35, clearcoatRoughness: .4 }), schwarz: P({ color: 0x0d1012, metalness: .2, roughness: .6 }), schnitt: P({
        color: 0xb51f0d,
        metalness: 0,
        roughness: .5,
        clearcoat: .3,
        clearcoatRoughness: .35,
        emissive: 0x7a1206,
        emissiveIntensity: .22,
        side: THREE.DoubleSide
      }),
      abgas: hitze(P({ color: 0x8a7a6c, metalness: 1, roughness: .36 })), gusseisen: hitze(P({ color: 0x5c5450, metalness: .8, roughness: .55, normalMap: guss, normalScale: N(.8) })), feder: P({ color: 0x9fb2c4, metalness: 1, roughness: .2 }), messing: P({ color: 0xd3a55c, metalness: 1, roughness: .24 }), gummi: P({ color: 0x090a0b, metalness: 0, roughness: .72 }), blech: P({ color: 0x6b747b, metalness: .9, roughness: .52, normalMap: fein, normalScale: N(.12) }), kunst: P({ color: 0x23292e, metalness: .1, roughness: .44, clearcoat: .5, clearcoatRoughness: .35 }), filter: P({ color: 0x6e1a10, metalness: 0, roughness: .82, side: THREE.DoubleSide }), glut: P({ color: 0xff5a24, metalness: .1, roughness: .4 }), kette: P({ color: 0x9aa3a9, metalness: 1, roughness: .28 }),
    };
    /* Laserschnitt: die vordere Hälfte verschwindet hinter einer wandernden Ebene */
    this.stage.renderer.localClippingEnabled = true;
    this.ebene = new THREE.Plane(new THREE.Vector3(0, 0, -1), 3.2);
    const vorn = (m) => {
      const c = m.clone();
      c.side = THREE.DoubleSide;
      c.clippingPlanes = [this.ebene];
      c.clipShadows = true;
      c.onBeforeCompile = (s) => {
        s.uniforms.uS = this.uS;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZ;').replace('#include <project_vertex>', '#include <project_vertex>\nvZ=(modelMatrix*vec4(transformed,1.)).z;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZ; uniform float uS;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(!gl_FrontFacing){ diffuseColor.rgb=vec3(.54,.018,.004); metalnessFactor=0.; roughnessFactor=.45; normal=normalize((viewMatrix*vec4(0.,0.,1.,0.)).xyz); totalEmissiveRadiance+=vec3(.20,.010,.002); } totalEmissiveRadiance+=vec3(3.4,.95,.25)*smoothstep(.022,.0,uS-vZ);');
      };
      c.customProgramCacheKey = () => 'schnitt';
      return c;
    };
    const F = {};
    for (const k of ['alu', 'alud', 'deckel', 'schwarz', 'matt', 'stahl', 'gummi']) F[k] = vorn(M[k]);

    /* Teile sammeln und je Material verschmelzen: wenige Zeichenaufrufe */
    const lager = new Map();
    this.teile = 0;
    const A = this.motor = new THREE.Group();
    S.add(A);
    const T = (g, mat, m, gr = A, n = 1) => {
      if (m) g.applyMatrix4(m);
      let q = lager.get(gr);
      if (!q) lager.set(gr, q = new Map());
      let l = q.get(mat);
      if (!l) q.set(mat, l = []);
      l.push(g);
      this.teile += n;
    };
    const fertig = () => {
      for (const [gr, q] of lager) for (const [mat, l] of q) {
        const o = new THREE.Mesh(vereint(l), mat);
        o.castShadow = o.receiveShadow = true;
        gr.add(o);
      }
      lager.clear();
    };
    const VO = this.vorn = new THREE.Group();
    A.add(VO); // vordere Hälfte

    /* Kurbelgehäuse: zwei Hälften mit halben Bohrungen */
    const bohr = (s) => {
      const p = [[-2.95, 0]];
      for (let i = 5; i >= 0; i--) {
        const x = X(i);
        p.push([x - .425, 0]);
        for (let k = 1; k < 24; k++) {
          const a = Math.PI - k / 24 * Math.PI;
          p.push([x + Math.cos(a) * .425, s * Math.sin(a) * .425]);
        }
        p.push([x + .425, 0]);
      }
      p.push([2.95, 0], [2.95, s * .72], [2.88, s * .80], [-2.88, s * .80], [-2.95, s * .72]);
      return form(p.map(([x, z]) => [x, -z]));
    };
    const hoch = (s, y0, y1, f = .015) => zieh(s, y1 - y0, f, 6).rotateX(-Math.PI / 2).translate(0, (y0 + y1) / 2, 0);
    for (const [s, gr, a, d] of [[-1, A, M.alu, M.alud], [1, VO, F.alu, F.alud]]) {
      T(hoch(bohr(s), .74, DECK), a, 0, gr);
      T(laengs([[s * .80, .76], [s * .92, .60], [s * 1.0, .2], [s * 1.0, -.52], [s * .88, -.52], [s * .88, .18], [s * .80, .52], [s * .70, .70], [s * .3, .74], [s * .3, .78]].map((p) => p), 5.9, .012), a, 0, gr);
      for (let i = 0; i < 9; i++) T(kasten(.05, 1.25, .07, .02, 2), a, m4(-2.6 + i * .65, 1.48, s * .83), gr);
      for (const y of [.95, 1.95]) T(kasten(5.8, .06, .07, .02, 2), a, m4(0, y, s * .83), gr);
      for (let i = 0; i < 6; i++) {
        T(new THREE.CylinderGeometry(.17, .17, .05, 32), d, m4(X(i), 1.42, s * .81, Math.PI / 2), gr);
      }
      // Ölwanne
      T(laengs([[s * 1.0, -.55], [s * 1.0, -.66], [s * .92, -.70], [s * .84, -1.22], [s * .70, -1.36], [0, -1.36], [0, -1.27], [s * .66, -1.27], [s * .76, -1.18], [s * .85, -.62], [s * .86, -.55]], 5.75, .012), d, 0, gr);
      for (let i = 0; i < 12; i++) T(new THREE.CylinderGeometry(.045, .045, .06, 6), gr === A ? M.stahl : F.stahl, m4(-2.7 + i * .49, -.50, s * .955), gr);
      // Zylinderkopf
      T(laengs([[0, DECK + .02], [s * .80, DECK + .02], [s * .86, DECK + .1], [s * .86, DECK + .62], [s * .80, DECK + .74], [s * .60, DECK + .74], [s * .52, DECK + .56], [s * .16, DECK + .56], [s * .12, DECK + .74], [0, DECK + .74]], 5.86, .012), a, 0, gr);
      T(kasten(5.9, .035, .84, .01, 1), gr === A ? M.schwarz : F.schwarz, m4(0, DECK + .008, s * .42), gr);
      // Haube
      T(laengs([[0, 3.50], [s * .13, 3.50], [s * .17, 3.42], [s * .30, 3.42], [s * .52, 3.47], [s * .74, 3.40], [s * .86, 3.18], [s * .88, 3.0], [s * .80, 3.0], [s * .77, 3.16], [s * .68, 3.33], [s * .50, 3.39], [s * .2, 3.35], [0, 3.38]], 5.84, .014), gr === A ? M.deckel : F.deckel, 0, gr);
      for (let i = 0; i < 8; i++) {
        T(new THREE.CylinderGeometry(.05, .05, .08, 6), gr === A ? M.stahl : F.stahl, m4(-2.7 + i * .77, 3.03, s * .90), gr);
        T(kasten(.05, .05, .34, .02, 2), gr === A ? M.deckel : F.deckel, m4(-2.35 + i * .67, 3.455, s * .52), gr);
      }
      // Stirndeckel vorne, Rückwand hinten
      const st = [[0, -.55], [s * .9, -.55], [s * 1.0, -.2], [s * .92, .7], [s * .78, 1.3], [s * .80, 2.6], [s * .86, 3.2], [s * .72, 3.50], [0, 3.62]];
      T(zieh(form(st.map(([z, y]) => [-z, y])), .07, .02).rotateY(Math.PI / 2), a, m4(3.28), gr);
      T(zieh(form(st.map(([z, y]) => [-z * .80, y * .86 + .26])), .05, .02).rotateY(Math.PI / 2), d, m4(3.335), gr);
      for (let q = 1; q < st.length - 1; q++) {
        const [z0, y0] = st[q], [z1, y1] = st[q + 1], n = Math.max(1, Math.round(Math.hypot(z1 - z0, y1 - y0) / .42));
        for (let k = 0; k < n; k++) {
          const z = lerp(z0, z1, k / n), y = lerp(y0, y1, k / n);
          T(zylX(.05, .02, 16), gr === A ? M.matt : F.matt, m4(3.325, y * .955 + .06, z * .915), gr, 0);
          T(zylX(.034, .06, 6), gr === A ? M.stahl : F.stahl, m4(3.345, y * .955 + .06, z * .915), gr);
        }
      }
      T(laengs([...st.slice(1, 8), ...st.slice(1, 8).reverse().map(([z, y]) => [z - s * .06, y])], .3, .01), a, m4(3.10), gr);
      T(zieh(form(st.map(([z, y]) => [-z, y])), .09, .02).rotateY(Math.PI / 2), a, m4(-2.98), gr);
    }
    await luft();
    /* rote Schnittflächen */
    const flaeche = (x0, x1, y0, y1, z = .002) => T(new THREE.PlaneGeometry(x1 - x0, y1 - y0), M.schnitt, m4((x0 + x1) / 2, (y0 + y1) / 2, z), A, 0);
    {
      let l = -2.95;
      for (let i = 5; i >= 0; i--) {
        flaeche(l, X(i) - .425, .74, DECK);
        l = X(i) + .425;
      }
      flaeche(l, 2.95, .74, DECK);
      const dach = new THREE.Shape();
      dach.moveTo(-2.93, DECK + .74);
      dach.lineTo(-2.93, DECK + .02);
      for (let i = 5; i >= 0; i--) {
        dach.lineTo(X(i) - .41, DECK + .02);
        dach.lineTo(X(i) - .05, DECK + .17);
        dach.lineTo(X(i) + .05, DECK + .17);
        dach.lineTo(X(i) + .41, DECK + .02);
      }
      dach.lineTo(2.93, DECK + .02);
      dach.lineTo(2.93, DECK + .74);
      dach.closePath();
      for (let i = 0; i < 6; i++) dach.holes.push(new THREE.Path([[-.075, .24], [-.075, .73], [.075, .73], [.075, .24]].map(([x, y]) => new THREE.Vector2(X(i) + x, DECK + y))));
      T(new THREE.ShapeGeometry(dach), M.schnitt, m4(0, 0, .003), A, 0);
      flaeche(-2.9, 2.9, 3.38, 3.50);
      flaeche(-2.86, 2.86, -1.36, -1.27);
      flaeche(3.245, 3.315, -.55, 3.61);
      flaeche(-3.025, -2.935, -.55, 3.5);
    }
    /* Kurbelwangen-Lagerböcke (hintere Hälfte) */
    for (let i = 0; i < 7; i++) {
      const x = 2.76 - i * .92, s = new THREE.Shape();
      s.moveTo(0, .72);
      s.lineTo(.86, .72);
      s.lineTo(.9, -.4);
      s.lineTo(.3, -.48);
      s.lineTo(0, -.48);
      s.lineTo(0, -.29);
      s.absarc(0, 0, .29, -Math.PI / 2, Math.PI / 2, false);
      s.closePath();
      T(zieh(s, .12, .012).rotateY(Math.PI / 2), M.alu, m4(x));
      flaeche(x - .06, x + .06, .29, .74);
      flaeche(x - .06, x + .06, -.48, -.29);
    }
    /* Laufbuchsen: halbe Schalen */
    for (let i = 0; i < 6; i++) T(new THREE.CylinderGeometry(.421, .421, DECK - .74, 40, 1, true, Math.PI / 2, Math.PI), M.buchse, m4(X(i), (DECK + .74) / 2));
    /* Kurbelwelle */
    const kw = this.kw = new THREE.Group();
    A.add(kw);
    for (let i = 0; i < 7; i++) T(zylX(.275, .20, 48), M.kurbel, m4(2.76 - i * .92), kw);
    {
      const p = [];
      for (let k = 0; k <= 16; k++) {
        const a = lerp(20, 160, k / 16) * GR;
        p.push([Math.cos(a) * .31, R + Math.sin(a) * .31]);
      }
      for (let k = 0; k <= 26; k++) {
        const a = lerp(202, 338, k / 26) * GR;
        p.push([Math.cos(a) * .76, Math.sin(a) * .76]);
      }
      for (let i = 0; i < 6; i++) {
        const w = -ZUEND[i] * GR;
        T(zylX(.24, .30, 44), M.stahl, m4(X(i), Math.cos(w) * R, Math.sin(w) * R), kw);
        for (const s of [-1, 1]) T(toCreasedNormals(zieh(form(p), .13, .022, 8), .6).rotateY(Math.PI / 2), M.kurbel, new THREE.Matrix4().makeRotationX(w).setPosition(X(i) + s * .245, 0, 0), kw);
      }
    }
    {
      const sw = [[.001, .06], [1.18, .06], [1.24, .04], [1.24, -.05], [1.1, -.09], [.5, -.09], [.44, -.04], [.001, -.04]];
      T(achseX(dreh(sw, 120)), M.matt, m4(-3.2), kw);
      for (let i = 0; i < 90; i++) {
        const a = i / 90 * TAU;
        T(kasten(.09, .07, .045, .008, 1), M.matt, m4(-3.2, Math.cos(a) * 1.27, Math.sin(a) * 1.27, a), kw, i ? 0 : 1);
      }
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU;
        T(zylX(.055, .06, 12), M.stahl, m4(-3.31, Math.cos(a) * .3, Math.sin(a) * .3), kw);
      }
    }
    {
      const rille = [[.001, .16], [.30, .16], [.34, .12]];
      for (let i = 0; i < 6; i++) rille.push([.72, .12 - i * .036], [.665, .102 - i * .036]);
      rille.push([.72, -.10], [.68, -.14], [.001, -.14]);
      T(achseX(dreh(rille, 96)), M.schwarz, m4(3.52), kw);
      T(achseX(dreh([[.001, .05], [.14, .05], [.17, .02], [.17, -.05], [.001, -.05]], 6)), M.stahl, m4(3.70), kw);
      T(zylX(.13, .5, 24), M.stahl, m4(3.1), kw);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU;
        T(zylX(.06, .02, 20), M.matt, m4(3.683, Math.cos(a) * .45, Math.sin(a) * .45), kw);
      }
    }
    await luft();
    /* Kolben und Pleuel */
    const kp = [[.001, .30], [.16, .285], [.27, .30], [.33, .335], [.40, .335], [.414, .325], [.414, .285], [.392, .283], [.392, .262], [.414, .26], [.414, .225], [.392, .223], [.392, .202], [.414, .20], [.414, .165], [.388, .163], [.388, .135], [.414, .133], [.416, .05], [.413, -.18], [.40, -.20], [.37, -.20], [.36, .05], [.001, .10]];
    const kg = dreh(kp, 64);
    this.kol = new THREE.InstancedMesh(kg, M.kolben, 6);
    const pf = [];
    {
      const s = form([[-.13, .18], [-.105, 1.28], [.105, 1.28], [.13, .18]]);
      pf.push(zieh(s, .085, .012));
      for (const k of [-1, 1]) pf.push(new THREE.BoxGeometry(.045, 1.02, .2).applyMatrix4(m4(k * .108, .79, 0, 0, 0, k * .021)));
      const auge = (r, R2, t, y) => {
        const q = new THREE.Shape();
        q.absarc(0, 0, R2, 0, TAU);
        q.holes.push(kreis(0, 0, r));
        return zieh(q, t, .012, 40).translate(0, y, 0);
      };
      pf.push(auge(.245, .345, .25, 0), auge(.115, .178, .22, L));
      for (const k of [-1, 1]) {
        pf.push(new RoundedBoxGeometry(.12, .34, .2, 2, .02).applyMatrix4(m4(k * .335, -.02)), new THREE.CylinderGeometry(.04, .04, .10, 6).applyMatrix4(m4(k * .335, -.22)));
      }
    }
    this.ple = new THREE.InstancedMesh(vereint(pf).rotateY(Math.PI / 2), M.pleuel, 6);
    const bo = achseX(new THREE.CylinderGeometry(.112, .112, .74, 28));
    this.bol = new THREE.InstancedMesh(bo, M.stahl, 6);
    this.teile += 42;
    /* Ventiltrieb: 24 Ventile, Federn, Teller, zwei Nockenwellen */
    const NEIG = 12.5 * GR,
      VL = .70,
      vg = vereint([dreh([[.001, 0], [.150, 0], [.156, .012], [.150, .03], [.08, .075], [.034, .15], [.026, .22], [.026, VL], [.001, VL]], 28)]);
    const vm = this.vent = new THREE.InstancedMesh(vg, M.stahl, 24), fp = [];
    for (let i = 0; i <= 140; i++) {
      const a = i / 140 * TAU * 6;
      fp.push(new THREE.Vector3(Math.cos(a) * .088, i / 140, Math.sin(a) * .088));
    }
    this.fed = new THREE.InstancedMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp), mobile ? 120 : 220, .0165, 7), M.feder, 24);
    this.tel = new THREE.InstancedMesh(dreh([[.001, .035], [.10, .035], [.112, .02], [.112, -.02], [.09, -.03], [.001, -.03]], 28), M.matt, 24);
    this.teile += 96;
    this.sitz = [];
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) for (const k of [-1, 1]) this.sitz.push({ i, s, x: X(i) + k * .185, w: s * NEIG });
    this.vb = { y: DECK + .075, z: .155 }; // Tellermitte bei geschlossenem Ventil
    const nock = new THREE.Shape();
    for (let k = 0; k <= 72; k++) {
      const a = k / 72 * TAU,
        d = Math.abs(((k / 72 * 360 + 180) % 360) - 180),
        r = .165 + (d < 63 ? HUB * 1.02 * Math.cos(d / 63 * Math.PI / 2) ** 2 : 0);
      nock[k ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
    }
    const ng = toCreasedNormals(zieh(nock, .13, .008), .6).rotateY(Math.PI / 2);
    const top = VL + .05 + .165;
    this.nw = [1, -1].map((s) => {
      const g = new THREE.Group(), y = this.vb.y + Math.cos(NEIG) * top, z = s * (this.vb.z + Math.sin(NEIG) * top);
      g.position.set(0, y, z);
      A.add(g);
      T(zylX(.085, 6.0, 28), M.matt, m4(-.02), g);
      for (const q of this.sitz.filter((v) => v.s === s)) {
        const spitze = (s > 0 ? EIN : AUS) + ZUEND[q.i];
        T(ng.clone(), M.kurbel, new THREE.Matrix4().makeRotationX(Math.PI + s * NEIG - spitze * GR / 2).setPosition(q.x, 0, 0), g);
      }
      for (let i = 0; i < 5; i++) T(zylX(.12, .13, 28), M.stahl, m4((2 - i) * .92, 0, 0), g);
      {
        const z1 = 36, rr = .50, sh = new THREE.Shape();
        for (let k = 0; k < z1; k++) for (const [f, r] of [[0, rr - .05], [.3, rr], [.55, rr], [.85, rr - .05]]) {
          const a = (k + f) / z1 * TAU;
          sh[k || f ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        for (let k = 0; k < 5; k++) sh.holes.push(kreis(Math.cos(k / 5 * TAU) * .27, Math.sin(k / 5 * TAU) * .27, .1));
        T(zieh(sh, .07, .01, 8).rotateY(Math.PI / 2).scale(1, .56, .56), M.matt, m4(3.09), g);
        T(zylX(.13, .16, 24), M.stahl, m4(3.09), g);
      }
      return g;
    });
    /* Zündspulen und Kerzen */
    for (let i = 0; i < 6; i++) {
      T(new THREE.CylinderGeometry(.062, .062, .62, 20), M.schwarz, m4(X(i), DECK + .74));
      T(new THREE.CylinderGeometry(.05, .05, .16, 6), M.stahl, m4(X(i), DECK + .34));
      T(new THREE.CylinderGeometry(.036, .036, .16, 16), M.messing, m4(X(i), DECK + .19));
      T(kasten(.30, .16, .22, .04), M.schwarz, m4(X(i), 3.55));
      T(kasten(.10, .06, .235, .02), M.glut, m4(X(i) + .06, 3.60));
    }
    T(rohr([[-2.6, 3.60, -.14], [-1.6, 3.62, -.17], [0, 3.62, -.16], [1.6, 3.62, -.17], [2.6, 3.58, -.14], [2.9, 3.40, -.5]], .035, 80, 10), M.gummi);
    /* Schriftzug auf der Haube */
    {
      const t = schrift(),
        m = new THREE.MeshStandardMaterial({ map: t, transparent: true, color: 0xe9f0f4, roughness: .4, metalness: .4, polygonOffset: true, polygonOffsetFactor: -2 }),
        o = new THREE.Mesh(new THREE.PlaneGeometry(4.9, .306), m);
      o.position.set(0, 3.31, -.845);
      o.rotation.set(-.55, Math.PI, 0, 'YXZ');
      o.position.z -= .0;
      o.renderOrder = 2;
      this.schr = o;
      A.add(o);
    }
    await luft();
    /* Steuerkette vorne */
    {
      const wp = [],
        r1 = .142,
        r2 = .275,
        y2 = this.nw[0].position.y,
        zz = this.nw[0].position.z,
        bogen = (cy, cz, r, a0, a1, n = 14) => {
          for (let k = 0; k <= n; k++) {
            const a = lerp(a0, a1, k / n);
            wp.push(new THREE.Vector3(3.09, cy + Math.cos(a) * r, cz + Math.sin(a) * r));
          }
        };
      bogen(0, 0, r1, 100 * GR, 260 * GR);
      bogen(y2, -zz, r2, 262 * GR, 365 * GR);
      bogen(y2, zz, r2, -5 * GR, 98 * GR);
      this.kweg = new THREE.CatmullRomCurve3(wp, true, 'centripetal');
      this.kweg.arcLengthDivisions = 500;
      const len = this.kweg.getLength();
      this.kn = Math.round(len / .088);
      this.kett = new THREE.InstancedMesh(new RoundedBoxGeometry(.11, .082, .05, 2, .02), M.kette, this.kn);
      this.ktab = Array.from({ length: 501 }, (_, i) => this.kweg.getPointAt(i / 500));
      const s = new THREE.Shape();
      for (let k = 0; k < 18; k++) for (const [f, r] of [[0, .165], [.3, .21], [.55, .21], [.85, .165]]) {
        const a = (k + f) / 18 * TAU;
        s[k || f ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      T(zieh(s, .08, .008).rotateY(Math.PI / 2), M.matt, m4(3.09, 0, 0, 0, 0, 0, [1, .68, .68]), kw);
      this.teile += this.kn;
    }
    /* Riementrieb vorne */
    this.rollen = [];
    for (const [y, z, r, w] of [[1.55, -.62, .36, 1], [1.05, .72, .42, 1], [.72, -.78, .17, -1]]) {
      const g = new THREE.Group();
      g.position.set(3.52, y, z);
      A.add(g);
      T(achseX(dreh([[.001, .06], [r * .3, .06], [r * .35, .02], [r * .8, .02], [r * .85, .11], [r, .11], [r, -.11], [r * .85, -.11], [r * .8, -.02], [.001, -.02]], 60)), M.matt, 0, g);
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * TAU;
        T(zylX(r * .1, .05, 14), M.schwarz, m4(.02, Math.cos(a) * r * .55, Math.sin(a) * r * .55), g);
      }
      T(zylX(.07, .5, 20), M.stahl, m4(-.16), g);
      this.rollen.push({ g, w: .71 / r * w });
    }
    {
      const tang = [], C = [[0, 0, .715], [1.05, .72, .425], [1.55, -.62, .365], [.72, -.78, -.175]];
      const n = C.length;
      const seg = [];
      for (let i = 0; i < n; i++) {
        const [y1, z1, r1] = C[i],
          [y2, z2, r2] = C[(i + 1) % n],
          dy = y2 - y1,
          dz = z2 - z1,
          d = Math.hypot(dy, dz),
          a = Math.atan2(dz, dy),
          b = Math.acos((r1 - r2) / d);
        seg.push([a + b, a + b]);
      }
      const pts = [];
      for (let i = 0; i < n; i++) {
        const [y, z, r] = C[i], a0 = seg[(i + n - 1) % n][1], a1 = seg[i][0];
        let d = mod(a1 - a0 + Math.PI, TAU) - Math.PI;
        if (r > 0 && d > 0) d -= TAU;
        if (r > 0 && i === 0 && d > -1) d -= TAU;
        for (let k = 0; k <= 14; k++) {
          const a = a0 + d * k / 14;
          pts.push(new THREE.Vector3(3.52, y + Math.cos(a) * r, z + Math.sin(a) * r));
        }
      }
      const c = new THREE.CatmullRomCurve3(pts, true, 'centripetal'),
        q = c.getSpacedPoints(300),
        v = [],
        ix = [],
        nn = q.length - 1;
      q.forEach((p, i) => {
        const a = q[(i + nn - 1) % nn],
          b = q[(i + 1) % nn],
          l = Math.hypot(b.y - a.y, b.z - a.z),
          ny = (b.z - a.z) / l * .028,
          nz = -(b.y - a.y) / l * .028;
        v.push(p.x - .115, p.y + ny, p.z + nz, p.x + .115, p.y + ny, p.z + nz, p.x + .115, p.y - ny, p.z - nz, p.x - .115, p.y - ny, p.z - nz);
        if (i < nn) for (let e = 0; e < 4; e++) {
          const k = i * 4 + e, j = i * 4 + (e + 1) % 4;
          ix.push(k, j, k + 4, j, j + 4, k + 4);
        }
      });
      const g0 = new THREE.BufferGeometry();
      g0.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g0.setIndex(ix);
      const g = toCreasedNormals(g0, .5), m = M.gummi.clone();
      m.side = THREE.DoubleSide;
      m.color.setHex(0x15181b);
      m.roughness = .58;
      const o = new THREE.Mesh(g, m);
      o.castShadow = true;
      A.add(o);
      this.teile++;
      void tang;
    }
    /* Auslass, zwei Turbos, Ladeluft (hinten, z < 0). Jede Leitung beginnt und endet an einem Teil:
       Zylinder → Krümmer → Turbine → Kat → Auspuff, und Luftfilter → Verdichter → Ladeluftkühler → Drosselklappe */
    const V3 = (p) => new THREE.Vector3(...p),
      aufRohr = (g, p, d) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V3(d).normalize())).translate(...p); // Drehkörper (Achse y) an Punkt p in Richtung d
    const bund = (p, d, r, m = M.stahl, h = .06, b = .05, gr) => T(aufRohr(dreh([[r - .01, -h / 2], [r + b, -h / 2], [r + b + .008, 0], [r + b, h / 2], [r - .01, h / 2]], 44), p, d), m, 0, gr),
      schelle = (p, d, r, m = M.stahl, gr) => {
        bund(p, d, r, m, .055, .014, gr);
        T(aufRohr(kasten(.07, .05, .06, .012, 1).translate(r + .03, 0, 0), p, d), m, 0, gr);
      };
    const mund = (R0, r1, aus, w) => {
      const a = TAU * .98,
        q = R0 + r1 * .55,
        c = Math.cos(w),
        s = Math.sin(w),
        y = Math.cos(a) * q - Math.sin(a) * aus,
        z = Math.sin(a) * q + Math.cos(a) * aus,
        dy = -Math.sin(a),
        dz = Math.cos(a);
      return { y: 1.16 + y * c - z * s, z: -1.62 + y * s + z * c, dy: dy * c - dz * s, dz: dy * s + dz * c };
    }; // wo die Schnecke aufhört und wohin sie zeigt
    const balg = (p, d, r, l, m, n = 9) => {
      const q = [[r, -l / 2]];
      for (let i = 0; i < n; i++) q.push([r + .045, -l / 2 + (i + .3) / n * l], [r + .045, -l / 2 + (i + .6) / n * l], [r + .005, -l / 2 + (i + .95) / n * l]);
      q.push([r, l / 2]);
      T(aufRohr(dreh(q, 40), p, d), m);
    };
    const AZ = -1.36, AY = -1.10, IY = -.42, IZ = -1.98, LY = .20, LZ = -2.20;
    this.kats = new THREE.Group();
    A.add(this.kats);
    for (const [k, tx] of [[0, 1.38], [1, -1.38]]) {
      const cx = tx - .30,
        vx = tx + .34,
        E = mund(.20, .185, .30, -.852),
        eP = (u, x = cx) => [x, E.y + E.dy * u, E.z + E.dz * u],
        eD = [0, E.dy, E.dz],
        O = mund(.22, .175, .34, 2.65),
        oP = (u, x = vx) => [x, O.y + O.dy * u, O.z + O.dz * u];
      /* Krümmer: drei Rohre laufen vor der Turbine zusammen */
      for (let j = 0; j < 3; j++) {
        const x = X(k * 3 + j), s = 1 - j;
        T(rohr([[x, DECK + .36, -.78], [x, DECK + .36, -.97], [lerp(x, cx, .30), DECK + .27, -1.15], [lerp(x, cx, .74), 2.26, -1.29], [cx + s * .11, E.y + E.dy * .52, E.z + E.dz * .52 + (s ? .03 : -.07)], [cx + s * .075, E.y + E.dy * .27, E.z + E.dz * .27 + (s ? .02 : -.05)]], .102, 44, 18), M.abgas);
        T(kasten(.36, .36, .06, .05), M.gusseisen, m4(x, DECK + .36, -.88));
        for (const q of [-1, 1]) T(new THREE.CylinderGeometry(.032, .032, .05, 6), M.messing, m4(x + q * .135, DECK + .36 + q * .135, -.925, Math.PI / 2));
      }
      T(aufRohr(dreh([[.10, .12], [.19, .10], [.205, .02], [.188, -.16]], 44), eP(.25), eD), M.abgas);
      bund(eP(.05), eD, .185, M.gusseisen, .09, .07);
      bund(eP(-.03), eD, .185, M.stahl, .035, .085);
      for (let i = 0; i < 4; i++) {
        const w = (i + .5) / 4 * TAU;
        T(aufRohr(new THREE.CylinderGeometry(.028, .028, .17, 6).translate(Math.cos(w) * .235, 0, Math.sin(w) * .235), eP(.02), eD), M.messing);
      }
      /* Turbine, Lagergehäuse, Verdichter */
      const g = m4(cx, 1.16, -1.62);
      T(schnecke(.20, .085, .185, .30).rotateX(-.852), M.gusseisen, g);
      T(achseX(dreh([[.17, -.26], [.25, -.25], [.27, -.20], [.34, -.17], [.36, -.1], [.36, .1], [.34, .16], [.16, .2]], 48)), M.gusseisen, g);
      T(zylX(.17, .42, 32), M.alud, m4(tx, 1.16, -1.62));
      T(kasten(.20, .42, .30, .05), M.alud, m4(tx + .01, 1.16, -1.62));
      T(zylX(.255, .05, 40), M.stahl, m4(tx - .13, 1.16, -1.62));
      T(zylX(.255, .05, 40), M.stahl, m4(tx + .15, 1.16, -1.62));
      for (const e of [-.13, .15]) T(kasten(.05, .1, .07, .015, 1), M.messing, m4(tx + e, 1.43, -1.62));
      const v = m4(vx, 1.16, -1.62);
      T(schnecke(.22, .08, .175, .34).rotateX(2.65), M.alu, v);
      T(achseX(dreh([[.275, -.14], [.36, -.13], [.37, .04], [.31, .12], [.30, .34], [.325, .36], [.325, .40], [.285, .41], [.27, .36], [.262, .14]], 60)), M.alu, v);
      for (let i = 0; i < 6; i++) {
        const w = i / 6 * TAU;
        T(zylX(.022, .04, 6), M.stahl, m4(vx - .15, 1.16 + Math.cos(w) * .315, -1.62 + Math.sin(w) * .315));
      }
      const r = new THREE.Group();
      r.position.set(tx + .40, 1.16, -1.62);
      A.add(r);
      T(laufrad(.258, .32, 12), M.stahl, 0, r);
      T(achseX(dreh([[.001, .32], [.035, .30], [.05, .26], [.05, .18], [.001, .18]], 6)), M.messing, 0, r);
      (this.lader ??= []).push(r);
      /* Druckdose mit Stange zum Bypass der Turbine */
      T(zylX(.115, .10, 32), M.matt, m4(tx + .30, 1.50, -2.02));
      T(zylX(.135, .025, 32), M.stahl, m4(tx + .28, 1.50, -2.02));
      T(zylX(.09, .06, 24), M.schwarz, m4(tx + .37, 1.50, -2.02));
      T(zylX(.016, .56, 10), M.stahl, m4(tx + .02, 1.50, -2.02));
      T(kasten(.05, .24, .05, .015, 1), M.gusseisen, m4(tx - .26, 1.40, -2.00, .5));
      T(kasten(.05, .10, .26, .015, 1), M.alud, m4(tx + .24, 1.42, -1.90, -.5));
      /* Ölzulauf oben, Ölrücklauf unten, Halter: alles endet am Block */
      T(rohr([[tx + .02, 1.34, -1.62], [tx + .03, 1.52, -1.60], [tx + .09, 1.62, -1.36], [tx + .10, 1.60, -1.02], [tx + .10, 1.58, -.80]], .028, 40, 10), M.stahl);
      T(zylX(.05, .09, 6).rotateZ(Math.PI / 2), M.messing, m4(tx + .02, 1.39, -1.62));
      T(new THREE.CylinderGeometry(.055, .055, .08, 6), M.messing, m4(tx + .10, 1.58, -.87, Math.PI / 2));
      T(rohr([[tx, .98, -1.62], [tx, .66, -1.58], [tx, .34, -1.34], [tx, .16, -1.12], [tx, .12, -.96]], .05, 36, 12), M.stahl);
      T(kasten(.17, .12, .05, .02), M.alud, m4(tx, .12, -1.02));
      T(kasten(.09, .10, .62, .02, 2), M.alud, m4(tx + .16, .86, -1.18, -.35));
      /* Hosenrohr mit Kat */
      const hx = tx - .86;
      bund([tx - .555, 1.16, -1.62], [1, 0, 0], .20, M.stahl, .05, .06);
      T(rohr([[tx - .50, 1.16, -1.62], [tx - .64, 1.15, -1.62], [tx - .79, 1.03, -1.58], [hx, .80, -1.50], [hx, .52, -1.41], [hx, .30, AZ], [hx, -.40, AZ], [hx - .02, -.70, AZ], [hx - .13, -.95, AZ], [hx - .38, AY, AZ], [hx - .75, AY, AZ]], .182, 90, 28), M.abgas);
      T(aufRohr(dreh([[.18, -.44], [.20, -.44], [.285, -.30], [.29, -.28], [.29, .28], [.285, .30], [.20, .44], [.18, .44]], 48), [hx, -.04, AZ], [0, 1, 0]), M.abgas, 0, this.kats);
      for (const y of [-.27, .19]) T(aufRohr(dreh([[.285, 0], [.312, .01], [.312, .07], [.285, .08]], 48), [hx, y - .04, AZ], [0, 1, 0]), M.stahl, 0, this.kats);
      T(new THREE.CylinderGeometry(.035, .035, .16, 6), M.messing, m4(hx, .02, AZ - .33, Math.PI / 2), this.kats);
      /* Ansaugschlauch zum gemeinsamen Luftrohr */
      T(rohr([[tx + .73, 1.16, -1.62], [tx + .90, 1.16, -1.62], [tx + 1.06, 1.06, -1.65], [tx + 1.12, .80, -1.72], [tx + 1.12, .34, -1.84], [tx + 1.18, -.10, -1.94], [tx + 1.36, -.34, -1.975], [tx + 1.62, IY, IZ]], .24, 60, 28), M.kunst);
      schelle([tx + .78, 1.16, -1.62], [1, 0, 0], .24);
      for (let i = 0; i < 5; i++) bund([tx + 1.12, .74 - i * .075, -1.735 - i * .0196], [0, 1, .26], .235, M.gummi, .034, .02);
      /* Ladeluft: aus der Schnecke nach unten ins gemeinsame Druckrohr */
      T(rohr([oP(-.05), oP(.14), [vx + .03, .40, -2.02], [vx + .14, .25, -2.16], [vx + .38, LY, LZ], [vx + .70, LY, LZ]], .15, 44, 24), M.matt);
      schelle(oP(.03), [0, O.dy, O.dz], .172);
      T(aufRohr(dreh([[.17, -.09], [.185, -.08], [.185, .08], [.17, .09]], 36), oP(.05), [0, O.dy, O.dz]), M.gummi);
      this.teile += 6;
    }
    /* Auspuff: beide Hosenrohre in ein Rohr, Wellrohr, Flansch, Endrohr nach hinten */
    {
      const xf = 1.38 - .86, xr = -1.38 - .86;
      T(rohr([[xf - .6, AY, AZ], [xf - 1.6, AY, AZ], [xr - .3, AY, AZ], [xr - .8, AY, AZ]], .182, 40, 28), M.abgas);
      T(aufRohr(dreh([[.18, -.22], [.20, -.21], [.245, .02], [.245, .24], [.20, .30]], 44), [xr - .62, AY, AZ], [-1, 0, 0]), M.abgas);
      T(rohr([[xr - .7, AY, AZ], [xr - 1.4, AY, AZ], [xr - 2.35, AY, AZ]], .215, 30, 30), M.abgas);
      balg([xr - 1.16, AY, AZ], [1, 0, 0], .215, .46, M.stahl);
      for (const x of [xr - 1.62, xr - 1.68]) {
        bund([x, AY, AZ], [1, 0, 0], .21, M.gusseisen, .045, .10);
      }
      for (const y of [-1, 1]) T(zylX(.035, .2, 6), M.messing, m4(xr - 1.65, AY + y * .27, AZ));
      T(aufRohr(dreh([[.20, -.16], [.255, -.15], [.265, -.12], [.265, .17], [.25, .185], [.235, .17], [.232, -.05], [.001, -.06]], 48), [xr - 2.28, AY, AZ], [-1, 0, 0]), M.stahl);
      this.endrohr = new THREE.Vector3(xr - 2.45, AY, AZ);
      T(kasten(.05, .30, .40, .02), M.alud, m4(xf - 1.75, AY + .17, AZ + .24));
    }
    /* gemeinsames Luftrohr mit offenem Kegelfilter vorne */
    {
      T(rohr([[-.05, IY, IZ], [.8, IY, IZ], [2.0, IY, IZ], [3.14, IY, IZ]], .235, 60, 28), M.kunst);
      for (const x of [.55, 1.75]) {
        bund([x, IY, IZ], [1, 0, 0], .23, M.schwarz, .10, .03);
      }
      schelle([3.06, IY, IZ], [1, 0, 0], .245, M.glut);
      const n = 44, v = [], ix = [];
      for (let e = 0; e < 2; e++) for (let i = 0; i <= n * 2; i++) {
        const a = i / (n * 2) * TAU, r = (e ? .30 : .41) - (i % 2 ? .045 : 0);
        v.push(e * .68, Math.cos(a) * r, Math.sin(a) * r);
        if (!e && i < n * 2) {
          const q = n * 2 + 1;
          ix.push(i, i + 1, i + q, i + 1, i + 1 + q, i + q);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
      g.setIndex(ix);
      const fl = g.toNonIndexed();
      fl.computeVertexNormals();
      T(fl, M.filter, m4(3.16, IY, IZ));
      T(achseX(dreh([[.22, -.06], [.42, -.05], [.43, 0], [.42, .035], [.36, .04]], 48)), M.schwarz, m4(3.16, IY, IZ));
      T(achseX(dreh([[.24, -.04], [.31, -.03], [.32, .0], [.30, .04], [.20, .05], [.18, .02], [.001, .02]], 48)), M.matt, m4(3.86, IY, IZ));
      T(kasten(.05, .52, .30, .02), M.alud, m4(2.55, IY + .10, IZ + .52, .9));
    }
    /* gemeinsames Druckrohr, Abblasventil, Ladeluftkühler unten vor dem Motor */
    {
      const KX = 3.46, KY = -1.25, r = .165;
      T(rohr([[-.55, LY, LZ], [.6, LY, LZ], [1.8, LY, LZ], [2.42, LY, LZ], [2.66, LY - .07, LZ - .10], [2.78, LY - .36, LZ - .24], [2.80, -.72, -2.44], [2.86, -1.05, -2.36], [3.08, -1.22, -2.10], [3.36, KY, -1.82], [KX, KY, -1.62], [KX, KY, -1.46]], r, 120, 26), M.matt);
      for (const [p, d] of [[[.25, LY, LZ], [1, 0, 0]], [[2.80, -.62, -2.44], [0, 1, 0]]]) {
        T(aufRohr(dreh([[r, -.15], [r + .022, -.14], [r + .022, .14], [r, .15]], 36), p, d), M.gummi);
        for (const u of [-.10, .10]) schelle(p.map((x, i) => x + d[i] * u), d, r + .018);
      }
      T(new THREE.CylinderGeometry(.075, .075, .22, 24), M.matt, m4(1.02, LY + .22, LZ));
      T(new THREE.CylinderGeometry(.15, .15, .035, 40), M.stahl, m4(1.02, LY + .27, LZ));
      T(dreh([[.001, .19], [.07, .19], [.10, .17], [.125, .12], [.125, -.08], [.10, -.10], [.001, -.10]], 44), M.alu, m4(1.02, LY + .385, LZ));
      T(new THREE.CylinderGeometry(.13, .13, .035, 44), M.glut, m4(1.02, LY + .44, LZ));
      T(new THREE.CylinderGeometry(.03, .03, .07, 16), M.messing, m4(1.02, LY + .60, LZ));
      T(rohr([[1.02, LY + .62, LZ], [1.02, LY + .74, LZ + .03], [1.10, LY + .84, LZ + .18], [1.30, LY + .98, LZ + .36], [1.52, 1.32, -1.96]], .018, 30, 8), M.gummi);
      T(new THREE.CylinderGeometry(.06, .075, .16, 24), M.matt, m4(1.02, LY + .33, LZ - .15, Math.PI / 2));
      for (const [s, gr, a, d, q] of [[-1, A, M.alu, M.alud, M.schwarz], [1, VO, F.alu, F.alud, F.schwarz]]) {
        const st = gr === A ? M.matt : F.matt;
        T(new THREE.BoxGeometry(.40, .66, 1.24), q, m4(KX, KY, s * .62), gr);
        for (let i = 0; i < 7; i++) T(new THREE.BoxGeometry(.46, .028, 1.26), st, m4(KX, KY - .33 + i * .11, s * .63), gr);
        for (let i = 0; i < 44; i++) for (const x of [-.215, .215]) T(new THREE.BoxGeometry(.012, .66, .010), a, m4(KX + x, KY, s * (.02 + i * .0275)), gr, i ? 0 : 1);
        T(kasten(.50, .76, .30, .10, 5), d, m4(KX, KY, s * 1.36), gr);
        T(new THREE.BoxGeometry(.48, .03, 1.24), a, m4(KX, KY + .355, s * .62), gr);
        T(new THREE.BoxGeometry(.48, .03, 1.24), a, m4(KX, KY - .355, s * .62), gr);
        T(kasten(.05, .62, .14, .015, 1), d, m4(KX - .21, KY + .60, s * .80), gr);
        T(kasten(.24, .05, .14, .015, 1), d, m4(KX - .11, KY + .375, s * .80), gr);
        T(zylX(.04, .05, 6), gr === A ? M.stahl : F.stahl, m4(KX - .17, KY + .80, s * .80), gr);
      }
      bund([KX, KY, -1.51], [0, 0, 1], r, M.stahl, .05, .04);
      T(rohr([[KX, KY, 1.46], [KX, KY + .01, 1.66], [KX, KY + .16, 1.92], [KX, -.70, 2.02], [KX - .02, .4, 2.04], [KX - .04, 1.7, 2.0], [KX - .06, 2.48, 1.90], [KX - .16, 2.84, 1.78], [KX - .36, 2.95, 1.75], [2.84, 2.95, 1.75]], .20, 110, 28), F.matt, 0, VO);
      for (const y of [-.2, 1.5]) {
        T(new THREE.CylinderGeometry(.225, .225, .30, 40), F.gummi, m4(KX - .02, y, 2.03), VO);
        for (const u of [-.11, .11]) T(new THREE.CylinderGeometry(.235, .235, .04, 40), F.stahl, m4(KX - .02, y + u, 2.03), VO);
      }
      this.kuehler = [KX, KY];
    }
    /* Ansaugbrücke und Drosselklappe (vorne, z > 0, wird weggeschnitten) */
    T(kasten(5.1, .72, .62, .28, 8), F.alud, m4(0, 2.95, 1.75), VO);
    for (let i = 0; i < 6; i++) {
      T(rohr([[X(i), 2.95, 1.50], [X(i), 2.86, 1.25], [X(i), 2.68, 1.02], [X(i), 2.60, .82]], .165, 30, 22), F.alud, 0, VO);
      T(kasten(.42, .4, .05, .04), F.alu, m4(X(i), 2.60, .89), VO);
      T(kasten(.045, .66, .05, .02, 2), F.alud, m4(X(i), 2.95, 2.06), VO);
      T(rohr([[X(i) + .2, 2.96, .98], [X(i) + .2, 2.80, .92], [X(i) + .2, 2.68, .84]], .045, 12, 12), F.stahl, 0, VO);
    }
    T(rohr([[-2.5, 2.98, .99], [2.6, 2.98, .99]], .05, 6, 16), F.stahl, 0, VO);
    T(zylX(.27, .34, 44), F.matt, m4(2.66, 2.95, 1.75), VO);
    T(kasten(.10, .62, .62, .06), F.alu, m4(2.80, 2.95, 1.75), VO);
    T(zylX(.30, .06, 44), F.stahl, m4(2.90, 2.95, 1.75), VO);
    T(kasten(.22, .26, .20, .04), F.schwarz, m4(2.72, 2.62, 1.86), VO);
    /* Ölfiltermodul mit Kühlerplatten, Klimakompressor: beide sitzen am Block */
    T(kasten(1.25, .36, .34, .05), F.alud, m4(.85, 1.02, .97), VO);
    for (let i = 0; i < 6; i++) T(kasten(.56, .035, .46, .012, 1), F.matt, m4(1.16, 1.24 + i * .055, 1.05), VO);
    T(new THREE.CylinderGeometry(.235, .235, .62, 44), F.schwarz, m4(.46, .62, 1.22), VO);
    T(new THREE.CylinderGeometry(.26, .26, .08, 44), F.alud, m4(.46, .94, 1.22), VO);
    T(kasten(.40, .16, .42, .04), F.alud, m4(.46, 1.02, 1.12), VO);
    T(new THREE.CylinderGeometry(.08, .08, .08, 6), F.stahl, m4(.46, .28, 1.22), VO);
    T(zylX(.33, .60, 44), F.alud, m4(2.42, .98, 1.18), VO);
    for (let i = 0; i < 5; i++) T(zylX(.345, .03, 44), F.matt, m4(2.20 + i * .11, .98, 1.18), VO);
    T(zylX(.24, .20, 40), F.schwarz, m4(2.80, .98, 1.18), VO);
    for (const [x, y] of [[2.24, 1.24], [2.60, 1.24], [2.24, .72], [2.60, .72]]) T(kasten(.12, .13, .46, .03), F.alud, m4(x, y, 1.0), VO);
    /* Anbauteile auf der Auslassseite: Hitzeblech, Kabelbaum, Ölmessstab, Motorlager, Schrauben */
    for (const [, tx] of [[0, 1.38], [1, -1.38]]) {
      const b = laengs([[-.90, 2.74], [-1.06, 2.80], [-1.22, 2.72], [-1.40, 2.42], [-1.46, 2.18], [-1.42, 2.17], [-1.36, 2.40], [-1.19, 2.68], [-1.05, 2.755], [-.90, 2.70]], 2.3, .006);
      T(b, M.blech, m4(tx));
      for (const s of [-1, 1]) T(laengs([[-.90, 2.74], [-1.06, 2.80], [-1.22, 2.72], [-1.40, 2.42], [-1.46, 2.18], [-1.30, 2.30], [-1.12, 2.44], [-.90, 2.50]], .02, .004), M.blech, m4(tx + s * 1.15));
      for (const x of [-.85, -.28, .28, .85]) {
        T(new THREE.CylinderGeometry(.055, .055, .02, 20), M.stahl, m4(tx + x, 2.79, -1.02, -.32));
        T(new THREE.CylinderGeometry(.035, .035, .06, 6), M.stahl, m4(tx + x, 2.81, -1.025, -.32));
      }
      for (let i = -2; i < 3; i++) T(laengs([[-1.10, 2.80], [-1.24, 2.735], [-1.42, 2.42], [-1.40, 2.41], [-1.22, 2.71], [-1.09, 2.775]], .05, .006), M.stahl, m4(tx + i * .42));
    }
    for (let i = 0; i < 14; i++) {
      T(new THREE.CylinderGeometry(.04, .04, .05, 6), M.stahl, m4(-2.7 + i * .415, DECK + .70, -.80, .5));
      T(new THREE.CylinderGeometry(.035, .035, .05, 6), M.stahl, m4(-2.7 + i * .415, .72, -.86, Math.PI / 2));
    }
    T(rohr([[2.75, 2.86, -.92], [1.2, 2.93, -.95], [-.6, 2.92, -.95], [-2.4, 2.88, -.93], [-2.8, 2.5, -.95], [-2.82, 1.6, -.92]], .045, 90, 10), M.gummi);
    for (let i = 0; i < 9; i++) T(zylX(.058, .05, 14), M.schwarz, m4(2.3 - i * .58, 2.915, -.95));
    T(rohr([[-.05, 3.0, -.98], [-.02, 2.2, -1.02], [.02, 1.2, -1.05], [.02, .2, -1.02]], .022, 40, 8), M.stahl);
    T(new THREE.TorusGeometry(.075, .02, 8, 24), M.glut, m4(-.05, 3.08, -.98));
    T(kasten(.62, .46, .22, .05), M.alud, m4(0, .42, -1.10));
    T(new THREE.CylinderGeometry(.13, .13, .16, 32), M.gummi, m4(0, .42, -1.26, Math.PI / 2));
    T(new THREE.CylinderGeometry(.06, .06, .3, 6), M.stahl, m4(0, .42, -1.30, Math.PI / 2));
    this.teile += 6;
    /* Stichflamme am Endrohr: innen blau, aussen orange, bei jedem Knaller neu verwirbelt */
    {
      const g = new THREE.PlaneGeometry(2.3, 1.1, 1, 1).translate(-.95, 0, 0),
        kreuz = mergeGeometries([g, g.clone().rotateX(Math.PI / 2), g.clone().rotateX(Math.PI / 4), g.clone().rotateX(-Math.PI / 4)]);
      const f = this.flamme = new THREE.Mesh(kreuz, new THREE.ShaderMaterial({
        uniforms: { k: { value: 0 }, t: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: 'varying vec2 u; void main(){ u=vec2(-position.x/1.9,length(position.yz)/.5*sign(uv.y-.5)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 u; uniform float k,t; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float x=u.x/(.35+.75*k), w=.10+.34*sin(min(1.,max(x,0.))*2.6)*(.6+.4*k), q=n(vec2(u.x*5.-t*34.,u.y*3.))*.6+n(vec2(u.x*11.-t*52.,u.y*7.+3.))*.4; float d=abs(u.y+(q-.5)*.30*x)/w, a=smoothstep(1.,.15,d)*smoothstep(1.05,.35,x+(q-.5)*.5)*step(-.02,u.x); vec3 c=mix(vec3(1.,.30,.05),vec3(1.,.78,.38),smoothstep(.75,.1,d))*2.6; c=mix(vec3(.25,.45,1.)*2.2,c,smoothstep(.02,.30,x)); float r=exp(-dot(vec2(u.x-.25,u.y*.5),vec2(u.x-.25,u.y*.5))*7.); gl_FragColor=vec4((c*a+vec3(1.,.36,.10)*r*.30*smoothstep(1.,.6,abs(u.y))*smoothstep(-.12,.05,u.x))*min(1.6,k*2.6),1.); }'
      }));
      f.position.copy(this.endrohr);
      f.visible = false;
      f.frustumCulled = false;
      f.renderOrder = 9;
      A.add(f);
    }
    fertig();
    await luft();
    for (const o of [this.kol, this.ple, this.bol, this.vent, this.fed, this.tel, this.kett]) {
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      A.add(o);
    }
    /* Gas im Brennraum: vier Takte, vier Farben */
    this.gasM = new THREE.InstancedBufferAttribute(new Float32Array(6 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const gg = new THREE.CylinderGeometry(.405, .405, 1, 40, 1);
    gg.setAttribute('gas', this.gasM);
    this.gas = new THREE.InstancedMesh(gg, new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 gas; varying vec4 g; varying vec3 p,w; void main(){ g=gas; p=position; vec4 q=modelMatrix*instanceMatrix*vec4(position,1.); w=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
      fragmentShader: 'varying vec4 g; varying vec3 p,w; uniform float t; float h(vec3 q){ return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5); } float n(vec3 q){ vec3 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); } void main(){ float a=g.a*(.45+.9*n(w*9.+vec3(0.,-t*5.,t*2.))); a*=smoothstep(-.5,-.38,p.y)*.6+.4; gl_FragColor=vec4(g.rgb*a,1.); }'
    }), 6);
    this.gas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.gas.frustumCulled = false;
    this.gas.renderOrder = 8;
    A.add(this.gas);
    /* Werkhalle: Lichtröhren in der Tiefe und ihr Spiegelbild auf dem polierten Boden. Beides rechnet dieselbe Funktion aus der Blickrichtung */
    const HALLE = 'uniform float breit; vec3 halle(vec3 d, float weich){ float a=(atan(d.x,d.z)/6.28318+.5)*16., i=floor(a), f=a-i-.5, y=d.y/max(length(d.xz),1e-3), h=fract(sin(i*12.99+1.)*43758.5), b=mix(.030,.060,h)+weich*.10; float r=exp(-f*f/(b*b)), s=exp(-f*f*9.), l=smoothstep(-.12-weich*.2,.03,y)*smoothstep(.62+weich,.40,y); vec3 t=h>.70?vec3(1.,.40,.13):vec3(.52,.76,1.); vec3 c=mix(vec3(.0060,.0080,.0110),vec3(.0190,.0260,.0340),smoothstep(-.3,.5,y))+t*l*(r*.95*(1.-weich*.45)+s*.070)*step(.12,h); float q=exp(-pow((y-.56)/(.012+weich*.06),2.))*(.6+.4*sin(a*3.)); return c+vec3(.60,.80,1.)*q*.035; }';
    this.uH = { breit: { value: 1 } };
    const hl = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.uH,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec3 d; varying vec4 s; void main(){ vec4 w=modelMatrix*vec4(position,1.); d=w.xyz-cameraPosition; s=projectionMatrix*viewMatrix*w; gl_Position=s; }',
      fragmentShader: `varying vec3 d; varying vec4 s; ${HALLE} void main(){ vec3 c=halle(normalize(d),0.); c*=mix(1.,mix(.42,1.,smoothstep(-.70,.05,s.x/s.w)),breit); gl_FragColor=vec4(c,1.); }`
    }));
    hl.frustumCulled = false;
    hl.renderOrder = -100;
    S.add(hl);
    /* Boden mit weichem Schatten */
    const bod = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.uH,
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 q; varying vec3 w; varying vec4 s; void main(){ q=position.xz; w=(modelMatrix*vec4(position,1.)).xyz; s=projectionMatrix*viewMatrix*vec4(w,1.); gl_Position=s; }',
      fragmentShader: `varying vec2 q; varying vec3 w; varying vec4 s; ${HALLE} void main(){ vec2 d=max(abs(q)-vec2(2.6,.7),0.); float sch=exp(-dot(d,d)*.55), r=length(q); vec3 e=normalize(w-cameraPosition); float f=.16+.84*pow(1.-abs(e.y),3.); vec3 c=halle(vec3(e.x,-e.y,e.z),.30)*f*1.25+vec3(.030,.042,.054)*exp(-r*r*.022); vec2 g=abs(fract(q*.33)-.5); c*=1.-.35*smoothstep(.492,.5,max(g.x,g.y)); c*=mix(1.,mix(.42,1.,smoothstep(-.70,.05,s.x/s.w)),breit)*(1.-sch*.86); gl_FragColor=vec4(c,smoothstep(28.,12.,r)); }`
    }));
    bod.position.y = -1.75;
    bod.renderOrder = -50;
    S.add(bod);
    this.w = 0;
    this.uml = 900;
    this.gasw = 0;
    this.lade = 0;
    this.heiss = .12;
    this.lauf = 0;
    this.dof = { focus: 14, ap: 0, max: 12 };
    this.V = new THREE.Vector3();
    this.D = new THREE.Object3D();
    this.ui();
    this.el.querySelectorAll('[data-motorteile]').forEach((e) => (e.textContent = zahl(this.teile)));
    this.stelle(0);
  }
  ui() {
    const el = this.el,
      $ = (q) => el.querySelector(q),
      $$ = (q) => [...el.querySelectorAll(q)],
      b = this.gb = $('[data-gas]'),
      E = this.E = { stage: 0, druck: 1.7, grenze: 7200, ventil: 0, schubab: true, klappe: false, hart: true, launch: false, schnitt: true };
    this.anz = $('[data-uml]');
    this.balken = $('[data-balken]');
    this.taktanz = $('[data-takt]');
    this.tD = $('[data-bar]');
    this.tP = $('[data-ps]');
    this.tM = $('[data-nm]');
    this.feld = $('[data-kurve]');
    this.erkl = $('[data-erklaer]');
    /* Gas geben. Wer den Knopf hält und dabei zieht, dreht den Motor */
    const an = (v) => {
      this.gibt = v;
      b.classList.toggle('an', v);
    };
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture?.(e.pointerId);
      an(true);
    });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(k, () => an(false));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        an(true);
      }
    });
    b.addEventListener('keyup', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        an(false);
      }
    });
    this.dreh = this.kipp = this.dv = 0;
    const Z = new Map(), los = (e) => {
      Z.delete(e.pointerId);
      if (!Z.size) el.classList.remove('dreht');
    };
    el.addEventListener('pointerdown', (e) => {
      if (this.frei < .5 || (!e.target.closest('[data-gas]') && e.target.closest('button,a,input,label,summary,.steuer'))) return;
      Z.set(e.pointerId, [e.clientX, e.clientY]);
      el.classList.add('dreht');
      if (e.pointerType === 'mouse' && !e.target.closest('[data-gas]')) e.preventDefault();
    });
    addEventListener('pointermove', (e) => {
      const z = Z.get(e.pointerId);
      if (!z) return;
      const dx = e.clientX - z[0], dy = e.clientY - z[1];
      Z.set(e.pointerId, [e.clientX, e.clientY]);
      const k = 5.2 / Math.min(innerWidth, 1500);
      this.dreh -= dx * k;
      this.dv = -dx * k * 60;
      this.kipp = clamp(this.kipp + (e.pointerType === 'touch' && !e.target.closest?.('[data-gas]') ? 0 : dy * k * .5), -.30, .75);
    }, { passive: true });
    addEventListener('pointerup', los);
    addEventListener('pointercancel', los);
    this.zieht = Z;
    /* Steuergerät */
    const sag = (k) => {
      if (this.erkl) this.erkl.textContent = ue(k);
    },
      zeig = () => {
        $$('[data-stage]').forEach((x) => x.setAttribute('aria-pressed', +x.dataset.stage === E.stage));
        $$('[data-ventil]').forEach((x) => x.setAttribute('aria-pressed', +x.dataset.ventil === E.ventil));
        $$('[data-schalter]').forEach((x) => x.setAttribute('aria-pressed', !!E[x.dataset.schalter]));
        for (const [n, w] of [['druck', zahl(E.druck, 1) + ' bar'], ['grenze', zahl(E.grenze) + ' ' + ue('U/min')]]) {
          const r = $(`[data-${n}]`);
          r.value = E[n];
          r.style.setProperty('--v', (E[n] - r.min) / (r.max - r.min) * 100 + '%');
          r.setAttribute('aria-valuetext', w);
          $(`[data-${n}wert]`).textContent = w;
        }
        this.kats.visible = E.stage < 2;
        this.kennfeld();
      };
    $$('[data-stage]').forEach((x) => x.addEventListener('click', () => {
      const i = E.stage = +x.dataset.stage, S = STUFEN[i];
      Object.assign(E, { druck: S.druck, grenze: S.grenze });
      sag(S.text);
      zeig();
    }));
    $('[data-druck]').addEventListener('input', (e) => {
      E.druck = +e.target.value;
      sag(E.druck > STUFEN[E.stage].sicher ? 'Zu viel für diese Stage: Das Gemisch klopft, also zündet von selbst. Das Steuergerät nimmt Leistung weg, damit kein Kolben schmilzt.' : 'Mehr Ladedruck heisst mehr Luft im Zylinder. Mehr Luft verbrennt mehr Benzin, das gibt Drehmoment.');
      zeig();
    });
    $('[data-grenze]').addEventListener('input', (e) => {
      E.grenze = +e.target.value;
      sag('Hier macht das Steuergerät Schluss. Höher drehen bringt oben nur Leistung, wenn die Lader noch genug Luft liefern.');
      zeig();
    });
    const TXT = {
      schubab: ['Beim Loslassen spritzt der Motor kein Benzin mehr ein. Leise, sparsam, so fährt jeder Serienwagen.', 'Beim Loslassen fliesst weiter Benzin. Es brennt erst im heissen Auspuff, darum knallt und flammt es.'],
      klappe: ['Der Schall umgeht den Schalldämpfer. Du hörst jeden einzelnen Zylinder.', 'Der Weg führt durch den Schalldämpfer. Er schluckt die hohen Töne.'],
      hart: ['Am Limit setzt die Zündung ganz aus. Die Drehzahl fällt, steigt wieder, fällt: das typische Hämmern.', 'Am Limit schliesst nur kurz die Drosselklappe. Die Drehzahl bleibt fast ruhig stehen.'],
      launch: ['Für den Start aus dem Stand: Der Motor bleibt bei 4000 Umdrehungen, die Lader bauen trotzdem schon Druck auf.', 'Startprogramm aus. Es gilt wieder der normale Begrenzer.'],
      schnitt: ['Aufgeschnitten: Du siehst Kolben, Ventile und Kurbelwelle arbeiten.', 'Geschlossen: So sitzt er im Auto. Dreh ihn auf die Rückseite zu den Turbos.']
    };
    $$('[data-schalter]').forEach((x) => x.addEventListener('click', () => {
      const k = x.dataset.schalter;
      E[k] = !E[k];
      sag(TXT[k][E[k] ? 0 : 1]);
      zeig();
    }));
    $$('[data-ventil]').forEach((x) => x.addEventListener('click', () => {
      E.ventil = +x.dataset.ventil;
      sag(['Beim Loslassen fliesst der Überdruck zurück in den Ansaugweg. Fast lautlos, so macht es die Serie.', 'Der Überdruck zischt ins Freie. Das ist das bekannte Pssst beim Schalten.', 'Kein Ventil: Die Luft prallt an die geschlossene Drosselklappe und schlägt durch den Verdichter zurück. Es flattert, und der Lader leidet.'][E.ventil]);
      zeig();
    }));
    const st = $('.steuer');
    if (st && (innerWidth < 760 || innerHeight < 640)) st.open = false;
    new ResizeObserver(() => this.kennfeld()).observe(this.feld);
    zeig();
  }
  /* Drehmoment bei Volllast: Saugmotor-Kurve mal Füllung durch den Ladedruck */
  moment(u) {
    const E = this.E, S = STUFEN[E.stage], P = SAUG;
    let i = 0;
    while (i < P.length - 2 && u > P[i + 1][0]) i++;
    const f = clamp((u - P[i][0]) / (P[i + 1][0] - P[i][0])),
      na = lerp(P[i][1], P[i + 1][1], f),
      d = E.druck * smooth(S.spul[0], S.spul[1], u),
      klopf = Math.max(0, E.druck - S.sicher);
    return Math.min(S.nm, na * lerp(1, S.kopf, smooth(4500, 7000, u)) * (1 + .69 * d)) * (1 - Math.min(.5, klopf * .55));
  }
  /* Leistungskurve zeichnen: PS und Nm auf derselben Zahlenachse, Orange ist der Begrenzer und die Drehzahl gerade jetzt */
  kennfeld() {
    const c = this.feld;
    if (!c || !c.clientWidth) return;
    const w = c.clientWidth, h = c.clientHeight, q = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(w * q)) {
      c.width = Math.round(w * q);
      c.height = Math.round(h * q);
    }
    const g = (this.fg ??= c.getContext('2d')),
      E = this.E,
      X0 = 800,
      X1 = 9000,
      fx = (u) => (u - X0) / (X1 - X0) * w,
      fy = (v) => h - 16 - v / 1000 * (h - 30);
    this.kx = fx;
    this.ky = fy;
    const D = this.kd = [];
    let mp = [0, 0], mm = [0, 0];
    for (let u = X0; u <= E.grenze + 1; u += 100) {
      const m = this.moment(u), p = m * u / 7023.5;
      D.push([u, p, m]);
      if (p > mp[0]) mp = [p, u];
      if (m > mm[0]) mm = [m, u];
    }
    this.spitze = [mp[0], mm[0]];
    if (this.tP) {
      this.tP.textContent = zahl(Math.round(mp[0] / 5) * 5);
      this.tM.textContent = zahl(Math.round(mm[0] / 10) * 10);
    }
    const B = this.bild ??= document.createElement('canvas');
    B.width = c.width;
    B.height = c.height;
    const b = B.getContext('2d');
    b.setTransform(q, 0, 0, q, 0, 0);
    b.clearRect(0, 0, w, h);
    b.font = '500 11px "Mona Sans",sans-serif';
    b.fillStyle = '#8d9ba6';
    b.strokeStyle = 'rgba(214,230,240,.13)';
    b.lineWidth = 1;
    for (const v of [0, 500, 1000]) {
      b.beginPath();
      b.moveTo(0, fy(v));
      b.lineTo(w, fy(v));
      b.stroke();
    }
    for (let u = 2000; u <= 8000; u += 2000) {
      b.textAlign = 'center';
      b.fillText(zahl(u), fx(u), h - 2);
    }
    const zug = (k, f) => {
      b.strokeStyle = f;
      b.lineWidth = 2;
      b.lineJoin = 'round';
      b.beginPath();
      D.forEach((d, i) => b[i ? 'lineTo' : 'moveTo'](fx(d[0]), fy(d[k])));
      b.stroke();
    };
    zug(2, '#6db4ff');
    zug(1, '#e9f0f4');
    b.strokeStyle = '#ff7a48';
    b.setLineDash([3, 4]);
    b.lineWidth = 1.5;
    b.beginPath();
    b.moveTo(fx(E.grenze), 8);
    b.lineTo(fx(E.grenze), h - 16);
    b.stroke();
    b.setLineDash([]);
    this.nadel(true);
  }
  nadel(neu) {
    const c = this.feld, g = this.fg;
    if (!g || !this.bild) return;
    const u = clamp(this.uml || 860, 800, 9000);
    if (!neu && Math.abs(u - (this.nu || 0)) < 12 && this.nl === this.gibt) return;
    this.nu = u;
    this.nl = this.gibt;
    const q = c.width / c.clientWidth, m = this.moment(u);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(this.bild, 0, 0);
    g.setTransform(q, 0, 0, q, 0, 0);
    const x = this.kx(u);
    g.strokeStyle = 'rgba(255,122,72,.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, 8);
    g.lineTo(x, c.clientHeight - 16);
    g.stroke();
    for (const v of [m * u / 7023.5, m]) {
      g.fillStyle = '#ff7a48';
      g.strokeStyle = '#0a0e12';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, this.ky(v), 4.5, 0, TAU);
      g.fill();
      g.stroke();
    }
  }
  get lebt() { return this.gibt || this.uml > 1100; } // ruhige Darstellung: bewegt sich nur, solange jemand Gas gibt
  /* alle bewegten Teile auf Kurbelwinkel w (Grad) stellen */
  stelle(w) {
    const D = this.D, G = this.gasM.array, V = this.uV.value, T = this.tel, last = this.gasw;
    this.kw.rotation.x = w * GR;
    for (let i = 0; i < 6; i++) {
      const phi = mod(w - ZUEND[i], 720), a = phi * GR, py = kolben(a), s = Math.sin(a) * R / L, x = X(i);
      D.scale.set(1, 1, 1);
      D.rotation.set(0, 0, 0);
      D.position.set(x, py, 0);
      D.updateMatrix();
      this.kol.setMatrixAt(i, D.matrix);
      this.bol.setMatrixAt(i, D.matrix);
      D.position.set(x, Math.cos(a) * R, Math.sin(a) * R);
      D.rotation.set(-Math.asin(s), 0, 0);
      D.updateMatrix();
      this.ple.setMatrixAt(i, D.matrix);
      const y0 = py + .33, y1 = DECK + .10, ho = Math.max(.02, y1 - y0);
      D.position.set(x, (y0 + y1) / 2, 0);
      D.rotation.set(0, 0, 0);
      D.scale.set(1, ho, 1);
      D.updateMatrix();
      this.gas.setMatrixAt(i, D.matrix);
      const z = phi < 180 ? Math.exp(-phi / 48) * smooth(0, 10, phi) : 0, k = .55 + last * .75;
      V[i] = z * k * 2.6;
      let c;
      if (phi < 180) c = [lerp(1.0, 3.4, z), lerp(.16, 1.35, z), lerp(.02, .46, z), (.12 + z * 1.1) * k * (1 + last * 1.6)];
      else if (phi < 360) c = [.62, .20, .10, .11];
      else if (phi < 540) c = [.10, .42, .95, .20 * smooth(360, 410, phi)];
      else c = [lerp(.10, .75, (phi - 540) / 180), lerp(.42, .62, (phi - 540) / 180), .95, lerp(.20, .42, (phi - 540) / 180)];
      G.set(c, i * 4);
    }
    this.sitz.forEach((q, j) => {
      const l = hub(w - ZUEND[q.i], q.s > 0 ? EIN : AUS) * HUB,
        c = Math.cos(q.w),
        s = Math.sin(q.w),
        y = this.vb.y,
        z = q.s * this.vb.z;
      D.scale.set(1, 1, 1);
      D.rotation.set(q.w, 0, 0);
      D.position.set(q.x, y - c * l, z - s * l);
      D.updateMatrix();
      this.vent.setMatrixAt(j, D.matrix);
      const o = .72 - l;
      D.position.set(q.x, y + c * o, z + s * o);
      D.updateMatrix();
      T.setMatrixAt(j, D.matrix);
      const u = .36;
      D.position.set(q.x, y + c * u, z + s * u);
      D.scale.set(1, .335 - l, 1);
      D.updateMatrix();
      this.fed.setMatrixAt(j, D.matrix);
    });
    for (const g of this.nw) g.rotation.x = w * GR / 2;
    const n = this.kn, v = mod(w / 360 * 18, n);
    for (let i = 0; i < n; i++) {
      const f = mod((i + v) / n, 1) * 500, k = f | 0, p = this.ktab[k], q = this.ktab[Math.min(500, k + 1)];
      D.position.lerpVectors(p, q, f - k);
      D.rotation.set(Math.atan2(q.z - p.z, q.y - p.y), 0, 0);
      D.scale.set(1, 1, 1);
      D.updateMatrix();
      this.kett.setMatrixAt(i, D.matrix);
    }
    for (const o of [this.kol, this.ple, this.bol, this.gas, this.vent, this.fed, T, this.kett]) o.instanceMatrix.needsUpdate = true;
    this.gasM.needsUpdate = true;
    for (const r of this.rollen) r.g.rotation.x = w * GR * r.w;
  }
  update({ p, dt, t, pointer, stage, vis }) {
    /* Drehzahl: Gas, Ladedruck, Begrenzer, Schubbetrieb. Alles nach den Einstellungen am Steuergerät */
    const E = this.E,
      Sf = STUFEN[E.stage],
      G = this.gibt ? 1 : 0,
      gr = E.launch ? Math.min(4000, E.grenze) : E.grenze,
      kraft = Math.sqrt((this.spitze?.[0] || 510) / 510),
      klopf = G ? clamp((E.druck - Sf.sicher) * 1.6) : 0;
    this.gasw = damp(this.gasw, G, 14, dt);
    const voll = E.launch && G && this.uml > 3300 ? .8 : smooth(Sf.spul[0] + 300, Sf.spul[1] + 1400, this.uml);
    this.lade = damp(this.lade, G * voll, G ? Sf.eile : 6, dt);
    if (G && this.uml > gr) this.sperr = E.hart || E.launch ? .085 : .030;
    this.sperr = Math.max(0, (this.sperr || 0) - dt);
    const zug = G && !this.sperr;
    if (zug) this.uml += ((2600 + 3600 * this.lade * kraft) * smooth(gr + 1500, gr - 1800, this.uml) * 1.35 + 420) * dt;
    else this.uml = damp(this.uml, 860 + Math.sin(t * 2.3) * 14, G ? .9 : E.schubab ? 1.15 : .85, dt);
    this.uml = clamp(this.uml, 780, gr + 90);
    const n = clamp((this.uml - 860) / 6340, 0, 1.25), dr = this.lade * E.druck / 1.7;
    this.heiss = damp(this.heiss, clamp(.10 + dr * .92 + n * .20, 0, 1.12), this.lade > .3 ? .8 : .28, dt);
    this.uHeiss.value = this.heiss;
    stage.ton?.motor?.(vis > .4 && p > .015 && p < .995 ? 1 : 0, {
      uml: this.uml,
      gas: this.gasw,
      lade: dr,
      offen: E.klappe ? 1 : E.stage > 1 ? .5 : .2,
      kappe: this.sperr ? 1 : 0,
      schub: this.sperr ? (E.hart || E.launch ? .8 : 0) : E.schubab ? 0 : E.stage > 1 ? 1 : .6,
      ventil: E.ventil,
      klopf
    }, this.knall ??= (v) => {
      this.fl = Math.max(this.fl, v * (this.E.klappe || this.E.stage > 1 ? 1 : .5));
    });
    /* Flamme am Endrohr: mit Ton im Takt der Knaller, ohne Ton gewürfelt */
    this.sprit = G ? Math.min(1, (this.sprit || 0) + dt * .8) : (this.sprit || 0) * Math.exp(-dt / 1.3);
    if (!stage.ton?.an && this.sprit > .08 && ((this.sperr && (E.hart || E.launch)) || (!G && !E.schubab && this.uml > 1900)) && Math.random() < dt * 15 * this.sprit) this.knall(.25 + .75 * Math.random());
    this.fl = (this.fl || 0) * Math.exp(-dt * 13);
    const Fl = this.flamme;
    Fl.visible = this.fl > .015;
    if (Fl.visible) {
      Fl.material.uniforms.k.value = this.fl;
      Fl.material.uniforms.t.value = t;
    }
    if (this.tD) {
      const d = zahl(this.lade * E.druck, 1);
      if (d !== this.ld) this.tD.textContent = this.ld = d;
    }
    this.nadel();
    /* Bild läuft in Zeitlupe: Leerlauf 0.42, Vollgas 3.4 Umdrehungen pro Sekunde */
    this.w = mod(this.w + (lerp(150, 1240, clamp(n) ** .85)) * (reduce && !this.lebt ? 0 : dt), 720 * 9 * 91);
    this.stelle(this.w);
    for (const r of this.lader) r.rotation.x -= (6 + this.lade * 46 + n * 14) * dt;
    this.gas.material.uniforms.t.value = t;
    if (this.anz) {
      const z = Math.round(this.uml / 10) * 10, s = zahl(z);
      if (s !== this.ls) {
        this.ls = s;
        this.anz.textContent = s;
        this.balken.style.transform = `scaleX(${clamp(this.uml / 7200).toFixed(3)})`;
        this.balken.classList.toggle('rot', this.uml > 6900);
      }
    }
    /* Schnitt fährt durch, Kamera wandert von der Turboseite nach vorne zur Schnittseite */
    const frei = this.frei = smooth(.66, .74, p);
    if (!this.zieht.size) {
      this.dreh += this.dv * dt * frei;
      this.dv *= Math.exp(-dt * 3.2);
    }
    this.zu = damp(this.zu ?? 0, E.schnitt ? 0 : 1, 3.2, reduce ? 9 : dt);
    const c = smooth(.20, .40, p) * (1 - this.zu * frei), e = lerp(2.35, -.03, c);
    this.ebene.constant = e;
    this.uS.value = e;
    this.vorn.visible = e > 0;
    this.M.schnitt.visible = e < .5;
    const K = [[0, 2.62, .30, 19.4, -.1, .95, -.3], [.14, 2.30, .26, 19.2, .1, .9, -.3], [.27, .98, .20, 18.4, .2, .95, 0], [.42, .30, .15, 13.2, .1, 1.35, 0], [.52, .24, .10, 7.9, -1.05, 1.80, 0], [.62, -.16, .13, 7.9, -1.35, 1.78, 0], [.76, .92, .24, 19.4, -.4, .85, -.3], [1.01, 1.0, .25, 19.7, -.4, .85, -.3]];
    this.uH.breit.value = this.breit ? 1 : 0;
    this.shift = lerp(.15, .19, frei);
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const a = K[i],
      b = K[i + 1],
      k = smooth(a[0], b[0], p),
      q = (j) => lerp(a[j], b[j], k),
      az = q(1) + pointer.x * lerp(.30, .16, frei) + Math.sin(t * .2) * .03 + this.dreh * frei,
      el = clamp(q(2) - pointer.y * lerp(.16, .06, frei) + this.kipp * frei, -.12, 1.2),
      d = q(3) * (this.breit ? 1 : lerp(1.92, 1.62, smooth(.27, .42, p) * (1 - frei))),
      rz = this.gasw * n * .008;
    this.V.set(q(4), q(5), q(6));
    this.camera.position.set(this.V.x + Math.sin(az) * Math.cos(el) * d + Math.sin(t * 71) * rz, this.V.y + Math.sin(el) * d + Math.sin(t * 83 + 1) * rz, this.V.z + Math.cos(az) * Math.cos(el) * d);
    this.camera.lookAt(this.V);
    this.motor.position.y = Math.sin(t * 57) * .0035 * (1 - n * .6);
    this.motor.rotation.x = -this.gasw * .012 * (1 - n * .5);
    const mk = smooth(.44, .52, p) * (1 - smooth(.62, .70, p));
    this.dof.focus = d - .4;
    this.dof.ap = lerp(7, 34, mk);
    this.dof.max = lerp(6, 15, mk);
  }
}
