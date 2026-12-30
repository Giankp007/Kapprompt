/* Kapprompt: Einstieg. Verbindet Seite, Bühne und Welten. */
import { hoehe, taktBei, ENDE } from './core/schnitt.js';
import { t, zahl, ORT } from './core/sprache.js';
import { Buehne } from './core/buehne.js';
import { smooth, clamp, reduce, mobile, params } from './core/util.js';
import { Ton } from './core/ton.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const WELT = {
  kosmos: () => import('./worlds/kosmos.js').then((m) => m.Kosmos), protein: () => import('./worlds/protein.js').then((m) => m.Protein),
  uhr: () => import('./worlds/uhr.js').then((m) => m.Uhr), raum: () => import('./worlds/raum.js').then((m) => m.Raum),
  rauschen: () => import('./worlds/rauschen.js').then((m) => m.Rauschen), figur: () => import('./worlds/figur.js').then((m) => m.Figur),
  netz: () => import('./worlds/netz.js').then((m) => m.Netz), alpen: () => import('./worlds/alpen.js').then((m) => m.Alpen), motor: () => import('./worlds/motor.js').then((m) => m.Motor), loch: () => import('./worlds/loch.js').then((m) => m.Loch), lernen: () => import('./worlds/lernen.js').then((m) => m.Lernen), rennen: () => import('./worlds/rennen.js').then((m) => m.Rennen), forschung: () => import('./worlds/forschung.js').then((m) => m.Forschung),
  tafel: () => import('./worlds/tafel.js').then((m) => m.Tafel), gebirge: () => import('./worlds/gebirge.js').then((m) => m.Gebirge), wolke: () => import('./worlds/wolke.js').then((m) => m.Wolke), webstuhl: () => import('./worlds/webstuhl.js').then((m) => m.Webstuhl), wort: () => import('./worlds/wort.js').then((m) => m.Wort), abend: () => import('./worlds/abend.js').then((m) => m.Abend), morgen: () => import('./worlds/morgen.js').then((m) => m.Morgen),
};
const canvas = $('#buehne'), sections = $$('[data-welt]');
let stage = null;
if (mobile) $$('[data-punkte]').forEach((e) => (e.textContent = zahl(34000)));

/* Textschritte: Ein- und Ausblenden nach Scrollfortschritt */
const steps = sections.map((s) => $$('.schritt,.ki', s).map((el) => ({ el, ki: el.classList.contains('ki'), a: +el.dataset.von, b: +el.dataset.bis, o: -1, prompt: $('.prompt', el) })));
sections.forEach((s, i) => {
  if (s.classList.contains('film')) steps[i].film = s;
});
const tippe = (p) => {
  if (!p || p.dataset.voll) return;
  const t = p.dataset.voll = p.textContent;
  if (reduce) return;
  p.setAttribute('aria-label', t);
  p.textContent = '';
  p.classList.add('tippt');
  let i = 0;
  const go = () => {
    p.textContent = t.slice(0, ++i);
    if (i < t.length) setTimeout(go, 26 + Math.random() * 46);
    else setTimeout(() => p.classList.remove('tippt'), 2600);
  };
  setTimeout(go, 260);
};
function texte(raw, si, enter, geht = 0) {
  let da = 0;
  for (const s of steps[si]) {
    const f = .045,
      i = s.a < 0 ? 1 : smooth(s.a, s.a + f, raw),
      o = s.b >= 1 ? 1 : 1 - smooth(s.b - f, s.b, raw),
      v = Math.min(i, o, 1 - geht, s.a < 0 || s.a > .1 ? 1 : enter);
    if (!s.ki) da = Math.max(da, v);
    if (Math.abs(v - s.o) < .002) continue;
    s.o = v;
    s.el.style.opacity = v.toFixed(3);
    s.el.style.visibility = v < .01 ? 'hidden' : 'visible';
    if (s.ki) {
      if (v < .01) s.el.open = false;
      continue;
    }
    s.el.style.transform = reduce ? '' : `translate3d(0,${((i < 1 || enter < 1 ? 1 - v : v - 1) * 34).toFixed(1)}px,0)`;
    if (v > .4) tippe(s.prompt);
  }
  const e = steps[si].film;
  if (e && Math.abs(da - (e.da ?? -1)) > .01) {
    e.da = da;
    e.style.setProperty('--textda', da.toFixed(2));
  } // ohne Text braucht der Film auf dem Handy keinen dunklen Verlauf
}

