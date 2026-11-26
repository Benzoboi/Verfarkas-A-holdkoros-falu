'use strict';
/**
 * Vérfarkas: A holdkóros falu — böngészős, szobakódos multiplayer szerver.
 * Zero függőség: csak Node beépített moduljai. Valós idejű frissítés SSE-vel.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const { now, rid, rnd } = require('./util.js');
const accounts = require('./accounts.js');

// Fiókok adatbázisa. Tesztből behúzva (require) memóriában fut, hogy ne nyúljon a valódi adatokhoz.
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ACC = accounts.create({ file: process.env.DB_FILE || (require.main === module ? path.join(DATA_DIR, 'verfarkas.db') : ':memory:') });

/* Játékmódok. Mindegyik ugyanazt a felületet adja: defaultSettings/suggest/tick/view/action/reset.
   A régi, kártyás (klasszikus) változat kikerült: már csak a 2D falu van. */
const MODES = {
  falu: require('./game-falu.js')
};
const DEFAULT_MODE = 'falu';
const modeOf = lobby => MODES[lobby.mode] || MODES[DEFAULT_MODE];
// A 2D falu ebből fizeti a jutalmakat és ebből tudja, mit vehet fel valaki.
if (MODES.falu.useAccounts) MODES.falu.useAccounts(ACC);

const PORT = Number(process.env.PORT) || 4600;
// Egyedi azonosító ehhez a folyamathoz — az indulási önellenőrzéshez kell.
const INSTANCE = crypto.randomBytes(8).toString('hex');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp'
};

/**
 * A publikus cím. A HTML-ben, a sitemapben és a manifestben a `verfarkas.hu`
 * helyőrző szerepel; ha PUBLIC_URL be van állítva, kiszolgáláskor arra cseréljük.
 * Így ugyanaz a forrás működik helyi hálón és éles domainen is.
 */
const PLACEHOLDER_URL = 'https://holdkorosfalu.hu';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const REWRITE_EXT = ['.html', '.xml', '.txt', '.webmanifest'];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOBBY_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_LOBBIES = 500;

/** @type {Map<string, object>} */
const lobbies = new Map();

/* ------------------------------------------------------------------ segéd */

function newCode() {
  let c;
  do {
    c = '';
    for (let i = 0; i < 4; i++) c += CODE_ALPHABET[rnd(CODE_ALPHABET.length)];
  } while (lobbies.has(c));
  return c;
}

/* ------------------------------------------------------------- lobby állapot */

function makeLobby(modeKey) {
  const mode = MODES[modeKey] ? modeKey : DEFAULT_MODE;
  return {
    code: newCode(),
    mode,
    created: now(),
    touched: now(),
    hostId: null,
    phase: 'lobby', // lobby | reveal | night | day | vote | result
    players: [],
    settings: MODES[mode].defaultSettings(),
    chat: [],
    /* közös játékállapot — a részleteket a mód-modul tölti fel */
    info: {},
    steps: [],
    stepIndex: -1,
    deadline: 0,
    votes: {},
    result: null,
    round: 0,
    g: {}
  };
}

/** Új szoba a mód saját kezdőállapotával. */
function newLobby(modeKey) {
  const lobby = makeLobby(modeKey);
  MODES[lobby.mode].reset(lobby);
  autoSuggest(lobby);
  return lobby;
}

function addPlayer(lobby, name, uid) {
  const p = {
    id: rid(8),
    token: rid(16),
    uid: uid || null,
    name: uniqueName(lobby, name),
    connected: false,
    ready: false,
    lastSeen: now()
  };
  lobby.players.push(p);
  if (!lobby.hostId) lobby.hostId = p.id;
  autoSuggest(lobby);
  return p;
}

function uniqueName(lobby, name) {
  let base = name || 'Névtelen';
  let out = base;
  let i = 2;
  while (lobby.players.some(p => p.name.toLowerCase() === out.toLowerCase())) out = base + ' ' + i++;
  return out;
}

