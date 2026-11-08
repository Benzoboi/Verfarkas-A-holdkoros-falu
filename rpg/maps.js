'use strict';
/**
 * Pályák. A csempék egy-egy karakterként utaznak a kliensnek:
 *   .  fű          ,  magas fű (díszítés)   :  ösvény        f  szántó      ~  láp (lassít)
 *   T  fa          w  mély víz              r  szikla        #  romfal      |  kerítés
 *   P  hazavezető kapu (a Fogadóba)          D  kazamata-bejárat
 *   _  barlangpadló  x  barlangfal          =  barlangi átjáró   B  boss-terem padlója
 * A ködfoltok, a Lidércmécsesek és a szörnyek külön listában vannak.
 */

const TILE = 32;
const BLOCK = new Set(['T', 'w', 'r', '#', '|', 'x']);
const SLOW = { '~': 0.6 };

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function grid(w, h, c) { return Array.from({ length: h }, () => Array(w).fill(c)); }
const toRows = g => g.map(r => r.join(''));

/* ------------------------------------------------------------- Ködös Határ (1-6) */

function kodosHatar() {
  const W = 90, H = 64, R = mulberry(1906);
  const g = grid(W, H, '.');
  const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = c; };
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? g[y][x] : 'T');
  const disc = (cx, cy, r, c, keep) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.5 && (!keep || !keep.includes(at(cx + x, cy + y)))) set(cx + x, cy + y, c);
  };

  // Erdőszegély: vastag fasor a szélen, befelé ritkuló.
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (d < 2 || (d < 5 && R() < 0.55 - d * 0.1)) g[y][x] = 'T';
    else if (R() < 0.07) g[y][x] = ',';
  }
  // Ligetek a belsőben
  for (let i = 0; i < 26; i++) {
    const cx = 6 + Math.floor(R() * (W - 12)), cy = 6 + Math.floor(R() * (H - 12));
    if (Math.abs(cx - 45) < 6 && cy > 46) continue;          // a kapu körül szabad tér
    const n = 3 + Math.floor(R() * 7);
    for (let k = 0; k < n; k++) set(cx + Math.floor(R() * 5) - 2, cy + Math.floor(R() * 5) - 2, 'T');
  }
  // Láp és tó keleten (a lápi fények otthona)
  disc(72, 22, 9, '~');
  disc(74, 20, 4, 'w');
  disc(68, 27, 2, 'w');
  for (let i = 0; i < 40; i++) set(62 + Math.floor(R() * 20), 12 + Math.floor(R() * 20), R() < 0.3 ? 'w' : '~');
  // Szántók kerítéssel nyugaton (a szalmabábok mezője)
  const field = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, (y - y0) % 2 ? 'f' : ',');
    for (let x = x0 - 1; x <= x0 + w; x++) { if (x !== x0 + (w >> 1)) set(x, y0 - 1, '|'); set(x, y0 + h, '|'); }
    for (let y = y0; y < y0 + h; y++) { set(x0 - 1, y, '|'); set(x0 + w, y, '|'); }
  };
  field(10, 22, 14, 9);
  field(28, 30, 10, 7);
  // Kiégett tanyák romjai
  const ruin = (x0, y0, w, h) => {
    for (let x = x0; x < x0 + w; x++) { if (R() < 0.8) set(x, y0, '#'); if (R() < 0.8) set(x, y0 + h - 1, '#'); }
    for (let y = y0; y < y0 + h; y++) { if (R() < 0.8) set(x0, y, '#'); if (R() < 0.8) set(x0 + w - 1, y, '#'); }
    set(x0 + (w >> 1), y0 + h - 1, '.');
  };
  ruin(14, 42, 7, 5);
  ruin(56, 44, 6, 5);
  ruin(33, 12, 8, 6);
  // Ösvény: a déli kaputól (45, 58) kanyarogva a kazamatáig (45, 6)
  let px = 45;
  for (let y = 58; y >= 6; y--) {
    for (let dx = -1; dx <= 1; dx++) if (!['w'].includes(at(px + dx, y))) set(px + dx, y, ':');
    if (y % 6 === 0) px += Math.round((R() - 0.5) * 4);
    px = Math.max(38, Math.min(52, px));
  }
  // Ágak a szántók és a láp felé
  for (let x = 24; x <= px; x++) set(x, 34, ':');
  for (let x = px; x <= 64; x++) set(x, 24, ':');
  // A kapu körül tisztás, a kapu a déli szélen
  disc(45, 58, 4, ':', ['P']);
  set(45, 60, 'P'); set(44, 60, ':'); set(46, 60, ':');
  for (let y = 59; y <= 61; y++) for (let x = 43; x <= 47; x++) if (at(x, y) === 'T') set(x, y, ':');
  // Kazamata-bejárat északon, sziklák között
  disc(45, 5, 3, ':');
  for (const [x, y] of [[42, 3], [43, 3], [47, 3], [48, 3], [41, 4], [49, 4], [42, 2], [48, 2]]) set(x, y, 'r');
  set(45, 3, 'D');
  for (let y = 0; y < 3; y++) for (let x = 43; x <= 47; x++) set(x, y, 'r');
  // Szórt sziklák
  for (let i = 0; i < 30; i++) { const x = 6 + Math.floor(R() * (W - 12)), y = 6 + Math.floor(R() * (H - 12)); if (at(x, y) === '.' || at(x, y) === ',') set(x, y, 'r'); }

  const fog = [
    { x: 58, y: 40, r: 6 }, { x: 20, y: 12, r: 7 }, { x: 70, y: 22, r: 10 }, { x: 30, y: 50, r: 5 }
  ];
  const lamps = [
    { id: 'kapu', x: 45.5, y: 57.5 }, { id: 'szantok', x: 26.5, y: 36.5 }, { id: 'lap', x: 60.5, y: 26.5 }, { id: 'eszak', x: 45.5, y: 9.5 }
  ];
  // Szörnycsoportok: a mélység (a kaputól észak felé) adja a szintet (09 5.3).
  const spawns = [];
  const depthLevel = y => 1 + Math.round((58 - y) / 52 * 5);
  const group = (mob, x, y, n, lv) => spawns.push({ mob, x, y, n, level: lv || depthLevel(y) });
  // A kapu körüli tanulósáv: magányos és páros kutyák, csak utána jönnek a falkák.
  group('kobor_kutya', 38, 49, 1, 1); group('kobor_kutya', 53, 50, 1, 1); group('kobor_kutya', 40, 44, 2, 1); group('kobor_kutya', 30, 44, 2, 2);
  group('kobor_kutya', 60, 38, 3, 3); group('kobor_kutya', 20, 50, 2, 2); group('kobor_kutya', 56, 46, 2, 2); group('kobor_kutya', 52, 14, 3, 5);
  group('szalmabab', 13, 24, 1, 3); group('szalmabab', 18, 27, 1, 3); group('szalmabab', 22, 23, 1, 3);
  group('szalmabab', 31, 32, 1, 3); group('szalmabab', 35, 35, 1, 4); group('szalmabab', 11, 29, 1, 4);
  group('lapi_feny', 66, 18, 2, 4); group('lapi_feny', 76, 27, 2, 5); group('lapi_feny', 80, 15, 2, 6);
  group('lapi_feny', 70, 31, 1, 5);
  group('kobor_kutya', 30, 10, 3, 6); group('szalmabab', 20, 14, 1, 6); group('lapi_feny', 24, 10, 1, 6);

  return {
    key: 'kodos_hatar', kind: 'zone', theme: 'grass', w: W, h: H, rows: toRows(g), fog, lamps, spawns,
    spawn: { x: 45.5, y: 58.5 }, portal: { x: 45.5, y: 60.5 }, dungeon: { x: 45.5, y: 3.5, key: 'hatarko_ureg', minLevel: 3 },
    npcs: [{ id: 'kovacs', x: 49.5, y: 57.5, sprite: 'kovacs' }]
  };
}

