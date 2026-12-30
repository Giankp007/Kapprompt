/* Schnittplan für «Automatisch scrollen mit Musik»: Der Film läuft nach der Uhr der Musik, nicht nach dem Rollbalken.
   Gezählt wird in Takten zu 2.909 Sekunden (165 Schläge pro Minute, Schlagzeug im halben Tempo). Zwischen den Punkten wird weich verbunden:
   Wo Text steht, kriecht das Bild, dazwischen reisst es weiter, und die grossen Stellen fallen auf die Einschläge bei Takt 26, 42, 46 und 50. */
export const TAKT = 60 / 82.5 * 4;
const PUNKTE = [
  [1.3, 'ich', .44], [1.9, 'ich', .55], [3.7, 'ich', .73], [4.05, 'ich', .80], [5.75, 'ich', .99],
  [6.2, 'ich-lernen', 0], [6.4, 'ich-lernen', .07], [8.1, 'ich-lernen', .27], [8.45, 'ich-lernen', .36], [10.8, 'ich-lernen', .588], [11.15, 'ich-lernen', .68], [13.7, 'ich-lernen', .985],
  [14.2, 'ich-orte', 0], [14.4, 'ich-orte', .06], [16.15, 'ich-orte', .26], [16.5, 'ich-orte', .345], [18.55, 'ich-orte', .56], [18.95, 'ich-orte', .655], [20.75, 'ich-orte', .985],
  [21.2, 'ich-schichten', 0], [21.4, 'ich-schichten', .06], [23.2, 'ich-schichten', .26], [23.5, 'ich-schichten', .34], [25.55, 'ich-schichten', .61], [25.85, 'ich-schichten', .645], [26.1, 'ich-schichten', .70], [27.1, 'ich-schichten', .83], [27.75, 'ich-schichten', .985],
  [28.2, 'ich-wort', 0], [28.4, 'ich-wort', .06], [30.35, 'ich-wort', .27], [30.7, 'ich-wort', .35], [32.3, 'ich-wort', .56], [32.65, 'ich-wort', .67], [33.75, 'ich-wort', .985],
  [34.2, 'ich-abend', 0], [34.45, 'ich-abend', .05], [35.65, 'ich-abend', .165], [35.95, 'ich-abend', .225], [37.25, 'ich-abend', .290], [38.5, 'ich-abend', .358], [39.75, 'ich-abend', .426], [41, 'ich-abend', .494], [41.72, 'ich-abend', .508],
  [42.05, 'ich-abend', .53], [43.1, 'ich-abend', .61], [44.5, 'ich-abend', .70], [45.4, 'ich-abend', .775], [46.05, 'ich-abend', .87], [46.6, 'ich-abend', .97], [47.2, 'ich-abend', 1],
  [47.6, 'ich-morgen', .03], [47.8, 'ich-morgen', .065], [49.25, 'ich-morgen', .25], [49.6, 'ich-morgen', .305], [49.92, 'ich-morgen', .35], [50.15, 'ich-morgen', .385], [50.75, 'ich-morgen', .48], [51.95, 'ich-morgen', .665], [52.3, 'ich-morgen', .755], [53.7, 'ich-morgen', .97],
  [54.3, 'ende', .02], [55.1, 'ende', .36], [57.6, 'ende', .80],
];
export const ENDE = PUNKTE[PUNKTE.length - 1][0];
/* Umkehrung: Welcher Takt gehört zu dieser Rollhöhe? Damit der Film überall weiterlaufen kann */
export function taktBei(y, items, von) {
  let a = -.212, b = ENDE - .001;
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2;
    if (hoehe(m, items, von) < y) a = m;
    else b = m;
  }
  return b;
}
/* Bilder, deren Anfang zu knapp hinter dem Ende des vorigen liegt, überblenden genau auf dem Schlag. Ergebnis: Rollhöhe in Bildpunkten, null am Schluss */
export function hoehe(J, items, von) {
  const vh = innerHeight, ort = {};
  for (const i of items) ort[i.el.id] = [scrollY + i.top, i.h - vh];
  const y = (k) => {
    if (k < 0) return von;
    const [, id, p] = PUNKTE[k], o = ort[id];
    return Math.max(von, o[0] + p * o[1]);
  },
    x = (k) => (k < 0 ? -.212 : PUNKTE[k][0]),
    n = PUNKTE.length;
  if (J >= PUNKTE[n - 1][0]) return null;
  let i = -1;
  while (i < n - 2 && J >= x(i + 1)) i++;
  const X = [i - 1, i, i + 1, i + 2].map((k) => Math.min(n - 1, Math.max(-1, k))),
    h = x(i + 1) - x(i),
    d = (a, b) => (a === b ? null : (y(b) - y(a)) / (x(b) - x(a))),
    d0 = d(X[0], X[1]),
    d1 = d(X[1], X[2]),
    d2 = d(X[2], X[3]);
  /* einfarbig steigend: harmonisches Mittel der Steigungen, dadurch nie rückwärts */
  const m = (a, b) => (a === null ? (b || 0) * .6 : b === null ? 0 : a * b <= 0 ? 0 : 2 * a * b / (a + b)),
    m0 = m(d0, d1),
    m1 = m(d1, d2),
    f = Math.min(1, Math.max(0, (J - x(i)) / h)),
    f2 = f * f,
    f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * y(i) + (f3 - 2 * f2 + f) * h * m0 + (3 * f2 - 2 * f3) * y(i + 1) + (f3 - f2) * h * m1;
}
