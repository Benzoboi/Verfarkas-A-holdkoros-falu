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
    deck: { base: '#9a6a3c', dark: '#7e5530', light: '#b07c48', blade: '#5a3a20', shadow: '#5e3f22' },
    fair: { base: '#5a8f3e', dark: '#4c7d34', light: '#6ea24c', blade: '#3e6a2a', shadow: '#2f5222' },
    swamp: { base: '#3d4a2a', dark: '#334022', light: '#4a5a32', blade: '#2a361c', shadow: 'rgba(8,14,6,0.45)' },
    castle: { base: '#3a3442', dark: '#2e2936', light: '#4a4354', blade: '#241f2b', shadow: 'rgba(8,4,12,0.45)' }
  };
  const CASTLE = () => THEME.ground === 'castle';
  function applyTheme(theme) {
    THEME = Object.assign({ ground: 'grass', trees: 'oak', water: 'pond' }, theme || {});
    const g = GROUNDS[THEME.ground] || GROUNDS.grass;
    PAL.grass = g.base; PAL.grassDark = g.dark; PAL.grassLight = g.light; PAL.blade = g.blade; PAL.shadow = g.shadow;
    // A vámpírkastély szobái: bordó damaszt tapéta, sötét lambéria, ében padló.
    Object.assign(IN, IN_BASE, CASTLE() ? { plank: '#3a2a26', plankDark: '#2a1d1a', plankLight: '#4a3630', paper: '#4a1a26', paperStripe: '#5e2432',
      beam: '#1e1418', wainscot: '#2c2026', blanket: '#6a0f1c', blanketDark: '#4e0a14', linen: '#d8cfc0' } : {});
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
      // hosszú deszkák: csak néhol van illesztés (szöggel)
      if (hash(tx, ty * 4 + row, 9) < 0.3) { const seam = Math.floor(hash(tx, ty * 4 + row, 3) * 14) + 1; p.rect(seam, y, 1, 3, '#6a4524'); p.px(seam + 1, y + 1, '#3a2a1c'); }
      for (let i = 0; i < 2; i++) p.px(Math.floor(hash(tx + i, ty * 4 + row, 11) * T), y + 1, pal[i ? 2 : 1]);
    }
  }

  /** Üres ég a lebegő szigetek között: sötét éjkék, halvány csillagokkal és ködfoltokkal. */
  function skyVoid(p, v, row) {
    p.rect(0, 0, T, T, '#080c22');
    if (v % 3 === 0) p.rect(0, 5 + v % 4, T, 2, '#0a1028');
    for (let i = 0; i < 2 + (v % 2); i++) {
      const x = Math.floor(hash(v, row, i) * T), y = Math.floor(hash(v, row, i + 20) * T);
      p.px(x, y, i === 0 ? '#e8ecff' : i === 1 ? '#8a94c8' : '#586088');
    }
    if (v === 4) { p.rect(3, 9, 7, 1, '#10173a'); p.rect(5, 8, 4, 1, '#10173a'); }
  }
  /** Sziget pereme: fű, ahol üres ég szomszédos, ott sötét szél, délen lelógó sziklaperem. */
  function islandRim(p, tx, ty, e, gx, gy) {
    grass(p, tx, ty);
    const V = '#080c22';
    if (e.n) { p.rect(0, 0, T, 2, V); p.rect(0, 2, T, 1, PAL.grassDark); }
    if (e.w) { p.rect(0, 0, 2, T, V); p.rect(2, 0, 1, T, PAL.grassDark); }
    if (e.e) { p.rect(T - 2, 0, 2, T, V); p.rect(T - 3, 0, 1, T, PAL.grassDark); }
    if (e.s) {
      p.rect(0, 11, T, 5, V);
      p.rect(e.w ? 2 : 0, 10, T - (e.w ? 2 : 0) - (e.e ? 2 : 0), 1, PAL.grassDark);
      for (let x = e.w ? 2 : 0; x < T - (e.e ? 2 : 0); x++) {
        const d = 3 + Math.floor(hash(gx * T + x, gy, 7) * 3) - (x < 3 || x > T - 4 ? 1 : 0);   // szaggatott alsó él
        for (let k = 0; k < d; k++) p.px(x, 11 + k, k === 0 ? '#8a6a40' : k < 2 ? '#6b4a2a' : '#46321c');
        if (hash(gx * T + x, gy, 9) < 0.18) p.px(x, 12, '#9a9aa6');
      }
    }
  }
  /** Barikád: fatörzsek és hegyes cölöpök (a talaj fölött, sötét padlón). */
  function barricadeTile(p, v) {
    p.rect(0, 0, T, T, '#3a2e22');
    for (const [y, c, h] of [[3, '#8a5a30', 3], [7, '#7a4c26', 3], [11, '#8a5a30', 3]]) {
      p.rect(0, y, T, h, c); p.rect(0, y, T, 1, '#b07a44'); p.rect(0, y + h - 1, T, 1, '#4a2e16');
      p.px(3 + v * 2, y + 1, '#4a2e16'); p.px(11 - v * 2, y + 1, '#5e3a1c');
    }
    for (const x of [2, 7, 12]) { p.rect(x, 1, 2, 14, '#6a4220'); p.rect(x, 1, 1, 14, '#8a5a30'); p.px(x, 0, '#c9a06a'); p.px(x + 1, 0, '#8a5a30'); }
    for (const x of [1, 6, 11]) p.px(x + 1, 0, '#d8c090');
    p.rect(0, 15, T, 1, 'rgba(0,0,0,0.35)');
  }

  function grass(p, tx, ty) {
    if (THEME.ground === 'deck') return deckPlanks(p, tx, ty);
    if (CASTLE()) return castleFloor(p, tx, ty);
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
    if (CASTLE()) return debris(p, tx, ty);
    if (FAIR()) return fairLitter(p, tx, ty);
    if (SWAMP()) return swampLitter(p, tx, ty);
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
    if (CASTLE()) return carpet(p, tx, ty, edges);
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
    if (CASTLE()) return marble(p);
    if (FAIR()) return sawdust(p, tx, ty, {});
    if (SWAMP()) return deckPlanks(p, tx, ty, 'worn');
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
    if (THEME.water === 'cistern') return cistern(p, tx, ty, edges);
    if (THEME.water === 'swamp') return swampWater(p, tx, ty, edges);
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
    if (CASTLE()) return coffin(p, tx, ty, v);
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
    if (CASTLE()) return tombSlab(p, tx, ty);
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
    if (SHIP()) return cabinWall(p, e, true);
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
    if (SHIP()) return sternWindow(p, e);
    churchWall(p, e);
    p.rect(4, 2, 8, 11, '#4a4636');
    p.rect(5, 4, 6, 8, '#2b2f5a');
    p.rect(6, 3, 4, 1, '#2b2f5a');
    const glass = ['#c0443a', '#3f78c4', '#f3d36b', '#3e9a5a', '#8a55c4'];
    for (let y = 4; y < 12; y++) for (let x = 5; x < 11; x++) if ((x + y) % 2) p.px(x, y, glass[(x * 3 + y) % glass.length]);
    p.rect(7, 3, 2, 9, '#2a2620'); p.rect(5, 7, 6, 1, '#2a2620');
  }

  function grandDoor(p, e) {
    if (SHIP()) return captainDoor(p, e);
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
    if (THEME.ground !== 'autumn' && !CASTLE()) return picket(p, tx, ty, e);
    grass(p, tx, ty);
    const iron = CASTLE() ? '#5e5868' : '#22202a', ironL = CASTLE() ? '#8a8296' : '#4a4656';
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
    if (CASTLE()) return innerWall(p, tx, ty, e);
    if (SHIP()) return bulkhead(p, tx, ty, e);
    if (FAIR()) return canvasWall(p, tx, ty, e);
    if (SWAMP()) return shackWall(p, tx, ty, e);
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
    if (CASTLE()) return banquet(p);
    if (SHIP()) return galley(p);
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
    bare: { d: '#241a16', m: '#33251e', l: '#4a3628', h: '#c8642a' },
    swamp: { d: '#18221a', m: '#24321f', l: '#344628', h: '#6a7a4a' }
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
  /** Az árboc töve a fedélzeten: körben kötélkoszorú és kötélfogó szegek (maga az árboc és a vitorlák külön kép). */
  function mast(p, tx, ty) {
    deckPlanks(p, tx, ty, 'clean');
    p.disc(9, 11, 6, 'rgba(0,0,0,0.35)');
    p.disc(8, 10, 6, '#5e3c22'); p.disc(8, 10, 5, '#8a5f35');
    for (let a = 0; a < 10; a++) p.px(8 + Math.round(Math.cos(a * 0.63) * 5), 10 + Math.round(Math.sin(a * 0.63) * 5), '#c9b48a');
    p.disc(8, 10, 3, '#4a2e1a'); p.disc(8, 10, 2, '#6b4424');
    for (const x of [2, 13]) { p.rect(x, 4, 1, 3, '#c9b48a'); p.px(x, 3, '#8a5f35'); }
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
    if (THEME.trees === 'swamp') return swampTree(p, tx, ty);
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
    if (CASTLE()) return armor(p, tx, ty);
    if (SWAMP()) return reeds(p, tx, ty);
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
    if (CASTLE()) return fountain(p);
    if (SHIP()) return waterCask(p);
    if (FAIR()) return pedestal(p);
    if (SWAMP()) return totem(p);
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

  function lamp(p, tx, ty, onFloor) {
    if (CASTLE()) return candelabra(p, tx, ty, onFloor);
    if (FAIR() && onFloor) return fairLamp(p, tx, ty);
    if (SWAMP() && onFloor) return swampLamp(p, tx, ty);
    cobble(p, 0, 0);
    p.disc(8, 14, 2, '#55544f');
    p.rect(7, 5, 2, 10, '#2b2a2e');
    p.rect(5, 1, 6, 5, '#2b2a2e');
    p.rect(6, 2, 4, 3, '#f2d27a');
    p.px(6, 2, '#fff1c2');
  }

  function roof(p, tx, ty, kind, edges) {
    if (CASTLE()) return chamberTop(p, tx, edges, kind === 'K');
    if (SHIP()) return cabinTop(p, tx, edges, kind === 'K');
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
    if (CASTLE()) return chamberTop(p, tx, edges, false);
    if (SHIP()) return cabinTop(p, tx, edges, false);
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
    if (CASTLE()) return stoneFace(p, edges);
    if (SHIP()) return cabinWall(p, edges, false);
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
    if (CASTLE()) return gothicWindow(p, st, edges);
    if (SHIP()) return porthole(p, edges);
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
    if (CASTLE()) return gothicDoor(p, st, edges);
    if (SHIP()) return cabinDoor(p, st, edges);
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

  const IN_BASE = {
    plank: '#7a5634', plankDark: '#5e4127', plankLight: '#8c6640',
    paper: '#b9a27e', paperStripe: '#ab946f', beam: '#3b2a1c', wainscot: '#5a3d24',
    blanket: '#3f6fb0', blanketDark: '#2f5690', linen: '#ece0c4'
  };
  const IN = Object.assign({}, IN_BASE);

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

  /* ------------------------------------------------ a vámpírkastély belseje */

  /** Kőlapos padló: nagy, kopott lapok, itt-ott repedés, ritkán egy rég megszáradt vérfolt. */
  function castleFloor(p, tx, ty) {
    p.rect(0, 0, T, T, '#221e28');
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const sh = hash(tx * 2 + c, ty * 2 + r, 5);
        p.rect(c * 8, r * 8, 7, 7, sh < 0.3 ? '#37313f' : sh < 0.7 ? '#3d3746' : '#332d3a');
        p.rect(c * 8, r * 8, 7, 1, '#47404f');
        p.rect(c * 8, r * 8 + 6, 7, 1, '#2d2834');
      }
    }
    for (let i = 0; i < 4; i++) p.px(Math.floor(hash(tx, ty, i) * 15), Math.floor(hash(tx, ty, i + 20) * 15), '#2a2530');
    if (hash(tx, ty, 61) < 0.3) { const x = 2 + Math.floor(hash(tx, ty, 62) * 9); p.px(x, 3, '#26212c'); p.px(x + 1, 4, '#26212c'); p.px(x + 1, 5, '#26212c'); }
  }

  /** Apróság a padlón: koponya és csont, csonkig égett gyertya, rózsaszirmok, patkány, vércseppek. */
  function debris(p, tx, ty) {
    const v = hash(tx, ty, 13);
    if (v < 0.22) {
      p.disc(6, 8, 3, '#d8d0bc'); p.rect(4, 10, 5, 2, '#d8d0bc'); p.px(5, 8, '#1c1820'); p.px(7, 8, '#1c1820'); p.px(6, 11, '#8a8270');
      p.rect(9, 12, 5, 1, '#cfc6b0'); p.px(9, 11, '#cfc6b0'); p.px(13, 13, '#cfc6b0');
    } else if (v < 0.44) {
      p.rect(6, 9, 4, 4, '#3a3442'); p.rect(7, 6, 2, 4, '#e8dfc6'); p.px(6, 10, '#e8dfc6'); p.px(9, 11, '#e8dfc6');
      p.px(7, 5, '#ffd25a'); p.px(8, 4, '#fff1c2'); p.px(8, 5, '#f39a3a');
    } else if (v < 0.62) {
      for (let i = 0; i < 6; i++) { const x = 2 + Math.floor(hash(tx, ty, 20 + i) * 12), y = 2 + Math.floor(hash(tx, ty, 30 + i) * 12); p.rect(x, y, 2, 1, i % 2 ? '#8e1c2e' : '#b02a3e'); }
    } else if (v < 0.78) {
      p.rect(4, 9, 6, 3, '#4a4250'); p.rect(9, 8, 2, 2, '#4a4250'); p.px(10, 8, '#e88fb4'); p.px(11, 9, '#1c1820');
      p.rect(1, 11, 3, 1, '#6a5f70'); p.px(0, 12, '#6a5f70');
    } else {
      for (let i = 0; i < 5; i++) p.px(3 + Math.floor(hash(tx, ty, 40 + i) * 10), 3 + Math.floor(hash(tx, ty, 50 + i) * 10), '#7a1020');
      p.rect(6, 7, 3, 2, '#6a0f1c');
    }
  }

  /** Vörös szőnyeg aranyszegéllyel; ahol véget ér vagy kanyarodik, ott szegély. */
  function carpet(p, tx, ty, e) {
    castleFloor(p, tx, ty);
    const x0 = e.w ? 2 : 0, x1 = e.e ? T - 2 : T, y0 = e.n ? 2 : 0, y1 = e.s ? T - 2 : T;
    p.rect(x0, y0, x1 - x0, y1 - y0, '#741424');
    for (let y = y0 + 1; y < y1 - 1; y += 4) for (let x = x0 + 1; x < x1 - 1; x += 4) {
      const k = ((x >> 2) + (y >> 2)) % 2;
      p.px(x + 1, y, k ? '#8e2032' : '#5a0e1a'); p.px(x, y + 1, k ? '#8e2032' : '#5a0e1a'); p.px(x + 2, y + 1, k ? '#8e2032' : '#5a0e1a'); p.px(x + 1, y + 2, k ? '#8e2032' : '#5a0e1a');
    }
    const gold = '#c9a23a', goldD = '#7a5e1a';
    if (e.w) { p.rect(2, y0, 1, y1 - y0, gold); p.rect(3, y0, 1, y1 - y0, goldD); }
    if (e.e) { p.rect(T - 3, y0, 1, y1 - y0, gold); p.rect(T - 4, y0, 1, y1 - y0, goldD); }
    if (e.n) { p.rect(x0, 2, x1 - x0, 1, gold); p.rect(x0, 3, x1 - x0, 1, goldD); }
    if (e.s) { p.rect(x0, T - 3, x1 - x0, 1, gold); p.rect(x0, T - 4, x1 - x0, 1, goldD); }
  }

  /** A nagyterem sakktábla-márványa: fekete és csontfehér lapok erezettel. */
  function marble(p) {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const dark = (c + r) % 2 === 0, x = c * 8, y = r * 8;
        p.rect(x, y, 8, 8, dark ? '#1d1822' : '#5d5566');
        const v = dark ? '#2a2430' : '#6b6374';
        p.px(x + 1, y + 2, v); p.px(x + 2, y + 3, v); p.px(x + 3, y + 3, v); p.px(x + 4, y + 4, v); p.px(x + 5, y + 6, v);
        p.px(x, y, dark ? '#332c3a' : '#776f80');
        p.rect(x, y + 7, 8, 1, dark ? '#15111a' : '#4e4757');
      }
    }
  }

  /** Ciszterna: fekete-zöld, állott víz, körben kőperem. */
  function cistern(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#0d201d');
    for (let i = 0; i < 3; i++) {
      const x = Math.floor(hash(tx, ty, i) * 11), y = 2 + Math.floor(hash(tx, ty, i + 9) * 12);
      p.rect(x, y, 3 + (i % 2), 1, '#1a3a34');
    }
    if (hash(tx, ty, 4) < 0.25) p.px(4 + Math.floor(hash(tx, ty, 5) * 8), 6, '#3a6a5a');
    const rim = '#57505f', rimL = '#6f6878', rimD = '#2a2530';
    if (e.n) { p.rect(0, 0, T, 3, rim); p.rect(0, 0, T, 1, rimL); p.rect(0, 3, T, 1, rimD); }
    if (e.s) { p.rect(0, T - 3, T, 3, rim); p.rect(0, T - 3, T, 1, rimL); }
    if (e.w) { p.rect(0, 0, 3, T, rim); p.rect(0, 0, 1, T, rimL); p.rect(3, 0, 1, T, rimD); }
    if (e.e) { p.rect(T - 3, 0, 3, T, rim); p.rect(T - 1, 0, 1, T, rimD); }
  }

  /** Az oszlop talapzata (maga az oszlop külön kép, ami a csempe fölé magasodik: column). */
  function pillar(p, onMarble) {
    if (onMarble) marble(p); else castleFloor(p, 3, 5);
    p.rect(1, 9, 15, 7, 'rgba(8,4,12,0.5)');
    p.rect(1, 8, 14, 7, '#4a4354'); p.rect(1, 8, 14, 1, '#6e6679'); p.rect(1, 14, 14, 1, '#26212c');
    p.rect(2, 10, 12, 1, '#57505f');
  }

  /** Páncélos lovag a talapzatán, alabárddal és vörös címerkabáttal. */
  function armor(p, tx, ty) {
    castleFloor(p, tx, ty);
    p.rect(3, 13, 11, 3, 'rgba(8,4,12,0.5)');
    p.rect(3, 13, 10, 3, '#2a2530'); p.rect(3, 13, 10, 1, '#4a4354');
    p.rect(5, 9, 2, 4, '#7d838e'); p.rect(9, 9, 2, 4, '#7d838e');
    p.rect(4, 4, 8, 6, '#a3a9b4'); p.rect(4, 4, 1, 6, '#c9ced8'); p.rect(11, 4, 1, 6, '#6a707a');
    p.rect(6, 5, 4, 5, '#741424'); p.rect(7, 6, 2, 2, '#c9a23a');
    p.rect(3, 4, 1, 4, '#8a909a'); p.rect(12, 4, 1, 4, '#8a909a');
    p.rect(5, 0, 6, 4, '#b4bac4'); p.rect(5, 0, 1, 4, '#d4d9e2'); p.rect(6, 2, 4, 1, '#14121a');
    p.px(8, 0, '#c0443a'); p.px(9, 0, '#c0443a');
    p.rect(14, 1, 1, 13, '#5e4127'); p.rect(13, 0, 3, 2, '#c9ced8'); p.px(15, 2, '#c9ced8');
  }

  /** Szökőkút a nagyterem közepén — vérvörös vízzel. */
  function fountain(p) {
    marble(p);
    p.disc(9, 10, 7, 'rgba(8,4,12,0.45)');
    p.disc(8, 9, 7, '#57505f'); p.disc(8, 9, 6, '#7d7588');
    p.disc(8, 9, 5, '#5a0a16'); p.px(5, 8, '#9a1e30'); p.px(11, 11, '#7a1424'); p.px(6, 12, '#8e1c2e');
    p.rect(7, 3, 2, 7, '#8e8699'); p.rect(7, 3, 1, 7, '#a39bb0');
    p.disc(8, 3, 2, '#a39bb0');
    p.px(8, 1, '#b02a3e'); p.px(6, 4, '#b02a3e'); p.px(10, 5, '#9a1e30'); p.px(5, 6, '#9a1e30'); p.px(11, 7, '#b02a3e');
  }

  /** Állógyertyatartó: aranyozott szár, három gyertya (a fényét a játék adja hozzá). */
  function candelabra(p, tx, ty, onFloor) {
    if (onFloor) castleFloor(p, tx, ty); else marble(p);
    p.disc(8, 15, 3, 'rgba(8,4,12,0.5)');
    p.rect(5, 13, 6, 2, '#7a5e1a'); p.rect(7, 6, 2, 8, '#c9a23a'); p.rect(7, 6, 1, 8, '#e8c860');
    p.rect(3, 6, 10, 1, '#c9a23a'); p.rect(3, 4, 1, 2, '#c9a23a'); p.rect(12, 4, 1, 2, '#c9a23a');
    p.rect(3, 2, 1, 2, '#efe6cf'); p.rect(12, 2, 1, 2, '#efe6cf'); p.rect(7, 1, 2, 5, '#efe6cf');
    p.px(3, 1, '#ffd25a'); p.px(12, 1, '#ffd25a'); p.px(7, 0, '#fff1c2'); p.px(8, 0, '#ffd25a');
    p.px(4, 3, '#d8cfb8'); p.px(9, 3, '#d8cfb8');
  }

  /** Lakomaasztal vörös abrosszal: sült, serleg, gyertya, szőlő. */
  function banquet(p) {
    marble(p);
    p.rect(0, 13, T, 3, 'rgba(8,4,12,0.5)');
    p.rect(0, 5, T, 8, '#741424'); p.rect(0, 5, T, 1, '#9a2a3a'); p.rect(0, 11, T, 2, '#4e0a14');
    for (let x = 1; x < T; x += 3) p.px(x, 12, '#c9a23a');
    p.disc(4, 8, 2, '#d8d2c4'); p.rect(3, 7, 3, 2, '#9a5a24'); p.px(3, 7, '#c07a34');
    p.rect(9, 6, 2, 3, '#c9a23a'); p.px(9, 6, '#5a0a16'); p.px(10, 6, '#5a0a16'); p.px(10, 9, '#7a5e1a');
    p.px(12, 9, '#5a2a5e'); p.px(13, 9, '#5a2a5e'); p.px(12, 10, '#5a2a5e'); p.px(13, 8, '#3e9a5a');
    p.rect(14, 2, 1, 4, '#efe6cf'); p.px(14, 1, '#ffd25a');
  }

  /** Koporsó felülről: hatszögletű fedél ezüst kereszttel; van, amelyik résnyire nyitva, és kőszarkofág. */
  function coffin(p, tx, ty, v) {
    castleFloor(p, tx, ty);
    p.rect(4, 14, 10, 2, 'rgba(8,4,12,0.5)');
    if (v === 2) {
      p.rect(2, 1, 12, 14, '#5a5262'); p.rect(2, 1, 12, 1, '#7d7588'); p.rect(2, 14, 12, 1, '#2a2530');
      p.rect(4, 3, 8, 10, '#6e6679');
      p.disc(8, 5, 2, '#857d90'); p.rect(6, 7, 4, 5, '#857d90'); p.rect(7, 8, 2, 1, '#57505f'); p.px(8, 7, '#57505f');
      return;
    }
    const widthAt = y => (y < 4 ? 6 + (y - 1) * 1.5 : 10.5 - (y - 4) * 0.45);
    for (let y = 1; y < 15; y++) { const w = Math.round(widthAt(y)), x = Math.round(8 - w / 2); p.rect(x, y, w, 1, '#2a1610'); if (w > 2) p.rect(x + 1, y, w - 2, 1, '#4a2a1c'); }
    if (v === 1) {
      for (let y = 3; y < 13; y++) { const w = Math.round(widthAt(y)) - 4, x = Math.round(8 - w / 2); if (w > 0) p.rect(x, y, w, 1, '#5a0a16'); }
      p.rect(4, 6, 9, 1, '#4a2a1c'); p.px(6, 4, '#8e1c2e');
      return;
    }
    p.rect(7, 4, 2, 8, '#b8bec8'); p.rect(5, 6, 6, 2, '#b8bec8'); p.px(7, 4, '#e4e8ee');
  }

  /** Sírlap a kripta padlójában: vésett kereszt, repedés. */
  function tombSlab(p, tx, ty) {
    castleFloor(p, tx, ty);
    p.rect(2, 1, 12, 14, '#4a4354'); p.rect(2, 1, 12, 1, '#5e5669'); p.rect(2, 14, 12, 1, '#26212c');
    p.rect(7, 3, 2, 9, '#2f2a36'); p.rect(5, 5, 6, 2, '#2f2a36');
    p.px(11, 9, '#2f2a36'); p.px(10, 10, '#2f2a36'); p.px(11, 11, '#2f2a36'); p.px(4, 12, '#2f2a36');
  }

  /** Belső fal: felül sötét falkorona; ahol előtte szabad a padló, ott a kőfal homloka látszik — rajta zászló, fáklya vagy festmény. */
  function innerWall(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#17131c');
    for (let i = 0; i < 5; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 7) * T), '#211c27');
    if (e.n) p.rect(0, 0, T, 1, '#2e2836');
    if (e.w) p.rect(0, 0, 1, T, '#2a2431');
    if (e.e) p.rect(T - 1, 0, 1, T, '#0e0b12');
    if (!e.s) return;
    const top = 5;
    stoneFace(p, { w: e.w, e: e.e }, top);
    if (wallDecor(tx, ty) === 'window') {          // magas gótikus ablak: éjjel ezen süt be a hold
      p.rect(5, top, 6, 10, '#2a2530'); p.rect(6, top - 1, 4, 1, '#2a2530');
      p.rect(6, top + 1, 4, 8, '#2c3a62'); p.rect(7, top, 2, 1, '#2c3a62');
      p.rect(8, top + 1, 1, 8, '#2a2530'); p.rect(6, top + 4, 4, 1, '#2a2530');
      p.px(6, top + 2, '#8fa6d8'); p.px(9, top + 6, '#5a6ea8');
      return;
    }
    const v = hash(tx, ty, 23);
    if (v < 0.16) {                                  // címeres zászló
      p.rect(5, top, 6, 9, '#6a0f1c'); p.rect(5, top, 6, 1, '#c9a23a');
      p.px(5, top + 9, '#6a0f1c'); p.px(7, top + 9, '#6a0f1c'); p.px(10, top + 9, '#6a0f1c'); p.px(8, top + 9, '#6a0f1c');
      p.rect(7, top + 3, 2, 3, '#c9a23a'); p.px(6, top + 3, '#c9a23a'); p.px(9, top + 3, '#c9a23a');
    } else if (v < 0.3) {                            // fali fáklya
      p.rect(7, top + 5, 2, 4, '#5e4127'); p.rect(6, top + 4, 4, 1, '#3a3a40');
      p.rect(7, top + 2, 2, 2, '#f39a3a'); p.px(7, top + 1, '#ffd25a'); p.px(8, top, '#fff1c2');
    } else if (v < 0.42) {                           // ős portréja aranykeretben
      p.rect(4, top + 1, 8, 8, '#c9a23a'); p.rect(5, top + 2, 6, 6, '#2a1a22');
      p.disc(8, top + 4, 1, '#d8c8b8'); p.rect(6, top + 6, 4, 2, '#1a1418'); p.px(7, top + 4, '#8e1c2e'); p.px(9, top + 4, '#8e1c2e');
    }
  }

  /** A kastély falának homlokán melyik csempén van ablak (a holdfény miatt a játék is tudja). */
  function wallDecor(tx, ty) {
    if (ty === 1 && tx % 7 === 3) return 'window';   // a külső északi falon rendszeresen
    const v = hash(tx, ty, 23);
    return v >= 0.42 && v < 0.48 ? 'window' : null;
  }

  /** Titkos ajtó: a könyvtárban egy polc, amelyből egy vörös könyv kicsit kilóg; a kriptában egy repedt fal koponyával. */
  function secretDoor(p, tx, ty, shelf, e) {
    if (shelf) {
      bookshelf(p, tx, ty, e);
      p.rect(6, 6, 2, 4, '#b0141e'); p.px(6, 6, '#e0605a'); p.px(8, 6, '#14121a');
      return;
    }
    innerWall(p, tx, ty, e);
    p.disc(8, 8, 3, '#cfc6b0'); p.px(7, 8, '#14121a'); p.px(9, 8, '#14121a'); p.rect(7, 10, 3, 1, '#a8a090');
    p.px(3, 3, '#3a3442'); p.px(4, 4, '#3a3442'); p.px(4, 5, '#3a3442'); p.px(12, 12, '#3a3442'); p.px(13, 13, '#3a3442');
  }

  /** Holdfény-sáv: az ablaktól ferdén a padlóra hulló, elhalványuló fénycsík. */
  function moonbeamTexture() {
    const c = document.createElement('canvas');
    c.width = 48; c.height = 72;
    const ctx = c.getContext('2d');
    for (let y = 0; y < 72; y++) {
      const k = y / 72, a = Math.pow(1 - k, 0.7) * Math.min(1, y / 5);
      const x0 = 3 + y * 0.38, w = 13 + y * 0.16;
      const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x0, y, w, 1);
    }
    return c;
  }

  /** Kőfal homloka (a hálótermek elején és a belső falakon). */
  function stoneFace(p, edges, top) {
    const y0 = top || 0;
    p.rect(0, y0, T, T - y0, '#4a4354');
    for (let y = y0 + 3; y < T - 2; y += 4) {
      p.rect(0, y, T, 1, '#38323f');
      const off = ((y - y0) / 4) % 2 ? 4 : 0;
      for (let x = off; x < T; x += 8) p.rect(x, y - 3, 1, 3, '#38323f');
    }
    p.rect(0, y0, T, 1, '#625a6e');
    p.rect(0, T - 2, T, 2, '#26212c');
    if (edges.w) p.rect(0, y0, 1, T - y0, '#2a2530');
    if (edges.e) p.rect(T - 1, y0, 1, T - y0, '#2a2530');
  }

  /** A hálóterem teteje felülről: sötét falkorona, a kápolnánál lila palával. */
  function chamberTop(p, tx, edges, chapel) {
    p.rect(0, 0, T, T, chapel ? '#2a2034' : '#1c1822');
    for (let y = 2; y < T; y += 5) p.rect(0, y, T, 1, chapel ? '#231a2c' : '#17131c');
    for (let i = 0; i < 4; i++) p.px(Math.floor(hash(tx, i, 3) * T), Math.floor(hash(i, tx, 4) * T), chapel ? '#3a2e48' : '#26212c');
    if (edges.n) p.rect(0, 0, T, 2, chapel ? '#4a3a5e' : '#38323f');
    if (edges.w) p.rect(0, 0, 2, T, chapel ? '#3a2e48' : '#2e2836');
    if (edges.e) p.rect(T - 2, 0, 2, T, '#110e15');
    if (edges.s) { p.rect(0, T - 2, T, 2, '#0e0b12'); if (chapel) for (let x = 1; x < T; x += 4) p.px(x, T - 3, '#c9a23a'); }
  }

  function gothicWindow(p, st, edges) {
    stoneFace(p, edges);
    p.rect(3, 2, 10, 11, '#2a2530'); p.rect(4, 1, 8, 1, '#2a2530'); p.rect(6, 0, 4, 1, '#2a2530');
    p.rect(5, 4, 6, 7, '#1a2240'); p.rect(6, 3, 4, 1, '#1a2240');
    p.rect(7, 3, 2, 8, '#2a2530'); p.rect(5, 7, 6, 1, '#2a2530');
    p.rect(3, 3, 2, 9, '#6a0f1c'); p.rect(11, 3, 2, 9, '#6a0f1c'); p.px(4, 7, '#4e0a14'); p.px(11, 7, '#4e0a14');
    p.rect(3, 12, 10, 1, '#26212c');
  }

  function gothicDoor(p, st, edges) {
    stoneFace(p, edges);
    const wood = ['#3a2418', '#4a1418', '#2a2a1c', '#1e2238', '#2e1e34', '#3a1430'][st.door] || '#3a2418';
    p.rect(3, 2, 10, 14, '#2a2530'); p.rect(4, 1, 8, 1, '#2a2530'); p.rect(6, 0, 4, 1, '#2a2530');
    p.rect(4, 3, 8, 13, wood); p.rect(5, 2, 6, 1, wood); p.rect(7, 1, 2, 1, wood);
    p.rect(7, 2, 2, 14, 'rgba(0,0,0,0.3)');
    for (const y of [5, 11]) p.rect(4, y, 8, 1, '#5a5262');
    p.px(5, 5, '#8a8296'); p.px(10, 11, '#8a8296'); p.px(10, 9, '#c9a23a');
    if (st.wall === 6) { p.px(7, 7, '#9ee59a'); p.px(8, 7, '#9ee59a'); p.px(7, 8, '#6ac46a'); }   // az alkimista ajtaján zöldes jel
  }

  /** Könyvespolc elölről: színes könyvgerincek három polcon; az egymás melletti polcok összeérnek. */
  const BOOKS = ['#6a0f1c', '#2a3a6a', '#3a5a2a', '#5a2a5e', '#7a5e1a', '#2a2530', '#8a4a24', '#4a1418'];
  function bookshelf(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#3a2418');
    p.rect(0, 0, T, 2, '#5a3828'); p.rect(0, 0, T, 1, '#6e4632');
    for (let s = 0; s < 3; s++) {
      const y = 2 + s * 5;
      p.rect(1, y, 14, 4, '#140c08');
      let x = 1, i = 0;
      while (x < 15) {
        const w = 1 + Math.floor(hash(tx * 7 + i, ty + s, 3) * 2), h = 2 + Math.floor(hash(tx + i, ty * 5 + s, 4) * 2.2);
        const col = BOOKS[Math.floor(hash(tx + i * 3, ty + s * 7, 5) * BOOKS.length)];
        p.rect(x, y + 4 - h, Math.min(w, 15 - x), h, col);
        if (h > 2) p.px(x, y + 4 - h + 1, '#c9a23a');
        x += w + (hash(tx, i, s) < 0.12 ? 1 : 0); i++;
      }
      p.rect(0, y + 4, T, 1, '#5a3828');
    }
    if (e.w) p.rect(0, 0, 1, T, '#24160e');
    if (e.e) p.rect(T - 1, 0, 1, T, '#24160e');
    p.rect(0, T - 1, T, 1, '#1a100a');
  }

  /** A vámpírgróf trónja: magas, csúcsíves támla, bordó bársony, aranykeret, denevér a támlán. */
  function throne(p) {
    marble(p);
    p.rect(2, 13, 13, 3, 'rgba(8,4,12,0.5)');
    p.rect(3, 1, 10, 9, '#c9a23a'); p.rect(4, 0, 8, 1, '#c9a23a'); p.px(8, 0, '#e8c860'); p.px(7, 0, '#e8c860');
    p.rect(4, 2, 8, 7, '#5a0a16'); p.rect(5, 1, 6, 1, '#5a0a16');
    p.px(6, 4, '#14121a'); p.px(9, 4, '#14121a'); p.rect(7, 4, 2, 2, '#14121a'); p.px(5, 3, '#14121a'); p.px(10, 3, '#14121a');
    p.rect(3, 9, 10, 4, '#741424'); p.rect(3, 9, 10, 1, '#9a2a3a');
    p.rect(2, 8, 2, 6, '#c9a23a'); p.rect(12, 8, 2, 6, '#c9a23a'); p.px(2, 8, '#e8c860'); p.px(12, 8, '#e8c860');
    p.rect(3, 13, 2, 2, '#7a5e1a'); p.rect(11, 13, 2, 2, '#7a5e1a');
  }


  /* ------------------------------------------------------- a kalózhajó */

  const SHIP = () => !!THEME.ship;

  /**
   * A hajó oldala: kátrányos palánk, a fedélzet felé vastag korlát (karfa, baluszterek), kívül hab.
   * Ahol két szomszédos oldalon is tenger van, a sarok ferdén le van vágva — így íves a hajótest.
   */
  function shipHull(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#3a2416');
    for (let y = 1; y < T; y += 3) p.rect(0, y, T, 1, '#2a180e');
    for (let i = 0; i < 3; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 5) * T), '#5a3a22');
    const rail = (x, y, w, h) => { p.rect(x, y, w, h, '#7a4e28'); p.rect(x, y, w, 1, '#a06a38'); };
    if (!e.n) { rail(0, 0, T, 3); for (let x = 1; x < T; x += 4) p.px(x, 3, '#5a3a22'); }
    if (!e.s) { rail(0, T - 4, T, 3); p.rect(0, T - 1, T, 1, 'rgba(0,0,0,0.35)'); }
    if (!e.w) { p.rect(0, 0, 3, T, '#7a4e28'); p.rect(0, 0, 1, T, '#a06a38'); }
    if (!e.e) { p.rect(T - 3, 0, 3, T, '#7a4e28'); p.rect(T - 3, 0, 1, T, '#a06a38'); }
    const seaPx = (x, y) => { p.px(x, y, (x * 3 + y * 5) % 11 === 0 ? '#3f86b8' : '#2a6c9c'); };
    const cut = (inSea, edgeAt) => {
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (inSea(x, y)) seaPx(x, y);
      for (let i = 0; i < T; i++) { const [x, y] = edgeAt(i); p.px(x, y, '#e9f4fb'); }
    };
    if (e.n && e.e && !e.s && !e.w) cut((x, y) => x > y + 1, i => [Math.min(T - 1, i + 2), i]);
    else if (e.n && e.w && !e.s && !e.e) cut((x, y) => x + y < T - 2, i => [Math.max(0, T - 3 - i), i]);
    else if (e.s && e.e && !e.n && !e.w) cut((x, y) => x + y > T + 1, i => [Math.min(T - 1, T + 2 - i), i]);
    else if (e.s && e.w && !e.n && !e.e) cut((x, y) => y > x + 1, i => [i, Math.min(T - 1, i + 2)]);
    else {
      if (e.n) for (let i = 0; i < T; i += 2) p.px(i, 0, '#e9f4fb');
      if (e.s) for (let i = 1; i < T; i += 2) p.px(i, T - 1, '#e9f4fb');
      if (e.w) for (let i = 0; i < T; i += 2) p.px(0, i, '#e9f4fb');
      if (e.e) for (let i = 1; i < T; i += 2) p.px(T - 1, i, '#e9f4fb');
    }
  }

  /** Válaszfal a hajón: fölül sötét gerenda, ahol előtte szabad a fedélzet, ott lakkozott deszkahomlok. */
  function bulkhead(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#2a1a10');
    for (let x = 3; x < T; x += 5) p.rect(x, 0, 1, T, '#22150c');
    if (e.n) p.rect(0, 0, T, 1, '#4a2e1a');
    if (e.w) p.rect(0, 0, 1, T, '#3a2414');
    if (!e.s) return;
    const top = 5;
    p.rect(0, top, T, T - top, '#6b4424');
    for (let y = top + 2; y < T - 1; y += 3) p.rect(0, y, T, 1, '#563419');
    p.rect(0, top, T, 1, '#8a5a30'); p.rect(0, T - 2, T, 2, '#3a2414');
    if (e.w) p.rect(0, top, 1, T - top, '#3a2414');
    if (e.e) p.rect(T - 1, top, 1, T - top, '#3a2414');
    const v = hash(tx, ty, 31);
    if (v < 0.2) { p.disc(8, top + 5, 3, '#c9a23a'); p.disc(8, top + 5, 2, '#1c3a5a'); p.px(7, top + 4, '#8fb7e0'); }      // kerek hajóablak
    else if (v < 0.3) { p.disc(8, top + 5, 3, '#c9b48a'); p.disc(8, top + 5, 2, '#a8905e'); p.disc(8, top + 5, 1, '#c9b48a'); }   // feltekert kötél a kampón
  }

  /** Kabin teteje: világos deszkatető, rajta (néha) rácsos tetőablak; a szélén szegély. */
  function cabinTop(p, tx, edges, captain) {
    p.rect(0, 0, T, T, captain ? '#4a2418' : '#5e3c22');
    for (let x = 0; x < T; x += 4) p.rect(x, 0, 1, T, captain ? '#3a1a12' : '#4a2e1a');
    for (let i = 0; i < 3; i++) p.px((tx * 5 + i * 6) % T, (i * 7 + tx) % T, captain ? '#5e2e20' : '#7a5030');
    if (tx % 3 === 1 && !edges.s) { p.rect(4, 4, 8, 7, '#3a2414'); for (let x = 5; x < 12; x += 2) p.rect(x, 5, 1, 5, '#1a2a3a'); }
    if (edges.n) p.rect(0, 0, T, 2, captain ? '#c9a23a' : '#7a4e28');
    if (edges.w) p.rect(0, 0, 2, T, captain ? '#c9a23a' : '#7a4e28');
    if (edges.e) p.rect(T - 2, 0, 2, T, captain ? '#c9a23a' : '#3a2414');
    if (edges.s) { p.rect(0, T - 3, T, 3, '#2a1a10'); if (captain) for (let x = 1; x < T; x += 3) p.px(x, T - 3, '#c9a23a'); }
  }
  function cabinWall(p, edges, captain) {
    p.rect(0, 0, T, T, captain ? '#5a2a1c' : '#7a4e2a');
    for (let y = 2; y < T - 3; y += 3) p.rect(0, y, T, 1, captain ? '#46201a' : '#5e3a1e');
    p.rect(0, 0, T, 2, captain ? '#c9a23a' : '#4a2e1a');
    p.rect(0, T - 3, T, 3, '#3a2414'); p.rect(0, T - 3, T, 1, '#5a3a22');
    if (edges.w) p.rect(0, 0, 2, T - 3, '#3a2414');
    if (edges.e) p.rect(T - 2, 0, 2, T - 3, '#3a2414');
  }
  function porthole(p, edges) {
    cabinWall(p, edges, false);
    p.disc(8, 7, 4, '#c9a23a'); p.disc(8, 7, 3, '#8a6a20'); p.disc(8, 7, 2, '#1c3a5a');
    p.rect(6, 6, 6, 3, '#1c3a5a'); p.px(7, 6, '#8fb7e0');
    for (const [x, y] of [[4, 7], [12, 7], [8, 3], [8, 11]]) p.px(x, y, '#e8c860');
  }
  function cabinDoor(p, st, edges) {
    cabinWall(p, edges, false);
    p.rect(4, 3, 8, 13, '#3a2414');
    p.rect(5, 4, 6, 12, ['#6b4424', '#7a3a24', '#4a4a2a', '#2a3a4a', '#4a2a3a', '#5a2a4a'][st.door] || '#6b4424');
    for (const y of [6, 12]) p.rect(5, y, 6, 1, '#2b2a2e');
    p.px(10, 9, '#e8c860'); p.px(6, 6, '#5a5a60'); p.px(6, 12, '#5a5a60');
    if (st.wall === 6) { p.px(7, 8, '#9ee59a'); p.px(8, 8, '#9ee59a'); }
  }
  /** A kapitányi kajüt homloka: aranyszegélyes, ólomüveges tatablakok, kétszárnyú díszajtó. */
  function sternWindow(p, e) {
    cabinWall(p, e, true);
    p.rect(3, 3, 10, 9, '#c9a23a'); p.rect(4, 4, 8, 7, '#f2c76a');
    for (let x = 4; x < 12; x += 3) p.rect(x + 2, 4, 1, 7, '#5a2a1c');
    p.rect(4, 7, 8, 1, '#5a2a1c'); p.px(5, 5, '#fff1c2');
  }
  function captainDoor(p, e) {
    cabinWall(p, e, true);
    p.rect(3, 2, 10, 14, '#c9a23a'); p.rect(4, 3, 8, 13, '#4a1a14');
    p.rect(7, 3, 2, 13, '#c9a23a'); p.px(6, 9, '#f2d27a'); p.px(9, 9, '#f2d27a');
    p.disc(8, 1, 1, '#e0dcd0'); p.px(7, 1, '#14121a'); p.px(9, 1, '#14121a');
  }

  /** Kormánykerék: küllős fakerék a talapzaton. */
  function helm(p, tx, ty) {
    deckPlanks(p, tx, ty, 'clean');
    p.rect(5, 12, 6, 4, '#5a3a22'); p.rect(5, 12, 6, 1, '#7a4e28');
    p.disc(8, 7, 6, '#4a2e1a'); p.disc(8, 7, 5, '#8a5f35'); p.disc(8, 7, 4, '#4a2e1a'); p.disc(8, 7, 3, '#b07c48');
    p.disc(8, 7, 1, '#c9a23a');
    for (let a = 0; a < 8; a++) {
      const c = Math.cos(a * Math.PI / 4), s = Math.sin(a * Math.PI / 4);
      for (let r = 1; r <= 7; r++) p.px(8 + Math.round(c * r), 7 + Math.round(s * r), r > 5 ? '#c9a23a' : '#6b4424');
    }
  }
  /** Ládarakás: kötéllel átkötött rakomány. */
  function crates(p, tx, ty) {
    deckPlanks(p, tx, ty);
    p.rect(1, 13, 15, 3, 'rgba(0,0,0,0.35)');
    const box = (x, y, w, h) => { p.rect(x, y, w, h, '#8a6a40'); p.rect(x, y, w, 1, '#b08a58'); p.rect(x, y + h - 1, w, 1, '#5e4127'); p.rect(x, y, 1, h, '#6b4a2b'); p.rect(x + w - 1, y, 1, h, '#6b4a2b'); p.px(x + 1, y + 1, '#5e4127'); p.px(x + w - 2, y + h - 2, '#5e4127'); };
    box(1, 6, 8, 8); box(8, 7, 7, 7); box(4, 1, 7, 6);
    p.rect(0, 9, 16, 1, '#c9b48a'); p.rect(7, 1, 1, 13, '#c9b48a');
    if (hash(tx, ty, 2) < 0.5) { p.rect(10, 9, 3, 2, '#2b2a2e'); p.px(11, 9, '#e8e4d8'); }
  }
  /** Horgony a fedélzeten, mellette a lánc. */
  function anchor(p, tx, ty) {
    deckPlanks(p, tx, ty);
    const ir = '#3a3a42', irL = '#6a6a74';
    p.rect(7, 1, 2, 11, ir); p.rect(7, 1, 1, 11, irL); p.disc(8, 2, 2, ir); p.disc(8, 2, 1, '#9a8a70');
    p.rect(4, 4, 8, 1, ir);
    for (let x = 3; x <= 13; x++) { const y = 12 - Math.round(Math.sin((x - 3) / 10 * Math.PI) * 3); p.px(x, y, ir); p.px(x, y + 1, ir); }
    p.rect(2, 9, 2, 2, ir); p.rect(12, 9, 2, 2, ir);
    for (let i = 0; i < 6; i++) p.px(13 + (i % 2), 1 + i * 2, '#5a5a62');
  }
  /** A rakodónyílás rácsa: fakeret, alatta a sötét raktér (rá lehet lépni). */
  function grate(p, tx, ty) {
    p.rect(0, 0, T, T, '#3a2414');
    p.rect(1, 1, 14, 14, '#0e0a08');
    for (let i = 2; i < T - 1; i += 3) { p.rect(i, 1, 1, 14, '#6b4424'); p.rect(1, i, 14, 1, '#6b4424'); }
    p.rect(0, 0, T, 1, '#8a5a30');
  }
  /** Vizeshordó a főfedélzeten (a „kút”): nagy hordó állványon, csappal, merőkanállal. */
  function waterCask(p) {
    deckPlanks(p, 0, 0, 'clean');
    p.rect(2, 13, 13, 3, 'rgba(0,0,0,0.35)');
    p.rect(2, 11, 12, 3, '#4a2e1a');
    p.disc(8, 7, 6, '#3a3a40'); p.disc(8, 7, 5, '#8a5f35'); p.disc(8, 7, 4, '#6b4424');
    p.disc(8, 7, 3, '#1c3a5a'); p.px(7, 6, '#5a9fcc');
    p.rect(3, 5, 10, 1, '#3a3a40'); p.rect(3, 9, 10, 1, '#3a3a40');
    p.rect(13, 3, 1, 6, '#c9b48a'); p.disc(13, 9, 1, '#c9b48a');
  }
  /** A hajószakács pultja (a „pékbódé”): hordókon deszka, rajta hal, kenyér, rumosüveg. */
  function galley(p) {
    deckPlanks(p, 0, 0, 'clean');
    p.rect(1, 14, 14, 2, 'rgba(0,0,0,0.35)');
    p.disc(3, 12, 3, '#6b4424'); p.disc(13, 12, 3, '#6b4424');
    p.rect(0, 6, 16, 4, '#8a5f35'); p.rect(0, 6, 16, 1, '#b07c48');
    p.rect(2, 4, 5, 2, '#9ab0bc'); p.px(1, 5, '#6a8090'); p.px(6, 4, '#e8e4d8');
    p.rect(8, 4, 3, 2, '#d8a050'); p.px(9, 4, '#f0c878');
    p.rect(12, 1, 2, 5, '#3a6a2a'); p.rect(12, 0, 2, 1, '#c9b48a');
  }


  /* ------------------------------------------------------- vásár és mocsár */

  const FAIR = () => !!THEME.fair, SWAMP = () => !!THEME.swamp;

  /** A porond fűrészpora; a szélén piros-fehér palánk. */
  function sawdust(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#c9a868');
    for (let i = 0; i < 14; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 30) * T), i % 3 ? '#b8955a' : '#dcc088');
    const curb = (x, y, w, h, vert) => { for (let i = 0; i < (vert ? h : w); i += 4) p.rect(vert ? x : x + i, vert ? y + i : y, vert ? w : 4, vert ? 4 : h, (Math.floor(i / 4) + tx + ty) % 2 ? '#f2efe6' : '#c0443a'); };
    if (e.n) curb(0, 0, T, 3, false);
    if (e.s) curb(0, T - 3, T, 3, false);
    if (e.w) curb(0, 0, 3, T, true);
    if (e.e) curb(T - 3, 0, 3, T, true);
  }
  /** Sátorvászon: fölül csíkos, elöl csíkos homlok csipkés szegéllyel. */
  function canvasWall(p, tx, ty, e) {
    for (let x = 0; x < T; x += 4) p.rect(x, 0, 4, T, ((x >> 2) + tx) % 2 ? '#f2efe6' : '#b8322a');
    p.rect(0, 0, T, T, 'rgba(0,0,0,0.25)');
    if (!e.s) return;
    for (let x = 0; x < T; x += 4) p.rect(x, 4, 4, T - 4, ((x >> 2) + tx) % 2 ? '#f2efe6' : '#c0443a');
    p.rect(0, 4, T, 1, '#8a2a20');
    for (let x = 0; x < T; x += 4) p.disc(x + 2, 6, 2, '#e8c860');
    p.rect(0, T - 1, T, 1, 'rgba(0,0,0,0.35)');
  }
  /** Tükörfal: aranykeretes tükör, benne halvány tükörkép és csillanás. */
  function mirrorWall(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#3a3442');
    p.rect(1, 1, T - 2, T - 2, '#8a96aa');
    if (e.n) p.rect(0, 0, T, 1, '#c9a23a');
    if (!e.s) { p.px(4 + (tx % 6), 5, '#e8f0ff'); return; }
    p.rect(1, 4, T - 2, T - 5, '#9fb2cc');
    for (let y = 4; y < T - 1; y++) p.rect(1, y, T - 2, 1, y % 3 ? '#a8bad2' : '#94a8c4');
    for (let i = 0; i < 4; i++) p.px(3 + i + (tx % 5), 6 + i * 2, '#f2f6ff');
    p.rect(0, 3, T, 1, '#c9a23a'); p.rect(0, 3, 1, T - 3, '#c9a23a'); p.rect(T - 1, 3, 1, T - 3, '#8a6a20'); p.rect(0, T - 1, T, 1, '#8a6a20');
  }
  /** Vásári bódé: tarka, csíkos ponyva, pult a portékával (céllövölde, vattacukor, jóslás…). */
  function boothTile(p, tx, ty) {
    grass(p, tx, ty);
    const pal = [['#c0443a', '#f2efe6'], ['#3f78c4', '#f3d36b'], ['#3e9a5a', '#f2efe6'], ['#8a55c4', '#f3d36b']][Math.floor(tx / 5) % 4];
    p.rect(0, 14, T, 2, 'rgba(0,0,0,0.3)');
    p.rect(1, 4, 1, 10, '#5e4127'); p.rect(14, 4, 1, 10, '#5e4127');
    for (let x = 0; x < T; x += 2) p.rect(x, 0, 2, 5, (x / 2) % 2 ? pal[1] : pal[0]);
    for (let x = 0; x < T; x += 4) p.disc(x + 2, 5, 1, pal[0]);
    p.rect(0, 9, T, 5, '#8a5f35'); p.rect(0, 9, T, 1, '#b07c48');
    const k = (tx * 7 + ty) % 4;
    if (k === 0) { for (const x of [3, 7, 11]) { p.disc(x, 7, 2, '#f2efe6'); p.px(x, 7, '#c0443a'); } }                 // céltáblák
    else if (k === 1) { p.disc(5, 6, 3, '#f7b7d2'); p.disc(11, 6, 3, '#bfe3ff'); p.rect(5, 8, 1, 2, '#f2efe6'); p.rect(11, 8, 1, 2, '#f2efe6'); }   // vattacukor
    else if (k === 2) { p.disc(8, 6, 3, '#9fd0ff'); p.px(7, 5, '#ffffff'); p.rect(6, 8, 5, 1, '#5a2a5e'); }                // jósgömb
    else { for (const [x, c] of [[3, '#e0524b'], [6, '#f3d36b'], [9, '#3f78c4'], [12, '#3e9a5a']]) p.rect(x, 6, 2, 3, c); } // nyeremények
  }
  /** A porond közepén: csíkos dob alakú talapzat, tetején csillag. */
  function pedestal(p) {
    sawdust(p, 0, 0, {});
    p.disc(9, 11, 6, 'rgba(0,0,0,0.3)');
    p.disc(8, 10, 6, '#c0443a'); p.disc(8, 9, 6, '#e8c860'); p.disc(8, 9, 5, '#c0443a');
    for (let a = 0; a < 8; a += 2) p.px(8 + Math.round(Math.cos(a * Math.PI / 4) * 4), 9 + Math.round(Math.sin(a * Math.PI / 4) * 4), '#f2efe6');
    p.rect(7, 6, 3, 3, '#f3d36b'); p.px(8, 5, '#f3d36b'); p.px(6, 7, '#f3d36b'); p.px(10, 7, '#f3d36b');
  }
  /** Vásári lámpaoszlop: csíkos rúd, tetején színes lámpa (közte égősor feszül). */
  function fairLamp(p, tx, ty) {
    grass(p, tx, ty);
    p.disc(8, 15, 2, 'rgba(0,0,0,0.3)');
    for (let y = 5; y < 15; y += 2) p.rect(7, y, 2, 2, (y >> 1) % 2 ? '#f2efe6' : '#c0443a');
    p.rect(5, 1, 6, 5, '#2b2a2e'); p.rect(6, 2, 4, 3, '#ffd25a'); p.px(6, 2, '#fff1c2');
  }
  /** Vásári apróság a fűben: pattogatott kukorica, konfetti, jegy, lufi. */
  function fairLitter(p, tx, ty) {
    const v = hash(tx, ty, 13);
    if (v < 0.3) { for (let i = 0; i < 5; i++) p.disc(3 + Math.floor(hash(tx, ty, 20 + i) * 10), 3 + Math.floor(hash(tx, ty, 30 + i) * 10), 1, '#f6efcf'); }
    else if (v < 0.6) { const c = ['#e0524b', '#f3d36b', '#3f78c4', '#3e9a5a', '#e88fb4']; for (let i = 0; i < 8; i++) p.px(1 + Math.floor(hash(tx, ty, 40 + i) * 14), 1 + Math.floor(hash(tx, ty, 50 + i) * 14), c[i % c.length]); }
    else if (v < 0.8) { p.rect(5, 7, 6, 3, '#f3d36b'); p.rect(5, 7, 1, 3, '#c0443a'); p.px(8, 8, '#8a6a20'); }
    else { p.disc(8, 5, 3, '#e0524b'); p.px(7, 4, '#ffb0a8'); for (let y = 8; y < 14; y++) p.px(8 + (y % 2), y, '#d8d2c4'); }
  }
  /** A nagy tárgyak (óriáskerék, körhinta, cirkuszkocsi) talpa: fű, rajta árnyék. */
  function propFoot(p, tx, ty) { grass(p, tx, ty); p.rect(0, 2, T, 12, 'rgba(0,0,0,0.22)'); }

  /** Mocsárvíz: fekete-zöld, békalencse, néha tavirózsa; a parton iszap. */
  function swampWater(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#1c271a');
    for (let i = 0; i < 5; i++) p.px(Math.floor(hash(tx, ty, i) * T), Math.floor(hash(tx, ty, i + 9) * T), i % 2 ? '#3a5a2a' : '#2a3c22');
    p.rect(Math.floor(hash(tx, ty, 3) * 10), 3 + Math.floor(hash(tx, ty, 4) * 10), 4, 1, '#26361f');
    if (hash(tx, ty, 7) < 0.14) {
      const x = 4 + Math.floor(hash(tx, ty, 8) * 8), y = 4 + Math.floor(hash(tx, ty, 9) * 8);
      p.disc(x, y, 3, '#3e6a2e'); p.px(x + 2, y, '#1c271a'); p.px(x + 3, y, '#1c271a'); p.px(x - 1, y - 1, '#5a8a3e');
      if (hash(tx, ty, 10) < 0.4) { p.px(x, y - 1, '#f2b8d0'); p.px(x - 1, y, '#f2b8d0'); p.px(x, y, '#f3d36b'); }
    }
    const mud = side => {
      for (let i = 0; i < T; i++) {
        const d = 2 + Math.floor(hash(tx * 7 + i, ty, side) * 2);
        if (side === 1) { p.rect(i, 0, 1, d, '#3a3020'); p.px(i, d, '#2a2416'); }
        if (side === 2) { p.rect(i, T - d, 1, d, '#3a3020'); }
        if (side === 3) { p.rect(0, i, d, 1, '#3a3020'); }
        if (side === 4) { p.rect(T - d, i, d, 1, '#3a3020'); }
      }
    };
    if (e.n) mud(1); if (e.s) mud(2); if (e.w) mud(3); if (e.e) mud(4);
  }
  /** Mohos palló a mocsár fölött, cölöpökkel. */
  function swampBoards(p, tx, ty, vert) {
    p.rect(0, 0, T, T, '#1c271a');
    if (vert) {
      p.rect(2, 0, 12, T, '#5e5444');
      for (let y = 0; y < T; y += 4) { p.rect(2, y + 3, 12, 1, '#3e3628'); p.px(4 + (y % 7), y + 1, '#7a6e58'); }
      p.rect(1, 0, 1, T, '#2a2418'); p.rect(14, 0, 1, T, '#2a2418');
      if (hash(tx, ty, 1) < 0.5) { p.rect(1, 6, 2, 3, '#3a3020'); p.rect(13, 11, 2, 3, '#3a3020'); }
    } else {
      p.rect(0, 2, T, 12, '#5e5444');
      for (let x = 0; x < T; x += 4) { p.rect(x + 3, 2, 1, 12, '#3e3628'); p.px(x + 1, 4 + (x % 7), '#7a6e58'); }
      p.rect(0, 1, T, 1, '#2a2418'); p.rect(0, 14, T, 1, '#2a2418');
    }
    if (hash(tx, ty, 5) < 0.4) { p.px(5, 7, '#4a6a2a'); p.px(6, 7, '#4a6a2a'); p.px(6, 8, '#3a5a22'); }   // moha
  }
  /** Görbe, korhadt fa, lelógó mohával. */
  function swampTree(p, tx, ty) {
    grass(p, tx, ty);
    p.disc(9, 13, 5, 'rgba(0,0,0,0.35)');
    p.rect(7, 7, 3, 8, '#3a2e22'); p.px(6, 14, '#3a2e22'); p.px(10, 14, '#3a2e22');
    for (let i = 0; i < 6; i++) { p.px(8 - i, 7 - Math.floor(i / 2), '#3a2e22'); p.px(9 + i, 6 - Math.floor(i / 2), '#3a2e22'); }
    p.disc(8, 4, 4, '#2e3c22'); p.disc(6, 3, 2, '#3e5030');
    for (const x of [3, 6, 11, 13]) for (let y = 4; y < 4 + 3 + (x % 3); y++) p.px(x, y, '#6a7a4a');
  }
  /** Gyékény a vízparton. */
  function reeds(p, tx, ty) {
    grass(p, tx, ty);
    for (let i = 0; i < 7; i++) {
      const x = 1 + Math.floor(hash(tx, ty, i) * 13), h = 6 + Math.floor(hash(tx, ty, i + 9) * 6);
      p.rect(x, T - h, 1, h, '#5a7a3a');
      if (i % 2) { p.rect(x, T - h - 3, 1, 3, '#6a3a1e'); p.px(x, T - h - 4, '#5a7a3a'); }
    }
  }
  /** Deszkafal (mocsári kunyhó): elöl szürkült, függőleges deszkák. */
  function shackWall(p, tx, ty, e) {
    p.rect(0, 0, T, T, '#2a241a');
    if (!e.s) return;
    p.rect(0, 4, T, T - 4, '#5e5444');
    for (let x = 0; x < T; x += 3) p.rect(x, 4, 1, T - 4, '#3e3628');
    p.rect(0, 4, T, 1, '#7a6e58'); p.rect(0, T - 1, T, 1, '#2a2418');
    if (hash(tx, ty, 2) < 0.25) { p.rect(5, 7, 5, 4, '#1a1a14'); p.rect(5, 7, 5, 1, '#7a6e58'); p.px(6, 8, '#f3d36b'); }
  }
  /** A sámán totemje a cölöpemelvény közepén. */
  function totem(p) {
    deckPlanks(p, 0, 0, 'clean');
    p.disc(9, 14, 4, 'rgba(0,0,0,0.35)');
    p.rect(5, 1, 6, 14, '#6b4a2b'); p.rect(5, 1, 1, 14, '#8a6a40');
    p.rect(5, 2, 6, 1, '#3a2a1c'); p.px(6, 4, '#f2efe6'); p.px(9, 4, '#f2efe6'); p.rect(7, 6, 2, 1, '#c0443a');
    p.rect(5, 8, 6, 1, '#3a2a1c'); p.px(6, 10, '#3e9a5a'); p.px(9, 10, '#3e9a5a'); p.rect(6, 12, 4, 1, '#f3d36b');
    p.rect(2, 3, 3, 2, '#8a6a40'); p.rect(11, 3, 3, 2, '#8a6a40');
    p.disc(8, 0, 2, '#e8e4d8'); p.px(7, 0, '#1c1a20'); p.px(9, 0, '#1c1a20');
  }
  /** Lámpás egy görbe boton (mocsár). */
  function swampLamp(p, tx, ty) {
    grass(p, tx, ty);
    p.rect(7, 4, 1, 11, '#4a3a28'); p.px(8, 4, '#4a3a28'); p.px(9, 4, '#4a3a28'); p.px(10, 5, '#4a3a28');
    p.rect(9, 6, 3, 4, '#2b2a2e'); p.rect(10, 7, 1, 2, '#9fe0a0');
  }
  /** Apróság a mocsárban: gomba, csont, béka, pocsolya. */
  function swampLitter(p, tx, ty) {
    const v = hash(tx, ty, 13);
    if (v < 0.35) { for (let i = 0; i < 3; i++) { const x = 3 + i * 4, y = 7 + (i % 2) * 3; p.rect(x, y + 2, 1, 2, '#d8d0bc'); p.rect(x - 1, y, 3, 2, i % 2 ? '#c0443a' : '#a89070'); } }
    else if (v < 0.6) { p.rect(4, 9, 7, 1, '#cfc6b0'); p.px(3, 8, '#cfc6b0'); p.px(11, 10, '#cfc6b0'); }
    else if (v < 0.8) { p.disc(8, 9, 2, '#4a7a2a'); p.px(7, 8, '#f3d36b'); p.px(9, 8, '#f3d36b'); p.rect(5, 11, 2, 1, '#4a7a2a'); p.rect(10, 11, 2, 1, '#4a7a2a'); }
    else { p.disc(8, 9, 3, '#2a3a2a'); p.px(7, 8, '#4a6a6a'); }
  }

  /* --------------------------------------------- tetők és nagy díszek */

  /** Tető a megadott méretben: cirkuszsátor, sátor, nádtető, kabin, kapitányi kajüt. */
  function roofTexture(kind, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const p = painter(ctx, 0, 0);
    if (kind === 'bigtop') {
      const cx = w / 2, cy = h / 2, R = Math.hypot(cx, cy);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = Math.atan2(y - cy, x - cx), d = Math.hypot(x - cx, y - cy) / R;
        const stripe = Math.floor((a + Math.PI) / (Math.PI / 12)) % 2;
        const shade = 1 - d * 0.25;
        const base = stripe ? [242, 239, 230] : [192, 52, 44];
        ctx.fillStyle = 'rgb(' + base.map(v => Math.round(v * shade)).join(',') + ')';
        ctx.fillRect(x, y, 1, 1);
      }
      for (let x = 0; x < w; x += 8) { p.disc(x + 4, h - 3, 4, '#e8c860'); p.disc(x + 4, 2, 3, '#e8c860'); }
      for (let y = 0; y < h; y += 8) { p.disc(2, y + 4, 3, '#e8c860'); p.disc(w - 3, y + 4, 3, '#e8c860'); }
      p.disc(cx, cy, 5, '#8a6a20'); p.disc(cx, cy, 3, '#e8c860');
      p.rect(cx, cy - 22, 2, 22, '#5e4127'); p.rect(cx + 2, cy - 22, 10, 6, '#3f78c4'); p.rect(cx + 2, cy - 22, 10, 1, '#6a9ad8');
    } else if (kind === 'tent') {
      for (let x = 0; x < w; x += 6) p.rect(x, 0, 6, h, (x / 6) % 2 ? '#f3d36b' : '#6a3a9a');
      p.rect(0, Math.floor(h / 2) - 1, w, 3, '#3a1a5a');
      for (let x = 0; x < w; x += 6) p.disc(x + 3, h - 3, 3, '#3a1a5a');
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, Math.floor(h / 2) + 2, w, Math.ceil(h / 2) - 2);
      p.rect(Math.floor(w / 2) - 44, 6, 88, 12, '#2a1a3a'); p.rect(Math.floor(w / 2) - 43, 7, 86, 10, '#c9a23a');
      ctx.fillStyle = '#2a1a3a'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TÜKÖRLABIRINTUS', w / 2, 14.5);
    } else if (kind === 'hut') {
      p.rect(0, 0, w, h, '#8a7440');
      for (let x = 0; x < w; x++) for (let y = (x * 5) % 4; y < h; y += 3 + ((x * 7) % 4)) p.rect(x, y, 1, 2, x % 2 ? '#6e5a30' : '#a08a52');
      for (let i = 0; i < 9; i++) p.rect(Math.floor(hash(i, w, 1) * (w - 6)), Math.floor(hash(i, h, 2) * (h - 4)), 6, 3, '#4a5a2a');
      p.rect(0, Math.floor(h / 2) - 1, w, 2, '#5a4a28');
      p.rect(0, h - 4, w, 4, '#5a4a28'); for (let x = 0; x < w; x += 2) p.px(x, h - 1, '#3a3018');
    } else {
      const cap = kind === 'captain';
      p.rect(0, 0, w, h, cap ? '#4a2418' : '#5e3c22');
      for (let y = 0; y < h; y += 4) { p.rect(0, y + 3, w, 1, cap ? '#3a1a12' : '#4a2e1a'); if (hash(y, w, 3) < 0.5) p.rect(Math.floor(hash(y, h, 4) * w), y, 1, 3, cap ? '#3a1a12' : '#4a2e1a'); }
      p.rect(0, 0, w, 3, cap ? '#c9a23a' : '#7a4e28'); p.rect(0, h - 4, w, 4, '#2a1a10');
      p.rect(0, 0, 3, h, cap ? '#c9a23a' : '#7a4e28'); p.rect(w - 3, 0, 3, h, cap ? '#c9a23a' : '#3a2414');
      const sx = Math.floor(w / 2) - 6, sy = Math.floor(h / 2) - 5;
      p.rect(sx, sy, 12, 10, '#3a2414'); for (let x = sx + 1; x < sx + 12; x += 2) p.rect(x, sy + 1, 1, 8, '#1a2a3a');
      if (cap) { p.disc(8, 8, 3, '#c9a23a'); p.disc(8, 8, 2, '#ffd25a'); }
    }
    return c;
  }

  /** Óriáskerék: a kerék (forog) és a lábak külön, a kabinok egyenként. */
  function wheelTextures() {
    const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(painter(c.getContext('2d'), 0, 0), c.getContext('2d')); return c; };
    const R = 50;
    return {
      wheelRing: mk(R * 2 + 4, R * 2 + 4, (p, ctx) => {
        const cx = R + 2, cy = R + 2;
        ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R - 2, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#a8a294'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R - 9, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (R - 2), cy + Math.sin(a) * (R - 2)); ctx.stroke(); }
        for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; p.rect(Math.round(cx + Math.cos(a) * (R - 2)) - 1, Math.round(cy + Math.sin(a) * (R - 2)) - 1, 2, 2, ['#e0524b', '#f3d36b', '#3f78c4', '#3e9a5a'][i % 4]); }
        p.disc(cx, cy, 4, '#5a5a62'); p.disc(cx, cy, 2, '#c9a23a');
      }),
      wheelLegs: mk(84, 70, (p, ctx) => {
        ctx.strokeStyle = '#7a7a84'; ctx.lineWidth = 3;
        for (const [x0, x1] of [[6, 42], [78, 42]]) { ctx.beginPath(); ctx.moveTo(x0, 70); ctx.lineTo(x1, 4); ctx.stroke(); }
        ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(20, 46); ctx.lineTo(64, 46); ctx.stroke();
        p.rect(0, 64, 84, 6, '#5a5a62');
      }),
      gondola: mk(10, 10, p => { p.rect(4, 0, 2, 3, '#5a5a62'); p.rect(1, 3, 8, 6, '#e8e4d8'); p.rect(1, 3, 8, 2, '#c0443a'); p.rect(2, 5, 6, 2, '#2a3a5a'); }),
      carouselTop: mk(84, 84, (p, ctx) => {
        const cx = 42, cy = 42;
        for (let y = 0; y < 84; y++) for (let x = 0; x < 84; x++) {
          const d = Math.hypot(x - cx, y - cy); if (d > 40) continue;
          const a = Math.atan2(y - cy, x - cx), s = Math.floor((a + Math.PI) / (Math.PI / 8)) % 2;
          ctx.fillStyle = s ? '#f3d36b' : '#3f78c4'; ctx.fillRect(x, y, 1, 1);
        }
        for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; p.disc(Math.round(cx + Math.cos(a) * 39), Math.round(cy + Math.sin(a) * 39), 3, '#c0443a'); }
        p.disc(cx, cy, 5, '#e8c860'); p.disc(cx, cy, 2, '#c0443a');
      }),
      carouselBase: mk(84, 40, (p, ctx) => {
        ctx.fillStyle = '#8a5f35'; ctx.beginPath(); ctx.ellipse(42, 26, 40, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b07c48'; ctx.beginPath(); ctx.ellipse(42, 24, 40, 12, 0, 0, Math.PI * 2); ctx.fill();
        for (const [x, c] of [[14, '#f2efe6'], [30, '#3a2a1c'], [54, '#f2efe6'], [70, '#c9a26a']]) {
          p.rect(x + 3, 0, 1, 24, '#e8c860');
          p.rect(x, 14, 8, 4, c); p.rect(x + 6, 11, 2, 4, c); p.rect(x + 1, 18, 1, 3, c); p.rect(x + 6, 18, 1, 3, c);
        }
      }),
      caravan0: caravanTexture('#c0443a', '#f3d36b'),
      caravan1: caravanTexture('#3f78c4', '#f2efe6'),
      caravan2: caravanTexture('#3e9a5a', '#f3d36b'),
      caravan3: caravanTexture('#8a55c4', '#f2efe6'),
      caravan4: caravanTexture('#d29a2e', '#c0443a')
    };
  }
  function caravanTexture(body, trim) {
    const c = document.createElement('canvas');
    c.width = 34; c.height = 30;
    const p = painter(c.getContext('2d'), 0, 0);
    p.rect(2, 26, 30, 4, 'rgba(0,0,0,0.3)');
    p.rect(2, 4, 30, 20, body); p.rect(2, 4, 30, 2, trim);
    for (let x = 2; x < 32; x += 4) p.rect(x, 0, 4, 5, (x / 4) % 2 ? trim : '#5e4127');
    p.rect(5, 9, 7, 6, '#2a3a5a'); p.rect(5, 9, 7, 1, trim); p.px(6, 10, '#9fd0ff');
    p.rect(22, 10, 6, 14, '#5e4127'); p.px(26, 17, trim);
    for (let x = 4; x < 30; x += 6) p.px(x, 20, trim);
    for (const x of [8, 26]) { p.disc(x, 25, 4, '#3a2a1c'); p.disc(x, 25, 3, '#8a5f35'); p.disc(x, 25, 1, '#3a2a1c'); }
    return c;
  }


  /* ----------------------------------------------- a Holdkóros Fogadó (hub) */

  /** Söntéspult elölről: vastag fa pult, rajta korsók, gyertya. */
  function barCounter(p, tx) {
    floor(p, tx % 3);
    p.rect(0, 2, T, 14, '#5a3420'); p.rect(0, 2, T, 3, '#8a5a30'); p.rect(0, 2, T, 1, '#a8774a');
    for (let x = 1; x < T; x += 5) p.rect(x, 6, 1, 9, '#46281a');
    p.rect(0, 14, T, 2, '#2a180e');
    const k = tx % 4;
    if (k === 0) { p.rect(4, 0, 4, 4, '#d8d2c4'); p.rect(4, 0, 4, 1, '#f6efe0'); p.rect(8, 1, 1, 2, '#d8d2c4'); }
    else if (k === 1) { p.rect(6, -1, 2, 4, '#3a6a2a'); p.rect(6, -1, 2, 1, '#c9b48a'); }
    else if (k === 2) { p.rect(5, 0, 1, 3, '#efe6cf'); p.px(5, -1, '#ffd25a'); p.rect(9, 1, 4, 2, '#c9a23a'); }
  }
  /** Ketrec a kisállatboltban, benne egy állatkával (macska, kutya, denevér, holló, béka, sárkány). */
  function petCage(p, tx) {
    floor(p, tx % 3);
    p.rect(1, 2, 14, 13, '#2a1a10'); p.rect(2, 3, 12, 11, '#3a2a1c');
    const kind = 1 + (tx % 6);
    p.rect(1, 13, 14, 2, '#5a3a22');
    const col = ['#1c1a20', '#b07c48', '#3a3040', '#14121a', '#4a8a2a', '#3e9a5a'][kind - 1];
    p.rect(5, 8, 6, 4, col); p.rect(6, 6, 4, 3, col); p.px(7, 7, '#f3d36b'); p.px(9, 7, '#f3d36b');
    for (let x = 2; x < 14; x += 2) p.rect(x, 3, 1, 10, '#c9a23a');
    p.rect(1, 2, 14, 1, '#e8c860');
  }
  /** Álló tükör aranykeretben (a ruhatár). */
  function standMirror(p) {
    floor(p, 1);
    p.rect(3, 14, 10, 2, '#2a1a10');
    p.rect(3, 0, 10, 14, '#c9a23a'); p.rect(4, 1, 8, 12, '#9fb2cc');
    for (let i = 0; i < 5; i++) p.px(5 + i, 3 + i, '#f2f6ff');
    p.rect(4, 7, 8, 1, '#a8bad2');
  }
  /** Ruhaállvány: fogason lógó ingek, kalap a tetején. */
  function clothesRack(p, tx) {
    floor(p, 2);
    p.rect(2, 1, 1, 14, '#5e4127'); p.rect(13, 1, 1, 14, '#5e4127'); p.rect(2, 1, 12, 1, '#8a5f35');
    const cols = [['#c0443a', '#3f78c4', '#3e9a5a'], ['#8a55c4', '#d29a2e', '#2fa3a0']][tx % 2];
    cols.forEach((c, i) => { p.rect(3 + i * 4, 2, 3, 8, c); p.rect(3 + i * 4, 2, 3, 1, '#2b2a2e'); });
    p.rect(2, 14, 12, 2, '#3a2a1c');
  }
  /** A csapatok hirdetőtáblája: papírok, rajzszögek, egy farkasos plakát. */
  function partyBoard(p) {
    floor(p, 0);
    p.rect(2, 4, 2, 12, '#5e4127'); p.rect(12, 4, 2, 12, '#5e4127');
    p.rect(0, 1, 16, 11, '#7a5434'); p.rect(1, 2, 14, 9, '#a07a50');
    p.rect(2, 3, 5, 6, '#efe6cf'); p.rect(8, 3, 6, 4, '#f2ead6'); p.rect(9, 7, 4, 3, '#e8dcc0');
    p.px(4, 3, '#c0443a'); p.px(11, 3, '#3f78c4'); p.px(10, 7, '#3e9a5a');
    p.rect(3, 5, 3, 1, '#8a8070'); p.rect(3, 7, 2, 1, '#8a8070'); p.px(10, 5, '#5a5a62'); p.px(11, 4, '#5a5a62');
  }
  /** A kijárat: kétszárnyú ajtó, mögüle holdfény szűrődik ki — innen indulsz játszani. */
  function exitDoor(p) {
    p.rect(0, 0, T, T, '#1a2240');
    p.rect(0, 0, T, 2, '#3b2a1c');
    p.rect(1, 2, 6, 14, '#5a3420'); p.rect(9, 2, 6, 14, '#5a3420');
    p.rect(7, 2, 2, 14, '#9fc0ff');
    for (const x of [1, 9]) { p.rect(x, 6, 6, 1, '#2b2a2e'); p.rect(x, 12, 6, 1, '#2b2a2e'); }
    p.px(6, 9, '#e8c860'); p.px(9, 9, '#e8c860');
  }
  /** Szőnyeg (járható): bordó, aranyszegéllyel. */
  function hubRug(p, tx, ty, e) {
    floor(p, (tx + ty) % 3);
    const x0 = e.w ? 1 : 0, x1 = e.e ? T - 1 : T, y0 = e.n ? 1 : 0, y1 = e.s ? T - 1 : T;
    p.rect(x0, y0, x1 - x0, y1 - y0, '#7a1c24');
    for (let y = y0 + 2; y < y1 - 1; y += 4) for (let x = x0 + 2; x < x1 - 1; x += 4) p.px(x, y, '#a83a40');
    if (e.w) p.rect(1, y0, 1, y1 - y0, '#c9a23a');
    if (e.e) p.rect(T - 2, y0, 1, y1 - y0, '#c9a23a');
    if (e.n) p.rect(x0, 1, x1 - x0, 1, '#c9a23a');
    if (e.s) p.rect(x0, T - 2, x1 - x0, 1, '#c9a23a');
  }
  function hubBarrel(p) {
    floor(p, 1);
    p.disc(9, 11, 6, 'rgba(0,0,0,0.3)');
    p.rect(3, 2, 10, 13, '#7a4f2a'); p.rect(3, 2, 10, 2, '#9a6a3a');
    for (const y of [4, 9, 13]) p.rect(3, y, 10, 1, '#3a3a40');
    p.rect(7, 7, 2, 2, '#3a2414');
  }
  function hubPlant(p) {
    floor(p, 2);
    p.rect(5, 10, 6, 5, '#8a4a2a'); p.rect(4, 10, 8, 1, '#a85a34');
    p.disc(8, 6, 4, '#2f6b32'); p.disc(6, 4, 2, '#43883f'); p.disc(10, 5, 2, '#43883f'); p.px(8, 2, '#5aa052');
  }


  /** Farönkpad a tábortűz körül. */
  function logBench(p, tx, ty) {
    grass(p, tx, ty);
    p.rect(1, 10, 14, 4, 'rgba(0,0,0,0.25)');
    p.rect(1, 6, 14, 5, '#7a4f2a'); p.rect(1, 6, 14, 1, '#a8774a'); p.rect(1, 10, 14, 1, '#4a2e1a');
    p.disc(1, 8, 2, '#c9a36a'); p.px(1, 8, '#8a5f35'); p.disc(14, 8, 2, '#c9a36a'); p.px(14, 8, '#8a5f35');
    p.rect(3, 11, 2, 3, '#4a2e1a'); p.rect(11, 11, 2, 3, '#4a2e1a');
  }
  /** Tábortűz kőkörben, keresztbe rakott hasábokkal (a lángot a játék adja hozzá). */
  function campfire(p) {
    cobble(p, 0, 0);
    p.disc(8, 10, 7, 'rgba(0,0,0,0.25)');
    for (let a = 0; a < 10; a++) p.disc(8 + Math.round(Math.cos(a * 0.63) * 6), 9 + Math.round(Math.sin(a * 0.63) * 5), 1, a % 2 ? '#8b8a84' : '#6f6e68');
    p.disc(8, 9, 4, '#2a1a10');
    p.rect(3, 9, 10, 2, '#6b4424'); p.rect(7, 4, 2, 10, '#5a3a20');
    p.px(6, 9, '#ff7a1a'); p.px(9, 10, '#ffb040'); p.px(8, 8, '#ff5a1a');
  }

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
          case '=': {
            if (FAIR()) { const e = nb(n => !['=', 'L', 'W', 'N'].includes(n)); key = '=f' + flagKey(e) + ((x + y) % 3); draw = p => sawdust(p, x, y, e); break; }
            if (SWAMP()) { key = '=s' + ((x + y) % 3); draw = p => deckPlanks(p, x, y, 'worn'); break; }
            key = 'c' + (y % 2); { const v = y % 2; draw = p => cobble(p, 0, v); } break;
          }
          case 'x': { const e = nb(n => n !== 'x'); key = 'x' + flagKey(e) + (x % 6); draw = p => mirrorWall(p, x, y, e); break; }
          case 'j': key = 'j' + ((x + y) % 3); draw = p => propFoot(p, x, y); break;
          case 'N': key = 'N'; draw = p => { cobble(p, 0, y % 2); noticeBoard(p); }; break;
          case '~': { const e = nb(n => n !== '~'); key = 'w' + flagKey(e) + (x % 2); draw = p => water(p, x % 2, y % 3, e); break; }
          case 'T': {
            // A kastélyban oszlop (a nagyteremben márványon).
            if (THEME.trees === 'pillar') { const m = at(x - 1, y) === '=' || at(x + 1, y) === '='; key = 'tp' + (m ? 1 : 0); draw = p => pillar(p, m); break; }
            // Ha legalább három oldalról fa veszi körül, összefüggő erdő; különben magányos fa.
            const e = nb(n => n !== 'T');
            const closed = [e.n, e.s, e.w, e.e].filter(v => !v).length;
            if (closed >= 3) { const v = (x * 5 + y * 7) % 5; key = 'tc' + flagKey(e) + v; draw = p => canopy(p, v * 3 + x % 2, v * 7 + y % 3, e); }
            else { key = 't' + ((x * 3 + y * 5) % 8); const v = (x * 3 + y * 5) % 8; draw = p => tree(p, v, v * 2); }
            break;
          }
          case 'B': key = 'b' + ((x + y) % 2); { const v = (x + y) % 2; draw = p => bush(p, v, v); } break;
          case 'W': key = 'W'; draw = p => well(p, 0, 0); break;
          case 'L': { const fl = !['=', 'G', 'W', 'S', 'N'].includes(at(x - 1, y)) && !['=', 'G', 'W', 'S', 'N'].includes(at(x + 1, y)); key = CASTLE() || FAIR() || SWAMP() ? 'L' + (fl ? 'f' + (x + y) % 3 : '') : 'L'; draw = p => lamp(p, x, y, fl); break; }
          case 'l': { const e = nb(n => n !== 'l'); key = 'l' + flagKey(e) + (x % 5) + (y % 3); draw = p => bookshelf(p, x, y, e); break; }
          case 'r': key = 'r'; draw = p => throne(p); break;
          case 's': { const e = nb(n => n !== 'V' && n !== 'l' && n !== 's'); const sh = at(x - 1, y) === 'l' || at(x + 1, y) === 'l'; key = 's' + x + ',' + y; draw = p => secretDoor(p, x, y, sh, e); break; }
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
          case 'S': if (FAIR()) { key = 'S' + x + ',' + y; draw = p => boothTile(p, x, y); break; } key = 'S'; draw = p => bakery(p, 0, 0); break;
          case 'z': { const v = (x * 7 + y * 13) % 9; key = 'zs' + v; draw = p => skyVoid(p, v, y % 5); break; }
          case 'i': { const e = nb(n => n === 'z'); key = 'ir' + flagKey(e) + ((x * 7 + y * 13) % 6); const hx = (x * 7 + y * 13) % 6; draw = p => islandRim(p, hx, hx * 3, e, x, y); break; }
          case 'C': key = 'bar' + ((x + y) % 2); draw = p => barricadeTile(p, (x + y) % 2); break;
          case '#': {
            // Vízszintes híd, vagy függőleges móló (ha fölötte/alatta is deszka van)
            const vert = (at(x, y - 1) === '#' || at(x, y + 1) === '#') && at(x - 1, y) !== '#' && at(x + 1, y) !== '#';
            if (SWAMP()) { key = '#m' + (vert ? 'v' : 'h') + ((x + y) % 3); draw = p => swampBoards(p, x, y, vert); }
            else if (vert) { const sandy = at(x - 1, y) === '_'; key = '#v' + (sandy ? 's' : 'w'); draw = p => pier(p, sandy); }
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
          case 'Y': { const e = nb(n => n === '~'); key = 'Y' + flagKey(e) + (SHIP() ? 's' + ((x + y) % 3) : ''); draw = SHIP() ? p => shipHull(p, x, y, e) : p => hull(p, e); break; }
          case 'w': key = 'w'; draw = p => helm(p, 0, 0); break;
          case 'o': key = 'o' + ((x + y) % 2); draw = p => crates(p, x, y); break;
          case 'q': key = 'q'; draw = p => anchor(p, 0, 0); break;
          case 'g': key = 'g'; draw = p => grate(p, 0, 0); break;
          case '%': { const up = at(x, y - 1) === 'Y'; key = '%' + (up ? 'u' : 'd') + ((x + y) % 2); draw = p => cannon(p, x, y, up); break; }
          case 'V': { const e = nb(n => n !== 'V' && n !== 'U'); if (y === H - 1) e.s = false; if (y === 0) e.n = false; key = 'V' + flagKey(e) + (CASTLE() || SHIP() ? x + ',' + y : (x + y) % 2); draw = p => castleWall(p, x, y, e); break; }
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
          case '1': key = 'h1' + (x % 4); draw = p => barCounter(p, x); break;
          case '2': key = 'h2' + (x % 6); draw = p => petCage(p, x); break;
          case '3': key = 'h3'; draw = p => standMirror(p); break;
          case '9': key = 'h9' + (x % 2); draw = p => clothesRack(p, x); break;
          case '4': key = 'h4'; draw = p => partyBoard(p); break;
          case '5': key = 'h5'; draw = p => exitDoor(p); break;
          case '6': { const e = nb(n => n !== '6'); key = 'h6' + flagKey(e) + ((x + y) % 3); draw = p => hubRug(p, x, y, e); break; }
          case '7': key = 'h7'; draw = p => hubBarrel(p); break;
          case ';': key = 'hb' + ((x + y) % 3); draw = p => logBench(p, x, y); break;
          case '0': key = 'hc'; draw = p => campfire(p); break;
          case '8': key = 'h8'; draw = p => hubPlant(p); break;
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
  /**
   * Egy kocka befejezése: fény-árnyék, színes körvonal, árnyék a talpak alatt.
   * Mindenre egyformán hat (ember, farkas, minden ruha és bunda), így nem kell egyenként átrajzolni őket.
   */
  function finishFrame(c) {
    const img = c.getImageData(0, 0, CH_W, CH_H);
    const d = img.data;
    const solid = (x, y) => x >= 0 && y >= 0 && x < CH_W && y < CH_H && d[(y * CH_W + x) * 4 + 3] > 0;
    // Fény balról-felülről: a bal és felső szélek egy árnyalattal világosabbak, a jobb és alsó szélek sötétebbek.
    const src = new Uint8ClampedArray(d);
    const tint = (i, k) => { d[i] = Math.min(255, src[i] * k); d[i + 1] = Math.min(255, src[i + 1] * k); d[i + 2] = Math.min(255, src[i + 2] * k); };
    // Az alak vízszintes kiterjedése soronként (ebből a térhatás: a sor bal fele világosabb, a jobb fele sötétebb).
    let minX = CH_W, maxX = -1, minY = CH_H, maxY = -1;
    for (let y = 0; y < CH_H; y++) for (let x = 0; x < CH_W; x++) if (solid(x, y)) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const midX = (minX + maxX) / 2, half = Math.max(1, (maxX - minX) / 2), spanY = Math.max(1, maxY - minY);
    for (let y = 0; y < CH_H; y++) {
      for (let x = 0; x < CH_W; x++) {
        if (!solid(x, y) || src[(y * CH_W + x) * 4 + 3] < 200) continue;
        const i = (y * CH_W + x) * 4;
        // térhatás: balról jön a fény (bal +10%, jobb −18%), és lefelé enyhén sötétedik (a lábnál −8%)
        let k = 1 + 0.1 * Math.max(0, (midX - x) / half) - 0.18 * Math.max(0, (x - midX) / half) - 0.08 * ((y - minY) / spanY);
        // szélek: csúcsfény a bal-felső, mély árnyék a jobb-alsó szélen
        const L = !solid(x - 1, y), R = !solid(x + 1, y), U = !solid(x, y - 1), D = !solid(x, y + 1);
        if (R && !L) k *= 0.72;
        else if (D && !U) k *= 0.8;
        else if ((U || L) && !(R || D)) k *= 1.22;
        tint(i, k);
      }
    }
    c.putImageData(img, 0, 0);
    // Színes körvonal: a szomszédos szín sötét árnyalata (a mindenhol egyforma fekete helyett puhább, részletesebb).
    for (let y = 0; y < CH_H; y++) {
      for (let x = 0; x < CH_W; x++) {
        if (solid(x, y)) continue;
        let nb = -1;
        for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) if (solid(x + dx, y + dy)) { nb = ((y + dy) * CH_W + x + dx) * 4; break; }
        if (nb < 0) continue;
        const r = Math.round(src[nb] * 0.28 + 14), g = Math.round(src[nb + 1] * 0.24 + 9), b = Math.round(src[nb + 2] * 0.24 + 7);
        c.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
        c.fillRect(x, y, 1, 1);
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
  /**
   * Emote-karállások (szemből): mindegyik [bal kar képpontjai, bal kéz, jobb kar képpontjai, jobb kéz].
   * A vállak a (4, 8) és (12, 8) pontban; a fej az x = 5–11, y = 2–7 tartomány.
   */
  const sq = (x, y) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];   // 2×2-es kéz
  const DOWN_L = [[[4, 8], [4, 9], [4, 10]], [[4, 11]]], DOWN_R = [[[12, 8], [12, 9], [12, 10]], [[12, 11]]];
  const UP_L = [[[4, 8], [3, 7], [3, 6], [3, 5]], sq(2, 3)], UP_R = [[[12, 8], [13, 7], [13, 6], [13, 5]], sq(13, 3)];
  const ARM_POSES = [
    /* 0 integetés: kéz befelé */ [DOWN_L, [[[12, 8], [12, 7], [12, 6], [12, 5]], sq(11, 3)]],
    /* 1 integetés: kéz kifelé */ [DOWN_L, [[[12, 8], [13, 7], [13, 6], [14, 5]], sq(13, 3)]],
    /* 2 taps, nyitva */ [[[[4, 8], [4, 9], [5, 10]], [[6, 10], [6, 11]]], [[[12, 8], [12, 9], [11, 10]], [[10, 10], [10, 11]]]],
    /* 3 taps, csatt */ [[[[4, 8], [4, 9], [5, 10], [6, 10]], [[7, 10], [8, 9], [8, 10], [7, 11], [8, 11]]], [[[12, 8], [12, 9], [11, 10], [10, 10]], [[9, 10], [9, 11]]]],
    /* 4 két kéz fent */ [UP_L, UP_R],
    /* 5 izmozás */ [[[[4, 8], [3, 8], [2, 8], [2, 7], [2, 6]], sq(2, 4)], [[[12, 8], [13, 8], [14, 8], [14, 7], [14, 6]], sq(13, 4)]],
    /* 6 tánc: bal fent */ [UP_L, DOWN_R],
    /* 7 tánc: jobb fent */ [DOWN_L, UP_R],
    /* 8 kéz a szíven */ [[[[4, 8], [4, 9], [5, 9], [6, 9]], [[7, 9], [7, 10]]], [[[12, 8], [12, 9], [11, 9], [10, 9]], [[8, 9], [9, 9], [8, 10], [9, 10]]]],
    /* 9 összefont kéz lent */ [[[[4, 8], [4, 9], [5, 10], [6, 11]], [[7, 11], [8, 11]]], [[[12, 8], [12, 9], [11, 10], [10, 11]], [[9, 11]]]]
  ];

  function drawHuman(c, look, dir, f, arms) {
    const p = painter(c, 0, OY);
    const tunic = TUNICS[look.tunic % TUNICS.length], tunicDark = shade(tunic, 0.72);
    const hair = HAIRS[look.hair % HAIRS.length];
    const skin = SKINS[look.skin % SKINS.length];
    const pants = PANTS[look.pants | 0] || PANTS[0];
    const shoe = SHOES[look.shoes | 0];
    // f: 0 áll · 1 bal lépés · 2 jobb lépés · 3–4 köztes kocka (a lábak egymás mellett, a karok lendülnek)
    const b = f === 1 || f === 2 ? 1 : 0;   // lépéskor egy képpontot süllyed
    const lUp = f === 1 ? 1 : 0, rUp = f === 2 ? 1 : 0;
    const front = dir === 0, back = dir === 3, side = dir === 1 || dir === 2;
    const backX = dir === 1 ? 9 : 5;        // oldalnézetben a tarkó felőli oldal

    // szárny hátul (elölről és oldalról a test mögött látszik)
    const WING_COL = { 13: ['#2a2230', '#4a3a54'], 14: ['#f6f6fa', '#d8dcf0'], 15: ['#b8281e', '#f08a2a'], 16: ['#f08ad0', '#a866e0'] };   // denevér, angyal, sárkány, pillangó
    const wings = WING_COL[look.extra];
    const drawWings = () => {
      const [wc, wm] = wings, fl = f === 1 ? 1 : 0, tall = look.extra === 14 || look.extra === 15;
      if (side) { const wx = dir === 1 ? 10 : 2; p.rect(wx, 6 + b - fl, 4, 5, wc); p.px(dir === 1 ? 13 : 2, 5 + b - fl, wc); p.rect(wx + 1, 7 + b - fl, 2, 3, wm); return; }
      for (const [x0, dirx] of [[0, 1], [12, -1]]) {
        p.rect(x0, 6 + b - fl, 4, 5, wc); p.rect(x0 + (dirx > 0 ? 1 : 1), 7 + b - fl, 2, 3, wm);
        p.px(dirx > 0 ? 0 : 15, 5 + b - fl, wc); p.px(dirx > 0 ? 1 : 14, 11 + b - fl, wc);
        if (tall) { p.rect(x0, 3 + b - fl, 3, 2, wc); p.px(dirx > 0 ? 1 : 14, 2 + b - fl, wm); p.px(dirx > 0 ? 0 : 15, 12 + b - fl, wm); }
        if (look.extra === 16) { p.px(dirx > 0 ? 1 : 14, 8 + b - fl, '#ffffff'); p.px(dirx > 0 ? 2 : 13, 6 + b - fl, '#ffe070'); }
      }
    };
    if (wings && !back) drawWings();

    // lábak (nadrág, cipő)
    const pv = look.pants | 0;
    const legPx = (x, y) => {                                  // nadrágminta egy lábon
      if (pv === 6 && (x + y) % 2) p.px(x, y, '#c0443a');
      else if (pv === 7 && y === 12) p.px(x, y, '#e8c860');
      else if (pv === 8 && (x * 3 + y * 5) % 4 === 0) p.px(x, y, (x + y) % 2 ? '#3e4a26' : '#7a6a4a');
      else if (pv === 9 && y === 14 - 1) p.px(x, y, '#7a7f88');
      else if (pv === 10 && y === 12) p.px(x, y, '#e4e8ee');
      else if (pv === 11 && (x === 6 || x === 10)) p.px(x, y, '#f2efe6');
      else if (pv === 12 && (x * 7 + y) % 5 === 0) p.px(x, y, skin);
      else if (pv === 13 && y === 13) p.px(x, y, skin);
    };
    const shoeAt = (x, y) => {
      if (!shoe) { p.rect(x, y, 2, 1, skin); return; }
      p.rect(x, y, 2, 1, shoe);
      if (look.shoes === 7) p.px(x + 1, y, '#c0443a');
      if (look.shoes === 8) p.px(x, y, '#d8ffd0');
    };
    if (!side) {
      p.rect(6, 12 - lUp, 2, 3, pants); p.rect(9, 12 - rUp, 2, 3, pants);
      for (const [lx, up] of [[6, lUp], [9, rUp]]) for (let y = 12; y < 14; y++) for (let x = lx; x < lx + 2; x++) legPx(x, y - up);
      if (pv === 13) { p.rect(5, 11 + b, 7, 2, pants); p.px(6, 12 + b, '#c0443a'); p.px(9, 11 + b, '#c0443a'); }   // kilt
      shoeAt(6, 14 - lUp); shoeAt(9, 14 - rUp);
      if (look.shoes === 1 || look.shoes === 6) { p.px(6, 13 - lUp, shoe); p.px(10, 13 - rUp, shoe); }
    } else {
      const fx = dir === 1 ? 6 : 9, bx = dir === 1 ? 9 : 6;
      p.rect(bx, 12, 2, 3 - (f === 2 || f === 3 ? 1 : 0), shade(pants, 0.8));
      const fxx = fx + (f === 1 ? (dir === 1 ? -1 : 1) : 0);
      const fLift = f === 4 ? 1 : 0;   // az elülső láb átlendül
      p.rect(fxx, 12, 2, 3 - fLift, pants);
      for (let y = 12; y < 14 - fLift; y++) for (let x = fxx; x < fxx + 2; x++) legPx(x, y);
      if (pv === 13) p.rect(5, 11 + b, 7, 2, pants);
      shoeAt(fxx, 14 - fLift);
    }

    // test és karok — a felső (ing, páncél, dzseki…) saját színekkel
    const sh = look.shirt | 0;
    const OUTFIT = {
      6: ['#b8bec8', '#8a909a'], 7: ['#5a5e66', '#3a3d44'], 9: ['#22201f', '#161414'], 10: ['#2a3a8a', '#1e2a6a'],
      11: ['#8a1a1a', '#6a1212'], 12: ['#9a1c1c', '#7a1414'], 13: ['#1c1c22', '#141418'], 14: ['#f2efe6', '#d8d2c4'],
      15: ['#1c1c22', '#141418'], 16: ['#5a6a3a', '#46542c'], 17: ['#e8c040', '#b88a20'],
      18: ['#3aa0d8', '#2a80b0'], 19: ['#e8e0cc', '#c8c0aa'], 20: ['#b82a2a', '#8a1a1a'], 21: ['#f0c840', '#d8a820'],
      22: ['#f4f4f8', '#d0d0dc'], 23: ['#5aa0e8', '#4a80c0'], 24: ['#f6f4ee', '#d8d4c8'], 25: ['#e8ecf2', '#b8c0cc']
    };
    const body = OUTFIT[sh] ? OUTFIT[sh][0] : tunic, arm = OUTFIT[sh] ? OUTFIT[sh][1] : tunicDark;
    // köpeny / hosszú kabát hátul (a test mögött)
    if ((sh === 5 || sh === 10) && !front) {
      const cape = sh === 5 ? '#3a0a14' : '#1e2a6a';
      if (back) p.rect(4, 8 + b, 9, 6 - b, cape);
      else p.rect(dir === 1 ? 9 : 4, 8 + b, 4, 6 - b, cape);
    }
    if (sh === 8 && back) p.rect(5, 6 + b, 7, 3, shade(tunic, 0.85));            // kapucni a tarkón
    p.rect(5, 8 + b, 7, 5 - b, body);
    const X0 = 5, X1 = 12;
    const rows = (fn) => { for (let y = 8 + b; y < 12; y++) for (let x = X0; x < X1; x++) fn(x, y); };
    if (sh === 1) { for (let y = 9 + b; y < 12; y += 2) p.rect(5, y, 7, 1, '#f2efe6'); }                                        // csíkos
    else if (sh === 2) rows((x, y) => { if ((x + y) % 3 === 0) p.px(x, y, tunicDark); });                                      // kockás
    else if (sh === 3 && !back) { p.rect(5, 8 + b, 2, 4, '#3a2a1c'); p.rect(10, 8 + b, 2, 4, '#3a2a1c'); p.px(8, 9 + b, '#e8c860'); }   // mellény
    else if (sh === 4) rows((x, y) => p.px(x, y, (x + y) % 2 ? '#9aa0aa' : '#6e747e'));                                        // láncing
    else if (sh === 5 && front) { p.rect(4, 8 + b, 1, 5, '#3a0a14'); p.rect(12, 8 + b, 1, 5, '#3a0a14'); p.rect(5, 8 + b, 7, 1, '#c0443a'); }
    else if (sh === 6 || sh === 17) {                                                                                           // lovagi / arany páncél
      const hi = sh === 6 ? '#e4e8ee' : '#fff0a0', lo = sh === 6 ? '#7d838e' : '#a8862a', tab = sh === 6 ? '#a8282a' : '#5a2a8a';
      p.rect(5, 8 + b, 7, 1, hi); p.rect(11, 9 + b, 1, 3, lo);
      if (!back) { p.rect(7, 9 + b, 3, 4 - b, tab); p.px(8, 10 + b, '#e8c040'); p.px(8, 9 + b, hi); }
      p.rect(3, 8 + b, 2, 2, body); p.rect(12, 8 + b, 2, 2, body); p.px(3, 8 + b, hi); p.px(13, 8 + b, lo);   // vállvért
    }
    else if (sh === 7) {                                                                                                        // tech fleece
      p.rect(5, 8 + b, 7, 1, '#8a8f99'); p.rect(5, 9 + b, 2, 1, '#8a8f99'); p.rect(10, 9 + b, 2, 1, '#8a8f99');
      if (!back) { p.rect(8, 8 + b, 1, 4, '#d0d4da'); p.px(10, 10 + b, '#ffffff'); }
      else p.rect(5, 7 + b, 7, 1, '#3a3d44');
    }
    else if (sh === 8 && !back) { p.rect(5, 8 + b, 7, 1, shade(tunic, 0.8)); p.px(7, 9 + b, '#f2efe6'); p.px(9, 9 + b, '#f2efe6'); p.rect(6, 11, 5, 1, shade(tunic, 0.8)); }  // kapucnis
    else if (sh === 9) { if (!back) { p.rect(8, 8 + b, 1, 3, '#e8e4d8'); p.px(7, 8 + b, '#4a4644'); p.px(9, 8 + b, '#4a4644'); p.px(9, 10 + b, '#c0c0c8'); } p.rect(5, 8 + b, 1, 4, '#4a4644'); }   // bőrdzseki
    else if (sh === 10) { p.px(6, 9 + b, '#f6d04a'); p.px(10, 11, '#f6d04a'); p.px(8, 10 + b, '#ffffff'); if (!back) p.rect(5, 12, 7, 2, body); }    // varázslóköpeny
    else if (sh === 11) { if (!back) { p.rect(8, 8 + b, 1, 2, '#f2efe6'); for (const yy of [9, 11]) { p.px(7, yy + (yy === 9 ? b : 0), '#e8c040'); p.px(9, yy + (yy === 9 ? b : 0), '#e8c040'); } } p.rect(5, 12, 2, 2, body); p.rect(10, 12, 2, 2, body); }  // kalózkabát
    else if (sh === 12) { for (const yy of [9 + b, 11]) p.rect(5, yy, 7, 1, '#1c1a20'); p.rect(3, 8 + b, 2, 2, body); p.rect(12, 8 + b, 2, 2, body); p.px(8, 10 + b, '#e8c040'); }   // szamuráj
    else if (sh === 13 && !back) { p.rect(7, 8 + b, 3, 4, '#f2efe6'); p.px(7, 8 + b, '#1c1c22'); p.px(9, 8 + b, '#1c1c22'); p.px(8, 8 + b, '#7a1020'); p.px(8, 10 + b, '#1c1c22'); }  // szmoking
    else if (sh === 14) { p.rect(5, 9 + b, 7, 1, '#c0443a'); if (back) { p.px(7, 10 + b, '#1c1c22'); p.px(9, 10 + b, '#1c1c22'); p.px(10, 10 + b, '#1c1c22'); } else p.px(10, 10 + b, '#3f78c4'); }   // focimez
    else if (sh === 15) { p.rect(5, 11, 7, 1, '#c0443a'); if (!back) p.rect(7, 8 + b, 3, 1, '#2b2a2e'); }                           // nindzsa
    else if (sh === 16) rows((x, y) => { if ((x * 3 + y * 5) % 4 === 0) p.px(x, y, (x + y) % 2 ? '#3e4a26' : '#7a6a4a'); });      // terepminta
    if (sh === 18) { for (const [x, y, c] of [[6, 9, '#f06a9a'], [10, 9, '#ffe070'], [8, 10, '#ffffff'], [6, 11, '#ffe070'], [10, 11, '#f06a9a'], [7, 10, '#f06a9a']]) p.px(x, y + (y === 9 ? b : 0), c); if (!back) p.px(8, 8 + b, skin); }   // hawaii ing
    else if (sh === 19) {                                                                                                       // kertésznadrág
      if (back) { p.px(6, 8 + b, '#3a5a9a'); p.px(10, 8 + b, '#3a5a9a'); p.rect(5, 10, 7, 2, '#3a5a9a'); }
      else { p.rect(6, 9 + b, 5, 3 - b, '#3a5a9a'); p.px(6, 8 + b, '#3a5a9a'); p.px(10, 8 + b, '#3a5a9a'); p.px(6, 9 + b, '#e8c040'); p.px(10, 9 + b, '#e8c040'); p.rect(7, 10, 3, 1, '#2e4a80'); }
    }
    else if (sh === 20) { p.rect(5, 8 + b, 7, 1, '#f6f6f2'); p.rect(5, 10, 7, 1, '#2e7a3a'); for (const x of [6, 8, 10]) p.px(x, 9 + b, '#f6f6f2'); for (const x of [7, 9]) p.px(x, 11, '#f6f6f2'); }   // karácsonyi pulcsi
    else if (sh === 21) { p.rect(5, 9 + b, 7, 1, '#1c1a20'); p.rect(5, 11, 7, 1, '#1c1a20'); }                                  // méhecske
    else if (sh === 22) {                                                                                                       // laborköpeny
      if (!back) { p.rect(5, 12, 7, 2, body); p.rect(8, 8 + b, 1, 6 - b, '#c0c0cc'); p.rect(10, 10 + b, 2, 2, '#e0e0ea'); p.px(11, 10 + b, '#3a7ad8'); p.px(6, 8 + b, '#c8c8d4'); p.px(10, 8 + b, '#c8c8d4'); }
      else p.rect(5, 12, 7, 2, body);
    }
    else if (sh === 23) { [[8 + b, '#e0402e'], [9 + b, '#f08a2a'], [10 + b, '#f6d04a'], [11, '#5ab84a']].forEach(([y, c]) => p.rect(5, y, 7, 1, c)); }   // szivárványos pulóver
    else if (sh === 24 && !back) { p.px(8, 8 + b, '#c0443a'); for (const y of [9 + b, 10 + b, 11]) { p.px(7, y, '#8a909a'); p.px(9, y, '#8a909a'); } p.rect(5, 8 + b, 7, 1, '#e8e4d8'); }   // szakácskabát
    else if (sh === 25) {                                                                                                       // űrruha
      p.rect(5, 10 + b, 7, 1, '#f08a2a');
      if (back) p.rect(6, 8 + b, 5, 3, '#c0c6d0');
      else { p.rect(7, 8 + b, 3, 2, '#3a3d4a'); p.px(7, 8 + b, '#5aff8a'); p.px(9, 8 + b, '#ff5a5a'); p.px(6, 11, '#3a7ad8'); }
    }
    if (!OUTFIT[sh] || sh === 16) { p.rect(5, 11, 7, 1, shade(body, 0.72)); if (sh < 4 || sh === 8 || sh === 16) p.px(8, 11, '#d9b24a'); }
    const emoteArms = arms != null && ARM_POSES[arms];
    if (emoteArms) {
      // Emote: a karokat a végén rajzoljuk (a fej, a haj és a kalap fölé), hogy a felemelt kéz ne tűnjön el
    } else if (!side) {
      const lSw = f === 1 || f === 4 ? 1 : 0, rSw = f === 2 || f === 3 ? 1 : 0;   // melyik kar lendül előre
      p.rect(4, 8 + b, 1, 3, arm); p.px(4, 11 + b - lSw, sh === 6 || sh === 17 ? arm : skin);
      p.rect(12, 8 + b, 1, 3, arm); p.px(12, 11 + b - rSw, sh === 6 || sh === 17 ? arm : skin);
    } else {
      const sw = f === 1 || f === 4 ? 1 : f === 2 || f === 3 ? -1 : 0;   // a kar előre-hátra lendül
      const ax = dir === 1 ? 8 + sw : 8 - sw;
      p.rect(ax, 9 + b, 1, 3, arm); p.px(ax, 12 + b, sh === 6 || sh === 17 ? arm : skin);
    }
    if (wings && back) drawWings();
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
    } else if (ex === 4 && !back) {                     // kalóz szemkötő
      if (front) { p.rect(5, 3 + b, 7, 1, '#1c1c22'); p.rect(9, 4 + b, 3, 2, '#1c1c22'); }
      else { p.rect(5, 3 + b, 7, 1, '#1c1c22'); if (dir === 2) p.rect(9, 4 + b, 2, 2, '#1c1c22'); }
    } else if (ex === 5 && !back) {                     // pödrött bajusz
      if (front) { p.rect(6, 6 + b, 5, 1, hair); p.px(5, 5 + b, hair); p.px(11, 5 + b, hair); }
      else p.rect(dir === 1 ? 4 : 10, 6 + b, 3, 1, hair);
    } else if (ex === 6 && !back) {                     // monokli
      if (front) { p.px(10, 4 + b, '#e8c860'); p.px(9, 5 + b, '#e8c860'); p.px(11, 5 + b, '#e8c860'); p.px(10, 6 + b, '#e8c860'); p.px(10, 5 + b, '#bfe3ff'); p.rect(11, 6 + b, 1, 3, '#e8c860'); }
      else if (dir === 2) { p.px(10, 5 + b, '#bfe3ff'); p.px(11, 5 + b, '#e8c860'); }
    } else if (ex === 7 && !back) {                     // vámpírfogak
      if (front) { p.px(7, 7 + b, '#ffffff'); p.px(9, 7 + b, '#ffffff'); p.px(8, 7 + b, '#7a1020'); }
      else p.px(dir === 1 ? 6 : 10, 7 + b, '#ffffff');
    } else if (ex === 8 && !back) {                     // napszemüveg
      if (front) { p.rect(5, 4 + b, 3, 2, '#14121a'); p.rect(9, 4 + b, 3, 2, '#14121a'); p.rect(8, 4 + b, 1, 1, '#14121a'); p.px(5, 4 + b, '#6a7aa8'); p.px(9, 4 + b, '#6a7aa8'); }
      else { p.rect(dir === 1 ? 5 : 9, 4 + b, 3, 2, '#14121a'); p.px(dir === 1 ? 5 : 11, 4 + b, '#6a7aa8'); }
    } else if (ex === 9) {                              // aranylánc
      if (!back) { p.px(6, 8 + b, '#e8c040'); p.px(7, 9 + b, '#e8c040'); p.px(8, 10 + b, '#fff0a0'); p.px(9, 9 + b, '#e8c040'); p.px(10, 8 + b, '#e8c040'); }
      else p.rect(6, 8 + b, 5, 1, '#e8c040');
    } else if (ex === 10 && !back) {                    // kendőmaszk
      if (front) { p.rect(5, 5 + b, 7, 3, '#2a3a6a'); p.px(6, 6 + b, '#f2efe6'); p.px(10, 6 + b, '#f2efe6'); }
      else p.rect(dir === 1 ? 4 : 8, 5 + b, 5, 3, '#2a3a6a');
    } else if (ex === 11 && !back) {                    // sebhely
      if (front) { p.px(9, 3 + b, '#a83a3a'); p.px(10, 4 + b, '#a83a3a'); p.px(9, 5 + b, '#a83a3a'); p.px(10, 6 + b, '#a83a3a'); }
      else p.px(dir === 1 ? 7 : 9, 4 + b, '#a83a3a');
    } else if (ex === 12 && !back) {                    // bohócorr
      if (front) { p.rect(8, 5 + b, 1, 2, '#ff3a2a'); p.px(7, 6 + b, '#ff3a2a'); p.px(9, 6 + b, '#ff3a2a'); }
      else p.rect(dir === 1 ? 4 : 11, 5 + b, 2, 2, '#ff3a2a');
    } else if (ex === 17) {                             // hátizsák
      const bc = '#8a5a30', bd = '#6a4220';
      if (back) { p.rect(5, 8 + b, 7, 5 - b, bc); p.rect(5, 8 + b, 7, 1, '#a87a48'); p.rect(6, 11, 5, 2, bd); p.px(8, 12, '#e8c040'); p.rect(7, 7 + b, 3, 1, bd); }
      else if (side) { p.rect(dir === 1 ? 10 : 3, 8 + b, 3, 5 - b, bc); p.rect(dir === 1 ? 10 : 3, 11, 3, 2, bd); p.px(dir === 1 ? 11 : 4, 12, '#e8c040'); }
      else { p.rect(6, 8 + b, 1, 3, bd); p.rect(10, 8 + b, 1, 3, bd); p.px(4, 9 + b, bc); p.px(12, 9 + b, bc); }
    } else if (ex === 18 && !back) {                    // szívszemüveg
      const hc = '#e0402e';
      const heart = (x0) => { p.px(x0, 4 + b, hc); p.px(x0 + 2, 4 + b, hc); p.rect(x0, 5 + b, 3, 1, hc); p.px(x0 + 1, 6 + b, hc); p.px(x0, 4 + b, '#ff8a7a'); };
      if (front) { heart(5); heart(9); p.px(8, 5 + b, '#2b2a2e'); } else heart(dir === 1 ? 5 : 9);
    } else if (ex === 19 && !back) {                    // orvosi maszk
      if (front) { p.rect(6, 6 + b, 5, 2, '#d8eaf2'); p.px(5, 6 + b, '#aac8d8'); p.px(11, 6 + b, '#aac8d8'); p.rect(6, 7 + b, 5, 1, '#bcd6e4'); }
      else p.rect(dir === 1 ? 5 : 9, 6 + b, 3, 2, '#d8eaf2');
    } else if (ex === 20) {                             // virág a fül mögött
      const fx = back || side ? (dir === 1 ? 10 : 5) : 4;
      p.px(fx, 3 + b, '#f06a9a'); p.px(fx - 1, 4 + b, '#f06a9a'); p.px(fx + 1, 4 + b, '#f06a9a'); p.px(fx, 5 + b, '#f06a9a'); p.px(fx, 4 + b, '#ffe070');
    } else if (ex === 21 && !back) {                    // pipa
      if (front) { p.rect(8, 7 + b, 3, 1, '#6a4220'); p.rect(11, 6 + b, 2, 2, '#4a3220'); p.px(12, 4 + b, '#d0d0d8'); p.px(12, 5 + b, '#b8b8c4'); }
      else if (dir === 2) { p.rect(10, 7 + b, 3, 1, '#6a4220'); p.rect(13, 6 + b, 2, 2, '#4a3220'); p.px(14, 4 + b, '#d0d0d8'); p.px(14, 5 + b, '#b8b8c4'); }
      else { p.rect(3, 7 + b, 3, 1, '#6a4220'); p.rect(1, 6 + b, 2, 2, '#4a3220'); p.px(1, 4 + b, '#d0d0d8'); p.px(1, 5 + b, '#b8b8c4'); }
    } else if (ex === 22) {                             // medál (kék drágakő)
      if (!back) { p.px(6, 8 + b, '#c8c8d0'); p.px(10, 8 + b, '#c8c8d0'); p.px(7, 9 + b, '#c8c8d0'); p.px(9, 9 + b, '#c8c8d0'); p.px(8, 10 + b, '#5ad0ff'); p.px(8, 11, '#2a7ad8'); }
      else p.rect(6, 8 + b, 5, 1, '#c8c8d0');
    } else if (ex === 23 && !back) {                    // szeplők
      const fc = '#b8704a';
      if (front) for (const [x, y] of [[6, 5], [7, 6], [10, 5], [9, 6], [5, 6], [11, 6]]) p.px(x, y + b, fc);
      else for (const [x, y] of [[dir === 1 ? 6 : 10, 5], [dir === 1 ? 7 : 9, 6]]) p.px(x, y + b, fc);
    } else if (ex === 24) {                             // tündérfül (hegyes)
      const ec = shade(skin, 0.92);
      if (side) { const x = dir === 1 ? 11 : 4, sg = dir === 1 ? 1 : -1; p.px(x, 3 + b, ec); p.px(x + sg, 2 + b, ec); p.px(x + sg, 3 + b, ec); }
      else for (const [x, sg] of [[4, -1], [12, 1]]) { p.px(x, 3 + b, ec); p.px(x + sg, 3 + b, ec); p.px(x + sg * 2, 2 + b, ec); }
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
    } else if (hat === 6) {                             // arany korona
      p.rect(5, -1 + b, 7, 3, '#e8c040');
      for (const x of [5, 8, 11]) p.px(x, -2 + b, '#e8c040');
      p.px(6, b, '#c0443a'); p.px(8, b, '#3f78c4'); p.px(10, b, '#3e9a5a'); p.rect(5, 1 + b, 7, 1, '#a8862a');
    } else if (hat === 7) {                             // kalózkalap (háromszögletű)
      p.rect(3, 0 + b, 11, 2, '#1c1a20'); p.rect(5, -2 + b, 7, 2, '#1c1a20'); p.px(2, -1 + b, '#1c1a20'); p.px(14, -1 + b, '#1c1a20');
      p.rect(3, 1 + b, 11, 1, '#c9a23a');
      if (!back) { p.px(8, -1 + b, '#e8e4d8'); p.px(7, 0 + b, '#e8e4d8'); p.px(9, 0 + b, '#e8e4d8'); }
    } else if (hat === 8) {                             // boszorkánysüveg
      p.rect(3, 1 + b, 11, 1, '#3a1a5a'); p.rect(5, -1 + b, 7, 2, '#4a2a6a'); p.rect(6, -3 + b, 5, 2, '#4a2a6a');
      p.rect(7, -5 + b, 3, 2, '#4a2a6a'); p.px(dir === 1 ? 6 : 10, -6 + b, '#4a2a6a'); p.rect(5, 0 + b, 7, 1, '#e8c860');
    } else if (hat === 9) {                             // vikingsisak
      p.rect(5, -1 + b, 7, 3, '#8a909a'); p.rect(5, 1 + b, 7, 1, '#6a5a3a'); p.px(8, -2 + b, '#8a909a');
      p.rect(3, -2 + b, 2, 2, '#f2efe6'); p.px(3, -3 + b, '#f2efe6'); p.rect(12, -2 + b, 2, 2, '#f2efe6'); p.px(13, -3 + b, '#f2efe6');
      if (front) p.rect(8, 2 + b, 1, 3, '#8a909a');
    } else if (hat === 10) {                            // baseballsapka
      p.rect(5, -1 + b, 7, 3, '#c0443a'); p.px(8, -1 + b, '#f2efe6');
      if (front) p.rect(5, 2 + b, 7, 1, '#9a2f28');
      else if (side) p.rect(dir === 1 ? 2 : 11, 1 + b, 4, 1, '#9a2f28');
    } else if (hat === 11) {                            // farkasfül
      p.rect(5, 1 + b, 7, 1, '#6e6a72');
      p.rect(5, -2 + b, 2, 3, '#6e6a72'); p.px(6, -1 + b, '#e8a0a0'); p.rect(10, -2 + b, 2, 3, '#6e6a72'); p.px(10, -1 + b, '#e8a0a0');
    } else if (hat === 12) {                            // lovagi sisak tollal
      p.rect(4, -1 + b, 9, 8, '#b8bec8'); p.rect(4, -1 + b, 9, 1, '#e4e8ee'); p.rect(12, 0 + b, 1, 7, '#7d838e');
      if (front) { p.rect(5, 4 + b, 7, 1, '#14121a'); p.rect(8, 5 + b, 1, 2, '#14121a'); for (const x of [6, 10]) p.px(x, 6 + b, '#14121a'); }
      else if (side) p.rect(dir === 1 ? 4 : 8, 4 + b, 5, 1, '#14121a');
      p.rect(7, -4 + b, 3, 3, '#c0443a'); p.px(8, -5 + b, '#e0605a'); p.px(back ? 8 : dir === 1 ? 10 : 6, -3 + b, '#c0443a');
    } else if (hat === 13) {                            // szamurájsisak aranyszarvval
      p.rect(4, 0 + b, 9, 3, '#1c1a20'); p.rect(3, 2 + b, 2, 3, '#1c1a20'); p.rect(12, 2 + b, 2, 3, '#1c1a20');
      p.rect(4, 0 + b, 9, 1, '#3a3842'); p.px(8, 1 + b, '#c0443a');
      if (!back) { p.px(5, -1 + b, '#e8c040'); p.px(4, -2 + b, '#e8c040'); p.px(4, -3 + b, '#e8c040'); p.px(11, -1 + b, '#e8c040'); p.px(12, -2 + b, '#e8c040'); p.px(12, -3 + b, '#e8c040'); }
    } else if (hat === 14) {                            // varázslósüveg csillagokkal
      p.rect(3, 1 + b, 11, 1, '#1e2a6a'); p.rect(5, -1 + b, 7, 2, '#2a3a9a'); p.rect(6, -3 + b, 5, 2, '#2a3a9a');
      p.rect(7, -5 + b, 3, 2, '#2a3a9a'); p.px(8, -6 + b, '#2a3a9a'); p.px(7, -2 + b, '#f6d04a'); p.px(10, 0 + b, '#f6d04a'); p.px(8, -4 + b, '#ffffff');
    } else if (hat === 15) {                            // glória
      p.rect(5, -3 + b, 7, 1, '#ffe060'); p.px(4, -2 + b, '#ffe060'); p.px(12, -2 + b, '#ffe060'); p.rect(5, -1 + b, 7, 1, '#ffe060');
      p.rect(6, -2 + b, 5, 1, 'rgba(255,240,160,0.35)');
    } else if (hat === 16) {                            // ördögszarv
      for (const [x, d] of [[5, -1], [11, 1]]) { p.px(x, 0 + b, '#c0201a'); p.px(x, -1 + b, '#c0201a'); p.px(x + d, -2 + b, '#e0402e'); }
    } else if (hat === 17) {                            // fejhallgató
      p.rect(5, 0 + b, 7, 1, '#2b2a2e'); p.px(4, 1 + b, '#2b2a2e'); p.px(12, 1 + b, '#2b2a2e');
      if (!side) { p.rect(3, 3 + b, 2, 3, '#c0443a'); p.rect(12, 3 + b, 2, 3, '#c0443a'); }
      else p.rect(dir === 1 ? 8 : 7, 3 + b, 2, 3, '#c0443a');
    } else if (hat === 18) {                            // kalózkendő
      p.rect(5, 0 + b, 7, 2, '#c0443a'); p.px(6, 0 + b, '#f2efe6'); p.px(9, 1 + b, '#f2efe6'); p.px(11, 0 + b, '#f2efe6');
      if (back) { p.rect(7, 2 + b, 3, 2, '#c0443a'); p.px(7, 4 + b, '#c0443a'); p.px(9, 4 + b, '#c0443a'); }
      else if (side) p.rect(dir === 1 ? 11 : 4, 1 + b, 2, 3, '#c0443a');
    } else if (hat === 19) {                            // szakácssapka
      p.rect(5, -4 + b, 7, 4, '#f6f6f2'); p.rect(4, -3 + b, 9, 2, '#f6f6f2'); p.px(6, -4 + b, '#ffffff'); p.rect(5, 0 + b, 7, 2, '#e8e4d8');
    } else if (hat === 20) {                            // cowboykalap
      p.rect(2, 1 + b, 13, 1, '#8a5a30'); p.px(2, 0 + b, '#8a5a30'); p.px(14, 0 + b, '#8a5a30');
      p.rect(5, -2 + b, 7, 3, '#9a6a3a'); p.px(8, -2 + b, '#7a4a20'); p.rect(5, 0 + b, 7, 1, '#3a2a1c');
    } else if (hat === 21) {                            // mikulássapka
      p.rect(4, 1 + b, 9, 1, '#f2efe6'); p.rect(5, -1 + b, 7, 2, '#c0201a'); p.rect(7, -3 + b, 4, 2, '#c0201a');
      p.rect(10, -3 + b, 2, 2, '#c0201a'); p.disc(12, -2 + b, 1, '#ffffff');
    } else if (hat === 22) {                            // lángkorona
      p.rect(5, 0 + b, 7, 2, '#e8c040');
      for (const x of [5, 7, 9, 11]) { p.px(x, -1 + b, '#ff7a1a'); p.px(x, -2 + b, f ? '#ffd040' : '#ff5a1a'); }
      for (const x of [6, 8, 10]) { p.px(x, -1 + b, '#ffd040'); p.px(x, -3 + b, f ? '#ff5a1a' : '#ffd040'); }
    } else if (hat === 23) {                            // tökfej
      p.rect(4, 0 + b, 9, 8, '#d8641e'); p.rect(4, 0 + b, 9, 1, '#e8823a'); p.rect(7, -1 + b, 2, 1, '#3e6a2a');
      for (const x of [6, 9]) p.rect(x, 0 + b, 1, 8, '#b8501a');
      if (front) { p.px(6, 3 + b, '#ffd040'); p.px(10, 3 + b, '#ffd040'); p.rect(6, 5 + b, 5, 1, '#ffd040'); p.px(7, 6 + b, '#ffd040'); p.px(9, 6 + b, '#ffd040'); }
      else if (side) p.px(dir === 1 ? 5 : 11, 3 + b, '#ffd040');
    } else if (hat === 24) {                            // űrhajós sisak
      p.rect(3, -1 + b, 11, 9, 'rgba(190,225,255,0.45)');
      p.rect(3, -1 + b, 11, 1, '#e8e8f0'); p.rect(3, -1 + b, 1, 9, '#e8e8f0'); p.rect(13, -1 + b, 1, 9, '#b8b8c4'); p.rect(3, 7 + b, 11, 1, '#b8b8c4');
      p.px(5, 0 + b, '#ffffff'); p.px(6, 1 + b, '#ffffff');
    } else if (hat === 25) {                            // nyuszifül
      for (const x of [6, 9]) { p.rect(x, -4 + b, 2, 5, '#f6f6f2'); p.px(x + (back ? 0 : 1), -3 + b, '#f0a0b8'); p.px(x + (back ? 0 : 1), -2 + b, '#f0a0b8'); }
    } else if (hat === 26) {                            // macskafül
      const ec = '#7a7a86', ei = '#f0a0b8';
      p.rect(5, 1 + b, 7, 1, '#5a5a66');
      for (const x of [5, 10]) { p.rect(x, -1 + b, 2, 2, ec); p.px(x + (x < 8 ? 0 : 1), -2 + b, ec); if (!back) p.px(x + (x < 8 ? 1 : 0), -1 + b, ei); }
    } else if (hat === 27) {                            // medvefül
      p.rect(5, 1 + b, 7, 1, '#6a4a30');
      for (const x of [4, 11]) { p.rect(x, -1 + b, 3, 2, '#8a6240'); p.px(x + 1, 0 + b, back ? '#8a6240' : '#d8a878'); p.px(x + 1, -1 + b, '#a07850'); }
    } else if (hat === 28) {                            // tűzoltósisak
      p.rect(5, -2 + b, 7, 3, '#c8281e'); p.rect(7, -3 + b, 3, 1, '#c8281e'); p.rect(3, 1 + b, 11, 1, '#9a1a12'); p.rect(5, -2 + b, 3, 1, '#e8584a');
      if (!back) { p.rect(7, -1 + b, 3, 2, '#f6d04a'); p.px(8, -1 + b, '#c8281e'); }
      else p.rect(3, 2 + b, 11, 1, '#9a1a12');
    } else if (hat === 29) {                            // rizskalap (kúp)
      const hc = '#e8c870', hd = '#c9a24f';
      p.px(8, -4 + b, hc); p.rect(7, -3 + b, 3, 1, hc); p.rect(6, -2 + b, 5, 1, hd); p.rect(5, -1 + b, 7, 1, hc); p.rect(4, 0 + b, 9, 1, hd); p.rect(2, 1 + b, 13, 1, hc);
      p.rect(2, 2 + b, 13, 1, hd); p.px(8, -4 + b, '#8e3b2e');
    } else if (hat === 30) {                            // pizsamasapka (hosszú csücsök, bojt)
      p.rect(5, -1 + b, 7, 3, '#6a8ad8'); p.rect(4, 1 + b, 9, 1, '#f2efe6');
      p.px(7, 0 + b, '#ffe070'); p.px(10, -1 + b, '#ffe070');
      const tx = dir === 1 ? 3 : 12; p.px(tx, -1 + b, '#6a8ad8'); p.px(tx + (dir === 1 ? -1 : 1), 0 + b, '#6a8ad8'); p.px(tx + (dir === 1 ? -1 : 1), 1 + b, '#6a8ad8'); p.px(tx + (dir === 1 ? -1 : 1), 2 + b, '#ffffff');
    } else if (hat === 31) {                            // papírkorona
      p.rect(5, 0 + b, 7, 2, '#f07ab0');
      for (const x of [5, 7, 9, 11]) { p.px(x, -1 + b, '#f07ab0'); }
      for (const x of [6, 8, 10]) p.px(x, -2 + b, '#f07ab0');
      p.px(6, 0 + b, '#ffffff'); p.px(8, 1 + b, '#f6d04a'); p.px(10, 0 + b, '#ffffff'); p.rect(5, 1 + b, 7, 1, '#d8528e');
    } else if (hat === 32) {                            // pilótasisak védőszemüveggel
      p.rect(4, -1 + b, 9, 3, '#7a4a2a'); p.rect(5, -1 + b, 3, 1, '#a06a3a');
      if (front) { p.rect(4, 3 + b, 1, 3, '#6a3a1e'); p.rect(12, 3 + b, 1, 3, '#6a3a1e'); }
      else if (back) p.rect(4, 3 + b, 9, 3, '#6a3a1e');
      else p.rect(backX - 1, 3 + b, 4, 3, '#6a3a1e');
      p.rect(4, 1 + b, 9, 1, '#2a2a32');
      if (!back) { p.rect(5, 0 + b, 3, 2, '#3a3a44'); p.rect(9, 0 + b, 3, 2, '#3a3a44'); p.px(6, 0 + b, '#8ad0f6'); p.px(10, 0 + b, '#8ad0f6'); }
    } else if (hat === 33) {                            // unikornisszarv
      p.rect(5, 1 + b, 7, 1, '#f2b0d0'); p.px(6, 1 + b, '#b49ae8'); p.px(10, 1 + b, '#8ad0f6');
      p.rect(7, 0 + b, 3, 1, '#fff6c0'); p.rect(8, -1 + b, 1, 1, '#f6d04a'); p.rect(8, -2 + b, 1, 1, '#ffffff'); p.px(8, -3 + b, '#f6d04a'); p.px(7, -1 + b, '#fff6c0');
    } else if (hat === 34) {                            // szombrero (nagy karimájú)
      p.rect(0, 1 + b, 16, 1, '#d8a840'); p.rect(1, 2 + b, 14, 1, '#b88a2a'); p.rect(6, -2 + b, 5, 3, '#e8c060'); p.rect(7, -3 + b, 3, 1, '#e8c060');
      p.rect(6, 0 + b, 5, 1, '#d83a3a'); for (const x of [6, 8, 10]) p.px(x, 0 + b, '#3e9a5a'); p.px(7, 0 + b, '#f6d04a'); p.px(9, 0 + b, '#f6d04a');
      for (const x of [1, 4, 11, 14]) p.px(x, 3 + b, '#d83a3a');
    } else if (hat === 35) {                            // gombakalap
      p.rect(5, -3 + b, 7, 1, '#d83a3a'); p.rect(3, -2 + b, 11, 2, '#d83a3a'); p.rect(3, 0 + b, 11, 2, '#c02828'); p.rect(4, 2 + b, 9, 1, '#f2e8d0');
      for (const [x, y] of [[5, -2], [9, -2], [7, 0], [11, 0], [4, 1], [8, 1]]) p.px(x, y + b, '#ffffff');
    }
    // Túlélőverseny: a felvett páncél (négy számjegy: fej, test, láb, lábfej — 1 bőr, 2 vas, 3 arany)
    if (look.arm) drawArmor(c, p, String(look.arm), { dir, f, b, front, back, side, backX, arm, skin, emote: !!emoteArms });
    // Emote-karok (integetés, taps, izmozás…): a kar a ruha színe, a kéz bőrszínű (páncélban kesztyűs)
    if (emoteArms) {
      const hand = sh === 6 || sh === 17 ? shade(arm, 1.15) : skin;
      for (const [pts, hands] of ARM_POSES[arms]) {
        for (const [x, y] of pts) p.px(x, y, arm);
        for (const [x, y] of hands) p.px(x, y, hand);
      }
    }
  }

  // Páncélszínek szintenként: [alap, árnyék, csillanás] — bőr, vas, arany
  const ARMOR_COL = [null, ['#8a5a30', '#5e3a1c', '#b8844c'], ['#aab0ba', '#6a707a', '#eef2f6'], ['#8a78d8', '#4a3a8a', '#ddd2ff'], ['#e8c040', '#a07a1e', '#fff2a8'],
    ['#8a6a44', '#5a4028', '#c9a878'], ['#3c3c52', '#1e1e2c', '#6e6ea0'], ['#c8402e', '#7a1a14', '#ff9a5a'], ['#8ad8f0', '#3a86b8', '#eafcff'], ['#5aa04a', '#2e6a2a', '#b8e88a']];   // 5 barbár, 6 árnyék, 7 sárkány, 8 jég, 9 erdő
  /**
   * A páncél a kész alakra: sisak a fejre, mellvért vállvérttel a testre. A láb- és lábfejvértnél a már megrajzolt
   * lábak képpontjait színezzük át — így minden lépéskockán és minden irányból a lábon marad.
   */
  function drawArmor(c, p, code, o) {
    const [h, bd, lg, ft] = code.split('').map(Number);
    const { dir, f, b, front, back, side, backX } = o;
    if (lg || ft) {
      const img = c.getImageData(0, 0, CH_W, CH_H), d = img.data;
      const on = (x, y) => x >= 0 && x < CH_W && d[((y + OY) * CH_W + x) * 4 + 3] >= 200;
      const out = [];
      for (let y = 12; y <= 14; y++) for (let x = 3; x < 14; x++) {
        const tier = y === 14 ? ft : lg;
        if (!tier || !on(x, y)) continue;
        const C = ARMOR_COL[tier];
        out.push([x, y, !on(x + 1, y) ? C[1] : !on(x - 1, y) || (y === 12 && tier > 1) ? C[2] : C[0]]);
      }
      for (const [x, y, col] of out) p.px(x, y, col);
    }
    if (bd) {
      const [m, dk, hi] = ARMOR_COL[bd];
      if (!side && !o.emote && bd > 1) { p.rect(4, 8 + b, 1, 3, dk); p.rect(12, 8 + b, 1, 3, dk); }   // láncing az ujjakon
      p.rect(5, 8 + b, 7, 4 - b, m);
      p.rect(5, 8 + b, 7, 1, hi);
      p.rect(11, 9 + b, 1, 3 - b, dk);
      if (bd === 1) { if (!back) { p.px(8, 9 + b, dk); p.px(8, 10 + b, dk); p.px(7, 9 + b, hi); p.px(9, 10 + b, hi); } }   // fűzés
      else {
        if (front) { p.px(8, 9 + b, hi); p.rect(8, 10 + b, 1, 2 - b, dk); }
        p.rect(5, 11, 7, 1, dk);                                                           // öv
        if (bd === 4 && front) { p.px(8, 9 + b, '#d83a3a'); p.px(6, 9 + b, hi); p.px(10, 9 + b, hi); }   // drágakő, aranyveret
        if (bd === 3 && front) { p.px(7, 9 + b, '#f0eaff'); p.px(8, 10 + b, '#f0eaff'); p.px(7, 11, '#f0eaff'); }   // holdsarló a mellvérten
      }
      if (!side) { p.rect(3, 8 + b, 2, 2, m); p.rect(12, 8 + b, 2, 2, m); p.px(3, 8 + b, hi); p.px(13, 9 + b, dk); }   // vállvért
      else {
        // oldalnézetben a kar a test előtt van: újra rá kell rajzolni (páncélban kesztyűsen)
        const sw = f === 1 || f === 4 ? 1 : f === 2 || f === 3 ? -1 : 0, ax = dir === 1 ? 8 + sw : 8 - sw;
        p.rect(ax, 9 + b, 1, 3, bd > 1 ? dk : o.arm); p.px(ax, 12 + b, bd > 1 ? m : o.skin);
        p.rect(7, 8 + b, 3, 2, m); p.px(7, 8 + b, hi);
      }
      if (bd === 5) {                                                                      // barbár: prém gallér és váll, arany csat
        p.rect(5, 8 + b, 7, 1, '#efe6cf'); if (!side) { p.rect(3, 8 + b, 2, 1, '#efe6cf'); p.rect(12, 8 + b, 2, 1, '#efe6cf'); }
        p.rect(5, 11, 7, 1, '#4a3220'); if (front) p.px(8, 11, '#e8c040');
      }
      if (bd === 6) {                                                                      // árnyék: tüskés váll, derengő kapocs
        if (!side) { p.px(3, 7 + b, dk); p.px(13, 7 + b, dk); }
        if (front) { p.px(8, 9 + b, '#3affd0'); p.px(8, 10 + b, hi); }
        p.rect(5, 11, 7, 1, '#2a1a4a');
      }
      if (bd === 7) {                                                                      // sárkány: tüskés váll, pikkelysorok, drágakő
        if (!side) { p.px(3, 7 + b, '#f6e8c8'); p.px(2, 6 + b, '#f6e8c8'); p.px(13, 7 + b, '#f6e8c8'); p.px(14, 6 + b, '#f6e8c8'); }
        if (front) { p.px(8, 9 + b, '#ffd030'); for (const x of [6, 8, 10]) p.px(x, 10 + b, hi); for (const x of [7, 9]) p.px(x, 9 + b, hi); }
        else if (back) for (const x of [6, 8, 10]) p.px(x, 9 + b, hi);
      }
      if (bd === 8) {                                                                      // jég: kristályos váll, fehér középdrágakő
        if (!side) { p.px(3, 7 + b, hi); p.px(3, 6 + b, '#ffffff'); p.px(13, 7 + b, hi); p.px(13, 6 + b, '#ffffff'); }
        if (front) { p.px(8, 9 + b, '#ffffff'); p.px(7, 10 + b, hi); p.px(9, 10 + b, hi); }
        p.rect(5, 11, 7, 1, '#3a86b8');
      }
      if (bd === 9) {                                                                      // erdő: levélminta, kötött indaöv
        for (const [x, y] of [[6, 9], [9, 9], [7, 10], [10, 10], [5, 10]]) p.px(x, y + b, hi);
        p.rect(5, 11, 7, 1, '#6a4a2a');
        if (!side) { p.px(3, 8 + b, hi); p.px(13, 8 + b, hi); }
      }
    }
    if (h) {
      const [m, dk, hi] = ARMOR_COL[h];
      if (h === 1) {                                     // bőrsapka
        p.rect(5, 0 + b, 7, 3, m); p.rect(4, 2 + b, 9, 1, dk); p.rect(6, 0 + b, 2, 1, hi);
        if (back) p.rect(5, 3 + b, 7, 2, m);
      } else if (h === 6) {                              // árnyékkámzsa: csúcsos, a vállra lehajló csuklya
        p.rect(5, -1 + b, 7, 1, m); p.rect(4, 0 + b, 9, 3, m); p.px(8, -2 + b, m); p.rect(7, -1 + b, 3, 1, m); p.rect(5, -1 + b, 2, 1, hi);
        p.rect(4, 2 + b, 9, 1, dk);
        if (front) { p.rect(4, 3 + b, 1, 5, m); p.rect(12, 3 + b, 1, 5, dk); p.rect(5, 3 + b, 7, 1, dk); }
        else if (back) { p.rect(4, 3 + b, 9, 5, m); p.rect(4, 7 + b, 9, 1, dk); }
        else { p.rect(backX - 1, 3 + b, 4, 5, m); p.rect(dir === 1 ? 4 : 11, 3 + b, 2, 1, dk); }
      } else if (h === 8) {                              // jégkorona: kristálycsúcsok a homlokon
        p.rect(4, 1 + b, 9, 1, dk); p.rect(4, 1 + b, 9, 1, m); p.px(4, 1 + b, hi);
        for (const [x, ht] of [[5, 2], [7, 3], [8, 4], [9, 3], [11, 2]]) { p.rect(x, 1 + b - ht, 1, ht, m); p.px(x, 1 + b - ht, hi); }
        if (front) p.px(8, 2 + b, '#ffffff');
      } else if (h === 9) {                              // levélkoszorú: indaszalag, levelek, bogyók
        p.rect(4, 1 + b, 9, 1, dk);
        for (const [x, y] of [[5, 0], [7, 0], [9, 0], [11, 0], [6, -1], [10, -1], [8, -1], [4, 0], [12, 0]]) p.px(x, y + b, (x + y) & 1 ? hi : m);
        if (front) { p.px(7, 2 + b, '#e0402e'); p.px(10, 2 + b, '#e0402e'); }
      } else {                                           // sisak: kupola, tarkóvédő, elöl orrvédő; az aranyon taréj
        p.rect(5, -1 + b, 7, 1, m); p.rect(4, 0 + b, 9, 3, m);
        p.rect(5, -1 + b, 3, 1, hi); p.px(4, 0 + b, hi); p.rect(12, 0 + b, 1, 3, dk);
        if (front) { p.rect(4, 3 + b, 1, 4, m); p.rect(12, 3 + b, 1, 4, dk); p.rect(5, 3 + b, 7, 1, dk); p.px(8, 4 + b, m); p.px(8, 5 + b, m); }
        else if (back) { p.rect(4, 3 + b, 9, 4, m); p.rect(4, 6 + b, 9, 1, dk); }
        else { p.rect(backX - 1, 3 + b, 4, 4, m); p.rect(dir === 1 ? 4 : 11, 3 + b, 2, 1, dk); }
        if (h === 3) { p.px(4, -1 + b, '#e8e0d0'); p.px(3, -2 + b, '#e8e0d0'); p.px(12, -1 + b, '#e8e0d0'); p.px(13, -2 + b, '#e8e0d0'); }   // holdacél: két kis szarv
        if (h === 5) {                                                                   // szarvak: kifelé, majd felfelé hajlanak
          for (const [x, y] of [[3, 1], [3, 0], [2, -1], [2, -2], [13, 1], [13, 0], [14, -1], [14, -2]]) p.px(x, y + b, '#efe6cf');
          p.px(2, -2 + b, '#c9b890'); p.px(14, -2 + b, '#c9b890'); p.rect(4, 2 + b, 9, 1, dk);
        }
        if (h === 7) {                                                                   // sárkány: hátrasimuló szarvak, lángtaréj
          for (const [x, y] of [[3, 0], [2, -1], [2, -2], [3, -3], [13, 0], [14, -1], [14, -2], [13, -3]]) p.px(x, y + b, '#f6e8c8');
          p.rect(7, -3 + b, 3, 2, '#ffb030'); p.px(8, -4 + b, '#ffe08a'); if (front) { p.px(6, 3 + b, '#ffd030'); p.px(10, 3 + b, '#ffd030'); }
        }
        if (h === 4) { p.rect(7, -3 + b, 3, 2, '#c0443a'); p.px(8, -4 + b, '#e86a5a'); if (front) p.px(8, 1 + b, '#d83a3a'); }       // arany: taréj, homlokdísz
      }
    }
  }

  // Nadrágszínek és cipők (a bolt shop.js sorrendjében); null cipő = mezítláb.
  const PANTS = ['#3b302a', '#1e1c22', '#3a5a8a', '#3e5a2e', '#9a2f28', '#d8d2c4', '#4a3a6a', '#2a2240',
                 '#5a6a3a', '#4a4e56', '#9aa0aa', '#1c1c22', '#4a6a9a', '#2a6a3a'];
  const SHOES = ['#241b16', '#5a3a22', '#c0443a', '#f2efe6', '#e8c040', null, '#9aa0aa', '#f2efe6', '#5aff5a', '#5a2a8a'];

  /**
   * Kisállat: 12×16 képkockák (fölül 4 sor hely a kalapnak), 4 irány × 2 kocka, a gazdája mögött kocog.
   * Maga az állat a keret alsó 12×12-es részébe kerül.
   */
  const PET_W = 12, PET_H = 16, PET_TOP = 4;
  function drawPet(c, kind, dir, f) {
    const p = painter(c, 0, PET_TOP);
    const up = f ? 1 : 0;
    const side = dir === 1 || dir === 2, flip = dir === 1;
    const X = x => (flip ? 11 - x : x);
    const px = (x, y, col) => p.px(X(x), y, col), rect = (x, y, w, h, col) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) px(x + i, y + j, col); };
    if (kind === 1 || kind === 2) {                     // macska / kutya
      const fur = kind === 1 ? '#1c1a20' : '#b07c48', furD = kind === 1 ? '#0e0c12' : '#8a5f35', eye = kind === 1 ? '#f3d36b' : '#1c1a20';
      rect(2, 6 - up, 7, 3, fur); rect(2, 9, 1, 2, furD); rect(7, 9, 1, 2, furD); rect(3 + up, 9, 1, 2, furD); rect(6 - up, 9, 1, 2, furD);
      if (side) { rect(7, 3 - up, 4, 4, fur); px(10, 4 - up, eye); px(11, 5 - up, kind === 2 ? '#1c1a20' : fur); px(7, 2 - up, fur); px(9, 2 - up, fur); if (kind === 2) rect(8, 2 - up, 2, 2, furD); rect(0, kind === 1 ? 3 : 5, 2, kind === 1 ? 4 : 2, fur); }
      else { rect(3, 2 - up, 6, 5, fur); px(3, 1 - up, fur); px(8, 1 - up, fur); if (dir === 0) { px(4, 4 - up, eye); px(7, 4 - up, eye); px(5, 5 - up, '#e8a0a0'); } }
    } else if (kind === 3 || kind === 4) {              // denevér / holló (repül)
      const body = kind === 3 ? '#4a3a5a' : '#14121a', wing = kind === 3 ? '#6a5484' : '#2a2834';
      const fl = f ? 2 : 0;
      rect(4, 4, 4, 3, body); px(4, 3, body); px(7, 3, body);
      rect(0, 3 + fl, 4, 2, wing); rect(8, 3 + fl, 4, 2, wing); px(0, 2 + fl, wing); px(11, 2 + fl, wing);
      px(5, 5, kind === 3 ? '#ff4a3a' : '#f3d36b'); px(6, 5, kind === 3 ? '#ff4a3a' : '#f3d36b');
      if (kind === 4) { px(side ? 8 : 6, 6, '#e8c040'); rect(5, 7, 2, 2, wing); }
    } else if (kind === 5) {                            // béka
      rect(3, 6 - up, 6, 4, '#4a8a2a'); rect(2, 9, 2, 1, '#3a6a22'); rect(8, 9, 2, 1, '#3a6a22');
      px(3, 5 - up, '#4a8a2a'); px(8, 5 - up, '#4a8a2a'); px(3, 5 - up, '#f2efe6'); px(8, 5 - up, '#f2efe6'); px(4, 5 - up, '#1c1a20'); px(7, 5 - up, '#1c1a20');
      rect(4, 8 - up, 4, 1, '#8aca5a');
    } else if (kind === 7 || kind === 16 || kind === 14) {   // róka / farkaskölyök / csontkutya
      const fur = kind === 7 ? '#e07a2a' : kind === 16 ? '#7a7680' : '#e8e4d8', furD = kind === 7 ? '#a8501a' : kind === 16 ? '#55525c' : '#b8b4a8';
      const eye = kind === 16 ? '#ffd040' : kind === 14 ? '#1c1a20' : '#1c1a20';
      rect(2, 6 - up, 7, 3, fur); rect(2, 9, 1, 2, furD); rect(7, 9, 1, 2, furD); rect(3 + up, 9, 1, 2, furD); rect(6 - up, 9, 1, 2, furD);
      if (kind === 14) { for (let x = 3; x < 8; x += 2) px(x, 7 - up, '#8a867c'); }
      if (side) {
        rect(7, 3 - up, 4, 4, fur); px(10, 4 - up, eye); px(11, 5 - up, '#1c1a20'); px(7, 2 - up, fur); px(8, 1 - up, fur); px(9, 2 - up, fur);
        rect(0, 4, 2, 3, fur); if (kind === 7) px(0, 4, '#f6f1e6');
        if (kind === 7) rect(8, 6 - up, 2, 1, '#f6f1e6');
      } else {
        rect(3, 2 - up, 6, 5, fur); px(3, 0 - up, fur); px(3, 1 - up, fur); px(8, 0 - up, fur); px(8, 1 - up, fur);
        if (dir === 0) { px(4, 4 - up, eye); px(7, 4 - up, eye); px(5, 5 - up, '#1c1a20'); px(6, 5 - up, '#1c1a20'); if (kind === 7) rect(4, 6 - up, 4, 1, '#f6f1e6'); }
      }
    } else if (kind === 8) {                            // bagoly (repül)
      const fl = f ? 1 : 0;
      rect(3, 3, 6, 6, '#8a5a30'); rect(4, 5, 4, 3, '#c8a070'); px(3, 2, '#8a5a30'); px(8, 2, '#8a5a30');
      if (dir !== 3) { rect(3, 3, 2, 2, '#f6f1e6'); rect(7, 3, 2, 2, '#f6f1e6'); px(4, 4, '#1c1a20'); px(7, 4, '#1c1a20'); px(5, 5, '#e8c040'); px(6, 5, '#e8c040'); }
      rect(0, 4 + fl, 3, 3, '#6a4220'); rect(9, 4 + fl, 3, 3, '#6a4220');
    } else if (kind === 9) {                            // nyuszi (ugrál)
      const hop = f ? 2 : 0;
      rect(3, 6 - hop, 6, 4, '#f6f6f2'); px(2, 8 - hop, '#f6f6f2');
      rect(side ? 6 : 4, 3 - hop, 4, 4, '#f6f6f2');
      rect(side ? 7 : 4, 0 - hop, 1, 3, '#f6f6f2'); rect(side ? 8 : 7, 0 - hop, 1, 3, '#f6f6f2'); px(side ? 7 : 4, 1 - hop, '#f0a0b8');
      if (dir !== 3) { px(side ? 9 : 5, 4 - hop, '#1c1a20'); if (!side) px(6, 4 - hop, '#1c1a20'); px(side ? 10 : 5, 5 - hop, '#f088a8'); }
    } else if (kind === 10) {                           // kis szellem (lebeg)
      const w = 'rgba(240,244,255,0.85)';
      rect(3, 2, 6, 7, w); rect(2, 4, 8, 4, w); px(3, 9 + (f ? 1 : 0), w); px(6, 9 + (f ? 0 : 1), w); px(8, 9 + (f ? 1 : 0), w);
      if (dir !== 3) { rect(4, 4, 1, 2, '#1c1a20'); rect(7, 4, 1, 2, '#1c1a20'); px(5, 7, '#1c1a20'); px(6, 7, '#1c1a20'); }
    } else if (kind === 11) {                           // pingvin (totyog)
      rect(3, 2 + up, 6, 8, '#1c1c22'); rect(4, 4 + up, 4, 5, '#f6f6f2');
      if (dir !== 3) { px(4, 3 + up, '#f6f6f2'); px(7, 3 + up, '#f6f6f2'); px(5, 3 + up, '#1c1a20'); rect(5, 4 + up, 2, 1, '#f08a2a'); }
      rect(2, 5 + up, 1, 3, '#1c1c22'); rect(9, 5 + up, 1, 3, '#1c1c22'); rect(3, 10, 2, 1, '#f08a2a'); rect(7, 10, 2, 1, '#f08a2a');
    } else if (kind === 12) {                           // főnix (repül, lángfarok)
      const fl = f ? 2 : 0;
      rect(4, 4, 4, 3, '#e0402e'); rect(side ? 7 : 5, 2, 3, 3, '#f08a2a'); px(side ? 9 : 6, 3, '#1c1a20'); px(side ? 10 : 7, 3, '#ffd040');
      rect(0, 3 + fl, 4, 2, '#f08a2a'); rect(8, 3 + fl, 4, 2, '#f08a2a'); px(0, 2 + fl, '#ffd040'); px(11, 2 + fl, '#ffd040');
      px(side ? 3 : 5, 7, '#ffd040'); px(side ? 2 : 6, 8, '#f08a2a'); px(side ? 1 : 5, 9, '#e0402e'); px(side ? 2 : 7, 9 + (f ? 1 : 0), '#ffd040');
    } else if (kind === 13) {                           // teknős
      rect(2, 5, 8, 4, '#3e7a2e'); rect(3, 4, 6, 1, '#3e7a2e'); for (const [x, y] of [[4, 5], [7, 5], [5, 7]]) rect(x, y, 2, 1, '#2a5a1e');
      rect(side ? 9 : 4, side ? 6 : (dir === 0 ? 8 : 3), 3, 2, '#8aba5a'); if (dir === 0) { px(4, 9, '#1c1a20'); px(6, 9, '#1c1a20'); }
      px(2 + up, 9, '#8aba5a'); px(9 - up, 9, '#8aba5a');
    } else if (kind === 15) {                           // egyszarvú (kis póni)
      rect(2, 5 - up, 7, 4, '#f6f6f2'); rect(2, 9, 1, 2, '#e0dcd0'); rect(8, 9, 1, 2, '#e0dcd0'); rect(4 + up, 9, 1, 2, '#e0dcd0'); rect(6 - up, 9, 1, 2, '#e0dcd0');
      rect(side ? 8 : 4, 2 - up, 3, 4, '#f6f6f2'); px(side ? 10 : 5, 0 - up, '#e8c040'); px(side ? 10 : 5, 1 - up, '#e8c040');
      px(side ? 7 : 3, 2 - up, '#e0402e'); px(side ? 7 : 3, 3 - up, '#f6d04a'); px(side ? 7 : 3, 4 - up, '#5ab84a'); px(side ? 7 : 3, 5 - up, '#3a7ad8'); px(1, 5, '#a866e0'); px(0, 6, '#e0402e');
      if (dir !== 3) px(side ? 10 : 5, 3 - up, '#1c1a20');
    } else if (kind === 6) {                            // kis sárkány
      rect(3, 5 - up, 6, 4, '#3e9a5a'); rect(4, 8, 4, 1, '#e8c860');
      rect(side ? 7 : 4, 2 - up, 4, 4, '#3e9a5a'); px(side ? 10 : 5, 3 - up, '#ff4a3a'); if (!side) px(8, 3 - up, '#ff4a3a');
      px(side ? 7 : 4, 1 - up, '#e8c860'); px(side ? 9 : 7, 1 - up, '#e8c860');
      rect(0, 3 + (f ? 1 : 0), 3, 2, '#2e7a46'); rect(9, 3 + (f ? 1 : 0), 3, 2, '#2e7a46');
      rect(1, 8, 2, 1, '#3e9a5a'); px(0, 7, '#3e9a5a');
      rect(4, 9, 1, 2, '#2e7a46'); rect(7, 9, 1, 2, '#2e7a46');
    } else if (kind === 17) {                           // panda
      const W = '#f6f6f2', K = '#26242a';
      if (side) {
        rect(2, 5 - up, 7, 5, W); rect(5, 5 - up, 2, 5, K); rect(7, 2 - up, 4, 5, W); rect(7, 1 - up, 2, 2, K); rect(9, 3 - up, 1, 2, K); px(10, 5 - up, K); rect(2, 9, 2, 2, K); rect(7, 9, 2, 2, K);
      } else {
        rect(3, 6 - up, 6, 4, W); rect(2, 6 - up, 1, 3, K); rect(9, 6 - up, 1, 3, K); rect(3, 2 - up, 6, 4, W); rect(3, 1 - up, 2, 2, K); rect(7, 1 - up, 2, 2, K);
        rect(3, 9, 2, 2, K); rect(7, 9, 2, 2, K);
        if (dir === 0) { rect(4, 3 - up, 1, 2, K); rect(7, 3 - up, 1, 2, K); px(5, 5 - up, K); px(6, 5 - up, K); }
      }
    } else if (kind === 18) {                           // mosómedve
      const G = '#8a8a94', D = '#5a5a64', K = '#1c1a20';
      if (side) {
        rect(2, 6 - up, 7, 4, G); rect(7, 3 - up, 4, 4, G); px(7, 2 - up, D); px(9, 2 - up, D); rect(8, 4 - up, 3, 1, K); px(10, 4 - up, '#f6f6f2'); px(11, 5 - up, K);
        rect(0, 5, 2, 4, G); px(0, 6, D); px(1, 8, D); rect(2, 9, 2, 2, D); rect(7, 9, 2, 2, D);
      } else {
        rect(3, 6 - up, 6, 4, G); rect(3, 2 - up, 6, 4, G); px(3, 1 - up, D); px(8, 1 - up, D); rect(3, 9, 2, 2, D); rect(7, 9, 2, 2, D);
        if (dir === 0) { rect(3, 3 - up, 6, 1, K); px(4, 3 - up, '#f6f6f2'); px(7, 3 - up, '#f6f6f2'); px(5, 5 - up, K); px(6, 5 - up, K); }
        else { rect(8, 8, 2, 3, G); px(9, 9, D); }
      }
    } else if (kind === 19) {                           // sün
      const S = '#6a4a30', S2 = '#4a3220', F = '#e8c8a0', K = '#1c1a20';
      if (side) {
        rect(1, 4 - up, 8, 5, S); for (const x of [1, 3, 5, 7]) px(x, 3 - up, S2); for (const x of [2, 4, 6, 8]) px(x, 4 - up, S2);
        rect(8, 6 - up, 3, 3, F); px(10, 7 - up, K); px(11, 8 - up, K); rect(2, 9, 2, 2, '#8a6a4a'); rect(7, 9, 2, 2, '#8a6a4a');
      } else {
        rect(2, 3 - up, 8, 6, S); for (const x of [2, 4, 6, 8]) px(x, 2 - up, S2); for (const x of [3, 5, 7, 9]) px(x, 3 - up, S2);
        if (dir === 0) { rect(4, 6 - up, 4, 3, F); px(5, 7 - up, K); px(7, 7 - up, K); px(6, 8 - up, K); }
        rect(3, 9, 2, 2, '#8a6a4a'); rect(7, 9, 2, 2, '#8a6a4a');
      }
    } else if (kind === 20) {                           // csibe (ugrál)
      const Y = '#f6d84a', Y2 = '#d8b82a', O = '#f08a2a', K = '#1c1a20';
      if (side) {
        rect(2, 4 - up, 7, 6, Y); rect(6, 2 - up, 4, 4, Y); px(10, 4 - up, O); px(11, 4 - up, O); px(9, 3 - up, K); rect(2, 6 - up, 3, 2, Y2); px(1, 5 - up, Y);
      } else {
        rect(3, 3 - up, 6, 7, Y); rect(2, 6 - up, 1, 2, Y2); rect(9, 6 - up, 1, 2, Y2); px(5, 2 - up, Y); px(6, 1 - up, Y);
        if (dir === 0) { px(4, 4 - up, K); px(7, 4 - up, K); rect(5, 5 - up, 2, 1, O); }
      }
      px(side ? 4 : 4, 10, O); px(side ? 7 : 7, 10, O);
    } else if (kind === 21) {                           // kis robot
      const M = '#aab0ba', H = '#c8ced8', D = '#6a707a', E = '#5ad0ff';
      rect(3, 6, 6, 4, M); rect(3, 6, 6, 1, H); rect(side ? 4 : 3, 2, side ? 5 : 6, 4, H); px(side ? 6 : 6, 1, D); px(side ? 6 : 6, 0, f ? '#ff5a5a' : '#6a2a2a');
      rect(2, 10, 3, 1, D); rect(7, 10, 3, 1, D);
      if (side) { px(8, 3, E); px(8, 4, E); rect(7, 7, 2, 2, D); }
      else { rect(2, 6, 1, 3, D); rect(9, 6, 1, 3, D); if (dir === 0) { px(4, 3, E); px(7, 3, E); rect(5, 5, 2, 1, D); px(5, 7, '#5aff8a'); px(7, 7, '#ff5a5a'); } else rect(5, 7, 2, 2, D); }
    } else if (kind === 22) {                           // pillangó (repül)
      const w1 = '#f08ad0', w2 = '#a866e0', fl = f ? 1 : 0;
      rect(5, 4, 2, 5, '#2a1a2a'); px(5, 3, '#2a1a2a'); px(6, 3, '#2a1a2a'); px(4, 2, '#2a1a2a'); px(7, 2, '#2a1a2a');
      if (side) { rect(3, 3 + fl, 4, 3, w1); rect(4, 6 - fl, 3, 3, w2); px(4, 4 + fl, '#ffffff'); }
      else {
        const ww = fl ? 3 : 4;
        rect(7, 2 + fl, ww, 3, w1); rect(7, 5, ww - 1, 3, w2); rect(5 - ww, 2 + fl, ww, 3, w1); rect(6 - ww, 5, ww - 1, 3, w2);
        px(8, 3 + fl, '#ffffff'); px(3, 3 + fl, '#ffffff'); px(8, 6, '#ffe070'); px(3, 6, '#ffe070');
      }
    } else if (kind === 23) {                           // hóember (ugrál)
      const W = '#f6f6f2', S = '#c8d8e8', K = '#1c1a20';
      rect(2, 7 - up, 8, 4, W); rect(1, 8 - up, 10, 2, W); rect(3, 4 - up, 6, 3, W); rect(3, 1 - up, 6, 3, W); rect(4, 0 - up, 4, 1, K); px(3, 1 - up, K);
      rect(3, 10, 6, 1, S);
      rect(3, 4 - up, 6, 1, '#d83a3a');
      if (dir !== 3) { px(4, 2 - up, K); px(7, 2 - up, K); px(side ? 9 : 5, 3 - up, '#f08a2a'); if (!side) px(6, 3 - up, '#f08a2a'); px(5, 6 - up, K); px(6, 8 - up, K); }
      px(1, 5 - up, '#6a4a2a'); px(10, 5 - up, '#6a4a2a'); px(0, 4 - up, '#6a4a2a'); px(11, 4 - up, '#6a4a2a');
    } else if (kind === 24) {                           // kis dínó
      const G = '#5ab84a', D = '#3a8a30', B = '#e8e0a0', O = '#f08a2a', K = '#1c1a20';
      if (side) {
        rect(2, 6 - up, 6, 3, G); rect(7, 3 - up, 4, 3, G); px(11, 4 - up, G); px(9, 4 - up, K); rect(0, 7, 2, 2, G); px(0, 8, D);
        for (const x of [3, 5, 7]) px(x, 5 - up, O); rect(3, 8 - up, 4, 1, B); rect(3, 9, 1, 2, D); rect(6, 9, 1, 2, D);
      } else {
        rect(3, 6 - up, 6, 4, G); rect(3, 2 - up, 6, 4, G); px(5, 1 - up, O); px(6, 1 - up, O); rect(3, 9, 2, 2, D); rect(7, 9, 2, 2, D);
        if (dir === 0) { rect(4, 7 - up, 4, 3, B); px(4, 3 - up, K); px(7, 3 - up, K); rect(5, 5 - up, 2, 1, D); }
        else { for (const y of [6, 8]) px(5, y - up, O); px(6, 7 - up, O); rect(8, 9, 2, 1, G); px(10, 9, D); }
      }
    }
  }
  // Oldalnézetben a fej közepe (x) fajtánként; szemből mind középen van. NECK: a nyakörv sora a fejtetőhöz képest.
  const PET_SIDE_CX = { 1: 8.5, 2: 8.5, 3: 5.5, 4: 5.5, 5: 5.5, 6: 8.5, 7: 8.5, 8: 5.5, 9: 9.5, 10: 5.5, 11: 5.5, 12: 8, 13: 10, 14: 8.5, 15: 9, 16: 8.5, 17: 8.5, 18: 8.5, 19: 9.5, 20: 8, 21: 6.5, 22: 5.5, 23: 5.5, 24: 9 };
  const PET_NECK = { 1: 4, 2: 4, 3: 2, 4: 2, 5: 1, 6: 3, 7: 4, 8: 3, 9: 3, 10: 5, 11: 3, 12: 2, 13: 4, 14: 4, 15: 5, 16: 4, 17: 2, 18: 2, 19: 5, 20: 3, 21: 2, 22: 3, 23: 1, 24: 3 };
  // Színváltozatok: a világosságot egy új színskálára vetítjük (sötét → világos), a = átlátszóság.
  const PET_VARIANTS = [null,
    { lo: [30, 70, 120], hi: [236, 252, 255] },                           // jeges
    { lo: [96, 58, 8], mid: [232, 176, 48], hi: [255, 246, 190] },        // arany
    { lo: [96, 130, 170], hi: [244, 252, 255], a: 0.62 },                 // szellemjárta
    { lo: [14, 8, 24], hi: [110, 60, 150], glow: [255, 90, 255] }         // árnyék
  ];
  function recolorPet(ctx, pv) {
    const V = PET_VARIANTS[pv];
    if (!V) return;
    const img = ctx.getImageData(0, 0, PET_W, PET_H), d = img.data;
    const mix = (a, b, t) => a + (b - a) * t;
    // Ami ritka, élénk szín a képen (szem, csőr), az izzik; a nagy színes foltok (rókabunda) nem.
    const count = {};
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = d[i] + ',' + d[i + 1] + ',' + d[i + 2]; count[k] = (count[k] || 0) + 1; }
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const l = Math.min(1, (0.3 * r + 0.59 * g + 0.11 * b) / 255 * 1.25);
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      let c;
      if (V.glow && sat > 120 && l > 0.45 && count[r + ',' + g + ',' + b] <= 3) c = V.glow;                     // izzó szem
      else if (V.mid) c = l < 0.5 ? V.lo.map((v, k) => mix(v, V.mid[k], l * 2)) : V.mid.map((v, k) => mix(v, V.hi[k], (l - 0.5) * 2));
      else c = V.lo.map((v, k) => mix(v, V.hi[k], l));
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
      if (V.a) d[i + 3] = d[i + 3] * V.a;
    }
    ctx.putImageData(img, 0, 0);
  }
  // Kalapkák: soronként, középre igazítva; a betűk színek. A legalsó sor a fejtetőre ül.
  const PACC_COL = { r: '#d83a3a', R: '#8a1a1a', k: '#1c1a22', y: '#f2c94c', Y: '#fff2a0', b: '#4a8ae8', p: '#f07ab0', v: '#6a3aa8', w: '#f6f6f2', g: '#5ac85a' };
  const PACC_HATS = {
    3: { rows: ['pp.pp', '.prp.'] },
    4: { rows: ['.kkk.', '.kkk.', '.krk.', 'kkkkk'] },
    5: { rows: ['y.Y.y', 'yyyyy', 'yryby'] },
    6: { rows: ['..Y..', '..b..', '.bpb.', 'bpbpb'] },
    7: { rows: ['...v.', '..vv.', '.vYv.', 'vvvvv'] },
    8: { rows: ['.YYY.', 'y...y', '.yyy.'], gap: 2 },
    10: { rows: ['....w', '..rr.', '.rrr.', 'wwwww'] }
  };
  const PACC_COLLAR = { 1: ['#d83a3a'], 2: ['#3a6ad8', '#f2c94c'], 9: ['#2a2830', null, '#d8d8e0'] };
  function petAccessory(ctx, kind, dir, pacc) {
    if (!pacc) return;
    const img = ctx.getImageData(0, 0, PET_W, PET_H), d = img.data;
    const side = dir === 1 || dir === 2;
    let cx = side ? PET_SIDE_CX[kind] || 8.5 : 5.5;
    if (dir === 1) cx = 11 - cx;
    const c0 = Math.round(cx - 0.5), c1 = c0 + 1;
    const solid = (x, y) => x >= 0 && x < PET_W && y >= 0 && y < PET_H && d[(y * PET_W + x) * 4 + 3] > 0;
    let top = PET_H;
    for (let y = 0; y < PET_H && top === PET_H; y++) if (solid(c0, y) || solid(c1, y)) top = y;
    if (top === PET_H) return;
    const put = (x, y, col) => { if (x >= 0 && x < PET_W && y >= 0 && y < PET_H) { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); } };
    const hat = PACC_HATS[pacc];
    if (hat) {
      const rows = hat.rows, w = rows[0].length, x0 = Math.round(cx - w / 2 + 0.01);
      const base = top - (hat.gap || 0);
      rows.forEach((row, j) => {
        const y = base - (rows.length - 1 - j);
        for (let i = 0; i < w; i++) {
          const ch = row[dir === 1 ? w - 1 - i : i];
          if (PACC_COL[ch]) put(x0 + i, y, PACC_COL[ch]);
        }
      });
      return;
    }
    const col = PACC_COLLAR[pacc];
    if (!col) return;
    const ny = top + (PET_NECK[kind] || 4);
    let band = 0;
    for (let x = c0 - 2; x <= c1 + 2; x++) if (solid(x, ny)) { put(x, ny, col[0]); band++; }
    if (!band) return;
    if (col[1] && dir !== 3) { put(Math.round(cx - 0.5), ny + 1, col[1]); }                        // csengő
    if (col[2]) for (let x = c0 - 2; x <= c1 + 2; x += 2) if (solid(x, ny)) put(x, ny, col[2]);                // szegecsek
  }
  /** A kisállat lapja: kind fajta, pv színváltozat, pacc kellék. */
  function petSheet(kind, pv, pacc) {
    const c = document.createElement('canvas');
    c.width = PET_W * 2; c.height = PET_H * 4;
    const ctx = c.getContext('2d');
    for (const dir of [0, 1, 2, 3]) for (const f of [0, 1]) {
      const cc = document.createElement('canvas'); cc.width = PET_W; cc.height = PET_H;
      const g = cc.getContext('2d');
      drawPet(g, kind, dir, f);
      recolorPet(g, pv | 0);
      petAccessory(g, kind, dir, pacc | 0);
      ctx.drawImage(cc, f * PET_W, dir * PET_H);
    }
    return c;
  }

  /**
   * Vérfarkas-bundák (a bolt fur sorrendjében): alap, sötét, világos, has, szem, és a különleges minták.
   * mark: csíkok / rúnák / sebhelyek / öltések / jégtüskék rajzolója.
   */
  const FURS = [
    { f: '#6e6a72', d: '#4d4a52', l: '#8f8a94', b: '#a39ea6', e: '#ff4a3a' },
    { f: '#26232c', d: '#16141a', l: '#3a3642', b: '#4a4652', e: '#ffd040' },
    { f: '#a8adb8', d: '#7a808c', l: '#d0d4dc', b: '#e6e8ee', e: '#4ab8ff' },
    { f: '#9a3a22', d: '#6a2414', l: '#c05a34', b: '#d88a5a', e: '#ffd040' },
    { f: '#e8e4dc', d: '#bcb6ac', l: '#f8f6f0', b: '#ffffff', e: '#ff3a5a' },
    { f: '#7a5434', d: '#563a22', l: '#9a7048', b: '#c0a078', e: '#ffb02a' },
    { f: '#5e5a62', d: '#3e3b42', l: '#7e7984', b: '#948f98', e: '#ff4a3a', mark: 'scar' },
    { f: '#8ac4e4', d: '#4a84a8', l: '#c8eaff', b: '#eaf8ff', e: '#3affff', mark: 'ice' },
    { f: '#2a1a16', d: '#1a0e0a', l: '#4a2a1e', b: '#5a3424', e: '#ffd040', mark: 'flame' },
    { f: '#1e1c26', d: '#0e0c14', l: '#34303e', b: '#3e3a4a', e: '#5affd0', mark: 'rune' },
    { f: '#d8a830', d: '#a87a18', l: '#f6d870', b: '#fff0b0', e: '#ffffff', mark: 'shine' },
    { f: '#6a7a5a', d: '#4a5a3e', l: '#8a9a72', b: '#9aa884', e: '#d0ff3a', mark: 'stitch' },
    { f: '#3a2450', d: '#24143a', l: '#5a3a7a', b: '#6a4a8a', e: '#ff3aff', mark: 'wisp' }
  ];
  const FUR_NAMES = ['Szürke', 'Éjfekete', 'Ezüst', 'Vörös', 'Albínó', 'Erdei barna', 'Sebhelyes veterán', 'Fagyos', 'Lángoló', 'Ősfarkas', 'Arany', 'Zombi', 'Árnyék'];

  /** Vérfarkas-kocka: görnyedt, bundás, hegyes fül, izzó szem. A bunda a boltban vehető. */
  function drawWolf(c, dir, f, furIdx) {
    const p = painter(c, 0, OY);
    const F = FURS[furIdx | 0] || FURS[0];
    const fur = F.f, furD = F.d, furL = F.l, eye = F.e;
    const b = f === 0 ? 0 : 1;
    const lUp = f === 1 ? 1 : 0, rUp = f === 2 ? 1 : 0;
    const side = dir === 1 || dir === 2, front = dir === 0, back = dir === 3;
    const claw = F.mark === 'shine' ? '#fff6c8' : '#e8e0d0';
    // lábak
    p.rect(5, 12 - lUp, 3, 3, furD); p.rect(9, 12 - rUp, 3, 3, furD);
    p.px(5, 14 - lUp, claw); p.px(11, 14 - rUp, claw);
    // test
    p.rect(3, 6 + b, 11, 7 - b, fur);
    p.rect(4, 7 + b, 9, 2, furL);
    if (front) p.rect(6, 8 + b, 5, 4, F.b);
    // karok, karmok
    p.rect(2, 7 + b, 2, 5, furD); p.rect(13, 7 + b, 2, 5, furD);
    p.px(2, 12 + b, claw); p.px(14, 12 + b, claw);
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
    // különleges minták
    const m = F.mark;
    if (m === 'scar') {
      const s = '#d88a8a';
      if (front) { p.px(10, 2 + b, s); p.px(11, 3 + b, '#e8e0d0'); p.px(12, 4 + b, s); }
      else if (side) { const x = dir === 1 ? 8 : 8; p.px(x, 2 + b, s); p.px(x + 1, 3 + b, s); }
      p.px(5, 8 + b, s); p.px(6, 9 + b, s); p.px(7, 10 + b, s); p.px(10, 9 + b, s); p.px(11, 10 + b, s);
    } else if (m === 'ice') {
      for (const x of [4, 7, 10, 13]) p.px(x - 1, 5 + b, '#ffffff');
      p.px(6, 0 + b, '#eaffff'); p.px(10, 0 + b, '#eaffff');
      p.px(5, 10 + b, '#ffffff'); p.px(11, 10 + b, '#ffffff');
    } else if (m === 'flame') {
      const o = '#ff8a2a', y = '#ffd040';
      p.px(5, 8 + b, o); p.px(6, 9 + b, o); p.px(5, 10 + b, y); p.px(11, 8 + b, o); p.px(10, 9 + b, o); p.px(11, 10 + b, y);
      p.px(8, 11 + b, o); if (!front) { p.px(7, 2 + b, o); p.px(9, 2 + b, o); p.px(8, 1 + b, y); }
      p.px(3, 9 + b, o); p.px(13, 9 + b, o);
    } else if (m === 'rune') {
      const r = '#5affd0';
      p.px(5, 9 + b, r); p.px(5, 10 + b, r); p.px(6, 10 + b, r); p.px(11, 9 + b, r); p.px(11, 10 + b, r); p.px(10, 10 + b, r);
      if (!back) { p.px(8, 2 + b, r); p.px(8, 1 + b, r); } else { p.px(8, 8 + b, r); p.px(8, 10 + b, r); }
      p.px(2, 9 + b, r); p.px(14, 9 + b, r);
    } else if (m === 'shine') {
      p.px(5, 2 + b, '#fff6c8'); p.px(6, 7 + b, '#fff6c8'); p.px(12, 8 + b, '#fff6c8'); p.px(4, 11 + b, '#fff6c8');
    } else if (m === 'stitch') {
      for (let x = 5; x <= 11; x += 2) p.px(x, 7 + b, '#2a2a22');
      p.px(11, 10 + b, '#e8e0d0'); p.px(11, 11 + b, '#e8e0d0'); p.px(12, 10 + b, '#c8b8a8');
      if (front) { p.px(9, 2 + b, '#2a2a22'); p.px(9, 3 + b, '#2a2a22'); }
    } else if (m === 'wisp') {
      p.px(3, 5 + b, '#8a5aba'); p.px(13, 4 + b, '#8a5aba'); p.px(2, 6 + b, '#5a3a7a'); p.px(14, 5 + b, '#5a3a7a');
      p.px(6, 10 + b, '#8a5aba'); p.px(10, 11 + b, '#8a5aba');
    }
  }

  function sheet(drawFn, extraN, extraFn, frames) {
    const nf = frames || 3;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(nf, extraN || 0) * CH_W;
    canvas.height = (extraN ? 5 : 4) * CH_H;
    const ctx = canvas.getContext('2d');
    const frame = (draw, x, y) => {
      const fr = document.createElement('canvas');
      fr.width = CH_W; fr.height = CH_H;
      const c = fr.getContext('2d');
      draw(c);
      finishFrame(c);
      ctx.drawImage(fr, x, y);
    };
    for (let dir = 0; dir < 4; dir++) for (let f = 0; f < nf; f++) frame(c => drawFn(c, dir, f), f * CH_W, dir * CH_H);
    // ötödik sor: az emote-karállások (szemből)
    for (let i = 0; i < (extraN || 0); i++) frame(c => extraFn(c, i), i * CH_W, 4 * CH_H);
    return canvas;
  }

  /**
   * 4 irány × 3 kocka; a keret bal felső sarka: (kocka * 16, irány * 20).
   * Az ötödik sorban az emote-karállások: az i. kocka a (i * 16, 80) pontban (a játékban a 12 + i. képkocka).
   * A 3. és 4. oszlopban a járás köztes kockái (a játékban a 40 + irány * 2 + 0/1. képkocka).
   */
  // A kész lapok és kockák gyorsítótára (a bolt és a fogadó sokszor kéri ugyanazt a kinézetet).
  const sheetCache = new Map(), frameCache = new Map();
  const remember = (map, key, make) => {
    let v = map.get(key);
    if (v) { map.delete(key); map.set(key, v); return v; }   // legutóbb használt a végére
    v = make();
    map.set(key, v);
    if (map.size > 120) map.delete(map.keys().next().value);
    return v;
  };
  function characterSheet(look) {
    return remember(sheetCache, JSON.stringify(look || {}), () =>
      sheet((c, dir, f) => drawHuman(c, look, dir, f), ARM_POSES.length, (c, i) => drawHuman(c, look, 0, 0, i), 5));
  }
  /** Egyetlen kocka (16×20) — a bolt kártyáihoz, a portrékhoz: nem kell hozzá a teljes, 30 kockás lap. */
  function characterFrame(look, dir, f) {
    return remember(frameCache, JSON.stringify(look || {}) + '/' + (dir | 0) + '/' + (f | 0), () => {
      const c = document.createElement('canvas');
      c.width = CH_W; c.height = CH_H;
      const g = c.getContext('2d');
      drawHuman(g, look, dir | 0, f | 0);
      finishFrame(g);
      return c;
    });
  }
  function wolfSheet(fur) { return sheet((c, dir, f) => drawWolf(c, dir, f, fur)); }

  /**
   * Járás: bal lépés → köztes → jobb lépés → köztes (a köztes kockákban lendülnek a karok, átlendül a láb).
   * Ha a lapnak nincsenek köztes kockái (pl. farkas), a köztes helyen az álló kocka áll — mint eddig.
   */
  function walkFrame(dir, time, moving, pass) {
    if (!moving) return dir * 3;
    const ph = Math.floor(time / 115) % 4;
    if (ph === 0) return dir * 3 + 1;
    if (ph === 2) return dir * 3 + 2;
    return pass ? 40 + dir * 2 + (ph === 1 ? 0 : 1) : dir * 3;
  }
  /** A Phaser-textúrába felveszi az emote-karállásokat (12+) és a járás köztes kockáit (40+), ha a lapon vannak. */
  function addWalkFrames(tex, canvas) {
    if (canvas.height >= 5 * CH_H) for (let i = 0; i < ARM_POSES.length; i++) tex.add(12 + i, 0, i * CH_W, 4 * CH_H, CH_W, CH_H);
    if (canvas.width >= 5 * CH_W) for (let dir = 0; dir < 4; dir++) for (let i = 0; i < 2; i++) tex.add(40 + dir * 2 + i, 0, (3 + i) * CH_W, dir * CH_H, CH_W, CH_H);
  }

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
      // Hajón: árbocrúdról lógó hurok, kötélcsévével (ugyanazok a méretek, mint az akasztófáé)
      gallowsShip: make(24, 40, p => {
        p.rect(0, 33, 24, 7, '#4a2e1a'); p.rect(0, 33, 24, 2, '#7a4e28');
        p.rect(3, 2, 4, 31, '#5e3c22'); p.rect(3, 2, 1, 31, '#8a5f35');
        for (const y of [8, 18, 28]) p.rect(3, y, 4, 1, '#2b2a2e');
        p.rect(3, 2, 20, 3, '#5e3c22'); p.rect(3, 2, 20, 1, '#8a5f35'); p.disc(22, 3, 1, '#2b2a2e');
        p.rect(16, 5, 1, 9, '#c9b48a');
        p.rect(15, 14, 3, 1, '#c9b48a'); p.px(14, 15, '#c9b48a'); p.px(18, 15, '#c9b48a');
        p.px(14, 16, '#c9b48a'); p.px(18, 16, '#c9b48a'); p.rect(15, 17, 3, 1, '#c9b48a');
        p.disc(5, 30, 3, '#c9b48a'); p.disc(5, 30, 2, '#a8905e'); p.disc(5, 30, 1, '#c9b48a');
      }),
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
  /**
   * Bújócska: a tárgyak, amikké a bújók változhatnak — és amikből a csalitárgyak állnak. A játékos alakjával
   * egyező méretű (16×20) vásznak, a talppont ugyanott (19. sor), hogy pontosan a helyére kerüljenek.
   */
  function hideProps() {
    const make = fn => { const c = document.createElement('canvas'); c.width = CH_W; c.height = CH_H; const p = painter(c.getContext('2d'), 0, 0); shadow(p); fn(p); return c; };
    const shadow = p => { p.rect(3, 18, 10, 2, 'rgba(0,0,0,0.22)'); p.rect(2, 19, 12, 1, 'rgba(0,0,0,0.12)'); };
    return {
      barrel: make(p => {
        p.rect(3, 7, 10, 12, '#7a4c26'); p.rect(2, 9, 12, 8, '#7a4c26');
        for (const x of [4, 7, 10]) p.rect(x, 7, 1, 12, '#5e3a1c');
        p.rect(3, 8, 2, 9, '#9a6436');
        p.rect(2, 9, 12, 1, '#3a3a40'); p.rect(2, 15, 12, 1, '#3a3a40'); p.rect(3, 18, 10, 1, '#3a3a40');
        p.rect(3, 6, 10, 2, '#a8743e'); p.rect(4, 6, 8, 1, '#c08a50'); p.px(8, 7, '#5e3a1c');
      }),
      crate: make(p => {
        p.rect(1, 8, 14, 11, '#a87a46'); p.rect(1, 8, 14, 1, '#c99a5e'); p.rect(1, 18, 14, 1, '#5e4127');
        p.rect(1, 8, 1, 11, '#5e4127'); p.rect(14, 8, 1, 11, '#5e4127');
        for (let i = 0; i < 10; i++) { p.px(3 + i, 9 + i * 0.9 | 0, '#6b4a2b'); p.px(12 - i, 9 + i * 0.9 | 0, '#6b4a2b'); }
        p.rect(1, 13, 14, 1, '#7a5432'); p.px(2, 9, '#2b2a2e'); p.px(13, 9, '#2b2a2e'); p.px(2, 17, '#2b2a2e'); p.px(13, 17, '#2b2a2e');
      }),
      sack: make(p => {
        p.disc(8, 14, 5, '#bfa77a'); p.rect(4, 13, 9, 6, '#bfa77a'); p.rect(5, 18, 7, 1, '#9a8458');
        p.rect(6, 7, 4, 3, '#bfa77a'); p.rect(5, 9, 6, 1, '#7a6440'); p.rect(7, 6, 2, 1, '#d8c49a');
        p.rect(4, 12, 2, 4, '#d8c49a'); p.px(10, 15, '#9a8458'); p.px(11, 14, '#9a8458'); p.px(7, 15, '#9a8458');
      }),
      hay: make(p => {
        p.rect(1, 12, 14, 7, '#d9b44a'); p.rect(2, 10, 12, 2, '#d9b44a'); p.rect(4, 8, 8, 2, '#d9b44a'); p.rect(6, 7, 4, 1, '#e8cc6a');
        for (const [x, y] of [[3, 13], [6, 11], [9, 14], [12, 12], [5, 16], [10, 17], [7, 9], [13, 16], [2, 17]]) { p.px(x, y, '#b08a2a'); p.px(x, y + 1, '#b08a2a'); }
        for (const [x, y] of [[4, 11], [8, 12], [11, 15], [3, 15], [7, 17]]) p.px(x, y, '#f2dc8a');
        p.rect(1, 18, 14, 1, '#9a7420');
      }),
      bush: make(p => {
        p.disc(5, 14, 4, '#2f7a3a'); p.disc(11, 14, 4, '#2f7a3a'); p.disc(8, 11, 4, '#3e8a46'); p.rect(3, 15, 11, 4, '#2f7a3a');
        for (const [x, y] of [[6, 9], [9, 10], [4, 12], [11, 12], [7, 13], [12, 15], [5, 16]]) p.px(x, y, '#5aa85e');
        for (const [x, y] of [[8, 15], [3, 17], [10, 17], [13, 13]]) p.px(x, y, '#1f5a2c');
      }),
      pumpkin: make(p => {
        p.disc(8, 14, 5, '#e07a26'); p.rect(3, 13, 11, 5, '#e07a26');
        p.rect(7, 9, 1, 10, '#b85a1a'); p.rect(4, 11, 1, 7, '#b85a1a'); p.rect(11, 11, 1, 7, '#b85a1a');
        p.rect(5, 11, 1, 2, '#f2a050'); p.rect(9, 10, 1, 2, '#f2a050');
        p.rect(7, 7, 2, 3, '#4a7a2a'); p.px(9, 7, '#5aa85e'); p.rect(4, 18, 9, 1, '#9a4a14');
      }),
      stump: make(p => {
        p.rect(3, 11, 10, 8, '#7a5230'); p.rect(2, 17, 3, 2, '#7a5230'); p.rect(11, 17, 3, 2, '#7a5230'); p.rect(3, 10, 10, 2, '#c9a06a');
        p.rect(5, 10, 6, 1, '#a07a48'); p.px(7, 11, '#8a6232'); for (const [x, y] of [[4, 13], [7, 15], [11, 14], [9, 17], [5, 17]]) p.px(x, y, '#5e3a1c');
        p.rect(3, 12, 1, 6, '#9a6c3e');
      }),
      stone: make(p => {
        p.disc(8, 14, 5, '#8a8a94'); p.rect(3, 14, 11, 5, '#8a8a94'); p.rect(5, 10, 4, 1, '#b8b8c4'); p.rect(4, 11, 3, 2, '#a8a8b4');
        p.rect(3, 18, 11, 1, '#5a5a64'); p.rect(10, 15, 4, 3, '#74747e'); p.px(10, 12, '#5a8a4a'); p.px(11, 13, '#5a8a4a'); p.px(6, 16, '#6a6a74');
      }),
      bucket: make(p => {
        p.rect(4, 10, 8, 8, '#8a6a40'); p.rect(3, 9, 10, 1, '#9aa0aa'); p.rect(4, 12, 8, 1, '#6a707a'); p.rect(4, 16, 8, 1, '#6a707a'); p.rect(4, 10, 8, 1, '#5a9ad8');
        p.rect(5, 6, 6, 1, '#9aa0aa'); p.px(4, 7, '#9aa0aa'); p.px(4, 8, '#9aa0aa'); p.px(11, 7, '#9aa0aa'); p.px(11, 8, '#9aa0aa'); p.rect(5, 11, 1, 6, '#a8804e'); p.rect(4, 18, 8, 1, '#5e4127');
      }),
      chair: make(p => {
        p.rect(4, 4, 8, 1, '#8a5a30'); p.rect(4, 4, 1, 7, '#8a5a30'); p.rect(11, 4, 1, 7, '#8a5a30'); for (const x of [6, 8, 10]) p.rect(x, 5, 1, 6, '#a87a46');
        p.rect(3, 11, 10, 2, '#c08a50'); p.rect(3, 13, 10, 1, '#7a5230'); p.rect(3, 14, 2, 5, '#8a5a30'); p.rect(11, 14, 2, 5, '#8a5a30'); p.rect(4, 11, 3, 1, '#d8a870');
      }),
      flowerpot: make(p => {
        p.rect(4, 13, 8, 6, '#c0603a'); p.rect(3, 12, 10, 2, '#d8744a'); p.rect(4, 12, 8, 1, '#4a3220'); p.rect(5, 14, 1, 4, '#d8845a'); p.rect(4, 18, 8, 1, '#8a3e22');
        p.rect(8, 6, 1, 6, '#3e8a46'); for (const [x, y] of [[6, 8], [7, 9], [10, 8], [9, 9], [6, 10], [10, 10]]) p.px(x, y, '#5aa85e');
        p.disc(8, 5, 2, '#f06a9a'); p.px(8, 5, '#ffe070'); p.px(5, 7, '#f6d04a'); p.px(11, 6, '#b49ae8');
      }),
      mushroom: make(p => {
        p.rect(6, 11, 5, 7, '#f2e8d0'); p.rect(6, 11, 1, 7, '#ddd0b4'); p.rect(5, 18, 7, 1, '#c8b890');
        p.rect(5, 6, 7, 2, '#d83a3a'); p.rect(3, 8, 11, 3, '#d83a3a'); p.rect(4, 7, 9, 1, '#d83a3a'); p.rect(4, 11, 9, 1, '#e8d8b8'); p.rect(3, 10, 11, 1, '#a82424');
        for (const [x, y] of [[5, 7], [9, 7], [7, 9], [11, 9], [4, 9]]) p.px(x, y, '#ffffff'); p.px(6, 6, '#f06a5a');
      }),
      tombstone: make(p => {
        p.rect(4, 8, 8, 11, '#9aa0aa'); p.rect(5, 6, 6, 2, '#9aa0aa'); p.rect(6, 5, 4, 1, '#9aa0aa'); p.rect(4, 8, 1, 11, '#b8bec8'); p.rect(11, 8, 1, 11, '#7d838e');
        p.rect(7, 8, 2, 6, '#6a707a'); p.rect(6, 10, 4, 1, '#6a707a'); p.rect(3, 18, 10, 1, '#6a707a'); p.px(4, 16, '#5a8a4a'); p.px(5, 17, '#5a8a4a'); p.px(3, 17, '#3e8a46'); p.px(12, 17, '#3e8a46');
      }),
      anvil: make(p => {
        p.rect(3, 17, 10, 2, '#7a5230'); p.rect(4, 16, 8, 1, '#3a3a44'); p.rect(6, 13, 4, 3, '#4a4a54'); p.rect(2, 9, 12, 4, '#5a5a66');
        p.rect(0, 10, 3, 2, '#5a5a66'); p.px(0, 10, '#4a4a54'); p.rect(3, 9, 9, 1, '#9a9aa8'); p.rect(2, 12, 12, 1, '#3a3a44'); p.px(5, 10, '#b8b8c8');
      }),
      signpost: make(p => {
        p.rect(7, 6, 2, 13, '#7a5230'); p.rect(2, 3, 11, 5, '#c9a06a'); p.px(13, 4, '#c9a06a'); p.px(13, 5, '#c9a06a'); p.px(14, 5, '#c9a06a'); p.rect(2, 3, 11, 1, '#e0bc86');
        p.rect(4, 4, 6, 1, '#5e3a1c'); p.rect(4, 6, 8, 1, '#5e3a1c'); p.rect(3, 10, 9, 3, '#a87a46'); p.rect(2, 11, 1, 1, '#a87a46'); p.rect(5, 11, 5, 1, '#5e3a1c'); p.rect(5, 18, 6, 1, '#5e4127');
      }),
      cauldron: make(p => {
        p.disc(8, 14, 5, '#2a2a32'); p.rect(3, 14, 11, 4, '#2a2a32'); p.rect(3, 10, 10, 2, '#4a4a56'); p.rect(4, 10, 8, 1, '#5ad06a');
        for (const [x, y] of [[6, 9], [9, 8], [7, 7], [11, 9]]) p.px(x, y, '#8aff9a'); p.px(4, 13, '#5a5a66'); p.px(5, 12, '#5a5a66');
        p.rect(4, 18, 2, 1, '#14141a'); p.rect(11, 18, 2, 1, '#14141a'); p.rect(2, 12, 1, 2, '#3a3a44'); p.rect(13, 12, 1, 2, '#3a3a44');
      }),
      chest: make(p => {
        p.rect(2, 11, 12, 8, '#8a5a30'); p.rect(2, 8, 12, 3, '#a87a46'); p.rect(3, 7, 10, 1, '#a87a46'); p.rect(2, 11, 12, 1, '#c08a1a'); p.rect(2, 18, 12, 1, '#5e3a1c');
        p.rect(4, 7, 1, 12, '#6a4a28'); p.rect(11, 7, 1, 12, '#6a4a28'); p.rect(7, 11, 2, 4, '#e8c040'); p.px(8, 13, '#3a2a1c'); p.rect(3, 8, 4, 1, '#c99a5e');
      }),
      beehive: make(p => {
        p.rect(5, 4, 6, 2, '#e8b840'); p.rect(3, 6, 10, 3, '#e8b840'); p.rect(2, 9, 12, 4, '#d8a830'); p.rect(2, 13, 12, 5, '#c89820'); p.px(8, 3, '#e8b840');
        p.rect(3, 8, 10, 1, '#a87a18'); p.rect(2, 12, 12, 1, '#a87a18'); p.rect(4, 5, 1, 1, '#f6d880'); p.rect(7, 15, 3, 3, '#3a2a1c'); p.rect(2, 18, 12, 1, '#7a5230');
        p.px(12, 5, '#f6d04a'); p.px(13, 6, '#1c1a20'); p.px(1, 9, '#f6d04a'); p.px(1, 10, '#1c1a20');
      }),
      scarecrow: make(p => {
        p.rect(7, 8, 2, 11, '#7a5230'); p.rect(2, 9, 12, 2, '#7a5230'); p.rect(5, 9, 6, 5, '#4f7fbf'); p.px(7, 11, '#d8c060'); p.px(8, 12, '#d8c060');
        p.rect(5, 3, 6, 5, '#e8c870'); p.rect(3, 3, 10, 1, '#5a3a1e'); p.rect(5, 0, 6, 3, '#5a3a1e'); p.rect(5, 2, 6, 1, '#d83a3a');
        p.px(6, 5, '#1c1a20'); p.px(9, 5, '#1c1a20'); p.rect(6, 7, 4, 1, '#1c1a20');
        for (const [x, y] of [[2, 11], [13, 11], [1, 10], [14, 10], [6, 14], [9, 14], [7, 15]]) p.px(x, y, '#e0c050');
      }),
      wheelbarrow: make(p => {
        p.rect(2, 10, 10, 5, '#a87a46'); p.rect(2, 10, 10, 1, '#c99a5e'); p.rect(3, 15, 8, 1, '#7a5230'); p.rect(3, 8, 8, 2, '#6a4a2a'); p.px(5, 7, '#6a4a2a'); p.px(8, 7, '#6a4a2a');
        p.disc(13, 16, 3, '#2a2a30'); p.px(13, 16, '#8a8a94'); p.rect(0, 13, 3, 1, '#7a5230'); p.rect(0, 14, 1, 4, '#7a5230'); p.rect(4, 16, 1, 3, '#7a5230'); p.rect(9, 16, 1, 3, '#7a5230');
      })
    };
  }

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
      // Árboc vitorlákkal (a talpa a csempe közepén): alsó és felső vitorla, árbockosár. A fővitorlán koponya.
      mastSails: shipMastTexture(false),
      mastMain: shipMastTexture(true),
      jolly: make(14, 9, p => {
        p.rect(0, 0, 14, 9, '#14121a');
        p.disc(6, 3, 2, '#e8e4d8'); p.rect(5, 5, 3, 1, '#e8e4d8'); p.px(5, 3, '#14121a'); p.px(7, 3, '#14121a');
        for (let i = 0; i < 4; i++) { p.px(3 + i * 2, 7, '#e8e4d8'); p.px(9 - i * 2, 7, '#e8e4d8'); }
      }),
      bowsprit: make(64, 34, p => {
        for (let i = 0; i < 60; i++) { const y = 30 - Math.round(i * 0.42); p.rect(i, y, 2, 3, '#5e3c22'); p.px(i, y, '#8a5f35'); }
        for (let y = 6; y < 28; y++) { const w = Math.round((y - 6) * 1.5); p.rect(56 - w, y, w, 1, y % 5 ? '#e8dcc0' : '#d6c8a8'); }
        for (let i = 0; i < 30; i++) p.px(56 - i, 6 + Math.round(i * 0.73), '#c9b48a');
      }),
      gull: make(9, 5, p => {
        p.px(0, 1, '#d8dce2'); p.px(1, 0, '#ffffff'); p.px(2, 0, '#ffffff'); p.px(3, 1, '#ffffff'); p.px(4, 2, '#5a5f66');
        p.px(5, 1, '#ffffff'); p.px(6, 0, '#ffffff'); p.px(7, 0, '#ffffff'); p.px(8, 1, '#d8dce2');
      }),
      fin: make(9, 8, p => {
        for (let y = 0; y < 6; y++) p.rect(4 - Math.floor(y / 3), y, 1 + Math.floor(y * 0.9), 1, y < 2 ? '#7a8a96' : '#5a6a76');
        p.rect(0, 6, 9, 1, '#cfe6f4'); p.rect(1, 7, 7, 1, '#9cc9e6');
      }),
      // A kastély oszlopa: bordázott törzs, faragott fejezet — a talapzatcsempéből magasodik fel.
      column: make(14, 40, p => {
        p.rect(0, 0, 14, 5, '#7d7588'); p.rect(0, 0, 14, 1, '#a39bb0'); p.rect(1, 5, 12, 2, '#625a6e'); p.rect(0, 4, 14, 1, '#57505f');
        p.rect(2, 7, 10, 30, '#6e6679');
        for (const x of [3, 6, 9]) p.rect(x, 7, 1, 30, '#5a5266');
        for (const x of [4, 7, 10]) p.rect(x, 7, 1, 30, '#857d90');
        p.rect(2, 7, 1, 30, '#4a4354'); p.rect(11, 7, 1, 30, '#433c4d');
        p.rect(1, 36, 12, 2, '#625a6e'); p.rect(0, 38, 14, 2, '#57505f');
      }),
      cobweb: make(7, 7, p => {
        const c = 'rgba(230,230,240,0.75)';
        for (let i = 0; i < 7; i++) { p.px(i, 0, c); p.px(0, i, c); p.px(i, i, c); }
        p.px(3, 1, c); p.px(1, 3, c); p.px(5, 2, c); p.px(2, 5, c); p.px(4, 4, c);
      })
    };
  }

  /** Árboc két vitorlával (a fő árbocon koponyás vitorla és árbockosár). A kép alja az árboc töve. */
  function shipMastTexture(main) {
    const c = document.createElement('canvas');
    c.width = 88; c.height = 128;
    const p = painter(c.getContext('2d'), 0, 0);
    const cx = 44;
    const sail = (y0, y1, half, seed) => {
      for (let y = y0; y <= y1; y++) {
        const k = (y - y0) / (y1 - y0);
        const w = Math.round(half * (1 - 0.12 * k));
        const belly = Math.round(Math.sin(k * Math.PI) * 2);
        p.rect(cx - w, y + 0, w * 2, 1, '#e8dcc0');
        p.rect(cx + w - 6 - belly, y, 6 + belly, 1, '#cbbd9c');
        p.rect(cx - w, y, 2, 1, '#d6c8a8');
        for (let x = cx - w + 8; x < cx + w; x += 9) p.px(x, y, '#d6c8a8');
      }
      p.rect(cx - half, y1, half * 2, 2, '#b8a888');
      for (let i = 0; i < 2; i++) { const px = cx - half + 6 + Math.floor(hash(seed, i, 3) * (half * 2 - 16)), py = y0 + 4 + Math.floor(hash(seed, i, 4) * (y1 - y0 - 10)); p.rect(px, py, 5, 4, '#d4c49c'); p.rect(px, py, 5, 1, '#b8a888'); }
    };
    p.rect(cx - 2, 0, 4, 128, '#5e3c22'); p.rect(cx - 2, 0, 1, 128, '#8a5f35');
    p.rect(cx - 30, 22, 60, 3, '#4a2e1a'); p.rect(cx - 30, 22, 60, 1, '#7a4e28');
    sail(25, 52, 28, main ? 3 : 7);
    p.rect(cx - 40, 64, 80, 3, '#4a2e1a'); p.rect(cx - 40, 64, 80, 1, '#7a4e28');
    sail(67, 100, 38, main ? 5 : 9);
    if (main) {                                      // koponya és keresztbe tett csontok a fővitorlán
      const sx = cx, sy = 80;
      p.disc(sx, sy, 6, '#1c1a20'); p.rect(sx - 4, sy + 5, 9, 3, '#1c1a20');
      p.disc(sx - 2, sy - 1, 1, '#e8dcc0'); p.disc(sx + 2, sy - 1, 1, '#e8dcc0'); p.px(sx, sy + 2, '#e8dcc0');
      for (let i = -9; i <= 9; i++) { p.rect(sx + i, sy + 11 + Math.round(i * 0.35), 2, 2, '#1c1a20'); p.rect(sx + i, sy + 11 - Math.round(i * 0.35), 2, 2, '#1c1a20'); }
      p.rect(cx - 9, 56, 18, 5, '#5e3c22'); p.rect(cx - 9, 56, 18, 1, '#8a5f35'); p.rect(cx - 9, 60, 18, 1, '#3a2414');   // árbockosár
    }
    p.rect(cx - 1, 104, 2, 24, '#5e3c22');
    return c;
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
    wallDecor, moonbeamTexture, roofTexture, wheelTextures,
    ARM_N: ARM_POSES.length, walkFrame, addWalkFrames, characterFrame, T, CH_W, CH_H, OY, buildTileset, characterSheet, wolfSheet, propTextures, lightTexture, glowTexture, puffTexture, towerTexture, decorTextures, hideProps,
    TUNICS, HAIRS, SKINS, HAIR_NAMES, STYLE_NAMES, HAT_NAMES, EXTRA_NAMES, PANTS, SHOES, petSheet, PET_FLY: [3, 4, 6, 8, 10, 12, 22], PET_W, PET_H, FURS, FUR_NAMES
  };
})(typeof self !== 'undefined' ? self : this);
