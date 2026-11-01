'use strict';
/**
 * 2D falu mód — bejárható falu, ahol a Vérfarkas szerepei térben működnek.
 *
 *   előszoba  → a játékosok sétálnak, szerkesztik a karakterüket, a gazda összeállítja a szerepeket
 *   játék     → nappal (feladatok, beszélgetés) → szavazás a főtéren → éjszaka (vadászat) → hajnal …
 *   vége      → mindenki látja a szerepeket, a gazda visszaviheti a társaságot az előszobába
 *
 * A mozgást a kliens számolja (hogy azonnal reagáljon), de a szerver minden lépést
 * ellenőriz. Minden képesség a szerveren dől el: a kliens csak gombnyomást küld, a
 * szerver mondja meg, mit lehet ott épp csinálni. Éjszaka a szerver csak azt küldi
 * el, amit az adott játékos tényleg láthat, és a farkasalakot névtelenül.
 */
const FALU = require('./public/falu/world.js');
const FR = require('./public/falu/roles-falu.js');
const NEEDS = require('./falu-needs.js');
const { now, shuffle, pick, cleanName } = require('./util.js');

const T = FALU.TILE;
/** A szoba térképe (a gazda választja az előszobában). */
// A falu világa: a térkép, annyi lakóházzal, ahányan játszanak (4–12).
const WD = lobby => FALU.get(lobby.settings.map, lobby.settings.houses);
// Középületek: templom, istálló, bánya — nincs gazdájuk, nem zárhatók, éjjel zárva.
const PUBLIC_NAMES = { church: 'A templom', stable: 'Az istálló', mine: 'A bánya' };
const isPublic = h => !!PUBLIC_NAMES[h.kind];
const TICK_MS = 50;
const MAX_MSG_PER_SEC = 40;
const SAY_COOLDOWN_MS = 700;
const MOVE_BUDGET_SEC = 0.35;

// Látás éjjel
const NIGHT_SEE = 4.5 * T;
const WOLF_SEE = 6.5 * T;
const SCENT = 10 * T;
const GIRL_SEE = 9 * T;
const LAMP_LIGHT = 3 * T;
const LAMP_SEE = 14 * T;

// Hatótávok
const DOOR_REACH = 18;
const TOUCH = 20;
const NOISE_RANGE = 12 * T;

// Időzítések
const FIRST_DAY_MAX_MS = 90 * 1000;
const DYING_MS = 20 * 1000;
const TRANSFORM_MS = 3000;
const BREAK_MS = 12000;
const PLANK_MS = 4000;
const LOCKPICK_MS = 8000;
const SEER_MS = 4000;
const BARRICADE_MS = 3000;
const SHOT_MS = 10000;
const WOLF_SPEED = 1.35;
// Ennyi ideig várunk az eltűnt gazdára (egy oldalfrissítés ne vegye el tőle), aztán más veszi át.
const HOST_GRACE_MS = 15000;

const meta = {
  key: 'falu',
  name: 'Falu (2D)',
  tagline: 'Bejárható falu: nappal nyomoztok, éjjel a farkas vadászik.',
  emoji: '🏘️',
  minPlayers: FR.MIN_PLAYERS,
  maxPlayers: FR.MAX_PLAYERS,
  lengthHint: '20-40 perc',
  spectators: true,   // futó játékba nézőként be lehet lépni
  players: FR.MIN_PLAYERS + '-' + FR.MAX_PLAYERS + ' fő'
};

/** Lobbik, ahol most van élő kapcsolat — csak ezeket léptetjük. */
const live = new Set();

/* ================================================================ mód-felület */

/* Előbeállítások: az egyszerű az első játékhoz, a teljes mindent tartalmaz. */
const PRESETS = {
  simple: { needs: 0, needsAll: false, sleep: false, events: false, jobs: true, taskWin: true, nightTasks: false, corpses: 'icon' },
  normal: { needs: 2, needsAll: false, sleep: false, events: true, jobs: true, taskWin: true, nightTasks: false, corpses: 'inspect' },
  full:   { needs: 2, needsAll: true, sleep: true, events: true, jobs: true, taskWin: true, nightTasks: true, corpses: 'inspect' }
};
/** Melyik előbeállításnak felel meg a mostani (vagy 'custom'). */
const presetOf = s => Object.keys(PRESETS).find(k => Object.entries(PRESETS[k]).every(([o, v]) => s[o] === v)) || 'custom';
/** Ajánlott szereposztás: egyszerű módban csak a könnyű szerepekkel. */
const recFor = (lobby, n) => FR.recommend(n == null ? lobby.players.length : n, lobby.settings.preset === 'simple');

function defaultSettings() {
  return {
    custom: false,
    preset: 'simple',
    ...PRESETS.simple,
    selected: FR.recommend(FR.MIN_PLAYERS, true),
    daySec: Number(process.env.FALU_DAY_SEC) || 150,
    voteSec: Number(process.env.FALU_VOTE_SEC) || 45,
    nightSec: Number(process.env.FALU_NIGHT_SEC) || 90,
    drunkWobble: true,
    firstDayVote: false,
    // needs: éhség (+víz/meleg/olaj, ha needsAll): 0 ki, 1 laza, 2 normál, 3 kemény; sleep: alvás
    wolfName: 'hidden', // farkasalak neve: hidden | close | always
    collide: true,      // a játékosok nem léphetnek egymásba
    // corpses: 'icon' (látszik a halál oka) | 'inspect' (meg kell vizsgálni); nightTasks: éjjeli ✦ feladatok
    map: FALU.DEFAULT_MAP,
    // events: telihold, vihar…; jobs: nappali munkák; taskWin: 3 teli nap = a falu nyer
  };
}

function suggest(lobby) { return recFor(lobby); }

function reset(lobby) {
  lobby.phase = 'lobby';
  if (!lobby.g || !lobby.g.avatars) {
    lobby.g = { avatars: {}, sockets: [], dirty: true, clock: null, lit: '', rosterKey: '', game: null };
    return;
  }
  const g = lobby.g;
  g.game = null;
  g.clock = null;
  for (const p of lobby.players) p.spectator = false;
  for (const a of Object.values(g.avatars)) { resetAvatar(a); a.spectator = false; }
  g.dirty = true;
}

function resetAvatar(a) {
  Object.assign(a, {
    alive: true, wolfForm: false, transformUntil: 0, dyingUntil: 0, stunUntil: 0,
    peek: false, hold: null, fakeUntil: 0, lastPrint: null, hintKey: '', sleeping: false, sleepUntil: 0
  });
  a.home = a.baseHome;
}

/** Mentésből visszatöltés után: élő kapcsolat nincs, az időzítőket eltoljuk a kiesett idővel. */
function restore(lobby, delta) {
  const g = lobby.g;
  if (!g || !g.avatars) return reset(lobby);
  g.sockets = [];
  g.dirty = true; g.rosterKey = ''; g.lit = ''; g.fires = ''; g.needsAt = 0;
  const shift = v => (v ? v + delta : 0);
  for (const a of Object.values(g.avatars)) {
    a.hold = null;
    a.fishing = null;
    a.moving = false;
    a.budget = 0;
    a.lastMove = now();
    a.dyingUntil = shift(a.dyingUntil);
    a.stunUntil = shift(a.stunUntil);
    a.transformUntil = 0;
    a.fakeUntil = shift(a.fakeUntil);
  }
  if (g.clock) { g.clock.start += delta; g.clock.end += delta; }
  if (g.game && g.game.pendingShot) g.game.pendingShot.until += delta;
}

function tick() { return false; }
function view(lobby, pid, v) { v.falu = true; }
function action() { return undefined; }
function chatAllowed() { return true; }

/* ================================================================== segédek */

