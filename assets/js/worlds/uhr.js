/* 03 Mechanische Uhr: vollständig aus Code, läuft in Echtzeit, zerlegt sich beim Scrollen. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Welt } from '../core/welt.js';
import { studio } from '../core/buehne.js';
import { t as ue } from '../core/sprache.js';
import { rng, smooth, lerp, clamp, mobile, damp, luft } from '../core/util.js';

const TAU = Math.PI * 2;
/* Zahnrad mit Zykloidzähnen, Speichen und Fase */
function rad(z, r, dicke, { speichen = 5, nabe = .22, kranz = .80, tiefe = null, spitz = false } = {}) {
  const s = new THREE.Shape(), h = tiefe ?? r * TAU / z * .52, st = TAU / z;
  for (let i = 0; i < z; i++) { const a = i * st, p = spitz ? [[0, r - h], [.34, r], [.42, r], [.52, r - h * .9]] : [[0, r - h], [.20, r - h * .45], [.30, r - h * .08], [.40, r], [.50, r - h * .08], [.60, r - h * .45], [.80, r - h]]; for (const [f, q] of p) { const x = Math.cos(a + f * st) * q, y = Math.sin(a + f * st) * q; i || f ? s.lineTo(x, y) : s.moveTo(x, y); } }
  if (speichen) { const ri = r * kranz - h * .4, rn = r * nabe, b = r * .055; for (let k = 0; k < speichen; k++) { const a0 = k / speichen * TAU, a1 = (k + 1) / speichen * TAU, g = new THREE.Path(), w1 = b / ri, w0 = b / rn, n = 10; for (let i = 0; i <= n; i++) { const a = lerp(a0 + w1, a1 - w1, i / n); i ? g.lineTo(Math.cos(a) * ri, Math.sin(a) * ri) : g.moveTo(Math.cos(a) * ri, Math.sin(a) * ri); } for (let i = 0; i <= n; i++) { const a = lerp(a1 - w0, a0 + w0, i / n); g.lineTo(Math.cos(a) * rn, Math.sin(a) * rn); } g.closePath(); s.holes.push(g); } }
  const f = Math.min(.008, dicke * .2), g = new THREE.ExtrudeGeometry(s, { depth: dicke - f * 2, bevelEnabled: true, bevelSize: f, bevelThickness: f, bevelOffset: -f, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, -dicke / 2 + f); return g;
}
const zyl = (r, h, n = 40, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, h, n); g.rotateX(Math.PI / 2); return g; };
const dreh = (p, n = 128) => { const g = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n); g.rotateX(Math.PI / 2); return g; };

