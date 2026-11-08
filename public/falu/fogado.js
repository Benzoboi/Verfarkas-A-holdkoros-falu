/* A Holdkóros Fogadó: belépés, majd egy sétálható kocsma, ahol látod a többieket, vásárolsz,
   öltözöl, csapatot alakítasz, és innen indulsz játszani. */
(function () {
  'use strict';

  const EMOTE = window.FALU_EMOTE;
  const F = window.FALU, ART = window.FALU_ART, SHOP = window.FALU_SHOP, SND = window.FALU_SOUND, BANNER = window.FALU_BANNER, ICONS = window.FALU_ICONS;
  const T = 16;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let me = null;          // a fiókod (név, arany, kinézet, ruhatár)
  window.FOGADO_LOOK = () => (me && me.look) || {};   // a tábor-RPG harc-visszajátszásához (hero.js)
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
   * A fogadó: a Holdkóros tábor — erdei tisztás esténként, házak nélkül. Középen nagy tábortűz
   * farönkpadokkal és fényfüzérrel; Bendegúz árusszekere, Bori néni állatos kordéja a karámmal,
   * Szilárd szabósátra, vadászsátrak, kőkör a Dicsőségfal körül, tó stéggel, és délen a fáklyás
   * ösvény, amin át játszani indulsz. (34×22 csempe — a szerver hub.js-e is ennyivel számol.)
   */
  // A tábor 34 csempe széles volt; keletre, a patakon túl jön az RPG-negyed (rpg-camp.js), összesen 54.
  const OLD_W = 34, HW = window.RPG_CAMP ? 54 : OLD_W, HH = 22;
  const GRID = Array.from({ length: HH }, () => Array(HW).fill('.'));
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= HW || y >= HH ? 'T' : GRID[y][x]);
  const HOMES = [];
  // A tábor építményei (rajzolt képek): hol állnak, és mekkora helyet foglalnak el (ezeken nem lehet átmenni).
  const CAMP = [
    { key: 'wagon', x: 6.5 * T, y: 7 * T, block: [4 * T + 2, 4 * T + 12, 9 * T - 2, 7 * T - 2] },
    { key: 'petcart', x: 21.5 * T, y: 7 * T, block: [19 * T + 6, 5 * T + 4, 24 * T - 4, 7 * T - 2] },
    { key: 'tailor', x: 6.5 * T, y: 17 * T, block: [4 * T, 14 * T, 9 * T, 17 * T - 2] },
    { key: 'tentA', x: 12.5 * T, y: 5 * T, block: [11.6 * T, 4 * T, 13.4 * T, 5 * T - 1] },
    { key: 'tentB', x: 23 * T, y: 17.5 * T, block: [22 * T, 16.5 * T, 24 * T, 17.5 * T - 1] },
    { key: 'tentA', x: 12 * T, y: 19.5 * T, block: [11 * T, 18.5 * T, 13 * T, 19.5 * T - 1] },
    { key: 'crates', x: 10 * T, y: 7 * T, block: [9.3 * T, 6.3 * T, 10.7 * T, 7 * T - 1] },
    { key: 'barrels', x: 3.4 * T, y: 7 * T, block: [2.8 * T, 6.4 * T, 4 * T, 7 * T - 1] },
    { key: 'rack', x: 10 * T, y: 16.8 * T, block: [9.4 * T, 16.2 * T, 10.6 * T, 16.8 * T - 1] }
  ];
  if (window.RPG_CAMP) CAMP.push(...RPG_CAMP.camp(T));
  // farönkpadok a tűz körül (képpontban: közép, alsó él)
  const LOGS = [[13.6, 10.7, 0], [18.4, 10.7, 0], [13.6, 12.6, 0], [18.4, 12.6, 0], [16, 9.2, 1], [16, 14.1, 1]].map(([x, y, h]) => [x * T, y * T, h]);
  // Fáklyák az indulás ösvényén és a tűz körül, fényfüzér-oszlopok a tér sarkain.
  const TORCHES = [[15 * T + 4, 20 * T + 4], [18 * T + 12, 20 * T + 4], [14 * T + 2, 15 * T + 4], [19 * T + 14, 15 * T + 4]];
  const POLES = [[12 * T + 8, 7 * T + 10], [20 * T + 8, 7 * T + 10], [20 * T + 8, 14 * T + 14], [12 * T + 8, 14 * T + 14]];
  (function buildCamp() {
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < HW && y < HH) GRID[y][x] = c; };
    const hline = (x0, x1, y, c) => { for (let x = x0; x <= x1; x++) set(x, y, c); };
    const vline = (x, y0, y1, c) => { for (let y = y0; y <= y1; y++) set(x, y, c); };
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // sűrű erdő körben
    // (a régi tábor pontosan ugyanúgy épül, mint eddig: a keleti negyed a végén, saját véletlennel jön)
    for (let x = 0; x < OLD_W; x++) { set(x, 0, 'T'); set(x, 1, 'T'); set(x, HH - 1, 'T'); if (rnd() < 0.7) set(x, 2, 'T'); if (rnd() < 0.5) set(x, HH - 2, 'T'); }
    for (let y = 0; y < HH; y++) { set(0, y, 'T'); set(1, y, 'T'); set(OLD_W - 1, y, 'T'); if (rnd() < 0.6) set(OLD_W - 2, y, 'T'); if (rnd() < 0.55) set(2, y, 'T'); }
    // patak fentről a tóig, a tó a délkeleti sarokban, stéggel
    for (let y = 2; y <= 13; y++) { set(30, y, '~'); if (y > 6) set(31, y, '~'); }
    for (let y = 13; y <= 19; y++) for (let x = 25; x <= 32; x++) { const nx = (x - 28.8) / 3.4, ny = (y - 16.3) / 2.6; if (nx * nx + ny * ny <= 1) set(x, y, '~'); }
    hline(24, 26, 16, '#');
    // a tűzrakóhely: kerek, kitaposott tisztás, középen a tűz, körben farönkpadok
    const FX = 16, FY = 11;
    for (let y = FY - 4; y <= FY + 4; y++) for (let x = FX - 5; x <= FX + 5; x++) { const d = Math.hypot((x - FX) / 1.3, y - FY); if (d <= 3.3) set(x, y, ':'); }
    set(FX, FY, '0');
    // a farönkpadok rajzolt képek (a földes tisztáson, nem fűcsempén)
    set(20, 11, 'N');
    // kitaposott kör a Dicsőségfal körül (az állókövek a jelenetben állnak)
    for (let y = 12; y <= 14; y++) for (let x = 8; x <= 12; x++) if (Math.hypot((x - 10) / 1.4, y - 13) <= 1.3) set(x, y, ':');
    // a karám Bori néni kordéja mellett (kisállatok kószálnak benne)
    for (let x = 25; x <= 29; x++) { set(x, 3, 'F'); set(x, 7, 'F'); }
    for (let y = 3; y <= 7; y++) { set(25, y, 'F'); set(29, y, 'F'); }
    for (let y = 4; y <= 6; y++) for (let x = 26; x <= 28; x++) set(x, y, 'y');
    // ösvények: a tűztől a szekérhez, a kordéhoz, a sátorhoz, a tóhoz és délre, az indulás felé
    hline(5, 11, 8, ':'); vline(11, 8, 9, ':');
    hline(21, 24, 8, ':'); vline(21, 8, 9, ':'); hline(21, 29, 11, ':'); set(30, 11, '#'); set(31, 11, '#'); set(32, 11, ':');
    vline(7, 17, 18, ':'); hline(7, 13, 18, ':'); vline(13, 14, 18, ':');
    hline(21, 23, 15, ':'); vline(23, 15, 16, ':');
    for (const x of [16, 17]) vline(x, 15, HH - 1, ':');
    // szórt fenyők, bokrok, virágok, páfrány — az utaktól, építményektől távol
    const inCamp = (x, y) => CAMP.some(c => x * T + 8 > c.block[0] - 10 && x * T + 8 < c.block[2] + 10 && y * T + 8 > c.block[1] - 12 && y * T + 8 < c.block[3] + 8);
    const free = (x, y) => { if (inCamp(x, y)) return false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = tileAt(x + dx, y + dy); if (c !== '.' && c !== 'T' && c !== ',') return false; } return true; };
    for (let y = 3; y < HH - 2; y++) for (let x = 3; x < OLD_W - 3; x++) {
      if (GRID[y][x] !== '.') continue;
      const r = rnd();
      if (free(x, y) && r < 0.08) set(x, y, 'T');
      else if (free(x, y) && r < 0.12) set(x, y, 'B');
      else if (r < 0.22 && !inCamp(x, y)) set(x, y, ',');
    }
    if (window.RPG_CAMP) RPG_CAMP.buildEast({ set, GRID, OLD_W, HW, HH });
  })();
  const WALK = new Set(['.', ',', ':', '=', '#', 'y']);
  const MONUMENT = { x: 10 * T + 8, y: 13 * T + 10 };
  /* ------------------------------------------- a tábor rajzai (pixel-art) */

  function campTextures() {
    const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      const r = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
      fn(r, g); return c; };
    const shadow = (r, w, h) => { for (let x = 4; x < w - 4; x++) r(x, h - 3, 1, 3, 'rgba(0,0,0,0.28)'); };
    const wheel = (r, cx, cy, R) => {
      for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; r(Math.round(cx + Math.cos(t) * R), Math.round(cy + Math.sin(t) * R), 1, 1, '#2a1a0c'); r(Math.round(cx + Math.cos(t) * (R - 1)), Math.round(cy + Math.sin(t) * (R - 1)), 1, 1, '#6a4422'); }
      for (let k = 0; k < 6; k++) { const t = k / 6 * Math.PI; for (let d = -R + 2; d <= R - 2; d++) r(Math.round(cx + Math.cos(t) * d), Math.round(cy + Math.sin(t) * d), 1, 1, '#5a3a1e'); }
      r(cx - 1, cy - 1, 3, 3, '#2a1a0c');
    };
    // Bendegúz árusszekere: piros-krém csíkos ponyva, oldalt kinyitott pult árukkal, elöl lámpás
    const wagon = mk(64, 52, (r) => {
      shadow(r, 64, 52);
      for (let x = 6; x <= 56; x++) {
        const top = 6 + Math.round(Math.pow((x - 31) / 25, 2) * 12);
        const stripe = Math.floor((x - 6) / 6) % 2 ? '#b8402e' : '#efe2c4';
        r(x, top, 1, 28 - top, stripe);
        r(x, top, 1, 1, '#2a1a10');
        if (x > 8 && x < 54) r(x, top + 1, 1, 1, x % 6 === 0 ? '#ffffff' : stripe);
      }
      r(6, 18, 1, 10, '#2a1a10'); r(56, 18, 1, 10, '#2a1a10');
      r(4, 28, 56, 12, '#8a5a2e'); r(4, 28, 56, 2, '#5a3a1e'); r(4, 34, 56, 1, '#6a4220'); r(4, 39, 56, 1, '#4a2e16');
      for (let x = 10; x < 58; x += 12) r(x, 30, 1, 9, '#6a4220');
      // a kinyitott pult a felénk eső oldalon: üvegek, kalapok, posztó
      r(20, 24, 24, 5, '#3a2414'); r(20, 23, 24, 1, '#c99a4a');
      for (const [x, c] of [[22, '#4a9ae8'], [25, '#e0402e'], [28, '#5ab84a'], [31, '#f6d04a'], [34, '#a866e0'], [37, '#4a9ae8'], [40, '#f08a2a']]) { r(x, 20, 2, 4, c); r(x, 19, 2, 1, '#e8e0d0'); }
      r(30, 14, 6, 2, '#1c1a22'); r(31, 10, 4, 4, '#1c1a22'); r(30, 13, 6, 1, '#b8402e');   // cilinder a ponyva alatt
      // cégér: aranyérme a deszkán
      r(46, 30, 9, 8, '#5a3a1e'); r(48, 31, 5, 6, '#f2c94c'); r(49, 32, 3, 4, '#c08a1a'); r(49, 32, 1, 1, '#fff2a0');
      wheel(r, 15, 42, 8); wheel(r, 49, 42, 8);
      r(0, 34, 6, 2, '#5a3a1e');                                                           // rúd
      r(4, 16, 1, 6, '#2a2a30'); r(2, 22, 5, 1, '#2a2a30'); r(2, 23, 5, 5, '#2a2a30'); r(3, 24, 3, 3, '#ffd25a'); r(4, 25, 1, 1, '#fff6c8');   // lámpás
    });
    // Bori néni kordéja: rácsos ketrecek kisállatokkal, tetején széna, oldalán mancs
    const petcart = mk(56, 46, (r) => {
      shadow(r, 56, 46);
      r(6, 10, 44, 24, '#7a5434'); r(6, 10, 44, 2, '#5a3a1e');
      for (const [x0, col] of [[9, '#1c1a20'], [23, '#b07c48'], [37, '#f6f6f2']]) {
        r(x0, 14, 11, 16, '#2a1a10'); r(x0 + 1, 15, 9, 14, '#3a2a1e');
        r(x0 + 3, 21, 5, 5, col); r(x0 + 4, 19, 3, 3, col); r(x0 + 4, 20, 1, 1, '#f3d36b'); r(x0 + 6, 20, 1, 1, '#f3d36b');   // egy-egy állatka
        for (let x = x0 + 1; x < x0 + 11; x += 2) r(x, 15, 1, 14, '#9a7048');            // rács
      }
      for (let x = 4; x < 52; x++) r(x, 6 + (x % 5 === 0 ? 0 : 1), 1, 4, x % 3 ? '#e8c860' : '#c8a040');   // széna
      r(6, 34, 44, 4, '#5a3a1e');
      r(30, 36, 8, 6, '#efe2c4'); r(32, 38, 2, 2, '#8a5a2e'); r(35, 38, 2, 2, '#8a5a2e'); r(33, 40, 3, 2, '#8a5a2e');   // mancsos tábla
      wheel(r, 14, 38, 7); wheel(r, 44, 38, 7);
    });
    // Szilárd szabósátra: lila, aranyszegélyes nagy sátor, nyitott bejárat tükörrel, csúcsán zászló
    const tailor = mk(68, 60, (r) => {
      shadow(r, 68, 60);
      const cx = 34, top = 8, base = 54;
      for (let y = top; y < base; y++) {
        const half = Math.round((y - top) / (base - top) * 31) + 1;
        for (let x = cx - half; x <= cx + half; x++) {
          const stripe = Math.floor((x - cx + 64) / 7) % 2 ? '#5a3a7a' : '#6e4a94';
          r(x, y, 1, 1, x === cx - half || x === cx + half ? '#2a1a3a' : stripe);
        }
      }
      for (let x = cx - 32; x <= cx + 32; x++) r(x, base - 1, 1, 2, '#e8b840');   // aranyszegély
      for (let y = top; y < base; y++) { const half = Math.round((y - top) / (base - top) * 31) + 1; r(cx - half, y, 1, 1, '#e8b840'); r(cx + half, y, 1, 1, '#e8b840'); }
      // nyitott bejárat, bent tükör és meleg fény
      for (let y = 26; y < base - 1; y++) { const half = Math.round((y - 26) / (base - 26) * 11); r(cx - half, y, half * 2 + 1, 1, '#2a1a10'); }
      r(cx - 4, 36, 8, 14, '#8a6a30'); r(cx - 3, 37, 6, 12, '#a8d8f0'); r(cx - 2, 38, 2, 6, '#e8f8ff');
      for (let y = 26; y < base; y++) { const half = Math.round((y - 26) / (base - 26) * 11); r(cx - half - 1, y, 1, 1, '#c8a040'); r(cx + half + 1, y, 1, 1, '#c8a040'); }
      r(cx, 0, 1, 9, '#2a1a10'); r(cx + 1, 0, 8, 2, '#d83a3a'); r(cx + 1, 2, 6, 2, '#d83a3a'); r(cx + 1, 4, 3, 1, '#d83a3a');   // zászló
      // olló-cégér a bejárat fölött
      r(cx - 3, 20, 2, 2, '#d8d8e0'); r(cx + 2, 20, 2, 2, '#d8d8e0'); r(cx - 1, 22, 3, 1, '#d8d8e0'); r(cx, 23, 1, 3, '#d8d8e0');
    });
    // vadászsátrak: zöld vászon, hátul sötétebb oldal
    const tent = (body, dark) => mk(36, 28, (r) => {
      shadow(r, 36, 28);
      for (let y = 4; y < 25; y++) { const half = Math.round((y - 4) / 21 * 16) + 1; for (let x = 18 - half; x <= 18 + half; x++) r(x, y, 1, 1, x < 18 ? body : dark); r(18 - half, y, 1, 1, '#1a1a12'); r(18 + half, y, 1, 1, '#1a1a12'); }
      for (let y = 12; y < 25; y++) { const half = Math.round((y - 12) / 13 * 5); r(18 - half, y, half * 2 + 1, 1, '#14120c'); }
      r(18, 1, 1, 4, '#5a3a1e'); r(2, 24, 1, 2, '#5a3a1e'); r(33, 24, 1, 2, '#5a3a1e');
    });
    const crates = mk(26, 24, (r) => {
      shadow(r, 26, 24);
      const crate = (x, y, s) => { r(x, y, s, s, '#9a6a3a'); r(x, y, s, 1, '#c08a4a'); r(x, y, 1, s, '#5a3a1e'); r(x + s - 1, y, 1, s, '#5a3a1e'); r(x, y + s - 1, s, 1, '#5a3a1e'); for (let k = 1; k < s - 1; k++) r(x + k, y + k, 1, 1, '#6a4422'); };
      crate(2, 9, 12); crate(13, 11, 10); crate(6, 1, 9);
    });
    const barrels = mk(20, 22, (r) => {
      shadow(r, 20, 22);
      const barrel = (x, y) => { r(x + 1, y, 6, 12, '#7a4a24'); r(x, y + 2, 8, 8, '#7a4a24'); r(x, y + 3, 8, 1, '#3a3a40'); r(x, y + 8, 8, 1, '#3a3a40'); r(x + 2, y + 1, 1, 10, '#9a6a3a'); };
      barrel(1, 8); barrel(10, 8); barrel(6, 0);
    });
    const rack = mk(22, 26, (r) => {
      shadow(r, 22, 26);
      r(2, 4, 1, 20, '#3a2414'); r(19, 4, 1, 20, '#3a2414'); r(2, 4, 18, 1, '#5a3a1e');
      for (const [x, c] of [[4, '#4a8ae8'], [9, '#d83a3a'], [14, '#5ab84a']]) { r(x + 1, 5, 1, 2, '#c8c8d0'); r(x - 1, 7, 6, 3, c); r(x, 10, 4, 6, c); }
    });
    // farönk: vízszintes (h) vagy ferdén álló, évgyűrűs véggel
    const logH = mk(26, 10, (r) => { r(2, 8, 22, 2, 'rgba(0,0,0,0.3)'); r(3, 2, 20, 6, '#6a4422'); r(3, 2, 20, 1, '#8a5a2e'); r(3, 6, 20, 1, '#4a2e16'); for (const x of [7, 13, 18]) r(x, 3, 1, 3, '#5a3a1e'); r(21, 2, 3, 6, '#c8a070'); r(22, 3, 1, 4, '#9a7048'); r(2, 2, 2, 6, '#c8a070'); });
    const logV = mk(12, 16, (r) => { r(1, 14, 10, 2, 'rgba(0,0,0,0.3)'); r(2, 3, 8, 11, '#6a4422'); r(2, 3, 2, 11, '#8a5a2e'); r(8, 3, 2, 11, '#4a2e16'); r(2, 1, 8, 3, '#c8a070'); r(4, 2, 4, 1, '#9a7048'); });
    const torch = mk(6, 18, (r) => { r(2, 6, 2, 12, '#5a3a1e'); r(1, 5, 4, 2, '#3a2a1e'); r(1, 4, 4, 1, '#8a5a2a'); });
    const pole = mk(4, 22, (r) => { r(1, 0, 2, 22, '#5a3a1e'); r(0, 0, 4, 1, '#3a2414'); });
    const stone = mk(8, 13, (r) => { r(1, 2, 6, 10, '#7a7684'); r(2, 1, 4, 1, '#7a7684'); r(1, 2, 2, 9, '#9a96a4'); r(5, 3, 2, 8, '#5e5a68'); r(1, 9, 3, 2, '#4a7a3a'); r(0, 12, 8, 1, 'rgba(0,0,0,0.3)'); });
    return Object.assign({ logH, logV, wagon, petcart, tailor, tentA: tent('#4a6a3a', '#3a5430'), tentB: tent('#6a5a3a', '#544630'), crates, barrels, rack, torch, pole, stone },
      window.RPG_CAMP ? RPG_CAMP.textures() : {});
  }

  /** A Dicsőségfal: kőoszlop aranyozott babérral, a tetején izzó serleg. */
  function monumentTexture() {
    const c = document.createElement('canvas'); c.width = 22; c.height = 34;
    const g = c.getContext('2d');
    const r = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    r(1, 28, 20, 6, '#1a161e'); r(2, 29, 18, 4, '#6e6a7a'); r(2, 29, 18, 1, '#8e8a9a');            // talapzat
    r(5, 10, 12, 19, '#1a161e'); r(6, 11, 10, 18, '#8a8696'); r(6, 11, 3, 18, '#a8a4b4'); r(14, 11, 2, 18, '#6a6676');   // oszlop
    r(7, 15, 8, 9, '#3a2a10'); r(8, 16, 6, 7, '#d8a830'); r(8, 16, 6, 1, '#f6d870');                // aranytábla
    for (const y of [18, 20]) r(9, y, 4, 1, '#8a6a20');
    r(4, 9, 14, 2, '#1a161e'); r(5, 9, 12, 1, '#a8a4b4');                                            // párkány
    r(8, 1, 6, 1, '#1a161e'); r(7, 2, 8, 4, '#1a161e'); r(8, 2, 6, 3, '#f2c94c'); r(8, 2, 2, 3, '#fff2a0');   // serleg
    r(10, 5, 2, 2, '#c08a1a'); r(8, 7, 6, 2, '#c08a1a'); r(6, 3, 1, 2, '#f2c94c'); r(15, 3, 1, 2, '#f2c94c');
    g.fillStyle = '#5ab84a'; for (const [x, y] of [[4, 14], [3, 16], [4, 18], [17, 14], [18, 16], [17, 18]]) g.fillRect(x, y, 2, 1);   // babér
    return c;
  }
  const blocked = (px, py) => {
    for (const [dx, dy] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) if (!WALK.has(tileAt(Math.floor((px + dx) / T), Math.floor((py + dy) / T)))) return true;
    for (const n of NPCS) if (Math.abs(px - n.x) < 9 && Math.abs(py - n.y) < 6) return true;
    if (Math.abs(px - MONUMENT.x) < 10 && py > MONUMENT.y - 8 && py < MONUMENT.y + 3) return true;
    for (const c of CAMP) if (px > c.block[0] && px < c.block[2] && py > c.block[1] && py < c.block[3]) return true;
    for (const [x, y] of TORCHES.concat(POLES)) if (Math.abs(px - x) < 4 && Math.abs(py - y) < 3) return true;
    for (const [x, y, h] of LOGS) if (Math.abs(px - x) < (h ? 12 : 6) && py > y - 6 && py < y + 2) return true;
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
    { id: 'fame', x: 10 * T + 8, y: 14 * T + 10, label: 'Dicsőségfal — a legjobbak', icon: 'trophy', open: () => openFame(), tag: 'Dicsőségfal' },
    { id: 'gate', x: 16 * T + 16, y: 20 * T + 8, label: 'Indulás — játék', icon: 'swords', open: openPlay, tag: 'Indulás' }
  ];
  // Az RPG-negyed helyei (rpg-camp.js): odamész, [E], és megnyílik a hely ablaka (hero.js).
  if (window.RPG_CAMP) for (const b of RPG_CAMP.BUILDINGS) SPOTS.push({ id: 'rpg_' + b.key, x: b.spot.x * T, y: b.spot.y * T, label: b.label, icon: b.icon, tag: b.label, rpgLabel: [b.cx * T, b.block[1] * T - 2], open: () => window.RPG_HUB && RPG_HUB.open(b.rpg) });

  function enterHub(first) {
    $('auth').hidden = true; $('hub').hidden = false; $('hubHud').hidden = false;
    renderMe();
    if (!scene) startPhaser();
    connect();
    if (first) setTimeout(() => BANNER.show('Holdkóros Fogadó', { emblem: 'moon', sub: 'Üdv, ' + me.name + '! Nézz körül — a kocsmárosnál ruhát, Bori néninél kisállatot vehetsz.', ms: 3000 }), 400);
  }

  function renderMe() {
    $('meName').innerHTML = '<b class="lvl">' + me.level + '</b> ' + esc(me.name);
    const from = SHOP.xpToReach(me.level), to = SHOP.xpToReach(me.level + 1);
    $('meStats').textContent = (me.xp - from) + ' / ' + (to - from) + ' XP · ' + me.wins + ' győzelem';
    $('meXp').style.width = Math.round((me.xp - from) / (to - from) * 100) + '%';
    const old = Number($('meGold').textContent);
    $('meGold').textContent = me.gold;
    if (me.gold !== old) { const g = document.querySelector('.hh-gold'); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); }
    face($('meFace'), me.look);
  }
  function face(canvas, look) {
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(ART.characterFrame(look, 0, 0), 0, 0, ART.CH_W, ART.CH_H, 0, 0, canvas.width, canvas.height);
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
    ART.addWalkFrames(tex, canvas);   // emote-karállások és a járás köztes kockái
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
    // a tábor szélén túl is erdő (telefonon, ha a kép kilógna)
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
    // a tábor: szekér, kordé, sátrak, ládák — és a szekér meg a sátor lámpása
    this.chimneys = [];
    const camp = campTextures();
    for (const [k, c] of Object.entries(camp)) this.textures.addCanvas('camp_' + k, c);
    for (const c of CAMP) this.add.image(c.x, c.y, 'camp_' + c.key).setOrigin(0.5, 1).setDepth(c.y - 1);
    this.lights.push({ img: this.add.image(6.5 * T - 28, 7 * T - 25, 'hglow').setScale(1.3).setBlendMode('ADD').setDepth(5000), base: 0.85 });
    this.lights.push({ img: this.add.image(6.5 * T, 17 * T - 14, 'hglow').setScale(1.6).setTint(0xffc890).setBlendMode('ADD').setDepth(5000), base: 0.7 });
    for (const [x, y, h] of LOGS) this.add.image(x, y, h ? 'camp_logH' : 'camp_logV').setOrigin(0.5, 1).setDepth(y);
    // fáklyák lobogó lánggal
    for (const [x, y] of TORCHES) {
      this.add.image(x, y, 'camp_torch').setOrigin(0.5, 1).setDepth(y);
      this.add.sprite(x, y - 15, 'hflame', Math.floor(Math.random() * 4)).setOrigin(0.5, 1).setScale(0.7).setDepth(y + 1).play('hflame');
      this.lights.push({ img: this.add.image(x, y - 17, 'hglow').setScale(2).setBlendMode('ADD').setDepth(5000), base: 0.95, fire: true });
    }
    // fényfüzér a tűzrakóhely fölött: oszlopok, belógó zsinór, színes izzók
    for (const [x, y] of POLES) this.add.image(x, y, 'camp_pole').setOrigin(0.5, 1).setDepth(y);
    const festoon = this.add.graphics().setDepth(4300);
    this.bulbs = [];
    const BULB = [0xffd25a, 0xff7a5a, 0x7ad8ff, 0xa8f07a, 0xff9ad8];
    for (let i = 0; i < POLES.length; i++) {
      const [x0, y0] = POLES[i], [x1, y1] = POLES[(i + 1) % POLES.length];
      const ax = x0, ay = y0 - 21, bx = x1, by = y1 - 21, sag = 10;
      festoon.lineStyle(1, 0x1a1410, 0.9).beginPath();
      for (let k = 0; k <= 24; k++) { const t = k / 24, x = ax + (bx - ax) * t, y = ay + (by - ay) * t + Math.sin(Math.PI * t) * sag; k ? festoon.lineTo(x, y) : festoon.moveTo(x, y); }
      festoon.strokePath();
      for (let k = 1; k < 8; k++) {
        const t = k / 8, x = ax + (bx - ax) * t, y = ay + (by - ay) * t + Math.sin(Math.PI * t) * sag + 1.5, col = BULB[(i * 7 + k) % BULB.length];
        const b = this.add.image(x, y, 'hdot').setTint(col).setDepth(4301);
        const gl = this.add.image(x, y, 'hglow').setTint(col).setScale(0.35).setBlendMode('ADD').setDepth(5000);
        this.bulbs.push({ b, gl, ph: Math.random() * 6 });
      }
    }
    // állókövek a Dicsőségfal körül
    for (let k = 0; k < 6; k++) {
      const t = k / 6 * Math.PI * 2 + 0.3, x = MONUMENT.x + Math.cos(t) * 26, y = MONUMENT.y + 2 + Math.sin(t) * 14;
      if (Math.sin(t) > 0.6) continue;   // elöl szabadon hagyjuk az utat
      this.add.image(x, y, 'camp_stone').setOrigin(0.5, 1).setDepth(y);
    }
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
    this.textures.addCanvas('monument', monumentTexture());
    this.add.image(MONUMENT.x, MONUMENT.y + 4, 'monument').setOrigin(0.5, 1).setDepth(MONUMENT.y);
    this.lights.push({ img: this.add.image(MONUMENT.x, MONUMENT.y - 28, 'hglow').setTint(0xffd060).setBlendMode('ADD').setDepth(5000).setScale(0.6), base: 0.7 });
    for (const s of SPOTS) if (s.tag) { if (s.rpgLabel) label(s.rpgLabel[0], s.rpgLabel[1], s.tag, s.icon); else label(s.id === 'gate' ? s.x : s.id === 'fame' ? s.x + 2 : s.x + 8, s.id === 'gate' ? 21 * T - 2 : s.id === 'fame' ? MONUMENT.y - 32 : s.y - 18, s.tag, s.icon); }
    const cam = this.cameras.main;
    // A tábor kitölti a képernyőt (nincs hegyes háttér): a kamera a tábor szélein belül marad, és követ.
    // Telefonon a karakter mindig a képernyő közepén áll (nincs határ), álló kijelzőn ~16 mezőnyi szélességgel.
    const coarse = matchMedia('(pointer: coarse)').matches || /[?&]touch=1/.test(location.search);
    if (!coarse) cam.setBounds(0, 0, HW * T, HH * T);
    const fit = () => {
      const cover = Math.max(innerWidth / (HW * T), innerHeight / (HH * T)) * 1.04;
      cam.setZoom(coarse && innerHeight > innerWidth ? Math.min(cover, innerWidth / (16 * T)) : cover);
    };
    fit(); this.scale.on('resize', fit);
    this.input.keyboard.on('keydown', e => {
      if (typing()) return;
      if (e.code === 'KeyB') { toggleEmotes(); return; }
      if (!$('emoteMenu').hidden) { const k = EMOTE.keyToEmote(e.code); if (k >= 0) { const b = $('emoteMenu').children[k]; if (b) b.click(); return; } if (e.code === 'Escape') { $('emoteMenu').hidden = true; return; } }
      pos.keys[e.code] = true; if (e.code === 'KeyE') interact(); if (e.code === 'Enter') { e.preventDefault(); $('hubChatInput').focus(); }
    });
    this.input.keyboard.on('keyup', e => { pos.keys[e.code] = false; });
    this.input.on('pointerdown', p => {
      const wx = p.worldX, wy = p.worldY;
      const hit = SPOTS.find(s => Math.hypot(s.x - wx, s.y - wy) < 22);
      // Másik játékosra kattintva a profilja nyílik meg.
      const who = [...ents.entries()].find(([uid, e]) => uid !== myUid && Math.abs(e.x - wx) < 7 && wy < e.y + 2 && wy > e.y - 19);
      if (who) openProfile(roster.find(r => r.uid === who[0]).name);
      else if (hit && Math.hypot(hit.x - pos.x, hit.y - pos.y) < 60) hit.open();
      else pos.target = { x: wx, y: wy };
    });
    rebuildEnts();
  }

  /** A falu élete: pislákoló lángok, kéményfüst, szentjánosbogarak, kószáló kisállatok, tűzropogás. */
  let nextCrackle = 0;
  function villageLife(time, dt) {
    for (const l of scene.lights) l.img.setAlpha(l.base * (l.fire ? 0.85 + 0.15 * Math.sin(time / 90) * Math.sin(time / 37) : 0.9 + 0.1 * Math.sin(time / 400 + l.img.x)));
    for (const b of scene.bulbs || []) { const k = 0.65 + 0.35 * Math.sin(time / 600 + b.ph); b.gl.setAlpha(k); b.b.setAlpha(0.7 + 0.3 * k); }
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

  /* ------------------------------------------- érintőképernyő (telefon) */

  const touchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || /[?&]touch=1/.test(location.search);
  if (touchDevice) {
    document.body.classList.add('touch');
    $('hubTouch').hidden = false;
    // A Játék gomb kikerül a menüsorból: középen lent, kiemelve áll (a menüsor görgethető és el van tolva).
    $('hubHud').appendChild($('btnPlay'));
    // Joystick: a lenyomás helyétől mért elmozdulás adja az irányt és a sebességet (mint a játékban).
    const joy = $('joy'), knob = $('knob'), R = 48;
    let joyId = null, jx = 0, jy = 0;
    const moveJoy = e => {
      if (e.pointerId !== joyId) return;
      let dx = e.clientX - jx, dy = e.clientY - jy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      pos.joy = Math.hypot(dx, dy) > R * 0.18 ? { x: dx / R, y: dy / R } : null;
    };
    const endJoy = e => { if (e.pointerId !== joyId) return; joyId = null; pos.joy = null; knob.style.transform = ''; };
    joy.addEventListener('pointerdown', e => {
      joyId = e.pointerId; joy.setPointerCapture(e.pointerId);
      const r = joy.getBoundingClientRect(); jx = r.left + r.width / 2; jy = r.top + r.height / 2;
      pos.target = null; moveJoy(e); e.preventDefault();
    });
    joy.addEventListener('pointermove', moveJoy);
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);
    $('hubE').addEventListener('pointerdown', e => { e.preventDefault(); interact(); });
    $('btnChat').onclick = () => {
      const open = $('hubChat').classList.toggle('open');
      if (open) $('hubChatInput').focus(); else $('hubChatInput').blur();
    };
    // A böngésző ne görgessen / nagyítson a fogadó terén
    document.addEventListener('touchmove', e => { if (!e.target.closest('.fp, #hubChat, .hh-btns, #emoteMenu')) e.preventDefault(); }, { passive: false });
  }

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
      if (!dx && !dy && pos.joy) { dx = pos.joy.x; dy = pos.joy.y; }
      if ((dx || dy)) pos.target = null;
      else if (pos.target) { const tx = pos.target.x - pos.x, ty = pos.target.y - pos.y, d = Math.hypot(tx, ty); if (d < 3) pos.target = null; else { dx = tx / d; dy = ty / d; } }
    }
    // A joystickot kevésbé kihúzva lassabban mész (billentyűvel és koppintással teljes sebesség).
    const analog = pos.joy && !pos.target ? Math.min(1, Math.hypot(dx, dy)) : 1;
    const sp = 70 * dt * analog, n = Math.hypot(dx, dy) || 1;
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
    if (s) $('hubHint').textContent = (touchDevice ? '' : '[E] ') + s.label;
    if (touchDevice) $('hubE').classList.toggle('off', !s);
    // szereplők
    for (const [uid, e] of ents) {
      if (uid === myUid) { e.x = pos.x; e.y = pos.y; e.dir = pos.dir; e.moving = pos.moving; }
      else { e.x += (e.tx - e.x) * Math.min(1, dt * 10); e.y += (e.ty - e.y) * Math.min(1, dt * 10); }
      const frame = ART.walkFrame(e.dir, time, e.moving, e.spr.texture.has(40));
      e.spr.setPosition(Math.round(e.x), Math.round(e.y)).setFrame(frame).setDepth(e.y);
      // emote (tánc, ugrás…) — mozdulásra abbamarad
      if (e.emote && (e.moving || performance.now() - e.emote.t0 > EMOTE.LIST[e.emote.k][2])) e.emote = null;
      if (e.emote) {
        const po = EMOTE.pose(e.emote.k, performance.now() - e.emote.t0);
        if (po.dir != null) e.spr.setFrame(po.dir * 3 + po.step);
        if (po.arms != null && e.spr.texture.has(12 + po.arms)) e.spr.setFrame(12 + po.arms);
        e.spr.y += po.dy; e.spr.setAngle(po.ang).setScale(po.sx, po.sy);
      } else if (e.spr.angle || e.spr.scaleX !== 1 || e.spr.scaleY !== 1) e.spr.setAngle(0).setScale(1);
      if (e.trail && e.moving && time > (e.trailAt || 0)) { e.trailAt = time + 70; EMOTE.trail(scene, e.x, e.y, e.trail, e.y - 1); }
      e.label.setPosition(Math.round(e.x) + 4, Math.round(e.y) - 19);
      e.lvl.setPosition(e.label.x - e.label.displayWidth / 2 - 1, e.label.y);
      if (e.bubble) { e.bubble.setPosition(Math.round(e.x), Math.round(e.y) - 27); if (time > e.bubbleUntil) { e.bubble.destroy(); e.bubble = null; } }
      if (e.pet) {
        const back = [[0.9, -0.4], [1, 0], [-1, 0], [0.6, 1]][e.dir];
        const fly = ART.PET_FLY.includes(e.petType);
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
      // a kamera a táborban marad (setBounds), és téged követ
      scene.cameras.main.centerOn(Math.round(pos.x), Math.round(pos.y) - 10);
    }
  }

  function makeEnt(u) {
    const e = { uid: u.uid, x: u.x || pos.x, y: u.y || pos.y, tx: u.x || pos.x, ty: u.y || pos.y, dir: 0, moving: false };
    e.spr = scene.add.sprite(e.x, e.y, texFor(u.look), 0).setOrigin(0.5, 19 / 20);
    e.label = scene.add.text(e.x, e.y, u.name, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', color: u.uid === myUid ? '#f3d58e' : '#ffffff', stroke: '#0a0912', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(4).setDepth(6000);
    e.lvl = scene.add.text(e.x, e.y, '', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '6px', fontStyle: 'bold', color: '#241808', backgroundColor: '#e8b840', padding: { x: 1, y: 0 } }).setOrigin(1, 1).setResolution(4).setDepth(6000);
    setPet(e, u.look);
    e.lookKey = lookKey(u.look);
    return e;
  }
  function setPet(e, look) {
    if (e.pet) { e.pet.destroy(); e.pet = null; }
    const kind = look.pet | 0;
    e.petKind = petKeyOf(look); e.petType = kind; e.trail = look.trail | 0;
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
      // A csapattársak neve zöld.
      e.label.setText(u.name).setColor(u.uid === myUid ? '#f3d58e' : u.party && party && u.party === party.id ? '#9af09a' : '#ffffff');
      e.lvl.setText(String(u.level || 1));
      e.trail = u.look.trail | 0;
    }
    for (const [uid, e] of ents) if (!seen.has(uid)) { e.spr.destroy(); e.label.destroy(); e.lvl.destroy(); if (e.pet) e.pet.destroy(); if (e.bubble) e.bubble.destroy(); ents.delete(uid); }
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
      case 'hello': myUid = m.uid; me = m.me; pos.x = m.x; pos.y = m.y; renderMe(); applyModes(m.modes); break;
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
      case 'emote': {
        const e = ents.get(m.uid);
        if (!e || !EMOTE.LIST[m.k]) break;
        e.emote = { k: m.k, t0: performance.now() };
        EMOTE.burst(scene, e.x, e.y, m.k, 7000);
        if (EMOTE.LIST[m.k][3]) SND.play(EMOTE.LIST[m.k][3]);
        break;
      }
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
    $('hubChat').classList.remove('open');
  };

  /* ------------------------------------------------------- bolt, ruhatár */

  // Melyik pult mit árul: Bendegúz a ruhát és a farkas-holmit, Bori néni az állatokat és a tojásokat;
  // a ruhatárban minden látszik, ami a tiéd.
  const CLOTHES = ['hat', 'shirt', 'pants', 'shoes', 'extra', 'trail', 'emote', 'fur', 'kfx', 'dfx'];
  const PETS = ['pet', 'pacc', 'egg'];
  const FX_IC = { kfx: ['blood', 'bat', 'moon', 'fog', 'heart', 'fire', 'storm', 'owl', 'skull'], dfx: ['skull', 'ghost', 'sparkle', 'wave', 'sprout', 'brick', 'gift', 'snow'],
                  trail: ['stop', 'sparkle', 'heart', 'snow', 'fire', 'heart', 'sparkle', 'sprout', 'drop', 'palette'], emote: EMOTE.LIST.map(e => e[1]) };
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
    if (!(pv.item && pv.item.slot === shopSlot)) fxPreview(null);
    const c = $('shopPreview'), g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    const L = tryLook;
    if (shopSlot === 'fur' || shopSlot === 'kfx') {
      g.drawImage(wolfOf(L.fur), 0, prevDir * ART.CH_H, ART.CH_W, ART.CH_H, 20, 20, ART.CH_W * 7, ART.CH_H * 7);
    } else if (PETS.includes(shopSlot)) {
      if (L.pet) g.drawImage(petOf(L.pet, L.pv, L.pacc), 0, prevDir * ART.PET_H, ART.PET_W, ART.PET_H, 32, 30, ART.PET_W * 8, ART.PET_H * 8);
    } else {
      g.drawImage(ART.characterFrame(L, prevDir, 0), 0, 0, ART.CH_W, ART.CH_H, 20, 20, ART.CH_W * 7, ART.CH_H * 7);
      if (L.pet) g.drawImage(petOf(L.pet, L.pv, L.pacc), 0, 0, ART.PET_W, ART.PET_H, 112, 132, ART.PET_W * 4, ART.PET_H * 4);
    }
    renderPetInfo();
  }

  /* ------------------------------------- élő előnézet az effektekhez */

  // Az ölési és halál-effekt, a lábnyom és az emote mozgásban látszik: egy kis Phaser-jelenet a bal oldalon.
  const FX_SLOTS = ['kfx', 'dfx', 'trail', 'emote'];
  const pv = { game: null, scene: null, FX: null, item: null, sound: false, objs: [], loopAt: 0, walker: null };
  function fxPreview(it, sound) {
    const on = !!(it && FX_SLOTS.includes(it.slot));
    $('fxPreview').hidden = !on;
    $('shopPreview').hidden = on;
    $('shopTurn').hidden = on;
    pv.item = on ? it : null;
    pv.sound = !!sound;
    if (!on) return;
    if (!pv.game) {
      if (!F.GRID) F.select(F.DEFAULT_MAP, 8);
      const box = $('fxPreview');
      pv.game = new Phaser.Game({ type: Phaser.AUTO, parent: 'fxPreview', width: box.clientWidth || 160, height: box.clientHeight || 200, transparent: true, pixelArt: true,
        scene: { create() { pvCreate(this); }, update(time) { pvUpdate(time); } } });
    } else if (pv.scene) pvRun();
  }
  function pvCreate(sc) {
    pv.scene = sc;
    sc.textures.addCanvas('glow', ART.glowTexture(24, '255,196,90'));
    sc.textures.addCanvas('puff', ART.puffTexture(8));
    const pr = ART.propTextures(); for (const k of Object.keys(pr)) sc.textures.addCanvas(k, pr[k]);
    const de = ART.decorTextures(); for (const k of Object.keys(de)) if (!sc.textures.exists(k)) sc.textures.addCanvas(k, de[k]);
    sc.cameras.main.setZoom(sc.scale.width / 160 * 3).centerOn(0, -10);
    // fű és pár kavics alattuk
    sc.add.ellipse(0, 2, 70, 18, 0x22301e).setDepth(-2).ground = true;
    for (let i = 0; i < 14; i++) sc.add.rectangle(Math.random() * 60 - 30, Math.random() * 14 - 5, 1, 1, Math.random() < 0.5 ? 0x4a6a3a : 0x3a5a2e).setDepth(-1).ground = true;
    pv.FX = window.FALU_FX(sc);
    for (const o of sc.children.list) o.ground = true;   // az FX saját (rejtett) díszei is maradnak
    pvRun();
  }
  const pvSheet = (key, canvas, frames) => {
    if (!pv.scene.textures.exists(key)) {
      const tex = pv.scene.textures.addCanvas(key, canvas);
      for (let d = 0; d < 4; d++) for (let f = 0; f < 3; f++) tex.add(d * 3 + f, 0, f * ART.CH_W, d * ART.CH_H, ART.CH_W, ART.CH_H);
      ART.addWalkFrames(tex, canvas);   // emote-karállások és a járás köztes kockái
    }
    return key;
  };
  /** Egy kör az előnézetből; a végén (loopAt) újraindul. */
  function pvRun() {
    const sc = pv.scene, it = pv.item;
    if (!sc || !it) return;
    // Minden, ami az előző körből maradt (az effektek részecskéi is), eltűnik.
    sc.tweens.killAll();
    sc.time.removeAllEvents();
    for (const o of sc.children.list.slice()) if (!o.ground) o.destroy();
    pv.objs = []; pv.walker = null; pv.emote = null;
    const look = Object.assign({}, tryLook || me.look, { pet: 0 });
    const meKey = pvSheet('pvMe' + lookKey(look), ART.characterSheet(look));
    const sounds = list => { if (pv.sound) for (const s of list || []) SND.play(s); pv.sound = false; };
    const add = o => { pv.objs.push(o); return o; };
    if (it.slot === 'kfx') {
      // a farkas (a te bundáddal) lecsap egy falusira
      const vKey = pvSheet('pvVictim', ART.characterSheet({ skin: 1, hair: 3, style: 1, tunic: 2, hat: 1, extra: 0, shirt: 2, pants: 2, shoes: 1, pet: 0 }));
      const victim = add(sc.add.sprite(-6, 0, vKey, 6).setOrigin(0.5, 19 / 20).setDepth(0));
      const wolf = add(sc.add.sprite(16, 0, pvSheet('pvWolf' + (me.look.fur | 0), wolfOf(me.look.fur)), 3).setOrigin(0.5, 19 / 20).setDepth(1));
      sc.tweens.add({ targets: wolf, x: 4, duration: 260, delay: 300, ease: 'Quad.easeIn' });
      sc.time.delayedCall(560, () => {
        victim.setTint(0xff8080);
        sc.tweens.add({ targets: victim, angle: -90, x: -9, y: 2, duration: 260, ease: 'Quad.easeIn' });
        sounds(pv.FX.killFx(it.v, -6, 0).concat(it.v ? [] : ['slash']));
        if (!it.v) for (let i = 0; i < 10; i++) { const d = add(sc.add.image(-6, -8, 'dot').setTint(0x8a0d0d)); sc.tweens.add({ targets: d, x: -6 + Math.random() * 20 - 10, y: -8 + Math.random() * 14, alpha: 0, duration: 600 }); }
      });
      pv.loopAt = sc.time.now + 3400;
    } else if (it.slot === 'dfx') {
      const body = add(sc.add.sprite(0, 0, meKey, 0).setOrigin(0.5, 19 / 20));
      sc.tweens.add({ targets: body, angle: 90, y: 3, duration: 350, delay: 300, ease: 'Quad.easeIn', onComplete: () => body.setTint(0xb0a8b0) });
      sc.time.delayedCall(700, () => sounds(pv.FX.soulFx(it.v, 0, 0)));
      pv.loopAt = sc.time.now + 3600;
    } else if (it.slot === 'trail') {
      pv.walker = { spr: add(sc.add.sprite(-28, 0, meKey, 6).setOrigin(0.5, 19 / 20)), x: -28, v: 26, next: 0, k: it.v };
      pv.loopAt = Infinity;
    } else if (it.slot === 'emote') {
      const spr = add(sc.add.sprite(0, 0, meKey, 0).setOrigin(0.5, 19 / 20));
      pv.emote = { spr, k: it.v, t0: performance.now() };
      EMOTE.burst(sc, 0, 0, it.v, 10);
      if (EMOTE.LIST[it.v][3]) sounds([EMOTE.LIST[it.v][3]]);
      pv.loopAt = sc.time.now + EMOTE.LIST[it.v][2] + 900;
    }
  }
  function pvUpdate(time) {
    if (!pv.scene || !pv.item || $('fxPreview').hidden) return;
    if (time > pv.loopAt) { pvRun(); return; }
    const w = pv.walker;
    if (w) {
      w.x += w.v / 60;
      if (w.x > 28 || w.x < -28) w.v = -w.v;
      w.spr.setPosition(w.x, 0).setFrame(ART.walkFrame(w.v > 0 ? 2 : 1, time, true, w.spr.texture.has(40)));
      if (w.k && time > w.next) { w.next = time + 70; EMOTE.trail(pv.scene, w.x, 0, w.k, -0.5); }
    }
    const e = pv.emote;
    if (e) {
      const t = performance.now() - e.t0;
      if (t < EMOTE.LIST[e.k][2]) {
        const po = EMOTE.pose(e.k, t);
        e.spr.setFrame(po.arms != null && e.spr.texture.has(12 + po.arms) ? 12 + po.arms : (po.dir == null ? 0 : po.dir) * 3 + po.step).setPosition(0, po.dy).setAngle(po.ang).setScale(po.sx, po.sy);
      }
      else e.spr.setFrame(0).setPosition(0, 0).setAngle(0).setScale(1);
    }
  }

  function itemThumb(it) {
    const c = el('canvas'); c.width = 16; c.height = 20;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const L = me.look;
    if (it.slot === 'pet') { if (it.v) g.drawImage(petOf(it.v, it.pv, 0), 0, 0, ART.PET_W, ART.PET_H, 2, 3, ART.PET_W, ART.PET_H); else { g.fillStyle = '#5a5262'; g.fillRect(6, 13, 4, 1); } }
    else if (it.slot === 'pacc') g.drawImage(petOf(L.pet || 1, L.pet ? L.pv : 0, it.v), 0, 0, ART.PET_W, ART.PET_H, 2, 3, ART.PET_W, ART.PET_H);
    else if (it.slot === 'fur') g.drawImage(wolfOf(it.v), 0, 0, 16, 20, 0, 0, 16, 20);
    else if (FX_IC[it.slot]) { const ic = ICONS.canvas(FX_IC[it.slot][it.v]); if (ic) g.drawImage(ic, 1, 3); }
    else g.drawImage(ART.characterFrame(Object.assign({}, L, { [it.slot]: it.v, pet: 0 }), 0, 0), 0, 0, 16, 20, 0, 0, 16, 20);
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
  const isOn = it => it.slot !== 'emote' && me.look[it.slot] === it.v && (it.slot !== 'pet' || (me.look.pv | 0) === (it.pv | 0));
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
      const emo = it.slot === 'emote';
      const btn = el('button', own ? '' : 'primary', on ? 'Levesz' : own ? (emo ? 'Eljátszom' : 'Felveszem') : 'Megveszem');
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
          if (emo) { send({ t: 'emote', k: it.v }); renderShop(); return; }
          await wear(lookWith(me.look, it, on));
        } catch (err) { toast(err.message); SND.play('warn'); }
      };
      card.appendChild(btn);
      card.onclick = () => {
        sel = it.id; tryLook = lookWith(me.look, it, false);
        $('shopTry').textContent = (it.desc ? it.name + ': ' + it.desc : 'Felpróbálva: ' + it.name);
        renderShop();
        if (FX_SLOTS.includes(it.slot)) fxPreview(it, true);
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
      const quail = id === 'kis';
      const dots = hold ? [] : quail ? [[3, 5, '#5a3a1e'], [8, 4, '#4a2a14'], [6, 8, '#5a3a1e'], [10, 9, '#4a2a14'], [4, 11, '#5a3a1e'], [8, 12, '#4a2a14'], [11, 6, '#6a4a2a']]
        : [[4, 6, '#6a9a3a'], [9, 5, '#6a9a3a'], [7, 10, '#6a9a3a'], [3, 12, '#5a8a2e'], [10, 12, '#5a8a2e'], [8, 7, '#8aba5a']];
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
      const best = egg.tiers[4] ? ['Legendás', egg.tiers[4]] : ['Epikus', egg.tiers[3]];
      card.appendChild(el('small', 'muted', best[0] + ' esély: ' + fmtPct(best[1])));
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
    // Már a kérés előtt zárolunk: dupla kattintásra se törjön fel két tojást.
    spinning = true;
    $('eggGo').disabled = true;
    let r;
    try { r = await api('/api/egg', { egg: egg.id }); }
    catch (err) { spinning = false; eggButtons(); toast(err.message); SND.play('warn'); return; }
    $('eggResult').innerHTML = '';
    eggPic('shake');
    eggButtons();
    fillReel(r.roll);
    me.gold = r.user.gold; renderMe();
    SND.play('crack');
    const reel = $('eggReel'), strip = $('eggStrip');
    const rw = reel.clientWidth;
    // A kártyák mérete a képernyőtől függ (telefonon kisebbek): a DOM-ból mérjük.
    const wc = strip.children[WIN_AT], cw = (strip.children[1].offsetLeft - strip.children[0].offsetLeft) || CARD_W;
    const target = wc.offsetLeft + wc.offsetWidth / 2 - rw / 2 + (Math.random() * 0.7 - 0.35) * (wc.offsetWidth - 8);
    const first = strip.children[0].offsetLeft;
    const DUR = 5600, t0 = performance.now();
    let lastIdx = -1;
    const step = now => {
      const t = Math.min(1, (now - t0) / DUR);
      const x = target * (1 - Math.pow(1 - t, 4));
      strip.style.transform = 'translateX(' + (-x).toFixed(1) + 'px)';
      const idx = Math.floor((x + rw / 2 - first) / cw);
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

  /* ------------------------------------------------------ profil, dicsőség */

  const STAT_ROWS = [
    ['games', 'Játékok', 'dice'], ['wins', 'Győzelmek', 'trophy'], ['rate', 'Győzelmi arány', 'scales'],
    ['wolfWins', 'Farkasként nyert', 'wolf'], ['kills', 'Áldozatok farkasként', 'skull'], ['wolfShots', 'Lelőtt vérfarkasok', 'gun'],
    ['survived', 'Túlélt körök', 'shield'], ['coins', 'Felszedett érmék', 'coin'], ['bestStreak', 'Leghosszabb győzelmi sorozat', 'fire'],
    ['huntGames', 'Vadászat körök', 'target'], ['hideGames', 'Bújócska körök', 'zip'], ['bombGames', 'Bombás fogócska körök', 'boom'], ['surviveGames', 'Túlélőverseny körök', 'swords'], ['sumoGames', 'Sumo körök', 'fist'], ['spleefGames', 'Spleef körök', 'wave'], ['villageGames', 'Falu körök', 'house']
  ];
  const statOf = (p, k) => k === 'rate' ? (p.games ? Math.round((p.stats.wins | 0) / p.games * 100) + '%' : '—') : (p.stats[k] | 0);

  async function openProfile(name) {
    closePanels();
    $('profilePanel').hidden = false;
    $('profileBox').innerHTML = '<p class="muted">Betöltés…</p>';
    let p;
    try { p = (await (await fetch('/api/profile?name=' + encodeURIComponent(name || me.name))).json()).profile; } catch (e) { p = null; }
    if (!p) { $('profileBox').innerHTML = '<p class="err">Nem található.</p>'; return; }
    const mine = p.id === me.id;
    const box = $('profileBox');
    box.innerHTML = '';
    const head = el('div', 'pf-head');
    const c = el('canvas'); c.width = 64; c.height = 80; face(c, p.look);
    const from = SHOP.xpToReach(p.level), to = SHOP.xpToReach(p.level + 1);
    const info = el('div', 'pf-info');
    info.innerHTML = '<h3><b class="lvl">' + p.level + '</b> ' + esc(p.name) + '</h3>' +
      '<div class="pf-xp"><i style="width:' + Math.round((p.xp - from) / (to - from) * 100) + '%"></i></div>' +
      '<small class="muted">' + (p.xp - from) + ' / ' + (to - from) + ' XP a ' + (p.level + 1) + '. szintig · összesen ' + p.xp + ' XP</small>' +
      (p.pet && p.pet.name ? '<small>Kisállata: <b>' + esc(p.pet.name) + '</b> ' + '♥'.repeat(p.pet.lv) + '</small>' : '') +
      '<small class="muted">A faluban ' + new Date(p.created).toLocaleDateString('hu-HU') + ' óta</small>';
    head.append(c, info);
    box.appendChild(head);
    const grid = el('div', 'pf-stats');
    for (const [k, label, ic] of STAT_ROWS) {
      const d = el('div', 'pf-stat');
      d.innerHTML = ICONS.html(ic) + '<span>' + label + '</span><b>' + statOf(p, k) + '</b>';
      grid.appendChild(d);
    }
    box.appendChild(grid);
    if (mine) {
      const acc = el('details', 'pf-acc');
      acc.innerHTML = '<summary>Fiók: jelszócsere, törlés</summary>' +
        '<form id="pwForm"><input type="password" id="pwOld" placeholder="Jelenlegi jelszó" autocomplete="current-password" required>' +
        '<input type="password" id="pwNew" placeholder="Új jelszó (min. 6)" minlength="6" autocomplete="new-password" required><button class="mini">Jelszócsere</button></form>' +
        '<form id="delForm"><input type="password" id="delPass" placeholder="Jelszó a törléshez" autocomplete="current-password" required><button class="mini danger">Fiók végleges törlése</button></form>';
      box.appendChild(acc);
      $('pwForm').onsubmit = async ev => {
        ev.preventDefault();
        try { await api('/api/password', { old: $('pwOld').value, pass: $('pwNew').value }); toast('Jelszó megváltoztatva. A többi eszközödön ki kell lépned-belépned.'); $('pwForm').reset(); }
        catch (err) { toast(err.message); }
      };
      $('delForm').onsubmit = async ev => {
        ev.preventDefault();
        if (!confirm('Biztosan törlöd a fiókodat? Az aranyad, a ruhatárad és a kisállataid is elvesznek. Ez nem vonható vissza.')) return;
        try { await api('/api/delete', { pass: $('delPass').value }); location.href = '/falu/'; }
        catch (err) { toast(err.message); }
      };
    }
  }

  const FAME_CATS = [
    ['level', 'Szint', 'crown'], ['wins', 'Győzelmek', 'trophy'], ['wolfWins', 'Farkasként', 'wolf'], ['kills', 'Áldozatok', 'skull'],
    ['wolfShots', 'Farkasvadász', 'gun'], ['survived', 'Túlélő', 'shield'], ['coins', 'Érmék', 'coin'], ['bestStreak', 'Sorozat', 'fire'], ['games', 'Játékok', 'dice']
  ];
  let fameCat = 'level';
  async function openFame(cat) {
    if (cat) fameCat = cat;
    closePanels();
    $('famePanel').hidden = false;
    const tabs = $('fameTabs');
    tabs.innerHTML = '';
    for (const [k, label, ic] of FAME_CATS) {
      const b = el('button', k === fameCat ? 'on' : '', ICONS.html(ic) + ' ' + label);
      b.onclick = () => openFame(k);
      tabs.appendChild(b);
    }
    const list = $('fameList');
    list.innerHTML = '<p class="muted">Betöltés…</p>';
    let rows = [];
    try { rows = (await (await fetch('/api/top?cat=' + fameCat)).json()).list || []; } catch (e) { /* üres */ }
    list.innerHTML = '';
    if (!rows.length) { list.appendChild(el('p', 'muted', 'Még senki nincs itt — légy te az első!')); return; }
    rows.forEach((r, i) => {
      const row = el('div', 'fame-row' + (r.id === me.id ? ' me' : '') + (i < 3 ? ' top' + (i + 1) : ''));
      const c = el('canvas'); c.width = 16; c.height = 20; face(c, r.look);
      row.append(el('span', 'rank', i < 3 ? ICONS.html(['crown', 'trophy', 'trophy'][i]) : String(i + 1)), c,
        el('span', 'nm', '<b class="lvl">' + r.level + '</b> ' + esc(r.name)), el('b', 'val', fameCat === 'level' ? r.level + '. szint' : String(r.v)));
      row.onclick = () => openProfile(r.name);
      list.appendChild(row);
    });
  }
  $('btnFame').onclick = () => openFame();
  // Telefonon nincs E betű: a tippre koppintva is megnyílik.
  $('hubHint').onclick = () => interact();
  function toggleEmotes() {
    const box = $('emoteMenu');
    if (!box.hidden) { box.hidden = true; return; }
    EMOTE.menu(box, me.owned, k => send({ t: 'emote', k }));
    box.hidden = false;
  }
  $('btnEmote').onclick = toggleEmotes;
  document.querySelector('.hh-me').onclick = () => openProfile(me.name);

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
        row.append(c, el('span', 'nm', esc(m.name) + (m.uid === party.leader ? ' <span class="crown">👑</span>' : '') + (m.away ? ' <i class="muted">(még játszik)</i>' : '')));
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
      const row = el('div', 'oparty', '<span class="nm">👥 <b>' + esc(p.leader) + '</b> csapata · ' + p.n + ' fő · ' + (p.mode === 'hunt' ? '🎯 Vadászat' : p.mode === 'hide' ? '🙈 Bújócska' : p.mode === 'bomb' ? '💥 Bombás fogócska' : p.mode === 'survive' ? '⚔️ Túlélőverseny' : p.mode === 'sumo' ? '👊 Sumo' : p.mode === 'spleef' ? '🌊 Spleef' : '🏘️ Falu') + (p.queued ? ' · <i>keres</i>' : '') + '</span>');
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
  /** Csak a szerver által engedett játékmódok látszanak (most csak a Vadászat). */
  function applyModes(list) {
    const ok = Array.isArray(list) && list.length ? list : ['hunt'];
    for (const b of document.querySelectorAll('.pm')) b.hidden = !ok.includes(b.dataset.mode);
    document.querySelector('.play-modes').hidden = ok.length < 2;
    if (!ok.includes(playMode)) playMode = ok[0];
    if (!$('playPanel').hidden) renderPlay();
  }
  function openPlay() { closePanels(); $('playPanel').hidden = false; renderPlay(); }
  $('btnPlay').onclick = openPlay;
  for (const b of document.querySelectorAll('.pm')) b.onclick = () => { playMode = b.dataset.mode; renderPlay(); };

  function renderPlay() {
    for (const b of document.querySelectorAll('.pm')) b.classList.toggle('on', b.dataset.mode === playMode);
    const sel = $('playMap'), cur = sel.value;
    sel.innerHTML = '<option value="">🎲 Véletlen pálya</option>';
    for (const k of F.MAP_KEYS) {
      if (!F.mapOk(k, playMode)) continue;
      const m = F.MAPS[k];
      sel.appendChild(el('option', null, m.emoji + ' ' + esc(m.name) + (playMode !== 'village' && (F.hasHunt(k) || F.huntOnly(k)) ? ' — vadászpálya' : '')));
      sel.lastChild.value = k;
    }
    if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
    const lead = !party || party.leader === myUid;
    $('goClosed').disabled = !lead; $('goOpen').disabled = !lead;
    const n = party ? party.members.length : 1;
    $('playNote').textContent = !lead ? 'A csapat vezetője indítja a játékot.'
      : playMode === 'sumo'
        ? 'Sumo: lökd ki a többieket a szűkülő körből — minden lökéstől fáradtabb leszel, és messzebbre repülsz. Zárt játék: csak ti ' + n + '-an (3 fő alatt botok töltik fel). Nyílt játék: a párosító idegenekkel tölti fel.'
      : playMode === 'spleef'
        ? 'Spleef: törd ki a deszkát a többiek alól a tutajon; aki a vízbe esik, kiesik. Zárt játék: csak ti ' + n + '-an (3 fő alatt botok töltik fel). Nyílt játék: a párosító idegenekkel tölti fel.'
      : playMode === 'survive'
        ? 'Túlélőverseny: mindenki mindenki ellen — ládákból gyűjtesz fegyvert, páncélt, pajzsot, és szűkül a kör. Az utolsó talpon maradt nyer. Zárt játék: csak ti ' + n + '-an (3 fő alatt botok töltik fel). Nyílt játék: a párosító idegenekkel tölti fel.'
      : playMode === 'bomb'
        ? 'Bombás fogócska: a bomba érintésre száll át, akinél felrobban, kiesik — az utolsó nyer. Zárt játék: csak ti ' + n + '-an (3 fő alatt botok töltik fel). Nyílt játék: a párosító idegenekkel tölti fel.'
        : playMode === 'hide'
        ? 'Bújócska: ötfőnként egy kereső, a többiek lemásolnak egy tárgyat a pályán, és olyanná válva bújnak el. Zárt játék: csak ti ' + n + '-an — ha 3-nál kevesebben vagytok, botok töltik fel. Nyílt játék: a párosító idegenekkel tölti fel; ha 30 mp alatt sincs meg a 3 fő, botokkal indul.'
        : playMode === 'hunt'
        ? 'Zárt játék: csak ti ' + n + '-an — ha 3-nál kevesebben vagytok, botok töltik fel (az előszobában hozzáadhatsz vagy kivehetsz). Nyílt játék: a párosító idegenekkel tölti fel; ha 30 mp alatt sincs meg a 3 fő, botokkal indul.'
        : 'Zárt játék: csak ti ' + n + '-an (a szobakóddal később is hívhattok embereket; legalább 3 fő kell). Nyílt játék: a párosító legalább 3, legfeljebb 12 főre tölti fel idegenekkel. A falu módban nincsenek botok.';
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

  // Pörgő rulettet nem lehet bezárni (különben nem látnád, mi kelt ki).
  function closePanels() { for (const p of document.querySelectorAll('.fp')) if (!(p.id === 'eggPanel' && spinning)) p.hidden = true; }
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
