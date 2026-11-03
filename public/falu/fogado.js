/* A Holdkóros Fogadó: belépés, majd egy sétálható kocsma, ahol látod a többieket, vásárolsz,
   öltözöl, csapatot alakítasz, és innen indulsz játszani. */
(function () {
  'use strict';

  const F = window.FALU, ART = window.FALU_ART, SHOP = window.FALU_SHOP, SND = window.FALU_SOUND, BANNER = window.FALU_BANNER, ICONS = window.FALU_ICONS;
  const T = 16;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let me = null;          // a fiókod (név, arany, kinézet, ruhatár)
  let ws = null, scene = null, myUid = null;
  let party = null, partiesOpen = [], roster = [];
  const ents = new Map();
  const pos = { x: 17 * T, y: 16 * T, dir: 3, moving: false, keys: {} };

  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Hiba történt.'), { code: r.status });
    return j;
  }

  function toast(text) {
    const t = $('hubToast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ============================================================ belépés */

  function drawSky() {
    const c = $('authSky');
    const w = c.width = Math.ceil(innerWidth / 4), h = c.height = Math.ceil(innerHeight / 4);
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#05040e'); grd.addColorStop(0.6, '#1a1238'); grd.addColorStop(1, '#2a1a3a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) { g.fillStyle = Math.random() < 0.2 ? '#fff6c8' : '#9c94bf'; g.fillRect(Math.random() * w | 0, Math.random() * h * 0.7 | 0, 1, 1); }
    const mx = w * 0.72 | 0, my = h * 0.26 | 0, R = Math.max(10, h * 0.11 | 0);
    for (let y = -R - 6; y <= R + 6; y++) for (let x = -R - 6; x <= R + 6; x++) {
      const d = Math.hypot(x, y);
      if (d <= R) { g.fillStyle = (x * 7 + y * 3) % 11 === 0 ? '#e8e0c0' : '#fff6d8'; g.fillRect(mx + x, my + y, 1, 1); }
      else if (d <= R + 6 && (x + y) % 2 === 0) { g.fillStyle = 'rgba(255,240,200,' + (0.18 * (1 - (d - R) / 6)).toFixed(2) + ')'; g.fillRect(mx + x, my + y, 1, 1); }
    }
    // dombok, fenyők, a dombtetőn üvöltő farkas
    g.fillStyle = '#0c0a16';
    for (let x = 0; x < w; x++) { const y = h * 0.78 + Math.sin(x / 23) * 6 + Math.sin(x / 7) * 2; g.fillRect(x, y | 0, 1, h); }
    for (let i = 0; i < 26; i++) {
      const x = (i * 37 + 11) % w, base = h * 0.8 + Math.sin(x / 23) * 6, th = 10 + (i * 13) % 14;
      for (let k = 0; k < th; k++) g.fillRect(x - Math.floor(k / 3), base - th + k, 1 + Math.floor(k / 3) * 2, 1);
    }
    const wx = w * 0.62 | 0, wy = (h * 0.78 + Math.sin(wx / 23) * 6 | 0) - 1;
    const wolf = ['      #   ', '     ##   ', '    ###   ', '   ####   ', '  #####   ', ' ######## ', '##########', '#########', '##  #  ##', '#   #   #'];
    wolf.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '#') g.fillRect(wx + x, wy - wolf.length + y, 1, 1); });
  }

  function showAuth(reg) {
    $('auth').hidden = false; $('hub').hidden = true; $('hubHud').hidden = true;
    drawSky();
    const t = $('authTitle');
    t.innerHTML = '';
    t.appendChild(BANNER.render('Vérfarkas', { scale: Math.min(7, Math.floor((Math.min(440, innerWidth * 0.94) - 56) / 80)), emblem: 'wolf' }));
    setTab(!!reg);
    $('authName').focus();
  }
  let registering = false;
  function setTab(reg) {
    registering = reg;
    $('tabLogin').classList.toggle('on', !reg); $('tabReg').classList.toggle('on', reg);
    $('authPass2Row').hidden = !reg;
    $('authBtn').textContent = reg ? 'Regisztrálok' : 'Belépés';
    $('authPass').autocomplete = reg ? 'new-password' : 'current-password';
    $('authErr').textContent = '';
  }
  $('tabLogin').onclick = () => setTab(false);
  $('tabReg').onclick = () => setTab(true);
  $('authForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('authName').value.trim(), pass = $('authPass').value;
    if (registering && pass !== $('authPass2').value) { $('authErr').textContent = 'A két jelszó nem egyezik.'; return; }
    try {
      const r = await api(registering ? '/api/register' : '/api/login', { name, pass });
      me = r.user;
      $('auth').hidden = true;
      if (afterLogin()) return;
      enterHub(true);
    } catch (err) { $('authErr').textContent = err.message; }
  };

  /** Meghívó link (?k=KÓD): belépés után egyenesen a szobába. */
  function afterLogin() {
    const k = new URLSearchParams(location.search).get('k');
    if (!k) return false;
    location.href = 'jatek.html?k=' + encodeURIComponent(k.toUpperCase());
    return true;
  }

  /* ============================================================ fogadó */

  /*
   * A fogadó egy kis hegyi falu esténként: fenyves, sziklák, patak fahíddal, tábortűz a téren,
   * Bendegúz boltja, Bori néni háza karámmal, Szilárd szabóműhelye, a csapatok hirdetőtáblája,
   * és délen a kapu, amin át játszani indulsz. (34×22 csempe — a szerver hub.js-e is ennyivel számol.)
   */
  const HW = 34, HH = 22;
  const GRID = Array.from({ length: HH }, () => Array(HW).fill('.'));
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= HW || y >= HH ? 'T' : GRID[y][x]);
  const HOMES = [];
  (function buildVillage() {
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < HW && y < HH) GRID[y][x] = c; };
    const hline = (x0, x1, y, c) => { for (let x = x0; x <= x1; x++) set(x, y, c); };
    const vline = (x, y0, y1, c) => { for (let y = y0; y <= y1; y++) set(x, y, c); };
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // erdőszél körben, fönt sziklás hegyoldal
    for (let x = 0; x < HW; x++) { set(x, 0, 'T'); set(x, 1, 'T'); set(x, HH - 1, 'T'); if (rnd() < 0.6) set(x, 2, 'T'); if (rnd() < 0.5) set(x, HH - 2, 'T'); }
    for (let y = 0; y < HH; y++) { set(0, y, 'T'); set(1, y, 'T'); set(HW - 1, y, 'T'); if (rnd() < 0.55) set(HW - 2, y, 'T'); if (rnd() < 0.5) set(2, y, 'T'); }
    // patak fentről a tóig, fahíd az ösvényen
    for (let y = 2; y <= 13; y++) { set(30, y, '~'); if (y > 6) set(31, y, '~'); }
    for (let y = 14; y <= 18; y++) for (let x = 27; x <= 32; x++) { const nx = (x - 29.6) / 2.8, ny = (y - 16.2) / 1.9; if (nx * nx + ny * ny <= 1) set(x, y, '~'); }
    // házak: tető (2 sor), fal ablakokkal és ajtóval
    const house = (x, y, style) => {
      hline(x, x + 4, y, 'R'); hline(x, x + 4, y + 1, 'R');
      hline(x, x + 4, y + 2, 'H'); set(x + 1, y + 2, 'O'); set(x + 3, y + 2, 'O'); set(x + 2, y + 2, 'D');
      HOMES.push({ door: { x: x + 2, y: y + 2 }, windows: [{ x: x + 1, y: y + 2 }, { x: x + 3, y: y + 2 }], style, kind: 'house' });
    };
    house(4, 4, { roof: 2, wall: 2, door: 1, shut: 0, pastel: 0, chim: 1 });     // Bendegúz boltja
    house(20, 4, { roof: 1, wall: 4, door: 4, shut: 1, pastel: 1, chim: -1 });   // Bori néni háza
    house(4, 14, { roof: 3, wall: 1, door: 3, shut: 2, pastel: 2, chim: 1 });    // Szilárd szabósága
    // karám Bori néni háza mellett (kisállatok kószálnak benne)
    for (let x = 25; x <= 29; x++) { set(x, 3, 'F'); set(x, 7, 'F'); }
    for (let y = 3; y <= 7; y++) { set(25, y, 'F'); set(29, y, 'F'); }
    for (let y = 4; y <= 6; y++) for (let x = 26; x <= 28; x++) set(x, y, 'y');
    // a tér: macskakő, középen tábortűz, körben farönkpadok, sarkokban lámpás, szélén a hirdetőtábla
    for (let y = 9; y <= 14; y++) hline(13, 20, y, '=');
    set(16, 11, '0');
    for (const [x, y] of [[15, 10], [18, 10], [14, 12], [19, 12], [16, 13], [17, 13]]) set(x, y, ';');
    for (const [x, y] of [[13, 9], [20, 9], [13, 14], [20, 14]]) set(x, y, 'L');
    set(20, 11, 'N');
    // ösvények
    vline(6, 7, 11, ':'); hline(6, 12, 11, ':');
    vline(22, 7, 11, ':'); hline(21, 29, 11, ':'); set(30, 11, '#'); set(31, 11, '#'); set(32, 11, ':');
    vline(6, 17, 18, ':'); hline(6, 15, 18, ':');
    for (const x of [16, 17]) vline(x, 15, HH - 1, ':');
    // kapu (két lámpás) délen
    set(15, 20, 'L'); set(18, 20, 'L');
    for (const [x, y] of [[6, 9], [22, 9], [11, 18], [26, 11]]) set(x, y, 'L');
    // szórt fenyők, bokrok, virágok — utaktól, házaktól távol
    const free = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = tileAt(x + dx, y + dy); if (c !== '.' && c !== 'T' && c !== ',') return false; } return true; };
    for (let y = 3; y < HH - 2; y++) for (let x = 3; x < HW - 3; x++) {
      if (GRID[y][x] !== '.') continue;
      const r = rnd();
      if (free(x, y) && r < 0.09) set(x, y, 'T');
      else if (free(x, y) && r < 0.13) set(x, y, 'B');
      else if (r < 0.2) set(x, y, ',');
    }
  })();
  const WALK = new Set(['.', ',', ':', '=', '#', 'y']);
  const blocked = (px, py) => {
    for (const [dx, dy] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) if (!WALK.has(tileAt(Math.floor((px + dx) / T), Math.floor((py + dy) / T)))) return true;
    for (const n of NPCS) if (Math.abs(px - n.x) < 9 && Math.abs(py - n.y) < 6) return true;
    return false;
  };

  const NPCS = [
    { id: 'shop', x: 8 * T + 8, y: 7 * T + 12, name: 'Bendegúz', label: 'Bolt', icon: 'cart', look: { skin: 1, hair: 1, style: 0, tunic: 7, hat: 20, extra: 5, shirt: 3, pants: 0, shoes: 1, pet: 2 }, dir: 0 },
    { id: 'pets', x: 24 * T + 8, y: 7 * T + 12, name: 'Bori néni', label: 'Kisállatbolt', icon: 'paw', look: { skin: 0, hair: 6, style: 1, tunic: 4, hat: 8, extra: 2, shirt: 0, pants: 1, shoes: 0, pet: 1 }, dir: 0 },
    { id: 'tailor', x: 8 * T + 8, y: 17 * T + 12, name: 'Szabó Szilárd', label: 'Ruhatár', icon: 'mirror', look: { skin: 2, hair: 4, style: 4, tunic: 10, hat: 5, extra: 6, shirt: 13, pants: 1, shoes: 3, pet: 0 }, dir: 0 }
  ];
  // Hol mit lehet csinálni ([E] vagy kattintás)
  const SPOTS = [
    { id: 'shop', x: 7 * T + 8, y: 8 * T + 8, label: 'Bolt — Bendegúz', icon: 'cart', open: () => openShop('hat', false) },
    { id: 'pets', x: 23 * T + 8, y: 8 * T + 8, label: 'Kisállatbolt — Bori néni', icon: 'paw', open: () => openShop('pet', false) },
    { id: 'tailor', x: 7 * T + 8, y: 18 * T + 8, label: 'Ruhatár — Szabó Szilárd', icon: 'mirror', open: () => openShop('hat', true) },
    { id: 'board', x: 19 * T + 8, y: 11 * T + 12, label: 'Csapatok (hirdetőtábla)', icon: 'scroll', open: openParty, tag: 'Csapatok' },
    { id: 'gate', x: 16 * T + 16, y: 20 * T + 8, label: 'Indulás — játék', icon: 'swords', open: openPlay, tag: 'Indulás' }
  ];

  /** A háttér: havas hegycsúcsok, csillagos esti ég, felkelő hold — a falu fölé. */
  function backdrop() {
    const w = HW * T + 1600, h = 150;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b0c26'); sky.addColorStop(0.6, '#2a2450'); sky.addColorStop(1, '#4a3a5e');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = i % 5 ? '#9c94bf' : '#fff6c8'; g.fillRect(Math.random() * w | 0, Math.random() * h * 0.6 | 0, 1, 1); }
    g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(w * 0.78, 34, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,240,200,0.12)'; g.beginPath(); g.arc(w * 0.78, 34, 24, 0, Math.PI * 2); g.fill();
    const ridge = (base, amp, col, snow, seed) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      const pts = [];
      for (let x = 0; x <= w; x += 4) { const y = base - Math.abs(Math.sin(x / 70 + seed)) * amp - Math.sin(x / 23 + seed * 2) * amp * 0.18; pts.push([x, y]); g.lineTo(x, y); }
      g.lineTo(w, h); g.fill();
      if (snow) { g.fillStyle = '#e8eef8'; for (const [x, y] of pts) if (y < base - amp * 0.7) g.fillRect(x, y, 4, Math.max(2, (base - amp * 0.7 - y) * 0.6)); }
    };
    ridge(120, 70, '#3a3a5a', true, 1);
    ridge(140, 40, '#262840', false, 3);
    g.fillStyle = '#16202a';
    for (let x = 0; x < w; x += 7) { const th = 10 + (x * 13) % 14; for (let k = 0; k < th; k++) g.fillRect(x - Math.floor(k / 3), h - th + k, 1 + Math.floor(k / 3) * 2, 1); }
    return c;
  }

  function enterHub(first) {
    $('auth').hidden = true; $('hub').hidden = false; $('hubHud').hidden = false;
    renderMe();
    if (!scene) startPhaser();
    connect();
    if (first) setTimeout(() => BANNER.show('Holdkóros Fogadó', { emblem: 'moon', sub: 'Üdv, ' + me.name + '! Nézz körül — a kocsmárosnál ruhát, Bori néninél kisállatot vehetsz.', ms: 3000 }), 400);
  }

  function renderMe() {
    $('meName').textContent = me.name;
    $('meStats').textContent = me.games + ' játék · ' + me.wins + ' győzelem';
    const old = Number($('meGold').textContent);
    $('meGold').textContent = me.gold;
    if (me.gold !== old) { const g = document.querySelector('.hh-gold'); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); }
    face($('meFace'), me.look);
  }
  function face(canvas, look) {
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(ART.characterSheet(look), 0, 0, ART.CH_W, ART.CH_H, 0, 0, canvas.width, canvas.height);
  }

  /* ------------------------------------------------------------ Phaser */

  function startPhaser() {
    new Phaser.Game({
      type: Phaser.AUTO, parent: 'hub', backgroundColor: '#0a0912', pixelArt: true, roundPixels: true,
      scale: { mode: Phaser.Scale.RESIZE, width: innerWidth, height: innerHeight },
      scene: { create, update }
    });
  }

  function addSheet(key, canvas) {
    if (scene.textures.exists(key)) return key;
    const tex = scene.textures.addCanvas(key, canvas);
    for (let dir = 0; dir < 4; dir++) for (let f = 0; f < 3; f++) tex.add(dir * 3 + f, 0, f * ART.CH_W, dir * ART.CH_H, ART.CH_W, ART.CH_H);
    return key;
  }
  const lookKey = l => 'hc_' + Object.keys(SHOP.SLOTS).map(k => l[k] | 0).join('-');
  const texFor = look => addSheet(lookKey(look), ART.characterSheet(look));
  function petTex(kind, pv, pacc) {
    const key = 'pet' + kind + '_' + (pv | 0) + '_' + (pacc | 0);
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.addCanvas(key, ART.petSheet(kind, pv, pacc));
      for (let d = 0; d < 4; d++) for (let f = 0; f < 2; f++) tex.add(d * 2 + f, 0, f * ART.PET_W, d * ART.PET_H, ART.PET_W, ART.PET_H);
    }
    return key;
  }
  const petKeyOf = l => (l.pet | 0) + '_' + (l.pv | 0) + '_' + (l.pacc | 0);

  function create() {
    scene = this;
    const ts = ART.buildTileset({ GRID, W: HW, H: HH, MAP: { theme: { ground: 'alpine', trees: 'pine', water: 'pond' } }, HOMES });
    this.textures.addCanvas('htiles', ts.canvas);
    const map = this.make.tilemap({ data: ts.index, tileWidth: T, tileHeight: T });
    map.createLayer(0, map.addTilesetImage('htiles', 'htiles', T, T, 0, 0), 0, 0).setDepth(-1);
    this.textures.addCanvas('hback', backdrop());
    this.add.image(-800, 0, 'hback').setOrigin(0, 1).setDepth(-2);
    // a falun túl is erdő (ne legyen fekete űr a széleken): sötét lombtenger fenyőkkel
    const woods = this.add.graphics().setDepth(-3);
    woods.fillStyle(0x0f1d14, 1); woods.fillRect(-800, 0, 800, HH * T + 400); woods.fillRect(HW * T, 0, 800, HH * T + 400); woods.fillRect(-800, HH * T, HW * T + 1600, 400);
    for (let i = 0; i < 220; i++) {
      const side = i % 3, x = side === 0 ? -790 + Math.random() * 780 : side === 1 ? HW * T + 10 + Math.random() * 780 : -790 + Math.random() * (HW * T + 1580);
      const y = side === 2 ? HH * T + 10 + Math.random() * 380 : Math.random() * (HH * T + 380);
      const h = 10 + Math.random() * 14;
      woods.fillStyle(Math.random() < 0.5 ? 0x173322 : 0x1d3f2a, 1);
      woods.fillTriangle(x, y - h, x - h * 0.45, y, x + h * 0.45, y);
    }
    this.add.rectangle(-800, 0, HW * T + 1600, HH * T + 400, 0x0a1030, 0.5).setOrigin(0).setDepth(-2.5);
    for (const [k, c] of Object.entries(ART.propTextures())) if (!this.textures.exists(k)) this.textures.addCanvas(k, c);
    for (const [k, c] of Object.entries(ART.decorTextures())) if (!this.textures.exists(k)) this.textures.addCanvas(k, c);
    this.textures.addCanvas('hglow', (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,190,110,0.6)'); r.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c; })());
    this.textures.addCanvas('hdot', (() => { const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); return c; })());
    // esti félhomály a falun (a fények erre kerülnek, összeadó keveréssel)
    this.add.rectangle(0, 0, HW * T, HH * T, 0x0a1030, 0.5).setOrigin(0).setDepth(4000);
    // tábortűz
    const fl = ART.flameSheet();
    const ft = this.textures.addCanvas('hflame', fl.canvas);
    for (let i = 0; i < fl.frames; i++) ft.add(i, 0, i * fl.fw, 0, fl.fw, fl.fh);
    this.anims.create({ key: 'hflame', frames: Array.from({ length: fl.frames }, (_, i) => ({ key: 'hflame', frame: i })), frameRate: 10, repeat: -1 });
    this.lights = [];
    GRID.forEach((row, y) => row.forEach((c, x) => {
      if (c === '0') {
        this.add.sprite(x * T + 8, y * T + 12, 'hflame', 0).setOrigin(0.5, 1).setScale(1.5).setDepth(4100).play('hflame');
        this.lights.push({ img: this.add.image(x * T + 8, y * T + 6, 'hglow').setScale(4).setBlendMode('ADD').setDepth(5000), base: 1, fire: true });
        this.fireAt = [x * T + 8, y * T + 4];
      } else if (c === 'L') this.lights.push({ img: this.add.image(x * T + 8, y * T + 4, 'hglow').setScale(1.8).setBlendMode('ADD').setDepth(5000), base: 0.85 });
      else if (c === 'O') {
        this.add.rectangle(x * T + 5, y * T + 5, 6, 5, 0xf2c76a).setOrigin(0).setDepth(4050);
        this.lights.push({ img: this.add.image(x * T + 8, y * T + 10, 'hglow').setScale(1.1).setBlendMode('ADD').setDepth(5000), base: 0.7 });
      }
    }));
    // kémények füsttel
    this.chimneys = HOMES.map(h => {
      const cx = (h.door.x + h.style.chim) * T + 6, cy = (h.door.y - 2) * T + 2;
      this.add.image(cx, cy + 7, 'chimney').setOrigin(0.5, 1).setDepth(0.8);
      return { x: cx, y: cy - 4, next: 0 };
    });
    // szentjánosbogarak
    this.flies = Array.from({ length: 26 }, () => ({ img: this.add.image(0, 0, 'hdot').setTint(0xd8ff7a).setBlendMode('ADD').setDepth(5001).setScale(0.6), hx: 40 + Math.random() * (HW * T - 80), hy: 40 + Math.random() * (HH * T - 80), ph: Math.random() * 10, sp: 0.3 + Math.random() * 0.6 }));
    // a karámban kószáló kisállatok
    this.penPets = [2, 9, 5, 13].map((k, i) => ({ spr: this.add.sprite(26 * T + 8 + i * 9, 5 * T + 4, petTex(k), 0).setOrigin(0.5, 1), x: 26 * T + 8 + i * 9, y: 5 * T + 4 + (i % 2) * 8, tx: 0, ty: 0, next: 0, dir: 0 }));
    const label = (x, y, text, icon) => {
      const t = this.add.text(x + (icon ? 6 : 0), y, text, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', color: '#ffe08a', stroke: '#0a0912', strokeThickness: 3 }).setOrigin(0.5, 1).setResolution(4).setDepth(6000);
      if (icon) this.add.image(t.x - t.displayWidth / 2 - 1, y - 1, ICONS.texture(this, icon)).setOrigin(1, 1).setScale(0.8).setDepth(6000);
      return t;
    };
    for (const n of NPCS) {
      n.spr = this.add.sprite(n.x, n.y, texFor(n.look), n.dir * 3).setOrigin(0.5, 19 / 20).setDepth(n.y);
      n.tag = label(n.x, n.y - 22, n.label, n.icon);
      if (n.look.pet) n.pet = this.add.sprite(n.x + 12, n.y + 2, petTex(n.look.pet), 0).setOrigin(0.5, 1).setDepth(n.y + 1);
    }
    for (const s of SPOTS) if (s.tag) label(s.id === 'gate' ? s.x : s.x + 8, s.id === 'gate' ? 21 * T - 2 : s.y - 18, s.tag, s.icon);
    const cam = this.cameras.main;
    cam.setBounds(-800, -150, HW * T + 1600, HH * T + 550);
    const fit = () => cam.setZoom(Math.max(1.6, Math.min(innerWidth / (HW * T + 40), (innerHeight - 70) / (HH * T + 90))));
    fit(); this.scale.on('resize', fit);
    this.input.keyboard.on('keydown', e => { if (typing()) return; pos.keys[e.code] = true; if (e.code === 'KeyE') interact(); if (e.code === 'Enter') { e.preventDefault(); $('hubChatInput').focus(); } });
    this.input.keyboard.on('keyup', e => { pos.keys[e.code] = false; });
    this.input.on('pointerdown', p => {
      const wx = p.worldX, wy = p.worldY;
      const hit = SPOTS.find(s => Math.hypot(s.x - wx, s.y - wy) < 22);
      if (hit && Math.hypot(hit.x - pos.x, hit.y - pos.y) < 60) hit.open();
      else pos.target = { x: wx, y: wy };
    });
    rebuildEnts();
  }

  /** A falu élete: pislákoló lángok, kéményfüst, szentjánosbogarak, kószáló kisállatok, tűzropogás. */
  let nextCrackle = 0;
  function villageLife(time, dt) {
    for (const l of scene.lights) l.img.setAlpha(l.base * (l.fire ? 0.85 + 0.15 * Math.sin(time / 90) * Math.sin(time / 37) : 0.9 + 0.1 * Math.sin(time / 400 + l.img.x)));
    for (const c of scene.chimneys) {
      if (time < c.next) continue;
      c.next = time + 700 + Math.random() * 500;
      const puff = scene.add.image(c.x, c.y, 'hdot').setTint(0xbdb6c8).setScale(1.5).setAlpha(0.5).setDepth(4060);
      scene.tweens.add({ targets: puff, y: c.y - 30, x: c.x + 8, scale: 5, alpha: 0, duration: 2400, onComplete: () => puff.destroy() });
    }
    for (const f of scene.flies) {
      const t = time / 1000 * f.sp + f.ph;
      f.img.setPosition(f.hx + Math.sin(t * 0.7) * 18, f.hy + Math.cos(t * 0.5) * 10).setAlpha(0.3 + 0.7 * Math.max(0, Math.sin(t * 3)));
    }
    for (const a of scene.penPets) {
      if (time > a.next) { a.next = time + 1500 + Math.random() * 2500; a.tx = 26 * T + 4 + Math.random() * (3 * T - 8); a.ty = 4 * T + 8 + Math.random() * (3 * T - 8); }
      const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), mv = d > 1;
      if (mv) { a.x += dx / d * 14 * dt; a.y += dy / d * 14 * dt; a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); }
      a.spr.setPosition(Math.round(a.x), Math.round(a.y)).setFrame(a.dir * 2 + (mv ? Math.floor(time / 180) % 2 : 0)).setDepth(a.y);
    }
    if (scene.fireAt && time > nextCrackle) {
      nextCrackle = time + 400 + Math.random() * 900;
      const d = Math.hypot(pos.x - scene.fireAt[0], pos.y - scene.fireAt[1]);
      if (d < 140) SND.play('crackle', { dx: scene.fireAt[0] - pos.x, dy: scene.fireAt[1] - pos.y, range: 160, vol: 0.5 });
    }
  }
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA'); };
  const panelOpen = () => [...document.querySelectorAll('.fp')].some(p => !p.hidden);

  function nearSpot() { return SPOTS.find(s => Math.hypot(s.x - pos.x, s.y - pos.y) < 26) || null; }
  function interact() { const s = nearSpot(); if (s && !panelOpen()) s.open(); }

  let sentAt = 0, sentKey = '';
  function update(time, delta) {
    if (!scene) return;
    const dt = Math.min(0.05, delta / 1000);
    // saját mozgás
    let dx = 0, dy = 0;
    if (!typing() && !panelOpen()) {
      const k = pos.keys;
      if (k.KeyA || k.ArrowLeft) dx -= 1; if (k.KeyD || k.ArrowRight) dx += 1;
      if (k.KeyW || k.ArrowUp) dy -= 1; if (k.KeyS || k.ArrowDown) dy += 1;
      if ((dx || dy)) pos.target = null;
      else if (pos.target) { const tx = pos.target.x - pos.x, ty = pos.target.y - pos.y, d = Math.hypot(tx, ty); if (d < 3) pos.target = null; else { dx = tx / d; dy = ty / d; } }
    }
    const sp = 70 * dt, n = Math.hypot(dx, dy) || 1;
    const nx = pos.x + dx / n * sp, ny = pos.y + dy / n * sp;
    if (!blocked(nx, pos.y)) pos.x = nx; else if (pos.target) pos.target = null;
    if (!blocked(pos.x, ny)) pos.y = ny; else if (pos.target) pos.target = null;
    pos.moving = !!(dx || dy);
    if (pos.moving) pos.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
    // a kijárat elé lépve felajánlja az indulást
    const key = Math.round(pos.x) + ',' + Math.round(pos.y) + ',' + pos.dir + ',' + (pos.moving ? 1 : 0);
    if (ws && ws.readyState === 1 && key !== sentKey && time - sentAt > 90) { ws.send(JSON.stringify({ t: 'mv', x: pos.x, y: pos.y, d: pos.dir, m: pos.moving ? 1 : 0 })); sentKey = key; sentAt = time; }
    const s = nearSpot();
    $('hubHint').hidden = !s || panelOpen();
    if (s) $('hubHint').textContent = '[E] ' + s.label;
    // szereplők
    for (const [uid, e] of ents) {
      if (uid === myUid) { e.x = pos.x; e.y = pos.y; e.dir = pos.dir; e.moving = pos.moving; }
      else { e.x += (e.tx - e.x) * Math.min(1, dt * 10); e.y += (e.ty - e.y) * Math.min(1, dt * 10); }
      const frame = e.dir * 3 + (e.moving ? [1, 0, 2, 0][Math.floor(time / 130) % 4] : 0);
      e.spr.setPosition(Math.round(e.x), Math.round(e.y)).setFrame(frame).setDepth(e.y);
      e.label.setPosition(Math.round(e.x), Math.round(e.y) - 19);
      if (e.bubble) { e.bubble.setPosition(Math.round(e.x), Math.round(e.y) - 27); if (time > e.bubbleUntil) { e.bubble.destroy(); e.bubble = null; } }
      if (e.pet) {
        const back = [[0, -1], [1, 0], [-1, 0], [0, 1]][e.dir];
        const fly = ART.PET_FLY.includes(e.petKind);
        const tx = e.x + back[0] * 11 + (fly ? 6 : 0), ty = e.y + back[1] * 6 + 2, k = Math.min(1, dt * 5);
        const ox = e.px, oy = e.py; e.px += (tx - e.px) * k; e.py += (ty - e.py) * k;
        const mx = e.px - ox, my = e.py - oy, mv = Math.hypot(mx, my) > 0.15;
        if (mv) e.pdir = Math.abs(mx) > Math.abs(my) ? (mx < 0 ? 1 : 2) : (my < 0 ? 3 : 0);
        e.pet.setPosition(Math.round(e.px), Math.round(e.py - (fly ? 14 + Math.sin(time / 300) * 2 : 0))).setFrame(e.pdir * 2 + ((mv || fly) ? Math.floor(time / 150) % 2 : 0)).setDepth(e.py + (fly ? 30 : 0));
      }
    }
    for (const n of NPCS) if (n.pet) n.pet.setFrame(Math.floor(time / 900) % 2);
    villageLife(time, dt);
    const mine = ents.get(myUid);
    if (mine) {
      const cam = scene.cameras.main, fits = cam.width / cam.zoom >= HW * T && cam.height / cam.zoom >= HH * T;
      if (fits) cam.centerOn(HW * T / 2, HH * T / 2 - 30);
      else cam.centerOn(Math.round(pos.x), Math.round(pos.y) - 10);
    }
  }

  function makeEnt(u) {
    const e = { uid: u.uid, x: u.x || pos.x, y: u.y || pos.y, tx: u.x || pos.x, ty: u.y || pos.y, dir: 0, moving: false };
    e.spr = scene.add.sprite(e.x, e.y, texFor(u.look), 0).setOrigin(0.5, 19 / 20);
    e.label = scene.add.text(e.x, e.y, u.name, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', color: u.uid === myUid ? '#f3d58e' : '#ffffff', stroke: '#0a0912', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(4).setDepth(6000);
    setPet(e, u.look);
    e.lookKey = lookKey(u.look);
    return e;
  }
  function setPet(e, look) {
    if (e.pet) { e.pet.destroy(); e.pet = null; }
    const kind = look.pet | 0;
    e.petKind = petKeyOf(look);
    if (kind) { e.pet = scene.add.sprite(e.x, e.y, petTex(kind, look.pv, look.pacc), 0).setOrigin(0.5, 1); e.px = e.x; e.py = e.y; e.pdir = 0; }
  }
  function rebuildEnts() {
    if (!scene) return;
    const seen = new Set();
    for (const u of roster) {
      seen.add(u.uid);
      let e = ents.get(u.uid);
      if (!e) { e = makeEnt(u); ents.set(u.uid, e); }
      if (lookKey(u.look) !== e.lookKey) { e.spr.setTexture(texFor(u.look), 0); e.lookKey = lookKey(u.look); if (petKeyOf(u.look) !== e.petKind) setPet(e, u.look); }
      e.label.setText((u.party && party && u.party === party.id && u.uid !== myUid ? '👥 ' : '') + u.name);
    }
    for (const [uid, e] of ents) if (!seen.has(uid)) { e.spr.destroy(); e.label.destroy(); if (e.pet) e.pet.destroy(); if (e.bubble) e.bubble.destroy(); ents.delete(uid); }
  }
  function bubble(uid, text) {
    const e = ents.get(uid);
    if (!e || !scene) return;
    if (e.bubble) e.bubble.destroy();
    e.bubble = scene.add.text(e.x, e.y - 27, text, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', color: '#1a1630', backgroundColor: '#f6efe0', padding: { x: 3, y: 1 }, wordWrap: { width: 110 } }).setOrigin(0.5, 1).setResolution(4).setDepth(7000);
    e.bubbleUntil = scene.time.now + 4500;
  }

  /* --------------------------------------------------------- kapcsolat */

  function connect() {
    if (ws && ws.readyState <= 1) return;
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/hub');
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } onMessage(m); };
    ws.onclose = e => { if (e.code === 4001) { showAuth(false); return; } setTimeout(connect, 2000); };
  }
  const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

  function onMessage(m) {
    switch (m.t) {
      case 'hello': myUid = m.uid; me = m.me; pos.x = m.x; pos.y = m.y; renderMe(); break;
      case 'me': {
        const prev = me && me.gold;
        me = m.me; renderMe();
        if (prev != null && me.gold > prev) SND.play('coin');
        if (!$('shopPanel').hidden) renderShop();
        break;
      }
      case 'roster': roster = m.users; rebuildEnts(); if (!$('partyPanel').hidden) renderParty(); break;
      case 's': for (const [uid, x, y, d, mv] of m.p) { if (uid === myUid) continue; const e = ents.get(uid); if (e) { e.tx = x; e.ty = y; e.dir = d; e.moving = !!mv; } } break;
      case 'say': bubble(m.uid, m.text); if (m.uid !== myUid) SND.play('blip'); break;
      case 'party': {
        const had = party;
        party = m.party;
        $('partyCount').textContent = party ? '(' + party.members.length + ')' : '';
        if (party && (!had || had.members.length < party.members.length) && party.members.length > 1) SND.play('chime');
        renderQueue();
        if (!$('partyPanel').hidden) renderParty();
        if (!$('playPanel').hidden) renderPlay();
        rebuildEnts();
        break;
      }
      case 'parties': partiesOpen = m.list; if (!$('partyPanel').hidden) renderParty(); break;
      case 'invite': showInvite(m); break;
      case 'queue': renderQueue(m); break;
      case 'toast': toast(m.text); break;
      case 'go':
        // A falu-játék oldala ezzel a belépővel csatlakozik
        localStorage.setItem('falu-session', JSON.stringify({ code: m.code, pid: m.pid, token: m.token }));
        BANNER.show('Indulás!', { emblem: 'swords', sub: 'Szoba: ' + m.code, ms: 1200 });
        setTimeout(() => { location.href = 'jatek.html?k=' + m.code; }, 1100);
        break;
    }
  }

  $('hubChat').onsubmit = e => {
    e.preventDefault();
    const v = $('hubChatInput').value.trim();
    if (v) send({ t: 'say', text: v });
    $('hubChatInput').value = '';
    $('hubChatInput').blur();
  };

  /* ------------------------------------------------------- bolt, ruhatár */

  // Melyik pult mit árul: Bendegúz a ruhát és a farkas-holmit, Bori néni az állatokat és a tojásokat;
  // a ruhatárban minden látszik, ami a tiéd.
  const CLOTHES = ['hat', 'shirt', 'pants', 'shoes', 'extra', 'fur', 'kfx', 'dfx'];
  const PETS = ['pet', 'pacc', 'egg'];
  const FX_IC = { kfx: ['blood', 'bat', 'moon', 'fog', 'heart', 'fire', 'storm', 'owl', 'skull'], dfx: ['skull', 'ghost', 'sparkle', 'wave', 'sprout', 'brick', 'gift', 'snow'] };
  const sheetMemo = new Map();
  const memo = (key, fn) => { if (!sheetMemo.has(key)) sheetMemo.set(key, fn()); return sheetMemo.get(key); };
  const wolfOf = fur => memo('w' + (fur | 0), () => ART.wolfSheet(fur | 0));
  const petOf = (k, pv, pacc) => memo('p' + k + '_' + (pv | 0) + '_' + (pacc | 0), () => ART.petSheet(k, pv | 0, pacc | 0));

  let shopSlot = 'hat', shopSlots = CLOTHES, wardrobe = false, tryLook = null, prevDir = 0, sel = null;
  function openShop(slot, onlyMine) {
    shopSlot = slot; wardrobe = onlyMine; tryLook = Object.assign({}, me.look); sel = null;
    $('shopTry').textContent = 'Kattints egy darabra: felpróbálhatod.';
    shopSlots = onlyMine ? CLOTHES.concat('pet', 'pacc') : slot === 'pet' ? PETS : CLOTHES;
    $('shopTitle').textContent = onlyMine ? '🪞 Ruhatár' : slot === 'pet' ? '🐾 Bori néni kisállatboltja' : '🛒 Bendegúz boltja';
    closePanels(); $('shopPanel').hidden = false;
    SND.play('door');
    renderShop();
  }
  $('btnShop').onclick = () => openShop('hat', false);
  $('btnWardrobe').onclick = () => openShop('hat', true);
  $('btnPets').onclick = () => openShop('pet', false);
  $('shopTurn').onclick = () => { prevDir = [0, 2, 3, 1][[0, 1, 2, 3].indexOf(prevDir)]; drawPreview(); };

  function drawPreview() {
    const c = $('shopPreview'), g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    const L = tryLook;
    if (shopSlot === 'fur' || shopSlot === 'kfx') {
      g.drawImage(wolfOf(L.fur), 0, prevDir * ART.CH_H, ART.CH_W, ART.CH_H, 20, 20, ART.CH_W * 7, ART.CH_H * 7);
    } else if (PETS.includes(shopSlot)) {
      if (L.pet) g.drawImage(petOf(L.pet, L.pv, L.pacc), 0, prevDir * ART.PET_H, ART.PET_W, ART.PET_H, 32, 30, ART.PET_W * 8, ART.PET_H * 8);
    } else {
      g.drawImage(ART.characterSheet(L), 0, prevDir * ART.CH_H, ART.CH_W, ART.CH_H, 20, 20, ART.CH_W * 7, ART.CH_H * 7);
      if (L.pet) g.drawImage(petOf(L.pet, L.pv, L.pacc), 0, 0, ART.PET_W, ART.PET_H, 112, 132, ART.PET_W * 4, ART.PET_H * 4);
    }
    renderPetInfo();
  }

  function itemThumb(it) {
    const c = el('canvas'); c.width = 16; c.height = 20;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const L = me.look;
    if (it.slot === 'pet') { if (it.v) g.drawImage(petOf(it.v, it.pv, 0), 0, 0, ART.PET_W, ART.PET_H, 2, 3, ART.PET_W, ART.PET_H); else { g.fillStyle = '#5a5262'; g.fillRect(6, 13, 4, 1); } }
    else if (it.slot === 'pacc') g.drawImage(petOf(L.pet || 1, L.pet ? L.pv : 0, it.v), 0, 0, ART.PET_W, ART.PET_H, 2, 3, ART.PET_W, ART.PET_H);
    else if (it.slot === 'fur') g.drawImage(wolfOf(it.v), 0, 0, 16, 20, 0, 0, 16, 20);
    else if (FX_IC[it.slot]) { const ic = ICONS.canvas(FX_IC[it.slot][it.v]); if (ic) g.drawImage(ic, 1, 3); }
    else g.drawImage(ART.characterSheet(Object.assign({}, L, { [it.slot]: it.v, pet: 0 })), 0, 0, 16, 20, 0, 0, 16, 20);
    return c;
  }

  /** A tojásból kikelt színváltozatok (pl. „Arany róka”) külön kártyát kapnak a kisállatok között. */
  function variantItems() {
    const out = [];
    for (const id of me.owned) {
      const m = /^pet:(\d+)@(\d+)$/.exec(id);
      if (!m) continue;
      const base = SHOP.itemOf('pet', +m[1]), V = SHOP.VARIANTS[+m[2]];
      if (base && V) out.push({ id, slot: 'pet', v: base.v, pv: V.v, name: V.name + ' ' + base.name.toLowerCase(), price: 0, variant: V });
    }
    return out;
  }
  const isOn = it => me.look[it.slot] === it.v && (it.slot !== 'pet' || (me.look.pv | 0) === (it.pv | 0));
  const lookWith = (base, it, off) => it.slot === 'pet' ? Object.assign({}, base, { pet: off ? 0 : it.v, pv: off ? 0 : it.pv | 0 }) : Object.assign({}, base, { [it.slot]: off ? 0 : it.v });

  function renderShop() {
    const tabs = $('shopTabs');
    tabs.innerHTML = '';
    for (const slot of shopSlots) {
      const b = el('button', slot === shopSlot ? 'on' : '', SHOP.SLOT_EMOJI[slot] + ' ' + SHOP.SLOT_NAMES[slot]);
      b.onclick = () => { shopSlot = slot; sel = null; tryLook = Object.assign({}, me.look); $('shopTry').textContent = 'Kattints egy darabra: felpróbálhatod.'; renderShop(); };
      tabs.appendChild(b);
    }
    const grid = $('shopGrid');
    grid.innerHTML = '';
    if (shopSlot === 'egg') { renderEggs(grid); drawPreview(); return; }
    let items = SHOP.ITEMS.filter(i => i.slot === shopSlot && (!wardrobe || SHOP.wearable(i.slot, i.v, me.owned)));
    if (shopSlot === 'pet') items = items.concat(variantItems()).sort((a, b) => a.v - b.v || (a.pv | 0) - (b.pv | 0));
    for (const it of items) {
      const own = it.variant || SHOP.wearable(it.slot, it.v, me.owned), on = isOn(it);
      const card = el('div', 'item' + (sel === it.id ? ' sel' : '') + (!own && me.gold < it.price ? ' poor' : '') + (it.variant ? ' variant' : ''));
      if (it.slot === 'pet' && it.v) card.style.setProperty('--tier', SHOP.tierOf(it.v).color);
      if (it.variant) card.style.setProperty('--var', it.variant.color);
      card.appendChild(itemThumb(it));
      card.appendChild(el('b', null, esc(it.name)));
      if (it.slot === 'pet' && it.v) card.appendChild(el('small', 'tier', SHOP.tierOf(it.v).name));
      if (on) card.appendChild(el('span', 'tag on', 'Rajtad'));
      else if (own) card.appendChild(el('span', 'tag own', it.price || it.variant ? '✓ A tiéd' : 'Ingyenes'));
      else card.appendChild(el('span', 'price', '<span class="coin"></span>' + it.price));
      const btn = el('button', own ? '' : 'primary', on ? 'Levesz' : own ? 'Felveszem' : 'Megveszem');
      if (on && it.v === 0) btn.disabled = true;
      btn.onclick = async ev => {
        ev.stopPropagation();
        try {
          if (!own) {
            const r = await api('/api/buy', { item: it.id });
            me = r.user;
            SND.play('coin');
            BANNER.show('Megvetted!', { emblem: 'crown', sub: it.name + ' — ' + it.price + ' arany', ms: 1600 });
          }
          await wear(lookWith(me.look, it, on));
        } catch (err) { toast(err.message); SND.play('warn'); }
      };
      card.appendChild(btn);
      card.onclick = () => {
        sel = it.id; tryLook = lookWith(me.look, it, false);
        $('shopTry').textContent = (it.desc ? it.name + ': ' + it.desc : 'Felpróbálva: ' + it.name);
        renderShop();
      };
      grid.appendChild(card);
    }
    if (!items.length) grid.appendChild(el('p', 'muted', 'Ebben még nincs semmid — nézz be a boltba!'));
    drawPreview();
  }
  async function wear(look) {
    const r = await api('/api/look', { look });
    me = r.user; tryLook = Object.assign({}, me.look);
    renderMe(); renderShop();
  }

  /* ----------------------------------------- a kisállatod: neve és hűsége */

  function renderPetInfo() {
    const box = $('petInfo');
    const show = PETS.includes(shopSlot) && me.look.pet;
    box.hidden = !show;
    if (!show) return;
    const k = me.look.pet, info = (me.pets || {})[k] || { g: 0, n: '' };
    const lv = SHOP.loyaltyOf(info.g), next = SHOP.LOYALTY[lv];
    const it = SHOP.itemOf('pet', k), V = SHOP.VARIANTS[me.look.pv | 0];
    box.innerHTML = '';
    box.appendChild(el('div', 'pi-name', esc(info.n || ((me.look.pv ? V.name + ' ' : '') + it.name))));
    const hearts = el('div', 'pi-hearts');
    for (let i = 1; i <= 5; i++) hearts.appendChild(el('span', i <= lv ? 'on' : '', '♥'));
    box.appendChild(hearts);
    box.appendChild(el('small', 'muted', next != null ? info.g + ' közös játék — a következő szívhez még ' + (next - info.g) : 'Teljes hűség! Szívecskéket szór maga körül.'));
    const f = el('form', 'pi-form');
    const inp = el('input'); inp.maxLength = 12; inp.placeholder = 'Adj neki nevet…'; inp.value = info.n || '';
    const b = el('button', 'mini', 'Elnevezem');
    f.append(inp, b);
    f.onsubmit = async ev => {
      ev.preventDefault();
      try { const r = await api('/api/petname', { pet: k, name: inp.value }); me = r.user; SND.play('chime'); renderShop(); }
      catch (err) { toast(err.message); }
    };
    box.appendChild(f);
  }

  /* ------------------------------------------------- tojások és a rulett */

  /** Pixeles tojás: az erdei krémszínű, zöld pöttyös; a holdtojás éjkék, ezüst holdsarlóval. */
  function eggCanvas(id) {
    return memo('egg' + id, () => {
      const c = document.createElement('canvas'); c.width = 14; c.height = 17;
      const g = c.getContext('2d');
      const hold = id === 'hold';
      const inside = (x, y) => { const nx = (x + 0.5 - 7) / 6, ny = (y + 0.5 - 9.5) / (y < 9.5 ? 8.5 : 6.5); return nx * nx + ny * ny <= 1; };
      for (let y = 0; y < 17; y++) for (let x = 0; x < 14; x++) {
        if (!inside(x, y)) { if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) { g.fillStyle = '#1a120d'; g.fillRect(x, y, 1, 1); } continue; }
        const shade = x + y > 16 ? 1 : 0;
        g.fillStyle = hold ? (shade ? '#1c2650' : '#2e3e78') : (shade ? '#cdb88e' : '#efe2c4');
        g.fillRect(x, y, 1, 1);
      }
      const dots = hold ? [] : [[4, 6, '#6a9a3a'], [9, 5, '#6a9a3a'], [7, 10, '#6a9a3a'], [3, 12, '#5a8a2e'], [10, 12, '#5a8a2e'], [8, 7, '#8aba5a']];
      for (const [x, y, col] of dots) { g.fillStyle = col; g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 1); }
      if (hold) {
        g.fillStyle = '#e8ecff'; for (const [x, y] of [[8, 5], [9, 6], [9, 7], [9, 8], [8, 9], [7, 9]]) g.fillRect(x, y, 1, 1);
        g.fillStyle = '#fff2a0'; for (const [x, y] of [[4, 6], [5, 11], [10, 12], [3, 9]]) g.fillRect(x, y, 1, 1);
      }
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(4, 4, 1, 2); g.fillRect(5, 3, 1, 1);
      return c;
    });
  }
  const big = (src, scale, cls) => { const c = el('canvas', cls); c.width = src.width * scale; c.height = src.height * scale; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, c.width, c.height); return c; };

  function renderEggs(grid) {
    for (const egg of SHOP.EGGS) {
      const card = el('div', 'item egg-card' + (me.gold < egg.price ? ' poor' : ''));
      card.appendChild(big(eggCanvas(egg.id), 3));
      card.appendChild(el('b', null, esc(egg.name)));
      card.appendChild(el('small', 'muted', 'Legendás esély: ' + egg.tiers[4] + '%'));
      card.appendChild(el('span', 'price', '<span class="coin"></span>' + egg.price));
      const b = el('button', 'primary', 'Megnézem');
      b.onclick = ev => { ev.stopPropagation(); openEgg(egg); };
      card.onclick = () => openEgg(egg);
      card.appendChild(b);
      grid.appendChild(card);
    }
    grid.appendChild(el('p', 'muted egg-note', 'A tojásból véletlenszerű kisállat kel ki — kis eséllyel különleges színváltozatban (jeges, arany, szellemjárta, árnyék), ami csak így szerezhető. Ha már megvolt pont az, az ár egy részét visszakapod.'));
  }

  // A rulett: a kártyák szalagja balra pörög, és a középső jelnél áll meg — azon, amit a szerver sorsolt.
  const CARD_W = 100, REEL_N = 64, WIN_AT = 56;
  let egg = null, spinning = false;
  function openEgg(e) {
    egg = e;
    closePanels();
    $('eggPanel').hidden = false;
    $('eggTitle').textContent = e.name;
    $('eggResult').innerHTML = '';
    eggPic('');
    renderOdds();
    fillReel(null);
    eggButtons();
    SND.play('door');
  }
  /** A nagy tojás a szalag alatt: lebeg, pörgés közben remeg, a végén szétpattan. */
  function eggPic(state) {
    const box = $('eggPic');
    if (box.dataset.egg !== egg.id) { box.innerHTML = ''; box.appendChild(big(eggCanvas(egg.id), 1)); box.dataset.egg = egg.id; }
    box.className = state;
  }
  function eggButtons() {
    const go = $('eggGo');
    go.innerHTML = 'Feltöröm — <span class="coin"></span>' + egg.price;
    go.disabled = spinning || me.gold < egg.price;
    go.title = me.gold < egg.price ? 'Nincs elég aranyad' : '';
    $('eggBack').disabled = spinning;
  }
  function renderOdds() {
    const box = $('eggOdds');
    box.innerHTML = '';
    box.appendChild(el('h3', null, 'Esélyek'));
    SHOP.TIERS.forEach((t, i) => {
      const row = el('div', 'odd');
      row.style.setProperty('--tier', t.color);
      const head = el('div', 'odd-h');
      head.append(el('b', null, t.name), el('span', null, fmtPct(egg.tiers[i])));
      row.appendChild(head);
      const pets = el('div', 'odd-pets');
      for (const k of t.pets) { const c = big(cropPet(k, 0), 2); c.title = SHOP.itemOf('pet', k).name + ' — ' + fmtPct(egg.tiers[i] / t.pets.length); pets.appendChild(c); }
      row.appendChild(pets);
      box.appendChild(row);
    });
    box.appendChild(el('h3', null, 'Különleges szín'));
    const vs = el('div', 'odd-vars');
    SHOP.VARIANTS.slice(1).forEach((v, i) => {
      const r = el('div', 'odd-var');
      r.style.setProperty('--var', v.color);
      r.append(big(cropPet(1, v.v), 2), el('b', null, v.name), el('span', null, fmtPct(egg.variants[i])));
      vs.appendChild(r);
    });
    box.appendChild(vs);
    box.appendChild(el('small', 'muted', 'Ha már megvolt: ' + egg.refund + ' arany vissza.'));
  }
  const fmtPct = n => (Math.round(n * 100) / 100).toString().replace('.', ',') + '%';
  const cropPet = (k, pv) => memo('crop' + k + '_' + pv, () => { const c = document.createElement('canvas'); c.width = ART.PET_W; c.height = ART.PET_H; c.getContext('2d').drawImage(petOf(k, pv, 0), 0, 0, ART.PET_W, ART.PET_H, 0, 0, ART.PET_W, ART.PET_H); return c; });

  function reelCard(roll) {
    const t = SHOP.TIERS.find(x => x.id === roll.tier);
    const card = el('div', 'reel-card' + (roll.pv ? ' shiny' : ''));
    card.style.setProperty('--tier', t.color);
    if (roll.pv) card.style.setProperty('--var', SHOP.VARIANTS[roll.pv].color);
    card.appendChild(big(cropPet(roll.pet, roll.pv), 5));
    return card;
  }
  function fillReel(win) {
    const strip = $('eggStrip');
    strip.innerHTML = '';
    strip.style.transition = 'none';
    strip.style.transform = 'translateX(0px)';
    for (let i = 0; i < REEL_N; i++) strip.appendChild(reelCard(i === WIN_AT && win ? win : SHOP.rollEgg(egg.id, Math.random)));
  }
  $('eggGo').onclick = async () => {
    if (spinning || !egg) return;
    let r;
    try { r = await api('/api/egg', { egg: egg.id }); }
    catch (err) { toast(err.message); SND.play('warn'); return; }
    spinning = true;
    $('eggResult').innerHTML = '';
    eggPic('shake');
    eggButtons();
    fillReel(r.roll);
    me.gold = r.user.gold; renderMe();
    SND.play('crack');
    const reel = $('eggReel'), strip = $('eggStrip');
    const rw = reel.clientWidth;
    const target = WIN_AT * CARD_W + CARD_W / 2 - rw / 2 + (Math.random() * 0.7 - 0.35) * (CARD_W - 12);
    const DUR = 5600, t0 = performance.now();
    let lastIdx = -1;
    const step = now => {
      const t = Math.min(1, (now - t0) / DUR);
      const x = target * (1 - Math.pow(1 - t, 4));
      strip.style.transform = 'translateX(' + (-x).toFixed(1) + 'px)';
      const idx = Math.floor((x + rw / 2) / CARD_W);
      if (idx !== lastIdx) { lastIdx = idx; SND.play('tick'); }
      if (t < 1) requestAnimationFrame(step);
      else reveal(r);
    };
    requestAnimationFrame(step);
  };
  function reveal(r) {
    spinning = false;
    const roll = r.roll, t = SHOP.TIERS.find(x => x.id === roll.tier), V = SHOP.VARIANTS[roll.pv];
    eggPic('gone');
    // A tojás szétpattan, és a helyén ott ül a kikelt állat.
    setTimeout(() => {
      const box = $('eggPic');
      box.innerHTML = ''; box.dataset.egg = '';
      box.appendChild(big(cropPet(r.roll.pet, r.roll.pv), 7));
      box.style.setProperty('--tier', (r.roll.pv ? SHOP.VARIANTS[r.roll.pv] : SHOP.TIERS.find(x => x.id === r.roll.tier)).color);
      box.className = 'born';
    }, 420);
    const win = $('eggStrip').children[WIN_AT];
    if (win) win.classList.add('won');
    me = r.user; renderMe();
    const name = (roll.pv ? V.name + ' ' : '') + SHOP.itemOf('pet', roll.pet).name.toLowerCase();
    const res = $('eggResult');
    res.innerHTML = '';
    res.style.setProperty('--tier', roll.pv ? V.color : t.color);
    res.appendChild(el('b', null, esc(name.charAt(0).toUpperCase() + name.slice(1))));
    res.appendChild(el('span', 'tier', t.name + (roll.pv ? ' · ' + V.name + ' változat' : '')));
    if (roll.dup) res.appendChild(el('small', null, 'Ez már megvolt — ' + roll.refund + ' aranyat visszakaptál.'));
    else {
      const b = el('button', 'mini primary', 'Felveszem');
      b.onclick = async () => { try { await wear(Object.assign({}, me.look, { pet: roll.pet, pv: roll.pv })); SND.play('chime'); b.disabled = true; b.textContent = 'Rajtad'; } catch (err) { toast(err.message); } };
      res.appendChild(b);
    }
    const rank = SHOP.TIERS.indexOf(t);
    if (roll.pv || rank >= 2) {
      BANNER.show(roll.pv ? V.name + ' változat!' : t.name + '!', { theme: rank >= 4 || roll.pv === 2 ? 'gold' : rank === 3 || roll.pv === 4 ? 'red' : 'blue', emblem: 'crown', sub: name, ms: 2600 });
      SND.play(rank >= 3 || roll.pv ? 'victory' : 'fanfare');
    } else SND.play(roll.dup ? 'coin' : 'chime');
    eggButtons();
  }
  $('eggBack').onclick = () => { if (spinning) return; $('eggPanel').hidden = true; openShop('pet', false); shopSlot = 'egg'; renderShop(); };

  /* ------------------------------------------------------------- csapat */

  function openParty() { closePanels(); $('partyPanel').hidden = false; renderParty(); }
  $('btnParty').onclick = openParty;

  function renderParty() {
    const box = $('partyBox');
    box.innerHTML = '';
    if (!party) {
      box.appendChild(el('p', 'muted', 'Még nem vagy csapatban. Alakíts egyet, és hívd meg a barátaidat — vagy csatlakozz egy nyitott csapathoz lent.'));
      const t = el('div', 'party-tools');
      const a = el('button', 'primary', '🔒 Zárt csapat'), b = el('button', '', '🌍 Nyitott csapat');
      a.onclick = () => send({ t: 'party', op: 'create', open: false });
      b.onclick = () => send({ t: 'party', op: 'create', open: true });
      t.append(a, b); box.appendChild(t);
    } else {
      const lead = party.leader === myUid;
      for (const m of party.members) {
        const u = roster.find(r => r.uid === m.uid);
        const row = el('div', 'member');
        const c = el('canvas'); c.width = 16; c.height = 20; if (u) face(c, u.look);
        row.append(c, el('span', 'nm', esc(m.name) + (m.uid === party.leader ? ' <span class="crown">👑</span>' : '')));
        if (lead && m.uid !== myUid) { const k = el('button', 'mini ghost', '✕'); k.title = 'Kidobás'; k.onclick = () => send({ t: 'party', op: 'kick', uid: m.uid }); row.appendChild(k); }
        box.appendChild(row);
      }
      const t = el('div', 'party-tools');
      if (lead) {
        const tg = el('div', 'toggle');
        const c1 = el('button', party.open ? '' : 'on', '🔒 Zárt'), c2 = el('button', party.open ? 'on' : '', '🌍 Nyitott');
        c1.onclick = () => send({ t: 'party', op: 'set', open: false }); c2.onclick = () => send({ t: 'party', op: 'set', open: true });
        tg.append(c1, c2); t.appendChild(tg);
      }
      const inp = el('input'); inp.placeholder = 'Barátod neve…'; inp.maxLength = 16;
      const inv = el('button', 'primary', '📨 Meghívás');
      inv.onclick = () => { if (inp.value.trim()) send({ t: 'party', op: 'invite', name: inp.value.trim() }); inp.value = ''; };
      const lv = el('button', 'ghost', 'Kilépés a csapatból');
      lv.onclick = () => send({ t: 'party', op: 'leave' });
      t.append(inp, inv, lv);
      box.appendChild(t);
      box.appendChild(el('p', 'muted', party.open ? 'Nyitott: bárki csatlakozhat a hirdetőtábláról.' : 'Zárt: csak az jöhet, akit meghívsz.'));
    }
    const ol = $('onlineList');
    ol.innerHTML = '';
    for (const u of roster) {
      if (u.uid === myUid) continue;
      const row = el('div', 'online');
      const c = el('canvas'); c.width = 16; c.height = 20; face(c, u.look);
      row.append(c, el('span', 'nm', esc(u.name) + (u.party ? ' <small class="muted">(csapatban)</small>' : '')));
      if (!party || !party.members.some(m => m.uid === u.uid)) { const b = el('button', 'mini', '📨 Meghív'); b.onclick = () => send({ t: 'party', op: 'invite', name: u.name }); row.appendChild(b); }
      ol.appendChild(row);
    }
    if (ol.children.length === 0) ol.appendChild(el('p', 'muted', 'Rajtad kívül most senki sincs a fogadóban.'));
    const op = $('openParties');
    op.innerHTML = '';
    for (const p of partiesOpen) {
      if (party && p.id === party.id) continue;
      const row = el('div', 'oparty', '<span class="nm">👥 <b>' + esc(p.leader) + '</b> csapata · ' + p.n + ' fő · ' + (p.mode === 'hunt' ? '🎯 Vadászat' : '🏘️ Falu') + (p.queued ? ' · <i>keres</i>' : '') + '</span>');
      const b = el('button', 'mini primary', 'Csatlakozom');
      b.onclick = () => send({ t: 'party', op: 'join', party: p.id });
      row.appendChild(b); op.appendChild(row);
    }
    if (!op.children.length) op.appendChild(el('p', 'muted', 'Nincs nyitott csapat. Indíts egy nyílt játékot, és a párosító idegenekkel tölti fel a szobát!'));
  }

  let invitePending = null;
  function showInvite(m) {
    invitePending = m.party;
    $('inviteFrom').textContent = m.from;
    $('inviteCard').hidden = false;
    SND.play('chime');
    clearTimeout(showInvite.t); showInvite.t = setTimeout(() => { $('inviteCard').hidden = true; }, 30000);
  }
  $('inviteYes').onclick = () => { send({ t: 'party', op: 'accept', party: invitePending }); $('inviteCard').hidden = true; };
  $('inviteNo').onclick = () => { $('inviteCard').hidden = true; };

  /* -------------------------------------------------------------- játék */

  let playMode = 'hunt';
  function openPlay() { closePanels(); $('playPanel').hidden = false; renderPlay(); }
  $('btnPlay').onclick = openPlay;
  for (const b of document.querySelectorAll('.pm')) b.onclick = () => { playMode = b.dataset.mode; renderPlay(); };

  function renderPlay() {
    for (const b of document.querySelectorAll('.pm')) b.classList.toggle('on', b.dataset.mode === playMode);
    const sel = $('playMap'), cur = sel.value;
    sel.innerHTML = '<option value="">🎲 Véletlen pálya</option>';
    for (const k of F.MAP_KEYS) {
      if (playMode !== 'hunt' && F.huntOnly(k)) continue;
      const m = F.MAPS[k];
      sel.appendChild(el('option', null, m.emoji + ' ' + esc(m.name) + (playMode === 'hunt' && (F.hasHunt(k) || F.huntOnly(k)) ? ' — vadászpálya' : '')));
      sel.lastChild.value = k;
    }
    if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
    const lead = !party || party.leader === myUid;
    $('goClosed').disabled = !lead; $('goOpen').disabled = !lead;
    const n = party ? party.members.length : 1;
    $('playNote').textContent = !lead ? 'A csapat vezetője indítja a játékot.'
      : 'Zárt játék: csak ti ' + n + '-an (a szobakóddal később is hívhattok embereket; legalább 3 fő kell az indításhoz). Nyílt játék: a párosító legalább 3, legfeljebb 12 főre tölti fel idegenekkel.';
  }
  $('goClosed').onclick = () => send({ t: 'party', op: 'play', mode: playMode, map: $('playMap').value || null, match: false });
  $('goOpen').onclick = () => { send({ t: 'party', op: 'play', mode: playMode, match: true }); closePanels(); };

  function renderQueue(m) {
    const q = $('hubQueue');
    if (!party || !party.queued) { q.hidden = true; return; }
    q.hidden = false;
    q.innerHTML = '🔎 Játékosokat keresünk… ' + (m ? '<b>' + m.waiting + '</b> / ' + m.need + ' fő' : '') + ' <button class="mini ghost" id="unq">Mégse</button>';
    $('unq').onclick = () => send({ t: 'party', op: 'unqueue' });
  }

  /* ---------------------------------------------------------- szobakód */

  $('btnCode').onclick = () => { closePanels(); $('codePanel').hidden = false; $('codeInput').focus(); };
  $('codeForm').onsubmit = e => { e.preventDefault(); const k = $('codeInput').value.trim().toUpperCase(); if (k) location.href = 'jatek.html?k=' + encodeURIComponent(k); };

  /* --------------------------------------------------------------- egyéb */

  function closePanels() { for (const p of document.querySelectorAll('.fp')) p.hidden = true; }
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = closePanels;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanels(); });
  $('btnSound').onclick = () => { $('btnSound').textContent = SND.toggle() ? '🔊' : '🔈'; };
  $('btnLogout').onclick = async () => { await api('/api/logout', {}).catch(() => {}); location.reload(); };

  /* ---------------------------------------------------------- indulás */

  (async () => {
    try {
      me = (await api('/api/me')).user;
      if (afterLogin()) return;
      enterHub(false);
    } catch (e) { showAuth(false); }
  })();
})();
