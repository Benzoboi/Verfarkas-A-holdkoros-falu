'use strict';
/**
 * Holdkóros Vidék – a világ: kapcsolatok, karakterek, példányok, jutalmak, mentés, protokoll.
 * A /rpg WebSocketen fut, a fiókot a sütiből azonosítja (ugyanaz, mint a Fogadóé).
 *
 * Kliens → szerver:  chars | create {name, cls} | del {id} | play {id} | in {mx,my,ang,b} | cast {k, ang}
 *                    equip {id} | unequip {slot} | stat {s} | use (E) | respawn | sell {id} | repair | lang {v}
 * Szerver → kliens:  hello | chars | enter | s (pillanatkép) | me (karakter, táska) | msg {k, a}
 */
const F = require('../public/rpg/formulas.js');
const MAPS = require('./maps.js');
const CH = require('./character.js');
const ITEMS = require('./items.js');
const SIM = require('./sim.js');
const DB = require('./db.js');

const NAME_RE = /^[A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű][A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű0-9 _-]{1,17}$/;
const SAVE_MS = 30000;
const DUNGEON_JOIN_MS = 60000;
const DEV = process.env.RPG_DEV === '1';

function create(opts) {
  const ACC = opts.ACC;
  const db = DB.create(opts.db);
  const instances = new Map();     // kulcs → Instance
  const online = new Map();        // charId → P
  const byUser = new Map();        // userId → P (egy fiókból egyszerre egy karakter játszik)
  let eventSeq = Date.now();

  /* ------------------------------------------------------------ példányok */

  const ZONE_MAP = MAPS.kodosHatar();
  function zone() {
    let z = instances.get('kodos_hatar');
    if (!z) { z = new SIM.Instance({ world, map: ZONE_MAP, key: 'kodos_hatar' }); instances.set(z.key, z); }
    return z;
  }
  let dungeonSeq = 1;
  function newDungeon(leader) {
    const seed = Math.floor(Math.random() * 1e9);
    const key = 'hatarko_ureg#' + (dungeonSeq++);
    const inst = new SIM.Instance({ world, map: MAPS.hatarkoUreg(seed), key });
    inst.openUntil = Date.now() + DUNGEON_JOIN_MS;
    inst.leaderPos = { x: leader.x, y: leader.y };
    instances.set(key, inst);
    return inst;
  }

  // A tesztek kézzel léptetik a világot (opts.manual), éles szerveren 20 Hz-es időzítő fut.
  function step(now) {
    for (const inst of instances.values()) {
      try { inst.tick(now); } catch (e) { console.error('[rpg] tick ' + inst.key + ': ' + (e && e.stack || e)); }
      // Üres kazamata 2 perc után megszűnik
      if (inst.kind === 'dungeon' && !inst.players.size && now - (inst.emptySince || (inst.emptySince = now)) > 120000) instances.delete(inst.key);
      else if (inst.players.size) inst.emptySince = 0;
    }
    for (const P of online.values()) if (now - P.savedAt > SAVE_MS) save(P);
  }
  const timer = opts.manual ? null : setInterval(() => step(Date.now()), SIM.TICK_MS);
  if (timer && timer.unref) timer.unref();

  /* ------------------------------------------------------------ karakter */

  function send(P, msg) { if (P.ws && P.ws.open) P.ws.send(JSON.stringify(msg)); }
  function sendWs(ws, msg) { if (ws.open) ws.send(JSON.stringify(msg)); }

  function charList(uid) {
    return db.chars(uid).map(c => ({ id: c.id, name: c.name, cls: c.class, level: c.level, zone: c.zone }));
  }

  function loadPlayer(char, ws, user) {
    const items = db.items(char.id);
    const P = {
      id: char.id, uid: user.id, ws, char, cls: char.class, level: char.level, name: char.name,
      gear: {}, bag: [], x: 0, y: 0, ang: 0, in: { mx: 0, my: 0, ang: 0, b: 0 },
      hp: 1, res: 0, sta: 100, staUsed: 0, combatAt: 0, cds: {}, gcdUntil: 0, nextSwing: 0, swingAt: 0,
      stunUntil: 0, slowUntil: 0, slowPct: 0, kibillentUntil: 0, rollLockUntil: 0, recoverUntil: 0,
      roll: null, dash: null, blocking: false, down: null, reviving: null, fatigue: [], swings: 0, hitsTaken: 0,
      lamp: (char.flags && char.flags.lamp) || null, savedAt: Date.now(), lang: user.lang || 'hu'
    };
    for (const it of items) {
      if (it.loc === 'equip' && CH.EQUIP_SLOTS.includes(it.eslot)) P.gear[it.eslot] = it;
      else P.bag.push(it);
    }
    recalc(P);
    P.hp = P.d.hpMax;
    return P;
  }

  function recalc(P) {
    const keep = P.d ? P.hp / P.d.hpMax : 1;
    P.char.level = P.level;
    P.d = CH.derive(P.char, P.gear, P.fatigue.length);
    if (P.d) P.hp = Math.min(P.d.hpMax, Math.max(1, Math.round(keep * P.d.hpMax)));
    sendMe(P);
  }

  function save(P) {
    P.savedAt = Date.now();
    const c = P.char;
    c.level = P.level;
    c.zone = P.inst && P.inst.kind === 'zone' ? P.inst.key : 'kodos_hatar';
    if (P.inst && P.inst.kind === 'zone') { c.x = P.x; c.y = P.y; }
    c.flags = Object.assign({}, c.flags, { lamp: P.lamp });
    try { db.saveChar(c); } catch (e) { console.error('[rpg] mentés: ' + e.message); }
  }

  /** A saját karakter teljes állapota (felszerelés, táska, statok) – változáskor. */
  function sendMe(P) {
    const d = P.d;
    send(P, {
      t: 'me', id: P.id, name: P.name, cls: P.cls, level: P.level, xp: P.char.xp, xpNeed: F.xpNeed(P.level), silver: P.char.silver,
      stats: P.char.stats, unlock: CH.UNLOCK, fatigue: P.fatigue.length,
      d: { hpMax: d.hpMax, armor: d.armor, dmg: d.weapon.dmg, speed: d.weapon.speed, mainMul: +d.mainMul.toFixed(3), haste: +d.haste.toFixed(3),
        cdr: +d.cdr.toFixed(3), crit: +F.critChance(d.luck, P.level, d.critBonus).toFixed(3), critMul: d.critMul, block: d.block, shield: d.shield,
        res: d.res, resPct: d.resPct, move: d.move, stats: roundStats(d.stats), lifesteal: d.lifesteal },
      gear: Object.fromEntries(Object.entries(P.gear).map(([k, v]) => [k, itemView(v)])),
      bag: P.bag.map(itemView), bagSize: DB.BAG_SIZE
    });
  }
  const roundStats = s => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(v)]));
  function itemView(it) {
    return { id: it.id, base: it.base, slot: it.slot, rarity: it.rarity, ilvl: it.ilvl, hands: it.hands, name: it.name, stats: it.stats,
      mods: it.mods.map(m => ({ id: m.id, val: m.val })), sockets: it.sockets, upg: it.upg, dura: it.dura, value: it.value, bind: it.bind };
  }

  /* ------------------------------------------------------------ belépés */

  function sendEnter(P, inst) {
    const m = inst.map;
    send(P, { t: 'enter', key: inst.key, kind: inst.kind, theme: m.theme, w: m.w, h: m.h, rows: m.rows, fog: m.fog, lamps: m.lamps,
      portal: m.portal || null, dungeon: m.dungeon || null, exit: m.exit || null, npcs: m.npcs || [], bossRoom: m.bossRoom || null,
      me: P.id, x: P.x, y: P.y, lamp: P.lamp, dev: DEV });
    sendMe(P);
  }

  function enterInstance(P, inst, at) {
    if (P.inst) { P.inst.removePlayer(P); }
    P.roll = null; P.dash = null; P.blocking = false;
    inst.addPlayer(P, at);
  }

  /* ------------------------------------------------------- jutalmak, zsákmány */

  function reward(P, m, n, now) {
    // XP (06 3.11), csoportban 1/n × (1 + 0,15 × (n − 1)) (06 4.9)
    const share = (1 / n) * (1 + 0.15 * (n - 1));
    const xp = Math.round(F.mobXp(m.level, P.level, F.RANK[m.rank].xp) * share);
    addXp(P, xp, now);
    // Ezüst (07 6.2): S(L) × rang × [0,8; 1,2]
    const silver = Math.max(1, Math.round(F.silverOf(m.level) * F.RANK[m.rank].silver * (0.8 + Math.random() * 0.4)));
    if (db.addSilver(P.id, silver, 'mob:' + m.key)) P.char.silver += silver;
    P.inst.events.push({ t: 'gain', id: P.id, xp, s: silver, x: +m.x.toFixed(2), y: +m.y.toFixed(2) });
    // Tárgy: személyes zsákmány (07 1.7)
    const C = ITEMS.CONTENT;
    const table = m.rank === 'boss' ? 'boss' : m.rank === 'elit' ? 'elit' : 'normal';
    const chance = C.dropChance[m.rank] != null ? C.dropChance[m.rank] : C.dropChance.normal;
    if (Math.random() < chance) {
      const it = ITEMS.generate({ secret: db.secret, source: 'mob:' + P.inst.key.split('#')[0] + ':' + m.key, event: ++eventSeq, charId: P.id, index: 0,
        mobLevel: m.level, table, cls: P.cls, T: m.rank === 'boss' ? m.level : undefined });
      dropLoot(P, it, m.x + (Math.random() - 0.5), m.y + (Math.random() - 0.5));
    }
    sendMe(P);
  }

  function dropLoot(P, it, x, y) {
    const id = 'l' + (++eventSeq);
    P.inst.loot.set(id, { id, owner: P.id, item: it, x, y, until: Date.now() + SIM.LOOT_MS });
  }

  function pickup(P, lid) {
    const l = P.inst.loot.get(lid);
    if (!l || l.owner !== P.id) return;
    if (P.bag.length >= DB.BAG_SIZE) {
      if (!l.warned) { l.warned = true; send(P, { t: 'msg', k: 'bag_full' }); }
      return;
    }
    P.inst.loot.delete(lid);
    const id = db.addItem(P.id, l.item, 'bag', null, null, 'drop:' + P.inst.key.split('#')[0]);
    const saved = db.items(P.id).find(x => x.id === id);
    if (saved) P.bag.push(saved);
    send(P, { t: 'msg', k: 'picked', a: [l.item.name[P.lang] || l.item.name.hu], r: l.item.rarity });
    sendMe(P);
  }

  function addXp(P, xp, now) {
    const c = P.char;
    if (P.level >= 60) return;    // Holdszintek: később (M13)
    c.xp += xp;
    let up = false;
    while (P.level < 60 && c.xp >= F.xpNeed(P.level)) {
      c.xp -= F.xpNeed(P.level);
      P.level++;
      CH.onLevelUp(c);
      up = true;
    }
    if (up) {
      recalc(P);
      P.hp = P.d.hpMax;
      P.inst.events.push({ t: 'lvl', id: P.id, l: P.level });
      save(P);
    }
  }

  /** Tartósság csökkentése (07 3.4) – felszerelt tárgyakon. */
  function wear(P, slots, amount) {
    let changed = false;
    for (const s of slots) {
      const it = P.gear[s];
      if (!it || it.dura <= 0) continue;
      it.dura = Math.max(0, it.dura - amount);
      db.setDura(P.id, it.id, it.dura);
      it.version++;
      changed = true;
    }
    if (changed) recalc(P);
  }

  /* -------------------------------------------------------- halál, újraéledés */

  function down(P, now) {
    P.hp = 0;
    P.down = { at: now, until: now + SIM.DOWN_MS };
    P.blocking = false; P.roll = null; P.dash = null;
    P.inst.events.push({ t: 'down', id: P.id });
    for (const m of P.inst.mobs.values()) { m.threat.delete(P.id); if (m.target === P.id) m.target = null; }
    // Holdfáradtság (06 4.10): 3 percig −10% minden alapstat, legfeljebb 3 halom
    P.fatigue.push(now + SIM.FATIGUE_MS);
    if (P.fatigue.length > 3) P.fatigue.shift();
    P.fatigue.sort((a, b) => a - b);
    wear(P, CH.EQUIP_SLOTS, 5);
    // Ha az egész kazamata-csapat elesett, a boss visszatöltődik (06 4.10)
    if (P.inst.kind === 'dungeon' && [...P.inst.players.values()].every(x => x.down)) {
      for (const m of P.inst.mobs.values()) if (m.state === 'harc') P.inst.resetMob(m);
    }
  }

  function revive(P, frac) {
    if (!P.down) return;
    P.down = null;
    P.hp = Math.max(1, Math.round(P.d.hpMax * frac));
    P.inst.events.push({ t: 'up', id: P.id });
  }

  /** Újraéledés: kazamatában a bejáratnál, a zónában az utolsó Lidércmécsesnél (vagy a kapunál). */
  function respawn(P) {
    if (!P.down) return;
    const inst = P.inst;
    let at = inst.map.spawn;
    if (inst.kind === 'zone' && P.lamp) { const l = inst.map.lamps.find(x => x.id === P.lamp); if (l) at = { x: l.x, y: l.y + 1 }; }
    P.down = null;
    P.x = at.x; P.y = at.y;
    P.hp = P.d.hpMax; P.res = 0; P.sta = 100;
    inst.events.push({ t: 'up', id: P.id, x: P.x, y: P.y });
    send(P, { t: 'tp', x: P.x, y: P.y });
  }

  /* ------------------------------------------------------------- érintés */

  function touch(P, inst) {
    // Lidércmécses: az első érintéskor aktiválódik (06 4.10)
    for (const l of inst.map.lamps) {
      if (P.lamp !== l.id && Math.abs(P.x - l.x) < 1.2 && Math.abs(P.y - l.y) < 1.2) {
        P.lamp = l.id;
        send(P, { t: 'msg', k: 'lamp' });
        inst.events.push({ t: 'fx', k: 'lamp', x: l.x, y: l.y });
      }
    }
  }

  /** E gomb: kapu, kazamata, kovács, ájult társ felélesztése. */
  function use(P) {
    const inst = P.inst, m = inst.map, now = Date.now();
    if (P.down) return;
    const near = (o, r) => o && Math.abs(P.x - o.x) < r && Math.abs(P.y - o.y) < r;
    for (const T of inst.players.values()) {
      if (T !== P && T.down && near(T, 1.5)) { P.reviving = { id: T.id, t0: now }; inst.events.push({ t: 'rev', id: P.id, to: T.id }); return; }
    }
    if (near(m.portal, 1.6)) { save(P); send(P, { t: 'leave', to: '/falu/' }); return; }
    if (near(m.dungeon, 2.2)) {
      if (P.level < m.dungeon.minLevel && !DEV) { send(P, { t: 'msg', k: 'dungeon_level', a: [m.dungeon.minLevel] }); return; }
      // Csatlakozás egy épp induló futáshoz (a bejáratnál álló társak egy csapat), max. 5 fő
      let run = null;
      for (const i of instances.values()) {
        if (i.kind === 'dungeon' && i.openUntil > now && i.players.size < 5 && !i.bossStarted && Math.hypot(i.leaderPos.x - P.x, i.leaderPos.y - P.y) < 8) { run = i; break; }
      }
      if (!run) run = newDungeon(P);
      save(P);
      P.returnTo = { x: m.dungeon.x, y: m.dungeon.y + 2 };
      enterInstance(P, run);
      send(P, { t: 'msg', k: run.players.size > 1 ? 'dungeon_join' : 'dungeon_new' });
      return;
    }
    if (near(m.exit, 1.6) || (inst.done && near(inst.exitPortal, 1.6))) { leaveDungeon(P); return; }
    for (const n of m.npcs || []) if (near(n, 1.8)) { send(P, { t: 'npc', id: n.id }); return; }
  }

  function leaveDungeon(P) {
    const z = zone();
    enterInstance(P, z, P.returnTo || z.map.dungeon);
  }

  /* ---------------------------------------------------------- boss-események */

  function bossEngage(inst, m, now) {
    inst.bossStarted = true;
    m.engagedN = Math.max(1, [...inst.players.values()].filter(p => !p.down).length);
    // A létszám a harc kezdetén számít (09 4.)
    const st = F.mobStats(m.def, m.level, m.engagedN);
    m.hpMax = st.hp; m.hp = st.hp; m.st = st;
    inst.events.push({ t: 'boss', id: m.id, k: m.key, n: m.engagedN });
  }
  function bossReset(inst, m) {
    m.phase = 1; m.engagedN = 0; inst.dark = false; inst.fogCircle = null;
    for (const x of [...inst.mobs.values()]) if (x.key === 'kodmasolat') { inst.mobs.delete(x.id); inst.events.push({ t: 'die', id: x.id }); }
    inst.events.push({ t: 'phase', k: m.key, p: 0 });
  }
  function bossDown(inst, m, now) {
    inst.done = true; inst.dark = false; inst.fogCircle = null;
    const r = inst.map.bossRoom;
    inst.exitPortal = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    inst.events.push({ t: 'won', k: m.key, x: inst.exitPortal.x, y: inst.exitPortal.y });
    for (const P of inst.players.values()) { if (P.down) revive(P, 1); save(P); }
  }

  /* ----------------------------------------------------------- pillanatkép */

  function broadcast(inst, now) {
    const evs = inst.events;
    for (const P of inst.players.values()) {
      if (!P.ws || !P.ws.open) continue;
      const ents = [];
      const r2 = SIM.VIEW * SIM.VIEW;
      for (const o of inst.players.values()) {
        if ((o.x - P.x) ** 2 + (o.y - P.y) ** 2 > r2) continue;
        const flags = (o.blocking ? 1 : 0) | (o.roll ? 2 : 0) | (o.down ? 4 : 0) | (now < o.stunUntil ? 8 : 0) | (o.dash ? 16 : 0);
        const e = ['p', o.id, +o.x.toFixed(2), +o.y.toFixed(2), +o.ang.toFixed(2), Math.round(100 * o.hp / o.d.hpMax), flags, o.swingAt];
        if (!P.seen.has(o.id)) { P.seen.add(o.id); e.push({ n: o.name, l: o.level, c: o.cls, g: gearLook(o) }); }
        ents.push(e);
      }
      for (const m of inst.mobs.values()) {
        if ((m.x - P.x) ** 2 + (m.y - P.y) ** 2 > r2) continue;
        const hid = m.hidden && now > m.revealUntil && Math.hypot(m.x - P.x, m.y - P.y) > 3 && m.state !== 'alszik';
        const flags = (m.cast ? 1 : 0) | (now < m.stun ? 2 : 0) | (hid ? 4 : 0) | (m.state === 'alszik' ? 8 : 0) | (m.elite ? 16 : 0) | (m.state === 'harc' ? 32 : 0);
        const e = ['m', m.id, +m.x.toFixed(2), +m.y.toFixed(2), +m.ang.toFixed(2), Math.round(100 * m.hp / m.hpMax), flags];
        if (!P.seen.has(m.id)) { P.seen.add(m.id); e.push({ k: m.key, l: m.level, r: m.rank, s: m.def.sprite, rad: m.def.radius, cp: (m.def.traits || []).includes('masolat') ? 1 : 0 }); }
        ents.push(e);
      }
      for (const p of inst.projs) if ((p.x - P.x) ** 2 + (p.y - P.y) ** 2 <= r2) ents.push(['x', p.id, +p.x.toFixed(2), +p.y.toFixed(2), p.chain ? 'lanc' : p.kind]);
      for (const l of inst.loot.values()) if (l.owner === P.id) ents.push(['l', l.id, +l.x.toFixed(2), +l.y.toFixed(2), l.item.rarity]);
      const myEvs = evs.filter(e => e.t !== 'gain' || e.id === P.id);
      send(P, {
        t: 's', n: now, e: ents, ev: myEvs.length ? myEvs : undefined,
        me: [Math.round(P.hp), P.d.hpMax, Math.round(P.res), Math.round(P.sta), cdView(P, now), P.down ? Math.max(0, P.down.until - now) : 0,
          now < P.stunUntil ? 1 : 0, P.reviving ? 1 : 0],
        w: { dark: inst.dark ? 1 : 0, fc: inst.fogCircle ? [inst.fogCircle.x, inst.fogCircle.y, inst.fogCircle.r] : 0, ex: inst.done && inst.exitPortal ? [inst.exitPortal.x, inst.exitPortal.y] : 0 }
      });
    }
  }
  function cdView(P, now) {
    const o = {};
    for (const k of ['q', 'e', 'r']) { const v = (P.cds[k] || 0) - now; if (v > 0) o[k] = Math.round(v); }
    return o;
  }
  function gearLook(P) {
    const g = k => (P.gear[k] ? [P.gear[k].base, P.gear[k].rarity, P.gear[k].ilvl] : 0);
    return { w: g('fo_kez'), o: g('mellek'), h: g('fej'), c: g('mell'), k: g('kopeny') };
  }

  /* ------------------------------------------------------- üzenetkezelés */

  function equip(P, id) {
    const i = P.bag.findIndex(x => x.id === id);
    if (i < 0) return;
    const it = P.bag[i];
    const why = CH.canEquip(P.char, it);
    if (why) { send(P, { t: 'msg', k: 'cant_equip_' + why, a: [it.ilvl - 3] }); return; }
    let slot = CH.equipSlotFor(it, P.gear);
    const freeing = [];
    if (P.gear[slot]) freeing.push(slot);
    // Kétkezes fegyver mellé nem lehet mellékkéz (07 1.1); mellékkéz kétkezes mellé nem jön.
    if (it.slot === 'fo_kez' && it.hands === 2 && P.gear.mellek) freeing.push('mellek');
    if (it.slot === 'mellek' && P.gear.fo_kez && P.gear.fo_kez.hands === 2) freeing.push('fo_kez');
    if (P.bag.length - 1 + freeing.length > DB.BAG_SIZE) { send(P, { t: 'msg', k: 'bag_full' }); return; }
    for (const s of freeing) {
      const old = P.gear[s];
      if (!db.moveItem(P.id, old.id, old.version, 'bag', null, null)) return sendMe(P);
      old.version++; old.loc = 'bag';
      delete P.gear[s];
      P.bag.push(old);
    }
    if (!db.moveItem(P.id, it.id, it.version, 'equip', slot, null)) return sendMe(P);
    it.version++; it.loc = 'equip'; it.eslot = slot;
    P.bag.splice(P.bag.indexOf(it), 1);
    P.gear[slot] = it;
    recalc(P);
  }

  function unequip(P, slot) {
    const it = P.gear[slot];
    if (!it) return;
    if (P.bag.length >= DB.BAG_SIZE) { send(P, { t: 'msg', k: 'bag_full' }); return; }
    if (!db.moveItem(P.id, it.id, it.version, 'bag', null, null)) return sendMe(P);
    it.version++; it.loc = 'bag';
    delete P.gear[slot];
    P.bag.push(it);
    recalc(P);
  }

  function nearNpc(P, id) { return (P.inst.map.npcs || []).some(n => n.id === id && Math.abs(n.x - P.x) < 2.5 && Math.abs(n.y - P.y) < 2.5); }

  /** Eladás a tábori kovácsnak: Érték × 20% (07 6.6). */
  function sell(P, id) {
    if (!nearNpc(P, 'kovacs')) return;
    const it = P.bag.find(x => x.id === id);
    if (!it) return;
    const price = Math.max(1, Math.round(it.value * ((it.flags & 1) ? 0.10 : 0.20)));
    if (!db.sellItem(P.id, it, price)) return sendMe(P);
    P.bag.splice(P.bag.indexOf(it), 1);
    P.char.silver += price;
    send(P, { t: 'msg', k: 'sold', a: [it.name[P.lang] || it.name.hu, price] });
    sendMe(P);
  }

  /** Javítás: hiányzó pont × V(T) × R_ár × 0,004 (07 3.4). */
  function repair(P) {
    if (!nearNpc(P, 'kovacs')) return;
    let cost = 0;
    const list = Object.values(P.gear).filter(it => it.dura < 100);
    for (const it of list) cost += (100 - it.dura) * F.V(it.ilvl) * F.PRICE[it.rarity] * 0.004;
    cost = Math.round(cost);
    if (!list.length) { send(P, { t: 'msg', k: 'repair_none' }); return; }
    if (cost > 0 && !db.addSilver(P.id, -cost, 'repair')) { send(P, { t: 'msg', k: 'no_silver' }); return; }
    P.char.silver -= cost;
    for (const it of list) { it.dura = 100; db.setDura(P.id, it.id, 100); it.version++; }
    send(P, { t: 'msg', k: 'repaired', a: [cost] });
    recalc(P);
  }

  function addStat(P, s) {
    const st = P.char.stats;
    if (!CH.STATS.includes(s) || st.free <= 0) return;
    st.free--; st.alloc[s]++;
    recalc(P);
    save(P);
  }

  function starterGear(charId, cls) {
    // Kezdő felszerelés: közönséges kard, kopott pajzs, közönséges mellvért (T1)
    const mk = (base, rarity, slot, i) => {
      const it = ITEMS.generate({ secret: db.secret, source: 'start:' + base, event: charId, charId, index: i, T: 1, rarity, cls, table: 'normal' });
      return it;
    };
    let n = 0;
    const want = [['w_kard', 2, 'fo_kez'], ['o_pajzs', 1, 'mellek'], ['a_v_mell', 2, 'mell']];
    for (const [base, rar, slot] of want) {
      // A generátor alaptípust is dob: addig próbálunk, amíg a kívánt alaptípus jön (determinisztikus sorszámmal).
      let it = null;
      for (let i = 0; i < 400 && !it; i++) { const x = mk(base, rar, slot, n++); if (x.base === base) it = x; }
      if (it) db.addItem(charId, it, 'equip', slot, null, 'start');
    }
  }

  function onMessage(ws, user, state, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg.t !== 'string') return;
    const P = state.P;
    if (!P) {
      if (msg.t === 'chars') return sendWs(ws, { t: 'chars', list: charList(user.id), max: DB.MAX_CHARS, classes: Object.fromEntries(Object.entries(CH.CLASSES).map(([k, v]) => [k, v.playable])) });
      if (msg.t === 'create') {
        const name = String(msg.name || '').trim(), cls = String(msg.cls || '');
        if (!NAME_RE.test(name)) return sendWs(ws, { t: 'msg', k: 'bad_name' });
        if (!CH.CLASSES[cls] || !CH.CLASSES[cls].playable) return sendWs(ws, { t: 'msg', k: 'bad_class' });
        if (db.chars(user.id).length >= DB.MAX_CHARS) return sendWs(ws, { t: 'msg', k: 'max_chars' });
        if (db.nameTaken(name)) return sendWs(ws, { t: 'msg', k: 'name_taken' });
        const id = db.createChar(user.id, name, cls, CH.newStats(cls));
        starterGear(id, cls);
        return sendWs(ws, { t: 'chars', list: charList(user.id), max: DB.MAX_CHARS, created: id, classes: Object.fromEntries(Object.entries(CH.CLASSES).map(([k, v]) => [k, v.playable])) });
      }
      if (msg.t === 'del') {
        db.deleteChar(Number(msg.id), user.id);
        return sendWs(ws, { t: 'chars', list: charList(user.id), max: DB.MAX_CHARS, classes: Object.fromEntries(Object.entries(CH.CLASSES).map(([k, v]) => [k, v.playable])) });
      }
      if (msg.t === 'play') {
        const char = db.char(Number(msg.id));
        if (!char || char.user_id !== user.id) return;
        // Ugyanaz a fiók másik kapcsolatát (pl. régi lap) lezárjuk.
        const old = byUser.get(user.id);
        if (old) disconnect(old, 'replaced');
        const NP = loadPlayer(char, ws, user);
        NP.lang = msg.lang === 'en' ? 'en' : 'hu';
        state.P = NP;
        online.set(NP.id, NP); byUser.set(user.id, NP);
        const z = zone();
        const at = char.x != null && char.zone === 'kodos_hatar' ? { x: char.x, y: char.y } : null;
        enterInstance(NP, z, at);
      }
      return;
    }
    const now = Date.now();
    switch (msg.t) {
      case 'in': {
        const mx = Number(msg.mx) || 0, my = Number(msg.my) || 0;
        P.in.mx = Math.max(-1, Math.min(1, mx)); P.in.my = Math.max(-1, Math.min(1, my));
        if (Number.isFinite(msg.ang)) P.in.ang = msg.ang;
        P.in.b = (Number(msg.b) || 0) & 3;
        break;
      }
      case 'cast': if (['q', 'e', 'r', 'roll'].includes(msg.k)) P.inst.cast(P, msg.k, Number.isFinite(msg.ang) ? msg.ang : P.ang, now); break;
      // A kliens rajzolófelülete elkészült: minden entitás adatát újraküldjük (ami előtte jött, elveszett).
      case 'ready': P.seen = new Set(); break;
      case 'use': use(P); break;
      case 'respawn': if (P.down) respawn(P); break;
      case 'equip': equip(P, Number(msg.id)); break;
      case 'unequip': if (CH.EQUIP_SLOTS.includes(msg.slot)) unequip(P, msg.slot); break;
      case 'sell': sell(P, Number(msg.id)); break;
      case 'repair': repair(P); break;
      case 'stat': addStat(P, String(msg.s)); break;
      case 'lang': P.lang = msg.v === 'en' ? 'en' : 'hu'; break;
      case 'chat': {
        const text = String(msg.m || '').slice(0, 160).trim();
        if (text) for (const o of P.inst.players.values()) send(o, { t: 'chat', n: P.name, m: text });
        break;
      }
      case 'dev':
        if (!DEV) break;
        if (msg.op === 'level') { const L = Math.max(1, Math.min(60, Number(msg.v) || 1)); while (P.level < L) { P.level++; CH.onLevelUp(P.char); } recalc(P); P.hp = P.d.hpMax; save(P); }
        if (msg.op === 'heal') { P.hp = P.d.hpMax; P.res = 100; }
        if (msg.op === 'tp' && Number.isFinite(msg.x) && Number.isFinite(msg.y)) { P.x = msg.x; P.y = msg.y; send(P, { t: 'tp', x: P.x, y: P.y }); }
        break;
    }
  }

  function disconnect(P, why) {
    save(P);
    if (P.inst) P.inst.removePlayer(P);
    online.delete(P.id);
    if (byUser.get(P.uid) === P) byUser.delete(P.uid);
    if (why && P.ws && P.ws.open) { send(P, { t: 'msg', k: why }); P.ws.close(4000); }
  }

  function connect(ws, req, user) {
    const state = { P: null };
    ws.on('message', raw => { try { onMessage(ws, user, state, raw); } catch (e) { console.error('[rpg] üzenet: ' + (e && e.stack || e)); } });
    ws.on('close', () => { if (state.P && byUser.get(user.id) === state.P) disconnect(state.P); });
    sendWs(ws, { t: 'hello', dev: DEV });
  }

  const world = { sendEnter, broadcast, reward, pickup, addXp, wear, down, revive, respawn, touch, recalc, bossEngage, bossReset, bossDown };

  return {
    connect, db, instances, online, zone, step,
    shutdown() { for (const P of online.values()) save(P); if (timer) clearInterval(timer); },
    // Teszteléshez: közvetlen hozzáférés
    _: { onMessage, loadPlayer, equip, unequip, use, reward, world, newDungeon, enterInstance }
  };
}

module.exports = { create };
