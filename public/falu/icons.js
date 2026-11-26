/* Saját pixel-ikonkészlet az emojik helyett — egységes stílus: 12×12-es rajz, automatikus sötét körvonal,
   fölül egy csipetnyi csillanás. Az egész oldalon minden szövegben az emojik helyére ezek kerülnek
   (a szerver üzeneteiben is), a vászonra (Phaser) pedig képként tehetők ki.
   Használat: FALU_ICONS.html('coin') · FALU_ICONS.texture(scene, '🐺') · automatikusan: FALU_ICONS.watch() */
(function (root) {
  'use strict';

  const PAL = {
    k: '#1a1216', w: '#f6f1e6', g: '#b8b8c4', G: '#6e6e7a', r: '#e0402e', R: '#8a1a14', o: '#f08a2a',
    y: '#f6d04a', Y: '#c08a1a', b: '#9a6234', B: '#5a3a1e', n: '#f0c098', e: '#5ab84a', E: '#2a7a2a',
    c: '#8ad0f6', u: '#3a7ad8', U: '#1e3a8a', p: '#a866e0', P: '#5a2a8a', m: '#f088b0', s: '#d8e0ee', t: '#3a2a20'
  };

  const ICONS = {
    wolf: ['G..........G', 'GG........GG', 'GgG......GgG', 'GggGGGGGGggG', 'GggggggggggG', 'GgyygggggyyG', 'GgkygggggykG', '.GggggggggG.', '..GggwwggG..', '...GgkkgG...', '....GwwG....', '.....GG.....'],
    moon: ['....yyyyy...', '..yyyyy.....', '.yyyyY......', '.yyyY.......', 'yyyyY.......', 'yyyyY.......', 'yyyyY.......', 'yyyyY.......', '.yyyyY......', '.yyyyyY.....', '..yyyyyyY...', '....yyyyy...'],
    sun: ['.....yy.....', '.y...yy...y.', '..y..oo..y..', '....oyyo....', '...oyyyyo...', 'yyoyywyyyoyy', 'yyoyyyyyyoyy', '...oyyyyo...', '....oyyo....', '..y..oo..y..', '.y...yy...y.', '.....yy.....'],
    skull: ['............', '...wwwwww...', '..wwwwwwww..', '.wwwwwwwwww.', '.wwkkwwkkww.', '.wwkkwwkkww.', '.wwwwkkwwww.', '..wwwwwwww..', '...wkwkwk...', '...wwwwww...', '............', '............'],
    heart: ['............', '..rr....rr..', '.rrrr..rrrr.', 'rrwrrrrrrrrr', 'rrrrrrrrrrrr', 'rrrrrrrrrrrr', '.rrrrrrrrrr.', '..rrrrrrrr..', '...rrrrrr...', '....rrrr....', '.....rr.....', '............'],
    heartbreak: ['............', '..rr....rr..', '.rrrr..rrrr.', 'rrwrrk.rrrrr', 'rrrrrrk.rrrr', 'rrrrrk.rrrrr', '.rrrrrk.rrr.', '..rrrk.rrr..', '...rrrk.rr..', '....rrk.r...', '.....rk.....', '............'],
    potion: ['....BBBB....', '.....ss.....', '.....ss.....', '....ssss....', '...ss..ss...', '..ss....ss..', '.seeeeeeees.', '.seewweeees.', '.seeeeeeees.', '.seeeeeeees.', '..seeeeees..', '...ssssss...'],
    gun: ['............', '............', '............', 'GGGGGGGGGGGg', 'gggggggggGGG', 'bbbbbGkG....', 'bbbbb.G.....', 'bbbb........', 'bbb.........', '............', '............', '............'],
    meat: ['.......ww...', '......wwww..', '.....bbwww..', '...bbbbbw...', '..brrrrbb...', '.brrrrrrb...', '.brrwrrrb...', '.brrrrrrb...', '..brrrrb....', '...bbbb.....', '............', '............'],
    shield: ['.uuuuuuuuuu.', '.uccuuuuuuu.', '.ucuuuyyuuu.', '.uuuuyyyyuu.', '.uuuuuyyuuu.', '.uuuuuyyuuu.', '..uuuuuuuu..', '..uuuuuuuu..', '...uuuuuu...', '....uuuu....', '.....uu.....', '............'],
    scales: ['.....yy.....', '.yyyyyyyyyy.', '.y...yy...y.', 'y.y..yy..y.y', 'y.y..yy..y.y', 'yyy..yy..yyy', '.....yy.....', '.....yy.....', '.....yy.....', '...yyyyyy...', '..YYYYYYYY..', '............'],
    rope: ['....bbbb....', '...b....b...', '...b....b...', '...b....b...', '....bbbb....', '.....bb.....', '.....bb.....', '.....bb.....', '.....bb.....', '.....bb.....', '....bbbb....', '............'],
    target: ['....rrrr....', '..rrwwwwrr..', '.rwwrrrrwwr.', '.rwrrwwrrwr.', 'rwrrwrrwrrwr', 'rwrwrkkrwrwr', 'rwrwrkkrwrwr', 'rwrrwrrwrrwr', '.rwrrwwrrwr.', '.rwwrrrrwwr.', '..rrwwwwrr..', '....rrrr....'],
    warn: ['.....yy.....', '....yyyy....', '....ykky....', '...yykkyy...', '...yykkyy...', '..yyykkyyy..', '..yyykkyyy..', '.yyyyyyyyyy.', '.yyyykkyyyy.', 'yyyyykkyyyyy', 'yyyyyyyyyyyy', '............'],
    crystal: ['....pppp....', '..ppccpppp..', '.ppccppppPp.', '.pcppppppPp.', '.pppppppPPp.', '.ppppppPPPp.', '..ppppPPPp..', '...pppppp...', '..YYYYYYYY..', '.YyyyyyyyyY.', '.YYYYYYYYYY.', '............'],
    mask: ['............', '.wwwwwwwwww.', 'wwwwwwwwwwww', 'wwkkwwwwkkww', 'wwkkwwwwkkww', 'wwwwwwwwwwww', 'wwwwwwwwwwww', '.wwkwwwwkww.', '.wwwkkkkwww.', '..wwwwwwww..', '...wwwwww...', '............'],
    bow: ['..bb........', '...bb.......', '....b...g...', '....b..g....', '.....bg.....', '.....gb.....', '....g.b.....', '...g..b.....', '..yy..b.....', '..yy.bb.....', '....bb......', '............'],
    lantern: ['.....GG.....', '....G..G....', '....GGGG....', '...GGGGGG...', '...GyyyyG...', '...GywyyG...', '...GyyyoG...', '...GyyyoG...', '...GGGGGG...', '....GGGG....', '............', '............'],
    candle: ['.....o......', '....oyo.....', '.....y......', '....www.....', '....wws.....', '....wws.....', '....wws.....', '....wws.....', '...YYYYY....', '..YYYYYYY...', '............', '............'],
    torch: ['....yoo.....', '...yooo.....', '....oo......', '....bb......', '....bb......', '....bb......', '....bb......', '...GGGG.....', '....bb......', '....bb......', '............', '............'],
    soundOn: ['.....G......', '....GG..g...', '...GgG...g..', 'GGGggG.g..g.', 'GggggG..g.g.', 'GggggG..g.g.', 'GGGggG.g..g.', '...GgG...g..', '....GG..g...', '.....G......', '............', '............'],
    soundOff: ['.....G......', '....GG......', '...GgG......', 'GGGggG.r...r', 'GggggG..r.r.', 'GggggG...r..', 'GGGggG..r.r.', '...GgG.r...r', '....GG......', '.....G......', '............', '............'],
    coin: ['...YYYYYY...', '..YyyyyyyY..', '.YyywyyyyyY.', '.YywyyYyyyY.', '.YyyyYYyyyY.', '.YyyyyYyyyY.', '.YyyyyYyyyY.', '.YyyyyYyyyY.', '.YyyyYYYyyY.', '..YyyyyyyY..', '...YYYYYY...', '............'],
    trophy: ['.yyyyyyyyyy.', 'yyywyyyyyyyy', 'y.yyyyyyyy.y', 'y.yyyyyyyy.y', '.yyyyyyyyyy.', '..yyyyyyyy..', '....yyyy....', '.....yy.....', '.....yy.....', '...YYYYYY...', '..YYYYYYYY..', '............'],
    paw: ['..bb....bb..', '..bb....bb..', '............', 'bb..bbbb..bb', 'bb.bbbbbb.bb', '...bbbbbb...', '..bbbbbbbb..', '..bbbbbbbb..', '..bbb..bbb..', '............', '............', '............'],
    tophat: ['............', '...kkkkkk...', '...kGkkkkk..', '...kGkkkkk..', '...kkkkkkk..', '...kkkkkkk..', '...rrrrrrr..', '...kkkkkkk..', 'kkkkkkkkkkkk', '.kkkkkkkkkk.', '............', '............'],
    crown: ['............', 'y....y....y.', 'yy..yyy..yy.', 'yyy.yyy.yyy.', 'yyyyyyyyyyy.', 'yyrryyyuuyy.', 'yyrryyyuuyy.', 'yyyyyyyyyyy.', 'YYYYYYYYYYY.', '............', '............', '............'],
    sleep: ['....cccccc..', '.......cc...', '......cc....', '.....cc.....', '....cccccc..', '............', 'uuuu........', '..uu........', '.uu.........', 'uuuu........', '............', '............'],
    boom: ['.y...o...y..', '..y.ooo.y...', '...ooyoo....', '.oooyyyoooo.', 'ooyyywyyyoo.', '.ooyyyyyoo..', '..oooyyooo..', '.o.oo.oo.o..', 'o...o..o..o.', '............', '............', '............'],
    scroll: ['..bbbbbbbb..', '.bwwwwwwwwb.', '..wwwwwwww..', '..wkkkkkww..', '..wwwwwwww..', '..wkkkkwww..', '..wwwwwwww..', '..wkkkkkkw..', '..wwwwwwww..', '..wkkkww....', '.bwwwwwwwwb.', '..bbbbbbbb..'],
    book: ['............', '.rrrrrrrrrr.', '.rRwwwwwwwr.', '.rRwwwwwwwr.', '.rRwkkkkwwr.', '.rRwwwwwwwr.', '.rRwkkkwwwr.', '.rRwwwwwwwr.', '.rRrrrrrrrr.', '.rRyyyyyyyy.', '.rrrrrrrrrr.', '............'],
    door: ['..bbbbbbbb..', '.bBBBBBBBBb.', '.bBbbbbbbBb.', '.bBbBBBBbBb.', '.bBbbbbbbBb.', '.bBbbbbbyBb.', '.bBbbbbbyBb.', '.bBbbbbbbBb.', '.bBbBBBBbBb.', '.bBbbbbbbBb.', '.bBbbbbbbBb.', 'GGGGGGGGGGGG'],
    ballot: ['....wwww....', '....wkkw....', '...wwkkww...', '....wwww....', 'bbbbbbbbbbbb', 'bBBBkkkkBBBb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bbbbbbbbbbbb', 'bBBBBBBBBBBb', '............'],
    drop: ['.....cc.....', '.....cc.....', '....cccc....', '....cccc....', '...cccccc...', '..ccwccccc..', '..cwcccccu..', '..cccccccu..', '..ccccccuu..', '...ccccuu...', '....uuuu....', '............'],
    blood: ['.....rr.....', '.....rr.....', '....rrrr....', '....rrrr....', '...rrrrrr...', '..rrwrrrrr..', '..rwrrrrrR..', '..rrrrrrrR..', '..rrrrrrRR..', '...rrrrRR...', '....RRRR....', '............'],
    cart: ['bb..........', '.b..........', '.byyyyyyyyy.', '.byyyyyyyy..', '.byyyyyyyy..', '..byyyyyyy..', '..byyyyyy...', '..bbbbbbbbb.', '..b.......b.', '...GG...GG..', '...GG...GG..', '............'],
    group: ['...bb...nn..', '..bnnb.nnnn.', '..nnnn.nnnn.', '..nnnn..nn..', '...nn..uuuu.', '.rrrrruuuuuu', 'rrrrrrruuuuu', 'rrrrrrruuuuu', 'rrrrrrruuuuu', 'rrrrrrr.....', '............', '............'],
    person: ['....bbbb....', '...bnnnnb...', '...nnnnnn...', '...nknnkn...', '...nnnnnn...', '....nnnn....', '..eeeeeeee..', '.eeeeeeeeee.', '.eeeeeeeeee.', '.nneeeeeenn.', '...BB..BB...', '...BB..BB...'],
    elder: ['....wwww....', '...wnnnnw...', '...nnnnnn...', '...nknnkn...', '...wwwwww...', '....wwww....', '..PPPPPPPP..', '.PPPPPPPPPP.', '.PPPPPPPPPPb', '.nnPPPPPPnnb', '...BB..BB..b', '...BB..BB..b'],
    girl: ['...yyyyyy...', '..yynnnnyy..', '..ynnnnnny..', '..ynknnkny..', '..ynnnnnny..', '..yy.nn.yy..', '..mmmmmmmm..', '.mmmmmmmmmm.', '..mmmmmmmm..', '.mmmmmmmmmm.', '...nn..nn...', '...BB..BB...'],
    bell: ['.....yy.....', '....yyyy....', '...yywyyy...', '...ywyyyy...', '..yyyyyyyy..', '..yyyyyyyy..', '..yyyyyyyy..', '.yyyyyyyyyy.', 'YYYYYYYYYYYY', '.....YY.....', '.....kk.....', '............'],
    eye: ['............', '............', '...wwwwww...', '.wwwuuuuwww.', 'wwwuukkuuwww', 'wwuukkkkuuww', 'wwuukkwkuuww', 'wwwuukkuuwww', '.wwwuuuuwww.', '...wwwwww...', '............', '............'],
    search: ['..GGGG......', '.GccccG.....', 'GccwcccG....', 'GcwccccG....', 'GccccccG....', 'GccccccG....', '.GccccG.....', '..GGGGbb....', '......bbb...', '.......bbb..', '........bb..', '............'],
    brick: ['............', 'rrrrr.rrrrr.', 'rRRRr.rRRRr.', '............', 'rr.rrrrr.rrr', 'RR.rRRRr.rRR', '............', 'rrrrr.rrrrr.', 'rRRRr.rRRRr.', '............', '............', '............'],
    log: ['............', '............', '..bbbbbbbbb.', '.bbbbbbbbbyy', 'bbBbbbbBbybY', 'bbbbbbbbbyYy', 'bbbbBbbbbybY', '.bbbbbbbbbyy', '..bbbbbbbbb.', '............', '............', '............'],
    devil: ['.r........r.', '.rr......rr.', '..rrrrrrrr..', '.rrrrrrrrrr.', '.rryyrryyrr.', '.rryyrryyrr.', '.rrrrrrrrrr.', '.rrkrrrrkrr.', '..rrkkkkrr..', '...rrrrrr...', '....rrrr....', '............'],
    beer: ['...wwwwww...', '..wwwwwwww..', '..yyyyyyyyGG', '..yywyyyyyG.G', '..yyyyyyyyG.G', '..yyyyyyyyG.G', '..yyyyyyyyGG', '..yyyyyyyy..', '..yyyyyyyy..', '..GGGGGGGG..', '............', '............'],
    snow: ['.....cc.....', '..c..cc..c..', '...c.cc.c...', '....wccw....', 'cc.cwwwwc.cc', 'ccccwwwwcccc', 'cc.cwwwwc.cc', '....wccw....', '...c.cc.c...', '..c..cc..c..', '.....cc.....', '............'],
    fire: ['.....r......', '....rr......', '....rrr..r..', '...rrorr.rr.', '..rrroorrrr.', '..rroooorrr.', '.rrooyyoorr.', '.rroyyyyorr.', '.rooywwyoor.', '..royyyyor..', '...rooooR...', '............'],
    mirror: ['...YYYYYY...', '..YccccccY..', '.YcwcccccuY.', '.YccwccccuY.', '.YcccccccuY.', '.YcccccccuY.', '.YccccccuuY.', '..YccccuuY..', '...YYYYYY...', '.....YY.....', '....YYYY....', '............'],
    dice: ['............', '.wwwwwwwwww.', '.wkkwwwwkkw.', '.wkkwwwwkkw.', '.wwwwwwwwww.', '.wwwwkkwwww.', '.wwwwkkwwww.', '.wwwwwwwwww.', '.wkkwwwwkkw.', '.wkkwwwwkkw.', '.wwwwwwwwww.', '............'],
    scream: ['..yyyyyyyy..', '.yyyyyyyyyy.', 'yyyyyyyyyyyy', 'yykkyyyykkyy', 'yykkyyyykkyy', 'yyyyyyyyyyyy', 'yyyyykkyyyyy', 'yyyykkkkyyyy', 'yyyykkkkyyyy', '.yyyykkyyyy.', '..yyyyyyyy..', '............'],
    trap: ['............', '............', '.G........G.', '.GG.G..G.GG.', '..GGGGGGGG..', '...GGGGGG...', '..GGGGGGGG..', '.GG.G..G.GG.', '.G........G.', 'bbbbbbbbbbbb', '............', '............'],
    lock: ['....GGGG....', '...G....G...', '...G....G...', '...G....G...', '..yyyyyyyy..', '..yyyyyyyy..', '..yyyykyyy..', '..yyykkkyy..', '..yyyykyyy..', '..yyyyyyyy..', '..YYYYYYYY..', '............'],
    key: ['............', '..yyy.......', '.yy.yy......', '.y...y......', '.yy.yyyyyyyy', '..yyy....y.y', '.........y.y', '............', '............', '............', '............', '............'],
    house: ['.....rr.....', '....rrrr....', '...rrrrrr...', '..rrrrrrrr..', '.rrrrrrrrrr.', 'rrrrrrrrrrrr', '.wwwwwwwwww.', '.wcwwwbbwcw.', '.wwwwwbbwww.', '.wwwwwbbwww.', '.wwwwwbbwww.', '............'],
    owl: ['.b........b.', '.bb......bb.', '.bbbbbbbbbb.', 'bwwwbbbbwwwb', 'bwkwbbbbwkwb', 'bwwwbyybwwwb', '.bbbbyybbbb.', '.bnnbbbbnnb.', '.bnnnbbnnnb.', '..bnnnnnnb..', '...bbbbbb...', '...y....y...'],
    fish: ['............', '............', '.....uuuu...', 'u...uuuuuuu.', 'uu.uuuuuwkuu', '.uuuuuuuuuuu', '.uuuuucuuuu.', 'uu.uuuuuuuu.', 'u...uuuuuu..', '.....uuuu...', '............', '............'],
    fishing: ['..........b.', '.........b..', '........b...', '.......b...g', '......b....g', '.....b.....g', '....b......g', '...b......rr', '..b.......rr', '.bb.........', 'bb..........', '............'],
    bread: ['............', '..yyyyyyyy..', '.yyyyyyyyyy.', 'yyywyywyyyyy', 'yyyyyyyyyyyY', 'yyyyyyyyyyYY', 'YyyyyyyyyyYY', 'YYYYYYYYYYYY', '.YYYYYYYYYY.', '............', '............', '............'],
    berry: ['......ee....', '.....eE.....', '...uu..uu...', '..uuuu.uuuu.', '..uwuu.uwuu.', '..uuuu.uuuu.', '...uu.uu.uu.', '.....uuuu...', '.....uwuu...', '.....uuuu...', '......uu....', '............'],
    palette: ['...wwwwww...', '..wwwwwwwww.', '.wrrwwweeww.', '.wrrwwweeww.', '.wwwwwwwwww.', '.wuuwwwbbww.', '.wuuww.bbww.', '.wwww...www.', '..www..www..', '...wwwww....', '............', '............'],
    thumbUp: ['.....bb.....', '....bnb.....', '....bnb.....', '...bnnb.....', 'bb.bnnnbbbb.', 'bnbbnnnnnnb.', 'bnbnnnnnbb..', 'bnbnnnnnnnb.', 'bnbnnnnnbb..', 'bnbbnnnnnnb.', 'bb..bbbbbb..', '............'],
    thumbDown: ['............', 'bb..bbbbbb..', 'bnbbnnnnnnb.', 'bnbnnnnnbb..', 'bnbnnnnnnnb.', 'bnbnnnnnbb..', 'bnbbnnnnnnb.', 'bb.bnnnbbbb.', '...bnnb.....', '....bnb.....', '....bnb.....', '.....bb.....'],
    music: ['......pppp..', '....pppp.p..', '....p....p..', '....p....p..', '....p....p..', '....p..ppp..', '..ppp.pppp..', '.pppp..pp...', '..pp........', '............', '............', '............'],
    mail: ['............', 'wwwwwwwwwwww', 'wcwwwwwwwwcw', 'wwcwwwwwwcww', 'wwwcwwwwcwww', 'wwwwcrrcwwww', 'wwwwwrrwwwww', 'wwwwwwwwwwww', 'wwwwwwwwwwww', 'wwwwwwwwwwww', '............', '............'],
    chat: ['.wwwwwwwwww.', 'wwwwwwwwwwww', 'wwkkwkkwkkww', 'wwwwwwwwwwww', 'wwkkkwkkkwww', 'wwwwwwwwwwww', '.wwwwwwwwww.', '..ww........', '..w.........', '............', '............', '............'],
    clover: ['............', '..ee....ee..', '.eEee..eeEe.', '.eeEe..eEee.', '..eeeeeeee..', '....eEEe....', '....eEEe....', '..eeeeeeee..', '.eeEe..eEee.', '.eEee.Beeee.', '..ee..B.ee..', '.....B......'],
    knife: ['..........g.', '.........gs.', '........gsg.', '.......gsg..', '......gsg...', '.....gsg....', '....gsg.....', '...BBg......', '..BbB.......', '.BbB........', 'BbB.........', '.B..........'],
    egg: ['....wwww....', '...wwwwww...', '..wwwwwwww..', '..wwemwwww..', '.wwwwwwwmww.', '.wweewwwwww.', '.wwwwwwwwww.', '.wwwwmwweww.', '.wwwwwwwwww.', '..wwwwwwww..', '...wwwwww...', '............'],
    ribbon: ['............', '.mm......mm.', 'mmmm....mmmm', 'mmmmm..mmmmm', 'mmmmmrrmmmmm', 'mmmmmrrmmmmm', 'mmmm.rr.mmmm', '.mm..rr..mm.', '....rr.rr...', '...rr...rr..', '..rr.....rr.', '............'],
    ghost: ['....wwww....', '...wwwwww...', '..wwwwwwww..', '..wkkwwkkw..', '..wkkwwkkw..', '..wwwwwwww..', '..wwwkkwww..', '..wwwwwwww..', '..wwwwwwww..', '..wwwwwwww..', '..w.ww.ww.w.', '............'],
    link: ['............', '..GGG.......', '.G...G......', '.G...GGGG...', '.G...G...G..', '..GGG.....G.', '....G.GGG.G.', '....G.G...G.', '.....GG...G.', '......GGGG..', '............', '............'],
    gift: ['...r....r...', '....r..r....', '.....rr.....', 'uuuuurruuuuu', 'uuuuurruuuuu', 'uuuuurruuuuu', '.uuuurruuuu.', '.uuuurruuuu.', '.uuuurruuuu.', '.uuuurruuuu.', '.uuuurruuuu.', '............'],
    globe: ['....uuuu....', '..uueeuuuu..', '.ueeeeeuuuu.', '.ueeeeuuuee.', 'uuueeuuueeeu', 'uuuuuuueeeeu', 'uuueuuuueeuu', 'uueeeuuuuuuu', '.ueeeuuuuuu.', '.uuueuuuuuu.', '..uuuuuuuu..', '....uuuu....'],
    film: ['............', 'kkkkkkkkkkkk', 'kgkgkgkgkgkk', 'kkkkkkkkkkkk', 'kccccccccccc', 'kcuuuuuuucck', 'kcuuuuuuucck', 'kccccccccccc', 'kkkkkkkkkkkk', 'kgkgkgkgkgkk', 'kkkkkkkkkkkk', '............'],
    xmas: ['.....yy.....', '.....ee.....', '....eeee....', '...eereee...', '....eeee....', '...eeeeyee..', '..eueeeeeee.', '...eeeeee...', '..eeeeeree..', '.eeeeeeeeee.', '.....bb.....', '....bbbb....'],
    pumpkin: ['.....eE.....', '.....E......', '..oooooooo..', '.oooooooooo.', 'ooykyoooykyo', 'oooooooooooo', 'oooooykooooo', 'ooykkkkkkyoo', '.ooyykkyyoo.', '..oooooooo..', '............', '............'],
    beach: ['..ee....yy..', '.eeee..yyyy.', 'eeEeee.yyyy.', '..b.ee..yy..', '..b.........', '...b........', '...b........', '...b........', 'cccbcccccccc', 'uuuuuuuuuuuu', 'yyyyyyyyyyyy', '............'],
    mountain: ['.....ww.....', '....wwww....', '...wwGGww...', '...GGGGGG...', '..GGGGGGGG..', '..GgGGGGGG..', '.GgggGGGGGG.', '.GGgGGGGGGGG', 'GGGGGGGGGGGG', 'EEEEEEEEEEEE', '............', '............'],
    save: ['uuuuuuuuuuu.', 'uwwwwwwwwwuu', 'uwwwwwwwwwuu', 'uwwwwwwwwwuu', 'uuuuuuuuuuuu', 'uuGGGGGGGuuu', 'uuGkkGGGGuuu', 'uuGkkGGGGuuu', 'uuGGGGGGGuuu', 'uuuuuuuuuuuu', '............', '............'],
    pin: ['...rrrrrr...', '..rrrrrrrr..', '..rrwwrrrr..', '..rrwwrrrr..', '..rrrrrrrr..', '...rrrrrr...', '....rrrr....', '.....rr.....', '.....rr.....', '.....rr.....', '............', '............'],
    broom: ['.........b..', '........b...', '.......b....', '......b.....', '.....b......', '....yyy.....', '...yyyyy....', '..yyyyyyy...', '.yyyyyyyy...', 'yy.yy.yy....', '............', '............'],
    check: ['............', '..........ee', '.........ee.', '........ee..', '.......ee...', 'ee....ee....', '.ee..ee.....', '..eeee......', '...ee.......', '............', '............', '............'],
    question: ['...yyyyyy...', '..yyyyyyyy..', '..yy....yy..', '.......yyy..', '......yyy...', '.....yyy....', '.....yy.....', '............', '.....yy.....', '.....yy.....', '............', '............'],
    storm: ['...GGGG.....', '..GGGGGGG...', '.GGGGGGGGGG.', 'GGGGGGGGGGGG', '.GGGGGGGGGG.', '....yy......', '...yy.......', '..yyyyy.....', '....yy......', '...yy..c..c.', '..y...c..c..', '............'],
    fog: ['............', '.gggggggg...', '............', '...ggggggggg', '............', 'ggggggggg...', '............', '..gggggggggg', '............', '.ggggggg....', '............', '............'],
    circus: ['.....rr.....', '.....r......', '....rwwr....', '...rrwwrr...', '..wwrrwwrr..', '.rrwwrrwwrr.', 'wwrrwwrrwwrr', '.wwrrbbrrww.', '.wwrrbbrrww.', '.wwrrbbrrww.', '.YYYYYYYYYY.', '............'],
    swords: ['s..........s', '.s........s.', '..s......s..', '...s....s...', '....s..s....', '.....ss.....', '.....ss.....', '....b..b....', '...b....b...', '.yy......yy.', 'yy........yy', '............'],
    muscle: ['............', '....nnn.....', '...nnnnn....', '...nn.nnn...', '.......nnn..', '..nnnnnnnn..', '.nnnnnnnnnn.', '.nnnnnnnnnn.', '..nnnnnnnn..', '...nnnnnn...', '............', '............'],
    barrel: ['...bbbbbb...', '..bbbbbbbb..', '..GGGGGGGG..', '.bbbbbbbbbb.', '.bbBbbbbBbb.', '.bbbbbbbbbb.', '.GGGGGGGGGG.', '.bbbbbbbbbb.', '..bbbbbbbb..', '..GGGGGGGG..', '...bbbbbb...', '............'],
    pirate: ['kkkkkkkkkkkk', 'kkkkwwwwkkkk', 'kkkwwwwwwkkk', 'kkkwkwwkwkkk', 'kkkwwwwwwkkk', 'kkkkwkwkkkkk', 'kwkkkkkkkkwk', 'kkwkkkkkkwkk', 'kkkwwkkwwkkk', 'kkkkkwwkkkkk', 'kkkwwkkwwkkk', 'kwwkkkkkkwwk'],
    frog: ['............', '..ww....ww..', '.wkwe..ewkw.', '.wwwwwwwwww.', '.eeeeeeeeee.', 'eeeeeeeeeeee', 'eekeeeeeekee', 'eeekkkkkkeee', '.eeeeeeeeee.', 'ee.eeeeee.ee', 'e..........e', '............'],
    bat: ['............', '....P..P....', 'P...PPPP...P', 'PP..PrPr..PP', 'PPP.PPPP.PPP', 'PPPPPPPPPPPP', 'PPPPPPPPPPPP', 'PP.PPPPPP.PP', 'P...PPPP...P', '.....PP.....', '............', '............'],
    glasses: ['............', '............', '............', 'kkkkk..kkkkk', 'kcccckkkccck', 'kcwcck..kwck', 'kcccck..ccck', '.kkkk....kkk', '............', '............', '............', '............'],
    shirt: ['..uuu..uuu..', '.uuuuwwuuuu.', 'uuuuuuuuuuuu', 'uuuuuuuuuuuu', '.uuuuuuuuuu.', '..uuuuuuuu..', '..uuuuuuuu..', '..uuuuuuuu..', '..uuuuuuuu..', '..uuuuuuuu..', '............', '............'],
    pants: ['.UUUUUUUUUU.', '.UuuuuuuuuU.', '.uuuuuuuuuu.', '.uuuuuuuuuu.', '.uuuuu.uuuu.', '.uuuu..uuuu.', '.uuuu..uuuu.', '.uuuu..uuuu.', '.uuuu..uuuu.', '.uuuu..uuuu.', '.UUUU..UUUU.', '............'],
    boot: ['...bbbbb....', '...bbbbb....', '...bbbbb....', '...bbbbb....', '...bbbbb....', '...bbbbb....', '...bbbbbbb..', '..bbbbbbbbb.', '..bbbbbbbbbb', '..BBBBBBBBBB', '............', '............'],
    stop: ['............', '..rrrrrrrr..', '.rrrrrrrrrr.', '.rrwwwwwwrr.', '.rrwwwwwwrr.', '.rrwwwwwwrr.', '.rrwwwwwwrr.', '.rrwwwwwwrr.', '.rrrrrrrrrr.', '..rrrrrrrr..', '............', '............'],
    sprout: ['............', '..ee....ee..', '.eeee..eeee.', '.eeeeeeeeee.', '..eeeEEeee..', '.....E......', '.....E......', '.....E......', '...BBBBBB...', '..BBBBBBBB..', '............', '............'],
    thermo: ['....ww......', '...wrrw.....', '...w..w.k...', '...wrrw.....', '...wrrw.k...', '...wrrw.....', '...wrrw.k...', '..wrrrrw....', '..wrrrrw....', '...wrrw.....', '....ww......', '............'],
    phone: ['...GGGGGG...', '..GkkkkkkG..', '..GccccccG..', '..GccccccG..', '..GccccccG..', '..GccccccG..', '..GccccccG..', '..GccccccG..', '..GkkkkkkG..', '..GkkwwkkG..', '...GGGGGG...', '............'],
    card: ['.wwwwwwwww..', '.wPPPPPPPw..', '.wPpPpPpPw..', '.wPPpPpPPw..', '.wPpPpPpPw..', '.wPPpPpPPw..', '.wPpPpPpPw..', '.wPPpPpPPw..', '.wPpPpPpPw..', '.wPPPPPPPw..', '.wwwwwwwww..', '............'],
    play: ['............', '..ee........', '..eeee......', '..eeeeee....', '..eeeeeeee..', '..eeeeeeeeee', '..eeeeeeee..', '..eeeeee....', '..eeee......', '..ee........', '............', '............'],
    joystick: ['....rr......', '...rrrr.....', '...rrrr.....', '....rr......', '....GG......', '....GG......', '.kkkkkkkkk..', 'kkkkkkkkkkk.', 'kkrkkkkkuuk.', 'kkkkkkkkkkk.', '............', '............'],
    shrug: ['...nnnn.....', '..nnnnnn....', '..nknnkn....', '..nnnnnn....', '...nkkn.....', 'n...nn...n..', '.n.eeee.n...', '..eeeeeee...', '..eeeeeee...', '...eeeee....', '...BB.BB....', '............'],
    farmer: ['..yyyyyyyy..', '.yyyyyyyyyy.', '...nnnnnn...', '...nknnkn...', '...nnnnnn...', '....nnnn....', '..uuuuuuuu..', '.uubuuuubuu.', '.uubuuuubuu.', '.nnuuuuuunn.', '...BB..BB...', '...BB..BB...'],
    witch: ['.....P......', '.....PP.....', '....PPP.....', '....PPPP....', '...PPyPPP...', 'PPPPPPPPPPPP', '...nnnnnn...', '...nknnkn...', '...nnnnnn...', '..PPPPPPPP..', '.PPPPPPPPPP.', '.PPPPPPPPPP.'],
    ninja: ['...kkkkkk...', '..kkkkkkkk..', '..kkkkkkkk..', '..kwwkkwwk..', '..kkkkkkkk..', '..kkkkkkkkrr', '..kkkkkkkk.r', '.kkkkkkkkkk.', '.kkkkkkkkkk.', '.kkkkkkkkkk.', '..kk...kk...', '..kk...kk...'],
    zip: ['..yyyyyyyy..', '.yyyyyyyyyy.', 'yyyyyyyyyyyy', 'yykkyyyykkyy', 'yyyyyyyyyyyy', 'yyyyyyyyyyyy', 'ykgkgkgkgkky', 'yyyyyyyyyyyy', '.yyyyyyyyyy.', '..yyyyyyyy..', '............', '............'],
    wave: ['............', '............', '....u.......', '...uuu...u..', '..uuwuu.uuu.', '.uuuuuuuuuuu', 'uuuuuuuuuuuu', 'cccccccccccc', 'uuuuuuuuuuuu', '............', '............', '............'],
    sparkle: ['.....y......', '.....y......', '....yyy.....', 'yyyyywyyyy..', '....yyy.....', '.....y...y..', '.....y..yyy.', '.........y..', '..y.........', '.yyy........', '..y.........', '............'],
    stopwatch: ['....GGG.....', '.....G......', '...GGGGG....', '..GwwwwwG...', '.GwwwkwwwG..', '.GwwwkwwwG..', '.GwwwkkkwG..', '.GwwwwwwwG..', '.GwwwwwwwG..', '..GwwwwwG...', '...GGGGG....', '............'],
    power: ['.....r......', '..r..r..r...', '.r...r...r..', 'r....r....r.', 'r....r....r.', 'r.........r.', 'r.........r.', '.r.......r..', '..r.....r...', '...rrrrr....', '............', '............'],
    fullscreen: ['ggg......ggg', 'g..........g', 'g..........g', '............', '............', '............', '............', '............', '............', 'g..........g', 'g..........g', 'ggg......ggg'],
    cauldron: ['..e..e.e....', '...e..e..e..', '.GGGGGGGGGG.', 'GeeeeeeeeeeG', 'GGGGGGGGGGGG', 'GkkkkkkkkkkG', 'GkkkkkkkkkkG', 'GkkkkkkkkkkG', '.GkkkkkkkkG.', '..GGGGGGGG..', '..o.o..o.o..', '...ooooo....'],
    flag: ['.bwwwwwww...', '.bwrrwwrrw..', '.bwwwwwwww..', '.bwrrwwrrw..', '.bwwwwwwww..', '.b..........', '.b..........', '.b..........', '.b..........', '.b..........', 'bbb.........', '............'],
    // Túlélőverseny: fegyverek, páncél, láda, szívek
    axe: ['....gggg....', '...gwwgGg...', '...gwgggGg..', '....ggbgGg..', '......bGg...', '.....bb.....', '....bb......', '...bb.......', '..bb........', '.bb.........', 'bb..........', 'b...........'],
    spear: ['..........gw', '.........gwg', '........gwg.', '.......bgg..', '......bb....', '.....bb.....', '....bb......', '...bb.......', '..bb........', '.bb.........', 'bb..........', 'b...........'],
    mace: ['......g.g...', '.....gGGGg..', '....gGgwGGg.', '.....GgGGG..', '....gGGGGGg.', '.....bGgG...', '.....bb.g...', '....bb......', '...bb.......', '..bb........', '.bb.........', 'bb..........'],
    xbow: ['............', '.bbbbbbbbbb.', 'b..........b', '.....g......', 'bbbbbgbbbbbb', 'BBBBBgBBBBBB', '.....g......', '....BbB.....', '....BbB.....', '....BBB.....', '............', '............'],
    apple: ['......E.....', '.....Ee.....', '..rrrbrrr...', '.rrwrrrrrr..', '.rwrrrrrrrR.', '.rrrrrrrrrR.', '.rrrrrrrrRR.', '.rrrrrrrrRR.', '..rrrrrrRR..', '...rrRRRR...', '....RRRR....', '............'],
    pine: ['.....EE.....', '....EeeE....', '...EeeeeE...', '....EeeE....', '...EeeeeE...', '..EeeeeeeE..', '...EeeeeE...', '..EeeeeeeE..', '.EeeeeeeeeE.', 'EEEEEEEEEEEE', '.....bb.....', '.....bb.....'],
    sword: ['..........gw', '.........gwg', '........gwg.', '.......gwg..', '......gwg...', '.....gwg....', '..Y.gwg.....', '...YwG......', '...bYY......', '..bb..Y.....', '.bb.........', 'bb..........'],
    barricade: ['.w........w.', '.b........b.', 'bbbbbbbbbbbb', 'bBBBBBBBBBBb', '.b........b.', 'bbbbbbbbbbbb', 'bBBBBBBBBBBb', '.b........b.', 'bbbbbbbbbbbb', 'bBBBBBBBBBBb', '.B........B.', '............'],
    helmHorn: ['w..........w', 'ww........ww', '.w..GGGG..w.', '.ww.GggGG.ww', '..wGgwggggG.', '...GggggggG.', '...GGGGGGGG.', '...GkkgkkG..', '...GggggggG.', '...GgggggGG.', '....GG..GG..', '............'],
    vestFur: ['............', '.wwwbbbbwww.', '.wwwbBBbwww.', '..wwbbbbww..', '..bbbbbbbb..', '..bbbBBbbb..', '..bbbBBbbb..', '..bbbbbbbb..', '..BBBYYBBB..', '..bbbbbbbb..', '..wbwbbwbw..', '............'],
    legsFur: ['............', '..BBBBBBBB..', '..bbbYYbbb..', '..bbbbbbbb..', '..bbb..bbb..', '..bbb..bbb..', '..bbb..bbb..', '..bbb..bbb..', '..bwb..bwb..', '..www..www..', '..www..www..', '............'],
    bootFur: ['...wwwwww...', '...wwwwww...', '...bbbbb....', '...bbbbb....', '...bBbbb....', '...bbbbb....', '...bbbbbbb..', '..bbbbbbbbb.', '..bbbbbbbbbb', '..BBBBBBBBBB', '............', '............'],
    hoodS: ['............', '....GGGG....', '...GkkkkG...', '..GkkkkkkG..', '..GkkGGkkG..', '..GkcGGckG..', '..GkGGGGkG..', '..GkkGGkkG..', '..GkkkkkkG..', '...GkkkkG...', '....GGGG....', '............'],
    cloakS: ['............', '.GGG....GGG.', '.GkkGGGGkkG.', '.GkkkpppkkG.', '..GkkkpkkkG.', '..GkkkkkkkG.', '..GkPkkkPkG.', '..GkPkkkPkG.', '..GkPkkkPkG.', '..GkPkkkPkG.', '..GGGGGGGGG.', '............'],
    legsS: ['............', '..GGGGGGGG..', '..GkkkkkkG..', '..GkkkkkkG..', '..Gkk..kkG..', '..Gkk..kkG..', '..GkP..PkG..', '..Gkk..kkG..', '..Gkk..kkG..', '..GkG..GkG..', '..GGG..GGG..', '............'],
    bootS: ['...GGGGG....', '...GkkkG....', '...GkkkG....', '...GkpkG....', '...GkkkG....', '...GkkkG....', '...GkkkkkG..', '..GkkkkkkkG.', '..GkkkkkkkkG', '..GGGGGGGGGG', '............', '............'],
    helmDragon: ['o..........o', 'oo........oo', '.oo.RRRR.oo.', '..oRrrrrRo..', '..RrrorrrRR.', '..RrrrrrrrR.', '..RRRRRRRRR.', '..RkkrrkkR..', '..RrYwwYrR..', '...RrrrrR...', '....RwwR....', '............'],
    bodyDragon: ['............', 'o.RR....RR.o', '.oRrRRRRrRo.', '.RrrrYYrrrR.', '..RrorrorR..', '..RrrorrrR..', '..RorrrorR..', '..RrrorrrR..', '..RYYYYYYR..', '..RrorrorR..', '...RRRRRR...', '............'],
    legsDragon: ['............', '..RRRRRRRR..', '..RrrYYrrR..', '..RrorrorR..', '..Rrr..rrR..', '..Ror..orR..', '..Rrr..rrR..', '..Ror..orR..', '..Rrr..rrR..', '..RRR..RRR..', '............', '............'],
    bootDragon: ['...RRRRR....', '...RrrrR....', '...RrorR....', '...RrrrR....', '...RrrrR....', '...RrrrR....', '...RrrrrrRy.', '..RrrrrrrrRy', '..RrrrrrrrrR', '..RRRRRRRRRR', '............', '............'],
    crownIce: ['.....c......', '..c..cc..c..', '..cc.cwc.cc.', '.ccwccwccwcc', '.cccuccuccc.', '.cuuuuuuuuc.', '.cusuuuusuc.', '.cuuuuuuuuc.', '..UUUUUUUU..', '............', '............', '............'],
    plateIce: ['............', '.sc......cs.', '.cwccuuccwc.', '..ccsuuscc..', '..cccuuccc..', '..cwcuucwc..', '..cccuuccc..', '..cscuuscc..', '..UUUUUUUU..', '..cccccccc..', '...cccccc...', '............'],
    legsIce: ['............', '..UUUUUUUU..', '..cwcuucwc..', '..cccuuccc..', '..ccc..ccc..', '..cwc..cwc..', '..ccc..ccc..', '..ccc..ccc..', '..scc..ccs..', '..ccc..ccc..', '..UUU..UUU..', '............'],
    bootIce: ['...ccccc....', '...cwwcc....', '...ccccc....', '...cuuuc....', '...ccccc....', '...ccccc....', '...cccccccs.', '..ccccccccc.', '..cccccccccc', '..UUUUUUUUUU', '............', '............'],
    wreath: ['............', '..e..ee..e..', '.eEe.eEe.eEe', '.eEeeEEeeEe.', 'eEeEEeeEEeEe', 'eEe.rEEr.eEe', '.EeEeeeeEeE.', '..EEEEEEEE..', '............', '............', '............', '............'],
    tunicLeaf: ['............', '.eE......Ee.', '.EeeEeeEeeE.', '..EeeEEeeE..', '..EeEeeEeE..', '..EeeeeeeE..', '..EeEeeEeE..', '..BBBBBBBB..', '..EeeBBeeE..', '..EeeeeeeE..', '...EeEEeE...', '............'],
    legsLeaf: ['............', '..BBBBBBBB..', '..EeeeeeeE..', '..EeEeeEeE..', '..Eee..eeE..', '..EEe..eEE..', '..Eee..eeE..', '..EeE..EeE..', '..Eee..eeE..', '..EEE..EEE..', '............', '............'],
    bootLeaf: ['...eEeEe....', '...EeEeE....', '...bbbbb....', '...bbbbb....', '...bBbbb....', '...bbbbb....', '...bbbbbbb..', '..bbbbbbbbb.', '..bbbbbbbbbb', '..BBBBBBBBBB', '............', '............'],
    helmet: ['............', '....GGGG....', '...GggggG...', '..GgwgggggG.', '..GwggggggG.', '..GggggggGG.', '..GGGGGGGGG.', '..GkkkGkkkG.', '..GgggGgggG.', '..GggGGGggG.', '...GG...GG..', '............'],
    chestplate: ['............', '.GG......GG.', '.GgG....GgG.', '.GggGGGGggG.', '.GgwggggggG.', '..GwgggggG..', '..GggggggG..', '..GggGGggG..', '..GggggggG..', '..GggggggG..', '...GGGGGG...', '............'],
    greaves: ['............', '..GGGGGGGG..', '..GgwggggG..', '..GwgGGggG..', '..Ggg..ggG..', '..Ggg..ggG..', '..Ggg..ggG..', '..Ggg..ggG..', '..Ggg..ggG..', '..Ggg..ggG..', '..GGG..GGG..', '............'],
    arrow: ['.........ggg', '..........gg', '.........b.g', '........b...', '.......b....', '......b.....', '.....b......', '....b.......', '.r.b........', '.rrb........', '..rr........', '............'],
    fist: ['............', '............', '....nnnnn...', '...nnnnnnn..', '..nnbnbnbnn.', '..nnnnnnnnn.', '..nnnnnnnnn.', '...nnnnnnn..', '....nnnnn...', '.....bbb....', '.....bbb....', '............'],
    treasure: ['............', '..bbbbbbbb..', '.bBBBBBBBBb.', '.bbbbbbbbbb.', '.YYYYYYYYYY.', '.bbbbyybbbb.', '.bBBBYYBBBb.', '.bbbbbbbbbb.', '.bBBBBBBBBb.', '.bbbbbbbbbb.', '.YYYYYYYYYY.', '............'],
    heartHalf: ['............', '..rr....GG..', '.rrrr..GGGG.', 'rrwrrrGGGGGG', 'rrrrrrGGGGGG', 'rrrrrrGGGGGG', '.rrrrrGGGGG.', '..rrrrGGGG..', '...rrrGGG...', '....rrGG....', '.....rG.....', '............'],
    heartEmpty: ['............', '..GG....GG..', '.GGGG..GGGG.', 'GGGGGGGGGGGG', 'GGGGGGGGGGGG', 'GGGGGGGGGGGG', '.GGGGGGGGGG.', '..GGGGGGGG..', '...GGGGGG...', '....GGGG....', '.....GG.....', '............'],
    armorPt: ['............', '.ss......ss.', '.sgs....sgs.', '.sggssssggs.', '.sgwggggggs.', '..swgggggs..', '..sggggggs..', '..sggssggs..', '..sggggggs..', '..sggggggs..', '...ssssss...', '............'],
    armorHalf: ['............', '.ss......GG.', '.sgs....GGG.', '.sggssGGGGG.', '.sgwggGGGGG.', '..swggGGGG..', '..sgggGGGG..', '..sggsGGGG..', '..sgggGGGG..', '..sgggGGGG..', '...sssGGG...', '............'],
    armorEmpty: ['............', '.GG......GG.', '.GGG....GGG.', '.GGGGGGGGGG.', '.GGGGGGGGGG.', '..GGGGGGGG..', '..GGGGGGGG..', '..GGGGGGGG..', '..GGGGGGGG..', '..GGGGGGGG..', '...GGGGGG...', '............'],
  };

  /* Melyik emoji melyik ikon (több emoji is ugyanarra mutathat). A tipográfiai jeleket (✕ ← ✓ ✦ ♥ ▼) szövegként hagyjuk. */
  const MAP = {
    '🐺': 'wolf', '😈': 'devil', '🌙': 'moon', '🌕': 'moon', '☀': 'sun', '🌅': 'sun', '💀': 'skull', '☠': 'skull', '😵': 'skull',
    '💘': 'heart', '💚': 'heart', '💔': 'heartbreak', '🧪': 'potion', '🫗': 'potion', '🔫': 'gun', '🍖': 'meat', '😋': 'meat', '🥫': 'meat',
    '🛡': 'shield', '⚖': 'scales', '🪢': 'rope', '🎯': 'target', '⚠': 'warn', '⛔': 'warn', '❗': 'warn', '🆘': 'warn', '🔮': 'crystal',
    '🎭': 'mask', '🃏': 'card', '🂠': 'card', '🥷': 'ninja', '🤐': 'zip', '🤫': 'zip', '🙈': 'zip', '🏹': 'bow', '🏮': 'lantern', '🕯': 'candle',
    '🔦': 'torch', '🔊': 'soundOn', '🔇': 'soundOff', '🔕': 'soundOff', '🔈': 'soundOff', '🪙': 'coin', '🏆': 'trophy', '🏁': 'flag',
    '🐾': 'paw', '🎩': 'tophat', '👑': 'crown', '💤': 'sleep', '😴': 'sleep', '🥱': 'sleep', '💥': 'boom', '📜': 'scroll', '📋': 'scroll',
    '📖': 'book', '📓': 'book', '📕': 'book', '🚪': 'door', '🗳': 'ballot', '💧': 'drop', '🩸': 'blood', '🛒': 'cart', '👥': 'group',
    '🧑‍🌾': 'farmer', '🧓': 'elder', '👧': 'girl', '🔔': 'bell', '👁': 'eye', '🔍': 'search', '🔎': 'search', '🧱': 'brick', '🪵': 'log',
    '🍺': 'beer', '🥶': 'snow', '❄': 'snow', '🔥': 'fire', '🪞': 'mirror', '🎲': 'dice', '🔄': 'dice', '🌀': 'dice', '😱': 'scream', '😳': 'scream',
    '🪤': 'trap', '🔒': 'lock', '🔑': 'key', '🏚': 'house', '🏘': 'house', '🏡': 'house', '🏠': 'house', '🦉': 'owl', '🐟': 'fish', '🎣': 'fishing',
    '🍞': 'bread', '🧺': 'bread', '🫐': 'berry', '🎨': 'palette', '✏': 'palette', '👍': 'thumbUp', '👎': 'thumbDown', '🎵': 'music',
    '📨': 'mail', '💬': 'chat', '👻': 'ghost', '🍀': 'clover', '🔪': 'knife', '🥚': 'egg', '🎀': 'ribbon', '🔗': 'link', '🎁': 'gift', '🌍': 'globe', '🎬': 'film', '🎄': 'xmas', '🎃': 'pumpkin',
    '🏖': 'beach', '⛰': 'mountain', '💾': 'save', '👉': 'pin', '📍': 'pin', '🧹': 'broom', '✅': 'check', '✔': 'check', '🕹': 'joystick',
    '🤷': 'shrug', '❔': 'question', '⛈': 'storm', '🌫': 'fog', '🎪': 'circus', '🎡': 'circus', '⚔': 'swords', '💪': 'muscle', '🛢': 'barrel',
    '🏴‍☠️': 'pirate', '🐸': 'frog', '🦇': 'bat', '🕶': 'glasses', '👕': 'shirt', '👖': 'pants', '👢': 'boot', '⏹': 'stop', '🌱': 'sprout',
    '🌾': 'sprout', '🌡': 'thermo', '📱': 'phone', '✨': 'sparkle', '⏻': 'power', '⛶': 'fullscreen', '🍲': 'cauldron', '⏱': 'stopwatch',
    '🌊': 'wave', '🧙': 'witch', '🗡': 'sword', '⛑': 'helmet', '🪖': 'helmet', '👊': 'fist', '🧰': 'treasure', '🎒': 'treasure', '🌲': 'pine', '🌳': 'pine'
  };

  /* -------------------------------------------------------------- rajzolás */

  const SIZE = 14;   // 12 + körvonal
  const cache = new Map();
  /** Egy ikon vászonra rajzolva (körvonallal, csillanással), 14×14 képpont. */
  function canvas(name) {
    if (cache.has(name)) return cache.get(name);
    const rows = ICONS[name];
    if (!rows) return null;
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const g = c.getContext('2d');
    const at = (x, y) => { const r = rows[y]; return r && x >= 0 && x < 12 ? r[x] : '.'; };
    const filled = (x, y) => { const ch = at(x, y); return ch && ch !== '.'; };
    g.fillStyle = PAL.k;
    for (let y = -1; y <= 12; y++) for (let x = -1; x <= 12; x++) {
      if (filled(x, y)) continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) g.fillRect(x + 1, y + 1, 1, 1);
    }
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      const ch = at(x, y);
      if (!ch || ch === '.') continue;
      g.fillStyle = PAL[ch] || PAL.g;
      g.fillRect(x + 1, y + 1, 1, 1);
      // csillanás: a kitöltés legfelső képpontja kicsit világosabb
      if (!filled(x, y - 1) && ch !== 'k' && ch !== 'w') { g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(x + 1, y + 1, 1, 1); }
    }
    cache.set(name, c);
    return c;
  }
  const urls = new Map();
  function url(name) {
    if (!urls.has(name)) { const c = canvas(name); urls.set(name, c ? c.toDataURL() : ''); }
    return urls.get(name);
  }

  /** <img class="ic"> HTML-ként (szövegbe illeszthető). */
  function html(name, cls) {
    const u = url(name);
    return u ? '<img class="ic' + (cls ? ' ' + cls : '') + '" src="' + u + '" alt="" draggable="false">' : '';
  }
  function node(name, cls) {
    const u = url(name);
    if (!u) return null;
    const i = document.createElement('img');
    i.className = 'ic' + (cls ? ' ' + cls : '');
    i.src = u; i.alt = ''; i.draggable = false;
    return i;
  }

  /* --------------------------------------------- emojik felismerése és cseréje */

  const KEYS = Object.keys(MAP).sort((a, b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Ismert emoji (változatjelzővel vagy anélkül), vagy bármilyen más emoji (azt kihagyjuk).
  const RE = new RegExp('(' + KEYS.map(esc).join('|') + ')\\uFE0F?|\\p{Extended_Pictographic}(\\uFE0F|\\u200D\\p{Extended_Pictographic})*\\uFE0F?', 'gu');
  const TEST = new RegExp(RE.source, 'u');
  const nameOf = em => MAP[em] || MAP[em.replace(/️/g, '')] || null;
  // Ezek nem emojik, hanem betűjelek — maradnak (lapozó nyilak, szív, pipa, ©…).
  const KEEP = new Set(['▶', '◀', '♥', '✔', '©', '®', '™', '‼', '↔', '↕', '⬅', '➡', '⬆', '⬇', '▪', '▫', '◻', '◼']);
  /** Szöveg emojik nélkül (vászonra, <option>-be, title-be). */
  const strip = s => String(s).replace(RE, m => (KEEP.has(m) ? m : '')).replace(/^\s+/, '').replace(/\s{2,}/g, ' ');
  /** Az első emoji ikonneve a szövegben (pl. egy felirat előtti jelhez). */
  function first(s) { const m = String(s).match(RE); return m ? nameOf(m[0]) : null; }

  /** Egy szövegcsomópont emojijait ikonra cseréli. */
  function convertText(tn) {
    const s = tn.nodeValue;
    if (!TEST.test(s)) return;
    if (![...s.matchAll(RE)].some(m => !KEEP.has(m[0]))) return;
    const parent = tn.parentNode;
    if (!parent) return;
    const tag = parent.nodeName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') return;
    if (tag === 'OPTION' || tag === 'TITLE') { tn.nodeValue = strip(s); return; }
    const frag = document.createDocumentFragment();
    let last = 0;
    s.replace(RE, (m, _a, _b, off) => {
      if (KEEP.has(m)) return m;          // tipográfiai jel: marad szövegként
      if (off > last) frag.appendChild(document.createTextNode(s.slice(last, off)));
      const n = nameOf(m);
      const img = n && node(n);
      if (img) frag.appendChild(img);
      last = off + m.length;
      return m;
    });
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
    parent.replaceChild(frag, tn);
  }
  function convert(rootEl) {
    if (!rootEl) return;
    if (rootEl.nodeType === 3) { convertText(rootEl); return; }
    if (rootEl.nodeType !== 1) return;
    if (rootEl.title && TEST.test(rootEl.title)) rootEl.title = strip(rootEl.title);
    if (rootEl.placeholder && TEST.test(rootEl.placeholder)) rootEl.placeholder = strip(rootEl.placeholder);
    const w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(convertText);
    for (const e of rootEl.querySelectorAll('[title],[placeholder]')) {
      if (e.title && TEST.test(e.title)) e.title = strip(e.title);
      if (e.placeholder && TEST.test(e.placeholder)) e.placeholder = strip(e.placeholder);
    }
  }
  /** Mostantól minden új vagy változó szöveg emojija ikonná válik az oldalon. */
  function watch() {
    const css = document.createElement('style');
    css.textContent = 'img.ic { width: 1.15em; height: 1.15em; vertical-align: -0.2em; image-rendering: pixelated; margin: 0 .12em; display: inline-block; }' +
      'img.ic.big { width: 1.8em; height: 1.8em; }';
    document.head.appendChild(css);
    // CSS-ből is elérhetők: var(--ic-NÉV)
    const vars = Object.keys(ICONS).map(n => '--ic-' + n + ': url(' + url(n) + ');').join('');
    const st = document.createElement('style');
    st.textContent = ':root{' + vars + '}';
    document.head.appendChild(st);
    convert(document.body);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') convertText(m.target);
        else for (const n of m.addedNodes) convert(n);
        if (m.type === 'attributes' && m.target.nodeType === 1) convert(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  }

  /** Phaser-textúra egy ikonból (névvel vagy emojival). Visszaadja a kulcsot, vagy null-t. */
  function texture(scene, nameOrEmoji) {
    const name = ICONS[nameOrEmoji] ? nameOrEmoji : nameOf(String(nameOrEmoji || '').trim()) || first(nameOrEmoji);
    if (!name) return null;
    const key = 'ic_' + name;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas(name));
    return key;
  }

  /** Színváltozat egy ikonból (a pixelek betűit cseréli, pl. vasból arany): ICONS[name] lesz. */
  function variant(base, name, swap) {
    if (ICONS[name] || !ICONS[base]) return name;
    ICONS[name] = ICONS[base].map(r => r.replace(/./g, ch => swap[ch] || ch));
    return name;
  }

  root.FALU_ICONS = { ICONS, MAP, canvas, url, html, node, strip, first, convert, watch, texture, nameOf, variant };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
    else watch();
  }
})(typeof self !== 'undefined' ? self : this);
