/* Kapprompt: Einstieg. Verbindet Seite, Bühne und Welten. */
import { hoehe } from './core/schnitt.js';
import { t, zahl, ORT } from './core/sprache.js';
import { Buehne } from './core/buehne.js';
import { smooth, clamp, reduce, mobile, params } from './core/util.js';
import { Ton } from './core/ton.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const WELT = {
  kosmos: () => import('./worlds/kosmos.js').then((m) => m.Kosmos), protein: () => import('./worlds/protein.js').then((m) => m.Protein),
  uhr: () => import('./worlds/uhr.js').then((m) => m.Uhr), raum: () => import('./worlds/raum.js').then((m) => m.Raum),
  worte: () => import('./worlds/worte.js').then((m) => m.Worte), figur: () => import('./worlds/figur.js').then((m) => m.Figur),
  netz: () => import('./worlds/netz.js').then((m) => m.Netz), alpen: () => import('./worlds/alpen.js').then((m) => m.Alpen), motor: () => import('./worlds/motor.js').then((m) => m.Motor), loch: () => import('./worlds/loch.js').then((m) => m.Loch), lernen: () => import('./worlds/lernen.js').then((m) => m.Lernen), rennen: () => import('./worlds/rennen.js').then((m) => m.Rennen), forschung: () => import('./worlds/forschung.js').then((m) => m.Forschung),
  tafel: () => import('./worlds/tafel.js').then((m) => m.Tafel), gebirge: () => import('./worlds/gebirge.js').then((m) => m.Gebirge), wolke: () => import('./worlds/wolke.js').then((m) => m.Wolke), webstuhl: () => import('./worlds/webstuhl.js').then((m) => m.Webstuhl), wort: () => import('./worlds/wort.js').then((m) => m.Wort), abend: () => import('./worlds/abend.js').then((m) => m.Abend), morgen: () => import('./worlds/morgen.js').then((m) => m.Morgen),
};
const canvas = $('#buehne'), sections = $$('[data-welt]'); let stage = null;
if (mobile) $$('[data-punkte]').forEach((e) => (e.textContent = zahl(34000)));

/* Textschritte: Ein- und Ausblenden nach Scrollfortschritt */
const steps = sections.map((s) => $$('.schritt', s).map((el) => ({ el, a: +el.dataset.von, b: +el.dataset.bis, o: -1, prompt: $('.prompt', el) }))); sections.forEach((s, i) => { if (s.classList.contains('film')) steps[i].film = s; });
const tippe = (p) => {
  if (!p || p.dataset.voll) return; const t = p.dataset.voll = p.textContent; if (reduce) return;
  p.setAttribute('aria-label', t); p.textContent = ''; p.classList.add('tippt'); let i = 0;
  const go = () => { p.textContent = t.slice(0, ++i); if (i < t.length) setTimeout(go, 26 + Math.random() * 46); else setTimeout(() => p.classList.remove('tippt'), 2600); }; setTimeout(go, 260);
};
function texte(raw, si, enter, geht = 0) {
  let da = 0;
  for (const s of steps[si]) {
    const f = .045, i = s.a < 0 ? 1 : smooth(s.a, s.a + f, raw), o = s.b >= 1 ? 1 : 1 - smooth(s.b - f, s.b, raw), v = Math.min(i, o, 1 - geht, s.a < 0 || s.a > .1 ? 1 : enter);
    da = Math.max(da, v); if (Math.abs(v - s.o) < .002) continue; s.o = v; s.el.style.opacity = v.toFixed(3); s.el.style.visibility = v < .01 ? 'hidden' : 'visible';
    s.el.style.transform = reduce ? '' : `translate3d(0,${((i < 1 || enter < 1 ? 1 - v : v - 1) * 34).toFixed(1)}px,0)`; if (v > .4) tippe(s.prompt);
  }
  const e = steps[si].film; if (e && Math.abs(da - (e.da ?? -1)) > .01) { e.da = da; e.style.setProperty('--textda', da.toFixed(2)); } // ohne Text braucht der Film auf dem Handy keinen dunklen Verlauf
}