function autoSuggest(lobby) {
  if (lobby.phase !== 'lobby') return;
  const mode = modeOf(lobby);
  // A létszámfüggő alapok akkor is frissülnek, ha a gazda már kézzel állított szerepeket.
  if (mode.onRoster) mode.onRoster(lobby);
  if (!lobby.settings.custom) lobby.settings.selected = mode.suggest(lobby);
}

function removePlayer(lobby, pid) {
  const i = lobby.players.findIndex(p => p.id === pid);
  if (i < 0) return;
  lobby.players.splice(i, 1);
  if (lobby.hostId === pid) {
    const next = lobby.players.find(p => p.connected) || lobby.players[0];
    lobby.hostId = next ? next.id : null;
  }
  autoSuggest(lobby);
}

/* -------------------------------------------------------------- időzítő */

// Az üresen álló szobák 6 óra után törlődnek (a játék léptetését a mód maga végzi).
setInterval(() => {
  const t = now();
  for (const [code, lobby] of lobbies) {
    const live = lobby.g && lobby.g.sockets && lobby.g.sockets.length;
    if (t - lobby.touched > LOBBY_TTL_MS && !live) lobbies.delete(code);
  }
}, 60000).unref();   // ne tartsa életben a folyamatot, ha csak modulként húzzák be

/* ------------------------------------------------------------- biztonság */

const SECURE_COOKIE = /^https:/.test(PUBLIC_URL);
/** Minden válaszra: ne lehessen keretbe tenni (clickjacking), ne találgassa a típust, ne szivárogjon a cím. */
function secHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  // https-en a böngésző fél évig csak https-en jön vissza (élesben a tanúsítványt az NPM megújítja).
  if (SECURE_COOKIE) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
}
/**
 * Tartalombiztonsági szabály a HTML-oldalakra: szkript csak a saját szerverről (beágyazott és idegen nem),
 * kapcsolat csak a saját szerverre. Ha valaki mégis HTML-t csempészne egy névbe vagy üzenetbe, az se fusson le.
 */
function csp(req) {
  const host = String(req.headers.host || '').replace(/[^a-zA-Z0-9.:\[\]-]/g, '');
  return ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "media-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'" + (host ? ' wss://' + host + ' ws://' + host : ''),
    "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');
}
/**
 * Más oldalról érkező kérés? A böngésző minden POST-hoz és WebSockethez elküldi az Origin fejlécet;
 * ha az nem a mi címünk, elutasítjuk (CSRF és idegen oldalról nyitott WebSocket ellen).
 */
function foreignOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;   // nem böngésző (pl. curl), vagy régi böngésző azonos oldalról
  try { return new URL(origin).host !== String(req.headers.host || ''); } catch (e) { return true; }
}

/* ------------------------------------------------------------------- API */

function sendJson(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  secHeaders(res);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': b.length,
    'Cache-Control': 'no-store'
  });
  res.end(b);
}

function readBody(req, cb) {
  let data = '';
  let tooBig = false;
  req.on('data', ch => {
    data += ch;
    if (data.length > 64 * 1024) { tooBig = true; req.destroy(); }
  });
  req.on('end', () => { if (!tooBig) { try { cb(JSON.parse(data || '{}')); } catch (e) { cb(null); } } });
}

function auth(body) {
  if (!body) return null;
  const lobby = lobbies.get(String(body.code || '').toUpperCase());
  if (!lobby) return null;
  const p = lobby.players.find(x => x.id === body.pid && x.token === body.token);
  return p ? { lobby, p } : null;
}

/* --------------------------------------------------------------- fiókok */