/* Kapitelleiste */
const nav = $('.kapitel'), kopf = $('.kopf'), papier = $('.welt.hell'), fuss = $('.fuss'), umschalter = $('.fassung a');
const kapitel = sections.filter((s) => s.dataset.name),
  links = kapitel.map((s) => {
    const a = document.createElement('a');
    a.href = '#' + s.id;
    a.innerHTML = `<span>${s.dataset.name}</span>`;
    nav.append(a);
    return a;
  });
addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const z = $(a.getAttribute('href'));
  if (!z) return;
  e.preventDefault();
  const y = z.getBoundingClientRect().top + scrollY + (z.id === 'start' ? 0 : innerHeight * .12),
    fern = Math.abs(y - scrollY) > innerHeight * 3;
  if (reduce || fern) {
    canvas.classList.remove('da');
    setTimeout(() => {
      scrollTo({ top: y, behavior: 'instant' });
      const i = stage?.items.find((q) => q.el === z);
      Promise.resolve(i && stage.load(i)).then(() => {
        if (i) i.p = i.raw;
        canvas.classList.add('da');
      });
    }, reduce ? 0 : 260);
  } else scrollTo({ top: y, behavior: 'smooth' });
  history.replaceState(null, '', a.getAttribute('href'));
});
let cur = -1, hell = null, ziel = '';
function leiste(info) {
  let c = 0, nr = -1;
  const stand = []; // mehrteilige Kapitel (data-teil) zählen als eines
  for (const i of info) {
    const d = i.el.dataset;
    if (i.el.id === 'uhr') i.el.classList.toggle('oben', i.top < 6);
    if (d.name) {
      nr++;
      if (i.top <= innerHeight * .5) c = nr;
      stand[nr] = [i.top, i.h];
    } else if (d.teil && nr >= 0) stand[nr][1] += i.h;
  }
  stand.forEach(([o, h], j) => links[j].style.setProperty('--f', clamp(-o / Math.max(1, h - innerHeight)).toFixed(4)));
  if (c !== cur) {
    links[cur]?.removeAttribute('aria-current');
    links[c].setAttribute('aria-current', 'true');
    cur = c;
  }
  const alt = kapitel[c].dataset.alt || '';
  if (umschalter && alt !== ziel) {
    ziel = alt;
    umschalter.href = umschalter.href.split('#')[0] + (alt && '#' + alt);
  }
  // Kopf dreht auf dunkle Schrift, sobald die Auflösung oben ankommt; die Leiste macht über Weiss und Fuss Platz
  const vh = innerHeight,
    r = papier.getBoundingClientRect(),
    k = r.top < vh * .38 && r.bottom > vh * .3,
    u = fuss.getBoundingClientRect().top < vh - 30,
    d = r.top < vh * .72 && r.bottom > vh * .72;
  if (k + u * 2 + d * 4 !== hell) {
    hell = k + u * 2 + d * 4;
    kopf.classList.toggle('hell', k);
    nav.classList.toggle('hell', d);
    nav.classList.toggle('weg', u);
    nav.inert = u;
  }
}
/* «Automatisch scrollen mit Musik»: Das Kapitel «Ich» rollt nach der Uhr der Musik (core/schnitt.js) von selbst weiter, jede eigene Bewegung hält es an */
const GRIFF = [['ich-schichten', .82, '[data-kipp="1"]'], ['ich-wort', .72, '[data-wuerfeln]'], ['ich-wort', .84, '[data-wuerfeln]']];
const film = { an: false, J: null, soll: 0 },
  hinweis = Object.assign(document.createElement('p'), { className: 'filmhinweis' });
