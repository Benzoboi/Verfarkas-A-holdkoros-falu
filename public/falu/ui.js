/* A 2D falu paneljei: előszoba, karakterszerkesztő, szerepkártya, napló, szavazás, eredmény.
   A game.js hívja; az állapotot a window.FALU_STATE-ből olvassa. */
(function () {
  'use strict';

  const F = window.FALU;
  const FR = window.FALU_ROLES;
  const ART = window.FALU_ART;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  window.FALU_UI = function (ctx) {
    const S = window.FALU_STATE;
    const isHost = () => S.host === S.myId;
    let lobbyMsg = null;
    let lobbyCollapsed = false;
    const journal = [];

    /* ------------------------------------------------------- kis portrék */

    const portraitCache = new Map();
    function portrait(look, scale) {
      scale = scale || 2;
      const key = JSON.stringify(look) + scale;
      let src = portraitCache.get(key);
      if (!src) {
        src = ART.characterSheet(look || F.randomLook(1));
        portraitCache.set(key, src);
      }
      const c = document.createElement('canvas');
      c.width = ART.CH_W * scale;
      c.height = ART.CH_H * scale;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(src, 0, 0, ART.CH_W, ART.CH_H, 0, 0, c.width, c.height);
      c.className = 'portrait';
      return c;
    }

    /* =========================================================== előszoba */

    $('lobbyToggle').onclick = () => { lobbyCollapsed = !lobbyCollapsed; renderLobby(); };

    function renderLobby() {
      const show = S.phase === 'lobby';
      $('lobbyToggle').hidden = !show;
      $('lobbyPanel').hidden = !show || lobbyCollapsed;
      $('lobbyToggle').textContent = lobbyCollapsed ? '📜 Előszoba megnyitása' : '✕ Bezár';
      if (!show || lobbyCollapsed || !lobbyMsg) return;
      const m = lobbyMsg;
      const host = isHost();
      const sel = m.settings.selected;
      const n = m.n;

      // Játékosok
      const pl = $('lpPlayers');
      pl.innerHTML = '';
      for (const p of S.roster) {
        const row = el('div', 'lp-player' + (p.online ? '' : ' off'));
        row.appendChild(portrait(p.look, 2));
        row.appendChild(el('span', 'nm', (p.level ? '<b class="lvl">' + p.level + '</b> ' : '') + esc(p.name) + (p.id === S.myId ? ' <i>(te)</i>' : '')));
        if (p.host) row.appendChild(el('span', 'crown', '👑'));
        if (p.bot) row.appendChild(el('span', 'bot-tag', 'gép'));
        if (host && p.id !== S.myId) {
          const kick = el('button', 'mini ghost', '✕');
          kick.title = 'Kidobás';
          kick.onclick = () => { if (p.bot || confirm(p.name + ' kidobása?')) ctx.send({ t: 'kick', id: p.id }); };
          row.appendChild(kick);
        }
        pl.appendChild(row);
      }
      $('lpCount').textContent = n + ' játékos';
      // Botok (csak vadászatban): ha kevesen vagytok, gép irányította falusiak és farkas.
      if (host && (m.settings.variant || 'village') !== 'village') {   // botok a vadászatban és a minijátékokban
        const tools = el('div', 'lp-bots');
        const add = el('button', 'mini', '+ Bot');
        add.title = 'Gép irányította játékos hozzáadása';
        add.onclick = () => ctx.send({ t: 'bot', op: 'add' });
        tools.appendChild(add);
        if (S.roster.some(p => p.bot)) { const rm = el('button', 'mini ghost', '− Bot'); rm.onclick = () => ctx.send({ t: 'bot', op: 'remove' }); tools.appendChild(rm); }
        tools.appendChild(el('small', 'muted', 'Kevesen vagytok? A botok gyűjtenek, menekülnek, lőnek — vagy ők a farkas.'));
        pl.appendChild(tools);
      }

      // Térkép
      const maps = $('lpMaps');
      if (!maps.dataset.done) {
        maps.dataset.done = 1;
        for (const k of F.MAP_KEYS) {
          const m = F.MAPS[k];
          const b = el('button', 'lp-map', '<span class="em">' + m.emoji + '</span><b>' + esc(m.name) + '</b><small>' + esc(m.desc) + '</small>');
          b.dataset.key = k;
          b.onclick = () => { if (isHost()) ctx.send({ t: 'opts', map: k }); };
          maps.appendChild(b);
        }
      }
      const hunting = (m.settings.variant || 'village') !== 'village';   // vadászpályák: vadászat és minijátékok
      for (const b of maps.children) {
        // A csak vadászatra való pályák falu módban nem látszanak; vadászatkor a saját vadászpályás térképek jelölést kapnak.
        b.hidden = !F.mapOk(b.dataset.key, m.settings.variant || 'village');
        b.classList.toggle('hunt', hunting && (F.hasHunt(b.dataset.key) || F.huntOnly(b.dataset.key)));
        const md = F.MAPS[b.dataset.key];
        b.querySelector('small').textContent = hunting && md.huntDesc ? md.huntDesc : md.desc;
        b.classList.toggle('on', b.dataset.key === (m.settings.map || F.DEFAULT_MAP));
        b.disabled = !host && b.dataset.key !== m.settings.map;
      }

      // Szerepek
      const box = $('lpRoles');
      box.innerHTML = '';
      const wolfRow = roleRow('werewolf', null);
      const stepper = el('div', 'stepper');
      const minus = el('button', 'mini', '−'), plus = el('button', 'mini', '+');
      minus.disabled = !host || sel.wolves <= 1;
      plus.disabled = !host || sel.wolves >= FR.maxWolves(Math.max(n, FR.MIN_PLAYERS));
      minus.onclick = () => sendRoles(sel.wolves - 1, sel.roles);
      plus.onclick = () => sendRoles(sel.wolves + 1, sel.roles);
      stepper.append(minus, el('b', null, String(sel.wolves)), plus);
      wolfRow.querySelector('.ctl').appendChild(stepper);
      box.appendChild(wolfRow);
      const vill = Math.max(0, n - sel.wolves - FR.specialSlots(sel));
      const villRow = roleRow('villager', null);
      villRow.querySelector('.ctl').appendChild(el('b', 'auto', vill + ' db'));
      box.appendChild(villRow);
      box.appendChild(el('div', 'lp-sub', 'Különleges szerepek'));
      for (const k of FR.SPECIALS) {
        const row = roleRow(k, sel);
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!sel.roles[k];
        cb.disabled = !host;
        cb.onchange = () => { const r = Object.assign({}, sel.roles); r[k] = cb.checked; sendRoles(sel.wolves, r); };
        row.querySelector('.ctl').appendChild(cb);
        box.appendChild(row);
      }

      // Összefoglaló és ajánlás
      $('lpSummary').textContent = FR.describe(Math.max(n, FR.MIN_PLAYERS), sel) + (m.settings.custom ? ' (egyéni)' : ' (ajánlott)');
      $('lpError').textContent = m.err || '';
      $('lpRec').innerHTML = '<b>' + n + ' főre ajánlott:</b> ' + esc(FR.describe(Math.max(n, FR.MIN_PLAYERS), m.rec));
      $('lpRecBtn').hidden = !host || !m.settings.custom;
      const tbl = $('lpRecTable');
      if (!tbl.dataset.done) {
        tbl.dataset.done = 1;
        let html = '';
        for (let i = FR.MIN_PLAYERS; i <= FR.MAX_PLAYERS; i++) html += '<tr><td>' + i + ' fő</td><td>' + esc(FR.describe(i, FR.recommend(i))) + '</td></tr>';
        tbl.innerHTML = html;
      }

      // Beállítások
      const st = m.settings;
      for (const [id, key] of [['optDay', 'daySec'], ['optVote', 'voteSec'], ['optNight', 'nightSec']]) {
        const inp = $(id);
        if (document.activeElement !== inp) inp.value = st[key];
        inp.disabled = !host;
      }
      $('optFirstVote').checked = !!st.firstDayVote; $('optFirstVote').disabled = !host;
      if (document.activeElement !== $('optNeeds')) $('optNeeds').value = String(st.needs == null ? 2 : st.needs);
      $('optNeeds').disabled = !host;
      if (document.activeElement !== $('optWolfName')) $('optWolfName').value = st.wolfName || 'hidden';
      if (document.activeElement !== $('optCorpses')) $('optCorpses').value = st.corpses || 'inspect';
      $('optSleep').checked = st.sleep !== false;
      $('optCollide').checked = !!st.bump;
      $('optEvents').checked = st.events !== false; $('optEvents').disabled = !host;
      $('optNeedsAll').checked = st.needsAll !== false; $('optNeedsAll').disabled = !host || !st.needs;
      $('optNightTasks').checked = st.nightTasks !== false; $('optNightTasks').disabled = !host;
      $('optTrial').checked = st.trial !== false; $('optTrial').disabled = !host;
      // Játék: vérfarkas falu vagy Vadászat — a Vadászatnál a falu-beállítások eltűnnek.
      const hunt = (st.variant || 'village') !== 'village';
      $('lobbyPanel').classList.toggle('hunt', hunt);
      $('lobbyPanel').classList.toggle('hide', st.variant === 'hide');
      $('lobbyPanel').classList.toggle('bomb', st.variant === 'bomb');
      $('lobbyPanel').classList.toggle('survive', st.variant === 'survive');
      $('lobbyPanel').classList.toggle('sumo', st.variant === 'sumo');
      $('lobbyPanel').classList.toggle('spleef', st.variant === 'spleef');
      $('lobbyPanel').classList.toggle('islands', st.variant === 'islands');
      for (const b of document.querySelectorAll('#lpIslands [data-isl]')) { b.classList.toggle('on', (st.islands || '2v2') === b.dataset.isl); b.disabled = !host; }
      { const n = $('islNote'); if (n) n.textContent = (m.n | 0) + ' játékos a szobában' + (m.err ? ' — ' + m.err : ''); }
      document.body.classList.toggle('hunt-mode', hunt);   // vadászatkor nincs végrendelet, más a billentyű-súgó
      // Csak a szerver által engedett játékmódok látszanak (most csak a Vadászat — akkor a választó el is tűnik).
      const variants = m.variants || ['village', 'hunt'];
      $('lpVariants').hidden = variants.length < 2;
      for (const b of document.querySelectorAll('#lpVariants [data-variant]')) { b.hidden = !variants.includes(b.dataset.variant); b.classList.toggle('on', (st.variant || 'village') === b.dataset.variant); b.disabled = !host; }
      if (document.activeElement !== $('optHunt')) $('optHunt').value = st.huntSec || 240;
      $('optHunt').disabled = !host;
      for (const b of document.querySelectorAll('#lpPresets [data-preset]')) {
        b.classList.toggle('on', st.preset === b.dataset.preset);
        b.disabled = !host;
      }
      $('lpPresetNote').textContent = st.preset === 'custom' ? '✏️ Egyéni beállítás (a részleteknél átállítva)' : host ? '' : 'A játékmódot a szobagazda választja.';
      for (const id of ['optWolfName', 'optCorpses', 'optSleep', 'optCollide']) $(id).disabled = !host;

      $('startBtn').hidden = !host;
      $('startBtn').disabled = !!m.err;
      $('startWait').hidden = host;
    }

    function roleRow(k, sel) {
      const r = FR.ROLES[k];
      const row = el('div', 'lp-role' + (sel && sel.roles[k] ? ' on' : ''));
      row.style.setProperty('--rc', r.color);
      const head = el('div', 'head');
      head.appendChild(el('span', 'em', r.emoji));
      const txt = el('div', 'txt', '<b>' + esc(r.name) + (r.count > 1 ? ' ×' + r.count : '') + '</b>' +
        (r.advanced ? ' <span class="badge">haladó</span>' : '') +
        (r.team === 'wolf' ? ' <span class="badge wolf">farkas oldal</span>' : r.team === 'tanner' ? ' <span class="badge">egyedül</span>' : '') +
        '<small>' + esc(r.short) + '</small>');
      head.appendChild(txt);
      head.appendChild(el('div', 'ctl'));
      row.appendChild(head);
      const how = el('p', 'how', esc(r.how));
      how.hidden = true;
      txt.onclick = () => { how.hidden = !how.hidden; };
      txt.title = 'Kattints a részletekért';
      row.appendChild(how);
      return row;
    }

    function sendRoles(wolves, roles) { ctx.send({ t: 'roles', wolves, roles }); }
    $('lpRecBtn').onclick = () => ctx.send({ t: 'recommend' });
    $('startBtn').onclick = () => ctx.send({ t: 'start' });
    $('lpRecToggle').onclick = () => { $('lpRecTable').hidden = !$('lpRecTable').hidden; };
    for (const id of ['optDay', 'optVote', 'optNight', 'optFirstVote', 'optNeeds', 'optWolfName', 'optCorpses', 'optSleep', 'optCollide', 'optEvents', 'optNeedsAll', 'optNightTasks', 'optTrial']) {
      $(id).addEventListener('change', () => ctx.send({
        t: 'opts', daySec: $('optDay').value, voteSec: $('optVote').value, nightSec: $('optNight').value,
        firstDayVote: $('optFirstVote').checked, needs: Number($('optNeeds').value),
        wolfName: $('optWolfName').value, corpses: $('optCorpses').value, sleep: $('optSleep').checked, bump: $('optCollide').checked,
        events: $('optEvents').checked,
        needsAll: $('optNeedsAll').checked, nightTasks: $('optNightTasks').checked, trial: $('optTrial').checked
      }));
    }

    /* ======================================================= szükségletek */

    const FOOD_EMOJI = { berries: '🫐', fish: '🐟', cooked: '🍖', bread: '🍞' };
    function bar(id, v, low) {
      const row = $(id);
      row.querySelector('i').style.width = Math.max(0, Math.min(100, v)) + '%';
      row.classList.toggle('low', v <= low);
      row.classList.toggle('empty', v <= 0);
    }
    function renderNeeds(m) {
      const box = $('needs');
      const show = S.phase === 'play' && S.alive && (m.on || m.logs != null || m.sleepOn);
      box.hidden = !show;
      if (!show) { $('invBar').hidden = true; $('invTip').hidden = true; }
      $('sleepBox').hidden = !(show && m.sleeping);
      if (m.sleeping) $('sleepBox').innerHTML = m.dozing ? '😴 Elbóbiskoltál…' : '😴 Alszol… <kbd>E</kbd> felébredni';
      if (!show) return;
      const all = m.all !== false;
      $('ndFood').hidden = !m.on;
      for (const id of ['ndWater', 'ndWarm', 'ndOil']) $(id).hidden = !m.on || !all;
      // Egyszerűsített módban egyetlen sáv: az erő (evéssel töltöd).
      $('ndFood').querySelector('span').textContent = all ? '🍖' : '💪';
      $('ndFood').title = all ? 'Jóllakottság — horgássz, szedj bogyót, kérj kenyeret. [Q]: enni' : 'Erő — egyél, hogy bírd: horgássz, szedj bogyót, kérj kenyeret. [Q]: enni';
      $('ndRest').hidden = !m.sleepOn;
      if (m.sleepOn) bar('ndRest', m.r, 20);
      if (m.on) {
        bar('ndFood', m.h, 25); bar('ndWater', m.w, 25); bar('ndWarm', m.c, 25); bar('ndOil', m.o, 20);
        $('ndFood').classList.toggle('wolf', !!m.wolf);
        $('ndOil').classList.toggle('off', !m.lantern);
      }
      renderInv(m);
      const warn = [];
      if (m.on && m.wolf) warn.push('🐺 Farkasként nem éhezel');
      if (m.on && m.weak) warn.push(m.all !== false ? '😵 Gyenge vagy — egyél, igyál!' : '😵 Elfogyott az erőd — egyél!');
      if (m.on && m.cold && m.all !== false) warn.push('🥶 Fázol — keress meleg házat!');
      if (m.on && !m.lantern && m.all !== false) warn.push('🏮 A lámpásod nem ég');
      if (m.on && m.bad) warn.push('⚠️ Még egy ilyen éjszaka végzetes lehet');
      if (m.sleepOn && m.r <= 25 && !m.sleeping) warn.push(m.r <= 0 ? '🌀 Kimerültél — bármikor elbóbiskolhatsz!' : '🌀 Fáradt vagy — furcsa dolgokat láthatsz');
      $('ndWarn').innerHTML = warn.map(esc).join('<br>');
    }

    /* ======================================================== eszköztár */

    const FOOD_INFO = {
      berries: ['Bogyó', '+12 jóllakottság'],
      fish: ['Nyers hal', '+14 jóllakottság — a kandallónál megsütheted, úgy +40'],
      cooked: ['Sült hal', '+40 jóllakottság'],
      bread: ['Kenyér', '+30 jóllakottság']
    };
    const inv = { m: null, prev: null };
    const slotEl = k => document.querySelector('#invBar [data-slot="' + k + '"]');

    function animate(el, cls, text, minus) {
      if (!el) return;
      el.classList.remove('pop', 'used', 'shake');
      void el.offsetWidth;   // újraindítja az animációt
      el.classList.add(cls);
      if (text) {
        const f = document.createElement('span');
        f.className = 'inv-float' + (minus ? ' minus' : '');
        f.textContent = text;
        el.appendChild(f);
        setTimeout(() => f.remove(), 1200);
      }
    }

    /** Mi van nálad: egy-egy hely a kosár minden ételének, kulacs, lámpás, tűzifa; házban a tűz és a kamra. */
    function renderInv(m) {
      const bar = $('invBar');
      bar.hidden = false;
      const p = inv.prev;
      const basket = m.on ? m.basket || [] : [];
      for (let i = 0; i < 3; i++) {
        const el = slotEl('b' + i);
        el.hidden = !m.on;
        const f = basket[i];
        el.classList.toggle('empty', !f);
        el.querySelector('.ic').textContent = f ? FOOD_EMOJI[f] : '🧺';
      }
      if (m.on && p && p.on) {
        const before = (p.basket || []).length, now = basket.length;
        if (now > before) animate(slotEl('b' + (now - 1)), 'pop', '+' + FOOD_EMOJI[basket[now - 1]]);
      }
      // Kulacs: három korty
      const all = m.all !== false;
      const fl = slotEl('flask');
      fl.hidden = !m.on || !all;
      if (m.on) {
        fl.classList.toggle('empty', !m.flask);
        fl.querySelector('.pips').innerHTML = [0, 1, 2].map(i => '<i class="' + (i < m.flask ? 'on' : '') + '"></i>').join('');
        if (p && p.on && m.flask > p.flask) animate(fl, 'pop', '+' + (m.flask - p.flask) + ' 💧');
        if (p && p.on && m.flask < p.flask) animate(fl, 'used');
      }
      // Lámpás: olaj és hogy ég-e
      const ln = slotEl('lantern');
      ln.hidden = !m.on;
      if (m.on) {
        ln.classList.toggle('lit', !!m.lantern && m.o > 0);
        ln.classList.toggle('off', !m.lantern || m.o <= 0);
        ln.querySelector('.meter').hidden = !all;
        ln.querySelector('.meter b').style.width = Math.max(0, m.o) + '%';
        ln.querySelector('.meter').classList.toggle('low', m.o <= 20);
        if (p && p.on && m.o > p.o + 5) animate(ln, 'pop', '+🛢️');
      }
      // Tűzifa (deszkának is ez kell — akkor is látszik, ha a túlélés ki van kapcsolva)
      const lg = slotEl('logs');
      const logs = m.logs || 0;
      lg.classList.toggle('empty', !logs);
      lg.querySelector('.cnt').textContent = logs + '/3';
      if (p && logs > (p.logs || 0)) animate(lg, 'pop', '+🪵');
      if (p && logs < (p.logs || 0)) animate(lg, 'used', '−🪵', true);
      // Házban: a kandalló tüze és (otthon) a kamra
      const fu = slotEl('fuel'), pa = slotEl('pantry');
      fu.hidden = !(m.on && m.fuel != null);
      pa.hidden = !(m.on && m.pantry != null);
      if (!fu.hidden) { fu.querySelector('.meter b').style.width = m.fuel + '%'; fu.querySelector('.meter').classList.toggle('low', m.fuel <= 20); fu.classList.toggle('off', !m.fuel); }
      if (!pa.hidden) { pa.querySelector('.cnt').textContent = m.pantry + '/6'; pa.classList.toggle('empty', !m.pantry); }
      $('invBar').querySelector('.ctx-sep').hidden = fu.hidden && pa.hidden;
      $('invBar').querySelectorAll('.inv-sep')[0].hidden = !m.on;
      inv.m = m;
      inv.prev = { on: m.on, basket: basket.slice(), flask: m.flask, o: m.o, logs };
      if (tipSlot) showTip(tipSlot);
    }

    function tipFor(k) {
      const m = inv.m || {};
      const touch = document.body.classList.contains('touch');
      const use = touch ? 'Koppints' : 'Kattints';
      if (k[0] === 'b') {
        const f = (m.basket || [])[Number(k[1])];
        if (!f) return '<b>🧺 Üres kosárhely</b><small>Horgássz, szedj bogyót, vagy kérj kenyeret a péktől.</small>';
        const [name, eff] = FOOD_INFO[f];
        return '<b>' + FOOD_EMOJI[f] + ' ' + name + '</b><br>' + eff +
          '<small>' + use + ': megenni' + (touch ? ' · 🎁: odaadni' : ' · jobb klikk: odaadni a melletted állónak') + '</small>';
      }
      if (k === 'flask') return '<b>🫗 Kulacs — ' + (m.flask || 0) + '/3 korty</b><br>Kortyonként +35 víz<small>' + use + ': inni (T) · a kútnál megtöltheted</small>';
      if (k === 'lantern') return '<b>🏮 Lámpás — ' + (m.lantern ? 'ég' : 'nem ég') + '</b><br>Olaj: ' + (m.o || 0) + '%<small>' + use + ': be/ki (F) · olajat nappal a templomban kapsz</small>';
      if (k === 'logs') return '<b>🪵 Tűzifa — ' + (m.logs || 0) + '/3</b><br>A kandallóba rakhatod (E a kandallónál), vagy deszkát szögelhetsz belőle az ajtóra<small>Fát az erdőszélen vághatsz</small>';
      if (k === 'fuel') return '<b>🔥 Kandalló — ' + (m.fuel || 0) + '%</b><br>Ameddig ég, meleg van a házban';
      if (k === 'pantry') return '<b>🥫 Kamra — ' + (m.pantry || 0) + '/6</b><br>A ládánál pakolhatsz be és vehetsz ki ételt';
      return '';
    }
    let tipSlot = null;
    function showTip(k) {
      tipSlot = k;
      const tip = $('invTip');
      tip.innerHTML = tipFor(k);
      tip.hidden = false;
    }
    function hideTip() { tipSlot = null; $('invTip').hidden = true; }

    function useSlot(k, give) {
      const m = inv.m;
      if (!m || S.phase !== 'play') return;
      const el = slotEl(k);
      if (k[0] === 'b') {
        const i = Number(k[1]);
        if (!(m.basket || [])[i]) { animate(el, 'shake'); return; }
        ctx.send({ t: 'key', k: give ? 'G' : 'Q', i });
        animate(el, 'used', give ? '🎁' : '😋', true);
      } else if (k === 'flask') {
        if (!m.flask) { animate(el, 'shake'); }
        ctx.send({ t: 'key', k: 'T' });
      } else if (k === 'lantern') {
        if (m.o <= 0) animate(el, 'shake');
        ctx.send({ t: 'key', k: 'F' });
      } else if (k === 'logs') {
        animate(el, 'shake');
        showTip(k);
      }
    }

    for (const el of document.querySelectorAll('#invBar .inv-slot')) {
      const k = el.dataset.slot;
      el.addEventListener('click', e => {
        e.preventDefault(); el.blur();
        if (el.dataset.lp) { delete el.dataset.lp; return; }   // hosszú nyomás volt: csak megmutatta, mi ez
        useSlot(k, e.shiftKey);
      });
      el.addEventListener('contextmenu', e => { e.preventDefault(); useSlot(k, true); });
      el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(k); });
      el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
      // Érintésnél hosszan nyomva mutatja, mi ez
      let lp = null;
      el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') lp = setTimeout(() => { showTip(k); lp = 'shown'; el.dataset.lp = '1'; }, 450); });
      el.addEventListener('pointerup', () => { if (lp && lp !== 'shown') clearTimeout(lp); if (lp === 'shown') setTimeout(hideTip, 1600); lp = null; });
    }

    /* ============================================== hirdetőtábla, bíróság */

    const CAUSE_TEXT = { wolf: '🐺 a farkas ölte meg', poison: '🧪 megmérgezték', vote: '🪢 a falu felakasztotta', hunter: '🏹 a vadász lelőtte',
      grief: '💔 belehalt a bánatba', starve: '🍖 éhen halt', cold: '🥶 megfagyott' };
    function renderBoard() {
      const list = (S.board || []).slice().reverse();
      $('bdList').innerHTML = !list.length ? '<p class="muted">Még senki sem halt meg. Ide kerül, ki, mikor és hogyan halt meg — és a végrendelete.</p>'
        : list.map(e => '<div class="bd-item"><div class="bd-head"><b>☠️ ' + esc(e.name) + '</b> <span class="muted">' + e.day + '. nap</span></div>' +
          '<div>' + esc(e.role || '') + ' · ' + (e.cause ? CAUSE_TEXT[e.cause] || e.cause : '❔ ismeretlen ok' + (e.place ? ' (' + esc(e.place) + ')' : '')) +
          (e.by ? ' <span class="muted">— ' + esc(e.by) + ' vizsgálta meg</span>' : '') + '</div>' +
          (e.will ? '<blockquote>📜 „' + esc(e.will) + '”</blockquote>' : '<div class="muted small">Nem hagyott végrendeletet.</div>') + '</div>').join('');
    }
    $('bdClose').onclick = () => { $('boardPanel').hidden = true; };

    function renderTrial() {
      const tr = S.trial;
      const phase = S.clock && S.clock.phase;
      const on = !!tr && S.phase === 'play' && (phase === 'trial' || phase === 'judge');
      $('trialBanner').hidden = !on;
      if (on) $('trialBanner').innerHTML = phase === 'trial'
        ? '⚖️ <b>' + esc(tr.name) + '</b> a vádlottak padján — ' + (tr.pid === S.myId ? 'védekezz! Most csak te beszélhetsz, mindenki hall.' : 'hallgasd meg a védekezését.')
        : '⚖️ Ítélet <b>' + esc(tr.name) + '</b> ügyében · ' + (tr.cast || 0) + ' szavazat';
      const judging = on && phase === 'judge';
      $('judgePanel').hidden = !judging;
      if (!judging) return;
      $('jpWho').innerHTML = 'Bűnös <b>' + esc(tr.name) + '</b>? Ha több a bűnös szavazat, felakasztják.';
      const can = S.alive && tr.pid !== S.myId;
      for (const b of document.querySelectorAll('#judgePanel .jp-btn')) { b.disabled = !can; b.classList.toggle('on', S.myJudge === b.dataset.v); }
      $('jpNote').textContent = tr.pid === S.myId ? 'Rólad döntenek — te nem szavazhatsz.' : !S.alive ? 'Halottként nem szavazhatsz.' : 'Bárhonnan szavazhatsz.';
    }
    for (const b of document.querySelectorAll('#judgePanel .jp-btn')) b.onclick = () => ctx.send({ t: 'judge', v: b.dataset.v });

    let fishTimer = null;
    function renderFish(st) {
      const box = $('fishBox');
      clearTimeout(fishTimer);
      box.classList.toggle('bite', st === 'bite');
      if (st === 'cast') { box.textContent = '🎣 Várj a kapásra… (ne mozdulj)'; box.hidden = false; }
      else if (st === 'bite') { box.textContent = '❗ KAPÁS! Nyomd az [E]-t!'; box.hidden = false; }
      else { box.hidden = true; }
    }

    /* ================================================= karakterszerkesztő */

    let draft = null, previewDir = 0, owned = [];
    const SHOP = window.FALU_SHOP;
    const named = slot => SHOP.ITEMS.filter(i => i.slot === slot);
    const PARTS = [
      { key: 'skin', label: 'Bőrszín', swatch: ART.SKINS },
      { key: 'hair', label: 'Haj színe', swatch: ART.HAIRS },
      { key: 'style', label: 'Hajfazon', names: ART.STYLE_NAMES },
      { key: 'tunic', label: 'Szín', swatch: ART.TUNICS },
      { key: 'shirt', label: 'Felső', items: named('shirt') },
      { key: 'pants', label: 'Nadrág', items: named('pants') },
      { key: 'shoes', label: 'Cipő', items: named('shoes') },
      { key: 'hat', label: 'Fejfedő', items: named('hat') },
      { key: 'extra', label: 'Kiegészítő', items: named('extra') },
      { key: 'pet', label: 'Kisállat', items: named('pet') },
      { key: 'pacc', label: 'Állatkellék', items: named('pacc') },
      { key: 'fur', label: 'Farkasbunda', items: named('fur') },
      { key: 'kfx', label: 'Ölési effekt', items: named('kfx') },
      { key: 'dfx', label: 'Halál-effekt', items: named('dfx') }
    ];

    $('editBtn').onclick = openEditor;
    async function openEditor() {
      const mine = S.roster.find(p => p.id === S.myId);
      if (!mine) return;
      draft = SHOP.cleanLook(mine.look);
      // A teljes kinézet (bunda, effektek is) a fiókodból jön — a névsor ezeket a többiek elől elrejti.
      try { const r = await fetch('/api/me'); if (r.ok) { const u = (await r.json()).user; owned = u.owned; draft = SHOP.cleanLook(u.look); } } catch (e) { /* offline: csak az ingyenesek */ }
      $('edName').value = mine.name;
      $('edName').disabled = true;
      $('editor').hidden = false;
      renderEditor();
    }

    function renderEditor() {
      const prev = $('edPreview');
      const g = prev.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, prev.width, prev.height);
      const sheet = ART.characterSheet(draft);
      g.drawImage(sheet, 0, previewDir * ART.CH_H, ART.CH_W, ART.CH_H, 0, 0, prev.width, prev.height);

      const rows = $('edRows');
      rows.innerHTML = '';
      for (const part of PARTS) {
        const row = el('div', 'ed-row');
        row.appendChild(el('label', null, part.label));
        const ctl = el('div', 'ed-ctl');
        if (part.swatch) {
          part.swatch.forEach((c, i) => {
            const b = el('button', 'sw' + (draft[part.key] === i ? ' on' : ''));
            b.style.background = c;
            b.title = part.key === 'tunic' ? F.TUNIC_NAMES[i] : part.key === 'hair' ? ART.HAIR_NAMES[i] : '';
            b.onclick = () => { draft[part.key] = i; renderEditor(); };
            ctl.appendChild(b);
          });
        } else if (part.items) {
          // Csak a ruhatárad darabjai között lapozol (ingyenes + megvett); a többi a fogadó boltjában kapható.
          const mineOf = part.items.filter(it => SHOP.wearable(part.key, it.v, owned));
          const idx = Math.max(0, mineOf.findIndex(it => it.v === draft[part.key]));
          const l = el('button', 'mini', '◀'), r = el('button', 'mini', '▶');
          // Másik kisállatra váltva a színváltozat (ami csak az adott állaté) alapra áll.
          const pick = it => { draft[part.key] = it.v; if (part.key === 'pet') draft.pv = 0; renderEditor(); };
          l.onclick = () => pick(mineOf[(idx + mineOf.length - 1) % mineOf.length]);
          r.onclick = () => pick(mineOf[(idx + 1) % mineOf.length]);
          const it = mineOf[idx];
          ctl.append(l, el('span', 'nm', it ? it.name : '—'), r);
          const more = part.items.length - mineOf.length;
          if (more) ctl.appendChild(el('small', 'ed-more', '+' + more + ' a boltban'));
        } else {
          const l = el('button', 'mini', '◀'), r = el('button', 'mini', '▶');
          const n = part.names.length;
          l.onclick = () => { draft[part.key] = (draft[part.key] + n - 1) % n; renderEditor(); };
          r.onclick = () => { draft[part.key] = (draft[part.key] + 1) % n; renderEditor(); };
          ctl.append(l, el('span', 'nm', part.names[draft[part.key]]), r);
        }
        row.appendChild(ctl);
        rows.appendChild(row);
      }
    }

    $('edTurn').onclick = () => { previewDir = [0, 2, 3, 1][[0, 1, 2, 3].indexOf(previewDir)]; renderEditor(); };
    $('edRandom').onclick = () => {
      const r = SHOP.randomFreeLook(Math.floor(Math.random() * 1e9));
      for (const k of ['skin', 'hair', 'style', 'tunic']) draft[k] = r[k];
      renderEditor();
    };
    $('edCancel').onclick = () => { $('editor').hidden = true; };
    $('edSave').onclick = () => {
      ctx.send({ t: 'look', look: draft });
      $('editor').hidden = true;
    };

    /* ========================================================== szerepkártya */

    function showRoleCard() {
      const r = S.role;
      if (!r || !r.role) return;
      const def = FR.ROLES[r.role];
      const c = $('roleCard');
      c.style.setProperty('--rc', def.color);
      $('rcEmoji').textContent = def.emoji;
      $('rcName').textContent = def.name;
      $('rcTeam').textContent = def.teamText || (def.team === 'wolf' ? 'A farkasok oldalán állsz' : def.team === 'tanner' ? 'Egyedül játszol' : 'A falu oldalán állsz');
      const alt = S.settings && S.settings.variant === 'hunt' && FR.HUNT_HOW[r.role];
      $('rcShort').textContent = alt ? alt.short : def.short;
      $('rcHow').textContent = alt ? alt.how : def.how;
      const extra = [];
      if (r.mates && r.mates.length) {
        const who = r.role === 'mason' ? 'A másik szabadkőműves' : 'A farkasok';
        extra.push(who + ': <b>' + r.mates.map(m => esc(m.name)).join(', ') + '</b>');
      } else if (r.role === 'werewolf') extra.push('Te vagy az egyetlen farkas.');
      if (r.lover) extra.push('💘 Szerelmed: <b>' + esc(r.lover.name) + '</b>');
      if (r.witch) extra.push('Életmentő ital: ' + (r.witch.heal ? 'megvan' : 'elfogyott') + ' · Méreg: ' + (r.witch.poison ? 'megvan' : 'elfogyott'));
      $('rcExtra').innerHTML = extra.join('<br>');
      const intro = !localStorage.getItem(INTRO_KEY) && !(S.settings && (S.settings.variant || 'village') !== 'village');
      $('rcIntro').hidden = !intro;
      if (intro) $('rcIntro').innerHTML = introHtml();
      c.hidden = false;
    }
    $('rcClose').onclick = () => {
      $('roleCard').hidden = true;
      if (!$('rcIntro').hidden) localStorage.setItem(INTRO_KEY, '1');
      document.dispatchEvent(new Event('rolecardclosed'));
    };
    for (const b of document.querySelectorAll('#lpPresets [data-preset]')) b.onclick = () => ctx.send({ t: 'opts', preset: b.dataset.preset });
    for (const b of document.querySelectorAll('#lpVariants [data-variant]')) b.onclick = () => ctx.send({ t: 'opts', variant: b.dataset.variant });
    for (const b of document.querySelectorAll('#lpIslands [data-isl]')) b.onclick = () => ctx.send({ t: 'opts', islands: b.dataset.isl });
    $('optHunt').addEventListener('change', () => ctx.send({ t: 'opts', huntSec: $('optHunt').value }));

    /** Első játéknál pár sor arról, hogyan kell játszani (a beállítások szerint). */
    const INTRO_KEY = 'falu-intro-v1';
    function introHtml() {
      const st = S.settings || {};
      const touch = document.body.classList.contains('touch');
      const lines = [
        (touch ? '🕹️ Mozogj a joystickkal' : '🕹️ Mozogj a WASD-vel') + ', és beszélgess — csak a közelben állók hallanak.',
        '🌙 Estére menj haza! Éjjel a farkasok vadásznak — ' + (touch ? 'az <b>E</b> gombbal' : 'az <b>E</b>-vel') + ' deszkázhatod el az ajtód (fa kell hozzá).',
        '🔔 Ha megszólal a harang, a főtéren szavaztok: kit akasszon fel a falu?',
        st.needs ? (st.needsAll !== false
          ? '🍖 Egyél (horgássz, szedj bogyót, kérj kenyeret), igyál a kútnál, vágj fát a kandallóba, és kérj olajat a lámpásodba a templomban.'
          : '🍖 Figyelj az erődre: horgássz, szedj bogyót, kérj kenyeret a péktől.') : null,
        st.nightTasks !== false ? '✦ Éjjel a csillaggal jelölt helyeken nyomokat találhatsz — de vigyázz, kint vannak a farkasok!' : null
      ].filter(Boolean);
      return '<h3>Első játékod? Így megy:</h3><ul>' + lines.map(l => '<li>' + l + '</li>').join('') + '</ul>';
    }
    $('roleChip').onclick = showRoleCard;

    function renderChip() {
      const r = S.role;
      $('roleChip').hidden = !r || !r.role;
      if (r && r.role) {
        const def = FR.ROLES[r.role];
        $('roleChip').innerHTML = def.emoji + ' ' + esc(def.name) + (S.alive ? '' : ' · <i>halott</i>');
        $('roleChip').style.setProperty('--rc', def.color);
      }
    }

    /* =============================================================== napló */

    function renderJournal() {
      const list = $('jrList');
      list.innerHTML = journal.length ? '' : '<p class="muted">Még nincs bejegyzés. Éjjel a ✦ jelű helyeken végzett feladatokért hajnalban nyomokat kapsz.</p>';
      for (const j of journal.slice().reverse()) list.appendChild(el('div', 'jr-item', '<span>' + j.day + '. nap</span> ' + esc(j.text)));
      $('journalBtn').textContent = '📓 Napló' + (journal.length ? ' (' + journal.length + ')' : '');
    }
    $('journalBtn').onclick = () => toggleJournal();
    // Végrendelet: a naplóban írható, halálkor a főtéri táblára kerül.
    $('willSave').onclick = () => { ctx.send({ t: 'will', text: $('willText').value }); $('willSave').textContent = '✔ Mentve'; setTimeout(() => { $('willSave').textContent = 'Mentés'; }, 1500); };
    $('willText').addEventListener('keydown', e => e.stopPropagation());
    $('jrClose').onclick = () => toggleJournal(false);
    function toggleJournal(force) {
      const p = $('journal');
      p.hidden = force === undefined ? !p.hidden : !force;
      renderJournal();
    }

    /* ============================================================ szavazás */

    function renderVotes() {
      const panel = $('votePanel');
      const voting = S.phase === 'play' && S.clock && S.clock.phase === 'vote';
      panel.hidden = !voting;
      if (!voting) return;
      const living = S.roster.filter(p => !p.dead);
      const counts = {};
      for (const [voter, target] of Object.entries(S.votes)) if (target !== 'skip') counts[target] = (counts[target] || 0) + 1;
      const list = $('vpList');
      list.innerHTML = '';
      const myVote = S.votes[S.myId];
      for (const p of living) {
        const voters = Object.entries(S.votes).filter(([, t]) => t === p.id).map(([v]) => (S.roster.find(x => x.id === v) || {}).name);
        const b = el('button', 'vp-row' + (myVote === p.id ? ' on' : ''));
        b.appendChild(portrait(p.look, 1));
        b.appendChild(el('span', 'nm', esc(p.name)));
        b.appendChild(el('span', 'cnt', counts[p.id] ? '🗳 ' + counts[p.id] : ''));
        b.title = voters.length ? 'Rá szavazott: ' + voters.join(', ') : '';
        b.disabled = !S.alive || p.id === S.myId;
        b.onclick = () => ctx.send({ t: 'vote', target: p.id });
        list.appendChild(b);
      }
      $('vpSkip').classList.toggle('on', myVote === 'skip');
      $('vpSkip').disabled = !S.alive;
    }
    $('vpSkip').onclick = () => ctx.send({ t: 'vote', target: 'skip' });

    /* ============================================================== óra */

    let clockText = '';
    function clockLabel(t) {
      if (S.phase === 'lobby') return '🏠 Előszoba · a szobagazda indítja a játékot';
      if (S.phase === 'over') return '🏁 A játék véget ért';
      const c = S.clock;
      if (!c) return '';
      const left = Math.max(0, Math.ceil((c.end - t) / 1000));
      const mmss = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      const ev = S.event ? ' · ' + S.event.emoji + ' ' + S.event.name : '';
      if (c.phase === 'day') return '☀️ ' + S.day + '. nap · ' + mmss + (c.next === 'vote' ? ' múlva szavazás' : ' múlva esteledik') + ev;
      if (c.phase === 'vote') return '🔔 Szavazás a főtéren · ' + mmss + ev;
      if (c.phase === 'trial') return '⚖️ Védőbeszéd · ' + mmss;
      if (c.phase === 'hunt') return '🎯 Vadászat · ' + mmss + ' múlva virrad';
      if (c.phase === 'sumo') return '👊 Sumo · ' + mmss + ' van hátra';
      if (c.phase === 'spleef') return '🌊 Spleef · ' + mmss + ' van hátra';
      if (c.phase === 'survive') return S.settings && S.settings.variant === 'islands' ? '🏮 Lámpásszigetek · ' + mmss + ' van hátra' : '⚔️ Túlélőverseny · ' + mmss + ' van hátra';
      if (c.phase === 'bomb') return '💥 Bombás fogócska' + (S.bomb ? ' · ' + S.bomb.alive + '/' + S.bomb.total + ' játékos maradt' : '');
      if (c.phase === 'hide' || c.phase === 'seek') {
        let h = S.hide ? ' · ' + S.hide.left + '/' + S.hide.total + ' bújó' : '';
        // a következő kiáltásig hátralévő idő (a bújók innen tudják, mikor szólalnak meg)
        if (c.phase === 'seek' && S.hide && S.hide.tauntAt) h += ' · kiáltás ' + Math.max(0, Math.ceil((S.hide.tauntAt - t) / 1000)) + ' mp';
        return '🙈 Bújócska · ' + (c.phase === 'hide' ? 'elbújás: ' + mmss : mmss + ' van hátra') + h;
      }
      if (c.phase === 'judge') return '⚖️ Ítélet: bűnös vagy ártatlan? · ' + mmss;
      return '🌙 ' + S.day + '. éjszaka · ' + mmss + ' múlva hajnalodik' + ev;
    }

    /* ============================================================== keret */

    function frame(t, area) {
      const text = clockLabel(t);
      if (text !== clockText) {
        clockText = text;
        $('clock').textContent = text;
        $('clock').classList.toggle('night', !!(S.clock && S.clock.phase === 'night'));
      }
      // Tartós művelet csíkja
      if (S.hold) {
        const k = Math.min(1, (performance.now() - S.hold.start) / S.hold.ms);
        $('holdFill').style.width = (k * 100) + '%';
      }
      // Haldoklás visszaszámlálás
      if (S.dying) {
        const left = Math.max(0, Math.ceil((S.dying - t) / 1000));
        $('dyingLeft').textContent = left;
      }
      // Szavazás: csak a főtéren
      if (!$('votePanel').hidden) {
        const here = area === 0 && F.inPlaza(S.pos.x, S.pos.y);
        $('vpWhere').hidden = here || !S.alive;
        $('vpList').classList.toggle('far', !here);
      }
    }

    /* ============================================================== hívások */

    /* ===================================================== fejléc gombjai */

    $('leaveBtn').onclick = () => { if (S.phase === 'lobby' || confirm('Biztosan kilépsz a játékból?')) ctx.leave(); };
    $('inviteBtn').onclick = async () => {
      const link = location.origin + '/falu/?k=' + S.code;
      try { await navigator.clipboard.writeText(link); ctx.toast('Meghívó link a vágólapon!'); }
      catch (e) { prompt('Küldd el ezt a linket:', link); }
    };
    $('abortBtn').onclick = () => { if (confirm('Megszakítod a játékot, és mindenki visszamegy az előszobába?')) ctx.send({ t: 'toLobby' }); };
    $('overHost').onclick = () => ctx.send({ t: 'toLobby' });
    // Még egy kör: mindenki jelezheti; ha minden online játékos kérte (vagy a gazda rányom), indul.
    let again = { ids: [], need: 0 };
    const wantAgain = () => again.ids.includes(S.myId);
    const toggleAgain = () => ctx.send({ t: 'again', off: wantAgain() });
    $('ovAgain').onclick = toggleAgain;
    $('againTop').onclick = toggleAgain;
    $('ovAgainNow').onclick = () => ctx.send({ t: 'again', now: true });
    function renderAgain() {
      const over = S.phase === 'over', mine = wantAgain();
      $('ovAgain').textContent = mine ? '✕ Mégsem' : '↻ Még egy kör!';
      $('againTop').hidden = !over;
      $('againTop').textContent = mine ? '✕ Mégsem (' + again.ids.length + '/' + again.need + ')' : '↻ Még egy kör';
      $('ovAgainNow').hidden = !isHost();
      $('ovAgainInfo').textContent = !again.ids.length ? 'Ha mindenki a „Még egy kör!”-re nyom, azonnal indul az új vadászat.'
        : again.ids.length + ' / ' + again.need + ' játékos kér még egy kört: ' +
          again.ids.map(id => { const p = S.roster.find(x => x.id === id); return p ? p.name : '?'; }).join(', ') + '.';
    }
    const soundLabel = () => { $('soundBtn').textContent = window.FALU_SOUND.isOn() ? '🔊' : '🔇'; };
    $('soundBtn').onclick = () => { window.FALU_SOUND.toggle(); soundLabel(); $('soundBtn').blur(); };
    soundLabel();
    const musicLabel = () => { $('musicBtn').textContent = window.FALU_MUSIC.isOn() ? '🎵' : '🔕'; $('musicBtn').style.opacity = window.FALU_SOUND.isOn() ? '' : '0.5'; };
    $('musicBtn').onclick = () => { window.FALU_MUSIC.toggle(); musicLabel(); $('musicBtn').blur(); };
    $('soundBtn').addEventListener('click', musicLabel);
    musicLabel();
    $('ovClose').onclick = () => { $('overPanel').hidden = true; };

    function closeTransient() {
      for (const id of ['votePanel', 'shootPanel', 'dyingBox', 'deadBanner', 'overPanel', 'holdBar', 'fishBox', 'judgePanel', 'trialBanner', 'boardPanel']) $(id).hidden = true;
    }

    return {
      modalOpen: () => !$('editor').hidden || !$('boardPanel').hidden,
      toggleJournal,
      frame,
      onLobby(m) {
        lobbyMsg = m;
        renderLobby();
        $('abortBtn').hidden = !(isHost() && m.phase !== 'lobby');
        // Vadászatkor nincs napló, végrendelet, evés-ivás (a jelölés oldalfrissítés után is beáll).
        const hunt = !!(m.settings && (m.settings.variant || 'village') !== 'village');   // vadászat, minijátékok
        document.body.classList.toggle('hunt-mode', hunt);
        $('journalBtn').hidden = m.phase === 'lobby' || hunt;
        if (m.phase === 'lobby' || hunt) $('journal').hidden = true;
        $('overHost').hidden = !isHost();
        if (m.phase !== 'over') again = { ids: [], need: 0 };
        renderAgain();
      },
      onAgain(m) { again = { ids: m.ids || [], need: m.need || 0 }; renderAgain(); },
      onRoster() { renderLobby(); renderVotes(); },
      onRole(r) {
        renderChip();
        if (r && r.role && S.phase === 'play' && !$('roleCard').hidden) showRoleCard();
      },
      onStarted() {
        closeTransient();
        journal.length = 0; renderJournal();
        lobbyCollapsed = false;
        renderLobby();
        setTimeout(showRoleCard, 50);
      },
      onReset() {
        closeTransient();
        journal.length = 0; renderJournal();
        $('roleCard').hidden = true;
        renderChip();
        renderLobby();
      },
      onTime() { renderVotes(); renderTrial(); },
      onVotes() { renderVotes(); },
      onHint(m) {
        const show = (k, label, on) => {
          const e = $('hint' + k);
          e.hidden = !label;
          e.classList.toggle('off', !on);
          e.querySelector('span').textContent = label || '';
        };
        show('E', m.E, m.Eon);
        show('R', m.R, m.Ron);
      },
      onHold(h) {
        $('holdBar').hidden = !h;
        if (h) { $('holdLabel').textContent = h.label + '…'; $('holdFill').style.width = '0%'; }
      },
      onClue(m) {
        journal.push({ text: m.text, day: m.day });
        renderJournal();
        if (!m.old) {
          ctx.toast('📓 ' + m.text);
          $('journalBtn').classList.add('ping');
          setTimeout(() => $('journalBtn').classList.remove('ping'), 2500);
        }
      },
      onDying(until) { $('dyingBox').hidden = !until; },
      onDead(text) {
        $('dyingBox').hidden = true;
        $('needs').hidden = true;
        $('sleepBox').hidden = true;
        // Saját szöveg (pl. bújócskában: „Megtaláltak!”); az eredetit megjegyezzük, hogy legközelebb visszaálljon.
        const db = $('deadBanner');
        if (db.dataset.orig == null) db.dataset.orig = db.innerHTML;
        if (text) db.textContent = text; else db.innerHTML = db.dataset.orig;
        db.hidden = false;
        renderChip();
        setTimeout(() => { $('deadBanner').hidden = true; }, 9000);
      },
      onAlert(m) { ctx.toast('🧪 ' + m.name + ' haldoklik ' + m.place + '! 20 mp-ed van odaérni.'); },
      onShoot(m) {
        const p = $('shootPanel');
        if (!m.targets.length) { p.hidden = true; return; }
        p.hidden = false;
        const list = $('spList');
        list.innerHTML = '';
        for (const tg of m.targets) {
          const b = el('button', 'vp-row', '🎯 ' + esc(tg.name));
          b.onclick = () => { ctx.send({ t: 'shoot', target: tg.id }); p.hidden = true; };
          list.appendChild(b);
        }
        setTimeout(() => { p.hidden = true; }, Math.max(0, m.until - ctx.serverNow()));
      },
      onOver(m) {
        closeTransient();
        $('needs').hidden = true;
        $('overPanel').hidden = false;
        $('ovHead').textContent = m.result.headline;
        $('ovExplain').textContent = m.result.explain;
        const list = $('ovList');
        list.innerHTML = '';
        for (const r of m.roles) {
          const p = S.roster.find(x => x.id === r.id);
          const row = el('div', 'ov-row' + (r.won ? ' won' : ''));
          row.appendChild(portrait(p && p.look, 1));
          row.appendChild(el('span', 'nm', esc(r.name) + (r.alive ? '' : ' ☠')));
          row.appendChild(el('span', 'rl', esc(r.role)));
          row.appendChild(el('span', 'wn', r.won ? '🏆' : ''));
          list.appendChild(row);
        }
        // Visszajátszás: napokra és éjszakákra bontva, időrendben.
        const tl = m.timeline || [];
        $('ovReplay').hidden = !tl.length;
        let html = '', last = '';
        for (const e of tl) {
          const head = e.day + '. ' + (e.night ? 'éjszaka 🌙' : 'nap ☀️');
          if (head !== last) { html += '<h4>' + head + '</h4>'; last = head; }
          html += '<div class="tl-item">' + esc(e.text) + '</div>';
        }
        $('ovTimeline').innerHTML = html;
      },
      onArea() { renderVotes(); },
      onNeeds(m) { renderNeeds(m); },
      onWill(text) { if (document.activeElement !== $('willText')) $('willText').value = text || ''; $('willText').disabled = S.phase === 'play' && !S.alive; },
      onBoard() { if (!$('boardPanel').hidden) renderBoard(); },
      openBoard() { renderBoard(); $('boardPanel').hidden = false; },
      onTrial() { renderTrial(); },
      onVerdict(m) {
        const who = m.votes.map(v => v.name + ': ' + (v.v === 'guilty' ? '👎' : v.v === 'innocent' ? '👍' : '–')).join(', ');
        ctx.log('⚖️ Ítélet ' + m.name + ' ügyében — bűnös ' + m.guilty + ', ártatlan ' + m.innocent + (who ? ' (' + who + ')' : ''));
      },
      onSpectator(on) {
        $('specBanner').hidden = !on;
        if (on) { $('needs').hidden = true; $('roleChip').hidden = true; $('invBar').hidden = true; }
      },
      onFish(st) { renderFish(st); }
    };
  };

})();
