/* A 2D falu zenéje — WebAudióval, kódból komponálva, hangfájl nélkül.
   Minden térképnek saját hangszerelése és hangneme van. Nappal nyugodt dallam szól,
   éjjel moll, lüktető basszus és szívdobbanás — annál feszültebb, minél mélyebb az éj
   (telihold, vihar és haldoklás még rá is tesz). A szavazás alatt dobok szólnak. */
(function (root) {
  'use strict';

  const KEY = 'falu-music';
  let on = localStorage.getItem(KEY) !== '0';
  let ac = null, inp = null, out = null, noiseBuf = null;
  let timer = null, dying = null, nextT = 0, step = 0;
  const S = { map: 'nyar', mode: 'off', tension: 0, event: null };
  let cur = null;          // az éppen szóló anyag (ütemhatáron vált)
  let motif = null, motifMode = null;

  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
    phryg: [0, 1, 3, 5, 7, 8, 10]
  };

  /* Térképenként: alaphang, tempó, nappali és éjjeli hangnem + akkordmenet (skálafokok),
     hangszerek és nappali ütőhangszer. */
  const PROFILES = {
    nyar: { root: 57, bpm: 92, day: { scale: 'major', prog: [0, 3, 4, 0], lead: 'flute', pad: 'strings', bass: 'pluck', perc: 'shaker' },
      night: { scale: 'minor', prog: [0, 5, 3, 4], lead: 'bell', pad: 'dark', bass: 'pulse' } },
    tel: { root: 55, bpm: 72, day: { scale: 'lydian', prog: [0, 1, 4, 0], lead: 'bell', pad: 'strings', bass: 'soft', perc: 'none' },
      night: { scale: 'minor', prog: [0, 5, 6, 4], lead: 'glass', pad: 'dark', bass: 'pulse' } },
    karacsony: { root: 60, bpm: 104, day: { scale: 'major', prog: [0, 5, 3, 4], lead: 'musicbox', pad: 'organSoft', bass: 'pluck', perc: 'sleigh' },
      night: { scale: 'harm', prog: [0, 5, 3, 4], lead: 'musicbox', pad: 'dark', bass: 'pulse' } },
    halloween: { root: 50, bpm: 84, day: { scale: 'harm', prog: [0, 5, 3, 4], lead: 'pizz', pad: 'organ', bass: 'pluck', perc: 'tock' },
      night: { scale: 'phryg', prog: [0, 1, 5, 4], lead: 'glass', pad: 'organ', bass: 'pulse' } },
    strand: { root: 62, bpm: 104, day: { scale: 'mixo', prog: [0, 6, 3, 0], lead: 'marimba', pad: 'strings', bass: 'soft', perc: 'conga' },
      night: { scale: 'dorian', prog: [0, 3, 6, 4], lead: 'marimba', pad: 'dark', bass: 'pulse' } },
    hegy: { root: 52, bpm: 76, day: { scale: 'dorian', prog: [0, 6, 3, 0], lead: 'horn', pad: 'drone', bass: 'soft', perc: 'none' },
      night: { scale: 'phryg', prog: [0, 1, 0, 6], lead: 'horn', pad: 'drone', bass: 'pulse' } }
  };

  /* ------------------------------------------------------------------ hangolás */

  function setup() {
    if (ac) return true;
    ac = window.FALU_SOUND && window.FALU_SOUND.context && window.FALU_SOUND.context();
    if (!ac) return false;
    out = ac.createGain();
    out.gain.value = 0;
    out.connect(ac.destination);
    inp = ac.createGain();
    inp.connect(out);
    // Teremhang: generált lecsengés (konvolúciós zengető)
    const len = Math.floor(ac.sampleRate * 2.6);
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const verb = ac.createConvolver();
    verb.buffer = ir;
    const wet = ac.createGain();
    wet.gain.value = 0.35;
    inp.connect(verb); verb.connect(wet); wet.connect(out);
    return true;
  }

  function noise() {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function envGain(t, a, hold, r, peak) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
    g.connect(inp);
    return g;
  }
  function osc(type, f, t, end, dest, detune) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (detune) o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(end + 0.05);
    return o;
  }
  function lowpass(f, dest, q) {
    const n = ac.createBiquadFilter();
    n.type = 'lowpass'; n.frequency.value = f; n.Q.value = q || 0.7;
    n.connect(dest);
    return n;
  }
  function hit(t, dur, type, freq, peak, q) {
    const s = ac.createBufferSource();
    s.buffer = noise();
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    const g = envGain(t, 0.002, 0, dur, peak);
    s.connect(f); f.connect(g);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  /* ---------------------------------------------------------------- hangszerek */

  const INST = {
    flute(t, f, d, v) {
      const g = envGain(t, 0.06, d * 0.6, d * 0.5 + 0.2, v * 0.16);
      const o = osc('sine', f, t, t + d + 0.3, g);
      const l = ac.createOscillator(), lg = ac.createGain();
      l.frequency.value = 5; lg.gain.value = f * 0.006; l.connect(lg); lg.connect(o.frequency);
      l.start(t + 0.15); l.stop(t + d + 0.35);
      osc('sine', f * 2, t, t + d + 0.3, envGain(t, 0.06, d * 0.4, d * 0.4, v * 0.025));
    },
    bell(t, f, d, v) {
      osc('sine', f, t, t + 2.2, envGain(t, 0.004, 0, 2, v * 0.12));
      osc('sine', f * 2.76, t, t + 0.9, envGain(t, 0.002, 0, 0.8, v * 0.04));
      osc('sine', f * 5.4, t, t + 0.4, envGain(t, 0.002, 0, 0.35, v * 0.02));
    },
    glass(t, f, d, v) {
      osc('sine', f * 2, t, t + 2.5, envGain(t, 0.25, 0.2, 2, v * 0.06));
      osc('sine', f * 2 * 1.006, t, t + 2.5, envGain(t, 0.3, 0.2, 2, v * 0.05));
    },
    musicbox(t, f, d, v) {
      osc('sine', f * 2, t, t + 1.3, envGain(t, 0.002, 0, 1.2, v * 0.1));
      osc('sine', f * 6, t, t + 0.3, envGain(t, 0.001, 0, 0.25, v * 0.025));
    },
    marimba(t, f, d, v) {
      osc('sine', f, t, t + 0.6, envGain(t, 0.003, 0, 0.5, v * 0.16));
      osc('sine', f * 4, t, t + 0.12, envGain(t, 0.002, 0, 0.1, v * 0.05));
    },
    pizz(t, f, d, v) {
      osc('triangle', f, t, t + 0.4, lowpass(1800, envGain(t, 0.003, 0, 0.3, v * 0.2)));
    },
    horn(t, f, d, v) {
      const g = envGain(t, 0.12, d * 0.6, d * 0.6 + 0.3, v * 0.1);
      const lp = lowpass(900, g);
      osc('sawtooth', f, t, t + d + 0.5, lp);
      osc('sawtooth', f, t, t + d + 0.5, lp, 7);
    },
    // akkordtakarók (f: az akkord hangjai)
    strings(t, fs, d, v) {
      for (const f of fs) {
        const lp = lowpass(1100, envGain(t, 0.8, d - 1, 1.6, v * 0.035));
        osc('sawtooth', f, t, t + d + 1, lp, -6);
        osc('sawtooth', f, t, t + d + 1, lp, 6);
      }
    },
    organSoft(t, fs, d, v) {
      for (const f of fs) osc('triangle', f, t, t + d + 0.8, envGain(t, 0.3, d - 0.4, 0.8, v * 0.05));
    },
    organ(t, fs, d, v) {
      for (const f of fs) {
        const lp = lowpass(1300, envGain(t, 0.25, d - 0.4, 0.9, v * 0.03));
        osc('square', f, t, t + d + 1, lp, -5);
        osc('square', f / 2, t, t + d + 1, lp, 4);
      }
    },
    dark(t, fs, d, v) {
      for (const f of fs) {
        const g = envGain(t, 1.4, d - 1.6, 2, v * 0.05);
        const lp = lowpass(520 + S.tension * 500, g, 3);
        osc('sawtooth', f, t, t + d + 2, lp, -9);
        osc('triangle', f, t, t + d + 2, lp, 9);
      }
    },
    drone(t, fs, d, v) {
      const r = fs[0] / 2;
      for (const f of [r, r * 1.5, fs[0]]) {
        const lp = lowpass(700, envGain(t, 1.2, d - 1.2, 1.8, v * 0.045));
        osc('sawtooth', f, t, t + d + 2, lp, -4);
        osc('sawtooth', f, t, t + d + 2, lp, 4);
      }
    },
    // basszus
    pluck(t, f, d, v) { osc('triangle', f, t, t + 0.6, lowpass(700, envGain(t, 0.004, 0, 0.5, v * 0.28))); },
    soft(t, f, d, v) { osc('sine', f, t, t + d + 0.4, envGain(t, 0.05, d * 0.5, 0.4, v * 0.28)); },
    pulse(t, f, d, v) {
      const lp = lowpass(260 + S.tension * 600, envGain(t, 0.005, 0, 0.22, v * 0.22), 6);
      osc('sawtooth', f, t, t + 0.3, lp);
    }
  };

  /* ---------------------------------------------------------- ütőhangszerek */

  function kick(t, v) {
    const g = envGain(t, 0.003, 0, 0.35, v * 0.5);
    const o = osc('sine', 110, t, t + 0.4, g);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
  }
  function tom(t, f, v) {
    const g = envGain(t, 0.003, 0, 0.3, v * 0.3);
    const o = osc('sine', f, t, t + 0.35, g);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.3);
  }
  const PERC = {
    none() {},
    shaker(t, s, v) { if (s % 2 === 0) hit(t, 0.05, 'highpass', 6000, v * (s % 4 === 2 ? 0.1 : 0.05)); },
    sleigh(t, s, v) { if (s % 2 === 0) { hit(t, 0.09, 'bandpass', 7500, v * 0.12, 8); hit(t + 0.02, 0.06, 'bandpass', 9800, v * 0.06, 8); } },
    tock(t, s, v) { if (s % 4 === 0) osc('sine', s % 8 === 0 ? 1200 : 900, t, t + 0.06, envGain(t, 0.001, 0, 0.05, v * 0.08)); },
    conga(t, s, v) {
      if (s === 0 || s === 7 || s === 10) tom(t, s === 10 ? 220 : 180, v * 0.7);
      if (s % 2 === 0) hit(t, 0.04, 'highpass', 6500, v * 0.05);
    }
  };

  /* -------------------------------------------------------------- komponálás */

  function scaleNote(prof, mat, deg) {
    const sc = SCALES[mat.scale];
    const oct = Math.floor(deg / sc.length);
    return prof.root + oct * 12 + sc[((deg % sc.length) + sc.length) % sc.length];
  }
  function chordOf(prof, mat, d) { return [d, d + 2, d + 4].map(x => midi(scaleNote(prof, mat, x))); }

  /** Együtemnyi motívum: 16 lépés, mindegyik null (szünet) vagy skálafok-eltolás. */
  function newMotif(density) {
    const m = new Array(16).fill(null);
    let deg = pick([0, 2, 4]);
    for (let s = 0; s < 16; s += 2) {
      if (Math.random() < density || s === 0) {
        m[s] = deg;
        deg += pick([-2, -1, -1, 1, 1, 2, 0, 3]);
        deg = Math.max(-2, Math.min(7, deg));
      }
    }
    return m;
  }

  /** Egy lépés (tizenhatod) beütemezése. */
  function schedule(t, s16) {
    const prof = PROFILES[S.map] || PROFILES.nyar;
    const spb = 60 / prof.bpm;
    const st = spb / 4;
    const s = s16 % 16, bar = Math.floor(s16 / 16);
    // Ütemhatáron dől el, mi szól: nappali / szavazási / éjjeli anyag
    if (s === 0 || !cur) {
      const night = S.mode === 'night';
      cur = { mode: S.mode, mat: night ? prof.night : prof.day, tension: S.tension };
      if (!motif || bar % 8 === 0 || motifMode !== cur.mode) {
        motif = newMotif(night ? 0.3 : S.mode === 'lobby' ? 0.45 : 0.6);
        motifMode = cur.mode;
      }
    }
    const { mat, tension, mode } = cur;
    const night = mode === 'night';
    const vote = mode === 'vote';
    const chordDeg = mat.prog[bar % mat.prog.length];
    const v = mode === 'lobby' ? 0.7 : 1;

    // Akkordtakaró az ütem elején (éjjel két ütemenként, lassan)
    if (s === 0 && (!night || bar % 2 === 0)) {
      const fs = chordOf(prof, mat, chordDeg - 7);
      if (night && tension > 0.55) fs.push(midi(scaleNote(prof, mat, chordDeg - 7) + 6)); // tritónusz: nyugtalanság
      INST[mat.pad](t, fs, st * 16 * (night ? 2 : 1), v);
    }
    // Basszus
    const bassF = midi(scaleNote(prof, mat, chordDeg - 14));
    if (night) {
      // lüktető basszus nyolcadokban, egyre sűrűbben, ahogy nő a feszültség
      if (tension > 0.25 && s % (tension > 0.6 ? 2 : 4) === 0) INST.pulse(t, s % 8 === 6 ? bassF * 2 : bassF, st, 0.8 + tension * 0.4);
      // szívdobbanás (lub-dub)
      if (tension > 0.45 && (s === 0 || s === 3 || (tension > 0.8 && (s === 8 || s === 11)))) kick(t, s % 8 === 0 ? 0.7 : 0.45);
    } else if (s === 0 || s === 8 || (mat.bass === 'pluck' && (s === 6 || s === 12) && mode === 'day')) {
      INST[mat.bass](t, s === 12 ? bassF * 1.5 : bassF, st * 6, v);
    }
    // Dallam: a motívum az akkordhoz igazítva; éjjel ritkás, magasan
    const m = motif[s];
    if (m != null && mode !== 'lobby' || (mode === 'lobby' && m != null && bar % 2 === 0)) {
      const skip = night ? Math.random() < 0.45 : bar % 4 === 3 && s >= 8;
      if (!skip) {
        const deg = chordDeg + m + (night ? 7 : 0) + (bar % 2 && !night ? pick([0, 0, 1, -1]) : 0);
        INST[mat.lead](t, midi(scaleNote(prof, mat, deg)), st * 2, v * (night ? 0.8 : 1));
      }
    }
    // Ütősök
    if (vote) {
      // tárgyalás: tompa dob-ostinato
      if (s % 4 === 0) tom(t, s === 0 ? 90 : 120, 0.9);
      if (s === 14) tom(t, 140, 0.5);
    } else if (!night && mode === 'day') {
      PERC[S.event === 'market' ? 'conga' : mat.perc](t, s, v);
    }
    // Éjjeli disszonáns szúrás és a vihar dörgése
    if (night && s === 8 && tension > 0.7 && Math.random() < 0.25) {
      const f = midi(scaleNote(prof, mat, chordDeg + 7));
      INST.glass(t, f * Math.pow(2, 1 / 12), st * 4, 1);
    }
    if (S.event === 'storm' && s === 0 && Math.random() < 0.2) hit(t, 1.6, 'lowpass', 160, 0.25);
  }

  let errors = 0;
  function pump(ahead) {
    if (!ac) return;
    ahead = ahead || (document.hidden ? 1.5 : 0.3);
    const prof = PROFILES[S.map] || PROFILES.nyar;
    const st = 60 / prof.bpm / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + ahead) {
      try { schedule(nextT, step); } catch (e) { errors++; /* egy elrontott hang ne állítsa le a zenét */ }
      nextT += st;
      step++;
    }
  }

  function fade(to, sec) {
    if (!out) return;
    const g = out.gain, now = ac.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + sec);
  }

  function start() {
    if (timer || !setup()) return;
    if (dying) { clearTimeout(dying.to); clearInterval(dying.iv); dying = null; }
    step = 0; cur = null; motif = null;
    nextT = ac.currentTime + 0.1;
    timer = setInterval(() => pump(), 60);
    fade(0.55, 2.5);
  }
  function stop() {
    if (!timer) return;
    fade(0, 1.5);
    const iv = timer;
    timer = null;
    dying = { iv, to: setTimeout(() => { clearInterval(iv); dying = null; }, 1600) };
  }

  /**
   * A játék minden képkockában hívja: map, mode ('lobby'|'day'|'vote'|'night'|'off'),
   * tension (0..1), event (a nap eseménye).
   */
  function update(o) {
    if (o.map !== S.map) { S.map = o.map; cur = null; motif = null; }
    S.mode = o.mode; S.tension = o.tension || 0; S.event = o.event || null;
    const want = on && o.mode !== 'off' && window.FALU_SOUND && window.FALU_SOUND.isOn();
    if (want && !timer) {
      // csak akkor indulhat, ha a böngésző már engedi a hangot (volt kattintás / gombnyomás)
      const c = window.FALU_SOUND.context && window.FALU_SOUND.context(true);
      if (c && c.state === 'running') start();
    } else if (!want && timer) stop();
  }

  function toggle() {
    on = !on;
    localStorage.setItem(KEY, on ? '1' : '0');
    return on;
  }

  root.FALU_MUSIC = {
    update, toggle, isOn: () => on, playing: () => !!timer, PROFILES,
    // tesztekhez: offline renderelés egy adott hangulatban
    _render(o, sec) { S.map = o.map; S.mode = o.mode; S.tension = o.tension || 0; S.event = o.event || null; cur = null; motif = null; step = 0; nextT = 0; if (!setup()) return -1; out.gain.value = 0.55; pump(sec); return errors; }
  };
})(typeof self !== 'undefined' ? self : this);
