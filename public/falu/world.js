/* A 2D falu térképei és ütközése — szerver és böngésző közösen használja,
   így a kliens ugyanúgy mozog, ahogy a szerver ellenőrzi.

   Hat térkép van, mindegyik saját elrendezéssel: más helyen a főtér, a házak, a
   templom, a víz — ettől minden térképen más a jó taktika. Ami közös: 12 lakóház,
   egy boszorkánykunyhó, egy templom, főtér kúttal, akasztófával, pékbódéval és négy
   lámpással; így minden szerep és szabály ugyanúgy működik.

   FALU.get(kulcs) adja egy térkép világát. Maga a FALU objektum az éppen kiválasztott
   térképé (alapból a nyári); a böngésző FALU.select(kulcs)-csal vált. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FALU = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TILE = 16;
  const MAIN_W = 48;         // a szabadtéri falu szélessége
  const W = 90;              // tőle jobbra, a sötétben vannak a házak belső szobái
  const H = 36;
  const SPEED = 72;          // képpont / mp
  const HEAR_RADIUS = 8 * TILE;

  /*
   * Csempék:
   *   .  fű / hó / homok (a térkép talaja)          ,  virág / dér / falevél / kagyló
   *   :  földút        =  macskakő (főtér)        _  homokpart (járható)    #  fahíd
   *   ~  víz / jég / tenger                         T  fa (térképenként tölgy, fenyő, pálma…)
   *   B  bokor, sövény W  kút         L  lámpás     ^  szikla (a hegyen a kilátást is eltakarja)
   *   Q  töklámpás     +  sírkő       *  karácsonyfa   F  kerítés   m  sírhalom   Z  hóember
   *   R  cserépteto    K  palatető (templom)        H  fal   O  ablak   D  ajtó
   *   G  akasztófa     S  pékbódé
   * Belül:
   *   P  padló         M  lábtörlő (kijárat)                   X  semmi (a szobák között)
   *   I  hátsó fal     n  belső ablak     f  kandalló          J  oldalfal
   *   b  ágy (fej)     v  ágy (láb)       t  asztal gyertyával c  láda
   *   u  üst           h  polc            a  oltár             p  templompad
   */
  const SOLID = new Set(['~', 'T', 'B', 'W', 'L', 'R', 'K', 'H', 'O', 'D', '^', 'Q', '+', '*', 'F', 'Z',
                         'X', 'I', 'n', 'f', 'J', 'b', 'v', 't', 'c', 'u', 'h', 'a', 'p', 'G', 'S', 'r']);
  /** Középületek: nincs gazdájuk, nem zárhatók be, nincs bennük kandalló/ágy/kamra. */
  const PUBLIC_KINDS = new Set(['church', 'stable', 'mine']);

  /**
   * A térképek. theme: hogyan néz ki; coldMul: éjjel mennyire gyorsan fázol;
   * snowPrints: a hóban mindenki nyomot hagy; los: a sziklák eltakarják a kilátást;
   * fogMul: köd miatt kisebb éjszakai látótáv.
   */
  const MAPS = {
    nyar: {
      name: 'Nyári falu', emoji: '☀️', desc: 'Két házsor, középen a főtér, délkeleten a tó. A kiegyensúlyozott alap.',
      theme: { ground: 'grass', trees: 'oak', water: 'pond', weather: null }, coldMul: 1, nightDark: 0.9
    },
    tel: {
      name: 'Téli falu', emoji: '❄️', desc: 'Zárt, tömör falu a tér körül. A hóban mindenki nyomot hagy éjjel — reggel látszik, ki merre járt. Éjjel gyorsan fázol.',
      theme: { ground: 'snow', trees: 'snowpine', water: 'ice', weather: 'snow', roofSnow: true }, coldMul: 1.6, nightDark: 0.8, snowPrints: true
    },
    karacsony: {
      name: 'Karácsonyi falu', emoji: '🎄', desc: 'Hosszú utcák a főtértől a templomig. Aki az utca végén lakik, messze van mindentől.',
      theme: { ground: 'snow', trees: 'snowpine', water: 'ice', weather: 'snow', roofSnow: true, lights: true }, coldMul: 1.5, nightDark: 0.8
    },
    halloween: {
      name: 'Halloween', emoji: '🎃', desc: 'Szétszórt házak, középen temető, sövénylabirintus. Éjjel köd: kisebb a látótáv. Töklámpások világítanak.',
      theme: { ground: 'autumn', trees: 'bare', water: 'pond', weather: 'leaves', bats: true, night: 0x14061f }, coldMul: 1.1, nightDark: 0.9, fogMul: 0.8
    },
    strand: {
      name: 'Nyári strand', emoji: '🏖️', desc: 'Egy lagúna kettévágja a falut, csak két híd vezet át. A hidaknál lehet lesben állni. Éjjel sem fázol.',
      theme: { ground: 'grass', trees: 'palm', water: 'sea', weather: null }, coldMul: 0, nightDark: 0.85
    },
    hegy: {
      name: 'Hegyi falu', emoji: '⛰️', desc: 'Felső és alsó falu, köztük sziklafal egyetlen szerpentinnel. A sziklák eltakarják a kilátást. Hideg éjszakák.',
      theme: { ground: 'alpine', trees: 'pine', water: 'pond', weather: 'mist' }, coldMul: 1.3, nightDark: 0.9, los: true
    }
  };
  const MAP_KEYS = Object.keys(MAPS);
  const DEFAULT_MAP = 'nyar';

  /** Determinisztikus véletlen: mindenki ugyanazt a falut látja. */
  function prng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ==================================================================== elrendezések
   * Minden elrendezés a falu magját rajzolja meg (utak, főtér, házak, víz) egy
   * közös eszközkészlettel; a szélek, a fák és a belső szobák ezután közösek.
   * A házak mindig délre néznek: az ajtó a fal közepén, előtte ösvény az útig.
   */
  const LAYOUTS = {
    /* ------------------------------------------------------------ nyári falu */
    nyar(B) {
      B.plaza(18, 13, 29, 20, { well: [23, 16], gallows: [27, 14], bakery: [20, 19] });
      B.hline(3, 44, 10, ':');
      B.hline(3, 44, 28, ':');
      B.hline(3, 17, 18, ':');
      B.hline(30, 44, 18, ':');
      for (const x of [23, 24]) { B.vline(x, 10, 12, ':'); B.vline(x, 21, 28, ':'); }
      B.vline(3, 10, 28, ':');
      B.vline(44, 10, 28, ':');
      for (const x of [5, 11, 17, 27, 33, 39]) B.house(x, 4, { road: 10, district: 'a felső házsorban' });
      for (const x of [5, 11, 17, 27, 33, 39]) B.house(x, 24, { road: 28, district: 'az alsó házsorban' });
      B.house(6, 13, { road: 18, kind: 'hut' });
      B.house(36, 12, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 18, yard: true });
      B.lake(40, 30.6, 4.6, 1.9, 28, 34, 33, 46);
      return {
        forest: [0, 29, 15, 35],
        tasks: { well: [23, 17], church: [37, 17], pond: [40, 28], herb1: [8, 30], herb2: [13, 32], herb3: [43, 3] },
        places: [['a tónál', 33, 28, 47, 35], ['a templomnál', 35, 11, 47, 19], ['a boszorkánykunyhónál', 0, 11, 11, 20], 'EDGE',
                 ['a felső házsornál', 0, 0, 47, 9], ['az alsó házsornál', 0, 21, 47, 28]],
        edgeName: 'az erdőszélen'
      };
    },

    /* ------------------------------------------------- téli falu: zárt, tömör */
    tel(B) {
      B.plaza(17, 11, 30, 18, { well: [23, 14], gallows: [28, 12], bakery: [19, 17] });
      B.hline(4, 43, 9, ':');
      B.hline(4, 16, 15, ':');
      B.hline(31, 43, 15, ':');
      B.hline(4, 43, 25, ':');
      B.vline(4, 9, 25, ':');
      B.vline(43, 9, 25, ':');
      for (const x of [23, 24]) { B.vline(x, 10, 10, ':'); B.vline(x, 19, 24, ':'); }
      for (const x of [8, 14, 26, 32]) B.house(x, 4, { road: 9, district: 'az északi sorban' });
      B.house(37, 3, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 9, yard: true });
      for (const x of [5, 11, 32, 38]) B.house(x, 11, { road: 15, district: 'a tér két oldalán' });
      for (const x of [8, 14, 26, 32]) B.house(x, 21, { road: 25, district: 'a déli sorban' });
      B.house(38, 21, { road: 25, kind: 'hut' });
      B.lake(12, 30, 6, 2, 27, 33, 5, 19);
      return {
        forest: [28, 28, 47, 35],
        tasks: { well: [23, 15], church: [38, 8], pond: [12, 27], herb1: [44, 31], herb2: [33, 31], herb3: [22, 2] },
        places: [['a befagyott tónál', 4, 26, 20, 35], ['a templomnál', 36, 2, 45, 8], ['a boszorkánykunyhónál', 37, 20, 44, 26], 'EDGE',
                 ['az északi sornál', 0, 0, 47, 9], ['a déli sornál', 0, 20, 47, 26]],
        edgeName: 'a fenyvesben'
      };
    },

    /* ----------------------------------------- karácsonyi falu: hosszú utcák */
    karacsony(B) {
      B.plaza(3, 11, 11, 22, { well: [5, 19], gallows: [10, 12], bakery: [4, 21], xmas: [7, 15] });
      B.hline(12, 44, 8, ':');
      B.hline(12, 44, 16, ':');
      B.hline(12, 44, 25, ':');
      B.vline(12, 8, 30, ':');
      B.vline(37, 8, 25, ':');
      B.hline(3, 12, 30, ':');
      for (const x of [13, 19, 25, 31]) B.house(x, 4, { road: 8, district: 'a felső utcában' });
      for (const x of [13, 19, 25, 31]) B.house(x, 12, { road: 16, district: 'a főutcán' });
      for (const x of [13, 19, 25, 31]) B.house(x, 21, { road: 25, district: 'az alsó utcában' });
      B.house(3, 26, { road: 30, kind: 'hut' });
      B.house(38, 10, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 16, yard: true });
      B.lake(41, 5, 3.4, 1.5, 3, 7, 37, 45);
      return {
        forest: [38, 27, 47, 35],
        tasks: { well: [5, 20], church: [41, 17], pond: [41, 8], herb1: [44, 29], herb2: [26, 30], herb3: [20, 2] },
        places: [['a karácsonyfánál', 5, 13, 9, 17], ['a templomnál', 37, 11, 45, 17], ['a befagyott tónál', 36, 2, 46, 8],
                 ['a boszorkánykunyhónál', 2, 25, 9, 31], 'EDGE',
                 ['a felső utcában', 12, 2, 37, 8], ['a főutcán', 12, 11, 37, 17], ['az alsó utcában', 12, 20, 37, 26]],
        edgeName: 'a fenyvesben'
      };
    },

    /* ----------------------------------------- Halloween: temető, labirintus */
    halloween(B) {
      B.plaza(18, 3, 29, 8, { well: [23, 5], gallows: [27, 4], bakery: [20, 7] });
      B.hline(3, 44, 11, ':');
      B.hline(3, 44, 27, ':');
      B.hline(3, 44, 33, ':');
      B.vline(3, 11, 33, ':');
      B.vline(44, 11, 33, ':');
      for (const x of [23, 24]) B.vline(x, 9, 10, ':');
      for (const x of [5, 11, 32, 38]) B.house(x, 3, { road: 11, district: 'a tér melletti házakban' });
      B.house(20, 13, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 27 });
      for (const x of [4, 10, 33, 39]) B.house(x, 14, { road: 27, district: 'a temető melletti házakban' });
      for (const x of [6, 12, 31, 37]) B.house(x, 29, { road: 33, district: 'a déli házakban' });
      B.house(20, 29, { road: 33, kind: 'hut' });
      B.lake(27.5, 30, 2.4, 1.6, 28, 32, 25, 30);
      // Temető a templom előtt: kovácsoltvas kerítés, kapuk északon, délen és a két oldalon
      for (let x = 16; x <= 31; x++) { if (x < 22 || x > 24) B.setIf(x, 17, 'F', '.'); if (x !== 23) B.setIf(x, 26, 'F', '.'); }
      for (let y = 17; y <= 26; y++) { if (y !== 21) { B.setIf(16, y, 'F', '.'); B.setIf(31, y, 'F', '.'); } }
      // Sírok két rendezett sorban, mindegyik előtt sírhalom
      for (const x of [18, 20, 26, 28]) for (const y of [19, 23]) { B.setIf(x, y, '+', '.'); B.setIf(x, y + 1, 'm', '.'); }
      return {
        forest: null,
        tasks: { well: [23, 6], church: [22, 18], pond: [27, 28], herb1: [7, 23], herb2: [42, 30], herb3: [16, 2] },
        places: [['a templomnál', 19, 12, 27, 18], ['a temetőben', 16, 12, 31, 26], ['a ködös tónál', 24, 27, 31, 33],
                 ['a boszorkánykunyhónál', 19, 28, 25, 33], 'EDGE',
                 ['a tér melletti házaknál', 0, 2, 47, 10], ['a déli házaknál', 0, 28, 47, 35]],
        edgeName: 'a holt erdőben'
      };
    },

    /* --------------------------------------- strand: lagúna két híddal */
    strand(B) {
      // A lagúna kettévágja a falut; csak az északi és a déli hídon lehet átkelni.
      for (let y = 2; y <= 29; y++) B.hline(22, 25, y, '~');
      B.plaza(5, 12, 17, 20, { well: [11, 16], gallows: [15, 13], bakery: [7, 19] });
      B.hline(3, 44, 9, ':');
      B.hline(3, 44, 26, ':');
      B.hline(26, 44, 17, ':');
      B.vline(3, 9, 26, ':');
      B.vline(26, 9, 26, ':');
      for (const x of [11, 12]) { B.vline(x, 10, 11, ':'); B.vline(x, 21, 25, ':'); }
      for (const x of [22, 23, 24, 25]) { B.set(x, 9, '#'); B.set(x, 26, '#'); }
      for (const x of [4, 10, 16]) B.house(x, 4, { road: 9, district: 'a lagúna nyugati partján' });
      for (const x of [27, 33, 39]) B.house(x, 4, { road: 9, district: 'a lagúna keleti partján' });
      B.house(27, 11, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 17, yard: true });
      for (const x of [35, 41]) B.house(x, 13, { road: 17, district: 'a lagúna keleti partján' });
      for (const x of [4, 15]) B.house(x, 22, { road: 26, district: 'a lagúna nyugati partján' });
      for (const x of [27, 33]) B.house(x, 22, { road: 26, district: 'a lagúna keleti partján' });
      B.house(39, 22, { road: 26, kind: 'hut' });
      // Tengerpart: homok, aztán hullámzó partvonal
      for (let y = 27; y < H; y++) {
        for (let x = 0; x < MAIN_W; x++) {
          if (B.get(x, y) === '~') continue;
          const shore = 30 + Math.round(Math.sin(x * 0.45) * 0.8 + Math.sin(x * 0.17 + 1) * 0.6);
          B.set(x, y, y >= shore ? '~' : '_');
        }
      }
      // Móló a tengerbe — a végéről is lehet horgászni.
      for (let y = 27; y <= 33; y++) B.set(34, y, '#');
      return {
        forest: null,
        noEdge: (x, y) => y >= 27 || (x >= 22 && x <= 25 && y >= 2),
        sparse: 0.03,
        tasks: { well: [11, 17], church: [30, 18], pond: [40, 29], herb1: [8, 29], herb2: [21, 15], herb3: [44, 3] },
        places: [['az északi hídon', 21, 8, 26, 10], ['a déli hídon', 21, 25, 26, 27], ['a lagúnánál', 20, 2, 27, 29],
                 ['a tengerparton', 0, 27, 47, 35], ['a templomnál', 26, 11, 34, 17], ['a boszorkánykunyhónál', 38, 20, 45, 26],
                 'EDGE', ['a nyugati parton', 0, 0, 21, 35], ['a keleti parton', 26, 0, 47, 35]],
        edgeName: 'a falu szélén'
      };
    },

    /* --------------------------------------- hegyi falu: két szint, szerpentin */
    hegy(B) {
      // Sziklafal a két falurész között; csak egy szerpentin vezet át rajta.
      for (let y = 13; y <= 17; y++) B.hline(0, MAIN_W - 1, y, '^');
      B.hline(3, 44, 11, ':');
      for (const [x0, y0, x1, y1] of [[42, 12, 42, 13], [36, 13, 42, 13], [36, 13, 36, 15], [36, 15, 42, 15], [42, 15, 42, 18]]) {
        if (x0 === x1) B.vline(x0, y0, y1, ':'); else B.hline(x0, x1, y0, ':');
      }
      for (const x of [4, 10, 16, 22, 28]) B.house(x, 6, { road: 11, district: 'a felső faluban' });
      B.house(35, 5, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 11, yard: true });
      B.plaza(18, 21, 29, 26, { well: [23, 23], gallows: [27, 22], bakery: [20, 25] });
      B.hline(3, 44, 19, ':');
      for (const x of [23, 24]) B.vline(x, 20, 20, ':');
      B.hline(3, 17, 26, ':');
      B.hline(30, 44, 26, ':');
      B.hline(3, 44, 33, ':');
      B.vline(3, 19, 33, ':');
      B.vline(44, 19, 33, ':');
      for (const x of [4, 10]) B.house(x, 21, { road: 26, district: 'az alsó faluban' });
      B.house(31, 21, { road: 26, district: 'az alsó faluban' });
      B.house(38, 21, { road: 26, kind: 'hut' });
      for (const x of [4, 10, 31, 37]) B.house(x, 29, { road: 33, district: 'az alsó faluban' });
      B.lake(23.5, 30, 4.5, 1.8, 28, 32, 18, 29);
      return {
        forest: [0, 2, 47, 4],
        edge: '^',
        tasks: { well: [23, 24], church: [37, 10], pond: [23, 28], herb1: [12, 18], herb2: [44, 30], herb3: [4, 3] },
        places: [['a szerpentinen', 35, 12, 43, 18], ['a hegyi tónál', 17, 27, 30, 32], ['a templomnál', 34, 4, 42, 10],
                 ['a boszorkánykunyhónál', 37, 20, 43, 25], ['a sziklafalnál', 0, 12, 47, 18], 'EDGE',
                 ['a felső faluban', 0, 0, 47, 12], ['az alsó faluban', 0, 18, 47, 35]],
        edgeName: 'a sziklák alatt'
      };
    }
  };

  // Térképenként más feliratú éjjeli feladatok.
  const TASK_LABELS = {
    nyar: { pond: 'Varsát nézni a tónál', herb1: 'Gyógyfüvet szedni az erdőszélen', herb2: 'Gombát szedni a fák alatt', herb3: 'Rőzsét gyűjteni az északi erdőben' },
    tel: { pond: 'Léket vágni a befagyott tavon', herb1: 'Fenyőtobozt gyűjteni', herb2: 'Nyomokat keresni a hóban', herb3: 'Rőzsét kiásni a hó alól' },
    karacsony: { pond: 'Léket vágni a befagyott tavon', herb1: 'Fenyőágat vágni a koszorúhoz', herb2: 'Fagyöngyöt szedni', herb3: 'Rőzsét kiásni a hó alól' },
    halloween: { pond: 'Varsát nézni a ködös tónál', herb1: 'Varázsfüvet szedni a labirintusban', herb2: 'Mérges gombát gyűjteni', herb3: 'Szárazágat gyűjteni a holt erdőben' },
    strand: { pond: 'Rákcsapdát nézni a parton', herb1: 'Kagylót gyűjteni a fövenyen', herb2: 'Hálót foltozni a lagúnánál', herb3: 'Kókuszt szedni a pálmákról' },
    hegy: { pond: 'Varsát nézni a hegyi tónál', herb1: 'Havasi gyopárt szedni a sziklafalon', herb2: 'Vargányát gyűjteni a fenyvesben', herb3: 'Rőzsét gyűjteni a szirtek közt' }
  };

  function build(mapKey, skip) {
    const g = [];
    for (let y = 0; y < H; y++) g.push(Array.from({ length: W }, (_, x) => (x < MAIN_W ? '.' : 'X')));
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = c; };
    const get = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? g[y][x] : 'T');
    const hline = (x0, x1, y, c) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) set(x, y, c); };
    const vline = (x, y0, y1, c) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) set(x, y, c); };

    const doors = [];
    const info = {};
    let seq = 0, resIdx = 0;
    const B = {
      set, get, hline, vline,
      setIf(x, y, c, onlyOn) { if (get(x, y) === onlyOn) set(x, y, c); },
      /** Főtér: macskakő, lámpások a sarkokon, kút, akasztófa, pékbódé (és karácsonyfa). */
      plaza(x0, y0, x1, y1, f) {
        for (let y = y0; y <= y1; y++) hline(x0, x1, y, '=');
        info.plaza = { x0, y0, x1, y1 };
        info.well = f.well; info.gallows = f.gallows; info.bakery = f.bakery; info.xmas = f.xmas || null;
        info.pending = () => {
          set(f.well[0], f.well[1], 'W');
          set(f.gallows[0], f.gallows[1], 'G');
          set(f.bakery[0], f.bakery[1], 'S');
          set(x0, y0, 'L'); set(x1, y0, 'L'); set(x0, y1, 'L'); set(x1, y1, 'L');
          if (f.xmas && mapKey === 'karacsony') set(f.xmas[0], f.xmas[1], '*');
        };
      },
      /** Ház: tető, fal, ajtó középen, két ablak; az ajtótól ösvény az útig. */
      house(x, y, o) {
        const w = o.w || 5, rr = o.roofRows || 2, kind = o.kind || 'house';
        const mySeq = seq++;
        // Kevés játékosnál a távoli lakóházak helye üres telek marad (ott a szórt növényzet nő).
        if (kind === 'house' && skip && skip.has(resIdx++)) return;
        for (let r = 0; r < rr; r++) hline(x, x + w - 1, y + r, o.roof || 'R');
        const wy = y + rr;
        hline(x, x + w - 1, wy, 'H');
        const dx = x + Math.floor(w / 2);
        set(dx, wy, 'D');
        const windows = [];
        if (!o.noWindows) for (const wx of [x + 1, x + w - 2]) { set(wx, wy, 'O'); windows.push({ x: wx, y: wy }); }
        doors.push({ x: dx, y: wy, windows, kind, district: o.district || null, seq: mySeq, w, rr });
        if (o.road != null) vline(dx, wy + 1, o.road, ':');
        if (o.yard) {
          // Templomudvar: egy sor kőburkolat a kapu előtt, körben kerítés, középen kapu.
          const fy = wy + 2;
          for (let xx = x; xx < x + w; xx++) if (get(xx, wy + 1) === '.' || xx === dx) set(xx, wy + 1, '=');
          for (let xx = x - 1; xx <= x + w; xx++) if (xx !== dx && get(xx, fy) === '.') set(xx, fy, 'F');
          for (let yy = wy; yy <= fy; yy++) { if (get(x - 1, yy) === '.') set(x - 1, yy, 'F'); if (get(x + w, yy) === '.') set(x + w, yy, 'F'); }
        }
      },
      /** Ellipszis alakú tó a megadott dobozban (csak üres talajra). */
      lake(cx, cy, rx, ry, y0, y1, x0, x1) {
        info.lakeBox = [x0, y0, x1, y1];
        info.lake = () => {
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const nx = (x - cx) / rx, ny = (y - cy) / ry;
              if (nx * nx + ny * ny <= 1 && get(x, y) === '.') set(x, y, '~');
            }
          }
        };
      }
    };

    const L = LAYOUTS[mapKey](B);

    /* ---------------- istálló és bánya: önálló épületek egy szabad telken, ösvénnyel az útig */
    const placeExtra = (kind, w, prefer, loose) => {
      const rr = 2, p = info.plaza, pcx = (p.x0 + p.x1) / 2, pcy = (p.y0 + p.y1) / 2;
      const lb = info.lakeBox;
      const m = loose ? 0 : 1, reach = loose ? 20 : 9;
      let best = null, bs = -1e9;
      for (let y = 3; y < H - 7; y++) {
        for (let x = 3; x + w < MAIN_W - 2; x++) {
          let ok = true;
          for (let yy = y - m; yy <= y + rr + 1 && ok; yy++) for (let xx = x - m; xx < x + w + m; xx++) {
            const c = get(xx, yy);
            // A bánya a sziklafalba is vájható (csak az ajtó előtti sor legyen járható).
            const rock = kind === 'mine' && loose && c === '^' && yy <= y + rr;
            if (c !== '.' && c !== ',' && !rock) { ok = false; break; }
          }
          if (!ok) continue;
          if (lb && x + w >= lb[0] - 1 && x - 1 <= lb[2] + 1 && y + rr + 1 >= lb[1] - 1 && y - 1 <= lb[3] + 1) continue;
          if (mapKey === 'halloween' && x + w >= 15 && x <= 32 && y + rr >= 16 && y <= 27) continue;
          const dx = x + Math.floor(w / 2), wy = y + rr;
          let road = null;
          for (let k = wy + 2; k <= wy + reach && k < H - 2; k++) {
            const c = get(dx, k);
            if (c === ':' || c === '=') { road = k; break; }
            if (c !== '.' && c !== ',') break;
          }
          if (road == null) continue;
          const d = Math.hypot(dx - pcx, wy - pcy);
          const sc = prefer(d) - (road - wy) * 0.4;
          if (sc > bs) { bs = sc; best = [x, y, road]; }
        }
      }
      if (!best) {
        if (!loose) return placeExtra(kind, w, prefer, true);
        return w > 5 ? placeExtra(kind, 5, prefer, true) : false;   // szűk térképen kisebb istálló
      }
      const [x, y, road] = best;
      B.house(x, y, kind === 'mine'
        ? { w, roofRows: rr, roof: '^', kind, road, noWindows: true }
        : { w, roofRows: rr, kind, road });
    };
    placeExtra('stable', 7, d => -Math.abs(d - 12));
    placeExtra('mine', 5, d => d);
    // A nyári falu sorrendje: tér-díszek, tó, szél, szórt növényzet (a régi térkép csempére pontosan).
    info.pending();
    if (info.lake) info.lake();

    /* ---------------- a falu széle: erdő, a hegyekben sziklafal */
    const rnd = prng(1986);
    const edgeChar = L.edge || 'T';
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        if (L.noEdge && L.noEdge(x, y)) continue;
        const d = Math.min(x, y, MAIN_W - 1 - x, H - 1 - y);
        if (d < 2 || (d === 2 && g[y][x] === '.' && rnd() < (edgeChar === '^' ? 0.7 : 0.45))) set(x, y, edgeChar);
      }
    }

    /* ---------------- szórt fák, bokrok, virágok — az utak, házak környéke szabad */
    const keepClear = (x, y) => {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const c = get(x + dx, y + dy);
          if (c !== '.' && c !== 'T' && c !== ',' && c !== '^') return true;
        }
      }
      return false;
    };
    const fz = L.forest;
    const sparse = L.sparse || 0.05;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        if (g[y][x] !== '.') continue;
        const forest = !!fz && x >= fz[0] && x <= fz[2] && y >= fz[1] && y <= fz[3];
        const r = rnd();
        if (keepClear(x, y)) { if (r < 0.06) set(x, y, ','); continue; }
        if (forest ? r < 0.42 : r < sparse) set(x, y, edgeChar === '^' && r < 0.015 ? '^' : 'T');
        else if (r < (forest ? 0.47 : sparse + 0.025)) set(x, y, edgeChar === '^' && !forest ? '^' : 'B');
        else if (r < 0.16) set(x, y, ',');
      }
    }

    /* ---------------- télen hóemberek: út közelében, de sosem az útban */
    if (mapKey === 'tel' || mapKey === 'karacsony') {
      const r3 = prng(77);
      const spots = [];
      for (let y = 3; y < H - 3; y++) {
        for (let x = 3; x < MAIN_W - 3; x++) {
          if (g[y][x] !== '.' && g[y][x] !== ',') continue;
          const n4 = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => get(x + dx, y + dy));
          if (n4.some(c => c !== '.' && c !== ',' && c !== 'T' && c !== 'B')) continue;
          const nearRoad = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => get(x + dx, y + dy) === ':' || get(x + dx, y + dy) === '=');
          if (nearRoad) spots.push([x, y]);
        }
      }
      for (let i = 0; i < 7 && spots.length; i++) {
        const [x, y] = spots.splice(Math.floor(r3() * spots.length), 1)[0];
        set(x, y, 'Z');
      }
    }

    /* ---------------- Halloween: töklámpások az utak mentén */
    if (mapKey === 'halloween') {
      const r2 = prng(31);
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < MAIN_W - 1; x++) {
          if (g[y][x] !== '.' && g[y][x] !== ',') continue;
          if (x >= 16 && x <= 31 && y >= 17 && y <= 26) continue;   // a temetőbe és a kapukba nem
          const nearRoad = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => get(x + dx, y + dy) === ':');
          if (nearRoad && r2() < 0.07) set(x, y, 'Q');
        }
      }
    }

    /* ---------------- házak kinézete: tető, fal, ajtó, zsalu, kémény — a szomszédok sosem egyformák */
    const seed = [...mapKey].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    let prevStyle = null;
    const styleOf = (d, i) => {
      if (d.kind === 'church' || d.kind === 'mine') return null;
      if (d.kind === 'stable') return { roof: 0, wall: 1, door: 1, shut: 0, pastel: 0, chim: 0, barn: true };
      if (d.kind === 'hut') return { roof: 3, wall: 6, door: 5, shut: 5, pastel: 0, chim: -1 };
      const r = prng(seed ^ Math.imul(i + 1, 2654435761));
      const st = { roof: Math.floor(r() * 6), wall: Math.floor(r() * 6), door: Math.floor(r() * 5), shut: Math.floor(r() * 5), pastel: Math.floor(r() * 3), chim: r() < 0.5 ? -1 : 1 };
      if (prevStyle && prevStyle.roof === st.roof) st.roof = (st.roof + 1) % 6;
      if (prevStyle && prevStyle.wall === st.wall) st.wall = (st.wall + 2) % 6;
      prevStyle = st;
      return st;
    };

    /* ---------------- belső szobák: 9×7 csempe, négyesével sorba rakva a falu mellé */
    const homes = doors.map((d, i) => {
      const style = styleOf(d, d.seq);
      const rx = MAIN_W + 2 + (i % 4) * 10, ry = 1 + Math.floor(i / 4) * 8;
      const flip = i % 2 === 1;
      const put = (lx, ly, c) => set(rx + (flip ? 8 - lx : lx), ry + ly, c);
      for (let ly = 0; ly < 7; ly++) {
        for (let lx = 0; lx < 9; lx++) {
          const edge = lx === 0 || lx === 8 || ly === 6;
          set(rx + lx, ry + ly, ly === 0 ? 'I' : edge ? 'J' : 'P');
        }
      }
      if (d.kind === 'church') {
        for (const lx of [1, 3, 5, 7]) put(lx, 0, 'n');
        put(4, 1, 'a');
        for (const lx of [1, 2, 3, 5, 6, 7]) put(lx, 3, 'p');
        for (const lx of [1, 2, 6, 7]) put(lx, 5, 'p');
      } else if (d.kind === 'stable') {
        put(2, 0, 'n'); put(6, 0, 'n');
      } else if (d.kind === 'mine') {
        for (let ly = 0; ly < 7; ly++) for (let lx = 0; lx < 9; lx++) {
          const c = g[ry + ly][rx + lx];
          if (c === 'I') set(rx + lx, ry + ly, 'r');
          else if (c === 'P') set(rx + lx, ry + ly, 'y');
        }
      } else if (d.kind === 'hut') {
        put(2, 0, 'h'); put(6, 0, 'h');
        put(4, 2, 'u');
        put(1, 1, 'b'); put(1, 2, 'v');
        put(7, 5, 'c');
      } else {
        put(2, 0, 'n'); put(6, 0, 'n'); put(4, 0, 'f');
        put(1, 1, 'b'); put(1, 2, 'v');
        put(6, 3, 't');
        put(7, 5, 'c');
      }
      set(rx + 4, ry + 5, 'M');
      return {
        id: i,
        kind: d.kind,
        district: d.district,
        door: { x: d.x, y: d.y },
        w: d.w, rr: d.rr,
        windows: d.windows,
        front: [d.x * TILE + TILE / 2, (d.y + 1) * TILE + 7],
        room: { x0: rx, y0: ry, x1: rx + 8, y1: ry + 6 },
        spawn: [(rx + 4) * TILE + TILE / 2, (ry + 4) * TILE + 9],
        mat: { x: rx + 4, y: ry + 5 },
        style,
        // A kémény (és a füst) helye a tetőn: a ház stílusa szerint jobbra vagy balra.
        chimney: style && !PUBLIC_KINDS.has(d.kind) ? [(d.x + style.chim) * TILE + 6, (d.y - 2) * TILE + 2] : null
      };
    });

    return { grid: g, homes, info, layout: L };
  }

  /** Egy térkép teljes világa: a rács, és minden, ami belőle következik. */
  /** Melyik lakóházak maradnak ki, ha csak `houses` kell: a főtértől legtávolabbiak. */
  function skipFor(mapKey, houses) {
    const full = build(mapKey);
    const res = full.homes.filter(h => h.kind === 'house');
    if (!houses || houses >= res.length) return null;
    const p = full.info.plaza, cx = (p.x0 + p.x1) / 2, cy = (p.y0 + p.y1) / 2;
    const order = res.map((h, i) => [i, Math.hypot(h.door.x - cx, h.door.y - cy)]).sort((a, b) => a[1] - b[1]);
    return new Set(order.slice(houses).map(([i]) => i));
  }

  function createWorld(mapKey, houses) {
    const MAP = Object.assign({ key: mapKey }, MAPS[mapKey]);
    const built = build(mapKey, skipFor(mapKey, houses));
    const GRID = built.grid;
    const HOMES = built.homes;
    const info = built.info;
    const LAYOUT = built.layout;
    const PLAZA = info.plaza;
    const WELL = info.well;
    const GALLOWS_TILE = info.gallows;
    const BAKERY_TILE = info.bakery;
    const XMAS_TILE = info.xmas;
    // Ide kerül a felakasztott alakja (a talppontja).
    const GALLOWS = { x: GALLOWS_TILE[0] * TILE + 8, y: GALLOWS_TILE[1] * TILE + 6 };
    /** Lakóházak (a kunyhó és a templom nélkül) — ezeket kapják otthonnak a játékosok. */
    const RESIDENCES = HOMES.filter(h => h.kind === 'house').map(h => h.id);

    const LAMPS = [];
    const GLOWS = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        if (GRID[y][x] === 'L') LAMPS.push([x * TILE + TILE / 2, y * TILE + 4]);
        if (GRID[y][x] === 'Q') GLOWS.push([x * TILE + TILE / 2, y * TILE + 9]);
      }
    }

    function areaAt(px, py) {
      const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
      if (tx < MAIN_W) return 0;
      for (const h of HOMES) {
        if (tx >= h.room.x0 && tx <= h.room.x1 && ty >= h.room.y0 && ty <= h.room.y1) return h.id + 1;
      }
      return -1;
    }

    function homeByDoor(tx, ty) {
      const h = HOMES.find(h => h.door.x === tx && h.door.y === ty);
      return h ? h.id : -1;
    }

    function tileAt(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) return 'T';
      return GRID[ty][tx];
    }

    // A munkahelyek (karám, bánya…) csempéje is szilárd; ezeket lent, a feladatoknál rakjuk le.
    const STATION_SOLID = new Set();
    function solidTile(tx, ty) { return SOLID.has(tileAt(tx, ty)) || STATION_SOLID.has(tx + ',' + ty); }

    const FOOT_W = 10;
    const FOOT_H = 6;

    function blocked(x, y, shrink = 0) {
      const hw = FOOT_W / 2 - shrink;
      const hh = FOOT_H / 2 - shrink;
      const x0 = Math.floor((x - hw) / TILE), x1 = Math.floor((x + hw - 0.001) / TILE);
      const y0 = Math.floor((y - hh) / TILE), y1 = Math.floor((y + hh - 0.001) / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) if (solidTile(tx, ty)) return true;
      }
      return false;
    }

    function move(x, y, dx, dy) {
      let nx = x + dx;
      if (blocked(nx, y)) nx = x;
      let ny = y + dy;
      if (blocked(nx, ny)) ny = y;
      return [nx, ny];
    }

    /** Eltakarja-e szikla a kilátást két pont között (csak ahol a térkép így szól). */
    function sightBlocked(x0, y0, x1, y1) {
      if (!MAP.los) return false;
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6);
      for (let i = 1; i < steps; i++) {
        const k = i / steps;
        if (tileAt(Math.floor((x0 + (x1 - x0) * k) / TILE), Math.floor((y0 - 8 + (y1 - y0) * k) / TILE)) === '^') return true;
      }
      return false;
    }

    const SPAWNS = (function () {
      const out = [];
      for (let y = PLAZA.y0; y <= PLAZA.y1; y++) {
        for (let x = PLAZA.x0; x <= PLAZA.x1; x++) {
          const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2 + 4;
          if (!blocked(px, py) && Math.abs(x - WELL[0] - 0.5) + Math.abs(y - WELL[1] - 0.5) >= 2) out.push([px, py]);
        }
      }
      const r = prng(7);
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    })();

    function inPlaza(x, y) {
      const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      return tx >= PLAZA.x0 - 1 && tx <= PLAZA.x1 + 1 && ty >= PLAZA.y0 - 1 && ty <= PLAZA.y1 + 1;
    }

    /** Emberi nyelven, hol van egy pont — riasztásokhoz és zajokhoz. */
    function placeName(x, y) {
      const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      if (tx >= MAIN_W) {
        const h = HOMES.find(h => tx >= h.room.x0 && tx <= h.room.x1 && ty >= h.room.y0 && ty <= h.room.y1);
        return h ? ({ church: 'a templomban', stable: 'az istállóban', mine: 'a bányában' }[h.kind] || 'egy házban') : 'egy házban';
      }
      if (Math.abs(tx - WELL[0]) <= 2 && Math.abs(ty - WELL[1]) <= 2) return 'a kútnál';
      if (inPlaza(x, y)) return 'a főtéren';
      for (const p of LAYOUT.places) {
        if (p === 'EDGE') {
          if (ty <= 3 || ty >= H - 7 || tx <= 2 || tx >= MAIN_W - 3) return LAYOUT.edgeName;
          continue;
        }
        const [name, x0, y0, x1, y1] = p;
        if (tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1) return name;
      }
      return tx < MAIN_W / 2 ? 'a falu nyugati részén' : 'a falu keleti részén';
    }

    /** Egy ház környéke (a nyomokhoz): „az egyik farkas … lakik”. */
    function homeRow(id) { return HOMES[id].district || 'a faluban'; }

    // A főtérről gyalog elérhető csempék — feladat és horgászhely csak ilyen helyre kerülhet.
    const REACH = new Set();
    {
      const start = [WELL[0], WELL[1] + 1];
      const q = [start];
      REACH.add(start.join(','));
      while (q.length) {
        const [x, y] = q.pop();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
          if (nx >= 0 && nx < MAIN_W && ny >= 0 && ny < H && !REACH.has(k) && !solidTile(nx, ny)) { REACH.add(k); q.push([nx, ny]); }
        }
      }
    }

    function nearestFree(tx, ty) {
      for (let r = 0; r < 10; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const x = tx + dx, y = ty + dy;
            const px = x * TILE + TILE / 2, py = y * TILE + 10;
            if (x < MAIN_W && REACH.has(x + ',' + y) && !blocked(px, py)) return [px, py];
          }
        }
      }
      return [tx * TILE + 8, ty * TILE + 10];
    }

    const labels = TASK_LABELS[mapKey] || TASK_LABELS.nyar;
    const at = LAYOUT.tasks;
    const TASKS = [
      { id: 'well',   label: 'Vizet húzni a kútból',              at: at.well,   ms: 5000, tier: 1 },
      { id: 'church', label: 'Gyertyát gyújtani a templomlépcsőn', at: at.church, ms: 5000, tier: 2 },
      { id: 'pond',   label: labels.pond,  at: at.pond,  ms: 6000, tier: 2 },
      { id: 'herb1',  label: labels.herb1, at: at.herb1, ms: 7000, tier: 3 },
      { id: 'herb2',  label: labels.herb2, at: at.herb2, ms: 7000, tier: 3 },
      { id: 'herb3',  label: labels.herb3, at: at.herb3, ms: 7000, tier: 3 }
    ].map(t => { const [x, y] = nearestFree(t.at[0], t.at[1]); return Object.assign({ x, y }, t); });

    const BAKERY = { x: BAKERY_TILE[0] * TILE + 8, y: (BAKERY_TILE[1] - 1) * TILE + 10 };


    const FISH_SPOTS = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        if (SOLID.has(GRID[y][x]) || !REACH.has(x + ',' + y)) continue;
        const wet = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(x + dx, y + dy) === '~');
        if (wet) FISH_SPOTS.push([x * TILE + 8, y * TILE + 8]);
      }
    }

    /* ---------------- nappali munkahelyek: szabad, elérhető helyekre szórva, egymástól távol */
    const STATIONS = (function () {
      const rnd = prng([...mapKey].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 5381) ^ HOMES.length);
      const pcx = (PLAZA.x0 + PLAZA.x1) / 2, pcy = (PLAZA.y0 + PLAZA.y1) / 2;
      const ground = c => c === '.' || c === ',';
      const avoid = [];
      for (const t of TASKS) avoid.push([Math.floor(t.x / TILE), Math.floor(t.y / TILE), 2]);
      for (const [x, y] of SPAWNS) avoid.push([Math.floor(x / TILE), Math.floor(y / TILE), 1]);
      for (const h of HOMES) avoid.push([h.door.x, h.door.y + 1, 2]);
      for (const [x, y] of FISH_SPOTS) avoid.push([Math.floor(x / TILE), Math.floor(y / TILE), 1]);
      avoid.push([BAKERY_TILE[0], BAKERY_TILE[1], 2], [WELL[0], WELL[1], 2]);
      const cands = [];
      for (let y = 3; y < H - 3; y++) {
        for (let x = 3; x < MAIN_W - 3; x++) {
          if (!ground(GRID[y][x]) || !REACH.has(x + ',' + y)) continue;
          if (x >= PLAZA.x0 - 1 && x <= PLAZA.x1 + 1 && y >= PLAZA.y0 - 1 && y <= PLAZA.y1 + 1) continue;
          if (mapKey === 'halloween' && x >= 15 && x <= 32 && y >= 16 && y <= 27) continue;   // a temetőbe nem
          let ok = true;
          for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) {
            const c = GRID[y + dy][x + dx];
            if (!(ground(c) || c === ':') || !REACH.has((x + dx) + ',' + (y + dy))) { ok = false; break; }
          }
          if (!ok || !REACH.has(x + ',' + (y + 2))) continue;
          if (avoid.some(([ax, ay, r]) => Math.abs(ax - x) <= r && Math.abs(ay - y) <= r)) continue;
          const dp = Math.hypot(x - pcx, y - pcy);
          if (dp < 6 || dp > 24) continue;
          cands.push([x, y, dp]);
        }
      }
      const KINDS = ['pen', 'hay', 'mine', 'forge', 'coop', 'garden', 'barrel', 'fence'];
      const out = [];
      // Az istállóban a karám és a széna, a bányában az érc — ha van ilyen épület ezen a térképen.
      const stable = HOMES.find(h => h.kind === 'stable'), mine = HOMES.find(h => h.kind === 'mine');
      const inside = {};
      if (stable) { inside.pen = [stable, 2, 2]; inside.hay = [stable, 6, 2]; }
      if (mine) inside.mine = [mine, 4, 1];
      for (const kind of KINDS) {
        if (inside[kind]) {
          const [h, lx, ly] = inside[kind];
          const tx = h.room.x0 + lx, ty = h.room.y0 + ly;
          STATION_SOLID.add(tx + ',' + ty);
          out.push({ id: kind, kind, tx, ty, x: tx * TILE + 8, y: ty * TILE + 8, area: h.id + 1 });
          continue;
        }
        let best = null, bs = -1e9;
        for (const [x, y, dp] of cands) {
          if (out.some(o => Math.abs(o.tx - x) <= 2 && Math.abs(o.ty - y) <= 2)) continue;
          const md = out.length ? Math.min(...out.map(o => Math.hypot(o.tx - x, o.ty - y))) : 12;
          const sc = Math.min(md, 12) - dp * 0.12 + (kind === 'mine' ? dp * 0.25 : 0) + rnd() * 1.5;
          if (sc > bs) { bs = sc; best = [x, y]; }
        }
        if (!best) continue;
        const [tx, ty] = best;
        STATION_SOLID.add(tx + ',' + ty);
        out.push({ id: kind, kind, tx, ty, x: tx * TILE + 8, y: ty * TILE + 8, area: 0 });
      }
      return out;
    })();

    const PROPS = [];
    for (const h of HOMES) {
      const list = h.kind === 'stable' ? [['st_cow', 2, 4], ['st_cow', 6, 4]] : h.kind === 'mine' ? [['st_cart', 2, 3], ['st_rocks', 6, 3]] : [];
      for (const [key, lx, ly] of list) {
        const tx = h.room.x0 + lx, ty = h.room.y0 + ly;
        STATION_SOLID.add(tx + ',' + ty);
        PROPS.push({ key, tx, ty, x: tx * TILE + 8, y: ty * TILE + 8 });
      }
    }

    function nearTile(px, py, chars, reach) {
      const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
      let best = null, bd = reach;
      for (let y = ty - 2; y <= ty + 2; y++) {
        for (let x = tx - 2; x <= tx + 2; x++) {
          if (!chars.includes(tileAt(x, y))) continue;
          const cx = x * TILE + 8, cy = y * TILE + 8;
          const d = Math.hypot(px - cx, py - cy);
          if (d <= bd) { best = { x, y, cx, cy }; bd = d; }
        }
      }
      return best;
    }

    return {
      MAP, GRID, HOMES, RESIDENCES, LAMPS, GLOWS, SPAWNS, TASKS, BAKERY, FISH_SPOTS, STATIONS, PROPS, PUBLIC_KINDS,
      PLAZA, WELL, GALLOWS, GALLOWS_TILE, BAKERY_TILE, XMAS_TILE,
      tileAt, solidTile, blocked, move, areaAt, homeByDoor, inPlaza, placeName, homeRow, nearTile, sightBlocked
    };
  }

  /* ------------------------------------------------------ karakter kinézet */

  const LOOK = { skin: 4, hair: 8, style: 5, tunic: 12, hat: 6, extra: 4 };
  // A tunikaszínek neve (az art.js TUNICS sorrendjében) — a nyomok ezekre hivatkoznak.
  const TUNIC_NAMES = ['piros', 'kék', 'zöld', 'mustársárga', 'lila', 'türkiz',
                       'rózsaszín', 'szürke', 'barna', 'olajzöld', 'sötétkék', 'drapp'];

  function cleanLook(raw, fallback) {
    const out = {};
    for (const k of Object.keys(LOOK)) {
      const v = raw && Number.isInteger(raw[k]) ? raw[k] : NaN;
      out[k] = v >= 0 && v < LOOK[k] ? v : fallback[k];
    }
    return out;
  }

  function randomLook(seed) {
    const r = prng(seed);
    const out = {};
    for (const k of Object.keys(LOOK)) out[k] = Math.floor(r() * LOOK[k]);
    if (r() < 0.6) out.hat = 0;
    if (r() < 0.6) out.extra = 0;
    return out;
  }

  /* ---------------------------------------------------------- a modul */

  const worlds = {};
  /** Ennyi lakóház épül legfeljebb (és legalább ennyi, ha kevesen vannak). */
  const MAX_HOUSES = 12, MIN_HOUSES = 4;
  const housesFor = n => Math.max(MIN_HOUSES, Math.min(MAX_HOUSES, n || MAX_HOUSES));
  /** Egy térkép világa adott számú lakóházzal (gyorsítótárazva). Ismeretlen kulcsra a nyári falut adja. */
  function get(key, houses) {
    const k = MAPS[key] ? key : DEFAULT_MAP;
    const n = housesFor(houses);
    const ck = k + '/' + n;
    return worlds[ck] || (worlds[ck] = createWorld(k, n));
  }

  const api = {
    TILE, MAIN_W, W, H, SPEED, HEAR_RADIUS, SOLID, LOOK, TUNIC_NAMES,
    MAPS, MAP_KEYS, DEFAULT_MAP, MAX_HOUSES, MIN_HOUSES, housesFor, get, cleanLook, randomLook,
    /** A böngésző ezzel vált térképet: a FALU objektum mezői az új térképéi lesznek. */
    select(key, houses) { Object.assign(api, get(key, houses)); return api; }
  };
  api.select(DEFAULT_MAP);
  return api;
});
