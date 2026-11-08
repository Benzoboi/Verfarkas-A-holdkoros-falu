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

  console.log('\n  ' + passed + ' ellenőrzés rendben.\n');
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
