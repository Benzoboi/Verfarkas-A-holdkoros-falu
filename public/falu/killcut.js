/* Haláljelenet az áldozatnak (Among Us-szerűen): ha a farkas megöl, a képernyőn egy rövid,
   nagy jelenet mutatja, hogyan — fejleharapás, szétmarcangolás vagy torokharapás.
   Csak az áldozat látja; a többiek csak a holttestet. */
(function () {
  'use strict';

  const ART = window.FALU_ART;
  const SND = window.FALU_SOUND;
  const W = 320, H = 180;          // logikai felbontás (pixelesen nagyítva)
  const S = 4;                     // a figurák nagyítása
  const CW = ART.CH_W, CHH = ART.CH_H;
  const DUR = 2100;

  const wolfSheets = {};
  let running = null;

  function play(opts) {
    const cv = document.getElementById('killCut');
    if (!cv || running) return;
    if (opts.at != null) { cancelAnimationFrame(running); running = null; }
    const fur = opts.fur | 0;
    const key = opts.santa ? 'santa' : fur;   // a Csendes éjben a Gonosz Télapó támad
    const wolfSheet = wolfSheets[key] || (wolfSheets[key] = opts.santa ? ART.santaSheet() : ART.wolfSheet(fur));
    const human = ART.characterSheet(opts.look || { skin: 0, hair: 0, style: 0, tunic: 0, hat: 0, extra: 0 });
    cv.width = W; cv.height = H;
    cv.hidden = false;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const v = opts.v || 0;
    const start = performance.now();
    const parts = [];
    const sounds = new Set();
    const once = (key, t, fn) => { if (t >= 0 && !sounds.has(key)) { sounds.add(key); fn(); } };
    const blood = (x, y, n, ang, spread, sp) => {
      for (let i = 0; i < n; i++) {
        const a = ang + (Math.random() - 0.5) * spread, s = sp * (0.5 + Math.random());
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 600 + Math.random() * 500, age: 0, c: Math.random() < 0.5 ? '#8a0d0d' : '#b01a1a', r: Math.random() < 0.3 ? 3 : 2 });
      }
    };
    const floorY = H / 2 + 46;     // a figurák talppontja
    const vx0 = W / 2 + 40;        // az áldozat helye
    let last = start, shake = 0, flash = 0;
    const slashes = [];

    // Egy képkocka egy lapról, nagyítva, a talppontjához igazítva; opcionális forgatás és vágás.
    function sprite(sheet, dir, f, x, y, rot, crop) {
      const [cy, ch] = crop || [0, CHH];
      g.save();
      g.translate(Math.round(x), Math.round(y));
      if (rot) g.rotate(rot);
      g.drawImage(sheet, f * CW, dir * CHH + cy, CW, ch, -CW * S / 2, (-CHH + cy) * S, CW * S, ch * S);
      g.restore();
    }

    function frame(now) {
      if (opts.at != null) now = start + opts.at;        // tesztekhez: egy adott pillanat állóképe
      const t = now - start, dt = opts.at != null ? 16 : Math.min(50, now - last);
      last = now;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      // Háttér: elsötétül, középen vörös sáv (mint egy színpad)
      const inK = Math.min(1, t / 220), outK = t > DUR - 450 ? Math.max(0, (DUR - t) / 450) : 1;
      g.fillStyle = 'rgba(0,0,0,' + (0.82 * inK) + ')';
      g.fillRect(0, 0, W, H);
      const bandH = 120 * inK;
      const grd = g.createLinearGradient(0, H / 2 - bandH / 2, 0, H / 2 + bandH / 2);
      grd.addColorStop(0, '#1a0606'); grd.addColorStop(0.5, '#4a0d0d'); grd.addColorStop(1, '#1a0606');
      g.fillStyle = grd;
      g.fillRect(0, H / 2 - bandH / 2, W, bandH);
      g.fillStyle = '#2a0808'; g.fillRect(0, floorY - 2, W, 3);
      if (shake > 0) { g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake = Math.max(0, shake - dt * 0.03); }

      // A farkas: berohan balról, aztán ráugrik
      const HIT = 520;
      let wx, wy = floorY, wf = Math.floor(t / 90) % 3;
      if (t < 360) wx = -40 + (vx0 - 70 + 40) * (t / 360);
      else if (t < HIT) { const k = (t - 360) / (HIT - 360); wx = vx0 - 70 + 46 * k; wy = floorY - Math.sin(k * Math.PI) * 30; wf = 1; }
      else wx = vx0 - (v === 2 ? 34 : 24) + (v === 2 && t < 1150 ? Math.sin(t / 40) * 4 : 0);
      once('growl', t - 150, () => SND.play('growl'));

      // Az áldozat
      let rot = 0, bx = vx0, by = floorY, headless = false;
      if (t >= HIT) {
        once('hit', 0, () => { flash = 1; shake = 10; SND.play('clawswipe'); SND.play('scream'); });
        if (v === 0) {
          // Fejleharapás: a fej leválik, elrepül, a nyakból vér spriccel
          headless = true;
          if (t < HIT + 700) blood(bx, by - 11 * S, 2, -Math.PI / 2 + 0.25, 0.6, 0.12);
          if (t > HIT + 380) rot = Math.min(1, (t - HIT - 380) / 260) * Math.PI / 2;
          const k = (t - HIT) / 650;
          if (k < 1.4) {
            const hx = bx + 30 + k * 90, hy = by - 11 * S - 40 * Math.sin(Math.min(1, k) * Math.PI) + (k > 1 ? (k - 1) * 200 : 0);
            sprite(human, 1, 0, hx, hy + 11 * S, k * 9, [0, 11]);
          }
          once('thud', t - HIT - 640, () => SND.play('thud'));
        } else if (v === 1) {
          // Szétmarcangolás: három nagy karomnyom, minden csapásra rándul
          [0, 170, 340].forEach((d, i) => once('s' + i, t - HIT - d, () => {
            slashes.push({ t: now, off: i * 14 - 14 });
            blood(bx - 6, by - 50, 14, Math.PI * 0.1 + (i - 1) * 0.5, 1, 0.16);
            shake = 8; if (i) SND.play('clawswipe');
          }));
          const jerk = t < HIT + 450 ? Math.sin((t - HIT) / 30) * 3 : 0;
          bx += jerk + Math.max(0, Math.min(1, (t - HIT - 450) / 250)) * 26;
          if (t > HIT + 450) rot = Math.min(1, (t - HIT - 450) / 250) * Math.PI / 2;
          once('thud', t - HIT - 700, () => SND.play('thud'));
        } else {
          // Torokharapás: megrázza, aztán félredobja
          if (t < HIT + 620) { rot = Math.sin((t - HIT) / 55) * 0.45; if (Math.random() < 0.4) blood(bx - 8, by - 44, 2, Math.PI, 2, 0.12); shake = Math.max(shake, 4); }
          else {
            const k = Math.min(1, (t - HIT - 620) / 300);
            bx += k * 46; by -= Math.sin(k * Math.PI) * 26; rot = k * Math.PI / 2;
            once('thr', 0, () => blood(bx, by - 40, 18, -0.3, 1.2, 0.2));
            once('thud', t - HIT - 920, () => SND.play('thud'));
          }
        }
      }
      // A forgatás a talppont körül: ledőlve a test a földön fekszik. Torokharapásnál a farkas
      // mögötte van (a fogai közt rázza), különben elöl (ráharap, rácsap).
      const drawVictim = () => {
        if (headless) sprite(human, 1, 0, bx, by, rot, [11, CHH - 11]);
        else sprite(human, 1, t >= HIT ? 0 : Math.floor(t / 140) % 2, bx, by, rot);
      };
      const drawWolf = () => sprite(wolfSheet, 2, wf, wx, wy, t >= HIT && v === 2 && t < HIT + 620 ? rot * 0.3 : 0);
      if (v === 2) { drawWolf(); drawVictim(); } else { drawVictim(); drawWolf(); }

      // Karomnyomok
      for (const s of slashes) {
        const a = Math.max(0, 1 - (now - s.t) / 700);
        g.strokeStyle = 'rgba(255,60,50,' + a + ')'; g.lineWidth = 3;
        for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(bx - 40 + i * 12 + s.off, by - 95); g.lineTo(bx + 10 + i * 12 + s.off, by - 20); g.stroke(); }
      }
      // Vér
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.age += dt; p.vy += 0.0006 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > floorY) { p.y = floorY; p.vx *= 0.5; p.vy = 0; }
        if (p.age > p.life + 900) { parts.splice(i, 1); continue; }
        g.fillStyle = p.c; g.fillRect(Math.round(p.x), Math.round(p.y), p.r, p.r);
      }
      if (opts.at != null) flash = 0;                    // az állóképen ne villanjon
      if (flash > 0) { g.fillStyle = 'rgba(255,255,255,' + flash * 0.8 + ')'; g.fillRect(-20, -20, W + 40, H + 40); flash = Math.max(0, flash - dt / 120); }
      cv.style.opacity = String(outK);
      if (opts.at != null) { running = null; return; }
      if (t < DUR) running = requestAnimationFrame(frame);
      else { cv.hidden = true; cv.style.opacity = '1'; running = null; if (opts.onEnd) opts.onEnd(); }
    }
    running = requestAnimationFrame(frame);
  }

  window.FALU_KILLCUT = { play, busy: () => !!running };
})();
