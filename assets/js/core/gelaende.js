/* Amtliche Höhen rund ums Matterhorn: 16.4 km Kantenlänge, Mitte = Nullpunkt, x nach Osten, z nach Süden, alles in Kilometern.
   Jede Karte wird einmal ausgepackt und von allen Bildern gemeinsam gebraucht: Matterhorn-Kapitel, Satzgebirge und Sonnenaufgang. */
import * as THREE from 'three';
import { gunzip, clamp, luft, mobile } from './util.js';

/* Höhen auspacken: zwei Bytehälften, Differenz zu den Nachbarn. In der Textur stehen sie geteilt als Vielfaches von 8 m und Rest,
   sonst ist eine halbgenaue Zahl in 4000 m Höhe nur noch auf Meter genau und der Gipfel bekommt Treppen. */
const lager = {};
export const karte = (n, S, q) => (lager[n] ||= packe(n, S, q));
async function packe(n, S, q) {
  const b = new Uint8Array(await gunzip(n)),
    N = S * S,
    h = new Float32Array(N),
    a = new Int32Array(N),
    t = new Uint16Array(N * 2),
    F = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < N; i++) {
    if (!(i & 32767)) await luft();
    const z = b[i] | (b[i + N] << 8),
      d = z & 1 ? -(z + 1) / 2 : z / 2,
      x = i % S,
      u = i >= S ? a[i - S] : 0,
      l = x ? a[i - 1] : 0,
      ul = x && i >= S ? a[i - S - 1] : 0;
    a[i] = d + u + l - ul;
    const m = h[i] = a[i] * q + 1200, c = Math.floor(m / 8) * 8;
    t[i * 2] = F(c);
    t[i * 2 + 1] = F(m - c);
  }
  const x = new THREE.DataTexture(t, S, S, THREE.RGFormat, THREE.HalfFloatType);
  x.minFilter = x.magFilter = THREE.LinearFilter;
  x.needsUpdate = true;
  return [x, h, S];
}
export const weit = () => karte('alps-weit.bin', 1024, .5);
export const gipfel = () => (mobile ? karte('alps-gipfel.bin', 1024, .25) : karte('alps-gipfel2.bin', 2048, .1));

/* Zwei Funktionen (x, z) → Höhe in km: genau und geglättet, auf halber Auflösung */
let da = null;
export const hoehen = () => (da ||= lies());
async function lies() {
  const [, w, S] = await weit(), H = 512, h = new Float32Array(H * H);
  for (let i = 0; i < w.length; i++) h[(i / S >> 1) * H + (i % S >> 1)] += w[i] * .00025;
  const g = Float32Array.from(h), q = new Float32Array(H * H);
  for (let r = 0; r < 3; r++) for (const [s, z] of [[1, H], [H, 1]]) {
    await luft();
    q.set(g);
    for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) {
      let v = 0;
      for (let k = -3; k <= 3; k++) v += q[j * z + clamp(i + k, 0, H - 1) * s];
      g[j * z + i * s] = v / 7;
    }
  }
  const an = (A) => (x, z) => {
    const u = clamp((x / 16.384 + .5) * H - .5, 0, H - 1.001),
      v = clamp((z / 16.384 + .5) * H - .5, 0, H - 1.001),
      i = u | 0,
      j = v | 0,
      f = u - i,
      e = v - j,
      o = j * H + i;
    return (A[o] * (1 - f) + A[o + 1] * f) * (1 - e) + (A[o + H] * (1 - f) + A[o + H + 1] * f) * e;
  };
  return [an(h), an(g)];
}

/* Obergrenzen: je Feld von 256 m die grösste Höhe im Feld und in den acht Nachbarn, minus 3 km. Darüber darf ein Lichtstrahl ein ganzes Feld weit springen. */
export async function deckel() {
  const [, w, S] = await weit(),
    [, g, Sg] = await gipfel(),
    K = 64,
    m = new Float32Array(K * K).fill(-9),
    o = new Uint16Array(K * K),
    z = S / K;
  for (let i = 0; i < w.length; i++) {
    const k = ((i / S / z) | 0) * K + ((i % S / z) | 0);
    if (w[i] > m[k]) m[k] = w[i];
  }
  const f = [4748, 6412], q = 4096 / Sg;
  for (let i = 0; i < g.length; i++) {
    const k = (((f[1] + (i / Sg | 0) * q) / 256) | 0) * K + (((f[0] + i % Sg * q) / 256) | 0);
    if (g[i] > m[k]) m[k] = g[i];
  }
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
    let v = -9;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) v = Math.max(v, m[clamp(j + b, 0, K - 1) * K + clamp(i + a, 0, K - 1)]);
    o[j * K + i] = THREE.DataUtils.toHalfFloat(v / 1000 - 3 + .006);
  }
  const t = new THREE.DataTexture(o, K, K, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
