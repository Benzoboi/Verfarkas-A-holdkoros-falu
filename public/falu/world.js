/* A 2D falu térképei és ütközése — szerver és böngésző közösen használja,
   így a kliens ugyanúgy mozog, ahogy a szerver ellenőrzi.

   Nyolc térkép van, mindegyik saját elrendezéssel: más helyen a főtér, a házak, a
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
   *   Y  hajópalánk (korlát)  %  ágyú           V  várfal      U  bástyatorony
   *   A  istálló teteje   E  istálló fala (kapuval)   k  veteményes   y  kifutó földje (járható)
   *   l  könyvespolc (a vámpírkastélyban; nem látni át rajta)          r  trónszék
   *   s  titkos ajtó (polcnak vagy falnak látszik; E: átjutsz a párjához)
   *   z  üres ég (a lebegő szigetek között; járható, de aki ráhágy, leesik)   i  sziget pereme (fű, a szélén szikla)   C  barikád (fa torlasz)
   *   w  kormánykerék   o  ládarakás   q  horgony   g  rakodónyílás rácsa (járható)
   *   x  tükörfal (a vásár tükörlabirintusa)   j  nagy tárgy talpa (óriáskerék, körhinta, cirkuszkocsi)
   * Belül:
   *   P  padló         M  lábtörlő (kijárat)                   X  semmi (a szobák között)
   *   I  hátsó fal     n  belső ablak     f  kandalló          J  oldalfal
   *   b  ágy (fej)     v  ágy (láb)       t  asztal gyertyával c  láda
   *   u  üst           h  polc            a  oltár             p  templompad
   */
  const SOLID = new Set(['~', 'T', 'B', 'W', 'L', 'R', 'K', 'H', 'O', 'D', '^', 'Q', '+', '*', 'F', 'Z',
                         'X', 'I', 'n', 'f', 'J', 'b', 'v', 't', 'c', 'u', 'h', 'a', 'p', 'G', 'S', 'N',
                         'Y', '%', 'V', 'U', 'A', 'E', 'l', 'r', 's', 'w', 'o', 'q', 'x', 'j', 'C']);
  // Ezeken nem lehet átlátni (ahol a térkép így szól: hegy, kastély).
  const LOS_BLOCK = new Set(['^', 'V', 'U', 'l', 's', 'x']);
  // Magas dolgok, amik mögé nem látni be (házak, templom, szikla, várfal) — mindenhol.
  const OCCLUDE = new Set(['R', 'K', 'H', 'O', 'D', '^', 'V', 'U', 'A', 'E', 'l', 's', 'x']);

  /**
   * Ütközési formák: a nem teljes csempét kitöltő tárgyak csak ott állítanak meg, ahol
   * látszanak (a fánál a törzs és a lombja alja, a lámpánál az oszlop…). [x, y, szél, mag] a
   * csempén belül. Ha a szomszéd ugyanilyen (erdő, kerítés), a forma átnyúlik hozzá, így
   * az összefüggő erdőn és kerítésen nem lehet átbújni. Ami nincs itt, az a teljes csempe.
   */
  const SHAPES = {
    T: [3, 7, 10, 8], B: [3, 6, 10, 8], W: [2, 4, 12, 11], L: [5, 10, 6, 6], Q: [3, 7, 10, 7],
    '+': [4, 4, 8, 10], Z: [3, 6, 10, 10], '*': [2, 4, 12, 12], N: [1, 8, 14, 8], G: [3, 8, 10, 8],
    S: [0, 4, 16, 12], F: [6, 7, 4, 5], t: [1, 3, 14, 10], c: [2, 5, 12, 10], u: [2, 3, 12, 12], p: [0, 4, 16, 8],
    '%': [2, 4, 12, 10], r: [2, 2, 12, 13], w: [2, 5, 12, 10], q: [2, 3, 12, 12], o: [1, 2, 14, 13]
  };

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
    },
    kalozhajo: {
      huntDesc: 'Vadászatkor nincsenek házak: kapitányi kajüt a tatban, kabinsorok a korlátok mentén, konyha az orrban, középen ládák, hordók, rakodónyílások és három vitorlás árboc.',
      name: 'Kalózhajó', emoji: '🏴‍☠️', desc: 'Az egész falu egy óriási gálya fedélzetén: kabinok, árbocok, ágyúk, körben a nyílt tenger. Nincs hova menekülni — csak a kabinokba.',
      theme: { ground: 'deck', trees: 'mast', water: 'sea', weather: null, cabins: true, ship: true, noSpire: true, noChimney: true, night: 0x061226 }, coldMul: 0.8, nightDark: 0.85
    },
    vasar: {
      name: 'Vásári forgatag', emoji: '🎡', huntOnly: true,
      desc: 'Csak vadászatra: cirkuszi sátor poronddal, óriáskerék, körhinta, bódésor, cirkuszkocsik — és egy tükörlabirintus, ahol senki sem tudja, ki áll a sarok mögött.',
      theme: { ground: 'fair', trees: 'oak', water: 'pond', weather: null, fair: true, night: 0x0c0a24 }, coldMul: 0, nightDark: 0.88, los: true
    },
    mocsar: {
      name: 'Lidércmocsár', emoji: '🐸', huntOnly: true,
      desc: 'Csak vadászatra: cölöpökre épült pallók a fekete víz fölött, szigeteken kunyhók. Kevés az út, sok a zsákutca — és éjjel lidércfények táncolnak a nádasban.',
      theme: { ground: 'swamp', trees: 'swamp', water: 'swamp', weather: 'mist', swamp: true, night: 0x061410 }, coldMul: 0.5, nightDark: 0.9, fogMul: 0.75
    },
    kastely: {
      huntDesc: 'Vadászatkor nincsenek házak: szobák, fegyverterem, kápolna, könyvtár-útvesztő, börtöncellák, kincstár — és egy titkos átjáró a könyvtárból a kriptába.',
      name: 'Vámpírkastély', emoji: '🦇', desc: 'Egy régi vámpírkastély belseje: gyertyafényes nagyterem trónnal, könyvtár polcútvesztővel, kripta koporsókkal, ciszterna, hálótermek a folyosók mentén. A vastag falakon és a polcokon nem látni át.',
      theme: { ground: 'castle', trees: 'pillar', water: 'cistern', weather: 'dust', bats: true, indoor: true, night: 0x12040e }, coldMul: 0.6, nightDark: 0.93, los: true
    }
  };
  // A nagy túlélőpálya (csak a túlélőversenyhez): négyszer akkora, mint a többi.
  MAPS.vadon = {
    name: 'Ősvadon', emoji: '🌲', huntOnly: true, only: 'survive', camp: true, size: [96, 72], svRound: 480, svGrace: 30,
    desc: 'Csak túlélőversenyre: hatalmas erdő, középen a tábor ládákkal, északnyugaton a Holdtó, belőle folyó fut délnek három híddal, északkeleten egy sziklás romvár, délkeleten vadászkunyhók, délnyugaton a sűrű rengeteg.',
    theme: { ground: 'grass', trees: 'oak', water: 'pond', weather: null }, coldMul: 0, nightDark: 0.9
  };
  // A sumo és a spleef saját arénája (csak abban a módban választható, és ott csak az).
  MAPS.kuzdoter = {
    name: 'Holdfényes küzdőtér', emoji: '👊', huntOnly: true, only: 'sumo', camp: true,
    desc: 'Csak sumóra: kör alakú, homokos küzdőtér, körben nézőpadok és fáklyák. Aki kikerül a körből, kiesik.',
    theme: { ground: 'grass', trees: 'oak', water: 'pond', weather: null }, coldMul: 0, nightDark: 0.9
  };
  MAPS.tutajto = {
    name: 'Tutajos tó', emoji: '🌊', huntOnly: true, only: 'spleef', camp: true,
    desc: 'Csak spleefre: egy deszkatutaj a tó közepén. Kitörd a deszkát a többiek alól — aki a vízbe esik, kiesik.',
    theme: { ground: 'grass', trees: 'oak', water: 'pond', weather: null }, coldMul: 0, nightDark: 0.9
  };
  // A lámpásszigetek (csapatharc): két vagy három csapatszigetet és egy középsőt hidak kötnek össze.
  MAPS.szigetek2 = {
    name: 'Lebegő szigetek (2 csapat)', emoji: '🏝️', huntOnly: true, only: 'islands', camp: true, size: [64, 44], svRound: 900,
    desc: 'Csak a Lámpásszigetekhez: két csapatsziget és egy középső, hidak kötik össze őket. Aki leesik, a mélybe zuhan.',
    theme: { ground: 'grass', trees: 'oak', water: 'pond', weather: null, sky: true, night: 0x05061a }, coldMul: 0, nightDark: 0.85
  };
  MAPS.szigetek3 = {
    name: 'Lebegő szigetek (3 csapat)', emoji: '🏝️', huntOnly: true, only: 'islands', camp: true, size: [64, 58], svRound: 900,
    desc: 'Csak a Lámpásszigetekhez: három csapatsziget háromszögben és egy középső, hidak kötik össze őket.',
    theme: { ground: 'grass', trees: 'oak', water: 'pond', weather: null, sky: true, night: 0x05061a }, coldMul: 0, nightDark: 0.85
  };
  const MAP_KEYS = Object.keys(MAPS);
  /** Melyik módhoz melyik a saját pálya (erre vált a szoba, ha a módot választják). */
  const MODE_MAPS = { survive: 'vadon', sumo: 'kuzdoter', spleef: 'tutajto', islands: 'szigetek2' };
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

  /* ------------------------------------------- kalózhajó: egy gálya fedélzete */
  /** A gálya teste: nyugaton lekerekített tat, középen egyenes oldalak, keleten hegyes orr; körben tenger, a peremén korlát. */
  function shipHull(B) {
    const cy = 17.5;
    const half = x => (x < 6 ? 12.4 + (x - 2) * 0.4 : x <= 36 ? 14 : 14 * (1 - Math.pow((x - 36) / 8.4, 1.6)));
    const deck = (x, y) => x >= 3 && x <= 44 && Math.abs(y + 0.5 - cy) <= half(x) - 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < MAIN_W; x++) if (!deck(x, y)) B.set(x, y, '~');
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        if (deck(x, y)) continue;
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (deck(x + dx, y + dy)) near = true;
        if (near) B.set(x, y, 'Y');
      }
    }
  }
  /** Ágyúk a korlát mentén a megadott oszlopokban (mindkét oldalon), a csövük a tenger felé néz. */
  function shipCannons(B, xs) {
    for (const x of xs) {
      for (const dir of [1, -1]) {
        let y = dir > 0 ? 0 : H - 1;
        while (y >= 0 && y < H && B.get(x, y) !== 'Y') y += dir;
        while (y >= 0 && y < H && B.get(x, y) === 'Y') y += dir;
        if (B.get(x, y) === '.') B.set(x, y, '%');
      }
    }
  }

  LAYOUTS.kalozhajo = function (B) {
    shipHull(B);
    // Főfedélzet a főárboc körül (a „főtér”): vizeshordó, akasztó-rúd, a szakács pultja.
    B.plaza(16, 12, 33, 20, { well: [19, 13], gallows: [31, 13], bakery: [18, 19] });
    // Kitaposott járások: két hosszanti a kabinsorok előtt, keresztben a tatnál és az orrban.
    B.hline(4, 40, 9, ':');
    B.hline(4, 40, 26, ':');
    B.vline(9, 9, 26, ':');
    B.vline(35, 9, 26, ':');
    B.hline(9, 16, 17, ':'); B.hline(33, 39, 17, ':');
    // Kabinok: a két oldalon egy-egy hosszú kabinsor (öt ajtó), a tatnál kettő; a kapitányi kajüt
    // (a „templom”) a tatfedélzeten, a javasasszony kunyhója az orrban.
    for (const x of [10, 15, 20, 25, 30]) B.house(x, 5, { road: 9, district: 'a bal oldali kabinokban' });
    for (const x of [10, 15, 20, 25, 30]) B.house(x, 22, { road: 26, district: 'a jobb oldali kabinokban' });
    B.house(3, 5, { road: 9, district: 'a tatfedélzeten' });
    B.house(3, 22, { road: 26, district: 'a tatfedélzeten' });
    B.house(2, 12, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 17 });
    B.house(37, 13, { road: 17, kind: 'hut' });
    // Árbocok a középvonalon, kormánykerék a tatnál, horgony az orrban, rakodónyílások, ládák, hordók
    for (const [x, y] of [[13, 17], [25, 16], [37, 20]]) B.set(x, y, 'T');
    B.set(8, 19, 'w');
    B.set(42, 17, 'q');
    for (const [x, y] of [[21, 16], [22, 16], [21, 17], [22, 17], [28, 17], [29, 17], [4, 19], [5, 19]]) B.set(x, y, 'g');
    for (const [x, y] of [[15, 11], [15, 21], [34, 11], [7, 21], [40, 21], [16, 27], [36, 12]]) B.set(x, y, 'o');
    for (const [x, y] of [[14, 11], [16, 21], [33, 21], [6, 21], [41, 21], [17, 27], [32, 28], [27, 28], [36, 11]]) B.set(x, y, 'B');
    shipCannons(B, [10, 16, 22, 28, 34]);
    // Pallók a vízre (onnan lehet horgászni)
    for (const [x, y] of [[21, 32], [21, 33], [26, 2], [26, 1]]) B.set(x, y, '#');
    return {
      forest: null, edge: '~', sparse: 0, flowers: 0.05, noFarm: true, decorOnly: true,
      plazaName: 'a főfedélzeten', wellName: 'a vizeshordónál',
      tasks: { well: [19, 14], church: [5, 17], pond: [21, 31], herb1: [41, 18], herb2: [9, 27], herb3: [26, 3] },
      places: [['a kormánykeréknél', 6, 17, 10, 21], ['a kapitányi kajütnél', 1, 11, 9, 17], ['a pallón', 0, 0, 47, 2], ['a pallón', 0, 33, 47, 35],
               ['az orrban', 39, 0, 47, 35], ['a tatnál', 0, 0, 4, 35], ['a főárbocnál', 23, 14, 27, 18], ['a rakodónyílásnál', 20, 15, 30, 18],
               ['a bal oldali kabinoknál', 0, 0, 47, 10], ['a jobb oldali kabinoknál', 0, 21, 47, 35]],
      edgeName: 'a korlátnál'
    };
  };

  /* ------------------------------- vámpírkastély: termek, folyosók, kripta */
  LAYOUTS.kastely = function (B) {
    const wall = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) B.hline(x0, x1, y, 'V'); };
    const gap = (x, y) => B.set(x, y, '.');
    // Belső falak: északon a hálótermek folyosója, középen a nagyterem a két szárnnyal, délen a kripta.
    wall(2, 9, 45, 9);
    wall(2, 25, 45, 25);
    wall(14, 9, 14, 25);
    wall(33, 9, 33, 25);
    wall(19, 26, 19, 32);
    wall(28, 26, 28, 32);
    for (const x of [5, 18, 29, 42]) gap(x, 9);
    for (const x of [5, 16, 23, 24, 31, 42]) gap(x, 25);
    for (const y of [16, 17]) { gap(14, y); gap(33, y); }

    // Nagyterem: sakktábla-márvány, trón, vérvörös szökőkút, lakomaasztal, oszlopsor.
    B.plaza(16, 11, 31, 23, { well: [23, 17], gallows: [28, 12], bakery: [20, 21] });
    B.set(23, 11, 'r');
    for (const [x, y] of [[18, 14], [18, 20], [29, 14], [29, 20]]) B.set(x, y, 'T');

    // Szőnyegek: a hálótermek folyosója, a szárnyak folyosói, a déli folyosó és a kripta közepe.
    B.hline(2, 45, 7, ':');
    for (const x of [5, 18, 29, 42]) B.vline(x, 8, 10, ':');
    B.hline(2, 15, 16, ':');
    B.hline(32, 45, 16, ':');
    B.hline(2, 18, 26, ':');
    B.hline(29, 45, 26, ':');
    B.vline(5, 24, 26, ':'); B.vline(42, 24, 26, ':');
    B.hline(2, 45, 33, ':');
    B.vline(7, 26, 33, ':'); B.vline(40, 26, 33, ':');
    for (const x of [23, 24]) B.vline(x, 24, 33, ':');

    // Hálótermek (a házak): északon négy, a keleti szárnyban kettő, délen hat.
    for (const x of [2, 8]) B.house(x, 2, { road: 7, district: 'a nyugati hálótermekben' });
    B.house(20, 2, { w: 7, roofRows: 3, roof: 'K', kind: 'church', road: 7 });
    for (const x of [35, 41]) B.house(x, 2, { road: 7, district: 'a keleti hálótermekben' });
    B.house(4, 10, { road: 16, kind: 'hut' });
    for (const x of [35, 41]) B.house(x, 10, { road: 16, district: 'a keleti szárnyban' });
    for (const x of [2, 8, 14]) B.house(x, 28, { road: 33, district: 'a déli hálótermekben' });
    for (const x of [29, 35, 41]) B.house(x, 28, { road: 33, district: 'a déli hálótermekben' });

    // Könyvtár a nyugati szárnyban: polcsorok, köztük szűk sikátorok.
    for (const [x0, x1, y] of [[3, 6, 19], [8, 12, 19], [2, 3, 21], [5, 9, 21], [11, 13, 21], [3, 6, 23], [8, 12, 23]]) B.hline(x0, x1, y, 'l');
    for (const y of [10, 11, 12, 13]) { B.set(11, y, 'l'); B.set(13, y + 1, 'l'); }
    // Ciszterna a keleti szárnyban, vaskorláttal
    B.lake(39.5, 21.2, 4.6, 1.9, 19, 23, 34, 45);
    for (let x = 35; x <= 44; x++) if (x !== 37 && x !== 42) B.set(x, 18, 'F');
    // Kripta: koporsók, sírlapok, gyertyák
    for (const [x, y] of [[20, 27], [20, 29], [20, 31], [27, 27], [27, 29], [27, 31]]) B.set(x, y, '+');
    for (const [x, y] of [[21, 28], [26, 28], [21, 30], [26, 30]]) B.set(x, y, 'm');
    // Gyertyatartók és páncélos lovagok a folyosókon
    for (const [x, y] of [[16, 3], [31, 3], [2, 17], [45, 17], [22, 32], [25, 32], [12, 27], [35, 27]]) B.set(x, y, 'L');
    for (const [x, y] of [[14, 5], [17, 5], [30, 5], [33, 5], [16, 10], [31, 10], [3, 8], [44, 8], [9, 27], [38, 27]]) B.set(x, y, 'B');
    // Titkos átjáró: a könyvtár egyik polca és a kripta fala között (aki tudja, hol kell meghúzni a könyvet…)
    B.set(12, 23, 's'); B.set(19, 28, 's');
    return {
      secrets: [[[12, 23], [19, 28]]],
      forest: null, edge: 'V', straightEdge: true, decorOnly: true, flowers: 0.07, noFarm: true,
      plazaName: 'a nagyteremben', wellName: 'a szökőkútnál',
      tasks: { well: [23, 18], church: [23, 7], pond: [39, 18], herb1: [7, 20], herb2: [23, 30], herb3: [15, 6] },
      places: [['a trónusnál', 21, 10, 26, 13], ['a nagyteremben', 15, 10, 32, 24], ['a könyvtárban', 2, 17, 13, 24],
               ['az alkimista műhelyénél', 2, 10, 10, 15], ['a ciszternánál', 34, 17, 45, 24], ['a keleti szárnyban', 34, 10, 45, 16],
               ['a kriptában', 19, 26, 28, 33], ['a kápolnánál', 19, 2, 28, 8],
               ['a nyugati hálótermeknél', 0, 0, 18, 8], ['a keleti hálótermeknél', 29, 0, 47, 8],
               ['a déli hálótermeknél', 0, 26, 47, 35], ['a nyugati szárnyban', 0, 9, 14, 25]],
      edgeName: 'a kastély falánál'
    };
  };

  /*
   * Vadászpályák: a Vadászat módban nincs saját ház, szavazás, akasztás — ezért ezek a pályák nem
   * falvak. Kell viszont egy kezdőhely („tér”, starts), és a kút-pont, ahonnan a bejárható rész számolódik.
   */
  const HUNT_LAYOUTS = {};

  /** Szoba fapadlóval (P) a megadott dobozban. */
  const roomFloor = (B, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (B.get(x, y) === '.') B.set(x, y, 'P'); };

  /* ---------------------- vámpírkastély, vadászat: termek és szobák, házak nélkül */
  HUNT_LAYOUTS.kastely = function (B) {
    const wall = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) B.hline(x0, x1, y, 'V'); };
    const gap = (x, y) => B.set(x, y, '.');
    // A szárnyakat elválasztó falak (mint a falu-változatban)
    wall(2, 9, 45, 9); wall(2, 25, 45, 25); wall(14, 9, 14, 25); wall(33, 9, 33, 25);
    for (const x of [5, 18, 29, 42]) gap(x, 9);
    for (const x of [5, 16, 23, 24, 31, 42]) gap(x, 25);
    for (const y of [16, 17]) { gap(14, y); gap(33, y); }

    // Északi szobasor: hálószoba, fegyverterem, kápolna, ebédlő, vendégszoba — előttük folyosó
    wall(2, 6, 45, 6);
    for (const x of [10, 19, 28, 37]) wall(x, 2, x, 6);
    for (const x of [6, 14, 23, 24, 32, 41]) gap(x, 6);
    B.hline(2, 45, 7, ':');
    roomFloor(B, 2, 2, 9, 5); roomFloor(B, 20, 2, 27, 5); roomFloor(B, 29, 2, 36, 5); roomFloor(B, 38, 2, 45, 5);
    B.set(3, 2, 'b'); B.set(3, 3, 'v'); B.set(5, 2, 'b'); B.set(5, 3, 'v'); B.set(9, 2, 'c');   // hálószoba
    for (const x of [11, 13, 16, 18]) B.set(x, 2, 'B');                                          // fegyverterem: páncélok
    B.set(15, 4, 'L');
    B.set(23, 2, 'a'); B.set(24, 2, 'a'); for (const x of [21, 22, 25, 26]) B.set(x, 4, 'p');   // kápolna
    for (const x of [30, 31, 33, 34]) B.set(x, 3, 't'); B.set(36, 2, 'c');                     // ebédlő
    B.set(44, 2, 'b'); B.set(44, 3, 'v'); B.set(39, 2, 'c'); B.set(40, 2, 'c');                 // vendégszoba

    // Nagyterem: márvány, trón, vérvörös szökőkút, oszlopok, lakomaasztal
    B.plaza(16, 11, 31, 23, { well: [23, 17], board: false });
    B.set(23, 11, 'r');
    for (const [x, y] of [[18, 14], [18, 20], [29, 14], [29, 20]]) B.set(x, y, 'T');
    for (const x of [20, 21, 22]) B.set(x, 21, 'S');
    for (const x of [25, 26, 27]) B.set(x, 21, 'S');
    for (const x of [18, 29]) B.vline(x, 8, 10, ':');
    B.hline(2, 15, 16, ':'); B.hline(32, 45, 16, ':');

    // Nyugati szárny: alkimista labor és a könyvtár polcútvesztője
    wall(2, 14, 9, 14); wall(10, 10, 10, 14); gap(6, 14);
    roomFloor(B, 2, 10, 9, 13);
    B.set(5, 11, 'u'); B.set(8, 10, 't'); B.set(2, 10, 'c'); B.set(3, 10, 'c');
    for (const [x0, x1, y] of [[3, 6, 19], [8, 12, 19], [2, 3, 21], [5, 9, 21], [11, 13, 21], [3, 6, 23], [8, 12, 23]]) B.hline(x0, x1, y, 'l');
    for (const y of [10, 11, 12, 13]) B.set(12, y, 'l');
    // Keleti szárny: két vendégszoba, alatta a ciszterna
    wall(34, 14, 45, 14); wall(39, 10, 39, 14); gap(36, 14); gap(43, 14);
    roomFloor(B, 34, 10, 38, 13); roomFloor(B, 40, 10, 45, 13);
    B.set(34, 10, 'b'); B.set(34, 11, 'v'); B.set(38, 10, 'c'); B.set(45, 10, 'b'); B.set(45, 11, 'v'); B.set(41, 10, 't');
    B.lake(39.5, 21.2, 4.6, 1.9, 19, 23, 34, 45);
    for (let x = 35; x <= 44; x++) if (x !== 37 && x !== 42) B.set(x, 18, 'F');

    // Déli szárny: börtöncellák vasrácsokkal, a kripta, konyha és kincstár
    B.hline(2, 18, 26, ':'); B.hline(29, 45, 26, ':');
    for (let x = 2; x <= 16; x++) if (![4, 9, 14].includes(x)) B.set(x, 27, 'F');
    for (const x of [7, 12]) wall(x, 27, x, 33);
    wall(17, 27, 17, 33);
    for (const [x, y] of [[2, 30], [10, 32], [15, 29]]) B.set(x, y, ',');
    wall(19, 26, 19, 33); wall(28, 26, 28, 33);
    for (const [x, y] of [[20, 27], [20, 29], [20, 31], [27, 27], [27, 29], [27, 31]]) B.set(x, y, '+');
    for (const [x, y] of [[21, 28], [26, 28], [21, 30], [26, 30]]) B.set(x, y, 'm');
    for (const x of [23, 24]) B.vline(x, 24, 33, ':');
    B.set(22, 32, 'L'); B.set(25, 32, 'L');
    wall(29, 27, 45, 27); wall(37, 27, 37, 33); gap(32, 27); gap(41, 27);
    roomFloor(B, 29, 28, 36, 33); roomFloor(B, 38, 28, 45, 33);
    B.set(32, 31, 'u'); B.set(30, 29, 't'); B.set(34, 29, 't'); B.set(36, 33, 'c');           // konyha
    for (const [x, y] of [[39, 30], [40, 30], [43, 30], [44, 30], [39, 33], [44, 33]]) B.set(x, y, 'c');   // kincstár
    B.set(41, 32, 'L');
    for (const [x, y] of [[16, 3], [31, 3], [2, 17], [45, 17], [12, 28]]) B.setIf(x, y, 'L', '.');
    for (const [x, y] of [[16, 10], [31, 10], [3, 8], [44, 8]]) B.set(x, y, 'B');
    // Titkos átjáró a könyvtárból a kriptába
    B.set(12, 23, 's'); B.set(19, 28, 's');
    return {
      forest: null, edge: 'V', straightEdge: true, decorOnly: true, flowers: 0.07, noFarm: true,
      plazaName: 'a nagyteremben', wellName: 'a szökőkútnál',
      secrets: [[[12, 23], [19, 28]]],
      starts: [[5, 4], [14, 4], [23, 3], [32, 4], [41, 4], [6, 12], [36, 12], [42, 12], [7, 20], [40, 17], [23, 14],
               [4, 30], [10, 30], [23, 30], [33, 30], [41, 31], [20, 18], [27, 18]],
      places: [['a trónusnál', 21, 10, 26, 13], ['a nagyteremben', 15, 10, 32, 24], ['a könyvtárban', 2, 15, 13, 24],
               ['az alkimista laborban', 2, 10, 10, 14], ['a ciszternánál', 34, 15, 45, 24], ['a vendégszobákban', 34, 10, 45, 14],
               ['a kriptában', 19, 26, 28, 33], ['a börtönben', 2, 26, 18, 33], ['a konyhában', 29, 27, 36, 33], ['a kincstárban', 37, 27, 45, 33],
               ['a hálószobában', 2, 2, 9, 5], ['a fegyverteremben', 10, 2, 18, 5], ['a kápolnában', 19, 2, 27, 5], ['az ebédlőben', 28, 2, 36, 5],
               ['a vendégszobában', 37, 2, 45, 5], ['a felső folyosón', 0, 6, 47, 8]],
      edgeName: 'a kastély falánál'
    };
  };


  /* ------------------- kalózhajó, vadászat: kajüt, kabinok, konyha, nyílt fedélzet */
  HUNT_LAYOUTS.kalozhajo = function (B) {
    shipHull(B);
    const wall = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) B.hline(x0, x1, y, 'V'); };
    const gap = (x, y) => B.set(x, y, '.');
    // Főfedélzet a főárboc körül — itt kezd mindenki, a vizeshordónál
    B.plaza(16, 11, 31, 23, { well: [19, 13], board: false });
    // Kapitányi kajüt a tatban: térképasztal, kincsesládák, függőágy, gyertya
    wall(3, 10, 11, 10); wall(3, 24, 11, 24); wall(11, 10, 11, 24); gap(11, 16); gap(11, 17);
    roomFloor(B, 2, 11, 10, 23);
    B.set(6, 16, 't'); B.set(7, 16, 't'); B.set(6, 17, 't'); B.set(7, 17, 't');
    for (const [x, y] of [[4, 11], [5, 11], [4, 23], [9, 23]]) B.set(x, y, 'c');
    B.set(10, 11, 'b'); B.set(10, 12, 'v'); B.set(3, 17, 'L');
    // Kabinsorok a két korlát mentén
    wall(13, 8, 31, 8); for (const x of [13, 19, 25, 31]) wall(x, 4, x, 8);
    wall(13, 26, 31, 26); for (const x of [13, 19, 25, 31]) wall(x, 26, x, 30);
    for (const x of [16, 22, 28]) { gap(x, 8); gap(x, 26); }
    roomFloor(B, 14, 4, 30, 7); roomFloor(B, 14, 27, 30, 30);
    for (const x of [14, 20, 26]) { B.set(x, 4, 'b'); B.set(x, 5, 'v'); B.set(x + 4, 4, 'c'); B.set(x, 30, 'b'); B.set(x, 29, 'c'); B.set(x + 4, 30, 'B'); }
    // Konyha az orrban: üst, asztal, hordók
    wall(35, 13, 39, 13); wall(35, 21, 39, 21); wall(35, 13, 35, 21); wall(39, 13, 39, 21); gap(35, 17);
    roomFloor(B, 36, 14, 38, 20);
    B.set(37, 15, 'u'); B.set(38, 18, 't'); B.set(36, 20, 'B'); B.set(38, 20, 'B');
    // Árbocok, kormánykerék, horgony, rakodónyílások, ládák, hordók
    for (const [x, y] of [[14, 20], [24, 17], [33, 21]]) B.set(x, y, 'T');
    B.set(13, 13, 'w');
    B.set(42, 17, 'q');
    for (const [x, y] of [[20, 14], [21, 14], [20, 15], [21, 15], [27, 20], [28, 20], [27, 21], [28, 21], [41, 14], [41, 20]]) B.set(x, y, 'g');
    for (const [x, y] of [[15, 11], [15, 12], [32, 12], [33, 9], [6, 6], [7, 6], [6, 28], [12, 28], [34, 27], [40, 11]]) B.set(x, y, 'o');
    for (const [x, y] of [[16, 11], [32, 11], [34, 9], [8, 6], [7, 28], [35, 27], [40, 23], [13, 22]]) B.set(x, y, 'B');
    shipCannons(B, [6, 10, 34, 38]);
    for (const [x, y] of [[21, 32], [21, 33], [26, 2], [26, 1]]) B.set(x, y, '#');
    return {
      forest: null, edge: '~', sparse: 0, flowers: 0.05, noFarm: true, decorOnly: true,
      plazaName: 'a főfedélzeten', wellName: 'a vizeshordónál',
      roofs: [{ x0: 3, y0: 10, x1: 11, y1: 24, kind: 'captain' }, { x0: 35, y0: 13, x1: 39, y1: 21, kind: 'cabin' },
              ...[13, 19, 25].map(x => ({ x0: x, y0: 3, x1: x + 6, y1: 8, kind: 'cabin' })),
              ...[13, 19, 25].map(x => ({ x0: x, y0: 26, x1: x + 6, y1: 31, kind: 'cabin', south: true }))],
      starts: [[5, 13], [8, 20], [16, 6], [22, 5], [28, 6], [16, 29], [22, 28], [28, 29], [37, 17], [42, 15], [43, 19],
               [8, 7], [8, 27], [34, 7], [34, 29], [24, 13], [24, 21]],
      places: [['a kapitányi kajütben', 2, 10, 11, 24], ['a kormánykeréknél', 12, 11, 15, 15], ['a konyhában', 35, 13, 39, 21],
               ['az orrban', 40, 0, 47, 35], ['a tatnál', 0, 0, 2, 35], ['a főárbocnál', 22, 15, 26, 19], ['a rakodónyílásnál', 19, 13, 29, 22],
               ['a bal oldali kabinokban', 13, 3, 31, 8], ['a jobb oldali kabinokban', 13, 26, 31, 31],
               ['a bal oldali korlátnál', 0, 0, 47, 10], ['a jobb oldali korlátnál', 0, 24, 47, 35]],
      edgeName: 'a korlátnál'
    };
  };


  /* --------------------------- vásár (csak vadászat): sátor, óriáskerék, tükörlabirintus */
  HUNT_LAYOUTS.vasar = function (B) {
    // Kerítés a vásártér körül, három kapuval
    for (let x = 3; x <= 44; x++) { B.set(x, 3, 'F'); B.set(x, 32, 'F'); }
    for (let y = 3; y <= 32; y++) { B.set(3, y, 'F'); B.set(44, y, 'F'); }
    for (const x of [23, 24]) B.set(x, 32, ':');
    B.set(3, 17, ':'); B.set(44, 17, ':');
    // Utak
    B.hline(3, 44, 17, ':');
    for (const x of [23, 24]) B.vline(x, 16, 33, ':');
    B.hline(4, 43, 30, ':');
    B.vline(7, 11, 16, ':'); B.vline(39, 12, 16, ':');
    B.vline(8, 18, 18, ':');
    // Cirkuszi sátor: vászonfal, bent padsorok, középen a porond (a „tér”)
    for (let x = 15; x <= 32; x++) { B.set(x, 4, 'V'); B.set(x, 15, 'V'); }
    for (let y = 4; y <= 15; y++) { B.set(15, y, 'V'); B.set(32, y, 'V'); }
    B.set(23, 15, ':'); B.set(24, 15, ':');
    B.plaza(19, 7, 28, 12, { well: [23, 9], board: false });
    for (let x = 17; x <= 30; x++) if (x !== 23 && x !== 24) { B.set(x, 5, 'p'); if (x < 21 || x > 26) B.set(x, 14, 'p'); }
    for (const y of [7, 9, 11]) { B.set(16, y, 'p'); B.set(17, y, 'p'); B.set(30, y, 'p'); B.set(31, y, 'p'); }
    // Óriáskerék (nyugat) és körhinta (kelet): a talpuk szilárd, a kép fölé magasodik
    for (let y = 8; y <= 9; y++) B.hline(5, 9, y, 'j');
    for (let y = 7; y <= 10; y++) B.hline(37 + (y === 7 || y === 10 ? 1 : 0), 41 - (y === 7 || y === 10 ? 1 : 0), y, 'j');
    // Tükörlabirintus (DFS-sel vájt folyosók, determinisztikusan)
    {
      const x0 = 4, y0 = 19, CW = 5, CH = 5, r = prng(4242);
      for (let y = y0; y <= y0 + CH * 2; y++) B.hline(x0, x0 + CW * 2, y, 'x');
      const seen = new Set(), stack = [[0, 0]];
      seen.add('0,0'); B.set(x0 + 1, y0 + 1, '.');
      while (stack.length) {
        const [cx, cy] = stack[stack.length - 1];
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy, dx, dy])
          .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < CW && ny < CH && !seen.has(nx + ',' + ny));
        if (!nb.length) { stack.pop(); continue; }
        const [nx, ny, dx, dy] = nb[Math.floor(r() * nb.length)];
        seen.add(nx + ',' + ny);
        B.set(x0 + 1 + cx * 2 + dx, y0 + 1 + cy * 2 + dy, '.');
        B.set(x0 + 1 + nx * 2, y0 + 1 + ny * 2, '.');
        stack.push([nx, ny]);
      }
      B.set(x0 + 5, y0, '.'); B.set(x0 + CW * 2, y0 + 9, '.');   // bejárat fölül, kijárat keleten
      B.set(x0 + 3, y0 + 3, '.'); B.set(x0 + 7, y0 + 7, '.');    // két kis kör, hogy ne csak egy út legyen
      B.vline(x0 + 5, 18, 18, ':');
    }
    // Bódésorok (céllövölde, vattacukor, jósda…)
    for (const y of [20, 25]) for (const x0 of [28, 33, 38]) B.hline(x0, x0 + 2, y, 'S');
    // Cirkuszkocsik
    for (const [x, y] of [[30, 28], [35, 28], [40, 27], [16, 27], [11, 7]]) { B.set(x, y, 'j'); B.set(x + 1, y, 'j'); }
    // Lámpák az utak mentén (köztük égősorok feszülnek)
    for (const [x, y] of [[5, 16], [11, 16], [18, 16], [29, 16], [36, 16], [42, 16], [21, 29], [26, 29], [21, 22], [26, 22], [21, 26], [26, 26]]) B.setIf(x, y, 'L', '.');
    return {
      forest: [0, 0, 47, 2], sparse: 0.02, flowers: 0.12, noFarm: true,
      plazaName: 'a porondon', wellName: 'a porond közepén',
      roofs: [{ x0: 15, y0: 4, x1: 32, y1: 15, kind: 'bigtop' }, { x0: 4, y0: 19, x1: 14, y1: 29, kind: 'tent' }],
      props: [{ kind: 'wheel', x: 7.5 * TILE, y: 10 * TILE }, { kind: 'carousel', x: 39.5 * TILE, y: 11 * TILE },
              ...[[30, 28], [35, 28], [40, 27], [16, 27], [11, 7]].map(([x, y], i) => ({ kind: 'caravan', x: (x + 1) * TILE, y: (y + 1) * TILE, v: i }))],
      starts: [[23, 13], [7, 13], [39, 14], [9, 20], [12, 28], [30, 22], [36, 23], [41, 22], [30, 31], [40, 31], [6, 31], [18, 21],
               [20, 17], [33, 17], [42, 9], [17, 9], [30, 9]],
      places: [['a porondon', 19, 7, 28, 12], ['a cirkuszi sátorban', 15, 4, 32, 15], ['az óriáskeréknél', 3, 3, 13, 13],
               ['a körhintánál', 34, 3, 44, 13], ['a tükörlabirintusban', 4, 19, 14, 29], ['a bódéknál', 27, 19, 41, 26],
               ['a cirkuszkocsiknál', 28, 27, 44, 31], ['a bejáratnál', 19, 30, 28, 35], 'EDGE'],
      edgeName: 'a vásártér szélén'
    };
  };

  /* ---------- Ősvadon (csak túlélőverseny): nagy erdő, középen a tábor, tó, folyó, romvár, vadászkunyhók */
  HUNT_LAYOUTS.vadon = function (B) {
    const MW = B.MW, H = B.H, cx = MW / 2, cy = H / 2;
    const r = prng(5150);
    const clear = new Set(), keep = (x, y) => clear.add(x + ',' + y);
    const keepAround = (x, y, d) => { for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) keep(x + dx, y + dy); };
    // erdősűrűség: durva zajrács, simítva (minden alkalommal ugyanaz az erdő)
    const GX = 14, GY = 11, grid = Array.from({ length: GX * GY }, () => r());
    const sm = t => t * t * (3 - 2 * t);
    const noise = (x, y) => {
      const fx = x / MW * (GX - 1), fy = y / H * (GY - 1), ix = Math.floor(fx), iy = Math.floor(fy), tx = sm(fx - ix), ty = sm(fy - iy);
      const g = (i, j) => grid[Math.min(GY - 1, j) * GX + Math.min(GX - 1, i)];
      const a = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * tx, b = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * tx;
      return a + (b - a) * ty;
    };
    const water = (x, y) => { if (B.get(x, y) !== 'U' && B.get(x, y) !== 'V') B.set(x, y, '~'); };
    // Holdtó északnyugaton, homokos parttal, stéggel
    const LX = 20, LY = 15, LRX = 10, LRY = 6.5;
    for (let y = 4; y <= 26; y++) for (let x = 6; x <= 34; x++) {
      const d = Math.hypot((x - LX) / LRX, (y - LY) / LRY);
      if (d <= 1) water(x, y); else if (d <= 1.22 && y > LY) { B.set(x, y, '_'); keep(x, y); }
    }
    for (let y = 18; y <= 23; y++) B.set(27, y, '#');
    // Folyó: a tóból délnek, kanyarogva, a pálya aljáig
    const riverX = y => Math.round(20 + 4 * Math.sin(y / 7) + (y - 20) * 0.12);
    for (let y = 20; y < H; y++) { const x = riverX(y); for (let k = 0; k < 3; k++) water(x + k, y); }
    // Utak a táborból négy irányba, kanyarogva (a vízen híd)
    const road = (x, y) => { const c = B.get(x, y); if (c === '~') B.set(x, y, '#'); else if (c !== '=' && c !== '#') B.set(x, y, ':'); keepAround(x, y, 1); };
    // Összefüggő út pontról pontra (csak vízszintes / függőleges lépésekkel, hogy ne szakadjon meg átlósan)
    const path = pts => {
      let [px, py] = pts[0];
      road(px, py);
      for (const [x, y] of pts.slice(1)) {
        while (px !== x || py !== y) { if (px !== x) px += Math.sign(x - px); else py += Math.sign(y - py); road(px, py); }
      }
    };
    const span = (a, b, f) => { const out = []; for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) out.push(f(i)); return out; };
    path(span(4, cy - 7, y => [Math.round(cx + 2 * Math.sin(y / 5)), y]));
    path(span(cy + 7, H - 4, y => [Math.round(cx - 2 * Math.sin(y / 6)), y]));
    path(span(4, cx - 7, x => [x, Math.round(cy + 2 * Math.sin(x / 6))]));
    path(span(cx + 7, MW - 5, x => [x, Math.round(cy - 2 * Math.sin(x / 7))]));
    for (let y = 24; y >= LY + 8; y--) road(30, y);                                   // a tóhoz
    for (let x = cx + 2; x <= 64; x++) road(x, 16);                                    // a romvárhoz
    for (let y = cy + 2; y <= 50; y++) road(76, y);                                    // a kunyhókhoz
    for (const by of [52, 63]) { const x0 = riverX(by) - 4, x1 = riverX(by) + 6; for (let x = x0; x <= x1; x++) road(x, by); }   // két további híd
    // A tábor: kövezett tér, körülötte földút, a sarkokon fáklya; itt indul mindenki körben
    B.plaza(cx - 3, cy - 3, cx + 3, cy + 3, { well: [cx, cy], wellTile: false, board: false, lamps: false });
    for (let y = cy - 11; y <= cy + 11; y++) for (let x = cx - 11; x <= cx + 11; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= 10.5) keep(x, y);
    }
    path(span(0, 64, i => [Math.round(cx + Math.cos(i / 64 * Math.PI * 2) * 6.5), Math.round(cy + Math.sin(i / 64 * Math.PI * 2) * 6.5)]));   // körút a tér körül
    for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) B.set(cx + dx, cy + dy, 'L');
    // Romvár északkeleten: omladozó kőfal, sarkain bástya, bent kövezett udvar, körben sziklák
    const RX0 = 64, RY0 = 8, RX1 = 82, RY1 = 23;
    for (let x = RX0; x <= RX1; x++) for (const y of [RY0, RY1]) if (r() > 0.18) B.set(x, y, 'V');
    for (let y = RY0; y <= RY1; y++) for (const x of [RX0, RX1]) if (r() > 0.18) B.set(x, y, 'V');
    for (const [x, y] of [[RX0, RY0], [RX1, RY0], [RX0, RY1], [RX1, RY1]]) B.set(x, y, 'U');
    for (const [x, y] of [[RX0, 16], [RX0, 15], [73, RY1], [74, RY1], [RX1, 12]]) B.set(x, y, '.');   // kapuk
    for (let y = RY0 + 1; y < RY1; y++) for (let x = RX0 + 1; x < RX1; x++) if (B.get(x, y) === '.') { B.set(x, y, r() < 0.06 ? '^' : '='); }
    for (let y = RY0 + 4; y <= RY0 + 8; y++) { B.set(72, y, 'V'); }
    B.set(72, RY0 + 6, '='); B.set(70, 13, 'L'); B.set(77, 19, 'L');
    for (let y = 3; y < 30; y++) for (let x = 56; x < MW - 3; x++) {
      if (B.get(x, y) !== '.' || clear.has(x + ',' + y)) continue;
      if (noise(x * 1.7, y * 1.7) > 0.7 && r() < 0.42) B.set(x, y, '^');
    }
    // Vadászkunyhók délkeleten: kőfal, nádtető, bent ágy, asztal, ládarakás
    const huts = [];
    const hut = (x0, y0, x1, y1, door, stuff) => {
      for (let x = x0; x <= x1; x++) { B.set(x, y0, 'V'); B.set(x, y1, 'V'); }
      for (let y = y0; y <= y1; y++) { B.set(x0, y, 'V'); B.set(x1, y, 'V'); }
      for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) B.set(x, y, 'P');
      B.set(door[0], door[1], 'P');
      keepAround(door[0], door[1] + (door[1] === y1 ? 1 : -1), 1);
      for (const [x, y, c] of stuff) B.set(x, y, c);
      huts.push({ x0, y0, x1, y1, kind: 'hut' });
    };
    hut(66, 52, 72, 57, [69, 52], [[67, 55, 'b'], [67, 56, 'v'], [71, 56, 'o']]);
    hut(78, 51, 85, 56, [80, 51], [[84, 52, 't'], [79, 55, 'o']]);
    hut(82, 60, 88, 65, [84, 60], [[83, 63, 'b'], [83, 64, 'v'], [87, 64, 't']]);
    hut(31, 6, 36, 10, [33, 10], [[32, 7, 'b'], [32, 8, 'v'], [35, 7, 'o']]);           // halászkunyhó a tó mellett
    for (const [x, y] of [[75, 50], [81, 58], [69, 59], [34, 12]]) B.setIf(x, y, 'L', '.');
    // Kőkör a rengetegben (sírkövek gyűrűje egy tisztáson)
    const KX = 13, KY = 57;
    for (let y = KY - 5; y <= KY + 5; y++) for (let x = KX - 5; x <= KX + 5; x++) if (Math.hypot(x - KX, y - KY) <= 5) keep(x, y);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; B.setIf(Math.round(KX + Math.cos(a) * 3.5), Math.round(KY + Math.sin(a) * 3.5), '+', '.'); }
    for (let x = KX + 3; x <= riverX(57) - 1; x++) road(x, KY);
    // Erdő: a zaj szerint sűrűbb és ritkább, délnyugaton a sötét rengeteg; utak és tisztások mentén szabad
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < MW - 2; x++) {
      if (B.get(x, y) !== '.' || clear.has(x + ',' + y)) continue;
      let busy = false;
      for (let dy = -1; dy <= 1 && !busy; dy++) for (let dx = -1; dx <= 1; dx++) { const c = B.get(x + dx, y + dy); if (c !== '.' && c !== 'T' && c !== 'B') { busy = true; break; } }
      if (busy) continue;
      const deep = x < 42 && y > 44 ? 0.15 : 0;
      const p = Math.min(0.55, 0.1 + 0.48 * sm(Math.max(0, Math.min(1, (noise(x, y) - 0.2) / 0.5))) + deep);
      const q = r();
      if (q < p) B.set(x, y, 'T');
      else if (q < p + 0.03) B.set(x, y, 'B');
    }
    // Rajthelyek: 12 pont körben a tér körül (a szerver ezek közül választ, egyenletesen)
    const starts = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; starts.push([Math.round(cx + Math.cos(a) * 5), Math.round(cy + Math.sin(a) * 5)]); }
    return {
      forest: null, sparse: 0.01, flowers: 0.1, noFarm: true,
      plazaName: 'a táborban', wellName: 'a tábor közepén', edgeName: 'az erdő szélén',
      roofs: huts, starts,
      places: [['a táborban', cx - 10, cy - 10, cx + 10, cy + 10], ['a Holdtónál', 6, 4, 36, 27], ['a romvárnál', 56, 3, 90, 29],
               ['a vadászkunyhóknál', 62, 46, 92, 68], ['a kőkörnél', 6, 50, 20, 64], ['a rengetegben', 2, 44, 42, 70],
               ['a folyónál', 14, 27, 34, 70], 'EDGE']
    };
  };

  /* --------------------------- holdfényes küzdőtér (csak sumo): homokkör, nézőpadok, fáklyák */
  HUNT_LAYOUTS.kuzdoter = function (B) {
    const cx = 24, cy = 18;
    for (let y = 0; y < B.H; y++) for (let x = 0; x < B.MW; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= 8.6) B.set(x, y, '_');                                            // a homokos kör
      else if (d <= 9.6) B.set(x, y, ':');                                       // körben döngölt föld
      else if (d > 11 && d <= 12.2 && Math.abs(Math.atan2(y - cy, x - cx) % (Math.PI / 4)) > 0.18) B.set(x, y, 'p');   // nézőpadok (kapukkal)
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; B.set(Math.round(cx + Math.cos(a) * 10.4), Math.round(cy + Math.sin(a) * 10.4), 'L'); }
    for (const [x, y] of [[cx - 16, cy - 10], [cx + 16, cy - 10], [cx - 16, cy + 10], [cx + 16, cy + 10]]) B.setIf(x, y, 'L', '.');
    B.plaza(cx - 2, cy - 2, cx + 2, cy + 2, { well: [cx, cy], wellTile: false, board: false, lamps: false, floor: false });
    return {
      forest: null, sparse: 0.03, flowers: 0.12, noFarm: true,
      plazaName: 'a küzdőtéren', wellName: 'a kör közepén', edgeName: 'az erdő szélén',
      starts: Array.from({ length: 12 }, (_, i) => [Math.round(cx + Math.cos(i / 12 * Math.PI * 2) * 4.5), Math.round(cy + Math.sin(i / 12 * Math.PI * 2) * 4.5)]),
      places: [['a küzdőtéren', cx - 9, cy - 9, cx + 9, cy + 9], ['a nézőtéren', cx - 13, cy - 13, cx + 13, cy + 13], 'EDGE']
    };
  };

  /* --------------------------- tutajos tó (csak spleef): deszkatutaj a víz közepén, körben part */
  HUNT_LAYOUTS.tutajto = function (B) {
    const cx = 24, cy = 18;
    for (let y = 0; y < B.H; y++) for (let x = 0; x < B.MW; x++) {
      const nx = (x - cx) / 17, ny = (y - cy) / 12.5, d = Math.hypot(nx, ny);
      if (d <= 1) B.set(x, y, '~');
      else if (d <= 1.12) B.set(x, y, '_');                                      // homokos part
      // a tutaj: lekerekített téglalap a tó közepén
      const rx = Math.abs(x - cx), ry = Math.abs(y - cy);
      if (rx <= 10 && ry <= 7 && !(rx >= 9 && ry >= 6)) B.set(x, y, '#');
    }
    for (const [x, y] of [[cx - 19, cy], [cx + 19, cy], [cx, cy - 14], [cx, cy + 14], [cx - 14, cy - 11], [cx + 14, cy + 11]]) B.setIf(x, y, 'L', '.');
    B.plaza(cx - 2, cy - 2, cx + 2, cy + 2, { well: [cx, cy], wellTile: false, board: false, lamps: false, floor: false });
    return {
      forest: null, sparse: 0.05, flowers: 0.12, noFarm: true,
      plazaName: 'a tutajon', wellName: 'a tutaj közepén', edgeName: 'a parton',
      starts: Array.from({ length: 12 }, (_, i) => [Math.round(cx + Math.cos(i / 12 * Math.PI * 2) * 6), Math.round(cy + Math.sin(i / 12 * Math.PI * 2) * 4.5)]),
      places: [['a tutajon', cx - 10, cy - 7, cx + 10, cy + 7], ['a tóban', cx - 17, cy - 13, cx + 17, cy + 13], 'EDGE']
    };
  };

  /* --------------------------- lebegő szigetek (csak a lámpásszigetek): csapatszigetek, hidak, üres ég */
  /**
   * Három út vezet minden csapatszigetről: a középső szigetre, és egy-egy a többi csapat felé (két csapatnál két külön híd
   * kerüli meg a középsőt). A hidak két csempe szélesek, így lehet rajtuk harcolni, és lehet barikádot építeni.
   * Az eredmény: ISL = { teams, islands: [{ cx, cy, rx, ry, lantern: [tx, ty], spawn: [[tx, ty]…] }], center: { cx, cy, rx, ry } }.
   */
  function islandsLayout(B, teams) {
    for (let y = 0; y < B.H; y++) for (let x = 0; x < B.MW; x++) B.set(x, y, 'z');
    const blob = (cx, cy, rx, ry, seed) => {
      for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
        const dx = (x - cx) / rx, dy = (y - cy) / ry, ang = Math.atan2(dy, dx);
        if (Math.hypot(dx, dy) <= 1 + 0.07 * Math.sin(3 * ang + seed) + 0.05 * Math.sin(5 * ang + seed * 2)) B.set(x, y, '.');
      }
    };
    const bridge = (x0, y0, x1, y1) => {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (B.get(x, y) === 'z') B.set(x, y, '#');
    };
    const RX = 8.5, RY = 7.5, CR = 6.5;
    let isl, center;
    if (teams === 2) {
      isl = [{ cx: 14, cy: 22, lantern: [8, 22], face: 0 }, { cx: 50, cy: 22, lantern: [56, 22], face: Math.PI }];
      center = { cx: 32, cy: 22, rx: CR, ry: CR };
      bridge(19, 21, 27, 22); bridge(37, 21, 45, 22);                       // középső út
      bridge(13, 7, 14, 15); bridge(13, 7, 51, 8); bridge(49, 7, 50, 15);   // felső kerülőút
      bridge(13, 29, 14, 37); bridge(13, 36, 51, 37); bridge(49, 29, 50, 37);   // alsó kerülőút
    } else {
      isl = [{ cx: 32, cy: 10, lantern: [32, 5], face: Math.PI / 2 }, { cx: 11, cy: 42, lantern: [6, 46], face: -Math.PI / 4 }, { cx: 53, cy: 42, lantern: [58, 46], face: -3 * Math.PI / 4 }];
      center = { cx: 32, cy: 30, rx: CR, ry: CR };
      bridge(31, 16, 32, 24);                                                 // felső – közép
      bridge(19, 41, 31, 42); bridge(30, 35, 31, 42);                         // bal alsó – közép
      bridge(33, 41, 45, 42); bridge(33, 35, 34, 42);                         // jobb alsó – közép
      bridge(10, 9, 11, 35); bridge(10, 9, 24, 10);                           // bal alsó – felső
      bridge(52, 9, 53, 35); bridge(40, 9, 53, 10);                           // jobb alsó – felső
      bridge(10, 49, 11, 55); bridge(10, 54, 54, 55); bridge(52, 49, 53, 55); // bal alsó – jobb alsó
    }
    isl.forEach((q, i) => { q.rx = RX; q.ry = RY; blob(q.cx, q.cy, RX, RY, i * 1.7 + 0.4); });
    blob(center.cx, center.cy, center.rx, center.ry, 2.9);
    // Lebegő kődarabok az égen (nem érhetők el, csak díszek): kicsi szigetecskék fával vagy virággal
    const rndI = prng(7000 + teams);
    const voidAround = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (B.get(x + dx, y + dy) !== 'z') return false; return true; };
    const islets = [];
    for (let tries = 0; tries < 700 && islets.length < 16; tries++) {
      const x = 3 + Math.floor(rndI() * (B.MW - 6)), y = 3 + Math.floor(rndI() * (B.H - 6)), r = 1 + Math.floor(rndI() * 3);
      if (islets.some(q => Math.hypot(q.x - x, q.y - y) < 6 + q.r + r) || !voidAround(x, y, r + 3)) continue;
      islets.push({ x, y, r });
      for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) { const a = Math.atan2(dy, dx); if (Math.hypot(dx, dy) <= r + 0.5 + 0.35 * Math.sin(a * 3 + x)) B.set(x + dx, y + dy, '.'); }
    }
    // A sziget pereme: ahol üres ég szomszédos, ott sziklaszél (jár rajta, de lelógó kőből van)
    for (let y = 0; y < B.H; y++) for (let x = 0; x < B.MW; x++) {
      if (B.get(x, y) !== '.') continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => B.get(x + dx, y + dy) === 'z')) B.set(x, y, 'i');
    }
    // A csapatok rajthelyei a lámpás körül (a sziget belseje felé)
    for (const q of isl) {
      q.spawn = [];
      for (let k = 0; k < 8; k++) {            // egy kör a sziget közepe körül (a lámpás a szélén áll)
        const a = k / 8 * Math.PI * 2 + 0.3, d = 3.1;
        q.spawn.push([Math.round(q.cx + Math.cos(a) * d), Math.round(q.cy + Math.sin(a) * d)]);
      }
      B.set(q.lantern[0], q.lantern[1], '.');
    }
    // Díszek: fák, bokrok, virágok a szigeteken; két lámpás a csapatlámpás két oldalán; fa és virág a szigetecskéken
    const rnd = prng(31 + teams * 17);
    const interior = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const c = B.get(x + dx, y + dy); if (c === 'z' || c === 'i' || c === '#') return false; } return true; };
    const keepOut = [];
    for (const q of isl) { keepOut.push([q.lantern[0], q.lantern[1], 2.6]); for (const sp of q.spawn) keepOut.push([sp[0], sp[1], 1.5]); }
    keepOut.push([center.cx, center.cy, 3.6]);                        // a középső tér (kút, kövezet)
    const nearBridge = (x, y) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (B.get(x + dx, y + dy) === '#') return true; return false; };
    const freeSpot = (x, y, r) => B.get(x, y) === '.' && interior(x, y, r) && !nearBridge(x, y) && !keepOut.some(([kx, ky, kr]) => Math.hypot(kx - x, ky - y) < kr);
    const scatter = (cx, cy, rx, ry, n, ch, r) => {
      for (let tries = 0; tries < n * 14 && n > 0; tries++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()), x = Math.round(cx + Math.cos(a) * d * rx), y = Math.round(cy + Math.sin(a) * d * ry);
        if (freeSpot(x, y, r)) { B.set(x, y, ch); n--; }
      }
    };
    const grove = (cx, cy, rx, ry) => {                                // fa-csoport bokrokkal és virágokkal körülötte
      const gx = Math.round(cx + (rnd() - 0.5) * rx * 2), gy = Math.round(cy + (rnd() - 0.5) * ry * 2);
      for (const [dx, dy, ch] of [[0, 0, 'T'], [2, 1, 'T'], [-1, 2, 'B'], [1, -2, 'B'], [-2, 0, 'B'], [3, -1, ',']]) if (freeSpot(gx + dx, gy + dy, 1)) B.set(gx + dx, gy + dy, ch);
    };
    for (const q of isl) {
      for (let k = 0; k < 6; k++) grove(q.cx, q.cy, 5.5, 4.6);
      scatter(q.cx, q.cy, 6.5, 5.5, 9, 'B', 1);
      scatter(q.cx, q.cy, 7, 6, 26, ',', 1);
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) if (B.get(q.lantern[0] + dx, q.lantern[1] + dy) === '.') B.set(q.lantern[0] + dx, q.lantern[1] + dy, '=');   // kövezett talp a lámpás alatt
      for (const [dx, dy] of [[0, -2], [0, 2], [-2, 0], [2, 0]]) {      // lámpások a csapatlámpás mellett
        const x = q.lantern[0] + dx, y = q.lantern[1] + dy;
        if (B.get(x, y) === '.' && interior(x, y, 1) && ((dx !== 0) === (Math.abs(q.lantern[0] - q.cx) < Math.abs(q.lantern[1] - q.cy)))) B.set(x, y, 'L');
      }
    }
    for (let k = 0; k < 6; k++) grove(center.cx, center.cy, 6, 6);
    scatter(center.cx, center.cy, 6.5, 6.5, 8, 'B', 1);
    scatter(center.cx, center.cy, 6.5, 6.5, 22, ',', 1);
    for (const q of islets) {
      if (B.get(q.x, q.y) === '.' && interior(q.x, q.y, 0)) B.set(q.x, q.y, rnd() < 0.6 ? 'T' : ',');
    }
    return { teams, islands: isl, center };
  }
  function islandsConfig(teams) {
    return function (B) {
      const ISL = islandsLayout(B, teams), c = ISL.center;
      B.plaza(c.cx - 2, c.cy - 2, c.cx + 2, c.cy + 2, { well: [c.cx, c.cy], wellTile: true, board: false, lamps: true, floor: true });   // kövezett tér kúttal, sarkain lámpással
      return {
        forest: null, sparse: 0, flowers: 0, decorOnly: true, noFarm: true, edge: 'z', straightEdge: true, noEdge: () => false, islands: ISL,
        plazaName: 'a középső szigeten', wellName: 'a középső szigeten', edgeName: 'a szélén',
        starts: ISL.islands.flatMap(q => q.spawn).concat([[c.cx, c.cy]]),
        places: [['a középső szigeten', c.cx - 7, c.cy - 7, c.cx + 7, c.cy + 7], ['a hidakon', 0, 0, B.MW, B.H]]
      };
    };
  }
  HUNT_LAYOUTS.szigetek2 = islandsConfig(2);
  HUNT_LAYOUTS.szigetek3 = islandsConfig(3);

  /* ------------------------- lidércmocsár (csak vadászat): szigetek, pallók, kunyhók */
  HUNT_LAYOUTS.mocsar = function (B) {
    for (let y = 0; y < H; y++) B.hline(0, MAIN_W - 1, y, '~');
    const island = (cx, cy, rx, ry) => {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1) B.set(x, y, '.');
      }
    };
    for (const [cx, cy, rx, ry] of [[8.5, 7, 5.5, 3.4], [38.5, 7, 5.5, 3.4], [9, 27.5, 5.5, 3.4], [38, 27.5, 5.8, 3.4],
                                    [23.5, 5, 3, 1.8], [24, 31, 3.2, 1.8], [5, 17, 2.6, 2.6], [42, 17, 2.6, 2.6]]) island(cx, cy, rx, ry);
    // Középen a nagy cölöpemelvény (a „tér”) a sámán totemjével
    B.plaza(19, 14, 28, 20, { well: [23, 17], board: false });
    // Pallók a víz fölött — kevés út, néhány zsákutca
    const walk = (x0, y0, x1, y1) => { if (x0 === x1) { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (B.get(x0, y) === '~') B.set(x0, y, '#'); } else { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (B.get(x, y0) === '~') B.set(x, y0, '#'); } };
    walk(23, 6, 23, 13); walk(13, 6, 21, 6);
    walk(8, 17, 18, 17); walk(5, 10, 5, 15);
    walk(29, 17, 40, 17); walk(41, 10, 41, 15);
    walk(24, 21, 24, 30); walk(14, 30, 22, 30); walk(26, 31, 33, 31);
    walk(20, 21, 20, 25); walk(12, 10, 12, 13); walk(33, 21, 33, 24); walk(29, 14, 33, 14);   // zsákutcák
    // Kunyhók a szigeteken: deszkafal, nádtető, bent fapadló
    const hut = (x0, y0, x1, y1, door) => {
      for (let x = x0; x <= x1; x++) { B.set(x, y0, 'V'); B.set(x, y1, 'V'); }
      for (let y = y0; y <= y1; y++) { B.set(x0, y, 'V'); B.set(x1, y, 'V'); }
      for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) B.set(x, y, 'P');
      B.set(door[0], door[1], '.');
    };
    hut(5, 4, 10, 8, [8, 8]); hut(36, 4, 41, 8, [38, 8]); hut(6, 26, 11, 30, [8, 26]); hut(35, 26, 41, 30, [38, 26]);
    B.set(6, 5, 'b'); B.set(6, 6, 'v'); B.set(9, 5, 'c');
    B.set(40, 5, 'b'); B.set(40, 6, 'v'); B.set(37, 5, 't');
    B.set(7, 29, 'b'); B.set(7, 28, 'c'); B.set(10, 29, 't');
    B.set(38, 28, 'u'); B.set(36, 27, 'c'); B.set(40, 29, 'c'); B.set(36, 29, 't');
    for (const [x, y] of [[13, 7], [33, 7], [14, 27], [43, 27], [22, 4], [25, 30], [4, 18], [43, 16]]) B.setIf(x, y, 'L', '.');
    return {
      forest: null, sparse: 0.08, flowers: 0.12, noFarm: true,
      noEdge: () => false,
      plazaName: 'a cölöpemelvényen', wellName: 'a totemnél',
      roofs: [{ x0: 5, y0: 4, x1: 10, y1: 8, kind: 'hut' }, { x0: 36, y0: 4, x1: 41, y1: 8, kind: 'hut' },
              { x0: 6, y0: 26, x1: 11, y1: 30, kind: 'hut' }, { x0: 35, y0: 26, x1: 41, y1: 30, kind: 'hut' }],
      starts: [[23, 15], [22, 19], [26, 19], [8, 6], [38, 6], [8, 28], [38, 28], [23, 5], [24, 31], [5, 17], [42, 17],
               [12, 8], [34, 9], [13, 26], [33, 28], [14, 17], [35, 17]],
      places: [['a cölöpemelvényen', 18, 13, 29, 21], ['a pallókon', 12, 6, 22, 6], ['a nyugati kunyhónál', 2, 2, 14, 11],
               ['a keleti kunyhónál', 33, 2, 45, 11], ['a vén kunyhónál', 2, 23, 15, 33], ['a sámán kunyhójánál', 31, 23, 45, 33],
               ['a nádasban', 0, 12, 10, 22], ['a nádasban', 37, 12, 47, 22], ['a pallókon', 0, 0, 47, 35]],
      edgeName: 'a mocsár szélén'
    };
  };

  // Térképenként más feliratú éjjeli feladatok.
  const TASK_LABELS = {
    nyar: { pond: 'Varsát nézni a tónál', herb1: 'Gyógyfüvet szedni az erdőszélen', herb2: 'Gombát szedni a fák alatt', herb3: 'Rőzsét gyűjteni az északi erdőben' },
    tel: { pond: 'Léket vágni a befagyott tavon', herb1: 'Fenyőtobozt gyűjteni', herb2: 'Nyomokat keresni a hóban', herb3: 'Rőzsét kiásni a hó alól' },
    karacsony: { pond: 'Léket vágni a befagyott tavon', herb1: 'Fenyőágat vágni a koszorúhoz', herb2: 'Fagyöngyöt szedni', herb3: 'Rőzsét kiásni a hó alól' },
    halloween: { pond: 'Varsát nézni a ködös tónál', herb1: 'Varázsfüvet szedni a labirintusban', herb2: 'Mérges gombát gyűjteni', herb3: 'Szárazágat gyűjteni a holt erdőben' },
    strand: { pond: 'Rákcsapdát nézni a parton', herb1: 'Kagylót gyűjteni a fövenyen', herb2: 'Hálót foltozni a lagúnánál', herb3: 'Kókuszt szedni a pálmákról' },
    kalozhajo: { pond: 'Hálót kivetni a pallóról', herb1: 'Kötelet bogozni az orrban', herb2: 'Ágyút pucolni a korlátnál', herb3: 'Rumot csempészni a tatnál' },
    kastely: { pond: 'Vizet merni a ciszternából', herb1: 'Tiltott könyvet keresni a könyvtárban', herb2: 'Fokhagymát akasztani a kriptában', herb3: 'Gyertyát gyújtani a képtárban' },
    hegy: { pond: 'Varsát nézni a hegyi tónál', herb1: 'Havasi gyopárt szedni a sziklafalon', herb2: 'Vargányát gyűjteni a fenyvesben', herb3: 'Rőzsét gyűjteni a szirtek közt' }
  };

  /** A pálya mérete csempében: a szabadtéri rész szélessége (MW), a teljes szélesség a szobákkal (W), a magasság (H). */
  function dimsOf(mapKey) {
    const sz = MAPS[mapKey] && MAPS[mapKey].size;
    return sz ? { MW: sz[0], W: sz[0] + 42, H: sz[1] } : { MW: MAIN_W, W, H };
  }

  function build(mapKey, skip, hunt) {
    // (a nagy pályáknak saját méretük van — ezek itt eltakarják a modul alapméreteit)
    const { MW: MAIN_W, W, H } = dimsOf(mapKey);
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
      set, get, hline, vline, MW: MAIN_W, H,
      setIf(x, y, c, onlyOn) { if (get(x, y) === onlyOn) set(x, y, c); },
      /** Főtér: macskakő, lámpások a sarkokon, kút, akasztófa, pékbódé (és karácsonyfa). */
      plaza(x0, y0, x1, y1, f) {
        // A vadászpályákon a „tér” csak a kezdőhely: ott nem kell akasztófa, pékbódé, hirdetőtábla.
        if (f.floor !== false) for (let y = y0; y <= y1; y++) hline(x0, x1, y, '=');
        info.plaza = { x0, y0, x1, y1 };
        info.well = f.well; info.gallows = f.gallows || null; info.bakery = f.bakery || null; info.xmas = f.xmas || null;
        info.pending = () => {
          if (f.wellTile !== false) set(f.well[0], f.well[1], 'W');
          if (f.gallows) set(f.gallows[0], f.gallows[1], 'G');
          if (f.bakery) set(f.bakery[0], f.bakery[1], 'S');
          if (f.lamps !== false) { set(x0, y0, 'L'); set(x1, y0, 'L'); set(x0, y1, 'L'); set(x1, y1, 'L'); }
          if (f.board === false) return;
          // Hirdetőtábla (a halottak és a végrendeletek): a tér egyik szélén, ami szabad.
          const taken = [f.well, f.gallows, f.bakery, f.xmas].filter(Boolean).map(q => q.join(','));
          const spot = [[x0 + 2, y0], [x1 - 2, y0], [x0 + 2, y1], [x1 - 2, y1], [x0 + 3, y0]].find(q => !taken.includes(q.join(',')) && get(q[0], q[1]) === '=');
          if (spot) { set(spot[0], spot[1], 'N'); info.board = spot; }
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
        for (const wx of [x + 1, x + w - 2]) { set(wx, wy, 'O'); windows.push({ x: wx, y: wy }); }
        doors.push({ x: dx, y: wy, windows, kind, district: o.district || null, seq: mySeq });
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

    const L = (hunt ? HUNT_LAYOUTS : LAYOUTS)[mapKey](B);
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
        if (d < 2 || (!L.straightEdge && d === 2 && g[y][x] === '.' && rnd() < (edgeChar === '^' ? 0.7 : 0.45))) set(x, y, edgeChar);
      }
    }

    /* ---------------- tanya: istálló, kifutó az állatoknak, mellette veteményes (csak hangulat) */
    const farms = [];
    if (!L.noFarm) {
      const p = info.plaza, pcx = (p.x0 + p.x1) / 2, pcy = (p.y0 + p.y1) / 2;
      // A tanya szélén lehet út, fa, szikla — csak ház és víz nem; belül üres talaj kell.
      const free = (x0, y0, FW, FH) => {
        for (let y = y0 - 1; y <= y0 + FH; y++) for (let x = x0 - 1; x <= x0 + FW; x++) {
          const c = get(x, y), edge = y === y0 - 1 || y === y0 + FH || x === x0 - 1 || x === x0 + FW;
          if (c === '.') continue;
          if (!edge || !(c === 'T' || c === '^' || c === ':' || c === ',')) return false;
        }
        return true;
      };
      let best = null;
      for (const [FW, FH] of [[12, 5], [11, 5], [11, 4], [10, 4]]) {
        let bd = 1e9;
        for (let y = 2; y + FH < H - 1; y++) {
          for (let x = 2; x + FW < MAIN_W - 1; x++) {
            if (!free(x, y, FW, FH)) continue;
            const d = Math.abs(Math.hypot(x + FW / 2 - pcx, y + FH / 2 - pcy) - 14);   // se nem a tér mellett, se nem a világ végén
            if (d < bd) { bd = d; best = [x, y, FW, FH]; }
          }
        }
        if (best) break;
      }
      if (best) {
        const [x0, y0, FW, FH] = best;
        const roofRows = FH >= 5 ? 2 : 1;
        // Istálló a bal szélen: tető, alatta fal kétszárnyú kapuval; alatta veteményes
        for (let x = x0; x < x0 + 4; x++) {
          for (let r = 0; r < roofRows; r++) set(x, y0 + r, 'A');
          set(x, y0 + roofRows, 'E');
          for (let y = y0 + roofRows + 1; y < y0 + FH; y++) set(x, y, 'k');
        }
        // Kifutó kerítéssel, lent kapuval
        const px0 = x0 + 5, px1 = x0 + FW - 1, py0 = y0, py1 = y0 + FH - 1;
        for (let x = px0; x <= px1; x++) { set(x, py0, 'F'); if (x !== px0 + 2) set(x, py1, 'F'); }
        for (let y = py0; y <= py1; y++) { set(px0, y, 'F'); set(px1, y, 'F'); }
        for (let y = py0 + 1; y < py1; y++) for (let x = px0 + 1; x < px1; x++) set(x, y, 'y');   // letaposott, szalmás föld
        farms.push({ barn: { x0, y0, x1: x0 + 3, y1: y0 + roofRows }, pen: { x0: px0 + 1, y0: py0 + 1, x1: px1 - 1, y1: py1 - 1 } });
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
        if (L.decorOnly) { if (r < L.flowers) set(x, y, ','); continue; }   // bent nincs fa, bokor: csak apróság a padlón
        if (keepClear(x, y)) { if (r < Math.min(0.06, L.flowers == null ? 1 : L.flowers)) set(x, y, ','); continue; }
        if (forest ? r < 0.42 : r < sparse) set(x, y, edgeChar === '^' && r < 0.015 ? '^' : 'T');
        else if (r < (forest ? 0.47 : sparse + 0.025)) set(x, y, edgeChar === '^' && !forest ? '^' : 'B');
        else if (r < (L.flowers == null ? 0.16 : L.flowers)) set(x, y, ',');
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
      if (d.kind === 'church') return null;
      if (d.kind === 'hut') return { roof: 3, wall: 6, door: 5, shut: 5, pastel: 0, chim: -1 };
      const r = prng(seed ^ Math.imul(i + 1, 2654435761));
      const st = { roof: Math.floor(r() * 6), wall: Math.floor(r() * 6), door: Math.floor(r() * 5), shut: Math.floor(r() * 5), pastel: Math.floor(r() * 3), chim: r() < 0.5 ? -1 : 1 };
      if (prevStyle && prevStyle.roof === st.roof) st.roof = (st.roof + 1) % 6;
      if (prevStyle && prevStyle.wall === st.wall) st.wall = (st.wall + 2) % 6;
      // A hajón minden kabin deszkából van, zsindely- vagy cseréptetővel.
      if (MAPS[mapKey].theme.cabins) { st.wall = 3; st.roof = [1, 5, 2][i % 3]; }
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
        windows: d.windows,
        front: [d.x * TILE + TILE / 2, (d.y + 1) * TILE + 7],
        room: { x0: rx, y0: ry, x1: rx + 8, y1: ry + 6 },
        spawn: [(rx + 4) * TILE + TILE / 2, (ry + 4) * TILE + 9],
        mat: { x: rx + 4, y: ry + 5 },
        style,
        // A kémény (és a füst) helye a tetőn: a ház stílusa szerint jobbra vagy balra.
        chimney: style ? [(d.x + style.chim) * TILE + 6, (d.y - 2) * TILE + 2] : null
      };
    });

    return { grid: g, homes, info, layout: L, farms, MW: MAIN_W, W, H };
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

  function createWorld(mapKey, houses, hunt) {
    const MAP = Object.assign({ key: mapKey }, MAPS[mapKey]);
    const built = hunt ? build(mapKey, null, true) : build(mapKey, skipFor(mapKey, houses));
    const MAIN_W = built.MW, W = built.W, H = built.H;   // pályánként (a nagy pálya nagyobb)
    const GRID = built.grid;
    const HOMES = built.homes;
    const info = built.info;
    const LAYOUT = built.layout;
    const FARMS = built.farms;
    const PLAZA = info.plaza;
    const WELL = info.well;
    const GALLOWS_TILE = info.gallows;
    const BAKERY_TILE = info.bakery;
    const XMAS_TILE = info.xmas;
    // Ide kerül a felakasztott alakja (a talppontja).
    const GALLOWS = GALLOWS_TILE ? { x: GALLOWS_TILE[0] * TILE + 8, y: GALLOWS_TILE[1] * TILE + 6 } : null;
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

    function solidTile(tx, ty) { return SOLID.has(tileAt(tx, ty)); }

    /** Játék közben változó csempe (a spleefben letörő deszka): a rács és az ütközés gyorsítótára is frissül. */
    function setTile(tx, ty, c) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= H) return null;
      const prev = GRID[ty][tx];
      GRID[ty][tx] = c;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) boxCache.delete((ty + dy) * W + tx + dx);
      return prev;
    }

    const FOOT_W = 10;
    const FOOT_H = 6;

    // Csempénként az ütközési téglalapok (világkoordinátában), egyszer kiszámolva.
    const boxCache = new Map();
    function boxesOf(tx, ty) {
      const k = ty * W + tx;
      let out = boxCache.get(k);
      if (out) return out;
      const c = tileAt(tx, ty), sh = SHAPES[c];
      const ox = tx * TILE, oy = ty * TILE;
      if (!sh) out = [[ox, oy, ox + TILE, oy + TILE]];
      else {
        const [bx, by, bw, bh] = sh;
        out = [[ox + bx, oy + by, ox + bx + bw, oy + by + bh]];
        // Kar a hasonló szomszéd felé (erdő, kerítés): ne lehessen köztük átbújni.
        if (tileAt(tx, ty - 1) === c) out.push([ox + bx, oy, ox + bx + bw, oy + by]);
        if (tileAt(tx, ty + 1) === c) out.push([ox + bx, oy + by + bh, ox + bx + bw, oy + TILE]);
        if (tileAt(tx - 1, ty) === c) out.push([ox, oy + by, ox + bx, oy + by + bh]);
        if (tileAt(tx + 1, ty) === c) out.push([ox + bx + bw, oy + by, ox + TILE, oy + by + bh]);
      }
      boxCache.set(k, out);
      return out;
    }

    function blocked(x, y, shrink = 0) {
      const hw = FOOT_W / 2 - shrink;
      const hh = FOOT_H / 2 - shrink;
      const l = x - hw, r = x + hw, t = y - hh, b = y + hh;
      const x0 = Math.floor(l / TILE), x1 = Math.floor((r - 0.001) / TILE);
      const y0 = Math.floor(t / TILE), y1 = Math.floor((b - 0.001) / TILE);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (!solidTile(tx, ty)) continue;
          for (const q of boxesOf(tx, ty)) if (l < q[2] && r > q[0] && t < q[3] && b > q[1]) return true;
        }
      }
      return false;
    }

    /**
     * Mozgás ütközéssel. Ha egy sarokba akadnál, egy-két képponttal oldalra csúsztat, így
     * a tárgyak és házsarkok mellett simán el lehet fordulni, nem akadsz bele.
     */
    function move(x, y, dx, dy) {
      let nx = x + dx;
      if (dx && blocked(nx, y)) {
        nx = x;
        if (!dy) {
          for (const s of [1, 2, 3, 4]) {
            if (!blocked(x + dx, y - s) && !blocked(x, y - Math.min(s, Math.abs(dx)))) { y -= Math.min(s, Math.abs(dx)); break; }
            if (!blocked(x + dx, y + s) && !blocked(x, y + Math.min(s, Math.abs(dx)))) { y += Math.min(s, Math.abs(dx)); break; }
          }
        }
      }
      let ny = y + dy;
      if (dy && blocked(nx, ny)) {
        ny = y;
        if (!dx) {
          for (const s of [1, 2, 3, 4, 5]) {
            if (!blocked(nx - s, y + dy) && !blocked(nx - Math.min(s, Math.abs(dy)), y)) { nx -= Math.min(s, Math.abs(dy)); break; }
            if (!blocked(nx + s, y + dy) && !blocked(nx + Math.min(s, Math.abs(dy)), y)) { nx += Math.min(s, Math.abs(dy)); break; }
          }
        }
      }
      return [nx, ny];
    }

    /** Eltakarja-e szikla a kilátást két pont között (csak ahol a térkép így szól). */
    function sightBlocked(x0, y0, x1, y1) {
      if (!MAP.los) return false;
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6);
      for (let i = 1; i < steps; i++) {
        const k = i / steps;
        if (LOS_BLOCK.has(tileAt(Math.floor((x0 + (x1 - x0) * k) / TILE), Math.floor((y0 - 8 + (y1 - y0) * k) / TILE)))) return true;
      }
      return false;
    }

    /**
     * A szem magassága (a lábtól 6 képponttal feljebb) — de sosem falban: ha valaki egy fal alá áll,
     * a szeme a fal alsó éle alá kerül, különben az a fal (mint a „saját” csempéje) nem takarna, és
     * egy csempe vastag falon át lehetne látni.
     */
    function eyeY(x, y) {
      const ey = y - 6, ty = Math.floor(ey / TILE);
      return OCCLUDE.has(tileAt(Math.floor(x / TILE), ty)) ? Math.min(y - 0.5, (ty + 1) * TILE + 0.5) : ey;
    }

    /** Takarja-e ház, szikla vagy fal a látóvonalat két pont között (a két végpont csempéje nem számít). */
    function wallBetween(x0, y0, x1, y1) {
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 4);
      const sx = Math.floor(x0 / TILE), sy = Math.floor(y0 / TILE), ex = Math.floor(x1 / TILE), ey = Math.floor(y1 / TILE);
      for (let i = 1; i < n; i++) {
        const tx = Math.floor((x0 + (x1 - x0) * i / n) / TILE), ty = Math.floor((y0 + (y1 - y0) * i / n) / TILE);
        if ((tx === sx && ty === sy) || (tx === ex && ty === ey) || tx >= MAIN_W) continue;
        if (OCCLUDE.has(tileAt(tx, ty))) return true;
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
      if (tx >= MAIN_W) return 'egy házban';
      if (Math.abs(tx - WELL[0]) <= 2 && Math.abs(ty - WELL[1]) <= 2) return LAYOUT.wellName || 'a kútnál';
      for (const p of LAYOUT.places) if (p !== 'EDGE' && p[0] === 'a trónusnál' && tx >= p[1] && tx <= p[3] && ty >= p[2] && ty <= p[4]) return p[0];
      if (inPlaza(x, y)) return LAYOUT.plazaName || 'a főtéren';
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
    const TASKS = !at ? [] : [
      { id: 'well',   label: 'Vizet húzni a kútból',              at: at.well,   ms: 5000, tier: 1 },
      { id: 'church', label: 'Gyertyát gyújtani a templomlépcsőn', at: at.church, ms: 5000, tier: 2 },
      { id: 'pond',   label: labels.pond,  at: at.pond,  ms: 6000, tier: 2 },
      { id: 'herb1',  label: labels.herb1, at: at.herb1, ms: 7000, tier: 3 },
      { id: 'herb2',  label: labels.herb2, at: at.herb2, ms: 7000, tier: 3 },
      { id: 'herb3',  label: labels.herb3, at: at.herb3, ms: 7000, tier: 3 }
    ].map(t => { const [x, y] = nearestFree(t.at[0], t.at[1]); return Object.assign({ x, y }, t); });

    const BAKERY = BAKERY_TILE ? { x: BAKERY_TILE[0] * TILE + 8, y: (BAKERY_TILE[1] - 1) * TILE + 10 } : null;
    // Vadászatkor innen indulnak a játékosok (szétszórva); ha a pálya nem ad meg ilyet, a térről.
    const STARTS = (LAYOUT.starts || []).map(([tx, ty]) => nearestFree(tx, ty));
    // Tetők (sátor, kunyhó, kabin): kívülről takarnak, aki belép, annak áttetszők. Nagy díszek: óriáskerék, körhinta…
    const ROOFS = LAYOUT.roofs || [];
    const PROPS = LAYOUT.props || [];
    // A hirdetőtábla előtt (alatta) állva lehet elolvasni.
    const BOARD = info.board ? { tx: info.board[0], ty: info.board[1], x: info.board[0] * TILE + 8, y: (info.board[1] + 1) * TILE + 8 } : null;

    const FISH_SPOTS = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < MAIN_W; x++) {
        if (SOLID.has(GRID[y][x]) || !REACH.has(x + ',' + y)) continue;
        const wet = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(x + dx, y + dy) === '~');
        if (wet) FISH_SPOTS.push([x * TILE + 8, y * TILE + 8]);
      }
    }

    // Titkos átjárók: mindkét végük elé (a szabad, elérhető oldalra) áll, aki használja.
    const SECRETS = (LAYOUT.secrets || []).map(pair => pair.map(([tx, ty]) => {
      const side = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([dx, dy]) => REACH.has((tx + dx) + ',' + (ty + dy)) && !blocked((tx + dx) * TILE + 8, (ty + dy) * TILE + 9));
      const [dx, dy] = side || [0, 1];
      return { tx, ty, x: (tx + dx) * TILE + 8, y: (ty + dy) * TILE + 9, shelf: tileAt(tx - 1, ty) === 'l' || tileAt(tx + 1, ty) === 'l' };
    }));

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
      MAIN_W, W, H,
      MAP, GRID, ISLANDS: LAYOUT.islands || null, HOMES, RESIDENCES, LAMPS, GLOWS, SPAWNS, STARTS, ROOFS, PROPS, TASKS, BAKERY, BOARD, FISH_SPOTS, FARMS, SECRETS, HUNT: !!hunt,
      PLAZA, WELL, GALLOWS, GALLOWS_TILE, BAKERY_TILE, XMAS_TILE,
      tileAt, solidTile, setTile, blocked, move, areaAt, homeByDoor, inPlaza, placeName, homeRow, nearTile, sightBlocked, wallBetween, eyeY,
    /** Látják-e egymást (két játékos lába alapján, szemmagasságban) — a fal mindkét oldalon takar. */
    eyesBlocked: (x0, y0, x1, y1) => wallBetween(x0, eyeY(x0, y0), x1, eyeY(x1, y1))
    };
  }

  /* ------------------------------------------------------ karakter kinézet */

  // A kinézet mezői és változatainak száma (ugyanaz, mint a shop.js SLOTS-a; a boltban vehetők egy része).
  const LOOK = { skin: 4, hair: 8, style: 5, tunic: 12, hat: 26, extra: 14, shirt: 18, pants: 14, shoes: 10, pet: 17, fur: 13, pv: 5, pacc: 11, kfx: 9, dfx: 8, trail: 10 };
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
    // Fiók nélkül csak az ingyenes alapdarabok (a régi tartomány); a boltos holmi 0.
    const base = { skin: 4, hair: 8, style: 5, tunic: 12, hat: 6, extra: 4 };
    for (const k of Object.keys(LOOK)) out[k] = base[k] ? Math.floor(r() * base[k]) : 0;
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
  function get(key, houses, hunt, fresh) {
    let k = MAPS[key] ? key : DEFAULT_MAP;
    // Saját vadászpályája csak néhány térképnek van; a csak vadászatra való térkép faluként nem létezik.
    const h = !!hunt && !!HUNT_LAYOUTS[k];
    if (!h && !LAYOUTS[k]) k = DEFAULT_MAP;
    const n = housesFor(houses);
    const ck = k + '/' + (h ? 'hunt' : n);
    if (fresh) return createWorld(k, n, h);   // saját példány (ha játék közben változik a pálya)
    return worlds[ck] || (worlds[ck] = createWorld(k, n, h));
  }

  const api = {
    TILE, MAIN_W, W, H, SPEED, HEAR_RADIUS, SOLID, OCCLUDE, LOOK, TUNIC_NAMES,
    MAPS, MAP_KEYS, DEFAULT_MAP, MAX_HOUSES, MIN_HOUSES, housesFor, get, cleanLook, randomLook,
    /** A böngésző ezzel vált térképet: a FALU objektum mezői az új térképéi lesznek. */
    select(key, houses, hunt) { Object.assign(api, get(key, houses, hunt)); return api; },
    /** Van-e a térképnek saját vadászpályája (házak, templom nélkül). */
    hasHunt: key => !!HUNT_LAYOUTS[key],
    /** Csak vadászatkor választható térkép. */
    huntOnly: key => !!MAPS[key] && !LAYOUTS[key],
    /** Választható-e a térkép ebben a játékmódban (a nagy túlélőpálya csak túlélőversenyre, a vadászpálya faluként nem). */
    mapOk: (key, variant) => !!MAPS[key] && (variant === 'village' ? !!LAYOUTS[key]
      : variant === 'sumo' || variant === 'spleef' || variant === 'islands' ? MAPS[key].only === variant
      : !MAPS[key].only || MAPS[key].only === variant),
    /** A mód saját pályája (túlélőverseny, sumo, spleef), ha van. */
    modeMap: variant => MODE_MAPS[variant] || null
  };
  api.select(DEFAULT_MAP);
  return api;
});