/* Oberflächen: Genfer Streifen, Perlschliff, Kreisschliff als Normalmaps */
async function schliff(art, S = 512) {
  const H = new Float32Array(S * S), r = rng(3);
  if (art === 'genf') for (let y = 0; y < S; y++, (y & 31) || await luft()) for (let x = 0; x < S; x++) { const u = (x / S * 7) % 1; H[y * S + x] = (u - .5) * 3.2 + Math.sin((y / S + u * u * .18) * TAU * 90) * .10; }
  else if (art === 'perl') { H.fill(0); for (let j = 0; j < 9; j++, await luft()) for (let i = 0; i < 9; i++) { const cx = i / 8 * S, cy = j / 8 * S, R = S / 8 * .74; for (let y = Math.max(0, cy - R | 0); y < Math.min(S, cy + R); y++) for (let x = Math.max(0, cx - R | 0); x < Math.min(S, cx + R); x++) { const d = Math.hypot(x - cx, y - cy) / R; if (d < 1) H[y * S + x] = Math.sin(d * 40) * .34 + d * d * 1.6; } } }
  else for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) H[y * S + x] = r() * .6;
  const d = new Uint8Array(S * S * 4), at = (x, y) => H[((y + S) % S) * S + (x + S) % S];
  for (let y = 0; y < S; y++, (y & 31) || await luft()) for (let x = 0; x < S; x++) { let nx = at(x - 1, y) - at(x + 1, y), ny = at(x, y - 1) - at(x, y + 1); if (Math.abs(nx) > 2) nx = 0; const l = Math.hypot(nx, ny, 1), i = (y * S + x) * 4; d[i] = (nx / l * .5 + .5) * 255; d[i + 1] = (ny / l * .5 + .5) * 255; d[i + 2] = (1 / l * .5 + .5) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/* Zifferblatt: Sonnenschliff, Minuterie, Schrift */
function blatt() {
  const S = mobile ? 1024 : 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2); const R = S / 2;
  g.fillStyle = '#0f4166'; g.fillRect(-R, -R, S, S);
  g.lineCap = 'butt'; for (let i = 0; i < 300; i++) { const a = i / 300 * TAU, h = i % 5 === 0; if (i % 25 === 0) continue; g.save(); g.rotate(a); g.fillStyle = h ? '#dfe9ee' : 'rgba(200,216,225,.55)'; g.fillRect(-S * (h ? .0011 : .0006), -R * .962, S * (h ? .0022 : .0012), R * (h ? .034 : .018)); g.restore(); }
  g.fillStyle = '#e9f0f4'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `620 ${S * .027}px "Mona Sans"`; g.letterSpacing = `${S * .0015}px`; g.fillText('KAPPROMPT', 0, -R * .43); g.font = `450 ${S * .0155}px "Mona Sans"`; g.fillStyle = '#9fb2be'; g.fillText(ue('gerechnet, nicht gefertigt'), 0, -R * .362);
  g.save(); g.translate(0, R * .44); g.strokeStyle = 'rgba(200,216,225,.5)'; for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * TAU); g.lineWidth = S * (i % 15 ? .0009 : .0022); g.beginPath(); g.moveTo(0, -R * .185); g.lineTo(0, -R * (i % 5 ? .172 : .158)); g.stroke(); g.restore(); } g.fillStyle = '#c9d7df'; g.font = `560 ${S * .0165}px "Mona Sans"`; [['60', 0, -.128], ['15', .128, 0], ['30', 0, .128], ['45', -.128, 0]].forEach(([t, x, y]) => g.fillText(t, x * R, y * R)); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

