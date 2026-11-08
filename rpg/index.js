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

  /* ------------------------------------------------- kovács, bolt, javasasszony (07 3.3, 3.4, 4.2, 6.6) */

  const RAR = ITEMS.CONTENT.rarity;
  const tierOf = T => Math.min(5, Math.ceil(T / 12));                       // anyagfokozat I–V (07 4.3)
  const MAT_OF = { fem: 'fem', bor: 'szal', fa: 'fa', ekszer: 'fem' };
  const matKey = it => MAT_OF[ITEMS.CONTENT.bases[it.base].mat] + tierOf(it.ilvl);
  const ESS = [null, 'pernye', 'pernye', 'fenypor', 'egszinpor', 'lidercpor', 'aranyszikra', 'holdpor'];
  const UPG_CHANCE = [1, 1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25];   // célszint +1 … +12

  function upgInfo(it) {
    const n = it.upg || 0, cap = Math.min(RAR[it.rarity].cap, Math.ceil(it.ilvl / 5), 12);
    if (n >= cap) return { n, cap, max: true };
    const mats = { [matKey(it)]: 2 + n };
    if (n + 1 >= 7) mats[ESS[it.rarity]] = (mats[ESS[it.rarity]] || 0) + (n - 5);
    return { n, cap, silver: Math.round(F.V(it.ilvl) * F.PRICE[it.rarity] * 0.08 * Math.pow(n + 1, 1.5)), mats,
      chance: Math.min(1, UPG_CHANCE[n] + (it.upgBonus || 0)) };
  }
  function salvageYield(it) {
    const b = ITEMS.CONTENT.bases[it.base];
    const out = {};
    const add = (k, v) => { if (v > 0) out[k] = (out[k] || 0) + v; };
    if (it.flags & 1) { add('pernye', 1); return out; }                    // bolti tárgy: csak 1 Pernye (07 4.2)
    const base = b.hands === 2 ? 4 : (b.kind === 'fegyver' || b.slot === 'mell' || b.slot === 'nadrag') ? 3 : b.kind === 'ekszer' ? 1 : 2;
    add(matKey(it), base + Math.floor((it.upg || 0) / 2));
    const e = [null, [['pernye', 1]], [['pernye', 2]], [['fenypor', 2], ['pernye', 1]], [['egszinpor', 2]], [['lidercpor', 2]], [['aranyszikra', 3], ['lidercpor', 1]], []][it.rarity];
    for (const [k, v] of e) add(k, v);
    return out;
  }
  const repairCost = it => Math.round((100 - it.dura) * F.V(it.ilvl) * F.PRICE[it.rarity] * 0.004);
  const sellPrice = it => Math.max(1, Math.round(it.value * ((it.flags & 1) ? 0.10 : 0.20)));

  /** Javasasszony főzetei: a következő 3 harcban hatnak; egyszerre mindhárom lehet rajtad. */
  const POTIONS = {
    medvehagyma: { stat: 'hp', val: 0.12, fights: 3, price: 12 },
    csalanbor:   { stat: 'dmg', val: 0.10, fights: 3, price: 12 },
    ezustfu:     { stat: 'crit', val: 0.06, fights: 3, price: 10 }
  };
  const potionPrice = (k, L) => Math.round(POTIONS[k].price * F.silverOf(L));

  /* ------------------------------------------------------------ hős */

  const dayOf = () => Math.floor((now() - 4 * 3600e3) / 86400e3);   // a nap 04:00 UTC-kor vált (07 4.5)
  const SHOP_N = 8;
  function genShopItem(c, day, i) {
    const r = stream(seedOf(db.secret, 'bolt', c.id, day, i), 'kinalat');
    const T = F.clamp(c.level + r.int(5) - 2, 1, 60);
    let it, guard = 0;
    do {
      it = ITEMS.generate({ secret: db.secret, source: 'bolt', event: day * 100 + i, charId: c.id, index: guard, T, table: 'normal', cls: c.class, flags: 1 });
      guard++;
    } while ((it.rarity < 2 || it.rarity > 4) && guard < 40);   // a bolt Közönséges–Remek tárgyat árul
    it.flags = 1;
    return it;
  }
  function shopOf(c) {
    const day = dayOf();
    const sold = (c.flags.shop && c.flags.shop.day === day && c.flags.shop.sold) || [];
    const items = [];
    for (let i = 0; i < SHOP_N; i++) {
      const it = genShopItem(c, day, i);
      items.push(Object.assign(itemView(Object.assign({ id: -1 - i, dura: 100 }, it)), { i, price: Math.round(it.value * 2.5), sold: sold.includes(i) }));
    }
    return { day, items };
  }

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
      mods: it.mods.map(m => ({ id: m.id, val: m.val })), sockets: it.sockets, upg: it.upg, upgBonus: it.upgBonus || 0, dura: it.dura, value: it.value, bind: it.bind, shop: (it.flags & 1) ? 1 : 0 };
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
      quests: questView(c),
      mats: db.materials(c.id),
      buffs: c.flags.buffs || {},
      forge: Object.fromEntries([...Object.values(H.gear), ...H.bag].map(it => [it.id, { up: upgInfo(it), salv: it.loc === 'bag' ? salvageYield(it) : null, repair: repairCost(it), sell: sellPrice(it) }]))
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
      // Javasasszony főzetei (a következő 3 harcban)
      const buffs = c.flags.buffs || {};
      if (buffs.medvehagyma) hero.hpMax = Math.round(hero.hpMax * (1 + POTIONS.medvehagyma.val));
      if (buffs.csalanbor) hero.mainMul *= 1 + POTIONS.csalanbor.val;
      if (buffs.ezustfu) { const base = hero.critChance; hero.critChance = L => base(L) + POTIONS.ezustfu.val; }
      for (const k of Object.keys(buffs)) { if (--buffs[k] <= 0) delete buffs[k]; }
      c.flags.buffs = buffs;
      const seed = seedOf(db.secret, 'harc', c.id, a.started);
      const fight = COMBAT.duel(hero, mob, seed);
      const reward = { win: fight.win, xp: 0, silver: 0, item: null, levelUp: 0, mats: {} };
      if (!fight.win) {
        // Vereség: minden felszerelt tárgy −5 tartósság (07 3.4, mint a halál)
        for (const it of Object.values(H.gear)) if (it.dura > 0) db.setDura(c.id, it.id, Math.max(0, it.dura - 5));
        reward.wear = 5;
      }
      if (fight.win) {
        // Nyersanyag a zóna fokozatából (a kovácsnak), ritkán Pernye
        const rm = stream(seed, 'anyag');
        const mk = ['fem', 'szal', 'fa'][rm.int(3)] + tierOf(o.level), mn = 1 + rm.int(2);
        db.addMat(c.id, mk, mn); reward.mats[mk] = mn;
        if (rm.next() < 0.15) { db.addMat(c.id, 'pernye', 1); reward.mats.pernye = 1; }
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

    /** Kovács: fejlesztés egy lépéssel (07 3.3). Determinisztikus dobás: titok + tárgy + célszint + próbálkozás. */
    forge_upgrade(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const it = [...Object.values(H.gear), ...H.bag].find(x => x.id === Number(b.id));
      if (!it) return err('no_item');
      const info = upgInfo(it);
      if (info.max) return err('upg_max');
      const have = db.materials(H.char.id);
      for (const [m, n] of Object.entries(info.mats)) if ((have[m] || 0) < n) return err('no_mats');
      if (H.char.silver < info.silver) return err('no_silver');
      const target = info.n + 1;
      const roll = stream(seedOf(db.secret, 'fejlesztes', it.uid, target, it.upgTries || 0), 'dobas').next();
      const success = roll < info.chance;
      const after = Object.assign({}, it, { upgTries: (it.upgTries || 0) + 1 });
      let refund = 0, result;
      if (success) { after.upg = target; after.upgBonus = 0; result = 'ok'; }
      else {
        after.upgBonus = Math.round(((it.upgBonus || 0) + 0.05) * 100) / 100;      // kitartás-bónusz
        if (target <= 8) { refund = Math.floor(info.silver / 2); result = 'fail'; }
        else { after.upg = Math.max(8, info.n - 1); result = 'drop'; }
      }
      after.value = F.itemValue(after);
      const r = db.payAndSave(H.char.id, info.silver, refund, info.mats, after, 'upgrade:' + it.uid);
      if (r !== 'ok') return err(r === 'silver' ? 'no_silver' : r === 'mat' ? 'no_mats' : 'busy');
      return { code: 200, body: ok(heroOf(user), { upgrade: { result, from: info.n, to: after.upg || info.n, chance: info.chance } }) };
    },

    forge_repair(user) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const list = Object.values(H.gear).filter(it => it.dura < 100);
      if (!list.length) return err('repair_none');
      const cost = list.reduce((s2, it) => s2 + repairCost(it), 0);
      if (cost > 0 && !db.addSilver(H.char.id, -cost, 'repair')) return err('no_silver');
      for (const it of list) db.setDura(H.char.id, it.id, 100);
      return { code: 200, body: ok(heroOf(user), { repaired: cost }) };
    },

    forge_salvage(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const it = H.bag.find(x => x.id === Number(b.id));
      if (!it) return err('no_item');
      const y = salvageYield(it);
      if (!db.salvageItem(H.char.id, it, y)) return err('busy');
      return { code: 200, body: ok(heroOf(user), { salvaged: y }) };
    },

    /** Boltos: naponta frissülő kínálat a szintedhez (Kopott–Remek, ár = Érték × 2,5; 07 6.6). */
    shop_state(user) {
      const H = heroOf(user); if (!H) return err('no_hero');
      return { code: 200, body: ok(H, { shop: shopOf(H.char) }) };
    },
    shop_buy(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const sh = shopOf(H.char), i = Number(b.i), offer = sh.items[i];
      if (!offer || offer.sold) return err('no_item');
      if (H.bag.length >= DB.BAG_SIZE) return err('bag_full');
      const it = genShopItem(H.char, sh.day, i);
      const r = db.buyItem(H.char.id, offer.price, it, 'shop');
      if (r !== 'ok') return err(r === 'silver' ? 'no_silver' : 'busy');
      const c = H.char; c.flags.shop = { day: sh.day, sold: [...((c.flags.shop && c.flags.shop.day === sh.day && c.flags.shop.sold) || []), i] };
      save(H);
      const H2 = heroOf(user);
      return { code: 200, body: ok(H2, { shop: shopOf(H2.char) }) };
    },
    shop_sell(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const it = H.bag.find(x => x.id === Number(b.id));
      if (!it) return err('no_item');
      const price = sellPrice(it);
      if (!db.sellItem(H.char.id, it, price)) return err('busy');
      const H2 = heroOf(user);
      return { code: 200, body: ok(H2, { sold: price, shop: shopOf(H2.char) }) };
    },

    /** Javasasszony: főzet a következő 3 harcra. */
    herbs_buy(user, b) {
      const H = heroOf(user); if (!H) return err('no_hero');
      const k = String(b.k);
      if (!POTIONS[k]) return err('no_item');
      const price = potionPrice(k, H.char.level);
      if (!db.addSilver(H.char.id, -price, 'potion:' + k)) return err('no_silver');
      H.char.silver -= price;
      H.char.flags.buffs = Object.assign({}, H.char.flags.buffs, { [k]: POTIONS[k].fights });
      save(H);
      return { code: 200, body: ok(heroOf(user), { potion: k }) };
    },
    herbs_state(user) {
      const H = heroOf(user); if (!H) return err('no_hero');
      return { code: 200, body: ok(H, { potions: Object.fromEntries(Object.keys(POTIONS).map(k => [k, { price: potionPrice(k, H.char.level), val: POTIONS[k].val, fights: POTIONS[k].fights }])) }) };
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

  /** A táborban látszó felszerelés (fegyver, mellékkéz): [alaptípus, ritkaság, fejlesztés]. */
  function gearLook(uid) {
    const c = db.chars(uid)[0];
    if (!c) return null;
    const g = {};
    for (const it of db.items(c.id)) if (it.loc === 'equip' && (it.eslot === 'fo_kez' || it.eslot === 'mellek')) g[it.eslot === 'fo_kez' ? 'w' : 'o'] = [it.base, it.rarity, it.upg || 0];
    return Object.keys(g).length ? g : null;
  }
  let gearListener = null;
  const GEAR_ACTIONS = new Set(['create', 'equip', 'unequip', 'forge_upgrade']);
  function handleAndNotify(name, body, user) {
    const r = handle(name, body, user);
    if (r.code === 200 && gearListener && GEAR_ACTIONS.has(name.replace(/\//g, '_'))) { try { gearListener(user.id); } catch (e) { /* a tábor értesítése nem kritikus */ } }
    return r;
  }

  return { handle: handleAndNotify, db, heroOf, view, gearLook, onGear: fn => { gearListener = fn; }, _: { makeOffers, addXp, mobDef } };
}

module.exports = { create };
