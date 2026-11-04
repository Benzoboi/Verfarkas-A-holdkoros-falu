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

const { now, rid, rnd, clamp, cleanName } = require('./util.js');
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
  '.jpg': 'image/jpeg'
};

/**
 * A publikus cím. A HTML-ben, a sitemapben és a manifestben a `verfarkas.hu`
 * helyőrző szerepel; ha PUBLIC_URL be van állítva, kiszolgáláskor arra cseréljük.
 * Így ugyanaz a forrás működik helyi hálón és éles domainen is.
 */
const PLACEHOLDER_URL = 'https://verfarkas.hu';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const REWRITE_EXT = ['.html', '.xml', '.txt', '.webmanifest'];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOBBY_TTL_MS = 6 * 60 * 60 * 1000;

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
    clients: [],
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

/* ------------------------------------------------------------------- SSE */

function push(lobby) {
  lobby.touched = now();
  for (const c of lobby.clients.slice()) {
    let payload;
    try {
      payload = JSON.stringify(viewFor(lobby, c.pid));
    } catch (e) {
      // Nezetepitesi hiba: nem nyeljuk el csendben, mert kliensek esnenek ki tole.
      console.error('[' + lobby.code + '] nezethiba (' + lobby.mode + '/' + lobby.phase + '): ' + e.message);
      continue;
    }
    // A write() egy lezárt válaszon NEM dob kivételt, hanem aszinkron 'error'
    // eseményt vált ki — ami kezeletlenül ledöntené az egész szervert.
    if (c.res.writableEnded || c.res.destroyed) { dropClient(lobby, c); continue; }
    try {
      c.res.write('data: ' + payload + '\n\n');
    } catch (e) {
      dropClient(lobby, c);
    }
  }
}

/** Lezárja egy játékos SSE-kapcsolatait — a listából ELŐBB vesszük ki, mint hogy lezárnánk. */
function closeClientsOf(lobby, pid) {
  for (const c of lobby.clients.filter(x => x.pid === pid)) {
    dropClient(lobby, c);
    try { c.res.end(); } catch (e) { /* már lezárt */ }
  }
}

function dropClient(lobby, c) {
  const i = lobby.clients.indexOf(c);
  if (i >= 0) lobby.clients.splice(i, 1);
  const p = lobby.players.find(x => x.id === c.pid);
  if (p && !lobby.clients.some(x => x.pid === c.pid)) p.connected = false;
}

/* ---------------------------------------------------------------- nézetek */

function publicPlayers(lobby) {
  return lobby.players.map(p => ({
    id: p.id,
    name: p.name,
    connected: p.connected,
    isHost: p.id === lobby.hostId,
    ready: !!p.ready,
    voted: lobby.phase === 'vote' ? lobby.votes[p.id] != null : false
  }));
}

function viewFor(lobby, pid) {
  const me = lobby.players.find(p => p.id === pid) || null;
  const v = {
    code: lobby.code,
    mode: lobby.mode,
    modeMeta: modeOf(lobby).meta,
    phase: lobby.phase,
    hostId: lobby.hostId,
    round: lobby.round,
    you: me ? { id: me.id, name: me.name, isHost: me.id === lobby.hostId } : null,
    players: publicPlayers(lobby),
    settings: lobby.settings,
    chat: lobby.chat.slice(-100),
    serverTime: now(),
    deadline: lobby.deadline || 0,
    myReady: me ? !!me.ready : false,
    readyCount: lobby.players.filter(p => p.ready).length
  };

  modeOf(lobby).view(lobby, pid, v);
  return v;
}


/* -------------------------------------------------------------- időzítő */

setInterval(() => {
  const t = now();
  for (const [code, lobby] of lobbies) {
    if (t - lobby.touched > LOBBY_TTL_MS && !lobby.clients.length) { lobbies.delete(code); continue; }
    const changed = lobby.phase !== 'lobby' && modeOf(lobby).tick(lobby, t);

    if (changed) push(lobby);
    else if (lobby.clients.length && t - (lobby.lastPing || 0) > 15000) {
      lobby.lastPing = t;
      for (const c of lobby.clients.slice()) {
        if (c.res.writableEnded || c.res.destroyed) { dropClient(lobby, c); continue; }
        try { c.res.write('data: {"ping":1}\n\n'); } catch (e) { dropClient(lobby, c); }
      }
    }
  }
}, 400).unref();   // ne tartsa életben a folyamatot, ha csak modulként húzzák be

