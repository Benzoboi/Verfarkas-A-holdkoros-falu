/* A falu pixel-grafikája — kódból rajzolva, külső képfájl nélkül.
   Minden csempe 16×16, minden karakterkocka 16×16. */
(function (root) {
  'use strict';

  const T = 16;

  /** Determinisztikus „zaj” egy csempéhez: ugyanaz a hely mindig ugyanúgy néz ki. */
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + (s || 0) * 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function painter(ctx, ox, oy) {
    return {
      px(x, y, c) { ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, 1, 1); },
      rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, w, h); },
      disc(cx, cy, r, c) {
        ctx.fillStyle = c;
        for (let y = -r; y <= r; y++) {
          for (let x = -r; x <= r; x++) {
            if (x * x + y * y <= r * r + r * 0.6) ctx.fillRect(ox + cx + x, oy + cy + y, 1, 1);
          }
        }
      }
    };
  }

  /* ------------------------------------------------------------- csempék */

  const PAL = {
    grass: '#4f7f3a', grassDark: '#426e31', grassLight: '#62934a', blade: '#3a6229',
    dirt: '#9a7448', dirtDark: '#86643c', dirtLight: '#ad875a', pebble: '#7b7062',
    stone: '#8b8a84', mortar: '#66655f', stoneLight: '#a3a29b',
    water: '#356b9b', waterLight: '#5288bb', foam: '#9cc3e6', sand: '#b89b62',
    leaf: '#2f6b32', leafLight: '#43883f', leafDark: '#24532a', trunk: '#5e4127', shadow: '#2c4a22',
    plaster: '#d5c4a1', plasterDark: '#bfae8b', timber: '#5a3d24', found: '#7c7366',
    glass: '#33415f', wood: '#7a4f2a', woodDark: '#5f3c1f', brass: '#d9b24a'
  };
  // A térkép témája (a buildTileset állítja be): talaj, fák, víz, havas tetők.
  let THEME = { ground: 'grass', trees: 'oak', water: 'pond' };
  const GROUNDS = {
    grass: { base: '#4f7f3a', dark: '#426e31', light: '#62934a', blade: '#3a6229', shadow: '#2c4a22' },
    snow: { base: '#e4ebf3', dark: '#cdd8e6', light: '#ffffff', blade: '#b9c9dc', shadow: '#aebdd0' },
    autumn: { base: '#6f6232', dark: '#5d522a', light: '#85743c', blade: '#4d4322', shadow: '#3d3519' },
    alpine: { base: '#4a6c43', dark: '#3d5a37', light: '#5b804f', blade: '#33502e', shadow: '#28401f' },
    deck: { base: '#9a6a3c', dark: '#7e5530', light: '#b07c48', blade: '#5a3a20', shadow: '#5e3f22' }
  };
  function applyTheme(theme) {
    THEME = Object.assign({ ground: 'grass', trees: 'oak', water: 'pond' }, theme || {});
    const g = GROUNDS[THEME.ground] || GROUNDS.grass;
    PAL.grass = g.base; PAL.grassDark = g.dark; PAL.grassLight = g.light; PAL.blade = g.blade; PAL.shadow = g.shadow;
  }

  const ROOFS = {
    R: { base: '#8e3b2e', dark: '#6b2a20', light: '#aa4f3e', eave: '#3d1912' },
    K: { base: '#4d5668', dark: '#394150', light: '#65708a', eave: '#22272f' }
  };

  /**
   * Hajófedélzet: vízszintes deszkasorok, eltolt illesztésekkel, szögekkel.
   * kind: 'worn' (kitaposott út), 'clean' (a felsikált főfedélzet).
   */
  function deckPlanks(p, tx, ty, kind) {
    const pal = kind === 'worn' ? ['#86592f', '#714a27', '#956538'] : kind === 'clean' ? ['#b88654', '#a17345', '#c99a66'] : ['#9a6a3c', '#86592f', '#ab7845'];
    p.rect(0, 0, T, T, pal[0]);
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      const shadeRow = hash(tx, ty * 4 + row, 7);
      if (shadeRow < 0.3) p.rect(0, y, T, 3, pal[1]);
      else if (shadeRow > 0.8) p.rect(0, y, T, 3, pal[2]);
      p.rect(0, y + 3, T, 1, '#6a4524');
      const seam = Math.floor(hash(tx, ty * 4 + row, 3) * 14) + 1;
      p.rect(seam, y, 1, 3, '#6a4524');
      for (let i = 0; i < 2; i++) p.px(Math.floor(hash(tx + i, ty * 4 + row, 11) * T), y + 1, pal[i ? 2 : 1]);
    }
  }

  function grass(p, tx, ty) {
    if (THEME.ground === 'deck') return deckPlanks(p, tx, ty);
    p.rect(0, 0, T, T, PAL.grass);
    for (let i = 0; i < 12; i++) {
      const x = Math.floor(hash(tx, ty, i) * T), y = Math.floor(hash(tx, ty, i + 50) * T);
      p.px(x, y, i % 3 ? PAL.grassDark : PAL.grassLight);
    }
    if (hash(tx, ty, 99) < 0.5) {
      const x = 2 + Math.floor(hash(tx, ty, 98) * 12), y = 2 + Math.floor(hash(tx, ty, 97) * 11);
      p.px(x, y, PAL.blade); p.px(x, y + 1, PAL.blade); p.px(x + 2, y + 1, PAL.blade);
    }
  }

  function flowers(p, tx, ty) {
    grass(p, tx, ty);
    if (THEME.ground === 'deck') {           // feltekert kötél, elhagyott vödör, szétszórt pénz
      const v = hash(tx, ty, 13);
      if (v < 0.45) {
        p.disc(8, 8, 4, '#c9b48a'); p.disc(8, 8, 3, '#a8905e'); p.disc(8, 8, 2, '#c9b48a'); p.disc(8, 8, 1, '#7a6440');
        p.px(12, 9, '#c9b48a'); p.px(13, 10, '#c9b48a');
      } else if (v < 0.7) {
        p.rect(5, 6, 6, 6, '#6b4a2b'); p.rect(6, 7, 4, 4, '#3a6b8a'); p.rect(5, 8, 6, 1, '#8a8a90'); p.px(7, 8, '#9cc3e6');
      } else {
        for (let i = 0; i < 3; i++) { const x = 3 + Math.floor(hash(tx, ty, 20 + i) * 10), y = 3 + Math.floor(hash(tx, ty, 30 + i) * 10); p.rect(x, y, 2, 2, '#e8b84a'); p.px(x, y, '#fff0a0'); }
      }
      return;
    }
    if (THEME.ground === 'snow') {           // dér, csillogó hókristályok
      for (let i = 0; i < 3; i++) {
        const x = 2 + Math.floor(hash(tx, ty, 10 + i) * 11), y = 2 + Math.floor(hash(tx, ty, 20 + i) * 11);
        p.px(x, y, '#ffffff'); p.px(x - 1, y, '#dfe9f6'); p.px(x + 1, y, '#dfe9f6'); p.px(x, y - 1, '#dfe9f6'); p.px(x, y + 1, '#dfe9f6');
      }
      return;
    }
    if (THEME.ground === 'autumn') {          // lehullott levelek
      const leaf = ['#c8642a', '#e0a03a', '#a8401f', '#d4b048'];
      for (let i = 0; i < 4; i++) {
        const x = 1 + Math.floor(hash(tx, ty, 10 + i) * 13), y = 1 + Math.floor(hash(tx, ty, 20 + i) * 13);
        const c = leaf[Math.floor(hash(tx, ty, 30 + i) * leaf.length)];
        p.rect(x, y, 2, 1, c); p.px(x + (i % 2), y + 1, c);
      }
      return;
    }
    const colors = THEME.ground === 'alpine' ? ['#f2efe6', '#f2efe6', '#b49ae8', '#8fb7ff'] : ['#f2efe6', '#e88fb4', '#b49ae8', '#f3d36b'];
    for (let i = 0; i < 3; i++) {
      const x = 2 + Math.floor(hash(tx, ty, 10 + i) * 11), y = 2 + Math.floor(hash(tx, ty, 20 + i) * 11);
      const c = colors[Math.floor(hash(tx, ty, 30 + i) * colors.length)];
      p.px(x - 1, y, c); p.px(x + 1, y, c); p.px(x, y - 1, c); p.px(x, y + 1, c);
      p.px(x, y, '#f0c24a');
    }
  }

  /** Földút; ahol fű a szomszéd, ott a fű kicsit belecsipkéz. */
  function dirt(p, tx, ty, edges) {
    if (THEME.ground === 'deck') return deckPlanks(p, tx, ty, 'worn');
    p.rect(0, 0, T, T, PAL.dirt);
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(hash(tx, ty, i) * T), y = Math.floor(hash(tx, ty, i + 40) * T);
      p.px(x, y, i % 4 === 0 ? PAL.pebble : i % 2 ? PAL.dirtDark : PAL.dirtLight);
    }
    fringe(p, tx, ty, edges, PAL.grass, PAL.grassDark);
  }

  function fringe(p, tx, ty, edges, c, cDark) {
    for (let i = 0; i < T; i++) {
      const d = 1 + Math.floor(hash(tx * 3 + i, ty, 7) * 2.4);
      if (edges.n) { p.rect(i, 0, 1, d, c); p.px(i, d, cDark); }
      if (edges.s) { p.rect(i, T - d, 1, d, c); p.px(i, T - d - 1, cDark); }
      if (edges.w) { p.rect(0, i, d, 1, c); p.px(d, i, cDark); }
      if (edges.e) { p.rect(T - d, i, d, 1, c); p.px(T - d - 1, i, cDark); }
    }
  }

  function cobble(p, tx, ty) {
    if (THEME.ground === 'deck') return deckPlanks(p, tx, ty, 'clean');
    cobbleBase(p, tx, ty);
    if (THEME.ground === 'snow') for (let i = 0; i < 9; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 30) * T), '#f2f6fb');
  }

  function cobbleBase(p, tx, ty) {
    p.rect(0, 0, T, T, PAL.mortar);
    for (let row = 0; row < 4; row++) {
      const off = (row + ty) % 2 ? 2 : 0;
      for (let col = -1; col < 4; col++) {
        const x = col * 4 + off, y = row * 4;
        const shade = hash(tx * 5 + col, ty * 5 + row, 3);
        const c = shade < 0.33 ? '#7f7e78' : shade < 0.66 ? PAL.stone : '#959490';
        for (let yy = 0; yy < 3; yy++) {
          for (let xx = 0; xx < 3; xx++) {
            const X = x + xx, Y = y + yy;
            if (X >= 0 && X < T) p.px(X, Y, c);
          }
        }
        if (x >= 0 && x < T) p.px(x, y, PAL.stoneLight);
      }
    }
  }

  function water(p, tx, ty, edges) {
    if (THEME.water === 'ice') return ice(p, tx, ty, edges);
    if (THEME.water === 'sea') return sea(p, tx, ty, edges);
    p.rect(0, 0, T, T, PAL.water);
    for (let i = 0; i < 3; i++) {
      const x = Math.floor(hash(tx, ty, i) * 11), y = 2 + Math.floor(hash(tx, ty, i + 9) * 12);
      p.rect(x, y, 3 + (i % 2), 1, PAL.waterLight);
    }
    // Part: homok kívül, világos hab a víz szélén.
    const sandEdge = (side) => {
      for (let i = 0; i < T; i++) {
        const d = 2 + Math.floor(hash(tx * 7 + i, ty, side) * 1.8);
        if (side === 1) { p.rect(i, 0, 1, d, PAL.sand); p.px(i, d, PAL.foam); }
        if (side === 2) { p.rect(i, T - d, 1, d, PAL.sand); p.px(i, T - d - 1, PAL.foam); }
        if (side === 3) { p.rect(0, i, d, 1, PAL.sand); p.px(d, i, PAL.foam); }
        if (side === 4) { p.rect(T - d, i, d, 1, PAL.sand); p.px(T - d - 1, i, PAL.foam); }
      }
    };
    if (edges.n) sandEdge(1);
    if (edges.s) sandEdge(2);
    if (edges.w) sandEdge(3);
    if (edges.e) sandEdge(4);
  }

  function pine(p, tx, ty, snowy) {
    grass(p, tx, ty);
    const v = hash(tx, ty, 5);
    p.disc(9, 14, 4, PAL.shadow);
    p.rect(7, 11, 3, 4, PAL.trunk);
    const dark = v < 0.5 ? '#1f4d2c' : '#24553a', mid = v < 0.5 ? '#2c6b3a' : '#2f7445';
    for (const [y, w] of [[1, 3], [3, 7], [6, 11], [9, 13]]) {
      const x = 8 - Math.floor(w / 2);
      p.rect(x, y, w, 3, dark);
      p.rect(x + 1, y, w - 2, 2, mid);
      if (snowy) { p.rect(x + 1, y, w - 2, 1, '#ffffff'); p.px(x, y + 1, '#e4ebf3'); p.px(x + w - 1, y + 1, '#e4ebf3'); }
    }
    p.px(8, 0, snowy ? '#ffffff' : dark);
  }

  function bareTree(p, tx, ty) {
    grass(p, tx, ty);
    const v = hash(tx, ty, 5);
    p.disc(9, 14, 4, PAL.shadow);
    const bark = '#3a2a22', barkL = '#54402f';
    p.rect(7, 6, 2, 9, bark); p.px(7, 6, barkL);
    p.rect(4, 4, 1, 4, bark); p.rect(5, 7, 2, 1, bark); p.px(3, 3, bark);
    p.rect(11, 3, 1, 5, bark); p.rect(9, 8, 2, 1, bark); p.px(12, 2, bark);
    p.rect(8, 1, 1, 5, bark); p.px(9, 0, bark);
    if (v < 0.6) { p.px(4, 3, '#c8642a'); p.px(12, 3, '#e0a03a'); p.px(10, 1, '#a8401f'); }
  }

  function palm(p, tx, ty) {
    grass(p, tx, ty);
    const v = hash(tx, ty, 5);
    p.disc(10, 14, 4, PAL.shadow);
    const lean = v < 0.5 ? 1 : -1;
    for (let y = 5; y < 15; y++) p.rect(7 + Math.round((15 - y) / 6) * lean, y, 2, 1, y % 2 ? '#8a6a3c' : '#a8824a');
    const cx = 8 + lean * 2, cy = 4;
    const fr = '#2f8a3c', frL = '#45a64f';
    p.rect(cx - 6, cy, 6, 2, fr); p.rect(cx + 1, cy, 6, 2, fr);
    p.rect(cx - 5, cy - 2, 4, 2, frL); p.rect(cx + 2, cy - 2, 4, 2, frL);
    p.px(cx - 7, cy + 2, fr); p.px(cx + 7, cy + 2, fr); p.rect(cx - 1, cy - 3, 2, 3, frL);
    p.px(cx - 1, cy + 2, '#6b4a2b'); p.px(cx + 1, cy + 2, '#6b4a2b');
  }

  function ice(p, tx, ty, edges) {
    p.rect(0, 0, T, T, '#bcd8ea');
    for (let i = 0; i < 3; i++) {
      const x = Math.floor(hash(tx, ty, i) * 12), y = 1 + Math.floor(hash(tx, ty, i + 9) * 13);
      p.rect(x, y, 4, 1, '#d8eaf6');
    }
    // repedések, néhol lék
    const cx = Math.floor(hash(tx, ty, 21) * 10) + 3;
    p.px(cx, 4, '#93b6cf'); p.px(cx + 1, 5, '#93b6cf'); p.px(cx + 1, 6, '#93b6cf'); p.px(cx + 2, 7, '#93b6cf');
    if (hash(tx, ty, 33) < 0.18) { p.disc(8, 9, 2, '#2b4f73'); p.px(7, 8, '#4a7aa6'); }
    const snowEdge = side => {
      for (let i = 0; i < T; i++) {
        const d = 2 + Math.floor(hash(tx * 7 + i, ty, side) * 1.8);
        if (side === 1) p.rect(i, 0, 1, d, PAL.grass);
        if (side === 2) p.rect(i, T - d, 1, d, PAL.grass);
        if (side === 3) p.rect(0, i, d, 1, PAL.grass);
        if (side === 4) p.rect(T - d, i, d, 1, PAL.grass);
      }
    };
    if (edges.n) snowEdge(1);
    if (edges.s) snowEdge(2);
    if (edges.w) snowEdge(3);
    if (edges.e) snowEdge(4);
  }

  function sea(p, tx, ty, edges) {
    p.rect(0, 0, T, T, '#2a6c9c');
    for (let i = 0; i < 3; i++) {
      const x = Math.floor(hash(tx, ty, i) * 10), y = 2 + Math.floor(hash(tx, ty, i + 9) * 12);
      p.rect(x, y, 5, 1, '#3f86b8'); p.rect(x + 1, y - 1, 3, 1, '#5a9fcc');
    }
    const foam = side => {
      for (let i = 0; i < T; i++) {
        const d = 1 + Math.floor(hash(tx * 7 + i, ty, side) * 2.2);
        if (side === 1) { p.rect(i, 0, 1, d, '#e9f4fb'); p.px(i, d, '#9cc9e6'); }
        if (side === 3) p.rect(0, i, d, 1, '#e9f4fb');
        if (side === 4) p.rect(T - d, i, d, 1, '#e9f4fb');
      }
    };
    if (edges.n) foam(1);
    if (edges.w) foam(3);
    if (edges.e) foam(4);
  }

  function sand(p, tx, ty) {
    p.rect(0, 0, T, T, '#e2cd92');
    for (let i = 0; i < 12; i++) {
      const x = Math.floor(hash(tx, ty, i) * T), y = Math.floor(hash(tx, ty, i + 40) * T);
      p.px(x, y, i % 3 ? '#d1ba7c' : '#f0e0aa');
    }
    if (hash(tx, ty, 77) < 0.12) { p.px(7, 8, '#f6d6e0'); p.px(8, 8, '#e8b4c4'); p.px(7, 9, '#e8b4c4'); }
  }

  /** Összefüggő sziklafal: rétegzett kő; ahol fű a szomszéd, ott perem és árnyék. */
  function cliff(p, tx, ty, e) {
    const base = '#7b818a', dark = '#646a73', light = '#959ba4', deep = '#4f545c';
    p.rect(0, 0, T, T, base);
    // rétegek: hullámzó vízszintes repedések
    for (let y = 3; y < T; y += 5) {
      const off = Math.floor(hash(tx, ty + y, 3) * 4);
      for (let x = 0; x < T; x++) if (Math.sin((x + off + tx * 3) * 0.7) > -0.4) p.px(x, y + (x + off) % 2, dark);
    }
    for (let i = 0; i < 6; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 20) * T), i % 2 ? light : deep);
    if (hash(tx, ty, 41) < 0.35) { p.rect(3 + Math.floor(hash(tx, ty, 42) * 8), 6, 3, 1, '#5b7a4a'); }   // moha
    // peremek a fű felé
    if (e.n) { fringe(p, tx, ty, { n: true }, PAL.grass, PAL.grassDark); p.rect(0, 3, T, 1, light); }
    if (e.w) { p.rect(0, 0, 1, T, light); }
    if (e.e) { p.rect(T - 1, 0, 1, T, dark); }
    if (e.s) { p.rect(0, T - 4, T, 4, deep); p.rect(0, T - 4, T, 1, dark); }
    if (THEME.ground === 'snow' && e.n) p.rect(0, 2, T, 2, '#f2f6fb');
  }

  function rock(p, tx, ty) {
    grass(p, tx, ty);
    const v = hash(tx, ty, 5);
    p.disc(8, 12, 6, PAL.shadow);
    p.disc(8, 9, 7, '#6a6f78');
    p.disc(7, 8, 6, '#838994');
    p.disc(5, 5, 3, '#9ba1ab');
    p.px(10, 11, '#5a5f68'); p.px(11, 7, '#5a5f68'); p.rect(4, 11, 3, 1, '#5a5f68');
    if (THEME.ground === 'snow' || v < 0.3) { p.rect(4, 2, 6, 2, '#ffffff'); p.px(10, 3, '#e4ebf3'); }
  }

  function pumpkin(p, tx, ty) {
    grass(p, tx, ty);
    p.disc(8, 13, 5, PAL.shadow);
    p.disc(8, 10, 5, '#d8641e');
    p.disc(5, 10, 3, '#e87a2a'); p.disc(11, 10, 3, '#e87a2a');
    p.rect(7, 5, 2, 2, '#4a6a2a');
    p.px(6, 9, '#ffd25a'); p.px(10, 9, '#ffd25a'); p.px(5, 9, '#3a1a08'); p.px(11, 9, '#3a1a08');
    p.rect(6, 12, 5, 1, '#ffd25a'); p.px(7, 11, '#ffd25a'); p.px(9, 11, '#ffd25a');
  }

  /** Sírkő három változatban: lekerekített, kereszt, megdőlt. */
  function grave(p, tx, ty, v) {
    grass(p, tx, ty);
    const st = '#8d9199', stL = '#aeb2ba', stD = '#666a72';
    p.rect(3, 13, 10, 3, PAL.shadow);
    if (v === 1) {                                   // kereszt
      p.rect(7, 2, 3, 12, st); p.rect(4, 5, 9, 3, st);
      p.rect(7, 2, 1, 12, stL); p.rect(4, 5, 9, 1, stL); p.rect(9, 8, 1, 6, stD);
    } else if (v === 2) {                            // megdőlt, repedt kő
      for (let y = 3; y < 14; y++) p.rect(5 + Math.floor((14 - y) / 5), y, 6, 1, st);
      p.rect(6, 3, 4, 1, stL); p.px(8, 7, stD); p.px(9, 8, stD); p.px(8, 9, stD); p.px(9, 10, stD);
      p.rect(4, 12, 2, 2, '#5b7a4a');
    } else {                                         // lekerekített fejfa felirattal
      p.rect(4, 5, 8, 9, st); p.rect(5, 3, 6, 2, st); p.rect(6, 2, 4, 1, st);
      p.rect(4, 5, 1, 9, stL); p.rect(5, 3, 1, 2, stL); p.rect(11, 5, 1, 9, stD);
      p.rect(6, 6, 4, 1, stD); p.rect(6, 8, 4, 1, stD); p.rect(7, 10, 2, 1, stD);
    }
    p.rect(3, 13, 10, 1, '#3d3519');
  }

  /** Sírhalom: felhantolt föld, rajta pár szál fű. */
  function mound(p, tx, ty) {
    grass(p, tx, ty);
    p.rect(3, 1, 10, 13, '#4a3a26'); p.rect(4, 0, 8, 15, '#4a3a26');
    p.rect(4, 1, 8, 2, '#5c4a32'); p.rect(3, 12, 10, 2, '#3a2d1d');
    for (let i = 0; i < 5; i++) p.px(4 + Math.floor(hash(tx, ty, i) * 8), 3 + Math.floor(hash(tx, ty, i + 9) * 9), '#6b5a3c');
  }

  /** Fehér léckerítés (a templomudvarokhoz). */
  function picket(p, tx, ty, e) {
    grass(p, tx, ty);
    const wood = '#ece6d8', woodD = '#b8b0a0', snow = THEME.ground === 'snow';
    const horiz = e.w || e.e || (!e.n && !e.s);
    if (horiz) {
      const x0 = e.w ? 0 : 2, x1 = e.e ? T : T - 2;
      p.rect(x0, 8, x1 - x0, 1, woodD); p.rect(x0, 12, x1 - x0, 1, woodD);
      for (let x = 1; x < T; x += 4) { p.rect(x, 5, 2, 9, wood); p.px(x, 4, wood); p.rect(x + 1, 5, 1, 9, woodD); if (snow) p.rect(x, 4, 2, 1, '#ffffff'); }
    }
    if (e.n || e.s) {
      const y0 = e.n ? 0 : 3, y1 = e.s ? T : 14;
      p.rect(9, y0, 1, y1 - y0, 'rgba(0,0,0,0.22)');            // árnyék
      for (let y = y0; y < y1; y += 3) {                         // lécek egymás mögött
        p.rect(6, y, 3, 2, wood); p.px(6, y, '#ffffff'); p.rect(6, y + 2, 3, 1, woodD);
      }
      p.rect(5, y0, 1, y1 - y0, woodD); p.rect(9, y0, 1, y1 - y0, woodD);
      if (snow) p.rect(6, y0, 3, 1, '#ffffff');
    }
    p.rect(2, 14, 12, 1, 'rgba(0,0,0,0.25)');
  }

  /** Hóember répaorral, kalappal, sállal és gallykarokkal. */
  function snowman(p, tx, ty) {
    grass(p, tx, ty);
    p.disc(8, 14, 5, '#c3d0e0');
    p.disc(8, 12, 4, '#ffffff'); p.disc(7, 11, 2, '#f4f8fc');
    p.disc(8, 7, 3, '#ffffff');
    p.disc(8, 3, 2, '#ffffff');
    p.rect(5, 0, 6, 1, '#1d1a22'); p.rect(6, -1, 4, 2, '#1d1a22');
    p.px(7, 3, '#1d1a22'); p.px(9, 3, '#1d1a22'); p.rect(9, 4, 3, 1, '#e8862a');
    p.rect(5, 5, 6, 1, '#c0443a'); p.rect(9, 6, 1, 2, '#c0443a');
    p.px(8, 7, '#1d1a22'); p.px(8, 9, '#1d1a22');
    p.rect(2, 6, 3, 1, '#5e4127'); p.px(1, 5, '#5e4127'); p.rect(11, 6, 3, 1, '#5e4127'); p.px(14, 5, '#5e4127');
  }

  /* ----------------------------- a templom fala: kő, ólomüveg, díszkapu */

  function churchWall(p, e) {
    p.rect(0, 0, T, T, '#8f8a80');
    for (let y = 0; y < T - 3; y += 4) {
      const off = (y / 4) % 2 ? 3 : 0;
      p.rect(0, y + 3, T, 1, '#6f6a62');
      for (let x = off; x < T; x += 6) p.rect(x, y, 1, 3, '#6f6a62');
      p.rect(off + 1, y, 3, 1, '#a8a398');
    }
    p.rect(0, 0, T, 2, '#5e5950');
    p.rect(0, T - 3, T, 3, '#5f5a52');
    if (e.w) p.rect(0, 0, 2, T - 3, '#5e5950');
    if (e.e) p.rect(T - 2, 0, 2, T - 3, '#5e5950');
  }

  function stainedGlass(p, e) {
    churchWall(p, e);
    p.rect(4, 2, 8, 11, '#4a4636');
    p.rect(5, 4, 6, 8, '#2b2f5a');
    p.rect(6, 3, 4, 1, '#2b2f5a');
    const glass = ['#c0443a', '#3f78c4', '#f3d36b', '#3e9a5a', '#8a55c4'];
    for (let y = 4; y < 12; y++) for (let x = 5; x < 11; x++) if ((x + y) % 2) p.px(x, y, glass[(x * 3 + y) % glass.length]);
    p.rect(7, 3, 2, 9, '#2a2620'); p.rect(5, 7, 6, 1, '#2a2620');
  }

  function grandDoor(p, e) {
    churchWall(p, e);
    p.rect(2, 2, 12, 14, '#5e5950');
    p.rect(3, 4, 10, 12, '#6b3e1f'); p.rect(4, 3, 8, 1, '#6b3e1f'); p.rect(5, 2, 6, 1, '#6b3e1f');
    p.rect(7, 3, 2, 13, '#3d2412');
    for (const y of [6, 11]) { p.rect(3, y, 10, 1, '#3a3a40'); }
    p.px(6, 9, '#d9b24a'); p.px(9, 9, '#d9b24a');
  }

  /** Hirdetőtábla a főtéren: két oszlop, kis tető, kitűzött papírok. */
  function noticeBoard(p) {
    p.rect(2, 4, 2, 12, '#5e4127'); p.rect(12, 4, 2, 12, '#5e4127');
    p.rect(1, 3, 14, 9, '#7a5434'); p.rect(2, 4, 12, 7, '#a07a50');
    p.rect(0, 1, 16, 2, '#5a3c22'); p.rect(1, 0, 14, 1, '#7a5434');
    p.rect(3, 5, 4, 5, '#efe6cf'); p.rect(8, 5, 5, 3, '#f2ead6'); p.rect(9, 8, 4, 3, '#e8dcc0');
    p.px(5, 5, '#c0443a'); p.px(10, 5, '#3f78c4'); p.px(11, 8, '#c0443a');
    p.rect(4, 7, 2, 1, '#8a8070'); p.rect(4, 9, 2, 1, '#8a8070'); p.rect(9, 6, 3, 1, '#8a8070');
    p.rect(1, 15, 14, 1, 'rgba(0,0,0,0.25)');
  }

  /** Kovácsoltvas kerítés: rudak lándzsahegyben; a szomszédok felé összeér. */
  function fence(p, tx, ty, e) {
    if (THEME.ground !== 'autumn') return picket(p, tx, ty, e);
    grass(p, tx, ty);
    const iron = '#22202a', ironL = '#4a4656';
    const horiz = e.w || e.e || (!e.n && !e.s);
    if (horiz) {
      p.rect(e.w ? 0 : 2, 6, (e.e ? T : T - 2) - (e.w ? 0 : 2), 1, iron);
      p.rect(e.w ? 0 : 2, 12, (e.e ? T : T - 2) - (e.w ? 0 : 2), 1, iron);
      for (let x = 1; x < T; x += 3) { p.rect(x, 3, 1, 11, iron); p.px(x, 2, ironL); }
    }
    if (e.n || e.s) {
      p.rect(7, e.n ? 0 : 3, 2, (e.s ? T : 14) - (e.n ? 0 : 3), iron);
      p.px(7, e.n ? 0 : 2, ironL);
      for (let y = 2; y < T; y += 4) p.rect(5, y, 6, 1, iron);
    }
    p.rect(2, 14, 12, 1, 'rgba(0,0,0,0.3)');
  }

  /** Móló: függőleges deszkázat, homokon vagy vízen. */
  function pier(p, onSand) {
    if (onSand) sand(p, 0, 0); else p.rect(0, 0, T, T, '#2a6c9c');
    p.rect(2, 0, 12, T, '#8a5f35');
    for (let y = 0; y < T; y += 4) { p.rect(2, y + 3, 12, 1, '#6b4a2b'); p.px(4, y + 1, '#a8774a'); p.px(11, y + 2, '#a8774a'); }
    p.rect(1, 0, 1, T, '#3b2a1c'); p.rect(14, 0, 1, T, '#3b2a1c');
    if (!onSand) { p.rect(1, 6, 2, 3, '#5e4127'); p.rect(13, 12, 2, 3, '#5e4127'); }
  }

  /** Fahíd a lagúna fölött. */
  function bridge(p, tx, ty) {
    p.rect(0, 0, T, T, '#2a6c9c');
    p.rect(0, 1, T, 14, '#8a5f35');
    for (let x = 0; x < T; x += 4) { p.rect(x, 1, 1, 14, '#6b4a2b'); p.px(x + 2, 3, '#a8774a'); p.px(x + 1, 11, '#a8774a'); }
    p.rect(0, 1, T, 1, '#5e4127'); p.rect(0, 14, T, 1, '#5e4127');
    p.rect(0, 0, T, 1, '#3b2a1c'); p.rect(0, 15, T, 1, '#3b2a1c');
  }

  /** A hajó oldala: vastag, sötét palánk, fölül korlát; kívül a tenger habja. */
  function hull(p, e) {
    p.rect(0, 0, T, T, '#4a2f1a');
    for (let y = 1; y < T; y += 3) p.rect(0, y, T, 1, '#3a2414');
    for (let x = 2; x < T; x += 5) p.px(x, (x * 3) % 13 + 1, '#6b4a2b');
    // a korlát a fedélzet felőli oldalon
    const rail = '#8a5f35', railL = '#a8774a';
    if (!e.n) { p.rect(0, 0, T, 3, rail); p.rect(0, 0, T, 1, railL); }
    if (!e.s) { p.rect(0, T - 3, T, 3, rail); p.rect(0, T - 3, T, 1, railL); }
    if (!e.w) { p.rect(0, 0, 3, T, rail); p.rect(0, 0, 1, T, railL); }
    if (!e.e) { p.rect(T - 3, 0, 3, T, rail); p.rect(T - 3, 0, 1, T, railL); }
    // a tenger felőli oldalon hullámtörés
    if (e.n) for (let i = 0; i < T; i += 2) p.px(i, 0, '#cfe6f4');
    if (e.s) for (let i = 1; i < T; i += 2) p.px(i, T - 1, '#cfe6f4');
    if (e.w) for (let i = 0; i < T; i += 2) p.px(0, i, '#cfe6f4');
    if (e.e) for (let i = 1; i < T; i += 2) p.px(T - 1, i, '#cfe6f4');
  }

  /** Ágyú a korlátnál: fa lövegtalp, fekete cső a tenger felé. */
  function cannon(p, tx, ty, up) {
    deckPlanks(p, tx, ty);
    p.rect(3, 4, 10, 9, 'rgba(0,0,0,0.3)');
    p.rect(3, 3, 10, 8, '#6b4a2b'); p.rect(3, 3, 10, 1, '#8a5f35');
    p.disc(4, 11, 2, '#3b2a1c'); p.disc(12, 11, 2, '#3b2a1c'); p.disc(4, 4, 2, '#3b2a1c'); p.disc(12, 4, 2, '#3b2a1c');
    if (up) { p.rect(6, 0, 4, 10, '#2b2a2e'); p.rect(5, 0, 6, 2, '#1c1b20'); p.rect(7, 1, 2, 7, '#4a4a52'); p.disc(8, 10, 3, '#2b2a2e'); }
    else { p.rect(6, 6, 4, 10, '#2b2a2e'); p.rect(5, 14, 6, 2, '#1c1b20'); p.rect(7, 8, 2, 7, '#4a4a52'); p.disc(8, 6, 3, '#2b2a2e'); }
    if (hash(tx, ty, 3) < 0.5) { p.disc(14, 14, 1, '#1c1b20'); p.disc(12, 15, 1, '#1c1b20'); }   // ágyúgolyók
  }

  /** Várfal felülről: nagy kőtömbök, a szélein lőrések (pártázat), alul árnyék. */
  function castleWall(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#7f7e78');
    for (let row = 0; row < 4; row++) {
      const off = (row + ty) % 2 ? 4 : 0;
      for (let x = -off; x < T; x += 8) {
        const sh = hash(tx * 3 + x, ty * 4 + row, 2);
        p.rect(Math.max(0, x), row * 4, Math.min(7, x + 7) - Math.max(0, x), 3, sh < 0.33 ? '#8b8a84' : sh < 0.66 ? '#96958e' : '#7a7973');
        if (x >= 0) p.px(x, row * 4, '#a3a29b');
      }
      p.rect(0, row * 4 + 3, T, 1, '#5f5e59');
    }
    // pártázat: ahol a fal szabad oldala van (kint vagy bent), ott fogak
    const merlon = (x, y, w, h) => { p.rect(x, y, w, h, '#a3a29b'); p.rect(x, y + h - 1, w, 1, '#66655f'); };
    if (e.n) for (let x = 0; x < T; x += 6) merlon(x, 0, 4, 3);
    if (e.s) { for (let x = 1; x < T; x += 6) merlon(x, T - 4, 4, 3); }
    if (e.w) for (let y = 0; y < T; y += 6) merlon(0, y, 3, 4);
    if (e.e) for (let y = 1; y < T; y += 6) merlon(T - 3, y, 3, 4);
  }

  /** Bástyatorony felülről: kerek, pártázott, kúpos palatető, rajta zászló. */
  function tower(p, tx, ty) {
    castleWall(p, tx, ty, { n: false, s: false, w: false, e: false });
    p.disc(9, 9, 8, 'rgba(0,0,0,0.35)');
    p.disc(8, 8, 8, '#a3a29b'); p.disc(8, 8, 7, '#7f7e78');
    for (let a = 0; a < 8; a++) { const x = 8 + Math.round(Math.cos(a * Math.PI / 4) * 6), y = 8 + Math.round(Math.sin(a * Math.PI / 4) * 6); p.rect(x - 1, y - 1, 2, 2, '#b8b7b0'); }
    p.disc(8, 8, 5, '#3f4a60'); p.disc(7, 7, 3, '#566480'); p.px(6, 6, '#7a88a6');
    p.rect(8, 1, 1, 7, '#3b2a1c'); p.rect(9, 1, 4, 3, '#c0443a'); p.rect(9, 1, 4, 1, '#e0605a');
  }

  /** Istálló teteje: vörös deszkatető, gerinccel, a szélén sötét eresz. */
  function barnRoof(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#8e3326');
    for (let x = 1; x < T; x += 3) p.rect(x, 0, 1, T, '#742a1f');
    for (let i = 0; i < 4; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 5) * T), '#a8463a');
    if (e.n) { p.rect(0, 0, T, 2, '#c9b48a'); p.rect(0, 2, T, 1, '#5e2018'); }   // gerinc
    if (e.s) p.rect(0, T - 2, T, 2, '#4a1a12');
    if (e.w) p.rect(0, 0, 1, T, '#4a1a12');
    if (e.e) p.rect(T - 1, 0, 1, T, '#4a1a12');
  }

  /** Istálló fala: függőleges vörös deszkák; középen kétszárnyú, fehér keresztmerevítős kapu. */
  function barnWall(p, tx, ty, door, e) {
    p.rect(0, 0, T, T, '#a33a2b');
    for (let x = 0; x < T; x += 4) p.rect(x, 0, 1, T, '#7e2b20');
    p.rect(0, 0, T, 1, '#4a1a12');
    if (door) {
      p.rect(0, 2, T, 14, '#6b2a1f');
      p.rect(0, 2, T, 1, '#f2efe6'); p.rect(0, 15, T, 1, '#f2efe6');
      p.rect(e.w ? 0 : 0, 2, 1, 14, '#f2efe6'); p.rect(T - 1, 2, 1, 14, '#f2efe6');
      for (let i = 0; i < 13; i++) { p.px(Math.round(i * 15 / 13), 2 + i, '#f2efe6'); p.px(Math.round(15 - i * 15 / 13), 2 + i, '#f2efe6'); }
    } else {
      p.rect(5, 5, 6, 5, '#3a2414'); p.rect(5, 5, 6, 1, '#f2efe6'); p.rect(7, 5, 1, 5, '#f2efe6');   // kis ablak, kilóg a széna
      p.rect(6, 9, 4, 1, '#d8c060');
    }
    p.rect(0, T - 1, T, 1, 'rgba(0,0,0,0.35)');
  }

  /** Veteményes: barázdák, sorokban káposzta, répa — Halloweenkor tök, télen hó alatt. */
  function garden(p, tx, ty) {
    const snow = THEME.ground === 'snow', autumn = THEME.ground === 'autumn';
    p.rect(0, 0, T, T, snow ? '#d9e2ec' : '#6b4a2b');
    for (let y = 0; y < T; y += 4) p.rect(0, y + 2, T, 2, snow ? '#c3cfdc' : '#55391f');
    for (let y = 0; y < T; y += 4) {
      for (let x = 1 + (y / 4 % 2) * 2; x < T; x += 4) {
        if (snow) { p.px(x, y, '#7a8a7a'); p.px(x + 1, y + 1, '#ffffff'); continue; }
        const kind = (tx + y / 4) % 3;
        if (autumn) { p.rect(x, y, 3, 2, '#d8641e'); p.px(x + 1, y - 1 < 0 ? 0 : y - 1, '#4a6a2a'); }
        else if (kind === 0) { p.rect(x, y, 3, 2, '#5aa04a'); p.px(x + 1, y, '#8fd07a'); }          // káposzta
        else if (kind === 1) { p.px(x + 1, y, '#3e9a3e'); p.px(x, y, '#3e9a3e'); p.px(x + 1, y + 1, '#e8862a'); }   // répa
        else { p.rect(x, y, 2, 2, '#4f8a3a'); p.px(x + 1, y + 1, '#c0443a'); }                   // paradicsom
      }
    }
  }

  /** A kifutó földje: letaposott sár, szalmaszálak. */
  function paddock(p, tx, ty) {
    const snow = THEME.ground === 'snow';
    p.rect(0, 0, T, T, snow ? '#cdd6e0' : '#8a6a44');
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(hash(tx, ty, i) * T), y = Math.floor(hash(tx, ty, i + 30) * T);
      p.rect(x, y, i % 3 ? 2 : 1, 1, i % 2 ? '#d8c060' : (snow ? '#b8c4d2' : '#6e5434'));
    }
  }

  /** Pékbódé: csíkos ponyva, pult, kenyerek. */
  function bakery(p, tx, ty) {
    cobble(p, tx, ty);
    p.rect(1, 14, 14, 2, 'rgba(0,0,0,0.3)');
    p.rect(2, 4, 1, 11, '#5e4127'); p.rect(13, 4, 1, 11, '#5e4127');
    for (let x = 0; x < T; x += 2) p.rect(x, 1, 2, 4, (x / 2) % 2 ? '#f2efe6' : '#c0443a');
    for (let x = 0; x < T; x += 2) p.px(x, 5, (x / 2) % 2 ? '#d8d2c4' : '#9a2f28');
    p.rect(1, 9, 14, 5, '#8a5f35'); p.rect(1, 9, 14, 1, '#a8774a'); p.rect(1, 13, 14, 1, '#5e4127');
    for (const x of [3, 7, 11]) { p.rect(x, 7, 3, 2, '#d8a050'); p.px(x + 1, 7, '#f0c878'); p.px(x, 8, '#b07a34'); }
  }

  function xmasBase(p, tx, ty) {
    cobble(p, tx, ty);
    p.rect(1, 11, 5, 4, '#c0443a'); p.rect(3, 11, 1, 4, '#f3d36b');
    p.rect(10, 12, 5, 3, '#3f78c4'); p.rect(12, 12, 1, 3, '#f2efe6');
    p.rect(6, 13, 4, 2, '#3e9a5a'); p.rect(7, 13, 1, 2, '#f3d36b');
  }

  /**
   * Összefüggő erdő (lombkorona): ahol a fák sűrűn állnak, egybefolyó lomb, a szélén
   * csipkézett perem és árnyék. e: melyik oldalon nincs fa.
   */
  const CANOPY = {
    oak: { d: '#1f4a24', m: '#2c6b32', l: '#3f883f', h: '#5aa052' },
    pine: { d: '#143a22', m: '#1d5230', l: '#2a6a3a', h: '#3b7f47' },
    snowpine: { d: '#143a22', m: '#1d5230', l: '#2a6a3a', h: '#eef3f9' },
    palm: { d: '#1d6a2a', m: '#2c8a38', l: '#43a64c', h: '#6cc46a' },
    bare: { d: '#241a16', m: '#33251e', l: '#4a3628', h: '#c8642a' }
  };
  function canopy(p, tx, ty, e) {
    const style = THEME.trees || 'oak';
    const c = CANOPY[style] || CANOPY.oak;
    const open = e.n || e.s || e.w || e.e;
    if (open) grass(p, tx, ty);
    if (style === 'bare') {
      // kusza, csupasz ágrengeteg
      if (!open) p.rect(0, 0, T, T, PAL.grassDark);
      for (let i = 0; i < 9; i++) {
        let x = Math.floor(hash(tx, ty, i) * T), y = Math.floor(hash(tx, ty, i + 30) * T);
        for (let k = 0; k < 7; k++) {
          if ((e.n && y < 2) || (e.w && x < 2) || (e.e && x > 13)) break;
          p.px(x, y, k < 3 ? c.l : c.m);
          x += hash(tx, i, k) < 0.5 ? 1 : -1; y += hash(ty, i, k) < 0.6 ? -1 : 1;
        }
      }
      for (let i = 0; i < 3; i++) p.px(Math.floor(hash(tx, ty, 60 + i) * T), Math.floor(hash(tx, ty, 70 + i) * T), c.h);
      if (e.s) { p.rect(4, 10, 2, 6, c.l); p.rect(10, 11, 2, 5, c.l); }
      return;
    }
    if (!open) p.rect(0, 0, T, T, c.m);
    // lombcsomók; nyitott oldalon beljebb húzódnak, így csipkézett a perem
    const n = open ? 9 : 7;
    for (let i = 0; i < n; i++) {
      const r = 3 + Math.floor(hash(tx, ty, i + 5) * 3);
      let cx = Math.floor(hash(tx, ty, i) * T), cy = Math.floor(hash(tx, ty, i + 40) * T);
      if (e.w && cx - r < 1) cx = r + 1;
      if (e.e && cx + r > 14) cx = 14 - r;
      if (e.n && cy - r < 1) cy = r + 1;
      if (e.s && cy + r > 11) cy = 11 - r;
      p.disc(cx, cy + 1, r, c.d);
      p.disc(cx, cy, r, c.m);
      p.disc(cx - 1, cy - 1, Math.max(1, r - 2), c.l);
      p.px(cx - 1, cy - 2, c.h);
    }
    if (style === 'pine' || style === 'snowpine') {
      for (let i = 0; i < 4; i++) {
        const x = 2 + Math.floor(hash(tx, ty, 80 + i) * 12), y = 2 + Math.floor(hash(tx, ty, 90 + i) * 10);
        p.px(x, y - 1, c.l); p.rect(x - 1, y, 3, 1, c.l);
        if (style === 'snowpine') { p.px(x, y - 1, '#ffffff'); p.px(x + 1, y, '#eef3f9'); }
      }
    }
    if (style === 'palm') {
      for (let i = 0; i < 3; i++) {
        const x = 2 + Math.floor(hash(tx, ty, 80 + i) * 11), y = 2 + Math.floor(hash(tx, ty, 90 + i) * 9);
        p.rect(x, y, 4, 1, c.h); p.px(x + 4, y + 1, c.l);
      }
    }
    // a déli peremen törzsek és árnyék
    if (e.s) {
      p.rect(0, 12, T, 4, PAL.shadow);
      p.rect(3, 11, 2, 4, PAL.trunk); p.rect(10, 12, 2, 3, PAL.trunk);
    }
  }

  /** Árboc felülről: vastag, gyűrűs rúd, körülötte a kötélzet és a vitorlarúd árnyéka. */
  function mast(p, tx, ty) {
    deckPlanks(p, tx, ty);
    p.rect(0, 7, T, 2, 'rgba(0,0,0,0.25)');                          // a vitorlarúd árnyéka
    for (const [x, y] of [[0, 0], [15, 0], [0, 15], [15, 15]]) {      // kötelek a sarkok felé
      for (let i = 0; i <= 6; i++) p.px(Math.round(x + (8 - x) * i / 7), Math.round(y + (8 - y) * i / 7), '#c9b48a');
    }
    p.disc(9, 10, 5, 'rgba(0,0,0,0.35)');
    p.disc(8, 8, 5, '#3b2a1c'); p.disc(8, 8, 4, '#6b4a2b'); p.disc(8, 8, 3, '#8a5f35'); p.disc(7, 7, 1, '#a8774a');
    p.rect(3, 8, 10, 1, '#2b2a2e');                                    // vasabroncs
  }

  /** Hordó felülről: kerek fedél, két vasabroncs. */
  function barrel(p, tx, ty) {
    deckPlanks(p, tx, ty);
    p.disc(9, 10, 6, 'rgba(0,0,0,0.3)');
    p.disc(8, 8, 6, '#3a3a40'); p.disc(8, 8, 5, '#7a4f2a'); p.disc(8, 8, 3, '#8a5f35');
    p.rect(5, 6, 6, 1, '#5e3c1f'); p.rect(4, 9, 8, 1, '#5e3c1f');
    p.disc(8, 8, 1, '#3b2a1c');
    if (hash(tx, ty, 4) < 0.4) { p.rect(1, 12, 5, 4, '#8a6a40'); p.rect(1, 12, 5, 1, '#a8885a'); p.rect(3, 12, 1, 4, '#6b4a2b'); }   // láda mellette
  }

  function tree(p, tx, ty) {
    if (THEME.trees === 'mast') return mast(p, tx, ty);
    if (THEME.trees === 'pine') return pine(p, tx, ty, false);
    if (THEME.trees === 'snowpine') return pine(p, tx, ty, true);
    if (THEME.trees === 'bare') return bareTree(p, tx, ty);
    if (THEME.trees === 'palm') return palm(p, tx, ty);
    grass(p, tx, ty);
    const v = hash(tx, ty, 5);
    p.disc(9, 13, 5, PAL.shadow);
    p.rect(7, 10, 3, 5, PAL.trunk);
    p.px(7, 14, '#4a321e');
    const leaf = v < 0.5 ? PAL.leaf : '#2c6239';
    p.disc(8, 7, 7, PAL.leafDark);
    p.disc(8, 6, 6, leaf);
    p.disc(6, 4, 3, v < 0.5 ? PAL.leafLight : '#3b7a47');
    p.px(5, 3, '#5aa052'); p.px(10, 5, PAL.leafLight); p.px(11, 8, PAL.leafDark);
  }

  function bush(p, tx, ty) {
    if (THEME.ground === 'deck') return barrel(p, tx, ty);
    grass(p, tx, ty);
    p.disc(8, 12, 5, PAL.shadow);
    p.disc(8, 10, 5, PAL.leafDark);
    p.disc(8, 9, 4, '#3a7a3a');
    p.disc(6, 8, 2, '#4f9447');
    if (hash(tx, ty, 8) < 0.5) { p.px(10, 10, '#c8423f'); p.px(6, 11, '#c8423f'); p.px(9, 7, '#c8423f'); }
    if (THEME.ground === 'snow') { p.rect(5, 5, 6, 2, '#ffffff'); p.rect(4, 6, 2, 1, '#e4ebf3'); p.rect(10, 6, 2, 1, '#e4ebf3'); }
    if (THEME.ground === 'autumn') { p.disc(8, 9, 4, '#8a5a24'); p.disc(6, 8, 2, '#b5762e'); p.px(10, 10, '#c8423f'); }
  }

  function well(p, tx, ty) {
    cobble(p, tx, ty);
    p.disc(8, 10, 6, '#55544f');
    p.disc(8, 9, 6, '#8c8b85');
    p.disc(8, 9, 4, '#5f5e59');
    p.disc(8, 9, 3, '#1f3b57');
    p.px(7, 8, '#3d6a94');
    p.rect(2, 1, 1, 9, PAL.timber); p.rect(13, 1, 1, 9, PAL.timber);
    p.rect(1, 1, 14, 2, '#6b2a20'); p.rect(1, 0, 14, 1, '#aa4f3e');
    p.rect(8, 3, 1, 4, '#c9b48a');
  }

  function lamp(p, tx, ty) {
    cobble(p, tx, ty);
    p.disc(8, 14, 2, '#55544f');
    p.rect(7, 5, 2, 10, '#2b2a2e');
    p.rect(5, 1, 6, 5, '#2b2a2e');
    p.rect(6, 2, 4, 3, '#f2d27a');
    p.px(6, 2, '#fff1c2');
  }

  function roof(p, tx, ty, kind, edges) {
    const c = ROOFS[kind];
    p.rect(0, 0, T, T, c.base);
    for (let y = 0; y < T; y += 4) {
      p.rect(0, y + 3, T, 1, c.dark);
      p.rect(0, y, T, 1, c.light);
      const off = (y / 4 + tx) % 2 ? 2 : 0;
      for (let x = off; x < T; x += 4) p.rect(x, y + 1, 1, 2, c.dark);
    }
    if (edges.n) { p.rect(0, 0, T, 2, c.light); p.rect(0, 2, T, 1, c.dark); }
    if (edges.s) { p.rect(0, T - 3, T, 3, c.eave); }
    if (THEME.roofSnow) {
      p.rect(0, 0, T, edges.s ? 9 : T, '#eef3f9');
      for (let x = 0; x < T; x += 4) p.rect(x, edges.s ? 9 : T - 1, 2, 1 + (x % 8 ? 1 : 0), '#d8e2ee');
      if (edges.n) p.rect(0, 0, T, 1, '#ffffff');
    }
    if (edges.w) p.rect(0, 0, 1, T, c.eave);
    if (edges.e) p.rect(T - 1, 0, 1, T, c.eave);
  }

  /* ------------------------------------------- változatos házak (stílusok) */

  const ROOF_STYLES = [
    { base: '#8e3b2e', dark: '#6b2a20', light: '#aa4f3e', eave: '#3d1912' },   // piros cserép
    { base: '#7a5434', dark: '#5a3c22', light: '#946a44', eave: '#3a2614' },   // fazsindely
    { base: '#4d5668', dark: '#394150', light: '#65708a', eave: '#22272f' },   // pala
    null,                                                                       // nád (külön rajz)
    { base: '#3f7a4a', dark: '#2e5c37', light: '#529460', eave: '#1d3a24' },   // zöld cserép
    { base: '#b5642e', dark: '#8e4a20', light: '#cc7a42', eave: '#4a2410' }    // terrakotta
  ];
  const PASTELS = ['#c9dbe8', '#efd9a6', '#e8c8c8'];
  const DOORS = ['#7a4f2a', '#8e3b2e', '#3e6a3a', '#3a5a8a', '#4a3a5a', '#5a2a5e'];
  const SHUTTERS = ['#3e6a3a', '#3a5a8a', '#8e3b2e', '#6b4a2b', '#c9a24f', '#3a2a40'];

  function thatch(p, tx, edges, mossy) {
    p.rect(0, 0, T, T, '#c9a85a');
    for (let x = 0; x < T; x++) {
      const len = 3 + ((x * 7 + tx * 3) % 4);
      for (let y = (x * 5) % 4; y < T; y += len) p.rect(x, y, 1, 2, x % 2 ? '#a8873e' : '#dcbe72');
    }
    if (mossy) for (let i = 0; i < 6; i++) p.rect((i * 5 + tx * 3) % 14, (i * 7) % 13, 3, 2, '#5b7a3a');
    if (edges.n) { p.rect(0, 0, T, 2, '#e8cf88'); }
    if (edges.s) { p.rect(0, T - 3, T, 3, '#8a6a2e'); for (let x = 0; x < T; x += 2) p.px(x, T - 1, '#6b5020'); }
    if (edges.w) p.rect(0, 0, 1, T, '#8a6a2e');
    if (edges.e) p.rect(T - 1, 0, 1, T, '#8a6a2e');
  }

  function styledRoof(p, tx, st, edges) {
    if (st.roof === 3) thatch(p, tx, edges, st.wall === 6);
    else {
      ROOFS.__tmp = ROOF_STYLES[st.roof];
      roof(p, tx, 0, '__tmp', edges);
      return;
    }
    if (THEME.roofSnow) {
      p.rect(0, 0, T, edges.s ? 9 : T, '#eef3f9');
      if (edges.n) p.rect(0, 0, T, 1, '#ffffff');
    }
  }

  function styledWall(p, st, edges) {
    const w = st.wall;
    if (w === 3 || w === 6) {                              // deszka (a kunyhón sötét)
      const b = w === 6 ? '#4a3a2e' : '#8a6040', d = w === 6 ? '#33271e' : '#6b4a2b';
      p.rect(0, 0, T, T, b);
      for (let y = 2; y < T - 3; y += 3) p.rect(0, y, T, 1, d);
      p.rect(0, 0, T, 2, d);
    } else if (w === 4) {                                  // kő
      p.rect(0, 0, T, T, '#8f8a80');
      for (let y = 0; y < T - 3; y += 4) {
        const off = (y / 4) % 2 ? 3 : 0;
        p.rect(0, y + 3, T, 1, '#6f6a62');
        for (let x = off; x < T; x += 6) p.rect(x, y, 1, 3, '#6f6a62');
      }
    } else {                                               // vakolat: krém, meszelt, favázas, pasztell
      const base = w === 1 ? '#ece8dc' : w === 5 ? PASTELS[st.pastel] : PAL.plaster;
      p.rect(0, 0, T, T, base);
      p.rect(0, 0, T, 2, PAL.timber);
      if (w === 2) {                                       // favázas: ferde gerendák
        p.rect(0, 0, 2, T - 3, PAL.timber); p.rect(T - 2, 0, 2, T - 3, PAL.timber);
        for (let i = 0; i < 11; i++) { p.px(2 + i, 2 + i, PAL.timber); p.px(3 + i, 2 + i, PAL.timber); }
      } else for (let x = 1; x < T; x += 5) p.px(x, 6 + (x % 3), 'rgba(0,0,0,0.08)');
    }
    p.rect(0, T - 3, T, 3, PAL.found);
    p.rect(0, T - 3, T, 1, '#655d52');
    if (edges.w) p.rect(0, 0, 2, T - 3, PAL.timber);
    if (edges.e) p.rect(T - 2, 0, 2, T - 3, PAL.timber);
  }

  function styledWindow(p, st, edges) {
    styledWall(p, st, edges);
    p.rect(4, 4, 8, 7, PAL.timber);
    p.rect(5, 5, 6, 5, PAL.glass);
    p.rect(7, 5, 2, 5, PAL.timber);
    p.rect(5, 7, 6, 1, PAL.timber);
    p.px(5, 5, '#55658a');
    // zsalugáterek
    const sh = SHUTTERS[st.shut];
    p.rect(2, 4, 2, 7, sh); p.rect(12, 4, 2, 7, sh);
    p.px(2, 6, 'rgba(0,0,0,0.25)'); p.px(13, 8, 'rgba(0,0,0,0.25)');
    p.rect(3, 11, 10, 1, '#4a321e');
  }

  function styledDoor(p, st, edges) {
    styledWall(p, st, edges);
    const dc = DOORS[st.door];
    p.rect(4, 3, 8, 13, PAL.timber);
    p.rect(5, 4, 6, 12, dc);
    p.rect(5, 4, 6, 1, 'rgba(255,255,255,0.18)');
    p.rect(7, 5, 1, 11, 'rgba(0,0,0,0.25)');
    p.rect(9, 5, 1, 11, 'rgba(0,0,0,0.25)');
    p.px(10, 10, PAL.brass);
    if (st.wall === 6) { p.px(7, 7, '#9ee59a'); p.px(8, 7, '#9ee59a'); }    // a boszorkány ajtaján zöldes jel
  }

  function wall(p, edges) {
    p.rect(0, 0, T, T, PAL.plaster);
    p.rect(0, 0, T, 2, PAL.timber);
    p.rect(0, T - 3, T, 3, PAL.found);
    p.rect(0, T - 3, T, 1, '#655d52');
    for (let x = 1; x < T; x += 5) p.px(x, 6 + (x % 3), PAL.plasterDark);
    if (edges.w) p.rect(0, 0, 2, T - 3, PAL.timber);
    if (edges.e) p.rect(T - 2, 0, 2, T - 3, PAL.timber);
  }

  function windowTile(p, edges) {
    wall(p, edges);
    p.rect(4, 4, 8, 7, PAL.timber);
    p.rect(5, 5, 6, 5, PAL.glass);
    p.rect(7, 5, 2, 5, PAL.timber);
    p.rect(5, 7, 6, 1, PAL.timber);
    p.px(5, 5, '#55658a');
    p.rect(3, 11, 10, 1, '#4a321e');
  }

  function door(p, edges) {
    wall(p, edges);
    p.rect(4, 3, 8, 13, PAL.timber);
    p.rect(5, 4, 6, 12, PAL.wood);
    p.rect(5, 4, 6, 1, '#8d5f35');
    p.rect(7, 5, 1, 11, PAL.woodDark);
    p.rect(9, 5, 1, 11, PAL.woodDark);
    p.px(10, 10, PAL.brass);
  }

  /* ------------------------------------------------------- belső terek */

  const IN = {
    plank: '#7a5634', plankDark: '#5e4127', plankLight: '#8c6640',
    paper: '#b9a27e', paperStripe: '#ab946f', beam: '#3b2a1c', wainscot: '#5a3d24',
    blanket: '#3f6fb0', blanketDark: '#2f5690', linen: '#ece0c4'
  };

  function floor(p, v) {
    p.rect(0, 0, T, T, IN.plank);
    for (let y = 0; y < T; y += 4) {
      p.rect(0, y + 3, T, 1, IN.plankDark);
      const seam = ((y / 4) * 5 + v * 3) % T;
      p.rect(seam, y, 1, 3, IN.plankDark);
      p.px((seam + 7) % T, y + 1, IN.plankLight);
    }
  }

  function backWall(p) {
    p.rect(0, 0, T, T, IN.paper);
    for (let x = 1; x < T; x += 4) p.rect(x, 2, 1, 9, IN.paperStripe);
    p.rect(0, 0, T, 2, IN.beam);
    p.rect(0, 11, T, 5, IN.wainscot);
    p.rect(0, 11, T, 1, '#6e4c2e');
    p.rect(0, 15, T, 1, '#2a1d13');
  }

  function sideWall(p) {
    p.rect(0, 0, T, T, IN.beam);
    p.rect(0, 0, T, 1, '#4d3825');
    for (let y = 3; y < T; y += 5) p.rect(2, y, 12, 1, '#33241a');
  }

  function innerWindow(p) {
    backWall(p);
    p.rect(3, 2, 10, 8, IN.wainscot);
    p.rect(4, 3, 8, 6, '#2c3a62');
    p.px(10, 4, '#e8e4c8'); p.px(5, 7, '#8fa6d8'); p.px(8, 5, '#8fa6d8');
    p.rect(7, 3, 2, 6, IN.wainscot);
    p.rect(2, 10, 12, 1, '#4a321e');
  }

  function fireplace(p) {
    backWall(p);
    p.rect(1, 3, 14, 13, '#6d6d68');
    p.rect(1, 3, 14, 1, '#8a8a85');
    for (let y = 5; y < 15; y += 3) p.rect(1, y, 14, 1, '#5a5a55');
    p.rect(4, 7, 8, 9, '#1a1310');
    p.rect(4, 7, 8, 1, '#0e0a08');
    // hamu és két keresztbe tett hasáb (a láng fölötte animált sprite)
    p.rect(4, 15, 8, 1, '#3b2a1c');
    p.rect(5, 14, 6, 1, '#5e4127'); p.rect(4, 13, 3, 1, '#6b4a2b'); p.rect(9, 13, 3, 1, '#6b4a2b');
    p.px(6, 14, '#8a5f35'); p.px(9, 14, '#8a5f35');
  }

  /** A kandalló lángja: 6 kockás animáció (8×9 képpont kockánként), alul parázzsal. */
  function flameSheet() {
    const FW = 8, FH = 9, N = 6;
    const c = document.createElement('canvas');
    c.width = FW * N; c.height = FH * 2;   // 2. sor: kialvóban lévő parázs
    const ctx = c.getContext('2d');
    const put = (x, y, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); };
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let f = 0; f < N; f++) {
      const ox = f * FW;
      for (let x = 0; x < FW; x++) {
        const mid = 1 - Math.abs(x - 3.5) / 4.2;                       // középen magasabb
        const wave = 0.72 + 0.28 * Math.sin(f * 1.05 + x * 1.3) + (rnd() - 0.5) * 0.25;
        const h = Math.max(1, Math.round(FH * mid * wave));
        for (let k = 0; k < h; k++) {
          const y = FH - 1 - k, rel = k / h;
          const core = mid > 0.55 && rel < 0.55;
          const col = rel > 0.85 ? '#ffe9a0' : core ? (rel < 0.25 ? '#fff6d0' : '#f7d36b') : rel < 0.35 ? '#c0401f' : '#f2803a';
          put(ox + x, y, col);
        }
      }
      // felszálló szikra
      const sx = 1 + Math.floor(rnd() * 6), sy = Math.floor(rnd() * 3);
      put(ox + sx, sy, '#ffd36b');
      // parázs (2. sor)
      for (let x = 1; x < FW - 1; x++) {
        const glow = 0.5 + 0.5 * Math.sin(f * 1.1 + x * 2.1);
        put(ox + x, FH * 2 - 1, glow > 0.6 ? '#f2803a' : '#8a2a14');
        if (glow > 0.8) put(ox + x, FH * 2 - 2, '#c0401f');
      }
    }
    return { canvas: c, fw: FW, fh: FH, frames: N };
  }

  function bedHead(p, v) {
    floor(p, v);
    p.rect(1, 1, 14, 15, IN.wainscot);
    p.rect(2, 2, 12, 14, IN.linen);
    p.rect(3, 3, 10, 4, '#fbf5e6');
    p.rect(3, 6, 10, 1, '#d6c9a8');
    p.rect(2, 10, 12, 6, IN.blanket);
    p.rect(2, 10, 12, 1, '#5b8bd0');
  }

  function bedFoot(p, v) {
    floor(p, v);
    p.rect(1, 0, 14, 14, IN.wainscot);
    p.rect(2, 0, 12, 13, IN.blanket);
    p.rect(4, 4, 8, 1, IN.blanketDark);
    p.rect(3, 8, 10, 1, IN.blanketDark);
    p.rect(1, 13, 14, 2, '#3b2a1c');
  }

  function table(p, v) {
    floor(p, v);
    p.disc(8, 11, 6, 'rgba(0,0,0,0.25)');
    p.disc(8, 9, 6, '#6b4a2b');
    p.disc(8, 8, 6, '#8a5f35');
    p.rect(7, 3, 2, 5, '#efe6cf');
    p.px(7, 2, '#f7d36b'); p.px(8, 1, '#f2a03a'); p.px(8, 2, '#fff1c2');
  }

  function chest(p, v) {
    floor(p, v);
    p.rect(2, 5, 12, 10, '#3b2a1c');
    p.rect(3, 5, 10, 9, '#7a4f2a');
    p.rect(3, 8, 10, 1, '#3b2a1c');
    p.rect(5, 5, 1, 9, '#3b2a1c'); p.rect(10, 5, 1, 9, '#3b2a1c');
    p.rect(7, 8, 2, 2, '#d9b24a');
  }

  function cauldron(p, v) {
    floor(p, v);
    p.rect(4, 13, 8, 2, '#f2a03a'); p.rect(6, 12, 4, 1, '#f7d36b');
    p.disc(8, 9, 6, '#1e1d22');
    p.disc(8, 8, 5, '#2e2d33');
    p.disc(8, 7, 4, '#4fae4a');
    p.disc(8, 7, 3, '#6fd36b');
    p.px(6, 6, '#c8f5b8'); p.px(10, 7, '#c8f5b8'); p.px(8, 3, '#9ee59a'); p.px(9, 1, '#9ee59a');
  }

  function shelf(p) {
    backWall(p);
    p.rect(1, 8, 14, 2, '#5a3d24');
    const cols = ['#6fd36b', '#b07cf0', '#e0524b', '#f3d36b'];
    [2, 5, 8, 11].forEach((x, i) => { p.rect(x, 4, 3, 4, cols[i]); p.rect(x + 1, 3, 1, 1, '#d6c9a8'); });
  }

  function altar(p, v) {
    floor(p, v);
    p.rect(1, 4, 14, 11, '#5a3d24');
    p.rect(1, 4, 14, 8, IN.linen);
    p.rect(6, 4, 4, 11, '#8e3b2e');
    p.rect(7, 4, 2, 11, '#d9b24a');
    p.rect(2, 1, 1, 4, '#d9b24a'); p.px(2, 0, '#f7d36b');
    p.rect(13, 1, 1, 4, '#d9b24a'); p.px(13, 0, '#f7d36b');
  }

  function pew(p, v) {
    floor(p, v);
    p.rect(0, 3, T, 3, '#4e3520');
    p.rect(0, 6, T, 6, '#6b4a2b');
    p.rect(0, 6, T, 1, '#8a5f35');
    p.rect(1, 12, 2, 3, '#3b2a1c'); p.rect(13, 12, 2, 3, '#3b2a1c');
  }

  function mat(p, v) {
    floor(p, v);
    p.rect(1, 3, 14, 11, '#6b2a20');
    p.rect(2, 4, 12, 9, '#8e3b2e');
    for (let x = 3; x < 13; x += 2) { p.px(x, 5, '#d8b26b'); p.px(x + 1, 11, '#d8b26b'); }
    p.rect(7, 6, 2, 3, '#d8b26b'); p.rect(6, 8, 4, 1, '#d8b26b'); p.px(7, 9, '#d8b26b'); p.px(8, 9, '#d8b26b');
  }

  /** A térkép minden csempéjéhez egy (szomszédságtól függő) rajzot ad; az azonosakat csak egyszer rajzolja. */
  function buildTileset(FALU) {
    const { GRID, W, H } = FALU;
    applyTheme(FALU.MAP && FALU.MAP.theme);
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 'T' : GRID[y][x]);
    const isRoad = c => c === ':' || c === '=' || c === '_' || c === '#';
    const keys = new Map();
    const index = [];
    const jobs = [];
    // Melyik csempe melyik házhoz tartozik (a ház stílusa szerint rajzoljuk).
    const houseCells = new Map();
    for (const h of FALU.HOMES || []) {
      if (!h.style) continue;
      for (let yy = h.door.y - 2; yy <= h.door.y; yy++) for (let xx = h.door.x - 2; xx <= h.door.x + 2; xx++) houseCells.set(xx + ',' + yy, h.style);
    }
    // A templom homlokzata (fal, ablakok, kapu) kő és ólomüveg.
    const churchCells = new Set();
    for (const h of FALU.HOMES || []) {
      if (h.kind !== 'church') continue;
      for (let x = h.door.x - 3; x <= h.door.x + 3; x++) churchCells.add(x + ',' + h.door.y);
    }

    for (let y = 0; y < H; y++) {
      const row = [];
      for (let x = 0; x < W; x++) {
        const c = at(x, y);
        let key, draw;
        const nb = test => ({ n: test(at(x, y - 1)), s: test(at(x, y + 1)), w: test(at(x - 1, y)), e: test(at(x + 1, y)) });
        const flagKey = e => (e.n ? 'n' : '') + (e.s ? 's' : '') + (e.w ? 'w' : '') + (e.e ? 'e' : '');
        // A fű és a fák helyfüggő mintázata miatt ezek egyediek; a többi megosztható.
        switch (c) {
          case '.': key = 'g' + (((x * 7 + y * 13) % 6)); { const hx = (x * 7 + y * 13) % 6; draw = p => grass(p, hx, hx * 3); } break;
          case ',': key = 'f' + x + ',' + y; draw = p => flowers(p, x, y); break;
          case ':': {
            const e = nb(n => !isRoad(n) && n !== 'D');
            key = 'd' + flagKey(e) + ((x + y) % 3);
            const v = (x + y) % 3;
            draw = p => dirt(p, v, v * 5, e);
            break;
          }
          case '=': key = 'c' + (y % 2); { const v = y % 2; draw = p => cobble(p, 0, v); } break;
          case 'N': key = 'N'; draw = p => { cobble(p, 0, y % 2); noticeBoard(p); }; break;
          case '~': { const e = nb(n => n !== '~'); key = 'w' + flagKey(e) + (x % 2); draw = p => water(p, x % 2, y % 3, e); break; }
          case 'T': {
            // Ha legalább három oldalról fa veszi körül, összefüggő erdő; különben magányos fa.
            const e = nb(n => n !== 'T');
            const closed = [e.n, e.s, e.w, e.e].filter(v => !v).length;
            if (closed >= 3) { const v = (x * 5 + y * 7) % 5; key = 'tc' + flagKey(e) + v; draw = p => canopy(p, v * 3 + x % 2, v * 7 + y % 3, e); }
            else { key = 't' + ((x * 3 + y * 5) % 8); const v = (x * 3 + y * 5) % 8; draw = p => tree(p, v, v * 2); }
            break;
          }
          case 'B': key = 'b' + ((x + y) % 2); { const v = (x + y) % 2; draw = p => bush(p, v, v); } break;
          case 'W': key = 'W'; draw = p => well(p, 0, 0); break;
          case 'L': key = 'L'; draw = p => lamp(p, 0, 0); break;
          case '_': key = '_' + ((x + y) % 4); { const v = (x + y) % 4; draw = p => sand(p, v, v * 3); } break;
          case '^': {
            // Egymagában sziklatömb; ha szikla a szomszédja, összefüggő sziklafal.
            const e = nb(n => n !== '^');
            if (e.n && e.s && e.w && e.e) { const v = (x * 5 + y * 3) % 4; key = '^b' + v; draw = p => rock(p, v, v * 2); }
            else { key = '^' + flagKey(e) + ((x * 7 + y * 3) % 3); const v = (x * 7 + y * 3) % 3; draw = p => cliff(p, v, v * 5, e); }
            break;
          }
          case 'F': { const e = nb(n => n === 'F'); key = 'F' + flagKey(e); draw = p => fence(p, 0, 0, e); break; }
          case 'Z': key = 'Z'; draw = p => snowman(p, 0, 0); break;
          case 'm': key = 'm' + ((x + y) % 2); { const v = (x + y) % 2; draw = p => mound(p, v, v); } break;
          case 'Q': key = 'Q'; draw = p => pumpkin(p, 0, 0); break;
          case '+': { const v = (x * 3 + y) % 3; key = '+' + v; draw = p => grave(p, 0, 0, v); break; }
          case '*': key = '*'; draw = p => xmasBase(p, 0, 0); break;
          case 'S': key = 'S'; draw = p => bakery(p, 0, 0); break;
          case '#': {
            // Vízszintes híd, vagy függőleges móló (ha fölötte/alatta is deszka van)
            const vert = (at(x, y - 1) === '#' || at(x, y + 1) === '#') && at(x - 1, y) !== '#' && at(x + 1, y) !== '#';
            if (vert) { const sandy = at(x - 1, y) === '_'; key = '#v' + (sandy ? 's' : 'w'); draw = p => pier(p, sandy); }
            else { key = '#'; draw = p => bridge(p, 0, 0); }
            break;
          }
          case 'G': key = 'G'; draw = p => { cobble(p, 0, 0); p.rect(1, 10, 14, 6, 'rgba(0,0,0,0.3)'); }; break;
          case 'R': case 'K': {
            const e = nb(n => n !== c);
            const hs = c === 'R' && houseCells.get(x + ',' + y);
            if (hs) {
              key = 'Rs' + JSON.stringify(hs) + flagKey(e) + (x % 2);
              draw = p => styledRoof(p, x % 2, hs, e);
              break;
            }
            key = c + flagKey(e) + (x % 2);
            draw = p => roof(p, x % 2, 0, c, e);
            break;
          }
          case 'H': case 'O': case 'D': {
            const e = nb(n => n !== 'H' && n !== 'O' && n !== 'D');
            const hs = houseCells.get(x + ',' + y);
            if (hs) {
              key = 'Hs' + c + JSON.stringify(hs) + (e.w ? 'w' : '') + (e.e ? 'e' : '');
              draw = c === 'H' ? p => styledWall(p, hs, e) : c === 'O' ? p => styledWindow(p, hs, e) : p => styledDoor(p, hs, e);
              break;
            }
            if (churchCells.has(x + ',' + y)) {
              key = 'ch' + c + (e.w ? 'w' : '') + (e.e ? 'e' : '');
              draw = c === 'H' ? p => churchWall(p, e) : c === 'O' ? p => stainedGlass(p, e) : p => grandDoor(p, e);
              break;
            }
            key = c + (e.w ? 'w' : '') + (e.e ? 'e' : '');
            draw = c === 'H' ? p => wall(p, e) : c === 'O' ? p => windowTile(p, e) : p => door(p, e);
            break;
          }
          case 'Y': { const e = nb(n => n === '~'); key = 'Y' + flagKey(e); draw = p => hull(p, e); break; }
          case '%': { const up = at(x, y - 1) === 'Y'; key = '%' + (up ? 'u' : 'd') + ((x + y) % 2); draw = p => cannon(p, x, y, up); break; }
          case 'V': { const e = nb(n => n !== 'V' && n !== 'U'); key = 'V' + flagKey(e) + ((x + y) % 2); draw = p => castleWall(p, x, y, e); break; }
          case 'U': key = 'U'; draw = p => tower(p, x, y); break;
          case 'A': { const e = nb(n => n !== 'A'); key = 'A' + flagKey(e) + (x % 2); draw = p => barnRoof(p, x, y, e); break; }
          case 'E': { const door = at(x - 1, y) === 'E' && at(x + 1, y) === 'E'; const e = nb(n => n !== 'E'); key = 'E' + (door ? 'd' : '') + flagKey(e); draw = p => barnWall(p, x, y, door, e); break; }
          case 'k': key = 'k' + (x % 3) + (y % 2); draw = p => garden(p, x, y); break;
          case 'y': key = 'y' + ((x + y) % 3); draw = p => paddock(p, x, y); break;
          case 'X': key = 'in:' + 'X'; draw = p => p.rect(0, 0, T, T, '#000000'); break;
          case 'I': key = 'in:' + 'I'; draw = p => backWall(p); break;
          case 'J': key = 'in:' + 'J'; draw = p => sideWall(p); break;
          case 'n': key = 'in:' + 'n'; draw = p => innerWindow(p); break;
          case 'f': key = 'in:' + 'f'; draw = p => fireplace(p); break;
          case 'h': key = 'in:' + 'h'; draw = p => shelf(p); break;
          case 'P': case 'M': case 'b': case 'v': case 't': case 'c': case 'u': case 'a': case 'p': {
            const v = (x + y) % 3;
            key = 'in:' + c + v;   // külön névtér, hogy ne ütközzön a kinti csempékkel (pl. 't' fa / asztal)
            const fn = { P: floor, M: mat, b: bedHead, v: bedFoot, t: table, c: chest, u: cauldron, a: altar, p: pew }[c];
            draw = p => fn(p, v);
            break;
          }
          default: key = 'g0'; draw = p => grass(p, 0, 0);
        }
        if (!keys.has(key)) { keys.set(key, jobs.length); jobs.push(draw); }
        row.push(keys.get(key));
      }
      index.push(row);
    }

    const cols = 16;
    const canvas = document.createElement('canvas');
    canvas.width = cols * T;
    canvas.height = Math.ceil(jobs.length / cols) * T;
    const ctx = canvas.getContext('2d');
    jobs.forEach((draw, i) => {
      const ox = (i % cols) * T, oy = Math.floor(i / cols) * T;
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, T, T);
      ctx.clip();
      draw(painter(ctx, ox, oy));
      ctx.restore();
    });
    return { canvas, index, count: jobs.length };
  }

  /* ----------------------------------------------------------- karakterek */

  // A karakterkocka 16×20: felül 4 képpont hely a kalapnak.
  const CH_W = 16, CH_H = 20, OY = 4;

  // Tunikaszínek (a nevük a world.js TUNIC_NAMES-ben, ugyanebben a sorrendben).
  const TUNICS = ['#c0443a', '#3f78c4', '#3e9a5a', '#d29a2e', '#8a55c4', '#2fa3a0',
                  '#d06a9c', '#6b6f7a', '#a8693a', '#7aa63a', '#3a4fa8', '#b8b0a0'];
  const HAIRS = ['#2b1d14', '#5a3a22', '#8a5a2b', '#c9a35a', '#1c1c22', '#9a3a1c', '#9a958c', '#e0dcd0'];
  const HAIR_NAMES = ['sötétbarna', 'barna', 'gesztenye', 'szőke', 'fekete', 'vörös', 'ősz', 'fehér'];
  const SKINS = ['#f1c9a5', '#e0b088', '#c58c63', '#8f5f3e'];
  const STYLE_NAMES = ['Rövid', 'Hosszú', 'Kopasz', 'Copf', 'Borzas'];
  const HAT_NAMES = ['Nincs', 'Szalmakalap', 'Csuklya', 'Kötött sapka', 'Virágkoszorú', 'Cilinder'];
  const EXTRA_NAMES = ['Nincs', 'Szakáll', 'Szemüveg', 'Sál'];

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
    return '#' + ((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0');
  }

  /** Sötét körvonal (hogy a fűből is kiváljon) és árnyék a talp alatt. */
  function finishFrame(c) {
    const img = c.getImageData(0, 0, CH_W, CH_H);
    const d = img.data;
    const solid = (x, y) => x >= 0 && y >= 0 && x < CH_W && y < CH_H && d[(y * CH_W + x) * 4 + 3] > 0;
    c.fillStyle = '#1a120d';
    for (let y = 0; y < CH_H; y++) {
      for (let x = 0; x < CH_W; x++) {
        if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) c.fillRect(x, y, 1, 1);
      }
    }
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.beginPath();
    c.ellipse(8.5, 15 + OY, 4.5, 1.5, 0, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  }

  /** Egy ember-kocka. dir: 0 le, 1 balra, 2 jobbra, 3 fel; f: 0 áll, 1–2 lépés. */
  function drawHuman(c, look, dir, f) {
    const p = painter(c, 0, OY);
    const tunic = TUNICS[look.tunic % TUNICS.length], tunicDark = shade(tunic, 0.72);
    const hair = HAIRS[look.hair % HAIRS.length];
    const skin = SKINS[look.skin % SKINS.length];
    const pants = '#3b302a';
    const b = f === 0 ? 0 : 1;              // lépéskor egy képpontot süllyed
    const lUp = f === 1 ? 1 : 0, rUp = f === 2 ? 1 : 0;
    const front = dir === 0, back = dir === 3, side = dir === 1 || dir === 2;
    const backX = dir === 1 ? 9 : 5;        // oldalnézetben a tarkó felőli oldal

    // lábak
    if (!side) {
      p.rect(6, 12 - lUp, 2, 3, pants); p.rect(9, 12 - rUp, 2, 3, pants);
      p.rect(6, 14 - lUp, 2, 1, '#241b16'); p.rect(9, 14 - rUp, 2, 1, '#241b16');
    } else {
      const fx = dir === 1 ? 6 : 9, bx = dir === 1 ? 9 : 6;
      p.rect(bx, 12, 2, 3 - (f === 2 ? 1 : 0), shade(pants, 0.8));
      p.rect(fx + (f === 1 ? (dir === 1 ? -1 : 1) : 0), 12, 2, 3, pants);
    }
    // test és karok
    p.rect(5, 8 + b, 7, 5 - b, tunic);
    p.rect(5, 11, 7, 1, tunicDark);
    p.px(8, 11, '#d9b24a');
    if (!side) {
      p.rect(4, 8 + b, 1, 3, tunicDark); p.px(4, 11 + b - (f === 1 ? 1 : 0), skin);
      p.rect(12, 8 + b, 1, 3, tunicDark); p.px(12, 11 + b - (f === 2 ? 1 : 0), skin);
    } else {
      const ax = dir === 1 ? 8 + (f === 1 ? 1 : f === 2 ? -1 : 0) : 8 - (f === 1 ? 1 : f === 2 ? -1 : 0);
      p.rect(ax, 9 + b, 1, 3, tunicDark); p.px(ax, 12 + b, skin);
    }
    // fej
    p.rect(5, 2 + b, 7, 6, skin);
    if (look.style === 2) p.rect(6, 1 + b, 5, 1, skin);

    // haj
    const st = look.style;
    if (st !== 2) {
      if (back) p.rect(5, 1 + b, 7, 6, hair);
      else {
        p.rect(5, 1 + b, 7, 2, hair);
        if (front) { p.px(5, 3 + b, hair); p.px(11, 3 + b, hair); p.px(11, 4 + b, hair); }
        else p.rect(backX, 2 + b, 3, 4, hair);
      }
      if (st === 1) {                                   // hosszú
        if (front) { p.rect(4, 2 + b, 1, 7, hair); p.rect(12, 2 + b, 1, 7, hair); }
        else if (back) { p.rect(4, 1 + b, 9, 9, hair); }
        else p.rect(backX, 2 + b, 3, 7, hair);
      } else if (st === 3) {                            // copf
        if (back) p.rect(7, 7 + b, 3, 3, hair);
        else if (side) p.rect(dir === 1 ? 12 : 3, 3 + b, 2, 4, hair);
      } else if (st === 4) {                            // borzas
        for (const x of [5, 7, 9, 11]) p.px(x, b, hair);
        if (front) { p.px(6, 3 + b, hair); p.px(9, 3 + b, hair); }
      }
    } else if (front) p.px(7, 2 + b, shade(skin, 1.12));

    // arc
    if (front) {
      p.px(6, 5 + b, '#1d1612'); p.px(10, 5 + b, '#1d1612');
      p.px(8, 7 + b, shade(skin, 0.85));
    } else if (side) {
      p.px(dir === 1 ? 6 : 10, 5 + b, '#1d1612');
      p.px(dir === 1 ? 5 : 11, 6 + b, shade(skin, 0.85));
    } else if (look.style === 2) {
      p.rect(6, 7 + b, 5, 1, shade(skin, 0.85));
    }

    // kiegészítő
    const ex = look.extra;
    if (ex === 1 && !back) {                            // szakáll
      if (front) { p.rect(6, 6 + b, 5, 2, hair); p.rect(7, 8 + b, 3, 1, hair); p.px(8, 6 + b, shade(skin, 0.7)); }
      else p.rect(dir === 1 ? 5 : 9, 6 + b, 3, 2, hair);
    } else if (ex === 2 && !back) {                     // szemüveg
      if (front) {
        p.rect(5, 5 + b, 3, 1, '#2b2a2e'); p.rect(9, 5 + b, 3, 1, '#2b2a2e');
        p.px(6, 5 + b, '#9cc3e6'); p.px(10, 5 + b, '#9cc3e6'); p.px(8, 5 + b, '#2b2a2e');
      } else { p.rect(dir === 1 ? 5 : 9, 5 + b, 3, 1, '#2b2a2e'); p.px(dir === 1 ? 6 : 10, 5 + b, '#9cc3e6'); }
    } else if (ex === 3) {                              // sál
      p.rect(5, 8 + b, 7, 1, '#c0443a');
      if (front) { p.rect(9, 9 + b, 1, 2, '#c0443a'); }
      else if (side) p.rect(dir === 1 ? 10 : 6, 9 + b, 1, 2, '#9a2f28');
      else p.rect(7, 9 + b, 1, 2, '#9a2f28');
    }

    // kalap
    const hat = look.hat;
    if (hat === 1) {                                    // szalmakalap
      p.rect(2, 2 + b, 13, 1, '#c9a24f');
      p.rect(5, -1 + b, 7, 3, '#e8c870');
      p.rect(5, 1 + b, 7, 1, '#8e3b2e');
    } else if (hat === 2) {                             // csuklya
      const hc = '#4a3b5e', hd = '#372c47';
      if (back) p.rect(4, b, 9, 9, hc);
      else {
        p.rect(4, b, 9, 3, hc);
        p.px(8, -1 + b, hc);
        if (front) { p.rect(4, 3 + b, 1, 6, hd); p.rect(12, 3 + b, 1, 6, hd); }
        else p.rect(dir === 1 ? 9 : 4, 3 + b, 4, 6, hd);
      }
    } else if (hat === 3) {                             // kötött sapka
      p.rect(5, -1 + b, 7, 3, '#4f7fbf');
      p.rect(4, 1 + b, 9, 1, '#3a5f94');
      p.px(8, -2 + b, '#ece0c4');
    } else if (hat === 4) {                             // virágkoszorú
      p.rect(5, 1 + b, 7, 1, '#3e9a5a');
      p.px(5, b, '#e88fb4'); p.px(7, b, '#f3d36b'); p.px(9, b, '#f2efe6'); p.px(11, b, '#b49ae8');
    } else if (hat === 5) {                             // cilinder
      p.rect(5, -4 + b, 7, 5, '#1c1c22');
      p.rect(5, -1 + b, 7, 1, '#8e3b2e');
      p.rect(3, 1 + b, 11, 1, '#1c1c22');
    }
  }

  /** Vérfarkas-kocka: görnyedt, szürke bunda, hegyes fül, vörös szem. */
  function drawWolf(c, dir, f) {
    const p = painter(c, 0, OY);
    const fur = '#6e6a72', furD = '#4d4a52', furL = '#8f8a94', eye = '#ff4a3a';
    const b = f === 0 ? 0 : 1;
    const lUp = f === 1 ? 1 : 0, rUp = f === 2 ? 1 : 0;
    const side = dir === 1 || dir === 2, front = dir === 0, back = dir === 3;
    // lábak
    p.rect(5, 12 - lUp, 3, 3, furD); p.rect(9, 12 - rUp, 3, 3, furD);
    p.px(5, 14 - lUp, '#e8e0d0'); p.px(11, 14 - rUp, '#e8e0d0');
    // test
    p.rect(3, 6 + b, 11, 7 - b, fur);
    p.rect(4, 7 + b, 9, 2, furL);
    if (front) p.rect(6, 8 + b, 5, 4, '#a39ea6');
    // karok, karmok
    p.rect(2, 7 + b, 2, 5, furD); p.rect(13, 7 + b, 2, 5, furD);
    p.px(2, 12 + b, '#e8e0d0'); p.px(14, 12 + b, '#e8e0d0');
    // fej
    p.rect(4, 1 + b, 9, 6, fur);
    p.px(4, b, furD); p.px(5, -1 + b, furD); p.px(11, -1 + b, furD); p.px(12, b, furD);
    p.px(5, b, '#c87a7a'); p.px(11, b, '#c87a7a');
    if (front) {
      p.rect(6, 4 + b, 5, 3, furL);
      p.px(5, 3 + b, eye); p.px(11, 3 + b, eye);
      p.rect(7, 5 + b, 3, 1, '#1d1612');
      p.px(7, 7 + b, '#f2efe6'); p.px(9, 7 + b, '#f2efe6');
    } else if (side) {
      const sx = dir === 1 ? 1 : 12;
      p.rect(sx, 4 + b, 4, 3, furL);
      p.px(dir === 1 ? 1 : 15, 4 + b, '#1d1612');
      p.px(dir === 1 ? 6 : 10, 3 + b, eye);
      p.px(dir === 1 ? 2 : 14, 7 + b, '#f2efe6');
    } else if (back) {
      p.rect(6, 7 + b, 5, 6, furD);
    }
  }

  function sheet(drawFn) {
    const canvas = document.createElement('canvas');
    canvas.width = 3 * CH_W;
    canvas.height = 4 * CH_H;
    const ctx = canvas.getContext('2d');
    for (let dir = 0; dir < 4; dir++) {
      for (let f = 0; f < 3; f++) {
        const fr = document.createElement('canvas');
        fr.width = CH_W; fr.height = CH_H;
        const c = fr.getContext('2d');
        drawFn(c, dir, f);
        finishFrame(c);
        ctx.drawImage(fr, f * CH_W, dir * CH_H);
      }
    }
    return canvas;
  }

  /** 4 irány × 3 kocka; a keret bal felső sarka: (kocka * 16, irány * 20). */
  function characterSheet(look) { return sheet((c, dir, f) => drawHuman(c, look, dir, f)); }
  function wolfSheet() { return sheet(drawWolf); }

  /** Apró kellékek: mancsnyom, csapda, deszka, betört ajtó. */
  function propTextures() {
    const make = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(painter(c.getContext('2d'), 0, 0)); return c; };
    return {
      paw: make(8, 8, p => {
        const c = 'rgba(40,24,14,0.75)';
        p.rect(2, 4, 4, 3, c); p.px(1, 2, c); p.px(3, 1, c); p.px(5, 1, c); p.px(6, 3, c);
      }),
      boot: make(6, 8, p => {
        const c = 'rgba(70,90,120,0.55)';
        p.rect(1, 0, 3, 4, c); p.rect(2, 5, 2, 3, c);
      }),
      trap: make(12, 8, p => {
        p.rect(1, 3, 10, 2, '#55544f'); p.rect(0, 2, 1, 4, '#3a3a3a'); p.rect(11, 2, 1, 4, '#3a3a3a');
        for (let x = 2; x < 10; x += 2) { p.px(x, 2, '#9a9a95'); p.px(x + 1, 5, '#9a9a95'); }
      }),
      plank: make(12, 3, p => { p.rect(0, 0, 12, 3, '#8a5f35'); p.rect(0, 2, 12, 1, '#5e4127'); p.px(1, 1, '#2b2a2e'); p.px(10, 1, '#2b2a2e'); }),
      hole: make(8, 13, p => { p.rect(0, 0, 8, 13, '#120c08'); p.rect(0, 0, 2, 4, '#7a4f2a'); p.rect(6, 6, 2, 5, '#7a4f2a'); }),
      px: make(1, 1, p => p.rect(0, 0, 1, 1, '#ffffff')),
      // Vadászat: arany és a földre esett puska
      coin: make(8, 8, p => {
        p.rect(2, 0, 4, 8, '#c8901c'); p.rect(1, 1, 6, 6, '#c8901c'); p.rect(0, 2, 8, 4, '#c8901c');
        p.rect(2, 1, 4, 6, '#f2c94c'); p.rect(1, 2, 6, 4, '#f2c94c');
        p.rect(3, 2, 2, 4, '#ffe9a0'); p.px(2, 2, '#fff6d0'); p.rect(3, 3, 2, 2, '#d9a62e');
      }),
      rifle: make(18, 6, p => {
        p.rect(0, 2, 6, 3, '#6b4a2b'); p.rect(0, 4, 3, 2, '#5e4127'); p.rect(5, 2, 12, 2, '#3a3a40'); p.rect(16, 1, 2, 2, '#3a3a40');
        p.rect(7, 4, 2, 2, '#2b2a2e'); p.rect(5, 2, 12, 1, '#6a6a72');
      }),
      dot: make(2, 2, p => p.rect(0, 0, 2, 2, '#ffffff')),
      // Szerszámok: a forgáspont (fogás) az alsó közép.
      axe: make(7, 11, p => {
        p.rect(3, 1, 1, 10, '#8a5f35'); p.rect(3, 1, 1, 10, '#6b4a2b'); p.px(4, 9, '#8a5f35');
        p.rect(0, 0, 3, 4, '#b8bcc4'); p.rect(0, 0, 1, 4, '#e8ecf0'); p.rect(3, 0, 1, 2, '#8a8f98');
      }),
      hammer: make(6, 9, p => {
        p.rect(2, 2, 1, 7, '#8a5f35');
        p.rect(0, 0, 6, 2, '#8a8f98'); p.rect(0, 0, 6, 1, '#c8ccd4');
      }),
      // Karácsonyfa a főtéren: 30×46, a talppontja a csempe alja.
      xmastree: make(30, 46, p => {
        const g1 = '#1f5a2c', g2 = '#2c7a3a', g3 = '#3a9a48';
        for (const [y, w] of [[6, 7], [12, 13], [19, 19], [26, 25], [33, 29]]) {
          const x = 15 - Math.floor(w / 2);
          for (let r = 0; r < 7; r++) {
            const ww = Math.max(3, w - (6 - r) * 2), xx = 15 - Math.floor(ww / 2);
            p.rect(xx, y + r, ww, 1, r < 2 ? g3 : r < 5 ? g2 : g1);
          }
        }
        p.rect(13, 40, 4, 6, '#6b4a2b');
        p.rect(14, 1, 2, 5, '#f3d36b'); p.rect(12, 3, 6, 1, '#f3d36b'); p.px(15, 0, '#fff1c2');
        const balls = [[13, 10, '#c0443a'], [17, 15, '#f3d36b'], [11, 18, '#3f78c4'], [19, 22, '#c0443a'], [9, 25, '#f3d36b'],
                       [16, 27, '#e88fb4'], [21, 30, '#3f78c4'], [7, 32, '#c0443a'], [13, 35, '#f3d36b'], [23, 37, '#c0443a'], [5, 38, '#e88fb4']];
        for (const [x, y, c] of balls) { p.rect(x, y, 2, 2, c); p.px(x, y, '#ffffff'); }
      }),
      sailboat: make(22, 26, p => {
        p.rect(2, 19, 18, 3, '#7a4f2a'); p.rect(4, 22, 14, 2, '#5e3c1f'); p.rect(2, 19, 18, 1, '#a8774a');
        p.rect(10, 2, 1, 17, '#5e4127');
        for (let y = 3; y < 18; y++) { const w = Math.floor((y - 2) * 0.55) + 1; p.rect(11, y, w, 1, '#f6f2e6'); p.px(11 + w - 1, y, '#d8d2c4'); }
        for (let y = 7; y < 18; y++) { const w = Math.floor((y - 6) * 0.45) + 1; p.rect(10 - w, y, w, 1, '#ece6d8'); }
        p.rect(11, 1, 4, 2, '#c0443a');
        p.rect(0, 24, 22, 1, 'rgba(255,255,255,0.45)');
      }),
      rowboat: make(18, 8, p => {
        p.rect(2, 2, 14, 4, '#7a4f2a'); p.rect(1, 3, 16, 2, '#7a4f2a'); p.rect(3, 6, 12, 1, '#5e3c1f');
        p.rect(3, 3, 12, 2, '#5e3c1f'); p.rect(6, 3, 2, 2, '#a8774a'); p.rect(11, 3, 2, 2, '#a8774a');
        p.rect(0, 1, 5, 1, '#c9a36a'); p.rect(13, 6, 5, 1, '#c9a36a');
      }),
      pennant: make(5, 6, p => { p.rect(0, 0, 5, 2, '#ffffff'); p.rect(1, 2, 3, 2, '#ffffff'); p.px(2, 4, '#ffffff'); }),
      rain: make(1, 6, p => p.rect(0, 0, 1, 6, '#ffffff')),
      bat: make(9, 4, p => { p.rect(3, 1, 3, 2, '#1a1020'); p.rect(0, 0, 3, 1, '#1a1020'); p.rect(6, 0, 3, 1, '#1a1020'); p.px(1, 1, '#1a1020'); p.px(7, 1, '#1a1020'); p.px(3, 1, '#ff4a3a'); p.px(5, 1, '#ff4a3a'); }),
      bobber: make(3, 4, p => { p.rect(0, 0, 3, 2, '#e0302a'); p.rect(0, 2, 3, 2, '#f2efe6'); p.px(1, 0, '#ff8a7a'); }),
      fish: make(8, 4, p => {
        p.rect(1, 1, 5, 2, '#9aa8b8'); p.rect(2, 0, 3, 1, '#b8c6d4'); p.rect(2, 3, 3, 1, '#6b7888');
        p.px(0, 0, '#6b7888'); p.px(0, 3, '#6b7888'); p.px(6, 1, '#1d1612'); p.px(7, 2, '#9aa8b8');
      }),
      butterfly: make(5, 3, p => { p.rect(0, 0, 2, 2, '#ffffff'); p.rect(3, 0, 2, 2, '#ffffff'); p.px(2, 1, '#3b2a1c'); p.px(2, 2, '#3b2a1c'); }),
      // Akasztófa: 24×40, a talppontja a csempe alja. A kötél a 16. oszlopban lóg.
      gallows: make(24, 40, p => {
        const wood = '#6b4a2b', dark = '#4a321e', light = '#8a5f35';
        p.rect(0, 33, 24, 7, dark); p.rect(0, 33, 24, 2, light);
        for (let x = 3; x < 24; x += 5) p.rect(x, 35, 1, 5, '#3b2a1c');
        p.rect(3, 2, 3, 31, wood); p.rect(3, 2, 1, 31, light);
        p.rect(3, 2, 19, 3, wood); p.rect(3, 2, 19, 1, light);
        p.rect(6, 5, 1, 1, dark); p.rect(7, 6, 1, 1, dark); p.rect(8, 7, 1, 1, dark);
        p.rect(16, 5, 1, 9, '#c9b48a');
        p.rect(15, 14, 3, 1, '#c9b48a'); p.px(14, 15, '#c9b48a'); p.px(18, 15, '#c9b48a');
        p.px(14, 16, '#c9b48a'); p.px(18, 16, '#c9b48a'); p.rect(15, 17, 3, 1, '#c9b48a');
      })
    };
  }

  /** Puha, kör alakú fényfolt a sötétség „kiradírozásához”. */
  function lightTexture(r, strength) {
    const c = document.createElement('canvas');
    c.width = c.height = r * 2;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(255,255,255,' + strength + ')');
    g.addColorStop(0.55, 'rgba(255,255,255,' + strength * 0.75 + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, r * 2, r * 2);
    return c;
  }

  /**
   * Templomtorony a tető közepéből: kőtorony harangablakkal, toronysisak, kereszt.
   * 26×64, a talppontja a fal tetejénél. A téma szerint más: havas, sötét, meszelt, zsindelyes.
   */
  function towerTexture(theme) {
    const c = document.createElement('canvas');
    c.width = 26; c.height = 64;
    const p = painter(c.getContext('2d'), 0, 0);
    const t = theme || {};
    const beach = t.trees === 'palm', spooky = t.ground === 'autumn', snowy = t.ground === 'snow', alpine = t.ground === 'alpine';
    const wall = beach ? '#f2efe6' : spooky ? '#5d5a63' : '#9a958b';
    const wallD = beach ? '#d6d0c2' : spooky ? '#46434c' : '#7a756c';
    const spire = beach ? '#3f78c4' : spooky ? '#2a2633' : alpine ? '#6b4a2b' : '#4d5668';
    const spireL = beach ? '#6a9ad8' : spooky ? '#3d3848' : alpine ? '#8a5f35' : '#65708a';
    const cross = spooky ? '#3a3a40' : '#d9b24a';
    // torony teste
    p.rect(5, 30, 16, 34, wall);
    p.rect(5, 30, 2, 34, wallD); p.rect(19, 30, 2, 34, wallD);
    if (!beach) for (let y = 33; y < 64; y += 5) { p.rect(7, y, 12, 1, wallD); p.rect(10 + (y % 2) * 3, y - 4, 1, 4, wallD); }
    // harangablak a haranggal
    p.rect(9, 36, 8, 10, '#1d1a22'); p.rect(10, 35, 6, 1, '#1d1a22');
    p.rect(11, 39, 4, 4, '#c9a23a'); p.rect(12, 38, 2, 1, '#c9a23a'); p.px(13, 43, '#8a6a20');
    p.rect(4, 29, 18, 2, wallD); p.rect(4, 47, 18, 1, wallD);
    // óra / rozetta
    p.rect(11, 51, 4, 4, beach ? '#3f78c4' : '#e8e4c8'); p.px(12, 52, '#2a2620'); p.px(13, 53, '#2a2620');
    // toronysisak
    for (let y = 0; y < 22; y++) {
      const w = Math.max(2, Math.round(2 + y * 0.82));
      const x = 13 - Math.floor(w / 2);
      p.rect(x, 8 + y, w, 1, spire);
      p.rect(x, 8 + y, Math.max(1, Math.floor(w / 3)), 1, spireL);
      if (snowy && y % 5 === 4) p.rect(x, 8 + y, w, 1, '#eef3f9');
    }
    if (snowy) { p.rect(12, 8, 2, 3, '#ffffff'); p.rect(5, 28, 16, 2, '#ffffff'); }
    // kereszt (Halloweenkor kicsit ferde)
    if (spooky) { p.rect(13, 1, 1, 8, cross); p.rect(11, 3, 5, 1, cross); p.px(15, 2, cross); }
    else { p.rect(12, 0, 2, 9, cross); p.rect(10, 2, 6, 2, cross); p.px(12, 0, '#fff1c2'); }
    return c;
  }

  /** Apró díszek a házakra: kémény, virágláda, koszorú, pókháló. */
  function decorTextures() {
    const make = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(painter(c.getContext('2d'), 0, 0)); return c; };
    return {
      chimney: make(7, 11, p => {
        p.rect(0, 0, 7, 3, '#5a3a2a'); p.rect(1, 3, 5, 8, '#8a4a34');
        p.rect(1, 5, 5, 1, '#6b3a28'); p.rect(1, 8, 5, 1, '#6b3a28'); p.px(3, 4, '#a85a40');
      }),
      chimneySnow: make(7, 11, p => {
        p.rect(0, 0, 7, 3, '#5a3a2a'); p.rect(1, 3, 5, 8, '#8a4a34');
        p.rect(1, 5, 5, 1, '#6b3a28'); p.rect(1, 8, 5, 1, '#6b3a28'); p.rect(0, 0, 7, 1, '#ffffff');
      }),
      flowerbox: make(9, 4, p => {
        p.rect(0, 2, 9, 2, '#6b4a2b'); p.rect(0, 2, 9, 1, '#8a5f35');
        const c = ['#e0524b', '#f3d36b', '#e88fb4', '#b07cf0'];
        for (let x = 0; x < 9; x += 2) { p.px(x, 1, '#3e9a5a'); p.px(x, 0, c[(x / 2) % c.length]); }
      }),
      wreath: make(8, 8, p => {
        for (let a = 0; a < 16; a++) {
          const x = Math.round(3.5 + Math.cos(a / 16 * Math.PI * 2) * 3), y = Math.round(3.5 + Math.sin(a / 16 * Math.PI * 2) * 3);
          p.px(x, y, a % 3 ? '#2f7a3a' : '#1f5a2c');
        }
        p.px(2, 2, '#c0443a'); p.px(5, 5, '#c0443a'); p.px(5, 1, '#f3d36b');
        p.rect(3, 6, 2, 2, '#c0443a');
      }),
      cobweb: make(7, 7, p => {
        const c = 'rgba(230,230,240,0.75)';
        for (let i = 0; i < 7; i++) { p.px(i, 0, c); p.px(0, i, c); p.px(i, i, c); }
        p.px(3, 1, c); p.px(1, 3, c); p.px(5, 2, c); p.px(2, 5, c); p.px(4, 4, c);
      })
    };
  }

  /** Puha füstpamacs a kéményekhez és effektekhez. */
  function puffTexture(r) {
    const c = document.createElement('canvas');
    c.width = c.height = r * 2;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, r * 2, r * 2);
    return c;
  }

  /** Meleg sárga ragyogás az ablakokra és lámpásokra éjszaka. */
  function glowTexture(r, rgb) {
    const c = document.createElement('canvas');
    c.width = c.height = r * 2;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(' + rgb + ',0.55)');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, r * 2, r * 2);
    return c;
  }

  root.FALU_ART = {
    flameSheet,
    T, CH_W, CH_H, OY, buildTileset, characterSheet, wolfSheet, propTextures, lightTexture, glowTexture, puffTexture, towerTexture, decorTextures,
    TUNICS, HAIRS, SKINS, HAIR_NAMES, STYLE_NAMES, HAT_NAMES, EXTRA_NAMES
  };
})(typeof self !== 'undefined' ? self : this);