// https-en (pl. Cloudflare alagút mögött) a süti Secure; a helyi hálón (http) enélkül is be lehet lépni.
const viaHttps = req => SECURE_COOKIE || String((req && req.headers['x-forwarded-proto']) || '').split(',')[0].trim() === 'https';
function setSession(res, token, req) {
  const v = token ? encodeURIComponent(token) : '';
  const age = token ? 30 * 86400 : 0;
  res.setHeader('Set-Cookie', ACC.COOKIE + '=' + v + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (viaHttps(req) ? '; Secure' : ''));
}
const userOf = req => ACC.fromToken(accounts.cookieOf(req, ACC.COOKIE));

// Belépési kísérletek korlátja IP-nként (10 hibás próba után 5 perc szünet).
const loginFails = new Map();
// A játékos IP-je (a belépési és regisztrációs korláthoz).
// - Ha a kérés a gépről magáról jön (a cloudflared alagút): a CF-Connecting-IP (azt a Cloudflare írja felül).
// - TRUST_PROXY=1 (Docker-konténer egy nginx / Nginx Proxy Manager mögött): az X-Forwarded-For UTOLSÓ eleme.
//   Az nginx a látogató által küldött listához fűzi hozzá a valódi címet: az eleje hamisítható, a vége nem.
// - Különben a kapcsolat címe: a továbbító fejlécek ilyenkor nem számítanak, azt bárki küldhet.
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const ipOf = req => {
  const remote = String((req.socket && req.socket.remoteAddress) || '');
  if (TRUST_PROXY) return String(req.headers['x-forwarded-for'] || remote).split(',').pop().trim();
  if (LOOPBACK.has(remote)) return String(req.headers['cf-connecting-ip'] || remote).trim();
  return remote;
};
function throttled(req) {
  const f = loginFails.get(ipOf(req));
  return f && f.n >= 10 && f.until > now();
}
function failed(req) {
  const ip = ipOf(req), f = loginFails.get(ip) || { n: 0, until: 0 };
  if (f.until < now()) f.n = 0;
  f.n++; f.until = now() + 5 * 60e3;
  loginFails.set(ip, f);
}

// Kéréskorlát a fiókos műveletekre: fiókonként (vagy IP-nként) legfeljebb RATE_N kérés RATE_MS alatt.
const RATE_N = 12, RATE_MS = 4000;
const rates = new Map();
function limited(key) {
  const t = now(), r = rates.get(key) || { n: 0, at: t };
  if (t - r.at > RATE_MS) { r.n = 0; r.at = t; }
  r.n++;
  rates.set(key, r);
  if (rates.size > 5000) for (const [k, v] of rates) if (t - v.at > RATE_MS) rates.delete(k);
  return r.n > RATE_N;
}
// Szobanyitás: fiókonként 10 percenként legfeljebb ennyi (különben valaki a 500-as plafonig tölthetné a szervert).
const ROOMS_PER_10MIN = 10;
const roomMade = new Map();
function roomLimited(uid) {
  const t = now(), list = (roomMade.get(uid) || []).filter(x => t - x < 600e3);
  roomMade.set(uid, list);
  if (list.length >= ROOMS_PER_10MIN) return true;
  list.push(t);
  return false;
}
// Regisztráció: IP-nként óránként legfeljebb REG_PER_HOUR új fiók (a tesztekben nincs korlát).
const REG_PER_HOUR = Number(process.env.REG_PER_HOUR) || (require.main === module ? 6 : Infinity);
const regs = new Map();
function regLimited(req) {
  const ip = ipOf(req), t = now(), list = (regs.get(ip) || []).filter(x => t - x < 3600e3);
  regs.set(ip, list);
  if (list.length >= REG_PER_HOUR) return true;
  list.push(t);
  return false;
}

