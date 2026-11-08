/* Holdkóros Vidék – a tábor keleti negyede a patakon túl (docs/rpg/10 4.): kocsma, kovács, kazamata-bejárat, aréna.
   A Fogadó (fogado.js) ebből építi a térkép keleti részét és az épületek képeit. Minden kódból rajzolva. */
(function (root) {
  'use strict';

  /** Az épületek helye csempében (közép-x, alsó él y) és a foglalt téglalap (csempében). */
  const BUILDINGS = [
    { key: 'tavern', cx: 39.5, by: 9,  block: [36.3, 5.6, 42.7, 8.9], spot: { x: 39.5, y: 9.6 }, label: 'Kocsma', icon: 'crystal', rpg: 'tavern' },
    { key: 'forge',  cx: 47.5, by: 9,  block: [45.2, 7, 49.8, 8.9],  spot: { x: 47.5, y: 9.6 }, label: 'Kovács', icon: 'shield', rpg: 'forge' },
    { key: 'cave',   cx: 39.5, by: 17.2, block: [37, 14.4, 42, 16.9], spot: { x: 39.5, y: 17.9 }, label: 'Kazamata', icon: 'skull', rpg: 'dungeon' },
    { key: 'arena',  cx: 47.5, by: 19.6, block: [43.6, 15.4, 51.4, 19.4], spot: { x: 47.5, y: 14.6 }, label: 'Aréna', icon: 'trophy', rpg: 'arena' }
  ];

  /** A keleti negyed csempéi: erdőszegély, ösvények, szórt fák és bokrok – saját véletlennel, a régi tábor érintetlen. */
  function buildEast(o) {
    const { set, GRID, OLD_W, HW, HH } = o;
    let seed = 1906;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // A régi keleti erdősáv megnyílik (a patak a természetes határ), és a negyed kitöltése fűvel
    for (let y = 2; y < HH - 2; y++) for (let x = OLD_W - 2; x < HW; x++) set(x, y, '.');
    for (let x = OLD_W - 2; x < HW; x++) { set(x, 0, 'T'); set(x, 1, 'T'); set(x, HH - 1, 'T'); if (rnd() < 0.7) set(x, 2, 'T'); if (rnd() < 0.5) set(x, HH - 2, 'T'); }
    for (let y = 0; y < HH; y++) { set(HW - 1, y, 'T'); if (rnd() < 0.6) set(HW - 2, y, 'T'); }
    // ösvény a hídtól keletre, ágak az épületekhez
    for (let x = OLD_W - 2; x <= HW - 4; x++) set(x, 11, ':');
    for (let y = 9; y <= 11; y++) { set(39, y, ':'); set(47, y, ':'); }
    // a kazamata szája délre néz: az ösvény nyugatról kerüli meg, és alulról ér a bejárathoz
    for (let y = 12; y <= 18; y++) set(36, y, ':');
    for (let x = 36; x <= 41; x++) set(x, 18, ':');
    for (let y = 12; y <= 14; y++) set(47, y, ':');
    // a negyed szélén fák és bokrok, az utaktól és az épületektől távol
    const inB = (x, y) => BUILDINGS.some(b => x >= b.block[0] - 1 && x <= b.block[2] + 1 && y >= b.block[1] - 2 && y <= b.block[3] + 1);
    const near = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = (GRID[y + dy] || [])[x + dx]; if (c === ':') return true; } return false; };
    for (let y = 3; y < HH - 2; y++) for (let x = OLD_W; x < HW - 2; x++) {
      if (GRID[y][x] !== '.' || inB(x, y) || near(x, y)) continue;
      const r = rnd();
      if (r < 0.10) set(x, y, 'T'); else if (r < 0.14) set(x, y, 'B'); else if (r < 0.26) set(x, y, ',');
    }
  }

  /** A tábor CAMP-listájához: hol áll a kép, és mekkora helyet foglal (képpontban). */
  function camp(T) {
    return BUILDINGS.map(b => ({ key: b.key, x: b.cx * T, y: b.by * T, block: [b.block[0] * T, b.block[1] * T, b.block[2] * T, b.block[3] * T] }));
  }

  /* ---------------------------------------------------------------- képek */

  function textures() {
    const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      const r = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x | 0, y | 0, ww | 0, hh | 0); };
      fn(r, g); return c; };
    const shadow = (r, w, h) => { for (let x = 4; x < w - 4; x++) r(x, h - 3, 1, 3, 'rgba(0,0,0,0.28)'); };

    // Kocsma: kétszintes favázas ház zsúpfedéllel, kiugró cégér korsóval, meleg fényű ablakok
    const tavern = mk(112, 92, (r) => {
      shadow(r, 112, 92);
      // falak (vakolat + gerendák)
      r(10, 40, 92, 48, '#d5c4a1'); r(10, 40, 92, 2, '#bfae8b');
      for (const x of [10, 33, 56, 79, 100]) r(x, 40, 3, 48, '#5a3d24');
      r(10, 62, 92, 3, '#5a3d24'); r(10, 86, 92, 3, '#4a2e18');
      for (let i = 0; i < 4; i++) { r(13 + i * 23, 44, 20, 1, '#5a3d24'); }
      // ablakok, meleg fénnyel
      const win = (x, y) => { r(x, y, 12, 10, '#3a2414'); r(x + 1, y + 1, 10, 8, '#f2c76a'); r(x + 1, y + 1, 10, 3, '#ffe6a0'); r(x + 6, y + 1, 1, 8, '#3a2414'); r(x + 1, y + 5, 10, 1, '#3a2414'); };
      win(18, 47); win(84, 47); win(18, 70); win(84, 70); win(41, 47); win(64, 47);
      // ajtó
      r(48, 66, 16, 22, '#3a2414'); r(50, 68, 12, 20, '#7a4a24'); r(50, 68, 12, 2, '#9a6a3a'); r(59, 78, 2, 2, '#d9b24a');
      r(44, 64, 24, 3, '#5a3d24');
      // zsúpfedél
      for (let y = 0; y < 40; y++) {
        const w = 18 + y * 2.3, x0 = 56 - w / 2;
        r(x0, y + 2, w, 1, y % 3 === 0 ? '#8a7038' : y % 3 === 1 ? '#a8884a' : '#9a7c40');
        if (y % 5 === 0) for (let k = 0; k < w; k += 7) r(x0 + k, y + 2, 2, 1, '#6a5428');
      }
      r(4, 40, 104, 3, '#6a5428');
      // kémény
      r(78, 0, 10, 16, '#7b7062'); r(77, 0, 12, 2, '#5a524a');
      // cégér: kiugró rúd, lógó tábla korsóval
      r(102, 50, 10, 2, '#3a2414'); r(104, 52, 1, 4, '#2a1a10'); r(110, 52, 1, 4, '#2a1a10');
      r(101, 56, 11, 12, '#7a4a24'); r(102, 57, 9, 10, '#a8763e');
      r(104, 59, 5, 6, '#e8e0d0'); r(105, 58, 3, 1, '#ffffff'); r(109, 60, 2, 3, '#e8e0d0'); r(105, 61, 3, 3, '#d9a43a');
      // hordók az ajtó mellett
      for (const x of [26, 74]) { r(x, 78, 10, 10, '#7a4a24'); r(x, 80, 10, 1, '#3a3a40'); r(x, 85, 10, 1, '#3a3a40'); r(x + 2, 78, 1, 10, '#9a6a3a'); }
    });

    // Kovács: nyitott színben üllő, izzó kohó, fújtató, szerszámok
    const forge = mk(80, 64, (r) => {
      shadow(r, 80, 64);
      // oszlopok és tető
      for (const x of [6, 70]) r(x, 18, 4, 44, '#5a3d24');
      for (let y = 0; y < 18; y++) { const w = 74 - y * 0, x0 = 3; r(x0, y + 2, w, 1, y % 2 ? '#6a5a4a' : '#7a6a58'); }
      r(2, 18, 76, 3, '#4a3a2a');
      // kohó kőből, izzó parázzsal
      r(12, 34, 24, 26, '#6b6a64'); r(14, 36, 20, 4, '#8a8984'); r(16, 44, 16, 10, '#2a1a10'); r(18, 47, 12, 6, '#f2803a'); r(20, 48, 8, 3, '#ffd36b');
      r(20, 24, 8, 12, '#5b5a55');
      // üllő tönkön
      r(46, 52, 10, 10, '#5a3d24'); r(42, 46, 20, 6, '#3a3a40'); r(42, 46, 20, 1, '#8a8a95'); r(60, 47, 5, 3, '#3a3a40');
      // szerszámfal
      r(66, 26, 2, 10, '#5a3a1e'); r(64, 24, 6, 3, '#55555e'); r(58, 26, 2, 12, '#5a3a1e'); r(56, 25, 6, 2, '#8a8a95');
      // vödör
      r(66, 54, 8, 8, '#5a5a62'); r(67, 55, 6, 2, '#3a6a9a');
    });

    // Kazamata-bejárat: sziklahalom sötét szájjal, két fáklya, kőből rakott keret
    const cave = mk(84, 64, (r, g) => {
      shadow(r, 84, 64);
      const blob = (cx, cy, rx, ry, col) => { g.fillStyle = col; for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if (x * x / (rx * rx) + y * y / (ry * ry) <= 1) g.fillRect(cx + x, cy + y, 1, 1); };
      blob(42, 38, 40, 24, '#5b5a55'); blob(40, 34, 36, 22, '#7b7a74'); blob(30, 22, 14, 8, '#9d9c95'); blob(58, 26, 10, 6, '#8d8c85');
      blob(42, 48, 16, 15, '#0d0b0a'); blob(42, 52, 12, 11, '#000000');
      for (let i = 0; i < 6; i++) r(28 + i * 5, 33 + (i % 2) * 2, 4, 5, '#9d9c95');
      for (const x of [16, 64]) { r(x, 46, 3, 16, '#5a3d24'); r(x - 1, 42, 5, 4, '#f2803a'); r(x, 40, 3, 3, '#ffd36b'); }
      r(38, 18, 8, 6, '#c8c0b0'); r(40, 19, 2, 2, '#1a1410'); r(43, 19, 2, 2, '#1a1410');   // koponya a bejárat fölött
    });

    // Aréna: cölöpkerítéses kör homokkal, zászlók
    const arena = mk(128, 84, (r, g) => {
      const ell = (cx, cy, rx, ry, col) => { g.fillStyle = col; for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if (x * x / (rx * rx) + y * y / (ry * ry) <= 1) g.fillRect(cx + x, cy + y, 1, 1); };
      ell(64, 50, 60, 30, '#4a3a22');
      ell(64, 50, 56, 27, '#c8a870'); ell(64, 50, 50, 23, '#d8b880');
      for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2; const x = Math.round(64 + Math.cos(t) * 58), y = Math.round(50 + Math.sin(t) * 29); r(x - 1, y - 10, 3, 12, '#6a4422'); r(x - 1, y - 11, 3, 1, '#9a6a3a'); }
      for (const [x, c] of [[8, '#8e3b2e'], [120, '#3a5a8a'], [64, '#d9b24a']]) { r(x, 6, 2, 22, '#3a2414'); r(x + 2, 6, 12, 8, c); r(x + 2, 13, 12, 1, 'rgba(0,0,0,0.3)'); }
      r(56, 44, 16, 2, '#9a7a4a'); r(63, 40, 2, 10, '#9a7a4a');   // kard-jel a homokban
    });

    return { tavern, forge, cave, arena };
  }

  root.RPG_CAMP = { BUILDINGS, buildEast, camp, textures };
})(window);
