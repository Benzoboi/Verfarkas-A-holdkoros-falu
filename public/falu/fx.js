/* Látványelemek: effektek (vér, füst, szilánk…), a falu élete (szentjánosbogarak, lepkék,
   kéményfüst), szavazási nyilak és háttérhangok. A game.js hívja a Phaser-jelenetből. */
(function () {
  'use strict';

  const F = window.FALU;
  const T = F.TILE;
  const SND = window.FALU_SOUND;
  const DARK_DEPTH = 50000;            // a sötétség rétege; ami ez alatt van, azt a sötét eltakarja
  const rnd = (a, b) => a + Math.random() * (b - a);

  window.FALU_FX = function (scene) {
    const theme0 = (F.MAP && F.MAP.theme) || {};
    /* ------------------------------------------------------- részecskék */

    function spray(n, x, y, o) {
      for (let i = 0; i < n; i++) {
        const img = scene.add.image(x + rnd(-2, 2), y + rnd(-2, 2), o.key || 'dot')
          .setTint(Array.isArray(o.color) ? o.color[i % o.color.length] : o.color)
          .setDepth(o.depth || DARK_DEPTH - 1)
          .setAlpha(o.alpha || 1)
          .setScale(o.scale || 1);
        if (o.blend) img.setBlendMode(o.blend);
        const ang = o.angle != null ? o.angle + rnd(-o.spread, o.spread) : rnd(0, Math.PI * 2);
        const sp = rnd(o.speed[0], o.speed[1]);
        scene.tweens.add({
          targets: img,
          x: img.x + Math.cos(ang) * sp,
          y: img.y + Math.sin(ang) * sp + (o.gravity || 0),
          alpha: 0,
          scale: (o.scale || 1) * (o.grow || 1),
          duration: o.life * rnd(0.6, 1.2),
          ease: 'Cubic.easeOut',
          onComplete: () => img.destroy()
        });
      }
    }

    function claws(x, y) {
      const g = scene.add.graphics().setDepth(DARK_DEPTH - 1);
      g.lineStyle(1.5, 0xe0302a, 1);
      for (let i = -1; i <= 1; i++) g.lineBetween(x - 7 + i * 4, y - 16, x + 3 + i * 4, y - 4);
      scene.tweens.add({ targets: g, alpha: 0, duration: 500, delay: 150, onComplete: () => g.destroy() });
    }

    /* -------------------------------------------- halálanimációk (vadászat) */

    const corpseHold = {};
    const corpseHeld = pid => !!pid && corpseHold[pid] > performance.now();
    /** Vérfoltok a földön: pár másodpercig ott maradnak. */
    function splat(x, y, n, r) {
      for (let i = 0; i < n; i++) {
        const d = scene.add.image(x + rnd(-r, r), y + rnd(-r * 0.5, r * 0.5), 'dot').setTint(i % 2 ? 0x6a0a0a : 0x8a0d0d).setDepth(0.35).setScale(rnd(0.5, 1.4));
        scene.tweens.add({ targets: d, alpha: 0, delay: 8000 + rnd(0, 3000), duration: 1500, onComplete: () => d.destroy() });
      }
    }
    const blood = (x, y, o) => spray(o.n || 10, x, y, Object.assign({ color: [0x8a0d0d, 0xb01a1a, 0x5e0808], speed: [6, 18], gravity: 10, life: 650 }, o));
    const later = (ms, fn) => scene.time.delayedCall(ms, fn);

    /**
     * Ahogy a farkas végez valakivel. Az áldozat egy teljes képernyős jelenetet lát (killcut.js:
     * fejleharapás, szétmarcangolás vagy torokharapás); a többiek csak annyit, hogy villan a karom,
     * spriccel a vér, és összeesik — utána ott a holttest.
     */
    function killAnim(m, mine, c) {
      const L = c.listener, snd = (n, o) => SND.play(n, Object.assign({ dx: m.x - L.x, dy: m.y - L.y, muffled: m.area !== L.area }, o || {}));
      if (mine) {
        const e = c.ents && c.ents.get(m.victim);
        if (window.FALU_KILLCUT) window.FALU_KILLCUT.play({ look: e && e.look, v: m.v, fur: m.fur, santa: m.santa });
        scene.cameras.main.shake(300, 0.01);
        return;
      }
      const e = c.ents && c.ents.get(m.victim);
      const key = (e && e.humanKey) || null;
      const away = m.fx != null ? Math.atan2(m.y - m.fy, m.x - m.fx) : rnd(0, Math.PI * 2);
      const ax = Math.cos(away), ay = Math.sin(away);
      corpseHold[m.victim] = performance.now() + 520;
      claws(m.x, m.y);
      snd('clawswipe'); snd('scream', { vol: 0.8 });
      blood(m.x, m.y - 9, { n: 16, angle: away, spread: 1, speed: [8, 22] });
      if (!key) return;
      const toWolf = away + Math.PI;
      const dir = Math.abs(Math.cos(toWolf)) > Math.abs(Math.sin(toWolf)) ? (Math.cos(toWolf) < 0 ? 1 : 2) : (Math.sin(toWolf) < 0 ? 3 : 0);
      const puppet = scene.add.image(m.x, m.y, key, dir * 3).setOrigin(0.5, 19 / 20).setDepth(m.y).setTint(0xff8080);
      later(80, () => puppet.clearTint());
      scene.tweens.add({ targets: puppet, x: m.x + ax * 4, y: m.y + ay * 2 + 1, angle: ax >= 0 ? 90 : -90, delay: 120, duration: 260, ease: 'Quad.easeIn',
        onComplete: () => { snd('thud', { vol: 0.8 }); splat(puppet.x, puppet.y - 3, 9, 6); later(140, () => puppet.destroy()); } });
    }

    /* ------------------------------------------- bolti ölési és halál-effektek */

    function tex(key, w, h, draw) {
      if (!scene.textures.exists(key)) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); scene.textures.addCanvas(key, c); }
      return key;
    }
    const whiteGlow = () => { if (!scene.textures.exists('fxGlowW')) scene.textures.addCanvas('fxGlowW', window.FALU_ART.glowTexture(24, '255,255,255')); return 'fxGlowW'; };
    const heartTex = () => tex('fxHeart', 5, 4, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 2, 2); g.fillRect(3, 0, 2, 2); g.fillRect(0, 1, 5, 1); g.fillRect(1, 2, 3, 1); g.fillRect(2, 3, 1, 1); });
    const starTex = () => tex('fxStar', 5, 5, g => { g.fillStyle = '#ffffff'; g.fillRect(2, 0, 1, 5); g.fillRect(0, 2, 5, 1); g.fillRect(1, 1, 3, 3); });
    const petalTex = () => tex('fxPetal', 3, 2, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 2, 1); g.fillRect(1, 1, 2, 1); });
    const shardTex = () => tex('fxShard', 2, 4, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 4); g.fillRect(1, 1, 1, 2); });
    const stoneTex = () => tex('fxStone', 10, 12, g => {
      g.fillStyle = '#1a161e'; g.fillRect(1, 1, 8, 11); g.fillRect(2, 0, 6, 1);
      g.fillStyle = '#8a8694'; g.fillRect(2, 1, 6, 10); g.fillRect(3, 0, 4, 1);
      g.fillStyle = '#a8a4b0'; g.fillRect(2, 1, 2, 9);
      g.fillStyle = '#4a4652'; g.fillRect(4, 3, 2, 5); g.fillRect(3, 4, 4, 1);
      g.fillStyle = '#3e6a2e'; g.fillRect(0, 11, 10, 1);
    });
    /** Felfelé szálló / szétrebbenő képecskék (denevér, galamb, pillangó…). */
    function flock(n, x, y, key, o) {
      for (let i = 0; i < n; i++) {
        const img = scene.add.image(x + rnd(-4, 4), y + rnd(-4, 2), key).setDepth(o.depth || DARK_DEPTH + 3).setScale(o.scale || 1);
        if (o.tint != null) img.setTint(Array.isArray(o.tint) ? o.tint[i % o.tint.length] : o.tint);
        if (o.blend) img.setBlendMode(o.blend);
        const ang = (o.up ? -Math.PI / 2 : 0) + rnd(-(o.spread || Math.PI), o.spread || Math.PI);
        const d = rnd(o.dist[0], o.dist[1]);
        const dur = o.life * rnd(0.7, 1.2);
        scene.tweens.add({ targets: img, x: img.x + Math.cos(ang) * d, y: img.y + Math.sin(ang) * d - (o.rise || 0), alpha: 0, duration: dur, delay: rnd(0, o.stagger || 0), ease: o.ease || 'Sine.easeOut', onComplete: () => img.destroy() });
        if (o.flap) scene.tweens.add({ targets: img, scaleY: (o.scale || 1) * 0.4, duration: 90, yoyo: true, repeat: Math.floor(dur / 180) });
        if (o.spin) scene.tweens.add({ targets: img, angle: rnd(-360, 360), duration: dur });
      }
    }
    function bolt(x, y) {
      const g = scene.add.graphics().setDepth(DARK_DEPTH + 4).setBlendMode('ADD');
      let px = x + rnd(-10, 10), py = y - 110;
      g.lineStyle(2, 0xd8e8ff, 1);
      g.beginPath(); g.moveTo(px, py);
      while (py < y - 4) { px += rnd(-7, 7); py += rnd(8, 16); g.lineTo(px, Math.min(py, y - 4)); }
      g.strokePath();
      scene.tweens.add({ targets: g, alpha: 0, duration: 380, ease: 'Expo.easeIn', onComplete: () => g.destroy() });
    }
    function ring(x, y, color, maxR, life, depth) {
      const g = scene.add.graphics().setDepth(depth || DARK_DEPTH + 3).setBlendMode('ADD');
      const o = { r: 2 };
      scene.tweens.add({ targets: o, r: maxR, duration: life, ease: 'Cubic.easeOut',
        onUpdate: tw => { g.clear(); g.lineStyle(2, color, 1 - tw.progress); g.strokeEllipse(x, y, o.r * 2, o.r); },
        onComplete: () => g.destroy() });
    }
    /** A farkas bolti ölési effektje, az áldozat helyén. Hangokat ad vissza. */
    function killFx(k, x, y) {
      switch (k) {
        case 1: flock(14, x, y - 10, 'bat', { dist: [30, 70], life: 1300, flap: true, stagger: 150 }); return ['whoosh'];
        case 2: {
          const beam = scene.add.image(x, y - 4, whiteGlow()).setTint(0xa8c8ff).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setOrigin(0.5, 1).setScale(0.9, 6).setAlpha(0);
          scene.tweens.add({ targets: beam, alpha: 0.95, duration: 140, yoyo: true, hold: 500, onComplete: () => beam.destroy() });
          spray(14, x, y - 8, { color: [0xd8e8ff, 0xa8c8ff], angle: -Math.PI / 2, spread: 0.6, speed: [10, 30], life: 1100, blend: 'ADD', depth: DARK_DEPTH + 3 });
          return ['chime'];
        }
        case 3:
          spray(22, x, y - 8, { key: 'puff', color: [0x3a3248, 0x5a5068, 0x24202e], speed: [10, 28], grow: 3.4, scale: 0.7, life: 1700, alpha: 0.95, depth: DARK_DEPTH + 2 });
          spray(8, x, y - 8, { color: [0xb07cf0, 0x8a55c4], speed: [6, 18], life: 900, blend: 'ADD', depth: DARK_DEPTH + 3 });
          return ['smoke'];
        case 4: flock(22, x, y - 14, petalTex(), { tint: [0xc0142a, 0x8a0a1a, 0xe03a4a], dist: [10, 30], rise: -18, life: 1800, spin: true, stagger: 300, ease: 'Quad.easeIn' }); return ['rustle'];
        case 5:
          for (let i = 0; i < 7; i++) {
            const f = scene.add.image(x + rnd(-5, 5), y - 2, whiteGlow()).setTint(i % 2 ? 0xff7a1a : 0xffc040).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(rnd(0.3, 0.55));
            scene.tweens.add({ targets: f, y: y - rnd(18, 34), scale: 0.05, alpha: 0, delay: i * 60, duration: rnd(600, 900), ease: 'Quad.easeOut', onComplete: () => f.destroy() });
          }
          spray(22, x, y - 4, { color: [0xff8a2a, 0xffd040, 0xe0402e], angle: -Math.PI / 2, spread: 0.5, speed: [12, 34], life: 900, blend: 'ADD', depth: DARK_DEPTH + 3, grow: 1.6 });
          spray(8, x, y - 14, { key: 'puff', color: 0x2a2228, angle: -Math.PI / 2, spread: 0.4, speed: [8, 18], grow: 2.5, scale: 0.4, life: 1300, alpha: 0.6 });
          return ['fire'];
        case 6:
          bolt(x, y); later(70, () => bolt(x + rnd(-3, 3), y));
          scene.cameras.main.flash(160, 200, 220, 255);
          spray(12, x, y - 2, { color: [0xd8e8ff, 0xffffff], speed: [8, 22], life: 400, blend: 'ADD', depth: DARK_DEPTH + 3 });
          return ['thunder'];
        case 7: flock(9, x, y - 8, 'gull', { tint: 0x1c1a22, up: true, spread: 1.1, dist: [50, 90], life: 1700, flap: true, stagger: 200 }); return ['whoosh', 'birds'];
        case 8:
          ring(x, y - 2, 0xff2a2a, 46, 1100); later(160, () => ring(x, y - 2, 0xc0142a, 32, 900));
          spray(16, x, y - 6, { color: [0xff3a3a, 0x8a0d0d], speed: [14, 30], life: 800, blend: 'ADD', depth: DARK_DEPTH + 3 });
          return ['heartbeat', 'toll'];
      }
      return [];
    }
    /** A halott bolti halál-effektje. */
    function soulFx(k, x, y) {
      switch (k) {
        case 1: {
          const ic = window.FALU_ICONS && window.FALU_ICONS.texture(scene, 'ghost');
          const img = scene.add.image(x, y - 8, ic || 'puff').setDepth(DARK_DEPTH + 3).setScale(0.8).setAlpha(0.85);
          const aura = scene.add.image(x, y - 8, whiteGlow()).setTint(0xa8d8ff).setBlendMode('ADD').setDepth(DARK_DEPTH + 2).setScale(0.6).setAlpha(0.6);
          scene.tweens.add({ targets: aura, y: y - 70, alpha: 0, duration: 2600, ease: 'Sine.easeIn', onComplete: () => aura.destroy() });
          scene.tweens.add({ targets: img, y: y - 70, alpha: 0, scaleX: 0.4, duration: 2600, ease: 'Sine.easeIn', onComplete: () => img.destroy() });
          scene.tweens.add({ targets: img, x: x + 4, duration: 500, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
          return ['ghost'];
        }
        case 2: flock(18, x, y - 8, starTex(), { tint: [0xfff2a0, 0xffffff, 0xa8d8ff], blend: 'ADD', dist: [6, 26], rise: 14, life: 1800, stagger: 400, scale: 0.8 }); return ['chime'];
        case 3: flock(6, x, y - 6, 'gull', { tint: 0xffffff, up: true, spread: 1, dist: [50, 90], life: 1900, flap: true, stagger: 250 }); return ['whoosh'];
        case 4: flock(10, x, y - 6, 'butterfly', { tint: [0xf3d36b, 0xe88fb4, 0x9cc3e6, 0xa8f0a0], up: true, spread: 1.4, dist: [30, 60], life: 2400, flap: true, stagger: 300 }); return ['rustle'];
        case 5: {
          const st = scene.add.image(x + 6, y + 1, stoneTex()).setOrigin(0.5, 1).setDepth(y + 1).setScale(1, 0);
          scene.tweens.add({ targets: st, scaleY: 1, duration: 300, ease: 'Back.easeOut' });
          scene.tweens.add({ targets: st, alpha: 0, delay: 9000, duration: 1500, onComplete: () => st.destroy() });
          spray(6, x + 6, y, { key: 'puff', color: 0x7a6a58, speed: [3, 9], grow: 1.8, scale: 0.3, life: 700, alpha: 0.6 });
          return ['thud'];
        }
        case 6: flock(34, x, y - 10, petalTex(), { tint: [0xff4a6a, 0x4ad0ff, 0xffd040, 0x7aff7a, 0xc07aff], up: true, spread: 1.2, dist: [14, 34], rise: -26, life: 1700, spin: true, depth: DARK_DEPTH + 3, ease: 'Quad.easeOut', scale: 1.2 }); return ['fanfare'];
        case 7:
          flock(18, x, y - 8, shardTex(), { tint: [0xd8f4ff, 0x8ad0f0, 0xffffff], dist: [10, 32], rise: -6, life: 1400, spin: true, scale: 1.3, ease: 'Cubic.easeOut' });
          { const fl = scene.add.image(x, y - 8, whiteGlow()).setTint(0xa8e8ff).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(0.9);
            scene.tweens.add({ targets: fl, alpha: 0, scale: 1.4, duration: 500, onComplete: () => fl.destroy() }); }
          spray(8, x, y - 6, { key: 'puff', color: 0xd8f4ff, speed: [4, 10], grow: 2, scale: 0.4, life: 900, alpha: 0.5, depth: DARK_DEPTH + 2 });
          return ['snap'];
      }
      return [];
    }
    /** Kisállat-csillanás (arany változat) vagy szívecske (teljes hűség). */
    function petSpark(x, y, kind) {
      if (kind === 'heart') flock(1, x, y, heartTex(), { tint: 0xff7a9a, up: true, spread: 0.3, dist: [6, 10], life: 1200, depth: DARK_DEPTH - 2, scale: 0.8 });
      else flock(1, x, y, starTex(), { tint: 0xfff2a0, blend: 'ADD', dist: [0, 2], life: 600, depth: DARK_DEPTH - 2, scale: 0.6 });
    }

    const EFFECTS = {
      // Túlélőverseny: találat (vér, pengével több), kivédett csapás (szikra / forgács), kiesés, láda, gyógyulás
      svHit(m) {
        const blade = m.k === 'arrow' || (m.w && m.w !== 'fist');
        if (m.k !== 'zone') {
          blood(m.x, m.y - 8, { n: blade ? 10 + Math.round(m.dmg * 2) : 5, angle: m.ang, spread: 0.9, speed: [6, 16 + m.dmg * 2] });
          if (blade && m.dmg >= 3) splat(m.x + Math.cos(m.ang) * 6, m.y + Math.sin(m.ang) * 3, 3, 4);
        } else spray(6, m.x, m.y - 8, { color: [0xc0302a, 0x7a1a1a], speed: [3, 8], life: 500, alpha: 0.8 });
        return m.k === 'zone' ? ['hurt'] : blade ? ['cut'] : ['punch'];
      },
      svBlock(m) {
        const fx_ = m.x + Math.cos(m.ang + Math.PI) * 6, fy = m.y - 8 + Math.sin(m.ang + Math.PI) * 4;
        spray(8, fx_, fy, { color: [0xfff2b0, 0xffffff, 0xffc060], speed: [8, 20], life: 260, blend: 'ADD', depth: DARK_DEPTH + 3, angle: m.ang + Math.PI, spread: 1.2 });
        return ['clang'];
      },
      svBreak(m) {
        spray(14, m.x, m.y - 8, { color: [0x8a5a2a, 0xb8844c, 0x5e3a1c, 0xaab0ba], speed: [8, 24], gravity: 12, life: 700 });
        return ['splinter'];
      },
      svKO(m) {
        blood(m.x, m.y - 8, { n: 22, speed: [8, 24] });
        splat(m.x, m.y, 8, 7);
        spray(10, m.x, m.y - 6, { key: 'puff', color: [0xd8d0e0, 0xa8a0b8], speed: [4, 14], grow: 2.4, scale: 0.4, life: 900, alpha: 0.7 });
        return ['ko', 'thud'];
      },
      svChest(m) {
        spray(m.gold ? 20 : 8, m.x, m.y - 8, { color: m.gold ? [0xffe08a, 0xfff6c8, 0xf2c94c] : [0xffe9a0, 0xd8c08a], angle: -Math.PI / 2, spread: 1.3, speed: [8, 22], life: 600, blend: 'ADD', depth: DARK_DEPTH + 3 });
        return m.gold ? ['chestOpen', 'fanfare'] : ['chestOpen'];
      },
      svPick(m) { spray(5, m.x, m.y - 3, { color: [0xffffff, 0xffe9a0], angle: -Math.PI / 2, spread: 1.4, speed: [4, 10], life: 350, blend: 'ADD', depth: DARK_DEPTH + 3 }); return [/^(head|body|legs|feet|shield)/.test(m.k || '') ? 'equip' : 'pickup']; },
      svHeal(m) { spray(10, m.x, m.y - 10, { color: [0x9fe59a, 0xd8ffd0], angle: -Math.PI / 2, spread: 0.9, speed: [6, 14], life: 700, blend: 'ADD', depth: DARK_DEPTH + 3 }); return ['heal']; },
      svUse(m) { return [m.k === 'potion' ? 'drink' : 'eat']; },
      svDraw() { return ['bowDraw']; },
      svLoose() { return ['twang']; },
      svSwing(m) { return [m.w === 'fist' ? 'swingLight' : m.w === 'knife' ? 'swingLight' : /^sword[IG]/.test(m.w) ? 'swingHeavy' : 'swing']; },
      svLand(m) {
        spray(4, m.x, m.y - 2, { color: m.wall ? [0xb8a888, 0x8a7a68] : [0x9a8a68, 0x6e8a4a], speed: [3, 8], life: 300 });
        return ['thunk'];
      },
      svDrop() { return ['thock']; },
      // Sumo: lökés (fehér ív, por), találat, nekirontás (porcsík), kiesés
      suShove(m) {
        const g = scene.add.graphics().setDepth(DARK_DEPTH - 1), r = 14 + (m.c || 0) * 6;
        g.lineStyle(2 + (m.c || 0) * 2, 0xffffff, 0.7); g.beginPath(); g.arc(m.x, m.y - 7, r, m.ang - 0.9, m.ang + 0.9); g.strokePath();
        scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
        spray(4 + Math.round((m.c || 0) * 6), m.x + Math.cos(m.ang) * 10, m.y - 2, { key: 'puff', color: [0xe0cf9a, 0xc8b070], angle: m.ang, spread: 0.8, speed: [6, 14], grow: 1.6, scale: 0.25, life: 380, alpha: 0.6 });
        return [(m.c || 0) > 0.6 ? 'swingHeavy' : 'swing'];
      },
      suHit(m) {
        spray(8, m.x, m.y - 8, { color: [0xffffff, 0xfff2b0], angle: m.ang, spread: 1, speed: [8, 18], life: 280, blend: 'ADD', depth: DARK_DEPTH + 3 });
        spray(5, m.x, m.y - 1, { key: 'puff', color: [0xe0cf9a], angle: m.ang + Math.PI, spread: 0.7, speed: [4, 10], grow: 1.8, scale: 0.3, life: 500, alpha: 0.55 });
        return ['punch', 'thud'];
      },
      suDash(m) {
        for (let i = 0; i < 6; i++) spray(1, m.x + Math.cos(m.ang) * i * 7, m.y - 1 + Math.sin(m.ang) * i * 7, { key: 'puff', color: 0xe0cf9a, speed: [1, 4], grow: 1.8, scale: 0.28, life: 450, alpha: 0.55 });
        return ['whoosh'];
      },
      suOut(m) {
        spray(16, m.x, m.y - 4, { key: 'puff', color: [0xe0cf9a, 0xc8b070, 0xffffff], speed: [8, 24], grow: 2.4, scale: 0.4, life: 800, alpha: 0.7 });
        return ['crash', 'thud'];
      },
      // Spleef: csákányütés (forgács), a deszka letörik (szilánk + csobbanás), kő repül, valaki a vízbe esik
      spHack(m) { spray(5, m.x, m.y - 2, { color: [0xc9a36a, 0x8a5f35], speed: [4, 12], gravity: 8, life: 450 }); return ['chop']; },
      spBreak(m) {
        spray(10, m.x, m.y, { color: [0x8a5f35, 0xa8774a, 0x6b4a2b], speed: [6, 18], gravity: 10, life: 650 });
        spray(10, m.x, m.y - 2, { color: [0xd8f0ff, 0x8ac4e8, 0xffffff], angle: -Math.PI / 2, spread: 1.3, speed: [8, 22], gravity: 14, life: 600, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['splinter', 'splash'];
      },
      spStone(m) {
        const img = scene.add.image(m.x, m.y - 8, 'dot').setTint(0x8a8a90).setScale(2.4).setDepth(DARK_DEPTH - 1);
        const sh = scene.add.ellipse(m.x, m.y, 6, 3, 0x000000, 0.3).setDepth(0.5);
        const o = { k: 0 };
        scene.tweens.add({ targets: o, k: 1, duration: m.ms, ease: 'Linear',
          onUpdate: () => { const x = m.x + (m.tx - m.x) * o.k, y = m.y + (m.ty - m.y) * o.k; img.setPosition(x, y - 8 - Math.sin(o.k * Math.PI) * 26); sh.setPosition(x, y); },
          onComplete: () => { img.destroy(); sh.destroy(); spray(6, m.tx, m.ty, { color: [0xc9a36a, 0x8a8a90], speed: [4, 12], gravity: 8, life: 400 }); SND.play('thunk', { dx: m.tx - c0.x, dy: m.ty - c0.y, range: 14 * T }); } });
        const c0 = { x: scene.cameras.main.midPoint.x, y: scene.cameras.main.midPoint.y };
        return ['whoosh'];
      },
      spFall(m) {
        spray(18, m.x, m.y - 4, { color: [0xd8f0ff, 0x8ac4e8, 0xffffff, 0x2f7ab0], angle: -Math.PI / 2, spread: 1.5, speed: [10, 30], gravity: 18, life: 800, blend: 'ADD', depth: DARK_DEPTH + 3 });
        return ['splash', 'gasp'];
      },
      // csillogás (legendás holmi, aranypáncél, ital hatása), szédülés (buzogány)
      svGlint(m) { spray(1, m.x, m.y, { color: m.c || 0xffd84a, angle: -Math.PI / 2, spread: 1.2, speed: [2, 6], life: 600, blend: 'ADD', depth: DARK_DEPTH + 3, scale: 0.8 }); return []; },
      svStun(m) {
        for (let i = 0; i < 3; i++) {
          const st = scene.add.image(m.x, m.y - 20, 'dot').setTint(0xfff08a).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(1.2);
          const o = { a: i * 2.1 };
          scene.tweens.add({ targets: o, a: o.a + Math.PI * 4, duration: m.ms || 450, onUpdate: () => st.setPosition(m.x + Math.cos(o.a) * 6, m.y - 20 + Math.sin(o.a) * 2), onComplete: () => st.destroy() });
        }
        return ['thud'];
      },
      svFeast() { return ['bell']; },
      // Bombás fogócska: robbanás, átadás, a kanóc meggyullad
      boom(m) {
        spray(26, m.x, m.y - 8, { color: [0xffe08a, 0xff9a30, 0xe0402e, 0xffffff], speed: [14, 40], life: 650, blend: 'ADD', depth: DARK_DEPTH + 3, scale: 1.4 });
        spray(14, m.x, m.y - 6, { key: 'puff', color: [0x4a4652, 0x6e6a72, 0x2a2830], speed: [8, 22], grow: 3, scale: 0.6, life: 1300, alpha: 0.85 });
        if (Math.hypot(m.x - (scene.cameras.main.midPoint.x), m.y - scene.cameras.main.midPoint.y) < 12 * T) scene.cameras.main.shake(280, 0.012);
        return ['crash', 'thud'];
      },
      bombPass(m) {
        spray(10, m.x, m.y - 14, { color: [0xffe08a, 0xffffff], speed: [6, 16], life: 450, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['whoosh'];
      },
      bombLight(m) {
        spray(8, m.x + 3, m.y - 40, { color: [0xffd070, 0xff9a40], speed: [4, 10], life: 500, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['fizzle'];
      },
      // Por a lábak alatt (a kliens maga indítja lépésenként) és szikra az utcai lámpákból
      dust(m) {
        spray(2, m.x, m.y - 1, { key: 'puff', color: m.c || 0xb09a78, speed: [2, 6], grow: 1.6, scale: 0.22, life: 420, alpha: 0.45 });
        return [];
      },
      ember(m) {
        spray(1, m.x, m.y, { color: [0xffd070, 0xff9a40], angle: -Math.PI / 2, spread: 0.7, speed: [4, 9], life: 1100, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return [];
      },
      // Bújócska: megbökés (por), megtalálás (szikrák), álcázás (füstpamacs), kukucs (zörgés a közelben)
      poke(m) {
        spray(6, m.x, m.y - 6, { key: 'puff', color: [0x9a8a78, 0xb8a888], speed: [4, 10], grow: 1.6, scale: 0.3, life: 500, alpha: 0.6 });
        return ['thud'];
      },
      // Bújócska: a bújó kiált — aki rálát, a feliratot is látja, a többiek csak hallják (merről).
      taunt(m) {
        if (m.seen && scene) {
          const tx = scene.add.text(m.x, m.y - 22, 'Kukucs!', { fontFamily: 'Alegreya Sans, sans-serif', fontSize: '9px', fontStyle: 'bold', color: '#ffe08a', stroke: '#0a0912', strokeThickness: 3 })
            .setOrigin(0.5, 1).setResolution(4).setDepth(DARK_DEPTH + 5);
          scene.tweens.add({ targets: tx, y: m.y - 36, alpha: { from: 1, to: 0 }, duration: 1600, ease: 'Sine.easeOut', onComplete: () => tx.destroy() });
        }
        return ['cuckoo'];
      },
      caught(m) {
        spray(16, m.x, m.y - 8, { color: [0xffe08a, 0xffffff, 0xf2c94c], speed: [8, 22], life: 800, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['chime'];
      },
      disguise(m) {
        spray(10, m.x, m.y - 6, { key: 'puff', color: [0xc9c2d8, 0x9a94aa], speed: [4, 12], grow: 2, scale: 0.45, life: 700, alpha: 0.8 });
        return ['smoke'];
      },
      rustle(m) {
        spray(6, m.x, m.y - 8, { color: [0x5aa85e, 0x8a5a2e, 0xd9b44a], speed: [4, 12], gravity: 6, life: 650 });
        return ['rustle'];
      },
      attack(m, mine, c) {
        if (m.kfx && !mine) later(m.v != null ? 160 : 0, () => { for (const s of killFx(m.kfx, m.x, m.y)) SND.play(s, { dx: m.x - c.listener.x, dy: m.y - c.listener.y, muffled: m.area !== c.listener.area }); });
        if (m.v != null) { killAnim(m, mine, c); return []; }
        claws(m.x, m.y);
        spray(16, m.x, m.y - 8, { color: [0x8a0d0d, 0xb01a1a, 0x5e0808], speed: [6, 18], gravity: 8, life: 700 });
        if (mine) {
          scene.cameras.main.shake(350, 0.012);
          scene.cameras.main.flash(300, 150, 0, 0);
        }
        return ['slash', 'scream'];
      },
      transform(m) {
        spray(12, m.x, m.y - 8, { key: 'puff', color: [0x6e6a72, 0x8f8a94, 0x4d4a52], speed: [4, 14], grow: 2.2, scale: 0.5, life: 1100, alpha: 0.85 });
        return ['growl'];
      },
      revert(m) {
        spray(6, m.x, m.y - 8, { key: 'puff', color: 0x8f8a94, speed: [3, 9], grow: 1.8, scale: 0.4, life: 800, alpha: 0.7 });
        return ['smoke'];
      },
      break(m) {
        spray(18, m.x, m.y, { color: [0x7a4f2a, 0x5f3c1f, 0x8d5f35], speed: [10, 26], gravity: 10, life: 800, scale: 1.2 });
        spray(6, m.x, m.y, { key: 'puff', color: 0x9a8a78, speed: [4, 10], grow: 2, scale: 0.4, life: 900, alpha: 0.6 });
        return ['crash'];
      },
      heal(m) {
        spray(16, m.x, m.y - 6, { color: [0x9fe59a, 0x6fd36b, 0xe8ffe0], angle: -Math.PI / 2, spread: 1.2, speed: [8, 20], life: 1100, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['heal'];
      },
      poison(m) {
        spray(10, m.x, m.y - 6, { color: [0xb07cf0, 0x8a55c4], angle: -Math.PI / 2, spread: 0.8, speed: [6, 14], life: 900, depth: DARK_DEPTH + 2 });
        return ['poison'];
      },
      trap(m) {
        spray(12, m.x, m.y, { color: [0xfff1a0, 0xf2c76a], speed: [6, 16], life: 400, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['snap'];
      },
      repel(m) {
        spray(12, m.x, m.y - 8, { color: 0xffffff, speed: [8, 16], life: 400, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['slash'];
      },
      hammer(m) {
        spray(4, m.x, m.y - 4, { key: 'puff', color: 0xc9b48a, speed: [2, 6], grow: 1.5, scale: 0.3, life: 600, alpha: 0.6 });
        return ['hammer'];
      },
      lampOut(m) {
        spray(6, m.x, m.y - 4, { key: 'puff', color: 0x9a9a95, angle: -Math.PI / 2, spread: 0.5, speed: [6, 14], grow: 2, scale: 0.3, life: 1400, alpha: 0.7, depth: DARK_DEPTH + 2 });
        return ['fizzle'];
      },
      hang() { return ['rope', 'toll']; },
      stomach() { return ['stomach']; },
      water(m) {
        spray(6, m.x, m.y - 6, { color: [0x9cc3e6, 0x5288bb], speed: [4, 10], gravity: 6, life: 600 });
        return ['water'];
      },
      rustle(m) {
        spray(6, m.x, m.y - 8, { color: [0x3a7a3a, 0x4f9447, 0xc8423f], speed: [4, 12], gravity: 6, life: 600 });
        return ['rustle'];
      },
      // Vadászat: lövés — torkolattűz, füst, repülő golyó, becsapódás, kiugró hüvely
      shot(m, mine, c) { gunShot(m, c); return []; },
      gunDraw() { return ['reload']; },
      gunStow() { return ['tick']; },
      dryFire() { return ['tick']; },
      // Titkos átjáró: por száll, nyikorog a kő
      secret(m) {
        spray(10, m.x, m.y, { key: 'puff', color: [0x8a8296, 0x6e6679], speed: [4, 12], grow: 2, scale: 0.4, life: 1000, alpha: 0.7 });
        return ['creak', 'thud'];
      },
      // Nyílvessző: röppen a célig, becsapódáskor por vagy vér.
      arrow(m, mine, c) {
        const g = scene.add.graphics().setDepth(DARK_DEPTH + 2);
        const o = { k: 0 }, len = Math.hypot(m.tx - m.x, m.ty - m.y), ux = (m.tx - m.x) / (len || 1), uy = (m.ty - m.y) / (len || 1);
        scene.tweens.add({ targets: o, k: 1, duration: Math.max(80, len * 2.2), ease: 'Linear',
          onUpdate: () => { const hx = m.x + (m.tx - m.x) * o.k, hy = m.y + (m.ty - m.y) * o.k; g.clear(); g.lineStyle(1, 0x8a5a2a, 1).lineBetween(hx - ux * 7, hy - uy * 7, hx, hy); g.fillStyle(0xd8d8e0, 1).fillRect(hx - 0.5, hy - 0.5, 1.5, 1.5); },
          onComplete: () => {
            g.destroy();
            if (m.hitKind === 'body') blood(m.tx, m.ty, { n: 8, angle: Math.atan2(uy, ux), spread: 0.8, speed: [4, 12] });
            else {
              spray(4, m.tx, m.ty, { key: 'puff', color: 0x9a8a78, speed: [2, 6], grow: 1.5, scale: 0.3, life: 500, alpha: 0.6 });
              const stuck = scene.add.graphics().setDepth(m.ty + 7);
              stuck.lineStyle(1, 0x8a5a2a, 1).lineBetween(m.tx - ux * 6, m.ty - uy * 6, m.tx, m.ty);
              scene.tweens.add({ targets: stuck, alpha: 0, delay: 6000, duration: 1000, onComplete: () => stuck.destroy() });
            }
            SND.play('thud', { dx: m.tx - c.listener.x, dy: m.ty - c.listener.y, vol: 0.6 });
          } });
        return ['whoosh'];
      },
      // Csendes éj: hógolyó — fehér gömb ív nélkül, becsapódáskor hópor.
      snowball(m, mine, c) {
        const ball = scene.add.circle(m.x, m.y, 2, 0xffffff).setDepth(DARK_DEPTH + 2);
        const len = Math.hypot(m.tx - m.x, m.ty - m.y);
        scene.tweens.add({ targets: ball, x: m.tx, y: m.ty, duration: Math.max(80, len * 2.6), ease: 'Linear',
          onComplete: () => {
            ball.destroy();
            spray(10, m.tx, m.ty, { color: [0xffffff, 0xdfeaf6], speed: [6, 16], gravity: 10, life: 600 });
            SND.play('thud', { dx: m.tx - c.listener.x, dy: m.ty - c.listener.y, vol: 0.5 });
          } });
        return ['whoosh'];
      },
      // Kibontott ajándék: színes papírfecnik és szikra.
      gift(m) {
        spray(14, m.x, m.y - 4, { color: [0xd0303a, 0x2f7a4a, 0xe8c860, 0xffffff], speed: [8, 20], gravity: 10, life: 800 });
        spray(6, m.x, m.y - 6, { color: [0xfff2a0, 0xffffff], speed: [6, 14], life: 500, blend: 'ADD', depth: DARK_DEPTH + 3 });
        return ['chestOpen'];
      },
      // A Télapó csapdája: az ajándék az arcodba robban.
      giftBoom(m) {
        ring(m.x, m.y - 6, 0xffb040, 28, 500, DARK_DEPTH + 3);
        spray(18, m.x, m.y - 6, { key: 'puff', color: [0x6a6a70, 0x3a3a40], speed: [8, 22], grow: 2, scale: 0.4, life: 900, alpha: 0.8 });
        spray(14, m.x, m.y - 6, { color: [0xffd25a, 0xff8a2a, 0xd0303a], speed: [12, 30], life: 600, blend: 'ADD', depth: DARK_DEPTH + 3 });
        scene.cameras.main.shake(200, 0.006);
        return ['crash', 'crack'];
      },
      // Késszúrás a farkasba: fehér villanás, vér, a farkas felüvölt.
      stab(m) {
        const g = scene.add.graphics().setDepth(DARK_DEPTH + 2);
        g.lineStyle(2, 0xffffff, 1).lineBetween(m.x - 6, m.y - 14, m.x + 6, m.y - 4);
        scene.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
        blood(m.x, m.y - 8, { n: 14 });
        splat(m.x, m.y - 2, 5, 4);
        return ['slash', 'growl'];
      },
      // Szerencsetalizmán: aranyzöld pajzs villan (ha megvéd), vagy szilánkokra törik.
      talisman(m) {
        if (m.ok) {
          ring(m.x, m.y - 8, 0x9af07a, 26, 600, DARK_DEPTH + 3);
          ring(m.x, m.y - 8, 0xfff2a0, 18, 500, DARK_DEPTH + 3);
          spray(16, m.x, m.y - 8, { color: [0x9af07a, 0xfff2a0, 0xffffff], speed: [10, 24], life: 700, blend: 'ADD', depth: DARK_DEPTH + 3 });
          return ['chime', 'slash'];
        }
        spray(10, m.x, m.y - 8, { color: [0x6aa04a, 0x3a6a2a], speed: [6, 14], gravity: 8, life: 600 });
        return ['snap'];
      },
      // Emote: a karakter mozdulatát a game.js játssza le (e.emote), itt csak az ikonok és a hang.
      emote(m, mine, c) {
        const E = window.FALU_EMOTE, e = c.ents && c.ents.get(m.id);
        if (!E || !E.LIST[m.k]) return [];
        if (e) e.emote = { k: m.k, t0: performance.now() };
        E.burst(scene, m.x, m.y, m.k);
        return E.LIST[m.k][3] ? [E.LIST[m.k][3]] : [];
      },
      // A halott bolti halál-effektje (késleltetve, hogy előbb összeessen).
      soul(m, mine, c) {
        later(m.delay || 0, () => { for (const s of soulFx(m.dfx, m.x, m.y)) SND.play(s, { dx: m.x - c.listener.x, dy: m.y - c.listener.y, muffled: m.area !== c.listener.area }); });
        return [];
      },
      coin(m) {
        spray(8, m.x, m.y - 4, { color: [0xffe9a0, 0xf2c94c], angle: -Math.PI / 2, spread: 1.6, speed: [8, 18], life: 450, blend: 'ADD', depth: DARK_DEPTH + 3 });
        return ['coin'];
      },
      chop(m) {
        spray(8, m.x, m.y - 10, { color: [0xc9a36a, 0x8a5f35], speed: [6, 16], gravity: 10, life: 600 });
        return ['chop'];
      },
      fire(m) {
        spray(10, m.x, m.y - 20, { color: [0xf7d36b, 0xf2a03a], angle: -Math.PI / 2, spread: 0.6, speed: [6, 14], life: 700, blend: 'ADD', depth: DARK_DEPTH + 2 });
        return ['fire'];
      },
      eat() { return ['eat']; },
      drink() { return ['drink']; },
      click() { return ['tick']; },
      splash(m) {
        spray(10, m.x, m.y - 4, { color: [0x9cc3e6, 0xffffff], angle: -Math.PI / 2, spread: 1, speed: [6, 14], gravity: 8, life: 600 });
        return ['splash'];
      }
    };

    /* ------------------------------------------------------- puska */

    // Kis textúrák a lövéshez (egyszer jönnek létre a jelenettel).
    const canvasTex = (key, w, h, draw) => {
      if (scene.textures.exists(key)) return;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      draw(cv.getContext('2d')); scene.textures.addCanvas(key, cv);
    };
    canvasTex('muzzle', 14, 9, g => {
      g.fillStyle = 'rgba(255,170,60,0.9)';
      g.beginPath(); g.moveTo(0, 4.5); g.lineTo(5, 0); g.lineTo(14, 4.5); g.lineTo(5, 9); g.closePath(); g.fill();
      g.fillStyle = '#fff6c8'; g.beginPath(); g.moveTo(0, 4.5); g.lineTo(4, 2); g.lineTo(9, 4.5); g.lineTo(4, 7); g.closePath(); g.fill();
    });
    canvasTex('tracer', 10, 2, g => {
      const gr = g.createLinearGradient(0, 0, 10, 0);
      gr.addColorStop(0, 'rgba(255,220,140,0)'); gr.addColorStop(0.7, 'rgba(255,230,160,0.8)'); gr.addColorStop(1, '#ffffff');
      g.fillStyle = gr; g.fillRect(0, 0, 10, 2);
    });
    canvasTex('shell', 3, 2, g => { g.fillStyle = '#d9a62e'; g.fillRect(0, 0, 3, 2); g.fillStyle = '#ffe08a'; g.fillRect(0, 0, 3, 1); });
    canvasTex('bhole', 3, 3, g => { g.fillStyle = 'rgba(20,14,10,0.85)'; g.fillRect(1, 0, 1, 3); g.fillRect(0, 1, 3, 1); g.fillStyle = '#0a0705'; g.fillRect(1, 1, 1, 1); });

    // Rövid fényvillanások (a torkolattűz éjjel megvilágítja a környéket) — a game.js a sötétbe vágja.
    const flashes = [];
    let lastLocal = -1e9;
    const sndAt = (name, x, y, c, o) => SND.play(name, Object.assign({ dx: x - c.listener.x, dy: y - c.listener.y, muffled: c.area !== c.listener.area }, o || {}));
    // A torkolat helye: a kézben tartott puska vége (a game.js ugyanígy rajzolja).
    const muzzleOf = (x, chestY, ang) => [x + Math.cos(ang) * 17, chestY + Math.sin(ang) * 13 + 1];

    /** Ami a lövő kezénél történik: villanás, füst, hüvely, hang, hátrarúgás. */
    function muzzle(x, chestY, ang, c, self) {
      const [mx, my] = muzzleOf(x, chestY, ang);
      const fl = scene.add.image(mx, my, 'muzzle').setOrigin(0, 0.5).setRotation(ang).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(1.3);
      scene.tweens.add({ targets: fl, alpha: 0, scaleX: 0.5, scaleY: 0.5, duration: 90, onComplete: () => fl.destroy() });
      const glow = scene.add.image(mx, my, 'glow').setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(1.4).setTint(0xffc060);
      scene.tweens.add({ targets: glow, alpha: 0, duration: 140, onComplete: () => glow.destroy() });
      flashes.push({ x: mx, y: my, until: performance.now() + 110 });
      spray(7, mx, my, { color: [0xfff1a0, 0xf2a03a, 0xffffff], angle: ang, spread: 0.45, speed: [8, 22], life: 160, blend: 'ADD', depth: DARK_DEPTH + 3 });
      // Lőporfüst: előre lökődik, aztán lassan felszáll és szétterül
      spray(5, mx, my, { key: 'puff', color: [0xd2cec6, 0xa8a49c], angle: ang, spread: 0.4, speed: [5, 14], grow: 2.6, scale: 0.35, life: 1500, alpha: 0.6 });
      spray(4, mx, my - 2, { key: 'puff', color: 0xbab6ae, angle: -Math.PI / 2, spread: 0.6, speed: [4, 10], grow: 3.2, scale: 0.3, life: 2200, alpha: 0.4 });
      // Hüvely: a závárból oldalra-felfelé ugrik ki, pattan, aztán ott marad egy darabig
      const side = Math.cos(ang) >= 0 ? -1 : 1;
      const ex = x + Math.cos(ang) * 7, ey = chestY + Math.sin(ang) * 5;
      const sh = scene.add.image(ex, ey, 'shell').setDepth(chestY + 8);
      const gx = ex + (-Math.sin(ang) * side * 9) + rnd(-3, 3) - Math.cos(ang) * 4, gy = chestY + 8 + rnd(-2, 3);
      scene.tweens.add({ targets: sh, x: gx, angle: rnd(400, 900), duration: 420, ease: 'Linear' });
      scene.tweens.add({ targets: sh, y: ey - 7, duration: 160, ease: 'Quad.easeOut', onComplete: () =>
        scene.tweens.add({ targets: sh, y: gy, duration: 260, ease: 'Bounce.easeOut', onComplete: () =>
          scene.tweens.add({ targets: sh, alpha: 0, delay: 5000, duration: 800, onComplete: () => sh.destroy() }) }) });
      sndAt('gunshot3d', x, chestY, c, { range: 900 });
      setTimeout(() => sndAt('shell', gx, gy, c, { range: 200, vol: 0.7 }), 420);
      if (self) scene.cameras.main.shake(110, 0.005);
    }

    /** Ahová a golyó csapódik: fal, ember, föld vagy víz. */
    function impact(kind, x, y, ang, c) {
      const back = ang + Math.PI;
      if (kind === 'body') {
        spray(16, x, y, { color: [0x8a0d0d, 0xb01a1a, 0x5e0808], angle: ang, spread: 0.7, speed: [8, 26], gravity: 10, life: 700 });
        spray(6, x, y, { color: [0x8a0d0d, 0x6a0a0a], angle: back, spread: 0.9, speed: [4, 10], gravity: 8, life: 500 });
        sndAt('thud', x, y, c, { range: 400 });
        return;
      }
      const ground = F.tileAt(Math.floor(x / T), Math.floor((y + 7) / T));
      if (kind === 'air') {
        if (ground === '~') {
          spray(12, x, y + 7, { color: [0x9cc3e6, 0xffffff, 0x5288bb], angle: -Math.PI / 2, spread: 0.8, speed: [8, 18], gravity: 12, life: 600 });
          sndAt('splash', x, y, c, { range: 400 });
          return;
        }
        // A golyó a földbe fúródik: por, rögök, kis gödör
        spray(4, x, y + 7, { key: 'puff', color: [0xb8a888, 0x9a8a6a], angle: -Math.PI / 2, spread: 1.1, speed: [2, 8], grow: 2, scale: 0.35, life: 900, alpha: 0.6 });
        spray(7, x, y + 7, { color: [0x6b5038, 0x8a6a48, 0x4f3a28], angle: -Math.PI / 2, spread: 0.9, speed: [6, 16], gravity: 14, life: 520 });
        const mark = scene.add.image(x, y + 7, 'bhole').setDepth(0.3).setTint(0x8a7058);
        scene.tweens.add({ targets: mark, alpha: 0, delay: 9000, duration: 1500, onComplete: () => mark.destroy() });
        return;
      }
      // Fal: szikra, forgács, porfelhő, golyónyom a falon
      spray(8, x, y, { color: [0xfff1a0, 0xffc860, 0xffffff], angle: back, spread: 1.2, speed: [8, 24], life: 240, blend: 'ADD', depth: DARK_DEPTH + 3 });
      spray(7, x, y, { color: [0x8a7a68, 0x5e5248, 0xb0a090, 0x7a4f2a], angle: back, spread: 1, speed: [6, 16], gravity: 12, life: 620 });
      spray(3, x, y, { key: 'puff', color: 0xb8ab98, angle: back, spread: 0.8, speed: [2, 6], grow: 2.2, scale: 0.35, life: 1000, alpha: 0.55 });
      const hole = scene.add.image(x, y, 'bhole').setDepth(Math.floor(y / T) * T + T + 0.5);
      scene.tweens.add({ targets: hole, alpha: 0, delay: 14000, duration: 1500, onComplete: () => hole.destroy() });
      sndAt(Math.random() < 0.45 ? 'ricochet' : 'thud', x, y, c, { range: 450, vol: 0.7 });
    }

    /** Egy lövés a szervertől (vagy a saját, előre lejátszott lövésünk visszaigazolása). */
    function gunShot(m, c) {
      const ang = m.ang != null ? m.ang : Math.atan2(m.ty - m.y, m.tx - m.x);
      const self = m.by === c.myId;
      const shooter = c.ents && c.ents.get(m.by);
      if (shooter) { shooter.recoil = 1; shooter.ang = ang; shooter.angS = ang; }
      // A saját lövésünk villanása már lement a kattintáskor — csak a golyó repül.
      if (!(self && performance.now() - lastLocal < 700)) muzzle(m.x, m.y, ang, c, self);
      let [sx, sy] = muzzleOf(m.x, m.y, ang);
      const total = Math.hypot(m.tx - m.x, m.ty - m.y);
      if (total < 17) { sx = m.x; sy = m.y; }
      const d = Math.hypot(m.tx - sx, m.ty - sy);
      const dur = Math.max(30, d / 1100 * 1000);
      const b = scene.add.image(sx, sy, 'tracer').setOrigin(1, 0.5).setRotation(ang).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(1.4, 1);
      const trail = scene.add.graphics().setDepth(DARK_DEPTH + 2).setBlendMode('ADD');
      scene.tweens.add({
        targets: b, x: m.tx, y: m.ty, duration: dur, ease: 'Linear',
        onUpdate: () => { trail.clear(); trail.lineStyle(1, 0xffe6a0, 0.35).lineBetween(sx, sy, b.x, b.y); },
        onComplete: () => {
          b.destroy();
          scene.tweens.add({ targets: trail, alpha: 0, duration: 220, onComplete: () => trail.destroy() });
          impact(m.hitKind, m.tx, m.ty, ang, c);
        }
      });
      // Ha a golyó közel süvít el melletted
      if (!self && m.hit !== c.myId) {
        const L = c.listener, vx = m.tx - sx, vy = m.ty - sy, len = Math.max(1, Math.hypot(vx, vy));
        const k = Math.max(0, Math.min(1, ((L.x - sx) * vx + (L.y - 7 - sy) * vy) / (len * len)));
        const near = Math.hypot(sx + vx * k - L.x, sy + vy * k - (L.y - 7));
        if (near < 26 && L.area === m.area) setTimeout(() => SND.play('whizz', { vol: 0.8 }), dur * k);
      }
    }

    /** A saját lövésünk azonnal (nem várjuk meg a szervert): villanás, hang, hüvely. */
    function localShot(x, chestY, ang, c) {
      lastLocal = performance.now();
      muzzle(x, chestY, ang, c, true);
    }

    /* ------------------------------------------------- állatok a kifutóban */

    // Oldalnézeti pixel-állatok, két járásfázissal (jobbra néznek; balra tükrözzük).
    const ANIMALS = {
      cow: { w: 14, h: 10, sp: 6, draw(px, f) {
        px(1, 2, 11, 6, '#f2efe6'); px(3, 3, 3, 2, '#2b2a2e'); px(8, 5, 2, 2, '#2b2a2e'); px(6, 2, 2, 1, '#2b2a2e');
        px(11, 1, 3, 5, '#f2efe6'); px(12, 4, 2, 2, '#e8a0a0'); px(11, 0, 1, 1, '#d8d0b0'); px(13, 0, 1, 1, '#d8d0b0'); px(12, 2, 1, 1, '#1c1b20');
        px(0, 3, 1, 3, '#2b2a2e'); px(4, 7, 3, 1, '#e8a0a0');
        for (const x of f ? [2, 5, 8, 11] : [3, 4, 9, 10]) px(x, 8, 1, 2, '#d8d0c0');
      } },
      sheep: { w: 12, h: 9, sp: 5, draw(px, f) {
        px(1, 1, 9, 6, '#eeeae0'); px(2, 0, 6, 1, '#eeeae0'); px(2, 2, 2, 1, '#ffffff'); px(6, 1, 2, 1, '#ffffff'); px(4, 4, 2, 1, '#d8d2c4');
        px(9, 1, 3, 4, '#2b2a2e'); px(10, 2, 1, 1, '#ffffff'); px(8, 1, 1, 1, '#2b2a2e');
        for (const x of f ? [2, 4, 7, 9] : [3, 3, 8, 8]) px(x, 7, 1, 2, '#2b2a2e');
      } },
      pig: { w: 11, h: 7, sp: 5, draw(px, f) {
        px(1, 1, 8, 4, '#e8a0a8'); px(2, 0, 6, 1, '#f0b4bc'); px(8, 1, 2, 4, '#e8a0a8'); px(10, 2, 1, 2, '#d07a88'); px(9, 2, 1, 1, '#1c1b20');
        px(8, 0, 1, 1, '#d07a88'); px(0, 1, 1, 1, '#d07a88'); px(0, 0, 1, 1, '#d07a88');
        for (const x of f ? [2, 7] : [3, 6]) px(x, 5, 1, 2, '#d07a88');
      } },
      chicken: { w: 6, h: 6, sp: 13, hop: true, draw(px, f) {
        px(0, 2, 4, 3, '#f6f2ea'); px(0, 1, 1, 2, '#e8e2d4'); px(3, 0, 2, 3, '#f6f2ea'); px(4, 0, 1, 1, '#c0443a'); px(5, 1, 1, 1, '#e8b84a'); px(4, 1, 1, 1, '#1c1b20');
        px(1, 5, 1, 1, '#e8b84a'); px(f ? 3 : 2, 5, 1, 1, '#e8b84a');
      } },
      horse: { w: 15, h: 11, sp: 8, draw(px, f) {
        px(2, 3, 10, 5, '#8a5a2b'); px(3, 3, 8, 1, '#a06a38'); px(11, 1, 2, 5, '#8a5a2b'); px(12, 0, 3, 3, '#8a5a2b'); px(14, 2, 1, 1, '#5a3a1e');
        px(11, 0, 1, 4, '#3a2414'); px(13, 1, 1, 1, '#1c1b20'); px(0, 3, 2, 1, '#3a2414'); px(0, 4, 1, 4, '#3a2414');
        for (const x of f ? [2, 5, 9, 12] : [3, 4, 10, 11]) px(x, 8, 1, 3, '#6b4423');
        px(2, 10, 1, 1, '#2b2a2e'); px(11, 10, 1, 1, '#2b2a2e');
      } }
    };
    for (const [k, a] of Object.entries(ANIMALS)) {
      for (const f of [0, 1]) canvasTex('an_' + k + f, a.w, a.h, g => a.draw((x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, f));
    }
    const animals = [];
    for (const farm of F.FARMS || []) {
      const pen = farm.pen, area = (pen.x1 - pen.x0 + 1) * (pen.y1 - pen.y0 + 1);
      const kinds = area >= 10 ? ['horse', 'cow', 'sheep', 'sheep', 'pig', 'chicken', 'chicken', 'chicken'] : ['cow', 'sheep', 'pig', 'chicken', 'chicken'];
      const box = { x0: pen.x0 * T + 4, y0: pen.y0 * T + 8, x1: (pen.x1 + 1) * T - 4, y1: (pen.y1 + 1) * T - 1 };
      for (const kind of kinds) {
        const a = ANIMALS[kind];
        const x = rnd(box.x0 + a.w / 2, box.x1 - a.w / 2), y = rnd(box.y0, box.y1);
        const img = scene.add.image(x, y, 'an_' + kind + '0').setOrigin(0.5, 1).setDepth(y).setVisible(false);
        animals.push({ kind, a, img, x, y, tx: x, ty: y, wait: rnd(0, 3), box, left: Math.random() < 0.5 });
      }
    }
    let lastAnimal = 0;
    function updateAnimals(time, outside) {
      const dt = Math.min(0.1, (time - (lastAnimal || time)) / 1000);
      lastAnimal = time;
      for (const an of animals) {
        an.img.setVisible(outside);
        if (!outside) continue;
        const { a, box } = an;
        let moving = false;
        if (an.wait > 0) an.wait -= dt;
        else {
          const dx = an.tx - an.x, dy = an.ty - an.y, d = Math.hypot(dx, dy);
          if (d < 0.8) {
            an.wait = a.hop ? rnd(0.3, 1.6) : rnd(1.5, 5);
            an.tx = rnd(box.x0 + a.w / 2, box.x1 - a.w / 2); an.ty = rnd(box.y0, box.y1);
          } else {
            const st = Math.min(d, a.sp * dt);
            an.x += dx / d * st; an.y += dy / d * st;
            if (Math.abs(dx) > 0.3) an.left = dx < 0;
            moving = true;
          }
        }
        const frame = moving && Math.floor(time / (a.hop ? 120 : 260)) % 2 ? 1 : 0;
        // A tyúk áll helyében csipeget; a többi néha lehajtja a fejét (egy picit lejjebb billen).
        const peck = !moving && a.hop && Math.sin(time / 90 + an.x) > 0.6 ? 1 : 0;
        an.img.setTexture('an_' + an.kind + frame).setFlipX(an.left).setPosition(Math.round(an.x), Math.round(an.y) + peck)
          .setAngle(peck ? (an.left ? -20 : 20) : 0).setDepth(an.y);
      }
    }

    /** Effekt a szervertől. listener: a hallgató helye (vagy a leselkedés nézőpontja). */
    function effect(m, listener, myId, ents) {
      const fn = EFFECTS[m.kind];
      if (!fn) return;
      if (m.emoji && m.id && ents) emote(ents.get(m.id), m.emoji);
      const sounds = fn(m, m.victim === myId, { myId, ents, listener, area: m.area }) || [];
      const global = m.kind === 'hang' || m.kind === 'trap';
      for (const s of sounds) {
        SND.play(s, global ? {} : { dx: m.x - listener.x, dy: m.y - listener.y, muffled: m.muffled || m.area !== listener.area });
      }
    }

    /* ---------------------------------------------------- a falu élete */

    // Szentjánosbogarak éjjel a tó és az erdőszél körül, lepkék nappal a virágoknál.
    const fireflies = [];
    const butterflies = [];
    const spots = [];
    for (let y = 0; y < F.H; y++) for (let x = 0; x < F.MAIN_W; x++) if (F.GRID[y][x] === ',') spots.push([x * T + 8, y * T + 8]);
    const wild = spots.filter(([x, y]) => y > 26 * T || x < 4 * T || x > 43 * T || y < 4 * T);
    for (let i = 0; i < (theme0.indoor ? 0 : 28); i++) {
      const [x, y] = (wild.length ? wild : spots)[Math.floor(Math.random() * (wild.length || spots.length))];
      const img = scene.add.image(x, y, 'dot').setTint(0xd8ff7a).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(0.8).setVisible(false);
      fireflies.push({ img, hx: x, hy: y, ph: rnd(0, 10), sp: rnd(0.4, 1) });
    }
    const wingColors = [0xffffff, 0xf3d36b, 0xe88fb4, 0x9cc3e6];
    for (let i = 0; i < (theme0.bats ? 0 : 12); i++) {
      const [x, y] = spots[Math.floor(Math.random() * spots.length)];
      const img = scene.add.image(x, y, 'butterfly').setTint(wingColors[i % wingColors.length]).setDepth(9000).setVisible(false);
      butterflies.push({ img, hx: x, hy: y, ph: rnd(0, 10), sp: rnd(0.5, 1.2) });
    }

    // Kémények: a tető jobb felső részén
    const chimneys = theme0.indoor || theme0.noChimney ? [] : F.HOMES.filter(h => h.kind !== 'church').map(h => ({ id: h.id, x: h.chimney ? h.chimney[0] : (h.door.x + 1) * T + 6, y: h.chimney ? h.chimney[1] - 4 : (h.door.y - 2) * T + 2, next: 0 }));

    const voteGfx = scene.add.graphics().setDepth(100002);

    let nextCricket = 0, nextBird = 0, nextOwl = 0, nextBeat = 0, nextVision = 0;

    /* -------------------------------------------- a térkép időjárása, díszei */

    const theme = (F.MAP && F.MAP.theme) || {};
    // Hópelyhek / falevelek: a kamera látómezejében esnek, és felül újra beúsznak.
    const flakes = [];
    if (theme.weather === 'snow' || theme.weather === 'leaves') {
      const leaves = theme.weather === 'leaves';
      const colors = leaves ? [0xc8642a, 0xe0a03a, 0xa8401f, 0xd4b048] : [0xffffff, 0xeef4fb];
      for (let i = 0; i < (leaves ? 26 : 80); i++) {
        const img = scene.add.image(0, 0, 'dot').setTint(colors[i % colors.length]).setDepth(DARK_DEPTH + 4)
          .setScale(leaves ? 1 : rnd(0.4, 0.9), leaves ? 0.6 : rnd(0.4, 0.9)).setAlpha(leaves ? 0.9 : rnd(0.5, 0.95));
        flakes.push({ img, fx: Math.random(), fy: Math.random(), sp: leaves ? rnd(8, 14) : rnd(10, 22), ph: rnd(0, 10), leaves });
      }
    }
    // Porszemek a kastély állott levegőjében: lassan lebegnek, a fényben csillannak.
    if (theme.weather === 'dust') {
      for (let i = 0; i < 40; i++) {
        const img = scene.add.image(0, 0, 'dot').setTint(i % 3 ? 0xd8cfe0 : 0xffe2a8).setDepth(DARK_DEPTH + 4).setScale(rnd(0.3, 0.6)).setAlpha(rnd(0.25, 0.6));
        flakes.push({ img, fx: Math.random(), fy: Math.random(), sp: rnd(1.5, 4), ph: rnd(0, 10), dust: true });
      }
    }
    // Köd a hegyekben (reggel és este erősebb)
    const mist = [];
    if (theme.weather === 'mist') {
      for (let i = 0; i < 10; i++) {
        const img = scene.add.image(rnd(0, F.MAIN_W * T), rnd(0, F.H * T), 'puff').setTint(0xdfe6ee).setScale(rnd(5, 8), rnd(2.5, 4)).setDepth(DARK_DEPTH - 2).setAlpha(0);
        mist.push({ img, sp: rnd(2, 5) });
      }
    }
    // Denevérek Halloween éjjelén
    const bats = [];
    if (theme.bats) {
      // Halloweenkor lepkék helyett denevérek: nappal is röpköd néhány, éjjel mind.
      for (let i = 0; i < 9; i++) bats.push({ img: scene.add.image(0, 0, 'bat').setDepth(DARK_DEPTH + 4).setVisible(false), ph: rnd(0, 10), r: rnd(40, 140), sp: rnd(0.4, 0.9), day: i < 4 });
    }
    // A hajó körül: sirályok nappal, egy cápauszony köröz a vízben, a tat mögött hullámnyom.
    const gulls = [], fins = [];
    let nextWake = 0, nextWave = 0, nextCreak = 0;
    if (theme.ship) {
      for (let i = 0; i < 4; i++) gulls.push({ img: scene.add.image(0, 0, 'gull').setDepth(DARK_DEPTH + 4).setVisible(false), ph: rnd(0, 10), r: rnd(60, 160), sp: rnd(0.15, 0.3) });
      fins.push({ img: scene.add.image(0, 0, 'fin').setOrigin(0.5, 1).setDepth(0.3), ph: rnd(0, 6), cx: 24 * T, cy: 17.5 * T, rx: 25 * T, ry: 16.5 * T, sp: 0.05 });
    }
    // Lidércfények a mocsárban: éjjel kékes fénypamacsok imbolyognak a víz fölött.
    const wisps = [];
    if (theme.swamp) {
      const water = [];
      for (let y = 3; y < F.H - 3; y++) for (let x = 3; x < F.MAIN_W - 3; x++) if (F.GRID[y][x] === '~') water.push([x * T + 8, y * T + 8]);
      for (let i = 0; i < 7 && water.length; i++) {
        const [hx, hy] = water[Math.floor(Math.random() * water.length)];
        wisps.push({ img: scene.add.image(hx, hy, 'glow').setTint(0x7ad8ff).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setScale(0.6).setVisible(false),
          core: scene.add.image(hx, hy, 'dot').setTint(0xd8f4ff).setBlendMode('ADD').setDepth(DARK_DEPTH + 3).setVisible(false), hx, hy, ph: rnd(0, 10), sp: rnd(0.2, 0.5) });
      }
    }
    let nextFrog = 0;
    // Karácsonyi égősorok az ereszek alatt
    const bulbs = [];
    if (theme.lights) {
      const cols = [0xff4a4a, 0x4aff6a, 0x4a8aff, 0xffd84a, 0xff7ae0];
      for (const h of F.HOMES) {
        if (h.kind === 'church') continue;
        const left = (h.door.x - 2) * T, y = h.door.y * T - 1;
        for (let x = 2, i = 0; x < 5 * T - 1; x += 4, i++) {
          const img = scene.add.image(left + x, y + (i % 2), 'dot').setTint(cols[i % cols.length]).setBlendMode('ADD').setDepth(DARK_DEPTH + 2);
          bulbs.push({ img, i });
        }
      }
    }

    // Hajók: vitorlások a strand tengerén, csónak a nyári és a hegyi tavon.
    const boats = [];
    {
      const water = [];
      for (let y = 0; y < F.H; y++) for (let x = 0; x < F.MAIN_W; x++) if (F.GRID[y][x] === '~') water.push([x, y]);
      if (theme.water === 'sea') {
        for (const [row, x0, sp] of [[33, 8, 0.05], [34, 30, -0.04]]) {
          boats.push({ img: scene.add.image(x0 * T, row * T, 'sailboat').setOrigin(0.5, 1).setDepth(row * T - 30), kind: 'sail', row, x0: x0 * T, sp, ph: rnd(0, 6) });
        }
        boats.push({ img: scene.add.image(35 * T + 10, 33 * T + 4, 'rowboat').setDepth(0.4), kind: 'moored', bx: 35 * T + 10, by: 33 * T + 4, ph: 0 });
      } else if (theme.water === 'pond' && water.length && theme.ground !== 'autumn') {
        const cx = water.reduce((s, w) => s + w[0], 0) / water.length * T + 8;
        const cy = water.reduce((s, w) => s + w[1], 0) / water.length * T + 8;
        boats.push({ img: scene.add.image(cx, cy, 'rowboat').setDepth(0.4), kind: 'drift', bx: cx, by: cy, ph: rnd(0, 6) });
      }
    }

    /* ------------------------------------------- véletlen események látványa */

    let rain = null, rainKind = null, nextBolt = 0, bunting = null, snowfall = null, nextHiss = 0, nextSplash = 0;
    function eventFx(time, env) {
      const ev = env.event && env.event.key;
      const outside = env.vpArea === 0;
      // Eső: viharban zuhog (villámlással), csendes esőben finoman, sűrűn szemerkél; a földön kis fröccsenések.
      const wantRain = ev === 'storm' ? 'storm' : ev === 'rain' ? 'light' : null;
      if (wantRain !== rainKind && rain) { for (const r of rain) r.img.destroy(); rain = null; }
      rainKind = wantRain;
      if (wantRain) {
        const storm = wantRain === 'storm';
        if (!rain) {
          rain = [];
          for (let i = 0; i < (storm ? 140 : 170); i++) {
            rain.push({ img: scene.add.image(0, 0, 'rain').setTint(storm ? 0xaec4e0 : 0xc4d4ea).setAlpha(storm ? rnd(0.35, 0.7) : rnd(0.22, 0.45))
              .setScale(storm ? 1 : 0.75).setDepth(DARK_DEPTH + 4).setAngle(storm ? 14 : 6), fx: Math.random(), fy: Math.random(), sp: storm ? rnd(1.6, 2.4) : rnd(1.1, 1.5) });
          }
        }
        const v = env.cam.worldView;
        for (const r of rain) {
          r.fy += r.sp * 0.016; r.fx -= storm ? 0.004 : 0.0015;
          if (r.fy > 1) { r.fy = 0; r.fx = Math.random() + 0.1; }
          if (r.fx < 0) r.fx += 1.1;
          r.img.setVisible(outside).setPosition(v.x + r.fx * v.width, v.y + r.fy * v.height);
        }
        if (outside && time >= nextSplash) {
          nextSplash = time + (storm ? 40 : 70);
          const x = v.x + Math.random() * v.width, y = v.y + Math.random() * v.height;
          const sp = scene.add.image(x, y, 'dot').setTint(0xd8e4f4).setAlpha(0.7).setScale(0.5).setDepth(0.3);
          scene.tweens.add({ targets: sp, scaleX: 2.2, scaleY: 0.8, alpha: 0, duration: 380, onComplete: () => sp.destroy() });
        }
        if (time >= nextHiss) { nextHiss = time + 1900; SND.play('rain', { vol: (storm ? 1 : 0.7) * (outside ? 1 : 0.4), muffled: !outside }); }
      }
      // Havazás (esemény): sűrű, nagy pelyhek a kamera előtt
      if (ev === 'snow') {
        if (!snowfall) {
          snowfall = [];
          for (let i = 0; i < 120; i++) snowfall.push({ img: scene.add.image(0, 0, 'dot').setTint(0xffffff).setAlpha(rnd(0.55, 0.95)).setScale(rnd(0.6, 1.3)).setDepth(DARK_DEPTH + 4), fx: Math.random(), fy: Math.random(), sp: rnd(0.25, 0.5), ph: rnd(0, 10) });
        }
        const v = env.cam.worldView;
        for (const f of snowfall) {
          f.fy += f.sp * 0.006; f.fx += Math.sin(time / 900 + f.ph) * 0.0008;
          if (f.fy > 1) { f.fy = 0; f.fx = Math.random(); }
          f.img.setVisible(outside).setPosition(v.x + (((f.fx % 1) + 1) % 1) * v.width, v.y + f.fy * v.height);
        }
      } else if (snowfall) { for (const f of snowfall) f.img.destroy(); snowfall = null; }
      if (ev === 'storm') {
        if (!nextBolt) nextBolt = time + rnd(4000, 9000);
        if (time >= nextBolt) {
          nextBolt = time + rnd(6000, 14000);
          if (outside) env.cam.flash(140, 230, 235, 255);
          setTimeout(() => SND.play('thunder', { vol: outside ? 1 : 0.5, muffled: !outside }), rnd(200, 1400));
        }
      } else nextBolt = 0;   // az esőt fönt kezeljük (a csendes eső villám nélkül marad)

      // Vásárnap: színes zászlófüzérek a főtér körül
      if (ev === 'market' && !bunting && F.PLAZA) {
        bunting = [];
        const P = F.PLAZA, cols = [0xe0524b, 0xf3d36b, 0x3f78c4, 0x3e9a5a, 0xe88fb4, 0xb07cf0];
        const line = (x0, y0, x1, y1) => {
          const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
          for (let i = 0; i <= n; i++) {
            const k = i / n, sag = Math.sin(k * Math.PI) * 6;
            bunting.push(scene.add.image(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + sag, 'pennant').setTint(cols[i % cols.length]).setOrigin(0.5, 0).setDepth(y0 + 40));
          }
        };
        const x0 = P.x0 * T + 8, x1 = P.x1 * T + 8, y0 = P.y0 * T - 2, y1 = P.y1 * T - 2;
        line(x0, y0, x1, y0); line(x0, y1, x1, y1);
        line(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); line(x1, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      } else if (ev !== 'market' && bunting) { for (const b of bunting) b.destroy(); bunting = null; }
      if (bunting) for (const b of bunting) b.setVisible(outside).setAngle(Math.sin(time / 300 + b.x) * 8);
    }

    function weather(time, env) {
      eventFx(time, env);
      for (const b of boats) {
        const t = time / 1000;
        if (b.kind === 'sail') {
          // a vitorlás lassan ide-oda cirkál a part mentén
          const x = b.x0 + Math.sin(t * Math.abs(b.sp) + b.ph) * 15 * T;
          const dirRight = Math.cos(t * Math.abs(b.sp) + b.ph) * Math.sign(b.sp) > 0;
          b.img.setPosition(x, b.row * T + Math.sin(t * 1.7 + b.ph) * 1.2).setFlipX(!dirRight).setAngle(Math.sin(t * 1.3 + b.ph) * 2);
        } else {
          const r = b.kind === 'drift' ? 10 : 1.5;
          b.img.setPosition(b.bx + Math.sin(t * 0.3 + b.ph) * r, b.by + Math.sin(t * 1.1 + b.ph) * 1).setAngle(Math.sin(t * 0.8 + b.ph) * 4);
        }
        b.img.setVisible(env.vpArea === 0);
      }
      const cam = env.cam;
      const outside = env.vpArea === 0;
      if (flakes.length && cam) {
        const v = cam.worldView;
        for (const f of flakes) {
          f.fy += (f.sp / Math.max(1, v.height)) * 0.016;
          if (f.fy > 1) { f.fy = 0; f.fx = Math.random(); }
          if (f.dust) f.fy -= (f.sp / Math.max(1, v.height)) * 0.024;   // a por inkább felfelé száll
          if (f.fy < 0) { f.fy = 1; f.fx = Math.random(); }
          const sway = Math.sin(time / (f.leaves ? 700 : 900) + f.ph) * (f.leaves ? 10 : f.dust ? 14 : 6);
          f.img.setVisible(outside).setPosition(v.x + f.fx * v.width + sway, v.y + f.fy * v.height);
          if (f.leaves) f.img.setAngle((time / 8 + f.ph * 50) % 360);
        }
      }
      for (const m of mist) {
        m.img.x += m.sp * 0.016;
        if (m.img.x > F.MAIN_W * T + 60) m.img.x = -60;
        // reggel (hajnal után) és alkonyatkor a legsűrűbb
        m.img.setAlpha(outside ? 0.06 + 0.14 * Math.max(env.level, env.dawn || 0) : 0);
      }
      if (bats.length && cam) {
        const v = cam.worldView;
        for (const b of bats) {
          const t = time / 1000 * b.sp + b.ph;
          b.img.setVisible(outside && (env.level > 0.5 || b.day))
            .setPosition(v.centerX + Math.cos(t) * b.r * 1.6, v.y + v.height * 0.3 + Math.sin(t * 2.1) * b.r * 0.4)
            .setScale(1, Math.abs(Math.sin(time / 70 + b.ph)) * 0.8 + 0.4);
        }
      }
      for (const w of wisps) {
        const t = time / 1000 * w.sp + w.ph;
        const x = w.hx + Math.sin(t) * 40 + Math.sin(t * 2.3) * 10, y = w.hy + Math.cos(t * 0.8) * 24 - 6;
        const a = env.level * (0.55 + 0.45 * Math.sin(t * 3.1));
        w.img.setVisible(outside && env.level > 0.4).setPosition(x, y).setAlpha(a);
        w.core.setVisible(outside && env.level > 0.4).setPosition(x, y).setAlpha(a);
      }
      if (theme.swamp && outside && time > nextFrog) { nextFrog = time + rnd(1500, 5000); SND.play('frog', { vol: 0.6, dx: rnd(-200, 200), dy: rnd(-120, 120) }); }
      for (const g of gulls) {
        if (!cam) break;
        const v = cam.worldView;
        const t = time / 1000 * g.sp + g.ph;
        g.img.setVisible(outside && env.level < 0.4).setPosition(v.centerX + Math.cos(t) * g.r * 1.5, v.y + v.height * 0.35 + Math.sin(t * 1.7) * g.r * 0.5)
          .setScale(1, 0.6 + Math.abs(Math.sin(time / 260 + g.ph)) * 0.5).setFlipX(Math.sin(t) > 0);
      }
      for (const f of fins) {
        const t = time / 1000 * f.sp + f.ph;
        const x = f.cx + Math.cos(t) * f.rx, y = f.cy + Math.sin(t) * f.ry;
        f.img.setVisible(outside).setPosition(x, y).setFlipX(Math.sin(t) > 0);
        if (outside && time > (f.next || 0)) { f.next = time + 220; spray(1, x, y, { color: 0xe9f4fb, speed: [1, 3], life: 900, scale: 0.8, alpha: 0.7, depth: 0.29 }); }
      }
      if (theme.ship && outside && time > nextWake) {           // hullámnyom a tat mögött
        nextWake = time + 160;
        spray(2, 2 * T, 17.5 * T + rnd(-14, 14), { color: [0xe9f4fb, 0xcfe6f4], angle: Math.PI, spread: 0.25, speed: [6, 14], life: 2600, scale: 1, alpha: 0.75, depth: 0.29 });
      }
      for (const b of bulbs) {
        const on = Math.floor(time / 600 + b.i) % 3 !== 0;
        b.img.setVisible(outside).setAlpha(on ? (0.45 + env.level * 0.55) : 0.15);
      }
    }

    /* ------------------------------------------- kialvatlanság: látomások */

    const WHISPERS = ['…ki van ott?…', '…psszt…', '…te is hallottad?…', '…mögötted…', '…segíts…', '…nem vagy egyedül…'];

    /** Egy látomás: csak a fáradt játékos képernyőjén létezik, senki más nem látja. */
    function vision(me, k) {
      const ang = rnd(0, Math.PI * 2), d = rnd(45, 70);
      const x = me.x + Math.cos(ang) * d, y = me.y + Math.sin(ang) * d;
      const kinds = ['phantom', 'knock', 'whisper', 'paws', 'howl'];
      if (k > 0.6) kinds.push('phantom', 'tilt');
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      if (kind === 'phantom') {
        const img = scene.add.image(x, y, 'wolf', [0, 3, 6, 9][Math.floor(rnd(0, 4))]).setOrigin(0.5, 0.95)
          .setTintFill(0x1a0505).setAlpha(0).setDepth(DARK_DEPTH + 1);
        scene.tweens.add({
          targets: img, alpha: 0.75, x: x + rnd(-10, 10), duration: 500, yoyo: true, hold: 400,
          onComplete: () => img.destroy()
        });
      } else if (kind === 'knock') {
        SND.play('knock', { dx: x - me.x, dy: y - me.y, vol: 0.7 });
      } else if (kind === 'howl') {
        SND.play('howl', { dx: rnd(-200, 200), dy: -120, range: 400, vol: 0.5 });
      } else if (kind === 'whisper') {
        const t = scene.add.text(x, y - 10, WHISPERS[Math.floor(Math.random() * WHISPERS.length)], {
          fontFamily: 'Alegreya Sans, sans-serif', fontSize: '7px', fontStyle: 'italic', color: '#c9c3e8', stroke: '#0a0912', strokeThickness: 2
        }).setOrigin(0.5).setResolution(4).setDepth(DARK_DEPTH + 3).setAlpha(0);
        scene.tweens.add({ targets: t, alpha: 0.9, y: y - 16, duration: 900, yoyo: true, hold: 700, onComplete: () => t.destroy() });
      } else if (kind === 'paws') {
        for (let i = 0; i < 6; i++) {
          const px = me.x + Math.cos(ang) * (16 + i * 7), py = me.y + Math.sin(ang) * (16 + i * 7) + (i % 2 ? 3 : -3);
          const p = scene.add.image(px, py, 'paw').setAlpha(0).setDepth(0.2).setAngle(ang * 180 / Math.PI + 90);
          scene.tweens.add({ targets: p, alpha: 1, duration: 300, delay: i * 120, yoyo: true, hold: 1500, onComplete: () => p.destroy() });
        }
      } else if (kind === 'tilt') {
        const cam = scene.cameras.main;
        scene.tweens.add({ targets: cam, rotation: rnd(-0.04, 0.04), duration: 700, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => cam.setRotation(0) });
      }
    }

    function update(time, env) {
      weather(time, env);
      updateAnimals(time, env.vpArea === 0);
      const { level, vpArea, lit, fires, dying, phase } = env;
      const outside = vpArea === 0;
      const night = level > 0.4;

      for (const f of fireflies) {
        const t = time / 1000 * f.sp + f.ph;
        f.img.setVisible(outside && night)
          .setPosition(f.hx + Math.sin(t * 0.7) * 14 + Math.sin(t * 1.9) * 4, f.hy + Math.cos(t * 0.5) * 10)
          .setAlpha((0.4 + 0.6 * Math.max(0, Math.sin(t * 3))) * level);
      }
      for (const b of butterflies) {
        const t = time / 1000 * b.sp + b.ph;
        b.img.setVisible(outside && level < 0.2)
          .setPosition(b.hx + Math.sin(t * 0.6) * 20, b.hy + Math.sin(t * 1.3) * 8 - 6)
          .setScale(Math.abs(Math.sin(t * 14)) * 0.8 + 0.3, 1);
      }
      if (outside) {
        for (const c of chimneys) {
          // Ahol ég a tűz, ott füstöl a kémény (ha nincs éhségrendszer: ahol ég a villany).
          if (!(fires ? fires.has(c.id) : lit.has(c.id)) || time < c.next) continue;
          c.next = time + rnd(500, 900);
          spray(1, c.x, c.y, { key: 'puff', color: 0xbdb6c8, angle: -Math.PI / 2 - 0.3, spread: 0.2, speed: [14, 22], grow: 2.4, scale: 0.25, life: 2200, alpha: 0.5, depth: DARK_DEPTH + 1 });
        }
      }

      // Háttérhangok
      if (theme.ship && outside) {                               // a hajón: hullámverés és a fa nyikorgása, éjjel tücsök helyett
        if (time > nextWave) { nextWave = time + rnd(2600, 4200); SND.play('waves', { vol: 0.6, dx: rnd(-200, 200), dy: rnd(-120, 120) }); }
        if (time > nextCreak) { nextCreak = time + rnd(6000, 14000); SND.play('creak', { vol: 0.35, dx: rnd(-150, 150), dy: 20 }); }
      }
      if (phase === 'play' && outside && !theme.indoor && !theme.ship) {
        if (night && time > nextCricket) { nextCricket = time + rnd(600, 2200); SND.play('cricket', { vol: 0.8, dx: rnd(-150, 150), dy: 40 }); }
        if (night && time > nextOwl) { nextOwl = time + rnd(25000, 50000); if (nextOwl - time < 60000) SND.play('owl', { vol: 0.7, dx: rnd(-200, 200), dy: 60 }); }
        if (level < 0.1 && time > nextBird) { nextBird = time + rnd(7000, 15000); SND.play('birds', { vol: 0.8, dx: rnd(-180, 180), dy: 40 }); }
      }
      if (dying && time > nextBeat) { nextBeat = time + 900; SND.play('heartbeat'); }

      // Fáradtan (30% alatt) egyre gyakrabban jönnek a látomások.
      const rest = env.rest == null ? 100 : env.rest;
      if (phase === 'play' && rest < 30 && env.me) {
        const k = (30 - rest) / 30;
        if (!nextVision) nextVision = time + rnd(3000, 6000);
        if (time >= nextVision) {
          nextVision = time + rnd(9000, 16000) * (1 - 0.65 * k);
          vision(env.me, k);
        }
      } else nextVision = 0;
    }

    /** Szavazás: nyilak a szavazóktól a megszavazottakig. */
    function drawVotes(votes, ents, show) {
      voteGfx.clear();
      if (!show) return;
      for (const [voter, target] of Object.entries(votes)) {
        const a = ents.get(voter), b = ents.get(target);
        if (!a || !b || !a.seen || !b.seen) continue;
        const x1 = a.x, y1 = a.y - 10, x2 = b.x, y2 = b.y - 10;
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const ex = x2 - Math.cos(ang) * 8, ey = y2 - Math.sin(ang) * 8;
        voteGfx.lineStyle(1, 0xd8b26b, 0.75);
        voteGfx.lineBetween(x1, y1, ex, ey);
        voteGfx.fillStyle(0xd8b26b, 0.9);
        voteGfx.fillTriangle(ex, ey,
          ex - Math.cos(ang - 0.5) * 4, ey - Math.sin(ang - 0.5) * 4,
          ex - Math.cos(ang + 0.5) * 4, ey - Math.sin(ang + 0.5) * 4);
      }
    }

    /* ---------------------------------------------------- munka-animációk */

    // A kéz helye a karakter talppontjához képest (dir: 0 le, 1 balra, 2 jobbra, 3 fel), és a nézés iránya.
    const HAND = [[5, -7], [-5, -8], [5, -8], [4, -9]];
    const AWAY = [[0, 1], [-1, 0], [1, 0], [0, -1]];
    const TARGET_TILES = {
      chop: ['T'], berry: ['B'], water: ['W'], cook: ['f', 'u'], oil: ['a'],
      hammer: ['M'], break: ['D'], pick: ['D'], peer: ['O'], fish: ['~']
    };
    const BURSTS = {
      berry: { n: 2, color: [0x3a7a3a, 0x4f9447, 0xc8423f], speed: [3, 8], gravity: 5, life: 400, sound: 'rustle' },
      pick: { n: 1, color: 0xfff1a0, speed: [1, 3], life: 250, blend: 'ADD', depth: DARK_DEPTH + 2, every: 450 },
      water: { n: 2, color: [0x9cc3e6, 0x5288bb], speed: [3, 8], gravity: 6, life: 450 },
      cook: { n: 2, color: [0xf7d36b, 0xf2a03a], angle: -Math.PI / 2, spread: 0.6, speed: [4, 10], life: 500, blend: 'ADD', depth: DARK_DEPTH + 2 },
      oil: { n: 1, color: 0xf3d36b, speed: [1, 4], life: 500, blend: 'ADD', depth: DARK_DEPTH + 2 },
      task: { n: 1, color: 0xf3d58e, angle: -Math.PI / 2, spread: 1, speed: [3, 8], life: 600, blend: 'ADD', depth: DARK_DEPTH + 2 },
      work: { n: 1, color: 0xc9b48a, speed: [2, 6], life: 400 }
    };

    function targetFor(e, act) {
      const tiles = TARGET_TILES[act];
      const t = tiles && F.nearTile(e.x, e.y, tiles, 30);
      if (t) return [t.cx, t.cy];
      const [ax, ay] = AWAY[e.dir] || AWAY[0];
      return [e.x + ax * 12, e.y - 6 + ay * 12];
    }

    function clearWork(e) {
      const w = e.work;
      if (!w) return;
      for (const k of ['tool', 'line', 'bob']) if (w[k]) w[k].destroy();
      e.work = null;
    }

    /**
     * Egy alak munkájának animálása (bárkié, akit látsz). Visszaadja, mennyivel tolódjon
     * el a teste (hajladozás, rázkódás). opts: { listener, isMe, bite }
     */
    function animate(e, act, time, opts) {
      if (!act || act === 'transform' || !e.sprite || !e.sprite.visible) {
        if (e.work) clearWork(e);
        return { dx: 0, dy: 0 };
      }
      if (!e.work || e.work.act !== act) {
        clearWork(e);
        e.work = { act, next: 0, target: targetFor(e, act) };
        if (act === 'chop' || act === 'hammer') e.work.tool = scene.add.image(e.x, e.y, act === 'chop' ? 'axe' : 'hammer').setOrigin(0.5, 1);
        if (act === 'fish') { e.work.line = scene.add.graphics(); e.work.bob = scene.add.image(0, 0, 'bobber'); }
      }
      const w = e.work;
      const [hx, hy] = HAND[e.dir] || HAND[0];
      const depth = e.sprite.depth + (e.dir === 3 ? -0.5 : 0.5);
      const [tx, ty] = w.target;
      const hear = (name, vol) => SND.play(name, { dx: tx - opts.listener.x, dy: ty - opts.listener.y, range: 220, vol });
      let dx = 0, dy = 0;

      if (act === 'chop' || act === 'hammer') {
        // Lendítés: lassan fel, gyorsan le; minden csapásnál forgács és koppanás.
        const period = act === 'chop' ? 520 : 320;
        const ph = (time % period) / period;
        const swing = ph < 0.6 ? ph / 0.6 : 1 - (ph - 0.6) / 0.4;
        const side = e.dir === 1 ? -1 : 1;
        w.tool.setPosition(e.x + hx, e.y + hy).setDepth(depth).setFlipX(e.dir === 1).setAngle(side * (-75 + (1 - swing) * 115));
        if (time >= w.next && ph >= 0.92) {
          w.next = time + period * 0.5;
          if (act === 'chop') spray(4, tx, ty + 2, { color: [0xc9a36a, 0x8a5f35], speed: [4, 12], gravity: 8, life: 450 });
          else spray(2, tx, ty - 4, { key: 'puff', color: 0xc9b48a, speed: [2, 5], grow: 1.5, scale: 0.25, life: 450, alpha: 0.6 });
          hear(act === 'chop' ? 'chop' : 'hit', 0.45);
        }
        dy = swing < 0.15 ? 1 : 0;
      } else if (act === 'fish') {
        // Bot a kézben, zsinór az úszóig; az úszó ring, kapáskor lebukik.
        const [ax, ay] = AWAY[e.dir] || AWAY[0];
        const hX = e.x + hx, hY = e.y + hy;
        const rodX = hX + ax * 9 + (ay ? 3 : 0), rodY = hY - 7 + ay * 5;
        const bite = opts.isMe && opts.bite;
        const by = ty + Math.sin(time / 320) * 0.8 + (bite ? 1.5 + Math.sin(time / 45) * 1.5 : 0);
        w.line.clear();
        w.line.lineStyle(1, 0x6b4a2b, 1).lineBetween(hX, hY, rodX, rodY);
        w.line.lineStyle(0.6, 0xe8e4c8, 0.85).lineBetween(rodX, rodY, tx, by);
        w.line.setDepth(depth);
        w.bob.setPosition(tx, by).setDepth(1).setVisible(!(bite && Math.sin(time / 45) > 0.4));
        if (bite && time >= w.next) {
          w.next = time + 260;
          spray(3, tx, ty, { color: [0xffffff, 0x9cc3e6], speed: [3, 7], life: 300 });
        }
      } else if (act === 'break') {
        // A farkas rázza az ajtót, szilánkok repülnek.
        dx = Math.sin(time / 35) * 1.2;
        if (time >= w.next) {
          w.next = time + 420;
          spray(3, tx, ty + 4, { color: [0x7a4f2a, 0x5f3c1f], speed: [6, 14], gravity: 8, life: 450 });
        }
      } else {
        // Hajladozó munkák: bogyószedés, vízhúzás, sütés, zárfeszítés, feladatok, ablakon benézés.
        dy = act === 'peer' ? -1 : (Math.sin(time / 180) > 0 ? 1 : 0);
        const b = BURSTS[act];
        if (b && time >= w.next) {
          w.next = time + (b.every || 380);
          spray(b.n, tx, ty, b);
          if (b.sound) hear(b.sound, 0.3);
          if (act === 'cook' && Math.random() < 0.5) {
            spray(1, tx, ty - 6, { key: 'puff', color: 0xdddddd, angle: -Math.PI / 2, spread: 0.3, speed: [8, 14], grow: 2, scale: 0.3, life: 900, alpha: 0.5 });
          }
        }
      }
      return { dx, dy };
    }

    /** Kis ikon száll fel valaki feje fölött (evés, ivás). */
    function emote(e, emoji) {
      if (!e || !e.sprite || !e.sprite.visible) return;
      const key = window.FALU_ICONS.texture(scene, emoji);
      const t = key ? scene.add.image(e.x, e.y - 24, key).setScale(0.75).setDepth(100004) : scene.add.text(e.x, e.y - 24, emoji, { fontSize: '9px' }).setOrigin(0.5).setResolution(4).setDepth(100004);
      scene.tweens.add({ targets: t, y: t.y - 10, alpha: 0, duration: 1200, onComplete: () => t.destroy() });
    }

    /** A kifogott hal kiugrik a vízből a horgász kezébe. */
    function fishJump(e) {
      if (!e || !e.sprite) return;
      const [tx, ty] = e.work && e.work.target ? e.work.target : [e.x, e.y + 12];
      const f = scene.add.image(tx, ty, 'fish').setDepth(100004);
      scene.tweens.add({ targets: f, x: e.x, duration: 500, ease: 'Linear' });
      scene.tweens.add({ targets: f, y: ty - 18, duration: 250, yoyo: true, ease: 'Quad.easeOut', onComplete: () => f.destroy() });
      scene.tweens.add({ targets: f, angle: 360, duration: 500 });
      spray(8, tx, ty, { color: [0xffffff, 0x9cc3e6], angle: -Math.PI / 2, spread: 1, speed: [6, 14], gravity: 6, life: 500 });
    }

    /** Gyorsjelzés a pályán: ugráló ikon, körülötte terjedő kör. */
    function ping(m, color) {
      const ring = scene.add.circle(m.x, m.y - 6, 4).setStrokeStyle(1.5, color, 1).setDepth(100003);
      scene.tweens.add({ targets: ring, radius: 22, alpha: 0, duration: 900, repeat: 2, onComplete: () => ring.destroy() });
      const key = window.FALU_ICONS.texture(scene, m.emoji);
      const icon = key ? scene.add.image(m.x, m.y - 22, key).setOrigin(0.5, 1).setDepth(100004) : scene.add.text(m.x, m.y - 22, m.emoji, { fontSize: '12px' }).setOrigin(0.5, 1).setResolution(4).setDepth(100004);
      scene.tweens.add({ targets: icon, y: icon.y - 4, duration: 300, yoyo: true, repeat: 5 });
      scene.tweens.add({ targets: icon, alpha: 0, delay: 3800, duration: 500, onComplete: () => icon.destroy() });
    }

    return { effect, update, drawVotes, animate, forget: clearWork, emote, fishJump, ping, localShot, flashes, muzzleOf, corpseHeld, petSpark, killFx, soulFx };
  };
})();
