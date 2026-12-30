import * as THREE from 'three';
/* Wort als kleines Bild */
export function wort(text, { h = .3, farbe = '#eef4fa', fett = 560, leise } = {}) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    f = `${fett} 60px "Mona Sans","Segoe UI",sans-serif`;
  x.font = f;
  const s = leise ? x.measureText(' ' + leise).width : 0, w = Math.ceil(x.measureText(text).width + s) + 16;
  c.width = w;
  c.height = 84;
  x.font = f;
  x.textBaseline = 'alphabetic';
  x.fillStyle = farbe;
  x.fillText(text, 8, 60);
  if (leise) {
    x.fillStyle = '#ffab72';
    x.fillText(' ' + leise, 8 + x.measureText(text).width, 60);
  }
  const T = new THREE.CanvasTexture(c);
  T.colorSpace = THREE.SRGBColorSpace;
  T.anisotropy = 4;
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: T, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  m.userData.b = h * w / 84;
  m.scale.set(h * w / 84, h, 1);
  m.renderOrder = 8;
  return m;
}
export const weg = (m) => {
  m.removeFromParent();
  m.material.map?.dispose();
  m.material.dispose();
};