hinweis.setAttribute('role', 'status');
document.body.append(hinweis);
/* Kleine Taste unten rechts: läuft es, ist sie nur ein Stopp-Zeichen, steht es, heisst sie «Weiter» */
const taste = document.createElement('button');
taste.type = 'button';
taste.className = 'autolauf';
taste.innerHTML = '<i aria-hidden="true"></i><span></span>';
taste.inert = true;
document.body.append(taste);
const anfang = (items) => {
  const i = items.find((q) => q.el.id === 'ich');
  return i.top + scrollY;
};
/* J: Takt, bei dem es losgeht. Ohne Angabe von vorn */
async function filmStart(J = null) {
  if (reduce) {
    if (!ton.an) ton.schalten();
    return;
  }
  if (film.an) return;
  Object.assign(film, { an: true, kennt: true, ab: J, von: J === null ? scrollY : anfang(stage.items), soll: scrollY, getan: new Set() });
  knopf();
  navigator.wakeLock?.request('screen').then((w) => (film.an ? (film.wach = w) : w.release())).catch(() => { });
  if (!film.gesagt) {
    film.gesagt = true;
    hinweis.textContent = t('Klick ins Bild hält an, nochmal klicken scrollt weiter.');
    hinweis.classList.add('da');
    setTimeout(() => hinweis.classList.remove('da'), 5200);
  }
  await ton.filmAn(J);
  if (!film.an) return ton.filmAus();
  stage.nachUhr = true;
}
function filmStopp() {
  if (!film.an) return;
  film.an = false;
  film.halt = performance.now();
  stage.nachUhr = false;
  ton.filmAus();
  film.wach?.release();
  film.wach = null;
  hinweis.classList.remove('da');
  knopf();
}
/* Weiter: genau dort, wo angehalten wurde. Wer inzwischen gescrollt hat, startet an der neuen Stelle */
function filmWeiter() {
  const J = film.J !== null && Math.abs(scrollY - film.soll) < 6 ? film.J : taktBei(scrollY, stage.items, anfang(stage.items));
  filmStart(J >= ENDE - .3 ? 0 : Math.max(0, J));
}
function knopf() {
  taste.classList.toggle('laeuft', film.an);
  taste.lastElementChild.textContent = t(film.an ? 'Stopp' : 'Weiter');
}
const stelle = (items, y) => {
  const i = items.find((q) => q.top + scrollY <= y + innerHeight * .5 && q.top + scrollY + q.h > y + innerHeight * .5);
  return i && [i.el.id, clamp((y - i.top - scrollY) / Math.max(1, i.h - innerHeight))];
};
function filmLauf(items) {
  /* Taste erst zeigen, wenn es einmal von selbst gelaufen ist, und nur in diesem Kapitel */
  const a = items.find((q) => q.el.id === 'ich'),
    z = items.find((q) => q.el.id === 'ende'),
    da = !!film.kennt && a.top < innerHeight * .35 && z.top > -innerHeight * .5;
  if (da !== film.da) {
    film.da = da;
    taste.classList.toggle('da', da);
    taste.inert = !da;
  }
  if (!film.an) return;
  if (ton.takt === null) return;
  if (Math.abs(scrollY - film.soll) > 60 || !ton.an) return filmStopp(); // jemand zieht am Rollbalken
  const J = Math.max(ton.takt, film.ab ?? -1), y = hoehe(J, items, film.von);
  if (y === null) return filmStopp();
  scrollTo({ top: y, behavior: 'instant' });
  film.soll = scrollY;
  film.J = Math.max(0, J);
  const v = hoehe(J + .075, items, film.von);
  ton.vor = v === null ? null : stelle(items, v); // die Musik weiss eine Fünftelsekunde früher, was kommt
  const n = stelle(items, y);
  GRIFF.forEach(([w, p, k], j) => {
    if (n && w === n[0] && n[1] > p && n[1] < p + .1 && !film.getan.has(j)) {
      film.getan.add(j);
      $(k, $('#' + w))?.click();
    }
  });
}
document.addEventListener('visibilitychange', () => { if (film.an) document.hidden ? ton.ctx?.suspend() : ton.ctx?.resume(); });
const FREI = '[data-musik],.laut,.autolauf',
  GRIFFE = 'a,button,input,select,label,summary,details,output,form,canvas:not(#buehne),.kopf,.kapitel,.fuss';