/* Kapitelleiste */
const nav = $('.kapitel'), kopf = $('.kopf'), papier = $('.welt.hell'), fuss = $('.fuss'), umschalter = $('.fassung a');
const kapitel = sections.filter((s) => s.dataset.name), links = kapitel.map((s) => { const a = document.createElement('a'); a.href = '#' + s.id; a.innerHTML = `<span>${s.dataset.name}</span>`; nav.append(a); return a; });
addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return; const z = $(a.getAttribute('href')); if (!z) return; e.preventDefault();
  const y = z.getBoundingClientRect().top + scrollY + (z.id === 'start' ? 0 : innerHeight * .12), fern = Math.abs(y - scrollY) > innerHeight * 3;
  if (reduce || fern) { canvas.classList.remove('da'); setTimeout(() => { scrollTo({ top: y, behavior: 'instant' }); const i = stage?.items.find((q) => q.el === z); Promise.resolve(i && stage.load(i)).then(() => { if (i) i.p = i.raw; canvas.classList.add('da'); }); }, reduce ? 0 : 260); } else scrollTo({ top: y, behavior: 'smooth' });
  history.replaceState(null, '', a.getAttribute('href'));
});
let cur = -1, hell = null, ziel = '';
function leiste(info) {
  let c = 0, nr = -1; const stand = []; // mehrteilige Kapitel (data-teil) zählen als eines
  for (const i of info) { const d = i.el.dataset; if (i.el.id === 'uhr') i.el.classList.toggle('oben', i.top < 6); if (d.name) { nr++; if (i.top <= innerHeight * .5) c = nr; stand[nr] = [i.top, i.h]; } else if (d.teil && nr >= 0) stand[nr][1] += i.h; }
  stand.forEach(([o, h], j) => links[j].style.setProperty('--f', clamp(-o / Math.max(1, h - innerHeight)).toFixed(4)));
  if (c !== cur) { links[cur]?.removeAttribute('aria-current'); links[c].setAttribute('aria-current', 'true'); cur = c; }
  const alt = kapitel[c].dataset.alt || ''; if (umschalter && alt !== ziel) { ziel = alt; umschalter.href = umschalter.href.split('#')[0] + (alt && '#' + alt); }
  // Kopf dreht auf dunkle Schrift, sobald die Auflösung oben ankommt; die Leiste macht über Weiss und Fuss Platz
  const vh = innerHeight, r = papier.getBoundingClientRect(), k = r.top < vh * .38 && r.bottom > vh * .3, u = fuss.getBoundingClientRect().top < vh - 30, d = r.top < vh * .72 && r.bottom > vh * .72;
  if (k + u * 2 + d * 4 !== hell) { hell = k + u * 2 + d * 4; kopf.classList.toggle('hell', k); nav.classList.toggle('hell', d); nav.classList.toggle('weg', u); nav.inert = u; }
}
/* «Mit Musik ansehen»: Der Film «Ich» läuft nach der Uhr der Musik (core/schnitt.js), jede eigene Bewegung hält ihn an */
const GRIFF = [['ich-schichten', .82, '[data-kipp="1"]'], ['ich-wort', .72, '[data-wuerfeln]'], ['ich-wort', .84, '[data-wuerfeln]']];
const film = { an: false }, hinweis = Object.assign(document.createElement('p'), { className: 'filmhinweis' }); hinweis.setAttribute('role', 'status'); document.body.append(hinweis);
async function filmStart() {
  if (reduce) { if (!ton.an) ton.schalten(); return; } if (film.an) return; Object.assign(film, { an: true, von: scrollY, soll: scrollY, getan: new Set() }); navigator.wakeLock?.request('screen').then((w) => (film.an ? (film.wach = w) : w.release())).catch(() => {});
  hinweis.textContent = t('Der Film läuft. Scrollen oder Tippen hält ihn an.'); hinweis.classList.add('da'); setTimeout(() => hinweis.classList.remove('da'), 5200);
  await ton.filmAn(); if (!film.an) return ton.filmAus(); stage.nachUhr = true;
}
function filmStopp() { if (!film.an) return; film.an = false; stage.nachUhr = false; ton.filmAus(); film.wach?.release(); film.wach = null; hinweis.classList.remove('da'); }
const stelle = (items, y) => { const i = items.find((q) => q.top + scrollY <= y + innerHeight * .5 && q.top + scrollY + q.h > y + innerHeight * .5); return i && [i.el.id, clamp((y - i.top - scrollY) / Math.max(1, i.h - innerHeight))]; };
function filmLauf(items) {
  if (!film.an || ton.takt === null) return; if (Math.abs(scrollY - film.soll) > 60 || !ton.an) return filmStopp(); // jemand zieht am Rollbalken
  const J = ton.takt, y = hoehe(J, items, film.von); if (y === null) return filmStopp(); scrollTo({ top: y, behavior: 'instant' }); film.soll = scrollY; const v = hoehe(J + .075, items, film.von); ton.vor = v === null ? null : stelle(items, v); // die Musik weiss eine Fünftelsekunde früher, was kommt
  const n = stelle(items, y); GRIFF.forEach(([w, p, k], j) => { if (n && w === n[0] && n[1] > p && n[1] < p + .1 && !film.getan.has(j)) { film.getan.add(j); $(k, $('#' + w))?.click(); } });
}
document.addEventListener('visibilitychange', () => { if (film.an) document.hidden ? ton.ctx?.suspend() : ton.ctx?.resume(); });
$('[data-musik]')?.addEventListener('click', filmStart); for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(e, (x) => { if (!x.target.closest?.('[data-musik],.laut')) filmStopp(); }, { passive: true });