const G = lobby => lobby.g;
const GAME = lobby => lobby.g.game;
const nameOf = (lobby, pid) => { const p = lobby.players.find(x => x.id === pid); return p ? p.name : '???'; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const phaseOf = lobby => (lobby.g.clock ? lobby.g.clock.phase : null);
const isNight = lobby => phaseOf(lobby) === 'night';
const isDaytime = lobby => phaseOf(lobby) === 'day' || phaseOf(lobby) === 'vote';
const roleOf = (lobby, pid) => (GAME(lobby) ? GAME(lobby).roles[pid] : null);
/** Amit a játékos a képességeihez használ: a részeges nem tudja, mi lett, ezért falusiként játszik. */
const abilityOf = (lobby, pid) => (GAME(lobby) && GAME(lobby).drunk.has(pid) ? 'villager' : roleOf(lobby, pid));
const isWolf = (lobby, pid) => roleOf(lobby, pid) === 'werewolf';
const roleLabel = r => FR.ROLES[r].emoji + ' ' + FR.ROLES[r].name;

function send(ws, msg) { ws.send(JSON.stringify(msg)); }

/** Amit a szükséglet-modul (falu-needs.js) használhat ebből a fájlból. */
function needsCtx(lobby) {
  if (!lobby.g.needsCtx) {
    Object.defineProperty(lobby.g, 'needsCtx', {
      enumerable: false,   // ne kerüljön a mentésbe
      value: {
        isWolf: pid => isWolf(lobby, pid),
        isNight: () => isNight(lobby),
        get world() { return WD(lobby); },
        fx: (k, x, y, area, o) => fx(lobby, k, x, y, area, o),
        toast: (pid, text) => toast(lobby, pid, text),
        send: (pid, msg) => sendTo(lobby, pid, msg),
        die: (pid, cause) => die(lobby, pid, cause),
        livingNear: (a, d, pred) => livingNear(lobby, a, d, pred),
        nameOf: pid => nameOf(lobby, pid)
      }
    });
  }
  return lobby.g.needsCtx;
}

function broadcast(lobby, msg) {
  const text = JSON.stringify(msg);
  for (const s of lobby.g.sockets) s.ws.send(text);
}

function sendTo(lobby, pid, msg) {
  const text = JSON.stringify(msg);
  for (const s of lobby.g.sockets) if (s.pid === pid) s.ws.send(text);
}

const toast = (lobby, pid, text) => sendTo(lobby, pid, { t: 'toast', text });
const clue = (lobby, pid, text) => sendTo(lobby, pid, { t: 'clue', text, day: GAME(lobby) ? GAME(lobby).day : 0 });

function avatarOf(lobby, p) {
  const g = lobby.g;
  let a = g.avatars[p.id];
  if (!a) {
    const n = Object.keys(g.avatars).length;
    const spawns = WD(lobby).SPAWNS;
    const [x, y] = spawns[n % spawns.length];
    let seed = 0;
    for (const ch of p.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    a = g.avatars[p.id] = {
      pid: p.id, x, y, dir: 0, moving: false, area: 0,
      // 12 lakóház van; 12 fölött ketten laknak egy házban.
      baseHome: WD(lobby).RESIDENCES[n % WD(lobby).RESIDENCES.length],
      look: FALU.randomLook(seed),
      budget: 0, lastMove: now(), lastSay: 0
    };
    resetAvatar(a);
  }
  // A néző (futó játékba érkezett) szellemként jár-kel: mindent lát, de az élők nem látják.
  if (p.spectator && GAME(lobby) && a.alive) { a.alive = false; a.spectator = true; }
  return a;
}

/* ============================================================ állapotküldés */

function roster(lobby) {
  const game = GAME(lobby);
  return lobby.players.map(p => {
    const a = avatarOf(lobby, p);
    return {
      id: p.id, name: p.name, look: a.look,
      online: lobby.g.sockets.some(s => s.pid === p.id),
      host: p.id === lobby.hostId,
      dead: !!(game && game.publicDead.has(p.id)),
      spectator: !!p.spectator
    };
  });
}

function sendRoster(lobby) {
  lobby.g.rosterKey = rosterKey(lobby);
  broadcast(lobby, { t: 'roster', players: roster(lobby) });
}

/** Változott a névsor: új ajánlott szereposztás, új házszám — mindenki megkapja. */
function rosterChanged(lobby) {
  if (lobby.phase === 'lobby' && !lobby.settings.custom) lobby.settings.selected = recFor(lobby);
  sendRoster(lobby);
  sendLobby(lobby);
}

const rosterKey = lobby => lobby.players.map(p => p.id + ':' + p.name).join('|') + '#' + lobby.hostId;

/** A megadott avatárokat a főtér kezdőhelyeire teszi (térkép- vagy házszám-váltáskor). */
function relocate(lobby, which) {
  const spawns = WD(lobby).SPAWNS;
  lobby.players.forEach((p, i) => {
    const a = lobby.g.avatars[p.id];
    if (!a || (which && !which(a))) return;
    [a.x, a.y] = spawns[i % spawns.length];
    a.area = 0; a.budget = 0;
    sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
  });
}

/** Az előszobában a lakóházak száma a játékosokéhoz igazodik (a falu nő, ahogy jönnek). */
function syncHouses(lobby) {
  if (lobby.phase !== 'lobby') return;
  const n = FALU.housesFor(lobby.players.length);
  if (lobby.settings.houses === n) return;
  lobby.settings.houses = n;
  // Aki bent volt egy házban, vagy akire most épült ház, a főtérre kerül.
  relocate(lobby, a => a.area > 0 || WD(lobby).blocked(a.x, a.y));
}

function lobbyState(lobby) {
  syncHouses(lobby);
  const n = lobby.players.length;
  return {
    t: 'lobby', phase: lobby.phase, host: lobby.hostId, n,
    settings: lobby.settings,
    rec: recFor(lobby, n),
    err: FR.validate(n, lobby.settings.selected)
  };
}

function sendLobby(lobby) { broadcast(lobby, lobbyState(lobby)); }

function sendTime(lobby) {
  const game = GAME(lobby);
  broadcast(lobby, { t: 'time', clock: lobby.g.clock, now: now(), day: game ? game.day : 0, event: game ? game.event || null : null });
}

/** Amit a játékos a saját szerepéről tud. */
function roleInfo(lobby, pid) {
  const game = GAME(lobby);
  if (!game) return { t: 'role', role: null };
  const shown = game.shown[pid];
  const others = (pred) => lobby.players.filter(p => p.id !== pid && pred(p.id)).map(p => ({ id: p.id, name: p.name }));
  const info = { t: 'role', role: shown, mates: [], lover: null, settings: { drunkWobble: lobby.settings.drunkWobble } };
  const real = roleOf(lobby, pid);
  if (real === 'werewolf' || (real === 'minion' && !game.drunk.has(pid))) info.mates = others(id => isWolf(lobby, id));
  if (real === 'mason' && !game.drunk.has(pid)) info.mates = others(id => roleOf(lobby, id) === 'mason' && !game.drunk.has(id));
  if (game.lovers && game.lovers.includes(pid)) {
    const other = game.lovers.find(id => id !== pid) || pid;
    info.lover = { id: other, name: nameOf(lobby, other) };
  }
  info.witch = real === 'witch' ? { heal: game.witchHeal, poison: game.witchPoison } : null;
  info.home = lobby.g.avatars[pid] ? lobby.g.avatars[pid].home : -1;
  return info;
}

function sendRole(lobby, pid) { sendTo(lobby, pid, roleInfo(lobby, pid)); }
function sendRolesTo(lobby, pred) { for (const p of lobby.players) if (pred(p.id)) sendRole(lobby, p.id); }

function sendDoors(lobby) {
  const game = GAME(lobby);
  broadcast(lobby, { t: 'doors', broken: game ? [...game.broken] : [], planks: game ? game.planks : {} });
}

function sendLamps(lobby) {
  const game = GAME(lobby);
  const out = game ? [...game.lampsOut] : [];
  if (eventIs(lobby, 'storm')) for (let i = 0; i < WD(lobby).LAMPS.length; i++) if (!out.includes(i)) out.push(i);
  broadcast(lobby, { t: 'lamps', out });
}

function sendPrints(lobby) {
  const game = GAME(lobby);
  broadcast(lobby, { t: 'prints', list: game ? game.prints : [] });
}

// Amit bárki lát egy holttesten: vér, dér, sápadtság. Az okot csak vizsgálat után tudod biztosan.
const CORPSE_LOOK = { wolf: 'blood', hunter: 'blood', cold: 'frost', starve: 'pale', poison: 'plain', grief: 'plain', vote: 'plain' };
const CORPSE_TRUTH = {
  wolf: 'mély karmolásnyomok, tépett ruha — farkas végzett vele.',
  poison: 'lila ajkak, keserű szag a szája körül — megmérgezték.',
  starve: 'csont és bőr, kiszáradt ajkak — éhen-szomjan halt.',
  cold: 'dérlepte bőr, kékes ujjak — megfagyott.',
  grief: 'egy összegyűrt szerelmes levelet szorongat — belehalt a bánatba.',
  hunter: 'golyó ütötte seb — a vadász lőtte le.',
  vote: 'a falu akasztotta fel.'
};

function sendCorpses(lobby) {
  const game = GAME(lobby);
  const icon = lobby.settings.corpses === 'icon';
  const list = game ? game.corpses.map(c => ({
    id: c.id, x: c.x, y: c.y, area: c.area, hanged: c.hanged, look: c.look,
    cause: icon || c.cause === 'vote' || c.cause === 'hunter' ? c.cause : undefined
  })) : [];
  broadcast(lobby, { t: 'corpses', list });
}

function sendVotes(lobby) {
  const game = GAME(lobby);
  broadcast(lobby, { t: 'votes', v: game ? game.votes : {} });
}

/** Zaj: a közelben (kint vagy a közeli házakban) mindenki hallja, és tudja, honnan jön. */
function noise(lobby, x, y, text, except) {
  const msg = { t: 'noise', text, place: WD(lobby).placeName(x, y), x: Math.round(x), y: Math.round(y) };
  for (const s of lobby.g.sockets) {
    if (s.pid === except) continue;
    const b = lobby.g.avatars[s.pid];
    if (!b) continue;
    let bx = b.x, by = b.y;
    if (b.area > 0) { const h = WD(lobby).HOMES[b.area - 1]; bx = h.front[0]; by = h.front[1]; }
    if (Math.hypot(bx - x, by - y) <= NOISE_RANGE) {
      send(s.ws, msg);
      if (b.sleeping) NEEDS.wake(lobby, needsCtx(lobby), b, '😱 Felriadtál a zajra!');
    }
  }
}

/**
 * Látvány- és hangeffekt a közelben állóknak (azonos helyen, FX_RANGE-en belül).
 * Ami zajjal jár, az elárulja a helyét: aki hallja, tudja, merről jött.
 */
const FX_RANGE = 14 * T;
function fx(lobby, kind, x, y, area, opts) {
  const msg = Object.assign({ t: 'fx', kind, x: Math.round(x), y: Math.round(y), area }, opts || {});
  const range = (opts && opts.range) || FX_RANGE;
  for (const s of lobby.g.sockets) {
    const b = lobby.g.avatars[s.pid];
    if (!b) continue;
    const vp = viewPoint(lobby, b);
    if (vp.area === area && Math.hypot(vp.x - x, vp.y - y) <= range) send(s.ws, msg);
    else if (area > 0 && vp.area === 0) {
      // Házból kiszűrődő zaj: a ház előtt is hallani.
      const h = WD(lobby).HOMES[area - 1];
      if (Math.hypot(vp.x - h.front[0], vp.y - h.front[1]) <= range / 2) send(s.ws, Object.assign({}, msg, { x: h.front[0], y: h.front[1], area: 0, muffled: true }));
    }
  }
}

/* =============================================================== kapcsolat */

function connect(lobby, p, ws) {
  const g = lobby.g;
  for (const s of g.sockets.filter(s => s.pid === p.id)) s.ws.close(4000);

  const a = avatarOf(lobby, p);
  a.lastMove = now();
  a.budget = 0;
  const sock = { pid: p.id, ws, count: 0, window: now(), hint: '' };
  g.sockets.push(sock);
  p.connected = true;
  p.lastSeen = now();
  live.add(lobby);

  const game = GAME(lobby);
  send(ws, {
    t: 'hello', you: p.id, code: lobby.code, now: now(),
    players: roster(lobby), pos: snapshotFor(lobby, p.id).p,
    clock: g.clock, day: game ? game.day : 0, lit: litHomes(lobby), event: game ? game.event || null : null
  });
  send(ws, lobbyState(lobby));
  send(ws, roleInfo(lobby, p.id));
  if (game) {
    send(ws, { t: 'doors', broken: [...game.broken], planks: game.planks });
    send(ws, { t: 'lamps', out: [...game.lampsOut] });
    send(ws, { t: 'prints', list: game.prints });
    send(ws, { t: 'corpses', list: game.corpses });
    send(ws, { t: 'votes', v: game.votes });
    for (const c of game.journal[p.id] || []) send(ws, { t: 'clue', text: c.text, day: c.day, old: true });
    if (!a.alive) send(ws, { t: 'dead' });
    if (game.result) send(ws, overMsg(lobby));
    if (roleOf(lobby, p.id) === 'hunter') send(ws, { t: 'traps', list: game.traps });
    sendJobs(lobby, p.id);
    sendJobBar(lobby);
  }
  if (g.rosterKey !== rosterKey(lobby)) rosterChanged(lobby);
  else sendRoster(lobby);

  ws.on('message', raw => {
    const t = now();
    if (t - sock.window > 1000) { sock.window = t; sock.count = 0; }
    if (++sock.count > MAX_MSG_PER_SEC) { ws.close(1008); return; }
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg !== 'object') return;
    if (!lobby.players.some(x => x.id === p.id)) { ws.close(4001); return; }
    try {
      handle(lobby, p, a, ws, msg);
    } catch (e) {
      console.error('[' + lobby.code + '] falu üzenethiba (' + msg.t + '): ' + e.stack);
    }
  });

  ws.on('close', () => {
    const i = g.sockets.indexOf(sock);
    if (i >= 0) g.sockets.splice(i, 1);
    if (!g.sockets.some(s => s.pid === p.id)) {
      p.connected = false;
      a.moving = false;
      a.hold = null;
      g.dirty = true;
    }
    sendRoster(lobby);
  });
}

function handle(lobby, p, a, ws, msg) {
  const isHost = p.id === lobby.hostId;
  switch (msg.t) {
    case 'mv': return onMove(lobby, a, ws, msg);
    case 'say': return onSay(lobby, p, a, msg);
    case 'door': return onDoor(lobby, a, ws, msg);
    case 'exit': return onExit(lobby, a, ws, msg);
    case 'act': return onAct(lobby, a, ws, msg);
    case 'ping': return onPing(lobby, p, a, msg);
    case 'leaving':
      // A Kilépés gomb: ha a gazda megy el, azonnal átadjuk a szerepet.
      if (isHost) lobby.g.hostGoneAt = now() - HOST_GRACE_MS;
      return;
    case 'key':
      if (lobby.phase === 'play' && ['Q', 'T', 'F', 'G'].includes(msg.k)) { NEEDS.key(lobby, needsCtx(lobby), a, msg.k, msg.i); lobby.g.dirty = true; }
      return;
    case 'vote': return onVote(lobby, a, msg);
    case 'shoot': return onShoot(lobby, a, msg);
    case 'look': return onLook(lobby, p, a, msg);
    case 'roles': if (isHost) onRoles(lobby, msg); return;
    case 'opts': if (isHost) onOpts(lobby, msg); return;
    case 'recommend':
      if (isHost && lobby.phase === 'lobby') {
        lobby.settings.custom = false;
        lobby.settings.selected = recFor(lobby);
        sendLobby(lobby);
      }
      return;
    case 'start': if (isHost) startGame(lobby, ws); return;
    case 'kick': if (isHost) onKick(lobby, msg); return;
    case 'toLobby':
      if (isHost && lobby.phase !== 'lobby') {
        reset(lobby);
        broadcast(lobby, { t: 'reset' });
        sendLobby(lobby); sendRoster(lobby); sendTime(lobby);
        sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
        for (const pl of lobby.players) sendRole(lobby, pl.id);
      }
      return;
  }
}

/* ================================================================= előszoba */

function onLook(lobby, p, a, msg) {
  if (lobby.phase !== 'lobby') return;
  a.look = FALU.cleanLook(msg.look, a.look);
  if (msg.name != null) {
    const n = cleanName(msg.name);
    if (n && !lobby.players.some(x => x !== p && x.name.toLowerCase() === n.toLowerCase())) p.name = n;
  }
  sendRoster(lobby);
}

function onRoles(lobby, msg) {
  if (lobby.phase !== 'lobby') return;
  const roles = {};
  for (const k of FR.SPECIALS) roles[k] = !!(msg.roles && msg.roles[k]);
  const wolves = Math.max(1, Math.min(FR.maxWolves(Math.max(lobby.players.length, FR.MIN_PLAYERS)), msg.wolves | 0));
  lobby.settings.selected = { wolves, roles };
  lobby.settings.custom = true;
  sendLobby(lobby);
}

function onOpts(lobby, msg) {
  if (lobby.phase !== 'lobby') return;
  const s = lobby.settings;
  const num = (v, lo, hi, def) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : def);
  s.daySec = num(msg.daySec, 30, 600, s.daySec);
  s.voteSec = num(msg.voteSec, 15, 180, s.voteSec);
  s.nightSec = num(msg.nightSec, 30, 600, s.nightSec);
  if (msg.drunkWobble != null) s.drunkWobble = !!msg.drunkWobble;
  if (msg.firstDayVote != null) s.firstDayVote = !!msg.firstDayVote;
  if (msg.needs != null) s.needs = num(msg.needs, 0, 3, s.needs);
  if (msg.sleep != null) s.sleep = !!msg.sleep;
  if (['hidden', 'close', 'always'].includes(msg.wolfName)) s.wolfName = msg.wolfName;
  if (msg.collide != null) s.collide = !!msg.collide;
  if (msg.events != null) s.events = !!msg.events;
  if (msg.jobs != null) s.jobs = !!msg.jobs;
  if (msg.needsAll != null) s.needsAll = !!msg.needsAll;
  if (msg.nightTasks != null) s.nightTasks = !!msg.nightTasks;
  if (PRESETS[msg.preset]) {
    Object.assign(s, PRESETS[msg.preset]);
    s.custom = false;
  }
  s.preset = presetOf(s);
  if (!s.custom) s.selected = recFor(lobby);
  if (msg.taskWin != null) s.taskWin = !!msg.taskWin;
  if (['icon', 'inspect'].includes(msg.corpses)) s.corpses = msg.corpses;
  if (FALU.MAPS[msg.map] && msg.map !== s.map) {
    s.map = msg.map;
    // Az új térképen a régi helyek falba eshetnek: mindenki az új főtérre kerül.
    relocate(lobby);
    lobby.g.dirty = true;
  }
  sendLobby(lobby);
}

