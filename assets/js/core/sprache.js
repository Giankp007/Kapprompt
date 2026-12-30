/* Sprachen. Deutsch steht in der Seite selbst, alles andere liegt in assets/js/sprache/.
   Schlüssel ist immer der deutsche Satz: fehlt eine Übersetzung, bleibt er stehen und window.__fehlt merkt ihn sich. */
const wurzel = document.documentElement, NAMEN = { de: 'Deutsch', en: 'English', fr: 'Français', el: 'Ελληνικά' };
export const L = wurzel.lang.slice(0, 2) in NAMEN ? wurzel.lang.slice(0, 2) : 'de';
export const ORT = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH', el: 'el-GR' }[L];
const teil = document.body.dataset.texte ? '-' + document.body.dataset.texte : '', fehlt = window.__fehlt = new Set();
let W = {};
if (L !== 'de') try {
  W = (await import(`../sprache/${L}${teil}.js`)).default;
} catch (e) {
  console.warn('Sprache', L, e);
}

const eng = (s) => s.replace(/\s+/g, ' ').trim(), wort = /\p{L}{2}/u;
const satz = L === 'fr' ? (s) => s.replace(/ ([:;!?»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : (s) => s; // Französisch: geschützte Abstände
const finde = (k) => {
  if (W[k] !== undefined) return satz(W[k]);
  if (L !== 'de' && wort.test(k)) fehlt.add(k);
  return null;
};
export const t = (k, ...a) => {
  const s = finde(k) ?? k.split('|')[0];
  return a.length ? satz(s.replace(/\{(\d)\}/g, (_, i) => a[i])) : s;
};
if (teil) window.__t = t; // das Archiv ist ein klassisches Skript
const form = {};
export const zahl = (n, stellen = 0) => (form[stellen] ||= new Intl.NumberFormat(ORT, { minimumFractionDigits: stellen, maximumFractionDigits: stellen, useGrouping: 'always' })).format(n).replace(/'/g, '’');
export const vorrat = (name) => W['#' + name]; // Wortlisten, die keine Übersetzung eines Satzes sind

/* Seite übersetzen: jedes Element, das selbst Text enthält, ist eine Einheit */
const ATTR = ['aria-label', 'title', 'placeholder', 'alt', 'data-name', 'data-fallback'];
export function uebersetze(e, mach = (x, k) => {
  const s = finde(k);
  if (s !== null) x.innerHTML = s;
}, attr = (x, a, k) => {
  const s = finde(k);
  if (s !== null) x.setAttribute(a, s);
}) {
  if (e.dataset?.eigen !== undefined) return; // Namen und Titel von Quellen bleiben, wie sie sind
  if (/^(SCRIPT|STYLE|NOSCRIPT|svg|CANVAS)$/i.test(e.tagName)) { if (e.tagName !== 'CANVAS') return; }
  for (const a of ATTR) {
    const v = e.getAttribute(a);
    if (v && wort.test(v)) attr(e, a, eng(v));
  }
  if ([...e.childNodes].some((n) => n.nodeType === 3 && wort.test(n.data))) { mach(e, eng(e.textContent)); return; }
  for (const c of [...e.children]) uebersetze(c, mach, attr);
}

const gewaehlt = new URLSearchParams(location.search).get('lang') in NAMEN;
function links() { // die gewählte Sprache wandert in der Adresse mit, darum braucht es kein Cookie
  if (!gewaehlt) return;
  for (const a of document.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href');
    if (/^(#|mailto:)/.test(h) || a.origin !== location.origin || a.closest('.sprachen')) continue;
    const [p, z] = h.split('#');
    a.setAttribute('href', p.split('?')[0] + '?lang=' + L + (z ? '#' + z : ''));
  }
}
function auswahl() {
  const k = document.querySelector('.kopf, nav.fassung');
  if (!k) return;
  const d = document.createElement('details');
  d.className = 'sprachen';
  d.innerHTML = `<summary aria-label="${t('Sprache wählen')}"><span>${L === 'el' ? 'ΕΛ' : L.toUpperCase()}</span></summary><div>${Object.entries(NAMEN).map(([l, n]) => `<a href="?lang=${l}" lang="${l}" hreflang="${l}"${l === L ? ' aria-current="true"' : ''}>${n}</a>`).join('')}</div>`;
  k.matches('.kopf') ? k.append(d) : k.after(d);
  d.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    d.open = false;
    if (a.lang === L) return;
    const u = new URL(location.href);
    u.searchParams.set('lang', a.lang);
    history.replaceState(null, '', u);
    location.reload();
  }); // Neuladen behält die Stelle, an der man gerade ist
  addEventListener('pointerdown', (e) => {
    if (!d.contains(e.target)) d.open = false;
  });
  d.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && d.open) {
      d.open = false;
      d.firstElementChild.focus();
    }
  });
}
if (L !== 'de') {
  uebersetze(document.body);
  document.title = t(eng(document.title));
  for (const m of document.querySelectorAll('meta[name=description],meta[property="og:title"],meta[property="og:description"]')) m.content = t(eng(m.content));
  if (L === 'el') await Promise.race([Promise.all(['400 20px "Mona Sans"', '700 20px "Mona Sans"'].map((f) => document.fonts.load(f, 'Ωλά'))), new Promise((r) => setTimeout(r, 1500))]).catch(() => { });
}
auswahl();
links();
wurzel.classList.remove('wechselt');
