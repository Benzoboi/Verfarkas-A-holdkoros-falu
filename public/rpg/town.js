/* Holdkóros Vidék – az RPG saját faluja (docs/rpg/10). A minijátékos tábortól teljesen külön oldal; csak a fiók közös.
   A falu grafikája a tábor rajzolóját (falu/art.js) használja, az épületek a rpg-camp.js-ből jönnek.
   Itt csak séta, jelenlét és csevegés van; a helyek ablakait a hero.js nyitja (RPG_HUB.open). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = 16;
  const L = (...a) => RPG_L.t(...a);
  const ART = window.FALU_ART, ICONS = window.FALU_ICONS, CAMP = window.RPG_CAMP;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const W = CAMP.W, H = CAMP.H;
  const GRID = CAMP.buildTown();
  const WALK = new Set(['.', ',', ':']);
  const BLOCKS = CAMP.BUILDINGS.map(b => [b.block[0] * T, b.block[1] * T, b.block[2] * T, b.block[3] * T]);
  const SPOTS = CAMP.BUILDINGS.map(b => ({ x: b.spot.x * T, y: b.spot.y * T, label: b.label, open: () => RPG_HUB.open(b.rpg) }))
    .concat([{ x: CAMP.EXIT.x * T, y: CAMP.EXIT.y * T, label: CAMP.EXIT.label, open: () => { location.href = '/falu/'; } }]);

  let me = null, scene = null, ws = null, myUid = null;
  const pos = { x: CAMP.SPAWN.x * T, y: CAMP.SPAWN.y * T, dir: 2, moving: false, keys: {} };
  const ents = new Map();
  window.FOGADO_LOOK = () => (me && me.look) || {};   // a harc-visszajátszás a saját kinézeteddel (hero.js)

  /* ------------------------------------------------------------- szöveg, belépés */

  function applyLang() {
    $('tTitle').textContent = L('title'); $('tSub').textContent = L('town_login_sub');
    $('tName').placeholder = L('name'); $('tPass').placeholder = L('pass');
    $('tLog').textContent = L('login'); $('tReg').textContent = L('register');
    $('tToMini').textContent = L('to_mini'); $('tLang').textContent = L('lang');
    $('tChat').placeholder = L('chat_ph');
    renderMe();
  }
  $('tToMini').onclick = () => { location.href = '/falu/'; };
  $('tLang').onclick = () => { RPG_L.set(RPG_L.lang === 'hu' ? 'en' : 'hu'); applyLang(); };

  async function boot() {
    applyLang();
    let on = false;
    try { on = !!(await (await fetch('/api/rpg')).json()).enabled; } catch (e) { /* offline */ }
    if (!on) { $('townAuth').hidden = false; $('tLogin').hidden = true; $('tMsg').textContent = L('rpg_off'); return; }
    const r = await fetch('/api/me');
    if (!r.ok) { $('townAuth').hidden = false; return; }
    me = (await r.json()).user;
    start();
  }
  async function auth(path) {
    $('tMsg').textContent = '';
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('tName').value.trim(), pass: $('tPass').value }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { $('tMsg').textContent = j.error || L('server'); return; }
    me = j.user; $('townAuth').hidden = true; start();
  }
  $('tLogin').onsubmit = e => { e.preventDefault(); auth('/api/login'); };
  $('tReg').onclick = () => auth('/api/register');

  function start() {
    $('townHud').hidden = false;
    $('rpgHudBtn').onclick = () => RPG_HUB.open('sheet');
    RPG_HUB.onChange(renderMe);
    RPG_HUB.refresh().then(() => { if (!RPG_HUB.hero()) RPG_HUB.open('sheet'); });
    connect();
    new Phaser.Game({ type: Phaser.AUTO, parent: 'town', backgroundColor: '#0a0912', pixelArt: true, roundPixels: true,
      scale: { mode: Phaser.Scale.RESIZE, width: innerWidth, height: innerHeight }, scene: { create, update } });
  }
  function renderMe() {
    const h = window.RPG_HUB && RPG_HUB.hero();
    if (!me) return;
    $('tMe').innerHTML = '<b>' + esc(me.name) + '</b>' + (h ? '<div>' + esc(L('classes.' + h.cls)[0]) + ' · ' + h.level + '. ' + esc(L('level')) + '</div>' +
      '<div class="silver"><img alt="" src="' + RPG_HUB.silverIcon() + '"> ' + h.silver + ' ' + esc(L('silver')) + '</div>' : '');
  }

  /* -------------------------------------------------------------- jelenlét */

  function connect() {
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/rpgw');
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'hello') { myUid = m.me; }
      else if (m.t === 'roster') { roster = m.users; rebuild(); }
      else if (m.t === 'mv') { const en = ents.get(m.uid); if (en) { en.tx = m.x; en.ty = m.y; en.dir = m.d; en.moving = !!m.m; } }
      else if (m.t === 'say') { chatLine(m.n, m.m); bubble(m.uid, m.m); }
    };
    ws.onclose = e => { if (e.code !== 4001) setTimeout(connect, 1500); };
  }
  let roster = [];

  /* --------------------------------------------------------------- jelenet */

  const lookKey = l => JSON.stringify(l || {});
  function texFor(look) {
    const key = 'av_' + lookKey(look);
    if (scene.textures.exists(key)) return key;
    const canvas = ART.characterSheet(look);
    const tex = scene.textures.addCanvas(key, canvas);
    for (let dir = 0; dir < 4; dir++) for (let f = 0; f < 3; f++) tex.add(dir * 3 + f, 0, f * ART.CH_W, dir * ART.CH_H, ART.CH_W, ART.CH_H);
    ART.addWalkFrames(tex, canvas);
    return key;
  }
  function gearTex(g) {
    const key = 'rpgi_' + g[0] + '_' + g[1];
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, RPG_ART.itemCanvas(g[0], g[1]));
    return key;
  }
  function label(x, y, text, icon) {
    const t = scene.add.text(x + (icon ? 6 : 0), y, text, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', color: '#ffe08a', stroke: '#0a0912', strokeThickness: 3 }).setOrigin(0.5, 1).setResolution(4).setDepth(6000);
    if (icon && ICONS) scene.add.image(t.x - t.displayWidth / 2 - 1, y - 1, ICONS.texture(scene, icon)).setOrigin(1, 1).setScale(0.8).setDepth(6000);
    return t;
  }

  function create() {
    scene = this;
    const ts = ART.buildTileset({ GRID, W, H, MAP: { theme: { ground: 'alpine', trees: 'pine', water: 'pond' } }, HOMES: [] });
    this.textures.addCanvas('ttiles', ts.canvas);
    const map = this.make.tilemap({ data: ts.index, tileWidth: T, tileHeight: T });
    map.createLayer(0, map.addTilesetImage('ttiles', 'ttiles', T, T, 0, 0), 0, 0).setDepth(-1);
    const woods = this.add.graphics().setDepth(-3);
    woods.fillStyle(0x0f1d14, 1); woods.fillRect(-800, -400, W * T + 1600, H * T + 800);
    for (const [k, c] of Object.entries(ART.propTextures())) if (!this.textures.exists(k)) this.textures.addCanvas(k, c);
    for (const [k, c] of Object.entries(ART.decorTextures())) if (!this.textures.exists(k)) this.textures.addCanvas(k, c);
    // épületek
    for (const [k, c] of Object.entries(CAMP.textures())) this.textures.addCanvas('b_' + k, c);
    for (const b of CAMP.BUILDINGS) {
      this.add.image(b.cx * T, b.by * T, 'b_' + b.key).setOrigin(0.5, 1).setDepth(b.by * T - 1);
      label(b.cx * T, b.block[1] * T - 2, b.label, b.icon);
    }
    // a nyugati kapu: útjelző tábla vissza a minijátékokhoz
    const sign = this.add.graphics().setDepth(CAMP.EXIT.y * T);
    sign.fillStyle(0x5a3d24, 1).fillRect(CAMP.EXIT.x * T - 1, CAMP.EXIT.y * T - 18, 3, 18);
    sign.fillStyle(0x9a6a3a, 1).fillRect(CAMP.EXIT.x * T - 10, CAMP.EXIT.y * T - 20, 22, 7);
    label(CAMP.EXIT.x * T, CAMP.EXIT.y * T - 22, CAMP.EXIT.label, CAMP.EXIT.icon);
    // esti hangulat
    this.add.rectangle(0, 0, W * T, H * T, 0x0a1030, 0.35).setOrigin(0).setDepth(4000);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W * T, H * T);
    const fit = () => cam.setZoom(Math.max(innerWidth / (W * T), innerHeight / (H * T)) * 1.04 * 1.15);
    fit(); this.scale.on('resize', fit);
    this.input.keyboard.on('keydown', e => {
      if (typing()) return;
      pos.keys[e.code] = true;
      if (e.code === 'KeyE') { const s = nearSpot(); if (s && !panelOpen()) s.open(); }
      if (e.code === 'Enter') { e.preventDefault(); openChat(); }
    });
    this.input.keyboard.on('keyup', e => { pos.keys[e.code] = false; });
    this.input.on('pointerdown', p => { const s = SPOTS.find(o => Math.hypot(o.x - p.worldX, o.y - p.worldY) < 22); if (s && !panelOpen()) s.open(); });
    rebuild();
  }

  function makeEnt(u) {
    const e = { uid: u.uid, x: u.x, y: u.y, tx: u.x, ty: u.y, dir: u.d | 0, moving: false };
    e.spr = scene.add.sprite(e.x, e.y, texFor(u.look), 0).setOrigin(0.5, 19 / 20);
    e.label = scene.add.text(e.x, e.y, '', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', color: u.uid === myUid ? '#f3d58e' : '#ffffff', stroke: '#0a0912', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(4).setDepth(6000);
    e.lookKey = lookKey(u.look);
    return e;
  }
  function setGear(e, gear) {
    const k = JSON.stringify(gear || null);
    if (k === e.gearKey) return;
    e.gearKey = k;
    for (const n of ['wpn', 'shd']) if (e[n]) { e[n].destroy(); e[n] = null; }
    if (gear && gear.w) e.wpn = scene.add.image(0, 0, gearTex(gear.w)).setScale(0.42);
    if (gear && gear.o) e.shd = scene.add.image(0, 0, gearTex(gear.o)).setScale(0.38);
  }
  function rebuild() {
    if (!scene) return;
    const seen = new Set();
    for (const u of roster) {
      seen.add(u.uid);
      let e = ents.get(u.uid);
      if (!e) { e = makeEnt(u); ents.set(u.uid, e); }
      if (lookKey(u.look) !== e.lookKey) { e.spr.setTexture(texFor(u.look), 0); e.lookKey = lookKey(u.look); }
      e.label.setText(u.name + (u.level ? ' · ' + u.level : ''));
      setGear(e, u.gear);
      if (u.uid === myUid && !e.placed) { pos.x = u.x; pos.y = u.y; e.placed = true; }
    }
    for (const [uid, e] of ents) if (!seen.has(uid)) { for (const n of ['spr', 'label', 'wpn', 'shd', 'bubble']) if (e[n]) e[n].destroy(); ents.delete(uid); }
  }

  const typing = () => document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
  const panelOpen = () => [...document.querySelectorAll('.fp')].some(p => !p.hidden);
  const nearSpot = () => SPOTS.find(s => Math.hypot(s.x - pos.x, s.y - pos.y) < 26) || null;
  function blocked(px, py) {
    for (const [dx, dy] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) {
      const tx = Math.floor((px + dx) / T), ty = Math.floor((py + dy) / T);
      if (tx < 0 || ty < 0 || tx >= W || ty >= H || !WALK.has(GRID[ty][tx])) return true;
    }
    return BLOCKS.some(b => px > b[0] && px < b[2] && py > b[1] && py < b[3]);
  }

  // A fegyver a jobb kézben, a pajzs/mellékkéz a másikban. Irány: 0 szemből, 1 balra, 2 jobbra, 3 háttal.
  const HAND = [[5, -7, 1], [-3, -7, 1], [4, -7, 1], [-5, -8, -1]], OFF = [[-5, -7, 1], [3, -7, -1], [-4, -7, -1], [5, -8, -1]];
  let sentAt = 0, sentKey = '';
  function update(time, delta) {
    const dt = Math.min(0.05, delta / 1000);
    let dx = 0, dy = 0;
    if (!typing() && !panelOpen()) {
      const k = pos.keys;
      if (k.KeyA || k.ArrowLeft) dx -= 1; if (k.KeyD || k.ArrowRight) dx += 1;
      if (k.KeyW || k.ArrowUp) dy -= 1; if (k.KeyS || k.ArrowDown) dy += 1;
    }
    const sp = 70 * dt, n = Math.hypot(dx, dy) || 1;
    const nx = pos.x + dx / n * sp, ny = pos.y + dy / n * sp;
    if (!blocked(nx, pos.y)) pos.x = nx;
    if (!blocked(pos.x, ny)) pos.y = ny;
    pos.moving = !!(dx || dy);
    if (pos.moving) pos.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
    const key = Math.round(pos.x) + ',' + Math.round(pos.y) + ',' + pos.dir + ',' + (pos.moving ? 1 : 0);
    if (ws && ws.readyState === 1 && key !== sentKey && time - sentAt > 90) { ws.send(JSON.stringify({ t: 'mv', x: pos.x, y: pos.y, d: pos.dir, m: pos.moving ? 1 : 0 })); sentKey = key; sentAt = time; }
    const s = nearSpot();
    $('tHint').hidden = !s || panelOpen();
    if (s) $('tHint').textContent = '[E] ' + s.label;
    for (const [uid, e] of ents) {
      if (uid === myUid) { e.x = pos.x; e.y = pos.y; e.dir = pos.dir; e.moving = pos.moving; }
      else { e.x += (e.tx - e.x) * Math.min(1, dt * 10); e.y += (e.ty - e.y) * Math.min(1, dt * 10); }
      const x = Math.round(e.x), y = Math.round(e.y), d = e.dir | 0;
      e.spr.setPosition(x, y).setFrame(ART.walkFrame(d, time, e.moving, e.spr.texture.has(40))).setDepth(e.y);
      e.label.setPosition(x, y - 19);
      if (e.wpn) e.wpn.setPosition(x + HAND[d][0], y + HAND[d][1]).setDepth(e.y + HAND[d][2] * 0.5).setFlipX(d === 1);
      if (e.shd) e.shd.setPosition(x + OFF[d][0], y + OFF[d][1]).setDepth(e.y + OFF[d][2] * 0.5);
      if (e.bubble) { e.bubble.setPosition(x, y - 27); if (time > e.bubbleUntil) { e.bubble.destroy(); e.bubble = null; } }
    }
    scene.cameras.main.centerOn(Math.round(pos.x), Math.round(pos.y) - 10);
  }

  /* --------------------------------------------------------------- csevegés */

  function openChat() { const i = $('tChat'); i.hidden = false; i.value = ''; i.focus(); }
  $('tChat').addEventListener('keydown', e => {
    if (e.key === 'Enter') { const v = $('tChat').value.trim(); if (v && ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'say', m: v })); $('tChat').hidden = true; $('tChat').blur(); }
    else if (e.key === 'Escape') { $('tChat').hidden = true; $('tChat').blur(); }
    e.stopPropagation();
  });
  function chatLine(n, m) {
    const d = document.createElement('div'); d.innerHTML = '<b>' + esc(n) + ':</b> ' + esc(m);
    $('tChatLog').appendChild(d);
    while ($('tChatLog').children.length > 8) $('tChatLog').firstChild.remove();
    setTimeout(() => d.remove(), 30000);
  }
  function bubble(uid, text) {
    const e = ents.get(uid); if (!e || !scene) return;
    if (e.bubble) e.bubble.destroy();
    e.bubble = scene.add.text(e.x, e.y - 27, text.slice(0, 60), { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', color: '#1a1410', backgroundColor: '#f6f1e6', padding: { x: 2, y: 1 } }).setOrigin(0.5, 1).setResolution(4).setDepth(6100);
    e.bubbleUntil = scene.time.now + 5000;
  }

  boot();
})();
