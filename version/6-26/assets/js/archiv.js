/* Zusatz fürs Archiv: Umschalter zur heutigen Fassung, sparsames Laden. Die Seite selbst ist unverändert vom Juni 2026. */
(function () {
  function t(s) { return window.__t ? window.__t(s) : s; }
  // Kapitel von damals -> Kapitel von heute
  var ZIEL = { top: 'start', amber: 'koennen', produkt: 'uhr', showroom: 'raum', museum: 'worte', robot: 'figur', karten: 'netz', kino: 'kino', schluss: 'ende' };
  var heute = document.querySelector('.fassung a'), teile = Object.keys(ZIEL).map(function (id) { return document.getElementById(id); }).filter(Boolean), ruht = false;
  function stand() { ruht = false; var c = teile[0]; teile.forEach(function (e) { if (e.getBoundingClientRect().top <= innerHeight * .5) c = e; }); heute.setAttribute('href', heute.getAttribute('href').split('#')[0] + '#' + ZIEL[c.id]); }
  addEventListener('scroll', function () { if (!ruht) { ruht = true; requestAnimationFrame(stand); } }, { passive: true }); stand();
  // Die Figur kommt von spline.design: erst auf Klick laden
  var fb = document.querySelector('.stage .fb'), knopf = document.querySelector('[data-figur]');
  if (knopf) knopf.addEventListener('click', function () { fb.textContent = t('3D wird geladen …'); fb.style.pointerEvents = ''; var s = document.createElement('script'); s.type = 'module'; s.src = 'https://unpkg.com/@splinetool/viewer/build/spline-viewer.js'; s.onerror = function () { fb.textContent = t('Die Figur ist gerade nicht erreichbar.'); }; document.head.appendChild(s); });
})();
