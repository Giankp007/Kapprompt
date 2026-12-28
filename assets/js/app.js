/* Kapprompt: Einstieg. Verbindet Seite, Bühne und Welten. */
import { t, zahl, ORT } from './core/sprache.js';
import { Buehne } from './core/buehne.js';
import { smooth, clamp, reduce, mobile, params } from './core/util.js';
import { Ton } from './core/ton.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const WELT = {
  kosmos: () => import('./worlds/kosmos.js').then((m) => m.Kosmos), protein: () => import('./worlds/protein.js').then((m) => m.Protein),
  uhr: () => import('./worlds/uhr.js').then((m) => m.Uhr), raum: () => import('./worlds/raum.js').then((m) => m.Raum),
  worte: () => import('./worlds/worte.js').then((m) => m.Worte), figur: () => import('./worlds/figur.js').then((m) => m.Figur),
  netz: () => import('./worlds/netz.js').then((m) => m.Netz), alpen: () => import('./worlds/alpen.js').then((m) => m.Alpen), motor: () => import('./worlds/motor.js').then((m) => m.Motor), loch: () => import('./worlds/loch.js').then((m) => m.Loch), lernen: () => import('./worlds/lernen.js').then((m) => m.Lernen), papier: () => import('./worlds/papier.js').then((m) => m.Papier),
};
const canvas = $('#buehne'), sections = $$('[data-welt]'); let stage = null;
if (mobile) $$('[data-punkte]').forEach((e) => (e.textContent = zahl(34000)));

/* Textschritte: Ein- und Ausblenden nach Scrollfortschritt */
const steps = sections.map((s) => $$('.schritt', s).map((el) => ({ el, a: +el.dataset.von, b: +el.dataset.bis, o: -1, prompt: $('.prompt', el) })));
const tippe = (p) => {
  if (!p || p.dataset.voll) return; const t = p.dataset.voll = p.textContent; if (reduce) return;
  p.setAttribute('aria-label', t); p.textContent = ''; p.classList.add('tippt'); let i = 0;
  const go = () => { p.textContent = t.slice(0, ++i); if (i < t.length) setTimeout(go, 26 + Math.random() * 46); else setTimeout(() => p.classList.remove('tippt'), 2600); }; setTimeout(go, 260);
};
function texte(raw, si, enter, geht = 0) {
  for (const s of steps[si]) {
    const f = .045, i = s.a < 0 ? 1 : smooth(s.a, s.a + f, raw), o = s.b >= 1 ? 1 : 1 - smooth(s.b - f, s.b, raw), v = Math.min(i, o, 1 - geht, s.a < 0 || s.a > .1 ? 1 : enter);
    if (Math.abs(v - s.o) < .002) continue; s.o = v; s.el.style.opacity = v.toFixed(3); s.el.style.visibility = v < .01 ? 'hidden' : 'visible';
    s.el.style.transform = reduce ? '' : `translate3d(0,${((i < 1 || enter < 1 ? 1 - v : v - 1) * 34).toFixed(1)}px,0)`; if (v > .4) tippe(s.prompt);
  }
}

/* Kapitelleiste */
const nav = $('.kapitel'), kopf = $('.kopf'), belege = $('.belege'), fuss = $('.fuss'), umschalter = $('.fassung a');
const kapitel = sections.filter((s) => s.dataset.name), links = kapitel.map((s) => { const a = document.createElement('a'); a.href = '#' + s.id; a.innerHTML = `<span>${s.dataset.name}</span>`; nav.append(a); return a; });
addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return; const z = $(a.getAttribute('href')); if (!z) return; e.preventDefault();
  const y = z.getBoundingClientRect().top + scrollY + (z.id === 'start' ? 0 : innerHeight * .12), fern = Math.abs(y - scrollY) > innerHeight * 3;
  if (reduce || fern) { canvas.classList.remove('da'); setTimeout(() => { scrollTo({ top: y, behavior: 'instant' }); const i = stage?.items.find((q) => q.el === z); Promise.resolve(i && stage.load(i)).then(() => { if (i) i.p = i.raw; canvas.classList.add('da'); }); }, reduce ? 0 : 260); } else scrollTo({ top: y, behavior: 'smooth' });
  history.replaceState(null, '', a.getAttribute('href'));
});
let cur = -1, hell = null, ziel = '';
function leiste(info) {
  let c = 0; info.filter((i) => i.el.dataset.name).forEach((i, k) => { if (i.top <= innerHeight * .5) c = k; links[k].style.setProperty('--f', i.top > 0 ? 0 : clamp(i.raw)); });
  if (c !== cur) { links[cur]?.removeAttribute('aria-current'); links[c].setAttribute('aria-current', 'true'); cur = c; }
  const alt = kapitel[c].dataset.alt || ''; if (umschalter && alt !== ziel) { ziel = alt; umschalter.href = umschalter.href.split('#')[0] + (alt && '#' + alt); }
  // Kopf dreht auf dunkle Schrift, sobald die Auflösung oben ankommt; die Leiste macht über Weiss und Fuss Platz
  const vh = innerHeight, r = belege.getBoundingClientRect(), k = r.top < vh * .38 && r.bottom > vh * .3, u = (r.top < vh * .72 && r.bottom > vh * .5) || fuss.getBoundingClientRect().top < vh - 30;
  if (k + u * 2 !== hell) { hell = k + u * 2; kopf.classList.toggle('hell', k); nav.classList.toggle('weg', u); nav.inert = u; }
}
function seite(items, dt) { items.forEach((i, k) => { if (i.vis) texte(i.raw, k, k ? smooth(innerHeight * .55, 0, i.top) : 1, i.el.id === 'ende' ? 0 : smooth(innerHeight, innerHeight * .74, i.top + i.h)); }); leiste(items); ton.schritt(items, dt); }

/* Uhrzeit */
const zeit = $$('[data-uhrzeit]'), tick = () => { const d = new Date(), t = d.toLocaleTimeString(ORT, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); zeit.forEach((e) => { if (e.textContent !== t) e.textContent = t; }); }; tick(); setInterval(tick, 1000);

const ton = new Ton($('.ton'));
try {
  stage = new Buehne(canvas); stage.ton = ton; sections.forEach((s) => stage.add(s, WELT[s.dataset.welt])); stage.onframe = seite; window.__buehne = stage;
  stage.measure(); const erste = stage.items.find((i) => i.vis) || stage.items[0];
  stage.load(erste).then(() => canvas.classList.add('da')); stage.start();
  // Rest nacheinander vorladen, sobald die erste Szene steht
  if (!params.has('einzeln') && !navigator.connection?.saveData) erste.ready.then(async () => { for (const i of stage.items) { await new Promise((r) => (window.requestIdleCallback || setTimeout)(r, { timeout: 1500 })); await stage.load(i); } });
} catch (e) {
  console.warn('Kein WebGL', e); sections.forEach((s) => s.classList.add('ohne-3d'));
  const ohne = () => { const it = sections.map((el) => { const r = el.getBoundingClientRect(); return { el, top: r.top, raw: clamp(-r.top / Math.max(1, r.height - innerHeight)), vis: r.top < innerHeight && r.bottom > 0 }; }); it.forEach((i, k) => i.vis && texte(i.raw, k, 1)); leiste(it); }; addEventListener('scroll', ohne, { passive: true }); ohne();
}
