export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mobile = matchMedia('(max-width: 820px)').matches || matchMedia('(pointer: coarse)').matches;
export const params = new URLSearchParams(location.search);

/* Luft holen: lange Rechnungen geben den Hauptthread zwischendurch frei, damit das Scrollen flüssig bleibt */
const kanal = new MessageChannel(), warte = [];
kanal.port1.onmessage = () => warte.shift()?.();
let stand = 0;
export const eile = { ms: 40 }; // vor dem ersten Bild grosse Häppchen, danach kleine
export const luft = (ms = eile.ms) => {
  const n = performance.now();
  if (n - stand < ms) return null;
  return new Promise((r) => {
    const g = () => {
      stand = performance.now();
      r();
    };
    if (document.hidden) {
      warte.push(g);
      kanal.port2.postMessage(0);
    } else requestAnimationFrame(() => {
      warte.push(g);
      kanal.port2.postMessage(0);
    });
  });
};

/* Zufall mit festem Startwert: jede Szene sieht bei jedem Laden gleich aus */
export const rng = (s = 1) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const base = new URL('../../data/', import.meta.url);
export const url = (n) => new URL(n, base).href;
/* Datei holen; bricht die Verbindung kurz ab, folgen zwei weitere Versuche */
export const get = async (n, noch = 2) => {
  try {
    const r = await fetch(url(n));
    if (!r.ok) throw new Error(n + ' ' + r.status);
    return r;
  }
  catch (e) {
    if (!noch) throw e;
    await new Promise((f) => setTimeout(f, 1300 - noch * 450));
    return get(n, noch - 1);
  }
};
export const json = async (n) => (await get(n)).json();
export const buffer = async (n) => (await get(n)).arrayBuffer();
export const gunzip = async (n) => new Response((await get(n)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
export const pixels = async (n) => {
  const bmp = await createImageBitmap(await (await get(n)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
};

/* 3D-Rauschen für die CPU */
const P = (() => {
  const r = rng(7), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  return new Uint8Array([...p, ...p]);
})();
const f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const g3 = (h, x, y, z) => {
  const u = (h &= 15) < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
};
export const noise = (x, y, z) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  x -= X;
  y -= Y;
  z -= Z;
  const u = f(x), v = f(y), w = f(z), i = X & 255, j = Y & 255, k = Z & 255;
  const A = P[i] + j, B = P[i + 1] + j, AA = P[A] + k, AB = P[A + 1] + k, BA = P[B] + k, BB = P[B + 1] + k;
  return lerp(lerp(lerp(g3(P[AA], x, y, z), g3(P[BA], x - 1, y, z), u), lerp(g3(P[AB], x, y - 1, z), g3(P[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(g3(P[AA + 1], x, y, z - 1), g3(P[BA + 1], x - 1, y, z - 1), u), lerp(g3(P[AB + 1], x, y - 1, z - 1), g3(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
};
