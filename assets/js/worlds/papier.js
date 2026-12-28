/* Heller Zwischenraum für die Belege: eine Fläche Schneelicht, in die sich die Nachbarwelten auflösen. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';

/* Umkehrung der Tonwertkurve der Bühne: welcher Lichtwert ergibt am Schluss genau diese Farbe? */
const ton = (c) => { const rrt = (v) => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081), I = [[.59719, .35458, .04823], [.076, .90834, .01566], [.0284, .13383, .83777]], O = [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]], m = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); return m(O, m(I, c).map(rrt)); };
export class Papier extends Welt {
  async init() {
    const z = new THREE.Color(0xe9f0f4), ziel = [z.r, z.g, z.b]; let v = [2, 2, 2]; for (let i = 0; i < 400; i++) { const t = ton(v); v = v.map((x, k) => x * Math.pow(ziel[k] / Math.max(.02, t[k]), .7)); }
    this.look = { exposure: 1, bloom: 0, vig: 0, grain: .012, ca: 0, sat: 1 };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: new THREE.Vector3(...v) } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor=vec4(c,1.); }' })); m.frustumCulled = false; this.scene.add(m);
  }
}
