/* Túlélőverseny: a tárgyak (fegyverek, páncélok, pajzsok, ételek) — a szerver és a böngésző közösen használja.
   Minden tárgy egy rövid kulccsal utazik (pl. 'swordI'); a táskában { k, n } (n: darab), a pajzsnál { k, d } (d: tartósság).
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
  const TIER_NAMES = ['', 'bőr', 'vas', 'arany'];
  const DEF_PER_POINT = 0.04;      // egy védelempont ennyivel csökkenti a sebzést
  const DEF_MAX = 0.72;            // a teljes aranypáncél sem véd meg mindentől

  // kind: melee (közelharc), bow, ammo, food, armor, shield.
  // reach: képpont, arc: fél nyílásszög radiánban, cd: ms a két csapás között, kb: hátralökés képpontban,
  // hits: hány embert találhat el egy csapás (a kard egy egész ívet söpör végig), back: hátba szúrás szorzója.
  const ITEMS = {
    fist:    { name: 'Ököl', kind: 'melee', icon: 'fist', dmg: 1, reach: 15, arc: 0.75, cd: 420, kb: 7, hits: 1 },
    knife:   { name: 'Kés', kind: 'melee', icon: 'knife', tier: 1, dmg: 2.5, reach: 17, arc: 0.6, cd: 300, kb: 4, hits: 1, back: 2,
               desc: 'Gyors, rövid szúrás. Hátba szúrva kétszer akkorát sebez.' },
    swordW:  { name: 'Fakard', kind: 'melee', icon: 'sword', tier: 1, dmg: 3, reach: 22, arc: 1.05, cd: 600, kb: 13, hits: 3, back: 1.25,
               desc: 'Széles suhintás: az előtted állókat mind eltalálja, és hátralöki őket.' },
    swordI:  { name: 'Vaskard', kind: 'melee', icon: 'sword', tier: 2, dmg: 4.5, reach: 23, arc: 1.05, cd: 620, kb: 15, hits: 3, back: 1.25,
               desc: 'Erős, széles suhintás nagy hátralökéssel.' },
    swordG:  { name: 'Aranykard', kind: 'melee', icon: 'sword', tier: 3, dmg: 6, reach: 24, arc: 1.1, cd: 640, kb: 18, hits: 3, back: 1.25,
               desc: 'A legerősebb kard: messzire repíti, akit eltalál.' },
    bow:     { name: 'Íj', kind: 'bow', icon: 'bow', tier: 2, dmgMin: 1.5, dmgMax: 7, draw: 900, cd: 250, kb: 6,
               desc: 'Tartsd nyomva a felajzáshoz, engedd el a lövéshez. Minél jobban felhúzod, annál messzebbre és nagyobbat lő. Nyílvessző kell hozzá.' },
    arrow:   { name: 'Nyílvessző', kind: 'ammo', icon: 'arrow', stack: 32, desc: 'Az íjhoz. A földre esett nyilakat fel lehet szedni.' },
    bread:   { name: 'Kenyér', kind: 'food', icon: 'bread', heal: 4, use: 1100, stack: 4, desc: 'Megeszed: +2 szív. Evés közben lassabb vagy.' },
    potion:  { name: 'Gyógyfőzet', kind: 'food', icon: 'potion', heal: 9, use: 650, stack: 2, desc: 'Megiszod: +4,5 szív, gyorsan.' },
    headL:   { name: 'Bőrsapka', kind: 'armor', slot: 'head', tier: 1, def: 1, icon: 'helmet' },
    headI:   { name: 'Vassisak', kind: 'armor', slot: 'head', tier: 2, def: 2, icon: 'helmet' },
    headG:   { name: 'Aranysisak', kind: 'armor', slot: 'head', tier: 3, def: 3, icon: 'helmet' },
    bodyL:   { name: 'Bőrmellény', kind: 'armor', slot: 'body', tier: 1, def: 3, icon: 'chestplate' },
    bodyI:   { name: 'Vasmellvért', kind: 'armor', slot: 'body', tier: 2, def: 5, icon: 'chestplate' },
    bodyG:   { name: 'Aranymellvért', kind: 'armor', slot: 'body', tier: 3, def: 7, icon: 'chestplate' },
    legsL:   { name: 'Bőrnadrág', kind: 'armor', slot: 'legs', tier: 1, def: 2, icon: 'greaves' },
    legsI:   { name: 'Vas lábvért', kind: 'armor', slot: 'legs', tier: 2, def: 4, icon: 'greaves' },
    legsG:   { name: 'Arany lábvért', kind: 'armor', slot: 'legs', tier: 3, def: 5, icon: 'greaves' },
    feetL:   { name: 'Bőrcsizma', kind: 'armor', slot: 'feet', tier: 1, def: 1, icon: 'boot' },
    feetI:   { name: 'Vascsizma', kind: 'armor', slot: 'feet', tier: 2, def: 2, icon: 'boot' },
    feetG:   { name: 'Aranycsizma', kind: 'armor', slot: 'feet', tier: 3, def: 3, icon: 'boot' },
    shieldW: { name: 'Fapajzs', kind: 'shield', slot: 'off', tier: 1, dur: 18, icon: 'shield',
               desc: 'Tartsd fel (jobb egérgomb / Q): elölről semmi sem sebez, de lassabban mész, és nem támadhatsz. Minden kivédett ütéstől kopik.' },
    shieldI: { name: 'Vaspajzs', kind: 'shield', slot: 'off', tier: 2, dur: 40, icon: 'shield',
               desc: 'Erős pajzs: sokkal több ütést kibír, mint a fapajzs.' }
  };
  for (const [k, it] of Object.entries(ITEMS)) {
    it.key = k;
    if (it.kind === 'armor' && !it.desc) it.desc = '+' + it.def + ' védelem (' + SLOT_NAMES[it.slot].toLowerCase() + ').';
  }

  // Mi lehet egy ládában (súly szerint). A középső (és az arany) ládákban jobb holmik vannak.
  const LOOT = [
    ['swordW', 10], ['swordI', 5], ['swordG', 1.2], ['knife', 8], ['bow', 5], ['arrow', 11], ['bread', 11], ['potion', 4],
    ['headL', 5], ['bodyL', 5], ['legsL', 5], ['feetL', 5], ['headI', 2.6], ['bodyI', 2.2], ['legsI', 2.4], ['feetI', 2.6],
    ['headG', 0.6], ['bodyG', 0.45], ['legsG', 0.5], ['feetG', 0.6], ['shieldW', 5], ['shieldI', 1.6]
  ];
  const LOOT_RICH = [
    ['swordI', 8], ['swordG', 3], ['bow', 6], ['arrow', 10], ['potion', 7], ['bread', 5],
    ['headI', 4], ['bodyI', 4], ['legsI', 4], ['feetI', 4], ['headG', 1.6], ['bodyG', 1.3], ['legsG', 1.4], ['feetG', 1.6], ['shieldI', 4]
  ];
  const LOOT_GOLD = [['swordG', 5], ['headG', 4], ['bodyG', 4], ['legsG', 4], ['feetG', 4], ['shieldI', 3], ['potion', 5], ['bow', 2], ['arrow', 3]];

  /** Egy tárgy a táblából: { k, n } (a nyílból egy köteg, a pajzs teljes tartóssággal). */
  function roll(table, rnd) {
    const r = rnd || Math.random;
    let sum = 0;
    for (const [, w] of table) sum += w;
    let x = r() * sum;
    for (const [k, w] of table) {
      x -= w;
      if (x <= 0) return make(k, r);
    }
    return make(table[0][0], r);
  }
  function make(k, rnd) {
    const it = ITEMS[k], r = rnd || Math.random;
    if (k === 'arrow') return { k, n: 5 + Math.floor(r() * 6) };
    if (it.kind === 'shield') return { k, n: 1, d: it.dur };
    return { k, n: 1 };
  }

  /** Védelempontok a felvett páncélból, és hogy ez hány százalékkal csökkenti a sebzést. */
  const defOf = eq => SLOTS.reduce((s, sl) => s + (eq && eq[sl] ? ITEMS[eq[sl].k].def : 0), 0);
  const reduction = def => Math.min(DEF_MAX, def * DEF_PER_POINT);
  /** A páncél négy betűben (fej, test, láb, lábfej szintje: 0 = semmi, 1 bőr, 2 vas, 3 arany) — ebből rajzol a böngésző. */
  const armCode = eq => SLOTS.map(sl => (eq && eq[sl] ? ITEMS[eq[sl].k].tier : 0)).join('');

  /** Jobb-e az új holmi, mint ami rajtad van (páncél, pajzs). */
  function better(newItem, cur) {
    if (!cur) return true;
    const a = ITEMS[newItem.k], b = ITEMS[cur.k];
    if (a.kind === 'shield') return a.tier > b.tier || (a.tier === b.tier && (newItem.d || 0) > (cur.d || 0) + 2);
    return (a.def || 0) > (b.def || 0);
  }

  return { HP_MAX, HOT_N, SLOTS, SLOT_NAMES, TIER_NAMES, ITEMS, LOOT, LOOT_RICH, LOOT_GOLD, roll, make, defOf, reduction, armCode, better };
});
