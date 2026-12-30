/* Training der Rennwagen im Hintergrund: eine Generation nach der anderen, viel schneller als in Echtzeit. Jede wird der Seite gemeldet */
import { strecke, Zucht, GENE } from './rennwagen.js';
let Z = null, nr = 0, an = false, lauf = false;
const BIS = 160;
const melde = () => {
  const n = Math.min(64, Z.n), a = new Float32Array(n * GENE);
  for (let i = 0; i < n; i++) a.set(Z.netze[i], i * GENE);
  postMessage({ nr, gen: Z.gen, versuche: (Z.gen - 1) * Z.n, tempo: Z.tempo || 0, netze: a }, [a.buffer]);
};
const weiter = () => {
  if (!an || !Z || Z.alter >= BIS) {
    lauf = false;
    return;
  }
  lauf = true;
  const t = performance.now();
  let fertig = false;
  while (!fertig && performance.now() - t < 14) fertig = Z.weiter(20);
  if (fertig) {
    Z.neu();
    melde();
  }
  setTimeout(weiter, (performance.now() - t) * .35);
}; // Pausen: der Rechner soll ruhig bleiben
onmessage = ({ data: d }) => {
  if (d.strecke) {
    const S = strecke(d.strecke);
    nr = d.nr;
    if (d.neu || !Z) Z = new Zucht(S, d.saat);
    else {
      Z.alter = 10;
      Z.auf(S);
    }
    melde();
  } // neue Strecke: das Können bleibt, es wird nur wieder mutiger probiert
  if (d.an != null) an = d.an;
  if (!lauf) weiter();
};
