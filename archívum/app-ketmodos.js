/* A Rettegés éjszakája: Vérfarkas — kliens */
(function () {
  'use strict';

  const { ROLES, PICK_ORDER, CENTER_LABELS } = window.WW;
  const WWC = window.WWC;
  /** Az aktuális játékmód szereptáblája. */
  const RT = () => (S && S.mode === 'classic' ? WWC.ROLES : ROLES);
  const $ = s => document.querySelector(s);
  const SLOT_KEYS = ['c0', 'c1', 'c2'];

  let S = null;                 // legutolsó szerverállapot
  let ses = loadSession();      // { code, pid, token }
  let es = null;
  let sseFails = 0;
  let lastSig = '';
  let seenChat = new Set();
  const ui = {
    sel: {},                    // aktuális éjszakai lépés kijelölése
    selStep: '',
    seerTab: 'player',
    sound: localStorage.getItem('ww_sound') !== '0',
    chatCollapsed: false,
    lastStep: '',
    lastPhase: '',
    mode: localStorage.getItem('ww_mode') || 'onenight'
  };

  const MODE_LIST = [
    { key: 'onenight', name: 'Egy éjszaka', emoji: '🌙', players: '3-10 fő', lengthHint: '~10 perc',
      tagline: 'A doboz eredeti játéka, mind a 12 karakterrel. Egy éjszaka, egy szavazás, semmi halál éjjel.' },
    { key: 'classic', name: 'Több éjszakás', emoji: '🏚️', players: '4-18 fő', lengthHint: '30-60 perc',
      tagline: 'A hagyományos Vérfarkas: minden éjjel meghal valaki, a kiesettek kiszállnak. Saját 12 szereppel.' }
  ];

  /* ------------------------------------------------------------- segédek */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function loadSession() {
    try { return JSON.parse(localStorage.getItem('ww_session') || 'null'); } catch (e) { return null; }
  }
  function saveSession(s) {
    ses = s;
    if (s) localStorage.setItem('ww_session', JSON.stringify(s));
    else localStorage.removeItem('ww_session');
  }

  let toastTimer = null;
  function toast(msg, isErr) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' err' : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3400);
  }

  async function api(path, body) {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => ({ error: 'Hálózati hiba.' }));
    if (!r.ok) throw new Error(j.error || 'Ismeretlen hiba.');
    return j;
  }

  function act(type, payload) {
    if (!ses) return Promise.resolve();
    return api('/api/action', { code: ses.code, pid: ses.pid, token: ses.token, type, payload: payload || {} })
      .catch(e => toast(e.message, true));
  }

  /* --------------------------------------------------------------- hangok */

  let AC = null;
  function beep(freq, dur, type, vol) {
    if (!ui.sound) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, AC.currentTime);
      g.gain.linearRampToValueAtTime(vol == null ? 0.16 : vol, AC.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
      o.connect(g).connect(AC.destination);
      o.start();
      o.stop(AC.currentTime + dur + 0.02);
    } catch (e) { /* csend */ }
  }
  const sfx = {
    step: () => beep(320, .35, 'sine', .12),
    night: () => { beep(160, .8, 'sine', .16); setTimeout(() => beep(120, 1.1, 'sine', .12), 180); },
    dawn: () => { beep(523, .3, 'triangle', .12); setTimeout(() => beep(659, .4, 'triangle', .12), 160); setTimeout(() => beep(784, .6, 'triangle', .12), 330); },
    vote: () => beep(440, .25, 'square', .08),
    end: () => { beep(392, .3, 'sine', .14); setTimeout(() => beep(294, .7, 'sine', .14), 260); }
  };

  /* --------------------------------------------------------- megjelenítők */

  function roleCard(role, opts) {
    const o = opts || {};
    const r = RT()[role];
    if (!r) return '';
    return `<div class="rolecard ${o.cls || ''}" style="--rc:${r.color}" ${o.attrs || ''}>
      ${o.label ? `<div class="rc-label">${esc(o.label)}</div>` : ''}
      ${o.count != null ? `<div class="rc-count">${o.count}</div>` : ''}
      <span class="rc-emoji">${r.emoji}</span>
      <div class="rc-name">${r.name}</div>
      ${o.short === false ? '' : `<div class="rc-short">${esc(o.text || r.short)}</div>`}
    </div>`;
  }

  function roleChip(role) {
    const r = RT()[role];
    if (!r) return '<span class="rv-role">?</span>';
    return `<span class="rv-role" style="color:${r.color}">${r.emoji} ${r.name}</span>`;
  }

  function teamName(t) {
    return t === 'wolf' ? 'Vérfarkasok' : t === 'tanner' ? 'Tímár' : 'Falusiak';
  }

  function fmtTime(ms) {
    if (ms < 0) ms = 0;
    const s = Math.ceil(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function infoNote(e) {
    return `<div class="info-note">
      <div class="in-title">${e.icon || 'ℹ️'} ${esc(e.title)}</div>
      <div class="in-text">${esc(e.text)}</div>
      ${e.names && e.names.length
        ? `<div class="name-chips">${e.names.map(n => `<span class="name-chip">${esc(n)}</span>`).join('')}</div>`
        : ''}
      ${e.cards && e.cards.length
        ? `<div class="card-strip">${e.cards.map(c => roleCard(c.role, { label: c.label, cls: 'flip' })).join('')}</div>`
        : ''}
    </div>`;
  }

  /* ----------------------------------------------------------- kapcsolat */

  function connect() {
    if (!ses) return;
    if (es) { es.close(); es = null; }
    es = new EventSource(`/api/events?code=${encodeURIComponent(ses.code)}&pid=${encodeURIComponent(ses.pid)}&token=${encodeURIComponent(ses.token)}`);
    es.onmessage = ev => {
      sseFails = 0;
      try { S = JSON.parse(ev.data); } catch (e) { return; }
      onState();
    };
    es.onerror = () => {
      sseFails++;
      if (sseFails >= 4 && !S) {
        es.close(); es = null;
        saveSession(null);
        toast('A szoba már nem elérhető (a szerver újraindulhatott).', true);
        render();
      }
    };
  }

  function leave() {
    if (!confirm('Biztosan kilépsz a szobából?')) return;
    act('leave').finally(() => {
      if (es) { es.close(); es = null; }
      saveSession(null);
      S = null; lastSig = ''; seenChat = new Set();
      history.replaceState(null, '', location.pathname);
      render();
    });
  }

  /* ------------------------------------------------------------ állapot */

  function sigOf(s) {
    return JSON.stringify([
      s.phase, s.round, s.step && s.step.key, s.step && s.step.index, s.acting, s.actionDone,
      s.players.map(p => [p.id, p.name, p.connected, p.ready, p.voted, p.isHost]),
      s.settings, s.info.length, s.myVote, s.readyCount, !!s.result, s.hostId, s.you && s.you.id
    ]);
  }

  function onState() {
    // hangjelzések
    const stepKey = S.phase === 'night' && S.step ? S.step.key : '';
    if (S.phase !== ui.lastPhase) {
      if (S.phase === 'night') sfx.night();
      else if (S.phase === 'day') sfx.dawn();
      else if (S.phase === 'vote') sfx.vote();
      else if (S.phase === 'result') sfx.end();
      ui.lastPhase = S.phase;
    } else if (stepKey && stepKey !== ui.lastStep) sfx.step();
    if (stepKey !== ui.lastStep) { ui.sel = {}; ui.selStep = stepKey; ui.seerTab = 'player'; }
    ui.lastStep = stepKey;

    document.body.classList.toggle('is-day', S.phase === 'day' || S.phase === 'vote' || S.phase === 'result');
    document.body.classList.toggle('is-night-phase', S.phase === 'night' || S.phase === 'reveal');

    const sg = sigOf(S);
    if (sg !== lastSig) { lastSig = sg; render(); }
    renderTopbar();
    renderChat();
  }

  /* ------------------------------------------------------------- topbar */

  function renderTopbar() {
    const tb = $('#topbar');
    if (!S) { tb.hidden = true; return; }
    tb.hidden = false;
    $('#tbCode').textContent = S.code;
    const names = {
      lobby: 'Előszoba', reveal: 'Lapok kiosztva', night: 'Éjszaka',
      day: 'Reggel — tanácskozás', vote: 'Szavazás', result: 'Eredmény'
    };
    $('#tbPhase').textContent = names[S.phase] || '';
    $('#btnSound').textContent = ui.sound ? '🔊' : '🔇';
  }

  function tickTimer() {
    const t = $('#tbTimer');
    if (!S || !S.deadline || S.phase === 'lobby' || S.phase === 'result') { t.hidden = true; return; }
    const left = S.deadline - Date.now();
    t.hidden = false;
    t.textContent = fmtTime(left);
    t.classList.toggle('urgent', left < 15000);
  }
  setInterval(tickTimer, 250);

  /* --------------------------------------------------------------- chat */

  function renderChat() {
    const panel = $('#chatPanel');
    const show = S && ['lobby', 'day', 'vote', 'result'].includes(S.phase);
    panel.hidden = !show;
    if (!show) return;
    const log = $('#chatLog');
    let added = false;
    for (const m of S.chat) {
      if (seenChat.has(m.id)) continue;
      seenChat.add(m.id);
      const d = document.createElement('div');
      if (m.sys) {
        d.className = 'msg sys';
        d.textContent = m.text;
      } else {
        d.className = 'msg' + (S.you && m.pid === S.you.id ? ' me' : '');
        d.innerHTML = `<span class="who">${esc(m.from)}:</span> ${esc(m.text)}`;
      }
      log.appendChild(d);
      added = true;
    }
    if (added) log.scrollTop = log.scrollHeight;
    $('#chatInput').disabled = false;
  }

  /* ------------------------------------------------------------ renderelés */

  function render() {
    const scr = $('#screen');
    if (!ses || !S) { scr.innerHTML = viewHome(); return; }
    if (S.mode === 'classic') { scr.innerHTML = renderClassic(); tickTimer(); return; }
    switch (S.phase) {
      case 'lobby': scr.innerHTML = viewLobby(); break;
      case 'reveal': scr.innerHTML = viewReveal(); break;
      case 'night': scr.innerHTML = viewNight(); break;
      case 'day': scr.innerHTML = viewDay(); break;
      case 'vote': scr.innerHTML = viewVote(); break;
      case 'result': scr.innerHTML = viewResult(); break;
      default: scr.innerHTML = '<div class="card-panel">Betöltés…</div>';
    }
    tickTimer();
  }

  /* ------------------------------------------------------------- kezdőlap */

  function viewHome() {
    const urlCode = (new URLSearchParams(location.search).get('code') || '').toUpperCase();
    const savedName = localStorage.getItem('ww_name') || '';
    return `
    <div class="titlecard">
      <span class="crest">🐺</span>
      <h1>A Rettegés éjszakája</h1>
      <div class="subtitle">Vérfarkas</div>
      <p class="sub" style="max-width:580px;margin:20px auto 0">
        Egyetlen éjszaka. Egyetlen szavazás. Reggelre azt sem tudod, ki vagy.
        Készíts szobát, oszd meg a kódot, és derítsétek ki, kik a farkasok.
      </p>
    </div>

    <div class="card-panel">
      <h3>Játékmód</h3>
      <div class="mode-grid">
        ${MODE_LIST.map(m => `
          <button class="modecard ${ui.mode === m.key ? 'on' : ''}" data-mode="${m.key}">
            <span class="mc-emoji">${m.emoji}</span>
            <span class="mc-name">${esc(m.name)}</span>
            <span class="mc-meta">${esc(m.players)} · ${esc(m.lengthHint)}</span>
            <span class="mc-tag">${esc(m.tagline)}</span>
          </button>`).join('')}
      </div>
    </div>

    <div class="home-grid">
      <div class="card-panel">
        <h2>🏚️ Új szoba</h2>
        <p class="sub small">Te leszel a szobagazda: te állítod be a szerepeket és te indítod a kört.</p>
        <label class="field"><span>A neved</span>
          <input id="hName" maxlength="18" placeholder="pl. Ilonka néni" value="${esc(savedName)}"></label>
        <button class="btn primary wide" data-a="create">Szoba létrehozása</button>
      </div>

      <div class="card-panel">
        <h2>🚪 Csatlakozás</h2>
        <p class="sub small">Írd be a szobagazdától kapott négyjegyű kódot.</p>
        <label class="field"><span>A neved</span>
          <input id="jName" maxlength="18" placeholder="pl. Bakter Béla" value="${esc(savedName)}"></label>
        <label class="field"><span>Szobakód</span>
          <input id="jCode" class="code-input" maxlength="4" placeholder="XXXX" value="${esc(urlCode)}"></label>
        <button class="btn wide" data-a="join">Belépek a faluba</button>
      </div>
    </div>

    <div class="card-panel center">
      <p class="small muted" style="margin:0 0 12px">3–10 játékos · legjobb 5–8 fővel · egy kör kb. 10 perc</p>
      <button class="btn ghost" data-a="rules">📖 Szabályok és szerepek</button>
    </div>`;
  }

  /* -------------------------------------------------------------- előszoba */

  function countRoles(sel) {
    const c = {};
    for (const r of sel) c[r] = (c[r] || 0) + 1;
    return c;
  }

  function viewLobby() {
    const isHost = S.you && S.you.isHost;
    const sel = S.settings.selected;
    const counts = countRoles(sel);
    const err = window.WW.validateSelection(sel, S.players.length);
    const hint = window.WW.setupHint(sel);
    const minP = (S.modeMeta && S.modeMeta.minPlayers) || 3;
    const link = location.origin + location.pathname + '?code=' + S.code;

    const grid = PICK_ORDER.map(key => {
      const r = ROLES[key];
      const n = counts[key] || 0;
      const locked = key === 'werewolf';
      return roleCard(key, {
        cls: 'pick' + (n ? ' on' : '') + (locked ? ' locked' : ''),
        count: `${n}/${r.max}`,
        attrs: `data-role="${key}" title="${esc(r.desc)}"`
      });
    }).join('');

    const playerList = S.players.map(p => `
      <div class="pchip">
        <span class="dot ${p.connected ? '' : 'off'}"></span>
        <span class="nm">${esc(p.name)}</span>
        ${p.isHost ? '<span class="tag">gazda</span>' : ''}
        ${isHost && !p.isHost ? `<button class="kick" data-a="kick" data-pid="${p.id}" title="Kidobás">✕</button>` : ''}
      </div>`).join('');

    return `
    <div class="card-panel center">
      <h3>Szobakód — oszd meg a barátaiddal</h3>
      <div class="roomcode">${S.code}</div>
      <div class="orn">&#10022;</div>
      <div class="btn-row" style="justify-content:center;margin-top:16px">
        <button class="btn" data-a="copyCode">📋 Kód másolása</button>
        <button class="btn" data-a="copyLink" data-link="${esc(link)}">🔗 Meghívó link</button>
        <button class="btn ghost" data-a="rules">📖 Szabályok</button>
      </div>
      <p class="small muted" style="margin:14px 0 0">🌙 Egy éjszaka — a doboz eredeti játéka, mind a 12 karakterrel</p>
      ${S.you.isHost ? '<div class="btn-row" style="justify-content:center;margin-top:10px"><button class="btn ghost" data-a="switchMode">🏚️ Váltás a több éjszakás módra</button></div>' : ''}
    </div>

    <div class="card-panel">
      <h3>Játékosok — ${S.players.length} fő ${S.players.length < 5 ? '<span class="muted">(5 fő alatt döcögős)</span>' : ''}</h3>
      <div class="plist">${playerList}</div>
    </div>

    <div class="card-panel">
      <h3>Szerepek — ${sel.length} / ${S.needed} lap ${sel.length === S.needed ? '✅' : ''}</h3>
      <p class="sub small" style="margin-bottom:14px">
        ${S.players.length} játékos + 3 középre tett lap = <b>${S.needed} lap</b>.
        ${isHost ? 'Kattints a kártyára a be-/kikapcsoláshoz (a falusi 0–3, a vérfarkas 1–2 között lépked). Legalább egy vérfarkas kell, a szabadkőművesek pedig csak párban jöhetnek.' : 'A szerepeket a szobagazda állítja be.'}
      </p>
      <div class="role-grid" ${isHost ? '' : 'style="pointer-events:none;opacity:.85"'}>${grid}</div>
      ${err ? `<div class="notice warn">⚠️ ${esc(err)}</div>` : '<div class="notice ok">✅ Az összeállítás rendben van.</div>'}
      ${!err && hint ? `<div class="notice">💡 ${esc(hint)}</div>` : ''}
      ${isHost ? `<div class="btn-row" style="margin-top:12px"><button class="btn" data-a="suggest">🎲 Ajánlott összeállítás</button></div>` : ''}
    </div>

    ${isHost ? `
    <div class="card-panel">
      <h3>Beállítások</h3>
      <div class="setting-row">
        <div><label>Tanácskozás hossza</label><div class="hint">Reggeli vita a szavazás előtt</div></div>
        <div><input type="number" id="setDay" min="30" max="1800" step="30" value="${S.settings.daySec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Szavazás hossza</label><div class="hint">Ennyi idő van rámutatni valakire</div></div>
        <div><input type="number" id="setVote" min="15" max="600" step="15" value="${S.settings.voteSec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Éjszakai lépés — maximum</label><div class="hint">Ennyi idő után a szerep automatikusan kimarad</div></div>
        <div><input type="number" id="setNightMax" min="10" max="120" step="5" value="${S.settings.nightMaxSec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Éjszakai lépés — minimum</label><div class="hint">Ennyi ideig biztosan tart minden lépés</div></div>
        <div><input type="number" id="setNightMin" min="3" max="60" step="1" value="${S.settings.nightMinSec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Igazságos időzítés</label><div class="hint">A középre került szerepek lépése is „eltart” egy ideig, hogy a lépés hossza ne áruljon el semmit</div></div>
        <label class="switch"><input type="checkbox" id="setFair" ${S.settings.fairTiming ? 'checked' : ''}><span></span></label>
      </div>
      <div class="setting-row">
        <div><label>Magányos farkas leshet</label><div class="hint">Ha csak egy farkas van játékosnál, megnézhet egy középső lapot (a szabálykönyv opcionális variánsa)</div></div>
        <label class="switch"><input type="checkbox" id="setLone" ${S.settings.loneWolfPeek !== false ? 'checked' : ''}><span></span></label>
      </div>
      <div class="setting-row">
        <div><label>Nyílt szavazás</label><div class="hint">Szavazás közben mindenki látja, ki kire mutatott — és át lehet gondolni</div></div>
        <label class="switch"><input type="checkbox" id="setOpen" ${S.settings.openVoting ? 'checked' : ''}><span></span></label>
      </div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn primary wide" data-a="start" ${err || S.players.length < minP ? 'disabled' : ''}>
          ${S.players.length < minP ? `Legalább ${minP} játékos kell` : '🌙 Éjszaka jöhet!'}
        </button>
      </div>
    </div>` : `
    <div class="card-panel center">
      <p class="muted">Várakozás a szobagazdára (${esc((S.players.find(p => p.isHost) || {}).name || '?')})…</p>
      <div class="zzz">· · ·</div>
    </div>`}`;
  }

  function cycleRole(key) {
    const sel = S.settings.selected.slice();
    const counts = countRoles(sel);
    const n = counts[key] || 0;
    const strip = k => { for (let i = sel.length - 1; i >= 0; i--) if (sel[i] === k) sel.splice(i, 1); };

    if (key === 'werewolf') {
      // Szabálykönyv: legalább egy farkasnak játékban kell lennie — 1 és 2 közt lépked.
      strip('werewolf');
      sel.push('werewolf');
      if (n === 1) sel.push('werewolf');
      act('setRoles', { selected: sel });
      return;
    }
    if (key === 'mason') {
      strip('mason');
      if (n === 0) sel.push('mason', 'mason');
    } else if (key === 'villager') {
      const next = (n + 1) % 4;
      strip('villager');
      for (let i = 0; i < next; i++) sel.push('villager');
    } else {
      strip(key);
      if (n === 0) sel.push(key);
    }
    act('setRoles', { selected: sel });
  }

  /* ------------------------------------------------------ lapok felfedése */

  function viewReveal() {
    const role = S.startRole;
    const r = ROLES[role] || {};
    return `
    <div class="card-panel center">
      <h3>A lapod</h3>
      <div style="max-width:280px;margin:10px auto 0">${roleCard(role, { cls: 'big flip', short: false })}</div>
      <p class="sub" style="max-width:560px;margin:16px auto">${esc(r.desc || '')}</p>
      <div class="notice warn" style="max-width:560px;margin:0 auto 16px;text-align:left">
        🤫 Ez a <b>kezdő</b> lapod. Az éjszaka folyamán valaki elcserélheti — reggelre lehet, hogy már egészen más leszel.
        Az éjszakai feladatodat viszont mindig a <b>kezdő</b> szereped szerint hajtod végre.
      </div>
      <button class="btn primary" data-a="ready" ${S.myReady ? 'disabled' : ''}>
        ${S.myReady ? 'Vársz a többiekre…' : '😴 Megjegyeztem, alszom'}
      </button>
      <p class="muted small" style="margin-top:12px">${S.readyCount} / ${S.players.length} játékos készen áll</p>
    </div>`;
  }

  /* ------------------------------------------------------------- éjszaka */

  function myRoleStrip() {
    const key = S.mode === 'classic' ? S.myRole : S.startRole;
    if (!key) return '';
    const r = RT()[key];
    return `<div class="card-panel rolestrip">
      <span class="rs-emoji">${r.emoji}</span>
      <div class="rs-body">
        <div class="rs-label">${S.mode === 'classic' ? 'A szereped' : 'Kezdő lapod'}</div>
        <div class="rs-name">${r.name}</div>
        <div class="small muted">${esc(r.short)}</div>
      </div>
      <button class="btn ghost" data-a="rules" style="padding:9px 13px">📖</button>
    </div>`;
  }

  function viewNight() {
    if (!S.step) return '<div class="card-panel center">Éjszaka…</div>';
    const dots = Array.from({ length: S.step.total }, (_, i) =>
      `<i class="${i + 1 < S.step.index ? 'done' : i + 1 === S.step.index ? 'cur' : ''}"></i>`).join('');

    let body;
    if (S.action) body = renderAction(S.action);
    else if (S.acting && S.actionDone) body = `<div class="center"><div style="font-size:44px">✅</div>
      <p class="muted">Megvagy. Csukd be a szemed, és várj a következő szerepre…</p></div>`;
    else body = `<div class="center"><div class="zzz">z Z z</div>
      <p class="muted">Mélyen alszol. Hallgatózhatsz, de látni semmit sem látsz.</p></div>`;

    const notes = (S.info || []).slice().reverse().map(infoNote).join('');

    return `
    ${myRoleStrip()}
    <div class="card-panel">
      <div class="night-stage">
        <div class="night-step-label">${S.step.index} / ${S.step.total} lépés</div>
        <div class="night-title">${esc(S.step.title)}</div>
        <div class="night-text">${esc(S.step.text)}</div>
        <div class="progress-dots">${dots}</div>
      </div>
      <hr class="hr">
      ${body}
    </div>
    ${notes ? `<div class="card-panel"><h3>Amit eddig megtudtál</h3>${notes}</div>` : ''}`;
  }

  function others() { return S.players.filter(p => p.id !== S.you.id); }

  function targetGrid(list, selected, attr) {
    return `<div class="target-grid">${list.map(p =>
      `<button class="target ${selected.includes(p.id) ? 'sel' : ''}" ${attr}="${p.id}">
        ${esc(p.name)}${p.connected ? '' : '<span class="t-sub">lecsatlakozott</span>'}
      </button>`).join('')}</div>`;
  }

  function centerRow(selected, attr, labels) {
    return `<div class="center-row">${[0, 1, 2].map(i =>
      `<button class="cardback ${selected.includes(i) ? 'sel' : ''}" ${attr}="${i}">
        <span class="cb-mark"></span>
        <span>${esc((labels || CENTER_LABELS)[i])}</span>
      </button>`).join('')}</div>`;
  }

  function renderAction(a) {
    const head = a.stepKey === 'dg-action'
      ? `<div class="notice ok" style="text-align:left">🎭 Alakváltóként lemásoltad a(z) <b>${ROLES[a.copied].name}</b> szerepét — most az ő éjszakai feladatát hajtod végre.</div>`
      : '';
    const sel = ui.sel;

    switch (a.kind) {
      case 'ack':
        return head + `<div class="center">
          <p class="muted" style="margin-bottom:14px">Nézd meg, amit megtudtál (lentebb), majd aludj tovább.</p>
          <button class="btn primary" data-a="ack">👁️ Értem, alszom tovább</button>
        </div>`;

      case 'dg':
        return head + `<div>
          <p class="center muted" style="margin-bottom:14px">Kinek a lapját nézed meg? Attól kezdve te is az leszel.</p>
          ${targetGrid(others(), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Megnézem</button>
          </div>
        </div>`;

      case 'wolf-center':
        return head + `<div>
          <p class="center muted" style="margin-bottom:14px">Magányos farkas vagy: megnézhetsz egy középső lapot.</p>
          ${centerRow(sel.center != null ? [sel.center] : [], 'data-center')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.center != null ? '' : 'disabled'}>Megnézem</button>
            <button class="btn ghost" data-a="skip">Kihagyom</button>
          </div>
        </div>`;

      case 'seer': {
        const tab = ui.seerTab;
        return head + `<div>
          <div class="tabs">
            <button class="tab ${tab === 'player' ? 'on' : ''}" data-tab="player">👤 Egy játékos lapja</button>
            <button class="tab ${tab === 'center' ? 'on' : ''}" data-tab="center">🂠 Két középső lap</button>
          </div>
          ${tab === 'player'
            ? targetGrid(others(), sel.target ? [sel.target] : [], 'data-target')
            : centerRow(sel.centers || [], 'data-center-multi')}
          <p class="center muted small" style="margin-top:12px">
            ${tab === 'player' ? 'Válassz egy játékost.' : `Válassz pontosan kettőt. (${(sel.centers || []).length}/2)`}
          </p>
          <div class="btn-row" style="margin-top:12px;justify-content:center">
            <button class="btn primary" data-a="submit"
              ${(tab === 'player' ? sel.target : (sel.centers || []).length === 2) ? '' : 'disabled'}>Megnézem</button>
            <button class="btn ghost" data-a="skip">Kihagyom</button>
          </div>
        </div>`;
      }

      case 'robber':
        return head + `<div>
          <p class="center muted" style="margin-bottom:14px">Kitől lopsz lapot? A tiéd hozzá kerül, te pedig megnézed, mivé lettél.</p>
          ${targetGrid(others(), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Ellopom</button>
            <button class="btn ghost" data-a="skip">Nem rablok</button>
          </div>
        </div>`;

      case 'troublemaker':
        return head + `<div>
          <p class="center muted" style="margin-bottom:14px">Válassz két másik játékost, akiknek megcseréled a lapját. Nem nézheted meg őket. (${(sel.targets || []).length}/2)</p>
          ${targetGrid(others(), sel.targets || [], 'data-target-multi')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${(sel.targets || []).length === 2 ? '' : 'disabled'}>Megcserélem</button>
            <button class="btn ghost" data-a="skip">Nem kavarok</button>
          </div>
        </div>`;

      case 'drunk':
        return head + `<div>
          <p class="center muted" style="margin-bottom:14px">
            <b>Kötelező</b> cserélned: válassz egy középső lapot. Nem nézheted meg — fogalmad sem lesz, mi lettél.</p>
          ${centerRow(sel.center != null ? [sel.center] : [], 'data-center')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.center != null ? '' : 'disabled'}>Ezt kérem</button>
          </div>
        </div>`;

      default:
        return head + `<div class="center"><button class="btn primary" data-a="ack">Tovább</button></div>`;
    }
  }

  function submitAction() {
    if (S && S.mode === 'classic') return submitClassicAction();
    const a = S && S.action;
    if (!a) return;
    const sel = ui.sel;
    let payload = {};
    switch (a.kind) {
      case 'dg': payload = { target: sel.target }; break;
      case 'wolf-center': payload = { center: sel.center }; break;
      case 'seer':
        payload = ui.seerTab === 'player'
          ? { mode: 'player', target: sel.target }
          : { mode: 'center', targets: sel.centers };
        break;
      case 'robber': payload = { target: sel.target }; break;
      case 'troublemaker': payload = { targets: sel.targets }; break;
      case 'drunk': payload = { center: sel.center }; break;
      default: payload = {};
    }
    ui.sel = {};
    act('night', payload);
  }

  /* --------------------------------------------------------------- reggel */

  function viewDay() {
    const isHost = S.you && S.you.isHost;
    const notes = (S.info || []).map(infoNote).join('');
    return `
    ${myRoleStrip()}
    <div class="card-panel center">
      <h2>☀️ Megvirradt</h2>
      <p class="sub" style="max-width:620px;margin:0 auto 8px">
        Egy hulla sem díszeleg a községháza előtt — de valaki közületek vérfarkas.
        Beszéljétek meg, ki mit látott… és ki hazudik. A vita végén szavaztok.
      </p>
      ${isHost ? `<div class="btn-row" style="justify-content:center;margin-top:14px">
        <button class="btn primary" data-a="startVote">🗳️ Vitának vége, szavazzunk!</button></div>` : ''}
    </div>
    ${notes ? `<div class="card-panel"><h3>Amit az éjjel megtudtál</h3>${notes}</div>`
      : `<div class="card-panel center muted">Az éjjel semmit sem tudtál meg. Blöfföld be. 😉</div>`}
    <div class="card-panel">
      <h3>A falu népe</h3>
      <div class="plist">${S.players.map(p => `<div class="pchip">
        <span class="dot ${p.connected ? '' : 'off'}"></span><span class="nm">${esc(p.name)}</span></div>`).join('')}</div>
    </div>`;
  }

  /* ------------------------------------------------------------- szavazás */

  function viewVote() {
    const voted = S.myVote;
    const open1 = S.openVotes || null;
    const byT = {};
    if (open1) for (const [voter, tgt] of Object.entries(open1)) (byT[tgt] = byT[tgt] || []).push(voter);
    const nm = id => (S.players.find(x => x.id === id) || {}).name || '?';
    const list = others().map(p => {
      const info = S.players.find(x => x.id === p.id);
      const on = byT[p.id] || [];
      return `<button class="target ${voted === p.id ? 'sel voted' : ''}" data-vote="${p.id}">
        ${esc(p.name)}<span class="t-sub">${open1
          ? (on.length ? '🗳️ ' + on.map(nm).map(esc).join(', ') : 'még senki')
          : (info && info.voted ? '✔ már szavazott' : 'még nem szavazott')}</span>
      </button>`;
    }).join('');

    return `
    ${myRoleStrip()}
    <div class="card-panel">
      <h2 class="center">🗳️ Kit akasszunk fel?</h2>
      <p class="sub center" style="max-width:620px;margin:0 auto 16px">
        A legtöbb szavazatot kapó játékos(ok) meghalnak. Ha <b>mindenki</b> pontosan egy szavazatot kap, senki sem hal meg —
        ez akkor jó húzás, ha szerintetek mindkét farkas középen lapul.
      </p>
      <div class="target-grid">${list}</div>
      ${voted ? `<div class="notice ok center" style="margin-top:16px">Szavaztál: <b>${esc((S.players.find(p => p.id === voted) || {}).name)}</b> — a szavazás végéig még módosíthatod.</div>`
        : `<div class="notice warn center" style="margin-top:16px">Még nem szavaztál!</div>`}
      <p class="center muted small">${S.players.filter(p => p.voted).length} / ${S.players.length} szavazat leadva</p>
    </div>`;
  }

  /* ------------------------------------------------------------- eredmény */

  function viewResult() {
    const R = S.result;
    const meId = S.you.id;
    const iWon = R.winners.includes(meId);
    const iDied = R.deaths.includes(meId);
    const myCell = R.reveal.find(c => c.slot === meId);

    const cells = R.reveal.map(c => {
      const changed = c.start !== c.final;
      const flow = [roleChip(c.start)];
      if (changed) flow.push('<span class="rv-arrow">→</span>', roleChip(c.final));
      // Az alakváltó lapja annak a szerepnek felel meg, amit lemásolt
      if (c.final === 'doppelganger' && c.effective && c.effective !== 'doppelganger') {
        flow.push('<span class="rv-arrow">=</span>', roleChip(c.effective));
      }
      return `<div class="reveal-cell ${c.dead ? 'dead' : ''} ${c.winner ? 'winner' : ''}">
        <div class="rv-name">${c.isCenter ? '🂠 ' : ''}${esc(c.label)}</div>
        <div class="rv-flow">${flow.join('')}</div>
        <div class="rv-badges">
          ${c.dead ? '<span class="badge dead">💀 felakasztva</span>' : ''}
          ${c.winner ? '<span class="badge win">🏆 nyert</span>' : ''}
          ${!c.isCenter && R.counts[c.slot] ? `<span class="badge votes">${R.counts[c.slot]} szavazat</span>` : ''}
          ${!changed && !c.isCenter ? '<span class="badge">érintetlen</span>' : ''}
        </div>
      </div>`;
    }).join('');

    const swapNames = {
      robber: '🥷 Rabló', 'dg-robber': '🎭🥷 Alakváltó-rabló',
      troublemaker: '🃏 Bajkeverő', 'dg-troublemaker': '🎭🃏 Alakváltó-bajkeverő',
      drunk: '🍺 Részeges', 'dg-drunk': '🎭🍺 Alakváltó-részeges'
    };
    const timeline = R.swapLog.length
      ? `<ul class="timeline">${R.swapLog.map(s =>
          `<li><b>${swapNames[s.by] || s.by}</b>: ${esc(s.aLabel)} ⟷ ${esc(s.bLabel)}</li>`).join('')}</ul>`
      : '<p class="muted">Senki sem nyúlt egyetlen laphoz sem az éjjel.</p>';

    const votes = S.players.map(p => {
      const t = R.votes[p.id];
      return `<li><span>${esc(p.name)}</span><span class="arrow">→</span><b>${t ? esc((S.players.find(x => x.id === t) || {}).name || '?') : '<i>nem szavazott</i>'}</b></li>`;
    }).join('');

    const dgLine = R.dg
      ? `<p class="small muted">🎭 Az alakváltó (${esc((S.players.find(p => p.id === R.dg.pid) || {}).name || '?')})
         ${esc((S.players.find(p => p.id === R.dg.target) || {}).name || '?')} lapját másolta le:
         <b>${ROLES[R.dg.copied] ? ROLES[R.dg.copied].name : '?'}</b>.</p>` : '';

    return `
    <div class="banner ${iWon ? 'win' : 'lose'}">
      <div class="verdict">${iWon ? '🏆 Nyertél!' : '💀 Vesztettél'}</div>
      <h1>${esc(R.headline)}</h1>
      <p class="sub" style="max-width:640px;margin:0 auto">${esc(R.explain)}</p>
      ${myCell ? `<div style="margin-top:14px" class="small">
        A te végső lapod: ${roleChip(myCell.effective)} ${iDied ? '· 💀 felakasztottak' : ''}</div>` : ''}
    </div>

    <div class="card-panel">
      <h3>Minden lap felfedve</h3>
      <div class="reveal-grid">${cells}</div>
      ${dgLine}
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
      <div class="card-panel">
        <h3>Mi történt az éjjel</h3>
        ${timeline}
      </div>
      <div class="card-panel">
        <h3>Szavazatok</h3>
        <ul class="votelist">${votes}</ul>
      </div>
    </div>

    ${(S.info || []).length ? `<div class="card-panel"><h3>Amit te tudtál</h3>${S.info.map(infoNote).join('')}</div>` : ''}

    <div class="card-panel center">
      ${S.you.isHost
        ? '<button class="btn primary" data-a="restart">🔄 Új kör — vissza az előszobába</button>'
        : '<p class="muted">Várakozás a szobagazdára, hogy új kört indítson…</p>'}
    </div>`;
  }

  /* ========================================================== KLASSZIKUS MÓD */

  function renderClassic() {
    switch (S.phase) {
      case 'lobby': return viewClassicLobby();
      case 'reveal': return viewClassicReveal();
      case 'night': return viewClassicNight();
      case 'day': return viewClassicDay();
      case 'vote': return viewClassicVote();
      case 'result': return viewClassicResult();
      default: return '<div class="card-panel">Betöltés…</div>';
    }
  }

  const CAUSE = {
    'vérfarkasok': '🐺 a falka tépte szét',
    'méreg': '☠️ méregtől halt meg',
    'szerelem': '💔 bánatába halt bele',
    'vadász': '🏹 a vadász lőtte le',
    'leselkedés': '👧 leselkedés közben kapták rajta',
    'akasztás': '🪢 a falu akasztotta fel'
  };

  function livingRoster() { return (S.roster || []).filter(r => r.alive); }

  function ghostNotice() {
    if (!S.roster || S.alive) return '';
    return '<div class="notice err">👻 Meghaltál. Néma szellemként végignézheted a játékot — minden szerepet látsz —, '
      + 'de nem szólhatsz hozzá és nem szavazhatsz.</div>';
  }

  function rosterPanel(title) {
    const rows = (S.roster || []).map(r => `
      <div class="pchip ${r.alive ? '' : 'dead'}">
        <span class="dot ${r.connected ? '' : 'off'}"></span>
        <span class="nm">${esc(r.name)}</span>
        ${r.role ? roleChip(r.role) : ''}
        ${r.alive ? '' : '<span class="tag">halott</span>'}
      </div>`).join('');
    return `<div class="card-panel"><h3>${esc(title)}</h3><div class="plist">${rows}</div></div>`;
  }

  /* ------------------------------------------------------- klasszikus előszoba */

  function viewClassicLobby() {
    const isHost = S.you && S.you.isHost;
    const st = S.settings;
    const n = S.players.length;
    const specials = WWC.SPECIALS.filter(k => st.roles && st.roles[k]);
    const slots = WWC.specialSlots(st);
    const villagers = Math.max(0, n - st.wolves - slots);
    const err = WWC.validateSetup(st, n);
    const minP = (S.modeMeta && S.modeMeta.minPlayers) || 4;
    const link = location.origin + location.pathname + '?code=' + S.code;

    const specialCards = WWC.SPECIALS.map(k => {
      const on = !!(st.roles && st.roles[k]);
      return roleCard(k, {
        cls: 'pick' + (on ? ' on' : ''),
        count: (on ? WWC.slotsOf(k) : 0) + (WWC.slotsOf(k) > 1 ? '/2' : ''),
        attrs: `data-special="${k}" title="${esc(WWC.ROLES[k].desc)}"`
      });
    }).join('');

    const playerList = S.players.map(p => `
      <div class="pchip">
        <span class="dot ${p.connected ? '' : 'off'}"></span>
        <span class="nm">${esc(p.name)}</span>
        ${p.isHost ? '<span class="tag">gazda</span>' : ''}
        ${isHost && !p.isHost ? `<button class="kick" data-a="kick" data-pid="${p.id}" title="Kidobás">✕</button>` : ''}
      </div>`).join('');

    return `
    <div class="card-panel center">
      <h3>Szobakód — oszd meg a barátaiddal</h3>
      <div class="roomcode">${S.code}</div>
      <div class="orn">&#10022;</div>
      <div class="btn-row" style="justify-content:center;margin-top:16px">
        <button class="btn" data-a="copyCode">📋 Kód másolása</button>
        <button class="btn" data-a="copyLink" data-link="${esc(link)}">🔗 Meghívó link</button>
        <button class="btn ghost" data-a="rules">📖 Szabályok</button>
      </div>
      <p class="small muted" style="margin:14px 0 0">🏚️ Több éjszakás Vérfarkas — éjjeli gyilkossággal, kieséssel</p>
      ${isHost ? '<div class="btn-row" style="justify-content:center;margin-top:10px"><button class="btn ghost" data-a="switchMode">🌙 Váltás az egy éjszakás módra</button></div>' : ''}
    </div>

    <div class="card-panel">
      <h3>Játékosok — ${n} fő ${n < 7 ? '<span class="muted">(7 fő fölött az igazi)</span>' : ''}</h3>
      <div class="plist">${playerList}</div>
    </div>

    <div class="card-panel">
      <h3>Összeállítás</h3>
      <div class="setting-row">
        <div><label>Vérfarkasok száma</label><div class="hint">Ajánlott nagyjából minden negyedik játékos</div></div>
        <div class="stepper">
          <button class="btn" data-wolves="-1" ${isHost ? '' : 'disabled'}>−</button>
          <span class="stepval">${st.wolves}</span>
          <button class="btn" data-wolves="1" ${isHost ? '' : 'disabled'}>+</button>
        </div>
      </div>
      <p class="sub small" style="margin:14px 0 12px">
        ${isHost ? 'Kapcsold be a különleges szerepeket. A maradék helyeket falusiak töltik ki.' : 'A szerepeket a szobagazda állítja be.'}
      </p>
      <div class="role-grid" ${isHost ? '' : 'style="pointer-events:none;opacity:.85"'}>${specialCards}</div>
      <h3 style="margin-top:20px">Mindig játékban</h3>
      <div class="role-grid" style="pointer-events:none">
        ${roleCard('werewolf', { cls: 'on', count: String(st.wolves), attrs: 'title="A fenti léptetővel állítod"' })}
        ${roleCard('villager', { cls: villagers ? 'on' : '', count: String(villagers), attrs: 'title="A maradék helyeket tölti ki"' })}
      </div>
      <div class="deck-sum">
        🐺 ${st.wolves} vérfarkas · ✨ ${slots} különleges${specials.length !== slots ? ` (${specials.length} féle)` : ''} · 🧑‍🌾 ${villagers} falusi
        <b>= ${st.wolves + slots + villagers} / ${n}</b>
      </div>
      ${err ? `<div class="notice warn">⚠️ ${esc(err)}</div>` : '<div class="notice ok">✅ Az összeállítás rendben van.</div>'}
      ${isHost ? `<div class="btn-row" style="margin-top:12px">
        <button class="btn" data-a="suggest">🎲 Ajánlott összeállítás</button></div>` : ''}
    </div>

    ${isHost ? `
    <div class="card-panel">
      <h3>Beállítások</h3>
      <div class="setting-row">
        <div><label>Tanácskozás hossza</label><div class="hint">Nappali vita a szavazás előtt</div></div>
        <div><input type="number" id="setDay" min="30" max="1800" step="30" value="${st.daySec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Szavazás hossza</label></div>
        <div><input type="number" id="setVote" min="15" max="600" step="15" value="${st.voteSec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Éjszakai lépés — maximum</label><div class="hint">Ennyi idő után a szerep automatikusan lép</div></div>
        <div><input type="number" id="setNightMax" min="10" max="180" step="5" value="${st.nightMaxSec}"> <span class="small muted">mp</span></div>
      </div>
      <div class="setting-row">
        <div><label>Éjszakai lépés — minimum</label></div>
        <div><input type="number" id="setNightMin" min="3" max="60" step="1" value="${st.nightMinSec}"> <span class="small muted">mp</span></div>
      </div>
      ${st.roles && st.roles.littlegirl ? `
      <div class="setting-row">
        <div><label>Kislány lebukási esélye</label><div class="hint">Ekkora eséllyel veszik észre, ha leselkedik</div></div>
        <div><input type="number" id="setPeek" min="0" max="90" step="5" value="${st.peekRisk}"> <span class="small muted">%</span></div>
      </div>
      <div class="setting-row">
        <div><label>Lebukás következménye</label>
          <div class="hint">${st.peekPenalty === 'death'
            ? 'Azonnal meghal — a pajzs és az ital sem menti meg.'
            : 'Túléli az éjszakát, de a farkasok másnap megtudják a nevét.'}</div></div>
        <div class="btn-row">
          <button class="btn ${st.peekPenalty !== 'death' ? 'primary' : ''}" data-peekp="reveal">Lebukik</button>
          <button class="btn ${st.peekPenalty === 'death' ? 'danger' : ''}" data-peekp="death">Meghal</button>
        </div>
      </div>` : ''}
      <div class="setting-row">
        <div><label>Igazságos időzítés</label><div class="hint">A halott szerepek lépése is „eltart” egy ideig, hogy ne áruljon el semmit</div></div>
        <label class="switch"><input type="checkbox" id="setFair" ${st.fairTiming ? 'checked' : ''}><span></span></label>
      </div>
      <div class="setting-row">
        <div><label>Nyílt szavazás</label><div class="hint">Szavazás közben mindenki látja, ki kire mutatott</div></div>
        <label class="switch"><input type="checkbox" id="setOpen" ${st.openVoting ? 'checked' : ''}><span></span></label>
      </div>
      <div class="setting-row">
        <div><label>Első éjjel nincs gyilkosság</label>
          <div class="hint">Kis létszámhoz — enélkül 3-4 fővel a játék az első hajnalon véget érne</div></div>
        <label class="switch"><input type="checkbox" id="setSafe" ${st.firstNightSafe ? 'checked' : ''}><span></span></label>
      </div>
      <div class="setting-row">
        <div><label>Véletlen észlelés</label>
          <div class="hint">Ekkora eséllyel valaki meglát valakit kiosonni az éjjel. Négyből háromszor tényleg farkast lát — de sosem lehet biztos benne.</div></div>
        <div><input type="number" id="setAnomaly" min="0" max="60" step="5" value="${st.anomalyChance}"> <span class="small muted">%</span></div>
      </div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn primary wide" data-a="start" ${err || n < minP ? 'disabled' : ''}>
          ${n < minP ? `Legalább ${minP} játékos kell` : '🌙 Leszáll az éj'}
        </button>
      </div>
    </div>` : `
    <div class="card-panel center">
      <p class="muted">Várakozás a szobagazdára…</p><div class="zzz">· · ·</div>
    </div>`}`;
  }

  /* ---------------------------------------------------- klasszikus lapfelfedés */

  function viewClassicReveal() {
    const r = RT()[S.myRole] || {};
    return `
    <div class="card-panel center">
      <h3>A szereped</h3>
      <div style="max-width:290px;margin:10px auto 0">${roleCard(S.myRole, { cls: 'big flip', short: false })}</div>
      <p class="sub" style="max-width:580px;margin:18px auto">${esc(r.desc || '')}</p>
      <div class="notice ok" style="max-width:580px;margin:0 auto 16px;text-align:left">
        🔒 Ez a szereped a <b>játék végéig</b> ez marad — itt semmi sem cserélődik el.
        Amit viszont tudsz, azt óvatosan add tovább: a farkasok is hallják.
      </div>
      <button class="btn primary" data-a="ready" ${S.myReady ? 'disabled' : ''}>
        ${S.myReady ? 'Vársz a többiekre…' : '😴 Megjegyeztem, alszom'}
      </button>
      <p class="muted small" style="margin-top:12px">${S.readyCount} / ${S.players.length} játékos készen áll</p>
    </div>`;
  }

  /* --------------------------------------------------------- klasszikus éjszaka */

  function viewClassicNight() {
    if (!S.step) return '<div class="card-panel center">Éjszaka…</div>';
    const dots = Array.from({ length: S.step.total }, (_, i) =>
      `<i class="${i + 1 < S.step.index ? 'done' : i + 1 === S.step.index ? 'cur' : ''}"></i>`).join('');

    let body;
    if (!S.alive) body = `<div class="center"><div style="font-size:44px">👻</div>
      <p class="muted">Halott vagy — csak nézed, ahogy a falu tovább fogy.</p></div>`;
    else if (S.action) body = renderClassicAction(S.action);
    else if (S.acting && S.actionDone) body = `<div class="center"><div style="font-size:44px">✅</div>
      <p class="muted">Megvagy. Aludj tovább…</p></div>`;
    else body = `<div class="center"><div class="zzz">z Z z</div>
      <p class="muted">Mélyen alszol. Nem tudod, mi történik odakint.</p></div>`;

    const notes = (S.info || []).slice().reverse().slice(0, 6).map(infoNote).join('');

    return `
    ${myRoleStrip()}
    <div class="card-panel">
      <div class="night-stage">
        <div class="night-step-label">${S.nightNo}. éjszaka · ${S.step.index} / ${S.step.total} lépés</div>
        <div class="night-title">${esc(S.step.title)}</div>
        <div class="night-text">${esc(S.step.text)}</div>
        <div class="progress-dots">${dots}</div>
      </div>
      <hr class="hr">
      ${body}
    </div>
    ${notes ? `<div class="card-panel"><h3>Amit tudsz</h3>${notes}</div>` : ''}`;
  }

  function aliveTargets(excludeSelf, excludeIds) {
    const skip = excludeIds || [];
    return livingRoster()
      .filter(r => (!excludeSelf || r.id !== S.you.id) && skip.indexOf(r.id) < 0)
      .map(r => ({ id: r.id, name: r.name, connected: r.connected }));
  }

  function renderClassicAction(a) {
    const sel = ui.sel;
    switch (a.kind) {
      case 'ack':
        return `<div class="center">
          <p class="muted" style="margin-bottom:14px">Jegyezd meg, amit megtudtál, majd aludj tovább.</p>
          <button class="btn primary" data-a="ack">👁️ Értem</button></div>`;

      case 'cupid':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">
            Válassz két embert — akár magadat is. Ők szerelmesek lesznek: ha egyikük meghal, a másik is.
            (${(sel.targets || []).length}/2)</p>
          ${targetGrid(aliveTargets(false), sel.targets || [], 'data-target-multi')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${(sel.targets || []).length === 2 ? '' : 'disabled'}>Összekötöm őket</button>
          </div></div>`;

      case 'seer':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">Kinek a szerepét nézed meg ma éjjel?</p>
          ${targetGrid(aliveTargets(true), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Megnézem</button>
            <button class="btn ghost" data-a="skip">Kihagyom</button>
          </div></div>`;

      case 'kill': {
        const mates = a.mates || [];
        const tally = a.tally || {};
        const chosen = sel.target || a.picked || null;
        const packRow = mates.length
          ? `<div class="pack">
              <div class="pack-title">🐺 A falka</div>
              ${mates.map(m => `<div class="pack-row">
                <span class="pack-name">${esc(m.name)}</span>
                <span class="pack-arrow">→</span>
                <span class="pack-pick ${m.pick ? 'set' : ''}">${m.pick ? esc(m.pickName) : 'még gondolkodik…'}</span>
              </div>`).join('')}
              <div class="pack-row">
                <span class="pack-name">te</span>
                <span class="pack-arrow">→</span>
                <span class="pack-pick ${a.picked ? 'set' : ''}">${a.picked ? esc((S.roster.find(r => r.id === a.picked) || {}).name || '?') : 'még nem mutattál'}</span>
              </div>
              <div class="pack-hint">Amíg tart az éjszaka, bármikor átmutathatsz. Ha nem értetek egyet, a sors dönt.</div>
            </div>`
          : '<div class="notice warn" style="text-align:left">🐺 Egyedül maradtál farkasnak. Rajtad múlik minden.</div>';

        const prey = aliveTargets(true, mates.map(m => m.id));
        return `<div>
          ${packRow}
          <p class="center muted" style="margin-bottom:14px">Ki ne érje meg a reggelt?</p>
          <div class="target-grid">${prey.map(t => {
            const n = tally[t.id] || 0;
            return `<button class="target ${chosen === t.id ? 'sel' : ''}" data-target="${t.id}">
              ${esc(t.name)}${n ? `<span class="t-sub">🐺 ${n} szavazat</span>` : ''}
            </button>`;
          }).join('')}</div>
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn danger" data-a="submit" ${sel.target ? '' : 'disabled'}>
              ${a.picked ? 'Átmutatok rá' : 'Őt választom'}</button>
          </div></div>`;
      }

      case 'peek':
        return `<div class="center">
          <p class="muted" style="margin-bottom:16px">
            Kilesel a takaró alól? Megtudod az egyik farkas nevét — de van rá esély, hogy észrevesznek.</p>
          <div class="btn-row" style="justify-content:center">
            <button class="btn primary" data-peek="1">👁️ Kilesek</button>
            <button class="btn ghost" data-peek="0">🙈 Nem merek</button>
          </div></div>`;

      case 'witch': {
        const canHeal = a.heal && a.victim;
        return `<div>
          ${a.victim
            ? `<div class="notice err" style="text-align:left">🐺 A farkasok áldozata ma éjjel: <b>${esc(a.victimName)}</b></div>`
            : '<div class="notice" style="text-align:left">A farkasok nem jelöltek meg senkit.</div>'}
          <div class="witch-row">
            <button class="btn ${sel.heal ? 'primary' : ''}" data-witch="heal" ${canHeal ? '' : 'disabled'}>
              💚 ${a.heal ? (canHeal ? 'Megmentem' : 'Nincs kit menteni') : 'Elhasználtad'}
            </button>
            <button class="btn ${sel.poisonOn ? 'danger' : ''}" data-witch="poison" ${a.poison ? '' : 'disabled'}>
              ☠️ ${a.poison ? 'Mérgezek' : 'Elhasználtad'}
            </button>
          </div>
          ${sel.poisonOn ? `
            <p class="center muted small" style="margin:14px 0 10px">Kit mérgezel meg?</p>
            ${targetGrid(aliveTargets(true), sel.poison ? [sel.poison] : [], 'data-target')}` : ''}
          <div class="btn-row" style="margin-top:16px;justify-content:center">
            <button class="btn primary" data-a="submit">Kész</button>
          </div></div>`;
      }

      case 'protect':
        return `<div>
          ${a.blockedName
            ? `<div class="notice warn" style="text-align:left">🛡️ Múlt éjjel <b>${esc(a.blockedName)}</b> állt a pajzsod alatt — ma őt nem védheted újra.</div>`
            : ''}
          <p class="center muted" style="margin-bottom:14px">
            Kire borítod a pajzsot ma éjjel? A farkasok nem tudják bántani — a méreg viszont átüt rajta.
            Magadat is választhatod.</p>
          ${targetGrid(aliveTargets(false, a.blocked ? [a.blocked] : []), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Megvédem</button>
            <button class="btn ghost" data-a="skip">Ma nem védek</button>
          </div></div>`;

      case 'dg':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">
            Kinek a szerepét másolod le? Attól kezdve te is az leszel — a céljaival és a csapatával együtt.</p>
          ${targetGrid(aliveTargets(true), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Lemásolom</button>
          </div></div>`;

      case 'rob':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">
            Kitől lopsz lapot? A tiéd hozzá kerül, te pedig megnézed, mivé lettél.
            Holnap éjjel már az új szereped szerint cselekszel.</p>
          ${targetGrid(aliveTargets(true), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Ellopom</button>
            <button class="btn ghost" data-a="skip">Nem rablok</button>
          </div></div>`;

      case 'swap2':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">
            Válassz két másik embert, akiknek megcseréled a lapját. Nem nézheted meg őket.
            (${(sel.targets || []).length}/2)</p>
          ${targetGrid(aliveTargets(true), sel.targets || [], 'data-target-multi')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${(sel.targets || []).length === 2 ? '' : 'disabled'}>Megcserélem</button>
            <button class="btn ghost" data-a="skip">Nem kavarok</button>
          </div></div>`;

      case 'drunkswap':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">
            <b>Kötelező</b> cserélned: válassz egy középső lapot. Nem nézheted meg — fogalmad sem lesz, mi lettél.</p>
          <div class="center-row">${[0, 1, 2].map(i => `
            <button class="cardback ${sel.center === i ? 'sel' : ''}" data-center="${i}">
              <span class="cb-mark"></span>
              <span>${esc((a.centerLabels || ['1. lap', '2. lap', '3. lap'])[i])}</span>
            </button>`).join('')}</div>
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.center != null ? '' : 'disabled'}>Ezt kérem</button>
          </div></div>`;

      case 'aim':
        return `<div>
          <p class="center muted" style="margin-bottom:14px">
            Kire fogod a puskát? Ha ma éjjel vagy holnap meghalsz, ő is veled tart.
            ${a.aim ? '' : '<br><span class="small">Bármikor átcélozhatsz a következő éjszakákon.</span>'}</p>
          ${targetGrid(aliveTargets(true), sel.target ? [sel.target] : [], 'data-target')}
          <div class="btn-row" style="margin-top:14px;justify-content:center">
            <button class="btn primary" data-a="submit" ${sel.target ? '' : 'disabled'}>Célra tartok</button>
            <button class="btn ghost" data-a="skip">Leengedem a puskát</button>
          </div></div>`;

      default:
        return `<div class="center"><button class="btn primary" data-a="ack">Tovább</button></div>`;
    }
  }

  function submitClassicAction() {
    const a = S && S.action;
    if (!a) return;
    const sel = ui.sel;
    let payload = {};
    switch (a.kind) {
      case 'cupid': payload = { targets: sel.targets }; break;
      case 'seer': payload = { target: sel.target }; break;
      case 'kill': payload = { target: sel.target }; break;
      case 'aim': payload = { target: sel.target }; break;
      case 'witch': payload = { heal: !!sel.heal, poison: sel.poisonOn ? sel.poison : null }; break;
      case 'protect': payload = { target: sel.target }; break;
      case 'dg': payload = { target: sel.target }; break;
      case 'rob': payload = { target: sel.target }; break;
      case 'swap2': payload = { targets: sel.targets }; break;
      case 'drunkswap': payload = { center: sel.center }; break;
      default: payload = {};
    }
    ui.sel = {};
    act('night', payload);
  }

  /* ---------------------------------------------------------- klasszikus nappal */

  function viewClassicDay() {
    const isHost = S.you && S.you.isHost;
    const deaths = S.lastDeaths || [];
    const dawnBox = deaths.length
      ? `<div class="dawn-list">${deaths.map(d => `
          <div class="dawn-row">
            <span class="dawn-name">${esc(d.name)}</span>
            ${roleChip(d.role)}
            <span class="dawn-cause">${CAUSE[d.cause] || esc(d.cause)}</span>
          </div>`).join('')}</div>`
      : '<div class="notice ok center">Csodával határos módon senki sem halt meg az éjjel!</div>';

    return `
    ${myRoleStrip()}
    ${ghostNotice()}
    <div class="card-panel">
      <h2 class="center">☀️ ${S.nightNo}. hajnal</h2>
      ${dawnBox}
      <p class="sub center" style="max-width:640px;margin:16px auto 0">
        Beszéljétek meg, ki lehetett. A vita végén szavaztok — és akit a falu felakaszt, az kiesik.
      </p>
      ${isHost ? `<div class="btn-row" style="justify-content:center;margin-top:14px">
        <button class="btn primary" data-a="startVote">🗳️ Vitának vége, szavazzunk!</button></div>` : ''}
    </div>
    ${(S.info || []).length ? `<div class="card-panel"><h3>Amit tudsz</h3>${(S.info || []).slice().reverse().slice(0, 8).map(infoNote).join('')}</div>` : ''}
    ${rosterPanel('A falu népe')}`;
  }

  /* -------------------------------------------------------- klasszikus szavazás */

  function viewClassicVote() {
    if (!S.alive) {
      return `${myRoleStrip()}${ghostNotice()}
        <div class="card-panel center"><h2>🗳️ Szavazás folyik</h2>
        <p class="muted">Szellemként nem szavazhatsz. Nézd, ahogy döntenek.</p></div>
        ${rosterPanel('A falu népe')}`;
    }
    const voted = S.myVote;
    const open = S.openVotes || null;
    const byTarget = {};
    if (open) for (const [voter, tgt] of Object.entries(open)) (byTarget[tgt] = byTarget[tgt] || []).push(voter);
    const nameOfId = id => (S.roster.find(r => r.id === id) || {}).name || '?';
    const list = livingRoster().filter(r => r.id !== S.you.id).map(r => {
      const on = byTarget[r.id] || [];
      return `<button class="target ${voted === r.id ? 'sel voted' : ''}" data-vote="${r.id}">
        ${esc(r.name)}
        ${open ? `<span class="t-sub">${on.length ? '🗳️ ' + on.map(nameOfId).map(esc).join(', ') : 'még senki'}</span>` : ''}
      </button>`;
    }).join('');

    return `
    ${myRoleStrip()}
    <div class="card-panel">
      <h2 class="center">🗳️ Kit akasszunk fel?</h2>
      <p class="sub center" style="max-width:620px;margin:0 auto 16px">
        A legtöbb szavazatot kapó játékos meghal, és felfedjük a szerepét.
        Holtverseny esetén a sors dönt közülük.
      </p>
      <div class="target-grid">${list}</div>
      ${open ? '<p class="center small muted" style="margin-top:12px">Nyílt szavazás: mindenki látja, ki kire mutatott.</p>' : ''}
      ${voted ? `<div class="notice ok center" style="margin-top:16px">Szavaztál: <b>${esc((S.roster.find(r => r.id === voted) || {}).name)}</b></div>`
        : '<div class="notice warn center" style="margin-top:16px">Még nem szavaztál!</div>'}
    </div>
    ${rosterPanel('A falu népe')}`;
  }

  /* -------------------------------------------------------- klasszikus eredmény */

  function viewClassicResult() {
    const R = S.result;
    const iWon = R.winners.includes(S.you.id);
    const cells = R.reveal.map(c => {
      const changed = c.start && c.card && c.start !== c.card;
      const flow = [roleChip(changed ? c.start : (c.card || c.role))];
      if (changed) flow.push('<span class="rv-arrow">→</span>', roleChip(c.card));
      if (c.card === 'doppelganger' && c.role !== 'doppelganger') {
        flow.push('<span class="rv-arrow">=</span>', roleChip(c.role));
      }
      return `<div class="reveal-cell ${c.alive ? '' : 'dead'} ${c.winner ? 'winner' : ''}">
        <div class="rv-name">${esc(c.label)}${c.lover ? ' 💘' : ''}</div>
        <div class="rv-flow">${flow.join('')}</div>
        <div class="rv-badges">
          ${c.alive ? '<span class="badge">túlélte</span>' : '<span class="badge dead">💀 meghalt</span>'}
          ${c.winner ? '<span class="badge win">🏆 nyert</span>' : ''}
          ${changed ? '<span class="badge votes">lapot cseréltek</span>' : ''}
        </div>
      </div>`;
    }).join('');

    const centerCells = (R.center || []).map(c => `
      <div class="reveal-cell">
        <div class="rv-name">🂠 ${esc(c.label)}</div>
        <div class="rv-flow">${roleChip(c.start)}${c.start !== c.role ? '<span class="rv-arrow">→</span>' + roleChip(c.role) : ''}</div>
      </div>`).join('');

    const swaps = (R.swaps || []).map(x =>
      `<li><b>${x.night}. éj</b> — ${esc(x.a)} ⟷ ${esc(x.b)}</li>`).join('');

    const log = (R.log || []).map(l =>
      `<li><b>${l.night}. éj</b> — ${esc(l.text)}</li>`).join('');

    return `
    <div class="banner ${iWon ? 'win' : 'lose'}">
      <div class="verdict">${iWon ? '🏆 Nyertél!' : '💀 Vesztettél'}</div>
      <h1>${esc(R.headline)}</h1>
      <p class="sub" style="max-width:640px;margin:0 auto">${esc(R.explain)}</p>
      <div class="small" style="margin-top:12px">A játék ${R.nights} éjszakát élt meg.</div>
    </div>

    <div class="card-panel">
      <h3>Minden szerep felfedve</h3>
      <div class="reveal-grid">${cells}</div>
      ${centerCells ? `<h3 style="margin-top:20px">Középen hevert</h3><div class="reveal-grid">${centerCells}</div>` : ''}
      ${R.dg ? `<p class="small muted" style="margin-top:12px">🎭 Az alakváltó
        (${esc((R.reveal.find(c => c.slot === R.dg.pid) || {}).label || '?')})
        ${esc((R.reveal.find(c => c.slot === R.dg.target) || {}).label || '?')} szerepét másolta le.</p>` : ''}
    </div>

    ${swaps ? `<div class="card-panel"><h3>Lapcserék az éjszakákon</h3><ul class="chronicle">${swaps}</ul></div>` : ''}

    ${log ? `<div class="card-panel"><h3>A falu krónikája</h3><ul class="chronicle">${log}</ul></div>` : ''}

    <div class="card-panel center">
      ${S.you.isHost
        ? '<button class="btn primary" data-a="restart">🔄 Új játék — vissza az előszobába</button>'
        : '<p class="muted">Várakozás a szobagazdára, hogy új játékot indítson…</p>'}
    </div>`;
  }

  /* --------------------------------------------------------------- modal */

  /** Egy kapcsolható szabály sora a Szabályok ablakban, az aktuális állással. */
  function variantRow(on, title, desc) {
    return `<div class="variant ${on ? 'on' : 'off'}">
      <div class="variant-head">
        <span class="variant-state">${on ? 'BE' : 'KI'}</span>
        <span class="variant-title">${title}</span>
      </div>
      <div class="variant-desc">${desc}</div>
    </div>`;
  }

  function openRules() {
    if (S && S.mode === 'classic') return openClassicRules();
    const list = PICK_ORDER.map(k => {
      const r = ROLES[k];
      return `<div class="rule-role">
        <div class="rr-emoji">${r.emoji}</div>
        <div>
          <div class="rr-name">${r.name} <span class="small muted">(${r.max} lap)</span>
            <span class="rr-team team-${r.team}">${teamName(r.team)}</span></div>
          <div class="rr-desc">${esc(r.desc)}</div>
        </div>
      </div>`;
    }).join('');

    $('#modalBody').innerHTML = `
      <h2>📖 A Rettegés éjszakája: Vérfarkas</h2>
      <p class="sub">Egyetlen éjszaka, egyetlen szavazás, semmi halál éjjel. Reggelre viszont az sem biztos, hogy ugyanaz vagy, aki este voltál.</p>
      <h3>A kör menete</h3>
      <ol style="line-height:1.75;font-size:14.5px;color:var(--text);padding-left:20px">
        <li>Mindenki kap egy lapot, három lap középre kerül képpel lefelé.</li>
        <li>Éjszaka a szerepek a fenti sorrendben „felébrednek”, és végrehajtják a feladatukat.</li>
        <li>Reggel megbeszélitek, ki mit látott — majd szavaztok.</li>
        <li>A legtöbb szavazatot kapó játékos(ok) meghalnak. Ha mindenki pontosan egy szavazatot kapott, senki sem hal meg.</li>
      </ol>
      <h3>Győzelem</h3>
      <ul style="line-height:1.7;font-size:14.5px;padding-left:20px">
        <li><b>Falusiak:</b> nyernek, ha legalább egy vérfarkas meghal. Ha egyetlen játékos sem farkas (mindkét lap középen van), akkor nyernek, ha senki sem hal meg.</li>
        <li><b>Vérfarkasok és a csatlós:</b> nyernek, ha legalább egy játékos farkas, és egyetlen farkas sem hal meg. Ha nincs farkas a játékban, a csatlós akkor nyer, ha rajta kívül bárki meghal — ha viszont egyedül ő hal meg, mindenki veszít.</li>
        <li><b>Tímár:</b> csak akkor nyer, ha őt akasztják fel — ilyenkor a farkasok is veszítenek.</li>
      </ul>
      <h3>Éjszakai sorrend</h3>
      <p class="small muted">Alakváltó → Vérfarkasok → Csatlós → Szabadkőművesek → Látnok → Rabló → Bajkeverő → Részeges → Éjjeli bagoly → Alakváltó (ha bagoly lett)</p>
      <h3>Kapcsolható változatok — ebben a szobában</h3>
      <p class="small muted">Ezeket a szobagazda állítja be az előszobában. Ami itt „BE”, az most érvényben van.</p>
      ${variantRow(S && S.settings.loneWolfPeek !== false, 'Magányos farkas leshet',
        'Ha csak egy játékos kapott vérfarkas lapot, megnézhet egy középső lapot. A szabálykönyv opcionális variánsa — az eredeti app is alapból bekapcsolva adja.')}
      ${variantRow(S && !!S.settings.openVoting, 'Nyílt szavazás',
        'Szavazás közben mindenki látja, ki kire mutatott, és a szavazás végéig át lehet gondolni. Kikapcsolva csak az látszik, hogy ki szavazott már. <b>Nem hivatalos szabály</b> — a doboz szerint egyszerre, titokban mutattok rá valakire.')}
      ${variantRow(S && S.settings.fairTiming !== false, 'Igazságos időzítés',
        'A középre került szerepek lépése is eltart egy ideig, hogy a lépés hosszából ne lehessen kitalálni, ki van játékban. Az asztali játékban ezt a mesélő biztosítja azzal, hogy minden szerepet felszólít.')}
      <h3>A 16 karakterlap</h3>
      ${list}`;
    $('#modal').hidden = false;
  }

  function openClassicRules() {
    const list = WWC.PICK_ORDER.map(k => {
      const r = WWC.ROLES[k];
      return `<div class="rule-role">
        <div class="rr-emoji">${r.emoji}</div>
        <div>
          <div class="rr-name">${r.name}
            <span class="rr-team team-${r.team}">${r.team === 'wolf' ? 'Vérfarkasok' : 'Falusiak'}</span></div>
          <div class="rr-desc">${esc(r.desc)}</div>
        </div>
      </div>`;
    }).join('');

    $('#modalBody').innerHTML = `
      <h2>📖 Több éjszakás Vérfarkas</h2>
      <p class="sub">Több éjszakán át tartó hajtóvadászat. Minden éjjel meghal valaki, és addig megy,
      míg az egyik oldal el nem fogy.</p>
      <h3>A kör menete</h3>
      <ol>
        <li>Mindenki kap egy szerepet — ez a <b>játék végéig</b> az marad.</li>
        <li><b>Éjszaka:</b> a szerepek sorban felébrednek. A farkasok közösen áldozatot választanak.</li>
        <li><b>Hajnal:</b> kiderül, ki halt meg, és felfedjük a szerepét.</li>
        <li><b>Nappal:</b> a falu megbeszéli, majd szavaz. Akit felakasztanak, kiesik — a szerepe kiderül.</li>
        <li>Ha még mindkét oldal él, jön a következő éjszaka.</li>
      </ol>
      <h3>Győzelem</h3>
      <ul>
        <li><b>Falu:</b> nyer, ha az utolsó vérfarkas is meghal.</li>
        <li><b>Vérfarkasok:</b> nyernek, ha annyian maradnak, mint a falusiak — onnan már nincs visszaút.</li>
        <li><b>Szerelmesek:</b> ha Ámor ellentétes oldalról kötött össze két embert, ők akkor nyernek,
        ha a végén csak ők ketten maradnak életben.</li>
      </ul>
      <h3>Halál és következményei</h3>
      <ul>
        <li>Ha egy <b>szerelmes</b> meghal, a párja is belehal a bánatba.</li>
        <li>Ha a <b>vadász</b> meghal, elsül a puskája: akit megcélzott, az is meghal. Ez láncolódhat.</li>
        <li>A kiesettek <b>néma szellemek</b>: mindent látnak — minden szerepet is —,
        de nem beszélhetnek és nem szavazhatnak.</li>
      </ul>
      <h3>Éjszakai sorrend</h3>
      <p class="small muted">${WWC.NIGHT_STEPS.map(x => x.title + (x.firstNightOnly ? '*' : '')).join(' → ')}
      <br><i>* csak az első éjjel</i></p>
      <h3>Lapcserélő szerepek</h3>
      <p class="small muted">A rabló, a bajkeverő és a részeges <b>minden éjjel</b> átrendezheti, ki milyen lapot tart.
      Ezért minden éjszaka elején pillanatkép készül: aznap éjjel mindenki a <b>pillanatnyi</b> lapja szerint cselekszik,
      a cserék pedig a <b>következő</b> éjszakára hatnak. A halál is az aznapi szerepek szerint dől el —
      a hajnali felfedés viszont már a csere utáni lapot mutatja.<br>
      A részeges három extra lapot tesz középre, és minden éjjel vakon cserél velük.</p>
      <h3>Eltérés az asztali játéktól</h3>
      <p class="small muted">A vadász <b>előre</b> megcélozza az áldozatát az éjszaka során, nem a halála pillanatában
      választ. Így nem kell megszakítani a játékmenetet, és minden éjjel átcélozhat.</p>
      <h3>A falka egyeztetése</h3>
      <p class="small muted">A vérfarkasok éjjel <b>élőben látják, ki kire mutat</b>, és a lépés végéig bárki
      átmutathat máshova. A célpontok alatt ott a farkas-szavazatok száma. A legtöbb szavazatot kapó lesz az
      áldozat; ha a falka nem tud megegyezni, a sors dönt a holtversenyben álló célpontok közül.
      Ebből a falusiak semmit sem látnak.</p>

      <h3>Kapcsolható változatok — ebben a szobában</h3>
      <p class="small muted">Ezeket a szobagazda állítja be az előszobában. Ami itt „BE”, az most érvényben van.</p>
      ${variantRow(S && !!S.settings.firstNightSafe, 'Első éjjel nincs gyilkosság',
        'Az első éjszakán a falka még csak szimatol — senki sem hal meg. Kis létszámhoz kell: 3-4 fővel az első éjjeli gyilkosság azonnal lezárná a játékot, még mielőtt bárki megszólalt volna. Öt fő alatt magától bekapcsol.')}
      ${variantRow(S && (S.settings.anomalyChance | 0) > 0,
        'Véletlen észlelés' + (S && S.settings.anomalyChance ? ' — ' + S.settings.anomalyChance + '%' : ''),
        'Hajnalban ekkora eséllyel valaki nem tudott aludni, és meglátott valakit kiosonni a sötétbe. <b>Négyből háromszor tényleg vérfarkast lát, egyszer viszont ártatlant</b> — az információ erős, de sosem biztos. Az észlelő sosem farkas, és rajta kívül senki nem látja az üzenetet.')}
      ${variantRow(S && !!S.settings.openVoting, 'Nyílt szavazás',
        'Szavazás közben mindenki látja, ki kire mutatott, és át lehet gondolni. Kikapcsolva csak az látszik, hogy ki szavazott már.')}
      ${variantRow(S && S.settings.peekPenalty === 'death',
        'A kislány lebukása halálos' + (S && S.settings.roles && S.settings.roles.littlegirl ? ' — ' + S.settings.peekRisk + '% esély' : ''),
        'Ha a kislány leselkedés közben lebukik: <b>BE</b> — azonnal meghal, és sem a testőr pajzsa, sem a boszorkány itala nem menti meg. <b>KI</b> — túléli az éjszakát, de a farkasok a következő éjjel megtudják a nevét, és eldönthetik, rá pazarolják-e a támadásukat.')}
      ${variantRow(S && S.settings.fairTiming !== false, 'Igazságos időzítés',
        'A halott vagy középre került szerepek lépése is eltart egy ideig, hogy a lépés hosszából ne lehessen következtetni arra, ki van még játékban.')}

      <h3>A szerepek</h3>
      ${list}`;
    $('#modal').hidden = false;
  }

  /* ----------------------------------------------------------- események */

  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-a],[data-role],[data-target],[data-target-multi],[data-center],[data-center-multi],[data-tab],[data-vote],[data-mode],[data-wolves],[data-special],[data-peek],[data-peekp],[data-witch]');
    if (!t) return;

    if (t.dataset.role != null && S && S.phase === 'lobby' && S.you.isHost) { cycleRole(t.dataset.role); return; }
    if (t.dataset.tab) { ui.seerTab = t.dataset.tab; ui.sel = {}; render(); return; }
    if (t.dataset.target) {
      if (S && S.action && S.action.kind === 'witch') ui.sel.poison = t.dataset.target;
      else ui.sel.target = t.dataset.target;
      render(); return;
    }
    if (t.dataset.targetMulti) {
      const arr = ui.sel.targets || (ui.sel.targets = []);
      const id = t.dataset.targetMulti;
      const i = arr.indexOf(id);
      if (i >= 0) arr.splice(i, 1); else if (arr.length < 2) arr.push(id); else { arr.shift(); arr.push(id); }
      render(); return;
    }
    if (t.dataset.center != null) { ui.sel.center = Number(t.dataset.center); render(); return; }
    if (t.dataset.centerMulti != null) {
      const arr = ui.sel.centers || (ui.sel.centers = []);
      const i = Number(t.dataset.centerMulti);
      const j = arr.indexOf(i);
      if (j >= 0) arr.splice(j, 1); else if (arr.length < 2) arr.push(i); else { arr.shift(); arr.push(i); }
      render(); return;
    }
    if (t.dataset.vote) { act('vote', { target: t.dataset.vote }); return; }
    if (t.dataset.mode) {
      ui.mode = t.dataset.mode;
      localStorage.setItem('ww_mode', ui.mode);
      render(); return;
    }
    if (t.dataset.wolves) {
      act('setClassic', { wolves: (S.settings.wolves || 1) + Number(t.dataset.wolves) });
      return;
    }
    if (t.dataset.special) {
      const on = !(S.settings.roles && S.settings.roles[t.dataset.special]);
      act('setClassic', { role: t.dataset.special, on });
      return;
    }
    if (t.dataset.peek) { ui.sel = {}; act('night', { peek: t.dataset.peek === '1' }); return; }
    if (t.dataset.peekp) return act('setSettings', { peekPenalty: t.dataset.peekp });
    if (t.dataset.witch) {
      if (t.dataset.witch === 'heal') ui.sel.heal = !ui.sel.heal;
      else { ui.sel.poisonOn = !ui.sel.poisonOn; if (!ui.sel.poisonOn) ui.sel.poison = null; }
      render(); return;
    }

    const a = t.dataset.a;
    if (a === 'rules') return openRules();
    if (a === 'create') return doCreate();
    if (a === 'join') return doJoin();
    if (a === 'kick') return act('kick', { pid: t.dataset.pid });
    if (a === 'suggest') return act('suggestRoles');
    if (a === 'switchMode') return act('setMode', { mode: S.mode === 'classic' ? 'onenight' : 'classic' });
    if (a === 'start') return act('start');
    if (a === 'ready') return act('ready');
    if (a === 'ack') return act('night', {});
    if (a === 'skip') { ui.sel = {}; return act('night', { skip: true }); }
    if (a === 'submit') return submitAction();
    if (a === 'startVote') return act('startVote');
    if (a === 'restart') return act('restart');
    if (a === 'copyCode') return copy(S.code, 'Szobakód a vágólapon: ' + S.code);
    if (a === 'copyLink') return copy(t.dataset.link, 'Meghívó link a vágólapon!');
  });

  function copy(text, msg) {
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast(msg), () => toast(text));
    else toast(text);
  }

  async function doCreate() {
    const name = $('#hName').value.trim();
    if (!name) return toast('Adj meg egy nevet!', true);
    localStorage.setItem('ww_name', name);
    try {
      const r = await api('/api/create', { name, mode: ui.mode });
      saveSession(r);
      history.replaceState(null, '', location.pathname + '?code=' + r.code);
      connect();
    } catch (e) { toast(e.message, true); }
  }

  async function doJoin() {
    const name = $('#jName').value.trim();
    const code = $('#jCode').value.trim().toUpperCase();
    if (!name) return toast('Adj meg egy nevet!', true);
    if (code.length !== 4) return toast('A szobakód négy karakter.', true);
    localStorage.setItem('ww_name', name);
    try {
      const r = await api('/api/join', { name, code });
      saveSession(r);
      history.replaceState(null, '', location.pathname + '?code=' + r.code);
      connect();
    } catch (e) { toast(e.message, true); }
  }

  $('#btnLeave').addEventListener('click', leave);
  $('#btnHelp').addEventListener('click', openRules);
  $('#btnSound').addEventListener('click', () => {
    ui.sound = !ui.sound;
    localStorage.setItem('ww_sound', ui.sound ? '1' : '0');
    renderTopbar();
    if (ui.sound) sfx.step();
  });
  $('#tbCode').addEventListener('click', () => S && copy(S.code, 'Szobakód a vágólapon: ' + S.code));
  $('#modalClose').addEventListener('click', () => { $('#modal').hidden = true; });
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#modal').hidden = true; });
  $('#chatToggle').addEventListener('click', () => {
    ui.chatCollapsed = !ui.chatCollapsed;
    $('#chatPanel').classList.toggle('collapsed', ui.chatCollapsed);
    $('#chatToggle').textContent = ui.chatCollapsed ? '▴' : '▾';
  });
  $('#chatForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#chatInput').value.trim();
    if (!v) return;
    $('#chatInput').value = '';
    act('chat', { text: v });
  });

  // beállítások mentése (gazda)
  document.addEventListener('change', e => {
    const map = { setDay: 'daySec', setVote: 'voteSec', setNightMax: 'nightMaxSec',
                  setNightMin: 'nightMinSec', setPeek: 'peekRisk', setAnomaly: 'anomalyChance' };
    if (map[e.target.id]) return act('setSettings', { [map[e.target.id]]: e.target.value });
    if (e.target.id === 'setFair') return act('setSettings', { fairTiming: e.target.checked });
    if (e.target.id === 'setLone') return act('setSettings', { loneWolfPeek: e.target.checked });
    if (e.target.id === 'setOpen') return act('setSettings', { openVoting: e.target.checked });
    if (e.target.id === 'setSafe') return act('setSettings', { firstNightSafe: e.target.checked });
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') $('#modal').hidden = true;
    if (e.key === 'Enter' && !ses && document.activeElement) {
      const id = document.activeElement.id;
      if (id === 'hName') doCreate();
      if (id === 'jName' || id === 'jCode') doJoin();
    }
  });

  /* ------------------------------------------------------------- indítás */

  render();
  if (ses) connect();
})();