/* ------------------------------------------------------------------- API */

function sendJson(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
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

const SECURE_COOKIE = /^https:/.test(PUBLIC_URL);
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

const ACCOUNT_API = ['/api/register', '/api/login', '/api/logout', '/api/buy', '/api/look', '/api/egg', '/api/petname', '/api/password', '/api/delete'];
function handleApi(pathname, body, res, req) {
  if (!body) return sendJson(res, 400, { error: 'Hibás kérés.' });
  if (ACCOUNT_API.includes(pathname)) {
    return handleAccountApi(pathname, body, req, res).catch(e => {
      console.error('[fiók] ' + pathname + ': ' + (e && e.stack || e));
      if (!res.headersSent) sendJson(res, 500, { error: 'Szerverhiba, próbáld újra!' });
    });
  }
  // A 2D faluba csak fiókkal lehet belépni: a neved és a kinézeted a fiókodé.
  const user = req ? userOf(req) : null;

  if (pathname === '/api/create') {
    const falu = body.mode === 'falu';
    if (falu && !user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
    const name = falu ? user.name : cleanName(body.name);
    if (!name) return sendJson(res, 400, { error: 'Adj meg egy nevet!' });
    if (lobbies.size > 500) return sendJson(res, 503, { error: 'Túl sok aktív szoba, próbáld később.' });
    const lobby = newLobby(body.mode);
    lobbies.set(lobby.code, lobby);
    const p = addPlayer(lobby, name, falu ? user.id : null);
    return sendJson(res, 200, { code: lobby.code, pid: p.id, token: p.token });
  }

  if (pathname === '/api/join') {
    const code = String(body.code || '').toUpperCase().trim();
    const lobby = lobbies.get(code);
    if (!lobby) return sendJson(res, 404, { error: 'Nincs ilyen szobakód.' });
    const falu = lobby.mode === 'falu';
    if (falu && !user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
    // Fiókkal ugyanaz a játékos marad, ha újra belép (másik eszközről is).
    if (falu) {
      const again = lobby.players.find(x => x.uid === user.id);
      if (again) return sendJson(res, 200, { code: lobby.code, pid: again.id, token: again.token });
    }
    const name = falu ? user.name : cleanName(body.name);
    if (!name) return sendJson(res, 400, { error: 'Adj meg egy nevet!' });
    const max = modeOf(lobby).meta.maxPlayers;
    // Futó játékba csak ott lehet belépni, ahol a mód engedi a nézőket (a következő körtől játszanak).
    const spectator = lobby.phase !== 'lobby';
    if (spectator && !modeOf(lobby).meta.spectators) return sendJson(res, 409, { error: 'Ebben a szobában már folyik a játék.' });
    if (lobby.players.length >= max + (spectator ? 6 : 0)) return sendJson(res, 409, { error: 'A szoba megtelt (max. ' + max + ' játékos).' });
    const p = addPlayer(lobby, name, falu ? user.id : null);
    if (spectator) {
      p.spectator = true;
      lobby.chat.push({ id: rid(4), sys: true, text: p.name + ' nézőként csatlakozott.', at: now() });
      return sendJson(res, 200, { code: lobby.code, pid: p.id, token: p.token, spectator: true });
    }
    lobby.chat.push({ id: rid(4), sys: true, text: p.name + ' csatlakozott.', at: now() });
    push(lobby);
    return sendJson(res, 200, { code: lobby.code, pid: p.id, token: p.token });
  }

  if (pathname === '/api/action') {
    const a = auth(body);
    if (!a) return sendJson(res, 401, { error: 'Lejárt vagy érvénytelen munkamenet.' });
    const err = handleAction(a.lobby, a.p, String(body.type || ''), body.payload || {});
    push(a.lobby);
    if (err) return sendJson(res, 400, { error: err });
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'Ismeretlen végpont.' });
}

function handleAction(lobby, p, type, payload) {
  const isHost = p.id === lobby.hostId;
  const mode = modeOf(lobby);
  lobby.touched = now();

  switch (type) {
    case 'suggestRoles': {
      if (!isHost) return 'Csak a szobagazda állíthatja be a szerepeket.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem módosítható.';
      lobby.settings.selected = mode.suggest(lobby);
      lobby.settings.custom = false;
      return null;
    }

    case 'setMode': {
      if (!isHost) return 'Csak a szobagazda válthat játékmódot.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem váltható a mód.';
      if (!MODES[payload.mode]) return 'Ismeretlen játékmód.';
      if (payload.mode !== lobby.mode) {
        lobby.mode = payload.mode;
        lobby.settings = MODES[lobby.mode].defaultSettings();
        MODES[lobby.mode].reset(lobby);
        autoSuggest(lobby);
        lobby.chat.push({ id: rid(4), sys: true, text: 'Játékmód: ' + MODES[lobby.mode].meta.name, at: now() });
      }
      return null;
    }


    case 'kick': {
      if (!isHost) return 'Csak a szobagazda dobhat ki játékost.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem lehet kidobni senkit.';
      if (payload.pid === lobby.hostId) return 'Magadat nem dobhatod ki.';
      const victim = lobby.players.find(x => x.id === payload.pid);
      if (victim) {
        lobby.chat.push({ id: rid(4), sys: true, text: victim.name + ' kikerült a szobából.', at: now() });
        closeClientsOf(lobby, victim.id);
        removePlayer(lobby, victim.id);
      }
      return null;
    }

    case 'rename': {
      if (lobby.phase !== 'lobby') return 'Játék közben nem módosítható a név.';
      const n = cleanName(payload.name);
      if (!n) return 'Adj meg egy nevet!';
      const old = p.name;
      p.name = uniqueName(lobby, n);
      if (old !== p.name) lobby.chat.push({ id: rid(4), sys: true, text: old + ' új neve: ' + p.name, at: now() });
      return null;
    }






    case 'chat': {
      if (!mode.chatAllowed(lobby, p)) return 'Most nem szólhatsz hozzá.';
      const text = String(payload.text || '').trim().slice(0, 300);
      if (!text) return null;
      lobby.chat.push({ id: rid(4), from: p.name, pid: p.id, text, at: now() });
      if (lobby.chat.length > 300) lobby.chat.splice(0, lobby.chat.length - 300);
      return null;
    }

    case 'restart': {
      if (!isHost) return 'Csak a szobagazda indíthat új kört.';
      mode.reset(lobby);
      autoSuggest(lobby);
      lobby.chat.push({ id: rid(4), sys: true, text: '🔄 Új kör — a szobagazda újraosztja a lapokat.', at: now() });
      return null;
    }

    case 'leave': {
      // Futó játékból nem vesszük ki a játékost: a kilépése megváltoztatná a
      // győzelmi számítást (egy távozó farkassal a falu azonnal nyerne). Csak
      // bontjuk a kapcsolatát — a lépései időkorlát után kimaradnak, és bármikor
      // visszatérhet. Kivenni csak az előszobában lehet.
      closeClientsOf(lobby, p.id);
      if (lobby.phase === 'lobby') {
        lobby.chat.push({ id: rid(4), sys: true, text: p.name + ' elhagyta a szobát.', at: now() });
        removePlayer(lobby, p.id);
      } else {
        p.connected = false;
        lobby.chat.push({ id: rid(4), sys: true, text: p.name + ' lelépett — a szerepe játékban marad.', at: now() });
      }
      return null;
    }

    default: {
      const r = mode.action(lobby, p, type, payload, isHost);
      return r === undefined ? 'Ismeretlen művelet.' : r;
    }
  }
}

/* ---------------------------------------------------------------- statikus */

function serveStatic(pathname, res) {
  let rel;
  // Egy hibás %-kódolás (pl. /%E0%A4%A) kivételt dob — kezeletlenül az egész szervert ledöntené.
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400).end('Hibás cím'); return; }
  if (rel === '/' || rel === '') rel = '/index.html';
  else if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(PUBLIC_DIR, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403).end('Tilos'); return; }
  fs.readFile(file, (err, buf) => {
    if (err && err.code === 'EISDIR') {
      // Mappa perjel nélkül (pl. /falu): a relatív hivatkozások miatt átirányítjuk /falu/-ra.
      res.writeHead(301, { Location: pathname + '/' }).end();
      return;
    }
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Nincs ilyen oldal');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    if (PUBLIC_URL && REWRITE_EXT.includes(ext)) {
      buf = Buffer.from(buf.toString('utf8').split(PLACEHOLDER_URL).join(PUBLIC_URL), 'utf8');
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.woff2' ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(buf);
  });
}