async function handleAccountApi(pathname, body, req, res) {
  if (pathname === '/api/register') {
    if (regLimited(req)) return sendJson(res, 429, { error: 'Innen most túl sok fiók készült. Próbáld később!' });
    const r = await ACC.register(body.name, body.pass);
    if (r.error) return sendJson(res, 400, { error: r.error });
    setSession(res, r.token, req);
    return sendJson(res, 200, { user: r.user });
  }
  if (pathname === '/api/login') {
    if (throttled(req)) return sendJson(res, 429, { error: 'Túl sok próbálkozás. Várj pár percet!' });
    const r = await ACC.login(body.name, body.pass);
    if (r.error) { failed(req); return sendJson(res, 401, { error: r.error }); }
    setSession(res, r.token, req);
    return sendJson(res, 200, { user: r.user });
  }
  if (pathname === '/api/logout') {
    ACC.logout(accounts.cookieOf(req, ACC.COOKIE));
    setSession(res, null, req);
    return sendJson(res, 200, { ok: true });
  }
  const user = userOf(req);
  if (!user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
  if (limited('u' + user.id)) return sendJson(res, 429, { error: 'Lassabban! Túl sok kérés.' });
  if (pathname === '/api/password') {
    const r = await ACC.changePassword(user.id, body.old, body.pass);
    if (r.error) return sendJson(res, 400, { error: r.error });
    setSession(res, r.token, req);
    return sendJson(res, 200, { user: r.user });
  }
  if (pathname === '/api/delete') {
    const r = await ACC.deleteAccount(user.id, body.pass);
    if (r.error) return sendJson(res, 400, { error: r.error });
    setSession(res, null, req);
    return sendJson(res, 200, { ok: true });
  }
  if (pathname === '/api/buy') {
    const r = ACC.buy(user.id, String(body.item || ''));
    return sendJson(res, r.error ? 400 : 200, r);
  }
  if (pathname === '/api/look') {
    const r = ACC.setLook(user.id, body.look || {});
    return sendJson(res, r.error ? 400 : 200, r);
  }
  if (pathname === '/api/egg') {
    const r = ACC.openEgg(user.id, String(body.egg || ''));
    return sendJson(res, r.error ? 400 : 200, r);
  }
  if (pathname === '/api/petname') {
    const r = ACC.setPetName(user.id, body.pet, body.name);
    return sendJson(res, r.error ? 400 : 200, r);
  }
  return null;
}

/* ---------------------------------------------------------------- admin */

// Játékosok kezelése (public/admin). Csak admin rangú fiók hívhatja; a rang az adatbázisban van (users.admin).
async function handleAdminApi(pathname, body, req, res) {
  const me = userOf(req);
  if (!me) return sendJson(res, 401, { error: 'Jelentkezz be!' });
  if (!me.admin) return sendJson(res, 403, { error: 'Ehhez admin rang kell.' });
  if (limited('a' + me.id)) return sendJson(res, 429, { error: 'Lassabban! Túl sok kérés.' });
  const op = pathname.slice('/api/admin/'.length);
  if (op === 'users') return sendJson(res, 200, ACC.adminList(body.q));

  const id = Number(body.id);
  const target = Number.isSafeInteger(id) ? ACC.byId(id) : null;
  if (!target) return sendJson(res, 404, { error: 'Nincs ilyen játékos.' });
  const done = () => sendJson(res, 200, { user: ACC.adminUser(id) });
  const log = what => console.log('[admin] ' + new Date().toISOString() + ' ' + me.name + ': ' + what + ' → ' + target.name + ' (#' + id + ')');

  if (op === 'ledger') return sendJson(res, 200, { ledger: ACC.ledgerOf(id) });
  if (op === 'gold') {
    const delta = Number(body.delta);
    if (!Number.isSafeInteger(delta) || !delta || Math.abs(delta) > 1e9) return sendJson(res, 400, { error: 'Egész számot adj meg (legfeljebb egymilliárd).' });
    if (!ACC.addGold(id, delta, 'admin: ' + me.name)) return sendJson(res, 400, { error: 'Nincs ennyi aranya (nem mehet mínuszba).' });
    log('arany ' + (delta > 0 ? '+' : '') + delta);
    return done();
  }
  if (op === 'pass') {
    const r = await ACC.adminSetPassword(id, body.pass);
    if (r.error) return sendJson(res, 400, { error: r.error });
    log('új jelszó');
    return done();
  }
  // A többi a saját fiókodon nem megy (ne zárhasd ki magad), admint pedig előbb le kell fokozni.
  if (id === me.id) return sendJson(res, 400, { error: 'Ezt a saját fiókodon nem teheted meg.' });
  if (op === 'role') {
    ACC.setAdmin(id, !!body.on);
    log(body.on ? 'admin rang' : 'admin rang elvéve');
    return done();
  }
  if (target.admin) return sendJson(res, 400, { error: 'Admint nem lehet kitiltani vagy törölni. Előbb vedd el a rangját!' });
  if (op === 'ban') {
    ACC.setBanned(id, !!body.on);
    if (body.on) kickFromHub(id);
    log(body.on ? 'kitiltás' : 'kitiltás feloldva');
    return done();
  }
  if (op === 'delete') {
    ACC.adminDelete(id);
    log('fiók törölve');
    return sendJson(res, 200, { ok: true });
  }
  return sendJson(res, 404, { error: 'Ismeretlen végpont.' });
}
/** A kitiltott nyitott fogadós kapcsolatait bontjuk (a munkamenetei már törlődtek, vissza nem tud jönni). */
function kickFromHub(uid) {
  const u = HUB._state.users.get(uid);
  if (u) for (const ws of [...u.socks]) ws.close(4001);
}

const ACCOUNT_API = ['/api/register', '/api/login', '/api/logout', '/api/buy', '/api/look', '/api/egg', '/api/petname', '/api/password', '/api/delete'];
function handleApi(pathname, body, res, req) {
  if (!body) return sendJson(res, 400, { error: 'Hibás kérés.' });
  if (ACCOUNT_API.includes(pathname) || pathname.startsWith('/api/admin/')) {
    const handle = ACCOUNT_API.includes(pathname) ? handleAccountApi : handleAdminApi;
    return handle(pathname, body, req, res).catch(e => {
      console.error('[fiók] ' + pathname + ': ' + (e && e.stack || e));
      if (!res.headersSent) sendJson(res, 500, { error: 'Szerverhiba, próbáld újra!' });
    });
  }
  // A 2D faluba csak fiókkal lehet belépni: a neved és a kinézeted a fiókodé.
  const user = req ? userOf(req) : null;

  if (pathname === '/api/create') {
    if (!user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
    if (roomLimited(user.id)) return sendJson(res, 429, { error: 'Túl sok új szoba. Várj pár percet!' });
    if (lobbies.size > MAX_LOBBIES) return sendJson(res, 503, { error: 'Túl sok aktív szoba, próbáld később.' });
    const lobby = newLobby(DEFAULT_MODE);
    lobbies.set(lobby.code, lobby);
    const p = addPlayer(lobby, user.name, user.id);
    return sendJson(res, 200, { code: lobby.code, pid: p.id, token: p.token });
  }

  if (pathname === '/api/join') {
    const code = String(body.code || '').toUpperCase().trim();
    if (!user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
    if (limited('u' + user.id)) return sendJson(res, 429, { error: 'Lassabban! Túl sok kérés.' });
    const lobby = lobbies.get(code);
    if (!lobby) return sendJson(res, 404, { error: 'Nincs ilyen szobakód.' });
    // Fiókkal ugyanaz a játékos marad, ha újra belép (másik eszközről is).
    const again = lobby.players.find(x => x.uid === user.id);
    if (again) return sendJson(res, 200, { code: lobby.code, pid: again.id, token: again.token });
    const name = user.name;
    const max = modeOf(lobby).meta.maxPlayers;
    // Futó játékba csak ott lehet belépni, ahol a mód engedi a nézőket (a következő körtől játszanak).
    const spectator = lobby.phase !== 'lobby';
    if (spectator && !modeOf(lobby).meta.spectators) return sendJson(res, 409, { error: 'Ebben a szobában már folyik a játék.' });
    if (lobby.players.length >= max + (spectator ? 6 : 0)) return sendJson(res, 409, { error: 'A szoba megtelt (max. ' + max + ' játékos).' });
    const p = addPlayer(lobby, name, user.id);
    if (spectator) p.spectator = true;
    return sendJson(res, 200, { code: lobby.code, pid: p.id, token: p.token, spectator: spectator || undefined });
  }

  // A játék minden más lépése a WebSocketen megy; ide csak a Kilépés gomb jön.
  if (pathname === '/api/action') {
    const a = auth(body);
    if (!a) return sendJson(res, 401, { error: 'Lejárt vagy érvénytelen munkamenet.' });
    if (body.type !== 'leave') return sendJson(res, 400, { error: 'Ismeretlen művelet.' });
    leaveLobby(a.lobby, a.p);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'Ismeretlen végpont.' });
}

/**
 * Kilépés: az előszobában kikerülsz a szobából. Futó játékból nem vesszük ki a játékost (a kilépése
 * megváltoztatná a győzelmi számítást) — a szerepe játékban marad, és bármikor visszatérhet.
 */
function leaveLobby(lobby, p) {
  lobby.touched = now();
  if (lobby.phase === 'lobby') removePlayer(lobby, p.id);
  else p.connected = false;
}

/* ---------------------------------------------------------------- statikus */

// Tömörítés (az előtte álló nginx nem tömörít): a szöveges fájlokat Brotlival vagy gzippel küldjük,
// és a tömörített változatot megjegyezzük, amíg a fájl nem változik.
const zlib = require('zlib');
const COMPRESS_EXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.xml', '.txt', '.webmanifest']);
const packed = new Map();   // fájl → { mtime, raw, br, gz }
// Képek, betűk: a böngésző egy napig (betűknél egy évig) kérdezés nélkül használhatja; minden más mindig ellenőriz.
const CACHE_OF = ext => ext === '.woff2' ? 'public, max-age=31536000, immutable'
  : ['.png', '.jpg', '.webp', '.ico', '.svg'].includes(ext) ? 'public, max-age=86400' : 'no-cache';

function serveStatic(pathname, res, req) {
  let rel;
  // Egy hibás %-kódolás (pl. /%E0%A4%A) kivételt dob — kezeletlenül az egész szervert ledöntené.
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400).end('Hibás cím'); return; }
  if (rel === '/' || rel === '') rel = '/index.html';
  else if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403).end('Tilos'); return; }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) {
      // Mappa perjel nélkül (pl. /falu): a relatív hivatkozások miatt átirányítjuk /falu/-ra.
      res.writeHead(301, { Location: pathname + '/' }).end();
      return;
    }
    if (err || !st.isFile()) {
      secHeaders(res);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' });
      res.end('Nincs ilyen oldal');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const ae = String(req.headers['accept-encoding'] || '');
    const enc = !COMPRESS_EXT.has(ext) ? null : /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : null;
    const etag = '"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + (enc ? '-' + enc : '') + '"';
    secHeaders(res);
    if (ext === '.html') res.setHeader('Content-Security-Policy', csp(req));
    const head = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': CACHE_OF(ext), ETag: etag };
    if (COMPRESS_EXT.has(ext)) head.Vary = 'Accept-Encoding';
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head).end(); return; }
    const send = body => {
      if (enc) head['Content-Encoding'] = enc;
      head['Content-Length'] = body.length;
      res.writeHead(200, head);
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    let p = packed.get(file);
    if (p && p.mtime === st.mtimeMs) {
      if (!enc) return send(p.raw);
      if (p[enc]) return send(p[enc]);
    }
    fs.readFile(file, (err2, buf) => {
      if (err2) { res.writeHead(404).end(); return; }
      if (PUBLIC_URL && REWRITE_EXT.includes(ext)) {
        buf = Buffer.from(buf.toString('utf8').split(PLACEHOLDER_URL).join(PUBLIC_URL), 'utf8');
      }
      if (!COMPRESS_EXT.has(ext)) return send(buf);
      if (!p || p.mtime !== st.mtimeMs) { p = { mtime: st.mtimeMs, raw: buf }; packed.set(file, p); }
      if (!enc) return send(p.raw);
      const done = (e, out) => { if (e) { delete head.Vary; return send(p.raw); } p[enc] = out; send(out); };
      if (enc === 'br') zlib.brotliCompress(p.raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }, done);
      else zlib.gzip(p.raw, { level: 9 }, done);
    });
  });
}