export class Uhr extends Welt {
  async init() {
    await document.fonts.load('620 40px "Mona Sans"').catch(() => {});
    this.shift = .19; this.shiftY = .17; this.look = { exposure: 1.0, bloom: .16, radius: .5, threshold: 1.8, vig: .5, ca: .003 }; this.camera.fov = 24; this.camera.near = .3; this.camera.far = 60;
    this.grund(0x05080a, 0x0c1318, 0x1c2a33, .4, .15);
    const R = this.stage.renderer; this.scene.environment = studio(R, [[-5, 6, 5, 5, 2.4, 0xeaf3f8, 3.4], [6, 3, 5, 1.2, 7, 0xd5e6f0, 6], [-7, -2, 3, 1, 7, 0xbfd6e4, 3], [0, -7, 4, 8, 1.4, 0x8fa9b8, 2], [2, 2, -8, 10, 1.6, 0xcfe2ec, 7], [-3, -5, -7, 6, 1, 0xff9a6a, 4], [0, 0, 9, 1.4, 1.4, 0xffffff, 2.4]], 0x040608); this.scene.environmentIntensity = 1;
    const key = new THREE.SpotLight(0xf1f7fa, 230, 40, .42, .5, 2); key.position.set(-5, 7, 9); this.scene.add(key, key.target); if (!mobile) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 6; key.shadow.camera.far = 20; key.shadow.bias = -.0004; key.shadow.normalBias = .01; key.shadow.radius = 3; }
    const heck = this.heck = new THREE.SpotLight(0xf3f8fb, 0, 40, .5, .6, 2); heck.position.set(4, 7, -10); this.scene.add(heck, heck.target); const rim = new THREE.DirectionalLight(0x9cc4dc, 1.6); rim.position.set(6, -2, -6); this.scene.add(rim);
    const genf = await schliff('genf'), perl = await schliff('perl'), fein = await schliff('fein', 256); await luft();
    const P = (o) => new THREE.MeshPhysicalMaterial(o), tex = (t, r, rot = 0) => { const c = t.clone(); c.repeat.set(r, r); c.rotation = rot; c.needsUpdate = true; return c; };
    const M = this.M = {
      stahl: P({ color: 0xc3ccd2, metalness: 1, roughness: .13 }), matt: P({ color: 0xaab4bb, metalness: 1, roughness: .34, normalMap: tex(fein, 3), normalScale: new THREE.Vector2(.25, .25) }),
      messing: P({ color: 0xd9ae66, metalness: 1, roughness: .22 }), messingm: P({ color: 0xc99a52, metalness: 1, roughness: .36 }),
      platte: P({ color: 0x9aa5ad, metalness: 1, roughness: .27, normalMap: tex(perl, .42), normalScale: new THREE.Vector2(.5, .5) }), bruecke: P({ color: 0xb7c1c8, metalness: 1, roughness: .2, normalMap: tex(genf, .52, .5), normalScale: new THREE.Vector2(.34, .34) }),
      rubin: P({ color: 0xff2a3a, metalness: 0, roughness: .05, clearcoat: 1, emissive: 0x9c0414, emissiveIntensity: .75, envMapIntensity: 1.6 }), blau: P({ color: 0x1d4f9c, metalness: 1, roughness: .16 }), glut: P({ color: 0xff5a24, metalness: .1, roughness: .35, emissive: 0xff4a14, emissiveIntensity: .35 }),
      zeig: P({ color: 0xeaf0f3, metalness: .6, roughness: .34 }),
      dunkel: P({ color: 0x10161a, metalness: .9, roughness: .32 }), blatt: P({ map: blatt(), metalness: .42, roughness: .42, anisotropy: .85, anisotropyRotation: 0, clearcoat: .22, clearcoatRoughness: .1 }), lume: P({ color: 0xe8f3ee, roughness: .55, emissive: 0x9fe8d0, emissiveIntensity: .12 }), glas: P({ color: 0xffffff, metalness: 0, roughness: .02, transparent: true, opacity: .07, envMapIntensity: 1.1, depthWrite: false, clearcoat: 1 }), feder: P({ color: 0x7ea2c4, metalness: 1, roughness: .2, side: THREE.DoubleSide }),
    };
    // Sonnenschliff: Anisotropie radial
    M.blatt.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_ANISOTROPY\n{ vec2 q = vMapUv - .5; vec2 d = normalize(q + 1e-5); vec3 T = normalize(tbn[0]*d.x + tbn[1]*d.y); material.anisotropyT = T; material.anisotropyB = normalize(cross(normal, T)); }\n#endif'); };
    const W = this.uhr = new THREE.Group(); this.scene.add(W); this.lagen = []; this.teile = 0;
    // Lage: Gruppe mit Explosionsweg entlang der Achse
    const lage = (z, weg, ord = 0) => { const g = new THREE.Group(); g.position.z = z; W.add(g); this.lagen.push({ g, z, weg, ord }); return g; };
    const teil = (g, geo, m, x = 0, y = 0, z = 0, n = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = m !== M.glas; g.add(o); this.teile += n; return o; };