/* ------------------------------------------------------------------ szerver */

const server = http.createServer((req, res) => {
  // A Host fejlécet a kliens küldi; egy hibás érték se dönthesse le a szervert.
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400).end(); return; }

  if (url.pathname === '/api/whoami') return sendJson(res, 200, { app: 'verfarkas', instance: INSTANCE });
  // A főoldal maga a 2D falu (a régi kártyás változat kikerült).
  if (url.pathname === '/' || url.pathname === '/index.html') { res.writeHead(302, { Location: '/falu/' + url.search }).end(); return; }
  if (url.pathname === '/api/me') {
    const user = userOf(req);
    return user ? sendJson(res, 200, { user }) : sendJson(res, 401, { error: 'Nem vagy bejelentkezve.' });
  }

  // Dicsőségfal és profilok (bejelentkezve)
  if (url.pathname === '/api/top' || url.pathname === '/api/profile') {
    const user = userOf(req);
    if (!user) return sendJson(res, 401, { error: 'Jelentkezz be!' });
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

  if (url.pathname === '/api/events') {
    const code = String(url.searchParams.get('code') || '').toUpperCase();
    const pid = url.searchParams.get('pid');
    const token = url.searchParams.get('token');
    const a = auth({ code, pid, token });
    if (!a) { res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('unauthorized'); return; }
    const { lobby, p } = a;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write('retry: 2000\n\n');

    const client = { pid: p.id, res };
    // Egy megszakadt kapcsolat hibája sosem dönthet le mindenki más játékát.
    res.on('error', () => dropClient(lobby, client));
    req.on('error', () => dropClient(lobby, client));
    lobby.clients.push(client);
    p.connected = true;
    p.lastSeen = now();
    push(lobby);

    req.on('close', () => {
      dropClient(lobby, client);
      push(lobby);
    });
    return;
  }

  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    return readBody(req, body => handleApi(url.pathname, body, res, req));
  }
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }
  return serveStatic(url.pathname, res);
});