/* ------------------------------------------------------------------ szerver */

const server = http.createServer((req, res) => {
  // A Host fejlécet a kliens küldi; egy hibás érték se dönthesse le a szervert.
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400).end(); return; }

  if (url.pathname === '/api/whoami') return sendJson(res, 200, { app: 'verfarkas', instance: INSTANCE });
  // Egy cím, egy oldal (a keresőknek): a www-s cím és az /index.html a fő címre irányít.
  const host = String(req.headers.host || '');
  if (PUBLIC_URL && /^www\./i.test(host) && host.replace(/^www\./i, '').toLowerCase() === new URL(PUBLIC_URL).host) {
    res.writeHead(301, { Location: PUBLIC_URL + url.pathname + url.search }).end(); return;
  }
  if (url.pathname === '/index.html') { res.writeHead(301, { Location: '/' + url.search }).end(); return; }
  if (url.pathname === '/api/me') {
    const user = userOf(req);
    return user ? sendJson(res, 200, { user }) : sendJson(res, 401, { error: 'Nem vagy bejelentkezve.' });
  }

  // Dicsőségfal és profilok (bejelentkezve)
  if (url.pathname === '/api/top' || url.pathname === '/api/profile') {
    const user = userOf(req);
    if (!user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
    if (limited('u' + user.id)) return sendJson(res, 429, { error: 'Lassabban! Túl sok kérés.' });
    if (url.pathname === '/api/top') {
      const list = ACC.leaderboard(url.searchParams.get('cat') || 'level', 10);
      return list ? sendJson(res, 200, { list }) : sendJson(res, 400, { error: 'Nincs ilyen kategória.' });
    }
    const p = ACC.profileByName(url.searchParams.get('name') || user.name);
    return p ? sendJson(res, 200, { profile: p }) : sendJson(res, 404, { error: 'Nincs ilyen játékos.' });
  }

  if (url.pathname === '/api/modes') {
    return sendJson(res, 200, { modes: Object.keys(MODES).map(k => MODES[k].meta) });
  }

  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    if (foreignOrigin(req)) return sendJson(res, 403, { error: 'Idegen oldalról érkező kérés.' });
    return readBody(req, body => handleApi(url.pathname, body, res, req));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  return serveStatic(url.pathname, res, req);
});

