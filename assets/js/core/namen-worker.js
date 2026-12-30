/* Lernt im Hintergrund Ortsnamen der gewählten Sprache und meldet an festen Schritten, was das Netz gerade erfindet */
import { Namen } from './namen.js';
const HALT = [0, 20, 120, 400, 1000, 2500, 5000, 9000],
  grob = /arsch|fick|fotz|nazi|hure|nutt|scheis|kack|piss|neger|tod$|fuck|shit|cunt|nigg|slut|pute|merde|γαμ|πουτ|μουν|μαλακ/i;
let N = null, an = false, lauf = false, k = 0;
/* Nur wirklich Erfundenes zeigen: echte Orte aus der Lernliste überspringen */
const name = (warm) => {
  let w = '…';
  for (let i = 0; i < 40; i++) {
    w = N.erfinde(warm + i * .012);
    if (!N.liste.has(w.toLowerCase()) && !grob.test(w) && w.length > 3 && w.length < 13) break;
  }
  return w;
};
const melde = (halt) => postMessage({ t: N.t, fehler: N.fehler, name: name(N.t < 60 ? 1 : .72), halt });
const weiter = () => {
  if (!an || !N) {
    lauf = false;
    return;
  }
  lauf = true;
  const t0 = performance.now();
  if (N.t === HALT[k]) melde(k++);
  const ende = HALT[HALT.length - 1];
  if (N.t >= ende) {
    setTimeout(() => {
      if (an) {
        melde(-1);
        weiter();
      } else lauf = false;
    }, 1600);
    return;
  } // fertig gelernt: ab jetzt nur noch erfinden
  const lr = N.t < 3000 ? .006 : N.t < 6000 ? .003 : .0012;
  while (performance.now() - t0 < 34 && N.t < HALT[k]) N.schritt(32, lr);
  if (performance.now() - (melde.z || 0) > 260 && N.t !== HALT[k]) {
    melde.z = performance.now();
    melde(-1);
  }
  setTimeout(weiter, N.t < 130 ? 60 : 8); // kleine Pausen, damit das Gerät ruhig bleibt
};
onmessage = ({ data: d }) => {
  if (d.liste) {
    N = new Namen(d.liste);
    postMessage({ zahlen: N.anzahl, t: 0, fehler: N.fehler, name: '…', halt: -1 });
  }
  if (d.an != null) an = d.an;
  if (!lauf) weiter();
};
