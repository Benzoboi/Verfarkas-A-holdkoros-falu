/* Sumo és spleef a böngészőben. Sumo: kötélkör (szűkül), fáradtság-százalék a fejek fölött, feltölthető lökés, nekirontás.
   Spleef: repedő és letörő deszkák (a letört helyére víz kerül — a kliens ütközése is tudja), repülő kövek, célzott deszka.
   Mindenről a szerver dönt; itt rajzolunk, hangot adunk, és a gombnyomásokat küldjük.
   A game.js hívja: FALU_RING({ S, me, ents, … }) → onMessage, onSnap, frame, drawEnt, pointerDown/Up, onKey… */
window.FALU_RING = function (C) {
  'use strict';
  const { S, me, ents, T } = C;
  const ICONS = window.FALU_ICONS, SND = window.FALU_SOUND;
  const $ = id => document.getElementById(id);
  const DARK = 50000;

  let su = null, sp = null;          // a két mód állapota a szervertől
  let rows = {};                     // sumo: id → [fáradtság %, töltődik-e]
  let applied = [];                  // a kliens világában vízzé tett deszkák (a végén visszaállnak)
  let gfx = null, crackSpr = new Map(), holeSpr = new Map(), labels = new Map();
  const inp = { charge: 0, touch: null, atkReady: 0, dashReady: 0 };

  const mode = () => (su ? 'sumo' : sp ? 'spleef' : null);
  const active = () => !!mode() && S.phase === 'play';
  const alive = () => active() && S.alive;
  const st = () => su || sp;
  const waiting = () => alive() && C.serverNow() < (st().go || 0);
  const scene = () => C.scene();
  const F = () => window.FALU;

  /* ---------------------------------------------------------------- üzenetek */

  function onMessage(m) {
    switch (m.t) {
      case 'sumo': su = m; sp = null; buttons(); renderTop(); return true;
      case 'sumoMe': inp.dashReady = m.dashReady; return true;
      case 'spl': {
        sp = m; su = null; buttons();
        // a letört deszkák a kliens ütközésében is víz (és a rajzban lyuk)
        const W = F();
        for (const [x, y] of m.broken) if (W.tileAt(x, y) === '#') { W.setTile(x, y, '~'); applied.push([x, y]); }
        syncTiles();
        renderTop();
        return true;
      }
      case 'splMe': inp.dashReady = m.stoneReady; return true;
    }
    return false;
  }
  function onSnap(m) { rows = m.su || {}; }

  function onFx(m) {
    if (!m.kind || !/^(su|sp)[A-Z]/.test(m.kind)) return;
    const e = ents.get(m.id);
    if (m.kind === 'suHit') {
      if (e) { e.flashUntil = performance.now() + 120; e.tiredPop = performance.now(); }
      if (m.id === S.myId) scene().cameras.main.shake(120, 0.006);
    }
    if (m.kind === 'suOut' || m.kind === 'spFall') bigText(m.x, m.y - 20, 'KI!', '#ff6a5a');
  }
  const skipFx = m => (m.kind === 'suShove' || m.kind === 'suDash' || m.kind === 'spHack' || m.kind === 'spStone') && m.by === S.myId && false;

  /* ---------------------------------------------------------------- bemenet */

  const tileAt = w => [Math.floor(w.x / T), Math.floor(w.y / T)];
  /** Telefonon: a legközelebbi ellenfél (a lökés / a kő felé). */
  function nearestFoe(range) {
    let best = null, bd = range;
    for (const [id, e] of ents) {
      if (id === S.myId || !e.seen || (e.flags & (2 | 4 | 128))) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function attackDown(w) {
    if (!alive() || waiting()) return;
    if (w) me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x);
    if (su) {
      if (inp.charge || C.serverNow() < inp.atkReady - 30) return;
      inp.charge = performance.now();
      C.send({ t: 'atk', on: 1, a: +me.aim.toFixed(3) });
      return;
    }
    // spleef: a kattintott (vagy a nézés irányában lévő) deszka
    let tx, ty;
    if (w) [tx, ty] = tileAt(w);
    else {
      const f = nearestFoe(sp.reach + 8);
      const p = f ? { x: f.x, y: f.y } : { x: me.x + Math.cos(me.aim || 0) * 1.5 * T, y: me.y + Math.sin(me.aim || 0) * 1.5 * T };
      [tx, ty] = tileAt(p);
    }
    if (F().tileAt(tx, ty) !== '#') return;
    if (Math.hypot(tx * T + 8 - me.x, ty * T + 8 - me.y) > sp.reach + 6) { flashTile(tx, ty); SND.play('tick'); return; }
    if (C.serverNow() < inp.atkReady - 30) return;
    inp.atkReady = C.serverNow() + sp.cd;
    C.send({ t: 'atk', on: 1, tx, ty, a: +Math.atan2(ty * T + 8 - me.y, tx * T + 8 - me.x).toFixed(3) });
    SND.play('chop', { vol: 0.7 });
    const self = ents.get(S.myId); if (self) self.chopAt = performance.now();
  }
  function attackUp(w) {
    if (!su || !inp.charge) return;
    if (w) me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x);
    inp.charge = 0;
    inp.atkReady = C.serverNow() + su.cd;
    C.send({ t: 'atk', on: 0, a: +me.aim.toFixed(3) });
    SND.play('swing');
  }
  function special(w) {
    if (!alive() || waiting()) return;
    if (C.serverNow() < inp.dashReady) { SND.play('tick'); return; }
    if (su) {
      if (w) me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x);
      C.send({ t: 'dash', a: +me.aim.toFixed(3) });
      inp.dashReady = C.serverNow() + su.dashCd;
      SND.play('whoosh');
      return;
    }
    let p = w;
    if (!p) { const f = nearestFoe(sp.stoneR); p = f ? { x: f.x, y: f.y } : { x: me.x + Math.cos(me.aim || 0) * 5 * T, y: me.y + Math.sin(me.aim || 0) * 5 * T }; }
    const [tx, ty] = tileAt(p);
    if (F().tileAt(tx, ty) !== '#' || Math.hypot(tx * T + 8 - me.x, ty * T + 8 - me.y) > sp.stoneR + 6) { flashTile(tx, ty); SND.play('tick'); return; }
    C.send({ t: 'dash', tx, ty, a: +Math.atan2(ty * T + 8 - me.y, tx * T + 8 - me.x).toFixed(3) });
    inp.dashReady = C.serverNow() + sp.stoneCd;
  }

  function pointerDown(p, w) {
    if (!alive()) return false;
    if (p.rightButtonDown && p.rightButtonDown()) { special(w); return true; }
    if (p.button !== 0) return false;
    if (p.wasTouch) inp.touch = p;
    attackDown(w);
    return true;
  }
  function pointerUp(p, w) {
    if (!active()) return false;
    if (p.button === 2) return true;
    inp.touch = null;
    attackUp(w);
    return true;
  }
  function onKey(e, down) {
    if (!alive()) return false;
    if (e.code === 'KeyQ' || e.code === 'Space') { if (down && !e.repeat) special(null); e.preventDefault(); return true; }
    if (/^Digit[1-6]$/.test(e.code)) return true;   // itt nincs táska
    return false;
  }
  function release() { if (inp.charge) attackUp(null); inp.touch = null; }

  /* ---------------------------------------------------------------- rajz */

  function tex(key, w, h, draw) {
    const sc = scene();
    if (!sc.textures.exists(key)) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'));
      sc.textures.addCanvas(key, c);
    }
    return key;
  }
  /** Repedés a deszkán (három fokozat: hajszálrepedés → szétnyíló rés). */
  const crackTex = k => tex('rgCrack' + k, 16, 16, g => {
    g.strokeStyle = 'rgba(30,18,8,.9)'; g.lineWidth = 1;
    const lines = [[[3, 2], [7, 7], [6, 11], [9, 14]], [[12, 3], [9, 7], [12, 10]], [[2, 9], [6, 9]], [[10, 12], [14, 13]]];
    for (let i = 0; i <= k; i++) { const L = lines[i]; g.beginPath(); g.moveTo(L[0][0] + 0.5, L[0][1] + 0.5); for (const [x, y] of L.slice(1)) g.lineTo(x + 0.5, y + 0.5); g.stroke(); }
    if (k >= 2) { g.fillStyle = 'rgba(20,60,100,.55)'; g.fillRect(6, 6, 3, 6); }
  });
  /** Letört deszka helye: sötét víz, hullám, a szélén szilánkok. */
  const holeTex = () => tex('rgHole', 16, 16, g => {
    g.fillStyle = '#1f5a8a'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#2f7ab0'; g.fillRect(2, 4, 5, 1); g.fillRect(9, 10, 5, 1);
    g.fillStyle = '#8ac4e8'; g.fillRect(3, 4, 2, 1); g.fillRect(10, 10, 2, 1);
    g.fillStyle = '#6b4a2b';
    for (const [x, y, w, h] of [[0, 0, 3, 1], [5, 0, 2, 1], [12, 0, 4, 1], [0, 15, 4, 1], [9, 15, 3, 1], [0, 6, 1, 3], [15, 9, 1, 4]]) g.fillRect(x, y, w, h);
  });

  function syncTiles() {
    const sc = scene();
    if (!sc || !sp) return;
    const keep = new Set();
    for (const [x, y] of sp.broken) {
      const k = x + ',' + y;
      keep.add('h' + k);
      if (!holeSpr.has(k)) {
        const img = sc.add.image(x * T, y * T, holeTex()).setOrigin(0).setDepth(0.2);
        holeSpr.set(k, img);
        sc.tweens.add({ targets: img, alpha: { from: 0, to: 1 }, duration: 160 });
      }
    }
    for (const [k, img] of holeSpr) if (!keep.has('h' + k)) { img.destroy(); holeSpr.delete(k); }
    const ck = new Set();
    for (const [x, y, until] of sp.cracks) {
      const k = x + ',' + y;
      ck.add(k);
      let c = crackSpr.get(k);
      if (!c) { c = { img: sc.add.image(x * T + 8, y * T + 8, crackTex(0)).setDepth(0.3), x, y, until, t0: C.serverNow() }; crackSpr.set(k, c); }
      c.until = until;
    }
    for (const [k, c] of crackSpr) if (!ck.has(k)) { c.img.destroy(); crackSpr.delete(k); }
  }

  function flashTile(x, y) {
    const sc = scene();
    const r = sc.add.rectangle(x * T + 8, y * T + 8, 15, 15).setStrokeStyle(1, 0xff6a5a, 0.9).setDepth(DARK + 3);
    sc.tweens.add({ targets: r, alpha: 0, duration: 350, onComplete: () => r.destroy() });
  }
  function bigText(x, y, text, color) {
    const sc = scene();
    const tx = sc.add.text(x, y, text, { fontFamily: 'Cinzel, serif', fontSize: '14px', fontStyle: 'bold', color, stroke: '#0a0912', strokeThickness: 3 })
      .setOrigin(0.5, 1).setResolution(4).setDepth(100003);
    sc.tweens.add({ targets: tx, y: y - 18, alpha: { from: 1, to: 0 }, scale: { from: 1.4, to: 1 }, duration: 1100, ease: 'Cubic.easeOut', onComplete: () => tx.destroy() });
  }

  /** Szereplőnként: sumóban a fáradtság a fej fölött (fehérből pirosba), lökésre készülve izzó kör a lába alatt. */
  function drawEnt(e, id, vis, time) {
    const row = su && S.phase === 'play' ? rows[id] : null;
    const show = !!(vis && row && e.sprite && e.sprite.visible && !(e.flags & (2 | 4)));
    let lb = labels.get(id);
    if (!show) { if (lb) { lb.txt.setVisible(false); lb.ring.setVisible(false); } return; }
    const sc = scene();
    if (!lb || lb.txt.scene !== sc) {
      lb = { txt: sc.add.text(0, 0, '', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '8px', fontStyle: 'bold', color: '#fff', stroke: '#0a0912', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(4).setDepth(100001),
             ring: sc.add.ellipse(0, 0, 18, 8).setStrokeStyle(1.5, 0xffd84a, 0.9).setDepth(0.45) };
      labels.set(id, lb);
    }
    const tired = row[0], k = Math.min(1, tired / 150);
    const col = Phaser.Display.Color.Interpolate.ColorWithColor(new Phaser.Display.Color(255, 255, 255), new Phaser.Display.Color(255, 70, 50), 100, k * 100);
    const pop = e.tiredPop && performance.now() - e.tiredPop < 250 ? 1.4 - (performance.now() - e.tiredPop) / 625 : 1;
    lb.txt.setText(tired + '%').setColor(Phaser.Display.Color.RGBToString(col.r, col.g, col.b)).setScale(pop * (1 + k * 0.3))
      .setPosition(Math.round(e.sprite.x), Math.round(e.y) - (e.label && e.label.visible ? 29 : 20)).setVisible(true);
    const charging = id === S.myId ? !!inp.charge : !!row[1];
    if (charging) {
      const c = Math.min(1, ((id === S.myId ? performance.now() - inp.charge : time % 800)) / su.charge);
      lb.ring.setVisible(true).setPosition(e.sprite.x, e.y).setScale(0.7 + c * 0.6).setStrokeStyle(1.5, c >= 1 ? 0xff8a3a : 0xffd84a, 0.6 + 0.4 * c);
    } else lb.ring.setVisible(false);
  }
  function forget(id) { const lb = labels.get(id); if (lb) { lb.txt.destroy(); lb.ring.destroy(); labels.delete(id); } }

  const suRing = t => (t <= su.s0 ? su.r0 : t >= su.s1 ? su.r1 : su.r0 + (su.r1 - su.r0) * (t - su.s0) / (su.s1 - su.s0));

  function frame(time, dt, vp) {
    const sc = scene();
    if (!sc) return;
    countdown();
    if (!active()) { if (gfx) { gfx.g.clear(); gfx.top.clear(); } hud(false); return; }
    if (!gfx || gfx.scene !== sc) {
      gfx = { scene: sc, g: sc.add.graphics().setDepth(0.4), top: sc.add.graphics().setDepth(DARK + 3) };
      crackSpr = new Map(); holeSpr = new Map(); syncTiles();
    }
    const t = C.serverNow();
    gfx.g.clear(); gfx.top.clear();
    if (su) {
      // a kötél: szalmasárga, csomókkal; ha szűkül, kívül vöröslik
      const r = suRing(t);
      if (r < su.r0) { gfx.g.lineStyle(su.r0 - r, 0xa02020, 0.18 + 0.06 * Math.sin(time / 200)).strokeCircle(su.cx, su.cy, r + (su.r0 - r) / 2); }
      gfx.g.lineStyle(4, 0x5a4020, 0.9).strokeCircle(su.cx, su.cy, r);
      gfx.g.lineStyle(2, 0xe8d8a0, 1).strokeCircle(su.cx, su.cy, r);
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; gfx.g.fillStyle(0xc8b070, 1).fillCircle(su.cx + Math.cos(a) * r, su.cy + Math.sin(a) * r, 1.6); }
      if (t >= su.s0 - 10000 && t < su.s1) gfx.g.lineStyle(1, 0xffffff, 0.3).strokeCircle(su.cx, su.cy, su.r1);
      // saját lökés: a töltés íve
      if (inp.charge && alive()) {
        const c = Math.min(1, (performance.now() - inp.charge) / su.charge);
        gfx.top.lineStyle(2, c >= 1 ? 0xff8a3a : 0xffffff, 0.85).beginPath();
        gfx.top.arc(me.x, me.y - 7, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c); gfx.top.strokePath();
        if (inp.touch) { const w = inp.touch.positionToCamera(sc.cameras.main); me.aim = Math.atan2(w.y - (me.y - 7), w.x - me.x); }
      }
    }
    if (sp) {
      // repedések: egyre nagyobbak, a deszka remeg
      for (const c of crackSpr.values()) {
        const k = Math.max(0, Math.min(0.999, 1 - (c.until - t) / Math.max(1, c.until - c.t0)));
        c.img.setTexture(crackTex(Math.floor(k * 3))).setPosition(c.x * T + 8 + Math.sin(time / 30) * k * 0.8, c.y * T + 8);
      }
      // a célzott deszka az egér alatt (zöld: elérhető, piros: túl messze)
      if (alive() && !C.touch) {
        const w = sc.input.activePointer.positionToCamera(sc.cameras.main), [tx, ty] = tileAt(w);
        if (F().tileAt(tx, ty) === '#') {
          const d = Math.hypot(tx * T + 8 - me.x, ty * T + 8 - me.y);
          const col = d <= sp.reach + 6 ? 0x9fe59a : d <= sp.stoneR + 6 ? 0xffd84a : 0xff6a5a;
          gfx.top.lineStyle(1, col, 0.85).strokeRect(tx * T + 0.5, ty * T + 0.5, 15, 15);
        }
      }
    }
    if (time - (frame.at || 0) > 200) { frame.at = time; renderTop(); hud(true); }
  }

  /* -------------------------------------------------------------- HUD */

  function els() {
    if ($('rgTop')) return;
    const hudEl = $('hud');
    const top = document.createElement('div'); top.id = 'rgTop'; top.className = 'sv-panel'; top.hidden = true; hudEl.appendChild(top);
    const bar = document.createElement('div'); bar.id = 'rgHud'; bar.hidden = true; hudEl.appendChild(bar);
    const cnt = document.createElement('div'); cnt.id = 'rgCount'; cnt.className = 'sv-count'; cnt.hidden = true; hudEl.appendChild(cnt);
    const hold = (id, down, up) => {
      const b = $(id);
      if (!b) return;
      b.addEventListener('pointerdown', e => { if (!active()) return; e.preventDefault(); down(); });
      const u = () => { if (active() && up) up(); };
      b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); b.addEventListener('pointerleave', u);
    };
    hold('tAtk', () => { if (su) { const f = nearestFoe(4 * T); if (f) me.aim = Math.atan2(f.y - me.y, f.x - me.x); } attackDown(null); }, () => attackUp(null));
    hold('tBlk', () => { if (su) { const f = nearestFoe(5 * T); if (f) me.aim = Math.atan2(f.y - me.y, f.x - me.x); } special(null); });
  }

  function renderTop() {
    els();
    const box = $('rgTop');
    box.hidden = !active();
    if (!active()) return;
    const s = st(), t = C.serverNow();
    let phase;
    if (t < s.go) phase = '<b class="sv-peace">Rajt ' + Math.ceil((s.go - t) / 1000) + ' mp múlva</b>';
    else if (su) phase = t < su.s0 ? 'A kör ' + Math.ceil((su.s0 - t) / 1000) + ' mp múlva szűkülni kezd' : t < su.s1 ? '<b class="sv-warn">Szűkül a kör!</b>' : '<b class="sv-warn">A kör a legkisebb</b>';
    else phase = t < sp.rot ? 'A tutaj ' + Math.ceil((sp.rot - t) / 1000) + ' mp múlva korhadni kezd' : '<b class="sv-warn">Korhad a tutaj!</b>';
    const html = ICONS.html(su ? 'fist' : 'wave') + ' <b>' + s.alive + '</b> / ' + s.total + ' <span class="hh-total">' + (su ? 'a körben' : 'a tutajon') + '</span><div class="sv-phase">' + phase + '</div>';
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
  }

  /** Lent: a két képesség (és sumóban a saját fáradtságod). */
  function hud(on) {
    els();
    const bar = $('rgHud');
    const show = on && alive();
    bar.hidden = !show;
    document.body.classList.toggle('rg', active());
    if (!show) return;
    const t = C.serverNow();
    const slot = (icon, name, key, ready, total) => {
      const left = Math.max(0, ready - t), k = total ? 1 - left / total : 1;
      return '<div class="inv-slot sv-slot rg-slot' + (left > 0 ? ' cool' : '') + '" title="' + name + '">' + ICONS.html(icon) +
        (key ? '<span class="key">' + key + '</span>' : '') + '<i class="meter"><b style="width:' + Math.round(k * 100) + '%"></b></i></div>';
    };
    let html;
    if (su) {
      const mine = rows[S.myId], tired = mine ? mine[0] : 0;
      html = '<div class="rg-tired" style="color:' + (tired > 100 ? '#ff6a5a' : tired > 50 ? '#ffd84a' : '#fff') + '">' + tired + '%<small>fáradtság</small></div>' +
        slot('fist', 'Lökés (kattintás, nyomva tartva erősebb)', C.touch ? '' : 'Bal', inp.atkReady, su.cd) +
        slot('boot', 'Nekirontás (jobb gomb / Q)', C.touch ? '' : 'Q', inp.dashReady, su.dashCd);
    } else {
      html = slot('axe', 'Deszka kitörése (kattints egy közeli deszkára)', C.touch ? '' : 'Bal', inp.atkReady, sp.cd) +
        slot('mace', 'Kődobás egy távolabbi deszkára (jobb gomb / Q)', C.touch ? '' : 'Q', inp.dashReady, sp.stoneCd);
    }
    if (bar.dataset.h !== html) { bar.dataset.h = html; bar.innerHTML = html; }
  }

  let countShown = null;
  function countdown() {
    const box = $('rgCount');
    if (!box) return;
    const left = active() && st().go ? Math.ceil((st().go - C.serverNow()) / 1000) : -99;
    const show = left > 0 ? String(left) : left > -1 ? 'RAJT!' : '';
    if (show === countShown) return;
    countShown = show;
    box.hidden = !show;
    if (!show) return;
    box.textContent = show;
    box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
    box.classList.toggle('go', show === 'RAJT!');
    if (show === 'RAJT!') SND.play('bell'); else if (left <= 5) SND.play('tick');
  }

  /** Telefonon a két gomb képe módonként. */
  function buttons() {
    const a = $('tAtk'), b = $('tBlk'), i = $('tInv');
    if (a) { a.hidden = false; a.innerHTML = ICONS.html(su ? 'fist' : 'axe', 'big'); }
    if (b) { b.hidden = false; b.innerHTML = ICONS.html(su ? 'boot' : 'mace', 'big'); }
    if (i) i.hidden = true;
    for (const k of ['Q', 'T', 'G', 'R']) { const x = document.querySelector('#touch [data-k="' + k + '"]'); if (x) x.hidden = true; }
  }

  function reset() {
    const W = F();
    for (const [x, y] of applied) if (W.tileAt(x, y) === '~') W.setTile(x, y, '#');
    applied = [];
    for (const img of holeSpr.values()) img.destroy();
    for (const c of crackSpr.values()) c.img.destroy();
    holeSpr = new Map(); crackSpr = new Map();
    for (const id of [...labels.keys()]) forget(id);
    su = null; sp = null; rows = {}; inp.charge = 0; inp.touch = null; inp.atkReady = 0; inp.dashReady = 0;
    if (gfx) { gfx.g.clear(); gfx.top.clear(); }
    const a = $('tAtk'), b = $('tBlk');
    if (a) { a.innerHTML = '⚔️'; a.hidden = true; } if (b) { b.innerHTML = '🛡️'; b.hidden = true; }
    hud(false); renderTop(); countdown();
    document.body.classList.remove('rg');
  }
  function sceneChanged() { gfx = null; crackSpr = new Map(); holeSpr = new Map(); labels = new Map(); }

  return { onMessage, onSnap, onFx, skipFx, drawEnt, forget, frame, pointerDown, pointerUp, onKey, release, reset, sceneChanged, active, waiting };
};