/* Valós idejű csatorna a 2D falu módhoz. Ugyanazzal a szobakód + token
   párossal azonosít, mint az SSE. */
require('./ws-lite.js').attach(server, '/ws', (ws, url, req) => {
  if (foreignOrigin(req)) { ws.close(4003); return; }
  const a = auth({
    code: url.searchParams.get('code'),
    pid: url.searchParams.get('pid'),
    token: url.searchParams.get('token')
  });
  if (!a || !modeOf(a.lobby).connect) { ws.close(4001); return; }
  modeOf(a.lobby).connect(a.lobby, a.p, ws);
});

/* A Holdkóros Fogadó (a belépés utáni közös tér): jelenlét, csapatok, párosítás. A sütiből azonosít. */
const HUB = require('./hub.js').create({ ACC, FALU: require('./public/falu/world.js'), newLobby, addPlayer, lobbies, maxLobbies: MAX_LOBBIES, addBot: lobby => MODES.falu.addBot(lobby), variants: () => MODES.falu.variants() });
require('./ws-lite.js').attach(server, '/hub', (ws, url, req) => {
  if (foreignOrigin(req)) { ws.close(4003); return; }
  const user = userOf(req);
  if (!user) { ws.close(4001); return; }
  HUB.connect(ws, req, user);
});

