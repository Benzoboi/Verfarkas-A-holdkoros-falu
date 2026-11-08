/* Telefonos kiegészítések: menü gomb a felső sávban, bezáró gomb az előszobán.
   A game.js után tölt be; csak akkor csinál bármit, ha a body-n ott a "touch" osztály. */
(function () {
  if (!document.body.classList.contains('touch')) return;
  const $ = id => document.getElementById(id);
  const bar = document.querySelector('#hud .bar');
  if (bar && !$('mbMenu')) {
    const menu = document.createElement('button');
    menu.id = 'mbMenu';
    menu.type = 'button';
    menu.setAttribute('aria-label', 'Menü');
    menu.textContent = '☰';
    bar.appendChild(menu);
    // a menüben minden gomb kap szöveget is (kívül csak ikon van)
    for (const [id, label] of [['soundBtn', 'Hang'], ['musicBtn', 'Zene'], ['fsBtn', 'Teljes képernyő'], ['abortBtn', 'Megszakítás']]) {
      const b = $(id); if (b) b.dataset.mb = label;
    }

    // nagyítás és napló a menüben (a jobb oldali oszlop így kevesebb helyet foglal)
    const extra = document.createElement('div');
    extra.id = 'mbExtra';
    for (const [label, id] of [['＋', 'tZoomIn'], ['－', 'tZoomOut'], ['📓 Napló', 'tJournal']]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ghost'; b.textContent = label;
      b.onclick = () => { const t = $(id); if (t) t.click(); if (id === 'tJournal') bar.classList.remove('open'); };
      extra.appendChild(b);
    }
    bar.appendChild(extra);

    const toggle = open => {
      bar.classList.toggle('open', open);
      menu.textContent = open ? '✕' : '☰';
    };
    menu.onclick = () => toggle(!bar.classList.contains('open'));
    // egy gomb megnyomása után a menü csukódik (kivéve a nagyítást)
    bar.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && b !== menu && !b.closest('#mbExtra') && bar.classList.contains('open')) toggle(false);
    });
    document.addEventListener('pointerdown', e => { if (bar.classList.contains('open') && !e.target.closest('.bar')) toggle(false); });
  }

  // Fogadó: a sok ikon helyett egy menü gomb; csak a Játék gomb marad kint.
  const hub = document.querySelector('#hubHud .hh-btns');
  if (hub && !$('hbMenu')) {
    const sheet = document.createElement('div');
    sheet.id = 'hbSheet';
    for (const b of Array.from(hub.children)) if (b.tagName === 'BUTTON' && b.id !== 'btnPlay') sheet.appendChild(b);
    for (const [id, label] of [['btnSound', 'Hang'], ['btnLogout', 'Kijelentkezés']]) { const b = sheet.querySelector('#' + id); if (b) b.dataset.mb = label; }
    const menu = document.createElement('button');
    menu.id = 'hbMenu'; menu.type = 'button'; menu.setAttribute('aria-label', 'Menü'); menu.textContent = '☰';
    const hud = $('hubHud');
    hud.appendChild(menu); hud.appendChild(sheet);
    const toggle = open => { sheet.classList.toggle('open', open); menu.textContent = open ? '✕' : '☰'; };
    menu.onclick = () => toggle(!sheet.classList.contains('open'));
    sheet.addEventListener('click', e => { if (e.target.closest('button')) toggle(false); });
    document.addEventListener('pointerdown', e => { if (sheet.classList.contains('open') && !e.target.closest('#hbSheet, #hbMenu')) toggle(false); });
  }

  const head = document.querySelector('#lobbyPanel header');
  if (head && !$('lpClose')) {
    const x = document.createElement('button');
    x.id = 'lpClose'; x.type = 'button'; x.className = 'ghost'; x.setAttribute('aria-label', 'Bezár'); x.textContent = '✕';
    x.onclick = () => { const t = $('lobbyToggle'); if (t) t.click(); };
    head.appendChild(x);
  }
})();