$('[data-musik]')?.addEventListener('click', () => filmStart());
taste.addEventListener('click', () => (film.an ? filmStopp() : filmWeiter()));
for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(e, (x) => {
  if (x.target.closest?.(FREI) || (e === 'keydown' && /^(Shift|Control|Alt|Meta|Tab|Audio|Media| )/.test(x.key))) return;
  filmStopp();
}, { passive: true });
/* Klick ins Bild: Das Drücken hält an, ein neuer Klick spielt weiter. Leertaste wie bei jedem Video */
addEventListener('click', (e) => {
  if (!film.da || !film.kennt || film.an || !e.isTrusted || performance.now() - (film.halt || 0) < 450 || e.target.closest(GRIFFE)) return;
  filmWeiter();
});
addEventListener('keydown', (e) => {
  if (e.key !== ' ' || !film.da || !film.kennt || e.target.closest('a,button,input,select,textarea,summary')) return;
  e.preventDefault();
  film.an ? filmStopp() : filmWeiter();
});
/* Nur auf dem eigenen Rechner: andere Musikfassung über die Adresse, ?musik=eigen oder ?musik=film */
{
  const w = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('musik');
  if (['eigen', 'film'].includes(w)) addEventListener('pointerdown', async () => {
    if (!ton.ctx) ton.bau();
    ton.spur.wahl = w;
    await ton.spur.nimm(w);
  }, { once: true, capture: true });
}

function seite(items, dt) {
  items.forEach((i, k) => {
    if (i.vis) texte(i.raw, k, k ? smooth(innerHeight * .55, 0, i.top) : 1, i.el.id === 'ende' ? 0 : smooth(innerHeight, innerHeight * .74, i.top + i.h));
  });
  leiste(items);
  ton.schritt(items, dt);
  filmLauf(items);
}

/* KI-Schild: Klick daneben oder Escape schliesst es */
const schilder = $$('.ki');
addEventListener('pointerdown', (e) => schilder.forEach((d) => {
  if (d.open && !d.contains(e.target)) d.open = false;
}));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') schilder.forEach((d) => {
    if (d.open) {
      d.open = false;
      d.firstElementChild.focus();
    }
  });
});

/* Uhrzeit */
const zeit = $$('[data-uhrzeit]'),
  tick = () => {
    const d = new Date(), t = d.toLocaleTimeString(ORT, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    zeit.forEach((e) => {
      if (e.textContent !== t) e.textContent = t;
    });
  };
tick();
setInterval(tick, 1000);

const ton = new Ton($('.ton'), $('.laut input'));
try {
  stage = new Buehne(canvas);
  stage.ton = ton;
  sections.forEach((s) => stage.add(s, WELT[s.dataset.welt]));
  stage.onframe = seite;
  window.__buehne = stage;
  stage.measure();
  const erste = stage.items.find((i) => i.top <= innerHeight * .5 && i.top + i.h > innerHeight * .5) || stage.items.find((i) => i.vis) || stage.items[0]; // was die Bildmitte füllt, nicht was am Rand noch hineinragt
  stage.load(erste).then(() => canvas.classList.add('da'));
  stage.start();
  // Rest nacheinander vorladen, sobald die erste Szene steht
  if (!params.has('einzeln') && !navigator.connection?.saveData) erste.ready.then(async () => {
    for (const i of stage.items) {
      await new Promise((r) => (window.requestIdleCallback || setTimeout)(r, { timeout: 1500 }));
      await stage.load(i);
    }
  });
} catch (e) {
  console.warn('Kein WebGL', e);
  sections.forEach((s) => s.classList.add('ohne-3d'));
  const ohne = () => {
    const it = sections.map((el) => {
      const r = el.getBoundingClientRect();
      return { el, top: r.top, raw: clamp(-r.top / Math.max(1, r.height - innerHeight)), vis: r.top < innerHeight && r.bottom > 0 };
    });
    it.forEach((i, k) => i.vis && texte(i.raw, k, 1));
    leiste(it);
  };
  addEventListener('scroll', ohne, { passive: true });
  ohne();
}