function onKick(lobby, msg) {
  if (lobby.phase !== 'lobby' || msg.id === lobby.hostId) return;
  const i = lobby.players.findIndex(x => x.id === msg.id);
  if (i < 0) return;
  const [victim] = lobby.players.splice(i, 1);
  for (const s of lobby.g.sockets.filter(s => s.pid === victim.id)) s.ws.close(4001);
  delete lobby.g.avatars[victim.id];
  broadcast(lobby, { t: 'toast', text: victim.name + ' kikerült a szobából.' });
  if (!lobby.settings.custom) lobby.settings.selected = recFor(lobby);
  sendRoster(lobby);
  sendLobby(lobby);
}

/* =============================================================== indítás */

function startGame(lobby, ws) {
  if (lobby.phase !== 'lobby') return;
  syncHouses(lobby);
  const n = lobby.players.length;
  const sel = lobby.settings.selected;
  const err = FR.validate(n, sel);
  if (err) { send(ws, { t: 'toast', text: err }); return; }

  const deck = shuffle(FR.buildDeck(n, sel));
  const game = lobby.g.game = {
    day: 1,
    roles: {}, shown: {},
    drunk: new Set(),
    publicDead: new Set(),
    lovers: null, cupidPicks: [],
    tmTouch: [], tmUsedDay: 0, tmSwapped: [],
    dgDone: false,
    witchHeal: true, witchPoison: true,
    killUsed: false, poisoned: new Set(),
    elderHit: new Set(),
    guardLast: {}, guardTonight: {}, repelUsed: new Set(),
    seerUsed: new Set(), robberUsed: new Set(), trapUsed: new Set(), minionUsed: new Set(), tannerUsed: new Set(),
    robbed: [], visitors: {},
    broken: new Set(), planks: {},
    lampsOut: new Set(),
    traps: [], prints: [], pendingPrints: [],
    tasksDone: {}, journal: {},
    corpses: [], nightNews: [],
    votes: {},
    pendingShot: null,
    wolfOrder: [],
    result: null
  };
  const residences = WD(lobby).RESIDENCES;
  lobby.players.forEach((p, i) => {
    game.roles[p.id] = deck[i];
    game.shown[p.id] = deck[i];
    const a = avatarOf(lobby, p);
    a.baseHome = residences[i % residences.length];
    resetAvatar(a);
  });
  // A boszorkány a kunyhóban lakik.
  const hut = WD(lobby).HOMES.find(h => h.kind === 'hut');
  for (const p of lobby.players) if (deck[lobby.players.indexOf(p)] === 'witch') lobby.g.avatars[p.id].home = hut.id;
  placeAtHomes(lobby);

  NEEDS.init(lobby, WD(lobby));
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  const first = Math.min(lobby.settings.daySec * 1000, FIRST_DAY_MAX_MS);
  setClock(lobby, 'day', first, lobby.settings.firstDayVote ? 'vote' : 'night');
  assignJobs(lobby);
}

/** A játék elején mindenki a saját háza ajtaja előtt áll (ha ketten laknak egy házban, egymás mellett). */
function placeAtHomes(lobby) {
  const W = WD(lobby);
  const count = {};
  for (const p of lobby.players) {
    const a = lobby.g.avatars[p.id];
    const h = W.HOMES[a.home];
    if (!h) continue;
    const k = count[h.id] = (count[h.id] || 0) + 1;
    const off = [0, -10, 10, -20, 20][(k - 1) % 5];
    let [x, y] = h.front;
    if (!W.blocked(x + off, y)) x += off;
    a.x = x; a.y = y; a.dir = 0; a.area = 0; a.budget = 0;
    a.sleeping = false;
    sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
  }
  lobby.g.dirty = true;
}

/* ============================================================ nappali munkák */

// Mint az Among Usban: mindenki kap néhány munkát; a farkasok csak színlelik (nekik nem számít).
const JOBS = {
  feed:  { label: 'Megetetni az állatokat', emoji: '🐄', steps: [
    { at: 'hay', ms: 2500, take: 'hay', label: 'Szénát fogni', anim: 'berry' },
    { at: 'pen', ms: 2500, need: 'hay', label: 'Megetetni a tehenet', anim: 'berry' }] },
  ore:   { label: 'Ércet vinni a kovácsnak', emoji: '⛏️', steps: [
    { at: 'mine', ms: 4000, take: 'ore', label: 'Ércet bányászni', anim: 'chop' },
    { at: 'forge', ms: 2500, need: 'ore', label: 'Odaadni az ércet a kovácsnak', anim: 'hammer' }] },
  water: { label: 'Megöntözni a veteményest', emoji: '🥕', steps: [
    { at: 'barrel', ms: 1800, take: 'bucket', label: 'Vödör vizet meríteni', anim: 'water' },
    { at: 'garden', ms: 3000, need: 'bucket', label: 'Megöntözni az ágyásokat', anim: 'water' }] },
  eggs:  { label: 'Tojást vinni a péknek', emoji: '🥚', steps: [
    { at: 'coop', ms: 2200, take: 'egg', label: 'Tojást szedni', anim: 'berry' },
    { at: 'bakery', ms: 1500, need: 'egg', label: 'Odaadni a tojást a péknek', anim: 'work' }] },
  fence: { label: 'Megjavítani a kerítést', emoji: '🔨', steps: [
    { at: 'fence', ms: 4500, label: 'Kerítést javítani', anim: 'hammer' }] }
};
const CARRY = { hay: '🌾', ore: '🪨', bucket: '🪣', egg: '🥚' };
const JOBS_PER_DAY = 3;
const TASK_WIN_DAYS = 3;
const JOB_REACH = 22;

function stationPos(lobby, id) {
  const W = WD(lobby);
  if (id === 'bakery') return Object.assign({ area: 0 }, W.BAKERY);
  return W.STATIONS.find(st => st.id === id) || null;
}
/** A munkahely mellett állsz-e (ugyanabban a térben: kint, istállóban, bányában)? */
const atStation = (a, pos, reach) => !!pos && (pos.area || 0) === a.area && Math.hypot(a.x - pos.x, a.y - pos.y) <= reach;
const jobsOn = lobby => lobby.settings.jobs !== false;
/** Akinek a munkája beszámít a falu haladásába (a farkas-csapat csak színleli). */
const jobCounts = (lobby, pid) => FR.teamOf(roleOf(lobby, pid)) !== 'wolf';

/** Új nap: mindenki kap 3 munkát (a meglévő munkahelyekből), a kézben lévő holmik eltűnnek. */
function assignJobs(lobby) {
  const game = GAME(lobby);
  if (!game) return;
  game.jobs = {};
  game.jobsFull = false;
  game.jobDays = game.jobDays || 0;
  dropCarried(lobby);
  if (!jobsOn(lobby)) { sendJobBar(lobby); return; }
  const avail = Object.keys(JOBS).filter(k => JOBS[k].steps.every(st => stationPos(lobby, st.at)));
  for (const p of lobby.players) {
    const a = lobby.g.avatars[p.id];
    if (!a || !a.alive || p.spectator) continue;
    game.jobs[p.id] = shuffle(avail.slice()).slice(0, JOBS_PER_DAY).map(key => ({ key, step: 0, done: false }));
  }
  for (const p of lobby.players) sendJobs(lobby, p.id);
  sendJobBar(lobby);
}

function dropCarried(lobby) {
  for (const a of Object.values(lobby.g.avatars)) a.carry = null;
}

function jobProgress(lobby) {
  const game = GAME(lobby);
  let done = 0, total = 0;
  for (const [pid, list] of Object.entries(game.jobs || {})) {
    const a = lobby.g.avatars[pid];
    if (!a || !a.alive || !jobCounts(lobby, pid)) continue;
    total += list.length;
    done += list.filter(j => j.done).length;
  }
  return { done, total };
}

function sendJobs(lobby, pid) {
  const game = GAME(lobby);
  const list = (game && game.jobs && game.jobs[pid]) || [];
  const a = lobby.g.avatars[pid];
  sendTo(lobby, pid, {
    t: 'jobs', carry: a && a.carry ? CARRY[a.carry] : null,
    list: list.map(j => {
      const d = JOBS[j.key];
      return { key: j.key, label: d.label, emoji: d.emoji, done: j.done, step: j.step,
        steps: d.steps.map(st => ({ at: st.at, label: st.label, take: st.take ? CARRY[st.take] : null })) };
    })
  });
}

function sendJobBar(lobby) {
  const game = GAME(lobby);
  if (!game) return;
  const { done, total } = jobProgress(lobby);
  broadcast(lobby, { t: 'jobbar', on: jobsOn(lobby), done, total, days: game.jobDays || 0, need: TASK_WIN_DAYS,
    win: !!lobby.settings.taskWin, full: !!game.jobsFull });
}

/** Van-e itt (a munkahely mellett) teendőd? */
function jobAction(lobby, a) {
  const game = GAME(lobby);
  if (!jobsOn(lobby) || !game.jobs) return null;
  const list = game.jobs[a.pid] || [];
  let blocked = null;
  for (let i = 0; i < list.length; i++) {
    const j = list[i];
    if (j.done) continue;
    const st = JOBS[j.key].steps[j.step];
    const pos = stationPos(lobby, st.at);
    if (!atStation(a, pos, JOB_REACH)) {
      // A munka egy későbbi lépése van itt: megmondjuk, mi kell előbb.
      const later = JOBS[j.key].steps.slice(j.step + 1).some(ls => atStation(a, stationPos(lobby, ls.at), JOB_REACH));
      if (later && !blocked) blocked = { label: 'Előbb: ' + st.label.toLowerCase() + (st.take ? ' ' + CARRY[st.take] : '') };
      continue;
    }
    if (st.need && a.carry !== st.need) { blocked = blocked || { label: 'Előbb hozz ide ' + CARRY[st.need] + '-t' }; continue; }
    if (st.take && a.carry) { blocked = blocked || { label: 'Tele a kezed (' + CARRY[a.carry] + ') — előbb vidd el' }; continue; }
    return { id: 'job', label: JOBS[j.key].emoji + ' ' + st.label, ms: st.ms, job: i, step: j.step, anim: st.anim };
  }
  return blocked;
}

function doJob(lobby, a, act) {
  const game = GAME(lobby);
  const j = game.jobs && game.jobs[a.pid] && game.jobs[a.pid][act.job];
  if (!j || j.done || j.step !== act.step) return;
  const def = JOBS[j.key], st = def.steps[j.step];
  const pos = stationPos(lobby, st.at);
  if (!atStation(a, pos, JOB_REACH + 4)) return;
  if (st.need) { if (a.carry !== st.need) return; a.carry = null; }
  if (st.take) a.carry = st.take;
  j.step++;
  if (j.step >= def.steps.length) {
    j.done = true;
    toast(lobby, a.pid, '✔ ' + def.label + ' — kész!');
    fx(lobby, 'jobdone', a.x, a.y, a.area, { range: 6 * T });
  }
  sendJobs(lobby, a.pid);
  if (jobCounts(lobby, a.pid)) checkJobs(lobby);
  lobby.g.dirty = true;
}

/** Megtelt a sáv? Akkor jutalom — és ha így megvan a 3. teli nap, a falu nyer. */
function checkJobs(lobby) {
  const game = GAME(lobby);
  const { done, total } = jobProgress(lobby);
  if (!game.jobsFull && total > 0 && done >= total) {
    game.jobsFull = true;
    game.jobDays = (game.jobDays || 0) + 1;
    for (const p of lobby.players) {
      const a = lobby.g.avatars[p.id];
      if (!a || !a.alive || !jobCounts(lobby, p.id)) continue;
      addJournal(lobby, p.id, '🌾 A közös munka jutalma: ' + makeClue(lobby, p.id, 2));
      if (a.need) a.need.oil = 100;
    }
    broadcast(lobby, { t: 'toast', text: '🎉 A falu elvégezte a napi munkát! Mindenki kapott egy nyomot, és megtelt a lámpása.' });
    broadcast(lobby, { t: 'jobsfull', days: game.jobDays, need: TASK_WIN_DAYS, win: !!lobby.settings.taskWin });
    if (lobby.settings.taskWin && game.jobDays >= TASK_WIN_DAYS) {
      sendJobBar(lobby);
      endGame(lobby, {
        headline: '🌾 A falu győzött — szorgalommal!',
        explain: TASK_WIN_DAYS + ' napon át minden munka elkészült: a falu olyan erős lett, hogy a farkasok odébbálltak.',
        winners: lobby.players.filter(p => roleOf(lobby, p.id) && FR.teamOf(roleOf(lobby, p.id)) === 'village').map(p => p.id)
      });
      return;
    }
  }
  sendJobBar(lobby);
}

/* ============================================================ véletlen események */

