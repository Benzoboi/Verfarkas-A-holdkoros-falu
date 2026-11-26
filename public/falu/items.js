/* Túlélőverseny: a tárgyak (fegyverek, páncélok, pajzsok, ételek, italok) — a szerver és a böngésző közösen használja.
   Minden tárgy egy rövid kulccsal utazik (pl. 'swordG'); a táskában { k, n } (n: darab), a pajzsnál { k, d } (d: tartósság).
   Ritkaság: közönséges (szürke), ritka (kék), epikus (lila), legendás (arany). A ládák ritkaság szerint sorsolnak.
   Sebzés félszívekben: a teljes életerő 20 (10 szív). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FALU_ITEMS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HP_MAX = 20;
  const HOT_N = 6;                 // ennyi hely van a gyorstáskában (1–6)
  const SLOTS = ['head', 'body', 'legs', 'feet'];
  const SLOT_NAMES = { head: 'Fej', body: 'Test', legs: 'Láb', feet: 'Lábfej', off: 'Pajzs' };
  const DEF_PER_POINT = 0.033;     // egy védelempont ennyivel csökkenti a sebzést
  const DEF_MAX = 0.72;            // a teljes aranypáncél sem véd meg mindentől

  const RARITY = {
    c: { name: 'Közönséges', color: '#c8c8d0', glow: 0xdfe6f0, rank: 0 },
    r: { name: 'Ritka', color: '#4aa8ff', glow: 0x4aa8ff, rank: 1 },
    e: { name: 'Epikus', color: '#c070ff', glow: 0xb05aff, rank: 2 },
    l: { name: 'Legendás', color: '#ffb52a', glow: 0xffc040, rank: 3 }
  };

  // Az ikonok színváltozatai (a pixelikon betűinek cseréje): bőr, vas (az alap), holdacél, arany.
  const T_LEATHER = { G: 'B', g: 'b', w: 'n' }, T_MOON = { G: 'P', g: 'p', w: 'c' }, T_GOLD = { G: 'Y', g: 'y', w: 'w' };

  // kind: melee (közelharc), bow (felajzós íj), xbow (számszeríj: egy kattintás, hosszú töltés), ammo, food, armor, shield.
  // r: ritkaság · w: súly a sorsolásnál (a ritkaságon belül) · tier: páncélnál a kinézet (1 bőr, 2 vas, 3 holdacél, 4 arany, 5 barbár, 6 árnyék, 7 sárkány, 8 jég, 9 erdő).
  // Közelharc: reach képpont, arc fél nyílásszög (rad), cd ms, kb hátralökés, hits egyszerre eltalálható, back hátba szúrás szorzója,
  //   poison (méreg: ennyi életerőt visz el négy mp alatt), stun (ms kábulat), shieldMul (ennyiszer jobban koptatja a pajzsot).
  // Íj: dmgMin–dmgMax a felajzás szerint, draw ms a teljes felajzásig, range és speed szorzó.
  // Étel / ital: heal életerő, use ms, buff: { spd | str | regen: ms }.
  // Pajzs: dur tartósság, arc a védett fél szög, thorns: aki elölről üt, ennyit kap vissza.
  const ITEMS = {
    fist:     { name: 'Ököl', kind: 'melee', icon: 'fist', dmg: 1, reach: 15, arc: 0.75, cd: 420, kb: 7, hits: 1 },
    knife:    { name: 'Kés', kind: 'melee', r: 'c', icon: 'knife', dmg: 2.5, reach: 17, arc: 0.6, cd: 300, kb: 4, hits: 1, back: 2,
                desc: 'Gyors, rövid szúrás. Hátba szúrva kétszer akkorát sebez.' },
    dagger:   { name: 'Méregtőr', kind: 'melee', r: 'e', icon: 'knife', tint: { s: 'e', g: 'E' }, dmg: 2.5, reach: 17, arc: 0.6, cd: 280, kb: 3, hits: 1, back: 2, poison: 4,
                desc: 'Zöld méreg csöpög a pengéjéről: akit megsebez, az még négy másodpercig fogy. Hátba szúrva dupla sebzés.' },
    swordW:   { name: 'Fakard', kind: 'melee', r: 'c', w: 1.4, icon: 'sword', tint: { g: 'B', w: 'b' }, tier: 1, dmg: 3, reach: 22, arc: 1.05, cd: 600, kb: 13, hits: 3, back: 1.25,
                desc: 'Széles suhintás: az előtted állókat mind eltalálja, és hátralöki őket.' },
    swordI:   { name: 'Vaskard', kind: 'melee', r: 'r', icon: 'sword', tier: 2, dmg: 4.5, reach: 23, arc: 1.05, cd: 620, kb: 15, hits: 3, back: 1.25,
                desc: 'Erős, széles suhintás nagy hátralökéssel.' },
    swordE:   { name: 'Holdacél kard', kind: 'melee', r: 'e', icon: 'sword', tint: { g: 'P', w: 'p' }, tier: 3, dmg: 5.5, reach: 24, arc: 1.1, cd: 560, kb: 16, hits: 3, back: 1.25,
                desc: 'Holdfényben kovácsolt, lilán derengő penge — könnyebb és gyorsabb a vaskardnál.' },
    swordG:   { name: 'Hajnalpenge', kind: 'melee', r: 'l', icon: 'sword', tint: { g: 'Y', w: 'y' }, tier: 4, dmg: 7, reach: 25, arc: 1.15, cd: 600, kb: 20, hits: 3, back: 1.25,
                desc: 'Legendás aranypenge, ami a sötétben is csillog. Akit eltalál, messzire repül.' },
    axe:      { name: 'Csatabárd', kind: 'melee', r: 'r', icon: 'axe', dmg: 6, reach: 20, arc: 0.7, cd: 900, kb: 18, hits: 1, shieldMul: 2.5,
                desc: 'Lassú, de hatalmasat üt — és a pajzsokat két és félszer gyorsabban töri szét.' },
    spear:    { name: 'Lándzsa', kind: 'melee', r: 'r', icon: 'spear', dmg: 3.5, reach: 32, arc: 0.32, cd: 520, kb: 10, hits: 2,
                desc: 'Messzire ér, de csak egyenesen előre: két egymás mögött állót is átdöf.' },
    mace:     { name: 'Tüskés buzogány', kind: 'melee', r: 'e', icon: 'mace', dmg: 4.5, reach: 19, arc: 0.85, cd: 700, kb: 9, hits: 2, stun: 450,
                desc: 'Akit eltalál, egy pillanatra megszédül, és nem tud mozdulni.' },
    bow:      { name: 'Íj', kind: 'bow', r: 'r', w: 1.4, icon: 'bow', dmgMin: 1.5, dmgMax: 7, draw: 900, cd: 250, kb: 6, range: 1, speed: 1,
                desc: 'Tartsd nyomva a felajzáshoz, engedd el a lövéshez. Minél jobban felhúzod, annál messzebbre és nagyobbat lő. Nyílvessző kell hozzá.' },
    longbow:  { name: 'Hosszúíj', kind: 'bow', r: 'e', icon: 'bow', tint: { b: 'B', g: 'w' }, dmgMin: 2, dmgMax: 9, draw: 1100, cd: 300, kb: 8, range: 1.35, speed: 1.15,
                desc: 'Lassabban ajzod fel, de messzebbre lő, és nagyobbat sebez.' },
    moonbow:  { name: 'Holdíj', kind: 'bow', r: 'l', icon: 'bow', tint: { b: 'y', g: 'c' }, dmgMin: 3, dmgMax: 10, draw: 650, cd: 220, kb: 9, range: 1.3, speed: 1.35, glow: true,
                desc: 'Legendás íj: gyorsan felajzható, a nyilai fénycsíkot húznak, és nagyot sebeznek.' },
    xbow:     { name: 'Számszeríj', kind: 'xbow', r: 'e', icon: 'xbow', dmg: 8, cd: 1700, kb: 10, range: 1.2, speed: 1.4,
                desc: 'Nem kell felajzani: egy kattintás, és teljes erővel lő — de lassan tölt újra. Nyílvessző kell hozzá.' },
    arrow:    { name: 'Nyílvessző', kind: 'ammo', r: 'c', w: 2.4, icon: 'arrow', stack: 32, desc: 'Az íjhoz és a számszeríjhoz. A földre esett nyilakat fel lehet szedni.' },
    apple:    { name: 'Alma', kind: 'food', r: 'c', w: 1.6, icon: 'apple', heal: 2, use: 450, stack: 6, desc: 'Gyorsan megeszed: +1 szív.' },
    bread:    { name: 'Kenyér', kind: 'food', r: 'c', w: 1.6, icon: 'bread', heal: 4, use: 1100, stack: 4, desc: 'Megeszed: +2 szív. Evés közben lassabb vagy.' },
    meat:     { name: 'Sült hús', kind: 'food', r: 'r', icon: 'meat', heal: 7, use: 1300, stack: 3, desc: 'Kiadós falat: +3,5 szív, de soká tart megenni.' },
    potion:   { name: 'Gyógyfőzet', kind: 'food', r: 'r', icon: 'potion', heal: 9, use: 650, stack: 2, desc: 'Megiszod: +4,5 szív, gyorsan.' },
    speedPot: { name: 'Fürgeség itala', kind: 'food', r: 'r', icon: 'potion', tint: { e: 'c', s: 'w' }, heal: 0, use: 500, stack: 2, buff: { spd: 12000 },
                desc: '12 másodpercig 30%-kal gyorsabban futsz.' },
    strPot:   { name: 'Erőital', kind: 'food', r: 'e', icon: 'potion', tint: { e: 'r', s: 'm' }, heal: 0, use: 500, stack: 2, buff: { str: 12000 },
                desc: '12 másodpercig 40%-kal nagyobbat ütsz és lősz.' },
    goldApple:{ name: 'Aranyalma', kind: 'food', r: 'l', icon: 'apple', tint: { r: 'y', R: 'Y', w: 'w' }, heal: 8, use: 600, stack: 2, buff: { regen: 8000 },
                desc: 'Legendás gyümölcs: +4 szív azonnal, utána még 8 másodpercig gyógyulsz.' },
    barricade:{ name: 'Barikád', kind: 'block', icon: 'barricade', stack: 16,
                desc: 'Válaszd ki, és bal vagy jobb kattintással leteszed a nézés irányába (a hidakat így zárod le). Az ellenfél [E] nyomva idővel lebontja. Lámpásszigeteken a ládákban is van.' },
    headL:    { name: 'Bőrsapka', kind: 'armor', r: 'c', slot: 'head', tier: 1, def: 1, icon: 'helmet', tint: T_LEATHER },
    headI:    { name: 'Vassisak', kind: 'armor', r: 'r', slot: 'head', tier: 2, def: 2, icon: 'helmet' },
    headE:    { name: 'Holdacél sisak', kind: 'armor', r: 'e', slot: 'head', tier: 3, def: 3, icon: 'helmet', tint: T_MOON },
    headG:    { name: 'Aranysisak', kind: 'armor', r: 'l', slot: 'head', tier: 4, def: 4, icon: 'helmet', tint: T_GOLD },
    bodyL:    { name: 'Bőrmellény', kind: 'armor', r: 'c', slot: 'body', tier: 1, def: 3, icon: 'chestplate', tint: T_LEATHER },
    bodyI:    { name: 'Vasmellvért', kind: 'armor', r: 'r', slot: 'body', tier: 2, def: 5, icon: 'chestplate' },
    bodyE:    { name: 'Holdacél mellvért', kind: 'armor', r: 'e', slot: 'body', tier: 3, def: 6, icon: 'chestplate', tint: T_MOON },
    bodyG:    { name: 'Aranymellvért', kind: 'armor', r: 'l', slot: 'body', tier: 4, def: 8, icon: 'chestplate', tint: T_GOLD },
    legsL:    { name: 'Bőrnadrág', kind: 'armor', r: 'c', slot: 'legs', tier: 1, def: 2, icon: 'greaves', tint: T_LEATHER },
    legsI:    { name: 'Vas lábvért', kind: 'armor', r: 'r', slot: 'legs', tier: 2, def: 4, icon: 'greaves' },
    legsE:    { name: 'Holdacél lábvért', kind: 'armor', r: 'e', slot: 'legs', tier: 3, def: 5, icon: 'greaves', tint: T_MOON },
    legsG:    { name: 'Arany lábvért', kind: 'armor', r: 'l', slot: 'legs', tier: 4, def: 6, icon: 'greaves', tint: T_GOLD },
    feetL:    { name: 'Bőrcsizma', kind: 'armor', r: 'c', slot: 'feet', tier: 1, def: 1, icon: 'boot' },
    feetI:    { name: 'Vascsizma', kind: 'armor', r: 'r', slot: 'feet', tier: 2, def: 2, icon: 'boot', tint: { b: 'g', B: 'G' } },
    feetE:    { name: 'Holdacél csizma', kind: 'armor', r: 'e', slot: 'feet', tier: 3, def: 3, icon: 'boot', tint: { b: 'p', B: 'P' } },
    feetG:    { name: 'Aranycsizma', kind: 'armor', r: 'l', slot: 'feet', tier: 4, def: 4, icon: 'boot', tint: { b: 'y', B: 'Y' } },
    headB: { name: 'Szarvas sisak', kind: 'armor', r: 'r', slot: 'head', tier: 5, def: 2, icon: 'helmHorn', w: 0.55,
                desc: 'Északi harcosok vasalt, szarvas sisakja. +2 védelem (fej).' },
    bodyB: { name: 'Szőrmemellény', kind: 'armor', r: 'r', slot: 'body', tier: 5, def: 5, icon: 'vestFur', w: 0.55,
                desc: 'Vastag medvebőr, prém gallérral. +5 védelem (test).' },
    legsB: { name: 'Szőrmenadrág', kind: 'armor', r: 'r', slot: 'legs', tier: 5, def: 3, icon: 'legsFur', w: 0.55,
                desc: 'Meleg, durva szőrmenadrág. +3 védelem (láb).' },
    feetB: { name: 'Szőrmecsizma', kind: 'armor', r: 'r', slot: 'feet', tier: 5, def: 2, icon: 'bootFur', w: 0.55,
                desc: 'Prémmel szegett bőrcsizma. +2 védelem (lábfej).' },
    headS: { name: 'Árnyékkámzsa', kind: 'armor', r: 'e', slot: 'head', tier: 6, def: 3, icon: 'hoodS', w: 0.55,
                desc: 'Sötét kámzsa: alatta csak két derengő szem látszik. +3 védelem (fej).' },
    bodyS: { name: 'Árnyékköpeny', kind: 'armor', r: 'e', slot: 'body', tier: 6, def: 6, icon: 'cloakS', w: 0.55,
                desc: 'Éjszínű köpeny lila bélessel. +6 védelem (test).' },
    legsS: { name: 'Árnyéknadrág', kind: 'armor', r: 'e', slot: 'legs', tier: 6, def: 5, icon: 'legsS', w: 0.55,
                desc: 'Hangtalan, sötét szövet. +5 védelem (láb).' },
    feetS: { name: 'Árnyékcsizma', kind: 'armor', r: 'e', slot: 'feet', tier: 6, def: 3, icon: 'bootS', w: 0.55,
                desc: 'Puha talpú csizma, nem koppan. +3 védelem (lábfej).' },
    headD: { name: 'Sárkánysisak', kind: 'armor', r: 'l', slot: 'head', tier: 7, def: 4, icon: 'helmDragon', w: 0.7,
                desc: 'Legendás sisak: szarvas, vörös pikkelyes, fogas. +4 védelem (fej).' },
    bodyD: { name: 'Sárkánypikkelyvért', kind: 'armor', r: 'l', slot: 'body', tier: 7, def: 8, icon: 'bodyDragon', w: 0.7,
                desc: 'Egy valódi sárkány pikkelyeiből. +8 védelem (test).' },
    legsD: { name: 'Sárkány lábvért', kind: 'armor', r: 'l', slot: 'legs', tier: 7, def: 6, icon: 'legsDragon', w: 0.7,
                desc: 'Izzó pikkelyes lábvért. +6 védelem (láb).' },
    feetD: { name: 'Sárkánycsizma', kind: 'armor', r: 'l', slot: 'feet', tier: 7, def: 4, icon: 'bootDragon', w: 0.7,
                desc: 'Tüskés orrú, vörös csizma. +4 védelem (lábfej).' },
    headF: { name: 'Jégkorona', kind: 'armor', r: 'e', slot: 'head', tier: 8, def: 3, icon: 'crownIce', w: 0.55,
                desc: 'Fagyott kristályokból nőtt korona. +3 védelem (fej).' },
    bodyF: { name: 'Fagyvért', kind: 'armor', r: 'e', slot: 'body', tier: 8, def: 6, icon: 'plateIce', w: 0.55,
                desc: 'Soha el nem olvadó jégpáncél. +6 védelem (test).' },
    legsF: { name: 'Fagy lábvért', kind: 'armor', r: 'e', slot: 'legs', tier: 8, def: 5, icon: 'legsIce', w: 0.55,
                desc: 'Zúzmarás, kék lábvért. +5 védelem (láb).' },
    feetF: { name: 'Fagycsizma', kind: 'armor', r: 'e', slot: 'feet', tier: 8, def: 3, icon: 'bootIce', w: 0.55,
                desc: 'Jégtüskés csizma. +3 védelem (lábfej).' },
    headN: { name: 'Levélkoszorú', kind: 'armor', r: 'r', slot: 'head', tier: 9, def: 2, icon: 'wreath', w: 0.55,
                desc: 'Friss lombból font koszorú, bogyókkal. +2 védelem (fej).' },
    bodyN: { name: 'Levélmellény', kind: 'armor', r: 'r', slot: 'body', tier: 9, def: 5, icon: 'tunicLeaf', w: 0.55,
                desc: 'Összefont levelek és indák. +5 védelem (test).' },
    legsN: { name: 'Indanadrág', kind: 'armor', r: 'r', slot: 'legs', tier: 9, def: 3, icon: 'legsLeaf', w: 0.55,
                desc: 'Rugalmas zöld indákból. +3 védelem (láb).' },
    feetN: { name: 'Mohacsizma', kind: 'armor', r: 'r', slot: 'feet', tier: 9, def: 2, icon: 'bootLeaf', w: 0.55,
                desc: 'Puha, mohával borított csizma. +2 védelem (lábfej).' },
    shieldW:  { name: 'Fapajzs', kind: 'shield', r: 'c', slot: 'off', tier: 1, dur: 18, arc: 1.2, icon: 'shield', tint: { u: 'b', c: 'n', y: 'G' },
                desc: 'Tartsd fel (jobb egérgomb / Q): elölről semmi sem sebez, de lassabban mész, és nem támadhatsz. Minden kivédett ütéstől kopik.' },
    shieldI:  { name: 'Vaspajzs', kind: 'shield', r: 'r', slot: 'off', tier: 2, dur: 40, arc: 1.25, icon: 'shield', tint: { u: 'g', c: 'w', y: 'G' },
                desc: 'Erős pajzs: sokkal több ütést kibír, mint a fapajzs.' },
    shieldE:  { name: 'Tüskés pajzs', kind: 'shield', r: 'e', slot: 'off', tier: 3, dur: 50, arc: 1.3, thorns: 1.5, icon: 'shield', tint: { u: 'P', c: 'p', y: 's' },
                desc: 'Aki elölről belecsap, megszúrja magát a tüskéin (visszakap egy kis sebzést).' },
    shieldG:  { name: 'Napkorong', kind: 'shield', r: 'l', slot: 'off', tier: 4, dur: 90, arc: 1.65, thorns: 1, icon: 'shield', tint: { u: 'Y', c: 'w', y: 'o' },
                desc: 'Legendás aranypajzs: szélesebben véd, alig kopik, és visszaszúr.' }
  };
  for (const [k, it] of Object.entries(ITEMS)) {
    it.key = k;
    if (it.kind === 'armor' && !it.desc) it.desc = '+' + it.def + ' védelem (' + SLOT_NAMES[it.slot].toLowerCase() + ').';
  }
  const rarityOf = k => RARITY[(ITEMS[k] && ITEMS[k].r) || 'c'];

  // Ládák: előbb a ritkaság dől el (a láda fajtája szerint), aztán azon belül a tárgy.
  const TABLES = {
    plain: { c: 58, r: 30, e: 10, l: 2 },
    rich:  { c: 15, r: 45, e: 30, l: 10 },
    gold:  { e: 45, l: 55 }
  };
  const BY_RARITY = { c: [], r: [], e: [], l: [] };
  for (const it of Object.values(ITEMS)) if (it.r) BY_RARITY[it.r].push(it);

  /** Egy tárgy a ládából: { k, n } (a nyílból egy köteg, a pajzs teljes tartóssággal). table: TABLES.plain / rich / gold. */
  function roll(table, rnd) {
    const r = rnd || Math.random;
    const pickW = (list, w) => { let sum = 0; for (const x of list) sum += w(x); let v = r() * sum; for (const x of list) { v -= w(x); if (v <= 0) return x; } return list[list.length - 1]; };
    const rar = pickW(Object.keys(table), k => table[k]);
    return make(pickW(BY_RARITY[rar], it => it.w || 1).key, r);
  }
  function make(k, rnd) {
    const it = ITEMS[k], r = rnd || Math.random;
    if (k === 'arrow') return { k, n: 5 + Math.floor(r() * 6) };
    if (it.kind === 'shield') return { k, n: 1, d: it.dur };
    return { k, n: 1 };
  }

  /** Védelempontok a felvett páncélból, és hogy ez hány százalékkal csökkenti a sebzést. */
  const defOf = eq => SLOTS.reduce((s, sl) => s + (eq && eq[sl] && ITEMS[eq[sl].k] ? ITEMS[eq[sl].k].def : 0), 0);
  const reduction = def => Math.min(DEF_MAX, def * DEF_PER_POINT);
  /** A páncél négy számjegyben (fej, test, láb, lábfej szintje: 0 semmi, 1–9 a szett) — ebből rajzol a böngésző. */
  const armCode = eq => SLOTS.map(sl => (eq && eq[sl] && ITEMS[eq[sl].k] ? ITEMS[eq[sl].k].tier : 0)).join('');

  /** Jobb-e az új holmi, mint ami rajtad van (páncél, pajzs). */
  function better(newItem, cur) {
    if (!cur) return true;
    const a = ITEMS[newItem.k], b = ITEMS[cur.k];
    if (a.kind === 'shield') return a.tier > b.tier || (a.tier === b.tier && (newItem.d || 0) > (cur.d || 0) + 2);
    return (a.def || 0) > (b.def || 0);
  }
  /** Fegyver erőssége (a botok és az automatikus kézbevétel ehhez mérik). */
  const power = it => (!it ? 0 : it.kind === 'melee' ? it.dmg * 1000 / it.cd * (1 + 0.15 * (it.hits - 1)) + (it.poison || 0) + (it.stun ? 1 : 0) : it.kind === 'bow' ? it.dmgMax * 0.8 : it.kind === 'xbow' ? it.dmg * 0.7 : 0);

  return { HP_MAX, HOT_N, SLOTS, SLOT_NAMES, RARITY, ITEMS, TABLES, rarityOf, roll, make, defOf, reduction, armCode, better, power };
});