/* ------------------------------------------------------- Határkő-üreg (4-6, Ösvény) */

/**
 * Procedurális kazamata (08 1.2): bejárat → 3 harci terem → boss-terem, egymás után,
 * kanyargó folyosókkal. Minden futás saját magból épül.
 */
function hatarkoUreg(seed) {
  const R = mulberry(seed);
  const W = 150, H = 70;
  const g = grid(W, H, 'x');
  const carve = (x0, y0, w, h, c) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (x > 0 && y > 0 && x < W - 1 && y < H - 1) g[y][x] = c; };
  const sizes = [[12, 10], [16, 12], [16, 12], [18, 13], [24, 16]];
  const rooms = [];
  let cx = 4, cy = 28 + Math.floor(R() * 10);
  for (let i = 0; i < sizes.length; i++) {
    const [w, h] = sizes[i];
    const y0 = Math.max(2, Math.min(H - h - 2, cy - (h >> 1) + Math.floor((R() - 0.5) * 16)));
    const room = { i, x: cx, y: y0, w, h, kind: i === 0 ? 'bejarat' : i === sizes.length - 1 ? 'boss' : 'harc' };
    carve(room.x, room.y, w, h, room.kind === 'boss' ? 'B' : '_');
    // Oszlopok és sziklák a termekben (fedezék)
    if (room.kind === 'harc') for (let k = 0; k < 3; k++) {
      const px = room.x + 3 + Math.floor(R() * (w - 6)), py = room.y + 3 + Math.floor(R() * (h - 6));
      g[py][px] = 'x';
    }
    rooms.push(room);
    if (i > 0) {
      // Folyosó az előző terem jobb széléről ennek a bal széléig (L alakban, 3 széles)
      const a = rooms[i - 1], ay = a.y + (a.h >> 1), by = room.y + (room.h >> 1), mx = a.x + a.w + 2 + Math.floor(R() * 3);
      carve(a.x + a.w, ay - 1, mx - (a.x + a.w) + 1, 3, '=');
      carve(mx - 1, Math.min(ay, by) - 1, 3, Math.abs(by - ay) + 3, '=');
      carve(mx, by - 1, room.x - mx, 3, '=');
    }
    cx = room.x + w + 6 + Math.floor(R() * 3);
    cy = room.y + (h >> 1);
  }
  const spawns = [];
  const pick = list => list[Math.floor(R() * list.length)];
  const harc = rooms.filter(r => r.kind === 'harc');
  harc.forEach((room, k) => {
    const groups = 2 + (k === 2 ? 1 : 0);
    for (let j = 0; j < groups; j++) {
      const mob = pick(['kodmano', 'sarkigyo', 'csontos_hataror']);
      spawns.push({ mob, x: room.x + 3 + Math.floor(R() * (room.w - 6)) + 0.5, y: room.y + 2 + Math.floor(R() * (room.h - 4)) + 0.5,
        n: mob === 'csontos_hataror' ? 1 : 2, level: 4 + k, elite: k === 2 && j === 0, room: room.i });
    }
  });
  const boss = rooms[rooms.length - 1];
  spawns.push({ mob: 'kodanya', x: boss.x + boss.w / 2, y: boss.y + boss.h / 2, n: 1, level: 6, boss: true, room: boss.i });
  const start = rooms[0];
  return {
    key: 'hatarko_ureg', kind: 'dungeon', theme: 'cave', w: W, h: H, rows: toRows(g), fog: [], lamps: [], spawns, rooms,
    spawn: { x: start.x + 3.5, y: start.y + (start.h >> 1) + 0.5 },
    exit: { x: start.x + 1.5, y: start.y + (start.h >> 1) + 0.5 },
    bossRoom: { x: boss.x, y: boss.y, w: boss.w, h: boss.h }, npcs: []
  };
}

module.exports = { TILE, BLOCK, SLOW, kodosHatar, hatarkoUreg, mulberry };
