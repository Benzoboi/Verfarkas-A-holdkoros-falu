'use strict';
/**
 * Az RPG táblái ugyanabban az adatbázisban, amit az accounts.js nyit (docs/rpg/08 4.5, 07 7.1).
 * Minden pénzmozgás a cur_ledger sorral együtt, egy tranzakcióban. Tárgy soha nem másolódik,
 * csak gazdát cserél (version mező: optimista zár).
 */
const crypto = require('crypto');

const MAX_CHARS = 1;   // fiókonként egy hős (docs/rpg/10)
const BAG_SIZE = 30;

function create(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rpg_chars (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name     TEXT NOT NULL UNIQUE COLLATE NOCASE,
      class    TEXT NOT NULL,
      level    INTEGER NOT NULL DEFAULT 1,
      xp       INTEGER NOT NULL DEFAULT 0,
      silver   INTEGER NOT NULL DEFAULT 0,
      moonstone INTEGER NOT NULL DEFAULT 0,
      zone     TEXT NOT NULL DEFAULT 'kodos_hatar',
      x REAL, y REAL,
      stats    TEXT NOT NULL DEFAULT '{}',
      flags    TEXT NOT NULL DEFAULT '{}',
      created  INTEGER NOT NULL,
      seen     INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rpg_chars_user ON rpg_chars(user_id);
    CREATE TABLE IF NOT EXISTS rpg_items (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      uid      TEXT NOT NULL UNIQUE,
      owner    INTEGER REFERENCES rpg_chars(id) ON DELETE CASCADE,
      loc      TEXT NOT NULL DEFAULT 'bag',
      slot     TEXT,
      pos      INTEGER,
      base     TEXT NOT NULL,
      rarity   INTEGER NOT NULL,
      ilvl     INTEGER NOT NULL,
      seed     TEXT NOT NULL,
      gen_ver  INTEGER NOT NULL,
      data     TEXT NOT NULL,
      dura     INTEGER NOT NULL DEFAULT 100,
      bind     INTEGER NOT NULL DEFAULT 0,
      flags    INTEGER NOT NULL DEFAULT 0,
      origin   TEXT NOT NULL,
      version  INTEGER NOT NULL DEFAULT 0,
      created  INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rpg_items_owner ON rpg_items(owner, loc);
    CREATE TABLE IF NOT EXISTS rpg_ledger (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      char_id  INTEGER NOT NULL,
      cur      TEXT NOT NULL,
      delta    INTEGER NOT NULL,
      reason   TEXT NOT NULL,
      at       INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rpg_item_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER, uid TEXT, ev TEXT, from_c INTEGER, to_c INTEGER, data TEXT, at INTEGER
    );
    CREATE TABLE IF NOT EXISTS rpg_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rpg_materials (
      owner INTEGER NOT NULL REFERENCES rpg_chars(id) ON DELETE CASCADE,
      mat   TEXT NOT NULL,
      qty   INTEGER NOT NULL CHECK (qty >= 0),
      PRIMARY KEY (owner, mat)
    );
  `);

  // A generálás titka: egyszer jön létre, és az adatbázisban marad (a kliens sosem látja).
  let secret = db.prepare("SELECT v FROM rpg_meta WHERE k = 'secret'").get();
  if (!secret) {
    const v = crypto.randomBytes(24).toString('hex');
    db.prepare("INSERT INTO rpg_meta (k, v) VALUES ('secret', ?)").run(v);
    secret = { v };
  }

  const q = {
    charsOf: db.prepare('SELECT * FROM rpg_chars WHERE user_id = ? ORDER BY id'),
    charById: db.prepare('SELECT * FROM rpg_chars WHERE id = ?'),
    nameTaken: db.prepare('SELECT 1 FROM rpg_chars WHERE name = ?'),
    insertChar: db.prepare('INSERT INTO rpg_chars (user_id, name, class, stats, created, seen) VALUES (?, ?, ?, ?, ?, ?)'),
    deleteChar: db.prepare('DELETE FROM rpg_chars WHERE id = ? AND user_id = ?'),
    saveChar: db.prepare('UPDATE rpg_chars SET level = ?, xp = ?, zone = ?, x = ?, y = ?, stats = ?, flags = ?, seen = ? WHERE id = ?'),
    silver: db.prepare('UPDATE rpg_chars SET silver = silver + ? WHERE id = ? AND silver + ? >= 0'),
    ledger: db.prepare('INSERT INTO rpg_ledger (char_id, cur, delta, reason, at) VALUES (?, ?, ?, ?, ?)'),
    itemsOf: db.prepare("SELECT * FROM rpg_items WHERE owner = ? AND loc IN ('bag', 'equip') ORDER BY id"),
    insertItem: db.prepare(`INSERT INTO rpg_items (uid, owner, loc, slot, pos, base, rarity, ilvl, seed, gen_ver, data, dura, bind, flags, origin, created)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    moveItem: db.prepare('UPDATE rpg_items SET loc = ?, slot = ?, pos = ?, version = version + 1 WHERE id = ? AND owner = ? AND version = ?'),
    setDura: db.prepare('UPDATE rpg_items SET dura = ?, version = version + 1 WHERE id = ? AND owner = ?'),
    deleteItem: db.prepare('DELETE FROM rpg_items WHERE id = ? AND owner = ? AND version = ?'),
    itemLog: db.prepare('INSERT INTO rpg_item_log (item_id, uid, ev, from_c, to_c, data, at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    setData: db.prepare('UPDATE rpg_items SET data = ?, version = version + 1 WHERE id = ? AND owner = ? AND version = ?'),
    mats: db.prepare('SELECT mat, qty FROM rpg_materials WHERE owner = ? AND qty > 0'),
    matAdd: db.prepare('INSERT INTO rpg_materials (owner, mat, qty) VALUES (?, ?, ?) ON CONFLICT(owner, mat) DO UPDATE SET qty = qty + excluded.qty'),
    matTake: db.prepare('UPDATE rpg_materials SET qty = qty - ? WHERE owner = ? AND mat = ? AND qty >= ?'),
    deleteRaw: db.prepare('DELETE FROM rpg_items WHERE id = ? AND owner = ? AND version = ?')
  };

  const now = () => Date.now();
  const tx = fn => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };

  function parseChar(r) {
    if (!r) return null;
    return Object.assign({}, r, { stats: JSON.parse(r.stats || '{}'), flags: JSON.parse(r.flags || '{}') });
  }
  function parseItem(r) {
    const d = JSON.parse(r.data);
    return Object.assign(d, { id: r.id, uid: r.uid, loc: r.loc, slot: r.loc === 'equip' ? r.slot : d.slot, eslot: r.slot, pos: r.pos,
      dura: r.dura, bind: r.bind, version: r.version, flags: r.flags });
  }

  const dataOf = it => JSON.stringify({ base: it.base, slot: it.slot, rarity: it.rarity, ilvl: it.ilvl, hands: it.hands, stats: it.stats,
    mods: it.mods, sockets: it.sockets, upg: it.upg, upgBonus: it.upgBonus || 0, upgTries: it.upgTries || 0, name: it.name, value: it.value, seed: it.seed, gen_ver: it.gen_ver });

  return {
    MAX_CHARS, BAG_SIZE, secret: secret.v, tx,
    /** Nyersanyagok: { mat: qty } */
    materials: charId => Object.fromEntries(q.mats.all(charId).map(r => [r.mat, r.qty])),
    addMat(charId, mat, n) { if (n > 0) q.matAdd.run(charId, mat, n); },
    /** Több anyag levonása egyszerre; hamis, ha bármelyikből nincs elég (ilyenkor semmi nem változik). */
    takeMats(charId, need) {
      try {
        return tx(() => {
          for (const [mat, n] of Object.entries(need)) if (n > 0 && !q.matTake.run(n, charId, mat, n).changes) throw Object.assign(new Error('mat'), { soft: true });
          return true;
        });
      } catch (e) { if (e.soft) return false; throw e; }
    },
    /**
     * Fizetés + tárgymódosítás egyetlen tranzakcióban (07 3.3: "levonás, dobás, eredmény" egy lépés).
     * cost: ezüst (pozitív = levonás), refund: visszajáró ezüst, mats: { anyag: db }, item: a módosított tárgy (version a régi).
     * Visszaad: 'ok' | 'silver' | 'mat' | 'busy'
     */
    payAndSave(charId, cost, refund, mats, item, reason) {
      try {
        return tx(() => {
          if (cost > 0 && !q.silver.run(-cost, charId, -cost).changes) throw Object.assign(new Error('silver'), { soft: 'silver' });
          if (cost > 0) q.ledger.run(charId, 'silver', -cost, reason, now());
          for (const [mat, n] of Object.entries(mats || {})) if (n > 0 && !q.matTake.run(n, charId, mat, n).changes) throw Object.assign(new Error('mat'), { soft: 'mat' });
          if (refund > 0) { q.silver.run(refund, charId, refund); q.ledger.run(charId, 'silver', refund, reason + ':vissza', now()); }
          if (item && !q.setData.run(dataOf(item), item.id, charId, item.version).changes) throw Object.assign(new Error('busy'), { soft: 'busy' });
          return 'ok';
        });
      } catch (e) { if (e.soft) return e.soft; throw e; }
    },
    /** Vásárlás: ezüst levonása és az új tárgy a táskába, egy tranzakcióban. */
    buyItem(charId, price, it, origin) {
      try {
        return tx(() => {
          if (!q.silver.run(-price, charId, -price).changes) throw Object.assign(new Error('silver'), { soft: 'silver' });
          q.ledger.run(charId, 'silver', -price, 'shop:' + it.base, now());
          const uid = crypto.randomBytes(8).toString('hex');
          const r = q.insertItem.run(uid, charId, 'bag', null, null, it.base, it.rarity, it.ilvl, it.seed, it.gen_ver, dataOf(it), 100, it.bind || 0, it.flags || 0, origin, now());
          q.itemLog.run(Number(r.lastInsertRowid), uid, 'buy', null, charId, String(price), now());
          return 'ok';
        });
      } catch (e) { if (e.soft) return e.soft; throw e; }
    },
    /** Tárgy adatainak (fejlesztés, érték) mentése optimista zárral. */
    saveItemData: (charId, it) => q.setData.run(dataOf(it), it.id, charId, it.version).changes > 0,
    chars: uid => q.charsOf.all(uid).map(parseChar),
    char: id => parseChar(q.charById.get(id)),
    nameTaken: name => !!q.nameTaken.get(name),
    createChar(uid, name, cls, stats) {
      const r = q.insertChar.run(uid, name, cls, JSON.stringify(stats), now(), now());
      return Number(r.lastInsertRowid);
    },
    deleteChar: (id, uid) => q.deleteChar.run(id, uid).changes > 0,
    saveChar(c) {
      q.saveChar.run(c.level, c.xp, c.zone, c.x, c.y, JSON.stringify(c.stats), JSON.stringify(c.flags || {}), now(), c.id);
    },
    /** Ezüst jóváírása/levonása naplóval; hamis, ha mínuszba menne. */
    addSilver(charId, delta, reason) {
      delta = Math.round(delta);
      if (!delta) return true;
      return tx(() => {
        if (!q.silver.run(delta, charId, delta).changes) return false;
        q.ledger.run(charId, 'silver', delta, reason, now());
        return true;
      });
    },
    items: charId => q.itemsOf.all(charId).map(parseItem),
    /** Új tárgy mentése (a generátor kimenete). */
    addItem(charId, it, loc, slot, pos, origin) {
      const uid = crypto.randomBytes(8).toString('hex');
      const data = dataOf(it);
      return tx(() => {
        const r = q.insertItem.run(uid, charId, loc, slot || null, pos == null ? null : pos, it.base, it.rarity, it.ilvl, it.seed, it.gen_ver, data,
          it.dura == null ? 100 : it.dura, it.bind || 0, it.flags || 0, origin, now());
        const id = Number(r.lastInsertRowid);
        q.itemLog.run(id, uid, 'born', null, charId, origin, now());
        return id;
      });
    },
    moveItem: (charId, id, version, loc, slot, pos) => q.moveItem.run(loc, slot || null, pos == null ? null : pos, id, charId, version).changes > 0,
    setDura: (charId, id, dura) => q.setDura.run(dura, id, charId),
    /** NPC-nek eladás: a tárgy törlődik, az ezüst jóváíródik, egy tranzakcióban. */
    /** Bontás: a tárgy törlődik, az anyagok jóváíródnak, egy tranzakcióban. */
    salvageItem(charId, item, mats) {
      return tx(() => {
        if (!q.deleteRaw.run(item.id, charId, item.version).changes) return false;
        for (const [m, n] of Object.entries(mats)) if (n > 0) q.matAdd.run(charId, m, n);
        q.itemLog.run(item.id, item.uid, 'salvage', charId, null, JSON.stringify(mats), now());
        return true;
      });
    },
    sellItem(charId, item, price) {
      return tx(() => {
        if (!q.deleteItem.run(item.id, charId, item.version).changes) return false;
        q.silver.run(price, charId, price);
        q.ledger.run(charId, 'silver', price, 'npc_sell:' + item.uid, now());
        q.itemLog.run(item.id, item.uid, 'sell', charId, null, String(price), now());
        return true;
      });
    }
  };
}

module.exports = { create, MAX_CHARS, BAG_SIZE };
