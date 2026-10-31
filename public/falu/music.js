/* A 2D falu zenéje — WebAudióval, kódból szintetizálva, hangfájl nélkül.
   Minden térképnek saját, megírt dallama van nappalra és éjszakára (saját szerzemények).
   Nappal nyugodt; szavazáskor dobok szólnak a dallam helyett; éjjel moll, és a feszültség
   (az éj vége felé, teliholdkor, viharban, haldokolva) lüktető basszust és szívdobbanást ad hozzá. */
(function (root) {
  'use strict';

  const KEY = 'falu-music';
  let on = localStorage.getItem(KEY) !== '0';
  let ac = null, inp = null, out = null, noiseBuf = null;
  let timer = null, dying = null, nextT = 0, errors = 0;
  const S = { map: 'nyar', mode: 'off', tension: 0, event: null };
  // Az éppen szóló darab és a helye benne (csak ütemhatáron vált)
  let cur = null, bar = 0, pass = 0, s8 = 0;

  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10]
  };

  /* ------------------------------------------------------------- a darabok
     mel: ütemenként 8 nyolcad. Szám = skálafok (0 = alaphang, 7 = oktáv), '-' = kitartás, '.' = szünet.
     chords: ütemenként az akkord alaphangja (skálafok). acc: kíséret (arp / stride / pad / drone). */
  const PIECES = {
    nyar: {
      day: { bpm: 100, root: 62, scale: 'major', lead: 'flute', lo: 0, acc: 'arp', pad: 'pad', perc: 'shaker', dbl: 'celesta',
        chords: [0, 4, 5, 3, 0, 3, 4, 0, 5, 3, 0, 4, 5, 3, 4, 0],
        mel: ['4 - 2 4 7 - 6 4', '8 - 6 - 4 - . .', '2 3 4 - 5 4 2 -', '3 - 2 - 0 - . .',
              '4 - 2 4 7 - 8 7', '5 - 3 - 7 - 5 -', '4 - 6 - 8 - 6 4', '7 - - - . . . .',
              '9 - 7 - 5 - 4 -', '3 - 5 - 7 - 5 -', '4 - 2 - 4 5 7 -', '8 - 6 - 4 - . .',
              '9 - 7 - 5 7 9 -', '10 - 9 7 5 - 3 -', '8 7 6 - 4 - 1 -', '0 - - - . . . .'] },
      night: { bpm: 70, root: 62, scale: 'harm', lead: 'celesta', lo: 12, acc: 'pad', pad: 'pad',
        chords: [0, 5, 3, 4, 0, 5, 1, 4],
        mel: ['4 - - - 2 - - -', '5 - - - 2 - 0 -', '3 - - - 5 - 7 -', '6 - - - - - . .',
              '7 - 6 - 4 - . .', '5 - 4 - 2 - . .', '1 - 3 - 5 - 3 -', '1 - - - . . . .'] }
    },
    tel: {
      day: { bpm: 82, root: 55, scale: 'major', lead: 'celesta', lo: 12, acc: 'arp', pad: 'pad', perc: 'none', dbl: 'glass',
        chords: [0, 2, 3, 0, 5, 3, 1, 4],
        mel: ['4 - 7 - 9 - 7 -', '6 - 4 - 2 - - -', '5 - 7 - 10 - 9 -', '7 - 4 - - - . .',
              '9 - 7 - 5 - 7 -', '7 - 5 - 3 - 5 -', '8 - 7 - 5 - 3 -', '4 - - - 6 - - -'] },
      night: { bpm: 66, root: 64, scale: 'harm', lead: 'glass', lo: 0, acc: 'pad', pad: 'pad',
        chords: [0, 5, 3, 4, 0, 2, 5, 4],
        mel: ['7 - - - 4 - - -', '5 - - - 7 - 5 -', '3 - - - 0 - - -', '6 - - - - - . .',
              '7 - 9 - 7 - 4 -', '6 - 4 - 2 - . .', '5 - 4 - 2 - 0 -', '6 - - - . . . .'] }
    },
    karacsony: {
      day: { bpm: 108, root: 65, scale: 'major', lead: 'musicbox', lo: 12, acc: 'stride', pad: 'pad', perc: 'sleigh', dbl: 'celesta',
        chords: [0, 5, 3, 4, 0, 5, 1, 4],
        mel: ['4 2 4 7 - 4 2 -', '5 - 7 - 9 - 7 -', '7 - 5 - 3 - 5 -', '6 5 4 - - - . .',
              '4 2 4 7 - 9 8 -', '7 - 5 - 9 - 7 -', '8 - 5 - 3 - 1 -', '4 - 6 - 8 - - -'] },
      night: { bpm: 76, root: 62, scale: 'harm', lead: 'musicbox', lo: 12, acc: 'pad', pad: 'pad',
        chords: [0, 5, 3, 4, 0, 3, 5, 4],
        mel: ['7 - 6 - 7 - 4 -', '5 - - - 7 - - -', '3 - 5 - 7 - 5 -', '6 - - - 4 - - -',
              '9 - 7 - 4 - 7 -', '10 - 7 - 5 - 3 -', '5 - 4 - 2 - 0 -', '1 - - - 6 - - -'] }
    },
    halloween: {
      day: { bpm: 92, root: 57, scale: 'harm', lead: 'pizz', lo: 0, acc: 'stride', pad: 'organ', perc: 'tock', dbl: 'celesta',
        chords: [0, 0, 3, 4, 0, 0, 5, 4],
        mel: ['0 . 2 . 4 . 7 .', '7 . 6 . 4 . 2 .', '3 . 5 . 7 . 5 .', '4 . 6 . 8 . 6 .',
              '7 . 6 . 7 . 4 .', '2 . 1 . 0 . -1 .', '5 . 7 . 9 . 7 .', '6 . . . 4 . . .'] },
      night: { bpm: 60, root: 62, scale: 'phryg', lead: 'organLead', lo: 0, acc: 'pad', pad: 'organ',
        chords: [0, 1, 0, 5, 0, 1, 3, 4],
        mel: ['7 - - - 8 - - -', '8 - - - 10 - 8 -', '7 - - - 4 - - -', '5 - - - - - . .',
              '7 - 8 - 7 - 4 -', '8 - 12 - 10 - 8 -', '10 - - - 7 - 5 -', '4 - - - 8 - - -'] }
    },
    strand: {
      day: { bpm: 104, root: 55, scale: 'mixo', lead: 'marimba', lo: 12, acc: 'arp', pad: 'pad', perc: 'conga', dbl: 'flute',
        chords: [0, 6, 3, 0, 0, 6, 3, 4],
        mel: ['4 - 2 4 - 7 - 4', '6 - 8 6 - 3 - 1', '3 - 5 7 - 5 - 3', '2 - 4 - 0 - . .',
              '7 - 9 7 - 11 - 9', '8 - 6 8 - 10 - 8', '7 - 5 3 - 5 - 7', '4 - - - 1 - 4 -'] },
      night: { bpm: 72, root: 57, scale: 'dorian', lead: 'marimba', lo: 12, acc: 'pad', pad: 'pad',
        chords: [0, 3, 0, 3, 2, 6, 0, 4],
        mel: ['4 - - - 2 - 0 -', '5 - - - 3 - - -', '4 - 7 - 6 - 4 -', '5 - - - - - . .',
              '6 - 4 - 2 - 4 -', '8 - 6 - 3 - 1 -', '0 - 2 - 4 - - -', '1 - - - . . . .'] }
    },
    hegy: {
      day: { bpm: 80, root: 52, scale: 'dorian', lead: 'horn', lo: 12, acc: 'drone', pad: 'drone', perc: 'none', dbl: 'flute',
        chords: [0, 6, 0, 3, 0, 6, 2, 4],
        mel: ['0 - 4 - 7 - - -', '8 - - - 6 - - -', '7 - 9 - 7 - 4 -', '5 - - - 3 - - -',
              '4 - 7 - 9 - - -', '10 - 8 - 6 - - -', '9 - 8 - 6 - 4 -', '4 - - - - - . .'] },
      night: { bpm: 62, root: 52, scale: 'phryg', lead: 'horn', lo: 12, acc: 'drone', pad: 'drone',
        chords: [0, 1, 0, 6, 0, 1, 3, 4],
        mel: ['7 - - - - - 8 -', '8 - - - 5 - - -', '7 - - - 4 - - -', '6 - - - - - . .',
              '4 - 7 - 8 - 7 -', '8 - 10 - 12 - 10 -', '10 - - - 7 - 5 -', '4 - - - . . . .'] }
    }
  };

  // A dallamok előfeldolgozása: ütemenként [nyolcad, skálafok, hossz nyolcadokban]
  for (const k of Object.keys(PIECES)) for (const part of ['day', 'night']) {
    const p = PIECES[k][part];
    p.notes = p.mel.map(bs => {
      const tk = bs.trim().split(/\s+/);
      const list = [];
      tk.forEach((x, i) => {
        if (x === '-' || x === '.') return;
        let len = 1;
        while (tk[i + len] === '-') len++;
        list.push([i, Number(x), len]);
      });
      return list;
    });
  }

  function note(p, deg, base) {
    const sc = SCALES[p.scale];
    const oct = Math.floor(deg / 7);
    return base + oct * 12 + sc[((deg % 7) + 7) % 7];
  }
  const chordTones = (p, d) => [d, d + 2, d + 4].map(x => note(p, x, p.root - 12));

  /* ------------------------------------------------------------------ hangolás */

  function setup() {
    if (ac) return true;
    ac = window.FALU_SOUND && window.FALU_SOUND.context && window.FALU_SOUND.context();
    if (!ac) return false;
    out = ac.createGain();
    out.gain.value = 0;
    out.connect(ac.destination);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.3;
    comp.connect(out);
    // mélyvágó: a dübörgést kiszűri
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 45;
    hp.connect(comp);
    inp = ac.createGain();
    inp.connect(hp);
    // Teremhang: sima, sötét lecsengés
    const len = Math.floor(ac.sampleRate * 2.4);
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        prev = prev * 0.6 + (Math.random() * 2 - 1) * 0.4;   // tompítva
        d[i] = prev * Math.pow(1 - i / len, 2.5);
      }
    }
    const verb = ac.createConvolver();
    verb.buffer = ir;
    const wlp = ac.createBiquadFilter();
    wlp.type = 'lowpass'; wlp.frequency.value = 3200;
    const wet = ac.createGain();
    wet.gain.value = 0.5;
    inp.connect(verb); verb.connect(wlp); wlp.connect(wet); wet.connect(comp);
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

  /** Hangerő-burkoló: felfutás, kitartás, lecsengés; a zenei buszra köt. */
  function amp(t, a, hold, r, peak, dest) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
    g.connect(dest || inp);
    return g;
  }
  function osc(type, f, t, end, dest, cents) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (cents) o.detune.value = cents;
    o.connect(dest);
    o.start(t);
    o.stop(end + 0.05);
    return o;
  }
  function lp(f, dest, q) {
    const n = ac.createBiquadFilter();
    n.type = 'lowpass'; n.frequency.value = f; n.Q.value = q || 0.5;
    n.connect(dest);
    return n;
  }
  /** FM-hang: a moduláló index lecseng, így az eleje fényes, a vége tiszta (zongora, harang). */
  function fm(t, f, v, o) {
    const g = amp(t, o.a || 0.003, 0, o.r, v);
    const car = osc('sine', f, t, t + o.r + 0.1, g);
    const mod = ac.createOscillator();
    mod.frequency.value = f * o.ratio;
    const mg = ac.createGain();
    mg.gain.setValueAtTime(f * o.index, t);
    mg.gain.exponentialRampToValueAtTime(f * o.index * 0.02 + 0.01, t + o.decay);
    mod.connect(mg); mg.connect(car.frequency);
    mod.start(t); mod.stop(t + o.r + 0.1);
  }
  function hit(t, dur, type, freq, peak, q) {
    const s = ac.createBufferSource();
    s.buffer = noise();
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    s.connect(f); f.connect(amp(t, 0.002, 0, dur, peak));
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  /* ---------------------------------------------------------------- hangszerek
     (t, f, dur másodpercben, v hangerő 0..1) */
  const INST = {
    flute(t, f, d, v) {
      const g = amp(t, 0.07, Math.max(0, d - 0.1), 0.25, v * 0.16);
      const o = osc('sine', f, t, t + d + 0.35, g);
      if (d > 0.3) {
        const l = ac.createOscillator(), lg = ac.createGain();
        lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.005, t + 0.35);
        l.frequency.value = 5.2;
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + d + 0.35);
      }
      osc('triangle', f, t, t + d + 0.35, amp(t, 0.07, Math.max(0, d - 0.1), 0.25, v * 0.04));
      hit(t, 0.08, 'bandpass', f * 2, v * 0.015, 2);   // fuvallat
    },
    celesta(t, f, d, v) { fm(t, f, v * 0.12, { ratio: 3.5, index: 1.4, decay: 0.25, r: 1.6 }); },
    musicbox(t, f, d, v) { fm(t, f * 2, v * 0.1, { ratio: 5, index: 0.8, decay: 0.1, r: 1.1 }); },
    marimba(t, f, d, v) { fm(t, f, v * 0.17, { ratio: 4, index: 1.6, decay: 0.05, r: 0.5 }); },
    glass(t, f, d, v) {
      osc('sine', f * 2, t, t + d + 1.6, amp(t, 0.2, d * 0.5, 1.4, v * 0.05));
      osc('sine', f * 2, t, t + d + 1.6, amp(t, 0.25, d * 0.5, 1.4, v * 0.035), 9);
    },
    pizz(t, f, d, v) {
      const fl = lp(2400, amp(t, 0.003, 0, 0.3, v * 0.26));
      fl.frequency.setValueAtTime(2400, t); fl.frequency.exponentialRampToValueAtTime(350, t + 0.2);
      osc('triangle', f, t, t + 0.4, fl);
      osc('sawtooth', f, t, t + 0.4, lp(1200, amp(t, 0.003, 0, 0.12, v * 0.05)));
    },
    horn(t, f, d, v) {
      const fl = lp(450, amp(t, 0.09, Math.max(0, d - 0.1), 0.35, v * 0.1), 0.7);
      fl.frequency.setValueAtTime(450, t); fl.frequency.linearRampToValueAtTime(1000, t + 0.12); fl.frequency.linearRampToValueAtTime(750, t + 0.4);
      osc('sawtooth', f, t, t + d + 0.5, fl, -2);
      osc('sawtooth', f, t, t + d + 0.5, fl, 2);
    },
    organLead(t, f, d, v) {
      for (const [m, w] of [[1, 1], [2, 0.45], [3, 0.2], [4, 0.12]]) osc('sine', f * m, t, t + d + 0.6, amp(t, 0.06, Math.max(0, d - 0.1), 0.5, v * 0.08 * w));
    },
    // kíséret
    pluck(t, f, d, v) {
      const fl = lp(1800, amp(t, 0.003, 0, 0.55, v * 0.045));
      fl.frequency.setValueAtTime(1800, t); fl.frequency.exponentialRampToValueAtTime(300, t + 0.3);
      osc('triangle', f, t, t + 0.6, fl);
    },
    bass(t, f, d, v) {
      osc('sine', f, t, t + d + 0.3, amp(t, 0.01, d * 0.5, d * 0.5 + 0.25, v * 0.12));
      osc('triangle', f, t, t + d + 0.3, lp(320, amp(t, 0.01, d * 0.3, d * 0.4 + 0.2, v * 0.05)));
    },
    lowPluck(t, f, d, v) {
      const fl = lp(700, amp(t, 0.004, 0, 0.3, v * 0.13));
      fl.frequency.setValueAtTime(700, t); fl.frequency.exponentialRampToValueAtTime(140, t + 0.25);
      osc('triangle', f, t, t + 0.35, fl);
      osc('sine', f, t, t + 0.35, amp(t, 0.004, 0, 0.25, v * 0.07));
    },
    // akkordtakarók: fs = az akkord hangjai
    pad(t, fs, d, v, bright) {
      for (const f of fs) {
        const fl = lp(700 + (bright || 0) * 900, amp(t, 0.9, Math.max(0, d - 0.9), 1.6, v * 0.014));
        osc('triangle', f, t, t + d + 1.8, fl, -5);
        osc('triangle', f, t, t + d + 1.8, fl, 5);
      }
      osc('sine', fs[0] / 2, t, t + d + 1.8, amp(t, 0.9, Math.max(0, d - 0.9), 1.6, v * 0.012));
    },
    organ(t, fs, d, v) {
      for (const f of fs) for (const [m, w] of [[1, 1], [2, 0.35], [4, 0.1]]) {
        osc('sine', f * m, t, t + d + 1.2, amp(t, 0.35, Math.max(0, d - 0.35), 1, v * 0.016 * w));
      }
    },
    drone(t, fs, d, v) {
      const r = fs[0] / 2;
      for (const f of [r, r * 1.5, fs[0]]) {
        osc('triangle', f, t, t + d + 2, lp(600, amp(t, 1.2, Math.max(0, d - 1.2), 1.8, v * 0.015)), -4);
        osc('sawtooth', f, t, t + d + 2, lp(380, amp(t, 1.2, Math.max(0, d - 1.2), 1.8, v * 0.008)), 4);
      }
    }
  };

  function kick(t, v) {
    const o = osc('sine', 95, t, t + 0.4, amp(t, 0.004, 0, 0.32, v * 0.28));
    o.frequency.exponentialRampToValueAtTime(40, t + 0.22);
  }
  function tom(t, f, v) {
    const o = osc('sine', f, t, t + 0.4, amp(t, 0.004, 0, 0.3, v * 0.22));
    o.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.3);
    hit(t, 0.05, 'bandpass', f * 3, v * 0.03, 2);
  }
  const PERC = {
    none() {},
    shaker(t, s, v) { hit(t, 0.05, 'highpass', 7000, v * (s % 2 ? 0.035 : 0.018)); },
    sleigh(t, s, v) { hit(t, 0.08, 'bandpass', 8000, v * (s % 2 ? 0.045 : 0.025), 10); },
    tock(t, s, v) { if (s % 2 === 0) osc('sine', s === 0 ? 1500 : 1100, t, t + 0.05, amp(t, 0.001, 0, 0.04, v * 0.04)); },
    conga(t, s, v) {
      if (s === 0 || s === 3 || s === 6) tom(t, s === 6 ? 240 : 190, v * 0.6);
      hit(t, 0.04, 'highpass', 7000, v * (s % 2 ? 0.03 : 0.015));
    }
  };

  /* --------------------------------------------------------------- lejátszás */

  function piece() {
    const m = PIECES[S.map] || PIECES.nyar;
    return S.mode === 'night' ? m.night : m.day;
  }

  /** Egy nyolcad beütemezése; visszaadja a nyolcad hosszát másodpercben. */
  function schedule(t) {
    if (s8 === 0) {
      // ütemhatár: itt vált darabot (napszakváltáskor az elejéről indul)
      const p = piece();
      if (!cur || cur.p !== p) { cur = { p }; bar = 0; pass = 0; }
      cur.mode = S.mode; cur.tension = S.tension;
    }
    const { p, mode, tension } = cur;
    const night = mode === 'night', vote = mode === 'vote', lobby = mode === 'lobby';
    const e8 = 30 / p.bpm;
    const barLen = e8 * 8;
    const cd = p.chords[bar % p.chords.length];
    const ch = chordTones(p, cd);
    const v = lobby ? 0.65 : 1;
    const hum = () => Math.random() * 0.008;

    // Akkordtakaró az ütem elején
    if (s8 === 0) INST[p.pad](t, ch.map(midi), barLen, v, night ? tension : 0.3);

    // Kíséret
    let bassN = note(p, cd, p.root - 24);
    while (bassN < 40) bassN += 12;   // E2 alá nem megy: ott már csak dübörgés lenne
    const bassF = midi(bassN);
    if (p.acc === 'arp') {
      const tones = [ch[0], ch[2], ch[1], ch[2], ch[0] + 12, ch[2], ch[1], ch[2]];
      INST.pluck(t + hum(), midi(tones[s8]), e8, v * (s8 % 2 ? 0.75 : 1));
      if (s8 === 0 || s8 === 4) INST.bass(t, s8 ? bassF * 1.5 : bassF, e8 * 3, v);
    } else if (p.acc === 'stride') {
      if (s8 === 0 || s8 === 4) INST.bass(t, s8 ? bassF * 1.5 : bassF, e8 * 1.5, v);
      if (s8 === 2 || s8 === 6) for (const n of ch) INST.pluck(t + hum(), midi(n + 12), e8, v * 0.7);
    } else if (s8 === 0 && !night) {
      INST.bass(t, bassF, barLen * 0.9, v * 0.8);
    }

    // Éjjeli feszültség: lüktető mély basszus, szívdobbanás, borzongató felhang
    if (night) {
      const every = tension > 0.55 ? 1 : tension > 0.3 ? 2 : 4;
      if (s8 % every === 0) INST.lowPluck(t, s8 === 6 && tension > 0.55 ? bassF * 2 : bassF, e8, 0.6 + tension * 0.5);
      if (tension > 0.6 && s8 === 0) { kick(t, 0.8); kick(t + e8 * 0.45, 0.5); }
      if (tension > 0.85 && s8 === 4) { kick(t, 0.7); kick(t + e8 * 0.45, 0.45); }
      if (tension > 0.75 && s8 === 4 && bar % 2 === 1) {
        const f = midi(note(p, cd + 7, p.root));
        INST.glass(t, f * Math.pow(2, 1 / 12), barLen * 0.4, 0.8);   // kis szekund: borzongás
      }
    }

    // Dallam: minden 4. körben pihen (csak a kíséret szól), a 2. körben egy második hangszer is játssza
    const rest = !lobby && pass % 4 === 3;
    if (!vote && !rest) {
      for (const [at, deg, len] of p.notes[bar % p.notes.length]) {
        if (at !== s8) continue;
        const f = midi(note(p, deg, p.root + p.lo));
        const vel = v * (0.85 + Math.random() * 0.15) * (at % 4 === 0 ? 1 : 0.85);
        INST[p.lead](t + hum(), f, e8 * len, vel);
        if (pass % 4 === 1 && p.dbl) INST[p.dbl](t + 0.01, p.dbl === 'flute' ? f : f * 2, e8 * len, vel * 0.5);
      }
    }

    // Ütősök
    if (vote) {
      if (s8 % 2 === 0) tom(t, s8 === 0 ? 85 : 115, s8 === 0 ? 1 : 0.6);
      if (s8 === 7 && bar % 2) tom(t, 140, 0.5);
    } else if (mode === 'day') {
      PERC[S.event === 'market' ? 'conga' : p.perc](t, s8, v);
    }
    if (S.event === 'storm' && s8 === 0 && Math.random() < 0.15) hit(t, 1.8, 'lowpass', 140, 0.2);

    s8++;
    if (s8 === 8) {
      s8 = 0; bar++;
      if (bar % p.chords.length === 0) pass++;
    }
    return e8;
  }

  function pump(ahead) {
    if (!ac) return;
    ahead = ahead || (document.hidden ? 1.5 : 0.35);
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + ahead) {
      let step = 0.3;
      try { step = schedule(nextT); } catch (e) { errors++; s8 = 0; cur = null; }
      nextT += step;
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
    cur = null; s8 = 0;
    nextT = ac.currentTime + 0.1;
    timer = setInterval(() => pump(), 60);
    fade(0.42, 3);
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
    S.map = o.map; S.mode = o.mode; S.tension = o.tension || 0; S.event = o.event || null;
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
    update, toggle, isOn: () => on, playing: () => !!timer, PIECES,
    // tesztekhez / meghallgatáshoz: offline renderelés egy adott hangulatban
    _render(o, sec) {
      S.map = o.map; S.mode = o.mode; S.tension = o.tension || 0; S.event = o.event || null;
      cur = null; s8 = 0; nextT = 0;
      if (!setup()) return -1;
      out.gain.value = 0.42;
      pump(sec);
      return errors;
    }
  };
})(typeof self !== 'undefined' ? self : this);