// Tesztelhetőség: a szabálylogika közvetlenül is behúzható.
module.exports = { lobbies, MODES, makeLobby: newLobby, addPlayer, handleApi, ACC, HUB };

if (require.main !== module) return;

// Egy szoba hibája ne vigye le az egész szervert (a többi játék fusson tovább): naplózzuk, és megyünk tovább.
process.on('uncaughtException', e => console.error('[hiba] ' + new Date().toISOString() + ' ' + (e && e.stack || e)));
process.on('unhandledRejection', e => console.error('[hiba] ' + new Date().toISOString() + ' ' + (e && e.stack || e)));

/* ------------------------------------------------------------------ mentés */

// A szobák lemezre kerülnek, így egy újraindítás után a játékok ott folytatódnak, ahol abbamaradtak.
const persist = require('./persist.js').create({
  file: process.env.DATA_FILE || path.join(DATA_DIR, 'szobak.json'),
  lobbies,
  // Ami már nem létező módban (pl. a régi kártyás játékban) mentődött, az nem töltődik vissza.
  modeOf: lobby => MODES[lobby.mode] || null,
  log: m => console.log('  ' + m)
});
const restored = persist.load();
setInterval(persist.save, 5000).unref();
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    persist.save();
    console.log('\n  💾 Szobák elmentve. Viszlát!\n');
    process.exit(0);
  });
}

