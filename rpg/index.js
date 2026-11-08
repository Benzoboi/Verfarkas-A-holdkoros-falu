'use strict';
/**
 * Holdkóros Vidék – tábor-RPG szerver (docs/rpg/10). Menüalapú: a kliens a táborban egy helyhez megy,
 * és REST-kéréssel cselekszik (/api/rpg/*). Fiókonként egy hős; a neve a fiók neve.
 * Minden harcot és dobást a szerver számol; a kliens csak megjelenít.
 */
const F = require('../public/rpg/formulas.js');
const CH = require('./character.js');
const ITEMS = require('./items.js');
const COMBAT = require('./combat.js');
const DB = require('./db.js');
const { seedOf, stream } = require('./rng.js');
const MONSTERS = require('./content/monsters.json');

const DEV = process.env.RPG_DEV === '1';
const QUEST_SLOTS = 3;

function create(opts) {
  const db = DB.create(opts.db);
  const now = opts.now || (() => Date.now());
  let eventSeq = now();

  /* ------------------------------------------------------------ hős */

  function heroOf(user) {
    const c = db.chars(user.id)[0];
    if (!c) return null;
    const items = db.items(c.id);
    const H = { char: c, gear: {}, bag: [] };
    for (const it of items) {
      if (it.loc === 'equip' && CH.EQUIP_SLOTS.includes(it.eslot)) H.gear[it.eslot] = it;
      else H.bag.push(it);
    }
    H.d = CH.derive(c, H.gear, 0);
    return H;
  }

  function itemView(it) {
    return { id: it.id, base: it.base, slot: it.slot, rarity: it.rarity, ilvl: it.ilvl, hands: it.hands, name: it.name, stats: it.stats,
      mods: it.mods.map(m => ({ id: m.id, val: m.val })), sockets: it.sockets, upg: it.upg, dura: it.dura, value: it.value, bind: it.bind };
  }

  function view(H) {
    if (!H) return null;
    const c = H.char, d = H.d;
    return {
      name: c.name, cls: c.class, level: c.level, xp: c.xp, xpNeed: F.xpNeed(c.level), silver: c.silver, stats: c.stats,
      d: { hpMax: d.hpMax, armor: d.armor, dmg: d.weapon.dmg, speed: d.weapon.speed, crit: +F.critChance(d.luck, c.level, d.critBonus).toFixed(3),
        critMul: d.critMul, haste: +d.haste.toFixed(3), block: d.block, shield: d.shield, stats: Object.fromEntries(Object.entries(d.stats).map(([k, v]) => [k, Math.round(v)])) },
      gear: Object.fromEntries(Object.entries(H.gear).map(([k, v]) => [k, itemView(v)])),
      bag: H.bag.map(itemView), bagSize: DB.BAG_SIZE,
      quests: questView(c)
    };
  }

  /** Kezdő felszerelés osztályonként: a fegyver és a saját családú mellvért, a Vasgyámnak pajzs is. */
  const STARTER = {
    vasgyam: [['w_kard', 2], ['o_pajzs', 1], ['a_v_mell', 2]],
    hajnalvadasz: [['w_ij', 2], ['a_b_mell', 2]],
    garaboncias: [['w_bot', 2], ['a_s_mell', 2]],
    taltos: [['w_dob', 2], ['o_totem', 1], ['a_s_mell', 2]],
    arnyjaro: [['w_tor', 2], ['a_b_mell', 2]],
    holdkoros: [['w_karmok', 2], ['a_b_mell', 2]]
  };
  function starterGear(charId, cls) {
    let n = 0;
    for (const [base, rarity] of STARTER[cls]) {
      const slot = ITEMS.CONTENT.bases[base].slot;
      let it = null;
      for (let i = 0; i < 600 && !it; i++) {
        const x = ITEMS.generate({ secret: db.secret, source: 'start:' + base, event: charId, charId, index: n++, T: 1, rarity, cls, table: 'normal', slots: [slot] });
        if (x.base === base) it = x;
      }
      if (it) db.addItem(charId, it, 'equip', slot, null, 'start');
    }
  }

  /* ------------------------------------------------------------ küldetések */

  const zoneFor = L => MONSTERS.zones.find(z => L >= z.from && L <= z.to) || MONSTERS.zones[MONSTERS.zones.length - 1];
  /** Időtartamok percben: rövid, közepes, hosszú; 10 szintenként +1 perc. Fejlesztői módban másodpercek. */
  const DURATIONS = L => [1, 3, 5].map(m => m + Math.floor(L / 10));

  function makeOffers(c) {
    const q = c.flags.q || (c.flags.q = { n: 0 });
    const r = stream(seedOf(db.secret, 'kocsma', c.id, q.n++), 'ajanlat');
    const durs = DURATIONS(c.level);
    q.offers = durs.map((min, i) => {
      const L = F.clamp(c.level + r.pick([-1, 0, 0, 0, 1]) + (i === 2 ? 1 : 0), 1, 60);
      const zone = zoneFor(L);
      const mob = r.pick(zone.mobs);
      const xp = Math.round(F.mobXp(L, c.level, 1) * (2 + 1.5 * min));
      const silver = Math.round(F.silverOf(L) * (4 + 3 * min));
      return { i, zone: zone.key, mob: mob.key, level: L, min, xp, silver, item: Math.min(0.6, 0.2 + 0.05 * min), tpl: r.int(4) };
    });
    q.active = null;
  }

  function questView(c) {
    const q = c.flags.q;
    if (!q) return null;
    return { offers: q.offers, active: q.active ? { i: q.active.i, ends: q.active.ends, offer: q.active.offer } : null, now: now() };
  }

  function mobDef(key) {
    for (const z of MONSTERS.zones) { const m = z.mobs.find(x => x.key === key); if (m) return Object.assign({ rank: 'normal' }, m); }
    return null;
  }

  /* ------------------------------------------------------------ műveletek */

  const ok = (H, extra) => Object.assign({ hero: view(H) }, extra || {});
  const err = (k, a) => ({ code: 400, body: { error: k, args: a || [] } });

  function save(H) { db.saveChar(H.char); }

  const actions = {
    state(user) { return { code: 200, body: { hero: view(heroOf(user)), classes: Object.keys(CH.CLASSES), dev: DEV, now: now() } }; },

    create(user, b) {
      if (heroOf(user)) return err('has_hero');
      const cls = String(b.cls || '');
      if (!CH.CLASSES[cls]) return err('bad_class');
      if (db.nameTaken(user.name)) return err('name_taken');
      const id = db.createChar(user.id, user.name, cls, CH.newStats(cls));
      starterGear(id, cls);
      const H = heroOf(user);
      makeOffers(H.char); save(H);
      return { code: 200, body: ok(heroOf(user)) };
    },

    stat(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const s = String(b.s), st = H.char.stats;
      if (!CH.STATS.includes(s) || st.free <= 0) return err('no_points');
      st.free--; st.alloc[s]++;
      save(H);
      return { code: 200, body: ok(heroOf(user)) };
    },

    equip(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const it = H.bag.find(x => x.id === Number(b.id));
      if (!it) return err('no_item');
      const why = CH.canEquip(H.char, it);
      if (why) return err('cant_equip_' + why, [it.ilvl - 3]);
      const slot = CH.equipSlotFor(it, H.gear);
      const freeing = [];
      if (H.gear[slot]) freeing.push(slot);
      // Kétkezes fegyver mellé nincs mellékkéz (07 1.1)
      if (it.slot === 'fo_kez' && it.hands === 2 && H.gear.mellek) freeing.push('mellek');
      if (it.slot === 'mellek' && H.gear.fo_kez && H.gear.fo_kez.hands === 2) freeing.push('fo_kez');
      if (H.bag.length - 1 + freeing.length > DB.BAG_SIZE) return err('bag_full');
      for (const s of freeing) { const o = H.gear[s]; if (!db.moveItem(H.char.id, o.id, o.version, 'bag', null, null)) return err('busy'); }
      if (!db.moveItem(H.char.id, it.id, it.version, 'equip', slot, null)) return err('busy');
      return { code: 200, body: ok(heroOf(user)) };
    },

    unequip(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const it = H.gear[String(b.slot)];
      if (!it) return err('no_item');
      if (H.bag.length >= DB.BAG_SIZE) return err('bag_full');
      if (!db.moveItem(H.char.id, it.id, it.version, 'bag', null, null)) return err('busy');
      return { code: 200, body: ok(heroOf(user)) };
    },

    quest_start(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const c = H.char, q = c.flags.q;
      if (!q || !q.offers) { makeOffers(c); save(H); }
      if (c.flags.q.active) return err('quest_busy');
      const offer = c.flags.q.offers[Number(b.i)];
      if (!offer) return err('no_quest');
      const ms = offer.min * (DEV ? 1000 : 60000);
      c.flags.q.active = { i: offer.i, offer, started: now(), ends: now() + ms };
      save(H);
      return { code: 200, body: ok(heroOf(user)) };
    },

    quest_cancel(user) {
      const H = heroOf(user); if (!H) return err('no_hero');
      if (!H.char.flags.q || !H.char.flags.q.active) return err('no_quest');
      H.char.flags.q.active = null;
      save(H);
      return { code: 200, body: ok(heroOf(user)) };
    },

    /** A küldetés vége: harc a szörnnyel, győzelemnél jutalom. Az eredményt és a harc naplóját visszaküldi. */
    quest_finish(user) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const c = H.char, a = c.flags.q && c.flags.q.active;
      if (!a) return err('no_quest');
      if (now() < a.ends) return err('quest_running', [Math.ceil((a.ends - now()) / 1000)]);
      const o = a.offer;
      const def = mobDef(o.mob);
      const mob = COMBAT.fromMob(o.mob, Object.assign({ key: o.mob }, def), o.level, COMBAT.questMob(o.level));
      const hero = COMBAT.fromHero(c.name, c, H.d);
      const seed = seedOf(db.secret, 'harc', c.id, a.started);
      const fight = COMBAT.duel(hero, mob, seed);
      const reward = { win: fight.win, xp: 0, silver: 0, item: null, levelUp: 0 };
      if (fight.win) {
        reward.xp = o.xp; reward.silver = o.silver;
        if (db.addSilver(c.id, o.silver, 'quest:' + o.mob)) c.silver += o.silver;
        const before = c.level;
        addXp(c, o.xp);
        reward.levelUp = c.level - before;
        // Tárgy: a küldetés hossza szerinti eséllyel, a szörny szintjén (07 2.3), a hős osztályára súlyozva
        const r = stream(seed, 'jutalom');
        if (r.next() < o.item) {
          const it = ITEMS.generate({ secret: db.secret, source: 'quest:' + o.zone + ':' + o.mob, event: ++eventSeq, charId: c.id, index: 0,
            mobLevel: o.level, table: o.min >= 5 ? 'elit' : 'normal', cls: c.class });
          if (H.bag.length < DB.BAG_SIZE) {
            db.addItem(c.id, it, 'bag', null, null, 'quest:' + o.zone);
            reward.item = itemView(Object.assign({ id: 0 }, it));
          } else reward.bagFull = true;
        }
      }
      makeOffers(c);
      save(H);
      return { code: 200, body: ok(heroOf(user), { fight: { log: fight.log, win: fight.win, rounds: fight.rounds, maxA: fight.maxA, maxB: fight.maxB,
        foe: { key: o.mob, level: o.level, sprite: def.sprite, arch: def.arch } }, reward }) };
    },

    /** Új ajánlatok kérése (csak ha nincs futó küldetés). */
    quest_reroll(user) {
      const H = heroOf(user); if (!H) return err('no_hero');
      if (H.char.flags.q && H.char.flags.q.active) return err('quest_busy');
      makeOffers(H.char); save(H);
      return { code: 200, body: ok(heroOf(user)) };
    }
  };

  function addXp(c, xp) {
    if (c.level >= 60) return;
    c.xp += xp;
    while (c.level < 60 && c.xp >= F.xpNeed(c.level)) {
      c.xp -= F.xpNeed(c.level);
      c.level++;
      CH.onLevelUp(c);
    }
  }

  /** /api/rpg/<művelet> → { code, body } */
  function handle(name, body, user) {
    const fn = actions[name.replace(/\//g, '_')];
    if (!fn) return { code: 404, body: { error: 'unknown' } };
    return fn(user, body || {});
  }

  return { handle, db, heroOf, view, _: { makeOffers, addXp, mobDef } };
}

module.exports = { create };
