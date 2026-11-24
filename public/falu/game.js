/* A 2D falu kliense: hálózat, Phaser-jelenet, mozgás, fények. A panelek a ui.js-ben vannak. */
(function () {
  'use strict';

  const F = window.FALU;
  const ART = window.FALU_ART;
  const T = F.TILE;
  const SESSION_KEY = 'falu-session';
  const NAME_KEY = 'falu-name';
  const LOOK_KEY = 'falu-look';
  const SEND_MS = 50;

  const NIGHT_DARK = 0.9;
  const INDOOR_DARK = 0.45;
  const DUSK_MS = 10000;
  const DAWN_MS = 8000;
  const NIGHT_COLOR = 0x070a1c;
  const NAME_RANGE_NIGHT = 2.6 * T;
  const LANTERN_SEE_PX = 6 * T;   // éjjel ennyire látni lámpással (a szerver LANTERN_SEE-je)
  const DARK_DEPTH_UI = 50003;       // a sötétség fölött
  const WOLF_REACH = 20;
  const SHOT_RANGE = 7 * T;          // a szerver SHOT_RANGE-e: eddig repül a golyó             // a szerver HUNT_KILL_REACH-e: ennyire ér el a farkas karma

  const $ = id => document.getElementById(id);
  const SND = window.FALU_SOUND;
  const BANNER = window.FALU_BANNER;
  const ICONS = window.FALU_ICONS;
  const MUS = window.FALU_MUSIC;
  let FX = null;

  let session = loadSession();
  let ws = null;
  let reconnectTimer = null;
  let scene = null;
  let chatFocused = false;
  let timeOffset = 0;
  let area = -1;

  /** Minden, amit a szervertől tudunk. A ui.js is ebből olvas. */
  const S = {
    myId: null, code: null, host: null, phase: 'lobby',
    clock: null, day: 0, settings: {},
    roster: [], role: null, alive: true, dying: 0,
    lit: new Set(), broken: new Set(), planks: {}, lampsOut: new Set(),
    prints: [], corpses: [], traps: [], votes: {}, eyes: [], love: null, alert: null,
    peek: false, hold: null, needs: { on: false }, fires: null
  };
  window.FALU_STATE = S;

  /** id → entitás. Névtelen farkasok: „w:N”, kiszagolt alakok: „s:N”. */
  const ents = new Map();
  const me = { x: 0, y: 0, dir: 0, moving: false, ready: false, sent: '', sentAt: 0, doorAt: 0, keys: {} };
  S.pos = me;

  const serverNow = () => Date.now() + timeOffset;

  // Túlélőverseny (harc): HUD, táska, fegyverek, nyilak, ládák, kör — az arena.js-ben
  const ARENA = window.FALU_ARENA({
    S, me, ents, T, serverNow, send: m => sendMsg(m), toast: t => toast(t), scene: () => scene, area: () => area, fx: () => FX,
    textureFor: look => textureFor(look), hiddenBehind: (e, id, vp) => hiddenBehind(e, id, vp), BANNER,
    get UI() { return UI; }, get touch() { return touchDevice; }
  });
  // Sumo és spleef: a ring.js-ben
  const RING = window.FALU_RING({
    S, me, ents, T, serverNow, send: m => sendMsg(m), scene: () => scene, area: () => area, get touch() { return touchDevice; }
  });

  /* ------------------------------------------------------------ munkamenet */

  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch (e) { return null; }
  }
  function saveSession(s) {
    session = s;
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  }

  async function api(path, body) {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Hiba történt.');
    return j;
  }

  /* --------------------------------------------------------------- belépés */

  function showJoin(msg) {
    $('hud').hidden = true;
    $('join').hidden = false;
    $('joinMsg').textContent = msg ? 'Nem sikerült csatlakozni.' : 'Csatlakozás a szobához…';
    $('err').textContent = msg || '';
  }

  /** A szobába a fiókoddal lépsz be (a név és a kinézet a fiókodé). Bejelentkezés nélkül a fogadóba visz. */
  async function joinRoom(code) {
    showJoin();
    try {
      const r = await api('/api/join', { code });
      saveSession({ code: r.code, pid: r.pid, token: r.token });
      history.replaceState(null, '', '?k=' + r.code);
      startGame();
      if (r.spectator) setTimeout(() => toast('👁 A játék már folyik — nézőként csatlakoztál. A következő körben már játszhatsz!'), 2500);
    } catch (e) {
      if (/Jelentkezz be/.test(e.message)) { location.href = '/falu/?k=' + encodeURIComponent(code); return; }
      showJoin(e.message);
    }
  }

  async function leave() {
    const s = session;
    saveSession(null);
    if (ws) { sendMsg({ t: 'leaving' }); ws.onclose = null; ws.close(); }
    try { await api('/api/action', { code: s.code, pid: s.pid, token: s.token, type: 'leave' }); } catch (e) { /* mindegy */ }
    location.href = '/falu/';
  }

  /* ------------------------------------------------------------------ chat */

  const chatInput = $('chatInput');
  const typing = () => {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
  };
  document.addEventListener('focusin', () => { if (typing()) { chatFocused = true; releaseKeys(); } });
  document.addEventListener('focusout', () => setTimeout(() => { chatFocused = typing(); }, 0));
  chatInput.addEventListener('keydown', e => { if (e.key === 'Escape') { chatInput.value = ''; chatInput.blur(); } });
  $('chatForm').addEventListener('submit', e => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (text) sendMsg({ t: 'say', text });
    chatInput.value = '';
    chatInput.blur();
    $('chatForm').classList.remove('open');
  });

  /** Emote-választó: a ruhatárad emote-jai (a fiókodból). */
  let emoteOwned = null;
  async function toggleEmotes() {
    const box = $('emoteMenu');
    if (!box.hidden) { box.hidden = true; return; }
    try { const r = await fetch('/api/me'); if (r.ok) emoteOwned = (await r.json()).user.owned; } catch (err) { /* offline */ }
    FALU_EMOTE.menu(box, emoteOwned || [], k => sendMsg({ t: 'emote', k }));
    box.hidden = false;
  }
  $('emoteBtn').onclick = toggleEmotes;

  // Saját billentyűkezelés: a Phaseré nem tudja, ha egy HTML-mezőbe gépelünk.
  const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  document.addEventListener('keydown', e => {
    if ($('hud').hidden) return;
    if (e.key === 'Enter' && !typing() && !UI.modalOpen()) { e.preventDefault(); chatInput.focus(); return; }
    if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYMAP[e.code]) { me.keys[KEYMAP[e.code]] = true; e.preventDefault(); return; }
    if (ARENA.onKey(e, true) || RING.onKey(e, true)) return;
    if (e.code === 'KeyE' && !e.repeat && tryFire()) return;
    if ((e.code === 'KeyE' || e.code === 'KeyR') && !e.repeat) {
      const k = e.code === 'KeyE' ? 'E' : 'R';
      sendMsg({ t: 'act', k, on: true });
    }
    if (e.code === 'KeyJ' && !e.repeat) UI.toggleJournal();
    // V: vásár a vadászaton; nyitva az 1–3 vesz
    if (e.code === 'KeyV' && !e.repeat && S.gear && S.phase === 'play' && !(S.coins && S.coins.gifts)) { toggleGearShop(); return; }
    if (!$('gearShop').hidden && /^Digit[1-3]$/.test(e.code)) { const b = $('gearShop').querySelectorAll('.gs-item')[Number(e.code.slice(5)) - 1]; if (b) b.click(); return; }
    if (!$('gearShop').hidden && e.code === 'Escape') { toggleGearShop(false); return; }
    // B: emote-választó; nyitva a számok emote-ot választanak
    if (e.code === 'KeyB' && !e.repeat) { toggleEmotes(); return; }
    if (!$('emoteMenu').hidden && window.FALU_EMOTE) {
      const k = FALU_EMOTE.keyToEmote(e.code);
      if (k >= 0) { const b = $('emoteMenu').children[k]; if (b) b.click(); return; }
      if (e.code === 'Escape') { $('emoteMenu').hidden = true; return; }
    }
    // 1–4: gyorsjelzések
    if (/^Digit[1-4]$/.test(e.code) && !e.repeat && S.phase !== 'lobby') sendMsg({ t: 'ping', k: Number(e.code.slice(5)) });
    if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { zoomDelta = Math.min(3, zoomDelta + 1); applyZoom(); }
    if (e.key === '-' || e.code === 'NumpadSubtract') { zoomDelta = Math.max(-3, zoomDelta - 1); applyZoom(); }
    // Q: enni, T: inni, F: lámpás, G: ételt adni
    const NKEY = { KeyQ: 'Q', KeyT: 'T', KeyF: 'F', KeyG: 'G' }[e.code];
    if (NKEY && !e.repeat && S.phase === 'play') sendMsg({ t: 'key', k: NKEY });
  });
  document.addEventListener('keyup', e => {
    if (KEYMAP[e.code]) me.keys[KEYMAP[e.code]] = false;
    if (ARENA.onKey(e, false) || RING.onKey(e, false)) return;
    if (e.code === 'KeyE' || e.code === 'KeyR') sendMsg({ t: 'act', k: e.code === 'KeyE' ? 'E' : 'R', on: false });
  });
  window.addEventListener('blur', () => { releaseKeys(); ARENA.release(); RING.release(); });
  document.addEventListener('click', e => { if (e.target.closest('button')) SND.play('click'); });

  /* -------------------------------------------- érintőképernyős vezérlés */

  const touchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || /[?&]touch=1/.test(location.search);
  if (touchDevice) {
    document.body.classList.add('touch');
    $('touch').hidden = false;
    // Teljes képernyő (Androidon fektetve rögzíti is a képernyőt); iPhone-on a böngésző nem engedi.
    const root = document.documentElement;
    if (root.requestFullscreen) {
      document.body.classList.add('can-fs');
      $('fsBtn').onclick = () => {
        if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
        root.requestFullscreen({ navigationUI: 'hide' })
          .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}))
          .catch(() => {});
      };
    }
    // Joystick: a lenyomás helyétől mért elmozdulás adja az irányt és a sebességet.
    const joy = $('joy'), knob = $('knob');
    let joyId = null, jx = 0, jy = 0;
    const R = 48;
    joy.addEventListener('pointerdown', e => {
      joyId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      const r = joy.getBoundingClientRect();
      jx = r.left + r.width / 2; jy = r.top + r.height / 2;
      moveJoy(e);
      e.preventDefault();
    });
    const moveJoy = e => {
      if (e.pointerId !== joyId) return;
      let dx = e.clientX - jx, dy = e.clientY - jy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      me.joy = Math.hypot(dx, dy) > R * 0.18 ? { x: dx / R, y: dy / R } : null;
    };
    const endJoy = e => {
      if (e.pointerId !== joyId) return;
      joyId = null; me.joy = null;
      knob.style.transform = '';
    };
    joy.addEventListener('pointermove', moveJoy);
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);

    // E / R: nyomva tartás = tartós művelet. A többi gomb egyszeri.
    for (const b of document.querySelectorAll('#touch [data-k]')) {
      const k = b.dataset.k;
      const hold = k === 'E' || k === 'R';
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        b.classList.add('down');
        if (k === 'E' && tryFire()) return;
        if (hold) sendMsg({ t: 'act', k, on: true });
        else if (S.phase === 'play') sendMsg({ t: 'key', k });
      });
      const up = () => {
        if (!b.classList.contains('down')) return;
        b.classList.remove('down');
        if (hold) sendMsg({ t: 'act', k, on: false });
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    }
    $('tPing').onclick = () => $('pingMenu').classList.toggle('open');
    for (const b of document.querySelectorAll('#pingMenu [data-p]')) {
      b.onclick = () => { sendMsg({ t: 'ping', k: Number(b.dataset.p) }); $('pingMenu').classList.remove('open'); };
    }
    $('tChat').onclick = () => { $('chatForm').classList.toggle('open'); if ($('chatForm').classList.contains('open')) chatInput.focus(); };
    $('tJournal').onclick = () => UI.toggleJournal();
    $('tZoomIn').onclick = () => { zoomDelta = Math.min(3, zoomDelta + 1); applyZoom(); };
    $('tZoomOut').onclick = () => { zoomDelta = Math.max(-3, zoomDelta - 1); applyZoom(); };
    // A böngésző ne görgessen / nagyítson a játéktéren
    document.addEventListener('touchmove', e => { if (!e.target.closest('.side, .modal-box, #log')) e.preventDefault(); }, { passive: false });
  }
  /* -------------------------------------------------- Vadászat: puska a kézben */

  const DIR_ANG = { 0: Math.PI / 2, 1: Math.PI, 2: 0, 3: -Math.PI / 2 };
  const dirOfAng = a => { const c = Math.cos(a), s = Math.sin(a); return Math.abs(c) > Math.abs(s) ? (c < 0 ? 1 : 2) : (s < 0 ? 3 : 0); };
  /** Töltve van-e a puska (minden lövés után magától újratölt). */
  /** Íj van-e a kezemben (akinél nincs puska, de vett íjat a kör érméiből). */
  const bowMode = () => !(S.gun && S.gun.mine) && !!(S.gear && S.gear.bow && S.gear.gear && S.gear.gear.arrow > 0);
  /** Ami a kezemben van: puska vagy íj (töltési idő, lőtáv). */
  const weapon = () => bowMode() ? S.gear : S.gun;
  const weaponRange = () => bowMode() ? (S.gear.range || 5 * T) : SHOT_RANGE;
  const gunReady = () => !!weapon() && serverNow() >= (weapon().readyAt || 0) - 120;
  /** Elővett puska vagy íj van-e nálam (és élek, játszunk). */
  function armedMe() {
    return !!(((S.gun && S.gun.mine && S.gun.drawn) || bowMode()) && S.alive && !S.dying && S.phase === 'play' && !chatFocused && !UI.modalOpen());
  }
  /** Farkasalakban vagyok-e (ekkor kattintással támadok). */
  function wolfMe() {
    const self = ents.get(S.myId);
    return !!(self && (self.flags & 1) && S.alive && !S.dying && S.phase === 'play' && !chatFocused && !UI.modalOpen());
  }
  const clawReach = () => (S.coins ? WOLF_REACH : 22);
  /** Kire mutat az egér: élő ember (nem farkas), akinek a teste az egér alatt van. */
  function preyAt(wx, wy) {
    let best = null, bd = 1e9;
    for (const [id, e] of ents) {
      if (id === S.myId || id.includes(':') || !e.seen || (e.flags & (1 | 2 | 4 | 128))) continue;
      if (Math.abs(wx - e.x) > 7 || wy < e.y - 18 || wy > e.y + 2) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d < bd) { bd = d; best = { id, e, d }; }
    }
    return best;
  }
  /** Karomcsapás kattintásra: a kiválasztott áldozatra, ha elérhető; a szerver dönt. */
  function tryClaw(wx, wy) {
    const now = performance.now();
    if (now - (me.lastClaw || 0) < 300) return;
    me.lastClaw = now;
    const p = preyAt(wx, wy);
    sendMsg({ t: 'claw', target: p && p.d <= clawReach() ? p.id : undefined });
  }

  /** Telefonon a célzás segít: ha valaki nagyjából abba az irányba áll, rá céloz. */
  function aimAssist(ang) {
    let best = null, bd = 0.3;
    for (const [id, e] of ents) {
      if (id === S.myId || !e.seen || (e.flags & (2 | 4 | 128))) continue;
      const dx = e.x - me.x, dy = e.y - me.y, d = Math.hypot(dx, dy);
      if (d < 4 || d > weaponRange()) continue;
      const a = Math.atan2(dy, dx);
      const da = Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang)));
      if (da < bd) { bd = da; best = a; }
    }
    return best == null ? ang : best;
  }
  /** Lövés a célzás irányába (egér, koppintás vagy joystick). Igazzal tér vissza, ha a gomb a puskáé volt. */
  function tryFire(worldX, worldY) {
    if (!armedMe()) return false;
    const now = performance.now();
    if (S.hold) return true;
    let ang = me.aim == null ? DIR_ANG[me.dir] : me.aim;
    if (worldX != null) ang = Math.atan2(worldY - (me.y - 7), worldX - me.x);
    else if (touchDevice) ang = aimAssist(ang);
    me.aim = ang;
    me.dir = dirOfAng(ang);
    if (!gunReady() || now - (me.lastFire || 0) < 400) { SND.play('tick'); return true; }   // még tölt
    me.lastFire = now;
    const wpn = weapon();
    wpn.readyAt = serverNow() + (wpn.reloadMs || 2500);   // a szerver is ezt küldi majd vissza
    renderHuntHud();
    if (!bowMode()) setTimeout(() => SND.play('reload'), 450);
    sendMsg({ t: 'fire', a: +ang.toFixed(3) });
    const self = ents.get(S.myId);
    if (self) { self.recoil = 1; }
    if (FX && !bowMode()) FX.localShot(me.x, me.y - 7, ang, { listener: listener(), area, myId: S.myId, ents });
    return true;
  }

  function releaseKeys() {
    me.keys = {};
    if (S.hold) { sendMsg({ t: 'act', k: 'E', on: false }); sendMsg({ t: 'act', k: 'R', on: false }); }
  }

  function logLine(name, text, cls) {
    const log = $('log');
    const div = document.createElement('div');
    if (cls) div.className = cls;
    if (name) {
      const b = document.createElement('b');
      b.textContent = name + ': ';
      div.appendChild(b);
      div.appendChild(document.createTextNode(text));
    } else {
      div.classList.add('sys');
      div.textContent = text;
    }
    log.appendChild(div);
    while (log.children.length > 8) log.removeChild(log.firstChild);
    [...log.children].forEach((c, i, all) => c.classList.toggle('old', i < all.length - 3));
  }

  let toastTimer = null;
  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('fade');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('fade');
      toastTimer = setTimeout(() => { el.hidden = true; }, 600);
    }, 3400);
  }

  /* ---------------------------------------------------------------- hálózat */

  function sendMsg(m) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
  }

  function connect() {
    clearTimeout(reconnectTimer);
    const s = session;
    const q = new URLSearchParams({ code: s.code, pid: s.pid, token: s.token });
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?' + q);
    ws.onopen = () => { $('status').hidden = true; };
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      onMessage(m);
    };
    ws.onclose = e => {
      ws = null;
      if (e.code === 4001) { saveSession(null); location.reload(); return; }
      if (e.code === 4000) { status('Ezt a játékost egy másik lapon nyitottad meg.'); return; }
      status('Megszakadt a kapcsolat — újracsatlakozás…');
      reconnectTimer = setTimeout(connect, 1500);
    };
  }

  function status(text) {
    $('status').textContent = text;
    $('status').hidden = false;
  }

  function onMessage(m) {
    if (ARENA.onMessage(m) || RING.onMessage(m)) return;
    switch (m.t) {
      case 'hello': {
        S.myId = m.you;
        S.code = m.code;
        timeOffset = m.now - Date.now();
        S.clock = m.clock; S.day = m.day; S.event = m.event || null;
        S.lit = new Set(m.lit);
        $('roomCode').textContent = m.code;
        setRoster(m.players);
        applyPositions(m.pos, true);
        // A kinézet a fiókodé (a szerver onnan veszi), itt nincs mit visszaküldeni.
        break;
      }
      case 'roster': setRoster(m.players); break;
      case 'lobby':
        S.phase = m.phase; S.host = m.host; S.settings = m.settings;
        buildScene(m.settings.map || F.DEFAULT_MAP, m.settings.houses, (m.settings.variant || 'village') !== 'village');
        $('to3d').hidden = m.settings.variant !== 'xmas';   // a Csendes éj 3D-ben is játszható (prototípus)
        $('to3d').onclick = () => { location.href = '3d.html?k=' + S.code; };
        UI.onLobby(m);
        break;
      case 'role':
        S.role = m.role ? m : null;
        UI.onRole(S.role);
        placeHomeMarker();
        break;
      case 'started':
        S.alive = true; S.dying = 0;
        UI.onStarted();
        SND.play('toll');
        {
          // A nagy felirat a szerepkártya bezárása után jön (különben egymásra kerülnek).
          const v = S.settings && S.settings.variant;
          const sub = v === 'sumo' ? '👊 Sumo — ' + F.MAP.name : v === 'spleef' ? '🌊 Spleef — ' + F.MAP.name : v === 'hunt' ? '🎯 Vadászat — ' + F.MAP.name : v === 'xmas' ? '🎄 Csendes éj — ' + F.MAP.name : v === 'hide' ? '🙈 Bújócska — ' + F.MAP.name : v === 'bomb' ? '💥 Bombás fogócska — ' + F.MAP.name
            : v === 'survive' ? '⚔️ Túlélőverseny — ' + F.MAP.name : F.MAP.emoji + ' ' + F.MAP.name + ' · 1. nap';
          let shown = false;
          const show = () => { if (shown) return; shown = true; document.removeEventListener('rolecardclosed', show); BANNER.show('A játék elkezdődött', { sub }); };
          document.addEventListener('rolecardclosed', show);
          setTimeout(() => { if ($('roleCard').hidden) show(); }, 300);   // nincs szerepkártya (pl. néző)
        }
        if (document.body.classList.contains('touch') && innerHeight > innerWidth) {
          setTimeout(() => toast('📱 Fektesd el a telefont — úgy kényelmesebb játszani!'), 3500);
        }
        setTimeout(() => SND.play('whoosh'), 300);
        break;
      case 'reset':
        S.alive = true; S.dying = 0; S.role = null; S.prints = []; S.corpses = []; S.traps = [];
        S.needs = { on: false }; S.fires = null; UI.onNeeds(S.needs);
        S.coins = null; S.gun = null; S.gear = null; S.huntLamp = true; S.huntDark = false; drawCoins(); drawGun();
        S.hide = null; S.props = null; S.dk = null; S.disguise = null; S.bomb = null; S.rb = null; renderHuntHud();
        ARENA.reset();
        RING.reset();
        { const qb = document.querySelector('#touch [data-k="Q"]'); if (qb) { qb.textContent = '🍖'; qb.hidden = false; } }
        for (const k of ['T', 'F', 'G']) { const b = document.querySelector('#touch [data-k="' + k + '"]'); if (b) b.hidden = false; }
        UI.onReset();
        break;
      case 's': S.dk = m.dk || null; S.props = m.props || null; S.rb = m.rb || null; ARENA.onSnap(m); RING.onSnap(m); applyPositions(m.p, false); S.eyes = m.eyes || []; S.love = m.love || null; break;
      case 'fix': me.x = m.x; me.y = m.y; break;
      case 'lit': S.lit = new Set(m.h); break;
      case 'toast': toast(m.text); logLine(null, m.text); break;
      case 'flash': toast(m.text); break;   // rövid jelzés, a chatbe nem kerül
      // Bújócska
      case 'hide': S.hide = { left: m.left, total: m.total, kinds: m.kinds || [] }; renderHuntHud(); UI.onTime(); break;
      case 'disguise': S.disguise = { kind: m.kind || null }; renderHuntHud(); break;
      case 'caught':
        S.alive = false; S.dying = 0; S.disguise = { kind: null };
        UI.onDead('👻 Megtaláltak! Szellemként bejárhatod a pályát és mindent látsz. A többi szellemmel beszélgethetsz.');
        SND.play('ghost');
        BANNER.show('Megtaláltak!', { theme: 'blue', sub: m.by + ' rád talált. Szellemként nézheted a többieket.', ms: 3000 });
        renderHuntHud();
        break;
      // Bombás fogócska
      case 'bomb': {
        const had = S.bomb && S.bomb.holder;
        S.bomb = { holder: m.holder, alive: m.alive, total: m.total, urgent: !!m.urgent, pause: !!m.pause, rolling: !!m.rolling, range: m.range || 96 };
        if (m.holder === S.myId && had !== S.myId) SND.play('alarm');
        renderHuntHud(); UI.onTime();
        break;
      }
      case 'boomed':
        S.alive = false; S.dying = 0;
        UI.onDead('👻 Nálad robbant fel a bomba. Szellemként nézheted a többieket — a többi szellemmel beszélgethetsz.');
        BANNER.show('Felrobbantál!', { theme: 'red', sub: 'Szellemként nézheted a többieket.', ms: 2600 });
        renderHuntHud();
        break;
      case 'seekStart':
        BANNER.show(myRole() === 'seeker' ? 'Indulj, keresd meg őket!' : 'Jön a kereső!', { sub: myRole() === 'seeker' ? '[E]: megbökni a gyanús tárgyat' : 'Ne mozdulj…', ms: 2400 });
        SND.play('bell');
        break;
      case 'fx':
        if (FX && !ARENA.skipFx(m)) FX.effect(m, listener(), S.myId, ents);
        ARENA.onFx(m); RING.onFx(m);
        {
          // Akit eltaláltak, egy pillanatra fehéren felvillan; a közelben eldördülő lövés kicsit megrázza a képet.
          const vic = ents.get(m.hit || m.victim);
          if (vic && (m.kind === 'shot' || m.kind === 'arrow' || m.kind === 'attack')) vic.flashUntil = performance.now() + 110;
          if (scene && m.kind === 'shot' && m.by !== S.myId && m.area === area && Math.hypot(m.x - me.x, m.y - me.y) < 9 * T) scene.cameras.main.shake(110, 0.0025);
        }
        break;
      case 'time': {
        const prev = S.clock && S.clock.phase;
        timeOffset = m.now - Date.now();
        S.clock = m.clock; S.day = m.day;
        const prevEvent = S.event && S.event.key;
        S.event = m.event || null;
        if (S.event && S.event.key !== prevEvent) {
          const ev = S.event;   // a késleltetett üzenet a mostani eseményről szól (addigra véget is érhet)
          setTimeout(() => { toast(ev.emoji + ' ' + ev.text); logLine(null, ev.emoji + ' ' + ev.text); }, 2200);
          if (S.event.key === 'market') SND.play('fanfare');
        }
        if (S.clock && prev !== S.clock.phase) {
          if (S.clock.phase === 'night') {
            BANNER.show('Leszállt az éj', { theme: 'blue', emblem: 'moon', sub: area === 0 ? 'Siess haza — a farkas vadászik!' : 'Zárd be az ajtót…' });
            SND.play('howl', { dx: -180, dy: -120, range: 400 });
          } else if (S.clock.phase === 'day') {
            BANNER.show('Felvirradt', { emblem: 'sun', sub: S.day + '. nap — ki nem ébredt fel?' });
            SND.play('birds');
          } else if (S.clock.phase === 'vote') { BANNER.show('Gyűlés a főtéren', { emblem: 'swords', sub: 'Szavazzatok — kit akaszt fel a falu?' }); SND.play('bell'); }
        }
        UI.onTime();
        break;
      }
      case 'doors': S.broken = new Set(m.broken); S.planks = m.planks; break;
      case 'lamps': S.lampsOut = new Set(m.out); break;
      case 'needs': {
        const wasAsleep = S.needs && S.needs.sleeping;
        const was = S.needs || {};
        S.needs = m; UI.onNeeds(m);
        if (m.sleeping && !wasAsleep) SND.play('sleep');
        if (!m.sleeping && wasAsleep) SND.play('gasp');
        if (m.on && was.on) {
          if (m.lantern !== was.lantern) SND.play('lantern');
          // Figyelmeztetés, amikor egy szükséglet a vészes szint alá esik
          for (const k of ['h', 'w', 'c']) if (m[k] < 20 && was[k] >= 20) { SND.play('warn'); break; }
        }
        break;
      }
      case 'fires': S.fires = new Set(m.h); break;
      case 'coins':
        S.coins = m; drawCoins(); renderHuntHud(); renderGearShop(); break;
      case 'lamp': S.huntLamp = m.on; renderHuntHud(); ARENA.refresh(); SND.play('lantern'); break;
      case 'gear':
        S.gear = m;   // readyAt: szerveridő, mint a puskánál
        renderHuntHud(); renderGearShop();
        break;
      case 'gun': {
        const had = S.gun && S.gun.mine;
        const wasReady = S.gun && S.gun.mine && gunReady();
        S.gun = m; drawGun(); renderHuntHud();
        if (m.mine && had && !wasReady && gunReady() && m.drawn) SND.play('tick');
        if (m.mine && !had) SND.play('chime');
        break;
      }
      case 'will': S.will = m.text; UI.onWill(m.text); break;
      case 'board': {
        const before = S.board ? S.board.length : 0;
        S.board = m.list; UI.onBoard();
        if (S.board.length > before && S.phase === 'play') logLine(null, '📜 Új bejegyzés a főtéri hirdetőtáblán.');
        break;
      }
      case 'boardOpen': UI.openBoard(); SND.play('click'); break;
      case 'trial': {
        const was = S.trial && S.trial.pid;
        S.trial = m.pid ? m : null;
        if (!m.pid) S.myJudge = null;
        if (m.pid && m.pid !== was) { S.myJudge = null; SND.play('bell'); }
        UI.onTrial();
        break;
      }
      case 'judged': S.myJudge = m.v; UI.onTrial(); SND.play('tick'); break;
      case 'verdict': UI.onVerdict(m); if (m.guilty <= m.innocent) SND.play('chime'); break;
      case 'fish': {
        if (m.dir != null) me.dir = m.dir;
        S.fishBite = m.s === 'bite';
        if (m.s === 'caught' && FX) FX.fishJump(ents.get(S.myId));
        UI.onFish(m.s);
        if (m.s === 'cast') SND.play('cast');
        else if (m.s === 'bite') SND.play('bite');
        else if (m.s === 'caught') { toast('🐟 Fogtál egy halat!'); SND.play('chime'); }
        else if (m.s === 'early') toast('Túl korán rántottad meg — elúszott.');
        else if (m.s === 'late') toast('Elszalasztottad a kapást.');
        break;
      }
      case 'prints': S.prints = m.list; drawPrints(); break;
      case 'corpses': S.corpses = m.list; drawCorpses(); break;
      case 'traps': if (S.traps && m.list.length > S.traps.length) SND.play('setTrap'); S.traps = m.list; drawTraps(); break;
      case 'votes':
        if (S.myId && m.v[S.myId] !== S.votes[S.myId]) SND.play('tick');
        S.votes = m.v; UI.onVotes();
        break;
      case 'hint': UI.onHint(m); break;
      case 'hold':
        if (m.dir != null) me.dir = m.dir;   // a munka felé fordul
        S.hold = m.end ? null : { label: m.label, ms: m.ms, start: performance.now() };
        UI.onHold(S.hold);
        break;
      case 'peek': if (m.on && !S.peek) SND.play('creak'); S.peek = m.on; camKey = ''; break;
      case 'noise': {
        // Csak felugró jelzés és hang: a chatbe nem kerül (ott csak a játékosok beszélnek).
        toast(m.text + ' ' + m.place + '!');
        const L = listener();
        const kind = m.text.includes('🚪') ? 'knock' : m.text.includes('💥') ? 'crash' : m.text.includes('⚔') ? 'slash' : 'scream';
        SND.play(kind, { dx: m.x - L.x, dy: m.y - L.y, range: 420, muffled: L.area !== 0 });
        break;
      }
      case 'clue': UI.onClue(m); if (!m.old) SND.play('chime'); break;
      case 'dying': S.dying = m.until; UI.onDying(m.until); break;
      case 'dead':
        S.alive = false; S.dying = 0; UI.onDead(); SND.play('ghost');
        BANNER.show('Meghaltál', { theme: 'red', emblem: 'skull', sub: 'Szellemként tovább járhatsz és nézheted a többieket.', ms: 3200 });
        break;
      case 'death':
        // Mások haláláról nincs se felirat, se chatüzenet, se hang: a holttest egyszerűen előkerül
        // (vadászatkor akkor, amikor valaki megtalálja). A névsor és a holttest-ikon mutatja.
        break;
      case 'alert': S.alert = m; UI.onAlert(m); SND.play('witchAlert'); break;
      case 'shoot': UI.onShoot(m); SND.play('alarm'); break;
      case 'ping': {
        const L = listener();
        if (FX && m.area === L.area) FX.ping(m, { 1: 0xff5a4a, 2: 0x6ee7d0, 3: 0xffcf4a, 4: 0xff7ab8 }[m.k] || 0xffffff);
        SND.play(m.k >= 3 ? 'alarm' : 'ping', { dx: m.x - L.x, dy: m.y - L.y, range: 400 });
        logLine(m.name, m.emoji + ' ' + m.text + (m.target ? ' — ' + m.target : '') + ' (' + m.place + ')', 'ping');
        break;
      }
      case 'again': UI.onAgain(m); break;
      case 'over': {
        UI.onOver(m);
        const mine = m.roles.find(r => r.id === S.myId);
        SND.play(mine && mine.won ? 'victory' : 'defeat');
        if (mine) BANNER.show(mine.won ? 'Győzelem!' : 'Vereség', { theme: mine.won ? 'green' : 'red', emblem: mine.won ? 'crown' : 'skull', sub: m.result && m.result.headline, ms: 3400 });
        break;
      }
      case 'reward':
        // A játék végi jutalom: nagy felirat, alatta, miért járt
        BANNER.show('+' + m.total + ' arany', { emblem: 'crown', sound: 'coin', sub: m.lines.filter(l => l[1]).map(l => l[0] + ' +' + l[1]).join(' · ') + (m.gold != null ? '  —  összesen ' + m.gold + ' arany' : ''), ms: 3600 });
        if (m.xp) {
          showXp(m.xp);
          if (m.xp.level > m.xp.prev) BANNER.show('Szintlépés!', { theme: 'blue', emblem: 'crown', sub: m.xp.level + '. szintre léptél', sound: 'victory', ms: 3200 });
        }
        break;
      case 'say': {
        const e = ents.get(m.id);
        const p = S.roster.find(x => x.id === m.id);
        const name = (p ? p.name : '???') + (m.ch ? ' (' + m.ch + ')' : '');
        logLine(name, m.text, m.ch ? 'ch' : '');
        if (e && (!m.ch || m.ch === 'védőbeszéd' || m.ch === 'szellem')) showBubble(e, m.text);
        if (m.id !== S.myId) SND.play('blip');
        break;
      }
    }
  }

  /** Tapasztalat-sáv a játék végén: +XP, és ahogy telik a csík a következő szintig. */
  function showXp(x) {
    let box = document.getElementById('xpBar');
    if (!box) {
      box = document.createElement('div'); box.id = 'xpBar';
      box.innerHTML = '<b class="lvl"></b><div class="xp-track"><i></i></div><span class="xp-num"></span><span class="xp-gain"></span>';
      document.body.appendChild(box);
    }
    const before = Math.max(x.from, x.xp - x.gain), span = Math.max(1, x.to - x.from);
    const fill = box.querySelector('i');
    box.querySelector('.lvl').textContent = x.level;
    box.querySelector('.xp-gain').textContent = '+' + x.gain + ' XP';
    box.querySelector('.xp-num').textContent = (x.xp - x.from) + ' / ' + span;
    fill.style.transition = 'none';
    fill.style.width = (x.level > x.prev ? 0 : (before - x.from) / span * 100) + '%';
    box.hidden = false; box.classList.remove('out');
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transition = 'width 1.6s cubic-bezier(.2,.8,.3,1)'; fill.style.width = ((x.xp - x.from) / span * 100) + '%'; }));
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.add('out'), 9000);
  }

  function loadLook() {
    try { return JSON.parse(localStorage.getItem(LOOK_KEY)); } catch (e) { return null; }
  }

  function setRoster(list) {
    const prev = new Map(S.roster.map(p => [p.id, p]));
    S.roster = list;
    // Néző: szellemként mindent lát, de nem játszik ebben a körben.
    const mine = list.find(p => p.id === S.myId);
    const spectator = !!(mine && mine.spectator);
    if (spectator !== !!S.spectator) {
      S.spectator = spectator;
      if (spectator) S.alive = false;
      UI.onSpectator(spectator);
    }
    for (const p of list) {
      const old = prev.get(p.id);
      if (S.myId && p.id !== S.myId) {
        if (!old && me.ready) logLine(null, p.name + ' megérkezett a faluba.');
        else if (old && old.online && !p.online) logLine(null, p.name + ' elment.');
        else if (old && !old.online && p.online) logLine(null, p.name + ' visszatért.');
      }
      let e = ents.get(p.id);
      if (!e) { e = newEnt(); ents.set(p.id, e); }
      // A felfedett polgármester neve előtt cilinder.
      if (p.mayor && old && !old.mayor) SND.play('fanfare');
      e.name = (p.mayor ? '🎩 ' : '') + p.name; e.look = p.look; e.online = p.online; e.pet = p.pet;
    }
    for (const [id, e] of ents) {
      if (!id.includes(':') && !list.some(p => p.id === id)) { destroyEnt(e); ents.delete(id); }
    }
    const on = list.filter(p => p.online).length;
    $('count').textContent = '👥 ' + on + '/' + list.length;
    $('count').title = on + ' játékos van most a faluban, összesen ' + list.length;
    if (scene) for (const [id, e] of ents) ensureSprite(e, id);
    UI.onRoster(list);
  }

  function newEnt() {
    return { x: 0, y: 0, tx: 0, ty: 0, dir: 0, moving: false, flags: 0, seen: false, sprite: null, label: null, bubble: null, mark: null };
  }

  /** A szerver csak azokat küldi, akiket látsz; aki kimarad, az eltűnik a szemed elől. */
  function applyPositions(list, initial) {
    const inView = new Set();
    for (const [id, x, y, dir, moving, flags, act, ang, fur] of list) {
      let e = ents.get(id);
      if (!e && id.includes(':')) {
        e = newEnt();
        e.name = id[0] === 'w' ? 'Vérfarkas' : '';
        e.anon = true;
        ents.set(id, e);
        if (scene) ensureSprite(e, id);
      }
      if (!e) continue;
      inView.add(id);
      e.flags = flags || 0;
      e.act = act || 0;
      e.prop = S.dk && S.dk[id] || null;   // bújócska: mivé álcázta magát
      e.fur = fur | 0;
      if (id === S.myId) {
        if (initial || !me.ready) { me.x = x; me.y = y; me.dir = dir; me.ready = true; }
        continue;
      }
      if (!e.seen) { e.x = x; e.y = y; }
      e.tx = x; e.ty = y; e.dir = dir; e.moving = !!moving;
      if (ang != null) e.ang = ang;
      e.seen = true;
    }
    for (const [id, e] of ents) {
      if (id === S.myId || inView.has(id)) continue;
      e.seen = false;
      if (e.anon) { destroyEnt(e); ents.delete(id); }
    }
  }

  /* ----------------------------------------------------------------- Phaser */

  function startGame() {
    $('join').hidden = true;
    $('hud').hidden = false;
    $('roomCode').textContent = session.code;
    connect();
  }

  // A jelenet csak akkor épül fel, amikor már tudjuk, melyik térképen játszik a szoba.
  let builtMap = null;
  let phaserGame = null;
  /** A falu felépítése; ha a térkép vagy a házak száma változik, a helyén újraépül (oldalfrissítés nélkül). */
  function buildScene(mapKey, houses, hunt) {
    const key = mapKey + '/' + (hunt && F.hasHunt(mapKey) ? 'hunt' : F.housesFor(houses));
    if (key === builtMap) return;
    if (phaserGame) {
      // A régi jelenet minden objektuma vele együtt megszűnik; a szereplők újra kapnak sprite-ot.
      for (const e of ents.values()) for (const k of ['sprite', 'label', 'bubble', 'mark', 'zzz', 'gunSpr', 'lampSpr', 'lampGlow', 'bloodSpr', 'petSpr', 'labelIc', 'petLabel', 'bombSpr']) e[k] = null;
      FX = null; scene = null; camKey = ''; lastArea = null;
      ARENA.sceneChanged(); RING.sceneChanged();
      phaserGame.destroy(true);
      phaserGame = null;
    }
    builtMap = key;
    F.select(mapKey, houses, hunt);
    {
      phaserGame = new Phaser.Game({
        type: Phaser.AUTO,
        parent: 'game',
        backgroundColor: '#070d09',
        pixelArt: true,
        roundPixels: true,
        scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
        scene: { create, update }
      });
    }
  }

  // A játékos a + / − gombbal nagyíthat és kicsinyíthet (kicsinyítve a fél falut látja).
  let zoomDelta = 0;
  function zoomFor(w, h) {
    const base = Math.max(2, Math.floor(Math.min(w / (T * 22), h / (T * 12))));
    return Math.max(1, Math.min(6, base + zoomDelta));
  }
  function applyZoom() {
    if (!scene) return;
    scene.cameras.main.setZoom(zoomFor(scene.scale.width, scene.scale.height));
    camKey = '';
  }

  let INDOOR_LIGHTS = {};
  function indoorLights() {
    const out = {};
    for (const h of F.HOMES) {
      const list = out[h.id] = [];
      for (let y = h.room.y0; y <= h.room.y1; y++) {
        for (let x = h.room.x0; x <= h.room.x1; x++) {
          const c = F.tileAt(x, y);
          if (c === 't' || c === 'f' || c === 'u' || c === 'a') list.push([x * T + T / 2, y * T + (c === 'f' ? 12 : 4), c]);
        }
      }
    }
    return out;
  }

  function create() {
    scene = this;
    if (/[?&]debug=1/.test(location.search)) {   // fejlesztéshez: a jelenet és egy effekt-indító a konzolból
      window.FALU_SCENE = this;
      window.FALU_SV = ARENA;
      window.FALU_FX_TEST = m => FX && FX.effect(Object.assign({ area }, m), listener(), S.myId, ents);
    }
    INDOOR_LIGHTS = indoorLights();
    const ts = ART.buildTileset(F);
    this.textures.addCanvas('tiles', ts.canvas);
    const map = this.make.tilemap({ data: ts.index, tileWidth: T, tileHeight: T });
    const tileset = map.addTilesetImage('tiles', 'tiles', T, T, 0, 0);
    map.createLayer(0, tileset, 0, 0).setDepth(-1);

    this.textures.addCanvas('light-me', ART.lightTexture(64, 1));
    this.textures.addCanvas('light-small', ART.lightTexture(38, 1));
    this.textures.addCanvas('light-lantern', ART.lightTexture(58, 0.9));
    this.textures.addCanvas('light-lantern-me', ART.lightTexture(96, 1));
    // A saját fénykör képként (így lobogtatható); a lámpás széle meleg sárgán dereng.
    this.lightImgs = {};
    this.textures.addCanvas('light-big', ART.lightTexture(110, 1));   // előbb a textúra, aztán a kép (különben négyzet lesz belőle)
    for (const k of ['light-big', 'light-me', 'light-small', 'light-lantern-me']) this.lightImgs[k] = this.make.image({ key: k, add: false }).setOrigin(0.5);
    this.textures.addCanvas('lantern-glow', ART.lightTexture(96, 1));
    this.lanternGlow = this.add.image(0, 0, 'lantern-glow').setTint(0xffb050).setBlendMode('ADD').setDepth(50001).setVisible(false);
    // Színes, puha fényudvarok (lámpák, lámpások, ablakok, kandalló): a sötétség fölött, összeadó keveréssel
    this.textures.addCanvas('warm-glow', ART.lightTexture(40, 1));
    this.glowPool = [];
    this.textures.addCanvas('light-lamp', ART.lightTexture(52, 0.95));
    this.textures.addCanvas('light-win', ART.lightTexture(26, 0.75));
    this.textures.addCanvas('light-candle', ART.lightTexture(56, 1));
    this.candleLight = this.make.image({ key: 'light-candle', add: false }).setOrigin(0.5);
    this.textures.addCanvas('glow', ART.glowTexture(24, '255,196,90'));
    const props = ART.propTextures();
    for (const k of Object.keys(props)) this.textures.addCanvas(k, props[k]);
    // Bújócska: a tárgyak (ugyanakkorák, mint egy játékos — a 0. képkocka az egész kép)
    const hp = ART.hideProps();
    for (const k of Object.keys(hp)) this.textures.addCanvas('hp-' + k, hp[k]).add(0, 0, 0, 0, ART.CH_W, ART.CH_H);
    this.propSprites = new Map();
    addSheet('wolf', ART.wolfSheet());
    addSheet('santa', ART.santaSheet());
    this.textures.addCanvas('puff', ART.puffTexture(8));
    // Akasztófa a főtéren (a talppontja a csempe alja)
    if (F.GALLOWS_TILE) this.add.image(F.GALLOWS_TILE[0] * T + 8, (F.GALLOWS_TILE[1] + 1) * T, F.MAP.theme.ship ? 'gallowsShip' : 'gallows').setOrigin(0.5, 1).setDepth((F.GALLOWS_TILE[1] + 1) * T - 2);
    if (F.MAP.key === 'karacsony' || F.MAP.key === 'haz') {
      // A családi ház nappalijában óriási, kétszeres méretű fa áll.
      this.add.image(F.XMAS_TILE[0] * T + 8, (F.XMAS_TILE[1] + 1) * T, 'xmastree').setOrigin(0.5, 1).setDepth((F.XMAS_TILE[1] + 1) * T - 2)
        .setScale(F.MAP.key === 'haz' ? 2 : 1);
    }
    // Templomtorony és díszek a házakon (kémény, virágláda / koszorú / pókháló — térképenként)
    const theme = F.MAP.theme || {};
    this.cameras.main.setBackgroundColor(theme.indoor ? '#050406' : theme.roofSnow ? '#101b26' : '#0b1d10');   // a pálya széle mögött ne fekete sáv legyen
    this.textures.addCanvas('tower', ART.towerTexture(theme));
    const deco = ART.decorTextures();
    for (const k of Object.keys(deco)) this.textures.addCanvas(k, deco[k]);
    for (const h of F.HOMES) {
      // Bent (a vámpírkastélyban) nincs templomtorony és kémény, csak pókháló az ablakokon.
      if (h.kind === 'church') {
        if (!theme.indoor && !theme.noSpire) this.add.image(h.door.x * T + 8, h.door.y * T - 8, 'tower').setOrigin(0.5, 1).setDepth(h.door.y * T);
        continue;
      }
      const [chx, chy] = h.chimney || [(h.door.x + 1) * T + 6, (h.door.y - 2) * T + 2];
      if (!theme.indoor && !theme.noChimney) this.add.image(chx, chy + 7, theme.roofSnow ? 'chimneySnow' : 'chimney').setOrigin(0.5, 1).setDepth(0.8);
      if (theme.lights) this.add.image(h.door.x * T + 8, h.door.y * T + 6, 'wreath').setDepth(0.8);
      for (const w of h.windows) {
        if (theme.ground === 'autumn' || theme.indoor) this.add.image(w.x * T + 4, w.y * T + 4, 'cobweb').setOrigin(0).setDepth(0.8);
        else if (theme.ground !== 'snow' && !theme.cabins) this.add.image(w.x * T + 8, w.y * T + 12, 'flowerbox').setOrigin(0.5, 0).setDepth(0.8);
      }
    }
    // A kastély oszlopai a talapzatukból magasodnak fel (a játékos elmehet mögöttük).
    if (theme.trees === 'pillar') {
      for (let y = 0; y < F.H; y++) for (let x = 0; x < F.MAIN_W; x++) {
        if (F.GRID[y][x] === 'T') this.add.image(x * T + 8, y * T + 14, 'column').setOrigin(0.5, 1).setDepth(y * T + 14);
      }
    }
    // A hajó árbocai vitorlával, kötélzettel, a fő árbocon kalózzászló; elöl az orrárboc a orrvitorlával.
    this.sails = [];
    if (theme.trees === 'mast') {
      const masts = [];
      for (let y = 0; y < F.H; y++) for (let x = 0; x < F.MAIN_W; x++) if (F.GRID[y][x] === 'T') masts.push([x, y]);
      masts.sort((a, b) => a[0] - b[0]);
      const back = this.add.graphics().setDepth(0.9), front = this.add.graphics().setDepth(9000);
      back.lineStyle(1, 0x2a1a10, 0.55); front.lineStyle(1, 0x2a1a10, 0.45);
      const railY = (x, y, dir) => { while (y > 0 && y < F.H - 1 && F.GRID[y][x] !== 'Y') y += dir; return y * T + 8; };
      masts.forEach(([x, y], i) => {
        const bx = x * T + 8, by = y * T + 12, main = i === Math.floor(masts.length / 2);
        const img = this.add.image(bx, by, main ? 'mastMain' : 'mastSails').setOrigin(0.5, 1).setDepth(by);
        if (main) {
          const flag = this.add.image(bx + 1, by - 124, 'jolly').setOrigin(0, 0.5).setDepth(by);
          this.tweens.add({ targets: flag, scaleX: 0.7, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
        for (const dx of [-40, 40]) {
          back.lineBetween(bx + dx, by - 62, bx + dx * 1.2, railY(x, y, -1));
          front.lineBetween(bx + dx, by - 62, bx + dx * 1.2, railY(x, y, 1));
        }
        back.lineBetween(bx, by - 124, bx - 30, by - 64); back.lineBetween(bx, by - 124, bx + 30, by - 64);
        this.sails.push({ img, x0: bx - 44, x1: bx + 44, y0: by - 116, by });
      });
      // orrárboc: a hajó legkeletibb pontjától előre
      let bow = 0;
      for (let x = 0; x < F.MAIN_W; x++) if (F.GRID[17][x] !== '~') bow = x;
      this.add.image(bow * T + 4, 17 * T + 14, 'bowsprit').setOrigin(0, 1).setDepth(17 * T + 14);
    }
    // Tetők (sátor, kunyhó, kabin): kívülről takarnak; aki belép, annak áttetszővé válnak.
    this.roofs = (F.ROOFS || []).map(r => {
      const w = (r.x1 - r.x0 + 1) * T + 4, h = (r.y1 - r.y0) * T + 11;
      const key = 'roof:' + r.kind + ':' + w + 'x' + h;
      if (!this.textures.exists(key)) this.textures.addCanvas(key, ART.roofTexture(r.kind, w, h));
      return { r, img: this.add.image(r.x0 * T - 2, r.y0 * T - 6, key).setOrigin(0).setDepth(9500) };
    });
    // Nagy díszek: óriáskerék (forog, a kabinjai függőlegesek maradnak), körhinta, cirkuszkocsik
    this.props = [];
    this.propLights = [];
    if ((F.PROPS || []).length) {
      const tx = ART.wheelTextures();
      for (const k of Object.keys(tx)) if (!this.textures.exists(k)) this.textures.addCanvas(k, tx[k]);
      for (const pr of F.PROPS) {
        if (pr.kind === 'wheel') {
          const cy = pr.y - 66;
          const ring = this.add.image(pr.x, cy, 'wheelRing').setDepth(pr.y - 2);
          const legs = this.add.image(pr.x, pr.y, 'wheelLegs').setOrigin(0.5, 1).setDepth(pr.y - 1);
          const gondolas = Array.from({ length: 8 }, () => this.add.image(0, 0, 'gondola').setOrigin(0.5, 0).setDepth(pr.y));
          this.props.push({ kind: 'wheel', x: pr.x, y: cy, ring, legs, gondolas });
          this.propLights.push([pr.x, cy]);
        } else if (pr.kind === 'carousel') {
          this.add.image(pr.x, pr.y, 'carouselBase').setOrigin(0.5, 1).setDepth(pr.y - 1);
          const top = this.add.image(pr.x, pr.y - 40, 'carouselTop').setScale(1, 0.6).setDepth(pr.y);
          this.props.push({ kind: 'carousel', x: pr.x, y: pr.y, top });
          this.propLights.push([pr.x, pr.y - 24]);
        } else if (pr.kind === 'caravan') {
          this.add.image(pr.x, pr.y, 'caravan' + (pr.v % 5)).setOrigin(0.5, 1).setDepth(pr.y);
        }
      }
    }
    // Vásár: égősorok a lámpaoszlopok között
    this.festoon = [];
    if (theme.fair) {
      const g = this.add.graphics().setDepth(9000);
      g.lineStyle(1, 0x2b2a2e, 0.7);
      const cols = [0xff5a4a, 0xffd84a, 0x4aa8ff, 0x5ae07a, 0xff7ae0];
      for (const [ax, ay] of F.LAMPS) {
        let best = null;
        for (const [bx, by] of F.LAMPS) if (bx > ax && bx - ax <= 9 * T && Math.abs(by - ay) < 2 * T && (!best || bx < best[0])) best = [bx, by];
        if (!best) continue;
        const [bx, by] = best, n = Math.max(3, Math.round((bx - ax) / 10));
        let px = ax, py = ay - 2;
        for (let i = 1; i <= n; i++) {
          const k = i / n, x = ax + (bx - ax) * k, y = ay - 2 + (by - ay) * k + Math.sin(k * Math.PI) * 7;
          g.lineBetween(px, py, x, y); px = x; py = y;
          if (i < n) this.festoon.push({ img: this.add.image(x, y + 1, 'dot').setTint(cols[i % cols.length]).setDepth(9001), i });
        }
      }
    }
    // A kandallók lángja: animált sprite, fölötte meleg fény; kialudt tűznél parázs.
    const fl = ART.flameSheet();
    const ftex = this.textures.addCanvas('flame', fl.canvas);
    for (let i = 0; i < fl.frames; i++) { ftex.add(i, 0, i * fl.fw, 0, fl.fw, fl.fh); ftex.add('e' + i, 0, i * fl.fw, fl.fh, fl.fw, fl.fh); }
    if (!this.anims.exists('flame')) {
      this.anims.create({ key: 'flame', frames: Array.from({ length: fl.frames }, (_, i) => ({ key: 'flame', frame: i })), frameRate: 10, repeat: -1 });
      this.anims.create({ key: 'embers', frames: Array.from({ length: fl.frames }, (_, i) => ({ key: 'flame', frame: 'e' + i })), frameRate: 3, repeat: -1 });
    }
    this.hearths = [];
    for (const h of F.HOMES) {
      for (let y = h.room.y0; y <= h.room.y1; y++) for (let x = h.room.x0; x <= h.room.x1; x++) {
        if (F.tileAt(x, y) !== 'f') continue;
        const fx = x * T + 8, fy = y * T + 15;
        const spr = this.add.sprite(fx, fy, 'flame', 0).setOrigin(0.5, 1).setDepth(y * T + T);
        spr.play({ key: 'flame', startFrame: Math.floor(Math.random() * fl.frames) });
        spr.anims.timeScale = 0.85 + Math.random() * 0.3;
        const glow = this.add.image(fx, fy + 6, 'glow').setBlendMode('ADD').setDepth(50001).setVisible(false);
        this.hearths.push({ home: h.id, x: fx, y: fy, spr, glow, burning: null, nextSpark: 0, nextCrackle: 0 });
      }
    }
    this.pumpkinGlow = F.GLOWS.map(([x, y]) => this.add.image(x, y, 'glow').setScale(0.9).setDepth(50001).setBlendMode('ADD').setVisible(false));
    FX = window.FALU_FX(this);

    this.dark = this.add.renderTexture(0, 0, F.W * T, F.H * T).setOrigin(0).setDepth(50000);
    this.roomCut = this.make.image({ key: 'px', add: false }).setOrigin(0);

    this.winGlass = [];
    for (const h of F.HOMES) {
      for (const w of h.windows) {
        const glass = this.add.rectangle(w.x * T + 5, w.y * T + 5, 6, 5, 0xf2c76a).setOrigin(0).setDepth(0.5).setVisible(false);
        const glow = this.add.image(w.x * T + 8, w.y * T + 8, 'glow').setDepth(50001).setBlendMode('ADD').setVisible(false);
        this.winGlass.push({ home: h.id, glass, glow, x: w.x * T + 8, y: w.y * T + 8 });
      }
    }
    this.lampGlow = F.LAMPS.map(([x, y]) => this.add.image(x, y, 'glow').setScale(1.6).setDepth(50001).setBlendMode('ADD').setVisible(false));
    // Holdfény a kastély gótikus ablakain át: ferde, kékes fénysávok a padlón (ahol előtte szabad a padló).
    this.moonBeams = [];
    this.moonCut = this.make.image({ key: 'moonbeam', add: false }).setOrigin(0);
    if (theme.indoor) {
      if (!this.textures.exists('moonbeam')) this.textures.addCanvas('moonbeam', ART.moonbeamTexture());
      const open = (x, y) => !F.solidTile(x, y);
      for (let y = 1; y < F.H - 1; y++) for (let x = 0; x < F.MAIN_W; x++) {
        if (F.GRID[y][x] !== 'V' || F.tileAt(x, y + 1) === 'V' || ART.wallDecor(x, y) !== 'window') continue;
        if (!open(x, y + 1) || !open(x + 1, y + 2)) continue;
        const bx = x * T + 2, by = y * T + 12;
        this.moonBeams.push({ x: bx, y: by, cloud: 1, img: this.add.image(bx, by, 'moonbeam').setOrigin(0).setDepth(50001).setBlendMode('ADD').setTint(0x7a9ad8).setVisible(false) });
      }
    }

    // Ajtók: deszkák és betört lyuk
    this.doorFx = F.HOMES.map(h => {
      const x = h.door.x * T, y = h.door.y * T;
      return {
        hole: this.add.image(x + 4, y + 3, 'hole').setOrigin(0).setDepth(0.6).setVisible(false),
        planks: [0, 1, 2].map(i => this.add.image(x + 2, y + 5 + i * 3.5, 'plank').setOrigin(0).setAngle(i === 1 ? -8 : 6).setDepth(0.7).setVisible(false))
      };
    });
    // Belül is látszik a barikád a lábtörlő fölött
    this.inPlanks = F.HOMES.map(h => [0, 1, 2].map(i => this.add.image(h.mat.x * T + 2, (h.mat.y + 1) * T - 2 + i * 0, 'plank')
      .setOrigin(0).setAngle(i === 1 ? -10 : i === 2 ? 10 : 0).setDepth(0.7).setVisible(false)));

    // Éjjeli feladatok jelei
    this.taskMarks = F.TASKS.map(tk => this.add.text(tk.x, tk.y - 10, '✦', {
      fontFamily: 'sans-serif', fontSize: '8px', color: '#f3d58e', stroke: '#0a0912', strokeThickness: 2
    }).setOrigin(0.5).setResolution(4).setDepth(50002).setVisible(false));
    this.tweens.add({ targets: this.taskMarks, alpha: 0.35, duration: 900, yoyo: true, repeat: -1 });

    this.printLayer = [];
    this.corpseLayer = [];
    this.trapLayer = [];
    this.eyeMarks = F.HOMES.map(h => this.add.image(h.door.x * T + 8, (h.door.y - 2) * T, ICONS.texture(this, 'eye'))
      .setOrigin(0.5).setScale(0.8).setDepth(50003).setVisible(false));
    this.loveMark = this.add.text(0, 0, '♥', { fontFamily: 'sans-serif', fontSize: '9px', color: '#ff7ab8', stroke: '#0a0912', strokeThickness: 2 })
      .setOrigin(0.5).setResolution(4).setDepth(100003).setVisible(false);
    this.alertMark = this.add.text(0, 0, '', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', fontStyle: 'bold', color: '#9fd18a', stroke: '#0a0912', strokeThickness: 2 })
      .setOrigin(0.5, 1).setResolution(4).setDepth(100003).setVisible(false);

    const cam = this.cameras.main;
    cam.setZoom(zoomFor(this.scale.width, this.scale.height));
    this.scale.on('resize', size => { cam.setZoom(zoomFor(size.width, size.height)); camKey = ''; });

    for (const [id, e] of ents) ensureSprite(e, id);
    placeHomeMarker();
    drawPrints(); drawCorpses(); drawTraps();
    this.coinSprites = new Map(); drawCoins(); drawGun();
    // Falak árnyéka: amit a házak, a templom, a sziklák eltakarnak előled
    this.shadowRT = this.add.renderTexture(0, 0, F.MAIN_W * T, F.H * T).setOrigin(0).setDepth(49999.5);
    this.shadowG = this.make.graphics({ add: false });
    this.shadowE = this.make.graphics({ add: false });
    this.shadowKey = '';
    // Célzóvonal (csak a sajátunk) és a farkas támadókörei
    this.aimGfx = this.add.graphics().setDepth(DARK_DEPTH_UI);
    this.reachGfx = this.add.graphics().setDepth(0.4);
    this.input.mouse.disableContextMenu();
    this.input.on('pointerdown', p => {
      if (ARENA.pointerDown(p, p.positionToCamera(this.cameras.main)) || RING.pointerDown(p, p.positionToCamera(this.cameras.main))) return;
      if (p.button !== 0) return;
      const w = p.positionToCamera(this.cameras.main);
      if (armedMe() && p.wasTouch) { me.touchAim = p; return; }   // érintésnél: húzd a célra, engedd el
      if (armedMe()) tryFire(w.x, w.y);
      else if (wolfMe()) tryClaw(w.x, w.y);
    });
    this.input.on('wheel', (p, objs, dx, dy) => { ARENA.onWheel(dy); });
    this.input.on('pointerup', p => {
      if (ARENA.pointerUp(p, p.positionToCamera(this.cameras.main)) || RING.pointerUp(p, p.positionToCamera(this.cameras.main))) return;
      if (me.touchAim !== p) return;
      me.touchAim = null;
      const w = p.positionToCamera(this.cameras.main);
      if (armedMe()) tryFire(w.x, w.y);
    });
  }

  /** A vérfarkas lapja a bundájával (a boltban vehető); az alap szürke a 'wolf'. */
  function wolfTexture(fur) {
    if (S.settings && S.settings.variant === 'xmas') return 'santa';   // Csendes éj: a Gonosz Télapó
    if (!fur) return 'wolf';
    const key = 'wolf' + fur;
    if (!scene.textures.exists(key)) addSheet(key, ART.wolfSheet(fur));
    return key;
  }

  function addSheet(key, canvas) {
    const tex = scene.textures.addCanvas(key, canvas);
    for (let dir = 0; dir < 4; dir++) {
      for (let f = 0; f < 3; f++) tex.add(dir * 3 + f, 0, f * ART.CH_W, dir * ART.CH_H, ART.CH_W, ART.CH_H);
    }
    ART.addWalkFrames(tex, canvas);   // emote-karállások (12+) és a járás köztes kockái (40+)
  }

  const lookKey = look => look ? [look.skin, look.hair, look.style, look.tunic, look.hat, look.extra, look.shirt | 0, look.pants | 0, look.shoes | 0, look.arm || ''].join('-') : 'x';

  function textureFor(look) {
    const key = 'ch_' + lookKey(look);
    if (!scene.textures.exists(key)) addSheet(key, ART.characterSheet(look || F.randomLook(1)));
    return key;
  }

  function placeHomeMarker() {
    if (!scene) return;
    const home = S.role ? S.role.home : -1;
    if (scene.homeMarker && scene.homeMarker.homeId === home) return;
    if (scene.homeMarker) { scene.homeMarker.destroy(); scene.homeMarker = null; }
    if (home == null || home < 0) return;
    const h = F.HOMES[home];
    scene.homeMarker = scene.add.text(h.door.x * T + T / 2, h.door.y * T - 1, '▼ otthon', {
      fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', fontStyle: 'bold',
      color: '#f3d58e', stroke: '#0a0912', strokeThickness: 2
    }).setOrigin(0.5, 1).setResolution(4).setDepth(100002);
    scene.homeMarker.homeId = home;
    scene.tweens.add({ targets: scene.homeMarker, y: '-=2', duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /* --------------------------------------------- Vadászat: arany, puska */

  function drawCoins() {
    if (!scene) return;
    scene.coinSprites = scene.coinSprites || new Map();
    const want = new Map(((S.coins && S.coins.list) || []).map(([id, x, y, look]) => [id, [x, y, look]]));
    for (const [id, spr] of scene.coinSprites) if (!want.has(id)) { spr.destroy(); scene.coinSprites.delete(id); }
    for (const [id, [x, y, look]] of want) {
      if (scene.coinSprites.has(id)) continue;
      if (S.coins.gifts) {   // Csendes éj: csomag a padlón, ami néha megbillen
        const spr = scene.add.image(x, y + 2, 'gift' + (look | 0)).setOrigin(0.5, 1).setDepth(y);
        scene.tweens.add({ targets: spr, angle: { from: -4, to: 4 }, duration: 260, yoyo: true, repeat: -1, repeatDelay: 2600 + (id % 7) * 300, delay: (id % 5) * 500 });
        scene.coinSprites.set(id, spr);
        continue;
      }
      const spr = scene.add.image(x, y, 'coin').setDepth(y - 1);
      scene.tweens.add({ targets: spr, y: y - 2, scaleX: 0.55, duration: 600 + (id % 5) * 60, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      scene.coinSprites.set(id, spr);
    }
  }

  function drawGun() {
    if (!scene) return;
    if (scene.gunSprite) { scene.gunSprite.destroy(); scene.gunGlow.destroy(); scene.gunSprite = null; }
    const d = S.gun && S.gun.drop;
    if (!d) return;
    scene.gunSprite = scene.add.image(d.x, d.y + 2, 'rifle').setDepth(d.y).setAngle(-12);
    scene.gunSprite.area = d.area;
    scene.gunGlow = scene.add.image(d.x, d.y, 'glow').setBlendMode('ADD').setDepth(50001).setScale(0.8).setTint(0xffe9a0);
    scene.tweens.add({ targets: scene.gunGlow, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });
  }

  /* ------------------------------------------------------------ Bújócska */

  /**
   * A pályán álló tárgyak: csalitárgyak és (a keresőknek) az álcázott bújók — a szerver egy listában,
   * névtelenül küldi őket, így itt sem lehet tudni, melyik a játékos. Falon át és más helyiségbe nem látszanak.
   */
  function drawProps(sc, vp, k) {
    const list = S.props || [];
    const keep = new Set();
    for (const [id, x, y, kind, area] of list) {
      keep.add(id);
      let o = sc.propSprites.get(id);
      if (!o) {
        o = { spr: sc.add.sprite(x, y, 'hp-' + kind, 0).setOrigin(0.5, 19 / 20), x, y, tx: x, ty: y, area };
        sc.propSprites.set(id, o);
      }
      o.tx = x; o.ty = y; o.area = area;
      if (o.spr.texture.key !== 'hp-' + kind) o.spr.setTexture('hp-' + kind, 0);
    }
    for (const [id, o] of sc.propSprites) if (!keep.has(id)) { o.spr.destroy(); sc.propSprites.delete(id); }
    const t = performance.now();
    for (const o of sc.propSprites.values()) {
      const moving = Math.hypot(o.tx - o.x, o.ty - o.y) > 0.4;
      if (Math.hypot(o.tx - o.x, o.ty - o.y) > 64) { o.x = o.tx; o.y = o.ty; } else { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; }
      const seen = o.area === vp.area && !hiddenBehind(o, null, vp);
      o.spr.setVisible(seen).setPosition(o.x, o.y).setDepth(o.y).setAngle(moving ? Math.sin(t / 90) * 4 : 0);
    }
  }

  /** A kereső az elbújás alatt csukott szemmel számol: sötét képernyő, visszaszámlálás. */
  function renderBlind() {
    const c = S.clock;
    const on = S.phase === 'play' && S.alive && !!c && c.phase === 'hide' && myRole() === 'seeker';
    const box = $('blindBox');
    if (box.hidden !== !on) box.hidden = !on;
    if (!on) return;
    const sec = Math.max(0, Math.ceil((c.end - serverNow()) / 1000));
    if (box.dataset.sec !== String(sec)) { box.dataset.sec = sec; $('blindSec').textContent = sec; }
  }

  const PROP_NAMES = { barrel: 'hordó', crate: 'láda', sack: 'zsák', hay: 'szénakazal', bush: 'bokor', pumpkin: 'tök' };
  const propIcons = {};
  const propIcon = kind => propIcons[kind] || (propIcons[kind] = ART.hideProps()[kind].toDataURL());

  /** Bújócska HUD: hány bújó van még; a bújónak, mivé változott (vagy hogy mit tegyen), és a lámpás (F). */
  function renderHideHud() {
    const box = $('huntHud'), bar = $('huntInv');
    const on = S.phase === 'play' && !!S.hide;
    box.hidden = !on;
    if (!on) { bar.hidden = true; return; }
    box.innerHTML = '🙈 <b>' + S.hide.left + '</b> / ' + S.hide.total + ' <span class="hh-total">bújó van még</span>';
    const touch = document.body.classList.contains('touch');
    const hider = myRole() === 'hider' && S.alive;
    const lampOn = S.huntLamp !== false;
    let html = '';
    if (hider) {
      const kind = S.disguise && S.disguise.kind;
      html += kind
        ? '<span class="inv-slot hh-slot on"><img class="ic prop-ic" src="' + propIcon(kind) + '" alt=""></span>' +
          '<div class="hh-gun"><b>Álcában: ' + PROP_NAMES[kind] + '</b> — ne mozdulj!<br>' + (touch ? 'R' : '[R]') + ': álca le</div>'
        : '<div class="hh-gun"><b>Bújj el!</b> Állj egy tárgy mellé (hordó, láda, bokor…),<br>és ' + (touch ? 'R' : '[R]') + ': lemásolod — olyan leszel, mint ő.</div>';
    }
    if (S.alive && !(S.disguise && S.disguise.kind)) {
      html += '<button class="inv-slot hh-slot' + (lampOn ? ' on lamp' : ' empty') + '" id="lampSlot" title="Lámpás — F: be / ki"><span class="ic">🏮</span><span class="key">F</span></button>';
    }
    bar.hidden = !html;
    bar.innerHTML = html.replace(/class="hh-gun"/g, 'class="hh-cap"');
    const ls = $('lampSlot');
    if (ls) ls.onclick = e => { e.preventDefault(); ls.blur(); sendMsg({ t: 'key', k: 'F' }); };
    // Telefonon: bújócskában nincs Q (evés, puska), se evés-ivás
    const qb = document.querySelector('#touch [data-k="Q"]');
    if (qb) qb.hidden = true;
    for (const k of ['T', 'G']) { const b = document.querySelector('#touch [data-k="' + k + '"]'); if (b) b.hidden = true; }
  }

  const escHtml = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Bombás fogócska HUD: hányan maradtak, és ha nálad a bomba, figyelmeztetés. */
  function renderBombHud() {
    const box = $('huntHud'), bar = $('huntInv');
    const on = S.phase === 'play' && !!S.bomb;
    box.hidden = !on; bar.hidden = true;
    if (!on) return;
    const mine = S.bomb.holder === S.myId && S.alive;
    const who = S.bomb.holder && ents.get(S.bomb.holder);
    box.innerHTML = '💥 <b>' + S.bomb.alive + '</b> / ' + S.bomb.total + ' <span class="hh-total">játékos maradt</span>' +
      (mine ? '<div class="hh-gun"><b>Nálad a bomba!</b> ' + (S.bomb.urgent ? 'Már késő eldobni — érints meg valakit!' : 'Érints meg valakit, vagy [E]: eldobod a körön belül állóra.') + '</div>'
            : S.bomb.rolling ? '<div class="hh-gun"><b>A bomba gurul</b> — a legközelebbi felé!</div>'
            : S.bomb.pause ? '<div class="hh-gun">Mindjárt jön az új bomba…</div>'
            : who ? '<div class="hh-gun">A bomba: <b>' + escHtml(who.name || '?') + '</b></div>' : '');
    box.classList.toggle('danger', mine);
    const qb = document.querySelector('#touch [data-k="Q"]');
    if (qb) qb.hidden = true;
    for (const k of ['T', 'G']) { const b = document.querySelector('#touch [data-k="' + k + '"]'); if (b) b.hidden = true; }
  }

  function renderHuntHud() {
    if (S.bomb) return renderBombHud();
    if (S.hide) return renderHideHud();
    const box = $('huntHud');
    const on = S.phase === 'play' && !!S.coins;
    box.hidden = !on;
    if (!on) { $('huntInv').hidden = true; return; }
    const g = S.gun || {};
    const touch = document.body.classList.contains('touch');
    const dark = nightLevel(serverNow()) > 0.3;
    const lampOn = S.huntLamp !== false;
    const self = ents.get(S.myId);
    let gun = '';
    if (S.alive && !(self && (self.flags & 1))) {
      gun += '<button class="inv-slot hh-slot' + (lampOn ? ' on lamp' : ' empty') + '" id="lampSlot" title="Lámpás — F: be / ki">' +
        '<span class="ic">🏮</span><span class="key">F</span></button>';
    }
    if (g.mine) {
      // Újratöltés: a sáv a hátralévő időből indul, és magától telik meg.
      let left = Math.max(0, (g.readyAt || 0) - serverNow());
      if (left < 120) left = 0;
      const total = g.reloadMs || 2500;
      clearTimeout(renderHuntHud.timer);
      if (left > 0) renderHuntHud.timer = setTimeout(renderHuntHud, left + 40);   // töltés végén frissül
      const meter = left > 0 ? '<i class="meter reload"><b style="width:' + Math.round(100 * (1 - left / total)) + '%;animation-duration:' + left + 'ms"></b></i>' : '';
      const tip = !g.drawn ? (touch ? 'Koppints a puskára: elővenni' : '[Q]: elővenni') : left > 0 ? 'Újratöltés…' : (touch ? 'Koppints oda, ahova lősz' : 'Célozz az egérrel, kattints');
      gun = '<button class="inv-slot hh-slot' + (g.drawn ? ' on' : '') + (left > 0 ? ' empty' : '') + '" id="gunSlot" title="Puska — Q: elővenni / eltenni">' +
        '<img class="ic rifle-ic" src="' + rifleIcon() + '" alt="🔫"><span class="key">Q</span>' + meter + '</button>' + gun +
        '<div class="hh-gun">' + (g.drawn ? '<b>A kezedben</b>' : '<b>A tarisznyádban</b> — senki sem látja') + '<br>' + tip + '</div>';
    } else if (gun && dark) {
      gun += '<div class="hh-gun">' + (lampOn ? '<b>Ég a lámpásod</b> — messzebbre látsz, de messziről látnak' : '<b>Sötétben jársz</b> — alig látsz, de téged sem látnak') + '</div>';
    }
    // Felszerelés a kör érméiből: íj (Q), kés (E a farkas mellett), talizmán — és a Vásár gomb (V).
    if (S.alive && S.gear && !(self && (self.flags & 1))) {
      const G = S.gear.gear || {};
      if (!g.mine && G.arrow > 0) {
        let left = Math.max(0, (S.gear.readyAt || 0) - serverNow());
        if (left < 120) left = 0;
        clearTimeout(renderHuntHud.btimer);
        if (left > 0) renderHuntHud.btimer = setTimeout(renderHuntHud, left + 40);
        const snow = S.coins && S.coins.gifts, wn = snow ? 'Hógolyó' : 'Íj';
        gun = '<button class="inv-slot hh-slot' + (S.gear.bow ? ' on' : '') + (left > 0 ? ' empty' : '') + '" id="bowSlot" title="' + wn + ' — Q: elővenni / eltenni">' +
          '<span class="ic">' + (snow ? '❄️' : '🏹') + '</span><span class="key">Q</span><span class="cnt">' + G.arrow + '</span></button>' + gun +
          '<div class="hh-gun">' + (S.gear.bow ? '<b>' + wn + ' a kezedben</b> — ' + (touch ? 'húzd a célra, engedd el' : 'célozz, kattints') : '<b>' + wn + '</b> — [Q]: elővenni') + '</div>';
      }
      const xm = S.coins && S.coins.gifts;
      if (G.knife > 0) gun += xm ? '<span class="inv-slot hh-slot on" title="Jégcsap — E, ha a Gonosz Télapó melletted van"><span class="ic">🧊</span><span class="key">E</span></span>'
        : '<span class="inv-slot hh-slot on" title="Kis kés — E, ha a farkas melletted van"><span class="ic">🔪</span><span class="key">E</span></span>';
      if (G.talisman > 0) gun += xm ? '<span class="inv-slot hh-slot on lucky" title="Őrangyal — 40% eséllyel visszaveri a Télapót"><span class="ic">👼</span></span>'
        : '<span class="inv-slot hh-slot on lucky" title="Szerencsetalizmán — 40% eséllyel visszaveri a farkast"><span class="ic">🍀</span></span>';
      if (!xm) gun += '<button class="inv-slot hh-slot shop" id="gearShopBtn" title="Vásár a kör érméiből (V)"><span class="ic">🛒</span><span class="key">V</span></button>';
    }
    box.innerHTML = S.coins.gifts ? '🎁 ' + S.coins.opened + ' / ' + S.coins.goal + ' <span class="hh-total">ajándék kibontva</span>'
      : '🪙 ' + S.coins.mine + ' <span class="hh-total">· összesen ' + S.coins.total + '</span>';
    const bar = $('huntInv');
    bar.hidden = !gun;
    bar.innerHTML = gun.replace(/class="hh-gun"/g, 'class="hh-cap"');
    const ls = $('lampSlot');
    if (ls) ls.onclick = e => { e.preventDefault(); ls.blur(); sendMsg({ t: 'key', k: 'F' }); };
    const slot = $('gunSlot');
    if (slot) slot.onclick = e => { e.preventDefault(); slot.blur(); sendMsg({ t: 'key', k: 'Q' }); };
    const bs = $('bowSlot');
    if (bs) bs.onclick = e => { e.preventDefault(); bs.blur(); sendMsg({ t: 'key', k: 'Q' }); };
    const gs = $('gearShopBtn');
    if (gs) gs.onclick = e => { e.preventDefault(); gs.blur(); toggleGearShop(); };
    // Telefonon a vadászatban az evés gomb helyett a puska van
    const qb = document.querySelector('#touch [data-k="Q"]');
    if (qb) qb.textContent = '🔫';
    for (const k of ['T', 'G']) { const b = document.querySelector('#touch [data-k="' + k + '"]'); if (b) b.hidden = true; }
  }
  /** Vásár a vadászaton: a kör érméiből talizmán, kés, íj. */
  function toggleGearShop(force) {
    const box = $('gearShop');
    box.hidden = force != null ? !force : !box.hidden;
    renderGearShop();
  }
  function renderGearShop() {
    const box = $('gearShop');
    if (!box || box.hidden) return;
    if (!(S.gear && S.coins && S.phase === 'play' && S.alive)) { box.hidden = true; return; }
    const have = S.gear.gear || {}, coins = S.coins.mine;
    box.innerHTML = '<header><b>Vásár</b> — a kör érméiből <span class="gs-coins">🪙 ' + coins + '</span></header>';
    window.FALU_SHOP.GEAR.forEach((G, i) => {
      const full = (have[G.key] | 0) + G.qty > G.cap, poor = coins < G.price;
      const b = document.createElement('button');
      b.className = 'gs-item' + (full || poor ? ' off' : '');
      b.innerHTML = ICONS.html(G.icon) + '<span><b>' + G.name + '</b><small>' + G.desc + '</small></span><em>' + (full ? 'nálad van' : '🪙 ' + G.price) + '</em><kbd>' + (i + 1) + '</kbd>';
      b.onclick = () => { if (!full && !poor) { sendMsg({ t: 'gearBuy', i }); SND.play('coin'); } else SND.play('warn'); };
      box.appendChild(b);
    });
    const p = document.createElement('p');
    p.textContent = 'Amit itt elköltesz, azt a kör végén nem kapod meg aranyként.';
    box.appendChild(p);
  }

  let rifleSrc = null;
  /** A puska pixeles képe az eszköztárba (a 🔫 emoji sok helyen vízipisztoly). */
  function rifleIcon() {
    if (rifleSrc) return rifleSrc;
    const src = ART.propTextures().rifle, c = document.createElement('canvas');
    c.width = 36; c.height = 36;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.translate(18, 18); g.rotate(-0.6); g.drawImage(src, -18, -6, 36, 12);
    return (rifleSrc = c.toDataURL());
  }

  function ensureSprite(e, id) {
    if (!scene) return;
    if (!e.sprite) {
      e.sprite = scene.add.sprite(e.x, e.y, 'wolf', 0).setOrigin(0.5, 19 / 20).setVisible(false);
      e.label = scene.add.text(e.x, e.y, '', {
        fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', fontStyle: 'bold',
        color: '#ffffff', stroke: '#0a0912', strokeThickness: 2
      }).setOrigin(0.5, 1).setResolution(4).setDepth(100000).setVisible(false);
      e.mark = scene.add.text(e.x, e.y, '▼', { fontFamily: 'sans-serif', fontSize: '7px', color: '#ff4a3a', stroke: '#0a0912', strokeThickness: 2 })
        .setOrigin(0.5, 1).setResolution(4).setDepth(100001).setVisible(false);
    }
    e.humanKey = e.anon ? null : textureFor(e.look);
    e.label.setText(e.name || '');
    e.label.setColor(id === S.myId ? '#f3d58e' : '#ffffff');
  }

  function destroyEnt(e) {
    if (FX) FX.forget(e);
    for (const k of ['sprite', 'label', 'bubble', 'mark', 'zzz', 'gunSpr', 'lampSpr', 'lampGlow', 'bloodSpr', 'petSpr', 'labelIc', 'petLabel', 'bombSpr']) if (e[k]) e[k].destroy();
    ARENA.forget(e);
    for (const [id, x] of ents) if (x === e) RING.forget(id);
  }

  function showBubble(e, text) {
    if (!scene || !e.sprite) return;
    if (e.bubble) e.bubble.destroy();
    const b = scene.add.text(e.x, e.y, text, {
      fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', color: '#1a1630',
      backgroundColor: '#f6efdc', padding: { x: 3, y: 2 }, wordWrap: { width: 96 }, align: 'center'
    }).setOrigin(0.5, 1).setResolution(4).setDepth(100001);
    e.bubble = b;
    scene.time.delayedCall(3500 + text.length * 60, () => { if (e.bubble === b) { b.destroy(); e.bubble = null; } });
  }

  function drawPrints() {
    if (!scene) return;
    for (const o of scene.printLayer) o.destroy();
    scene.printLayer = S.prints.map(([x, y, dir, kind]) => scene.add.image(x + (kind ? (dir % 3 ? 0 : 2) : 0), y, kind ? 'boot' : 'paw')
      .setAngle([180, 90, -90, 0][dir] || 0).setDepth(0.2));
  }

  function drawCorpses() {
    if (!scene) return;
    for (const o of scene.corpseLayer) o.destroy();
    scene.corpseLayer = [];
    // Hol fekszik (a lábánál): ebből dől el, takarja-e fal (a név és a kisállat is vele együtt tűnik el).
    scene.corpseAt = new Map();
    for (const c of S.corpses) {
      const p = S.roster.find(x => x.id === c.id);
      scene.corpseAt.set(c.id, c.hanged ? { x: F.GALLOWS_TILE[0] * T + 12, y: (F.GALLOWS_TILE[1] + 1) * T + 6 } : { x: c.x, y: c.y });
      if (c.hanged) {
        // A kötél a 24 széles akasztófa-kép 16. oszlopában lóg.
        const rx = F.GALLOWS_TILE[0] * T + 8 - 12 + 16, top = (F.GALLOWS_TILE[1] + 1) * T - 40 + 13;
        const body = scene.add.image(rx, top, textureFor(p && p.look), 0).setOrigin(0.5, 0.2).setTint(0xc0b4b4)
          .setDepth((F.GALLOWS_TILE[1] + 1) * T - 1);
        body.area = 0; body.pid = c.id;
        scene.tweens.add({ targets: body, angle: { from: -5, to: 5 }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        scene.corpseLayer.push(body);
        mourner(p, rx + 12, (F.GALLOWS_TILE[1] + 1) * T + 6, 0, c.id);
        continue;
      }
      // Amit ránézésre látni: vér (farkas), dér (fagy), sápadtság (éhség).
      const tint = { blood: 0xb0a0a0, frost: 0xbfdcff, pale: 0xd8d0c0, plain: 0xa8a0a8 }[c.look] || 0xb0a0a0;
      const img = scene.add.image(c.x, c.y - 4, textureFor(p && p.look), 0).setAngle(90).setTint(tint).setDepth(c.y - 8);
      img.area = c.area; img.pid = c.id;
      scene.corpseLayer.push(img);
      if (c.look === 'blood') {
        const pool = scene.add.ellipse(c.x + 2, c.y - 1, 14, 5, 0x6a0d0d, 0.6).setDepth(0.25);
        pool.area = c.area; pool.pid = c.id;
        scene.corpseLayer.push(pool);
      } else if (c.look === 'frost') {
        const frost = scene.add.ellipse(c.x, c.y - 2, 18, 7, 0xe8f4ff, 0.35).setDepth(0.25);
        frost.area = c.area; frost.pid = c.id;
        scene.corpseLayer.push(frost);
      }
      mourner(p, c.x + 13, c.y + 3, c.area, c.id);
      const CAUSE = { wolf: 'wolf', poison: 'potion', starve: 'meat', cold: 'snow', grief: 'heartbreak', hunter: 'gun', vote: 'rope', shame: 'skull', knife: 'knife', arrow: 'bow' };
      const ic = c.cause && CAUSE[c.cause];
      const label = scene.add.text(c.x + (ic ? 4 : 0), c.y - 12, p ? p.name : '', {
        fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', color: '#d9c9c9', stroke: '#0a0912', strokeThickness: 2
      }).setOrigin(0.5, 1).setResolution(4).setDepth(100000);
      label.area = c.area; label.pid = c.id; label.isName = true;
      scene.corpseLayer.push(label);
      if (ic) {
        const im = scene.add.image(label.x - label.displayWidth / 2 - 1, c.y - 12.5, ICONS.texture(scene, ic)).setOrigin(1, 1).setScale(0.6).setDepth(100000);
        im.area = c.area; im.pid = c.id; im.isName = true;
        scene.corpseLayer.push(im);
      }
    }
  }

  /**
   * A halott kisállata a holtteste mellett marad, és gyászol (néha egy összetört szívecske száll fel).
   * Csak akkor, amikor a holttest már mindenkinek látszik — éjjel a falu-módban ez hajnal.
   */
  function mourner(p, x, y, area, pid) {
    const L = p && p.look, kind = L && L.pet;
    if (!kind) return;
    const fly = ART.PET_FLY.includes(kind);
    const pet = scene.add.sprite(x, y - (fly ? 10 : 0), petTexture(kind, L.pv, L.pacc), 2).setOrigin(0.5, 1).setDepth(y);
    pet.area = area; pet.pid = pid;
    scene.corpseLayer.push(pet);
    // lassan pihegve ül (vagy lebeg), fejét lehajtva
    scene.tweens.add({ targets: pet, scaleY: 0.94, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (fly) scene.tweens.add({ targets: pet, y: pet.y - 2, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const key = ICONS.texture(scene, 'heartbreak');
    if (key) {
      const tear = scene.add.image(x, y - 12, key).setScale(0.5).setDepth(100000).setAlpha(0);
      tear.area = area; tear.pid = pid;
      scene.corpseLayer.push(tear);
      scene.tweens.add({ targets: tear, y: y - 20, alpha: { from: 0.9, to: 0 }, duration: 1600, delay: 1200, repeat: -1, repeatDelay: 3500 });
    }
  }

  function drawTraps() {
    if (!scene) return;
    for (const o of scene.trapLayer) o.destroy();
    scene.trapLayer = S.traps.map(tr => scene.add.image(tr.x, tr.y, 'trap').setDepth(0.3));
  }

  /* -------------------------------------------------------------- napszak */

  function nightLevel(t) {
    const c = S.clock;
    if (!c || !S.alive || S.phase !== 'play') return 0;
    if (c.phase === 'night') return Math.min(1, (c.end - t) / DAWN_MS);
    // Vadászat: a kör 20%-ánál kezd sötétedni, a 40%-ára teljes az éj (a szerver 30%-tól számít éjszakának).
    if (c.phase === 'hunt' || c.phase === 'seek') return Math.max(0, Math.min(1, ((t - c.start) / Math.max(1, c.end - c.start) - 0.2) / 0.2));
    // Túlélőverseny: a vége felé sötétedik (a szerver a 65%-tól számít éjszakának)
    if (c.phase === 'survive') return Math.max(0, Math.min(1, ((t - c.start) / Math.max(1, c.end - c.start) - 0.55) / 0.2));
    if (c.next === 'night') return Math.max(0, 1 - (c.end - t) / DUSK_MS);
    return 0;
  }

  /** Mit szóljon a zene: térkép, napszak és feszültség (az éj vége felé, teliholdkor, haldokolva nő). */
  function musicState(t) {
    const out = { map: F.MAP.key, mode: 'off', tension: 0, event: S.event && S.event.key };
    if (S.phase === 'lobby') out.mode = 'lobby';
    else if (S.phase === 'play' && S.clock) {
      const c = S.clock;
      if (c.phase === 'hunt' || c.phase === 'seek' || c.phase === 'hide') {
        const prog = c.end > c.start ? Math.max(0, Math.min(1, (t - c.start) / (c.end - c.start))) : 0.5;
        out.mode = 'night';
        out.tension = Math.min(1, 0.35 + prog * 0.5 + (S.dying ? 0.4 : 0));
      } else if (c.phase === 'night') {
        const prog = c.end > c.start ? Math.max(0, Math.min(1, (t - c.start) / (c.end - c.start))) : 0.5;
        out.mode = 'night';
        out.tension = Math.min(1, 0.3 + prog * 0.45 + (out.event === 'moon' ? 0.15 : 0) + (out.event === 'storm' ? 0.1 : 0) + (S.dying ? 0.4 : 0));
      } else out.mode = ['vote', 'trial', 'judge'].includes(c.phase) ? 'vote' : 'day';
    }
    return out;
  }

  const myRole = () => (S.role ? S.role.role : null);

  /** A saját fénykör mérete: farkas, éjjeli bagoly, leselkedő kislány messzebbre lát. */
  function myLight() {
    const e = ents.get(S.myId);
    if (e && (e.flags & 1)) return S.event && (S.event.key === 'storm' || S.event.key === 'fog') ? 'light-me' : 'light-big';
    if (S.peek) return myRole() === 'littlegirl' ? 'light-big' : 'light-me';
    // Lámpás nélkül csak egy kis kört látsz magad körül.
    const lantern = S.coins ? S.huntLamp !== false : !S.needs.on || (S.needs.lantern && S.needs.o > 0);
    const fog = (F.MAP.fogMul && F.MAP.fogMul < 1) || (S.event && (S.event.key === 'storm' || S.event.key === 'fog'));
    if (myRole() === 'insomniac') return lantern ? (fog ? 'light-me' : 'light-big') : 'light-me';
    if (S.event && S.event.key === 'storm') return 'light-small';   // viharban a lámpás sem segít
    return lantern ? (fog ? 'light-me' : 'light-lantern-me') : 'light-small';
  }

  function listener() { return viewPoint(); }

  /** Melyik lépéshang illik ide: a talaj és a térkép szerint. */
  function stepSound(e) {
    if (e.flags & 1) return 'step_wolf';
    const c = F.tileAt(Math.floor(e.x / T), Math.floor(e.y / T));
    if (c === '#' || c === 'P' || c === 'M') return 'step_wood';
    if (c === '=') return F.MAP.theme.fair ? 'step_sand' : F.MAP.theme.swamp ? 'step_wood' : 'step_stone';
    if (c === '_') return 'step_sand';
    if (F.MAP.theme.ground === 'deck') return 'step_wood';
    const g = F.MAP.theme.ground;
    if (g === 'castle') return c === ':' ? 'step_grass' : 'step_stone';   // szőnyegen tompa, kövön kopog
    if (g === 'house') return c === ':' ? 'step_grass' : 'step_wood';
    if (g === 'snow') return 'step_snow';
    if (c === ':') return 'step_dirt';
    return 'step_grass';
  }

  function viewPoint() {
    if (S.peek && area > 0) {
      const h = F.HOMES[area - 1];
      return { x: h.front[0], y: h.front[1] + 14, area: 0 };
    }
    return { x: me.x, y: me.y, area };
  }

  /** Kandallók: ég-e (ha a tűzifa számít, a szerver mondja meg), lobogó fény, szikrák, pattogás. */
  function updateHearths(sc, time, level, vp) {
    const known = S.needs.on && S.needs.all !== false && S.fires;
    for (const hh of sc.hearths) {
      const burning = !known || S.fires.has(hh.home);
      if (burning !== hh.burning) { hh.burning = burning; hh.spr.play(burning ? 'flame' : 'embers', true); }
      const here = vp.area === hh.home + 1;
      const flick = 0.8 + 0.12 * Math.sin(time / 90 + hh.x) + 0.08 * Math.sin(time / 37 + hh.y);
      hh.glow.setVisible(here)
        .setAlpha((burning ? 0.1 + 0.55 * level : 0.05 + 0.15 * level) * flick)
        .setScale(burning ? 0.85 + 0.15 * flick : 0.5);
      if (!here || !burning) continue;
      if (time > hh.nextSpark) {
        hh.nextSpark = time + 160 + Math.random() * 480;
        const sp = sc.add.image(hh.x + (Math.random() - 0.5) * 5, hh.y - 6, 'dot').setScale(0.5).setTint(Math.random() < 0.5 ? 0xffd36b : 0xf2803a)
          .setBlendMode('ADD').setDepth(50002);
        sc.tweens.add({ targets: sp, y: sp.y - 9 - Math.random() * 8, x: sp.x + (Math.random() - 0.5) * 6, alpha: 0, duration: 600 + Math.random() * 600, onComplete: () => sp.destroy() });
      }
      if (time > hh.nextCrackle) {
        hh.nextCrackle = time + 700 + Math.random() * 2200;
        SND.play('crackle', { dx: hh.x - vp.x, dy: hh.y - vp.y, range: 180, vol: 0.8 });
      }
    }
  }

  /**
   * Színes, puha fények a sötétség fölött: a lámpák, lámpások és ablakok meleg fényudvara lobog,
   * bent a kandalló narancsosan, a gyertyák halványan. Néha egy-egy szikra száll fel az utcai lámpákból.
   */
  function drawGlows(sc, level, vp, time) {
    const pool = sc.glowPool;
    let n = 0;
    const put = (x, y, color, scale, alpha) => {
      let g = pool[n];
      if (!g) { g = sc.add.image(0, 0, 'warm-glow').setBlendMode('ADD').setDepth(50001); pool.push(g); }
      g.setVisible(true).setPosition(x, y).setTint(color).setScale(scale).setAlpha(alpha);
      n++;
    };
    const storm = S.event && S.event.key === 'storm';
    const fl = (k, a) => 1 + a * Math.sin(time / 110 + k) + a * 0.6 * Math.sin(time / 41 + k * 1.7);
    if (vp.area > 0 && level > 0.01) {
      const h = F.HOMES[vp.area - 1];
      const hearth = sc.hearths && sc.hearths.find(hh => hh.home === h.id);
      for (const [lx, ly, c] of INDOOR_LIGHTS[h.id] || []) {
        if (c === 'f') { if (!hearth || hearth.burning) put(lx, ly, 0xff8a30, 1.5 * fl(lx, 0.05), 0.22 * level); }
        else put(lx, ly, 0xffc070, 0.75 * fl(lx, 0.03), 0.12 * level);
      }
    } else if (vp.area === 0 && level > 0.15) {
      if (!storm) {
        F.LAMPS.forEach(([lx, ly], i) => {
          if (S.lampsOut.has(i)) return;
          put(lx, ly - 4, 0xffb860, 1.35 * fl(i * 3.1, 0.035), 0.17 * level);
          if (Math.random() < 0.004 && FX) FX.effect({ kind: 'ember', x: lx, y: ly - 8, area: 0 }, listener(), S.myId, ents);
        });
        for (const wg of sc.winGlass) if (S.lit.has(wg.home)) put(wg.x, wg.y, 0xffc878, 0.6, 0.11 * level);
        for (const [px, py] of sc.propLights) put(px, py, 0xffb050, 1.25 * fl(px, 0.04), 0.15 * level);
        for (const b of sc.festoon) if (b.i % 3 === 0) put(b.img.x, b.img.y, b.img.tintTopLeft || 0xffd080, 0.45, 0.12 * level);
      }
      for (const e of ents.values()) if (e.seen && (e.flags & 256) && e !== ents.get(S.myId)) put(e.x, e.y - 8, 0xffa850, 1.05 * fl(e.x, 0.03), 0.13 * level);
    }
    for (let i = n; i < pool.length; i++) if (pool[i].visible) pool[i].setVisible(false);
  }

  function drawDarkness(sc, level) {
    const rt = sc.dark;
    rt.clear();
    if (S.needs.sleeping && S.alive) { rt.fill(0x000000, 0.96); return; }
    const vp = viewPoint();
    if (vp.area > 0) {
      const h = F.HOMES[vp.area - 1], r = h.room;
      const x = r.x0 * T, y = r.y0 * T, w = (r.x1 - r.x0 + 1) * T, hh = (r.y1 - r.y0 + 1) * T;
      rt.fill(0x000000, 1);
      sc.roomCut.setDisplaySize(w, hh);
      rt.erase(sc.roomCut, x, y);
      if (level > 0.01) {
        rt.fill(NIGHT_COLOR, INDOOR_DARK * level, x, y, w, hh);
        // Lobogó fények: a kandallóé erősen, a gyertyáké finoman; kialudt tűznél csak a parázs dereng.
        const now = performance.now();
        const hearth = sc.hearths && sc.hearths.find(hh => hh.home === h.id);
        for (const [lx, ly, c] of INDOOR_LIGHTS[h.id]) {
          let k = 1 + 0.03 * Math.sin(now / 130 + lx);
          if (c === 'f') k = hearth && !hearth.burning ? 0.55 : 1 + 0.07 * Math.sin(now / 85 + lx) + 0.05 * Math.sin(now / 37 + ly);
          rt.erase(sc.candleLight.setScale(k), lx, ly);
        }
      }
      return;
    }
    // Kintről a házbelsők sosem látszanak (kicsinyítve sem).
    rt.fill(0x000000, 1, F.MAIN_W * T, 0, (F.W - F.MAIN_W) * T, F.H * T);
    const ev = S.event && S.event.key;
    // Köd nappal: fehér pára, csak a közvetlen környezeted látszik
    if (ev === 'fog' && level <= 0.5 && S.alive) {
      rt.fill(0xd9dee6, 0.8 * (1 - level), 0, 0, F.MAIN_W * T, F.H * T);
      rt.erase('light-big', vp.x - 110, vp.y - 116);
      if (level <= 0.01) return;
    }
    if (level <= 0.01) return;
    const theme = F.MAP.theme;
    let color = theme.night || NIGHT_COLOR, dark = (F.MAP.nightDark || NIGHT_DARK) * level;
    if (ev === 'moon') { color = 0x0c1838; dark *= 0.75; }            // holdfény
    if (ev === 'storm') { color = 0x04060a; dark = Math.min(0.97, dark * 1.06); }
    if (ev === 'fog') { color = 0x2a2e36; }
    rt.fill(color, dark, 0, 0, F.MAIN_W * T, F.H * T);
    const key = myLight();
    const now = performance.now();
    const flick = key === 'light-lantern-me' ? 1 + 0.025 * Math.sin(now / 120) + 0.015 * Math.sin(now / 47) : 1;
    rt.erase(sc.lightImgs[key].setScale(flick), vp.x, vp.y - 6);
    // Torkolattűz: egy pillanatra megvilágítja a környéket.
    if (FX) {
      const nowF = performance.now();
      for (let i = FX.flashes.length - 1; i >= 0; i--) {
        const f = FX.flashes[i];
        if (f.until < nowF) { FX.flashes.splice(i, 1); continue; }
        rt.erase('light-big', f.x - 110, f.y - 110);
      }
    }
    // A többiek lámpása is világít.
    for (const e of ents.values()) if (e.seen && (e.flags & 256)) rt.erase('light-lantern', e.x - 58, e.y - 64);
    F.LAMPS.forEach(([lx, ly], i) => { if (!S.lampsOut.has(i)) rt.erase('light-lamp', lx - 52, ly - 46); });
    for (const wg of sc.winGlass) if (S.lit.has(wg.home)) rt.erase('light-win', wg.x - 26, wg.y - 20);
    // Töklámpások
    if (!(S.event && S.event.key === 'storm')) for (const [gx, gy] of F.GLOWS) rt.erase('light-win', gx - 26, gy - 26);
    if (!(S.event && ['storm', 'rain', 'snow'].includes(S.event.key))) for (const b of sc.moonBeams) rt.erase(sc.moonCut.setAlpha(b.cloud == null ? 1 : b.cloud), b.x, b.y);
    for (const [px, py] of sc.propLights) rt.erase('light-lamp', px - 52, py - 46);
    for (const b of sc.festoon) if (b.i % 3 === 0) rt.erase('light-win', b.img.x - 26, b.img.y - 20);
  }

  /** Kint a kamera követ; bent a szoba közepére áll; leselkedéskor a ház elé néz. */
  let camKey = '';
  function applyArea() {
    area = F.areaAt(me.x, me.y);
    const key = area + (S.peek ? 'p' : '');
    if (key === camKey) return;
    camKey = key;
    const vp = viewPoint();
    const cam = scene.cameras.main;
    const self = ents.get(S.myId);
    if (S.peek && area > 0) {
      cam.stopFollow();
      cam.setBounds(0, 0, F.MAIN_W * T, F.H * T);
      cam.centerOn(vp.x, vp.y);
    } else if (area === 0) {
      cam.removeBounds();   // a karakter mindig a képernyő közepén áll, a pálya szélén is
      if (self && self.sprite) cam.startFollow(self.sprite, true, 0.2, 0.2);
      cam.centerOn(me.x, me.y);
    } else if (area > 0) {
      const r = F.HOMES[area - 1].room;
      cam.stopFollow();
      cam.removeBounds();
      cam.centerOn((r.x0 + r.x1 + 1) * T / 2, (r.y0 + r.y1 + 1) * T / 2);
    }
  }

  /* ----------------------------------------------------------------- frissítés */

  /** Puska a kézben: a célzás irányába fordul, lövéskor hátrarúg. */
  function drawHeldGun(e, id, visible, dt) {
    const armed = visible && (e.flags & (4096 | 32768)) && !(e.flags & (1 | 2 | 4));
    if (!armed) { if (e.gunSpr) e.gunSpr.setVisible(false); return; }
    const wkey = e.flags & 4096 ? 'rifle' : bowTexture();
    if (!e.gunSpr) e.gunSpr = scene.add.image(0, 0, wkey).setOrigin(4 / 18, 0.5);
    if (e.gunSpr.texture.key !== wkey) e.gunSpr.setTexture(wkey);
    let ang;
    if (id === S.myId && me.aim != null) ang = me.aim;
    else {
      const target = e.ang == null ? DIR_ANG[e.dir] : e.ang;
      if (e.angS == null) e.angS = target;
      e.angS += Math.atan2(Math.sin(target - e.angS), Math.cos(target - e.angS)) * Math.min(1, dt * 16);
      ang = e.angS;
    }
    const rc = e.recoil || 0;
    e.recoil = Math.max(0, rc - dt * 7);
    const cx = Math.cos(ang), cy = Math.sin(ang), left = cx < 0;
    const hx = e.sprite.x + cx * 3 - cx * rc * 3, hy = e.sprite.y - 7 + cy * 2 - cy * rc * 3;
    e.gunSpr.setVisible(true).setPosition(hx, hy).setRotation(ang - (left ? -1 : 1) * rc * 0.35).setFlipY(left)
      .setDepth(e.y + (cy < -0.4 ? -0.5 : 0.5)).setAlpha(e.sprite.alpha);
  }

  /** Az íj: fa ív húrral, a vége felé nézve (a puskához hasonlóan forog a célzással). */
  function bowTexture() {
    if (!scene.textures.exists('bow')) {
      const c = document.createElement('canvas'); c.width = 18; c.height = 14;
      const g = c.getContext('2d');
      const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
      for (const [x, y] of [[6, 0], [7, 1], [8, 2], [9, 3], [9, 4], [10, 5], [10, 6], [10, 7], [10, 8], [9, 9], [9, 10], [8, 11], [7, 12], [6, 13]]) { px(x, y, '#2a1a0e'); px(x - 1, y, '#8a5a2a'); }
      for (let y = 1; y < 13; y++) px(5, y, '#e8e0d0');                         // húr
      for (let x = 2; x < 16; x++) px(x, 7, '#6a4a2a');                         // a felajzott nyíl
      px(16, 7, '#c8c8d0'); px(15, 6, '#c8c8d0'); px(15, 8, '#c8c8d0');         // hegye
      px(2, 6, '#d83a3a'); px(2, 8, '#d83a3a');                                 // tolla
      scene.textures.addCanvas('bow', c);
    }
    return 'bow';
  }

  /**
   * Vér a gyilkos farkason (vadászatkor): friss, élénkvörös foltok a szájánál, kezén és a ruháján,
   * járás közben csöpög; később megszárad, sötétebb és kevesebb.
   */
  function drawBlood(e, visible, time) {
    const fresh = e.flags & 8192, dried = e.flags & 16384;
    if (!visible || !(fresh || dried)) { if (e.bloodSpr) e.bloodSpr.setVisible(false); return; }
    if (!scene.textures.exists('bloodSplat')) {
      const mk = (cols, dots) => {
        const c = document.createElement('canvas'); c.width = 12; c.height = 14;
        const g = c.getContext('2d');
        for (const [x, y, w, h, k] of dots) { g.fillStyle = cols[k]; g.fillRect(x, y, w, h); }
        return c;
      };
      const dots = [[4, 3, 4, 1, 0], [5, 4, 2, 2, 1], [3, 7, 2, 2, 0], [8, 8, 2, 3, 1], [5, 9, 3, 2, 0], [6, 11, 1, 2, 1], [1, 9, 2, 1, 1], [10, 6, 1, 2, 0]];
      scene.textures.addCanvas('bloodSplat', mk(['#b0141e', '#7a0a12'], dots));
      scene.textures.addCanvas('bloodDry', mk(['#5a0c10', '#3e080b'], dots.filter((d, i) => i % 2 === 0)));
    }
    if (!e.bloodSpr) e.bloodSpr = scene.add.image(0, 0, 'bloodSplat').setOrigin(0.5, 1);
    e.bloodSpr.setTexture(fresh ? 'bloodSplat' : 'bloodDry').setVisible(true)
      .setPosition(e.sprite.x, e.sprite.y - 1).setDepth(e.y + 0.2).setAlpha(e.sprite.alpha * (fresh ? 0.95 : 0.8))
      .setScale(e.flags & 1 ? 1.2 : 1, 1);
    // Friss vér csöpög, ahogy megy
    if (fresh && e.moving && time > (e.nextDrip || 0)) {
      e.nextDrip = time + 260 + Math.random() * 260;
      const d = scene.add.image(e.x + (Math.random() * 6 - 3), e.y + 2, 'dot').setTint(Math.random() < 0.5 ? 0x8a0d0d : 0x6a0a0a).setDepth(0.36).setScale(0.6 + Math.random() * 0.6);
      scene.tweens.add({ targets: d, alpha: 0, delay: 5000, duration: 3000, onComplete: () => d.destroy() });
    }
  }

  /**
   * Kisállat a gazdája nyomában (a boltban vehető). Farkasalakban eltűnik — elárulná, ki a farkas.
   * A repülők (denevér, holló, sárkány) a válla fölött lebegnek.
   */
  function petTexture(kind, pv, pacc) {
    const key = 'pet' + kind + '_' + (pv | 0) + '_' + (pacc | 0);
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.addCanvas(key, ART.petSheet(kind, pv, pacc));
      for (let d = 0; d < 4; d++) for (let f = 0; f < 2; f++) tex.add(d * 2 + f, 0, f * ART.PET_W, d * ART.PET_H, ART.PET_W, ART.PET_H);
    }
    return key;
  }
  function drawPet(e, visible, time, dt) {
    const kind = e.look && e.look.pet;
    if (!kind || !visible) { if (e.petSpr) e.petSpr.setVisible(false); if (e.petLabel) e.petLabel.setVisible(false); return; }
    const key = petTexture(kind, e.look.pv, e.look.pacc);
    if (!e.petSpr || e.petKey !== key) {
      if (e.petSpr) e.petSpr.destroy();
      e.petSpr = scene.add.sprite(e.x, e.y, key, 0).setOrigin(0.5, 1);
      if (e.petKind !== kind) { e.petX = e.x; e.petY = e.y; e.petDir = 0; }
      e.petKey = key; e.petKind = kind;
    }
    const fly = ART.PET_FLY.includes(kind);
    // A gazdája mögött, kicsit oldalt (szemből nézve se takarja el a gazdája teste).
    const back = [[0.9, -0.4], [1, 0], [-1, 0], [0.6, 1]][e.dir] || [0.9, -0.4];
    const tx = e.x + back[0] * 11 + (fly ? 6 : 0), ty = e.y + back[1] * 6 + 2;
    const k = Math.min(1, dt * 5);
    const ox = e.petX, oy = e.petY;
    e.petX += (tx - e.petX) * k; e.petY += (ty - e.petY) * k;
    const mx = e.petX - ox, my = e.petY - oy, moving = Math.hypot(mx, my) > 0.15;
    if (moving) e.petDir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 1 : 2) : (my < 0 ? 3 : 0);
    const frame = e.petDir * 2 + ((moving || fly) ? Math.floor(time / (fly ? 120 : 160)) % 2 : 0);
    const lift = fly ? 14 + Math.sin(time / 300 + e.x) * 2 : 0;
    e.petSpr.setVisible(true).setFrame(frame).setPosition(Math.round(e.petX), Math.round(e.petY - lift)).setDepth(e.petY + (fly ? 30 : 0)).setAlpha(e.sprite.alpha);
    // Arany változat: néha megcsillan. Teljes hűségnél (5 szív) apró szívecske száll fel.
    const pv = e.look.pv | 0, lv = (e.pet && e.pet.lv) | 0;
    if ((pv === 2 || lv >= 5) && FX && time > (e.petSparkAt || 0)) {
      e.petSparkAt = time + (pv === 2 ? 700 : 2600) + Math.random() * 900;
      FX.petSpark(e.petSpr.x + (Math.random() * 8 - 4), e.petSpr.y - 6 - Math.random() * 6, pv === 2 ? 'gold' : 'heart');
    }
    // A neve (ha elnevezted) és a hűsége a feje fölött, ha a gazdáé is látszik.
    const pn = e.pet && e.pet.name;
    if (pn && e.label && e.label.visible) {
      if (!e.petLabel) {
        e.petLabel = scene.add.text(0, 0, '', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '6px', color: '#f2e6c8', stroke: '#0a0912', strokeThickness: 2 })
          .setOrigin(0.5, 1).setResolution(4).setDepth(99999);
      }
      const txt = pn + ' ' + '♥'.repeat(Math.max(1, lv));
      if (e.petLabel.text !== txt) e.petLabel.setText(txt);
      e.petLabel.setVisible(true).setPosition(e.petSpr.x, e.petSpr.y + (fly ? 1 : 7));
    } else if (e.petLabel) e.petLabel.setVisible(false);
  }

  /** Fal mögött áll-e (a saját nézőpontodból). */
  function hiddenBehind(e, id, vp) {
    return id !== S.myId && vp.area === 0 && S.alive && S.phase === 'play' && Math.hypot(e.x - vp.x, e.y - vp.y) > T && F.eyesBlocked(vp.x, vp.y, e.x, e.y);
  }

  /** Bombás fogócska: égő kanócú bomba lebeg annak a feje fölött, akinél van (a kanóc szikrázik). */
  function drawBomb(e, on, time) {
    if (!on) { if (e.bombSpr) e.bombSpr.setVisible(false); return; }
    bombTexture();
    if (!e.bombSpr) e.bombSpr = scene.add.image(0, 0, 'bombIcon').setOrigin(0.5, 1).setDepth(100002);
    const urgent = S.bomb && S.bomb.urgent;
    const bob = Math.sin(time / (urgent ? 60 : 160)) * (urgent ? 1.2 : 0.8);
    e.bombSpr.setVisible(true).setPosition(Math.round(e.x), Math.round(e.y - 30 + bob)).setTint(urgent && Math.floor(time / 120) % 2 ? 0xff7060 : 0xffffff);
    if (FX && Math.random() < (urgent ? 0.5 : 0.2)) FX.effect({ kind: 'ember', x: e.x + 3, y: e.y - 41, area }, listener(), S.myId, ents);
  }

  /** A földön guruló bomba (pörög, szikrázik); falon át és más helyiségbe nem látszik. */
  function drawRollingBomb(sc, vp, time) {
    const r = S.rb;
    if (!r) { if (sc.rollSpr) sc.rollSpr.setVisible(false); return; }
    bombTexture();
    if (!sc.rollSpr) { sc.rollSpr = sc.add.image(r[0], r[1], 'bombIcon').setOrigin(0.5, 0.6); sc.rollPos = { x: r[0], y: r[1] }; }
    const p = sc.rollPos;
    if (Math.hypot(r[0] - p.x, r[1] - p.y) > 48) { p.x = r[0]; p.y = r[1]; } else { p.x += (r[0] - p.x) * 0.35; p.y += (r[1] - p.y) * 0.35; }
    const seen = r[2] === vp.area && !hiddenBehind(p, null, vp);
    const urgent = S.bomb && S.bomb.urgent;
    sc.rollSpr.setVisible(seen).setPosition(Math.round(p.x), Math.round(p.y - 4)).setDepth(p.y).setAngle((time / 2) % 360)
      .setTint(urgent && Math.floor(time / 120) % 2 ? 0xff7060 : 0xffffff);
    if (seen && FX && Math.random() < 0.35) FX.effect({ kind: 'ember', x: p.x, y: p.y - 10, area }, listener(), S.myId, ents);
  }

  function bombTexture() {
    if (!scene.textures.exists('bombIcon')) {
      const c = document.createElement('canvas'); c.width = 11; c.height = 12;
      const g = c.getContext('2d'), px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
      px(2, 4, 7, 7, '#1a1820'); px(1, 5, 9, 5, '#1a1820'); px(3, 3, 5, 9, '#1a1820');   // test
      px(3, 5, 2, 2, '#5a5866'); px(3, 5, 1, 1, '#9a98a8');                              // csillanás
      px(5, 2, 2, 2, '#4a4652'); px(7, 1, 1, 2, '#8a6a3a'); px(8, 0, 1, 1, '#8a6a3a');      // nyak, kanóc
      scene.textures.addCanvas('bombIcon', c);
    }
  }

  /** Égő lámpás a kézben: a test mellett lóg, járás közben leng, körülötte meleg fény. */
  function drawHeldLamp(e, visible, time) {
    const on = visible && (e.flags & 256) && !(e.flags & (1 | 2 | 4));
    if (!on) { if (e.lampSpr) { e.lampSpr.setVisible(false); e.lampGlow.setVisible(false); } return; }
    if (!e.lampSpr) {
      if (!scene.textures.exists('handLamp')) {
        const c = document.createElement('canvas'); c.width = 5; c.height = 8;
        const g = c.getContext('2d');
        const px = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
        px(2, 0, 1, 1, '#2b2a2e'); px(1, 1, 3, 1, '#2b2a2e');            // fogantyú
        px(0, 2, 5, 1, '#3a3a40'); px(0, 7, 5, 1, '#3a3a40');            // teteje, alja
        px(0, 3, 1, 4, '#3a3a40'); px(4, 3, 1, 4, '#3a3a40');
        px(1, 3, 3, 4, '#ffd25a'); px(2, 4, 1, 2, '#fff6c8');            // üveg és láng
        scene.textures.addCanvas('handLamp', c);
      }
      e.lampSpr = scene.add.image(0, 0, 'handLamp').setOrigin(0.5, 0);
      e.lampGlow = scene.add.image(0, 0, 'glow').setBlendMode('ADD').setDepth(50001).setTint(0xffc060);
    }
    // A puskával szemközti kézben (vagy jobb kézben); háttal felénk a test takarja.
    const side = { 0: 5, 1: -3, 2: 3, 3: -5 }[e.dir] || 5;
    if (e.bobPh == null) e.bobPh = Math.random() * 6.3;
    const swing = Math.sin(time / (e.moving ? 140 : 420) + e.bobPh) * (e.moving ? 0.35 : 0.1);
    const x = e.sprite.x + side, y = e.sprite.y - 9;
    e.lampSpr.setVisible(true).setPosition(x, y).setRotation(swing).setDepth(e.y + (e.dir === 3 || e.dir === 1 ? -0.4 : 0.6)).setAlpha(e.sprite.alpha);
    const fl = 0.85 + 0.1 * Math.sin(time / 90 + e.bobPh) + 0.05 * Math.sin(time / 37);
    e.lampGlow.setVisible(true).setPosition(x - Math.sin(swing) * 5, y + 5).setScale(0.55 * fl).setAlpha(0.75 * fl);
  }

  /** Halvány célzóvonal a saját puskád elé (meddig ér, merre megy a golyó). */
  function drawAim(sc) {
    const g = sc.aimGfx;
    g.clear();
    if (!touchDevice && wolfMe()) {
      // Karomjel az egér helyén: piros, ha elérhető áldozaton áll
      const w = sc.input.activePointer.positionToCamera(sc.cameras.main);
      const p = preyAt(w.x, w.y), hot = p && p.d <= clawReach();
      const c = hot ? 0xff2a1a : 0xffffff;
      g.lineStyle(1.5, 0x000000, 0.45);
      for (let i = -1; i <= 1; i++) g.lineBetween(w.x - 4 + i * 3 + 0.5, w.y - 5 + 0.5, w.x + 2 + i * 3 + 0.5, w.y + 5 + 0.5);
      g.lineStyle(1, c, hot ? 1 : 0.75);
      for (let i = -1; i <= 1; i++) g.lineBetween(w.x - 4 + i * 3, w.y - 5, w.x + 2 + i * 3, w.y + 5);
      if (hot) g.lineStyle(1, 0xff2a1a, 0.8).strokeEllipse(p.e.x, p.e.y - 1, 14, 6);
      return;
    }
    if (!armedMe() || me.aim == null) return;
    const [mx, my] = FX.muzzleOf(me.x, me.y - 7, me.aim);
    const cx = Math.cos(me.aim), cy = Math.sin(me.aim);
    const ready = gunReady();
    const color = ready ? 0xffffff : 0x9a9a9a;
    // A célzóvonal pontosan a lőtáv végéig ér; a végén kis keresztvonal jelzi, meddig repül a golyó.
    const len = weaponRange() - 17;
    for (let d = 4; d < len; d += 5) g.fillStyle(color, 0.6 - 0.35 * d / len).fillRect(mx + cx * d - 0.5, my + cy * d - 0.5, 1, 1);
    const ex = mx + cx * len, ey = my + cy * len;
    g.lineStyle(1, color, 0.45).lineBetween(ex - cy * 2.5, ey + cx * 2.5, ex + cy * 2.5, ey - cx * 2.5);
    if (touchDevice) return;
    // Célkereszt az egér helyén: piros, ha töltve; erősebb, ha valakin áll; töltés közben szürke körív.
    const w = sc.input.activePointer.positionToCamera(sc.cameras.main);
    // Csak akkor piros, ha emberen áll, lőtávon belül, és nincs köztetek fal — különben fehér.
    const onSomeone = [...ents].some(([id, e]) => id !== S.myId && e.seen && !(e.flags & (2 | 4 | 128)) &&
      Math.abs(w.x - e.x) < 6 && w.y > e.y - 17 && w.y < e.y + 1 &&
      Math.hypot(e.x - me.x, e.y - me.y) <= weaponRange() && !wallBetween(me.x, me.y, e.x, e.y));
    const a = ready ? (onSomeone ? 1 : 0.75) : 0.6;
    const c = ready ? (onSomeone ? 0xff2a1a : 0xffffff) : 0xb0b0b0;
    g.lineStyle(1, 0x000000, 0.5).strokeCircle(w.x, w.y, 5.5);
    g.lineStyle(1, c, a).strokeCircle(w.x, w.y, 5);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.lineBetween(w.x + dx * 3, w.y + dy * 3, w.x + dx * 8, w.y + dy * 8);
    g.fillStyle(c, a).fillRect(w.x - 0.5, w.y - 0.5, 1, 1);
    if (!ready && weapon()) {
      const total = weapon().reloadMs || 2500, k = 1 - Math.max(0, (weapon().readyAt - serverNow()) / total);
      g.lineStyle(1.5, 0xffd84a, 0.9).beginPath().arc(w.x, w.y, 7.5, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2).strokePath();
    }
  }

  /**
   * A farkas támadóköre: átváltozva a farkas látja, kit ér el (piros, ha valaki benne van);
   * a többiek egy halvány kört látnak körülötte — ennél közelebb veszélyes menni.
   */
  function drawReach(sc, time, vp) {
    const g = sc.reachGfx;
    g.clear();
    if (S.phase !== 'play') return;
    // Bombás fogócska: ha nálad a bomba, halvány kör mutatja, meddig dobhatod (az utolsó 5 mp-ben már nem dobhatsz).
    if (S.bomb && S.bomb.holder === S.myId && S.alive && !S.bomb.urgent) {
      const r = S.bomb.range, pulse = 0.5 + 0.5 * Math.sin(time / 260);
      g.fillStyle(0xffb050, 0.04 + 0.02 * pulse).fillCircle(me.x, me.y - 4, r);
      g.lineStyle(1, 0xffb050, 0.28 + 0.12 * pulse).strokeCircle(me.x, me.y - 4, r);
    }
    const hunt = !!S.coins;
    for (const [id, e] of ents) {
      if (!(e.flags & 1) || (e.flags & (2 | 4)) || !(id === S.myId ? me.ready : e.seen)) continue;
      if (F.areaAt(e.x, e.y) !== vp.area) continue;
      const mine = id === S.myId;
      if (!mine && !hunt) continue;
      const prey = mine && [...ents].some(([oid, o]) => oid !== S.myId && o.seen && !(o.flags & (1 | 2 | 4 | 128)) && Math.hypot(o.x - e.x, o.y - e.y) <= (hunt ? WOLF_REACH : 22));
      const pulse = 0.5 + 0.5 * Math.sin(time / 180);
      const r = hunt ? WOLF_REACH : 22;
      if (mine) {
        g.fillStyle(prey ? 0xff3a2a : 0xff8a6a, prey ? 0.16 + 0.08 * pulse : 0.07);
        g.fillEllipse(e.x, e.y, r * 2, r * 2 * 0.62);
        g.lineStyle(1, prey ? 0xff3a2a : 0xffb0a0, prey ? 0.85 : 0.45);
        g.strokeEllipse(e.x, e.y, r * 2, r * 2 * 0.62);
      } else {
        g.lineStyle(1, 0xff3a2a, 0.25 + 0.2 * pulse);
        g.strokeEllipse(e.x, e.y, r * 2, r * 2 * 0.62);
      }
    }
    // A farkas a saját körén belül állókat is megjelöli.
    const self = ents.get(S.myId);
    if (self && (self.flags & 1)) {
      for (const [oid, o] of ents) {
        if (oid === S.myId || !o.seen || (o.flags & (1 | 2 | 4 | 128))) continue;
        if (Math.hypot(o.x - me.x, o.y - me.y) > (S.coins ? WOLF_REACH : 22)) continue;
        g.lineStyle(1, 0xff3a2a, 0.9).strokeEllipse(o.x, o.y - 1, 12, 5);
      }
    }
  }

  /* ------------------------------------------------ falak árnyéka (látóvonal) */

  const occ = (tx, ty) => tx >= 0 && ty >= 0 && tx < F.MAIN_W && ty < F.H && F.OCCLUDE.has(F.tileAt(tx, ty));
  const wallBetween = (x0, y0, x1, y1) => F.wallBetween(x0, y0, x1, y1);

  /**
   * A falak „árnyéka”: minden magas csempe mögé (a szemedből nézve) sötét sávot vet.
   * Nappal csak halványan takar, éjjel szinte teljesen — aki mögötte áll, azt alig látod.
   */
  function drawShadows(sc, vp, level) {
    const rt = sc.shadowRT;
    const on = vp.area === 0 && S.alive && !(S.needs.sleeping);
    rt.setVisible(on);
    if (!on) { sc.shadowKey = ''; return; }
    rt.setAlpha(Math.min(0.92, 0.42 + 0.5 * level));
    const ex = vp.x, ey = F.eyeY(vp.x, vp.y);   // fal alá állva se kerüljön a szem a falba (különben átlátnál rajta)
    const view = sc.cameras.main.worldView;
    const key = Math.round(ex) + ',' + Math.round(ey) + ',' + Math.round(view.x / T) + ',' + Math.round(view.y / T) + ',' + Math.round(view.width / T);
    if (key === sc.shadowKey) return;
    sc.shadowKey = key;
    const g = sc.shadowG, er = sc.shadowE;
    g.clear(); er.clear();
    g.fillStyle(0x05060c, 1); er.fillStyle(0xffffff, 1);
    const x0 = Math.max(0, Math.floor(view.x / T) - 2), x1 = Math.min(F.MAIN_W - 1, Math.ceil((view.x + view.width) / T) + 2);
    const y0 = Math.max(0, Math.floor(view.y / T) - 2), y1 = Math.min(F.H - 1, Math.ceil((view.y + view.height) / T) + 2);
    const FAR = 900;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!occ(tx, ty)) continue;
        // Maga a takaró tárgy látszik. Egy magányos sziklatömb kerek: ott csak a kő alakját hagyjuk ki
        // az árnyékból (a négyzet sarkaiban fű van — különben világos négyzet maradna a kő körül).
        const lone = F.tileAt(tx, ty) === '^' && F.tileAt(tx - 1, ty) !== '^' && F.tileAt(tx + 1, ty) !== '^' && F.tileAt(tx, ty - 1) !== '^' && F.tileAt(tx, ty + 1) !== '^';
        if (lone) er.fillEllipse(tx * T + T / 2, ty * T + T / 2 + 1, T - 2, T - 3);
        else if (F.tileAt(tx, ty) === '^' && F.tileAt(tx, ty - 1) !== '^') er.fillRect(tx * T, ty * T + 3, T, T - 3);   // sziklafal felső széle: fölötte fűperem
        else er.fillRect(tx * T, ty * T, T, T);   // fal, ház: az egész csempe látszik
        if (occ(tx - 1, ty) && occ(tx + 1, ty) && occ(tx, ty - 1) && occ(tx, ty + 1)) continue;
        const cx = tx * T + T / 2, cy = ty * T + T / 2;
        if (Math.abs(cx - ex) < T / 2 && Math.abs(cy - ey) < T / 2) continue;   // csak ha a szem tényleg benne van (a fal közvetlenül előtted is takar)
        const base = Math.atan2(cy - ey, cx - ex);
        let lo = null, hi = null, loA = 9, hiA = -9;
        for (const [px, py] of [[tx * T, ty * T], [tx * T + T, ty * T], [tx * T + T, ty * T + T], [tx * T, ty * T + T]]) {
          const a = Math.atan2(Math.sin(Math.atan2(py - ey, px - ex) - base), Math.cos(Math.atan2(py - ey, px - ex) - base));
          if (a < loA) { loA = a; lo = [px, py]; }
          if (a > hiA) { hiA = a; hi = [px, py]; }
        }
        // Az árnyék a két szélső sarokból kifelé: a távoli élét ívként rajzoljuk (több ponttal). Ha egyenes
        // lenne, és a fal közvetlenül előtted van (közel 180°-os szög), a távoli él a szemed magasságában
        // futna, és a fal mögötti terület egy éke kimaradna az árnyékból — át lehetne látni a falon.
        const pts = [{ x: lo[0], y: lo[1] }, { x: hi[0], y: hi[1] }];
        const aLo = base + loA, aHi = base + hiA, steps = Math.max(2, Math.ceil((aHi - aLo) / 0.35));
        for (let k = 0; k <= steps; k++) { const a = aHi + (aLo - aHi) * k / steps; pts.push({ x: ex + Math.cos(a) * FAR, y: ey + Math.sin(a) * FAR }); }
        g.fillPoints(pts, true);
      }
    }
    rt.clear();
    rt.draw(g);
    rt.erase(er);
  }

  let lastArea = null;

  function update(time, delta) {
    if (!S.myId || this !== scene) return;   // a lebontás alatt álló régi jelenet már nem frissül
    const dt = Math.min(delta, 50) / 1000;
    const t = serverNow();
    const self = ents.get(S.myId);
    const wolf = self && (self.flags & 1);
    const night = S.clock && S.clock.phase === 'night';

    if (me.ready) {
      let vx = 0, vy = 0;
      const accused = S.trial && S.trial.pid === S.myId && S.clock && (S.clock.phase === 'trial' || S.clock.phase === 'judge');
      const kbAt = ARENA.kbPos();   // túlélőverseny: hátralökés közben a szerver visz
      const frozen = S.dying || S.peek || S.hold || accused || (self && (self.flags & 32)) || chatFocused || UI.modalOpen() || !!kbAt || ARENA.waiting() || RING.waiting();
      let analog = 1;
      if (!frozen) {
        if (me.keys.left) vx -= 1;
        if (me.keys.right) vx += 1;
        if (me.keys.up) vy -= 1;
        if (me.keys.down) vy += 1;
        // Érintőképernyős joystick: minél jobban kihúzod, annál gyorsabban mész.
        if (me.joy && !vx && !vy) { vx = me.joy.x; vy = me.joy.y; analog = Math.min(1, Math.hypot(vx, vy)); }
      }
      const len = Math.hypot(vx, vy);
      if (len) {
        vx = vx / len * analog; vy = vy / len * analog;
      }
      me.moving = !!len;
      if (vx) me.dir = vx < 0 ? 1 : 2;
      if (Math.abs(vy) > Math.abs(vx)) me.dir = vy < 0 ? 3 : 0;
      // Elővett puskával arra nézel, amerre célzol (egér, telefonon a joystick iránya).
      const armed = armedMe() || ARENA.wantsAim() || (RING.active() && S.alive);
      if (armed) {
        if (touchDevice) {
          // Telefonon: ujjal a pályán húzva célzol (a célzóvonal követi), felengedve lősz.
          if (me.touchAim) { const w = me.touchAim.positionToCamera(this.cameras.main); me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x); }
          else if (me.joy) me.aim = Math.atan2(me.joy.y, me.joy.x); else if (me.aim == null) me.aim = DIR_ANG[me.dir];
        }
        else {
          const w = this.input.activePointer.positionToCamera(this.cameras.main);
          me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x);
        }
        me.dir = dirOfAng(me.aim);
      }
      this.game.canvas.style.cursor = touchDevice ? '' : (ARENA.active() || RING.active()) && S.alive ? 'crosshair' : (armed || wolfMe()) ? 'none' : '';
      const sp = F.SPEED * (wolf ? 1.35 : 1) * (S.needs.spd || 1) * ARENA.speedMul();
      const ox = me.x, oy = me.y;
      if (kbAt) [me.x, me.y] = kbAt;
      else [me.x, me.y] = F.move(me.x, me.y, vx * sp * dt, vy * sp * dt);
      // Ha a gazda bekapcsolta, nem léphetsz bele a többiekbe (tengelyenként csúszol mellettük).
      if (S.settings.bump && S.settings.variant === 'village' && S.phase === 'play' && S.alive && (me.x !== ox || me.y !== oy)) {
        const hit = (x, y) => [...ents].some(([id, e]) => id !== S.myId && e.seen && !(e.flags & (2 | 4 | 2048 | 128)) &&
          Math.hypot(x - e.x, y - e.y) < 9 && Math.hypot(x - e.x, y - e.y) < Math.hypot(ox - e.x, oy - e.y));
        if (hit(me.x, me.y)) {
          if (!hit(me.x, oy)) me.y = oy;
          else if (!hit(ox, me.y)) me.x = ox;
          else { me.x = ox; me.y = oy; }
        }
      }

      const pos = { x: +me.x.toFixed(1), y: +me.y.toFixed(1), d: me.dir, m: me.moving ? 1 : 0 };
      if (armed) pos.a = +me.aim.toFixed(2);
      if (me.kbSeq) pos.k = me.kbSeq;   // a szerver így tudja, hogy a hátralökés után küldtük
      const state = pos.x + ',' + pos.y + ',' + pos.d + ',' + pos.m + ',' + (pos.a == null ? '' : pos.a);
      const tx = Math.floor(me.x / T);
      const doorTile = F.tileAt(tx, Math.floor((me.y - 5) / T));
      if (area === 0 && vy < 0 && doorTile === 'D' && time - me.doorAt > 700) {
        me.doorAt = time;
        sendMsg(Object.assign({ t: 'door', h: F.homeByDoor(tx, Math.floor((me.y - 5) / T)) }, pos));
        me.sent = state; me.sentAt = time;
      } else if (area > 0 && F.tileAt(tx, Math.floor(me.y / T)) === 'M' && time - me.doorAt > 700) {
        me.doorAt = time;
        sendMsg(Object.assign({ t: 'exit' }, pos));
        me.sent = state; me.sentAt = time;
      } else if (!kbAt && time - me.sentAt >= SEND_MS && (state !== me.sent || time - me.sentAt > 1000)) {
        sendMsg(Object.assign({ t: 'mv' }, pos));
        me.sent = state; me.sentAt = time;
      }
      if (self) { self.x = me.x; self.y = me.y; self.dir = me.dir; self.moving = me.moving; self.seen = true; }
      applyArea();
    }

    const level = nightLevel(t);
    const vp = viewPoint();
    if (S.coins && S.phase === 'play' && (level > 0.5) !== !!S.huntDark) {
      S.huntDark = level > 0.5;
      if (S.huntDark) {
        if (myRole() === 'werewolf') toast('🌙 Leszállt az éj — a sötétben észrevétlen maradsz. Figyeld a lámpásokat!');
        else toast(S.huntLamp !== false ? '🌙 Leszállt az éj — a lámpásod ég ([F]: eloltani, hogy ne lássanak)' : '🌙 Leszállt az éj — [F]: lámpás');
        BANNER.show('Leszállt az éj', { theme: 'blue', emblem: 'moon', sub: 'A vérfarkas most már vadászik…' });
        SND.play('howl', { dx: -180, dy: -120, range: 400 });
      }
      renderHuntHud();
    }
    const nightOut = level > 0.5 && vp.area === 0;
    const knowsWolves = S.role && S.role.mates && (myRole() === 'werewolf' || myRole() === 'minion');

    const k = Math.min(1, dt * 14);
    let steps = 0;
    for (const [id, e] of ents) {
      if (!e.sprite) continue;
      // Lépések hangja: a talaj szerint (fű, út, kő, hó, homok, fa); a farkasé tompa dobbanás.
      if (e.moving && (id === S.myId ? me.ready : e.seen) && !(e.flags & (2 | 128 | 2048))) {
        const ph = Math.floor((time + (id.length * 37)) / 260) % 2;
        if (e.stepPh !== ph) {
          e.stepPh = ph;
          const d = Math.hypot(e.x - me.x, e.y - me.y);
          if (d < 9 * T && steps < 4 && !(e.flags & 4)) {
            steps++;
            const snd = stepSound(e);
            SND.play(snd, { dx: e.x - me.x, dy: e.y - me.y, range: 9 * T, vol: id === S.myId ? 0.7 : 0.55 });
            // Por a lábak alatt földúton, homokon, hóban (fűben és kövön nem).
            const dust = snd === 'step_dirt' ? 0xb09a78 : snd === 'step_sand' ? 0xe0cf9a : snd === 'step_snow' ? 0xf4f8ff : 0;
            if (dust && FX && !(e.flags & 131072) && area === F.areaAt(e.x, e.y)) FX.effect({ kind: 'dust', x: e.x, y: e.y, area, c: dust }, listener(), S.myId, ents);
          }
        }
      }
      if (id !== S.myId) {
        if (Math.hypot(e.tx - e.x, e.ty - e.y) > 64) { e.x = e.tx; e.y = e.ty; }
        else { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; }
      }
      const visible = id === S.myId ? me.ready : e.seen;
      // Egész képpontra kerekítve: a test, a név és a jelek mindig együtt mozdulnak
      // (különben átlós mozgásnál külön-külön kerekednek, és a név remeg a fej fölött).
      const ex = Math.round(e.x), ey = Math.round(e.y);
      const isWolfForm = e.flags & 1, dying = e.flags & 2, ghost = e.flags & 4, scent = e.flags & 128, asleep = e.flags & 2048;
      const disg = (e.flags & 131072) && e.prop ? e.prop : null;   // bújócska: tárggyá álcázva
      const tex = disg ? 'hp-' + disg : isWolfForm ? wolfTexture(e.fur) : (ARENA.texFor(e, id) || e.humanKey || 'wolf');
      if (e.sprite.texture.key !== tex) e.sprite.setTexture(tex, 0);
      const pass = e.sprite.texture.has(40);   // vannak-e a lapon köztes járáskockák (embernek igen, farkasnak nem)
      const frame = disg ? 0 : ART.walkFrame(e.dir, time, e.moving && !dying, pass);
      e.sprite.setVisible(visible).setPosition(ex, ey).setFrame(frame).setDepth(e.y)
        .setAngle(disg ? (e.moving ? Math.sin(time / 90) * 4 : 0) : dying || asleep ? 90 : 0)
        .setAlpha(ghost ? 0.45 : e.online === false ? 0.35 : scent ? 0.7 : 1);
      // Járás közben lépésenként egy képpontnyit „ugrik”, állva lassan lélegzik.
      if (e.moving && !disg && !dying && !asleep && !ghost && !pass) e.sprite.y -= Math.floor(time / 115) % 2;   // farkasnál (köztes kockák nélkül)
      if (e.flashUntil > performance.now()) e.sprite.setTintFill(0xffffff);
      else if (dying) e.sprite.setTint(0xff8a8a);
      else if (scent) e.sprite.setTintFill(0xc0302a);
      else if (ghost) e.sprite.setTint(0x9fb8ff);
      else if (e.flags & 8) e.sprite.setTint(0xffb0a0);
      else if (e.flags & 32) e.sprite.setTint(0xfff0a0);
      else e.sprite.clearTint();
      if (e.flags & 8) e.sprite.x += Math.sin(time / 25) * 0.8;
      // Emote: ugrás, forgás, irányváltás — mozdulásra vagy a végén abbamarad.
      const em = e.emote, EM = window.FALU_EMOTE;
      if (em && EM && (performance.now() - em.t0 > EM.LIST[em.k][2] || (e.moving && id !== S.myId) || (id === S.myId && me.moving) || isWolfForm || dying || ghost)) e.emote = null;
      if (e.emote && EM) {
        const po = EM.pose(em.k, performance.now() - em.t0);
        if (po.dir != null) e.sprite.setFrame(po.dir * 3 + po.step);
        if (po.arms != null && e.sprite.texture.has(12 + po.arms)) e.sprite.setFrame(12 + po.arms);   // integető kéz, taps…
        e.sprite.y += po.dy; e.sprite.setAngle(po.ang).setScale(po.sx, po.sy);
      } else {
        const idle = !e.moving && !disg && !dying && !asleep && !isWolfForm;
        e.sprite.setScale(1, idle ? 1 + 0.018 * Math.sin(time / 650 + (e.x % 7)) : 1);
      }
      // Lábnyom (a boltból): séta közben, emberként.
      const tr = e.look && e.look.trail;
      if (tr && EM && visible && e.moving && !isWolfForm && !disg && !ghost && !dying && !hiddenBehind(e, id, vp) && time > (e.trailAt || 0)) {
        e.trailAt = time + 70;
        EM.trail(scene, e.x, e.y, tr, e.y - 1);
      }
      // Lebegés: saját, állandó fázissal (ha a helyzettől függne, járás közben rángatózna).
      if (ghost) { if (e.bobPh == null) e.bobPh = Math.random() * 6.3; e.sprite.y -= 3 + Math.sin(time / 600 + e.bobPh) * 1.5; }
      // Munka-animáció: szerszám, hajladozás, forgács…
      const off = FX.animate(e, visible ? e.act : 0, time, { listener: vp, isMe: id === S.myId, bite: S.fishBite });
      if (off.dx || off.dy) e.sprite.setPosition(e.sprite.x + off.dx, e.sprite.y + off.dy);
      drawHeldGun(e, id, visible, dt);
      drawHeldLamp(e, visible && !disg && !hiddenBehind(e, id, vp), time);
      drawBomb(e, visible && (e.flags & 524288) && !hiddenBehind(e, id, vp), time);
      drawBlood(e, visible && !ghost && !disg && !hiddenBehind(e, id, vp), time);
      drawPet(e, visible && !ghost && !isWolfForm && !disg && !scent && !hiddenBehind(e, id, vp), time, dt);

      // Fal mögé nem látni: a szerver sem küldi, de amíg az utolsó helye megvan, itt is eltűnik.
      const hidden = id !== S.myId && vp.area === 0 && S.alive && visible && S.phase === 'play' &&
        Math.hypot(e.x - vp.x, e.y - vp.y) > T && F.eyesBlocked(vp.x, vp.y, e.x, e.y);
      if (hidden) { e.sprite.setVisible(false); if (e.gunSpr) e.gunSpr.setVisible(false); }
      const near = !hidden && (id === S.myId || !nightOut || Math.hypot(e.x - me.x, e.y - me.y) <= NAME_RANGE_NIGHT);
      let name = e.name || '';
      if (isWolfForm && !e.anon && id !== S.myId) name = '🐺 ' + name;
      // A név előtti jel (farkas, polgármester) pixel-ikon a felirat bal oldalán, nem emoji.
      const icName = ICONS.first(name);
      name = ICONS.strip(name);
      // Álcában a név csak neked (és halványan a bújótársaknak) látszik.
      const showLabel = visible && near && !scent && !!name;
      e.label.setText(name).setVisible(showLabel).setAlpha(disg && id !== S.myId ? 0.55 : 1).setPosition(ex + (icName ? 4 : 0), ey - 19)
        .setColor(e.flags & 524288 ? '#ff6a5a' : id === S.myId ? '#f3d58e' : isWolfForm || (knowsWolves && (e.flags & 16)) ? '#ff8a7a' : '#ffffff');
      if (icName && !e.labelIc) e.labelIc = scene.add.image(0, 0, ICONS.texture(scene, icName)).setOrigin(1, 1).setDepth(100001).setScale(0.6);
      if (e.labelIc) {
        if (icName) e.labelIc.setTexture(ICONS.texture(scene, icName));
        e.labelIc.setVisible(showLabel && !!icName).setPosition(Math.round(e.label.x - e.label.displayWidth / 2 - 1), ey - 19.5);
      }
      e.mark.setVisible(visible && !!(e.flags & 16) && id !== S.myId).setPosition(ex, ey - 27);
      if (asleep && visible) {
        if (!e.zzz) {
          e.zzz = scene.add.text(e.x, e.y, 'z Z', { fontFamily: 'sans-serif', fontSize: '7px', fontStyle: 'bold', color: '#c9c3e8', stroke: '#0a0912', strokeThickness: 2 })
            .setOrigin(0.5, 1).setResolution(4).setDepth(100001);
        }
        e.zzz.setVisible(true).setPosition(e.x + 6 + Math.sin(time / 500) * 2, e.y - 16 - (time / 60 % 6)).setAlpha(0.5 + 0.5 * Math.sin(time / 300));
      } else if (e.zzz) e.zzz.setVisible(false);
      ARENA.drawEnt(e, id, visible && !hidden && !disg, time, dt);
      RING.drawEnt(e, id, visible && !hidden, time);
      if (e.bubble) e.bubble.setVisible(visible && !hidden).setPosition(ex, ey - 29);
    }

    drawAim(this);
    drawShadows(this, vp, level);
    drawReach(this, time, vp);

    // Holttestek, nyomok, csapdák csak a saját területeden. A fal mögötti holttest (nevestül, kisállatostul)
    // nem látszik, mint ahogy az élők sem; éjjel a neve csak közelről, ahogy az élőké.
    const corpseSeen = new Map(), corpseNear = new Map();
    for (const [pid, at] of this.corpseAt || []) {
      corpseSeen.set(pid, !hiddenBehind(at, pid, vp));
      corpseNear.set(pid, !nightOut || Math.hypot(at.x - vp.x, at.y - vp.y) <= NAME_RANGE_NIGHT);
    }
    for (const o of this.corpseLayer) {
      o.setVisible(o.area === vp.area && !FX.corpseHeld(o.pid) && corpseSeen.get(o.pid) !== false &&   // a halálanimáció alatt még nem fekszik ott
        !(o.isName && corpseNear.get(o.pid) === false));
    }
    drawProps(this, vp, k);
    drawRollingBomb(this, vp, time);
    ARENA.frame(time, dt, vp, level);
    RING.frame(time, dt, vp);
    if (S.bomb && (S.bomb.holder || S.rb) && S.phase === 'play' && time >= (this.nextTick || 0)) {
      this.nextTick = time + (S.bomb.urgent ? 260 : 900);
      const hb = S.bomb.holder ? ents.get(S.bomb.holder) : { x: S.rb[0], y: S.rb[1] };
      if (hb) SND.play('tick', { dx: hb.x - me.x, dy: hb.y - me.y, range: 14 * T, vol: S.bomb.holder === S.myId ? 1 : 0.6 });
    }
    renderBlind();
    // A földön heverő puska (és a fénye) is csak akkor látszik, ha rálátsz — különben elárulná, hol halt meg a vadász.
    if (this.gunSprite) {
      const gs = this.gunSprite, seen = gs.area === vp.area && !hiddenBehind(gs, null, vp) && (!nightOut || Math.hypot(gs.x - vp.x, gs.y - vp.y) <= LANTERN_SEE_PX);
      gs.setVisible(seen); this.gunGlow.setVisible(seen);
    }
    for (const o of this.printLayer) o.setVisible(vp.area === 0);
    for (const o of this.trapLayer) o.setVisible(vp.area === 0);

    // Fények, ajtók, jelek
    for (const wg of this.winGlass) {
      const on = S.lit.has(wg.home) && level > 0.15;
      wg.glass.setVisible(on);
      wg.glow.setVisible(on && vp.area === 0).setAlpha(level);
    }
    this.lampGlow.forEach((g, i) => g.setVisible(level > 0.15 && vp.area === 0 && !S.lampsOut.has(i))
      .setAlpha(level * 0.8 * (0.88 + 0.08 * Math.sin(time / 110 + g.x) + 0.04 * Math.sin(time / 43 + g.y))));
    const mtx = Math.floor(me.x / T), mty = Math.floor(me.y / T);
    for (const rf of this.roofs) {
      const inside = vp.area === 0 && mtx >= rf.r.x0 && mtx <= rf.r.x1 && mty >= rf.r.y0 && mty <= rf.r.y1;
      rf.img.setAlpha(rf.img.alpha + ((inside ? 0.12 : 1) - rf.img.alpha) * 0.2);
    }
    for (const pr of this.props) {
      if (pr.kind === 'wheel') {
        const a = time / 9000;
        pr.ring.setRotation(a);
        pr.gondolas.forEach((gd, i) => { const t = a + i * Math.PI / 4; gd.setPosition(pr.x + Math.cos(t) * 46, pr.y + Math.sin(t) * 46); });
      } else if (pr.kind === 'carousel') {
        pr.top.setRotation(time / 2500);
        const behind = me.x > pr.x - 44 && me.x < pr.x + 44 && me.y > pr.y - 70 && me.y < pr.y;
        pr.top.setAlpha(behind ? 0.35 : 1);
      }
    }
    for (const b of this.festoon) b.img.setBlendMode(level > 0.3 ? 'ADD' : 'NORMAL').setAlpha(level > 0.3 ? (Math.floor(time / 500 + b.i) % 3 ? 1 : 0.4) : 0.9);
    // Aki a vitorla mögött jár, annak a vitorla áttetsző — ne takarja el.
    for (const s of this.sails) s.img.setAlpha(me.x > s.x0 && me.x < s.x1 && me.y > s.y0 && me.y < s.by ? 0.35 : 0.97);
    const moonOn = level > 0.15 && vp.area === 0 && !(S.event && ['storm', 'rain', 'snow'].includes(S.event.key));   // felhős égen nincs holdsugár
    // Élő holdfény: lassan átúszó felhők halványítják, aztán újra kivilágosodik (sugaranként más ütemben).
    for (const b of this.moonBeams) {
      const w = 0.5 + 0.5 * Math.sin(time / 7000 + b.x / 240 + b.y / 400);
      b.cloud = 0.35 + 0.65 * w * w;
      b.img.setVisible(moonOn).setAlpha(level * b.cloud * (0.42 + 0.06 * Math.sin(time / 1400 + b.x)));
    }
    updateHearths(this, time, level, vp);
    if (this.gunSprite) { const here = this.gunSprite.area === vp.area; this.gunSprite.setVisible(here); this.gunGlow.setVisible(here); }
    const lanternLit = level > 0.3 && vp.area === 0 && S.alive && !S.needs.sleeping && myLight() === 'light-lantern-me';
    this.lanternGlow.setVisible(lanternLit);
    if (lanternLit) this.lanternGlow.setPosition(vp.x, vp.y - 6).setScale(1 + 0.025 * Math.sin(time / 120)).setAlpha(0.13 * level);
    this.pumpkinGlow.forEach(g => g.setVisible(level > 0.15 && vp.area === 0 && !(S.event && S.event.key === 'storm')).setAlpha(level * (0.6 + 0.2 * Math.sin(time / 180 + g.x))));
    this.doorFx.forEach((fx, i) => {
      const broken = S.broken.has(i), n = S.planks[i] || 0;
      fx.hole.setVisible(broken);
      fx.planks.forEach((p, j) => p.setVisible(!broken && j < n));
    });
    this.inPlanks.forEach((list, i) => list.forEach((p, j) => p.setVisible(!S.broken.has(i) && j < (S.planks[i] || 0))));
    const showTasks = night && S.alive && S.phase === 'play' && vp.area === 0 && S.settings.nightTasks !== false;
    this.taskMarks.forEach(m => m.setVisible(showTasks));
    this.eyeMarks.forEach((m, i) => m.setVisible(S.eyes.includes(i) && vp.area === 0));
    if (this.homeMarker) this.homeMarker.setVisible(vp.area === 0 && S.settings.variant === 'village');   // vadászatkor, minijátékban nincs saját ház

    // Szerelmes: egy szív mutatja, merre a párod
    if (S.love && S.love[2] === area && S.alive) {
      const ang = Math.atan2(S.love[1] - me.y, S.love[0] - me.x);
      const d = Math.hypot(S.love[1] - me.y, S.love[0] - me.x);
      this.loveMark.setVisible(d > 24).setPosition(me.x + Math.cos(ang) * 14, me.y - 8 + Math.sin(ang) * 14);
    } else this.loveMark.setVisible(false);

    // Boszorkány: hol haldoklik valaki
    if (S.alert && S.alert.until > t && S.alert.area === vp.area) {
      const left = Math.ceil((S.alert.until - t) / 1000);
      this.alertMark.setText('✚ ' + S.alert.name + ' · ' + left).setPosition(S.alert.x, S.alert.y - 22).setVisible(true);
    } else this.alertMark.setVisible(false);

    drawDarkness(this, level);
    drawGlows(this, level, vp, time);
    FX.update(time, {
      level, vpArea: vp.area, cam: this.cameras.main, event: S.event, lit: S.lit, fires: S.needs.on ? S.fires : null, dying: !!S.dying, phase: S.phase,
      rest: S.needs.sleepOn && S.alive && !S.needs.sleeping ? S.needs.r : 100, me: vp
    });
    FX.drawVotes(S.votes, ents, S.clock && S.clock.phase === 'vote' && vp.area === 0);
    MUS.update(musicState(t));
    UI.frame(t, area);
    if (lastArea !== area) {
      if (lastArea !== null && lastArea >= 0 && area >= 0) SND.play('door');
      lastArea = area;
      UI.onArea(area);
    }
  }

  /* ------------------------------------------------------------------ indulás */

  const UI = window.FALU_UI({
    send: sendMsg,
    leave,
    toast,
    saveLook(look) { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); },
    serverNow,
    log: text => logLine(null, text)
  });

  const k = new URLSearchParams(location.search).get('k');
  if (session && (!k || k.toUpperCase() === session.code)) startGame();
  else if (k) joinRoom(k.toUpperCase());
  else location.href = '/falu/';
})();
