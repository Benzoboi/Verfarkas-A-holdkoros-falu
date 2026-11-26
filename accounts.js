'use strict';
/**
 * Fiókok: regisztráció, belépés, munkamenet, arany, bolt, ruhatár.
 * Adatbázis: a Node beépített SQLite-ja (node:sqlite) — továbbra sincs npm-függőség.
 * Jelszó: scrypt, sóval; a munkamenet egy véletlen token egy HttpOnly sütiben.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const SHOP = require('./public/falu/shop.js');

const SESSION_DAYS = 30;
const START_GOLD = 150;
const COOKIE = 'vf_sid';

function open(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      name     TEXT NOT NULL UNIQUE COLLATE NOCASE,
      pass     TEXT NOT NULL,
      salt     TEXT NOT NULL,
      gold     INTEGER NOT NULL DEFAULT ${START_GOLD},
      look     TEXT NOT NULL DEFAULT '{}',
      owned    TEXT NOT NULL DEFAULT '[]',
      games    INTEGER NOT NULL DEFAULT 0,
      wins     INTEGER NOT NULL DEFAULT 0,
      created  INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token    TEXT PRIMARY KEY,
      user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires  INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ledger (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      delta    INTEGER NOT NULL,
      reason   TEXT NOT NULL,
      at       INTEGER NOT NULL
    );
  `);
  // Később jött oszlopok (a régi adatbázisokhoz is hozzáadja).
  const cols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!cols.includes('pets')) db.exec("ALTER TABLE users ADD COLUMN pets TEXT NOT NULL DEFAULT '{}'");
  if (!cols.includes('stats')) db.exec("ALTER TABLE users ADD COLUMN stats TEXT NOT NULL DEFAULT '{}'");
  if (!cols.includes('xp')) db.exec('ALTER TABLE users ADD COLUMN xp INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('admin')) db.exec('ALTER TABLE users ADD COLUMN admin INTEGER NOT NULL DEFAULT 0');
  if (!cols.includes('banned')) db.exec('ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0');
  return db;
}

function create(opts) {
  const db = open(opts.file);
  const q = {
    byName: db.prepare('SELECT * FROM users WHERE name = ?'),
    byId: db.prepare('SELECT * FROM users WHERE id = ?'),
    insert: db.prepare('INSERT INTO users (name, pass, salt, look, owned, created) VALUES (?, ?, ?, ?, ?, ?)'),
    session: db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)'),
    sessionGet: db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ? AND u.banned = 0'),
    sessionDel: db.prepare('DELETE FROM sessions WHERE token = ?'),
    sessionsGc: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
    gold: db.prepare('UPDATE users SET gold = gold + ? WHERE id = ? AND gold + ? >= 0'),
    ledger: db.prepare('INSERT INTO ledger (user_id, delta, reason, at) VALUES (?, ?, ?, ?)'),
    setOwned: db.prepare('UPDATE users SET owned = ? WHERE id = ?'),
    setLook: db.prepare('UPDATE users SET look = ? WHERE id = ?'),
    stats: db.prepare('UPDATE users SET games = games + 1, wins = wins + ? WHERE id = ?'),
    setPets: db.prepare('UPDATE users SET pets = ? WHERE id = ?'),
    setPass: db.prepare('UPDATE users SET pass = ?, salt = ? WHERE id = ?'),
    sessionsOf: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    del: db.prepare('DELETE FROM users WHERE id = ?'),
    setStats: db.prepare('UPDATE users SET stats = ?, xp = xp + ? WHERE id = ?'),
    setAdmin: db.prepare('UPDATE users SET admin = ? WHERE id = ?'),
    setBanned: db.prepare('UPDATE users SET banned = ? WHERE id = ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM users'),
    search: db.prepare("SELECT * FROM users WHERE name LIKE ? ESCAPE '\\' ORDER BY name LIMIT 200"),
    ledgerOf: db.prepare('SELECT delta, reason, at FROM ledger WHERE user_id = ? ORDER BY id DESC LIMIT 50')
  };

  // Aszinkron scrypt: a jelszó ellenőrzése közben a játékok tovább futnak (a szinkron változat
  // minden belépésnél megakasztotta volna az egész szervert).
  const scrypt = require('util').promisify(crypto.scrypt);
  const hash = async (pass, salt) => (await scrypt(String(pass), salt, 64)).toString('hex');
  const now = () => Date.now();
  const listeners = new Set();
  /** Valakinek változott az aranya / a ruhatára: a nyitott oldalai frissítsenek. */
  const changed = uid => { for (const fn of listeners) fn(uid); };

  function profile(u) {
    if (!u) return null;
    return { id: u.id, name: u.name, gold: u.gold, look: SHOP.cleanLook(JSON.parse(u.look || '{}')), owned: JSON.parse(u.owned || '[]'), games: u.games, wins: u.wins,
             pets: JSON.parse(u.pets || '{}'), stats: JSON.parse(u.stats || '{}'), xp: u.xp | 0, level: SHOP.levelOf(u.xp | 0), created: u.created,
             admin: !!u.admin, banned: !!u.banned };
  }
  /** Amit másoknak is mutatunk (profil, dicsőségfal): jelszó, ruhatár, bunda nélkül. */
  function publicProfile(u) {
    if (!u) return null;
    return { id: u.id, name: u.name, look: SHOP.publicLook(u.look), games: u.games, wins: u.wins, stats: u.stats, xp: u.xp, level: u.level, created: u.created,
             pet: petInfo(u) };
  }
  /** A felvett kisállat neve és hűségszintje (a játékban a feje fölött látszik). */
  function petInfo(user) {
    const k = user && user.look && user.look.pet;
    if (!k) return null;
    const p = (user.pets || {})[k] || {};
    return { name: p.n || '', lv: SHOP.loyaltyOf(p.g) };
  }

  // A munkamenet-tokent csak hash-elve tároljuk: ha az adatbázis kiszivárogna, abból se lehessen belépni.
  const tokenKey = token => crypto.createHash('sha256').update(String(token)).digest('hex');
  function newSession(uid) {
    const token = crypto.randomBytes(24).toString('base64url');
    q.session.run(tokenKey(token), uid, now() + SESSION_DAYS * 864e5);
    return token;
  }

  /** Új fiók. Hibánál { error }. */
  async function register(name, pass) {
    name = String(name || '').trim();
    if (!/^[\p{L}\p{N}_.-]{3,16}$/u.test(name)) return { error: 'A név 3–16 karakter legyen (betű, szám, _ . -).' };
    if (String(pass || '').length < 6) return { error: 'A jelszó legalább 6 karakter legyen.' };
    if (q.byName.get(name)) return { error: 'Ez a név már foglalt.' };
    const salt = crypto.randomBytes(16).toString('hex');
    const look = SHOP.randomFreeLook(crypto.randomInt(1e9));
    const h = await hash(pass, salt);
    let r;
    // A hash alatt valaki más is lefoglalhatta a nevet.
    try { r = q.insert.run(name, h, salt, JSON.stringify(look), '[]', now()); } catch (e) { return { error: 'Ez a név már foglalt.' }; }
    const uid = Number(r.lastInsertRowid);
    q.ledger.run(uid, START_GOLD, 'kezdő arany', now());
    return { user: profile(q.byId.get(uid)), token: newSession(uid) };
  }

  async function login(name, pass) {
    const u = q.byName.get(String(name || '').trim());
    // Ugyanannyi ideig tart akkor is, ha nincs ilyen fiók (ne lehessen neveket kitalálni).
    const salt = u ? u.salt : 'x'.repeat(32);
    const h = Buffer.from(await hash(pass, salt), 'hex');
    const ok = u && crypto.timingSafeEqual(h, Buffer.from(u.pass, 'hex'));
    if (!ok) return { error: 'Hibás név vagy jelszó.' };
    if (u.banned) return { error: 'Ezt a fiókot kitiltották.' };
    return { user: profile(u), token: newSession(u.id) };
  }

  function logout(token) { if (token) q.sessionDel.run(tokenKey(token)); }

  async function passOk(u, pass) {
    const h = Buffer.from(await hash(pass, u.salt), 'hex');
    return crypto.timingSafeEqual(h, Buffer.from(u.pass, 'hex'));
  }
  /** Jelszócsere: a régi jelszóval; minden más eszközről kijelentkeztet, új munkamenetet ad. */
  async function changePassword(uid, oldPass, pass) {
    const u = q.byId.get(uid);
    if (!u || !(await passOk(u, oldPass))) return { error: 'Hibás a jelenlegi jelszó.' };
    if (String(pass || '').length < 6) return { error: 'Az új jelszó legalább 6 karakter legyen.' };
    const salt = crypto.randomBytes(16).toString('hex');
    q.setPass.run(await hash(pass, salt), salt, uid);
    q.sessionsOf.run(uid);
    return { user: byId(uid), token: newSession(uid) };
  }
  /** Fiók törlése (a jelszóval megerősítve): minden adata megy vele. */
  async function deleteAccount(uid, pass) {
    const u = q.byId.get(uid);
    if (!u || !(await passOk(u, pass))) return { error: 'Hibás jelszó.' };
    q.del.run(uid);
    changed(uid);
    return { ok: true };
  }

  function fromToken(token) {
    if (!token) return null;
    return profile(q.sessionGet.get(tokenKey(token), now()));
  }

  function byId(uid) { return profile(q.byId.get(uid)); }

  /** Arany jóváírása (vagy levonása). Igazzal tér vissza, ha sikerült (nem mehet mínuszba). */
  function addGold(uid, delta, reason) {
    delta = Math.round(delta);
    if (!uid || !delta) return false;
    const r = q.gold.run(delta, uid, delta);
    if (!r.changes) return false;
    q.ledger.run(uid, delta, String(reason || ''), now());
    changed(uid);
    return true;
  }

  /** Vásárlás: egy tranzakcióban vonja le az árat és adja a tárgyat a ruhatárhoz. */
  function buy(uid, itemId) {
    const item = SHOP.ITEMS.find(i => i.id === itemId);
    if (!item) return { error: 'Nincs ilyen tárgy.' };
    const u = q.byId.get(uid);
    if (!u) return { error: 'Nincs ilyen fiók.' };
    const owned = JSON.parse(u.owned || '[]');
    if (item.price === 0 || owned.includes(itemId)) return { error: 'Ez már a tiéd.' };
    if (u.gold < item.price) return { error: 'Nincs elég aranyad (' + item.price + ' 🪙 kell).' };
    db.exec('BEGIN');
    try {
      q.gold.run(-item.price, uid, -item.price);
      q.ledger.run(uid, -item.price, 'vásárlás: ' + item.name, now());
      owned.push(itemId);
      q.setOwned.run(JSON.stringify(owned), uid);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    changed(uid);
    return { user: byId(uid) };
  }

  /** Öltözés: csak olyat vehetsz fel, ami ingyenes vagy megvetted. */
  function setLook(uid, raw) {
    const u = q.byId.get(uid);
    if (!u) return { error: 'Nincs ilyen fiók.' };
    const owned = JSON.parse(u.owned || '[]');
    const look = SHOP.cleanLook(raw, JSON.parse(u.look || '{}'));
    if (!SHOP.lookAllowed(look, owned)) return { error: 'Ezt még meg kell venned a boltban.' };
    q.setLook.run(JSON.stringify(look), uid);
    changed(uid);
    return { user: byId(uid) };
  }

  /**
   * Tojás feltörése: levonja az árát, kisorsolja az állatot (a szerveren, hogy ne lehessen csalni),
   * és a ruhatárhoz adja. Ha már megvolt pont ez a változat, az ár egy részét visszakapod.
   */
  function openEgg(uid, eggId, rand) {
    const egg = SHOP.EGGS.find(e => e.id === eggId);
    if (!egg) return { error: 'Nincs ilyen tojás.' };
    const u = q.byId.get(uid);
    if (!u) return { error: 'Nincs ilyen fiók.' };
    if (u.gold < egg.price) return { error: 'Nincs elég aranyad (' + egg.price + ' 🪙 kell).' };
    const roll = SHOP.rollEgg(eggId, rand || (() => crypto.randomInt(1e9) / 1e9));
    const owned = JSON.parse(u.owned || '[]');
    const base = 'pet:' + roll.pet, vid = SHOP.variantId(roll.pet, roll.pv);
    const dup = owned.includes(roll.pv ? vid : base);
    db.exec('BEGIN');
    try {
      q.gold.run(-egg.price, uid, -egg.price);
      q.ledger.run(uid, -egg.price, 'tojás: ' + egg.name, now());
      if (dup) { q.gold.run(egg.refund, uid, egg.refund); q.ledger.run(uid, egg.refund, 'tojás: duplikátum', now()); }
      else {
        if (!owned.includes(base)) owned.push(base);
        if (roll.pv) owned.push(vid);
        q.setOwned.run(JSON.stringify(owned), uid);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    changed(uid);
    return { user: byId(uid), roll: Object.assign(roll, { dup, refund: dup ? egg.refund : 0 }) };
  }

  /** Kisállat elnevezése (csak a sajátodat). */
  function setPetName(uid, pet, name) {
    const u = byId(uid);
    if (!u) return { error: 'Nincs ilyen fiók.' };
    pet = pet | 0;
    if (!pet || !SHOP.wearable('pet', pet, u.owned)) return { error: 'Ez a kisállat nem a tiéd.' };
    const pets = u.pets;
    pets[pet] = Object.assign({ g: 0 }, pets[pet], { n: SHOP.cleanPetName(name) });
    q.setPets.run(JSON.stringify(pets), uid);
    changed(uid);
    return { user: byId(uid) };
  }

  /**
   * Egy lejátszott kör elszámolása. sum: { won, wolf, alive, kills, wolfShot, coins, mode }
   * (régi hívás: recordGame(uid, won) is jó). Nő a statisztika, a tapasztalat (XP), a kisállat hűsége.
   * Visszaad: { xpGain, level, prevLevel, xp, daily (napi első győzelem volt-e), levelGold }.
   */
  function recordGame(uid, sum) {
    if (!uid) return null;
    if (typeof sum !== 'object' || !sum) sum = { won: !!sum };
    const u = byId(uid);
    if (!u) return null;
    q.stats.run(sum.won ? 1 : 0, uid);
    const st = Object.assign({}, u.stats);
    const inc = (k, n) => { st[k] = (st[k] | 0) + (n | 0); };
    inc('games', 1);
    if (sum.won) inc('wins', 1);
    if (sum.wolf) { inc('wolfGames', 1); if (sum.won) inc('wolfWins', 1); }
    if (sum.alive) inc('survived', 1); else inc('deaths', 1);
    inc('kills', sum.kills); inc('wolfShots', sum.wolfShot ? 1 : 0); inc('coins', sum.coins);
    inc(!sum.mode || sum.mode === 'village' ? 'villageGames' : sum.mode + 'Games', 1);   // huntGames, hideGames…
    st.streak = sum.won ? (st.streak | 0) + 1 : 0;
    st.bestStreak = Math.max(st.bestStreak | 0, st.streak);
    // Napi első győzelem (magyar idő szerint)
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Budapest' });
    const daily = !!sum.won && st.winDay !== today;
    if (daily) st.winDay = today;
    const xpGain = SHOP.xpFor(sum);
    const prevLevel = SHOP.levelOf(u.xp), level = SHOP.levelOf(u.xp + xpGain);
    let levelGold = 0;
    for (let l = prevLevel + 1; l <= level; l++) levelGold += SHOP.levelReward(l);
    q.setStats.run(JSON.stringify(st), xpGain, uid);
    const k = u.look.pet;
    if (k) {
      const pets = u.pets;
      pets[k] = Object.assign({ g: 0, n: '' }, pets[k]);
      pets[k].g++;
      q.setPets.run(JSON.stringify(pets), uid);
    }
    return { xpGain, level, prevLevel, xp: u.xp + xpGain, daily, levelGold };
  }

  // A dicsőségfal kategóriái: [kulcs, SQL kifejezés]
  const BOARD_SQL = {
    level: 'xp', wins: 'wins', games: 'games',
    wolfWins: "json_extract(stats, '$.wolfWins')", kills: "json_extract(stats, '$.kills')", wolfShots: "json_extract(stats, '$.wolfShots')",
    survived: "json_extract(stats, '$.survived')", coins: "json_extract(stats, '$.coins')", bestStreak: "json_extract(stats, '$.bestStreak')"
  };
  const boardQ = {};
  /** A legjobb tíz egy kategóriában. */
  function leaderboard(cat, n) {
    const expr = BOARD_SQL[cat];
    if (!expr) return null;
    boardQ[cat] = boardQ[cat] || db.prepare('SELECT id, name, look, xp, wins, games, stats, ' + expr + ' AS v FROM users WHERE ' + expr + ' > 0 ORDER BY v DESC, id ASC LIMIT ?');
    return boardQ[cat].all(n || 10).map(r => ({ id: r.id, name: r.name, look: SHOP.publicLook(SHOP.cleanLook(JSON.parse(r.look || '{}'))), level: SHOP.levelOf(r.xp), v: cat === 'level' ? SHOP.levelOf(r.xp) : r.v, xp: r.xp }));
  }
  function profileByName(name) { const u = q.byName.get(String(name || '').trim()); return u ? publicProfile(profile(u)) : null; }

  /* ---- Admin: játékosok kezelése. A rangot (users.admin) a szerver ellenőrzi, mielőtt ide hív. ---- */

  const adminRow = u => ({ id: u.id, name: u.name, gold: u.gold, level: SHOP.levelOf(u.xp | 0), games: u.games, wins: u.wins, created: u.created, admin: !!u.admin, banned: !!u.banned });
  /** Játékosok listája névrészletre szűrve (legfeljebb 200), és hogy összesen hányan vannak. */
  function adminList(search) {
    const like = '%' + String(search || '').trim().replace(/[\\%_]/g, '\\$&') + '%';
    return { total: q.count.get().n, users: q.search.all(like).map(adminRow) };
  }
  function adminUser(uid) { const u = q.byId.get(uid); return u ? adminRow(u) : null; }
  /** Admin rang adása / elvétele. */
  function setAdmin(uid, on) { q.setAdmin.run(on ? 1 : 0, uid); changed(uid); }
  /** Kitiltás / feloldás: a kitiltott mindenhonnan kijelentkezik, és nem tud belépni. */
  function setBanned(uid, on) {
    q.setBanned.run(on ? 1 : 0, uid);
    if (on) q.sessionsOf.run(uid);
    changed(uid);
  }
  /** Új jelszó a régi ismerete nélkül (elfelejtett jelszóhoz); mindenhonnan kijelentkeztet. */
  async function adminSetPassword(uid, pass) {
    if (String(pass || '').length < 6) return { error: 'A jelszó legalább 6 karakter legyen.' };
    const salt = crypto.randomBytes(16).toString('hex');
    q.setPass.run(await hash(pass, salt), salt, uid);
    q.sessionsOf.run(uid);
    return { ok: true };
  }
  /** Fiók törlése jelszó nélkül. */
  function adminDelete(uid) { q.del.run(uid); changed(uid); }
  /** Az utolsó 50 aranymozgás. */
  function ledgerOf(uid) { return q.ledgerOf.all(uid); }

  setInterval(() => q.sessionsGc.run(now()), 3600e3).unref();

  return {
    COOKIE, register, login, logout, fromToken, changePassword, deleteAccount, leaderboard, publicProfile, profileByName, byId, addGold, buy, setLook, recordGame, openEgg, setPetName, petInfo,
    adminList, adminUser, setAdmin, setBanned, adminSetPassword, adminDelete, ledgerOf,
    onChange: fn => listeners.add(fn),
    close: () => db.close()
  };
}

/** A süti értéke a kérés fejlécéből. */
function cookieOf(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      // Egy hibás %-kódolású süti ne akassza meg a kérést: olyan, mintha nem is lenne.
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch (e) { return null; }
    }
  }
  return null;
}

module.exports = { create, cookieOf, START_GOLD };