/* Valós idejű csatorna a 2D falu módhoz. Ugyanazzal a szobakód + token
   párossal azonosít, mint az SSE. */
require('./ws-lite.js').attach(server, '/ws', (ws, url) => {
  const a = auth({
    code: url.searchParams.get('code'),
    pid: url.searchParams.get('pid'),
    token: url.searchParams.get('token')
  });
  if (!a || !modeOf(a.lobby).connect) { ws.close(4001); return; }
  modeOf(a.lobby).connect(a.lobby, a.p, ws);
});

/* A Holdkóros Fogadó (a belépés utáni közös tér): jelenlét, csapatok, párosítás. A sütiből azonosít. */
const HUB = require('./hub.js').create({ ACC, FALU: require('./public/falu/world.js'), newLobby, addPlayer, lobbies, addBot: lobby => MODES.falu.addBot(lobby), variants: () => MODES.falu.variants() });
require('./ws-lite.js').attach(server, '/hub', (ws, url, req) => {
  const user = userOf(req);
  if (!user) { ws.close(4001); return; }
  HUB.connect(ws, req, user);
});

// Tesztelhetőség: a szabálylogika közvetlenül is behúzható.
module.exports = { lobbies, MODES, viewFor, makeLobby: newLobby, addPlayer, handleAction, handleApi, ACC, HUB };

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
