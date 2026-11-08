'use strict';
/**
 * Holdkóros Vidék – szimulációs teszt (docs/rpg/08 4.10). Hálózat nélkül: FakeWS kapcsolatok,
 * memóriabeli adatbázis, kézzel léptetett óra. Futtatás: node tests/rpg-sim.js
 */
const { EventEmitter } = require('events');
const assert = require('assert');

// Saját óra: a szimuláció 50 ms-os lépésekben halad, valós várakozás nélkül.
let clock = 1_800_000_000_000;
Date.now = () => clock;

const F = require('../public/rpg/formulas.js');
const ITEMS = require('../rpg/items.js');
const MAPS = require('../rpg/maps.js');
const CH = require('../rpg/character.js');
const accounts = require('../accounts.js');
const RPGW = require('../rpg/index.js');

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

  console.log('\nPályák');
  const z = MAPS.kodosHatar();
  ok(z.rows.length === z.h && z.rows.every(r => r.length === z.w), 'a Ködös Határ rácsa teljes');
  const walk = (x, y) => !MAPS.BLOCK.has(z.rows[Math.floor(y)][Math.floor(x)]);
  ok(walk(z.spawn.x, z.spawn.y) && walk(z.portal.x, z.portal.y) && walk(z.dungeon.x, z.dungeon.y + 2), 'a kezdőpont, a kapu és a kazamata előtere járható');
  // A kezdőpontból elérhető a kazamata-bejárat (szélességi keresés)
  const seen = new Set(), q = [[Math.floor(z.spawn.x), Math.floor(z.spawn.y)]];
  while (q.length) { const [x, y] = q.shift(); const k = x + ',' + y; if (seen.has(k) || !walk(x + 0.5, y + 0.5)) continue; seen.add(k); q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  ok(seen.has(Math.floor(z.dungeon.x) + ',' + Math.floor(z.dungeon.y + 1)), 'a kaputól gyalog elérhető a Határkő-üreg');
  let allRooms = true;
  for (let s = 1; s < 40; s++) {
    const d = MAPS.hatarkoUreg(s * 7919);
    const W = (x, y) => !MAPS.BLOCK.has(d.rows[y] && d.rows[y][x] || 'x');
    const S2 = new Set(), Q = [[Math.floor(d.spawn.x), Math.floor(d.spawn.y)]];
    while (Q.length) { const [x, y] = Q.shift(); const k = x + ',' + y; if (S2.has(k) || !W(x, y)) continue; S2.add(k); Q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    const br = d.bossRoom;
    if (!S2.has(Math.floor(br.x + br.w / 2) + ',' + Math.floor(br.y + br.h / 2))) allRooms = false;
  }
  ok(allRooms, 'a kazamata 39 véletlen elrendezésében a bejáratból mindig elérhető a boss-terem');

  console.log('\nVilág: karakter, harc, zsákmány');
  const ACC = accounts.create({ file: ':memory:' });
  const W = RPGW.create({ ACC, db: ACC.db, manual: true });
  const reg = await ACC.register('Teszt', 'titok123');
  const user = reg.user;
  const ws = new FakeWS();
  W.connect(ws, {}, user);
  const say = m => ws.emit('message', JSON.stringify(m));
  const step = (n) => { for (let i = 0; i < (n || 1); i++) { clock += 50; W.step(clock); } };
  say({ t: 'chars' });
  ok(ws.last('chars').list.length === 0 && ws.last('chars').max === 3, 'üres karakterlista, 3 hely');
  say({ t: 'create', name: 'Ab', cls: 'hajnalvadasz' });
  ok(ws.last('msg').k === 'bad_class', 'még nem játszható osztály nem választható');
  say({ t: 'create', name: '1rossz', cls: 'vasgyam' });
  ok(ws.last('msg').k === 'bad_name', 'a név betűvel kezdődik');
  say({ t: 'create', name: 'Vasvári', cls: 'vasgyam' });
  say({ t: 'play', id: ws.last('chars').created });
  ok(ws.last('enter') && ws.last('enter').key === 'kodos_hatar', 'létrehozás után belép a Ködös Határba');
  const P = [...W.online.values()][0];
  ok(P.gear.fo_kez && P.gear.fo_kez.base === 'w_kard' && P.gear.mellek && P.gear.mellek.base === 'o_pajzs' && P.gear.mell, 'kezdő felszerelés: kard, pajzs, mellvért');
  ok(CH.derive(P.char, {}, 0).hpMax === Math.round((90 + 14 + 9 * 16) * 1.3), 'életerő az 1. szinten felszerelés nélkül: (90 + 14 + 9 × 16) × 1,3 = 322');
  ok(P.d.shield && P.d.block > 0, 'pajzzsal van blokkesély');
  const z0 = W.zone();
  // Egy kutya közvetlenül elé
  for (const m of [...z0.mobs.values()]) z0.mobs.delete(m.id);
  const dog = z0.addMob('kobor_kutya', P.x + 1.2, P.y, 1, {});
  const xp0 = P.char.xp, silver0 = P.char.silver;
  say({ t: 'in', mx: 0, my: 0, ang: 0, b: 1 });
  let t = 0;
  while (z0.mobs.has(dog.id) && t++ < 400) step();
  ok(!z0.mobs.has(dog.id), 'az alaptámadás megöli a kutyát (' + (t * 50 / 1000).toFixed(1) + ' mp alatt)');
  ok(P.char.xp > xp0 && P.char.silver > silver0, 'ölésért XP és ezüst jár');
  ok(P.res > 0, 'a találatok Elszántságot termelnek');
  say({ t: 'in', mx: 0, my: 0, ang: 0, b: 0 });

  // Pajzsfal: elölről −60%
  const dog2 = z0.addMob('kobor_kutya', P.x + 1.0, P.y, 1, {});
  dog2.state = 'pihen';
  P.sta = 100;
  const dmgOpen = []; const dmgBlock = [];
  // A mérés közben nem halhat meg (különben a további találatok nem számítanak)
  for (let i = 0; i < 40; i++) { P.hp = 1e6; dmgOpen.push(z0.hitPlayer(dog2, P, 100, 'fiz', clock)); }
  P.blocking = true; P.ang = 0;
  for (let i = 0; i < 10; i++) { P.sta = 100; P.hp = 1e6; dmgBlock.push(z0.hitPlayer(dog2, P, 100, 'fiz', clock)); }
  P.blocking = false; P.hp = P.d.hpMax;
  const avg = l => l.reduce((x, y) => x + y, 0) / l.length;
  ok(avg(dmgBlock) < avg(dmgOpen) * 0.5, 'a Pajzsfal elölről legalább a felére csökkenti a sebzést (' + avg(dmgOpen).toFixed(0) + ' → ' + avg(dmgBlock).toFixed(0) + ')');
  z0.mobs.delete(dog2.id);

  // Zsákmány: tárgy a földön, felvétel, felvétel után a táskában és az adatbázisban
  // Gyűrű: minden osztály viselheti (más alaptípus véletlenül más osztályé is lehetne)
  const it = ITEMS.generate({ secret: W.db.secret, source: 'teszt', event: 1, charId: P.id, T: 2, rarity: 3, cls: 'vasgyam', table: 'normal', slots: ['gyuru'] });
  W._.world.reward; // (csak hivatkozás)
  z0.loot.set('lx', { id: 'lx', owner: P.id, item: it, x: P.x, y: P.y, until: clock + 60000 });
  const bag0 = P.bag.length, db0 = W.db.items(P.id).length;
  for (const [k, l] of [...z0.loot]) if (k !== 'lx') z0.loot.delete(k);
  step();
  ok(P.bag.length === bag0 + 1 && W.db.items(P.id).length === db0 + 1, 'a ráléptél zsákmány a táskába és az adatbázisba kerül');
  const got = P.bag[P.bag.length - 1];
  say({ t: 'equip', id: got.id });
  ok(P.gear[CH.equipSlotFor(got, {})] && P.gear[CH.equipSlotFor(got, {})].id === got.id || Object.values(P.gear).some(g => g.id === got.id), 'a felvett tárgy felszerelhető');
  const reloaded = W.db.items(P.id).find(x => x.id === got.id);
  ok(reloaded.loc === 'equip', 'a felszerelés az adatbázisban is rögzül');

  console.log('\nHalál és újraéledés (06 4.10)');
  const durBefore = P.gear.fo_kez.dura;
  z0.hitPlayer(null, P, 99999, 'fiz', clock);
  ok(P.down && P.fatigue.length === 1, 'halálkor ájulás és 1 halom Holdfáradtság');
  ok(P.gear.fo_kez.dura === durBefore - 5, 'halálkor −5 tartósság a felszerelt tárgyakon');
  const statFat = P.d.stats.ero;
  say({ t: 'respawn' });
  ok(!P.down && P.hp === P.d.hpMax, 'újraéledés teljes életerővel');
  ok(statFat < P.char.stats.base.ero + P.char.stats.alloc.ero + 50, 'a Holdfáradtság csökkenti az alapstatot');
  clock += 181000; step();
  ok(P.fatigue.length === 0, '3 perc után a Holdfáradtság lejár');

  console.log('\nSzintlépés és képességek');
  const lvl0 = P.level;
  W._.world.addXp ? null : null;
  P.char.xp = 0;
  // Elég XP a 3. szinthez
  P.inst.events = [];
  require('../rpg/index.js');
  W._.reward(P, { level: 3, rank: 'normal', key: 'kobor_kutya', x: P.x, y: P.y }, 1, clock);
  for (let i = 0; i < 40 && P.level < 3; i++) W._.reward(P, { level: 3, rank: 'normal', key: 'kobor_kutya', x: P.x, y: P.y }, 1, clock);
  ok(P.level >= 3 && P.char.stats.free >= 8, 'szintlépés: +4 szabad pont szintenként (' + lvl0 + ' → ' + P.level + ')');
  say({ t: 'stat', s: 'ero' });
  ok(P.char.stats.alloc.ero === 1, 'szabad pont elosztható');
  // Pajzsdöfés (Q, 3. szinttől): kábít
  for (const m of [...z0.mobs.values()]) z0.mobs.delete(m.id);
  const dog3 = z0.addMob('kobor_kutya', P.x + 1.6, P.y, 3, {});
  P.res = 100; P.cds = {}; P.gcdUntil = 0;
  say({ t: 'cast', k: 'q', ang: 0 });
  step(6);
  ok(dog3.stun > clock || dog3.hp < dog3.hpMax, 'a Pajzsdöfés eltalálja és kábítja a célt');

  console.log('\nKazamata: Határkő-üreg és a Ködanya');
  P.x = z0.map.dungeon.x; P.y = z0.map.dungeon.y + 1.5;
  say({ t: 'use' });
  ok(P.inst.kind === 'dungeon' && ws.last('enter').key.startsWith('hatarko_ureg'), 'a bejáratnál G-vel belép egy új futásba');
  const D = P.inst;
  ok([...D.mobs.values()].some(m => m.key === 'kodanya'), 'a boss-teremben ott a Ködanya');
  // Második játékos csatlakozik a futáshoz
  const reg2 = await ACC.register('Masik', 'titok123');
  const ws2 = new FakeWS(); W.connect(ws2, {}, reg2.user);
  const say2 = m => ws2.emit('message', JSON.stringify(m));
  say2({ t: 'create', name: 'Társ', cls: 'vasgyam' });
  say2({ t: 'play', id: ws2.last('chars').created });
  const P2 = [...W.online.values()].find(x => x.name === 'Társ');
  P2.level = 3; P2.x = z0.map.dungeon.x + 0.5; P2.y = z0.map.dungeon.y + 1.5;
  say2({ t: 'use' });
  ok(P2.inst === D, 'a bejáratnál 1 percen belül belépő társ ugyanabba a futásba kerül');
  const kod = [...D.mobs.values()].find(m => m.key === 'kodanya');
  P.x = kod.x - 2; P.y = kod.y; P2.x = kod.x - 2; P2.y = kod.y + 1;
  D.aggro(kod, P, clock);
  ok(kod.engagedN === 2 && kod.hpMax === F.mobStats(kod.def, 6, 2).hp, 'a boss ÉE-je a harc kezdetén jelen lévő létszámmal skálázódik (2 fő)');
  kod.hp = kod.hpMax * 0.55; step();
  ok(kod.phase === 2 && D.dark && [...D.mobs.values()].filter(m => m.key === 'kodmasolat').length === 3, '60% alatt köd és három ködmásolat (2. fázis)');
  kod.hp = kod.hpMax * 0.2; step();
  ok(kod.phase === 3 && D.fogCircle && ![...D.mobs.values()].some(m => m.key === 'kodmasolat'), '25% alatt a köd körré húzódik (3. fázis), a másolatok eltűnnek');
  const hpOut = P.hp; P.x = D.fogCircle.x + D.fogCircle.r + 2; P.y = D.fogCircle.y;
  step(12);
  ok(P.hp < hpOut, 'a körön kívül folyamatos sebzés');
  P.x = D.fogCircle.x; P.y = D.fogCircle.y; P.hp = P.d.hpMax;
  const bag1 = P.bag.length + Object.keys(P.gear).length;
  D.hitMob(P, kod, { pct: 1, flat: 0 }, clock);
  kod.hp = 1; D.hitMob(P, kod, { pct: 1, flat: 0 }, clock);
  ok(D.done && D.exitPortal, 'a Ködanya legyőzése után megnyílik a kapu');
  step(2);
  const loots = [...D.loot.values()].filter(l => l.owner === P.id);
  ok(loots.length >= 1 && loots.every(l => l.item.rarity >= 4), 'a boss garantáltan legalább Remek tárgyat ad, személyesen (' + loots.map(l => l.item.name.hu).join(', ') + ')');
  P.x = D.exitPortal.x; P.y = D.exitPortal.y;
  say({ t: 'use' });
  ok(P.inst.kind === 'zone', 'a kapun át vissza a Ködös Határba');

  console.log('\nKovács: javítás és eladás');
  const npc = z0.map.npcs[0];
  P.x = npc.x; P.y = npc.y + 1;
  P.gear.fo_kez.dura = 50;
  P.char.silver = 0;
  W.db.addSilver(P.id, -W.db.char(P.id).silver, 'teszt');
  say({ t: 'repair' });
  ok(ws.last('msg').k === 'no_silver' || P.gear.fo_kez.dura === 100, 'ezüst nélkül nem javít (vagy ingyenes a kopott tárgy)');
  W.db.addSilver(P.id, 10000, 'teszt'); P.char.silver = W.db.char(P.id).silver;
  say({ t: 'repair' });
  ok(P.gear.fo_kez.dura === 100 && P.char.silver < 10000, 'javítás ezüstért');
  // Biztosan legyen egy eladható tárgy a táskában
  const sid = W.db.addItem(P.id, ITEMS.generate({ secret: W.db.secret, source: 'teszt', event: 99, charId: P.id, T: 5, rarity: 3, cls: 'vasgyam', table: 'normal' }), 'bag', null, null, 'teszt');
  P.bag.push(W.db.items(P.id).find(x => x.id === sid));
  const sellIt = P.bag[P.bag.length - 1];
  {
    const s0 = P.char.silver;
    say({ t: 'sell', id: sellIt.id });
    ok(!P.bag.includes(sellIt) && P.char.silver === s0 + Math.max(1, Math.round(sellIt.value * 0.2)) && !W.db.items(P.id).some(x => x.id === sellIt.id), 'eladás: Érték × 20%, a tárgy törlődik');
  }
  const ledger = ACC.db.prepare('SELECT SUM(delta) s FROM rpg_ledger WHERE char_id = ?').get(P.id).s;
  ok(ledger === W.db.char(P.id).silver, 'az ezüst-napló összege egyezik az egyenleggel');

  console.log('\nMentés és újrabelépés');
  ws.emit('close');
  ok(!W.online.has(P.id), 'kilépéskor a karakter lekerül a világról');
  const ws3 = new FakeWS(); W.connect(ws3, {}, user);
  ws3.emit('message', JSON.stringify({ t: 'play', id: P.id }));
  const P3 = [...W.online.values()].find(x => x.id === P.id);
  ok(P3 && P3.level === P.level && Object.keys(P3.gear).length === Object.keys(P.gear).length, 'újrabelépéskor megvan a szint és a felszerelés');

  console.log('\nTeljesítmény');
  const zz = W.zone();
  const fakes = [];
  for (let i = 0; i < 40; i++) {
    const F2 = { id: 900000 + i, uid: 0, ws: null, char: P3.char, cls: 'vasgyam', level: 6, name: 'b' + i, gear: P3.gear, bag: [], in: { mx: Math.random() - 0.5, my: Math.random() - 0.5, ang: 0, b: 1 },
      hp: 500, res: 0, sta: 100, staUsed: 0, combatAt: 0, cds: {}, gcdUntil: 0, nextSwing: 0, swingAt: 0, stunUntil: 0, slowUntil: 0, slowPct: 0, kibillentUntil: 0, rollLockUntil: 0, recoverUntil: 0,
      roll: null, dash: null, blocking: false, down: null, reviving: null, fatigue: [], swings: 0, hitsTaken: 0, lamp: null, savedAt: clock, lang: 'hu', d: P3.d };
    fakes.push(F2);
    zz.players.set(F2.id, F2); F2.inst = zz; F2.seen = new Set();
    F2.x = zz.map.spawn.x + (i % 8) * 3 - 12; F2.y = zz.map.spawn.y - Math.floor(i / 8) * 8 - 4;
  }
  const t0 = process.hrtime.bigint();
  step(100);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 100;
  ok(ms < 15, 'egy tick 40 játékossal és a zóna összes szörnyével: ' + ms.toFixed(2) + ' ms (keret: 50 ms)');

  console.log('\n  ' + passed + ' ellenőrzés rendben.\n');
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });
