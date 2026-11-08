/* Holdkóros Vidék – pixel-grafika kódból (32×32-es mezők). Nincs külső képfájl.
   RPG_ART.build(scene) minden textúrát létrehoz; a nevek: 't_<csempe>[_v]', 'c_<figura>', 'i_<ikon>'. */
(function (root) {
  'use strict';
  const S = 32;

  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + (s || 0) * 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; }
  function P(ctx) {
    return {
      px(x, y, c) { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, 1, 1); },
      rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); },
      disc(cx, cy, r, c) { ctx.fillStyle = c; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) ctx.fillRect(cx + x, cy + y, 1, 1); },
      ell(cx, cy, rx, ry, c) { ctx.fillStyle = c; for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx + 0.5) + (y * y) / (ry * ry + 0.5) <= 1) ctx.fillRect(cx + x, cy + y, 1, 1); },
      line(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) this.px(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c); }
    };
  }

  const C = {
    grass: '#4c7a39', grassD: '#3f6a31', grassL: '#5e8f47', blade: '#365b28', flower: '#d9cf8a', flower2: '#b98fd0',
    path: '#8f7350', pathD: '#7a6243', pathL: '#a5895f', pebble: '#6f665a',
    soil: '#5f4a32', soilD: '#4e3c28', crop: '#a8a050', cropD: '#857c3a',
    marsh: '#3c4d34', marshD: '#304029', marshW: '#45605a',
    water: '#2f5a7c', waterL: '#467aa0', foam: '#8fb8d6',
    rock: '#7b7a74', rockD: '#5b5a55', rockL: '#9d9c95',
    trunk: '#5a3e26', trunkD: '#43301d', leaf: '#2c5e2f', leafL: '#3d7a3b', leafD: '#214a25',
    ruin: '#6d665e', ruinD: '#4f4943', ruinL: '#8a837a', char: '#2a241f',
    fence: '#7a5530', fenceD: '#5a3d22',
    cave: '#3a3632', caveD: '#2b2825', caveL: '#4a4540', wall: '#1f1c1a', wallL: '#3a3531', wallTop: '#55504a',
    boss: '#34303e', bossD: '#28242f', bossL: '#443e50',
    steel: '#c3c8d0', steelD: '#8a9099', steelL: '#e8ecf0', gold: '#d9b24a', goldD: '#9a7a2a',
    skin: '#e0b08a', skinD: '#b98a66', hair: '#4a3020', cloth: '#7a3530', clothD: '#5a2420', leather: '#7a5333', leatherD: '#563820'
  };

  /* ------------------------------------------------------------- csempék */

  function grass(p, v) {
    p.rect(0, 0, S, S, C.grass);
    for (let i = 0; i < 40; i++) { const x = Math.floor(hash(i, v, 1) * S), y = Math.floor(hash(i, v, 2) * S); p.px(x, y, hash(i, v, 3) < 0.5 ? C.grassD : C.grassL); }
    for (let i = 0; i < 7; i++) { const x = Math.floor(hash(i, v, 4) * 30), y = 2 + Math.floor(hash(i, v, 5) * 28); p.px(x, y, C.blade); p.px(x + 1, y - 1, C.blade); }
  }
  function tallGrass(p, v) {
    grass(p, v + 7);
    for (let i = 0; i < 9; i++) { const x = 2 + Math.floor(hash(i, v, 6) * 27), y = 6 + Math.floor(hash(i, v, 7) * 24); p.line(x, y, x - 1, y - 4, C.blade); p.line(x + 2, y, x + 3, y - 5, C.grassL); }
    if (hash(v, 9, 9) < 0.6) { const x = 6 + Math.floor(hash(v, 3, 3) * 20), y = 8 + Math.floor(hash(v, 4, 4) * 18); p.px(x, y, hash(v, 1, 1) < 0.5 ? C.flower : C.flower2); p.px(x + 1, y, '#fff6c0'); }
  }
  function path(p, v) {
    p.rect(0, 0, S, S, C.path);
    for (let i = 0; i < 50; i++) { const x = Math.floor(hash(i, v, 11) * S), y = Math.floor(hash(i, v, 12) * S); p.px(x, y, hash(i, v, 13) < 0.5 ? C.pathD : C.pathL); }
    for (let i = 0; i < 4; i++) { const x = 2 + Math.floor(hash(i, v, 14) * 27), y = 2 + Math.floor(hash(i, v, 15) * 27); p.rect(x, y, 2, 2, C.pebble); p.px(x, y, C.pathL); }
  }
  function field(p, v) {
    p.rect(0, 0, S, S, C.soil);
    for (let y = 0; y < S; y += 8) { p.rect(0, y + 5, S, 2, C.soilD); }
    for (let x = 1; x < S; x += 4) for (let y = 0; y < S; y += 8) { p.line(x, y + 5, x, y + 1, C.crop); p.px(x, y, C.cropD); p.px(x + 1, y + 1, C.crop); }
  }
  function marsh(p, v) {
    p.rect(0, 0, S, S, C.marsh);
    for (let i = 0; i < 30; i++) { const x = Math.floor(hash(i, v, 21) * S), y = Math.floor(hash(i, v, 22) * S); p.px(x, y, C.marshD); }
    for (let i = 0; i < 3; i++) { const x = 4 + Math.floor(hash(i, v, 23) * 22), y = 4 + Math.floor(hash(i, v, 24) * 22); p.ell(x, y, 4, 2, C.marshW); p.px(x - 1, y - 1, '#6a8a80'); }
    for (let i = 0; i < 4; i++) { const x = Math.floor(hash(i, v, 25) * 30), y = 6 + Math.floor(hash(i, v, 26) * 24); p.line(x, y, x, y - 6, '#5a6a3a'); p.px(x, y - 7, '#7a5a30'); }
  }
  function water(p, v) {
    p.rect(0, 0, S, S, C.water);
    for (let i = 0; i < 5; i++) { const x = Math.floor(hash(i, v, 31) * 26), y = 3 + Math.floor(hash(i, v, 32) * 26); p.rect(x, y, 5, 1, C.waterL); }
    if (hash(v, 2, 33) < 0.4) p.px(Math.floor(hash(v, 3, 34) * 30), Math.floor(hash(v, 4, 35) * 30), C.foam);
  }
  function rock(p, v) {
    grass(p, v + 3);
    p.ell(16, 22, 12, 5, 'rgba(0,0,0,0.25)');
    p.ell(16, 17, 11, 9, C.rockD);
    p.ell(15, 15, 10, 8, C.rock);
    p.ell(12, 12, 5, 3, C.rockL);
    p.line(18, 12, 21, 18, C.rockD);
  }
  function ruin(p, v) {
    p.rect(0, 0, S, S, C.char);
    for (let y = 0; y < S; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < S; x += 16) {
      p.rect(x + 1, y + 1, 14, 6, hash(x, y, v) < 0.3 ? C.ruinD : C.ruin);
      p.rect(x + 1, y + 1, 14, 1, C.ruinL);
    }
    for (let i = 0; i < 6; i++) p.rect(Math.floor(hash(i, v, 41) * 28), Math.floor(hash(i, v, 42) * 28), 3, 2, '#1a1612');
  }
  function fence(p, v) {
    grass(p, v + 5);
    p.rect(0, 13, S, 3, C.fence); p.rect(0, 15, S, 1, C.fenceD);
    p.rect(0, 21, S, 3, C.fence); p.rect(0, 23, S, 1, C.fenceD);
    for (const x of [4, 20]) { p.rect(x, 8, 4, 20, C.fence); p.rect(x + 3, 8, 1, 20, C.fenceD); p.rect(x, 8, 4, 1, '#9a7548'); }
  }
  function caveFloor(p, v, base, dark, light) {
    p.rect(0, 0, S, S, base);
    for (let i = 0; i < 26; i++) { const x = Math.floor(hash(i, v, 51) * S), y = Math.floor(hash(i, v, 52) * S); p.px(x, y, hash(i, v, 53) < 0.6 ? dark : light); }
    for (let i = 0; i < 2; i++) { const x = Math.floor(hash(i, v, 54) * 26), y = Math.floor(hash(i, v, 55) * 26); p.line(x, y, x + 5, y + 2, dark); }
  }
  function caveWall(p, v) {
    p.rect(0, 0, S, S, C.wall);
    for (let i = 0; i < 5; i++) { const x = Math.floor(hash(i, v, 61) * 24), y = Math.floor(hash(i, v, 62) * 24); p.ell(x + 4, y + 4, 5, 4, C.wallL); p.ell(x + 3, y + 3, 2, 1, C.wallTop); }
  }
  function tileset(scene) {
    const add = (key, fn, v) => { const [c, x] = mk(S, S); fn(P(x), v || 0); scene.textures.addCanvas(key, c); };
    for (let v = 0; v < 4; v++) {
      add('t_.' + v, grass, v); add('t_,' + v, tallGrass, v); add('t_:' + v, path, v); add('t_f' + v, field, v);
      add('t_~' + v, marsh, v); add('t_w' + v, water, v); add('t_r' + v, rock, v); add('t_#' + v, ruin, v);
      add('t_|' + v, fence, v); add('t_x' + v, caveWall, v);
      add('t__' + v, (p, vv) => caveFloor(p, vv, C.cave, C.caveD, C.caveL), v);
      add('t_=' + v, (p, vv) => caveFloor(p, vv + 9, '#353130', C.caveD, C.caveL), v);
      add('t_B' + v, (p, vv) => caveFloor(p, vv + 17, C.boss, C.bossD, C.bossL), v);
      add('t_T' + v, grass, v + 11);
      add('t_P' + v, path, v); add('t_D' + v, path, v + 2);
    }
  }

  /* ------------------------------------------------------- nagy tárgyak */

  function sprites(scene) {
    const add = (key, w, h, fn) => { const [c, x] = mk(w, h); fn(P(x), x); scene.textures.addCanvas(key, c); };
    // Fa: törzs a mezőn, a lombkorona fölé lóg (a mélység-rendezéshez külön kép)
    for (let v = 0; v < 3; v++) add('o_tree' + v, 48, 64, p => {
      p.ell(24, 58, 14, 4, 'rgba(0,0,0,0.3)');
      p.rect(20, 36, 8, 22, C.trunk); p.rect(25, 36, 3, 22, C.trunkD); p.rect(17, 54, 4, 4, C.trunk); p.rect(27, 54, 4, 4, C.trunkD);
      const shade = [C.leafD, C.leaf, C.leafL];
      for (let k = 0; k < 3; k++) {
        const r = 17 - k * 3;
        p.disc(24 + (v - 1) * 2 - k, 24 - k * 3, r, shade[k]);
        for (let i = 0; i < 14; i++) { const a = hash(i, v, k) * 6.28, rr = r * hash(i, k, v); p.px(24 + Math.cos(a) * rr - k, 24 - k * 3 + Math.sin(a) * rr, shade[Math.min(2, k + 1)]); }
      }
      for (let i = 0; i < 10; i++) p.px(10 + hash(i, v, 77) * 28, 8 + hash(i, v, 78) * 26, '#4e9048');
    });
    // Hazavezető kapu: kőív, holdfény a közepén
    add('o_portal', 64, 72, p => {
      p.ell(32, 66, 26, 5, 'rgba(0,0,0,0.3)');
      for (const x of [6, 46]) { p.rect(x, 20, 12, 46, C.rockD); p.rect(x + 1, 20, 9, 46, C.rock); p.rect(x + 2, 22, 3, 40, C.rockL); }
      for (let a = 0; a <= 20; a++) { const t = Math.PI * a / 20, x = 32 - Math.cos(t) * 20, y = 24 - Math.sin(t) * 18; p.rect(x - 5, y - 4, 10, 8, C.rock); p.rect(x - 5, y - 4, 10, 2, C.rockL); }
      p.ell(32, 42, 13, 20, 'rgba(160,200,255,0.25)'); p.ell(32, 42, 9, 15, 'rgba(190,220,255,0.35)'); p.ell(32, 42, 5, 9, 'rgba(230,245,255,0.5)');
    });
    // Kazamata-bejárat: barlangszáj sziklában
    add('o_cave', 96, 72, p => {
      p.ell(48, 40, 46, 30, C.rockD); p.ell(48, 36, 42, 28, C.rock); p.ell(38, 22, 16, 8, C.rockL);
      p.ell(48, 50, 20, 18, '#0d0b0a'); p.ell(48, 54, 16, 14, '#000');
      for (let i = 0; i < 5; i++) p.rect(32 + i * 7, 34 + (i % 2) * 2, 3, 6, C.rockL);
      p.rect(18, 60, 8, 10, C.trunk); p.disc(22, 58, 4, '#e0a040'); p.disc(22, 57, 2, '#fff0a0');
      p.rect(70, 60, 8, 10, C.trunk); p.disc(74, 58, 4, '#e0a040'); p.disc(74, 57, 2, '#fff0a0');
    });
    // Lidércmécses: kis kőoszlop lámpással (ki/be)
    for (const lit of [0, 1]) add('o_lamp' + lit, 24, 40, p => {
      p.ell(12, 37, 8, 2, 'rgba(0,0,0,0.3)');
      p.rect(9, 14, 6, 24, C.rockD); p.rect(10, 14, 3, 24, C.rock);
      p.rect(5, 4, 14, 12, '#2a2620'); p.rect(6, 5, 12, 10, lit ? '#7fd8ff' : '#3a3a40'); if (lit) { p.rect(9, 7, 6, 6, '#d8f6ff'); }
      p.rect(4, 2, 16, 3, '#3a342c');
    });
    // Tábori kovács üllővel
    add('o_anvil', 32, 24, p => { p.ell(16, 20, 12, 3, 'rgba(0,0,0,0.3)'); p.rect(10, 12, 12, 8, '#3a3a40'); p.rect(4, 6, 24, 6, '#55555e'); p.rect(4, 6, 24, 1, '#8a8a95'); p.rect(26, 7, 4, 3, '#55555e'); });
    // Zsákmányzsák és ritkasági fény
    add('o_loot', 20, 20, p => { p.ell(10, 16, 7, 3, 'rgba(0,0,0,0.35)'); p.ell(10, 11, 7, 7, '#7a5a34'); p.ell(9, 9, 4, 4, '#94703f'); p.rect(7, 3, 6, 3, '#5a4024'); p.px(10, 2, C.gold); });
    // Lövedékek
    add('x_lapi_feny', 16, 16, p => { p.disc(8, 8, 7, 'rgba(140,220,255,0.25)'); p.disc(8, 8, 4, 'rgba(180,240,255,0.7)'); p.disc(8, 8, 2, '#fff'); });
    add('x_sarkigyo', 14, 14, p => { p.disc(7, 7, 5, '#5a4428'); p.disc(6, 6, 3, '#7a6038'); p.px(5, 5, '#9a8050'); });
    add('x_lanc', 14, 14, p => { p.rect(2, 5, 10, 4, C.steelD); p.rect(3, 6, 8, 2, C.steel); p.rect(9, 3, 4, 8, C.steelD); });
    add('fx_spark', 6, 6, p => { p.rect(2, 0, 2, 6, '#fff6c0'); p.rect(0, 2, 6, 2, '#fff6c0'); });
    add('fx_dot', 4, 4, p => { p.rect(0, 0, 4, 4, '#ffffff'); });
  }

  /* --------------------------------------------------------------- figurák */

  /** Lovag (Vasgyám): törzs és fej; a fegyver és a pajzs külön, a célzás felé fordul. 2 lépés-képkocka. */
  function knight(p, f, armor) {
    const a = armor || { body: '#8a8f99', dark: '#5e636c', light: '#b9bec8', cape: '#7a2e2a' };
    p.ell(16, 29, 9, 3, 'rgba(0,0,0,0.3)');
    const bob = f ? 1 : 0;
    // lábak
    p.rect(11, 22 + bob, 4, 6 - bob, a.dark); p.rect(17, 22 - bob + 1, 4, 6 + bob - 1, a.dark);
    p.rect(11, 27, 4, 2, '#3a2a20'); p.rect(17, 27, 4, 2, '#3a2a20');
    // köpeny hátul
    p.rect(9, 12, 14, 12, a.cape); p.rect(9, 22, 14, 2, '#4a1a18');
    // törzs
    p.rect(10, 12, 12, 11, a.body); p.rect(10, 12, 12, 2, a.light); p.rect(19, 14, 3, 9, a.dark);
    p.rect(10, 19, 12, 2, '#5a3a22'); p.px(16, 19, C.gold);
    // fej: sisak
    p.ell(16, 8, 6, 6, a.body); p.ell(14, 6, 3, 2, a.light); p.rect(11, 8, 10, 2, '#1a1a20'); p.rect(15, 3, 2, 3, '#9a2a2a');
  }
  function weaponSprites(scene) {
    const add = (key, w, h, fn) => { const [c, x] = mk(w, h); fn(P(x)); scene.textures.addCanvas(key, c); };
    // Fegyverek jobbra néző alapállásban (a forgatás origója a markolat)
    add('w_kard', 28, 8, p => { p.rect(0, 3, 6, 2, '#5a3a22'); p.rect(6, 1, 2, 6, C.gold); p.rect(8, 3, 18, 2, C.steel); p.rect(8, 2, 16, 1, C.steelL); p.px(26, 3, C.steelL); });
    add('w_buzogany', 26, 12, p => { p.rect(0, 5, 16, 2, '#5a3a22'); p.disc(20, 6, 5, C.steelD); p.disc(19, 5, 3, C.steel); for (const [x, y] of [[20, 0], [25, 6], [20, 11], [15, 6]]) p.px(x, y, C.steelL); });
    add('w_none', 8, 8, p => { p.disc(4, 4, 3, C.skin); });
    add('o_pajzs', 12, 18, p => { p.rect(1, 1, 10, 13, '#7a3530'); p.rect(0, 0, 12, 2, C.steelD); p.rect(0, 0, 2, 14, C.steelD); p.rect(10, 0, 2, 14, C.steelD); p.rect(2, 14, 8, 2, C.steelD); p.rect(4, 16, 4, 2, C.steelD); p.rect(5, 4, 2, 7, C.gold); p.rect(3, 6, 6, 2, C.gold); });
  }

  function mobs(scene) {
    const add = (key, w, h, fn) => { const [c, x] = mk(w, h); fn(P(x)); scene.textures.addCanvas(key, c); };
    for (const f of [0, 1]) {
      add('c_knight' + f, 32, 32, p => knight(p, f));
      add('c_kutya' + f, 32, 32, p => {
        p.ell(16, 27, 11, 3, 'rgba(0,0,0,0.3)');
        const b = f ? 1 : 0;
        p.rect(7 + b, 21, 3, 6, '#4a3a2a'); p.rect(21 - b, 21, 3, 6, '#4a3a2a'); p.rect(11 - b, 21, 3, 6, '#5a4632'); p.rect(18 + b, 21, 3, 6, '#5a4632');
        p.ell(15, 18, 10, 5, '#6a523a'); p.ell(14, 16, 7, 3, '#7e6446');
        p.ell(25, 13, 5, 4, '#6a523a'); p.rect(28, 13, 3, 3, '#4a3a2a'); p.px(30, 13, '#111'); p.px(25, 11, '#e0c040');
        p.rect(23, 8, 2, 3, '#4a3a2a'); p.rect(4, 14, 4, 2, '#5a4632'); p.rect(2, 12, 2, 3, '#5a4632');
        p.rect(27, 16, 3, 1, '#d8d0c0');
      });
      add('c_szalmabab' + f, 32, 40, p => {
        p.ell(16, 37, 8, 2, 'rgba(0,0,0,0.3)');
        p.rect(15, 18, 3, 19, '#6a4a28');
        p.rect(4 + (f ? 1 : 0), 15, 24, 3, '#6a4a28');
        p.rect(9, 14, 14, 13, '#5a6a8a'); p.rect(9, 14, 14, 2, '#7a8aa8'); p.rect(12, 20, 3, 3, '#8a3a2a');
        for (let i = 0; i < 6; i++) { p.line(5 + i * 4, 18, 4 + i * 4 + (f ? 1 : 0), 23, '#d8c060'); }
        p.ell(16, 9, 6, 6, '#d8c060'); p.rect(12, 8, 2, 2, '#2a1a10'); p.rect(18, 8, 2, 2, '#2a1a10'); p.line(13, 12, 19, 12, '#2a1a10');
        p.rect(8, 3, 16, 2, '#3a2a1a'); p.rect(11, 0, 10, 4, '#3a2a1a');
      });
      add('c_lapi_feny' + f, 32, 32, p => {
        p.disc(16, 16, 14, 'rgba(120,200,255,0.12)'); p.disc(16, 16, 10, 'rgba(140,215,255,0.22)');
        p.disc(16, 15 + f, 6, 'rgba(170,230,255,0.6)'); p.disc(16, 15 + f, 3, '#e8fbff'); p.px(14, 13 + f, '#fff');
        p.px(8, 22 - f, 'rgba(200,240,255,0.7)'); p.px(24, 9 + f, 'rgba(200,240,255,0.7)');
      });
      add('c_kodmano' + f, 32, 32, p => {
        p.ell(16, 28, 7, 2, 'rgba(0,0,0,0.3)');
        p.rect(12 + f, 22, 3, 5, '#3a4a3a'); p.rect(17 - f, 22, 3, 5, '#3a4a3a');
        p.ell(16, 18, 6, 6, '#5a7a5a'); p.ell(15, 17, 4, 3, '#6e906c');
        p.ell(16, 10, 6, 5, '#6e906c'); p.rect(9, 7, 4, 2, '#6e906c'); p.rect(19, 7, 4, 2, '#6e906c');
        p.px(13, 10, '#f0e040'); p.px(18, 10, '#f0e040'); p.line(14, 13, 18, 13, '#2a3a2a');
        p.rect(21, 15, 6, 1, C.steel); p.rect(20, 14, 2, 3, '#5a3a22');
        p.rect(10, 4, 12, 3, '#4a4a52');
      });
      add('c_sarkigyo' + f, 32, 32, p => {
        p.ell(16, 27, 12, 3, 'rgba(0,0,0,0.3)');
        for (let i = 0; i < 7; i++) { const x = 4 + i * 3, y = 22 + Math.round(Math.sin(i * 0.9 + f * 1.5) * 2); p.disc(x, y, 3, '#5a4a2a'); p.px(x, y - 2, '#7a6838'); }
        p.ell(25, 14, 5, 4, '#6a5830'); p.ell(25, 18, 3, 4, '#5a4a2a');
        p.px(26, 12, '#e04020'); p.px(23, 12, '#e04020'); p.rect(29, 15, 2, 1, '#c03030');
      });
      add('c_csontos' + f, 32, 32, p => {
        p.ell(16, 29, 8, 2, 'rgba(0,0,0,0.3)');
        p.rect(12, 21 + f, 2, 7 - f, '#d8d4c4'); p.rect(18, 22 - f, 2, 6 + f, '#d8d4c4');
        p.rect(11, 12, 10, 10, '#4a4438'); for (let y = 13; y < 21; y += 2) p.rect(12, y, 8, 1, '#d8d4c4');
        p.ell(16, 7, 5, 5, '#e8e4d4'); p.rect(13, 6, 2, 2, '#1a1410'); p.rect(17, 6, 2, 2, '#1a1410'); p.rect(14, 10, 4, 1, '#1a1410');
        p.rect(11, 3, 10, 2, '#6a6458'); p.rect(15, 0, 2, 3, '#6a6458');
        p.rect(3, 11, 7, 12, '#5a5448'); p.rect(4, 12, 5, 10, '#7a7262'); p.px(6, 16, '#c0b090');
      });
      add('c_kovacs' + f, 32, 32, p => {
        p.ell(16, 29, 9, 3, 'rgba(0,0,0,0.3)');
        p.rect(11, 22, 4, 6, '#3a2a20'); p.rect(17, 22, 4, 6, '#3a2a20');
        p.rect(9, 12, 14, 11, '#5a3a22'); p.rect(11, 13, 10, 10, '#3a2a1a');
        p.rect(6, 13, 3, 8, C.skin); p.rect(23, 13 - f, 3, 8, C.skin);
        p.ell(16, 8, 5, 5, C.skin); p.rect(11, 3, 10, 3, '#3a2a1a'); p.rect(12, 10, 8, 3, '#6a4a30');
        p.px(14, 7, '#111'); p.px(18, 7, '#111');
        p.rect(24, 6 - f, 2, 8, '#5a3a22'); p.rect(22, 4 - f, 6, 3, '#55555e');
      });
    }
    // Ködanya: nagy, ködből szőtt banya (64×64), két képkocka
    for (const f of [0, 1]) add('c_kodanya' + f, 64, 72, p => {
      p.ell(32, 64, 22, 5, 'rgba(0,0,0,0.35)');
      for (let i = 0; i < 9; i++) p.ell(32 + Math.round(Math.sin(i + f) * 12), 50 + (i % 3) * 4, 10, 5, 'rgba(190,205,225,0.35)');
      p.ell(32, 40, 16, 20, '#7a8498'); p.ell(30, 36, 11, 14, '#929cb0');
      p.rect(14 - f, 30, 6, 18, '#7a8498'); p.rect(44 + f, 30, 6, 18, '#7a8498');
      for (const x of [12 - f, 46 + f]) for (let i = 0; i < 3; i++) p.rect(x + i * 2, 47, 1, 4, '#e8eef6');
      p.ell(32, 18, 10, 11, '#b8c2d4'); p.ell(30, 15, 6, 5, '#d4dcea');
      p.rect(26, 17, 3, 3, '#1a2a4a'); p.rect(35, 17, 3, 3, '#1a2a4a'); p.px(27, 18, '#a0d8ff'); p.px(36, 18, '#a0d8ff');
      p.line(27, 24, 37, 24, '#3a4458');
      for (let i = 0; i < 10; i++) p.line(22 + i * 2, 8, 20 + i * 2 + f, 30, 'rgba(230,236,246,0.7)');
    });
  }

  /* ---------------------------------------------------------------- ikonok */

  function icons(scene) {
    const add = (key, fn) => { const [c, x] = mk(24, 24); fn(P(x)); scene.textures.addCanvas(key, c); };
    add('i_lmb', p => { p.line(4, 20, 19, 5, C.steel); p.line(5, 20, 20, 5, C.steelL); p.rect(3, 17, 5, 2, C.gold); p.rect(2, 20, 3, 3, '#5a3a22'); });
    add('i_rmb', p => { p.rect(5, 3, 14, 15, '#7a3530'); p.rect(4, 2, 16, 2, C.steelD); p.rect(4, 2, 2, 16, C.steelD); p.rect(18, 2, 2, 16, C.steelD); p.rect(6, 18, 12, 2, C.steelD); p.rect(9, 20, 6, 2, C.steelD); p.rect(11, 6, 2, 9, C.gold); p.rect(8, 9, 8, 2, C.gold); });
    add('i_q', p => { p.rect(3, 5, 10, 13, '#7a3530'); p.rect(2, 4, 12, 2, C.steelD); for (let i = 0; i < 3; i++) p.line(15 + i * 2, 7 + i * 3, 21, 11, '#fff6c0'); p.rect(14, 10, 8, 3, 'rgba(255,240,180,0.6)'); });
    add('i_e', p => { p.ell(9, 12, 5, 6, C.skin); p.rect(5, 10, 3, 4, '#1a1a1a'); for (let r = 0; r < 3; r++) { for (let a = -3; a <= 3; a++) p.px(14 + r * 3, 12 + a * (1 + r * 0.4), '#f0d060'); } });
    add('i_r', p => { for (let i = 0; i < 5; i++) { p.rect(2 + i * 4, 12 - i * 2, 5, 3, C.steelD); p.rect(3 + i * 4, 13 - i * 2, 3, 1, C.steel); } p.line(19, 3, 22, 3, C.steelL); p.line(21, 2, 22, 6, C.steelL); });
    add('i_roll', p => { for (let a = 0; a < 26; a++) { const t = a / 26 * 5.5, r = 3 + a / 3; p.px(12 + Math.cos(t) * r, 12 + Math.sin(t) * r, a > 20 ? '#ffffff' : '#a8c8e8'); } });
    add('i_silver', p => { p.disc(12, 12, 8, '#8a8f99'); p.disc(12, 12, 6, '#c3c8d0'); p.disc(11, 11, 3, '#e8ecf0'); p.ell(13, 13, 2, 3, '#8a8f99'); });
  }

  /** Egy tárgy ikonja a táskában: alaptípus szerinti kis rajz + ritkasági keret (data URL a DOM-nak). */
  const iconCache = {}, canvasCache = {};
  /** Ugyanaz az ikon vászonként (a táborban az avatár kezébe). */
  function itemCanvas(base, rarity) { itemIcon(base, rarity); return canvasCache[base + ':' + rarity]; }
  function itemIcon(base, rarity) {
    const key = base + ':' + rarity;
    if (iconCache[key]) return iconCache[key];
    const [c, x] = mk(24, 24); const p = P(x);
    const col = ['', '#8a8a8a', '#d8d8d8', '#5ccf5c', '#4f8fff', '#b25cff', '#f2b830', '#9fd8ff'][rarity] || '#888';
    const metal = rarity <= 1 ? '#8a7a68' : C.steel, mlight = rarity <= 1 ? '#a8987e' : C.steelL;
    const kind = base.replace(/^a_[vbs]_/, 'a_');
    const draw = {
      w_kard: () => { p.line(4, 20, 19, 5, metal); p.line(5, 20, 20, 5, mlight); p.rect(3, 17, 5, 2, C.gold); p.rect(2, 20, 3, 3, '#5a3a22'); },
      w_buzogany: () => { p.line(4, 20, 14, 10, '#5a3a22'); p.disc(16, 8, 5, metal); p.disc(15, 7, 2, mlight); },
      w_ij: () => { for (let i = 0; i < 18; i++) p.px(7 + Math.sin(i / 17 * Math.PI) * 6, 3 + i, '#7a5333'); p.line(7, 3, 7, 20, '#e8e0d0'); },
      w_szamszerij: () => { p.rect(4, 11, 16, 3, '#7a5333'); p.line(10, 4, 10, 20, '#5a3a22'); p.line(4, 5, 10, 11, '#e8e0d0'); },
      w_bot: () => { p.line(5, 21, 18, 4, '#7a5333'); p.disc(18, 4, 3, '#a0d0ff'); },
      w_konyv: () => { p.rect(5, 4, 14, 17, '#5a2a4a'); p.rect(6, 5, 12, 15, '#7a3a6a'); p.rect(11, 8, 2, 8, C.gold); },
      w_dob: () => { p.ell(12, 12, 8, 8, '#8a5a30'); p.ell(12, 12, 6, 6, '#e0d0b0'); p.px(10, 10, '#a08a60'); },
      w_tor: () => { p.line(7, 17, 17, 7, metal); p.line(8, 17, 18, 7, mlight); p.rect(5, 16, 4, 2, C.gold); },
      w_kurtakard: () => { p.line(5, 19, 18, 6, metal); p.line(6, 19, 19, 6, mlight); p.rect(4, 16, 5, 2, C.gold); },
      w_karmok: () => { for (let i = 0; i < 3; i++) p.line(6 + i * 4, 20, 9 + i * 4, 5, metal); p.rect(4, 17, 14, 3, '#5a3a22'); },
      o_pajzs: () => { p.rect(5, 3, 14, 15, '#7a3530'); p.rect(4, 2, 16, 2, metal); p.rect(4, 2, 2, 16, metal); p.rect(18, 2, 2, 16, metal); p.rect(6, 18, 12, 2, metal); p.rect(9, 20, 6, 2, metal); p.rect(11, 6, 2, 9, C.gold); },
      o_tegez: () => { p.rect(8, 6, 8, 15, '#7a5333'); for (let i = 0; i < 3; i++) p.line(9 + i * 3, 6, 9 + i * 3, 2, '#e8e0d0'); },
      o_mecses: () => { p.rect(8, 5, 8, 13, '#3a342c'); p.rect(9, 7, 6, 9, '#f0c060'); p.rect(7, 3, 10, 2, '#3a342c'); },
      o_totem: () => { p.rect(9, 3, 6, 18, '#7a5333'); p.rect(8, 5, 8, 3, '#c04030'); p.px(10, 11, '#111'); p.px(13, 11, '#111'); },
      a_fej: () => { p.ell(12, 13, 8, 8, metal); p.rect(4, 13, 16, 8, 'rgba(0,0,0,0)'); p.rect(7, 13, 10, 2, '#1a1a20'); p.ell(10, 9, 3, 2, mlight); },
      a_mell: () => { p.rect(5, 5, 14, 15, metal); p.rect(5, 5, 14, 2, mlight); p.rect(3, 5, 3, 6, metal); p.rect(18, 5, 3, 6, metal); p.rect(9, 3, 6, 3, '#00000000'); },
      a_kesztyu: () => { p.rect(7, 6, 10, 12, metal); p.rect(7, 4, 2, 4, metal); p.rect(10, 3, 2, 4, metal); p.rect(13, 3, 2, 4, metal); p.rect(16, 6, 3, 3, metal); },
      a_ov: () => { p.rect(2, 10, 20, 4, '#5a3a22'); p.rect(9, 9, 6, 6, C.gold); p.rect(11, 11, 2, 2, '#5a3a22'); },
      a_nadrag: () => { p.rect(6, 4, 12, 6, metal); p.rect(6, 10, 5, 11, metal); p.rect(13, 10, 5, 11, metal); },
      a_csizma: () => { p.rect(7, 4, 6, 14, metal); p.rect(7, 16, 11, 5, metal); p.rect(7, 4, 6, 2, mlight); },
      a_kopeny: () => { p.rect(6, 3, 12, 3, '#5a2a2a'); for (let y = 6; y < 21; y++) p.rect(12 - (y - 3) / 3, y, (y - 3) / 1.5, 1, '#7a3530'); },
      j_nyakek: () => { for (let i = 0; i < 12; i++) p.px(6 + i, 4 + Math.sin(i / 11 * Math.PI) * 8, C.gold); p.disc(12, 15, 3, '#4fa0ff'); },
      j_gyuru: () => { p.disc(12, 13, 6, C.gold); p.disc(12, 13, 3, 'rgba(0,0,0,0)'); x.clearRect(10, 11, 5, 5); p.disc(12, 7, 2, '#e04050'); }
    };
    (draw[base] || draw[kind] || (() => p.disc(12, 12, 6, '#888')))();
    // a kéz-kép keret nélkül kell: előbb azt mentjük el
    const bare = document.createElement('canvas'); bare.width = 24; bare.height = 24; bare.getContext('2d').drawImage(c, 0, 0); canvasCache[key] = bare;
    x.strokeStyle = col; x.lineWidth = 1; x.strokeRect(0.5, 0.5, 23, 23);
    return (iconCache[key] = c.toDataURL());
  }

  function build(scene) { tileset(scene); sprites(scene); weaponSprites(scene); mobs(scene); icons(scene); }

  root.RPG_ART = { build, itemIcon, itemCanvas, S, hash };
})(window);