const EVENTS = {
  moon:   { emoji: '🌕', name: 'Telihold',  text: 'Telihold van — a farkasok ma éjjel gyorsabbak, és messzebbre látnak!' },
  storm:  { emoji: '⛈️', name: 'Vihar',     text: 'Vihar tombol — kialudtak a lámpások, alig látni valamit!' },
  market: { emoji: '🎪', name: 'Vásárnap',  text: 'Vásárnap van — bőven van kenyér, ma kettő is jár mindenkinek!' },
  fog:    { emoji: '🌫️', name: 'Sűrű köd',  text: 'Sűrű köd ereszkedett a falura — csak a közelben látni.' }
};
// Esélyek napszakonként (az első napon nincs esemény).
const EVENT_ODDS = { night: [['moon', 0.2], ['storm', 0.18], ['fog', 0.1]], day: [['market', 0.22], ['fog', 0.12]] };

const eventOf = lobby => (GAME(lobby) && GAME(lobby).event) || null;
const eventIs = (lobby, key) => { const e = eventOf(lobby); return !!e && e.key === key; };

/** Új napszak elején eldől, lesz-e valami különleges. */
function rollEvent(lobby, phase) {
  const game = GAME(lobby);
  game.event = null;
  // Teszteléshez: FALU_EVENT=storm node server.js — minden megfelelő napszakban ez az esemény jön.
  const forced = process.env.FALU_EVENT;
  if (forced && EVENTS[forced] && EVENT_ODDS[phase].some(([k]) => k === forced)) {
    game.event = Object.assign({ key: forced, phase }, EVENTS[forced]);
  } else if (!lobby.settings.events || (phase === 'day' && game.day <= 1)) return;
  let r = forced ? 1 : Math.random();
  for (const [key, p] of EVENT_ODDS[phase]) {
    if (r < p) { game.event = Object.assign({ key, phase }, EVENTS[key]); break; }
    r -= p;
  }
  if (key0(game.event) === 'market') {
    game.breadLeft = Math.ceil(lobby.players.filter(p => lobby.g.avatars[p.id] && lobby.g.avatars[p.id].alive).length * 1.8);
    game.breadPer = 2;
  }
  sendLamps(lobby);   // vihar után újra égnek a lámpások
}
const key0 = e => e && e.key;

function setClock(lobby, phase, ms, next) {
  lobby.g.clock = { phase, start: now(), end: now() + ms, next };
  lobby.g.dirty = true;
  sendTime(lobby);
}

/* ============================================================ napszakváltás */

function advance(lobby) {
  const game = GAME(lobby);
  const s = lobby.settings;
  const phase = phaseOf(lobby);
  if (phase === 'day') {
    if (lobby.g.clock.next === 'vote') {
      setClock(lobby, 'vote', s.voteSec * 1000, 'night');
      broadcast(lobby, { t: 'toast', text: '🔔 Megkondult a harang — gyűlés a főtéren!' });
    } else {
      startNight(lobby);
    }
  } else if (phase === 'vote') {
    resolveVote(lobby);
    if (!game.result) startNight(lobby);
  } else if (phase === 'night') {
    dawn(lobby);
    if (!game.result) {
      game.day++;
      game.breadPer = 1;
      rollEvent(lobby, 'day');
      setClock(lobby, 'day', s.daySec * 1000, 'vote');
      assignJobs(lobby);
    }
  }
}

function startNight(lobby) {
  const game = GAME(lobby);
  const first = game.day === 1;
  dropCarried(lobby);

  // Az első nap képességei: ami addig nem történt meg, az már nem fog.
  if (first) {
    for (const p of lobby.players) {
      if (roleOf(lobby, p.id) === 'doppelganger' && !game.dgDone) {
        game.roles[p.id] = 'villager';
        game.shown[p.id] = 'villager';
        toast(lobby, p.id, '🎭 Nem másoltál le senkit — falusi maradtál.');
        sendRole(lobby, p.id);
      }
    }
    // A részeges kicseréli a lapját egy játékban nem lévő lapra, és nem tudja, mire.
    const unused = FR.SPECIALS.filter(k => k !== 'mason' && k !== 'drunk' && !Object.values(game.roles).includes(k));
    for (const p of lobby.players) {
      if (roleOf(lobby, p.id) === 'drunk') {
        game.roles[p.id] = pick(unused.length ? unused : ['villager']) || 'villager';
        game.drunk.add(p.id);
      }
    }
  }
  // A bajkeverő nappali érintései éjszakára cserélnek.
  if (game.tmTouch.length === 2) {
    const [x, y] = game.tmTouch;
    if (lobby.g.avatars[x].alive && lobby.g.avatars[y].alive) {
      [game.roles[x], game.roles[y]] = [game.roles[y], game.roles[x]];
      [game.shown[x], game.shown[y]] = [game.shown[y], game.shown[x]];
      for (const id of [x, y]) {
        toast(lobby, id, '🃏 Furcsán érzed magad… mintha nem az lennél, aki eddig.');
        clue(lobby, id, 'A szerepkártyád megváltozott: ' + roleLabel(game.shown[id]) + '.');
      }
      sendRolesTo(lobby, id => true);
    }
  }
  game.tmTouch = [];

  game.killUsed = false;
  game.seerUsed.clear(); game.robberUsed.clear(); game.trapUsed.clear();
  game.minionUsed.clear(); game.tannerUsed.clear(); game.repelUsed.clear();
  game.guardTonight = {};
  game.lampsOut.clear();
  game.broken.clear();
  game.traps = [];
  game.prints = []; game.pendingPrints = [];
  game.tasksDone = {};
  game.visitors = {};
  game.votes = {};
  game.corpses = [];
  game.nightNews = [];
  game.wolfOrder = shuffle(lobby.players.filter(p => isWolf(lobby, p.id)).map(p => p.id));
  for (const a of Object.values(lobby.g.avatars)) a.lastPrint = null;

  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  sendRolesTo(lobby, id => roleOf(lobby, id) === 'hunter');
  for (const p of lobby.players) if (roleOf(lobby, p.id) === 'hunter') sendTo(lobby, p.id, { t: 'traps', list: [] });
  rollEvent(lobby, 'night');
  setClock(lobby, 'night', lobby.settings.nightSec * 1000, 'day');
}

function dawn(lobby) {
  const game = GAME(lobby);
  const g = lobby.g;

  // Aki még haldoklik, azt hajnal már nem éri meg; a méreg is most hat.
  for (const a of Object.values(g.avatars)) if (a.alive && a.dyingUntil) die(lobby, a.pid, 'wolf');
  for (const pid of game.poisoned) die(lobby, pid, 'poison');
  game.poisoned.clear();
  NEEDS.dawn(lobby, needsCtx(lobby));

  for (const a of Object.values(g.avatars)) {
    a.wolfForm = false; a.transformUntil = 0; a.stunUntil = 0; a.fakeUntil = 0;
    if (a.hold && a.hold.act.id === 'transform') a.hold = null;
  }

  // Az éjszaka hírei
  if (game.nightNews.length) {
    for (const n of game.nightNews) announceDeath(lobby, n);
  } else {
    broadcast(lobby, { t: 'toast', text: '☀️ Csendes éjszaka volt — mindenki megérte a reggelt.' });
  }
  game.nightNews = [];

  // A mancsnyomok csak most, világosban látszanak.
  game.prints = game.pendingPrints;
  game.pendingPrints = [];
  sendPrints(lobby);

  // Nyomok az éjjeli feladatokért
  for (const [pid, done] of Object.entries(game.tasksDone)) {
    if (!g.avatars[pid] || !g.avatars[pid].alive) continue;
    for (const taskId of done) {
      const task = WD(lobby).TASKS.find(t => t.id === taskId);
      addJournal(lobby, pid, task.label + ': ' + makeClue(lobby, pid, task.tier));
    }
  }

  // Éjjeli bagoly és a kirabolt áldozatok
  for (const p of lobby.players) {
    const a = g.avatars[p.id];
    if (!a.alive) continue;
    if (abilityOf(lobby, p.id) === 'insomniac') {
      const v = game.visitors[a.home];
      addJournal(lobby, p.id, v && v.size ? '🦉 Az éjjel járt valaki a házadban.' : '🦉 Az éjjel senki sem járt a házadban.');
    }
  }
  for (const id of game.robbed) {
    if (!g.avatars[id] || !g.avatars[id].alive) continue;
    toast(lobby, id, '🥷 Az éjjel valaki kicserélte a szerepkártyádat!');
    addJournal(lobby, id, 'Az új szerepkártyád: ' + roleLabel(game.shown[id]) + '.');
    sendRole(lobby, id);
  }
  game.robbed = [];

  game.planks = {};
  game.broken.clear();
  game.lampsOut.clear();
  game.traps = [];
  sendDoors(lobby); sendLamps(lobby);
  for (const p of lobby.players) if (roleOf(lobby, p.id) === 'hunter') sendTo(lobby, p.id, { t: 'traps', list: [] });
  for (const [pid, home] of Object.entries(game.guardTonight)) game.guardLast[pid] = home;

  checkWin(lobby, 'night');
}

function addJournal(lobby, pid, text) {
  const game = GAME(lobby);
  (game.journal[pid] = game.journal[pid] || []).push({ text, day: game.day });
  clue(lobby, pid, text);
}

/** Igaz állítás a farkasokról — a nehezebb feladat jobb nyomot ad. */
function makeClue(lobby, pid, tier) {
  const g = lobby.g;
  const living = lobby.players.filter(p => g.avatars[p.id].alive);
  const wolves = living.filter(p => isWolf(lobby, p.id));
  if (!wolves.length) return 'a nyomok hidegek — talán nincs is már farkas a faluban.';
  const w = pick(wolves);
  const innocents = living.filter(p => !isWolf(lobby, p.id) && p.id !== pid);
  const wa = g.avatars[w.id];
  const options = [];
  if (tier === 1) {
    if (innocents.length) options.push(() => pick(innocents).name + ' biztosan nem farkas.');
    options.push(() => 'az egyik farkas ' + WD(lobby).homeRow(wa.baseHome) + ' lakik.');
  } else if (tier === 2) {
    if (innocents.length) {
      options.push(() => {
        const pair = shuffle([w.name, pick(innocents).name]);
        return pair[0] + ' és ' + pair[1] + ' közül legalább az egyik farkas.';
      });
    }
    options.push(() => 'az egyik farkas ' + WD(lobby).homeRow(wa.baseHome) + ' lakik.');
  } else {
    options.push(() => 'az egyik farkas tunikája ' + FALU.TUNIC_NAMES[wa.look.tunic] + '.');
    options.push(() => 'az egyik farkas neve „' + w.name[0].toUpperCase() + '” betűvel kezdődik.');
  }
  return pick(options)();
}

/* ================================================================== halál */

const DEATH_TEXT = {
  wolf: n => n + ' holtan fekszik — széttépte a farkas.',
  poison: n => n + ' nem ébredt fel. Mintha méreg lett volna a dologban…',
  vote: n => 'A falu felakasztotta ' + n + ' nevű lakóját.',
  hunter: n => 'Eldördült a vadász puskája: ' + n + ' holtan esett össze.',
  grief: n => n + ' belehalt a bánatba.',
  starve: n => n + ' éhen-szomjan halt. Senki sem segített rajta.',
  cold: n => n + ' megfagyott a hideg éjszakában.'
};

function die(lobby, pid, cause) {
  const game = GAME(lobby);
  const a = lobby.g.avatars[pid];
  if (!a || !a.alive) return;
  a.alive = false;
  a.dyingUntil = 0; a.wolfForm = false; a.transformUntil = 0; a.peek = false; a.hold = null;
  if (cause === 'vote') {
    game.corpses.push({ id: pid, x: WD(lobby).GALLOWS.x, y: WD(lobby).GALLOWS.y, area: 0, hanged: true, cause, look: 'plain' });
    broadcast(lobby, { t: 'fx', kind: 'hang', x: WD(lobby).GALLOWS.x, y: WD(lobby).GALLOWS.y, area: 0, id: pid });
  } else {
    game.corpses.push({ id: pid, x: Math.round(a.x), y: Math.round(a.y), area: a.area, cause, look: CORPSE_LOOK[cause] || 'plain' });
  }
  sendTo(lobby, pid, { t: 'dead', cause });
  const news = { id: pid, cause, place: a.area > 0 ? 'egy házban' : WD(lobby).placeName(a.x, a.y) };
  // Az éjszakai halálesetekről csak hajnalban tud a falu.
  if (isNight(lobby) && ['wolf', 'poison', 'grief', 'starve', 'cold'].includes(cause)) game.nightNews.push(news);
  else announceDeath(lobby, news);
  if (!isNight(lobby)) sendCorpses(lobby);
  lobby.g.dirty = true;

  if (game.lovers && game.lovers.includes(pid)) {
    const other = game.lovers.find(id => id !== pid);
    if (other) die(lobby, other, 'grief');
  }
  if (roleOf(lobby, pid) === 'hunter' && !game.drunk.has(pid)) {
    const targets = lobby.players.filter(p => {
      const b = lobby.g.avatars[p.id];
      return b.alive && b !== a && canSee(lobby, Object.assign({}, a, { alive: true }), b) === 1;
    }).map(p => ({ id: p.id, name: p.name }));
    if (targets.length) {
      game.pendingShot = { pid, until: now() + SHOT_MS, ids: targets.map(t => t.id) };
      sendTo(lobby, pid, { t: 'shoot', targets, until: now() + SHOT_MS });
    }
  }
}

function announceDeath(lobby, n) {
  const game = GAME(lobby);
  const name = nameOf(lobby, n.id);
  const real = roleOf(lobby, n.id);
  let role = roleLabel(real);
  if (game.drunk.has(n.id)) role = '🍺 Részeges (valójában ' + roleLabel(real) + ')';
  game.publicDead.add(n.id);
  // Vizsgálós módban az éjszakai halál oka titok: oda kell menni és megnézni.
  const secret = lobby.settings.corpses === 'inspect' && !['vote', 'hunter'].includes(n.cause);
  const text = secret ? 'Holttestet találtak ' + (n.place || 'a faluban') + ': ' + name + '. Hogy mi történt, azt csak a holttest árulja el.'
                      : DEATH_TEXT[n.cause](name);
  broadcast(lobby, { t: 'death', id: n.id, name, cause: secret ? null : n.cause, role, text });
  sendCorpses(lobby);
  sendRoster(lobby);
}

/* ================================================================ győzelem */

function checkWin(lobby, when) {
  const r = evaluate(lobby, when);
  if (r) endGame(lobby, r);
  return !!r;
}

function evaluate(lobby, when) {
  const game = GAME(lobby);
  const living = lobby.players.filter(p => lobby.g.avatars[p.id].alive).map(p => p.id);
  const wolves = living.filter(id => isWolf(lobby, id));
  const others = living.filter(id => !isWolf(lobby, id));
  const team = t => lobby.players.filter(p => roleOf(lobby, p.id) && FR.teamOf(roleOf(lobby, p.id)) === t).map(p => p.id);

  if (game.lovers && game.lovers.length === 2) {
    const [x, y] = game.lovers;
    const mixed = FR.teamOf(roleOf(lobby, x)) !== FR.teamOf(roleOf(lobby, y));
    if (mixed && living.length === 2 && living.includes(x) && living.includes(y)) {
      return { headline: '💘 A szerelmesek győztek!', explain: 'Csak ők ketten maradtak — Ámor nyila erősebb volt mindennél.', winners: [x, y] };
    }
  }
  if (!living.length) return { headline: '💀 A falu kihalt.', explain: 'Nem maradt senki életben.', winners: [] };
  if (!wolves.length) {
    return {
      headline: '🏡 A falu győzött!',
      explain: (when === 'vote' ? 'Az utolsó vérfarkas is akasztófára került.' : 'A falka utolsó tagja is odaveszett.') +
               ' A falu végre nyugodtan alhat.',
      winners: team('village')
    };
  }
  if (wolves.length >= others.length) {
    return {
      headline: '🐺 A farkasok győztek!',
      explain: 'Annyian maradtak, mint a falusiak — ma éjjel már senki sem állíthatja meg őket.',
      winners: team('wolf')
    };
  }
  return null;
}

function overMsg(lobby) {
  const game = GAME(lobby);
  return {
    t: 'over', result: game.result,
    roles: lobby.players.filter(p => roleOf(lobby, p.id)).map(p => ({
      id: p.id, name: p.name, alive: lobby.g.avatars[p.id].alive,
      role: game.drunk.has(p.id) ? '🍺 Részeges → ' + roleLabel(roleOf(lobby, p.id)) : roleLabel(roleOf(lobby, p.id)),
      won: game.result.winners.includes(p.id)
    }))
  };
}

function endGame(lobby, result) {
  const game = GAME(lobby);
  game.result = result;
  lobby.phase = 'over';
  lobby.g.clock = null;
  for (const a of Object.values(lobby.g.avatars)) { a.wolfForm = false; a.hold = null; a.peek = false; a.dyingUntil = 0; }
  sendTime(lobby);
  sendLobby(lobby);
  broadcast(lobby, overMsg(lobby));
  lobby.g.dirty = true;
}

/* ================================================================ szavazás */

function onVote(lobby, a, msg) {
  const game = GAME(lobby);
  if (!game || phaseOf(lobby) !== 'vote' || !a.alive) return;
  if (a.area !== 0 || !WD(lobby).inPlaza(a.x, a.y)) { toast(lobby, a.pid, 'Szavazni csak a főtéren lehet!'); return; }
  const target = msg.target;
  if (target === 'skip' || target == null) game.votes[a.pid] = 'skip';
  else {
    const b = lobby.g.avatars[target];
    if (!b || !b.alive) return;
    game.votes[a.pid] = target;
  }
  sendVotes(lobby);
}

function resolveVote(lobby) {
  const game = GAME(lobby);
  const counts = {};
  for (const [voter, target] of Object.entries(game.votes)) {
    if (target === 'skip' || !lobby.g.avatars[voter].alive) continue;
    counts[target] = (counts[target] || 0) + 1;
  }
  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter(id => counts[id] === max);
  game.votes = {};
  sendVotes(lobby);
  if (!max || top.length !== 1) {
    broadcast(lobby, { t: 'toast', text: max ? '⚖️ Döntetlen — ma senkit sem akasztanak fel.' : '⚖️ Senki sem kapott szavazatot.' });
    return;
  }
  const victim = top[0];
  die(lobby, victim, 'vote');
  if (roleOf(lobby, victim) === 'tanner' && !game.drunk.has(victim)) {
    endGame(lobby, {
      headline: '🪢 A tímár győzött!',
      explain: nameOf(lobby, victim) + ' pont erre vágyott: a falu saját kezével küldte akasztófára.',
      winners: [victim]
    });
    return;
  }
  checkWin(lobby, 'vote');
}

function onShoot(lobby, a, msg) {
  const game = GAME(lobby);
  const ps = game && game.pendingShot;
  if (!ps || ps.pid !== a.pid || now() > ps.until || !ps.ids.includes(msg.target)) return;
  game.pendingShot = null;
  const wasNight = isNight(lobby);
  die(lobby, msg.target, 'hunter');
  if (!wasNight && !game.result) checkWin(lobby, 'shot');
}

/* ================================================================== mozgás */

function speedOf(lobby, a) {
  const wolf = a.wolfForm ? WOLF_SPEED * (eventIs(lobby, 'moon') ? 1.15 : 1) : 1;
  return FALU.SPEED * wolf * NEEDS.speedMul(lobby, needsCtx(lobby), a);
}

function frozen(lobby, a, t) {
  return a.dyingUntil > 0 || a.stunUntil > t || a.peek || a.sleeping;
}

function onMove(lobby, a, ws, msg) {
  const x = Number(msg.x), y = Number(msg.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const t = now();
  const sp = speedOf(lobby, a);
  a.budget = Math.min(sp * MOVE_BUDGET_SEC, a.budget + sp * 1.2 * (t - a.lastMove) / 1000);
  a.lastMove = t;

  const d = Math.hypot(x - a.x, y - a.y);
  if (d > 0.5 && frozen(lobby, a, t)) { send(ws, { t: 'fix', x: a.x, y: a.y }); return false; }
  if (d > a.budget + 0.5 || throughWall(WD(lobby), a.x, a.y, x, y)) {
    send(ws, { t: 'fix', x: a.x, y: a.y });
    return false;
  }
  if (d > 0 && bumps(lobby, a, x, y)) { send(ws, { t: 'fix', x: a.x, y: a.y }); return false; }
  a.budget -= d;
  if (d > 0) { a.x = x; a.y = y; }
  if (msg.d != null) { const dir = msg.d | 0; if (dir >= 0 && dir <= 3) a.dir = dir; }
  if (msg.m != null) a.moving = !!msg.m;
  if (a.hold && Math.hypot(a.x - a.hold.x, a.y - a.hold.y) > 3) cancelHold(lobby, a);
  if (d > 0) afterMove(lobby, a, t);
  lobby.g.dirty = true;
  return true;
}

/**
 * Ütközés más játékosokkal (ha a gazda bekapcsolta). Csak akkor tiltjuk, ha valakihez
 * közelebb lépne, mint 6 képpont — a kliens 9-nél már megáll, így a késés nem okoz rángást.
 */
function bumps(lobby, a, x, y) {
  if (!lobby.settings.collide || !GAME(lobby) || !a.alive) return false;
  for (const b of Object.values(lobby.g.avatars)) {
    if (b === a || !b.alive || b.area !== a.area || b.dyingUntil || b.sleeping) continue;
    const before = Math.hypot(a.x - b.x, a.y - b.y), after = Math.hypot(x - b.x, y - b.y);
    if (after < 6 && after < before) return true;
  }
  return false;
}

/** Mancsnyomok, csapdák — ami a mozgás közben történik. */
function afterMove(lobby, a, t) {
  const game = GAME(lobby);
  if (!game || !isNight(lobby) || a.area !== 0) return;
  const paws = a.wolfForm || a.fakeUntil > t;
  // Télen a hóban mindenki nyomot hagy (csizma), nem csak a farkas.
  const boots = !paws && a.alive && WD(lobby).MAP.snowPrints;
  if ((paws || boots) && (!a.lastPrint || Math.hypot(a.x - a.lastPrint[0], a.y - a.lastPrint[1]) >= (paws ? 20 : 14))) {
    a.lastPrint = [a.x, a.y];
    if (game.pendingPrints.length < 2500) game.pendingPrints.push([Math.round(a.x), Math.round(a.y), a.dir, paws ? 0 : 1]);
  }
  if (a.wolfForm) {
    const i = game.traps.findIndex(tr => Math.hypot(tr.x - a.x, tr.y - a.y) <= 9);
    if (i >= 0) {
      const [tr] = game.traps.splice(i, 1);
      a.stunUntil = t + 5000;
      broadcast(lobby, { t: 'fx', kind: 'trap', x: tr.x, y: tr.y, area: 0 });
      cancelHold(lobby, a);
      broadcast(lobby, { t: 'toast', text: '🪤 Csapda csattant ' + WD(lobby).placeName(tr.x, tr.y) + '!' });
      sendTo(lobby, tr.owner, { t: 'traps', list: game.traps.filter(x => x.owner === tr.owner) });
      sendTo(lobby, a.pid, { t: 'fix', x: a.x, y: a.y });
    }
  }
}

function throughWall(world, x0, y0, x1, y1) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    if (world.blocked(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 1)) return true;
  }
  return false;
}

function teleport(lobby, a, x, y) {
  a.x = x; a.y = y;
  a.area = WD(lobby).areaAt(x, y);
  a.budget = 0; a.moving = false; a.peek = false;
  a.lastPrint = null;
  lobby.g.dirty = true;
  sendTo(lobby, a.pid, { t: 'fix', x, y });
  sendTo(lobby, a.pid, { t: 'peek', on: false });
}

function enterHome(lobby, a, h) {
  const game = GAME(lobby);
  if (game && h.id !== a.home) {
    (game.visitors[h.id] = game.visitors[h.id] || new Set()).add(a.pid);
  }
  teleport(lobby, a, h.spawn[0], h.spawn[1]);
}

function masonPartnerHome(lobby, a, h) {
  const game = GAME(lobby);
  if (!game || abilityOf(lobby, a.pid) !== 'mason') return false;
  return Object.values(lobby.g.avatars).some(b => b !== a && b.home === h.id && abilityOf(lobby, b.pid) === 'mason');
}

function onDoor(lobby, a, ws, msg) {
  if (msg.x != null && !onMove(lobby, a, ws, msg)) return;
  const h = WD(lobby).HOMES[msg.h | 0];
  if (!h || a.area !== 0) return;
  if (Math.hypot(a.x - h.front[0], a.y - h.front[1]) > DOOR_REACH) return;
  const game = GAME(lobby);
  if (game && (a.dyingUntil || a.stunUntil > now())) return;

  if (h.id === a.home || (game && game.broken.has(h.id)) || masonPartnerHome(lobby, a, h) || !a.alive) {
    return enterHome(lobby, a, h);
  }
  if (isPublic(h)) {
    if (isNight(lobby)) toast(lobby, a.pid, PUBLIC_NAMES[h.kind] + ' éjszakára zárva.');
    else enterHome(lobby, a, h);
    return;
  }
  if (a.wolfForm) toast(lobby, a.pid, 'Zárva. Tartsd nyomva az [E]-t az ajtó betöréséhez!');
  else if (h.kind === 'hut') toast(lobby, a.pid, 'A kunyhó ajtaja zárva. Furcsa illat szivárog ki alóla.');
  else toast(lobby, a.pid, 'Zárva — ez nem a te házad.');
}

function onExit(lobby, a, ws, msg) {
  if (msg.x != null && !onMove(lobby, a, ws, msg)) return;
  const h = WD(lobby).HOMES[a.area - 1];
  if (!h) return;
  if (Math.floor(a.x / T) !== h.mat.x || Math.floor(a.y / T) !== h.mat.y) return;
  teleport(lobby, a, h.front[0], h.front[1]);
}

/* ==================================================================== beszéd */

function onSay(lobby, p, a, msg) {
  let text = String(msg.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!text) return;
  const t = now();
  if (t - a.lastSay < SAY_COOLDOWN_MS) return;
  a.lastSay = t;
  const game = GAME(lobby);
  const g = lobby.g;
  const deliver = (pred, extra) => {
    const out = JSON.stringify(Object.assign({ t: 'say', id: p.id, text }, extra || {}));
    for (const s of g.sockets) {
      const b = g.avatars[s.pid];
      if (b && pred(b)) s.ws.send(out);
    }
  };

  if (game && !a.alive) return deliver(b => !b.alive, { ch: 'szellem' });
  if (game && a.dyingUntil) { text = '…segítség…'; }

  // Titkos csatornák: /k szabadkőművesek, /sz szerelmesek. Farkasalakban csak a falka hall.
  if (game && a.wolfForm) return deliver(b => b.alive && isWolf(lobby, b.pid), { ch: 'falka' });
  if (game && /^\/k\s/i.test(text) && abilityOf(lobby, p.id) === 'mason') {
    text = text.replace(/^\/k\s+/i, '');
    return deliver(b => b.pid === p.id || (b.alive && abilityOf(lobby, b.pid) === 'mason'), { ch: 'kőművesek' });
  }
  if (game && /^\/sz\s/i.test(text) && game.lovers && game.lovers.includes(p.id)) {
    text = text.replace(/^\/sz\s+/i, '');
    return deliver(b => game.lovers.includes(b.pid), { ch: 'szerelmesek' });
  }
  deliver(b => b.area === a.area && Math.hypot(b.x - a.x, b.y - a.y) <= FALU.HEAR_RADIUS && (b.alive || !game || !b.alive));
}

/* ============================================================ gyorsjelzések */

const PINGS = { 1: { emoji: '❗', text: 'Gyanús!' }, 2: { emoji: '👉', text: 'Ide gyertek!' }, 3: { emoji: '⚠️', text: 'Veszély!' }, 4: { emoji: '🆘', text: 'Segítség!' } };
const PING_RANGE = 16 * T;
const PING_COOLDOWN_MS = 2500;

/** Gyorsjelzés: mint egy kiáltás — a környéken látják. A „Gyanús!” a melletted állóra mutat. */
function onPing(lobby, p, a, msg) {
  const k = msg.k | 0;
  if (!PINGS[k]) return;
  const t = now();
  if (t - (a.lastPing || 0) < PING_COOLDOWN_MS) return;
  a.lastPing = t;
  let x = a.x, y = a.y, target = null;
  if (k === 1) {
    // a legközelebbi alak, akit a jelző lát (névtelen farkasnál nincs név)
    let best = null, bd = 3 * T;
    for (const b of Object.values(lobby.g.avatars)) {
      if (b === a || b.area !== a.area || canSee(lobby, a, b) !== 1) continue;
      const d = dist(a, b);
      if (d <= bd) { best = b; bd = d; }
    }
    if (best) {
      x = best.x; y = best.y;
      const anon = best.wolfForm && !(isWolf(lobby, a.pid) || !a.alive);
      target = anon ? 'egy vérfarkas' : nameOf(lobby, best.pid);
    }
  }
  const game = GAME(lobby);
  const msgOut = JSON.stringify({
    t: 'ping', id: p.id, name: a.wolfForm ? 'Vérfarkas' : p.name, k, emoji: PINGS[k].emoji, text: PINGS[k].text,
    x: Math.round(x), y: Math.round(y), area: a.area, target, place: WD(lobby).placeName(x, y)
  });
  for (const s of lobby.g.sockets) {
    const b = lobby.g.avatars[s.pid];
    if (!b) continue;
    if (game && !game.result) {
      if (!a.alive && b.alive) continue;                                   // a holtak jelzését csak a holtak látják
      if (a.wolfForm && !isWolf(lobby, b.pid) && b !== a) continue;        // farkasalakban csak a falka
    }
    const vp = viewPoint(lobby, b);
    if (b === a || (vp.area === a.area && Math.hypot(vp.x - x, vp.y - y) <= PING_RANGE)) s.ws.send(msgOut);
  }
}

/* ================================================================= látótér */

function inLampLight(lobby, a) {
  const game = GAME(lobby);
  if (eventIs(lobby, 'storm')) return false;   // a vihar mindent elolt
  if (WD(lobby).LAMPS.some(([lx, ly], i) => !(game && game.lampsOut.has(i)) && Math.hypot(a.x - lx, a.y - ly) <= LAMP_LIGHT)) return true;
  // A töklámpások kisebb kört világítanak be.
  return WD(lobby).GLOWS.some(([gx, gy]) => Math.hypot(a.x - gx, a.y - gy) <= 2 * T);
}

function viewPoint(lobby, a) {
  if (a.peek && a.area > 0) {
    const h = WD(lobby).HOMES[a.area - 1];
    return { x: h.front[0], y: h.front[1] + 14, area: 0 };
  }
  return { x: a.x, y: a.y, area: a.area };
}

/** 0 = nem látja, 1 = látja, 2 = csak kiszagolja (farkas). */
function canSee(lobby, v, t) {
  if (v === t) return 1;
  if (v.sleeping && GAME(lobby) && !GAME(lobby).result) return 0;   // aki alszik, nem lát semmit
  const game = GAME(lobby);
  const over = game && game.result;
  if (game && !over) {
    if (!v.alive) return v.area === t.area ? 1 : 0;
    if (!t.alive) return 0;
  }
  const vp = viewPoint(lobby, v);
  if (vp.area !== t.area) return v.area === t.area ? 1 : 0;
  // A hegyen a sziklák eltakarják a kilátást — nappal is.
  if (vp.area === 0 && WD(lobby).sightBlocked(vp.x, vp.y, t.x, t.y)) return 0;
  const d = Math.hypot(vp.x - t.x, vp.y - t.y);
  // Ködben nappal is csak a közelben látni.
  if (vp.area === 0 && !isNight(lobby) && eventIs(lobby, 'fog') && v.alive && GAME(lobby) && !GAME(lobby).result) return d <= 7 * T ? 1 : 0;
  if (vp.area !== 0 || !isNight(lobby)) return 1;
  let r = NIGHT_SEE;
  if (v.peek) r = abilityOf(lobby, v.pid) === 'littlegirl' ? GIRL_SEE : NIGHT_SEE;
  else if (v.wolfForm) r = WOLF_SEE;
  else r = NEEDS.nightSee(lobby, needsCtx(lobby), v, game && abilityOf(lobby, v.pid) === 'insomniac' ? NIGHT_SEE * 2 : NIGHT_SEE);
  if (!v.wolfForm) r *= WD(lobby).MAP.fogMul || 1;   // Halloweenkor köd
  if (v.wolfForm && eventIs(lobby, 'moon')) r *= 1.3;
  if (eventIs(lobby, 'storm') || eventIs(lobby, 'fog')) r *= v.wolfForm ? 0.8 : 0.6;
  if (d <= r) return 1;
  // Aki lámpással jár, azt messziről is látni.
  // Viharban a kézi lámpás fénye is csak a közelben látszik.
  const lanternSee = eventIs(lobby, 'storm') ? 3 * T : LAMP_SEE;
  if (d <= LAMP_SEE && inLampLight(lobby, t)) return 1;
  if (d <= lanternSee && NEEDS.lanternOn(lobby, needsCtx(lobby), t)) return 1;
  if (v.wolfForm && d <= SCENT) return 2;
  return 0;
}

/** Felismeri-e a néző a farkasalakot (a szobagazda beállítása szerint). */
function nameShown(lobby, viewer, wolf) {
  const mode = lobby.settings.wolfName;
  if (mode === 'always') return true;
  if (mode === 'close') return viewer.area === wolf.area && dist(viewer, wolf) <= 1.5 * T;
  return false;
}

/** Mit csinál most a játékos (a többiek ebből animálnak). */
const ACT_CODES = {
  inspect: 'work',
  'n:chop': 'chop', 'n:berry': 'berry', 'n:water': 'water', 'n:cook': 'cook', 'n:oil': 'oil',
  barricade: 'hammer', seer: 'peer', pick: 'pick', task: 'task', break: 'break', transform: 'transform'
};
function actCode(a) {
  if (a.fishing) return 'fish';
  if (a.hold) return a.hold.act.anim || ACT_CODES[a.hold.act.id] || 'work';
  return 0;
}

/** Arra a pontra, amivel a játékos épp dolgozik (fa, kút, ajtó…). */
function targetOf(lobby, a, act) {
  const tile = chars => WD(lobby).nearTile(a.x, a.y, chars, 28);
  let t = null;
  if (act.spot) { const [x, y] = act.spot.split(',').map(Number); t = { cx: x * T + 8, cy: y * T + 8 }; }
  else if (act.id === 'n:water') t = tile(['W']);
  else if (act.id === 'n:cook') t = tile(['f', 'u']);
  else if (act.id === 'n:oil') t = tile(['a']);
  else if (act.id === 'barricade') t = tile(['M']);
  else if (act.id === 'break' || act.id === 'pick') t = tile(['D']);
  else if (act.id === 'seer') t = tile(['O']);
  return t ? [t.cx, t.cy] : null;
}

function faceTo(a, x, y) {
  const dx = x - a.x, dy = y - a.y;
  a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
}

function snapshotFor(lobby, pid) {
  const g = lobby.g;
  const game = GAME(lobby);
  const me = g.avatars[pid];
  const t = now();
  const out = { t: 's', p: [] };
  if (!me) return out;
  const knowsWolves = game && (isWolf(lobby, pid) || (roleOf(lobby, pid) === 'minion' && !game.drunk.has(pid)) || !me.alive);
  const girl = game && me.peek && abilityOf(lobby, pid) === 'littlegirl';
  let scentN = 0;
  for (const p of lobby.players) {
    const a = g.avatars[p.id];
    if (!a) continue;
    const vis = canSee(lobby, me, a);
    if (!vis) continue;
    let flags = 0;
    if (a.wolfForm) flags |= 1;
    if (a.dyingUntil) flags |= 2;
    if (game && !a.alive) flags |= 4;
    if (a.transformUntil > t) flags |= 8;
    if (knowsWolves && isWolf(lobby, p.id)) flags |= 16;
    if (a.stunUntil > t) flags |= 32;
    if (vis === 2) flags |= 128;
    if (NEEDS.lanternOn(lobby, needsCtx(lobby), a)) flags |= 256;
    if (a.sleeping) flags |= 2048;
    let id = p.id;
    if (p.id !== pid && game && !game.result) {
      if (vis === 2) id = 's:' + (scentN++);
      else if (a.wolfForm && !knowsWolves && !girl && !nameShown(lobby, me, a)) id = 'w:' + Math.max(0, game.wolfOrder.indexOf(p.id));
    }
    out.p.push([id, Math.round(a.x * 10) / 10, Math.round(a.y * 10) / 10, a.dir, a.moving ? 1 : 0, flags, actCode(a), a.carry && !a.wolfForm ? CARRY[a.carry] : 0]);
  }
  if (game && knowsWolves) {
    out.eyes = Object.values(g.avatars).filter(a => a.peek && a.alive && abilityOf(lobby, a.pid) === 'littlegirl').map(a => a.area - 1);
  }
  if (game && game.lovers && game.lovers.includes(pid)) {
    const other = g.avatars[game.lovers.find(id => id !== pid)];
    if (other && other.alive) out.love = [Math.round(other.x), Math.round(other.y), other.area];
  }
  return out;
}

function litHomes(lobby) {
  const set = new Set();
  for (const a of Object.values(lobby.g.avatars)) if (a.area > 0 && (a.alive || !GAME(lobby))) set.add(a.area - 1);
  return [...set].sort((x, y) => x - y);
}

/* ============================================================== képességek */

function livingNear(lobby, a, maxD, pred) {
  let best = null, bd = maxD;
  for (const b of Object.values(lobby.g.avatars)) {
    if (b === a || !b.alive || b.area !== a.area) continue;
    const d = dist(a, b);
    if (d <= bd && (!pred || pred(b))) { best = b; bd = d; }
  }
  return best;
}

function homeAtFront(lobby, a) {
  if (a.area !== 0) return null;
  return WD(lobby).HOMES.find(h => Math.hypot(a.x - h.front[0], a.y - h.front[1]) <= DOOR_REACH) || null;
}

function windowAtFront(lobby, a) {
  if (a.area !== 0) return null;
  for (const h of WD(lobby).HOMES) {
    if (isPublic(h)) continue;
    for (const w of h.windows) {
      if (Math.hypot(a.x - (w.x * T + 8), a.y - ((w.y + 1) * T + 7)) <= 12) return h;
    }
  }
  return null;
}

function roomSpot(lobby, a, chars, reach, offsetY) {
  if (a.area <= 0) return false;
  const r = WD(lobby).HOMES[a.area - 1].room;
  for (let y = r.y0; y <= r.y1; y++) {
    for (let x = r.x0; x <= r.x1; x++) {
      if (chars.includes(WD(lobby).tileAt(x, y)) && Math.hypot(a.x - (x * T + 8), a.y - ((y + offsetY) * T + 8)) <= reach) return true;
    }
  }
  return false;
}

/** Ki őrzi most az adott ház ajtaját (élő testőr, aki ott áll, és nem tegnap is ott állt). */
function guardOf(lobby, homeId) {
  const game = GAME(lobby);
  const h = WD(lobby).HOMES[homeId];
  return Object.values(lobby.g.avatars).find(b =>
    b.alive && b.area === 0 && abilityOf(lobby, b.pid) === 'bodyguard' && game.guardLast[b.pid] !== homeId &&
    Math.hypot(b.x - h.front[0], b.y - h.front[1]) <= DOOR_REACH + 4) || null;
}

