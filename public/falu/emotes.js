/* Emote-ok (tánc, integetés, hátraszaltó…) és lábnyom-effektek — a fogadó és a játék is ezt használja.
   Az emote a karakter képét mozgatja (ugrás, forgás, irányváltás) és apró ikonokat szór;
   a lábnyom séta közben hagy maga után csillámot, szirmot, hópelyhet… */
(function () {
  'use strict';

  // [név, ikon, hossz (ms), hang]
  const LIST = [
    ['Integetés', 'wave', 1600, 'blip'],
    ['Meghajlás', 'crown', 1400, null],
    ['Taps', 'sparkle', 1800, 'click'],
    ['Tánc', 'music', 3000, 'blip'],
    ['Piruett', 'sparkle', 1500, 'whoosh'],
    ['Ugrálás', 'joystick', 1700, null],
    ['Izmozás', 'muscle', 1700, null],
    ['Hátraszaltó', 'boom', 950, 'whoosh'],
    ['Üvöltés a holdra', 'moon', 2200, 'howl'],
    ['Szívecskék', 'heart', 2200, 'chime']
  ];
  const TRAILS = ['Nincs', 'Szikrák', 'Rózsaszirmok', 'Hópelyhek', 'Lángnyom', 'Szívecskék', 'Csillagok', 'Falevelek', 'Buborékok', 'Szivárvány'];

  /**
   * A karakter testtartása az emote t. ezredmásodpercében:
   * dy (fel-le), ang (fok), sx/sy (nyújtás), dir (merre néz, null = marad), step (lépés-képkocka),
   * arms: a karállás (a karakterlap ötödik sora, szemből; null = a szokásos karok).
   *   0–1 integető kéz · 2–3 taps (nyitva / csatt) · 4 két kéz fent · 5 izmozás · 6–7 tánc (bal / jobb kar fent)
   *   8 kéz a szíven · 9 összefont kéz lent
   */
  function pose(k, t) {
    const o = { dy: 0, ang: 0, sx: 1, sy: 1, dir: null, step: 0, arms: null };
    switch (k) {
      // Integetés: a jobb kéz a feje fölött jobbra-balra leng
      case 0: o.dir = 0; o.arms = Math.floor(t / 160) % 2; o.ang = Math.sin(t / 160) * 2; break;
      // Meghajlás: összefont kézzel előrebólint
      case 1: { const p = Math.min(1, t / 250) * Math.min(1, (1400 - t) / 250); o.sy = 1 - 0.18 * p; o.dir = 0; o.arms = 9; break; }
      // Taps: két kéz összecsap, ütemre
      case 2: { const shut = Math.floor(t / 120) % 2 === 1; o.dir = 0; o.arms = shut ? 3 : 2; o.sy = shut ? 0.97 : 1; break; }
      // Tánc: forog, és ha szemből látszik, felváltva emeli a karját
      case 3: o.dir = [0, 1, 0, 2][Math.floor(t / 250) % 4]; o.step = Math.floor(t / 125) % 2 ? 1 : 2; o.dy = -Math.abs(Math.sin(t / 125)) * 2;
        if (o.dir === 0) o.arms = Math.floor(t / 125) % 2 ? 6 : 7; break;
      // Piruett: két kézzel a magasban pörög
      case 4: o.dir = [0, 2, 3, 1][Math.floor(t / 90) % 4]; o.dy = -1; if (o.dir === 0) o.arms = 4; break;
      // Ugrálás: a levegőben a kezek fent
      case 5: o.dy = -Math.abs(Math.sin(t / 180 * Math.PI / 1.75)) * 8; o.dir = 0; o.arms = o.dy < -3 ? 4 : null; break;
      // Izmozás: behajlított, felemelt karok, ütemre feszít
      case 6: o.sx = 1 + 0.1 * Math.abs(Math.sin(t / 160)); o.sy = 1 - 0.03 * Math.abs(Math.sin(t / 160)); o.dir = 0; o.arms = 5; break;
      // Hátraszaltó: a kezek fent
      case 7: if (t < 800) { const p = t / 800; o.dy = -Math.sin(Math.PI * p) * 14; o.ang = -360 * p; } o.dir = 0; o.arms = t < 800 ? 4 : null; break;
      case 8: o.dir = 3; o.ang = -8 + Math.sin(t / 60) * 2; o.sy = 1.06; break;
      // Szívecskék: kéz a szíven, ringatózik
      case 9: o.dy = -Math.abs(Math.sin(t / 200)) * 2; o.dir = 0; o.arms = 8; break;
    }
    return o;
  }

  /* ------------------------------------------------------------ textúrák */

  function tex(scene, key, w, h, draw) {
    if (!scene.textures.exists(key)) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#ffffff'; draw(g);
      scene.textures.addCanvas(key, c);
    }
    return key;
  }
  const T = {
    dot: s => tex(s, 'emDot', 2, 2, g => g.fillRect(0, 0, 2, 2)),
    petal: s => tex(s, 'emPetal', 3, 2, g => { g.fillRect(0, 0, 2, 1); g.fillRect(1, 1, 2, 1); }),
    heart: s => tex(s, 'emHeart', 5, 4, g => { g.fillRect(0, 0, 2, 2); g.fillRect(3, 0, 2, 2); g.fillRect(0, 1, 5, 1); g.fillRect(1, 2, 3, 1); g.fillRect(2, 3, 1, 1); }),
    star: s => tex(s, 'emStar', 5, 5, g => { g.fillRect(2, 0, 1, 5); g.fillRect(0, 2, 5, 1); g.fillRect(1, 1, 3, 3); }),
    flake: s => tex(s, 'emFlake', 5, 5, g => { g.fillRect(2, 0, 1, 5); g.fillRect(0, 2, 5, 1); g.fillRect(0, 0, 1, 1); g.fillRect(4, 0, 1, 1); g.fillRect(0, 4, 1, 1); g.fillRect(4, 4, 1, 1); }),
    ring: s => tex(s, 'emRing', 5, 5, g => { g.fillRect(1, 0, 3, 1); g.fillRect(1, 4, 3, 1); g.fillRect(0, 1, 1, 3); g.fillRect(4, 1, 1, 3); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(1, 1, 1, 1); })
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const icon = (scene, name) => (window.FALU_ICONS && window.FALU_ICONS.texture(scene, name)) || null;

  function fly(scene, key, x, y, o) {
    const img = scene.add.image(x, y, key).setDepth(o.depth).setScale(o.scale || 1);
    if (o.tint != null) img.setTint(o.tint);
    if (o.blend) img.setBlendMode(o.blend);
    if (o.alpha != null) img.setAlpha(o.alpha);
    scene.tweens.add({ targets: img, x: x + (o.dx || 0), y: y + (o.dy || 0), alpha: 0, angle: o.spin || 0, scale: (o.scale || 1) * (o.grow || 1),
      delay: o.delay || 0, duration: o.life, ease: o.ease || 'Sine.easeOut', onComplete: () => img.destroy() });
    return img;
  }

  /** Az emote látványa: a fej fölött felszálló ikon és apró részecskék. */
  function burst(scene, x, y, k, depth) {
    const d = depth || 100004;
    const ic = icon(scene, LIST[k][1]);
    if (ic && k !== 1 && k !== 9) fly(scene, ic, x, y - 24, { depth: d, dy: -12, life: 1300, scale: 0.8 });
    if (k === 2) for (let i = 0; i < 5; i++) fly(scene, T.star(scene), x + rnd(-6, 6), y - 14, { depth: d, dy: rnd(-12, -6), dx: rnd(-6, 6), life: 600, delay: i * 300, tint: 0xfff2a0, blend: 'ADD', scale: 0.7 });
    if (k === 3) for (let i = 0; i < 6; i++) fly(scene, icon(scene, 'music') || T.star(scene), x + rnd(-10, 10), y - 18, { depth: d, dy: -14, dx: rnd(-6, 6), life: 900, delay: i * 450, scale: 0.55 });
    if (k === 7) fly(scene, T.ring(scene), x, y - 2, { depth: d, life: 500, grow: 4, tint: 0xffffff, delay: 750 });
    if (k === 8) for (let i = 0; i < 3; i++) fly(scene, T.ring(scene), x, y - 22, { depth: d, life: 700, grow: 5, tint: 0xd8e8ff, delay: i * 400, alpha: 0.7 });
    if (k === 9) for (let i = 0; i < 10; i++) fly(scene, T.heart(scene), x + rnd(-8, 8), y - 12, { depth: d, dy: rnd(-22, -12), dx: rnd(-6, 6), life: 1100, delay: i * 180, tint: [0xff5a7a, 0xff8aaa, 0xe83a5a][i % 3] });
    if (k === 1) for (let i = 0; i < 6; i++) fly(scene, T.star(scene), x + rnd(-8, 8), y - 20, { depth: d, dy: -6, life: 700, delay: 300 + i * 60, tint: 0xf6d36b, blend: 'ADD', scale: 0.6 });
    if (k === 6) fly(scene, T.star(scene), x + 7, y - 14, { depth: d, life: 500, grow: 2, tint: 0xfff2a0, blend: 'ADD', delay: 400 });
  }

  /** Egy lábnyom-részecske a sétáló alakja mögött. */
  function trail(scene, x, y, k, depth) {
    const d = depth;
    switch (k) {
      case 1: fly(scene, T.dot(scene), x + rnd(-3, 3), y - rnd(1, 6), { depth: d, dy: -rnd(3, 8), life: 500, tint: [0xfff2a0, 0xffd040, 0xffffff][Math.floor(rnd(0, 3))], blend: 'ADD', scale: rnd(0.5, 0.9) }); break;
      case 2: fly(scene, T.petal(scene), x + rnd(-3, 3), y - rnd(2, 8), { depth: d, dy: rnd(4, 8), dx: rnd(-4, 4), life: 1100, tint: [0xc0142a, 0xe03a4a, 0xff7a8a][Math.floor(rnd(0, 3))], spin: rnd(-200, 200) }); break;
      case 3: fly(scene, T.flake(scene), x + rnd(-4, 4), y - rnd(2, 10), { depth: d, dy: rnd(3, 6), dx: rnd(-3, 3), life: 1200, tint: 0xeaf6ff, scale: rnd(0.4, 0.7), spin: 90 }); break;
      case 4: fly(scene, T.dot(scene), x + rnd(-3, 3), y - 1, { depth: d, dy: -rnd(6, 12), life: 450, tint: [0xff7a1a, 0xffc040, 0xe0402e][Math.floor(rnd(0, 3))], blend: 'ADD', grow: 0.3, scale: rnd(0.8, 1.3) }); break;
      case 5: fly(scene, T.heart(scene), x + rnd(-3, 3), y - rnd(2, 6), { depth: d, dy: -rnd(6, 10), life: 900, tint: [0xff5a7a, 0xff8aaa][Math.floor(rnd(0, 2))], scale: rnd(0.5, 0.8) }); break;
      case 6: fly(scene, T.star(scene), x + rnd(-4, 4), y - rnd(1, 8), { depth: d, life: 700, tint: [0xfff2a0, 0xa8d8ff, 0xffffff][Math.floor(rnd(0, 3))], blend: 'ADD', scale: rnd(0.4, 0.7), grow: 0.2 }); break;
      case 7: fly(scene, T.petal(scene), x + rnd(-3, 3), y - rnd(3, 9), { depth: d, dy: rnd(4, 8), dx: rnd(-6, 6), life: 1200, tint: [0xc8642a, 0xe0a03a, 0xa8401f, 0xd4b048][Math.floor(rnd(0, 4))], spin: rnd(-300, 300), scale: 1.2 }); break;
      case 8: fly(scene, T.ring(scene), x + rnd(-3, 3), y - rnd(2, 6), { depth: d, dy: -rnd(8, 14), dx: rnd(-2, 2), life: 900, tint: 0x9ae0ff, alpha: 0.85, scale: rnd(0.4, 0.8) }); break;
      case 9: { const hue = (performance.now() / 6) % 360; const c = hsl(hue); fly(scene, T.dot(scene), x + rnd(-2, 2), y - rnd(1, 4), { depth: d, life: 650, tint: c, blend: 'ADD', scale: 1.1, dy: -2 }); break; }
    }
  }
  function hsl(h) {
    const f = n => { const k = (n + h / 30) % 12; const a = 0.6; return Math.round(255 * (0.55 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) * 0.55)); };
    return (f(0) << 16) | (f(8) << 8) | f(4);
  }

  /**
   * Az emote-választó (DOM): a megvett emote-ok gombjai, a többi lakattal. Nyitva 1–0 gombbal is választhatsz.
   * box: a #emoteMenu elem; owned: a ruhatár; pick(k): elküldi.
   */
  function menu(box, owned, pick) {
    const SHOP = window.FALU_SHOP, ICONS = window.FALU_ICONS;
    box.innerHTML = '';
    LIST.forEach(([name, ic], k) => {
      const ok = SHOP.wearable('emote', k, owned);
      const b = document.createElement('button');
      b.className = ok ? '' : 'locked';
      b.innerHTML = (ICONS ? ICONS.html(ic) : '') + '<span>' + name + '</span><kbd>' + ((k + 1) % 10) + '</kbd>';
      b.title = ok ? name : name + ' — a boltban kapható (' + SHOP.itemOf('emote', k).price + ' arany)';
      b.onclick = () => { if (ok) { pick(k); box.hidden = true; } };
      box.appendChild(b);
    });
    const p = document.createElement('p');
    p.textContent = 'Újabb emote-okat Bendegúz boltjában veheted.';
    box.appendChild(p);
  }
  /** Billentyű a nyitott választóban: 1–9, 0 → 0–9. */
  const keyToEmote = code => { const m = /^Digit(\d)$/.exec(code); return m ? (Number(m[1]) + 9) % 10 : -1; };

  window.FALU_EMOTE = { LIST, TRAILS, pose, burst, trail, menu, keyToEmote };
})();