function seite(items, dt) { items.forEach((i, k) => { if (i.vis) texte(i.raw, k, k ? smooth(innerHeight * .55, 0, i.top) : 1, i.el.id === 'ende' ? 0 : smooth(innerHeight, innerHeight * .74, i.top + i.h)); }); leiste(items); ton.schritt(items, dt); filmLauf(items); }

/* Uhrzeit */
const zeit = $$('[data-uhrzeit]'), tick = () => { const d = new Date(), t = d.toLocaleTimeString(ORT, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); zeit.forEach((e) => { if (e.textContent !== t) e.textContent = t; }); }; tick(); setInterval(tick, 1000);

const ton = new Ton($('.ton'), $('.laut input'));
try {
  stage = new Buehne(canvas); stage.ton = ton; sections.forEach((s) => stage.add(s, WELT[s.dataset.welt])); stage.onframe = seite; window.__buehne = stage;
  stage.measure(); const erste = stage.items.find((i) => i.top <= innerHeight * .5 && i.top + i.h > innerHeight * .5) || stage.items.find((i) => i.vis) || stage.items[0]; // was die Bildmitte füllt, nicht was am Rand noch hineinragt
  stage.load(erste).then(() => canvas.classList.add('da')); stage.start();
  // Rest nacheinander vorladen, sobald die erste Szene steht
  if (!params.has('einzeln') && !navigator.connection?.saveData) erste.ready.then(async () => { for (const i of stage.items) { await new Promise((r) => (window.requestIdleCallback || setTimeout)(r, { timeout: 1500 })); await stage.load(i); } });
} catch (e) {
  console.warn('Kein WebGL', e); sections.forEach((s) => s.classList.add('ohne-3d'));
  const ohne = () => { const it = sections.map((el) => { const r = el.getBoundingClientRect(); return { el, top: r.top, raw: clamp(-r.top / Math.max(1, r.height - innerHeight)), vis: r.top < innerHeight && r.bottom > 0 }; }); it.forEach((i, k) => i.vis && texte(i.raw, k, 1)); leiste(it); }; addEventListener('scroll', ohne, { passive: true }); ohne();
}