function breakTime(lobby, homeId) {
  const game = GAME(lobby);
  let ms = BREAK_MS + (game.planks[homeId] || 0) * PLANK_MS;
  const inside = Object.values(lobby.g.avatars).filter(b => b.alive && b.area === homeId + 1);
  if (inside.filter(b => abilityOf(lobby, b.pid) === 'mason').length >= 2) ms *= 2;
  return ms;
}

/** Mit tehet most a játékos az [E] és az [R] gombbal. A címke a gomb melletti felirat. */
function actionsFor(lobby, a) {
  const game = GAME(lobby);
  const t = now();
  const out = { E: null, R: null };
  if (!game || game.result || !a.alive || a.dyingUntil || a.stunUntil > t) return out;
  const role = abilityOf(lobby, a.pid);
  const realRole = roleOf(lobby, a.pid);
  const night = isNight(lobby);
  const day = isDaytime(lobby);
  const outside = a.area === 0;
  const name = b => nameOf(lobby, b.pid);

  /* ---- [E] ---- */
  const E = (() => {
    if (a.wolfForm) {
      const prey = livingNear(lobby, a, 22, b => !isWolf(lobby, b.pid) && !b.dyingUntil);
      if (prey) return game.killUsed ? { label: 'Ma éjjel már ejtettetek áldozatot' } : { id: 'attack', label: 'Támadás!', target: prey.pid };
      const h = homeAtFront(lobby, a);
      if (h && !isPublic(h) && !game.broken.has(h.id)) {
        if (guardOf(lobby, h.id)) return { label: 'A testőr őrzi ezt az ajtót' };
        return { id: 'break', label: 'Ajtót betörni', ms: breakTime(lobby, h.id), home: h.id };
      }
      return null;
    }
    if (role === 'witch' && game.witchHeal) {
      const d = livingNear(lobby, a, 22, b => b.dyingUntil > 0);
      if (d) return { id: 'heal', label: 'Megmenteni: ' + name(d), target: d.pid };
    }
    if (night && outside && role === 'seer' && !game.seerUsed.has(a.pid)) {
      const h = windowAtFront(lobby, a);
      if (h) return { id: 'seer', label: 'Benézni az ablakon', ms: SEER_MS, home: h.id };
    }
    if (night && outside && role === 'robber' && !game.robberUsed.has(a.pid)) {
      const h = homeAtFront(lobby, a);
      if (h && h.id !== a.home && !isPublic(h) && !game.broken.has(h.id)) return { id: 'pick', label: 'Zárat feszíteni', ms: LOCKPICK_MS, home: h.id };
    }
    if (night && !outside && role === 'robber' && !game.robberUsed.has(a.pid) && a.area - 1 !== a.home && roomSpot(lobby, a, ['c'], 22, 0)) {
      const owner = Object.values(lobby.g.avatars).find(b => b.alive && b.home === a.area - 1 && b !== a);
      if (owner) return { id: 'steal', label: 'Szerepkártyát cserélni a ládában', target: owner.pid };
    }
    if (day && game.day === 1 && role === 'cupid' && !game.lovers) {
      const b = livingNear(lobby, a, TOUCH, b => !game.cupidPicks.includes(b.pid));
      if (b) return { id: 'arrow', label: 'Nyilat lőni: ' + name(b), target: b.pid };
    }
    if (day && role === 'troublemaker' && game.tmUsedDay !== game.day) {
      const b = livingNear(lobby, a, TOUCH, b => !game.tmTouch.includes(b.pid));
      if (b) return { id: 'touch', label: 'Megérinteni: ' + name(b) + ' (' + (game.tmTouch.length + 1) + '/2)', target: b.pid };
    }
    if (day && game.day === 1 && realRole === 'doppelganger' && !game.dgDone) {
      const b = livingNear(lobby, a, TOUCH);
      if (b) return { id: 'copy', label: 'Lemásolni: ' + name(b), target: b.pid };
    }
    // Munka: ha itt van teendőd, az elsőbbséget kap; a puszta „előbb ezt hozd” tipp csak a végén.
    let jobHint = null;
    if (phaseOf(lobby) === 'day') {
      const job = jobAction(lobby, a);
      if (job && job.id) return job;
      jobHint = job;
    }
    if (night && outside && lobby.settings.nightTasks !== false) {
      const task = WD(lobby).TASKS.find(tk => Math.hypot(a.x - tk.x, a.y - tk.y) <= 16);
      if (task && !(game.tasksDone[a.pid] && game.tasksDone[a.pid].has(task.id))) {
        return { id: 'task', label: task.label, ms: task.ms, task: task.id };
      }
    }
    if (lobby.settings.corpses === 'inspect') {
      const done = game.inspected && game.inspected[a.pid];
      const c = game.corpses.find(c => !c.hanged && c.area === a.area && Math.hypot(c.x - a.x, c.y - a.y) <= 20 && !(done && done.includes(c.id)));
      if (c) return { id: 'inspect', label: 'Megvizsgálni: ' + nameOf(lobby, c.id), ms: 2500, target: c.id };
    }
    // Az ablak elsőbbséget kap (mellette áll az ágy is).
    if (!outside && roomSpot(lobby, a, ['n'], 14, 1)) return { id: 'peek', label: a.peek ? 'Abbahagyni a leselkedést' : 'Kilesni az ablakon' };
    const need = NEEDS.actionE(lobby, needsCtx(lobby), a);
    if (need) return need;
    if (jobHint) return jobHint;
    if (!outside) {
      const h = WD(lobby).HOMES[a.area - 1];
      const mx = h.mat.x * T + 8, my = h.mat.y * T + 8;
      const onMat = Math.floor(a.x / T) === h.mat.x && Math.floor(a.y / T) === h.mat.y;
      if (!onMat && Math.hypot(a.x - mx, a.y - my) <= 24 && !isPublic(h)) {
        const n = game.planks[h.id] || 0;
        // Deszkát csak az szegezhet, akinek van vágott fája.
        if (n < 3 && !(a.need && a.need.logs > 0)) return { label: 'Barikádhoz fa kell — vágj egyet egy fáról!' };
        if (n < 3) return { id: 'barricade', label: 'Deszkát szegezni az ajtóra (' + n + '/3) · 1 fa', ms: BARRICADE_MS, home: h.id };
      }
    }
    return null;
  })();

  /* ---- [R] ---- */
  const R = (() => {
    if (realRole === 'werewolf' && night) {
      return a.wolfForm ? { id: 'revert', label: 'Visszaváltozni' } : { id: 'transform', label: 'Átváltozni', ms: TRANSFORM_MS };
    }
    if (role === 'witch' && night && game.witchPoison) {
      const b = livingNear(lobby, a, 22);
      if (b) return { id: 'poison', label: 'Megmérgezni: ' + name(b), target: b.pid };
    }
    if (role === 'hunter' && night && outside && !game.trapUsed.has(a.pid)) return { id: 'trap', label: 'Csapdát rakni' };
    if (role === 'minion' && night && outside && !game.minionUsed.has(a.pid)) {
      const i = WD(lobby).LAMPS.findIndex(([lx, ly], i) => !game.lampsOut.has(i) && Math.hypot(a.x - lx, a.y - ly) <= 26);
      if (i >= 0) return { id: 'lampOut', label: 'Eloltani a lámpást', lamp: i };
      return { id: 'erase', label: 'Eltakarítani a közeli nyomokat' };
    }
    if (role === 'tanner' && night && outside && !game.tannerUsed.has(a.pid)) return { id: 'fake', label: 'Hamis mancsnyomokat hagyni' };
    if (role === 'cupid' && day && game.day === 1 && !game.lovers && !game.cupidPicks.includes(a.pid)) {
      return { id: 'arrowSelf', label: 'Magadra lőni' };
    }
    return null;
  })();

  out.E = E; out.R = R;
  return out;
}

const sameAct = (x, y) => x && y && x.id === y.id && x.target === y.target && x.home === y.home && x.task === y.task;

function onAct(lobby, a, ws, msg) {
  const k = msg.k === 'R' ? 'R' : 'E';
  if (k === 'E' && msg.on && a.fishing) { NEEDS.fishPress(lobby, needsCtx(lobby), a); lobby.g.dirty = true; return; }
  if (msg.on && a.sleeping) {
    if (!a.sleepUntil) NEEDS.wake(lobby, needsCtx(lobby), a, '🥱 Felkeltél.');
    lobby.g.dirty = true;
    return;
  }
  if (!msg.on) {
    if (a.hold && a.hold.k === k) cancelHold(lobby, a);
    return;
  }
  if (a.hold) return;
  const act = actionsFor(lobby, a)[k];
  if (!act) return;
  if (!act.id) { toast(lobby, a.pid, act.label); return; }
  if (act.ms) {
    const t = now();
    a.hold = { k, act, until: t + act.ms, x: a.x, y: a.y, nextNoise: t + 1500 };
    if (act.id === 'transform') a.transformUntil = a.hold.until;
    const tp = targetOf(lobby, a, act);
    if (tp) faceTo(a, tp[0], tp[1]);
    send(ws, { t: 'hold', label: act.label, ms: act.ms, dir: a.dir });
    lobby.g.dirty = true;
    return;
  }
  perform(lobby, a, act);
}

function cancelHold(lobby, a) {
  if (!a.hold) return;
  a.hold = null;
  a.transformUntil = 0;
  sendTo(lobby, a.pid, { t: 'hold', end: true, ok: false });
  lobby.g.dirty = true;
}

