/* Túlélőverseny (harc) a böngészőben: szívek, páncél, gyorstáska (1–6), táska (Tab), fegyver és pajzs a kézben,
   suhintás, repülő nyilak, ládák, a földön heverő holmik és a szűkülő kör. Mindenről a szerver dönt; itt rajzolunk,
   hangot adunk, és a saját mozdulatainkat azonnal megmutatjuk (hogy ne késve érezze a játékos).
   A game.js hívja: FALU_ARENA({ S, me, ents, … }) → onMessage, onSnap, onFx, drawEnt, frame, pointerDown/Up, onKey… */
window.FALU_ARENA = function (C) {
  'use strict';
  const { S, me, ents, T } = C;
  const I = window.FALU_ITEMS, IT = I.ITEMS;
  const ICONS = window.FALU_ICONS, SND = window.FALU_SOUND;
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DARK = 50000;
  const LANTERN_SEE = 6 * T;
  const fmt = v => String(Math.round(v * 10) / 10).replace('.', ',');

  let pub = null;          // { alive, total, grace, zone: [cx, cy, r0, r1, t0, t1], feast }
  let mine = null;         // a saját állapotom: hp, hot, sel, eq, def, ready, draw, block, use
  let loot = [], chests = [], arrowList = [];
  let rows = {};           // a pillanatképből: id → [páncél, kézben, hp×2, állapot]
  let kb = null;           // hátralökés: { x0, y0, x1, y1, t0, ms }
  const inp = { atk: false, block: false, touch: null, swingAt: 0 };
  let invOpen = false, invPick = null, labelAt = 0, lastSel = -1;
  let lootSpr = new Map(), chestSpr = new Map(), arrowSpr = new Map(), gfx = null;

  const active = () => !!pub && S.phase === 'play';
  const alive = () => active() && S.alive && !!mine;
  const heldItem = () => (mine ? mine.hot[mine.sel] : null);
  const heldIt = () => { const h = heldItem(); return h ? IT[h.k] : IT.fist; };
  const hasArrow = () => !!mine && mine.hot.some(h => h && h.k === 'arrow');
  const scene = () => C.scene();

  /* ---------------------------------------------------------------- textúrák */

  const TIER = [null, ['#8a5a30', '#5e3a1c', '#c8925a'], ['#c8ced8', '#7d838e', '#ffffff'], ['#f0c848', '#a07a1e', '#fff2a8']];
  function tex(key, w, h, draw) {
    const sc = scene();
    if (!sc.textures.exists(key)) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      draw((x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww || 1, hh || 1); });
      sc.textures.addCanvas(key, c);
    }
    return key;
  }
  /** Kard: vízszintesen, a markolat bal oldalt (ott fogja a kéz), a hegye jobbra. */
  const swordTex = tier => tex('svSword' + tier, 17, 5, px => {
    const [m, dk, hi] = TIER[tier];
    px(0, 2, 1, 1, '#e8c040'); px(1, 2, 2, 1, '#5a3a1e');               // gomb, markolat
    px(3, 0, 1, 5, tier === 1 ? '#5e3a1c' : '#a07a1e');                 // keresztvas
    px(4, 1, 11, 3, m); px(4, 1, 11, 1, hi); px(4, 3, 11, 1, dk);       // penge
    px(15, 2, 1, 1, m); px(16, 2, 1, 1, hi);                              // hegye
  });
  const knifeTex = () => tex('svKnife', 11, 3, px => {
    px(0, 1, 3, 1, '#3a2a1c'); px(3, 0, 1, 3, '#6a707a');
    px(4, 0, 6, 2, '#d8dde4'); px(4, 0, 6, 1, '#ffffff'); px(10, 1, 1, 1, '#d8dde4');
  });
  /** Íj: az ív jobbra domborodik; felajzva a húr hátra feszül, rajta a nyíl. */
  const bowTex = pulled => tex('svBow' + (pulled ? 1 : 0), 14, 15, px => {
    for (const [x, y] of [[6, 0], [7, 1], [8, 2], [9, 3], [9, 4], [10, 5], [10, 6], [10, 7], [10, 8], [10, 9], [9, 10], [9, 11], [8, 12], [7, 13], [6, 14]]) { px(x, y, 1, 1, '#3a2410'); px(x - 1, y, 1, 1, '#9a6a34'); }
    if (!pulled) for (let y = 1; y < 14; y++) px(5, y, 1, 1, '#e8e0d0');
    else {
      for (let i = 1; i <= 6; i++) { px(5 - Math.round(i * 0.6), i, 1, 1, '#e8e0d0'); px(5 - Math.round(i * 0.6), 14 - i, 1, 1, '#e8e0d0'); }
      px(1, 7, 1, 1, '#e8e0d0');
      for (let x = 1; x < 13; x++) px(x, 7, 1, 1, '#7a5230');
      px(13, 7, 1, 1, '#d8d8e0'); px(12, 6, 1, 1, '#d8d8e0'); px(12, 8, 1, 1, '#d8d8e0'); px(1, 6, 1, 1, '#d83a3a'); px(1, 8, 1, 1, '#d83a3a');
    }
  });
  /** Pajzs szemből (fa vasperemmel, illetve vas aranycímerrel). */
  const shieldTex = tier => tex('svShield' + tier, 9, 11, px => {
    const iron = tier > 1, rim = iron ? '#6a707a' : '#7d838e', body = iron ? '#aab0ba' : '#8a5a30', dark = iron ? '#7d838e' : '#5e3a1c';
    px(1, 0, 7, 1, rim); px(0, 1, 9, 7, rim); px(1, 8, 7, 1, rim); px(2, 9, 5, 1, rim); px(3, 10, 3, 1, rim);
    px(1, 1, 7, 7, body); px(2, 8, 5, 1, body); px(3, 9, 3, 1, body);
    if (iron) { px(4, 2, 1, 6, '#e8c040'); px(2, 4, 5, 1, '#e8c040'); px(1, 1, 3, 1, '#eef2f6'); }
    else { px(3, 1, 1, 8, dark); px(6, 1, 1, 7, dark); px(4, 4, 1, 1, '#c8ced8'); px(1, 1, 2, 1, '#b8844c'); }
  });
  const arrowTex = () => tex('svArrow', 10, 3, px => {
    px(0, 0, 1, 1, '#d83a3a'); px(0, 2, 1, 1, '#d83a3a'); px(1, 1, 1, 1, '#e8e0d0');
    px(1, 1, 7, 1, '#8a5a2a'); px(8, 0, 1, 3, '#c8c8d0'); px(9, 1, 1, 1, '#ffffff');
  });
  /** Láda: zárt és nyitott, közönséges és arany. */
  const chestTex = (gold, open) => tex('svChest' + (gold ? 'G' : '') + (open ? 'o' : ''), 16, 14, px => {
    const w = gold ? '#c08a1a' : '#8a5a30', d = gold ? '#7a5210' : '#5a3a1e', hi = gold ? '#f6d04a' : '#b07a44', band = gold ? '#fff2a8' : '#6a707a';
    px(1, 6, 14, 7, d); px(2, 6, 12, 6, w); px(2, 6, 12, 1, hi);
    px(1, 9, 14, 1, band); px(7, 8, 2, 3, gold ? '#fff6c8' : '#e8c040');
    if (!open) { px(1, 2, 14, 5, d); px(2, 2, 12, 4, w); px(2, 2, 12, 1, hi); px(1, 4, 14, 1, band); px(7, 4, 2, 2, gold ? '#fff6c8' : '#e8c040'); }
    else { px(1, 0, 14, 3, d); px(2, 0, 12, 2, w); px(2, 6, 12, 2, '#1a1216'); px(1, 0, 14, 1, band); }
  });

  /* ---------------------------------------------------------------- üzenetek */

  function onMessage(m) {
    switch (m.t) {
      case 'sv': {
        const hadFeast = pub && pub.feast;
        pub = m;
        if (m.feast && !hadFeast) SND.play('bell');
        showButtons(true);
        renderHud();
        return true;
      }
      case 'svme': {
        const prev = mine;
        mine = m;
        // a saját előrejelzésünket a szerver felülírja, de a suhintás újratöltését nem rövidítjük meg
        if (prev && prev.ready > m.ready && inp.swingAt > performance.now() - 500) mine.ready = prev.ready;
        if (prev && m.hp < prev.hp) hurtFlash(prev.hp - m.hp);
        if (prev && JSON.stringify(prev.eq) !== JSON.stringify(m.eq)) popSlotEq();
        if (!m.block && inp.block && !m.eq.off) inp.block = false;
        renderHud();
        if (invOpen) renderInv();
        return true;
      }
      case 'loot': loot = m.list; syncLoot(); return true;
      case 'chests': chests = m.list; syncChests(); return true;
      case 'kb':
        me.kbSeq = m.k;
        if (m.ms > 0) kb = { x0: me.x, y0: me.y, x1: m.x, y1: m.y, t0: performance.now(), ms: m.ms };
        return true;
      case 'ko':
        S.alive = false; S.dying = 0;
        inp.atk = false; inp.block = false; kb = null;
        C.UI.onDead('Kiestél. Szellemként nézheted a többieket — a többi szellemmel beszélgethetsz.');
        C.BANNER.show('Kiestél!', { theme: 'red', sub: m.zone ? 'A szűkülő kör széle végzett veled.' : m.by ? esc(m.by) + ' legyőzött.' : 'Elfogyott az életerőd.', ms: 2800 });
        SND.play('defeat');
        renderHud(); closeInv();
        return true;
    }
    return false;
  }

  function onSnap(m) {
    rows = m.sv || {};
    arrowList = m.ar || [];
  }

  /** A szerver effektjei: a sajátunkat (suhintás, íj) már helyben lejátszottuk — azt nem kétszer. */
  function skipFx(m) {
    return (m.kind === 'svSwing' || m.kind === 'svDraw' || m.kind === 'svLoose') && m.by === S.myId;
  }
  function onFx(m) {
    if (!m.kind || m.kind.slice(0, 2) !== 'sv') return;
    const e = ents.get(m.id || m.by);
    if (m.kind === 'svSwing' && e && m.by !== S.myId) startSwing(e, m.ang, m.w);
    if (m.kind === 'svHit') {
      if (e) { e.flashUntil = performance.now() + 110; e.hitAt = performance.now(); }
      floatText(m.x, m.y - 22, '-' + fmt(m.dmg) + (m.crit ? '!' : ''), m.crit ? '#ffd84a' : m.id === S.myId ? '#ff6a5a' : '#ffffff', m.crit);
      if (m.by === S.myId && m.id !== S.myId) SND.play('hit', { vol: 0.5 });   // te találtál: kis visszajelzés
      if (m.id === S.myId && m.k !== 'zone') scene().cameras.main.shake(90, 0.004 + Math.min(0.006, m.dmg * 0.001));
    }
    if (m.kind === 'svBlock' && e) e.blockFlash = performance.now() + 140;
    if (m.kind === 'svHeal') floatText(m.x, m.y - 22, '+' + fmt(m.n / 2) + ' szív', '#9fe59a');
  }

  /* -------------------------------------------------------- saját mozdulatok */

  /** Támadás gomb le: kard/kés/ököl — suhint; íj — felajzza; étel — megeszi. */
  function attackDown(ang) {
    if (!alive() || waiting()) return;
    if (ang != null) { me.aim = ang; }
    inp.atk = true;
    const it = heldIt();
    if (it.kind === 'bow') {
      if (!hasArrow()) { C.toast('Nincs nyílvessződ.'); return; }
      if (mine.block || mine.draw) return;
      C.send({ t: 'atk', on: 1, a: +me.aim.toFixed(3) });
      mine.draw = C.serverNow();
      SND.play('bowDraw');
      return;
    }
    if (it.kind === 'food') { C.send({ t: 'atk', on: 1, a: +me.aim.toFixed(3) }); return; }
    swingNow();
  }
  function swingNow() {
    const it = heldIt(), w = it.kind === 'melee' ? it : IT.fist;
    if (!alive() || inp.block || mine.use || C.serverNow() < (mine.ready || 0) - 30) return;
    mine.ready = C.serverNow() + w.cd;
    inp.swingAt = performance.now();
    C.send({ t: 'atk', on: 1, a: +me.aim.toFixed(3) });
    const self = ents.get(S.myId);
    if (self) startSwing(self, me.aim, w.key);
    SND.play(w.key === 'fist' || w.key === 'knife' ? 'swingLight' : /^sword[IG]/.test(w.key) ? 'swingHeavy' : 'swing');
  }
  function attackUp(ang) {
    if (!inp.atk) return;
    inp.atk = false;
    if (!alive()) return;
    if (ang != null) me.aim = ang;
    if (heldIt().kind === 'bow' && mine.draw) {
      const c = Math.min(1, (C.serverNow() - mine.draw) / IT.bow.draw);
      C.send({ t: 'atk', on: 0, a: +me.aim.toFixed(3) });
      mine.draw = 0;
      if (c >= 0.2) { SND.play('twang'); const self = ents.get(S.myId); if (self) self.recoil = 1; }
    }
  }
  function setBlock(on) {
    if (!alive()) return;
    if (on && !mine.eq.off) { C.toast('Nincs pajzsod — a ládákban találhatsz.'); return; }
    if (on === inp.block) return;
    inp.block = on;
    if (on && inp.atk) inp.atk = false;
    C.send({ t: 'blk', on: on ? 1 : 0, a: me.aim != null ? +me.aim.toFixed(3) : undefined });
  }
  function select(i) {
    if (!alive() || i < 0 || i >= I.HOT_N || i === mine.sel) return;
    if (inp.atk) attackUp();
    mine.sel = i; mine.draw = 0;
    C.send({ t: 'sel', i });
    SND.play('click');
    renderHud();
  }

  /** Telefonon a támadás a legközelebbi látható ellenfél felé fordul (ha nagyjából arra nézel, vagy közel van). */
  function assist(ang) {
    const range = heldIt().kind === 'bow' ? 9 * T : 3 * T;
    let best = null, bs = 1e9;
    for (const [id, e] of ents) {
      if (id === S.myId || !e.seen || !rows[id] || (e.flags & (2 | 4 | 128))) continue;
      const dx = e.x - me.x, dy = e.y - me.y, d = Math.hypot(dx, dy);
      if (d > range) continue;
      const da = ang == null ? 0 : Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - ang), Math.cos(Math.atan2(dy, dx) - ang)));
      const score = d / T + da * 3;
      if (score < bs) { bs = score; best = Math.atan2(dy, dx); }
    }
    return best == null ? ang : best;
  }

  /* ---------------------------------------------------------------- bemenet */

  /** Kattintás egy ládára vagy egy földön heverő holmira: kinyitja / felveszi (ha elég közel vagy). */
  function clickPick(w) {
    let hit = null;
    for (const [, x, y, area, open] of chests) {
      if (open || area !== C.area() || w.x < x - 10 || w.x > x + 10 || w.y < y - 13 || w.y > y + 5) continue;
      hit = { x, y, reach: 24 };
    }
    if (!hit) for (const [, x, y, area] of loot) if (area === C.area() && Math.hypot(w.x - x, w.y - (y - 3)) <= 8) hit = { x, y, reach: 16 };
    if (!hit) return false;
    if (Math.hypot(hit.x - me.x, hit.y - me.y) > hit.reach) { C.toast('Menj közelebb!'); return true; }
    C.send({ t: 'act', k: 'E', on: true });
    return true;
  }

  function pointerDown(p, w) {
    if (!alive()) return false;
    if (p.rightButtonDown && p.rightButtonDown()) { setBlock(true); return true; }
    if (p.button !== 0) return false;
    if (clickPick(w)) return true;
    if (p.wasTouch) inp.touch = p;
    attackDown(Math.atan2(w.y - (me.y - 7), w.x - me.x));
    return true;
  }
  function pointerUp(p, w) {
    if (!active()) return false;
    if (p.button === 2) { setBlock(false); return true; }
    if (inp.touch && inp.touch !== p) return true;
    inp.touch = null;
    attackUp(w ? Math.atan2(w.y - (me.y - 7), w.x - me.x) : null);
    return true;
  }
  function onKey(e, down) {
    if (!active()) return false;
    if (down && e.code === 'Escape' && invOpen) { closeInv(); return true; }
    if (down && (e.code === 'Tab' || e.code === 'KeyI')) { e.preventDefault(); if (!e.repeat) toggleInv(); return true; }
    if (down && e.code === 'KeyM' && !e.repeat) { mmHidden = !mmHidden; minimap(performance.now()); return true; }
    if (!S.alive) return false;
    const emotes = $('emoteMenu');
    if (/^Digit[1-6]$/.test(e.code) && (!emotes || emotes.hidden)) { if (down && !e.repeat) select(Number(e.code.slice(5)) - 1); return true; }
    if (e.code === 'KeyQ') { if (!e.repeat) setBlock(down); return true; }
    return false;
  }
  function onWheel(dy) {
    if (!alive() || !dy) return false;
    select((mine.sel + (dy > 0 ? 1 : I.HOT_N - 1)) % I.HOT_N);
    return true;
  }
  /** Ha elengedi az ablakot (más fülre vált), ne maradjon felemelt pajzs vagy felajzott íj. */
  function release() { if (inp.block) setBlock(false); if (inp.atk) attackUp(); inp.touch = null; }

  /* ---------------------------------------------------------------- mozgás */

  /** Hátralökés közben a szerver mondja meg, hova csúszol (addig nem irányítasz és nem küldesz lépést). */
  function kbPos() {
    if (!kb) return null;
    const k = Math.min(1, (performance.now() - kb.t0) / kb.ms), e = 1 - (1 - k) * (1 - k);
    const p = [kb.x0 + (kb.x1 - kb.x0) * e, kb.y0 + (kb.y1 - kb.y0) * e];
    if (k >= 1) kb = null;
    return p;
  }
  function speedMul() {
    if (!alive()) return 1;
    if (inp.block && mine.eq.off) return 0.55;
    if (mine.draw) return 0.6;
    if (mine.use) return 0.6;
    return 1;
  }
  const wantsAim = () => alive();
  /** A rajt előtti visszaszámlálás alatt senki sem mozdulhat. */
  const waiting = () => alive() && C.serverNow() < (pub.go || 0);

  /* ---------------------------------------------------------- visszaszámlálás */

  let countShown = null;
  function countdown() {
    const box = $('svCount');
    if (!box) return;
    const left = active() && pub.go ? Math.ceil((pub.go - C.serverNow()) / 1000) : -99;
    const show = left > 0 ? String(left) : left > -1 ? 'RAJT!' : '';
    if (show === countShown) return;
    countShown = show;
    box.hidden = !show;
    if (!show) return;
    box.textContent = show;
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
    box.classList.toggle('go', show === 'RAJT!');
    if (show === 'RAJT!') SND.play('bell');
    else if (left <= 5) SND.play('tick');
  }

  /* --------------------------------------------------------------- kis térkép */

  // A pálya csempéi egy-egy képpontként (fa, víz, út, szikla…); fölötte a kör, az aranyláda és te.
  const MM_COL = { T: '#24461f', B: '#2f5a28', '~': '#2f5f99', '#': '#8a6a3a', ':': '#9a7a52', '=': '#8b8682', '_': '#cdb880', '^': '#6d6a66',
                   V: '#4a4650', U: '#4a4650', P: '#6a5638', L: '#f0c050', '+': '#9a9aa0', b: '#6a5638', v: '#6a5638', t: '#6a5638', o: '#6a5638' };
  let mm = null, mmHidden = false;
  function minimap(time) {
    const box = $('svMap');
    if (!box) return;
    const F = window.FALU, on = active() && !mmHidden;
    box.hidden = !on;
    if (!on) return;
    const key = F.MAP.key + '/' + F.MAIN_W;
    if (!mm || mm.key !== key) {
      const k = Math.min(2, 150 / F.MAIN_W), w = Math.round(F.MAIN_W * k), h = Math.round(F.H * k);
      const bg = $('svMapBg'), fg = $('svMapFg');
      for (const c of [bg, fg]) { c.width = w; c.height = h; }
      const g = bg.getContext('2d');
      for (let y = 0; y < F.H; y++) for (let x = 0; x < F.MAIN_W; x++) {
        g.fillStyle = MM_COL[F.GRID[y][x]] || '#4d8a3c';
        g.fillRect(Math.floor(x * k), Math.floor(y * k), Math.ceil(k), Math.ceil(k));
      }
      mm = { key, k, w, h, at: 0 };
    }
    if (time - mm.at < 150) return;
    mm.at = time;
    const g = $('svMapFg').getContext('2d'), s = mm.k / T, z = pub.zone, t = C.serverNow();
    g.clearRect(0, 0, mm.w, mm.h);
    const r = zoneR(z, t);
    g.save(); g.beginPath(); g.rect(0, 0, mm.w, mm.h); g.arc(z[0] * s, z[1] * s, r * s, 0, Math.PI * 2, true); g.fillStyle = 'rgba(160,20,30,.35)'; g.fill('evenodd'); g.restore();
    g.strokeStyle = '#ff5a4a'; g.lineWidth = 1; g.beginPath(); g.arc(z[0] * s, z[1] * s, r * s, 0, Math.PI * 2); g.stroke();
    if (t >= z[4] - 15000 && t < z[5]) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([2, 2]); g.beginPath(); g.arc(z[0] * s, z[1] * s, z[3] * s, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
    if (pub.feast) { g.fillStyle = Math.floor(time / 300) % 2 ? '#ffd84a' : '#fff6c8'; g.fillRect(pub.feast.x * s - 2, pub.feast.y * s - 2, 4, 4); }
    if (S.alive && C.area() === 0) {
      const x = me.x * s, y = me.y * s, a = me.aim == null ? Math.PI / 2 : me.aim;
      g.fillStyle = '#fff2b0'; g.strokeStyle = '#1a1216';
      g.beginPath(); g.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); g.lineTo(x + Math.cos(a + 2.5) * 3, y + Math.sin(a + 2.5) * 3); g.lineTo(x + Math.cos(a - 2.5) * 3, y + Math.sin(a - 2.5) * 3); g.closePath(); g.fill(); g.stroke();
    }
  }

  /* ---------------------------------------------------------------- szereplők */

  /** A páncélos karakterlap (sisakkal a kalap lekerül). Null: a szokásos kinézet. */
  function texFor(e, id) {
    if (!active() || !e.look) return null;
    const row = rows[id], code = row ? row[0] : '0000';
    if (code === '0000') return null;
    if (e.armCode !== code || !e.armKey) {
      const look = Object.assign({}, e.look, { arm: code });
      if (code[0] !== '0') look.hat = 0;
      e.armKey = C.textureFor(look); e.armCode = code;
    }
    return e.armKey;
  }

  /** Suhintás: a fegyver egy ív mentén végigsöpör (a kés előre döf), a kard nyomán fehér csík villan. */
  function startSwing(e, ang, w) {
    const it = IT[w] || IT.fist;
    e.swing = { t0: performance.now(), ang, w, ms: w === 'fist' || w === 'knife' ? 120 : 190, side: Math.cos(ang) < 0 ? -1 : 1 };
    if (it.hits > 1) {
      const sc = scene(), g = sc.add.graphics().setDepth(DARK - 1), x = e.x, y = e.y - 7, r = it.reach - 4;
      const a0 = ang - it.arc, a1 = ang + it.arc;
      g.lineStyle(3, 0xffffff, 0.55); g.beginPath(); g.arc(x, y, r, a0, a1); g.strokePath();
      g.lineStyle(1, it.tier === 3 ? 0xffe08a : 0xdfe6f0, 0.9); g.beginPath(); g.arc(x, y, r + 2, a0 + 0.15, a1 - 0.1); g.strokePath();
      sc.tweens.add({ targets: g, alpha: 0, duration: 200, onComplete: () => g.destroy() });
    }
  }

  function drawEnt(e, id, vis, time, dt) {
    const row = active() ? rows[id] : null;
    const show = !!(vis && row && e.sprite && e.sprite.visible && !(e.flags & (2 | 4)));
    const sc = scene();
    // a célzás iránya (a sajátom az egérből, a többieké a pillanatképből, simítva)
    let ang;
    if (id === S.myId && me.aim != null) ang = me.aim;
    else {
      const target = e.ang == null ? [Math.PI / 2, Math.PI, 0, -Math.PI / 2][e.dir | 0] : e.ang;
      if (e.angS == null) e.angS = target;
      e.angS += Math.atan2(Math.sin(target - e.angS), Math.cos(target - e.angS)) * Math.min(1, dt * 14);
      ang = e.angS;
    }
    const x = e.sprite ? e.sprite.x : e.x, y = e.sprite ? e.sprite.y : e.y;
    const st = row ? row[3] : 0, held = row && row[1] ? IT[row[1]] : null;
    const blocking = (st & 1) || (id === S.myId && inp.block && mine && mine.eq.off);
    // fegyver a kézben
    let wkey = null;
    if (show && held && held.kind === 'melee') wkey = held.key === 'knife' ? knifeTex() : swordTex(held.tier);
    else if (show && held && held.kind === 'bow') {
      const drawing = id === S.myId ? !!(mine && mine.draw) : !!(st & 2);
      if (drawing && !e.drawT0) e.drawT0 = performance.now(); else if (!drawing) e.drawT0 = 0;
      wkey = bowTex(drawing && performance.now() - e.drawT0 > 220);
    }
    if (blocking) wkey = null;   // pajzs mögött a fegyver le van eresztve
    if (!wkey) { if (e.wSpr) e.wSpr.setVisible(false); }
    else {
      if (!e.wSpr) e.wSpr = sc.add.image(0, 0, wkey);
      if (e.wSpr.texture.key !== wkey) e.wSpr.setTexture(wkey);
      const bow = held.kind === 'bow';
      e.wSpr.setOrigin(bow ? 5 / 14 : 2 / 17, 0.5);
      let a = ang, reach = 3;
      const sw = e.swing;
      if (sw) {
        const k = (performance.now() - sw.t0) / sw.ms;
        if (k >= 1) e.swing = null;
        else if (sw.w === 'knife') { reach = 3 + Math.sin(k * Math.PI) * 6; a = sw.ang; }
        else { const it = IT[sw.w] || IT.fist; const ease = 1 - Math.pow(1 - k, 2); a = sw.ang - sw.side * it.arc * 1.1 + sw.side * it.arc * 2.2 * ease; }
      } else if (!bow) a = ang + (Math.cos(ang) < 0 ? -1 : 1) * 0.9 * (e.moving ? 1 : 0.85);   // pihenő tartás: a penge ferdén lefelé
      const rc = e.recoil || 0;
      e.recoil = Math.max(0, rc - dt * 6);
      const cx = Math.cos(a), cy = Math.sin(a);
      e.wSpr.setVisible(true).setPosition(x + cx * reach - Math.cos(ang) * rc * 2, y - 7 + cy * 2).setRotation(a)
        .setFlipY(Math.cos(a) < 0).setDepth(e.y + (Math.sin(a) < -0.35 ? -0.5 : 0.5)).setAlpha(e.sprite.alpha);
    }
    // ököl: rövid előrelendülés (nincs mit fogni)
    if (show && e.swing && e.swing.w === 'fist') {
      const k = (performance.now() - e.swing.t0) / e.swing.ms;
      if (!e.fistSpr) e.fistSpr = sc.add.rectangle(0, 0, 3, 3, 0xe8b890).setStrokeStyle(1, 0x3a2418);
      if (k >= 1) { e.swing = null; e.fistSpr.setVisible(false); }
      else { const d = 4 + Math.sin(k * Math.PI) * 6; e.fistSpr.setVisible(true).setPosition(x + Math.cos(e.swing.ang) * d, y - 7 + Math.sin(e.swing.ang) * d * 0.7).setDepth(e.y + 0.5); }
    } else if (e.fistSpr) e.fistSpr.setVisible(false);
    // pajzs: felemelve elöl, különben a háton
    if (show && (st & 8)) {
      const key = shieldTex(st & 16 ? 2 : 1);
      if (!e.shSpr) e.shSpr = sc.add.image(0, 0, key);
      if (e.shSpr.texture.key !== key) e.shSpr.setTexture(key);
      if (blocking) {
        const cx = Math.cos(ang), cy = Math.sin(ang);
        e.shSpr.setVisible(true).setPosition(x + cx * 6, y - 7 + cy * 3).setScale(cy < -0.35 ? 0.8 : 1).setDepth(e.y + (cy < -0.35 ? -0.6 : 0.6))
          .setTint(e.blockFlash > performance.now() ? 0xfff6c8 : 0xffffff);
      } else {
        const up = Math.sin(ang) < -0.35, side = Math.abs(Math.cos(ang)) > 0.7;
        e.shSpr.setVisible(true).setPosition(x - Math.cos(ang) * (side ? 4 : 2), y - 8).setScale(0.75).setDepth(e.y + (up ? 0.6 : -0.6)).clearTint();
      }
      e.shSpr.setAlpha(e.sprite.alpha);
    } else if (e.shSpr) e.shSpr.setVisible(false);
    // evés: a kenyér / főzet a szája előtt
    if (show && (st & 4) && held) {
      const key = ICONS.texture(sc, held.icon);
      if (!e.useSpr) e.useSpr = sc.add.image(0, 0, key).setScale(0.5);
      e.useSpr.setTexture(key).setVisible(true).setPosition(x + 4, y - 11 + Math.sin(time / 90) * 1).setDepth(e.y + 0.7);
    } else if (e.useSpr) e.useSpr.setVisible(false);
    // életerő-csík a többiek feje fölött (ha sérültek, vagy épp eltalálták őket)
    const hp = row ? row[2] / 2 : I.HP_MAX;
    const showHp = show && id !== S.myId && (hp < I.HP_MAX || performance.now() - (e.hitAt || 0) < 3000) && e.label && e.label.visible;
    if (showHp) {
      if (!e.hpBg) { e.hpBg = sc.add.rectangle(0, 0, 16, 3, 0x0a0912, 0.85).setDepth(100000); e.hpFg = sc.add.rectangle(0, 0, 14, 1, 0x6fdc5a).setOrigin(0, 0.5).setDepth(100001); }
      const k = Math.max(0, hp / I.HP_MAX);
      e.hpBg.setVisible(true).setPosition(Math.round(x), Math.round(e.y) - 18);
      e.hpFg.setVisible(true).setPosition(Math.round(x) - 7, Math.round(e.y) - 18).setSize(Math.max(1, Math.round(14 * k)), 1)
        .setFillStyle(k > 0.6 ? 0x6fdc5a : k > 0.3 ? 0xf2c94c : 0xe0524b);
      e.label.y -= 3;
    } else if (e.hpBg) { e.hpBg.setVisible(false); e.hpFg.setVisible(false); }
  }

  function forget(e) {
    for (const k of ['wSpr', 'shSpr', 'useSpr', 'hpBg', 'hpFg', 'fistSpr']) if (e[k]) { e[k].destroy(); e[k] = null; }
  }

  /* ------------------------------------------------------- holmik, ládák, nyilak */

  function syncLoot() {
    const sc = scene();
    if (!sc) return;
    const keep = new Set();
    for (const [id, x, y, area, k] of loot) {
      keep.add(id);
      let s = lootSpr.get(id);
      if (!s) {
        const it = IT[k] || IT.bread;
        const img = sc.add.image(x, y - 3, ICONS.texture(sc, it.icon)).setScale(0.62).setDepth(y - 1);
        const glow = sc.add.image(x, y - 3, 'glow').setScale(it.tier === 3 ? 0.55 : 0.35).setBlendMode('ADD').setDepth(y - 1.5).setAlpha(it.tier === 3 ? 0.8 : 0.35)
          .setTint(it.tier === 3 ? 0xffd84a : it.tier === 2 ? 0xdfe6f0 : 0xffe9a0);
        s = { img, glow, x, y, area, ph: Math.random() * 6, tier: it.tier || 0 };
        lootSpr.set(id, s);
        sc.tweens.add({ targets: img, scale: { from: 0.2, to: 0.62 }, duration: 220, ease: 'Back.easeOut' });
      }
    }
    for (const [id, s] of lootSpr) if (!keep.has(id)) { s.img.destroy(); s.glow.destroy(); lootSpr.delete(id); }
  }
  function syncChests() {
    const sc = scene();
    if (!sc) return;
    const keep = new Set();
    for (const [id, x, y, area, open, kind] of chests) {
      keep.add(id);
      const key = chestTex(kind === 'gold', open);
      let s = chestSpr.get(id);
      if (!s) {
        s = { img: sc.add.image(x, y + 3, key).setOrigin(0.5, 1).setDepth(y), x, y, area, kind, glow: null };
        s.glow = sc.add.image(x, y - 4, 'glow').setBlendMode('ADD').setDepth(DARK + 1).setTint(kind === 'gold' ? 0xffd84a : 0xffe9a0).setScale(kind === 'gold' ? 1.4 : kind === 'rich' ? 0.7 : 0.45);
        chestSpr.set(id, s);
        if (kind === 'gold') sc.tweens.add({ targets: s.img, y: { from: y - 30, to: y + 3 }, duration: 600, ease: 'Bounce.easeOut' });
      } else if (s.img.texture.key !== key) {
        s.img.setTexture(key);
        sc.tweens.add({ targets: s.img, scaleY: { from: 1.25, to: 1 }, duration: 260, ease: 'Back.easeOut' });
      }
      s.open = !!open;
      s.img.setTint(open ? 0x8a8478 : 0xffffff);   // a kifosztott láda fakóbb (ne menj oda hiába)
    }
    for (const [id, s] of chestSpr) if (!keep.has(id)) { s.img.destroy(); if (s.glow) s.glow.destroy(); chestSpr.delete(id); }
  }
  function drawArrows(sc, vp) {
    const keep = new Set();
    for (const [id, x, y, ang] of arrowList) {
      keep.add(id);
      let s = arrowSpr.get(id);
      if (!s) { s = { img: sc.add.image(x, y - 7, arrowTex()).setOrigin(0.9, 0.5), x, y }; arrowSpr.set(id, s); }
      // a két pillanatkép között előrefelé repül tovább (50 ms-onként jön az új helye)
      if (Math.hypot(x - s.x, y - s.y) > 40) { s.x = x; s.y = y; } else { s.x += (x - s.x) * 0.5; s.y += (y - s.y) * 0.5; }
      s.img.setPosition(s.x, s.y - 7).setRotation(ang).setDepth(s.y).setVisible(!C.hiddenBehind(s, null, vp));
    }
    for (const [id, s] of arrowSpr) if (!keep.has(id)) { s.img.destroy(); arrowSpr.delete(id); }
  }

  /* ---------------------------------------------------------------- képkocka */

  const zoneR = (z, t) => (t <= z[4] ? z[2] : t >= z[5] ? z[3] : z[2] + (z[3] - z[2]) * (t - z[4]) / (z[5] - z[4]));

  function frame(time, dt, vp, level) {
    const sc = scene();
    if (!sc) return;
    if (!active()) { if (gfx) { gfx.zone.clear(); gfx.edge.clear(); gfx.aim.clear(); } document.body.classList.remove('sv-out'); countdown(); minimap(time); return; }
    if (!gfx || gfx.scene !== sc) {
      gfx = { scene: sc, zone: sc.add.graphics().setDepth(DARK - 2), edge: sc.add.graphics().setDepth(DARK + 2), aim: sc.add.graphics().setDepth(DARK + 3) };
      syncLoot(); syncChests();   // (új jelenetnél a sceneChanged már kiürítette a listákat — ami megvan, az marad)
    }
    const t = C.serverNow(), night = level > 0.5 && vp.area === 0;
    const seen = o => o.area === vp.area && !C.hiddenBehind(o, null, vp) && (!night || Math.hypot(o.x - vp.x, o.y - vp.y) <= LANTERN_SEE);
    for (const s of lootSpr.values()) {
      const v = seen(s);
      s.img.setVisible(v).setY(s.y - 3 + Math.sin(time / 380 + s.ph) * 1.2);
      s.glow.setVisible(v).setAlpha((s.tier === 3 ? 0.65 : 0.3) + 0.15 * Math.sin(time / 300 + s.ph));
    }
    for (const s of chestSpr.values()) {
      const v = s.kind === 'gold' ? s.area === vp.area : seen(s);
      s.img.setVisible(v);
      if (s.glow) s.glow.setVisible(v && !s.open).setAlpha((s.kind === 'plain' ? 0.25 : 0.45) + 0.2 * Math.sin(time / 260 + s.x));
    }
    drawArrows(sc, vp);
    // a kör: kívül vöröses köd, a szélén izzó vonal; szűkülés közben halványan a végső kör is
    const z = pub.zone, r = zoneR(z, t);
    gfx.zone.clear(); gfx.edge.clear();
    if (vp.area === 0 && r < 2000) {
      gfx.zone.lineStyle(1600, 0x7a1424, 0.26).strokeCircle(z[0], z[1], r + 800);
      gfx.edge.lineStyle(2, 0xff5a4a, 0.55 + 0.3 * Math.sin(time / 200)).strokeCircle(z[0], z[1], r);
      if (t >= z[4] - 15000 && t < z[5]) gfx.edge.lineStyle(1, 0xffffff, 0.22).strokeCircle(z[0], z[1], z[3]);   // ide szűkül majd
    }
    if (pub.feast && vp.area === 0) {
      const p = 1 + 0.15 * Math.sin(time / 180);
      gfx.edge.lineStyle(1.5, 0xffd84a, 0.8).strokeCircle(pub.feast.x, pub.feast.y - 4, 12 * p);
    }
    // kint vagy a körön: piros szél és egy nyíl befelé
    const out = alive() && Math.hypot(me.x - z[0], me.y - z[1]) > r && area0();
    document.body.classList.toggle('sv-out', out);
    gfx.aim.clear();
    if (out) {
      const a = Math.atan2(z[1] - me.y, z[0] - me.x), px = me.x + Math.cos(a) * 20, py = me.y - 6 + Math.sin(a) * 20;
      gfx.aim.fillStyle(0xff6a5a, 0.9).fillTriangle(px + Math.cos(a) * 5, py + Math.sin(a) * 5, px + Math.cos(a + 2.4) * 4, py + Math.sin(a + 2.4) * 4, px + Math.cos(a - 2.4) * 4, py + Math.sin(a - 2.4) * 4);
    }
    // íj: a felajzás mértéke egy körívként a karakter körül, és a célzás iránya
    if (alive() && mine.draw && heldIt().kind === 'bow') {
      const c = Math.min(1, (t - mine.draw) / IT.bow.draw);
      const full = c >= 1;
      gfx.aim.lineStyle(2, full ? 0xffd84a : 0xffffff, 0.85).beginPath();
      gfx.aim.arc(me.x, me.y - 7, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c);
      gfx.aim.strokePath();
      const L = (4 + 6 * c) * T, ax = Math.cos(me.aim), ay = Math.sin(me.aim);
      for (let d = 14; d < L; d += 8) gfx.aim.fillStyle(0xffffff, 0.35 * (1 - d / L) + 0.1).fillRect(me.x + ax * d - 0.5, me.y - 7 + ay * d - 0.5, 1.5, 1.5);
    }
    // telefon: a pályán tartott ujj felé célzol
    if (inp.touch && alive()) { const w = inp.touch.positionToCamera(sc.cameras.main); me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x); }
    // nyomva tartott támadás: a kard újra és újra suhint, amint lehet
    if (inp.atk && alive() && heldIt().kind !== 'bow' && heldIt().kind !== 'food') swingNow();
    if (time - (frame.hudAt || 0) > 250) { frame.hudAt = time; renderTop(); }
    countdown();
    minimap(time);
    if (alive() && mine.sel !== lastSel) { lastSel = mine.sel; labelAt = performance.now(); renderHud(); }
    const lb = $('svLabel');
    if (lb) lb.style.opacity = Math.max(0, Math.min(1, 2.2 - (performance.now() - labelAt) / 1000));
  }
  const area0 = () => !C.area || C.area() === 0;

  /* -------------------------------------------------------------------- HUD */

  function hudEls() {
    if ($('svHud')) return;
    const hud = $('hud');
    const box = document.createElement('div');
    box.id = 'svHud'; box.hidden = true;
    box.innerHTML = '<div id="svLabel"></div><div class="sv-bars"><div id="svHearts"></div><div id="svArmor"></div></div><div id="svHot"></div>';
    hud.appendChild(box);
    const top = document.createElement('div'); top.id = 'svTop'; top.hidden = true; hud.appendChild(top);
    const inv = document.createElement('div'); inv.id = 'svInv'; inv.hidden = true; hud.appendChild(inv);
    const edge = document.createElement('div'); edge.id = 'svEdge'; hud.appendChild(edge);
    const cnt = document.createElement('div'); cnt.id = 'svCount'; cnt.hidden = true; hud.appendChild(cnt);
    const map = document.createElement('div'); map.id = 'svMap'; map.hidden = true; map.title = 'Térkép (M: elrejt / mutat)';
    map.innerHTML = '<canvas id="svMapBg"></canvas><canvas id="svMapFg"></canvas>'; hud.appendChild(map);
    $('svHot').addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      e.preventDefault(); b.blur();
      if (b.dataset.i === 'off') toggleInv(); else if (b.dataset.i === 'lamp') C.send({ t: 'key', k: 'F' }); else select(Number(b.dataset.i));
    });
    $('svHot').addEventListener('contextmenu', e => {
      const b = e.target.closest('[data-i]');
      e.preventDefault();
      if (b && /^\d$/.test(b.dataset.i) && alive()) C.send({ t: 'drop', s: 'h' + b.dataset.i });
    });
    // Telefon: támadás (nyomva tartva íj), pajzs (nyomva tartva), táska
    const hold = (id, down, up) => {
      const b = $(id);
      if (!b) return;
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); down(); });
      const u = () => { if (!b.classList.contains('down')) return; b.classList.remove('down'); if (up) up(); };
      b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); b.addEventListener('pointerleave', u);
    };
    hold('tAtk', () => attackDown(assist(me.aim)), () => attackUp(heldIt().kind === 'bow' ? assist(me.aim) : null));
    hold('tBlk', () => setBlock(true), () => setBlock(false));
    hold('tInv', () => toggleInv());
  }

  function slotHtml(h, i, sel) {
    const it = h && IT[h.k];
    const key = i === 'off' ? (C.touch ? '' : 'Q') : String(i + 1);
    const cls = 'inv-slot sv-slot' + (!it ? ' empty' : '') + (sel ? ' sel' : '') + (it && it.tier ? ' t' + it.tier : '');
    let extra = '';
    if (it && it.stack && h.n > 1) extra += '<span class="cnt">' + h.n + '</span>';
    if (it && it.kind === 'shield') { const k = Math.max(0, (h.d == null ? it.dur : h.d) / it.dur); extra += '<i class="meter' + (k < 0.3 ? ' low' : '') + '"><b style="width:' + Math.round(k * 100) + '%"></b></i>'; }
    const icon = it ? ICONS.html(it.icon) : i === 'off' ? ICONS.html('shield') : '';
    return '<button class="' + cls + '" data-i="' + i + '" title="' + esc(it ? it.name : i === 'off' ? 'Pajzs (nincs)' : 'Üres hely') + '">' + icon +
      (key ? '<span class="key">' + key + '</span>' : '') + extra + '</button>';
  }

  function renderHud() {
    hudEls();
    const on = active() && S.alive && !!mine;
    $('svHud').hidden = !on;
    $('svTop').hidden = !active();
    document.body.classList.toggle('sv', active());
    if (!active()) { closeInv(); showButtons(false); }
    renderTop();
    if (!on) return;
    // szívek (egy szív = 2 életerő), páncél (egy ikon = 2 védelem)
    let hearts = '';
    for (let i = 0; i < I.HP_MAX / 2; i++) { const v = mine.hp - i * 2; hearts += ICONS.html(v >= 1.5 ? 'heart' : v >= 0.5 ? 'heartHalf' : 'heartEmpty'); }
    const hb = $('svHearts');
    hb.innerHTML = hearts;
    hb.classList.toggle('low', mine.hp <= 6);
    let armor = '';
    if (mine.def > 0) for (let i = 0; i < 9; i++) { const v = mine.def - i * 2; armor += ICONS.html(v >= 2 ? 'armorPt' : v >= 1 ? 'armorHalf' : 'armorEmpty'); }
    $('svArmor').innerHTML = armor;
    $('svArmor').title = mine.def ? 'Védelem: ' + mine.def + ' (−' + Math.round(I.reduction(mine.def) * 100) + '% sebzés)' : '';
    let hot = '';
    for (let i = 0; i < I.HOT_N; i++) hot += slotHtml(mine.hot[i], i, i === mine.sel);
    hot += '<span class="inv-sep"></span>' + slotHtml(mine.eq.off, 'off', inp.block);
    // lámpás (F) — éjjel kell; telefonon csak innen kapcsolható
    hot += '<button class="inv-slot sv-slot lamp' + (S.huntLamp !== false ? ' on' : ' empty') + '" data-i="lamp" title="Lámpás — F: be / ki">' + ICONS.html('lantern') + (C.touch ? '' : '<span class="key">F</span>') + '</button>';
    $('svHot').innerHTML = hot;
    const h = heldItem(), it = h ? IT[h.k] : null;
    $('svLabel').textContent = it ? it.name + (it.kind === 'food' ? ' — kattints: megeszed' : it.kind === 'bow' ? (hasArrow() ? ' — tartsd nyomva, engedd el' : ' — nincs nyílvessződ') : '') : 'Puszta kéz';
  }

  function renderTop() {
    const box = $('svTop');
    if (!box || !active()) return;
    const t = C.serverNow(), z = pub.zone;
    let phase;
    if (pub.go && t < pub.go) phase = '<b class="sv-peace">Rajt ' + Math.ceil((pub.go - t) / 1000) + ' mp múlva</b> — középen a ládák!';
    else if (t < pub.grace) phase = '<b class="sv-peace">Béke: ' + Math.ceil((pub.grace - t) / 1000) + ' mp</b> — gyűjts felszerelést!';
    else if (t < z[4]) phase = 'A kör ' + Math.ceil((z[4] - t) / 1000) + ' mp múlva szűkülni kezd';
    else if (t < z[5]) phase = '<b class="sv-warn">Szűkül a kör!</b>';
    else phase = '<b class="sv-warn">A kör a legkisebb</b>';
    const feast = pub.feast ? '<div class="sv-feast">' + ICONS.html('treasure') + ' Aranyláda a kör közepén!</div>' : '';
    const out = document.body.classList.contains('sv-out') ? '<div class="sv-outmsg">Kint vagy a körön — sebződsz! Befelé!</div>' : '';
    const html = ICONS.html('swords') + ' <b>' + pub.alive + '</b> / ' + pub.total + ' <span class="hh-total">talpon</span><div class="sv-phase">' + phase + '</div>' + feast + out;
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
  }

  function hurtFlash(dmg) {
    const e = $('svEdge');
    if (!e) return;
    e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit');
    SND.play('hurt', { vol: Math.min(1, 0.4 + dmg / 6) });
    const hb = $('svHearts');
    if (hb) { hb.classList.remove('shake'); void hb.offsetWidth; hb.classList.add('shake'); }
  }
  function popSlotEq() { const b = document.querySelector('#svHot [data-i="off"]'); if (b) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } }

  function floatText(x, y, text, color, big) {
    const sc = scene();
    if (!sc) return;
    const tx = sc.add.text(x + (Math.random() - 0.5) * 6, y, text, { fontFamily: 'Alegreya Sans, sans-serif', fontSize: big ? '10px' : '8px', fontStyle: 'bold', color, stroke: '#0a0912', strokeThickness: 2 })
      .setOrigin(0.5, 1).setResolution(4).setDepth(100003);
    sc.tweens.add({ targets: tx, y: y - 14, alpha: { from: 1, to: 0 }, duration: 800, ease: 'Cubic.easeOut', onComplete: () => tx.destroy() });
  }

  /* ---------------------------------------------------------------- táska */

  function toggleInv() { if (invOpen) closeInv(); else openInv(); }
  function openInv() { if (!alive()) return; hudEls(); invOpen = true; invPick = null; $('svInv').hidden = false; renderInv(); SND.play('click'); }
  function closeInv() { invOpen = false; invPick = null; const b = $('svInv'); if (b) b.hidden = true; }

  function statsOf(item) {
    const it = IT[item.k], out = [];
    if (it.kind === 'melee') { out.push(['Sebzés', fmt(it.dmg / 2) + ' szív']); out.push(['Hatótáv', it.reach >= 22 ? 'nagy' : 'rövid']); out.push(['Gyorsaság', it.cd <= 350 ? 'gyors' : it.cd <= 500 ? 'közepes' : 'lassú']); if (it.hits > 1) out.push(['Ív', 'több ellenfél egyszerre']); if (it.back) out.push(['Hátba', '×' + fmt(it.back)]); }
    if (it.kind === 'bow') out.push(['Sebzés', fmt(it.dmgMin / 2) + '–' + fmt(it.dmgMax / 2) + ' szív'], ['Lőtáv', '4–10 csempe']);
    if (it.kind === 'food') out.push(['Gyógyít', fmt(it.heal / 2) + ' szív']);
    if (it.kind === 'armor') out.push(['Védelem', '+' + it.def], ['Hely', I.SLOT_NAMES[it.slot]]);
    if (it.kind === 'shield') out.push(['Tartósság', Math.max(0, Math.round(item.d == null ? it.dur : item.d)) + ' / ' + it.dur]);
    if (it.stack) out.push(['Darab', item.n + ' / ' + it.stack]);
    return out;
  }

  function renderInv() {
    const box = $('svInv');
    if (!invOpen || !alive()) { closeInv(); return; }
    const eqSlot = sl => {
      const h = mine.eq[sl], it = h && IT[h.k];
      const icon = it ? ICONS.html(it.icon) : ICONS.html(sl === 'head' ? 'helmet' : sl === 'body' ? 'chestplate' : sl === 'legs' ? 'greaves' : sl === 'feet' ? 'boot' : 'shield');
      return '<button class="inv-slot sv-slot' + (it ? ' t' + it.tier : ' empty') + (invPick === sl ? ' pick' : '') + '" data-s="' + sl + '" title="' + esc(it ? it.name : I.SLOT_NAMES[sl] + ' (üres)') + '">' + icon +
        (it && it.kind === 'shield' ? '<i class="meter"><b style="width:' + Math.round(100 * Math.max(0, (h.d == null ? it.dur : h.d) / it.dur)) + '%"></b></i>' : '') + '</button>';
    };
    let hot = '';
    for (let i = 0; i < I.HOT_N; i++) {
      const h = mine.hot[i], it = h && IT[h.k];
      hot += '<button class="inv-slot sv-slot' + (!it ? ' empty' : '') + (i === mine.sel ? ' sel' : '') + (invPick === 'h' + i ? ' pick' : '') + (it && it.tier ? ' t' + it.tier : '') + '" data-s="h' + i + '">' +
        (it ? ICONS.html(it.icon) : '') + '<span class="key">' + (i + 1) + '</span>' + (it && it.stack && h.n > 1 ? '<span class="cnt">' + h.n + '</span>' : '') + '</button>';
    }
    const cur = invPick && (invPick[0] === 'h' ? mine.hot[Number(invPick.slice(1))] : mine.eq[invPick]);
    let info = '<div class="sv-info muted">Kattints egy tárgyra a részletekért. Két táskahelyre kattintva megcserélheted őket.</div>';
    if (cur) {
      const it = IT[cur.k];
      info = '<div class="sv-info"><b class="sv-name t' + (it.tier || 0) + '">' + ICONS.html(it.icon) + ' ' + esc(it.name) + '</b><p>' + esc(it.desc || '') + '</p><table>' +
        statsOf(cur).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + esc(v) + '</td></tr>').join('') + '</table><div class="sv-btns">' +
        (invPick[0] === 'h' ? '<button class="mini" data-do="sel">Kézbe veszem</button>' : '') + '<button class="mini ghost" data-do="drop">Eldobom</button></div></div>';
    }
    const def = mine.def;
    box.innerHTML = '<header><b>Táska</b><span class="muted"> · Tab / I</span><button class="ghost x" data-do="close">✕</button></header>' +
      '<div class="sv-inv-body"><div class="sv-doll">' + eqSlot('head') + eqSlot('body') + eqSlot('legs') + eqSlot('feet') + '<div class="sv-off">' + eqSlot('off') + '</div>' +
      '<div class="sv-def">Védelem: <b>' + def + '</b>' + (def ? ' (−' + Math.round(I.reduction(def) * 100) + '% sebzés)' : '') + '</div></div>' +
      '<div class="sv-bag"><div class="sv-hotgrid">' + hot + '</div>' + info + '</div></div>';
    box.onclick = e => {
      const d = e.target.closest('[data-do]');
      if (d) {
        e.preventDefault();
        if (d.dataset.do === 'close') closeInv();
        else if (d.dataset.do === 'sel' && invPick) select(Number(invPick.slice(1)));
        else if (d.dataset.do === 'drop' && invPick) { C.send({ t: 'drop', s: invPick }); invPick = null; }
        renderInv();
        return;
      }
      const s = e.target.closest('[data-s]');
      if (!s) return;
      e.preventDefault();
      const k = s.dataset.s;
      // két táskahely egymás után: csere
      if (invPick && invPick !== k && invPick[0] === 'h' && k[0] === 'h') { C.send({ t: 'swap', i: Number(invPick.slice(1)), j: Number(k.slice(1)) }); invPick = null; SND.play('click'); return; }
      invPick = invPick === k ? null : k;
      renderInv();
    };
  }

  /* ---------------------------------------------------------------- gombok, alaphelyzet */

  function showButtons(on) {
    for (const id of ['tAtk', 'tBlk', 'tInv']) { const b = $(id); if (b) b.hidden = !on; }
    for (const k of ['Q', 'T', 'G', 'R']) { const b = document.querySelector('#touch [data-k="' + k + '"]'); if (b) b.hidden = on ? true : k === 'R' ? false : b.hidden; }
  }

  function reset() {
    pub = null; mine = null; loot = []; chests = []; arrowList = []; rows = {}; kb = null;
    inp.atk = false; inp.block = false; inp.touch = null;
    for (const s of lootSpr.values()) { s.img.destroy(); s.glow.destroy(); }
    for (const s of chestSpr.values()) { s.img.destroy(); if (s.glow) s.glow.destroy(); }
    for (const s of arrowSpr.values()) s.img.destroy();
    lootSpr = new Map(); chestSpr = new Map(); arrowSpr = new Map();
    if (gfx) { gfx.zone.clear(); gfx.edge.clear(); gfx.aim.clear(); }
    for (const e of ents.values()) { forget(e); e.armKey = null; e.armCode = null; }
    showButtons(false);
    renderHud();
    document.body.classList.remove('sv', 'sv-out');
  }
  /** Új jelenet (pl. másik pálya): a régi képek elvesztek, újra kell rakni őket. */
  function sceneChanged() {
    lootSpr = new Map(); chestSpr = new Map(); arrowSpr = new Map(); gfx = null; mm = null;
    for (const e of ents.values()) for (const k of ['wSpr', 'shSpr', 'useSpr', 'hpBg', 'hpFg', 'fistSpr']) e[k] = null;
  }

  return {
    onMessage, onSnap, onFx, skipFx, drawEnt, forget, frame, texFor, kbPos, speedMul, wantsAim, pointerDown, pointerUp, onKey, onWheel,
    release, reset, sceneChanged, active, alive, waiting, invOpen: () => invOpen, refresh: () => { if (active()) renderHud(); },
    dbg: () => ({ pub, mine, loot, chests, rows, arrows: arrowList })   // fejlesztéshez (?debug=1)
  };
};
