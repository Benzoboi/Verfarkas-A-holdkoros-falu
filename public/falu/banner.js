/* Nagy, pixelbetűs kiírások a képernyő közepén („A JÁTÉK ELKEZDŐDÖTT”, „A VÉRFARKAS MEGHALT”…).
   Saját 5×7-es pixelbetűkészlet ékezetekkel, aranyozott (vagy vérvörös, holdkék) töltéssel,
   sötét körvonallal; lecsapódik, megremeg, aztán elhalványul. Egymás után jönnek, nem takarják egymást. */
(function (root) {
  'use strict';

  const G = {
    A: [' ### ', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'], B: ['#### ', '#   #', '#   #', '#### ', '#   #', '#   #', '#### '],
    C: [' ### ', '#   #', '#    ', '#    ', '#    ', '#   #', ' ### '], D: ['#### ', '#   #', '#   #', '#   #', '#   #', '#   #', '#### '],
    E: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#####'], F: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#    '],
    G: [' ### ', '#   #', '#    ', '# ###', '#   #', '#   #', ' ####'], H: ['#   #', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
    I: [' ### ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '], J: ['  ###', '   # ', '   # ', '   # ', '   # ', '#  # ', ' ##  '],
    K: ['#   #', '#  # ', '# #  ', '##   ', '# #  ', '#  # ', '#   #'], L: ['#    ', '#    ', '#    ', '#    ', '#    ', '#    ', '#####'],
    M: ['#   #', '## ##', '# # #', '# # #', '#   #', '#   #', '#   #'], N: ['#   #', '##  #', '# # #', '#  ##', '#   #', '#   #', '#   #'],
    O: [' ### ', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '], P: ['#### ', '#   #', '#   #', '#### ', '#    ', '#    ', '#    '],
    Q: [' ### ', '#   #', '#   #', '#   #', '# # #', '#  # ', ' ## #'], R: ['#### ', '#   #', '#   #', '#### ', '# #  ', '#  # ', '#   #'],
    S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '], T: ['#####', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  '],
    U: ['#   #', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '], V: ['#   #', '#   #', '#   #', '#   #', '#   #', ' # # ', '  #  '],
    W: ['#   #', '#   #', '#   #', '# # #', '# # #', '## ##', '#   #'], X: ['#   #', '#   #', ' # # ', '  #  ', ' # # ', '#   #', '#   #'],
    Y: ['#   #', '#   #', ' # # ', '  #  ', '  #  ', '  #  ', '  #  '], Z: ['#####', '    #', '   # ', '  #  ', ' #   ', '#    ', '#####'],
    0: [' ### ', '#   #', '#  ##', '# # #', '##  #', '#   #', ' ### '], 1: ['  #  ', ' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
    2: [' ### ', '#   #', '    #', '   # ', '  #  ', ' #   ', '#####'], 3: ['#####', '   # ', '  #  ', '   # ', '    #', '#   #', ' ### '],
    4: ['   # ', '  ## ', ' # # ', '#  # ', '#####', '   # ', '   # '], 5: ['#####', '#    ', '#### ', '    #', '    #', '#   #', ' ### '],
    6: ['  ## ', ' #   ', '#    ', '#### ', '#   #', '#   #', ' ### '], 7: ['#####', '    #', '   # ', '  #  ', ' #   ', ' #   ', ' #   '],
    8: [' ### ', '#   #', '#   #', ' ### ', '#   #', '#   #', ' ### '], 9: [' ### ', '#   #', '#   #', ' ####', '    #', '   # ', ' ##  '],
    '!': ['  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '     ', '  #  '], '?': [' ### ', '#   #', '    #', '   # ', '  #  ', '     ', '  #  '],
    '.': ['     ', '     ', '     ', '     ', '     ', '     ', '  #  '], ',': ['     ', '     ', '     ', '     ', '     ', '  #  ', ' #   '],
    '-': ['     ', '     ', '     ', '#####', '     ', '     ', '     '], ':': ['     ', '  #  ', '     ', '     ', '     ', '  #  ', '     '],
    "'": ['  #  ', '  #  ', '     ', '     ', '     ', '     ', '     '], '+': ['     ', '  #  ', '  #  ', '#####', '  #  ', '  #  ', '     ']
  };
  // Ékezetek: két sor a betű fölött.
  const ACC = { acute: ['   # ', '  #  '], uml: ['     ', ' # # '], dbl: ['  # #', ' # # '] };
  const ACCENTED = { Á: ['A', 'acute'], É: ['E', 'acute'], Í: ['I', 'acute'], Ó: ['O', 'acute'], Ö: ['O', 'uml'], Ő: ['O', 'dbl'], Ú: ['U', 'acute'], Ü: ['U', 'uml'], Ű: ['U', 'dbl'] };

  /** Egy betű 9 sorban (2 ékezet + 7 betű); szóköz: 3 széles. */
  function glyph(ch) {
    if (ch === ' ') return { w: 3, rows: Array(9).fill('   ') };
    const acc = ACCENTED[ch];
    const base = G[acc ? acc[0] : ch] || G['?'];
    return { w: 5, rows: (acc ? ACC[acc[1]] : ['     ', '     ']).concat(base) };
  }

  const EMBLEMS = {
    skull: ['  ######  ', ' ######## ', '##########', '##  ##  ##', '##  ##  ##', '##########', ' ###  ### ', '  ######  ', '  # ## #  ', '  ######  '],
    wolf: ['#        #', '##      ##', '###    ###', '##########', '##########', '#  ####  #', '# # ## # #', '##########', ' ######## ', '   ####   '],
    sun: ['    ##    ', ' #  ##  # ', '  ######  ', ' ######## ', '##########', '##########', ' ######## ', '  ######  ', ' #  ##  # ', '    ##    '],
    moon: ['   ####   ', '  #####   ', ' #####    ', '#####     ', '#####     ', '#####     ', '#####     ', ' #####    ', '  #####   ', '   ####   '],
    crown: ['#   ##   #', '##  ##  ##', '##########', '##########', '# ###### #', '##########', '##########', '##########', '          ', '          '],
    swords: ['#        #', ' #      # ', '  #    #  ', '   #  #   ', '    ##    ', '    ##    ', '   #  #   ', ' ##    ## ', '##      ##', '#        #'],
    gun: ['          ', '          ', '##########', '######### ', '### #     ', '###       ', '###       ', '          ', '          ', '          ']
  };

  const THEMES = {
    gold: ['#fff4b8', '#f2c94c', '#c8891a', '#7a4a08'],
    red: ['#ffd0c8', '#ff5a44', '#c01a12', '#5a0606'],
    blue: ['#e8f4ff', '#9cc8ff', '#4a7ad8', '#1a2a6a'],
    green: ['#e8ffd8', '#8ae06a', '#3a9a2a', '#124a0a']
  };

  /** A felirat egy vásznon: körvonal, árnyék, függőleges színátmenetes töltés. */
  function render(text, opt) {
    const s = opt.scale || 6, pal = THEMES[opt.theme] || THEMES.gold;
    const chars = [...String(text).toUpperCase()].map(glyph);
    const em = opt.emblem && EMBLEMS[opt.emblem];
    const emW = em ? 12 : 0;
    const gw = chars.reduce((w, g) => w + g.w + 1, 0) - 1 + (em ? emW * 2 : 0);
    const W = (gw + 4) * s, H = (9 + 4) * s;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const cells = [];
    let x = 2 + (em ? emW : 0);
    for (const ch of chars) {
      ch.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') cells.push([x + i, 2 + y, 0]); });
      x += ch.w + 1;
    }
    if (em) {
      const put = ox => em.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') cells.push([ox + i, 1 + y, 1]); });
      put(1); put(x + 1);
    }
    // körvonal (8 irány) és lefelé vetett árnyék
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (const [cx, cy] of cells) g.fillRect((cx + 1) * s, (cy + 1.3) * s, s, s);
    g.fillStyle = '#140a06';
    for (const [cx, cy] of cells) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) g.fillRect((cx + dx * 0.34) * s, (cy + dy * 0.34) * s, s, s);
    for (const [cx, cy, emb] of cells) {
      const k = (cy - 2) / 8;
      g.fillStyle = emb ? pal[2] : k < 0.25 ? pal[0] : k < 0.55 ? pal[1] : k < 0.85 ? pal[2] : pal[3];
      g.fillRect(cx * s, cy * s, s, s);
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(cx * s, cy * s, s, Math.max(1, s / 6));
    }
    return c;
  }

  let box = null, busy = false;
  const queue = [];

  function ensureBox() {
    if (box) return box;
    box = document.createElement('div');
    box.className = 'pxbanner';
    document.body.appendChild(box);
    const css = document.createElement('style');
    css.textContent = `
      .pxbanner { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
        pointer-events: none; z-index: 9999; gap: 10px; }
      .pxbanner canvas { image-rendering: pixelated; max-width: 92vw; height: auto; filter: drop-shadow(0 0 18px rgba(0,0,0,.6)); }
      .pxbanner .pxsub { font: 600 1.15rem/1.3 'Alegreya Sans', sans-serif; color: #f6ead0; text-shadow: 0 2px 0 #000, 0 0 12px #000;
        letter-spacing: .04em; padding: 4px 16px; background: rgba(10,6,4,.55); border: 1px solid rgba(232,192,96,.35); border-radius: 4px; }
      .pxbanner .pxwrap { animation: pxslam .5s cubic-bezier(.2,1.4,.4,1) both, pxshake .35s .45s linear both; }
      .pxbanner.out .pxwrap, .pxbanner.out .pxsub { animation: pxout .6s ease-in both; }
      .pxbanner .pxflash { position: fixed; inset: 0; background: radial-gradient(circle, rgba(255,240,200,.35), transparent 60%); animation: pxflash .7s ease-out both; }
      .pxbanner .pxflash.red { background: radial-gradient(circle, rgba(255,40,20,.35), transparent 65%); }
      @keyframes pxslam { from { transform: scale(2.8); opacity: 0; } 60% { opacity: 1; } to { transform: scale(1); } }
      @keyframes pxshake { 0%,100% { transform: translate(0,0); } 20% { transform: translate(-6px,3px); } 40% { transform: translate(5px,-4px); } 60% { transform: translate(-4px,2px); } 80% { transform: translate(3px,-1px); } }
      @keyframes pxout { to { transform: translateY(-30px) scale(.9); opacity: 0; } }
      @keyframes pxflash { from { opacity: 1; } to { opacity: 0; } }
    `;
    document.head.appendChild(css);
    return box;
  }

  function next() {
    if (busy || !queue.length) return;
    busy = true;
    const { text, opt } = queue.shift();
    const b = ensureBox();
    b.className = 'pxbanner';
    b.innerHTML = '';
    const flash = document.createElement('div');
    flash.className = 'pxflash' + (opt.theme === 'red' ? ' red' : '');
    const wrap = document.createElement('div');
    wrap.className = 'pxwrap';
    const scale = opt.scale || Math.max(3, Math.min(8, Math.floor(window.innerWidth * 0.8 / ((String(text).length + 6) * 6))));
    wrap.appendChild(render(text, Object.assign({}, opt, { scale })));
    b.append(flash, wrap);
    if (opt.sub) { const s = document.createElement('div'); s.className = 'pxsub'; s.textContent = opt.sub; b.appendChild(s); }
    if (opt.sound && root.FALU_SOUND) root.FALU_SOUND.play(opt.sound);
    const hold = opt.ms || 2600;
    setTimeout(() => { b.classList.add('out'); }, hold);
    setTimeout(() => { b.innerHTML = ''; busy = false; next(); }, hold + 650);
  }

  /** Új kiírás: show('A VÉRFARKAS MEGHALT', { theme: 'red', emblem: 'skull', sub: '…', sound: 'toll' }) */
  function show(text, opt) {
    queue.push({ text, opt: opt || {} });
    if (queue.length > 3) queue.splice(0, queue.length - 3);   // ne torlódjon fel
    next();
  }

  root.FALU_BANNER = { show, render };
})(typeof self !== 'undefined' ? self : this);