function perform(lobby, a, act) {
  const game = GAME(lobby);
  const g = lobby.g;
  const t = now();
  const target = act.target ? g.avatars[act.target] : null;
  const me = a.pid;
  g.dirty = true;
  if (act.id.startsWith('n:')) { NEEDS.perform(lobby, needsCtx(lobby), a, act); return; }

  switch (act.id) {
    case 'attack': return wolfAttack(lobby, a, target);

    case 'break': {
      const h = WD(lobby).HOMES[act.home];
      game.broken.add(h.id);
      sendDoors(lobby);
      fx(lobby, 'break', h.front[0], h.door.y * T + 10, 0);
      fx(lobby, 'break', h.spawn[0], h.spawn[1] + 16, h.id + 1);
      noise(lobby, h.front[0], h.front[1], '💥 Recsegve betört egy ajtó', me);
      for (const b of Object.values(g.avatars)) {
        if (b.area !== h.id + 1) continue;
        NEEDS.wake(lobby, needsCtx(lobby), b);
        toast(lobby, b.pid, '💥 BETÖRTÉK AZ AJTÓT!');
      }
      return enterHome(lobby, a, h);
    }

    case 'heal':
      if (!target || !target.dyingUntil) return;
      target.dyingUntil = 0;
      game.witchHeal = false;
      fx(lobby, 'heal', target.x, target.y, target.area);
      toast(lobby, me, '🧪 Megmentetted ' + nameOf(lobby, target.pid) + ' életét. Az életmentő italod elfogyott.');
      toast(lobby, target.pid, '🧪 Valaki egy italt öntött a szádba… túlélted!');
      sendRole(lobby, me);
      return;

    case 'seer': {
      game.seerUsed.add(me);
      const h = WD(lobby).HOMES[act.home];
      const inside = Object.values(g.avatars).filter(b => b.alive && b.area === h.id + 1);
      const owners = lobby.players.filter(p => g.avatars[p.id].home === h.id).map(p => p.name);
      if (!inside.length) {
        addJournal(lobby, me, '🔮 ' + (owners.length ? owners.join(' és ') + ' háza' : 'A ház') + ' üres volt az éjjel — nincs otthon.');
      } else {
        const b = inside.find(x => x.home === h.id) || pick(inside);
        addJournal(lobby, me, '🔮 ' + nameOf(lobby, b.pid) + ' szerepe: ' + roleLabel(roleOf(lobby, b.pid)) + '.');
      }
      return;
    }

    case 'pick': {
      const h = WD(lobby).HOMES[act.home];
      for (const b of Object.values(g.avatars)) if (b.alive && b.area === h.id + 1) toast(lobby, b.pid, '🥷 Valaki besurrant a házadba!');
      return enterHome(lobby, a, h);
    }

    case 'steal': {
      if (!target) return;
      game.robberUsed.add(me);
      [game.roles[me], game.roles[target.pid]] = [game.roles[target.pid], game.roles[me]];
      [game.shown[me], game.shown[target.pid]] = [game.shown[target.pid], game.shown[me]];
      game.drunk.delete(me);
      game.robbed.push(target.pid);
      addJournal(lobby, me, '🥷 Elcserélted a lapod ' + nameOf(lobby, target.pid) + ' lapjával. Új szereped: ' + roleLabel(game.shown[me]) + '.');
      sendRole(lobby, me);
      sendRolesTo(lobby, id => isWolf(lobby, id) || roleOf(lobby, id) === 'minion');
      return;
    }

    case 'arrow': case 'arrowSelf': {
      const pid = act.id === 'arrowSelf' ? me : act.target;
      if (game.cupidPicks.includes(pid)) return;
      game.cupidPicks.push(pid);
      toast(lobby, me, '💘 Talált! (' + game.cupidPicks.length + '/2)');
      if (game.cupidPicks.length === 2) {
        game.lovers = game.cupidPicks.slice();
        for (const id of game.lovers) {
          const other = game.lovers.find(x => x !== id) || id;
          toast(lobby, id, '💘 Szerelmes lettél: ' + nameOf(lobby, other) + '! (/sz-szel írhattok egymásnak)');
          sendRole(lobby, id);
        }
      }
      return;
    }

    case 'touch':
      if (!target) return;
      game.tmTouch.push(target.pid);
      if (game.tmTouch.length === 2) {
        game.tmUsedDay = game.day;
        toast(lobby, me, '🃏 Kész. Éjjel ' + game.tmTouch.map(id => nameOf(lobby, id)).join(' és ') + ' szerepe helyet cserél.');
      } else toast(lobby, me, '🃏 Megérintetted ' + nameOf(lobby, target.pid) + '-t. Még egy ember kell.');
      return;

    case 'copy': {
      if (!target) return;
      game.dgDone = true;
      const copied = roleOf(lobby, target.pid) === 'drunk' || game.drunk.has(target.pid) ? 'villager' : roleOf(lobby, target.pid);
      game.roles[me] = copied;
      game.shown[me] = copied;
      addJournal(lobby, me, '🎭 Lemásoltad ' + nameOf(lobby, target.pid) + ' szerepét: ' + roleLabel(copied) + '.');
      sendRole(lobby, me);
      if (copied === 'werewolf') sendRolesTo(lobby, id => isWolf(lobby, id) || roleOf(lobby, id) === 'minion');
      if (copied === 'witch') a.home = WD(lobby).HOMES.find(h => h.kind === 'hut').id;
      return;
    }

    case 'job': return doJob(lobby, a, act);

    case 'task':
      (game.tasksDone[me] = game.tasksDone[me] || new Set()).add(act.task);
      toast(lobby, me, '✔ Kész — hajnalban kiderül, mire bukkantál.');
      return;

    case 'inspect': {
      const c = game.corpses.find(x => x.id === act.target);
      if (!c) return;
      game.inspected = game.inspected || {};
      (game.inspected[me] = game.inspected[me] || []).push(c.id);
      addJournal(lobby, me, '🔍 ' + nameOf(lobby, c.id) + ' holtteste: ' + (CORPSE_TRUTH[c.cause] || 'semmi különös.'));
      return;
    }

    case 'peek':
      a.peek = !a.peek;
      sendTo(lobby, me, { t: 'peek', on: a.peek });
      return;

    case 'barricade':
      if (!a.need || a.need.logs <= 0) return;
      a.need.logs--;
      game.planks[act.home] = Math.min(3, (game.planks[act.home] || 0) + 1);
      sendDoors(lobby);
      fx(lobby, 'hammer', a.x, a.y, a.area);
      return;

    case 'transform':
      fx(lobby, 'transform', a.x, a.y, a.area);
      a.wolfForm = true;
      a.transformUntil = 0;
      a.lastPrint = null;
      a.peek = false;
      sendTo(lobby, me, { t: 'peek', on: false });
      toast(lobby, me, '🐺 Átváltoztál!');
      return;

    case 'revert':
      fx(lobby, 'revert', a.x, a.y, a.area);
      a.wolfForm = false;
      return;

    case 'poison':
      if (!target) return;
      game.poisoned.add(target.pid);
      game.witchPoison = false;
      sendTo(lobby, me, { t: 'fx', kind: 'poison', x: Math.round(target.x), y: Math.round(target.y), area: target.area });
      toast(lobby, me, '🧪 Megmérgezted ' + nameOf(lobby, target.pid) + '-t. Hajnalban hat.');
      sendRole(lobby, me);
      return;

    case 'trap':
      game.trapUsed.add(me);
      game.traps.push({ x: Math.round(a.x), y: Math.round(a.y), owner: me });
      sendTo(lobby, me, { t: 'traps', list: game.traps.filter(x => x.owner === me) });
      toast(lobby, me, '🪤 Csapda élesítve.');
      return;

    case 'lampOut':
      game.minionUsed.add(me);
      game.lampsOut.add(act.lamp);
      sendLamps(lobby);
      fx(lobby, 'lampOut', WD(lobby).LAMPS[act.lamp][0], WD(lobby).LAMPS[act.lamp][1], 0);
      return;

    case 'erase':
      game.minionUsed.add(me);
      game.pendingPrints = game.pendingPrints.filter(([x, y]) => Math.hypot(x - a.x, y - a.y) > 48);
      toast(lobby, me, '🧹 Eltüntetted a közeli nyomokat.');
      return;

    case 'fake':
      game.tannerUsed.add(me);
      a.fakeUntil = t + 6000;
      a.lastPrint = null;
      toast(lobby, me, '🐾 Hat másodpercig mancsnyomokat hagysz.');
      return;
  }
}

function wolfAttack(lobby, wolf, target) {
  const game = GAME(lobby);
  const g = lobby.g;
  const t = now();
  if (!target || !target.alive || target.dyingUntil || game.killUsed) return;

  // A testőr: önmagát vagy a mellette állót éjjelente egyszer megvédi.
  const guard = Object.values(g.avatars).find(b =>
    b.alive && !b.dyingUntil && abilityOf(lobby, b.pid) === 'bodyguard' && !game.repelUsed.has(b.pid) &&
    b.area === target.area && (b === target || dist(b, target) <= 24));
  if (guard) {
    game.repelUsed.add(guard.pid);
    wolf.stunUntil = t + 3000;
    fx(lobby, 'repel', wolf.x, wolf.y, wolf.area);
    cancelHold(lobby, wolf);
    toast(lobby, guard.pid, '🛡️ Visszavertél egy farkastámadást!');
    toast(lobby, wolf.pid, '🛡️ Valaki visszavert! 3 mp-re megbénultál.');
    if (guard !== target) toast(lobby, target.pid, '🛡️ Egy farkas rád vetette magát, de valaki visszaverte!');
    noise(lobby, target.x, target.y, '⚔️ Dulakodás zaja hallatszik');
    return;
  }

  game.killUsed = true;

  // A vén az első támadást túléli.
  if (abilityOf(lobby, target.pid) === 'elder' && !game.elderHit.has(target.pid)) {
    game.elderHit.add(target.pid);
    wolf.stunUntil = t + 2000;
    fx(lobby, 'repel', wolf.x, wolf.y, wolf.area);
    toast(lobby, target.pid, '🧓 Fellökted a támadót és elmenekültél! A következő támadást már nem éled túl.');
    toast(lobby, wolf.pid, '🧓 Az öreg fellökött és elmenekült!');
    noise(lobby, target.x, target.y, '😱 Velőtrázó sikoly');
    return;
  }

  target.dyingUntil = t + DYING_MS;
  target.peek = false;
  NEEDS.wake(lobby, needsCtx(lobby), target);
  fx(lobby, 'attack', target.x, target.y, target.area, { victim: target.pid });
  cancelHold(lobby, target);
  sendTo(lobby, target.pid, { t: 'dying', until: target.dyingUntil });
  sendTo(lobby, target.pid, { t: 'peek', on: false });
  noise(lobby, target.x, target.y, '😱 Fájdalmas kiáltás', wolf.pid);
  // A boszorkány megérzi, ki haldoklik és hol.
  for (const b of Object.values(g.avatars)) {
    if (b.alive && abilityOf(lobby, b.pid) === 'witch' && game.witchHeal) {
      sendTo(lobby, b.pid, {
        t: 'alert', id: target.pid, name: nameOf(lobby, target.pid),
        x: Math.round(target.x), y: Math.round(target.y), area: target.area,
        place: WD(lobby).placeName(target.area > 0 ? WD(lobby).HOMES[target.area - 1].front[0] : target.x,
                              target.area > 0 ? WD(lobby).HOMES[target.area - 1].front[1] : target.y),
        until: target.dyingUntil
      });
    }
  }
}

/* ================================================================= léptetés */

function tickHolds(lobby, t) {
  for (const a of Object.values(lobby.g.avatars)) {
    if (!a.hold) continue;
    const h = a.hold;
    const now_ = actionsFor(lobby, a)[h.k];
    if (!sameAct(now_, h.act)) { cancelHold(lobby, a); continue; }
    if (h.act.id === 'break' && t >= h.nextNoise) {
      h.nextNoise = t + 3000;
      const home = WD(lobby).HOMES[h.act.home];
      noise(lobby, home.front[0], home.front[1], '🚪 Dörömbölés hallatszik', a.pid);
      for (const b of Object.values(lobby.g.avatars)) {
        if (b.area !== home.id + 1) continue;
        NEEDS.wake(lobby, needsCtx(lobby), b);
        toast(lobby, b.pid, '🚪 Valaki betöri az ajtódat!!');
      }
    }
    if (t >= h.until) {
      a.hold = null;
      sendTo(lobby, a.pid, { t: 'hold', end: true, ok: true });
      perform(lobby, a, h.act);
    }
  }
}

function tickPlay(lobby, t) {
  const game = GAME(lobby);
  const g = lobby.g;
  if (!game || game.result) return;
  if (g.clock && t >= g.clock.end) { advance(lobby); if (game.result) return; }

  for (const a of Object.values(g.avatars)) {
    if (a.alive && a.dyingUntil && t >= a.dyingUntil) die(lobby, a.pid, 'wolf');
    if (a.transformUntil && !a.hold) a.transformUntil = 0;
  }
  if (game.pendingShot && t > game.pendingShot.until) {
    sendTo(lobby, game.pendingShot.pid, { t: 'shoot', targets: [], until: 0 });
    game.pendingShot = null;
  }
  if (game.result) return;
  tickHolds(lobby, t);
  const ctx = needsCtx(lobby);
  for (const a of Object.values(g.avatars)) if (a.fishing) NEEDS.fishTick(lobby, ctx, a, t);
  if (!g.needsAt || t - g.needsAt >= 1000) {
    const dt = g.needsAt ? Math.min(5, (t - g.needsAt) / 1000) : 1;
    g.needsAt = t;
    NEEDS.tick(lobby, ctx, dt);
  }
}

function sendHints(lobby) {
  for (const s of lobby.g.sockets) {
    const a = lobby.g.avatars[s.pid];
    if (!a) continue;
    const acts = actionsFor(lobby, a);
    const hint = { t: 'hint', E: acts.E ? acts.E.label : null, R: acts.R ? acts.R.label : null,
                   Eon: !!(acts.E && acts.E.id), Ron: !!(acts.R && acts.R.id) };
    const key = JSON.stringify(hint);
    if (key !== s.hint) { s.hint = key; send(s.ws, hint); }
  }
}

let hintClock = 0;

setInterval(() => {
  const t = now();
  hintClock++;
  for (const lobby of live) {
    const g = lobby.g;
    if (!g || !g.sockets || !g.sockets.length) { live.delete(lobby); continue; }
    lobby.touched = t;

    // Gazdaváltás: ha a gazda nincs itt, egy online játékos veszi át.
    if (!g.sockets.some(s => s.pid === lobby.hostId)) {
      if (!g.hostGoneAt) g.hostGoneAt = t;
      if (t - g.hostGoneAt >= HOST_GRACE_MS) {
        const next = lobby.players.find(p => p.id !== lobby.hostId && g.sockets.some(s => s.pid === p.id));
        if (next) {
          const old = lobby.players.find(p => p.id === lobby.hostId);
          lobby.hostId = next.id;
          g.hostGoneAt = 0;
          broadcast(lobby, { t: 'toast', text: '👑 ' + next.name + ' lett az új szobagazda' + (old ? ' (' + old.name + ' elment).' : '.') });
        }
      }
    } else g.hostGoneAt = 0;

    if (g.rosterKey !== rosterKey(lobby)) rosterChanged(lobby);

    if (lobby.phase === 'play') tickPlay(lobby, t);

    let gone = false;
    for (const pid of Object.keys(g.avatars)) {
      if (!lobby.players.some(p => p.id === pid)) {
        delete g.avatars[pid];
        for (const s of g.sockets.filter(s => s.pid === pid)) s.ws.close(4001);
        gone = true;
      }
    }
    if (gone) { sendRoster(lobby); g.dirty = true; }

    // Éjjel a láthatóság folyamatosan változik (fények, haldoklás), ezért gyakrabban küldünk.
    const periodic = lobby.phase === 'play' && hintClock % 5 === 0;
    if (g.dirty || periodic) {
      g.dirty = false;
      for (const s of g.sockets) send(s.ws, snapshotFor(lobby, s.pid));
      const lit = litHomes(lobby);
      if (lit.join() !== g.lit) { g.lit = lit.join(); broadcast(lobby, { t: 'lit', h: lit }); }
    }
    if (hintClock % 4 === 0 || g.dirty) sendHints(lobby);
    if (hintClock % 5 === 0 && lobby.phase === 'play') {
      const ctx = needsCtx(lobby);
      for (const s of g.sockets) {
        const a = g.avatars[s.pid];
        if (!a) continue;
        const st = JSON.stringify(NEEDS.stateFor(lobby, ctx, a));
        if (st !== s.needs) { s.needs = st; s.ws.send(st); }
      }
      const fires = NEEDS.fires(lobby).join();
      if (fires !== g.fires) { g.fires = fires; broadcast(lobby, { t: 'fires', h: NEEDS.fires(lobby) }); }
    }
  }
}, TICK_MS).unref();

module.exports = {
  PRESETS,
  meta, defaultSettings, suggest, tick, view, action, reset, restore, chatAllowed, connect,
  _internal: { canSee, snapshotFor, litHomes, actionsFor, evaluate, makeClue, startGame, advance, sendRole, rollEvent }
};