/**
 * Windowson előfordul, hogy két folyamat is rá tud kötni ugyanarra a portra:
 * a bind sikeres, de a kéréseket a másik alkalmazás nyeli el. Ilyenkor a
 * böngészőben csendben egy idegen oldal jelenik meg. Ezt itt lelepleztük.
 */
function selfCheck(done) {
  const req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/whoami', timeout: 3000 }, res => {
    let b = '';
    res.on('data', c => b += c);
    res.on('end', () => {
      let j = null;
      try { j = JSON.parse(b); } catch (e) { /* nem a mi válaszunk */ }
      done(!!(j && j.instance === INSTANCE));
    });
  });
  req.on('timeout', () => { req.destroy(); done(false); });
  req.on('error', () => done(false));
}

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error('\n  ⛔  A ' + PORT + '-es port már foglalt.');
    console.error('      Indítsd másik porton, például:  PORT=4700 node server.js');
    console.error('      (PowerShellben:  $env:PORT=4700; node server.js)\n');
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, () => {
  const addrs = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) addrs.push(i.address);
  }
  selfCheck(ok => {
    console.log('');
    if (!ok) {
      console.log('  ⚠️  FIGYELEM: a ' + PORT + '-es porton egy MÁSIK alkalmazás válaszol!');
      console.log('  ─────────────────────────────────────────────────────');
      console.log('   A szerver elindult, de a böngésző nem hozzá fog kapcsolódni,');
      console.log('   hanem ahhoz a programhoz, ami már ezt a portot használja.');
      console.log('   Indítsd újra másik porton, például:');
      console.log('      PowerShell:  $env:PORT=4700; node server.js');
      console.log('      cmd:         set PORT=4700 && node server.js');
      console.log('');
      return;
    }
    console.log('  🐺  Vérfarkas: A holdkóros falu — szerver elindult');
    console.log('  ─────────────────────────────────────────────────────');
    console.log('   Ezen a gépen:  http://localhost:' + PORT);
    addrs.forEach(a => console.log('   Helyi hálón:   http://' + a + ':' + PORT));
    console.log('');
    console.log('   A barátaid a helyi hálós címet nyissák meg, majd írják be a szobakódot.');
    if (restored) console.log('   💾 ' + restored + ' mentett szoba visszatöltve — a játékosok automatikusan visszatérnek.');
    console.log('   Leállítás: Ctrl+C');
    console.log('');
  });
});
