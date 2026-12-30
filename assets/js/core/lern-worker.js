/* Training im Hintergrund: rechnet Generation um Generation, bis die Seite genug hat, und meldet den Stand */
import { Evolution, BODEN } from './laeufer.js';
let E = null, boden = 'bahn', bis = 0, an = false, lauf = false, nr = 0;
const stand = (L) => {
  const beste = L ? L[0].g : E.probe(E.Z[0], 0), rest = [];
  for (let k = 0; k < 15; k++) {
    const z = new Float64Array(beste.length);
    for (let i = 0; i < z.length; i++) z[i] = E.n();
    rest.push(E.probe(z, E.gen < 2 ? 1.5 : 1));
  }
  postMessage({ nr, gen: E.gen, versuche: E.gen * E.pop, weit: L ? Math.max(...L.map((l) => l.weg)) : 0, netze: [beste, ...rest] });
};
const weiter = () => {
  if (!an || !E || E.gen >= bis) {
    lauf = false;
    return;
  }
  lauf = true;
  const t = performance.now(),
    L = E.generation(BODEN[boden], Math.min(boden === 'wasser' ? 4 : 6, 2.5 + E.gen * .08));
  stand(L);
  setTimeout(weiter, Math.min(60, (performance.now() - t) * .5));
}; // Pausen: der Rechner soll ruhig bleiben
onmessage = ({ data: d }) => {
  if (d.neu) {
    E = new Evolution(d.saat, 48, d.art);
    boden = d.boden;
    nr = d.nr;
    bis = 0;
    stand(null);
  }
  else if (d.boden) {
    boden = d.boden;
    nr = d.nr;
    E.sig = Math.max(E.sig, .22);
    E.C.fill(1);
    E.ps.fill(0);
    E.pc.fill(0);
  } // neuer Boden: Können behalten, wieder mutiger probieren
  if (d.bis != null) bis = d.bis;
  if (d.an != null) an = d.an;
  if (!lauf) weiter();
};