    /* Gehäuse */
    const geh = lage(0, 0); const gp = [[1.90, -.34], [1.99, -.34], [2.06, -.28], [2.10, -.12], [2.10, .12], [2.06, .24], [1.99, .27], [1.90, .27], [1.86, .2], [1.86, -.3], [1.90, -.34]]; teil(geh, dreh(gp, 180), M.matt);
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const s = new THREE.Shape(); s.moveTo(-.19, 0); s.lineTo(.19, 0); s.quadraticCurveTo(.18, .55, .12, .86); s.quadraticCurveTo(0, .95, -.12, .86); s.quadraticCurveTo(-.18, .55, -.19, 0); const e = new THREE.ExtrudeGeometry(s, { depth: .26, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 4, curveSegments: 14 }); e.translate(0, 0, -.2); const q = e.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setZ(i, q.getZ(i) - y * y * .28); } e.computeVertexNormals(); const l = teil(geh, toCreasedNormals(e, .5), M.stahl, sx * .98, sy * 1.74, 0); l.rotation.z = sy > 0 ? -sx * .14 : Math.PI + sx * .14; }
    const kr = new THREE.Group(); kr.position.set(2.1, 0, -.03); geh.add(kr); const kg = rad(34, .27, .24, { speichen: 0, tiefe: .024 }); kg.rotateY(Math.PI / 2); teil(kr, kg, M.stahl, .24); const kk = zyl(.13, .14, 24); kk.rotateY(Math.PI / 2); teil(kr, kk, M.stahl, .06); this.krone = kr;
    const lun = lage(.26, 1.15, 5); teil(lun, dreh([[1.76, .03], [1.80, .13], [1.86, .165], [1.97, .125], [2.04, .02], [2.03, -.01], [1.80, -.01], [1.76, .03]], 200), M.stahl);
    const glas = lage(.30, 1.75, 6); teil(glas, dreh([[0, .19], [.6, .185], [1.1, .165], [1.5, .13], [1.72, .09], [1.775, .05], [1.775, -.02], [1.7, -.02], [1.45, .03], [1.0, .065], [0, .09]], 128), M.glas); glas.children[0].renderOrder = 5;
    /* Blatt mit Indizes */
    const bl = lage(.12, .62, 4); const bg = new THREE.CircleGeometry(1.80, 160); teil(bl, bg, M.blatt, 0, 0, .021); teil(bl, zyl(1.80, .04, 128), M.dunkel);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, d = i % 3 === 0; if (i === 6) continue; for (const o of i === 0 ? [-.062, .062] : [0]) { const L = d ? .32 : .25, g = new RoundedBoxGeometry(i === 0 ? .085 : .075, L, .055, 3, .012), x = teil(bl, g, M.stahl, 0, 0, .045), l = teil(bl, new RoundedBoxGeometry(.036, L * .74, .01, 2, .004), M.lume, 0, 0, .075); for (const q of [x, l]) { const r = 1.50; q.position.x = Math.sin(a) * r + Math.cos(a) * o; q.position.y = Math.cos(a) * r - Math.sin(a) * o; q.rotation.z = -a; } } }
    teil(bl, new THREE.TorusGeometry(.355, .010, 8, 90), M.stahl, 0, -.79, .024);
    /* Zeiger */
    const ze = lage(.20, .92, 5), zeiger = (L, b, b2, dick, m, hinten = .22) => { const s = new THREE.Shape(); s.moveTo(-b * .55, -hinten); s.lineTo(b * .55, -hinten); s.lineTo(b, L * .12); s.lineTo(b2, L * .9); s.lineTo(0, L); s.lineTo(-b2, L * .9); s.lineTo(-b, L * .12); s.closePath(); if (b > .04) { const h = new THREE.Path(); h.moveTo(-b * .5, L * .26); h.lineTo(b * .5, L * .26); h.lineTo(b2 * .55, L * .82); h.lineTo(-b2 * .55, L * .82); h.closePath(); s.holes.push(h); } return new THREE.ExtrudeGeometry(s, { depth: dick, bevelEnabled: true, bevelSize: .008, bevelThickness: .012, bevelSegments: 2 }); };
    const voll = (L, b, b2) => { const s = new THREE.Shape(); s.moveTo(-b * .52, L * .25); s.lineTo(b * .52, L * .25); s.lineTo(b2 * .6, L * .83); s.lineTo(-b2 * .6, L * .83); return new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }); };
    this.hStd = new THREE.Group(); teil(this.hStd, zeiger(.98, .070, .045, .02, M.zeig), M.zeig); teil(this.hStd, voll(.98, .07, .045), M.lume, 0, 0, .008); teil(this.hStd, zyl(.10, .05, 32), M.stahl, 0, 0, .01); this.hMin = new THREE.Group(); this.hMin.position.z = .05; teil(this.hMin, zeiger(1.52, .055, .032, .02, M.zeig), M.zeig); teil(this.hMin, voll(1.52, .055, .032), M.lume, 0, 0, .008); teil(this.hMin, zyl(.085, .05, 32), M.stahl, 0, 0, .01); teil(this.hMin, zyl(.035, .03, 24), M.glut, 0, 0, .045);
    this.hSek = new THREE.Group(); this.hSek.position.set(0, -.79, -.035); teil(this.hSek, zeiger(.30, .011, .006, .008, M.glut, .09), M.glut); teil(this.hSek, zyl(.03, .03, 24), M.glut, 0, 0, .006); ze.add(this.hStd, this.hMin, this.hSek);

    /* Werk: Platine, Räderwerk, Brücken (von hinten sichtbar, deshalb negative z) */
    const pl = lage(-.02, .22, 3); const ps = new THREE.Shape(); ps.absarc(0, 0, 1.78, 0, TAU); const loch = (x, y, r) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, TAU, true); ps.holes.push(h); }; loch(-.72, -.98, .30); loch(1.0, .72, .13); loch(.05, -1.42, .09); loch(-1.38, .25, .09); const pg = new THREE.ExtrudeGeometry(ps, { depth: .10, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 90 }); pg.translate(0, 0, -.06); teil(pl, pg, M.platte);
    const Z = -.16; this.raeder = []; const steine = [], schrauben = [];
    const rader = (g, x, y, z, geo, m, ritzel, w, ph = 0) => { const q = new THREE.Group(); q.position.set(x, y, z); g.add(q); teil(q, geo, m); if (ritzel) teil(q, rad(ritzel[0], ritzel[1], .16, { speichen: 0, tiefe: ritzel[1] * .3 }), M.stahl, 0, 0, ritzel[2] || .06); teil(q, zyl(.022, .36, 14), M.stahl); this.raeder.push({ q, w, ph }); return q; };
    const rw = lage(Z, -.55, 2), rw2 = lage(Z - .04, -.95, 2);
    // Federhaus, Minutenrad, Kleinbodenrad, Sekundenrad, Ankerrad: Übersetzungen passend zum Sekundenrad = 1 U/min
    const fh = rader(rw, -.62, .82, 0, rad(96, .74, .12, { speichen: 0, tiefe: .035 }), M.messing, null, 1 / 27000); teil(fh, zyl(.66, .05, 80), M.messingm, 0, 0, -.075); teil(fh, zyl(.12, .1, 6), M.stahl, 0, 0, -.12);
    { const sp = [], n = 700; for (let i = 0; i <= n; i++) { const a = i / n * TAU * 8.5, r = .14 + .50 * (i / n); sp.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); } const G = new THREE.BufferGeometry(), v = [], ix = []; sp.forEach((p, i) => { v.push(p.x, p.y, -.035, p.x, p.y, .035); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }); G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.setIndex(ix); G.computeVertexNormals(); const f = teil(fh, G, M.feder, 0, 0, -.13); f.castShadow = false; }
    rader(rw2, 0, 0, 0, rad(80, .55, .05), M.messing, [14, .10], -1 / 3600); rader(rw, .60, -.36, .03, rad(75, .44, .045), M.messing, [10, .075], 1 / 450); rader(rw2, 0, -.79, .01, rad(70, .38, .045), M.messing, [10, .06], -1 / 60);
    const an = this.ankerrad = rader(rw, -.36, -1.22, .02, rad(20, .235, .035, { spitz: true, tiefe: .07, speichen: 4, kranz: .72 }), M.stahl, [8, .045], 0);
    // Aufzugsräder oben auf der Brücke
    // Anker
    const ak = this.anker = new THREE.Group(); ak.position.set(-.50, -1.02, Z - .02 - Z); { const s = new THREE.Shape(); s.moveTo(-.16, -.05); s.quadraticCurveTo(0, .045, .16, -.05); s.lineTo(.155, -.09); s.quadraticCurveTo(.03, -.02, .02, -.02); s.lineTo(.014, .20); s.lineTo(.04, .26); s.lineTo(.02, .265); s.lineTo(0, .235); s.lineTo(-.02, .265); s.lineTo(-.04, .26); s.lineTo(-.014, .20); s.lineTo(-.02, -.02); s.quadraticCurveTo(-.03, -.02, -.155, -.09); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 1 }); teil(ak, g, M.stahl); for (const x of [-.155, .155]) teil(ak, new THREE.BoxGeometry(.028, .07, .035), M.rubin, x, -.09, .012).rotation.z = x * 1.6; ak.rotation.z = .5; } rw.add(ak);
    // Unruh mit Spirale
    const ug = lage(Z - .10, -1.65, 1), un = this.unruh = new THREE.Group(); un.position.set(-.72, -.70, 0); ug.add(un); teil(un, dreh([[.40, -.035], [.455, -.035], [.455, .035], [.40, .035], [.40, -.035]], 120), M.messing); for (let k = 0; k < 3; k++) { const a = teil(un, new RoundedBoxGeometry(.42, .045, .03, 2, .008), M.messing); a.position.set(Math.cos(k * TAU / 3) * .21, Math.sin(k * TAU / 3) * .21, 0); a.rotation.z = k * TAU / 3; } for (let k = 0; k < 14; k++) { const a = (k + .5) / 14 * TAU, s = zyl(.021, .05, 12); s.rotateY(Math.PI / 2); const q = teil(un, s, M.messing, Math.cos(a) * .475, Math.sin(a) * .475); q.rotation.z = a; } teil(un, zyl(.05, .07, 24), M.stahl); teil(un, zyl(.016, .30, 12), M.stahl); teil(un, zyl(.022, .05, 12), M.rubin, .07, 0, .05);
    { const n = 520, v = new Float32Array((n + 1) * 6), ix = []; for (let i = 0; i < n; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } const G = this.spirale = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(v, 3).setUsage(THREE.DynamicDrawUsage)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(v.length), 3).setUsage(THREE.DynamicDrawUsage)); G.setIndex(ix); this.spN = n; const s = teil(ug, G, M.feder, -.72, -.70, -.075); s.frustumCulled = false; s.castShadow = false; }
    // Brücken als freie Formen
    const br = lage(Z - .19, -1.35, 1), form = (pts, dick, m, g, z = 0) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', .35), s = new THREE.Shape(c.getPoints(120).map((p) => new THREE.Vector2(p.x, p.y))), e = new THREE.ExtrudeGeometry(s, { depth: dick, bevelEnabled: true, bevelSize: .024, bevelThickness: .024, bevelSegments: 3 }); e.translate(0, 0, -dick); return teil(g, e, m, 0, 0, z); };
    const br1 = lage(Z - .20, -2.05, 0); form([[-1.55, .72], [-1.25, 1.18], [-.5, 1.58], [.25, 1.56], [.50, 1.22], [.32, .72], [.12, .28], [-.32, .22], [-.9, .30], [-1.42, .35]], .08, M.bruecke, br1); form([[.20, .22], [.62, .44], [1.22, .22], [1.36, -.36], [1.06, -1.02], [.42, -1.36], [-.06, -1.18], [-.16, -.76], [.12, -.42], [-.16, -.06]], .08, M.bruecke, br);
    form([[-1.62, -.18], [-1.40, -.10], [-.88, -.54], [-.58, -.58], [-.54, -.78], [-.76, -.88], [-1.08, -.78], [-1.52, -.52]], .06, M.bruecke, ug, -.13);
    const aufz = lage(Z - .33, -2.45, 0); { const a = new THREE.Group(); a.position.set(-.62, .82, 0); aufz.add(a); teil(a, rad(54, .42, .045, { speichen: 0, tiefe: .035 }), M.matt); teil(a, zyl(.13, .06, 48), M.stahl, 0, 0, -.03); this.raeder.push({ q: a, w: 1 / 27000, ph: 0 }); const b = new THREE.Group(); b.position.set(.04, 1.12, 0); aufz.add(b); teil(b, rad(38, .295, .045, { speichen: 0, tiefe: .035 }), M.matt); teil(b, zyl(.09, .06, 48), M.stahl, 0, 0, -.03); this.raeder.push({ q: b, w: -1 / 19000, ph: .05 }); }
    // Rubinlager und gebläute Schrauben
    const stein = (g, x, y, z, r = .062) => { teil(g, dreh([[r * 1.75, -.012], [r * 1.7, .014], [r * 1.05, .014], [r, .004], [r, -.012]], 40), M.messing, x, y, z); const q = teil(g, dreh([[r * .25, .01], [r * .42, -.008], [r * .98, .006], [r, -.02], [r * .25, -.02]], 32), M.rubin, x, y, z); q.scale.z = 1.4; };
    const schr = (g, x, y, z, r = .072, m = M.blau) => { const q = teil(g, zyl(r, .04, 32), m, x, y, z); const s = teil(g, new THREE.BoxGeometry(r * 1.9, r * .26, .012), M.dunkel, x, y, z - .0205, 0); s.rotation.z = x * 7 + y * 5; s.castShadow = false; };
    const rueck = -.112; [[0, 0], [.60, -.36], [0, -.79]].forEach(([x, y]) => stein(br, x, y, rueck)); stein(br, 0, -1.10, rueck, .045); stein(ug, -.72, -.70, -.222, .06); stein(pl, -.36, -1.22, -.085, .045); stein(pl, .60, -.36, -.085, .05);
    [[1.12, -.02], [.92, -.92], [.18, -1.18]].forEach(([x, y]) => schr(br, x, y, -.125)); [[-1.32, .62], [-.92, 1.28], [.30, 1.36], [.12, .46]].forEach(([x, y]) => schr(br1, x, y, -.125)); schr(ug, -1.40, -.32, -.235, .07); schr(aufz, -.62, .82, -.075, .09); schr(aufz, .04, 1.12, -.075, .07, M.stahl);
    /* Boden: Ring mit Glas */
    const bo = lage(-.36, -3.05, 0); teil(bo, dreh([[1.50, 0], [1.56, -.05], [1.84, -.05], [1.96, .02], [1.94, .06], [1.52, .05], [1.50, 0]], 180), M.stahl); teil(bo, dreh([[0, -.03], [1.52, -.01], [1.52, .02], [0, .0]], 90), M.glas); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; schr(bo, Math.cos(a) * 1.74, Math.sin(a) * 1.74, -.05, .06, M.stahl); }
    this.el.querySelectorAll('[data-teile]').forEach((e) => (e.textContent = this.teile));
    this.dof = { focus: 12, ap: 0, max: 15 }; this.zit = 0; this.v = new THREE.Vector3(); this.exp = 0; this.takt = 0;
  }
  spule(phi) { const n = this.spN, v = this.spirale.attributes.position.array, m = this.spirale.attributes.normal.array; for (let i = 0; i <= n; i++) { const f = i / n, a = f * TAU * 11.5 + phi * (1 - f), r = (.052 + .245 * f) * (1 + phi * .018 * Math.sin(f * 3.14)), c = Math.cos(a), s = Math.sin(a), k = i * 6; v[k] = v[k + 3] = c * r; v[k + 1] = v[k + 4] = s * r; v[k + 2] = -.02; v[k + 5] = .02; m[k] = m[k + 3] = c; m[k + 1] = m[k + 4] = s; } this.spirale.attributes.position.needsUpdate = this.spirale.attributes.normal.needsUpdate = true; }
  update({ p, dt, t, pointer, stage, vis }) {
    const now = new Date(), sek = now.getSeconds() + now.getMilliseconds() / 1000, tag = now.getHours() * 3600 + now.getMinutes() * 60 + sek;
    // 3 Hz: Sekundenzeiger rückt in Sechstelschritten
    const halb = Math.floor(tag * 6), u = tag * 6 - halb, sp = (halb + smooth(0, .28, u)) / 6;
    this.hStd.rotation.z = -tag / 43200 * TAU; this.hMin.rotation.z = -tag / 3600 * TAU; this.hSek.rotation.z = -sp / 60 * TAU;
    for (const r of this.raeder) if (r.w) r.q.rotation.z = (sp * r.w * TAU) % TAU + r.ph; this.ankerrad.rotation.z = (halb % 40 + smooth(0, .28, u)) / 40 * TAU;
    const sw = Math.sin(tag * 3 * TAU); this.unruh.rotation.z = sw * 2.5; this.spule(-sw * 2.5); this.anker.rotation.z = .5 + (Math.sin(tag * 3 * TAU + 1.57) > 0 ? .10 : -.10);
    if (halb !== this.takt) { this.takt = halb; if (p > .02 && vis > .5) stage.ton?.klick(halb % 2 ? 3900 : 3300, smooth(.5, .72, p) * .16 + .05, 9); }
    // Zerlegen und wieder zusammensetzen
    const auf = smooth(.24, .50, p) * (1 - smooth(.86, .985, p)); for (const l of this.lagen) l.g.position.z = l.z + l.weg * smooth(l.ord * .04, .72 + l.ord * .045, auf) * 1.02; this.krone.position.x = 2.1 + auf * .55;
    this.heck.intensity = 220 * smooth(.40, .58, p) * (1 - smooth(.97, 1, p) * .3);
    // Kamerafahrt: Front, Seite, Makro auf die Unruh, zurück
    const K = [[0, .10, .14, 14.2, .1, 0, 0], [.17, .34, .20, 13.2, .1, 0, .1], [.36, .84, .26, 15.6, 0, 0, -.35], [.56, 2.30, .20, 15.2, 0, 0, -.75], [.68, 2.80, -.02, 5.0, -.52, -.66, -1.75], [.84, 3.0, -.10, 4.5, -.58, -.70, -1.75], [.97, 2.98, .12, 11.2, 0, 0, -.2], [1.01, 3.02, .12, 11, 0, 0, -.2]];
    let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = smooth(a[0], b[0], p), q = (j) => lerp(a[j], b[j], k), az = q(1) + pointer.x * .16 + Math.sin(t * .22) * .035, el = q(2) - pointer.y * .10, d = q(3) * (this.breit ? 1 : 1.5); this.v.set(q(4), q(5), q(6));
    this.camera.position.set(this.v.x + Math.sin(az) * Math.cos(el) * d, this.v.y + Math.sin(el) * d, this.v.z + Math.cos(az) * Math.cos(el) * d); this.camera.up.set(0, 1, 0); this.camera.lookAt(this.v);
    const mk = smooth(.58, .68, p) * (1 - smooth(.85, .93, p)); this.dof.focus = d; this.dof.ap = lerp(9, 85, mk); this.dof.max = lerp(8, 20, mk);
  }
}
