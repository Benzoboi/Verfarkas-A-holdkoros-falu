'use strict';
/**
 * Holdkóros Vidék – teszt: képletek és tárgygenerátor. (A valós idejű világ tesztjei az irányváltással
 * kikerültek, docs/rpg/10; az automatikus harc tesztjei az U1-gyel jönnek.) Futtatás: node tests/rpg-sim.js
 */
const { EventEmitter } = require('events');
const assert = require('assert');

// Saját óra: a szimuláció 50 ms-os lépésekben halad, valós várakozás nélkül.
let clock = 1_800_000_000_000;
Date.now = () => clock;

const F = require('../public/rpg/formulas.js');
const ITEMS = require('../rpg/items.js');

let passed = 0;
function ok(cond, msg) { if (!cond) { console.error('  HIBA: ' + msg); process.exitCode = 1; throw new Error(msg); } passed++; console.log('  ok  ' + msg); }
const near = (a, b, eps) => Math.abs(a - b) <= (eps || 0.5);

class FakeWS extends EventEmitter {
  constructor() { super(); this.msgs = []; this.open = true; }
  send(t) { this.msgs.push(JSON.parse(t)); }
  close() { this.open = false; }
  last(t) { return this.msgs.filter(m => m.t === t).pop(); }
}

(async () => {
  console.log('\nKépletek (tervdokumentumok táblái)');
  ok(F.xpNeed(1) === 190 && F.xpNeed(10) === 7650 && F.xpNeed(60) === 492870, 'XP-igény: 1. 190, 10. 7650, 60. 492 870 (06 3.11)');
  ok(Math.round(F.mobHp(30)) === 1110 && near(F.mobDps(30), 200.5, 0.01) && F.mobArmor(30) === 110, 'szörny-alapgörbe a 30. szinten: 1110 ÉE, 200,5 DPS, 110 páncél (09 2.)');
  const varor = F.mobStats({ arch: 'pancelos', rank: 'normal', weak: ['vihar'] }, 32, 1);
  ok(varor.hp === 1735 && varor.armor === 406 && varor.res.vihar === -52, 'páncélos várőr 32. szint: 1735 ÉE, 406 páncél, Vihar −52 (09 12.)');
  ok(near(F.armorRed(406 * 0.85, 30), 0.4396, 0.0005), 'páncélcsökkentés: 345,1 / 785,1 = 43,96% (06 4.6 példa)');
  ok(F.mobXp(32, 32, 1) === 465, 'szörny-XP 32. szinten: 465');
  ok(Math.round(F.V(60)) === 3393 && F.itemValue({ ilvl: 50, rarity: 6, hands: 2, sockets: 2, upg: 0 }) === 23344, 'tárgyérték: V(60) = 3393, Ördögszekér = 23 344 ezüst (07 5.9)');
  const boss = F.mobStats({ arch: 'kozel', rank: 'boss' }, 12, 5);
  ok(boss.hp === 45760, 'Odvaskirály 5 fővel: 45 760 ÉE (09 7.)');

  console.log('\nTárgygenerátor (07 2.)');
  const ctx = { secret: 's', source: 'mob:teszt', event: 42, charId: 7, index: 0, mobLevel: 30, table: 'elit', cls: 'vasgyam' };
  const a = ITEMS.generate(ctx), b = ITEMS.generate(ctx);
  ok(JSON.stringify(a) === JSON.stringify(b), 'ugyanabból a magból ugyanaz a tárgy születik');
  ok(JSON.stringify(ITEMS.generate(Object.assign({}, ctx, { event: 43 }))) !== JSON.stringify(a), 'más eseményből más tárgy');
  let stepDown = true, ranges = true, grammar = true, maxRar = 0;
  for (let i = 0; i < 3000; i++) {
    const it = ITEMS.generate({ secret: 's', source: 'mob:x', event: i, charId: 1, index: 0, mobLevel: 6, table: i % 3 ? 'normal' : 'boss', cls: 'vasgyam' });
    maxRar = Math.max(maxRar, it.rarity);
    if (ITEMS.CONTENT.rarity[it.rarity].minT > it.ilvl) stepDown = false;
    if (it.stats.dmg) { const base = ITEMS.CONTENT.bases[it.base]; const avg = F.D(it.ilvl) * ITEMS.CONTENT.rarity[it.rarity].B * base.H * base.speed; if (it.stats.dmg[1] > Math.round(avg * 1.04 * (1 + base.s)) + 1 || it.stats.dmg[0] < Math.round(avg * 0.96 * (1 - base.s)) - 1) ranges = false; }
    if (it.rarity >= 4 && it.mods.some(m => m.side === 'u') && it.mods.some(m => m.side === 'e') && !/^(A|Az) /.test(it.name.hu)) grammar = false;
    if (it.mods.filter(m => ITEMS.CONTENT.mods[m.id].group === 'stat').length > 2) grammar = false;
  }
  ok(stepDown, 'a ritkaság lefelé lép, ha a fok minimális tárgyszintje nagyobb T-nél');
  ok(maxRar === 4, 'a Ködös Határ szintjén (T ≤ 7) legfeljebb Remek esik');
  ok(ranges, 'a fegyversebzés a képlet ±4%-os sávjában van (07 1.5)');
  ok(grammar, 'a Remek név névelővel kezdődik ("A Borz éles kardja"), alapstat legfeljebb 2');
  const named = ITEMS.generate({ secret: 's', source: 'x', event: 5, charId: 1, T: 30, rarity: 4, cls: 'vasgyam', table: 'normal' });
  console.log('    minta: ' + named.name.hu + ' | ' + named.name.en);

  console.log('\nAutomatikus harc (10 3.)');
  const C = require('../rpg/combat.js'), CH = require('../rpg/character.js');
  const { seedOf } = require('../rpg/rng.js');
  // Átlagos (Kiváló/Remek) felszerelésű hős szintenként, mint a 09-es referenciamodell
  function modelHero(cls, L) {
    const char = { class: cls, level: L, stats: CH.newStats(cls) };
    for (let i = 1; i < L; i++) CH.onLevelUp(char);
    char.stats.alloc[CH.CLASSES[cls].main] = 2 * (L - 1); char.stats.alloc.kit = 2 * (L - 1);
    const gear = {}; let ev = 0;
    for (const sl of ['fo_kez', 'mellek', 'fej', 'mell', 'kesztyu', 'ov', 'nadrag', 'csizma', 'kopeny', 'nyakek', 'gyuru', 'gyuru']) {
      for (let k = 0; k < 300; k++) {
        const it = ITEMS.generate({ secret: 'b', source: 'bal', event: ev++, charId: L, T: L, rarity: L < 6 ? 3 : 4, cls, table: 'normal', slots: [sl] });
        const b = ITEMS.CONTENT.bases[it.base];
        if (!ITEMS.usable(Object.assign({ id: it.base }, b), cls) || (b.family && b.family !== ITEMS.CONTENT.ownFamily[cls])) continue;
        if (sl === 'mellek' && gear.fo_kez && gear.fo_kez.hands === 2) break;
        it.dura = 100; gear[CH.equipSlotFor(it, gear)] = it; break;
      }
    }
    return C.fromHero('h', char, CH.derive(char, gear, 0));
  }
  const h1 = modelHero('vasgyam', 10), m1 = C.fromMob('m', { key: 'k', arch: 'kozel', rank: 'normal' }, 10, C.QUEST_MOB);
  ok(JSON.stringify(C.duel(h1, m1, 5n)) === JSON.stringify(C.duel(h1, m1, 5n)), 'ugyanabból a magból ugyanaz a harc');
  const arch = [{ key: 'k', arch: 'kozel' }, { key: 'p', arch: 'pancelos', traits: ['pajzsos'] }, { key: 'v', arch: 'varazslo', element: 'hold' }, { key: 'o', arch: 'orias' }, { key: 'r', arch: 'orvtamado' }];
  let bandOk = true, worst = '';
  for (const cls of Object.keys(CH.CLASSES)) {
    let w0 = 0, w2 = 0, n = 0, rounds = 0;
    for (const L of [3, 10, 20, 40, 60]) {
      const h = modelHero(cls, L);
      for (let i = 0; i < 40; i++) {
        const def = Object.assign({ rank: 'normal' }, arch[i % 5]);
        const a0 = C.duel(h, C.fromMob('m', def, L, C.QUEST_MOB), seedOf('e', cls, L, i));
        const a2 = C.duel(h, C.fromMob('m', def, Math.min(60, L + 2), C.QUEST_MOB), seedOf('f', cls, L, i));
        n++; rounds += a0.rounds; if (a0.win) w0++; if (a2.win) w2++;
      }
    }
    const p0 = w0 / n, p2 = w2 / n;
    worst += ' ' + cls + ' ' + Math.round(p0 * 100) + '/' + Math.round(p2 * 100) + '%';
    if (p0 < 0.78 || p0 > 0.99 || p2 < 0.5 || p2 > 0.88 || rounds / n < 3 || rounds / n > 14) bandOk = false;
  }
  ok(bandOk, 'egyensúly: azonos szinten 78–99%, +2 szint ellen 50–88% győzelem, 3–14 kör minden osztálynál (' + worst.trim() + ')');

  console.log('\nTábor-RPG szerver (kocsma, hős)');
  const accounts = require('../accounts.js');
  const ACC = accounts.create({ file: ':memory:' });
  const RPG = require('../rpg/index.js').create({ db: ACC.db, now: () => clock });
  const user = (await ACC.register('Kalandor', 'titok123')).user;
  const call = (a, b) => RPG.handle(a, b || {}, user);
  ok(call('state').body.hero === null, 'kezdetben nincs hős');
  ok(call('create', { cls: 'nincs' }).code === 400, 'ismeretlen osztály nem választható');
  let r = call('create', { cls: 'vasgyam' });
  ok(r.code === 200 && r.body.hero.name === 'Kalandor' && r.body.hero.level === 1, 'hős létrehozva a fiók nevével, 1. szinten');
  ok(call('create', { cls: 'taltos' }).body.error === 'has_hero', 'fiókonként egy hős');
  const hero0 = r.body.hero;
  ok(hero0.gear.fo_kez && hero0.gear.fo_kez.base === 'w_kard' && hero0.gear.mellek && hero0.gear.mell, 'kezdő felszerelés: kard, pajzs, mellvért');
  ok(hero0.quests.offers.length === 3 && hero0.quests.offers.every(o => o.zone === 'kodos_hatar' && o.xp > 0 && o.silver > 0), 'a kocsmában 3 küldetés a Ködös Határon');
  ok(call('quest/finish').body.error === 'no_quest', 'futó küldetés nélkül nincs lezárás');
  r = call('quest/start', { i: 0 });
  ok(r.code === 200 && r.body.hero.quests.active, 'küldetés elindítva');
  ok(call('quest/start', { i: 1 }).body.error === 'quest_busy', 'egyszerre egy küldetés fut');
  ok(call('quest/finish').body.error === 'quest_running', 'az idő lejárta előtt nem zárható le');
  clock += 120000;
  let wins = 0, fights = 0, items = 0, lastFight = null;
  for (let i = 0; i < 25; i++) {
    if (i) { call('quest/start', { i: 0 }); clock += 400000; }
    const f = call('quest/finish');
    ok_(f.code === 200 && f.body.fight && f.body.fight.log.length > 0);
    fights++; if (f.body.reward.win) wins++; if (f.body.reward.item) items++;
    lastFight = f.body;
  }
  function ok_(c) { if (!c) throw new Error('küldetés-lezárás hibás'); }
  const h = call('state').body.hero;
  ok(wins >= 15, 'a kezdő hős a küldetések többségét megnyeri (' + wins + '/' + fights + ')');
  ok(h.level > 1 && h.silver > 0, 'XP-ből szintet lép, ezüstöt kap (' + h.level + '. szint, ' + h.silver + ' ezüst)');
  ok(items > 0 && h.bag.length > 0, 'a győztes küldetés néha tárgyat ad (' + items + ' db)');
  ok(lastFight.fight.log.every(e => Array.isArray(e.hp) && e.hp.length === 2), 'a harc naplója visszajátszható (minden lépésnél mindkét fél ÉE-je)');
  ok(h.stats.free === 4 * (h.level - 1), 'szintenként 4 szabad pont');
  r = call('stat', { s: 'ero' });
  ok(r.body.hero.stats.alloc.ero === 1, 'szabad pont elosztható');
  const usable = h.bag.find(x => x.ilvl <= h.level + 3 && ['gyuru', 'nyakek', 'kopeny'].includes(x.slot));
  if (usable) { r = call('equip', { id: usable.id }); ok(r.code === 200 && Object.values(r.body.hero.gear).some(g => g.id === usable.id), 'tárgy felszerelése'); }
  r = call('unequip', { slot: 'mell' });
  ok(r.code === 200 && !r.body.hero.gear.mell, 'tárgy levétele a táskába');
  const ledger = ACC.db.prepare('SELECT SUM(delta) s FROM rpg_ledger').get().s;
  ok(ledger === call('state').body.hero.silver, 'az ezüst-napló összege egyezik az egyenleggel');

  console.log('\n  ' + passed + ' ellenőrzés rendben.\n');
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
