import * as THREE from 'three';
import { mobile, get } from './util.js';
/* Bild ausserhalb des Hauptthreads entpacken, damit das Hochladen nicht ruckelt */
export const textur = async (n, srgb, kopf = false) => {
  const r = await get(n);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: kopf ? 'flipY' : 'none' }));
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
/* Basis aller Welten: Szene, Kamera, Bildversatz für den Textplatz */
export class Welt {
  constructor(stage, el) {
    this.stage = stage;
    this.el = el;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, .1, 200);
    this.look = {};
    this.shift = 0;
    this.shiftY = 0;
    this.scene.background = new THREE.Color(0x06080b);
  }
  async init() { }
  update() { }
  /* Hintergrund mit weichem Lichtverlauf statt Schwarz */
  grund(unten, oben, licht = 0x000000, lx = .3, ly = .2) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      fog: false,
      uniforms: {
        u: { value: new THREE.Color(unten) },
        o: { value: new THREE.Color(oben) },
        l: { value: new THREE.Color(licht) },
        c: { value: new THREE.Vector2(lx, ly) },
        a: { value: 1.6 },
        k: { value: 1 }
      },
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: 'varying vec2 v; uniform vec3 u,o,l; uniform vec2 c; uniform float a,k; void main(){ vec2 d=(v-c)*vec2(a,1.)*.62; gl_FragColor=vec4((mix(u,o,smoothstep(-1.,1.,v.y))+l*exp(-dot(d,d)*2.2))*k,1.); }'
    }));
    m.frustumCulled = false;
    m.renderOrder = -100;
    this.scene.add(m);
    this.hinter = m.material.uniforms;
    return m;
  }
  /* Motiv neben statt unter den Text schieben: Anteil der Bildbreite/-höhe */
  resize(w, h) {
    this.breit = w / h > 1.05;
    if (this.hinter) this.hinter.a.value = w / h;
    const sx = this.breit ? this.shift : 0, sy = this.breit ? 0 : this.shiftY;
    if (sx || sy) this.camera.setViewOffset(w, h, -w * sx, h * sy, w, h);
    else this.camera.clearViewOffset();
    this.onresize?.(w, h);
  }
  get handy() { return mobile; }
}
export const GLUT = new THREE.Color(0xff6b3a), SCHNEE = new THREE.Color(0xdfe9f0);
