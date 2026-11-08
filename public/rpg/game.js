/* Holdkóros Vidék – kliens. A szerver hitelesít mindent; a kliens csak rajzol, előre jelzi a saját
   mozgást, és bemenetet küld. (docs/rpg/08 4.2) */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = RPG_L.t;
  const S = RPG_ART.S;
  const BLOCK = new Set(['T', 'w', 'r', '#', '|', 'x']);
  const SLOW = { '~': 0.6 };
  const PLAYER_R = 0.4;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  let ws = null, scene = null, map = null, me = null, myId = null, dev = false;
  let selCls = 'vasgyam';
  const ents = new Map();          // id → { kind, spr, ..., tx, ty }
  const meta = new Map();          // id → statikus adat (név, szint, kinézet)
  let self = { hp: 1, hpMax: 1, res: 0, sta: 100, cds: {}, down: 0, stun: 0 };
  let world = { dark: 0, fc: 0, ex: 0 };
  let pred = null;                 // saját előrejelzett pozíció
  let lastSwing = 0;
  let boss = null;
  let npcOpen = false;

  /* ------------------------------------------------------------ szöveg */

  function applyLang() {
    document.documentElement.lang = RPG_L.lang;
    $('ttl').textContent = T('title'); $('subttl').textContent = T('subtitle');
    $('charsTitle').textContent = T('chars'); $('btnNew').textContent = T('new_char');
    $('newTitle').textContent = T('new_char'); $('lblName').textContent = T('name');
    $('btnCancel').textContent = T('cancel'); $('btnCreate').textContent = T('create');
    $('toHub').textContent = T('to_hub'); $('btnLang').textContent = T('lang');
    $('invTitle').textContent = T('inv'); $('bagTitle').textContent = T('bag'); $('statTitle').textContent = T('stats_title');
    $('npcTitle').textContent = T('npc.kovacs'); $('npcText').textContent = T('npc_hello');
    $('downTitle').textContent = T('down_title'); $('downSub').textContent = T('down_sub'); $('btnRespawn').textContent = T('respawn');
    $('help').textContent = T('help'); $('chatIn').placeholder = T('chat_ph');
    document.title = T('title') + ' — Vérfarkas';
    renderClassPick();
    if (me) { renderHud(); renderInv(); renderStats(); buildAbilities(); }
  }
  $('btnLang').onclick = () => { RPG_L.set(RPG_L.lang === 'hu' ? 'en' : 'hu'); applyLang(); if (ws) send({ t: 'lang', v: RPG_L.lang }); if (lastChars) renderChars(lastChars); };

  function toast(text) {
    const t = el('div', 'toast', esc(text));
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 3300);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  }
  let bannerTimer = 0;
  function banner(title, sub, ms) {
    $('bannerT').textContent = title; $('bannerS').textContent = sub || '';
    $('banner').hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { $('banner').hidden = true; }, ms || 2600);
  }

  /* ------------------------------------------------------------ indulás */

  async function boot() {
    applyLang();
    $('frontMsg').textContent = T('loading');
    try {
      const r = await fetch('/api/rpg'); const j = await r.json();
      if (!j.enabled) { $('frontMsg').textContent = T('disabled'); return; }
      const m = await fetch('/api/me');
      if (!m.ok) { $('frontMsg').textContent = T('need_login'); return; }
    } catch (e) { $('frontMsg').textContent = T('disconnected'); return; }
    connect();
  }

  function connect() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/rpg');
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } onMsg(m); };
    ws.onclose = e => {
      if (e.code === 4001) { $('frontMsg').textContent = T('need_login'); showFront(); return; }
      if (e.code === 4000) return;
      toast(T('disconnected'));
      setTimeout(() => { if (myId) { const id = myId; connect(); reconnectTo = id; } else connect(); }, 1500);
    };
  }
  let reconnectTo = null;
  const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

  function showFront() { $('front').hidden = false; $('hud').hidden = true; }

  /* --------------------------------------------------- karakterválasztó */

  let lastChars = null;
  function renderChars(m) {
    lastChars = m;
    $('frontMsg').textContent = '';
    $('charList').hidden = false; $('newChar').hidden = true;
    const box = $('chars'); box.innerHTML = '';
    for (const c of m.list) {
      const row = el('div', 'char');
      row.innerHTML = '<div class="grow"><b>' + esc(c.name) + '</b><div class="muted">' + esc(T('classes.' + c.cls)[0]) + ' · ' + c.level + '. ' + esc(T('level')) + ' · ' + esc(T('zones.' + c.zone)) + '</div></div>';
      const del = el('button', 'btn ghost small', esc(T('del')));
      del.onclick = () => { if (confirm(T('del_confirm'))) send({ t: 'del', id: c.id }); };
      const play = el('button', 'btn', esc(T('play')));
      play.onclick = () => startPlay(c.id);
      row.append(del, play);
      box.appendChild(row);
    }
    $('slotsLeft').textContent = T('slots_left', m.list.length, m.max);
    $('btnNew').disabled = m.list.length >= m.max;
    classesPlayable = m.classes || classesPlayable;
    if (m.created) startPlay(m.created);
  }
  let classesPlayable = { vasgyam: true };
  function renderClassPick() {
    const box = $('classPick'); box.innerHTML = '';
    for (const k of ['vasgyam', 'hajnalvadasz', 'garaboncias', 'taltos', 'arnyjaro', 'holdkoros']) {
      const [n, d] = T('classes.' + k);
      const ok = classesPlayable[k];
      const c = el('div', 'cls' + (k === selCls ? ' on' : '') + (ok ? '' : ' off'), '<b>' + esc(n) + '</b><small>' + esc(ok ? d : T('soon')) + '</small>');
      if (ok) c.onclick = () => { selCls = k; renderClassPick(); };
      box.appendChild(c);
    }
  }
  $('btnNew').onclick = () => { $('charList').hidden = true; $('newChar').hidden = false; renderClassPick(); $('newName').focus(); };
  $('btnCancel').onclick = () => { $('newChar').hidden = true; $('charList').hidden = false; };
  $('newChar').onsubmit = e => { e.preventDefault(); send({ t: 'create', name: $('newName').value.trim(), cls: selCls }); };
  function startPlay(id) { send({ t: 'play', id, lang: RPG_L.lang }); }

  /* ------------------------------------------------------------ üzenetek */

  function onMsg(m) {
    switch (m.t) {
      case 'hello': dev = !!m.dev; if (dev) window.RPG_DEV = { send, state: () => ({ map: map && map.key, bossRoom: map && map.bossRoom, pred, me: me && { level: me.level, xp: me.xp, silver: me.silver }, world, self, mobs: [...ents.values()].filter(e => e.kind === 'm').map(e => ({ x: e.x, y: e.y, k: (meta.get(e.id) || {}).k, hp: e.hp })), cam: scene && { zoom: scene.cameras.main.zoom, x: scene.cameras.main.worldView.x, y: scene.cameras.main.worldView.y } }) }; if (reconnectTo) { startPlay(reconnectTo); reconnectTo = null; } else send({ t: 'chars' }); break;
      case 'chars': renderChars(m); break;
      case 'enter': enter(m); break;
      case 'me': me = m; renderHud(); renderInv(); renderStats(); buildAbilities(); break;
      case 's': snapshot(m); break;
      case 'tp': if (pred) { pred.x = m.x; pred.y = m.y; } break;
      case 'msg': {
        const txt = T(m.k, ...(m.a || []));
        if (!myId) $('frontMsg').textContent = txt; else toast(txt);
        if (m.k === 'replaced') { myId = null; showFront(); }
        break;
      }
      case 'npc': npcOpen = true; openPanel('npcPanel'); renderNpc(); break;
      case 'leave': location.href = m.to; break;
      case 'chat': chatLine(m.n, m.m); break;
    }
  }

  /* --------------------------------------------------------- belépés */

  function enter(m) {
    map = m; myId = m.me;
    pred = { x: m.x, y: m.y };
    $('front').hidden = true; $('hud').hidden = false;
    $('hZone').textContent = T('zones.' + m.key.split('#')[0]);
    boss = null; $('bossBar').hidden = true;
    if (!scene) startPhaser(); else { scene.buildWorld(); send({ t: 'ready' }); }
    drawMinimapBase();
  }

  function startPhaser() {
    const config = {
      type: Phaser.AUTO, parent: 'game', backgroundColor: '#0b0a0e', pixelArt: true,
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      scene: { create() { scene = this; setupScene(this); } }
    };
    new Phaser.Game(config);
  }

  /* ------------------------------------------------------------- jelenet */

  let keys, layerFx, gTele, gFx, gFog, gDark, gRing, shadowG;
  function setupScene(sc) {
    RPG_ART.build(sc);
    sc.cameras.main.setZoom(2);
    sc.input.mouse.disableContextMenu();
    keys = sc.input.keyboard.addKeys('W,A,S,D,Q,E,R,G,I,C,SPACE,ENTER,ESC,UP,DOWN,LEFT,RIGHT');
    sc.input.keyboard.on('keydown', onKey);
    sc.input.keyboard.on('keyup', ev => { if (ev.code === 'KeyG') gHeld = false; });
    sc.buildWorld = () => buildWorld(sc);
    sc.events.on('update', (t, dt) => update(sc, t, dt));
    buildWorld(sc);
    buildAbilities();
    renderHud();
    send({ t: 'ready' });
  }

  let worldObjs = [];
  function buildWorld(sc) {
    for (const o of worldObjs) o.destroy();
    worldObjs = [];
    for (const e of ents.values()) destroyEnt(e);
    ents.clear(); meta.clear();
    const W = map.w, H = map.h, rows = map.rows;
    // A talaj 32×32-es darabokban RenderTexture-ökbe (a nagy pálya egy textúrában túl nagy lenne)
    const CH = 32;
    for (let cy = 0; cy < H; cy += CH) for (let cx = 0; cx < W; cx += CH) {
      const w = Math.min(CH, W - cx), h = Math.min(CH, H - cy);
      const rt = sc.add.renderTexture(cx * S, cy * S, w * S, h * S).setOrigin(0).setDepth(-1000);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = rows[cy + y][cx + x];
        const v = Math.floor(RPG_ART.hash(cx + x, cy + y, 5) * 4);
        rt.drawFrame('t_' + c + v, undefined, x * S, y * S);
      }
      worldObjs.push(rt);
    }
    // Fák (a lombkorona a figurák fölé lóghat: y szerinti mélység)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (rows[y][x] !== 'T') continue;
      // A szélső, teljesen benőtt erdőben csak minden második fát rajzoljuk (teljesítmény), sűrűbbnek hat úgyis.
      const edge = x < 2 || y < 2 || x > W - 3 || y > H - 3;
      if (edge && (x + y) % 2) continue;
      const v = Math.floor(RPG_ART.hash(x, y, 9) * 3);
      const t = sc.add.image(x * S + 16, y * S + 30, 'o_tree' + v).setOrigin(0.5, 1).setDepth(y * S + 30);
      t.tileY = y; t.tileX = x;
      worldObjs.push(t);
    }
    if (map.portal) worldObjs.push(sc.add.image(map.portal.x * S, map.portal.y * S + 14, 'o_portal').setOrigin(0.5, 1).setDepth(map.portal.y * S + 14));
    if (map.dungeon) worldObjs.push(sc.add.image(map.dungeon.x * S, map.dungeon.y * S + 26, 'o_cave').setOrigin(0.5, 1).setDepth(map.dungeon.y * S - 20));
    if (map.exit) worldObjs.push(sc.add.image(map.exit.x * S, map.exit.y * S + 14, 'o_portal').setOrigin(0.5, 1).setDepth(map.exit.y * S + 14).setScale(0.7));
    lampSprites = {};
    for (const l of map.lamps || []) {
      const s = sc.add.image(l.x * S, l.y * S + 8, 'o_lamp0').setOrigin(0.5, 1).setDepth(l.y * S + 8);
      lampSprites[l.id] = s; worldObjs.push(s);
    }
    setLamp(map.lamp);
    for (const n of map.npcs || []) {
      worldObjs.push(sc.add.image(n.x * S + 22, n.y * S + 10, 'o_anvil').setOrigin(0.5, 1).setDepth(n.y * S + 10));
      const s = sc.add.sprite(n.x * S, n.y * S + 12, 'c_kovacs0').setOrigin(0.5, 1).setDepth(n.y * S + 12);
      s.npcAnim = true; worldObjs.push(s);
      const lbl = sc.add.text(n.x * S, n.y * S - 22, T('npc.' + n.id), { fontFamily: 'Alegreya Sans', fontSize: '10px', color: '#f0e0a0', stroke: '#000', strokeThickness: 3, resolution: 2 }).setOrigin(0.5).setDepth(99999);
      worldObjs.push(lbl);
    }
    // Ködfoltok: lassan hullámzó, áttetsző foltok
    fogBlobs = [];
    for (const f of map.fog || []) for (let i = 0; i < f.r * 2; i++) {
      const a = RPG_ART.hash(i, f.x, 3) * 6.28, r = RPG_ART.hash(i, f.y, 4) * f.r;
      const g = sc.add.ellipse((f.x + Math.cos(a) * r) * S, (f.y + Math.sin(a) * r) * S, S * 4, S * 2.4, 0xdde6ee, 0.18).setDepth(90000);
      g.ph = RPG_ART.hash(i, 1, 7) * 6.28; fogBlobs.push(g); worldObjs.push(g);
    }
    gTele = sc.add.graphics().setDepth(-500); worldObjs.push(gTele);
    shadowG = sc.add.graphics().setDepth(-400); worldObjs.push(shadowG);
    gFx = sc.add.graphics().setDepth(95000); worldObjs.push(gFx);
    gRing = sc.add.graphics().setDepth(96000); worldObjs.push(gRing);
    gDark = sc.add.graphics().setDepth(97000).setScrollFactor(0); worldObjs.push(gDark);
    exitSprite = null;
    sc.cameras.main.setBounds(0, 0, W * S, H * S);
    teles = []; floats = []; fxs = [];
  }
  let lampSprites = {}, fogBlobs = [], exitSprite = null;
  function setLamp(id) {
    for (const [k, s] of Object.entries(lampSprites)) s.setTexture(k === id ? 'o_lamp1' : 'o_lamp0');
  }

  /* --------------------------------------------------------- entitások */

  function makeEnt(sc, kind, id, m) {
    const e = { kind, id, tx: 0, ty: 0, x: 0, y: 0, ang: 0, hp: 100, flags: 0, seenAt: 0, frame: 0, walkT: 0 };
    if (kind === 'p') {
      e.spr = sc.add.sprite(0, 0, 'c_knight0').setOrigin(0.5, 0.94);
      e.shield = sc.add.image(0, 0, 'o_pajzs').setOrigin(0.5);
      e.weapon = sc.add.image(0, 0, 'w_kard').setOrigin(0.1, 0.5);
      e.label = sc.add.text(0, 0, '', { fontFamily: 'Alegreya Sans', fontSize: '10px', color: '#ffffff', stroke: '#000', strokeThickness: 3, resolution: 2 }).setOrigin(0.5, 1);
      e.hpBar = sc.add.graphics();
    } else if (kind === 'm') {
      const s = m && m.s ? m.s : 'kutya';
      e.sprKey = 'c_' + s;
      e.spr = sc.add.sprite(0, 0, e.sprKey + '0').setOrigin(0.5, 0.94);
      e.label = sc.add.text(0, 0, '', { fontFamily: 'Alegreya Sans', fontSize: '9px', color: '#ffffff', stroke: '#000', strokeThickness: 3, resolution: 2 }).setOrigin(0.5, 1);
      e.hpBar = sc.add.graphics();
      e.rad = (m && m.rad) || 0.4;
    } else if (kind === 'x') {
      e.spr = sc.add.image(0, 0, 'x_lapi_feny');
    } else if (kind === 'l') {
      e.spr = sc.add.image(0, 0, 'o_loot').setOrigin(0.5, 0.8);
      e.glow = sc.add.ellipse(0, 0, 26, 12, 0xffffff, 0.35);
    }
    return e;
  }
  function destroyEnt(e) { for (const k of ['spr', 'shield', 'weapon', 'label', 'hpBar', 'glow']) if (e[k]) e[k].destroy(); }

  const RCOL = [0, 0x9a9a9a, 0xe8e8e8, 0x5ccf5c, 0x4f8fff, 0xb25cff, 0xf2b830, 0x9fd8ff];

  function snapshot(m) {
    if (!scene || !map) return;
    const seen = new Set();
    for (const a of m.e) {
      const [kind, id] = a;
      seen.add(id);
      let e = ents.get(id);
      if (kind === 'p' || kind === 'm') { const md = a[kind === 'p' ? 8 : 7]; if (md && typeof md === 'object') meta.set(id, md); }
      if (!e) { e = makeEnt(scene, kind, id, meta.get(id)); ents.set(id, e); e.x = a[2]; e.y = a[3]; if (kind === 'x') e.px = a[2], e.py = a[3]; }
      e.tx = a[2]; e.ty = a[3];
      // Ha a statikus adat később érkezett, mint az entitás (pl. újracsatlakozáskor), most frissítjük a kinézetet.
      if (kind === 'm') { const md = meta.get(id); if (md && e.sprKey !== 'c_' + md.s) { e.sprKey = 'c_' + md.s; e.rad = md.rad || 0.4; } }
      if (kind === 'p') { e.ang = a[4]; e.hp = a[5]; e.flags = a[6]; if (a[7] && a[7] !== e.swingAt) { e.swingAt = a[7]; e.swingLocal = performance.now(); } }
      else if (kind === 'm') { e.ang = a[4]; e.hp = a[5]; e.flags = a[6]; }
      else if (kind === 'x') { e.ptype = a[4]; const key = 'x_' + a[4]; if (e.spr.texture.key !== key && scene.textures.exists(key)) e.spr.setTexture(key); }
      else if (kind === 'l') { e.rar = a[4]; e.glow.fillColor = RCOL[a[4]] || 0xffffff; }
    }
    for (const [id, e] of ents) if (!seen.has(id)) { destroyEnt(e); ents.delete(id); }
    const s = m.me;
    self = { hp: s[0], hpMax: s[1], res: s[2], sta: s[3], cds: s[4], down: s[5], stun: s[6], reviving: s[7] };
    world = m.w;
    if (m.ev) for (const ev of m.ev) onEvent(ev);
    renderBars();
  }

  /* ------------------------------------------------------------ események */

  let teles = [], floats = [], fxs = [];
  function onEvent(ev) {
    const now = performance.now();
    switch (ev.t) {
      case 'd': floatText(ev.x, ev.y, String(ev.v), ev.to === 'p' ? (ev.b ? '#a0b8ff' : ev.id === myId ? '#ff6050' : '#ffa090') : ev.c ? '#ffe060' : '#ffffff', ev.c ? 14 : 10); break;
      case 'miss': floatText(ev.x, ev.y, T('dodged'), '#a0d0ff', 9); break;
      case 'tg': teles.push(Object.assign({ at: now }, ev)); break;
      case 'gain': if (ev.id === myId) { floatText(ev.x, ev.y - 0.5, '+' + ev.xp + ' XP', '#c8b0ff', 9); floatText(ev.x, ev.y - 0.9, '+' + ev.s, '#d8dde6', 9); } break;
      case 'lvl': if (ev.id === myId) banner(T('level_up', ev.l), T('level_up_sub'), 3000); fxs.push({ k: 'lvl', id: ev.id, at: now }); break;
      case 'die': { const e = ents.get(ev.id); if (e) fxs.push({ k: 'puff', x: e.x, y: e.y, at: now }); break; }
      case 'fx': fxs.push(Object.assign({ at: now }, ev)); if (ev.k === 'lamp') setLamp(nearestLamp(ev.x, ev.y)); break;
      case 'stun': fxs.push({ k: 'stun', id: ev.id, at: now, ms: ev.ms }); break;
      case 'kib': if (ev.id === myId) toast(T('kib')); break;
      case 'phase': if (ev.p === 2) banner(T('mobs.kodanya'), T('boss_phase2'), 3200); if (ev.p === 3) banner(T('mobs.kodanya'), T('boss_phase3'), 3200); break;
      case 'boss': boss = { id: ev.id, k: ev.k }; $('bossBar').hidden = false; $('bossName').textContent = T('mobs.' + ev.k); break;
      case 'won': banner(T('boss_won'), T('boss_won_sub'), 4000); boss = null; $('bossBar').hidden = true; break;
      case 'down': if (ev.id === myId) $('downOverlay').hidden = false; break;
      case 'up': if (ev.id === myId) { $('downOverlay').hidden = true; if (ev.x != null && pred) { pred.x = ev.x; pred.y = ev.y; } } break;
    }
  }
  function nearestLamp(x, y) { let b = null, bd = 1e9; for (const l of map.lamps || []) { const d = (l.x - x) ** 2 + (l.y - y) ** 2; if (d < bd) { bd = d; b = l.id; } } return b; }

  function floatText(x, y, text, color, size, sub) {
    const t = scene.add.text(x * S, y * S, text, { fontFamily: 'Alegreya Sans', fontStyle: '700', fontSize: size + 'px', color, stroke: '#000', strokeThickness: 3, resolution: 2 }).setOrigin(0.5).setDepth(99990);
    floats.push({ t, at: performance.now(), vx: (Math.random() - 0.5) * 10 });
  }

  /* ------------------------------------------------------------- bemenet */

  let gHeld = false, chatting = false;
  function onKey(ev) {
    if (chatting) return;
    const k = ev.code;
    if (k === 'Enter') { openChat(); return; }
    if (!myId) return;
    if (k === 'KeyI') togglePanel('invPanel');
    else if (k === 'KeyC') togglePanel('statPanel');
    else if (k === 'Escape') closeAll();
    else if (k === 'KeyQ') cast('q');
    else if (k === 'KeyE') cast('e');
    else if (k === 'KeyR') cast('r');
    else if (k === 'Space') cast('roll');
    else if (k === 'KeyG') { if (!gHeld) { gHeld = true; send({ t: 'use' }); } }
  }
  function cast(k) {
    if (self.down) return;
    send({ t: 'cast', k, ang: aimAng() });
    if (k === 'roll' && pred && self.sta >= 40 && !predRoll) {
      // Saját gurulás előrejelzése (a szerver ugyanígy számol: 2 mező, 0,4 s)
      const mv = moveVec(); const a = mv.len ? Math.atan2(mv.y, mv.x) : aimAng();
      predRoll = { t0: performance.now(), vx: Math.cos(a) * 5, vy: Math.sin(a) * 5 };
    }
    if (k === 'q' && me && me.level >= me.unlock.q && !(self.cds.q > 0) && self.res >= 25) predDash = { t0: performance.now(), a: aimAng(), left: 2 };
  }
  let predRoll = null, predDash = null;

  function aimAng() {
    if (!scene || !pred) return 0;
    const p = scene.input.activePointer, cam = scene.cameras.main;
    const wp = cam.getWorldPoint(p.x, p.y);
    return Math.atan2(wp.y - pred.y * S, wp.x - pred.x * S);
  }
  function moveVec() {
    if (chatting || !keys) return { x: 0, y: 0, len: 0 };
    const x = (keys.D.isDown || keys.RIGHT.isDown ? 1 : 0) - (keys.A.isDown || keys.LEFT.isDown ? 1 : 0);
    const y = (keys.S.isDown || keys.DOWN.isDown ? 1 : 0) - (keys.W.isDown || keys.UP.isDown ? 1 : 0);
    return { x, y, len: Math.hypot(x, y) };
  }
  function buttons() {
    if (!scene || panelOpen()) return 0;
    const p = scene.input.activePointer;
    return (p.leftButtonDown() ? 1 : 0) | (p.rightButtonDown() ? 2 : 0);
  }

  /* ------------------------------------------------------- kliens-ütközés */

  const tileAt = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return ty < 0 || tx < 0 || ty >= map.h || tx >= map.w ? 'x' : map.rows[ty][tx]; };
  const solid = (x, y) => BLOCK.has(tileAt(x, y));
  function free(x, y, r) { for (const [dx, dy] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) if (solid(x + dx, y + dy)) return false; return true; }
  function moveP(p, dx, dy) {
    if (dx && free(p.x + dx, p.y, PLAYER_R)) p.x += dx;
    if (dy && free(p.x, p.y + dy, PLAYER_R)) p.y += dy;
    // A szerverrel azonosan: szörnybe nem lehet belesétálni (a gurulás átvisz rajta)
    if (predRoll) return;
    for (const e of ents.values()) {
      if (e.kind !== 'm') continue;
      const rr = PLAYER_R + (e.rad || 0.4), q = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
      if (q < rr * rr && q > 1e-6) { const d = Math.sqrt(q), k = (rr - d) / d, nx = p.x + (p.x - e.x) * k, ny = p.y + (p.y - e.y) * k; if (free(nx, ny, PLAYER_R)) { p.x = nx; p.y = ny; } }
    }
  }

  /* -------------------------------------------------------------- frissítés */

  let sendAcc = 0, lastAng = 0;
  function update(sc, t, dt) {
    if (!map || !pred || !me) return;
    const sec = Math.min(0.05, dt / 1000);
    const now = performance.now();
    // Bemenet küldése 20 Hz-en
    const mv = moveVec();
    sendAcc += dt;
    const ang = aimAng();
    if (sendAcc >= 50) { sendAcc = 0; send({ t: 'in', mx: mv.x, my: mv.y, ang: +ang.toFixed(3), b: buttons() }); }
    // Saját mozgás előrejelzése
    const blocking = (buttons() & 2) && me.d.shield && self.sta > 0;
    const server = ents.get(myId);
    if (!self.down && !self.stun) {
      if (predRoll) {
        const k = (now - predRoll.t0) / 400;
        if (k >= 1) predRoll = null; else moveP(pred, predRoll.vx * sec, predRoll.vy * sec);
      } else if (predDash) {
        const step = 10 * sec; moveP(pred, Math.cos(predDash.a) * step, Math.sin(predDash.a) * step); predDash.left -= step;
        if (predDash.left <= 0) predDash = null;
      } else if (mv.len) {
        let sp = me.d.move * (SLOW[tileAt(pred.x, pred.y)] || 1);
        if (blocking) sp *= 0.5;
        let d = Math.atan2(mv.y, mv.x) - ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        if (Math.abs(d) > 2 * Math.PI / 3) sp *= 0.8;
        moveP(pred, mv.x / mv.len * sp * sec, mv.y / mv.len * sp * sec);
      }
    }
    // Egyeztetés a szerverrel: kis eltérésnél finoman húzzuk, nagynál ugrunk
    if (server) {
      const dx = server.tx - pred.x, dy = server.ty - pred.y, dd = Math.hypot(dx, dy);
      if (dd > 1.6) { pred.x = server.tx; pred.y = server.ty; }
      else if (!mv.len && !predRoll && !predDash) { pred.x += dx * 0.2; pred.y += dy * 0.2; }
      else { pred.x += dx * 0.04; pred.y += dy * 0.04; }
    }
    // Entitások rajzolása
    shadowG.clear();
    for (const e of ents.values()) drawEnt(sc, e, sec, now, ang);
    // Kamera
    const cam = sc.cameras.main;
    cam.centerOn(pred.x * S, pred.y * S);
    drawTeles(now);
    drawFx(now);
    drawFloats(now, sec);
    drawWorldFx(sc, now);
    // Fák áttetszővé válnak, ha mögöttük állsz
    for (const o of worldObjs) if (o.tileY != null) {
      const near = Math.abs(o.tileX + 0.5 - pred.x) < 1.6 && pred.y < o.tileY + 0.4 && pred.y > o.tileY - 1.8;
      o.setAlpha(near ? 0.45 : 1);
    }
    for (const f of fogBlobs) { f.x += Math.sin(now / 3000 + f.ph) * 0.08; f.setAlpha(0.14 + 0.06 * Math.sin(now / 2000 + f.ph)); }
    for (const o of worldObjs) if (o.npcAnim) o.setTexture('c_kovacs' + (Math.floor(now / 600) % 2));
    updatePrompt();
    drawMinimap();
    if (self.down) $('downTimer').textContent = T('respawn_in', Math.ceil(self.down / 1000));
    renderCooldowns(now);
  }

  function drawEnt(sc, e, sec, now, ang) {
    const isMe = e.id === myId;
    if (isMe) { e.x = pred.x; e.y = pred.y; e.ang = ang; }
    else if (e.kind === 'x') { e.x += (e.tx - e.x) * Math.min(1, sec * 18); e.y += (e.ty - e.y) * Math.min(1, sec * 18); }
    else { const k = Math.min(1, sec * 12); const ox = e.x, oy = e.y; e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.moving = Math.hypot(e.x - ox, e.y - oy) > 0.004; }
    if (isMe) { const mv = moveVec(); e.moving = mv.len > 0; }
    const px = e.x * S, py = e.y * S;
    if (e.moving) { e.walkT += sec; if (e.walkT > 0.16) { e.walkT = 0; e.frame ^= 1; } }
    if (e.kind === 'p') {
      const down = e.flags & 4;
      e.spr.setTexture('c_knight' + (e.moving ? e.frame : 0)).setPosition(px, py).setDepth(py);
      e.spr.setFlipX(Math.cos(e.ang) < 0);
      e.spr.setAngle(down ? 90 : 0).setAlpha(down ? 0.6 : (e.flags & 2) ? 0.7 : 1);
      const md = meta.get(e.id) || {};
      const look = md.g || {};
      const wkey = look.w && sc.textures.exists(look.w[0]) ? look.w[0] : 'w_kard';
      e.weapon.setTexture(wkey);
      // Lendítés: az ütés pillanatától 200 ms alatt végigsöpör a célzás körül
      let sw = 0;
      const since = isMe ? now - lastSwingLocal(e) : now - (e.swingLocal || 0);
      if (since < 220) sw = -1.1 + 2.2 * (since / 220);
      const wa = e.ang + sw;
      e.weapon.setPosition(px + Math.cos(e.ang) * 4, py - 12 + Math.sin(e.ang) * 3).setRotation(wa).setDepth(py + (Math.sin(e.ang) > 0 ? 2 : -2)).setVisible(!down);
      const blocking = e.flags & 1;
      const sa = blocking ? e.ang : e.ang + (Math.cos(e.ang) < 0 ? -1.4 : 1.4);
      e.shield.setVisible(!!look.o && !down).setPosition(px + Math.cos(sa) * (blocking ? 11 : 8), py - 10 + Math.sin(sa) * (blocking ? 8 : 5)).setDepth(py + (Math.sin(sa) > -0.2 ? 3 : -3)).setScale(blocking ? 1.15 : 0.9);
      e.label.setText((md.n || '') + (md.l ? '  ' + md.l : '')).setPosition(px, py - 34).setDepth(99980).setColor(isMe ? '#f0e0a0' : '#ffffff');
      e.hpBar.clear();
      if (!isMe) { e.hpBar.fillStyle(0x000000, 0.7).fillRect(px - 12, py - 33, 24, 3).fillStyle(0x6ad04a, 1).fillRect(px - 12, py - 33, 24 * e.hp / 100, 3); e.hpBar.setDepth(99979); }
      if (e.flags & 8) e.spr.setTint(0xb0b0ff); else e.spr.clearTint();
    } else if (e.kind === 'm') {
      const md = meta.get(e.id) || {};
      const hidden = e.flags & 4, asleep = e.flags & 8, elite = e.flags & 16;
      const floaty = md.s === 'lapi_feny' ? Math.sin(now / 300 + e.x) * 3 : 0;
      e.spr.setTexture(e.sprKey + (e.moving || md.s === 'lapi_feny' || md.s === 'kodanya' ? (Math.floor(now / 220) % 2) : 0)).setPosition(px, py + floaty).setDepth(py);
      e.spr.setFlipX(Math.cos(e.ang) < 0);
      e.spr.setAlpha(hidden ? 0.12 : md.cp ? 0.82 : 1);
      if (e.flags & 1) e.spr.setTint(0xffd0d0); else if (e.flags & 2) e.spr.setTint(0xb0b0ff); else if (elite) e.spr.setTint(0xffe8a0); else e.spr.clearTint();
      if (asleep) e.spr.setAngle(0);
      // Az igazi Ködanyának van árnyéka, a másolatoknak nincs (08 1.3)
      if (md.s !== 'lapi_feny' && !md.cp && !hidden) shadowG.fillStyle(0x000000, 0.32).fillEllipse(px, py, (md.rad || 0.4) * S * 1.6, (md.rad || 0.4) * S * 0.5);
      const name = T('mobs.' + md.k) + (elite ? ' (' + T('elite') + ')' : '');
      const show = !hidden && (e.hp < 100 || (e.flags & 32) || Math.hypot(e.x - pred.x, e.y - pred.y) < 5);
      const top = py - (md.s === 'kodanya' ? 74 : md.s === 'szalmabab' ? 40 : 30);
      e.label.setVisible(show).setText(name + ' ' + (md.l || '')).setPosition(px, top - 4).setDepth(99980).setColor(elite ? '#f2d070' : md.r === 'boss' ? '#e0c8ff' : '#f0f0f0');
      e.hpBar.clear();
      if (show) { const w = md.r === 'boss' ? 40 : 24; e.hpBar.fillStyle(0x000000, 0.7).fillRect(px - w / 2, top, w, 3).fillStyle(0xd04030, 1).fillRect(px - w / 2, top, w * e.hp / 100, 3).setDepth(99979); }
      if (boss && boss.id === e.id) $('bossFill').style.width = e.hp + '%';
    } else if (e.kind === 'x') {
      e.spr.setPosition(px, py).setDepth(py + 5);
      if (e.ptype === 'lanc') { e.spr.setRotation(Math.atan2(e.ty - (e.py || e.ty), e.tx - (e.px || e.tx))); }
      e.px = e.tx; e.py = e.ty;
    } else if (e.kind === 'l') {
      e.spr.setPosition(px, py).setDepth(py);
      e.glow.setPosition(px, py + 3).setDepth(py - 1).setAlpha(0.25 + 0.15 * Math.sin(now / 250));
    }
  }
  function lastSwingLocal(e) { return e.swingLocal || 0; }

  /** Telegráfok: kitöltődő alakzat a jelzés idejére (06 3.3) */
  function drawTeles(now) {
    gTele.clear();
    teles = teles.filter(t => now - t.at < t.ms + 80);
    for (const t of teles) {
      const k = Math.min(1, (now - t.at) / t.ms);
      const x = t.x * S, y = t.y * S, r = t.r * S;
      const col = 0xe04030;
      if (t.k === 'melee') {
        const half = (t.arc / 2) * Math.PI / 180;
        gTele.fillStyle(col, 0.16).slice(x, y, r + 8, t.a - half, t.a + half).fillPath();
        gTele.fillStyle(col, 0.32).slice(x, y, (r + 8) * k, t.a - half, t.a + half).fillPath();
      } else if (t.k === 'nova') {
        gTele.fillStyle(col, 0.14).fillCircle(x, y, r + 8); gTele.fillStyle(col, 0.3).fillCircle(x, y, (r + 8) * k);
      } else if (t.k === 'pounce' || t.k === 'charge' || t.k === 'blink') {
        const tx = t.tx != null ? t.tx * S : x + Math.cos(t.a) * r, ty = t.ty != null ? t.ty * S : y + Math.sin(t.a) * r;
        const a = Math.atan2(ty - y, tx - x), len = t.k === 'charge' ? r : Math.hypot(tx - x, ty - y);
        const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
        gTele.lineStyle(14, col, 0.18).lineBetween(x, y, ex, ey);
        gTele.lineStyle(14, col, 0.35).lineBetween(x, y, x + (ex - x) * k, y + (ey - y) * k);
        if (t.k === 'blink') gTele.fillStyle(col, 0.3).fillCircle(tx, ty, 14 * k);
      } else if (t.k === 'projectile') {
        gTele.fillStyle(0x80c0ff, 0.5).fillCircle(x, y - 10, 4 + 6 * k);
      }
    }
  }

  function drawFx(now) {
    gFx.clear();
    fxs = fxs.filter(f => now - f.at < 600);
    for (const f of fxs) {
      const k = (now - f.at) / 600;
      if (f.k === 'nova') { gFx.lineStyle(3, 0xcfe0ff, 1 - k).strokeCircle(f.x * S, f.y * S, f.r * S * (0.5 + k * 0.6)); }
      else if (f.k === 'puff') { gFx.fillStyle(0xcccccc, 0.5 * (1 - k)).fillCircle(f.x * S, f.y * S - 10, 6 + 14 * k); }
      else if (f.k === 'chain') { gFx.lineStyle(2, 0xc3c8d0, 1 - k).lineBetween(f.x * S, f.y * S - 10, f.tx * S, f.ty * S - 10); }
      else if (f.k === 'kod' || f.k === 'blink') { gFx.fillStyle(0xdde6ee, 0.5 * (1 - k)).fillCircle(f.x * S, f.y * S - 16, 20 + 30 * k); }
      else if (f.k === 'lamp') { gFx.fillStyle(0x9fe0ff, 0.5 * (1 - k)).fillCircle(f.x * S, f.y * S - 20, 10 + 20 * k); }
      else if (f.k === 'stun') { const e = ents.get(f.id); if (e) for (let i = 0; i < 3; i++) { const a = now / 150 + i * 2.1; gFx.fillStyle(0xffe060, 1).fillCircle(e.x * S + Math.cos(a) * 9, e.y * S - 30 + Math.sin(a) * 3, 1.6); } }
      else if (f.k === 'lvl') { const e = ents.get(f.id); if (e) gFx.lineStyle(2, 0xf2d070, 1 - k).strokeCircle(e.x * S, e.y * S - 10, 8 + 30 * k); }
    }
    // Vasbilincs és Pajzsdöfés helyi visszajelzése
    if (predDash) gFx.fillStyle(0xfff0b0, 0.25).fillCircle(pred.x * S, pred.y * S - 10, 14);
  }

  function drawFloats(now, sec) {
    floats = floats.filter(f => { const k = (now - f.at) / 900; if (k >= 1) { f.t.destroy(); return false; } f.t.y -= 22 * sec; f.t.x += f.vx * sec; f.t.setAlpha(1 - k * k); return true; });
  }

  /** Ködanya: köd (2. fázis) és szűkülő kör (3. fázis), plusz a győzelmi kapu. */
  function drawWorldFx(sc, now) {
    const cam = sc.cameras.main;
    gDark.clear();
    if (world.dark) {
      // Sötétség: csak a saját karakter körül látni (a köd a látótávot felezi)
      const cx = (pred.x * S - cam.worldView.x) * cam.zoom, cy = (pred.y * S - cam.worldView.y) * cam.zoom;
      const R = 4.5 * S * cam.zoom, big = Math.max(cam.width, cam.height) * 2;
      gDark.lineStyle(big, 0x0c0f16, 0.86).strokeCircle(cx, cy, R + big / 2);
      gDark.lineStyle(40, 0x0c0f16, 0.45).strokeCircle(cx, cy, R + 10);
    }
    gRing.clear();
    if (world.fc) {
      const [x, y, r] = world.fc;
      gRing.lineStyle(2000, 0xc8d4e8, 0.38).strokeCircle(x * S, y * S, r * S + 1000);
      gRing.lineStyle(3, 0xffffff, 0.7).strokeCircle(x * S, y * S, r * S);
    }
    if (world.ex && !exitSprite) { exitSprite = sc.add.image(world.ex[0] * S, world.ex[1] * S + 14, 'o_portal').setOrigin(0.5, 1).setDepth(world.ex[1] * S + 14); worldObjs.push(exitSprite); }
  }

  /* ---------------------------------------------------------- interakció */

  function interactables() {
    const list = [];
    if (map.portal) list.push({ x: map.portal.x, y: map.portal.y, r: 1.6, k: 'use_portal' });
    if (map.dungeon) list.push({ x: map.dungeon.x, y: map.dungeon.y, r: 2.2, k: 'use_dungeon' });
    if (map.exit) list.push({ x: map.exit.x, y: map.exit.y, r: 1.6, k: 'use_exit' });
    if (world.ex) list.push({ x: world.ex[0], y: world.ex[1], r: 1.6, k: 'use_exit' });
    for (const n of map.npcs || []) list.push({ x: n.x, y: n.y, r: 1.8, k: 'use_npc' });
    for (const e of ents.values()) if (e.kind === 'p' && e.id !== myId && (e.flags & 4)) list.push({ x: e.x, y: e.y, r: 1.5, k: 'use_revive' });
    return list;
  }
  function updatePrompt() {
    const near = interactables().find(o => Math.abs(o.x - pred.x) < o.r && Math.abs(o.y - pred.y) < o.r);
    $('prompt').hidden = !near;
    if (near) $('prompt').textContent = T(near.k);
    if (npcOpen && !(map.npcs || []).some(n => Math.abs(n.x - pred.x) < 2.5 && Math.abs(n.y - pred.y) < 2.5)) { npcOpen = false; $('npcPanel').hidden = true; }
  }

  /* --------------------------------------------------------------- minitérkép */

  let mmBase = null;
  const MMC = { '.': '#3f6a31', ',': '#457537', ':': '#8f7350', f: '#6a5a32', '~': '#3c4d34', T: '#1f3d20', w: '#2f5a7c', r: '#6b6a64', '#': '#4f4943', '|': '#6a4a28', P: '#a8c8ff', D: '#000000',
    _: '#4a4540', x: '#141210', '=': '#3e3a36', B: '#4a4458' };
  function drawMinimapBase() {
    const c = document.createElement('canvas'); c.width = map.w; c.height = map.h;
    const x = c.getContext('2d');
    for (let y = 0; y < map.h; y++) for (let i = 0; i < map.w; i++) { x.fillStyle = MMC[map.rows[y][i]] || '#333'; x.fillRect(i, y, 1, 1); }
    mmBase = c;
  }
  function drawMinimap() {
    const cv = $('minimap'), x = cv.getContext('2d');
    if (!mmBase) return;
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#0b0a0e'; x.fillRect(0, 0, cv.width, cv.height);
    // A saját helyed körüli kivágás
    const vw = 90, vh = 64;
    const sx = Math.max(0, Math.min(map.w - vw, pred.x - vw / 2)), sy = Math.max(0, Math.min(map.h - vh, pred.y - vh / 2));
    x.drawImage(mmBase, sx, sy, Math.min(vw, map.w), Math.min(vh, map.h), 0, 0, cv.width * Math.min(vw, map.w) / vw, cv.height * Math.min(vh, map.h) / vh);
    const kx = cv.width / vw, ky = cv.height / vh;
    for (const e of ents.values()) {
      if (e.kind !== 'm' && e.kind !== 'p') continue;
      x.fillStyle = e.kind === 'p' ? (e.id === myId ? '#ffffff' : '#7ad0ff') : (e.flags & 4) ? 'rgba(0,0,0,0)' : '#e04030';
      x.fillRect((e.x - sx) * kx - 1, (e.y - sy) * ky - 1, e.id === myId ? 3 : 2, e.id === myId ? 3 : 2);
    }
    for (const l of map.lamps || []) { x.fillStyle = '#9fe0ff'; x.fillRect((l.x - sx) * kx - 1, (l.y - sy) * ky - 1, 2, 2); }
  }

  /* -------------------------------------------------------------- HUD */

  function renderHud() {
    if (!me) return;
    $('hName').textContent = me.name + ' · ' + me.level + '. ' + T('level');
    $('hSilver').innerHTML = '<img alt="" src="' + iconUrl('i_silver') + '"> ' + me.silver.toLocaleString(RPG_L.lang) + ' ' + esc(T('silver'));
    $('hFatigue').hidden = !me.fatigue;
    if (me.fatigue) $('hFatigue').textContent = T('fatigue', me.fatigue, me.fatigue * 10);
    $('xpFill').style.width = Math.min(100, 100 * me.xp / me.xpNeed) + '%';
    $('xpText').textContent = me.xp.toLocaleString(RPG_L.lang) + ' / ' + me.xpNeed.toLocaleString(RPG_L.lang) + ' XP';
  }
  function renderBars() {
    $('hpFill').style.width = (100 * Math.max(0, self.hp) / self.hpMax) + '%';
    $('hpText').textContent = Math.max(0, self.hp) + ' / ' + self.hpMax;
    $('resFill').style.width = self.res + '%';
    $('resText').textContent = T('res.vasgyam') + ' ' + self.res;
    $('staFill').style.width = self.sta + '%';
    if (boss) { const b = ents.get(boss.id); if (b) $('bossFill').style.width = b.hp + '%'; }
  }

  const iconUrls = {};
  function iconUrl(key) {
    if (iconUrls[key]) return iconUrls[key];
    if (!scene || !scene.textures.exists(key)) return '';
    return (iconUrls[key] = scene.textures.get(key).getSourceImage().toDataURL());
  }
  const AB_ORDER = ['lmb', 'rmb', 'q', 'e', 'r', 'roll'];
  const AB_COST = { q: 25, e: 20, r: 30 }, AB_CD = { q: 8, e: 12, r: 14 };
  function buildAbilities() {
    if (!scene || !me) return;
    const box = $('abilities'); box.innerHTML = '';
    for (const k of AB_ORDER) {
      const d = el('div', 'ab'); d.id = 'ab_' + k;
      d.innerHTML = '<img alt="" src="' + iconUrl('i_' + k) + '"><span class="k">' + esc(T('keys.' + k)) + '</span><div class="cd" hidden></div>';
      const [n, desc] = T('ab.' + k);
      const lock = me.unlock[k] && me.level < me.unlock[k];
      if (lock) { d.classList.add('locked'); d.dataset.lock = me.unlock[k] + '.'; }
      d.onmouseenter = ev => showTip(ev, '<div class="n">' + esc(n) + '</div><div>' + esc(desc) + '</div>' +
        (AB_COST[k] ? '<div class="muted">' + esc(T('cost', AB_COST[k] + ' ' + T('res.vasgyam'))) + ' · ' + esc(T('cooldown', AB_CD[k])) + '</div>' : '') +
        (lock ? '<div class="bad">' + esc(T('unlock_at', me.unlock[k])) + '</div>' : ''));
      d.onmouseleave = hideTip;
      box.appendChild(d);
    }
  }
  function renderCooldowns(now) {
    if (!me) return;
    for (const k of ['q', 'e', 'r']) {
      const d = $('ab_' + k); if (!d) continue;
      const cd = self.cds[k] || 0, c = d.querySelector('.cd');
      c.hidden = !(cd > 0); if (cd > 0) c.textContent = Math.ceil(cd / 1000);
      d.classList.toggle('poor', self.res < AB_COST[k]);
    }
    const rmb = $('ab_rmb'); if (rmb) rmb.classList.toggle('active', !!((buttons() & 2) && me.d.shield));
    const roll = $('ab_roll'); if (roll) roll.classList.toggle('poor', self.sta < 40);
  }

  /* --------------------------------------------------------------- panelek */

  const panelOpen = () => !$('invPanel').hidden || !$('statPanel').hidden || !$('npcPanel').hidden;
  function togglePanel(id) { $(id).hidden = !$(id).hidden; if (!$(id).hidden) { if (id === 'invPanel') renderInv(); if (id === 'statPanel') renderStats(); } hideTip(); }
  function openPanel(id) { $(id).hidden = false; }
  function closeAll() { for (const id of ['invPanel', 'statPanel', 'npcPanel']) $(id).hidden = true; npcOpen = false; hideTip(); }
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { $(b.dataset.close).hidden = true; if (b.dataset.close === 'npcPanel') npcOpen = false; hideTip(); };

  const ESLOTS = ['fej', 'nyakek', 'kopeny', 'fo_kez', 'mell', 'mellek', 'kesztyu', 'ov', 'nadrag', 'gyuru1', 'csizma', 'gyuru2'];
  function itemTip(it, compare) {
    const name = it.name[RPG_L.lang] || it.name.hu;
    let h = '<div class="n r' + it.rarity + '">' + esc(name) + (it.upg ? ' +' + it.upg : '') + '</div>';
    h += '<div class="muted">' + esc(T('rarity')[it.rarity]) + ' · ' + esc(T('slots.' + it.slot)) + (it.hands === 2 ? ' · ' + esc(T('item.twohand')) : '') + ' · ' + esc(T('item.ilvl', it.ilvl)) + '</div>';
    const s = it.stats;
    if (s.dmg) h += '<div>' + esc(T('item.dmg', s.dmg[0], s.dmg[1])) + ' · ' + esc(T('item.speed', s.speed)) + '</div>';
    if (s.armor != null) h += '<div>' + esc(T('item.armor', s.armor)) + '</div>';
    if (s.block) h += '<div>' + esc(T('item.block', s.block)) + '</div>';
    if (s.hp) h += '<div>' + esc(T('item.hp', s.hp)) + '</div>';
    if (s.allstat) h += '<div>' + esc(T('item.allstat', s.allstat)) + '</div>';
    for (const m of it.mods) h += '<div class="m">' + esc(T('mods.' + modStat(m.id), m.val)) + '</div>';
    if (it.sockets) h += '<div class="muted">' + esc(T('item.sockets', it.sockets)) + '</div>';
    h += '<div class="' + (it.dura <= 0 ? 'bad' : 'muted') + '">' + esc(it.dura <= 0 ? T('item.broken') : T('item.dura', it.dura)) + '</div>';
    if (it.bind) h += '<div class="muted">' + esc(T('item.bound')) + '</div>';
    if (me && it.ilvl > me.level + 3) h += '<div class="bad">' + esc(T('cant_equip_szint', it.ilvl - 3)) + '</div>';
    h += '<div class="muted">' + esc(T('item.value', it.value)) + '</div>';
    if (compare) h += '<div class="cmp">' + esc(T('equip')) + ': ' + esc(compare.name[RPG_L.lang] || compare.name.hu) + (compare.stats.armor != null ? ' · ' + esc(T('item.armor', compare.stats.armor)) : '') + (compare.stats.dmg ? ' · ' + esc(T('item.dmg', compare.stats.dmg[0], compare.stats.dmg[1])) : '') + '</div>';
    return h;
  }
  const MOD_STAT = { u_ero: 'ero', u_ugy: 'ugy', u_ert: 'ert', u_kit: 'kit', u_akarat: 'akarat', u_szer: 'szer', u_elet: 'hp', u_lopas: 'lopas', u_gyogy: 'gyogy', u_forras: 'forras', u_lehul: 'lehul', u_mozog: 'mozog',
    e_krit: 'krit', e_kritseb: 'kritseb', e_gyors: 'gyors', e_tuz: 'el_tuz', e_fagy: 'el_fagy', e_vihar: 'el_vihar', e_mereg: 'el_mereg', e_hold: 'el_hold', e_pancel: 'pancel',
    e_tuzell: 'r_tuz', e_fagyell: 'r_fagy', e_viharell: 'r_vihar', e_meregell: 'r_mereg', e_holdell: 'r_hold', e_mindell: 'r_mind', e_blokk: 'blokk' };
  const modStat = id => MOD_STAT[id] || id;

  function slotEl(it, label, extra) {
    const d = el('div', 'slot' + (it ? ' r' + it.rarity : '') + (it && it.dura <= 0 ? ' broken' : '') + (extra || ''));
    if (it) d.innerHTML = '<img alt="" src="' + RPG_ART.itemIcon(it.base, it.rarity) + '">';
    if (label) d.appendChild(el('span', 'lbl', esc(label)));
    return d;
  }
  function renderInv() {
    if (!me) return;
    const eg = $('equipGrid'); eg.innerHTML = '';
    for (const s of ESLOTS) {
      const it = me.gear[s];
      const d = slotEl(it, it ? null : T('slots.' + s));
      if (it) {
        d.onclick = () => { send({ t: 'unequip', slot: s }); hideTip(); };
        d.onmouseenter = ev => showTip(ev, itemTip(it) + '<div class="muted">' + esc(T('item.unequip')) + '</div>');
        d.onmouseleave = hideTip;
      }
      eg.appendChild(d);
    }
    const bg = $('bagGrid'); bg.innerHTML = '';
    for (let i = 0; i < me.bagSize; i++) {
      const it = me.bag[i];
      const cant = it && (it.ilvl > me.level + 3);
      const d = slotEl(it, null, cant ? ' cant' : '');
      if (it) {
        const cmpSlot = it.slot === 'gyuru' ? 'gyuru1' : it.slot;
        d.onclick = () => { send({ t: 'equip', id: it.id }); hideTip(); };
        d.oncontextmenu = ev => { ev.preventDefault(); if (npcOpen) { send({ t: 'sell', id: it.id }); hideTip(); } };
        d.onmouseenter = ev => showTip(ev, itemTip(it, me.gear[cmpSlot]) + '<div class="muted">' + esc(T('item.equip')) + (npcOpen ? ' · ' + esc(T('item.sell', Math.max(1, Math.round(it.value * 0.2)))) + ' (' + esc(T('right_click')) + ')' : '') + '</div>');
        d.onmouseleave = hideTip;
      }
      bg.appendChild(d);
    }
  }
  function renderStats() {
    if (!me) return;
    const b = $('statBody'); b.innerHTML = '';
    const st = me.stats, d = me.d;
    b.appendChild(el('div', 'muted', esc(T('free_points', st.free))));
    for (const k of ['ero', 'ugy', 'ert', 'kit', 'akarat', 'szer']) {
      const row = el('div', 'st');
      row.innerHTML = '<span title="' + esc(T('stat_help.' + k)) + '">' + esc(T('stats.' + k)) + '</span><span class="v">' + d.stats[k] + '</span>';
      const plus = el('button', 'btn small', '+');
      plus.disabled = st.free <= 0;
      plus.onclick = () => send({ t: 'stat', s: k });
      row.appendChild(plus);
      b.appendChild(row);
    }
    b.appendChild(el('div', 'sep'));
    const pct = v => (v * 100).toFixed(1) + '%';
    const rows = [['hpMax', d.hpMax], ['armor', d.armor], ['dmg', d.dmg[0] + '–' + d.dmg[1] + ' (' + d.speed + ' s)'], ['crit', pct(d.crit)], ['critMul', '×' + d.critMul.toFixed(2)],
      ['haste', pct(d.haste)], ['cdr', pct(d.cdr)], ['block', d.shield ? d.block.toFixed(1) + '%' : '–'], ['move', d.move.toFixed(2)]];
    for (const [k, v] of rows) { const r = el('div', 'st'); r.innerHTML = '<span>' + esc(T('derived.' + k)) + '</span><span class="v">' + esc(v) + '</span>'; b.appendChild(r); }
  }
  function renderNpc() {
    if (!me) return;
    let cost = 0;
    for (const it of Object.values(me.gear)) if (it.dura < 100) cost += (100 - it.dura) * RPG_F.V(it.ilvl) * RPG_F.PRICE[it.rarity] * 0.004;
    $('btnRepair').textContent = T('repair_all', Math.round(cost));
    $('btnRepair').onclick = () => send({ t: 'repair' });
    $('invPanel').hidden = false; renderInv();
  }

  function showTip(ev, html) {
    const t = $('tip'); t.innerHTML = html; t.hidden = false;
    const r = ev.currentTarget.getBoundingClientRect();
    let x = r.right + 8, y = r.top;
    t.style.left = '0px'; t.style.top = '0px';
    const w = t.offsetWidth, h = t.offsetHeight;
    if (x + w > innerWidth - 8) x = r.left - w - 8;
    if (y + h > innerHeight - 8) y = innerHeight - h - 8;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  function hideTip() { $('tip').hidden = true; }

  /* ---------------------------------------------------------------- csevegés */

  function openChat() {
    if (!myId) return;
    const i = $('chatIn');
    if (chatting) return;
    chatting = true; i.hidden = false; i.value = ''; i.focus();
    if (scene) scene.input.keyboard.enabled = false;
  }
  $('chatIn').addEventListener('keydown', e => {
    if (e.key === 'Enter') { const v = $('chatIn').value.trim(); if (v) send({ t: 'chat', m: v }); closeChat(); }
    else if (e.key === 'Escape') closeChat();
    e.stopPropagation();
  });
  function closeChat() { chatting = false; $('chatIn').hidden = true; $('chatIn').blur(); if (scene) { scene.input.keyboard.enabled = true; scene.input.keyboard.resetKeys(); } }
  function chatLine(n, m) {
    const d = el('div', null, '<b>' + esc(n) + ':</b> ' + esc(m));
    $('chatLog').appendChild(d);
    while ($('chatLog').children.length > 8) $('chatLog').firstChild.remove();
    setTimeout(() => d.remove(), 30000);
  }

  $('btnRespawn').onclick = () => send({ t: 'respawn' });
  window.addEventListener('blur', () => { if (keys) scene.input.keyboard.resetKeys(); });

  boot();
})();
