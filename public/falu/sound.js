/* A 2D falu hangjai — WebAudióval, kódból generálva, külső hangfájl nélkül.
   A helyhez kötött hangok a távolsággal halkulnak, és arról az oldalról szólnak, amerről jönnek. */
(function (root) {
  'use strict';

  const KEY = 'falu-sound';
  let ac = null, master = null, noiseBuf = null;
  let enabled = localStorage.getItem(KEY) !== '0';

  function audio() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.5;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  // A böngésző csak felhasználói mozdulat után enged hangot.
  for (const ev of ['keydown', 'pointerdown']) window.addEventListener(ev, () => { if (enabled) audio(); }, { passive: true });

  function noise() {
    if (!noiseBuf) {
      const len = ac.sampleRate * 2;
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  /** Kimenet hangerővel, sztereó iránnyal; a falon át szűrődő hang tompább. */
  function output(vol, pan, muffled) {
    const g = ac.createGain();
    g.gain.value = vol;
    let last = g;
    if (muffled) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 700;
      last.connect(f);
      last = f;
    }
    if (ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = pan;
      last.connect(p);
      last = p;
    }
    last.connect(master);
    return g;
  }

  function env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  function tone(type, freq, t, dur, dest, peak, a, endFreq) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + (a || 0.01) + dur);
    const g = ac.createGain();
    env(g, t, a || 0.01, dur, peak);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + (a || 0.01) + dur + 0.05);
    return o;
  }

  function burst(t, dur, dest, opt) {
    opt = opt || {};
    const s = ac.createBufferSource();
    s.buffer = noise();
    const f = ac.createBiquadFilter();
    f.type = opt.type || 'lowpass';
    f.frequency.setValueAtTime(opt.freq || 800, t);
    if (opt.endFreq) f.frequency.exponentialRampToValueAtTime(opt.endFreq, t + dur);
    f.Q.value = opt.q || 1;
    const g = ac.createGain();
    env(g, t, opt.a || 0.005, dur, opt.peak || 0.6);
    s.connect(f);
    f.connect(g);
    g.connect(dest);
    s.start(t, Math.random());
    s.stop(t + (opt.a || 0.005) + dur + 0.05);
  }

  function vibrato(o, t, rate, depth, dur) {
    const l = ac.createOscillator();
    const lg = ac.createGain();
    l.frequency.value = rate;
    lg.gain.value = depth;
    l.connect(lg);
    lg.connect(o.frequency);
    l.start(t);
    l.stop(t + dur);
  }

  const SOUNDS = {
    /** Templomharang: gyűlés a főtéren. */
    bell({ t, out }) {
      for (let i = 0; i < 3; i++) {
        for (const [m, v] of [[1, 0.45], [2.76, 0.16], [5.4, 0.07], [0.5, 0.2]]) tone('sine', 196 * m, t + i * 1.1, 2.4, out, v, 0.005);
      }
    },
    /** Lélekharang: valaki meghalt. */
    toll({ t, out }) {
      for (const [m, v] of [[1, 0.4], [2.4, 0.14], [0.5, 0.25]]) tone('sine', 110 * m, t, 3.5, out, v, 0.01);
    },
    knock({ t, out }) {
      for (let i = 0; i < 3; i++) {
        burst(t + i * 0.22, 0.12, out, { freq: 180, peak: 0.9 });
        tone('sine', 75, t + i * 0.22, 0.12, out, 0.6, 0.005, 45);
      }
    },
    crash({ t, out }) {
      burst(t, 0.6, out, { type: 'bandpass', freq: 900, q: 0.7, peak: 0.9 });
      burst(t + 0.04, 0.45, out, { freq: 260, peak: 0.8 });
      for (let i = 0; i < 5; i++) burst(t + 0.1 + i * 0.07, 0.06, out, { type: 'highpass', freq: 2500, peak: 0.3 });
    },
    scream({ t, out }) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(620, t);
      o.frequency.linearRampToValueAtTime(1080, t + 0.25);
      o.frequency.linearRampToValueAtTime(680, t + 0.95);
      vibrato(o, t, 11, 28, 1.1);
      const f = ac.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 2.2;
      const g = ac.createGain();
      env(g, t, 0.05, 0.9, 0.3);
      o.connect(f); f.connect(g); g.connect(out);
      o.start(t); o.stop(t + 1.1);
    },
    howl({ t, out }) {
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(270, t);
      o.frequency.exponentialRampToValueAtTime(560, t + 0.8);
      o.frequency.linearRampToValueAtTime(520, t + 1.8);
      o.frequency.exponentialRampToValueAtTime(320, t + 2.7);
      vibrato(o, t, 5, 9, 2.9);
      const g = ac.createGain();
      env(g, t, 0.45, 2.3, 0.28);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 2.9);
    },
    growl({ t, out }) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(95, t);
      o.frequency.linearRampToValueAtTime(65, t + 1.3);
      vibrato(o, t, 17, 12, 1.4);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 380;
      const g = ac.createGain();
      env(g, t, 0.15, 1.15, 0.5);
      o.connect(f); f.connect(g); g.connect(out);
      o.start(t); o.stop(t + 1.4);
      burst(t, 1.2, out, { freq: 220, peak: 0.25, a: 0.2 });
    },
    slash({ t, out }) {
      burst(t, 0.18, out, { type: 'highpass', freq: 6000, endFreq: 1200, peak: 0.6 });
      burst(t + 0.09, 0.16, out, { type: 'highpass', freq: 5000, endFreq: 1000, peak: 0.5 });
      tone('sine', 110, t + 0.05, 0.2, out, 0.5, 0.005, 50);
    },
    snap({ t, out }) {
      burst(t, 0.05, out, { type: 'highpass', freq: 3000, peak: 0.9 });
      tone('square', 1400, t, 0.25, out, 0.12);
      tone('square', 1870, t, 0.3, out, 0.08);
    },
    hammer({ t, out }) {
      for (let i = 0; i < 3; i++) {
        tone('triangle', 420, t + i * 0.28, 0.06, out, 0.4, 0.002);
        burst(t + i * 0.28, 0.05, out, { type: 'bandpass', freq: 1600, peak: 0.5 });
      }
    },
    heal({ t, out }) { [523, 659, 784, 1047].forEach((f, i) => tone('sine', f, t + i * 0.09, 0.6, out, 0.22)); },
    poison({ t, out }) { for (let i = 0; i < 8; i++) tone('sine', 200 + Math.random() * 300, t + i * 0.08, 0.08, out, 0.2, 0.005, 600); },
    chime({ t, out }) { tone('sine', 880, t, 0.5, out, 0.18); tone('sine', 1320, t + 0.12, 0.7, out, 0.16); },
    fizzle({ t, out }) { burst(t, 0.5, out, { type: 'highpass', freq: 5000, endFreq: 800, peak: 0.3 }); },
    /** Eső: halk, sűrű sistergés (kb. 2 mp-enként újraindul, így folyamatosnak hat). */
    rain({ t, out }) {
      burst(t, 2.3, out, { type: 'highpass', freq: 2600, peak: 0.045, a: 0.4 });
      burst(t, 2.3, out, { type: 'bandpass', freq: 900, q: 0.6, peak: 0.02, a: 0.4 });
    },
    /** Bújócska: a bújó kiált — „ku-kucs!” (két hangú füttyszó, mint a kakukk). */
    cuckoo({ t, out }) {
      tone('sine', 784, t, 0.22, out, 0.34, 0.02, 760); tone('triangle', 784, t, 0.22, out, 0.08, 0.02, 760);
      tone('sine', 622, t + 0.3, 0.32, out, 0.34, 0.02, 600); tone('triangle', 622, t + 0.3, 0.32, out, 0.08, 0.02, 600);
    },
    owl({ t, out }) {
      tone('sine', 390, t, 0.3, out, 0.22, 0.08, 340);
      tone('sine', 390, t + 0.55, 0.55, out, 0.22, 0.08, 330);
    },
    birds({ t, out }) {
      for (let i = 0; i < 5; i++) tone('sine', 2400 + Math.random() * 800, t + Math.random() * 1.2, 0.07, out, 0.06, 0.01, 4200);
    },
    waves({ t, out }) { burst(t, 1.9, out, { type: 'lowpass', freq: 500, endFreq: 260, peak: 0.16, a: 0.9 }); burst(t + 0.6, 1.4, out, { type: 'bandpass', freq: 1400, endFreq: 700, q: 0.7, peak: 0.05, a: 0.5 }); },
    frog({ t, out }) { for (let i = 0; i < 2; i++) tone('square', 110 + Math.random() * 30, t + i * 0.16, 0.09, out, 0.12, 0.005, 70); },
    cricket({ t, out }) { for (let i = 0; i < 3; i++) tone('sine', 4300, t + i * 0.06, 0.025, out, 0.035, 0.005); },
    door({ t, out }) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, t);
      o.frequency.linearRampToValueAtTime(190, t + 0.35);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 900;
      const g = ac.createGain();
      env(g, t, 0.05, 0.35, 0.08);
      o.connect(f); f.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.45);
      burst(t + 0.4, 0.1, out, { freq: 200, peak: 0.5 });
    },
    tick({ t, out }) { tone('square', 1200, t, 0.03, out, 0.06, 0.002); },
    crack({ t, out }) { burst(t, 0.07, out, { type: 'highpass', freq: 2500, peak: 0.5 }); burst(t + 0.09, 0.05, out, { type: 'bandpass', freq: 1800, q: 2, peak: 0.4 }); },
    heartbeat({ t, out }) {
      tone('sine', 62, t, 0.12, out, 0.7, 0.01, 45);
      tone('sine', 58, t + 0.24, 0.15, out, 0.5, 0.01, 42);
    },
    smoke({ t, out }) { burst(t, 0.5, out, { freq: 600, peak: 0.25, a: 0.1 }); },
    stomach({ t, out }) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(70, t);
      o.frequency.linearRampToValueAtTime(110, t + 0.4);
      o.frequency.linearRampToValueAtTime(55, t + 0.9);
      vibrato(o, t, 23, 18, 1);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 260;
      const g = ac.createGain();
      env(g, t, 0.1, 0.8, 0.45);
      o.connect(f); f.connect(g); g.connect(out);
      o.start(t); o.stop(t + 1);
    },
    water({ t, out }) {
      burst(t, 1.2, out, { type: 'bandpass', freq: 1800, q: 0.8, peak: 0.25, a: 0.1 });
      for (let i = 0; i < 6; i++) tone('sine', 500 + Math.random() * 500, t + Math.random() * 1.1, 0.05, out, 0.08, 0.005, 1200);
    },
    rustle({ t, out }) { for (let i = 0; i < 4; i++) burst(t + i * 0.09, 0.08, out, { type: 'highpass', freq: 3000, peak: 0.2 }); },
    chop({ t, out }) {
      burst(t, 0.08, out, { type: 'bandpass', freq: 900, peak: 0.9 });
      tone('triangle', 180, t, 0.12, out, 0.5, 0.002, 90);
    },
    // felszedett arany
    coin({ t, out }) { tone('square', 988, t, 0.05, out, 0.06, 0.002); tone('square', 1319, t + 0.06, 0.12, out, 0.06, 0.002); },
    // a kandallóban pattogó fa
    crackle({ t, out }) {
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) burst(t + Math.random() * 0.25, 0.012, out, { type: 'highpass', freq: 2500 + Math.random() * 2500, peak: 0.08 + Math.random() * 0.1 });
      burst(t, 0.4, out, { type: 'lowpass', freq: 500, peak: 0.03, a: 0.1 });
    },
    fire({ t, out }) {
      burst(t, 0.9, out, { freq: 500, peak: 0.25, a: 0.2 });
      for (let i = 0; i < 10; i++) burst(t + Math.random() * 0.9, 0.02, out, { type: 'highpass', freq: 4000, peak: 0.3 });
    },
    eat({ t, out }) { for (let i = 0; i < 3; i++) burst(t + i * 0.16, 0.07, out, { type: 'bandpass', freq: 2200, q: 1.5, peak: 0.4 }); },
    drink({ t, out }) { for (let i = 0; i < 3; i++) tone('sine', 300, t + i * 0.22, 0.1, out, 0.25, 0.01, 520); },
    cast({ t, out }) { tone('sine', 900, t, 0.08, out, 0.15, 0.005, 400); burst(t + 0.25, 0.15, out, { type: 'bandpass', freq: 1200, peak: 0.3 }); },
    bite({ t, out }) {
      for (let i = 0; i < 2; i++) tone('sine', 700, t + i * 0.12, 0.06, out, 0.3, 0.003, 300);
      tone('square', 1500, t + 0.3, 0.12, out, 0.08);
    },
    splash({ t, out }) {
      burst(t, 0.4, out, { type: 'bandpass', freq: 1400, q: 0.6, peak: 0.6 });
      for (let i = 0; i < 5; i++) tone('sine', 800 + Math.random() * 800, t + 0.1 + Math.random() * 0.4, 0.04, out, 0.1, 0.003, 2000);
    },
    thunder({ t, out }) {
      burst(t, 0.15, out, { type: 'highpass', freq: 1500, peak: 0.5 });
      burst(t + 0.05, 2.2, out, { freq: 140, peak: 0.9, a: 0.08 });
      burst(t + 0.4, 1.6, out, { freq: 90, peak: 0.6, a: 0.2 });
    },
    fanfare({ t, out }) { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('square', f, t + i * 0.12, 0.12, out, 0.08)); },
    /* ---- lépések: a talaj szerint ---- */
    step_grass({ t, out }) { burst(t, 0.05, out, { freq: 380, peak: 0.16 }); },
    step_dirt({ t, out }) { burst(t, 0.045, out, { type: 'bandpass', freq: 900, q: 1.2, peak: 0.16 }); burst(t + 0.01, 0.02, out, { type: 'highpass', freq: 3500, peak: 0.05 }); },
    step_stone({ t, out }) { tone('triangle', 260 + Math.random() * 60, t, 0.025, out, 0.1, 0.002); burst(t, 0.025, out, { type: 'bandpass', freq: 2200, q: 2, peak: 0.1 }); },
    step_snow({ t, out }) { burst(t, 0.09, out, { type: 'bandpass', freq: 1400, endFreq: 2600, q: 2.5, peak: 0.2 }); },
    step_sand({ t, out }) { burst(t, 0.07, out, { freq: 700, peak: 0.08, a: 0.01 }); },
    step_wood({ t, out }) { tone('triangle', 170 + Math.random() * 30, t, 0.05, out, 0.18, 0.002, 120); burst(t, 0.03, out, { type: 'bandpass', freq: 800, peak: 0.08 }); },
    step_wolf({ t, out }) { tone('sine', 75, t, 0.07, out, 0.35, 0.003, 50); burst(t, 0.05, out, { freq: 300, peak: 0.12 }); },

    /* ---- egyéb effektek ---- */
    blip({ t, out }) { tone('sine', 620 + Math.random() * 120, t, 0.05, out, 0.06, 0.003); },
    click({ t, out }) { tone('square', 900, t, 0.015, out, 0.04, 0.001); },
    shot({ t, out }) { burst(t, 0.06, out, { type: 'highpass', freq: 1200, peak: 0.9 }); burst(t, 0.8, out, { freq: 300, peak: 0.7, a: 0.005 }); tone('sine', 90, t, 0.25, out, 0.6, 0.002, 40); },
    witchAlert({ t, out }) {
      const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(220, t + 1.2);
      vibrato(o, t, 6, 12, 1.3);
      const g = ac.createGain(); env(g, t, 0.2, 1, 0.18); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.3);
      tone('sine', 495, t + 0.1, 0.9, out, 0.08, 0.2, 330);
    },
    gasp({ t, out }) { burst(t, 0.25, out, { type: 'bandpass', freq: 1800, endFreq: 900, q: 1.5, peak: 0.25, a: 0.02 }); },
    sleep({ t, out }) { burst(t, 0.9, out, { type: 'bandpass', freq: 700, endFreq: 400, q: 1, peak: 0.12, a: 0.3 }); },
    whoosh({ t, out }) { burst(t, 0.35, out, { type: 'bandpass', freq: 400, endFreq: 3000, q: 1, peak: 0.25, a: 0.1 }); },
    victory({ t, out }) { [523, 659, 784, 1047, 1047, 1319].forEach((f, i) => tone('triangle', f, t + i * 0.13, i === 5 ? 0.6 : 0.14, out, 0.16)); },
    defeat({ t, out }) { [392, 349, 311, 262].forEach((f, i) => tone('triangle', f, t + i * 0.28, 0.35, out, 0.14, 0.02)); },
    creak({ t, out }) {
      const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(220, t + 0.25); o.frequency.linearRampToValueAtTime(160, t + 0.5);
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
      const g = ac.createGain(); env(g, t, 0.05, 0.5, 0.12); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.6);
    },
    lantern({ t, out }) { tone('square', 1400, t, 0.02, out, 0.05, 0.001); burst(t + 0.03, 0.25, out, { type: 'bandpass', freq: 1200, q: 0.8, peak: 0.1, a: 0.05 }); },
    setTrap({ t, out }) { tone('square', 700, t, 0.03, out, 0.08, 0.001); tone('square', 520, t + 0.08, 0.04, out, 0.1, 0.001); },
    ghost({ t, out }) { tone('sine', 660, t, 1.6, out, 0.07, 0.4, 330); tone('sine', 667, t, 1.6, out, 0.06, 0.4, 336); },
    warn({ t, out }) { tone('triangle', 440, t, 0.1, out, 0.1); tone('triangle', 349, t + 0.14, 0.18, out, 0.1); },
    ping({ t, out }) { tone('sine', 988, t, 0.12, out, 0.18, 0.005); tone('sine', 1319, t + 0.1, 0.18, out, 0.16, 0.005); },
    alarm({ t, out }) { for (let i = 0; i < 3; i++) tone('square', i % 2 ? 660 : 880, t + i * 0.14, 0.1, out, 0.07, 0.005); },
    hit({ t, out }) {
      tone('triangle', 420, t, 0.06, out, 0.4, 0.002);
      burst(t, 0.05, out, { type: 'bandpass', freq: 1600, peak: 0.5 });
    },
    /* ---- Túlélőverseny ---- */
    // suhintás: rövid, süvítő légáram (a kard mélyebb és hosszabb, a kés éles és rövid)
    swing({ t, out }) { burst(t, 0.16, out, { type: 'bandpass', freq: 700, endFreq: 2600, q: 1.4, peak: 0.32, a: 0.02 }); },
    swingHeavy({ t, out }) { burst(t, 0.22, out, { type: 'bandpass', freq: 420, endFreq: 1800, q: 1.2, peak: 0.4, a: 0.03 }); tone('sine', 140, t, 0.12, out, 0.08, 0.02, 90); },
    swingLight({ t, out }) { burst(t, 0.09, out, { type: 'bandpass', freq: 1800, endFreq: 4200, q: 2, peak: 0.24, a: 0.01 }); },
    // találat: tompa puffanás + csattanás; pengével éles vágás
    punch({ t, out }) { tone('sine', 120, t, 0.08, out, 0.5, 0.002, 60); burst(t, 0.06, out, { freq: 500, peak: 0.45, a: 0.002 }); },
    cut({ t, out }) { burst(t, 0.05, out, { type: 'highpass', freq: 2600, peak: 0.5, a: 0.001 }); tone('sine', 150, t, 0.1, out, 0.45, 0.002, 70); burst(t + 0.01, 0.12, out, { freq: 800, peak: 0.3 }); },
    hurt({ t, out }) { tone('sawtooth', 240, t, 0.1, out, 0.07, 0.01, 150); },
    // pajzs: fémes csengés (vaspajzs) / fakopogás
    clang({ t, out }) {
      [1240, 1870, 2630].forEach((f, i) => tone('triangle', f, t, 0.35 - i * 0.08, out, 0.12 - i * 0.03, 0.002));
      burst(t, 0.05, out, { type: 'highpass', freq: 3000, peak: 0.5, a: 0.001 });
    },
    thock({ t, out }) { tone('triangle', 260, t, 0.08, out, 0.4, 0.002, 140); burst(t, 0.05, out, { type: 'bandpass', freq: 900, q: 2, peak: 0.4 }); },
    splinter({ t, out }) { for (let i = 0; i < 5; i++) burst(t + i * 0.03, 0.05, out, { type: 'bandpass', freq: 1500 + Math.random() * 1500, q: 2, peak: 0.35 }); tone('triangle', 180, t, 0.15, out, 0.3, 0.002, 80); },
    // íj: a húr megfeszül (nyikorgás), elengedve pendül
    bowDraw({ t, out }) { tone('triangle', 180, t, 0.5, out, 0.05, 0.15, 260); burst(t, 0.45, out, { type: 'bandpass', freq: 1200, q: 4, peak: 0.05, a: 0.2 }); },
    twang({ t, out }) { tone('triangle', 330, t, 0.22, out, 0.3, 0.002, 180); burst(t, 0.12, out, { type: 'bandpass', freq: 2200, endFreq: 600, q: 1, peak: 0.25, a: 0.002 }); },
    thunk({ t, out }) { tone('sine', 210, t, 0.06, out, 0.4, 0.002, 120); burst(t, 0.04, out, { type: 'bandpass', freq: 1300, q: 2, peak: 0.35 }); },
    // láda nyílik (zsanér + fa koppanás), holmi felvétele, felöltözés
    chestOpen({ t, out }) {
      tone('triangle', 300, t, 0.25, out, 0.06, 0.05, 520); burst(t + 0.05, 0.2, out, { type: 'bandpass', freq: 1500, q: 5, peak: 0.08, a: 0.06 });
      tone('triangle', 160, t + 0.32, 0.08, out, 0.4, 0.002, 90); burst(t + 0.32, 0.06, out, { freq: 500, peak: 0.3 });
    },
    pickup({ t, out }) { tone('square', 660, t, 0.04, out, 0.05, 0.002); tone('square', 990, t + 0.05, 0.06, out, 0.05, 0.002); },
    equip({ t, out }) { for (let i = 0; i < 3; i++) tone('triangle', 1500 + i * 400, t + i * 0.045, 0.08, out, 0.06, 0.002); burst(t, 0.1, out, { type: 'highpass', freq: 4000, peak: 0.12 }); },
    ko({ t, out }) { tone('sine', 220, t, 0.5, out, 0.25, 0.01, 60); burst(t, 0.3, out, { freq: 300, peak: 0.5 }); tone('sine', 70, t + 0.2, 0.3, out, 0.5, 0.004, 40); },
    /* ---- Vadászat 3D ---- */
    // nehéz puskalövés: éles csattanás + mély dörej + zajfarok + visszhang a házfalakról (~180 ms)
    gunshot3d({ t, out }) {
      burst(t, 0.025, out, { type: 'highpass', freq: 2800, peak: 1, a: 0.001 });
      burst(t, 0.1, out, { type: 'bandpass', freq: 1500, q: 0.7, peak: 0.85, a: 0.002 });
      tone('sine', 130, t, 0.24, out, 0.95, 0.003, 36);
      tone('triangle', 72, t + 0.005, 0.38, out, 0.6, 0.004, 30);
      burst(t + 0.004, 0.75, out, { freq: 1100, endFreq: 160, peak: 0.6, a: 0.004 });
      burst(t + 0.18, 0.07, out, { type: 'bandpass', freq: 1000, q: 0.8, peak: 0.3, a: 0.003 });
      burst(t + 0.18, 0.55, out, { freq: 520, endFreq: 110, peak: 0.24, a: 0.01 });
      tone('sine', 95, t + 0.18, 0.2, out, 0.25, 0.006, 40);
      burst(t + 0.43, 0.45, out, { freq: 340, endFreq: 90, peak: 0.1, a: 0.02 });
    },
    // kiugró sárgaréz hüvely csilingel a földön
    shell({ t, out }) {
      [[0, 0.16], [0.12, 0.1], [0.2, 0.06]].forEach(([d, v]) => {
        const f = 3300 + Math.random() * 900;
        tone('sine', f, t + d, 0.09, out, v, 0.001);
        tone('sine', f * 1.51, t + d, 0.05, out, v * 0.5, 0.001);
        burst(t + d, 0.012, out, { type: 'highpass', freq: 5000, peak: v * 0.8 });
      });
    },
    // závár: nyitás és zárás, két mechanikus kattanás
    reload({ t, out }) {
      burst(t, 0.022, out, { type: 'bandpass', freq: 2600, q: 2, peak: 0.7, a: 0.001 });
      tone('square', 1700, t, 0.018, out, 0.06, 0.001);
      tone('triangle', 320, t, 0.04, out, 0.3, 0.002, 200);
      burst(t + 0.06, 0.16, out, { type: 'bandpass', freq: 1400, endFreq: 2600, q: 1.5, peak: 0.12, a: 0.02 });
      burst(t + 0.36, 0.03, out, { type: 'bandpass', freq: 2000, q: 2, peak: 0.9, a: 0.001 });
      tone('square', 1300, t + 0.36, 0.02, out, 0.07, 0.001);
      tone('triangle', 260, t + 0.36, 0.06, out, 0.4, 0.002, 150);
    },
    // közel elsüvítő golyó
    whizz({ t, out }) {
      burst(t, 0.2, out, { type: 'bandpass', freq: 4200, endFreq: 700, q: 3, peak: 0.55, a: 0.03 });
      tone('sine', 2400, t, 0.16, out, 0.05, 0.03, 900);
    },
    // gellert kapott golyó: szikra + „pjúú”
    ricochet({ t, out }) {
      burst(t, 0.03, out, { type: 'highpass', freq: 3000, peak: 0.7, a: 0.001 });
      const o = tone('sine', 3100, t + 0.01, 0.42, out, 0.16, 0.004, 1150);
      vibrato(o, t, 34, 90, 0.5);
      tone('triangle', 4600, t + 0.01, 0.2, out, 0.05, 0.003, 2400);
    },
    // karomcsapás: suhintás + húsba vágó ütés
    clawswipe({ t, out }) {
      burst(t, 0.13, out, { type: 'bandpass', freq: 700, endFreq: 3800, q: 1.2, peak: 0.5, a: 0.04 });
      burst(t + 0.11, 0.1, out, { freq: 650, peak: 0.9, a: 0.002 });
      burst(t + 0.11, 0.07, out, { type: 'bandpass', freq: 1300, q: 1.4, peak: 0.45, a: 0.002 });
      tone('sine', 150, t + 0.11, 0.16, out, 0.7, 0.003, 55);
      burst(t + 0.15, 0.2, out, { type: 'highpass', freq: 4500, endFreq: 1500, peak: 0.18, a: 0.01 });
    },
    // átváltozás: emelkedő morgás csontroppanásokkal, a végén rövid üvöltés (~1,8 s)
    transform3d({ t, out }) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(1100, t + 1.0);
      f.connect(out);
      const g = tone('sawtooth', 62, t, 1.05, f, 0.55, 0.25, 125);
      vibrato(g, t, 18, 10, 1.3);
      burst(t, 1.1, out, { freq: 260, peak: 0.22, a: 0.3 });
      [0.18, 0.34, 0.47, 0.62, 0.71, 0.86].forEach(d => {
        const dd = d + Math.random() * 0.04;
        burst(t + dd, 0.018, out, { type: 'highpass', freq: 2200 + Math.random() * 1500, peak: 0.55, a: 0.001 });
        tone('triangle', 240 + Math.random() * 120, t + dd, 0.03, out, 0.25, 0.001, 120);
      });
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(260, t + 0.95);
      o.frequency.exponentialRampToValueAtTime(580, t + 1.3);
      o.frequency.linearRampToValueAtTime(540, t + 1.55);
      o.frequency.exponentialRampToValueAtTime(330, t + 1.82);
      vibrato(o, t + 0.95, 5.5, 10, 0.9);
      const hg = ac.createGain();   // kitartott üvöltés: fel, kitart, lecseng
      hg.gain.setValueAtTime(0.0001, t + 0.95);
      hg.gain.exponentialRampToValueAtTime(0.32, t + 1.15);
      hg.gain.linearRampToValueAtTime(0.26, t + 1.6);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 1.84);
      o.connect(hg); hg.connect(out);
      o.start(t + 0.95); o.stop(t + 1.85);
    },
    // test zuhan a földre
    thud({ t, out }) {
      tone('sine', 88, t, 0.24, out, 0.9, 0.004, 38);
      burst(t, 0.2, out, { freq: 260, peak: 0.8, a: 0.003 });
      burst(t, 0.06, out, { type: 'bandpass', freq: 700, peak: 0.3, a: 0.002 });
      tone('sine', 70, t + 0.13, 0.12, out, 0.4, 0.004, 40);
      burst(t + 0.13, 0.1, out, { freq: 220, peak: 0.35, a: 0.003 });
    },
    rope({ t, out }) {
      for (let i = 0; i < 2; i++) {
        const o = ac.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(160, t + i * 0.7);
        o.frequency.linearRampToValueAtTime(230, t + i * 0.7 + 0.4);
        const g = ac.createGain();
        env(g, t + i * 0.7, 0.1, 0.35, 0.06);
        o.connect(g); g.connect(out);
        o.start(t + i * 0.7); o.stop(t + i * 0.7 + 0.5);
      }
    }
  };

  /**
   * Lejátszik egy hangot. opts: { dx, dy } (a hallgatótól mért eltolás képpontban),
   * range (ekkora távolságban már nem hallani), muffled (falon át), vol.
   */
  function play(name, opts) {
    opts = opts || {};
    if (!enabled || !SOUNDS[name] || !audio()) return;
    let vol = opts.vol == null ? 1 : opts.vol;
    let pan = 0;
    if (opts.dx != null) {
      const d = Math.hypot(opts.dx, opts.dy || 0);
      const k = 1 - d / (opts.range || 260);
      if (k <= 0.03) return;
      vol *= 0.15 + 0.85 * k * k;
      pan = Math.max(-0.9, Math.min(0.9, opts.dx / 140));
    }
    if (opts.muffled) vol *= 0.6;
    SOUNDS[name]({ t: ac.currentTime + 0.01, out: output(vol, pan, !!opts.muffled) });
  }

  function toggle() {
    enabled = !enabled;
    localStorage.setItem(KEY, enabled ? '1' : '0');
    if (enabled) audio();
    return enabled;
  }

  /** A közös hangkörnyezet (a zenének). peek: ne hozza létre, ha még nincs. */
  function context(peek) { return peek ? ac : enabled ? audio() : null; }

  root.FALU_SOUND = { play, toggle, isOn: () => enabled, context, has: name => !!SOUNDS[name] };
})(typeof self !== 'undefined' ? self : this);
