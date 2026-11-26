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
const SHOP = require('./public/falu/shop.js');
const ITEMS = require('./public/falu/items.js');
const NEEDS = require('./falu-needs.js');
const { now, shuffle, pick, cleanName, rid } = require('./util.js');
const BOTS = require('./falu-bots.js');

const T = FALU.TILE;
/** A szoba térképe (a gazda választja az előszobában). */
// A falu világa: a térkép, annyi lakóházzal, ahányan játszanak (4–12).
// Vadászatkor a térkép saját vadászpályája (ha van ilyen): házak, templom nélkül.
// A vadászat és a minijátékok (bújócska…) a vadászpályákon mennek; csak a falu mód épít lakóházas falut.
// (a spleefben a pálya játék közben változik: annak a szobának saját példánya van, lobby.g.world)
const WD = lobby => lobby.g.world || FALU.get(lobby.settings.map, lobby.settings.houses, lobby.settings.variant !== 'village');
const TICK_MS = 50;
const MAX_MSG_PER_SEC = 40;
const SAY_COOLDOWN_MS = 700;
const MOVE_BUDGET_SEC = 0.35;

// Látás éjjel
const NIGHT_SEE = 4.5 * T;
const LANTERN_SEE = 6 * T;   // égő lámpással ennyire látsz éjjel (lámpás nélkül csak a közvetlen környezeted)
const WOLF_SEE = 6.5 * T;
const SCENT = 10 * T;
const GIRL_SEE = 9 * T;
const LAMP_LIGHT = 3 * T;
const LAMP_SEE = 14 * T;
const HUNT_DARK_SEE = 2.5 * T;   // vadászatkor lámpás nélkül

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

/* A vérfarkas falu mód egyelőre ki van kapcsolva: csak a Vadászat választható.
   A kód megmaradt; FALU_VILLAGE=1 node server.js visszahozza. */
let VILLAGE = process.env.FALU_VILLAGE === '1';
const variants = () => (VILLAGE ? ['village', 'hunt', 'hide', 'bomb', 'survive', 'sumo', 'spleef', 'islands'] : ['hunt', 'hide', 'bomb', 'survive', 'sumo', 'spleef', 'islands']);
/** Ha a falu mód ki van kapcsolva, az előszobában lévő falu-módú szoba vadászatra áll át (a futó játék végigmehet; a minijátékok maradnak). */
function enforceVariant(lobby) {
  if (VILLAGE || lobby.phase !== 'lobby' || !lobby.settings || variants().includes(lobby.settings.variant)) return false;
  lobby.settings.variant = 'hunt';
  return true;
}

/* ================================================================ mód-felület */

/* Előbeállítások. Normál (alap): evés, ivás, favágás, lámpásolaj és éjjeli feladatok.
   Egyszerű: csak mozgás, beszélgetés, szavazás. Teljes: + alvás és kialvatlanság. */
const PRESETS = {
  simple: { needs: 0, needsAll: false, sleep: false, events: false, nightTasks: false, corpses: 'icon', trial: true },
  normal: { needs: 2, needsAll: true, sleep: false, events: true, nightTasks: true, corpses: 'inspect', trial: true },
  full:   { needs: 2, needsAll: true, sleep: true, events: true, nightTasks: true, corpses: 'inspect', trial: true }
};
/** Melyik előbeállításnak felel meg a mostani (vagy 'custom'). */
const presetOf = s => Object.keys(PRESETS).find(k => Object.entries(PRESETS[k]).every(([o, v]) => s[o] === v)) || 'custom';
/** Ajánlott szereposztás: egyszerű módban csak a könnyű szerepekkel. */
const recFor = (lobby, n) => FR.recommend(n == null ? lobby.players.length : n, lobby.settings.preset === 'simple');

function defaultSettings() {
  return {
    custom: false,
    preset: 'normal',
    ...PRESETS.normal,
    selected: FR.recommend(FR.MIN_PLAYERS),
    daySec: Number(process.env.FALU_DAY_SEC) || 150,
    voteSec: Number(process.env.FALU_VOTE_SEC) || 45,
    nightSec: Number(process.env.FALU_NIGHT_SEC) || 90,
    firstDayVote: false,
    // needs: éhség (+víz/meleg/olaj, ha needsAll): 0 ki, 1 laza, 2 normál, 3 kemény; sleep: alvás
    wolfName: 'hidden', // farkasalak neve: hidden | close | always
    bump: false,        // a játékosok nem léphetnek egymásba (alapból átmennek egymáson)
    // corpses: 'icon' (látszik a halál oka) | 'inspect' (meg kell vizsgálni); nightTasks: éjjeli ✦ feladatok
    map: FALU.DEFAULT_MAP,
    // events: véletlen események (telihold, vihar, vásárnap, köd)
    variant: VILLAGE ? 'village' : 'hunt',  // 'village' (vérfarkas falu) | 'hunt' (Vadászat: 1 farkas, 1 puskás vadász, aranygyűjtés)
    huntSec: 240,
    islands: '2v2'      // Lámpásszigetek felállása: 1v1 | 2v2 | 3v3 | 2v2v2 | 3v3v3
  };
}

function suggest(lobby) { return recFor(lobby); }

function reset(lobby) {
  lobby.phase = 'lobby';
  enforceVariant(lobby);
  if (!lobby.g || !lobby.g.avatars) {
    lobby.g = { avatars: {}, sockets: [], dirty: true, clock: null, lit: '', rosterKey: '', game: null };
    return;
  }
  const g = lobby.g;
  g.game = null;
  g.clock = null;
  g.again = [];
  delete g.world;
  for (const p of lobby.players) p.spectator = false;
  for (const a of Object.values(g.avatars)) { resetAvatar(a); a.spectator = false; }
  g.dirty = true;
}

function resetAvatar(a) {
  Object.assign(a, {
    alive: true, wolfForm: false, transformUntil: 0, dyingUntil: 0, stunUntil: 0,
    peek: false, hold: null, fakeUntil: 0, lastPrint: null, hintKey: '', sleeping: false, sleepUntil: 0, bloodyUntil: 0,
    disguise: null, propId: null, caught: false, sv: null, su: null, spl: null, kbSeq: 0, hist: null
  });
  a.home = a.baseHome;
}

/** Mentésből visszatöltés után: élő kapcsolat nincs, az időzítőket eltoljuk a kiesett idővel. */
function restore(lobby, delta) {
  const g = lobby.g;
  if (!g || !g.avatars) return reset(lobby);
  enforceVariant(lobby);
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
    a.bloodyUntil = shift(a.bloodyUntil);
  }
  if (g.clock) { g.clock.start += delta; g.clock.end += delta; }
  if (g.game && g.game.pendingShot) g.game.pendingShot.until += delta;
  const sp = g.game && g.game.sp;
  if (sp) {
    // a spleef pályája: újra a letört deszkákkal
    Object.defineProperty(g, 'world', { value: FALU.get(lobby.settings.map, lobby.settings.houses, true, true), writable: true, configurable: true, enumerable: false });
    for (const [x, y] of sp.broken) g.world.setTile(x, y, '~');
    sp.start += delta; sp.goAt += delta; g.game.goAt = sp.goAt; sp.cracks = []; sp.stones = []; sp.rotAt = 0;
  }
  if (g.game && g.game.sumo) { const su = g.game.sumo; su.start += delta; su.goAt += delta; g.game.goAt = su.goAt; }
  const sv = g.game && g.game.sv;
  if (sv) {
    sv.start += delta; sv.graceUntil += delta; sv.goAt = (sv.goAt || 0) + delta; if (sv.zone) { sv.zone.t0 += delta; sv.zone.t1 += delta; } sv.zoneAt = 0; sv.arrows = [];
    for (const a of Object.values(g.avatars)) if (a.sv) Object.assign(a.sv, { atkReady: 0, drawAt: 0, use: null, block: false, regenAt: shift(a.sv.regenAt), lastByAt: shift(a.sv.lastByAt) });
    if (sv.isl) {
      // lámpásszigetek: a pálya újra a barikádokkal, az időzítők eltolva
      Object.defineProperty(g, 'world', { value: FALU.get(lobby.settings.map, lobby.settings.houses, true, true), writable: true, configurable: true, enumerable: false });
      for (const k of Object.keys(sv.isl.bars || {})) { const [x, y] = k.split(',').map(Number); g.world.setTile(x, y, 'C'); }
      for (const tm of sv.isl.teams || []) tm.alertAt = 0;
      for (const a of Object.values(g.avatars)) {
        if (a.respawnAt) a.respawnAt = shift(a.respawnAt);
        if (a.sv) Object.assign(a.sv, { barAt: shift(a.sv.barAt), barReady: 0, invulnUntil: shift(a.sv.invulnUntil) });
      }
    }
  }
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
// Vadászatkor a kör egyetlen hosszú délután: a 20%-ánál kezd sötétedni, a 30%-ánál már éjszaka van.
const HUNT_NIGHT_AT = 0.3;
const isNight = lobby => {
  const c = lobby.g.clock;
  if (!c) return false;
  if (c.phase === 'night') return true;
  if (c.phase === 'survive') return !isIslands(lobby) && now() - c.start >= (c.end - c.start) * SV_NIGHT_AT;
  return (c.phase === 'hunt' || c.phase === 'seek') && now() - c.start >= (c.end - c.start) * HUNT_NIGHT_AT;
};
const isDaytime = lobby => ['day', 'vote', 'trial', 'judge'].includes(phaseOf(lobby));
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
/** Rövid felugró jelzés, ami a chatbe NEM kerül (pl. a bújócska találatai). */
const flash = (lobby, pid, text) => sendTo(lobby, pid, { t: 'flash', text });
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

/** A kinézet egy mezője (0, ha nincs). */
const lookOf = (a, k) => (a && a.look && a.look[k]) | 0;

/* ============================================================ állapotküldés */

function roster(lobby) {
  const game = GAME(lobby);
  return lobby.players.map(p => {
    const a = avatarOf(lobby, p);
    return {
      // A bunda és az ölési effekt elárulná a farkast: azt senki más nem kapja meg.
      id: p.id, name: p.name, look: SHOP.publicLook(a.look), pet: a.pet || null, level: a.level || 0, bot: !!p.bot,
      online: !!p.bot || lobby.g.sockets.some(s => s.pid === p.id),
      host: p.id === lobby.hostId,
      dead: !!(game && game.publicDead.has(p.id)),
      mayor: !!(game && game.mayor === p.id),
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

function islErr(lobby, n) {
  const sp = islSpec(lobby.settings.islands || '2v2');
  return n < sp.teams ? 'Ehhez a felálláshoz (' + (lobby.settings.islands || '2v2') + ') legalább ' + sp.teams + ' játékos kell.'
       : n > sp.teams * sp.size ? 'Ebbe a felállásba (' + (lobby.settings.islands || '2v2') + ') legfeljebb ' + sp.teams * sp.size + ' játékos fér.' : null;
}

function lobbyState(lobby) {
  syncHouses(lobby);
  const n = lobby.players.length;
  return {
    t: 'lobby', phase: lobby.phase, host: lobby.hostId, n,
    settings: lobby.settings,
    rec: recFor(lobby, n),
    variants: variants(),
    err: isSumo(lobby) ? (n < 2 ? 'A sumóhoz legalább 2 játékos kell.' : null)
       : isSpleef(lobby) ? (n < 2 ? 'A spleefhez legalább 2 játékos kell.' : null)
       : isIslands(lobby) ? islErr(lobby, n)
       : isSurvive(lobby) ? (n < 2 ? 'A túlélőversenyhez legalább 2 játékos kell.' : null)
       : isBomb(lobby) ? (n < 2 ? 'A bombás fogócskához legalább 2 játékos kell.' : null)
       : isHide(lobby) ? (n < 2 ? 'A bújócskához legalább 2 játékos kell.' : null)
       : isHunt(lobby) ? (n < 3 ? 'A vadászathoz legalább 3 játékos kell.' : null) : FR.validate(n, lobby.settings.selected)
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
  const info = { t: 'role', role: shown, mates: [], lover: null };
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

function lampsOut(lobby) {
  const game = GAME(lobby);
  const out = game ? [...game.lampsOut] : [];
  if (eventIs(lobby, 'storm')) for (let i = 0; i < WD(lobby).LAMPS.length; i++) if (!out.includes(i)) out.push(i);
  return out;
}
function sendLamps(lobby) { broadcast(lobby, { t: 'lamps', out: lampsOut(lobby) }); }

function sendPrints(lobby) {
  const game = GAME(lobby);
  broadcast(lobby, { t: 'prints', list: game ? game.prints : [] });
}

// Amit bárki lát egy holttesten: vér, dér, sápadtság. Az okot csak vizsgálat után tudod biztosan.
const CORPSE_LOOK = { wolf: 'blood', hunter: 'blood', knife: 'blood', arrow: 'blood', cold: 'frost', starve: 'pale', poison: 'plain', grief: 'plain', vote: 'plain' };
const CORPSE_TRUTH = {
  wolf: 'mély karmolásnyomok, tépett ruha — farkas végzett vele.',
  poison: 'lila ajkak, keserű szag a szája körül — megmérgezték.',
  starve: 'csont és bőr, kiszáradt ajkak — éhen-szomjan halt.',
  cold: 'dérlepte bőr, kékes ujjak — megfagyott.',
  grief: 'egy összegyűrt szerelmes levelet szorongat — belehalt a bánatba.',
  hunter: 'golyó ütötte seb — a vadász lőtte le.',
  vote: 'a falu akasztotta fel.'
};

/** Amit a holttestekből bárki láthat: csak a már kihirdetett halottakét (az éjszakaiakét hajnaltól), és az okot csak ha nem titok. */
function corpseList(lobby) {
  const game = GAME(lobby);
  if (!game) return [];
  const icon = lobby.settings.corpses === 'icon' || isArena(lobby);
  return game.corpses.filter(c => game.publicDead.has(c.id)).map(c => ({
    id: c.id, x: c.x, y: c.y, area: c.area, hanged: c.hanged, look: c.look,
    cause: icon || c.cause === 'vote' || c.cause === 'hunter' ? c.cause : undefined
  }));
}
function sendCorpses(lobby) { broadcast(lobby, { t: 'corpses', list: corpseList(lobby) }); }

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

/** Mint az fx, de csak annak, aki látja a helyet (és a megadott érintetteknek). */
function fxSeen(lobby, kind, x, y, area, opts, also) {
  const msg = JSON.stringify(Object.assign({ t: 'fx', kind, x: Math.round(x), y: Math.round(y), area }, opts || {}));
  const spot = { pid: null, x, y, area, alive: true, lamp: false };
  for (const s of lobby.g.sockets) {
    const b = lobby.g.avatars[s.pid];
    if (b && ((also || []).includes(s.pid) || canSee(lobby, b, spot) === 1)) s.ws.send(msg);
  }
}

/* =============================================================== kapcsolat */

/* ============================================================ fiókok, arany */

let ACC = null;
/** A szerver adja át a fiókkezelőt: ebből megy a jutalom és a ruhatár. */
function useAccounts(acc) { ACC = acc; }
const uidOf = (lobby, pid) => { const p = lobby.players.find(x => x.id === pid); return p ? p.uid : null; };
const goldOf = (lobby, pid) => { const uid = uidOf(lobby, pid); const u = uid && ACC ? ACC.byId(uid) : null; return u ? u.gold : null; };

/** A játék végén mindenki aranyat kap: részvétel, győzelem, túlélés, és vadászatkor a lövés. */
/** Farkasként szerzett áldozat (a jutalomhoz és a dicsőségfalhoz). */
function countKill(game, pid) { if (game) { game.kills = game.kills || {}; game.kills[pid] = (game.kills[pid] || 0) + 1; } }

function payRewards(lobby, result) {
  const game = GAME(lobby), R = SHOP.REWARDS;
  for (const p of lobby.players) {
    if (!roleOf(lobby, p.id) || p.bot) continue;
    const a = lobby.g.avatars[p.id], won = result.winners.includes(p.id), wolf = isWolf(lobby, p.id);
    const kills = (game.kills && game.kills[p.id]) || 0, wolfShot = !!(game.hunt && game.hunt.wolfShotBy === p.id);
    const coins = (game.hunt && game.hunt.got[p.id]) || 0, alive = !!(a && a.alive);
    const lines = [['Részvétel', R.play]];
    if (won) lines.push([wolf ? 'Győzelem farkasként' : 'Győzelem', wolf ? R.winWolf : R.win]);
    const hideMode = isHide(lobby);
    if (alive && !(hideMode && roleOf(lobby, p.id) === 'seeker')) lines.push([hideMode ? 'Nem találtak meg' : 'Túlélted', R.survive]);
    if (kills) lines.push([kills + (hideMode ? ' megtalált bújó' : isSurvive(lobby) ? ' legyőzött ellenfél' : isSumo(lobby) ? ' kilökött ellenfél' : isSpleef(lobby) ? ' vízbe ejtett ellenfél' : ' áldozat'), R.kill * kills]);
    if (wolfShot) lines.push(['Lelőtted a vérfarkast', R.wolfShot]);
    // A kör érméiből, ami nem ment el felszerelésre, most lesz arany.
    const left = game.hunt ? coinsLeft(game.hunt, p.id) : 0;
    if (left) lines.push([left + ' érme beváltva', left * R.coin]);
    // Tapasztalat, statisztika, napi bónusz, szintlépés (csak fiókkal)
    const rec = p.uid && ACC ? ACC.recordGame(p.uid, { won, wolf, alive, kills, wolfShot, coins, mode: lobby.settings.variant || 'village' }) : null;
    if (rec && rec.daily) lines.push(['Napi első győzelem', R.daily]);
    if (rec && rec.levelGold) lines.push(['Szintlépés: ' + rec.level + '. szint', rec.levelGold]);
    const total = lines.reduce((t, l) => t + l[1], 0);
    if (p.uid && ACC) ACC.addGold(p.uid, total, 'játék vége');
    const xp = rec && { gain: rec.xpGain, level: rec.level, prev: rec.prevLevel, xp: rec.xp, from: SHOP.xpToReach(rec.level), to: SHOP.xpToReach(rec.level + 1) };
    sendTo(lobby, p.id, { t: 'reward', won, lines, total, gold: goldOf(lobby, p.id), xp });
    if (rec && a) { a.level = rec.level; const u = ACC.byId(p.uid); if (u) a.pet = ACC.petInfo(u); }
  }
  sendRoster(lobby);
}

function connect(lobby, p, ws) {
  const g = lobby.g;
  for (const s of g.sockets.filter(s => s.pid === p.id)) s.ws.close(4000);

  const a = avatarOf(lobby, p);
  // Amit a fogadóban felvettél, azzal jössz be (az előszobában frissül).
  if (p.uid && ACC && (lobby.phase === 'lobby' || !a.look)) { const u = ACC.byId(p.uid); if (u) { a.look = u.look; a.pet = ACC.petInfo(u); a.level = u.level; } }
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
    send(ws, { t: 'lamps', out: lampsOut(lobby) });
    send(ws, { t: 'prints', list: game.prints });
    send(ws, { t: 'corpses', list: corpseList(lobby) });
    send(ws, { t: 'votes', v: game.votes });
    for (const c of game.journal[p.id] || []) send(ws, { t: 'clue', text: c.text, day: c.day, old: true });
    if (!a.alive) send(ws, { t: 'dead' });
    if (game.result) { send(ws, overMsg(lobby)); send(ws, againState(lobby)); }
    if (roleOf(lobby, p.id) === 'hunter') send(ws, { t: 'traps', list: game.traps });
    sendBoard(lobby, ws);
    sendTrial(lobby, ws);
    if (game.hunt) { sendGun(lobby, ws); sendCoins(lobby); }
    if (game.hide) { sendHide(lobby, ws); send(ws, { t: 'disguise', kind: a.disguise || null }); sendPistol(lobby, p.id); }
    if (game.bomb) sendBomb(lobby, ws);
    if (game.sumo) { sendSumo(lobby, ws); send(ws, { t: 'kb', x: a.x, y: a.y, ms: 0, k: a.kbSeq || 0 }); }
    if (game.sp) { sendSpl(lobby, ws); send(ws, { t: 'kb', x: a.x, y: a.y, ms: 0, k: a.kbSeq || 0 }); }
    if (game.sv) { sendSv(lobby, ws); sendChests(lobby, ws); sendLoot(lobby, ws); sendMe(lobby, p.id); send(ws, { t: 'kb', x: a.x, y: a.y, ms: 0, k: a.kbSeq || 0 }); }
  }
  send(ws, { t: 'will', text: a.will || '' });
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
      // Aki elment, arra már nem várunk a „Még egy kör!”-nél.
      if (lobby.phase === 'over') {
        const st = againState(lobby);
        if (st.ids.length && st.ids.length >= st.need) rematch(lobby); else broadcast(lobby, st);
      }
    }
    sendRoster(lobby);
  });
}

function handle(lobby, p, a, ws, msg) {
  const isHost = p.id === lobby.hostId;
  switch (msg.t) {
    case 'mv': return onMove(lobby, a, ws, msg);
    case 'say': return onSay(lobby, p, a, msg);
    case 'emote': return onEmote(lobby, p, a, msg);
    case 'door': return onDoor(lobby, a, ws, msg);
    case 'exit': return onExit(lobby, a, ws, msg);
    case 'act': return onAct(lobby, a, ws, msg);
    case 'ping': return onPing(lobby, p, a, msg);
    case 'leaving':
      // A Kilépés gomb: ha a gazda megy el, azonnal átadjuk a szerepet.
      if (isHost) lobby.g.hostGoneAt = now() - HOST_GRACE_MS;
      return;
    case 'atk': case 'dash':
      if (isSumo(lobby)) return suMessage(lobby, a, msg);
      if (isSpleef(lobby)) return spMessage(lobby, a, msg);
      return msg.t === 'atk' ? svMessage(lobby, a, msg) : undefined;
    case 'blk': case 'sel': case 'drop': case 'swap': return svMessage(lobby, a, msg);
    case 'bar': return svMessage(lobby, a, msg);
    case 'spr': {
      const g = GAME(lobby);
      if (a.sv && g && g.sv) return svMessage(lobby, a, msg);
      if (g && g.bomb && a.alive) { applySprint(a, a.run = a.run || freshRun(), !!msg.on); }
      return;
    }
    case 'key':
      if (lobby.phase === 'play' && (isSumo(lobby) || isSpleef(lobby)) && GAME(lobby)) { if (msg.k === 'F') toggleLamp(lobby, a); return; }
      if (lobby.phase === 'play' && isSurvive(lobby) && GAME(lobby)) {
        if (msg.k === 'F') toggleLamp(lobby, a);
        else if (msg.k === 'G' && a.sv) svMessage(lobby, a, { t: 'drop', s: 'h' + a.sv.sel });
        return;
      }
      if (lobby.phase === 'play' && msg.k === 'Q' && isHide(lobby)) return;   // bújócskában nincs Q
      if (lobby.phase === 'play' && msg.k === 'Q' && isHunt(lobby) && GAME(lobby)) {
        if (GAME(lobby).hunt && GAME(lobby).hunt.gunOwner === a.pid) toggleGun(lobby, a); else toggleBow(lobby, a);
        return;
      }
      if (lobby.phase === 'play' && msg.k === 'F' && isArena(lobby) && GAME(lobby)) { toggleLamp(lobby, a); return; }
      if (lobby.phase === 'play' && ['Q', 'T', 'F', 'G'].includes(msg.k)) { NEEDS.key(lobby, needsCtx(lobby), a, msg.k, msg.i); lobby.g.dirty = true; }
      return;
    case 'vote': return onVote(lobby, a, msg);
    case 'judge': return onJudge(lobby, a, msg);
    case 'will': return onWill(lobby, a, msg);
    case 'shoot': return onShoot(lobby, a, msg);
    case 'fire':
      if (lobby.phase === 'play' && isHide(lobby) && GAME(lobby)) { fireHideGun(lobby, a, Number(msg.a)); return; }
      if (lobby.phase !== 'play' || !isHunt(lobby) || !GAME(lobby)) return;
      if (GAME(lobby).hunt && GAME(lobby).hunt.gunOwner === a.pid) fireGun(lobby, a, Number(msg.a)); else fireArrow(lobby, a, Number(msg.a));
      return;
    case 'gearBuy': if (lobby.phase === 'play' && isHunt(lobby)) buyGear(lobby, a, msg.i); return;
    case 'claw': if (lobby.phase === 'play') onClaw(lobby, a, msg); return;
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
    case 'bot': if (isHost) onBot(lobby, ws, msg); return;
    case 'toLobby':
      if (isHost && lobby.phase !== 'lobby') toLobby(lobby);
      return;
    case 'again': return onAgain(lobby, p, isHost, msg);
  }
}

/** Vissza az előszobába: új kör ugyanazokkal a játékosokkal és beállításokkal. */
function toLobby(lobby) {
  reset(lobby);
  broadcast(lobby, { t: 'reset' });
  sendLobby(lobby); sendRoster(lobby); sendTime(lobby);
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  for (const pl of lobby.players) sendRole(lobby, pl.id);
}

/* ============================================================ Még egy kör! */

/** Kik kérnek még egy kört (csak az online emberek számítanak; a botok mindig jönnek). */
function againState(lobby) {
  const g = lobby.g, want = g.again || [];
  const online = lobby.players.filter(p => !p.bot && g.sockets.some(s => s.pid === p.id)).map(p => p.id);
  return { t: 'again', ids: want.filter(id => online.includes(id)), need: online.length };
}

/**
 * A kör végén bárki kérhet még egy kört. Ha minden online ember kérte, vagy a szobagazda
 * a „Kezdjük most!”-ot nyomta, azonnal indul az új vadászat — az előszoba kihagyásával.
 */
function onAgain(lobby, p, isHost, msg) {
  if (lobby.phase !== 'over') return;
  const g = lobby.g;
  g.again = g.again || [];
  if (msg.off) g.again = g.again.filter(id => id !== p.id);
  else if (!g.again.includes(p.id)) g.again.push(p.id);
  const st = againState(lobby);
  if ((isHost && msg.now) || (st.need && st.ids.length >= st.need)) return rematch(lobby);
  broadcast(lobby, st);
}

function rematch(lobby) {
  const g = lobby.g;
  g.again = [];
  toLobby(lobby);
  // A hibaüzenet (pl. kevés játékos) a szobagazdához megy; ilyenkor az előszobában maradtok.
  const hostWs = { send: text => { for (const s of g.sockets) if (s.pid === lobby.hostId) s.ws.send(text); } };
  startGame(lobby, hostWs);
}

/* ================================================================= előszoba */

function onLook(lobby, p, a, msg) {
  if (lobby.phase !== 'lobby') return;
  // Fiókkal: a ruhatárból öltözhetsz (amit megvettél), és a fiókodba mentődik.
  if (p.uid && ACC) {
    // Amit a szerkesztő nem küld (régi kliens), az a fiókból marad; másik kisállatnál a színváltozat alapra áll.
    const u = ACC.byId(p.uid);
    const look = Object.assign({}, u ? u.look : {}, msg.look || {});
    if (u && look.pet !== u.look.pet && !(msg.look && msg.look.pv)) look.pv = 0;
    const r = ACC.setLook(p.uid, look);
    if (r.error) { toast(lobby, p.id, r.error); return; }
    a.look = r.user.look;
    a.pet = ACC.petInfo(r.user);
    sendRoster(lobby);
    return;
  }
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
  const before = WD(lobby);
  const num = (v, lo, hi, def) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : def);
  s.daySec = num(msg.daySec, 30, 600, s.daySec);
  s.voteSec = num(msg.voteSec, 15, 180, s.voteSec);
  s.nightSec = num(msg.nightSec, 30, 600, s.nightSec);
  if (msg.firstDayVote != null) s.firstDayVote = !!msg.firstDayVote;
  if (msg.needs != null) s.needs = num(msg.needs, 0, 3, s.needs);
  if (msg.sleep != null) s.sleep = !!msg.sleep;
  if (['hidden', 'close', 'always'].includes(msg.wolfName)) s.wolfName = msg.wolfName;
  if (msg.bump != null) s.bump = !!msg.bump;
  if (msg.events != null) s.events = !!msg.events;
  if (msg.needsAll != null) s.needsAll = !!msg.needsAll;
  if (msg.nightTasks != null) s.nightTasks = !!msg.nightTasks;
  if (msg.trial != null) s.trial = !!msg.trial;
  const prevVariant = s.variant;
  if (variants().includes(msg.variant)) s.variant = msg.variant;
  if (msg.huntSec != null) s.huntSec = num(msg.huntSec, 60, 900, s.huntSec || 240);
  if (ISL_LAYOUTS.includes(msg.islands)) s.islands = msg.islands;
  if (!ISL_LAYOUTS.includes(s.islands)) s.islands = '2v2';
  if (PRESETS[msg.preset]) {
    Object.assign(s, PRESETS[msg.preset]);
    s.custom = false;
  }
  s.preset = presetOf(s);
  if (!s.custom) s.selected = recFor(lobby);
  if (['icon', 'inspect'].includes(msg.corpses)) s.corpses = msg.corpses;
  // A csak vadászatra való térkép falu módban nem választható (és ha a mód vált, visszaáll az alapra).
  // Ami ebben a módban nem választható (vadászpálya faluként, a nagy túlélőpálya máshol), az visszaáll;
  // túlélőversenyre váltva magától a nagy pálya jön.
  if (FALU.MAPS[msg.map] && FALU.mapOk(msg.map, s.variant)) s.map = msg.map;
  else if (s.variant !== prevVariant && FALU.modeMap(s.variant) && msg.map == null) s.map = FALU.modeMap(s.variant);
  if (!FALU.mapOk(s.map, s.variant)) s.map = FALU.modeMap(s.variant) || FALU.DEFAULT_MAP;
  if (s.variant === 'islands') s.map = islSpec(s.islands).teams === 3 ? 'szigetek3' : 'szigetek2';   // a felállás dönti el, melyik pálya
  // Botok csak az arénamódokban játszanak: falu módra váltva hazamennek.
  if ((s.variant === 'village' || s.variant === 'islands') && lobby.players.some(p => p.bot)) { lobby.players = lobby.players.filter(p => !p.bot); sendRoster(lobby); }
  if (WD(lobby) !== before) {
    // Az új térképen a régi helyek falba eshetnek: mindenki az új főtérre kerül.
    relocate(lobby);
    lobby.g.dirty = true;
  }
  sendLobby(lobby);
}

/* ================================================================== botok */

/** Bot a szobába (csak vadászatban). Visszaadja az új játékost, vagy hibaszöveget. */
function addBot(lobby) {
  if (lobby.phase !== 'lobby') return 'Most nem lehet botot hozzáadni.';
  if (!isArena(lobby)) return 'Botok csak a vadászatban és a minijátékokban játszanak.';
  if (isIslands(lobby)) return 'A Lámpásszigeteken még nincsenek botok.';
  if (lobby.players.length >= FR.MAX_PLAYERS) return 'Megtelt a szoba.';
  const p = { id: rid(8), token: rid(16), uid: null, bot: true, name: BOTS.botName(lobby), connected: true, ready: true, lastSeen: now() };
  lobby.players.push(p);
  const a = avatarOf(lobby, p);
  a.isBot = true;
  // A botok is kiöltöznek: véletlen holmik a boltból, néha kisállattal.
  const any = slot => { const l = SHOP.ITEMS.filter(i => i.slot === slot); return l[Math.floor(Math.random() * l.length)].v; };
  a.look = SHOP.cleanLook({ skin: Math.floor(Math.random() * 4), hair: Math.floor(Math.random() * 8), style: Math.floor(Math.random() * 5), tunic: Math.floor(Math.random() * 12),
    hat: Math.random() < 0.6 ? any('hat') : 0, shirt: any('shirt'), pants: any('pants'), shoes: any('shoes'), extra: Math.random() < 0.4 ? any('extra') : 0,
    pet: Math.random() < 0.35 ? any('pet') : 0, fur: any('fur'), trail: Math.random() < 0.3 ? any('trail') : 0 });
  const sp = WD(lobby).SPAWNS[lobby.players.length % WD(lobby).SPAWNS.length];
  if (sp) { a.x = sp[0]; a.y = sp[1]; a.area = 0; }
  lobby.g.dirty = true;
  return p;
}
function onBot(lobby, ws, msg) {
  if (msg.op === 'remove') {
    const i = lobby.players.findLastIndex(p => p.bot && (!msg.id || p.id === msg.id));
    if (i >= 0 && lobby.phase === 'lobby') lobby.players.splice(i, 1);
  } else {
    const r = addBot(lobby);
    if (typeof r === 'string') { send(ws, { t: 'toast', text: r }); return; }
  }
  sendRoster(lobby);
  sendLobby(lobby);
}

/** A botoknak átadott motor (ugyanazok a szabályok, mint az embereknek). */
const botCtx = {
  T, WD, GAME, isWolf, roleOf, canSee, perform,
  onMove: (lobby, a, ws, msg) => onMove(lobby, a, ws, msg),
  onAct: (lobby, a, ws, msg) => onAct(lobby, a, ws, msg),
  fireGun, toggleGun, coinSpots, speedOf,
  // Túlélőverseny
  ITEMS, zoneR, throughWall, svMessage: (lobby, a, msg) => svMessage(lobby, a, msg),
  // Sumo, spleef
  suMessage: (lobby, a, msg) => suMessage(lobby, a, msg), spMessage: (lobby, a, msg) => spMessage(lobby, a, msg), suRing: (su, t) => suRing(su, t),
  get SU_REACH() { return SU_REACH; }, get SP_REACH() { return SP_REACH; }, get SP_STONE_R() { return SP_STONE_R; },
  clearShot(lobby, a, b) {
    const W = WD(lobby), d = Math.hypot(b.x - a.x, b.y - a.y), cx = (b.x - a.x) / d, cy = (b.y - a.y) / d;
    if (d > SHOT_RANGE - 4) return false;
    for (let s = 4; s < d - 4; s += 2) {
      const c = W.tileAt(Math.floor((a.x + cx * s) / T), Math.floor((a.y + cy * s) / T));
      if (FALU.SOLID.has(c) && !SHOT_PASS.has(c)) return false;
    }
    // ne lője le a közte álló ártatlant
    for (const o of Object.values(lobby.g.avatars)) {
      if (o === a || o === b || !o.alive || o.area !== a.area) continue;
      const ox = o.x - a.x, oy = o.y - a.y, along = ox * cx + oy * cy;
      if (along > 0 && along < d && Math.abs(ox * cy - oy * cx) <= BODY_R + 2) return false;
    }
    return true;
  },
  get SHOT_RANGE() { return SHOT_RANGE; },
  get KILL_REACH() { return HUNT_KILL_REACH; },
  // Bújócska
  phaseOf,
  timeLeft: lobby => (lobby.g.clock ? lobby.g.clock.end - now() : 0),
  /** A tárgyak, amiket a bot (kereső) lát: csalitárgyak és álcázott bújók — ugyanúgy, ahogy egy ember is látná őket. */
  propsSeen(lobby, a) {
    const h = GAME(lobby).hide, out = [];
    for (const d of h.decoys) if (d.area === a.area) out.push({ key: d.id, x: d.x, y: d.y });
    for (const b of Object.values(lobby.g.avatars)) if (b.alive && b.disguise && b.area === a.area && b.propId) out.push({ key: b.propId, x: b.x, y: b.y });
    return out.filter(q => Math.hypot(q.x - a.x, q.y - a.y) < 12 * T && !WD(lobby).eyesBlocked(a.x, a.y, q.x, q.y));
  }
};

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
  delete lobby.g.world;   // a spleef saját (letördelt) pályája nem marad meg a következő körre
  if (enforceVariant(lobby)) sendLobby(lobby);
  syncHouses(lobby);
  if (isHunt(lobby)) return startHunt(lobby, ws);
  if (isHide(lobby)) return startHide(lobby, ws);
  if (isBomb(lobby)) return startBomb(lobby, ws);
  if (isSurvive(lobby)) return startSurvive(lobby, ws);
  if (isSumo(lobby)) return startSumo(lobby, ws);
  if (isSpleef(lobby)) return startSpleef(lobby, ws);
  if (lobby.players.some(p => p.bot)) { send(ws, { t: 'toast', text: 'Botok csak vadászatban játszanak — vedd ki őket, vagy válts vadászatra.' }); return; }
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

    dgDone: false,
    witchHeal: true, witchPoison: true,
    killUsed: false, poisoned: new Set(),
    elderHit: new Set(),
    guardLast: {}, guardTonight: {}, repelUsed: new Set(),
    seerUsed: new Set(), trapUsed: new Set(), minionUsed: new Set(), tannerUsed: new Set(),
    visitors: {}, mayor: null,
    broken: new Set(), planks: {},
    lampsOut: new Set(),
    traps: [], prints: [], pendingPrints: [],
    board: [], trial: null,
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
    a.will = '';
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

/* ============================================================ véletlen események */

const EVENTS = {
  moon:   { emoji: '🌕', name: 'Telihold',  text: 'Telihold van — a farkasok ma éjjel gyorsabbak, és messzebbre látnak!' },
  storm:  { emoji: '⛈️', name: 'Vihar',     text: 'Vihar tombol — kialudtak a lámpások, alig látni valamit!' },
  market: { emoji: '🎪', name: 'Vásárnap',  text: 'Vásárnap van — bőven van kenyér, ma kettő is jár mindenkinek!' },
  fog:    { emoji: '🌫️', name: 'Sűrű köd',  text: 'Sűrű köd ereszkedett a falura — csak a közelben látni.' },
  // Csak hangulat: a felhők eltakarják a holdat (a havas pályákon eső helyett havazás)
  rain:   { emoji: '💧', name: 'Eső',       text: 'Csendesen esik az eső — a felhők eltakarják a holdat.' },
  snow:   { emoji: '❄️', name: 'Havazás',   text: 'Sűrű pelyhekben hull a hó.' }
};
// Esélyek napszakonként (az első napon nincs esemény).
const HUNT_EVENT_ODDS = [['moon', 0.25], ['fog', 0.2], ['storm', 0.13], ['rain', 0.18]];
const EVENT_ODDS = { night: [['moon', 0.2], ['storm', 0.16], ['fog', 0.1], ['rain', 0.14]], day: [['market', 0.22], ['fog', 0.12], ['rain', 0.14]] };

/** Az esemény a pályához igazítva: havas pályán eső helyett havazás, a kastélyban (fedett) nincs eső. */
function makeEvent(lobby, key, phase) {
  const th = WD(lobby).MAP.theme || {};
  if (key === 'rain') {
    if (th.indoor) return null;
    if (th.ground === 'snow') key = 'snow';
  }
  return Object.assign({ key, phase }, EVENTS[key]);
}

const eventOf = lobby => (GAME(lobby) && GAME(lobby).event) || null;
const eventIs = (lobby, key) => { const e = eventOf(lobby); return !!e && e.key === key; };

/** Új napszak elején eldől, lesz-e valami különleges. */
function rollEvent(lobby, phase) {
  const game = GAME(lobby);
  game.event = null;
  // Teszteléshez: FALU_EVENT=storm node server.js — minden megfelelő napszakban ez az esemény jön.
  const forced = process.env.FALU_EVENT;
  if (forced && EVENTS[forced] && EVENT_ODDS[phase].some(([k]) => k === forced)) {
    game.event = makeEvent(lobby, forced, phase);
  } else if (!lobby.settings.events || (phase === 'day' && game.day <= 1)) return;
  let r = forced ? 1 : Math.random();
  for (const [key, p] of EVENT_ODDS[phase]) {
    if (r < p) { game.event = makeEvent(lobby, key, phase); break; }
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
  if (phase === 'hide' || phase === 'seek') return advanceHide(lobby, phase);
  if (phase === 'bomb') return endBomb(lobby, 'Lejárt az idő — aki megmaradt, mind nyert.');
  if (phase === 'survive') return isIslands(lobby) ? endIslands(lobby) : endSurvive(lobby);
  if (phase === 'sumo') return endSumo(lobby);
  if (phase === 'spleef') return endSpleef(lobby);
  if (phase === 'hunt') {
    endGame(lobby, { headline: '🌅 Felvirradt — a falu győzött!', explain: 'A farkas nem bírt el mindenkivel, mielőtt feljött a nap.',
      winners: lobby.players.filter(p => roleOf(lobby, p.id) && !isWolf(lobby, p.id)).map(p => p.id) });
    return;
  }
  if (phase === 'day') {
    if (lobby.g.clock.next === 'vote') {
      setClock(lobby, 'vote', s.voteSec * 1000, 'night');
      broadcast(lobby, { t: 'toast', text: '🔔 Megkondult a harang — gyűlés a főtéren!' });
    } else {
      startNight(lobby);
    }
  } else if (phase === 'vote') {
    if (resolveVote(lobby) === 'trial') return;
    if (!game.result) startNight(lobby);
  } else if (phase === 'trial') {
    setClock(lobby, 'judge', JUDGE_MS, 'night');
    broadcast(lobby, { t: 'toast', text: '⚖️ Ítélet! Bűnös vagy ártatlan ' + nameOf(lobby, game.trial.pid) + '?' });
  } else if (phase === 'judge') {
    resolveJudge(lobby);
    if (!game.result) startNight(lobby);
  } else if (phase === 'night') {
    dawn(lobby);
    if (!game.result) {
      game.day++;
      game.breadPer = 1;
      rollEvent(lobby, 'day');
      setClock(lobby, 'day', s.daySec * 1000, 'vote');
    }
  }
}

function startNight(lobby) {
  const game = GAME(lobby);
  const first = game.day === 1;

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
  }

  game.killUsed = false;
  game.seerUsed.clear(); game.trapUsed.clear();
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
      addJournal(lobby, p.id, v && v.size ? '🔦 Az éjjel járt valaki a házadban.' : '🔦 Az éjjel senki sem járt a házadban.');
    }
  }
  game.planks = {};
  game.broken.clear();
  game.lampsOut.clear();
  game.traps = [];
  sendDoors(lobby); sendLamps(lobby);
  for (const p of lobby.players) if (roleOf(lobby, p.id) === 'hunter') sendTo(lobby, p.id, { t: 'traps', list: [] });
  for (const [pid, home] of Object.entries(game.guardTonight)) {
    game.guardLast[pid] = home;
    const owners = lobby.players.filter(p => g.avatars[p.id].home === home).map(p => p.name);
    note(lobby, '🛡️ ' + nameOf(lobby, pid) + ' (testőr) ' + (owners.length ? owners.join(' és ') + ' ajtaja előtt' : 'egy ajtó előtt') + ' őrködött.');
  }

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
  shame: n => n + ' ártatlant lőtt le — a lelkifurdalás végzett vele.',
  cold: n => n + ' megfagyott a hideg éjszakában.',
  knife: n => n + ' egy kés döfésétől rogyott össze.',
  arrow: n => 'Nyílvessző fúródott ' + n + ' szívébe.'
};

function die(lobby, pid, cause) {
  const game = GAME(lobby);
  const a = lobby.g.avatars[pid];
  if (!a || !a.alive) return;
  a.alive = false;
  a.dyingUntil = 0; a.wolfForm = false; a.transformUntil = 0; a.peek = false; a.hold = null;
  // A szellem szabadon jár: ha alvás vagy kábulat közben halt meg, az se fogja vissza.
  a.sleeping = false; a.sleepUntil = 0; a.stunUntil = 0; a.fishing = null;
  const dfx = lookOf(a, 'dfx');
  if (cause === 'vote') {
    game.corpses.push({ id: pid, x: WD(lobby).GALLOWS.x, y: WD(lobby).GALLOWS.y, area: 0, hanged: true, cause, look: 'plain' });
    broadcast(lobby, { t: 'fx', kind: 'hang', x: WD(lobby).GALLOWS.x, y: WD(lobby).GALLOWS.y, area: 0, id: pid });
    if (dfx) broadcast(lobby, { t: 'fx', kind: 'soul', x: WD(lobby).GALLOWS.x, y: WD(lobby).GALLOWS.y, area: 0, dfx, delay: 1600 });
  } else {
    game.corpses.push({ id: pid, x: Math.round(a.x), y: Math.round(a.y), area: a.area, cause, look: CORPSE_LOOK[cause] || 'plain' });
    // A saját halál-effekted (a boltból): ahol összeestél.
    if (dfx) fx(lobby, 'soul', a.x, a.y, a.area, { dfx, delay: cause === 'wolf' ? 700 : 200 });
  }
  sendTo(lobby, pid, { t: 'dead', cause });
  if (isHunt(lobby) && game.hunt && game.hunt.gunOwner === pid) dropGun(lobby, a);
  note(lobby, '☠️ ' + DEATH_TEXT[cause](who(lobby, pid)));
  const news = { id: pid, cause, place: a.area > 0 ? 'egy házban' : WD(lobby).placeName(a.x, a.y) };
  // Vadászatkor senki sem kiáltja ki a halált: csak akkor derül ki, ha valaki megtalálja a holttestet.
  if (isHunt(lobby)) {
    (game.unfound = game.unfound || []).push(news);
    lobby.g.dirty = true;
    findCorpses(lobby);
  } else {
    // Az éjszakai halálesetekről csak hajnalban tud a falu.
    const hush = isNight(lobby);
    if (hush && ['wolf', 'poison', 'grief', 'starve', 'cold'].includes(cause)) game.nightNews.push(news);
    else announceDeath(lobby, news);
    if (!hush) sendCorpses(lobby);
  }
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

/**
 * Vadászat: a még meg nem talált holttestek. Ha egy élő (nem farkas) játékos meglátja — ugyanúgy,
 * ahogy egy élő embert látna: közel, fal nélkül, a sötétben csak a fényköréig —, kiderül, és mindenki megtudja.
 */
function findCorpses(lobby) {
  const game = GAME(lobby);
  if (!game || !game.unfound || !game.unfound.length || game.result) return;
  for (let i = game.unfound.length - 1; i >= 0; i--) {
    const n = game.unfound[i];
    const c = game.corpses.find(x => x.id === n.id);
    if (!c) { game.unfound.splice(i, 1); continue; }
    const spot = { pid: null, x: c.x, y: c.y, area: c.area, alive: true, lamp: false };
    const finder = Object.values(lobby.g.avatars).find(b =>
      b.alive && !b.dyingUntil && roleOf(lobby, b.pid) && !isWolf(lobby, b.pid) && canSee(lobby, b, spot) === 1);
    if (!finder) continue;
    game.unfound.splice(i, 1);
    n.finder = finder.pid;
    announceDeath(lobby, n);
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
  // (Vadászatkor nincs vizsgálat, ott mindig kiderül.)
  const secret = lobby.settings.corpses === 'inspect' && !isHunt(lobby) && !['vote', 'hunter'].includes(n.cause);
  const text = isHunt(lobby) ? 'Megtalálták ' + name + ' holttestét ' + (n.place || 'a pályán') + '.'
    : secret ? 'Holttestet találtak ' + (n.place || 'a faluban') + ': ' + name + '. Hogy mi történt, azt csak a holttest árulja el.'
    : DEATH_TEXT[n.cause](name);
  broadcast(lobby, { t: 'death', id: n.id, name, cause: secret ? null : n.cause, role, text });
  // A főtéri hirdetőtáblára: ki, mikor, hogyan (ha tudni), milyen szerep, és a végrendelete.
  // (Vadászatkor nincs hirdetőtábla és végrendelet.)
  const dead = lobby.g.avatars[n.id];
  if (!isHunt(lobby)) {
    (game.board = game.board || []).push({ id: n.id, name, day: game.day, cause: secret ? null : n.cause,
      place: n.place || null, role, will: (dead && dead.will) || '' });
    sendBoard(lobby);
  }
  sendCorpses(lobby);
  sendRoster(lobby);
}

/* ================================================================ győzelem */

function checkWin(lobby, when) {
  const r = isHunt(lobby) ? evaluateHunt(lobby) : isHide(lobby) ? evaluateHide(lobby) : isBomb(lobby) ? evaluateBomb(lobby)
    : isSurvive(lobby) ? evaluateSurvive(lobby) : isSumo(lobby) ? evaluateSumo(lobby) : isSpleef(lobby) ? evaluateSpleef(lobby) : evaluate(lobby, when);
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
      role: roleLabel(roleOf(lobby, p.id)),
      won: game.result.winners.includes(p.id)
    })),
    // „Mi történt valójában?” — napokra, éjszakákra bontva (vadászatkor nincs értelme, ott nem mutatjuk)
    timeline: isArena(lobby) ? [] : game.timeline || []
  };
}

function endGame(lobby, result) {
  const game = GAME(lobby);
  game.result = result;
  payRewards(lobby, result);
  lobby.phase = 'over';
  lobby.g.clock = null;
  for (const a of Object.values(lobby.g.avatars)) { a.wolfForm = false; a.hold = null; a.peek = false; a.dyingUntil = 0; }
  sendTime(lobby);
  sendLobby(lobby);
  broadcast(lobby, overMsg(lobby));
  lobby.g.again = [];
  broadcast(lobby, againState(lobby));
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
    counts[target] = (counts[target] || 0) + (voter === game.mayor ? 2 : 1);
  }
  if (Object.keys(counts).length) note(lobby, '🔔 Szavazás: ' + Object.entries(counts).sort((x, y) => y[1] - x[1]).map(([id, n]) => nameOf(lobby, id) + ' ' + n).join(', ') + '.');
  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter(id => counts[id] === max);
  game.votes = {};
  sendVotes(lobby);
  if (!max || top.length !== 1) {
    broadcast(lobby, { t: 'toast', text: max ? '⚖️ Döntetlen — ma senkit sem akasztanak fel.' : '⚖️ Senki sem kapott szavazatot.' });
    return;
  }
  const victim = top[0];
  if (lobby.settings.trial !== false && lobby.g.avatars[victim].alive) { startTrial(lobby, victim); return 'trial'; }
  hang(lobby, victim);
}

/** Akasztás a falu döntése szerint (a tímár ezzel nyer). */
function hang(lobby, victim) {
  const game = GAME(lobby);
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

/* ============================================================ Vadászat mód */

// Gyors kör: mindenki látja mindenki nevét. Egy vérfarkas (emberként jár, a közelieket megtámadhatja),
// egy puskás vadász (lelőheti; ha ártatlant lő, ő is meghal), a többiek aranyat gyűjtenek.
const isHunt = lobby => lobby.settings.variant === 'hunt';
/** Aréna: minden, ami nem a falu mód (vadászat, bújócska, a többi minijáték) — vadászpálya, nincs saját ház, nincs falu-szerep. */
const isArena = lobby => lobby.settings.variant !== 'village';
const HUNT_KILL_REACH = 20;
const HUNT_KILL_CD = 4000;
const HUNT_TRANSFORM_MS = 2000;
const BLOODY_MS = 25000;        // ennyi ideig látszik vér a farkason egy gyilkosság után (az első 10 mp-ben friss)   // ennyi ideig tart az átváltozás (ezalatt látszik, hogy valami történik)
const SHOT_RANGE = 7 * T;       // ennyire repül a golyó, ha semmibe sem csapódik (a kliens célzóvonala is eddig ér)
const BODY_R = 6;               // ilyen közel kell elmennie a golyónak valaki mellkasához
const RELOAD_MS = 2500;         // egylövetű puska: minden lövés után ennyi az újratöltés (magától)
// A golyó átrepül a víz, a kerítés, a sírkő és az alacsony bútorok fölött.
const SHOT_PASS = new Set(['~', 'F', '+', 'Q', 'm', 'b', 'v', 't', 'c', 'p', 'u', 'a', 'Z']);
const COIN_REACH = 11;

/** Az arénamódok (vadászat, bújócska…) közös kiinduló állapota: a falu mód mezői üresen, hogy a közös kód ne akadjon el. */
function arenaGame() {
  return {
    day: 1, roles: {}, shown: {}, drunk: new Set(), publicDead: new Set(), lovers: null, cupidPicks: [],
    killUsed: false, poisoned: new Set(), elderHit: new Set(), guardLast: {}, guardTonight: {}, repelUsed: new Set(),
    seerUsed: new Set(), trapUsed: new Set(), minionUsed: new Set(), tannerUsed: new Set(), visitors: {}, mayor: null,
    broken: new Set(), planks: {}, lampsOut: new Set(), traps: [], prints: [], pendingPrints: [], board: [], trial: null,
    tasksDone: {}, journal: {}, corpses: [], nightNews: [], votes: {}, pendingShot: null, wolfOrder: [], result: null
  };
}

function startHunt(lobby, ws) {
  const n = lobby.players.length;
  if (n < 3) { send(ws, { t: 'toast', text: 'A vadászathoz legalább 3 játékos kell.' }); return; }
  const order = shuffle(lobby.players.map(p => p.id));
  const game = lobby.g.game = Object.assign(arenaGame(), {
    hunt: { gunOwner: order[1], gunDrop: null, readyAt: 0, shots: 0, drawn: false, coins: [], coinSeq: 0, nextCoin: 0, cd: {}, got: {}, spent: {}, wounds: {} }
  });
  const residences = WD(lobby).RESIDENCES;
  lobby.players.forEach((p, i) => {
    const role = p.id === order[0] ? 'werewolf' : p.id === order[1] ? 'gunner' : 'villager';
    game.roles[p.id] = role; game.shown[p.id] = role;
    const a = avatarOf(lobby, p);
    a.baseHome = residences[i % residences.length];
    a.will = '';
    resetAvatar(a);
    delete a.need;
    a.gear = { talisman: 0, knife: 0, arrow: 0 }; a.bowDrawn = false; a.bowReady = 0; a.slowUntil = 0;
  });
  game.wolfOrder = [order[0]];
  // Ma éjjel: telihold, köd, vihar — vagy csak egy csendes éjszaka.
  const forced = process.env.FALU_EVENT;
  let r = Math.random();
  for (const [key, p] of HUNT_EVENT_ODDS) {
    if (forced ? key === forced : r < p) { game.event = makeEvent(lobby, key, 'night'); break; }
    r -= p;
  }
  for (const p of lobby.players) lobby.g.avatars[p.id].lamp = true;
  // A vadászpályákon nincs saját ház: a játékosok a pálya kezdőhelyeiről indulnak, szétszórva.
  const starts = WD(lobby).STARTS;
  if (starts.length) {
    const spots = shuffle(starts.slice());
    lobby.players.forEach((p, i) => {
      const a = lobby.g.avatars[p.id];
      [a.x, a.y] = spots[i % spots.length];
      a.area = 0; a.budget = 0; a.dir = 0;
      sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
    });
  } else placeAtHomes(lobby);
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  setClock(lobby, 'hunt', (lobby.settings.huntSec || 240) * 1000, 'end');
  for (let i = 0; i < 8; i++) spawnCoin(lobby);
  sendGun(lobby);
  sendCoins(lobby);
  for (const p of lobby.players) sendGear(lobby, p.id);
  broadcast(lobby, { t: 'lamp', on: true });
}

/* ---------------------------------------- vadászat: felszerelés érméért */

const TALISMAN_CHANCE = 0.4;
const KNIFE_REACH = 20, STAB_STUN_MS = 3000, WOUND_SLOW_MS = 10000;
const ARROW_RANGE = 5 * T, ARROW_RELOAD_MS = 1200;
// (A mentésből visszatöltött régebbi körökben még nincs spent / wounds — ezért a ?.)
const coinsLeft = (h, pid) => Math.max(0, ((h.got && h.got[pid]) || 0) - ((h.spent && h.spent[pid]) || 0));

function sendGear(lobby, pid) {
  const a = lobby.g.avatars[pid], h = GAME(lobby) && GAME(lobby).hunt;
  if (!a || !h) return;
  sendTo(lobby, pid, { t: 'gear', gear: a.gear || {}, bow: !!a.bowDrawn, readyAt: a.bowReady || 0, reloadMs: ARROW_RELOAD_MS, range: ARROW_RANGE,
    shop: SHOP.GEAR.map(g => [g.key, g.price, g.qty, g.cap]), now: now() });
}

/** Vásárlás a kör érméiből (bárhol, ha élsz és ember vagy). */
function buyGear(lobby, a, i) {
  const game = GAME(lobby), h = game && game.hunt, G = SHOP.GEAR[i | 0];
  if (!h || game.result || !G || !a.alive || a.wolfForm || a.dyingUntil) return;
  a.gear = a.gear || { talisman: 0, knife: 0, arrow: 0 };
  if ((a.gear[G.key] | 0) + G.qty > G.cap) { toast(lobby, a.pid, 'Ebből már van nálad, amennyi elfér.'); return; }
  if (coinsLeft(h, a.pid) < G.price) { toast(lobby, a.pid, 'Ehhez ' + G.price + ' érme kell — gyűjts még!'); return; }
  h.spent = h.spent || {};
  h.spent[a.pid] = (h.spent[a.pid] || 0) + G.price;
  a.gear[G.key] = (a.gear[G.key] | 0) + G.qty;
  sendTo(lobby, a.pid, { t: 'fx', kind: 'coin', x: Math.round(a.x), y: Math.round(a.y), area: a.area });
  sendGear(lobby, a.pid);
  sendCoins(lobby);
}

function useGear(lobby, a, key) {
  if (!a.gear || !(a.gear[key] > 0)) return false;
  a.gear[key]--;
  if (key === 'arrow' && !a.gear.arrow) a.bowDrawn = false;
  sendGear(lobby, a.pid);
  return true;
}

/** A támadott falusit a talizmán megmentheti: a farkas megtántorodik, ő elugrik. Igaz, ha megmenekült. */
function talismanSaves(lobby, wolf, b, t) {
  if (!useGear(lobby, b, 'talisman')) return false;
  if (Math.random() >= TALISMAN_CHANCE) {
    fx(lobby, 'talisman', b.x, b.y, b.area, { ok: false });
    toast(lobby, b.pid, '🍀 A talizmán széttört… most nem volt szerencséd.');
    return false;
  }
  wolf.stunUntil = t + 1500;
  cancelHold(lobby, wolf);
  // elugrik a farkastól (amennyire a falak engedik)
  const W = WD(lobby), d = Math.hypot(b.x - wolf.x, b.y - wolf.y) || 1, ux = (b.x - wolf.x) / d, uy = (b.y - wolf.y) / d;
  for (let k = 26; k >= 6; k -= 4) {
    const x = b.x + ux * k, y = b.y + uy * k;
    if (!throughWall(W, b.x, b.y, x, y)) { teleport(lobby, b, Math.round(x), Math.round(y)); break; }
  }
  fx(lobby, 'talisman', b.x, b.y, b.area, { ok: true });
  toast(lobby, b.pid, '🍀 A szerencsetalizmán megmentett! Fuss!');
  toast(lobby, wolf.pid, '✨ Valami visszalökött — a prédád megmenekült!');
  note(lobby, '🍀 ' + nameOf(lobby, b.pid) + ' szerencsetalizmánja visszaverte ' + nameOf(lobby, wolf.pid) + ' támadását.');
  lobby.g.dirty = true;
  return true;
}

/** Q: elő az íjat / el az íjat (akinél nincs puska, de van nyila). */
function toggleBow(lobby, a) {
  if (!a.alive || a.wolfForm || !(a.gear && a.gear.arrow > 0)) return;
  a.bowDrawn = !a.bowDrawn;
  fx(lobby, a.bowDrawn ? 'gunDraw' : 'gunStow', a.x, a.y, a.area, { by: a.pid, range: 4 * T });
  sendGear(lobby, a.pid);
  lobby.g.dirty = true;
}

/** Nyíl: mint a lövés, csak rövidebb a lőtáv, és csendes. Farkasalakot megöl, embert megtántorít. */
function fireArrow(lobby, a, ang) {
  const game = GAME(lobby), h = game && game.hunt, t = now();
  if (!h || game.result || !a.bowDrawn || !a.alive || a.wolfForm || a.dyingUntil || !Number.isFinite(ang)) return;
  if ((a.bowReady || 0) > t || !useGear(lobby, a, 'arrow')) return;
  a.bowReady = t + ARROW_RELOAD_MS;
  a.aim = ang;
  const W = WD(lobby), cx = Math.cos(ang), cy = Math.sin(ang), ox = a.x, oy = a.y;
  a.dir = Math.abs(cx) > Math.abs(cy) ? (cx < 0 ? 1 : 2) : (cy < 0 ? 3 : 0);
  let wallD = ARROW_RANGE, hitKind = 'air';
  for (let d = 4; d < ARROW_RANGE; d++) {
    const c = W.tileAt(Math.floor((ox + cx * d) / T), Math.floor((oy + cy * d) / T));
    if (FALU.SOLID.has(c) && !SHOT_PASS.has(c)) { wallD = d; hitKind = 'wall'; break; }
  }
  let victim = null, vd = wallD;
  for (const b of Object.values(lobby.g.avatars)) {
    if (b === a || !b.alive || b.dyingUntil || b.area !== a.area || !roleOf(lobby, b.pid)) continue;
    const bx = b.x - ox, by = b.y - oy, along = bx * cx + by * cy;
    if (along < 2 || along > vd) continue;
    if (Math.abs(bx * cy - by * cx) <= BODY_R) { victim = b; vd = along; }
  }
  const endD = victim ? vd : Math.max(4, wallD - 1);
  broadcast(lobby, { t: 'fx', kind: 'arrow', by: a.pid, hit: victim ? victim.pid : undefined, hitKind: victim ? 'body' : hitKind, ang: Math.round(ang * 1000) / 1000,
    x: Math.round(ox), y: Math.round(oy) - 7, tx: Math.round(ox + cx * endD), ty: Math.round(oy + cy * endD) - 7, area: a.area });
  if (!a.gear.arrow) a.bowDrawn = false;
  sendGear(lobby, a.pid);
  lobby.g.dirty = true;
  if (!victim) return;
  if (victim.wolfForm && isWolf(lobby, victim.pid)) {
    note(lobby, '🏹 ' + nameOf(lobby, a.pid) + ' nyílvesszővel leterítette a vérfarkast, ' + nameOf(lobby, victim.pid) + '-t!');
    h.wolfShotBy = a.pid;
    die(lobby, victim.pid, 'arrow');
    if (!game.result) checkWin(lobby, 'hunt');
  } else {
    victim.stunUntil = Math.max(victim.stunUntil || 0, t + 1200);
    cancelHold(lobby, victim);
    toast(lobby, victim.pid, '🏹 Egy nyíl súrolt — megtántorodtál!');
  }
}

/** Kés: a mellette álló farkasalakba döf. Az első szúrás megbénítja és lelassítja, a második megöli. */
function stab(lobby, a, act) {
  const game = GAME(lobby), h = game.hunt, t = now(), b = lobby.g.avatars[act.target];
  if (!b || !b.alive || !b.wolfForm || !isWolf(lobby, b.pid) || b.area !== a.area || dist(a, b) > KNIFE_REACH + 4 || !useGear(lobby, a, 'knife')) return;
  h.wounds = h.wounds || {};
  h.wounds[b.pid] = (h.wounds[b.pid] || 0) + 1;
  fx(lobby, 'stab', b.x, b.y, b.area, { by: a.pid });
  if (h.wounds[b.pid] >= 2) {
    note(lobby, '🔪 ' + nameOf(lobby, a.pid) + ' késsel végzett a vérfarkassal, ' + nameOf(lobby, b.pid) + '-val!');
    h.wolfShotBy = a.pid;
    die(lobby, b.pid, 'knife');
    return;
  }
  b.stunUntil = t + STAB_STUN_MS;
  b.slowUntil = t + WOUND_SLOW_MS;
  cancelHold(lobby, b);
  toast(lobby, b.pid, '🔪 Beléd döftek! Megbénultál, és egy ideig lassabb vagy. Még egy szúrás, és végeztek veled.');
  toast(lobby, a.pid, '🔪 Megsebezted a farkast! Most fuss — vagy szólj a puskásnak!');
  note(lobby, '🔪 ' + nameOf(lobby, a.pid) + ' megsebezte a vérfarkast (' + nameOf(lobby, b.pid) + ').');
  lobby.g.dirty = true;
}

/** Vadászatkor mindenkinél van lámpás (F: be / ki). Ég: messzebbre látsz, de messziről látnak téged is. */
function lanternLit(lobby, a) {
  if (!isArena(lobby)) return NEEDS.lanternOn(lobby, needsCtx(lobby), a);
  return !!GAME(lobby) && isNight(lobby) && a.lamp !== false && !a.wolfForm && !a.disguise && a.alive && a.area === 0;
}

function toggleLamp(lobby, a) {
  if (!a.alive || a.wolfForm) return;
  a.lamp = a.lamp === false;
  sendTo(lobby, a.pid, { t: 'lamp', on: a.lamp });
  fx(lobby, 'click', a.x, a.y, a.area, { range: 4 * T });
  lobby.g.dirty = true;
}

function evaluateHunt(lobby) {
  const living = lobby.players.filter(p => lobby.g.avatars[p.id].alive && roleOf(lobby, p.id));
  const wolves = living.filter(p => isWolf(lobby, p.id));
  const team = wolf => lobby.players.filter(p => roleOf(lobby, p.id) && isWolf(lobby, p.id) === wolf).map(p => p.id);
  if (!wolves.length) return { headline: '🎯 A vérfarkast lelőtték — a falu győzött!', explain: 'Egyetlen jól irányzott lövés, és vége a rémálomnak.', winners: team(false) };
  if (wolves.length === living.length) return { headline: '🐺 A vérfarkas győzött!', explain: 'Senki sem maradt, aki megállíthatta volna.', winners: team(true) };
  return null;
}

/** Hova eshet arany: a főtérről gyalog elérhető kinti csempék (világonként egyszer számolva). */
function coinSpots(lobby) {
  const W = WD(lobby);
  if (W._coinSpots) return W._coinSpots;
  const seen = new Set(), out = [];
  const q = [[W.WELL[0], W.WELL[1] + 1]];
  seen.add(q[0].join(','));
  while (q.length) {
    const [x, y] = q.pop();
    out.push([x, y]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 1 || ny < 1 || nx >= W.MAIN_W - 1 || ny >= W.H - 1 || seen.has(k) || W.solidTile(nx, ny)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return (W._coinSpots = out);
}

function spawnCoin(lobby) {
  const h = GAME(lobby).hunt;
  const spots = coinSpots(lobby);
  for (let tries = 0; tries < 20; tries++) {
    const [x, y] = spots[Math.floor(Math.random() * spots.length)];
    const px = x * T + 8, py = y * T + 9;
    if (h.coins.some(c => Math.hypot(c.x - px, c.y - py) < 3 * T)) continue;
    h.coins.push({ id: ++h.coinSeq, x: px, y: py });
    return;
  }
}

function sendCoins(lobby) {
  const h = GAME(lobby).hunt;
  const list = h.coins.map(c => [c.id, c.x, c.y]);
  for (const s of lobby.g.sockets) {
    const gold = goldOf(lobby, s.pid);
    const wallet = gold != null ? gold : (lobby.g.wallet || {})[nameOf(lobby, s.pid)] || 0;
    send(s.ws, { t: 'coins', list, mine: coinsLeft(h, s.pid), got: h.got[s.pid] || 0, total: wallet });
  }
}

function sendGun(lobby, ws) {
  const game = GAME(lobby), h = game && game.hunt;
  if (!h) return;
  for (const s of lobby.g.sockets) {
    if (ws && s.ws !== ws) continue;
    const mine = h.gunOwner === s.pid;
    send(s.ws, { t: 'gun', drop: h.gunDrop, mine, drawn: mine && h.drawn, readyAt: h.readyAt, reloadMs: RELOAD_MS, now: now() });
  }
}

function dropGun(lobby, a) {
  const h = GAME(lobby).hunt;
  h.gunOwner = null;
  h.drawn = false;
  h.gunDrop = { x: Math.round(a.x), y: Math.round(a.y), area: a.area };
  // Nem kiáltjuk ki (elárulná, hogy a vadász meghalt): aki arra jár, meglátja a földön.
  sendGun(lobby);
}

function tickHunt(lobby, t) {
  const game = GAME(lobby), h = game.hunt, g = lobby.g;
  for (const a of Object.values(g.avatars)) if (a.transformUntil && !a.hold) a.transformUntil = 0;
  tickHolds(lobby, t);
  if (game.result) return;
  if (game.unfound && game.unfound.length && t - (h.lookedAt || 0) >= 250) { h.lookedAt = t; findCorpses(lobby); }
  if (h.readyAt && h.readyAt <= t && !h.reloadSent) { h.reloadSent = true; sendGun(lobby); }
  let changed = false;
  for (const a of Object.values(g.avatars)) {
    if (!a.alive || a.area !== 0 || a.wolfForm || !roleOf(lobby, a.pid)) continue;
    for (let i = h.coins.length - 1; i >= 0; i--) {
      const c = h.coins[i];
      if (Math.hypot(a.x - c.x, a.y - c.y) > COIN_REACH) continue;
      h.coins.splice(i, 1);
      h.got[a.pid] = (h.got[a.pid] || 0) + 1;
      const name = nameOf(lobby, a.pid);
      g.wallet = g.wallet || {};
      g.wallet[name] = (g.wallet[name] || 0) + 1;
      sendTo(lobby, a.pid, { t: 'fx', kind: 'coin', x: c.x, y: c.y, area: 0 });
      changed = true;
    }
  }
  const max = 6 + 2 * lobby.players.length;
  if (t >= h.nextCoin && h.coins.length < max) { spawnCoin(lobby); h.nextCoin = t + 1800; changed = true; }
  if (changed) sendCoins(lobby);
}

/** Elő a puskát / el a puskát (Q). Elővéve mindenki látja a kezedben — eltéve senki sem tudja, nálad van. */
function toggleGun(lobby, a) {
  const game = GAME(lobby), h = game && game.hunt;
  if (!h || game.result || h.gunOwner !== a.pid || !a.alive) return;
  h.drawn = !h.drawn;
  fx(lobby, h.drawn ? 'gunDraw' : 'gunStow', a.x, a.y, a.area, { by: a.pid });
  sendGun(lobby);
  lobby.g.dirty = true;
}

/**
 * Lövés bármerre (a kliens az egér / a joystick irányát küldi). A golyó a mellkas magasságából
 * indul; az első emberbe vagy falba csapódik, különben a lőtáv végén a földbe.
 */
function fireGun(lobby, a, ang) {
  const game = GAME(lobby), h = game && game.hunt, t = now();
  if (!h || game.result || h.gunOwner !== a.pid || !h.drawn || !a.alive || a.dyingUntil || !Number.isFinite(ang)) return;
  if (h.readyAt > t) { sendTo(lobby, a.pid, { t: 'fx', kind: 'dryFire', x: Math.round(a.x), y: Math.round(a.y), area: a.area }); return; }
  h.readyAt = t + RELOAD_MS;
  h.reloadSent = false;
  h.shots++;
  a.aim = ang;
  const W = WD(lobby), cx = Math.cos(ang), cy = Math.sin(ang);
  a.dir = Math.abs(cx) > Math.abs(cy) ? (cx < 0 ? 1 : 2) : (cy < 0 ? 3 : 0);
  // A torkolat a test előtt van; a golyó földi nyoma a lábtól indul (a mellkas 7 képponttal fölötte).
  const ox = a.x, oy = a.y;
  const solidAt = d => {
    const c = W.tileAt(Math.floor((ox + cx * d) / T), Math.floor((oy + cy * d) / T));
    return FALU.SOLID.has(c) && !SHOT_PASS.has(c);
  };
  let wallD = SHOT_RANGE, hitKind = 'air';
  for (let d = 4; d < SHOT_RANGE; d += 1) if (solidAt(d)) { wallD = d; hitKind = 'wall'; break; }
  // Az első ember a golyó útjában (a fal előtt)
  let victim = null, vd = wallD;
  for (const b of Object.values(lobby.g.avatars)) {
    if (b === a || !b.alive || b.dyingUntil || b.area !== a.area || !roleOf(lobby, b.pid)) continue;
    const bx = b.x - ox, by = b.y - oy;
    const along = bx * cx + by * cy;
    if (along < 2 || along > vd) continue;
    const off = Math.abs(bx * cy - by * cx);
    if (off <= BODY_R) { victim = b; vd = along; }
  }
  const endD = victim ? vd : Math.max(4, wallD - 1);
  if (victim) hitKind = 'body';
  broadcast(lobby, { t: 'fx', kind: 'shot', by: a.pid, hit: victim ? victim.pid : undefined, hitKind, ang: Math.round(ang * 1000) / 1000,
    x: Math.round(ox), y: Math.round(oy) - 7, tx: Math.round(ox + cx * endD), ty: Math.round(oy + cy * endD) - 7, area: a.area });
  noise(lobby, a.x, a.y, '💥 Lövés dördült', a.pid);
  sendGun(lobby);
  lobby.g.dirty = true;
  if (!victim) return;
  const me = a.pid;
  if (isWolf(lobby, victim.pid)) {
    note(lobby, '🎯 ' + nameOf(lobby, me) + ' lelőtte a vérfarkast, ' + nameOf(lobby, victim.pid) + '-t!');
    h.wolfShotBy = me;
    die(lobby, victim.pid, 'hunter');
  } else {
    note(lobby, '💥 ' + nameOf(lobby, me) + ' ártatlant lőtt le: ' + nameOf(lobby, victim.pid) + '.');
    die(lobby, victim.pid, 'hunter');
    if (a.alive) die(lobby, me, 'shame');
  }
  if (!game.result) checkWin(lobby, 'hunt');
}

function huntActions(lobby, a) {
  const h = GAME(lobby).hunt, t = now();
  if (isWolf(lobby, a.pid)) {
    // Emberként nem tud ölni: előbb át kell változnia (R), ami 2 mp és látható; vissza is változhat.
    const R = a.wolfForm ? { id: 'revert', label: 'Visszaváltozni emberré' } : { id: 'transform', label: 'Átváltozni farkassá', ms: HUNT_TRANSFORM_MS };
    const prey = livingNear(lobby, a, HUNT_KILL_REACH, b => !isWolf(lobby, b.pid) && !!roleOf(lobby, b.pid));
    let E = null;
    if (prey && !a.wolfForm) E = { label: 'Emberként nem tudsz ölni — [R]: átváltozás' };
    else if (prey && (h.cd[a.pid] || 0) > t) E = { label: '🐺 Még liheg… (' + Math.ceil((h.cd[a.pid] - t) / 1000) + ' mp)' };
    else if (prey) E = { id: 'hkill', label: '🐺 Támadás: ' + nameOf(lobby, prey.pid), target: prey.pid };
    return { E, R };
  }
  return { E: huntAction(lobby, a), R: null };
}

function huntAction(lobby, a) {
  const h = GAME(lobby).hunt, t = now();
  if (a.gear && a.gear.knife > 0) {
    const w = livingNear(lobby, a, KNIFE_REACH, b => b.wolfForm && isWolf(lobby, b.pid));
    if (w) return { id: 'stab', label: '🔪 Szúrás a késsel!', target: w.pid };
  }
  if (h.gunOwner === a.pid) {
    if (!h.drawn) return { label: '🔫 [Q]: puska elővétele' };
    if (h.readyAt > t) return { label: '🔫 Újratöltés… (' + Math.ceil((h.readyAt - t) / 1000) + ' mp)' };
    return { label: '🔫 Célozz és kattints (vagy [E]) — lövés' };
  }
  const d = h.gunDrop;
  if (d && d.area === a.area && Math.hypot(a.x - d.x, a.y - d.y) <= 16) return { id: 'hpick', label: '🔫 Puska felvétele' };
  return null;
}

function huntPerform(lobby, a, act) {
  const game = GAME(lobby), h = game.hunt, g = lobby.g, t = now();
  const me = a.pid;
  if (act.id === 'hkill') {
    const b = g.avatars[act.target];
    if (!isWolf(lobby, me) || !a.wolfForm || !b || !b.alive || b.area !== a.area || dist(a, b) > HUNT_KILL_REACH + 4 || (h.cd[me] || 0) > t || a.stunUntil > t) return;
    h.cd[me] = t + HUNT_KILL_CD;
    if (talismanSaves(lobby, a, b, t)) return;
    // Azonnal visszaváltozhat, de a vér egy darabig rajta marad: friss, csöpögő, aztán megszáradt.
    a.bloodyUntil = t + BLOODY_MS;
    // v: melyik halálanimáció (fejleharapás, szétmarcangolás, torokharapás) — mindenkinél ugyanaz.
    // A támadást csak az látja, aki rálát (fal mögül csak a sikolyt hallani) — különben nem kéne megtalálni a holttestet.
    fxSeen(lobby, 'attack', b.x, b.y, b.area, { victim: b.pid, v: Math.floor(Math.random() * 3), fx: Math.round(a.x), fy: Math.round(a.y), kfx: lookOf(a, 'kfx'), fur: lookOf(a, 'fur') }, [a.pid, b.pid]);
    noise(lobby, b.x, b.y, '😱 Fájdalmas kiáltás', me);
    countKill(game, me);
    note(lobby, '🐺 ' + nameOf(lobby, me) + ' (vérfarkas) megölte ' + nameOf(lobby, b.pid) + ' (' + roleLabel(roleOf(lobby, b.pid)) + ')' + ' ' + WD(lobby).placeName(b.x, b.y) + '.');
    die(lobby, b.pid, 'wolf');
  } else if (act.id === 'hpick') {
    const d = h.gunDrop;
    if (!d || isWolf(lobby, me) || h.gunOwner || d.area !== a.area || Math.hypot(a.x - d.x, a.y - d.y) > 20) return;
    h.gunDrop = null;
    h.gunOwner = me;
    h.drawn = false;
    toast(lobby, me, '🔫 Felvetted a puskát! [Q]: elővenni / eltenni, célozz és kattints a lövéshez. De vigyázz — ha ártatlant lősz, te is meghalsz.');
    note(lobby, '🔫 ' + nameOf(lobby, me) + ' felvette a puskát.');
    sendGun(lobby);
  }
  if (!game.result) checkWin(lobby, 'hunt');
}

/* ============================================================ Bújócska (minijáték) */

// A kereső 30 mp-ig csukott szemmel számol, közben a többiek elbújnak. A bújó azt a tárgyat másolja le,
// ami mellett áll (hordó, láda, zsák, szénakazal, bokor, tök) — így oda kell mennie, ahol ilyen tárgyak vannak.
// A kereső [E]-vel megböki a tárgyat: ha bújó volt, megvan; ha igazi tárgy, egy pillanatra megtorpan.
// A keresők a szervertől sem tudják meg, melyik tárgy játékos: mindegyik ugyanúgy, névtelenül érkezik.
const isHide = lobby => lobby.settings.variant === 'hide';
const HIDE_MS = (Number(process.env.FALU_HIDE_SEC) || 30) * 1000;
const POKE_REACH = 18, CATCH_REACH = 20, POKE_MISS_MS = 1300, POKE_HIT_MS = 400;
const COPY_REACH = 22;   // ennyire kell állnia a bújónak a tárgytól, hogy lemásolhassa
const TAUNT_MS = (Number(process.env.FALU_TAUNT_SEC) || 30) * 1000;   // ennyi időnként kiált minden bújó
const TAUNT_RANGE = 18 * T;      // a kiáltás ennyire hallatszik
// A kereső pisztolya: ha bújót talál, megvan; ha igazi tárgyat, a golyó lepattan, és büntetésből tovább tölt.
const PISTOL_RANGE = 7 * T, PISTOL_RELOAD_MS = 1200, PISTOL_MISS_MS = 3500, PROP_R = 7;
const DISGUISE_SLOW = 0.75;
const PROP_NAMES = { barrel: 'hordó', crate: 'láda', sack: 'zsák', hay: 'szénakazal', bush: 'bokor', pumpkin: 'tök',
  stump: 'tuskó', stone: 'kő', bucket: 'vödör', chair: 'szék', flowerpot: 'virágcserép', mushroom: 'gomba', tombstone: 'sírkő', anvil: 'üllő',
  signpost: 'útjelző tábla', cauldron: 'üst', chest: 'kincsesláda', beehive: 'méhkas', scarecrow: 'madárijesztő', wheelbarrow: 'talicska' };

/** Milyen tárgyak illenek a pályához (a hajón, a kastélyban nincs szénakazal és bokor). */
function propKinds(lobby) {
  const M = WD(lobby).MAP || {};
  if (M.theme && (M.theme.indoor || M.theme.ship)) return ['barrel', 'crate', 'sack', 'bucket', 'chair', 'chest', 'flowerpot', 'anvil', 'cauldron'];
  const outdoor = ['barrel', 'crate', 'sack', 'hay', 'bush', 'stump', 'stone', 'bucket', 'chair', 'flowerpot', 'mushroom', 'anvil', 'signpost', 'chest', 'beehive', 'scarecrow', 'wheelbarrow'];
  return M.key === 'halloween' ? outdoor.concat(['pumpkin', 'tombstone', 'cauldron']) : outdoor;
}

/** A számolás alatt a kereső csukott szemmel áll: nem lát, nem mozdul. */
function seekerCounting(lobby, a) {
  const game = GAME(lobby);
  return !!(game && game.hide && !game.result && a.alive && game.roles[a.pid] === 'seeker' && phaseOf(lobby) === 'hide');
}

function startHide(lobby, ws) {
  const n = lobby.players.length;
  if (n < 2) { send(ws, { t: 'toast', text: 'A bújócskához legalább 2 játékos kell.' }); return; }
  const order = shuffle(lobby.players.map(p => p.id));
  const seekers = new Set(order.slice(0, Math.max(1, Math.round(n / 5))));   // ötfőnként egy kereső
  const kinds = propKinds(lobby);
  const game = lobby.g.game = Object.assign(arenaGame(), {
    hide: { decoys: [], kinds, tauntAt: 0, total: n - seekers.size }
  });
  lobby.players.forEach((p, i) => {
    const role = seekers.has(p.id) ? 'seeker' : 'hider';
    game.roles[p.id] = role; game.shown[p.id] = role;
    const a = avatarOf(lobby, p);
    a.baseHome = WD(lobby).RESIDENCES[i % Math.max(1, WD(lobby).RESIDENCES.length)];
    a.will = '';
    resetAvatar(a);
    delete a.need;
    a.gear = null; a.bowDrawn = false; a.slowUntil = 0;
    a.disguise = null; a.propId = null; a.caught = false; a.pokeCd = 0; a.lamp = true;
  });
  spawnDecoys(lobby);
  // A keresők együtt, egy helyről indulnak; a bújók szétszórva.
  const starts = shuffle(WD(lobby).STARTS.slice());
  if (starts.length) {
    const home = starts[0];
    let k = 0;
    lobby.players.forEach(p => {
      const a = lobby.g.avatars[p.id];
      const sp = seekers.has(p.id) ? home : starts[1 + (k++ % Math.max(1, starts.length - 1))] || home;
      [a.x, a.y] = sp; a.area = 0; a.budget = 0; a.dir = 0;
      sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
    });
  } else placeAtHomes(lobby);
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  setClock(lobby, 'hide', HIDE_MS, 'seek');
  sendHide(lobby);
  sendPistol(lobby);
  for (const p of lobby.players) sendDisguise(lobby, lobby.g.avatars[p.id]);
  broadcast(lobby, { t: 'lamp', on: true });
}

/** Csalitárgyak a pálya járható részén (ahol az arany is szokott lenni), egymástól kicsit távolabb. */
function spawnDecoys(lobby) {
  const h = GAME(lobby).hide, spots = coinSpots(lobby);
  const want = Math.min(64, 24 + 3 * lobby.players.length);
  for (let tries = 0; tries < want * 10 && h.decoys.length < want; tries++) {
    const [x, y] = spots[Math.floor(Math.random() * spots.length)];
    const px = x * T + 8, py = y * T + 12;
    if (h.decoys.some(d => Math.hypot(d.x - px, d.y - py) < 1.6 * T)) continue;
    h.decoys.push({ id: 'p:' + rid(5), x: px, y: py, kind: pick(h.kinds), area: 0 });
  }
}

function hiders(lobby) { return lobby.players.filter(p => roleOf(lobby, p.id) === 'hider'); }
function hidersLeft(lobby) { return hiders(lobby).filter(p => lobby.g.avatars[p.id] && lobby.g.avatars[p.id].alive).length; }

/** Mindenkinek: hány bújó van még, és milyen tárgyak vannak a pályán. */
function sendHide(lobby, ws) {
  const game = GAME(lobby), h = game && game.hide;
  if (!h) return;
  const msg = { t: 'hide', left: hidersLeft(lobby), total: h.total, kinds: h.kinds, tauntAt: h.tauntAt || 0, tauntMs: TAUNT_MS, now: now() };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}
/** A bújónak: mivé változik (és mivé tud). */
function sendDisguise(lobby, a) {
  if (!a) return;
  sendTo(lobby, a.pid, { t: 'disguise', kind: a.disguise || null });
}

/** A legközelebbi „tárgy” a kereső előtt: csalitárgy vagy álcázott bújó (a kereső nem tudja, melyik). */
function nearestProp(lobby, a, reach) {
  const game = GAME(lobby), h = game.hide;
  let best = null, bd = reach;
  for (const d of h.decoys) {
    if (d.area !== a.area) continue;
    const dd = Math.hypot(d.x - a.x, d.y - a.y);
    if (dd <= bd) { bd = dd; best = { x: d.x, y: d.y, kind: d.kind, b: null }; }
  }
  for (const b of Object.values(lobby.g.avatars)) {
    if (!b.alive || !b.disguise || b.area !== a.area || roleOf(lobby, b.pid) !== 'hider') continue;
    const dd = Math.hypot(b.x - a.x, b.y - a.y);
    if (dd <= bd) { bd = dd; best = { x: b.x, y: b.y, kind: b.disguise, b }; }
  }
  return best;
}

function hideActions(lobby, a) {
  const t = now();
  if (roleOf(lobby, a.pid) === 'seeker') {
    if (phaseOf(lobby) === 'hide') return { E: { label: 'Csukd be a szemed — számolj!' }, R: null };
    if ((a.pokeCd || 0) > t) return { E: { label: 'Egy pillanat…' }, R: null };
    // Akit álca nélkül lát, azt elkaphatja; a tárgyaknál csak annyit tud: „megbökni” (bármi is az).
    const open = livingNear(lobby, a, CATCH_REACH, b => roleOf(lobby, b.pid) === 'hider' && !b.disguise && canSee(lobby, a, b) === 1);
    if (open) return { E: { id: 'catch', label: 'Elkapni: ' + nameOf(lobby, open.pid), target: open.pid }, R: null };
    if (nearestProp(lobby, a, POKE_REACH)) return { E: { id: 'poke', label: 'Megbökni' }, R: null };
    return { E: null, R: null };
  }
  if (a.disguise) return { E: null, R: { id: 'undisguise', label: 'Álca le (' + PROP_NAMES[a.disguise] + ')' } };
  const src = copySource(lobby, a);
  return { E: null, R: src ? { id: 'disguise', label: 'Lemásolni: ' + PROP_NAMES[src.kind], kind: src.kind }
                            : { label: 'Állj egy tárgy mellé, hogy lemásold' } };
}

/** Amit a bújó lemásolhat: a mellette álló csalitárgy (a legközelebbi). */
function copySource(lobby, a) {
  const h = GAME(lobby).hide;
  let best = null, bd = COPY_REACH;
  for (const d of h.decoys) {
    if (d.area !== a.area) continue;
    const dd = Math.hypot(d.x - a.x, d.y - a.y);
    if (dd <= bd) { bd = dd; best = d; }
  }
  return best;
}

function hidePerform(lobby, a, act) {
  const game = GAME(lobby), h = game && game.hide, t = now();
  if (!h || game.result || !a.alive) return;
  if (act.id === 'disguise' || act.id === 'undisguise') {
    if (roleOf(lobby, a.pid) !== 'hider') return;
    if (act.id === 'disguise') {
      // A mellette álló tárgyat másolja le (a szerver most is ellenőrzi, hogy tényleg ott áll-e mellette).
      const src = copySource(lobby, a);
      if (!src) return;
      a.disguise = src.kind;
      a.propId = 'p:' + rid(5);   // minden álcázáskor új, névtelen azonosító
      if (a.lamp !== false) { a.lamp = false; sendTo(lobby, a.pid, { t: 'lamp', on: false }); }
    } else { a.disguise = null; a.propId = null; }
    fxSeen(lobby, 'disguise', a.x, a.y, a.area, {}, [a.pid]);
    sendDisguise(lobby, a);
    lobby.g.dirty = true;
    return;
  }
  if (roleOf(lobby, a.pid) !== 'seeker' || phaseOf(lobby) !== 'seek' || (a.pokeCd || 0) > t) return;
  if (act.id === 'catch') {
    const b = lobby.g.avatars[act.target];
    if (!b || !b.alive || roleOf(lobby, b.pid) !== 'hider' || b.area !== a.area || dist(a, b) > CATCH_REACH + 4) return;
    a.pokeCd = t + POKE_HIT_MS;
    return catchHider(lobby, a, b);
  }
  const near = nearestProp(lobby, a, POKE_REACH + 2);
  if (!near) return;
  fxSeen(lobby, 'poke', near.x, near.y, a.area, {}, [a.pid]);
  if (near.b) { a.pokeCd = t + POKE_HIT_MS; return catchHider(lobby, a, near.b); }
  a.pokeCd = t + POKE_MISS_MS;
  a.stunUntil = Math.max(a.stunUntil || 0, t + 600);
  flash(lobby, a.pid, 'Csak egy ' + PROP_NAMES[near.kind] + ' volt…');
  lobby.g.dirty = true;
}

/** Megvan! A bújó kiesik (szellemként nézheti a többieket). Nincs holttest, nincs chatüzenet. */
function catchHider(lobby, seeker, b) {
  const game = GAME(lobby);
  b.alive = false; b.caught = true; b.disguise = null; b.propId = null; b.hold = null; b.moving = false;
  b.stunUntil = 0; b.peek = false; b.sleeping = false;
  game.publicDead.add(b.pid);
  countKill(game, seeker.pid);
  fxSeen(lobby, 'caught', b.x, b.y, b.area, {}, [seeker.pid, b.pid]);
  sendTo(lobby, b.pid, { t: 'caught', by: nameOf(lobby, seeker.pid) });
  sendDisguise(lobby, b);
  flash(lobby, seeker.pid, 'Megvan: ' + nameOf(lobby, b.pid) + '!');
  note(lobby, '🔦 ' + nameOf(lobby, seeker.pid) + ' megtalálta ' + nameOf(lobby, b.pid) + '-t.');
  sendHide(lobby);
  sendRoster(lobby);
  lobby.g.dirty = true;
  checkWin(lobby, 'hide');
}

/** A bújó kiált: a közelben hallani (merről), és aki rálát a helyre, a „Kukucs!” feliratot is látja. */
function taunt(lobby, a) {
  const spot = { pid: null, x: a.x, y: a.y, area: a.area, alive: true, lamp: false };
  for (const s of lobby.g.sockets) {
    const b = lobby.g.avatars[s.pid];
    if (!b) continue;
    const vp = viewPoint(lobby, b);
    let x = a.x, y = a.y, area = a.area, muffled = false;
    if (vp.area !== a.area) {
      // házból kiszűrődő kiáltás: a ház előtt hallani, tompán
      if (a.area > 0 && vp.area === 0) { const h = WD(lobby).HOMES[a.area - 1]; x = h.front[0]; y = h.front[1]; area = 0; muffled = true; } else continue;
    }
    if (Math.hypot(vp.x - x, vp.y - y) > TAUNT_RANGE) continue;
    const seen = !muffled && (b === a || canSee(lobby, b, spot) === 1);
    send(s.ws, { t: 'fx', kind: 'taunt', x: Math.round(x), y: Math.round(y), area, muffled, seen });
  }
}

/** A keresők pisztolya (a kliens a vadászat célzását használja): kinek van, és mikor tölt újra. */
function sendPistol(lobby, only) {
  const game = GAME(lobby), h = game && game.hide;
  if (!h) return;
  const seek = phaseOf(lobby) === 'seek' && !game.result;
  for (const p of lobby.players) {
    if (only && p.id !== only) continue;
    const a = lobby.g.avatars[p.id];
    const mine = !!a && a.alive && game.roles[p.id] === 'seeker';
    sendTo(lobby, p.id, { t: 'gun', drop: null, mine, drawn: mine && seek, pistol: true, readyAt: mine ? a.gunReadyAt || 0 : 0,
                          reloadMs: PISTOL_RELOAD_MS, range: PISTOL_RANGE, now: now() });
  }
}

/** Lövés a pisztollyal: az első tárgy vagy bújó a golyó útjában (a fal előtt). */
function fireHideGun(lobby, a, ang) {
  const game = GAME(lobby), h = game && game.hide, t = now();
  if (!h || game.result || !a.alive || roleOf(lobby, a.pid) !== 'seeker' || phaseOf(lobby) !== 'seek' || !Number.isFinite(ang)) return;
  if ((a.gunReadyAt || 0) > t) { sendTo(lobby, a.pid, { t: 'fx', kind: 'dryFire', x: Math.round(a.x), y: Math.round(a.y), area: a.area }); return; }
  a.gunReadyAt = t + PISTOL_RELOAD_MS;
  a.aim = ang;
  const W = WD(lobby), cx = Math.cos(ang), cy = Math.sin(ang), ox = a.x, oy = a.y;
  a.dir = Math.abs(cx) > Math.abs(cy) ? (cx < 0 ? 1 : 2) : (cy < 0 ? 3 : 0);
  let wallD = PISTOL_RANGE, hitKind = 'air';
  for (let d = 4; d < PISTOL_RANGE; d++) {
    const c = W.tileAt(Math.floor((ox + cx * d) / T), Math.floor((oy + cy * d) / T));
    if (FALU.SOLID.has(c) && !SHOT_PASS.has(c)) { wallD = d; hitKind = 'wall'; break; }
  }
  // Célpontok: csalitárgyak és bújók (álcában vagy anélkül) — az első, amelyiken átmenne a golyó.
  const marks = h.decoys.filter(d => d.area === a.area).map(d => ({ x: d.x, y: d.y, r: PROP_R, decoy: d }));
  for (const b of Object.values(lobby.g.avatars)) {
    if (b === a || !b.alive || b.area !== a.area || roleOf(lobby, b.pid) !== 'hider') continue;
    marks.push({ x: b.x, y: b.y, r: b.disguise ? PROP_R : BODY_R, b });
  }
  let hit = null, vd = wallD;
  for (const m of marks) {
    const bx = m.x - ox, by = m.y - oy, along = bx * cx + by * cy;
    if (along < 2 || along > vd) continue;
    if (Math.abs(bx * cy - by * cx) <= m.r) { hit = m; vd = along; }
  }
  const endD = hit ? vd : Math.max(4, wallD - 1);
  broadcast(lobby, { t: 'fx', kind: 'shot', by: a.pid, hit: hit && hit.b ? hit.b.pid : undefined, hitKind: hit ? (hit.b ? 'body' : 'wall') : hitKind,
    ang: Math.round(ang * 1000) / 1000, x: Math.round(ox), y: Math.round(oy) - 7, tx: Math.round(ox + cx * endD), ty: Math.round(oy + cy * endD) - 7, area: a.area });
  noise(lobby, a.x, a.y, '💥 Lövés dördült', a.pid);
  lobby.g.dirty = true;
  if (hit && hit.b) { catchHider(lobby, a, hit.b); sendPistol(lobby, a.pid); return; }
  if (hit && hit.decoy) {
    a.gunReadyAt = t + PISTOL_MISS_MS;
    flash(lobby, a.pid, 'Csak egy ' + PROP_NAMES[hit.decoy.kind] + ' volt… (lassabban töltesz újra)');
  }
  sendPistol(lobby, a.pid);
}

function evaluateHide(lobby) {
  if (hidersLeft(lobby) > 0) return null;
  return { headline: '🔦 A keresők győztek!', explain: 'Minden bújót megtaláltak, mielőtt lejárt volna az idő.',
           winners: lobby.players.filter(p => roleOf(lobby, p.id) === 'seeker').map(p => p.id) };
}

/** Elbújás vége → indul a keresés; a keresés vége → a bújók nyertek (ha maradt még belőlük). */
function advanceHide(lobby, phase) {
  const game = GAME(lobby), h = game.hide;
  if (phase === 'hide') {
    setClock(lobby, 'seek', (lobby.settings.huntSec || 240) * 1000, 'end');
    h.tauntAt = now() + TAUNT_MS;
    broadcast(lobby, { t: 'seekStart' });
    sendHide(lobby);
    sendPistol(lobby);
    return;
  }
  const left = hidersLeft(lobby);
  endGame(lobby, { headline: '🙈 A bújók győztek!', explain: 'Lejárt az idő — ' + left + ' bújót nem találtak meg.',
                   winners: hiders(lobby).map(p => p.id) });
}

function tickHide(lobby, t) {
  const game = GAME(lobby), h = game.hide;
  tickHolds(lobby, t);
  if (game.result) return;
  // Kukucs! Időnként minden bújó elkiáltja magát: messzire hallani, merről jött; aki rálát, a feliratot is látja.
  if (phaseOf(lobby) === 'seek' && t >= h.tauntAt) {
    h.tauntAt = t + TAUNT_MS;
    for (const a of Object.values(lobby.g.avatars)) if (a.alive && roleOf(lobby, a.pid) === 'hider') taunt(lobby, a);
    sendHide(lobby);
  }
}

/* ============================================================ Bombás fogócska (minijáték) */

// Egy játékosnál égő kanócú bomba van; ha hozzáér valakihez, átszáll rá. Akinél felrobban, kiesik;
// 3 mp szünet után új bomba jön. Az nyer, aki utolsóként marad. A chatbe semmi sem kerül arról, ki robbant fel.
const isBomb = lobby => lobby.settings.variant === 'bomb';
const BOMB_REACH = 13;            // ennyire kell hozzáérni, hogy átszálljon
const BOMB_NO_BACK_MS = 1500;     // akitől kaptad, ennyi ideig nem kaphatja vissza
const BOMB_PASS_GAP_MS = 400;     // két átadás között legalább ennyi
const BOMB_PAUSE_MS = 3000;       // robbanás után ennyi szünet az új bombáig
const BOMB_HOLDER_SPEED = 1.12;   // a bombás kicsit gyorsabb
const BOMB_URGENT_MS = 5000;      // a végén gyorsul a ketyegés
const BOMB_ROUND_MS = 12 * 60 * 1000;   // biztonsági felső határ egy körre
const BOMB_ROLL_SPEED = 1.5;      // a guruló bomba ennyiszer gyorsabb egy futó embernél
const BOMB_THROW_AFTER_MS = 600;  // a bomba megkapása után ennyi idő múlva lehet eldobni
const BOMB_BLAST_R = 24;          // ha gurulás közben robban: aki ennyire van tőle, kiesik
const BOMB_THROW_R = 6 * T;       // csak a környékeden lévőre dobhatod (és gurulás közben is csak ennyire keres)
const BOMB_PATH_MAX = 9;          // … és csak ha el is tud gurulni hozzá (legfeljebb ennyi csempényi úton)
const BOMB_ROLL_MAX_MS = 3500;    // ennyi gurulás után, ha senkit sem ért el, visszagurul a dobóhoz

const runnersAlive = lobby => lobby.players.filter(p => roleOf(lobby, p.id) === 'runner' && lobby.g.avatars[p.id] && lobby.g.avatars[p.id].alive);

function startBomb(lobby, ws) {
  const n = lobby.players.length;
  if (n < 2) { send(ws, { t: 'toast', text: 'A bombás fogócskához legalább 2 játékos kell.' }); return; }
  const game = lobby.g.game = Object.assign(arenaGame(), {
    bomb: { holder: null, giver: null, givenAt: 0, fuseEnd: 0, pauseUntil: now() + BOMB_PAUSE_MS, urgent: false, total: n, round: 0, roll: null }
  });
  lobby.players.forEach((p, i) => {
    game.roles[p.id] = 'runner'; game.shown[p.id] = 'runner';
    const a = avatarOf(lobby, p);
    a.baseHome = WD(lobby).RESIDENCES[i % Math.max(1, WD(lobby).RESIDENCES.length)];
    a.will = '';
    resetAvatar(a);
    delete a.need;
    a.gear = null; a.bowDrawn = false; a.slowUntil = 0; a.lamp = true; a.run = freshRun();
  });
  const starts = shuffle(WD(lobby).STARTS.slice());
  if (starts.length) {
    lobby.players.forEach((p, i) => {
      const a = lobby.g.avatars[p.id];
      [a.x, a.y] = starts[i % starts.length]; a.area = 0; a.budget = 0; a.dir = 0;
      sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
    });
  } else placeAtHomes(lobby);
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  setClock(lobby, 'bomb', BOMB_ROUND_MS, 'end');
  sendBomb(lobby);
}

/** Mindenkinek: kinél a bomba, hányan vannak még, és ketyeg-e már gyorsan (a pontos időt senki sem tudja). */
function sendBomb(lobby, ws) {
  const game = GAME(lobby), b = game && game.bomb;
  if (!b) return;
  const msg = { t: 'bomb', holder: b.holder, alive: runnersAlive(lobby).length, total: b.total, urgent: b.urgent, pause: !b.holder && !b.roll, rolling: !!b.roll, range: BOMB_THROW_R };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}

/** Új bomba egy véletlen élő játékosnál; a kanóc annál rövidebb, minél kevesebben maradtak. */
function giveBomb(lobby, t) {
  const b = GAME(lobby).bomb, alive = runnersAlive(lobby);
  if (alive.length < 2) return;
  const p = pick(alive);
  b.holder = p.id; b.giver = null; b.givenAt = t; b.urgent = false; b.round++;
  const fuse = 12000 + Math.random() * 8000 + Math.min(10, alive.length) * 1000;
  b.fuseEnd = t + fuse;
  const a = lobby.g.avatars[p.id];
  fx(lobby, 'bombLight', a.x, a.y, a.area, { id: p.id });
  flash(lobby, p.id, 'Nálad a bomba! Érints meg valakit, hogy továbbadd!');
  note(lobby, '💣 ' + nameOf(lobby, p.id) + ' kapta a bombát.');
  sendBomb(lobby);
  lobby.g.dirty = true;
}

function passBomb(lobby, from, to, t) {
  const b = GAME(lobby).bomb;
  b.holder = to.pid; b.giver = from.pid; b.givenAt = t;
  fx(lobby, 'bombPass', to.x, to.y, to.area, { from: from.pid, to: to.pid });
  flash(lobby, to.pid, 'Nálad a bomba! Add tovább!');
  flash(lobby, from.pid, 'Továbbadtad!');
  sendBomb(lobby);
  lobby.g.dirty = true;
}

/** Bumm! Akinél volt, kiesik (szellemként nézheti tovább). Nincs holttest, nincs chatüzenet. */
function explodeBomb(lobby, t) {
  const game = GAME(lobby), b = game.bomb, roll = b.roll;
  const at = roll || lobby.g.avatars[b.holder];
  // Kézben robban: a gazdája esik ki. Gurulás közben: aki épp a közelében van.
  const victims = roll ? runnersAlive(lobby).map(p => lobby.g.avatars[p.id]).filter(o => o.area === roll.area && Math.hypot(o.x - roll.x, o.y - roll.y) <= BOMB_BLAST_R)
                       : [at].filter(o => o && o.alive);
  b.holder = null; b.roll = null; b.urgent = false; b.pauseUntil = t + BOMB_PAUSE_MS;
  if (at) broadcast(lobby, { t: 'fx', kind: 'boom', x: Math.round(at.x), y: Math.round(at.y), area: at.area });
  for (const a of victims) {
    a.alive = false; a.hold = null; a.moving = false; a.stunUntil = 0;
    game.publicDead.add(a.pid);
    sendTo(lobby, a.pid, { t: 'boomed' });
    note(lobby, '💥 A bomba ' + nameOf(lobby, a.pid) + ' mellett robbant fel.');
  }
  sendBomb(lobby);
  sendRoster(lobby);
  lobby.g.dirty = true;
  checkWin(lobby, 'bomb');
}

/** A bombás az [E]-vel eldobhatja (a megkapása után kicsivel); az utolsó 5 mp-ben már nem. */
function bombActions(lobby, a) {
  const b = GAME(lobby).bomb, t = now();
  if (!b || b.holder !== a.pid || !a.alive) return { E: null, R: null };
  if (b.urgent) return { E: { label: 'Már késő eldobni — érints meg valakit!' }, R: null };
  if (t - b.givenAt < BOMB_THROW_AFTER_MS) return { E: { label: 'Mindjárt eldobhatod…' }, R: null };
  const tg = throwTarget(lobby, a);
  if (!tg) return { E: { label: 'Senki sincs a közelben — nincs kire dobni' }, R: null };
  return { E: { id: 'throwBomb', label: 'Eldobni a bombát — ' + nameOf(lobby, tg.pid) + ' felé gurul' }, R: null };
}

/**
 * Kire gurulhat az eldobott bomba: a legközelebbi élő játékos a környéken (BOMB_THROW_R-en belül),
 * akihez el is tud gurulni (rövid úton, nem egy fal mögötti nagy kerülővel). Ha nincs ilyen: senkire.
 */
function throwTarget(lobby, from, except) {
  const g = lobby.g, near = runnersAlive(lobby).map(p => g.avatars[p.id])
    .filter(o => o !== from && o.pid !== except && o.area === from.area && Math.hypot(o.x - from.x, o.y - from.y) <= BOMB_THROW_R)
    .sort((x, y) => Math.hypot(x.x - from.x, x.y - from.y) - Math.hypot(y.x - from.x, y.y - from.y));
  for (const o of near) {
    const path = BOTS.findPath(WD(lobby), T, [from.x, from.y], [o.x, o.y], 900);
    if (path && path.length <= BOMB_PATH_MAX) return o;
  }
  return null;
}

/** Eldobás: a bomba a földre kerül, és a hozzá legközelebbi játékos felé gurul (vissza a dobóhoz nem). */
function throwBomb(lobby, a) {
  const game = GAME(lobby), b = game && game.bomb, t = now();
  if (!b || game.result || b.holder !== a.pid || !a.alive || b.urgent || t - b.givenAt < BOMB_THROW_AFTER_MS) return;
  if (!throwTarget(lobby, a)) return;   // senki sincs a közelben: nincs kire dobni
  b.holder = null;
  b.roll = { x: a.x, y: a.y, area: a.area, from: a.pid, path: null, target: null, repathAt: 0, at: t };
  fx(lobby, 'bombPass', a.x, a.y, a.area, { from: a.pid });
  note(lobby, '💣 ' + nameOf(lobby, a.pid) + ' eldobta a bombát.');
  sendBomb(lobby);
  lobby.g.dirty = true;
}

/** Gurulás: mindig a legközelebbi (élő, nem a dobó) játékos felé, a falakat kerülve; akit elér, annál lesz. */
function rollBomb(lobby, t) {
  const game = GAME(lobby), b = game.bomb, r = b.roll, g = lobby.g;
  if (t >= b.fuseEnd) return explodeBomb(lobby, t);
  if (!b.urgent && b.fuseEnd - t <= BOMB_URGENT_MS) { b.urgent = true; sendBomb(lobby); }
  const others = runnersAlive(lobby).map(p => g.avatars[p.id]).filter(o => o.pid !== r.from && o.area === r.area);
  // elérte valakit?
  const hit = others.find(o => Math.hypot(o.x - r.x, o.y - r.y) <= BOMB_REACH);
  if (hit) {
    b.roll = null; b.holder = hit.pid; b.giver = r.from; b.givenAt = t;
    fx(lobby, 'bombPass', hit.x, hit.y, hit.area, { to: hit.pid });
    flash(lobby, hit.pid, 'Hozzád gurult a bomba! Add tovább!');
    sendBomb(lobby);
    g.dirty = true;
    return;
  }
  // Csak a bomba környékén lévőket veszi célba; ha mindenki elfutott, vagy túl sokáig gurul: vissza a dobóhoz.
  const inRange = others.filter(o => Math.hypot(o.x - r.x, o.y - r.y) <= BOMB_THROW_R);
  const thrower = g.avatars[r.from];
  if (!inRange.length || t - r.at > BOMB_ROLL_MAX_MS) {
    b.roll = null;
    if (thrower && thrower.alive) {
      b.holder = thrower.pid; b.giver = null; b.givenAt = t;
      fx(lobby, 'bombPass', thrower.x, thrower.y, thrower.area, { to: thrower.pid });
      flash(lobby, thrower.pid, 'Senkit sem ért el — visszagurult hozzád!');
    } else b.pauseUntil = t + 500;
    sendBomb(lobby);
    g.dirty = true;
    return;
  }
  let tgt = inRange[0], td = Infinity;
  for (const o of inRange) { const d = Math.hypot(o.x - r.x, o.y - r.y); if (d < td) { td = d; tgt = o; } }
  if (tgt.pid !== r.target || t >= r.repathAt || !r.path || !r.path.length) {
    r.target = tgt.pid; r.repathAt = t + 300;
    r.path = BOTS.findPath(WD(lobby), T, [r.x, r.y], [tgt.x, tgt.y]) || [[tgt.x, tgt.y]];
  }
  let step = FALU.SPEED * BOMB_ROLL_SPEED * TICK_MS / 1000;
  while (step > 0 && r.path.length) {
    const [px, py] = r.path[0], dx = px - r.x, dy = py - r.y, d = Math.hypot(dx, dy);
    if (d <= step) { r.x = px; r.y = py; step -= d; r.path.shift(); } else { r.x += dx / d * step; r.y += dy / d * step; step = 0; }
  }
  g.dirty = true;
}

function evaluateBomb(lobby) {
  const alive = runnersAlive(lobby);
  if (alive.length > 1) return null;
  const w = alive[0];
  return { headline: w ? '💥 ' + nameOf(lobby, w.id) + ' nyert!' : '💥 Senki sem maradt.', explain: w ? 'Utolsóként maradt talpon — a bomba sosem nála robbant.' : 'Mindenki felrobbant.',
           winners: w ? [w.id] : [] };
}

function endBomb(lobby, explain) {
  const alive = runnersAlive(lobby);
  endGame(lobby, { headline: '💥 Vége a körnek', explain, winners: alive.map(p => p.id) });
}

function tickBomb(lobby, t) {
  const game = GAME(lobby), b = game.bomb, g = lobby.g;
  tickHolds(lobby, t);
  if (game.result) return;
  if (b.roll) return rollBomb(lobby, t);
  if (!b.holder) { if (t >= b.pauseUntil) giveBomb(lobby, t); return; }
  const h = g.avatars[b.holder];
  if (!h || !h.alive) { b.holder = null; b.pauseUntil = t + 1000; sendBomb(lobby); return; }
  if (t >= b.fuseEnd) return explodeBomb(lobby, t);
  if (!b.urgent && b.fuseEnd - t <= BOMB_URGENT_MS) { b.urgent = true; sendBomb(lobby); }
  // Érintés: a legközelebbi élő játékosra száll át (aki az előbb adta, az még védett).
  if (t - b.givenAt < BOMB_PASS_GAP_MS) return;
  let best = null, bd = BOMB_REACH;
  for (const p of runnersAlive(lobby)) {
    const o = g.avatars[p.id];
    if (o === h || o.area !== h.area) continue;
    if (p.id === b.giver && t - b.givenAt < BOMB_NO_BACK_MS) continue;
    const d = dist(h, o);
    if (d <= bd) { bd = d; best = o; }
  }
  if (best) passBomb(lobby, h, best, t);
}

/* ============================================================ Túlélőverseny (minijáték, harc) */

// Mindenki mindenki ellen. A pályán ládák vannak: fegyver (kés, kard, íj), páncél (sisak, mellvért, lábvért, csizma),
// pajzs, kenyér, gyógyfőzet. Életerő: 20 (10 szív); a páncél csökkenti a sebzést, a felemelt pajzs elölről mindent felfog.
// A kard széles ívben suhint és hátralök, a kés gyors (hátba szúrva duplán sebez), az íjat fel kell ajzani.
// Az elején rövid béke van; később szűkülni kezd a kör, és aki kívül reked, sebződik. Az utolsó talpon maradt nyer.
// A chatbe semmi sem kerül arról, ki kit győzött le — csak a „még talpon” számláló változik.
const isSurvive = lobby => lobby.settings.variant === 'survive' || lobby.settings.variant === 'islands';   // (a lámpásszigetek a túlélőverseny motorját használják)
const IT = ITEMS.ITEMS;
// (a pálya maga is megadhat hosszabb békét / kört: svGrace, svRound — a nagy pályán több idő kell)
const SV_GRACE_MS = Number(process.env.FALU_SV_GRACE_SEC) * 1000 || 0;      // béke a rajt után: senki sem sebezhet (alapból 20 mp)
const SV_ROUND_MS = Number(process.env.FALU_SV_ROUND_SEC) * 1000 || 0;      // egy kör leghosszabb ideje (alapból 6 perc)
const SV_COUNT_MS = (process.env.FALU_SV_COUNT_SEC != null ? Number(process.env.FALU_SV_COUNT_SEC) : 10) * 1000;   // visszaszámlálás: addig senki sem mozdul
const SV_RING = 5 * T, SV_RING_SMALL = 3.5 * T;   // a rajtkör sugara (a tábor körül; a kis pályákon kisebb)
const SV_ZONE_FROM = 0.2, SV_ZONE_TO = 0.75;   // a kör hányadánál kezd szűkülni, és mikorra éri el a legkisebbet
const SV_FEAST_AT = 0.38;                       // ekkor jelenik meg az aranyláda a kör közepén
const SV_NIGHT_AT = 0.65;                       // ekkortól éjszaka (a vége sötétben, lámpásfénynél zajlik)
const SV_ZONE_MIN = 3 * T;
const SV_ZONE_DMG = 1;                          // ennyit sebez másodpercenként a kör széle (a páncél nem véd ellene)
const SV_CHEST_MS = 700;                        // ennyi ideig tart kinyitni egy ládát
const SV_REACH = 16;                            // ennyire kell állni egy tárgytól, hogy [E]-vel felvedd
const SV_CHEST_REACH = 24;                      // … és egy ládától (a láda nagyobb)
const SV_AUTO_R = 11;                           // ha ennyire rálépsz egy tárgyra, magától felveszed (ha elfér)
const SV_KB_MS = 160;                           // a hátralökés ideje (a kliens ennyi idő alatt csúszik oda)
const SV_BLOCK_ARC = 1.25;                      // a pajzs ekkora fél szögben véd (elölről)
const SV_REGEN_AFTER = 8000, SV_REGEN_EVERY = 3000, SV_REGEN_CAP = 10;   // lassú gyógyulás (fél életerőig), ha egy ideje nem sebeztek
const SV_ARROW_R = 6;                           // ilyen közel kell elrepülnie a nyílnak valaki mellett
const SV_LAG_MS = 100;                          // könnyű késéskiegyenlítés: a célpont ennyivel korábbi helye is számít
const SV_SLOW = { block: 0.55, draw: 0.6, use: 0.6 };
// Futás (Shift): gyorsabb, de fogy a kitartás; ha kifogy, egy ideig liheg (lassabb). A kliens ugyanezekkel az értékekkel jelzi előre (arena.js).
const freshRun = () => ({ stam: 100, sprint: false, stamAt: 0, stamRegenAt: 0, tiredUntil: 0 });
/** Shift lenyomva / felengedve (túlélőverseny és bombás fogócska). Igaz, ha megváltozott az állapot. */
function applySprint(a, s, on) {
  const t = now();
  svStamTick(a, t, s);
  if (on && (t < s.tiredUntil || s.stam < SV_SPRINT.min)) { if (!s.sprint) return false; s.sprint = false; }
  else if (on === s.sprint) return false;
  else s.sprint = on;
  s.stamRegenAt = Math.max(s.stamRegenAt, t + (on ? 0 : SV_SPRINT.delay));
  return true;
}
/** Bombás fogócska: a futás szorzója (a kitartás ugyanúgy fogy, mint a túlélőversenyben). */
function runSpeed(a) {
  const s = a.run;
  if (!s) return 1;
  const t = now();
  svStamTick(a, t, s);
  return t < s.tiredUntil ? SV_SPRINT.tiredMul : s.sprint && a.moving ? SV_SPRINT.mul : 1;
}
const SV_SPRINT = { mul: 1.45, drain: 20, regen: 14, tiredRegen: 6, tiredMul: 0.7, tiredMs: 2500, delay: 700, min: 12 };
function svStamTick(a, t, st) {
  const s = st || a.sv, dt = Math.max(0, t - (s.stamAt || t)) / 1000;
  s.stamAt = t;
  if (s.sprint && a.moving && t >= s.tiredUntil) {
    s.stam -= SV_SPRINT.drain * Math.min(dt, 0.25);
    s.stamRegenAt = t + SV_SPRINT.delay;
    if (s.stam <= 0) { s.stam = 0; s.sprint = false; s.tiredUntil = t + SV_SPRINT.tiredMs; s.notify = true; }
  } else if (t >= s.stamRegenAt) {
    s.stam = Math.min(100, s.stam + (t < s.tiredUntil ? SV_SPRINT.tiredRegen : SV_SPRINT.regen) * dt);
  }
}
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const angDiff = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
const DIR_ANGS = [Math.PI / 2, Math.PI, 0, -Math.PI / 2];
const facing = a => (a.aim != null && Number.isFinite(a.aim) ? a.aim : DIR_ANGS[a.dir | 0]);

const svFresh = () => ({
  hp: ITEMS.HP_MAX, hot: Array(ITEMS.HOT_N).fill(null), sel: 0, eq: { head: null, body: null, legs: null, feet: null, off: null },
  atkReady: 0, drawAt: 0, block: false, use: null, hurtAt: 0, regenAt: 0, lastBy: null, lastByAt: 0,
  stam: 100, sprint: false, stamAt: 0, stamRegenAt: 0, tiredUntil: 0,   // futás: kitartás (0–100), Shift lenyomva, mikortól tölt, meddig liheg
  buff: {}, poison: null   // ital hatása (spd, str, regen: meddig), méreg ({ until, by, next })
});
const svAlive = lobby => lobby.players.filter(p => (roleOf(lobby, p.id) === 'fighter' || roleOf(lobby, p.id) === 'islander') && lobby.g.avatars[p.id] && lobby.g.avatars[p.id].alive);

function startSurvive(lobby, ws) {
  if (isIslands(lobby)) return startIslands(lobby, ws);
  const n = lobby.players.length;
  if (n < 2) { send(ws, { t: 'toast', text: 'A túlélőversenyhez legalább 2 játékos kell.' }); return; }
  const t = now(), MAP = WD(lobby).MAP;
  const round = SV_ROUND_MS || (MAP.svRound || 360) * 1000, grace = SV_GRACE_MS || (MAP.svGrace || 20) * 1000, go = t + SV_COUNT_MS;
  const game = lobby.g.game = Object.assign(arenaGame(), {
    sv: { total: n, start: go, goAt: go, round, graceUntil: go + grace, chests: [], loot: [], arrows: [], seq: 0, zone: null, feast: null, said: {}, zoneAt: 0 }
  });
  lobby.players.forEach((p, i) => {
    game.roles[p.id] = 'fighter'; game.shown[p.id] = 'fighter';
    const a = avatarOf(lobby, p);
    a.baseHome = WD(lobby).RESIDENCES[i % Math.max(1, WD(lobby).RESIDENCES.length)];
    a.will = '';
    resetAvatar(a);
    delete a.need;
    a.gear = null; a.bowDrawn = false; a.slowUntil = 0; a.lamp = true;
    a.sv = svFresh(); a.hist = [];
  });
  const z = game.sv.zone = makeZone(lobby, go);
  // Rajt: mindenki egy körön áll a tábor (a kör középpontja) körül, arccal befelé; a visszaszámlálásig nem mozdulhat.
  const ring = ringStarts(lobby, n);
  placeChests(lobby, ring);
  shuffle(lobby.players.slice()).forEach((p, i) => {
    const a = lobby.g.avatars[p.id];
    [a.x, a.y] = ring[i]; a.area = 0; a.budget = 0;
    a.aim = Math.atan2(z.cy - a.y, z.cx - a.x); faceTo(a, z.cx, z.cy);
    sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
  });
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  setClock(lobby, 'survive', SV_COUNT_MS + round, 'end');
  sendSv(lobby); sendChests(lobby); sendLoot(lobby);
  for (const p of lobby.players) sendMe(lobby, p.id);
  broadcast(lobby, { t: 'lamp', on: true });
}

/**
 * A kör: a tábor közepén (ha a pályának van tábora), különben a pálya közepe táján, minden alkalommal kicsit máshol.
 * Az elején az egész pályát lefedi.
 */
function makeZone(lobby, t) {
  const W = WD(lobby), round = GAME(lobby).sv.round, spots = coinSpots(lobby), MW = W.MAIN_W * T, MH = W.H * T;
  const ox = MW / 2 + (Math.random() - 0.5) * MW * 0.3, oy = MH / 2 + (Math.random() - 0.5) * MH * 0.3;
  let best = [MW / 2, MH / 2], bd = Infinity;
  for (const [x, y] of spots) { const d = Math.hypot(x * T + 8 - ox, y * T + 10 - oy); if (d < bd) { bd = d; best = [x * T + 8, y * T + 10]; } }
  const [cx, cy] = W.MAP.camp ? [W.WELL[0] * T + 8, W.WELL[1] * T + 10] : best;
  const r0 = Math.hypot(Math.max(cx, MW - cx), Math.max(cy, MH - cy)) + T;
  return { cx, cy, r0, r1: SV_ZONE_MIN, t0: t + round * SV_ZONE_FROM, t1: t + round * SV_ZONE_TO };
}

/** n rajthely egyenletesen egy körön a középpont körül (szabad, elérhető helyeken); ha nem fér ki, a pálya kezdőhelyei. */
function ringStarts(lobby, n) {
  const W = WD(lobby), z = GAME(lobby).sv.zone, R = W.MAP.camp ? SV_RING : SV_RING_SMALL;
  const spots = coinSpots(lobby).map(([x, y]) => [x * T + 8, y * T + 10])
    .filter(([x, y]) => !W.blocked(x, y) && Math.abs(Math.hypot(x - z.cx, y - z.cy) - R) <= T);
  const out = [], a0 = Math.random() * Math.PI * 2, spare = shuffle(W.STARTS.slice());
  for (let i = 0; i < n; i++) {
    const want = a0 + i / n * Math.PI * 2;
    let best = null, bs = Infinity;
    for (const p of spots) {
      if (out.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 14)) continue;
      const sc = angDiff(Math.atan2(p[1] - z.cy, p[0] - z.cx), want) * R + Math.abs(Math.hypot(p[0] - z.cx, p[1] - z.cy) - R);
      if (sc < bs) { bs = sc; best = p; }
    }
    out.push(best || spare[i % Math.max(1, spare.length)] || [z.cx, z.cy]);
  }
  return out;
}
const svWaiting = (lobby, t) => { const g = GAME(lobby); return !!(g && ((g.sv && t < g.sv.goAt) || (g.goAt && t < g.goAt))); };
function zoneR(z, t) {
  if (t <= z.t0) return z.r0;
  if (t >= z.t1) return z.r1;
  return z.r0 + (z.r1 - z.r0) * (t - z.t0) / (z.t1 - z.t0);
}
/** Hol áll a kör szempontjából (házban a háza ajtaja előtt). */
function svWhere(lobby, a) {
  if (a.area > 0) { const h = WD(lobby).HOMES[a.area - 1]; if (h) return h.front; }
  return [a.x, a.y];
}

/**
 * Ládák: középen (a rajtkörön belül) gazdagabbak — a táboros pályán hat, máshol három —, a többi szétszórva a pályán,
 * egymástól és a rajthelyektől távol. A nagy pályán arányosan több.
 */
function placeChests(lobby, starts) {
  const sv = GAME(lobby).sv, z = sv.zone, W = WD(lobby);
  const spots = shuffle(coinSpots(lobby).map(([x, y]) => [x * T + 8, y * T + 10]));
  const area = W.MAIN_W * W.H / (48 * 36);
  const want = Math.round(Math.max(8, Math.min(22, 5 + lobby.players.length * 2)) * (area > 1 ? 0.55 + 0.45 * area : 1));
  const rich = W.MAP.camp ? 6 : 3, inner = (W.MAP.camp ? SV_RING : SV_RING_SMALL) - 1.5 * T;
  const far = (x, y, d) => sv.chests.every(c => Math.hypot(c.x - x, c.y - y) >= d);
  for (const [x, y] of spots) {
    if (sv.chests.length >= rich) break;
    const d = Math.hypot(x - z.cx, y - z.cy);
    if (d <= Math.max(1.5 * T, inner) && d >= 0.8 * T && far(x, y, 1.2 * T)) sv.chests.push(newChest(sv, x, y, 'rich'));
  }
  for (const [x, y] of spots) {
    if (sv.chests.length >= want) break;
    if (!far(x, y, 4.5 * T) || starts.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 2 * T)) continue;
    sv.chests.push(newChest(sv, x, y, 'plain'));
  }
}
const newChest = (sv, x, y, kind) => ({ id: 'c' + (++sv.seq), x, y, area: 0, kind, open: false });

/** Mindenkinek: hányan vannak még talpon, meddig tart a béke, hol a kör, és van-e aranyláda. */
function sendSv(lobby, ws) {
  const sv = GAME(lobby) && GAME(lobby).sv;
  if (!sv) return;
  const z = sv.zone;
  const msg = { t: 'sv', alive: svAlive(lobby).length, total: sv.total, grace: sv.graceUntil, go: sv.goAt, end: sv.start + sv.round,
    zone: z ? [Math.round(z.cx), Math.round(z.cy), Math.round(z.r0), z.r1, z.t0, z.t1] : null, feast: sv.feast, isl: islPublic(lobby), now: now() };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}
/** Csak neki: életerő, táska, amit visel, védelem. */
function sendMe(lobby, pid) {
  const a = lobby.g.avatars[pid], s = a && a.sv;
  if (!s) return;
  sendTo(lobby, pid, { t: 'svme', hp: s.hp, max: ITEMS.HP_MAX, hot: s.hot, sel: s.sel, eq: s.eq, def: ITEMS.defOf(s.eq),
    ready: s.atkReady, draw: s.drawAt, block: s.block, use: s.use ? { k: s.use.k, until: s.use.until, ms: s.use.ms } : null,
    buff: s.buff || {}, poison: s.poison ? s.poison.until : 0, stam: Math.round(s.stam * 10) / 10, spr: s.sprint, tired: s.tiredUntil,
    bar: islBarCount(s), team: a.islTeam, resp: a.respawnAt || 0, now: now() });
}
function sendLoot(lobby, ws) {
  const sv = GAME(lobby).sv;
  sv.lootDirty = false;
  const msg = { t: 'loot', list: sv.loot.map(l => [l.id, l.x, l.y, l.area, l.k, l.n]) };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}
function sendChests(lobby, ws) {
  const msg = { t: 'chests', list: GAME(lobby).sv.chests.map(c => [c.id, Math.round(c.x), Math.round(c.y), c.area, c.open ? 1 : 0, c.kind]) };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}

/* ---------------------------------------- tárgyak: felvétel, eldobás */

/** A most letett holmit ne vegye vissza magától (különben az [E]-s csere azonnal visszafordulna). */
function noRepick(lobby, a) {
  const loot = GAME(lobby).sv.loot;
  Object.assign(loot[loot.length - 1], { by: a.pid, byUntil: now() + 4000 });
}
const canFit = (s, item) => s.hot.includes(null) || (!!IT[item.k].stack && s.hot.some(h => h && h.k === item.k && h.n < IT[item.k].stack));

/**
 * A tárgyat magára veszi (páncél, pajzs) vagy a táskájába teszi. Ami nem fér el, azt visszaadja (a hívó a földre teszi).
 * Ládából (manual = false) csak a jobb páncélt veszi fel; kézzel felvéve cserél, a régi a földre kerül.
 */
function takeItem(lobby, a, item, manual) {
  const s = a.sv, it = IT[item.k];
  if (!it) return null;
  if (it.slot) {
    const cur = s.eq[it.slot];
    if (cur && !manual && !ITEMS.better(item, cur)) return item;
    s.eq[it.slot] = Object.assign({}, item);
    if (cur) { dropItem(lobby, a.x, a.y, a.area, cur, 10); noRepick(lobby, a); }
    return null;
  }
  let left = item.n || 1;
  if (it.stack) for (const h of s.hot) {
    if (left && h && h.k === item.k && h.n < it.stack) { const m = Math.min(left, it.stack - h.n); h.n += m; left -= m; }
  }
  while (left > 0) {
    const i = s.hot.indexOf(null);
    if (i < 0) break;
    const m = it.stack ? Math.min(left, it.stack) : 1;
    s.hot[i] = { k: item.k, n: m };
    left -= m;
  }
  return left ? Object.assign({}, item, { n: left }) : null;
}

/** Ha üres a kezed (vagy csak étel van benne), a legjobb fegyvert veszed kézbe. */
function autoSelect(s) {
  const cur = s.hot[s.sel] && IT[s.hot[s.sel].k];
  if (cur) return;
  let best = -1, bs = 0;
  s.hot.forEach((h, i) => { const p = h ? ITEMS.power(IT[h.k]) : 0; if (p > bs) { bs = p; best = i; } });
  if (best >= 0) s.sel = best;
}

/** A földre (a megadott hely köré szórva, ahol nincs fal). */
function dropItem(lobby, x, y, area, item, spread) {
  const sv = GAME(lobby).sv, W = WD(lobby);
  let px = x, py = y;
  for (let i = 0; i < 12 && spread; i++) {
    const ang = Math.random() * Math.PI * 2, d = spread * (0.35 + Math.random() * 0.65);
    const nx = x + Math.cos(ang) * d, ny = y + Math.sin(ang) * d;
    if (!W.blocked(nx, ny) && !throughWall(W, x, y, nx, ny) && W.tileAt(Math.floor(nx / T), Math.floor(ny / T)) !== 'z') { px = nx; py = ny; break; }
  }
  if (W.tileAt(Math.floor(px / T), Math.floor(py / T)) === 'z') return;   // a mélybe esett tárgy elveszett
  sv.loot.push({ id: 'l' + (++sv.seq), x: Math.round(px), y: Math.round(py), area, k: item.k, n: item.n || 1, d: item.d });
  sv.lootDirty = true;
}

function svActions(lobby, a) {
  const sv = GAME(lobby).sv, s = a.sv;
  if (!s || now() < sv.goAt) return { E: null, R: null };
  let chest = null, cd = SV_CHEST_REACH;
  for (const c of sv.chests) {
    if (c.open || c.area !== a.area) continue;
    const d = Math.hypot(c.x - a.x, c.y - a.y);
    if (d < cd) { cd = d; chest = c; }
  }
  if (!chest && sv.isl) { const ia = islActions(lobby, a); if (ia) return ia; }
  if (chest) return { E: { id: 'svOpen', label: (chest.kind === 'gold' ? 'Kinyitni az aranyládát' : 'Kinyitni a ládát') + ' (vagy kattints rá)', ms: SV_CHEST_MS, target: chest.id, keep: true }, R: null };
  let lt = null, ld = SV_REACH;
  for (const l of sv.loot) {
    if (l.area !== a.area) continue;
    const d = Math.hypot(l.x - a.x, l.y - a.y);
    if (d < ld) { ld = d; lt = l; }
  }
  if (!lt) return { E: null, R: null };
  const it = IT[lt.k];
  if (!it.slot && !canFit(s, lt)) {
    const held = s.hot[s.sel];
    return { E: { id: 'svPick', label: 'Kicserélni a kezedben lévőt (' + (held ? IT[held.k].name : '—') + ') erre: ' + it.name + (lt.n > 1 ? ' ×' + lt.n : ''), target: lt.id }, R: null };
  }
  let label = 'Felvenni: ' + it.name + (lt.n > 1 ? ' ×' + lt.n : '');
  if (it.slot && s.eq[it.slot]) label += ' (cserébe leteszed: ' + IT[s.eq[it.slot].k].name + ')';
  return { E: { id: 'svPick', label, target: lt.id }, R: null };
}

function svPerform(lobby, a, act) {
  const game = GAME(lobby), sv = game.sv, s = a.sv;
  if (!s || game.result || !a.alive) return;
  if (act.id === 'islSnuff' || act.id === 'islBreak') return islPerform(lobby, a, act);
  if (act.id === 'svOpen') {
    const c = sv.chests.find(x => x.id === act.target);
    if (!c || c.open || c.area !== a.area || Math.hypot(c.x - a.x, c.y - a.y) > SV_CHEST_REACH + 6) return;
    c.open = true;
    const table = ITEMS.TABLES[c.kind === 'gold' ? 'gold' : c.kind === 'rich' ? 'rich' : 'plain'];
    const n = c.kind === 'gold' ? 4 : c.kind === 'rich' ? 3 : 2 + (Math.random() < 0.4 ? 1 : 0);
    const got = [];
    let spilled = false;
    for (let i = 0; i < n; i++) {
      const item = ITEMS.roll(table), left = takeItem(lobby, a, item, false), taken = (item.n || 1) - (left ? left.n || 1 : 0);
      if (taken > 0) got.push(IT[item.k].name + (taken > 1 ? ' ×' + taken : '') + (IT[item.k].r === 'e' || IT[item.k].r === 'l' ? ' (' + ITEMS.rarityOf(item.k).name.toLowerCase() + ')' : ''));
      if (left) { dropItem(lobby, c.x, c.y + 4, c.area, left, 14); spilled = true; }
    }
    if (sv.isl) {
      const nb = 2 + Math.floor(Math.random() * 3), left = takeItem(lobby, a, { k: 'barricade', n: nb }, false), took = nb - (left ? left.n || 1 : 0);
      if (took > 0) got.push('Barikád ×' + took);
      if (left) { dropItem(lobby, c.x, c.y + 4, c.area, left, 14); spilled = true; }
    }
    if (c.kind === 'gold') { sv.feast = null; sendSv(lobby); }
    autoSelect(s);
    fx(lobby, 'svChest', c.x, c.y, c.area, { id: c.id, gold: c.kind === 'gold' ? 1 : undefined, by: a.pid });
    flash(lobby, a.pid, (got.length ? 'A ládában: ' + got.join(', ') : 'A ládában nem volt jobb holmi') + (spilled ? ' — a többi a földre esett.' : '.'));
    sendChests(lobby);
    sendMe(lobby, a.pid);
  } else if (act.id === 'svPick') {
    const i = sv.loot.findIndex(l => l.id === act.target), l = sv.loot[i];
    if (!l || l.area !== a.area || Math.hypot(l.x - a.x, l.y - a.y) > SV_REACH + 6) return;
    sv.loot.splice(i, 1);
    let left;
    if (!IT[l.k].slot && !canFit(s, l)) {   // tele a táska: a kezedben lévő a földre kerül, az új a helyére
      const old = s.hot[s.sel];
      s.hot[s.sel] = { k: l.k, n: l.n, d: l.d };
      if (l.d == null) delete s.hot[s.sel].d;
      s.drawAt = 0; s.use = null;
      dropItem(lobby, a.x, a.y, a.area, old, 10); noRepick(lobby, a);
      left = null;
    } else left = takeItem(lobby, a, { k: l.k, n: l.n, d: l.d }, true);
    if (left) sv.loot.push(Object.assign(l, { n: left.n }));
    sv.lootDirty = true;
    autoSelect(s);
    sendTo(lobby, a.pid, { t: 'fx', kind: 'svPick', x: l.x, y: l.y, area: l.area, k: l.k });
    sendMe(lobby, a.pid);
  }
  lobby.g.dirty = true;
}

/**
 * Rálépve magától felveszi: amiből van hely a táskában, a jobb páncélt / pajzsot, és amit még nem visel.
 * (A rosszabb páncélt nem cseréli le magától — azt [E]-vel vagy kattintással lehet.)
 */
function autoPick(lobby, a, t) {
  const sv = GAME(lobby).sv, s = a.sv;
  let got = false;
  for (let i = sv.loot.length - 1; i >= 0; i--) {
    const l = sv.loot[i], it = IT[l.k];
    if (l.area !== a.area || Math.hypot(l.x - a.x, l.y - a.y) > SV_AUTO_R || (l.by === a.pid && t < l.byUntil)) continue;
    if (it.slot ? !ITEMS.better(l, s.eq[it.slot]) : !canFit(s, l)) continue;
    sv.loot.splice(i, 1);
    const left = takeItem(lobby, a, { k: l.k, n: l.n, d: l.d }, false);
    if (left) sv.loot.push(Object.assign(l, { n: left.n }));
    sv.lootDirty = true; got = true;
    sendTo(lobby, a.pid, { t: 'fx', kind: 'svPick', x: l.x, y: l.y, area: l.area, k: l.k });
  }
  if (!got) return;
  autoSelect(s);
  sendMe(lobby, a.pid);
  lobby.g.dirty = true;
}

/* ---------------------------------------- harc */

/** A játékos üzenetei a túlélőversenyben: támadás, pajzs, választás a táskából, eldobás, csere. */
function svMessage(lobby, a, msg) {
  const game = GAME(lobby), s = a.sv, sv = game && game.sv;
  if (lobby.phase !== 'play' || !game || !game.sv || game.result || !s || !a.alive) return;
  const t = now();
  if (msg.a != null && Number.isFinite(Number(msg.a))) { a.aim = Number(msg.a); faceTo(a, a.x + Math.cos(a.aim), a.y + Math.sin(a.aim)); }
  if (t < sv.goAt && msg.t !== 'sel' && msg.t !== 'swap') return;   // a rajt előtt csak választani lehet a táskából
  switch (msg.t) {
    case 'atk': return svAttack(lobby, a, !!msg.on, t);
    case 'blk': {
      const on = !!msg.on && !!s.eq.off;
      if (msg.on && !s.eq.off) { flash(lobby, a.pid, 'Nincs pajzsod — a ládákban találhatsz.'); return; }
      if (on === s.block) return;
      s.block = on;
      if (on) { s.drawAt = 0; s.use = null; }
      break;
    }
    case 'spr': {
      if (!applySprint(a, s, !!msg.on)) return;
      break;
    }
    case 'bar':
      if (sv.isl) islPlaceBar(lobby, a, t);
      return;
    case 'sel': {
      const i = msg.i | 0;
      if (i < 0 || i >= ITEMS.HOT_N || i === s.sel) return;
      s.sel = i; s.drawAt = 0; s.use = null;
      break;
    }
    case 'drop': {
      const slot = String(msg.s || '');
      let item = null;
      if (/^h[0-5]$/.test(slot)) { const i = Number(slot[1]); item = s.hot[i]; s.hot[i] = null; if (i === s.sel) { s.drawAt = 0; s.use = null; } }
      else if (ITEMS.SLOTS.includes(slot) || slot === 'off') { item = s.eq[slot]; s.eq[slot] = null; if (slot === 'off') s.block = false; }
      if (!item) return;
      const ang = facing(a);
      dropItem(lobby, a.x + Math.cos(ang) * 10, a.y + Math.sin(ang) * 10, a.area, item, 4);
      Object.assign(sv.loot[sv.loot.length - 1], { by: a.pid, byUntil: now() + 4000 });   // amit eldobtál, azt ne vedd fel rögtön újra
      fx(lobby, 'svDrop', a.x, a.y, a.area, { by: a.pid, range: 6 * T });
      break;
    }
    case 'swap': {
      const i = msg.i | 0, j = msg.j | 0;
      if (i < 0 || j < 0 || i >= ITEMS.HOT_N || j >= ITEMS.HOT_N || i === j) return;
      [s.hot[i], s.hot[j]] = [s.hot[j], s.hot[i]];
      if (s.sel === i) s.sel = j; else if (s.sel === j) s.sel = i;
      break;
    }
    default: return;
  }
  sendMe(lobby, a.pid);
  lobby.g.dirty = true;
}

function svAttack(lobby, a, on, t) {
  const s = a.sv, held = s.hot[s.sel], it = held && IT[held.k];
  if (it && it.kind === 'xbow') {   // számszeríj: azonnal teljes erővel lő, aztán sokáig tölt
    if (!on || s.block || s.use || t < s.atkReady - 40) return;
    if (!s.hot.some(h => h && h.k === 'arrow')) { flash(lobby, a.pid, 'Nincs nyílvessződ.'); return; }
    return loose(lobby, a, t, it, 1);
  }
  if (it && it.kind === 'bow') {
    if (on) {
      if (s.block || s.use || s.drawAt || t < s.atkReady - 40) return;
      if (!s.hot.some(h => h && h.k === 'arrow')) { flash(lobby, a.pid, 'Nincs nyílvessződ.'); return; }
      s.drawAt = t;
      fx(lobby, 'svDraw', a.x, a.y, a.area, { by: a.pid, range: 8 * T });
      sendMe(lobby, a.pid);
      lobby.g.dirty = true;
    } else if (s.drawAt) loose(lobby, a, t, it, Math.min(1, (t - s.drawAt) / it.draw));
    return;
  }
  if (!on) return;
  if (it && it.kind === 'block') { if (GAME(lobby).sv.isl) islPlaceBar(lobby, a, t); return; }
  if (it && it.kind === 'food') return startUse(lobby, a, t);
  if (s.block || s.use || t < s.atkReady - 40 || a.hold) return;   // (40 ms türelem a kliens órája miatt)
  melee(lobby, a, it && it.kind === 'melee' ? it : IT.fist, t);
}

/** Erőital: ennyiszer nagyobbat üt / lő. */
const strMul = (s, t) => (s.buff && s.buff.str > t ? 1.4 : 1);

/** Hol volt nagyjából `tt`-kor (a mozgásnaplóból) — a késéskiegyenlítéshez. */
function posAgo(b, tt) {
  const h = b.hist || [];
  for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= tt) return [h[i][1], h[i][2]];
  return [b.x, b.y];
}
/** A támadó a célpont háta mögül jön-e. */
const fromBehind = (a, b) => angDiff(facing(b), Math.atan2(a.y - b.y, a.x - b.x)) > 2.0;

/** Közelharc: a kard az előtte álló ívben mindenkit eltalál (legfeljebb hármat), a kés és az ököl csak a legközelebbit. */
function melee(lobby, a, w, t) {
  const s = a.sv, sv = GAME(lobby).sv, W = WD(lobby), ang = facing(a);
  s.atkReady = t + w.cd;
  fx(lobby, 'svSwing', a.x, a.y, a.area, { by: a.pid, ang: r3(ang), w: w.key, range: 10 * T });
  const near = [];
  for (const b of Object.values(lobby.g.avatars)) {
    if (b === a || !b.alive || b.area !== a.area || !b.sv || allied(lobby, a, b)) continue;
    const hit = [[b.x, b.y], posAgo(b, t - SV_LAG_MS)].some(([bx, by]) => {
      const dx = bx - a.x, dy = by - a.y, d = Math.hypot(dx, dy);
      if (d > w.reach + 5) return false;
      return d < 6 || angDiff(Math.atan2(dy, dx), ang) <= w.arc + Math.atan2(5, d);   // a test szélessége is számít
    });
    if (hit && !throughWall(W, a.x, a.y, b.x, b.y)) near.push(b);
  }
  if (!near.length) return;
  if (t < sv.graceUntil) { flash(lobby, a.pid, 'Még béke van — ' + Math.ceil((sv.graceUntil - t) / 1000) + ' mp múlva lehet harcolni.'); return; }
  near.sort((x, y) => dist(a, x) - dist(a, y));
  for (const b of near.slice(0, w.hits)) {
    const back = !!w.back && fromBehind(a, b);
    const landed = hurt(lobby, b, a, w.dmg * (back ? w.back : 1) * strMul(s, t), { ang: Math.atan2(b.y - a.y, b.x - a.x), kb: w.kb, kind: 'melee', crit: back, w: w.key, shieldMul: w.shieldMul });
    if (!landed || !b.alive) continue;
    // a buzogány megszédít, a méregtőr megmérgez
    if (w.stun) { b.stunUntil = Math.max(b.stunUntil || 0, t + w.stun); cancelHold(lobby, b); fx(lobby, 'svStun', b.x, b.y, b.area, { id: b.pid, ms: w.stun, range: 10 * T }); }
    if (w.poison) { b.sv.poison = { until: t + 4000, by: a.pid, next: t + 1000, per: w.poison / 4 }; sendMe(lobby, b.pid); }
  }
}

/** Íj: minél tovább ajzotta fel, annál gyorsabb, messzebbre repül és nagyobbat sebez. A nyíl repül, ki lehet térni előle. */
function loose(lobby, a, t, w, c) {
  const s = a.sv, sv = GAME(lobby).sv;
  s.drawAt = 0;
  const i = s.hot.findIndex(h => h && h.k === 'arrow' && h.n > 0);
  if (c < 0.2 || i < 0) { sendMe(lobby, a.pid); lobby.g.dirty = true; return; }
  if (--s.hot[i].n <= 0) s.hot[i] = null;
  s.atkReady = t + w.cd;
  const ang = facing(a), sp = (220 + 260 * c) * (w.speed || 1), dmg = (w.kind === 'xbow' ? w.dmg : w.dmgMin + (w.dmgMax - w.dmgMin) * c) * strMul(s, t);
  sv.arrows.push({ id: ++sv.seq, x: a.x + Math.cos(ang) * 5, y: a.y + Math.sin(ang) * 5, ang, sp, area: a.area, by: a.pid,
    left: (4 + 6 * c) * T * (w.range || 1), dmg, kb: w.kb * (0.5 + c), glow: w.glow ? 1 : 0 });
  fx(lobby, 'svLoose', a.x, a.y, a.area, { by: a.pid, c: r2(c), w: w.key, range: 10 * T });
  sendMe(lobby, a.pid);
  lobby.g.dirty = true;
}

function tickArrows(lobby) {
  const sv = GAME(lobby).sv, W = WD(lobby), dt = TICK_MS / 1000;
  for (let i = sv.arrows.length - 1; i >= 0; i--) {
    const r = sv.arrows[i], ux = Math.cos(r.ang), uy = Math.sin(r.ang);
    let step = r.sp * dt, done = null;
    while (step > 0 && !done) {
      const d = Math.min(3, step, r.left);
      r.x += ux * d; r.y += uy * d; step -= d; r.left -= d;
      const c = W.tileAt(Math.floor(r.x / T), Math.floor(r.y / T));
      if (FALU.SOLID.has(c) && !SHOT_PASS.has(c)) { done = 'wall'; break; }
      for (const b of Object.values(lobby.g.avatars)) {
        if (!b.alive || b.pid === r.by || b.area !== r.area || !b.sv || allied(lobby, lobby.g.avatars[r.by], b)) continue;
        if (Math.hypot(b.x - r.x, b.y - r.y) <= SV_ARROW_R) { done = b; break; }
      }
      if (!done && r.left <= 0) done = 'ground';
    }
    if (!done) continue;
    sv.arrows.splice(i, 1);
    if (typeof done === 'string') {
      const x = r.x - ux * (done === 'wall' ? 5 : 0), y = r.y - uy * (done === 'wall' ? 5 : 0);
      fx(lobby, 'svLand', r.x, r.y, r.area, { wall: done === 'wall' ? 1 : undefined, ang: r3(r.ang), range: 9 * T });
      if (Math.random() < 0.6 && !W.blocked(x, y)) dropItem(lobby, x, y, r.area, { k: 'arrow', n: 1 }, 0);   // a nyíl gyakran épen marad
    } else hurt(lobby, done, lobby.g.avatars[r.by] || null, r.dmg, { ang: r.ang, kb: r.kb, kind: 'arrow' });
  }
  if (sv.arrows.length) lobby.g.dirty = true;
}

/** Étel, ital: egy pillanatig tart (közben lassabb vagy), a végén gyógyít. */
function startUse(lobby, a, t) {
  const s = a.sv, h = s.hot[s.sel], it = h && IT[h.k];
  if (!it || it.kind !== 'food' || s.use || s.block || s.drawAt) return;
  if (s.hp >= ITEMS.HP_MAX && !it.buff) { flash(lobby, a.pid, 'Tele vagy életerővel.'); return; }
  s.use = { k: h.k, slot: s.sel, until: t + it.use, ms: it.use };
  fx(lobby, 'svUse', a.x, a.y, a.area, { by: a.pid, k: h.k, ms: it.use, range: 6 * T });
  sendMe(lobby, a.pid);
  lobby.g.dirty = true;
}

/**
 * Sebzés. A felemelt pajzs elölről mindent felfog (de kopik), a páncél csökkenti a sebzést (félszívre kerekítve),
 * a kör széle ellen semmi sem véd. Hátralökés, felvillanás, és ha elfogyott az életereje: kiesik.
 */
function hurt(lobby, b, src, dmg, o) {
  const game = GAME(lobby), sv = game.sv, s = b.sv, t = now();
  if (!s || !b.alive || game.result) return false;
  const zone = o.kind === 'zone';
  if (!zone && t < sv.graceUntil) return false;
  if (s.invulnUntil > t && o.kind !== 'zone') return false;
  const shIt = s.eq.off && IT[s.eq.off.k];
  if (!zone && o.kind !== 'poison' && o.kind !== 'thorns' && s.block && shIt && angDiff(facing(b), o.ang + Math.PI) <= (shIt.arc || SV_BLOCK_ARC)) {
    const sh = s.eq.off;
    sh.d = (sh.d == null ? shIt.dur : sh.d) - dmg * (o.shieldMul || 1);
    // tüskés pajzs: aki elölről belecsapott, az visszakap
    if (shIt.thorns && src && src !== b && src.alive && o.kind === 'melee') hurt(lobby, src, b, shIt.thorns, { ang: o.ang + Math.PI, kind: 'thorns' });
    fx(lobby, 'svBlock', b.x, b.y, b.area, { id: b.pid, ang: r3(o.ang), range: 10 * T });
    if (o.kb) knock(lobby, b, o.ang, o.kb * 0.35, t);
    if (sh.d <= 0) {
      s.eq.off = null; s.block = false;
      fx(lobby, 'svBreak', b.x, b.y, b.area, { id: b.pid, range: 10 * T });
      flash(lobby, b.pid, 'Eltört a pajzsod!');
    }
    sendMe(lobby, b.pid);
    lobby.g.dirty = true;
    return false;
  }
  const def = zone || o.kind === 'poison' ? 0 : ITEMS.defOf(s.eq);
  const real = Math.max(0.5, Math.round(dmg * (1 - ITEMS.reduction(def)) * 2) / 2);
  s.hp = Math.max(0, s.hp - real);
  s.hurtAt = t; s.regenAt = t + SV_REGEN_AFTER;
  if (src && src !== b) { s.lastBy = src.pid; s.lastByAt = t; }
  fx(lobby, 'svHit', b.x, b.y, b.area, { id: b.pid, by: src ? src.pid : undefined, dmg: real, crit: o.crit ? 1 : undefined, ang: r3(o.ang || 0), k: o.kind, range: 12 * T });
  if (o.kb && s.hp > 0) knock(lobby, b, o.ang, o.kb, t);
  sendMe(lobby, b.pid);
  lobby.g.dirty = true;
  if (s.hp <= 0) {
    const killer = src && src !== b ? src : (s.lastBy && t - s.lastByAt < 15000 ? lobby.g.avatars[s.lastBy] : null);
    svKO(lobby, b, killer || null, o.kind);
  }
  return true;
}

/**
 * Hátralökés: a szerver azonnal odébb teszi (a falnál megáll vagy mellette csúszik), a kliens SV_KB_MS alatt
 * csúszik oda. A sorszám miatt a lökés előtt elküldött (még úton lévő) lépéseit eldobjuk — különben visszahúznák.
 */
function knock(lobby, b, ang, px, t) {
  const W = WD(lobby), ux = Math.cos(ang), uy = Math.sin(ang);
  let x = b.x, y = b.y;
  for (let i = 0; i < Math.ceil(px); i++) {
    const nx = x + ux, ny = y + uy;
    if (!W.blocked(nx, ny)) { x = nx; y = ny; } else if (!W.blocked(nx, y)) x = nx; else if (!W.blocked(x, ny)) y = ny; else break;
  }
  if (Math.hypot(x - b.x, y - b.y) < 0.5) return;
  b.x = Math.round(x * 10) / 10; b.y = Math.round(y * 10) / 10;
  b.kbSeq = (b.kbSeq || 0) + 1;
  b.budget = 0; b.lastMove = t;
  if (b.hist) b.hist.length = 0;
  cancelHold(lobby, b);
  if (b.bot) b.bot.path = null;
  sendTo(lobby, b.pid, { t: 'kb', x: b.x, y: b.y, ms: SV_KB_MS, k: b.kbSeq });
  lobby.g.dirty = true;
}

/** Kiesett: minden holmija a földre hullik (fel lehet szedni). Nincs holttest, nincs chatüzenet. */
function svKO(lobby, b, killer, kind) {
  if (GAME(lobby).sv.isl) return islKO(lobby, b, killer, kind);
  const game = GAME(lobby), s = b.sv;
  b.alive = false; b.hold = null; b.moving = false; b.stunUntil = 0;
  game.publicDead.add(b.pid);
  s.block = false; s.drawAt = 0; s.use = null; s.buff = {}; s.poison = null;
  for (const it of s.hot.concat(ITEMS.SLOTS.map(sl => s.eq[sl]), [s.eq.off])) if (it) dropItem(lobby, b.x, b.y, b.area, it, 18);
  s.hot = Array(ITEMS.HOT_N).fill(null);
  s.eq = { head: null, body: null, legs: null, feet: null, off: null };
  fx(lobby, 'svKO', b.x, b.y, b.area, { id: b.pid, dfx: lookOf(b, 'dfx') || undefined, range: 14 * T });
  if (killer) { countKill(game, killer.pid); flash(lobby, killer.pid, 'Legyőzted: ' + nameOf(lobby, b.pid)); }
  sendTo(lobby, b.pid, { t: 'ko', by: killer ? nameOf(lobby, killer.pid) : null, zone: kind === 'zone' });
  sendMe(lobby, b.pid);
  sendSv(lobby);
  sendRoster(lobby);
  lobby.g.dirty = true;
  checkWin(lobby, 'survive');
}

/** Lassít: felemelt pajzzsal, felajzott íjjal, evés közben. */
function svSpeed(a) {
  const s = a.sv;
  if (!s) return 1;
  const t = now();
  svStamTick(a, t);
  const run = t < s.tiredUntil ? SV_SPRINT.tiredMul : s.sprint && a.moving ? SV_SPRINT.mul : 1;
  return run * (s.block ? SV_SLOW.block : s.drawAt ? SV_SLOW.draw : s.use ? SV_SLOW.use : 1) * (s.buff && s.buff.spd > now() ? 1.3 : 1);
}

/** Amit a többiek látnak belőle: páncél (4 szám), mi van a kezében, életerő (félszívekben), pajzs fent / íj felajzva / eszik. */
function svRow(a) {
  const s = a.sv, held = s.hot[s.sel];
  const t = now(), b = s.buff || {};
  // állapot: 1 pajzs fent, 2 íj felajzva, 4 eszik/iszik, 8 van pajzsa, 16 fürge, 32 erős, 64 gyógyul, 128 mérgezett
  const st = (s.block ? 1 : 0) | (s.drawAt ? 2 : 0) | (s.use ? 4 : 0) | (s.eq.off ? 8 : 0) | (b.spd > t ? 16 : 0) | (b.str > t ? 32 : 0) | (b.regen > t ? 64 : 0) | (s.poison && s.poison.until > t ? 128 : 0);
  return [ITEMS.armCode(s.eq), held ? held.k : '', Math.round(s.hp * 2), st, s.eq.off ? IT[s.eq.off.k].tier : 0];
}

function evaluateSurvive(lobby) {
  if (isIslands(lobby)) return evaluateIslands(lobby);
  const alive = svAlive(lobby);
  if (alive.length > 1) return null;
  const w = alive[0];
  return { headline: w ? '⚔️ ' + nameOf(lobby, w.id) + ' nyert!' : '⚔️ Senki sem maradt talpon.', explain: w ? 'Utolsóként maradt talpon.' : 'Az utolsók egyszerre estek ki.',
           winners: w ? [w.id] : [] };
}

/** Lejárt az idő: aki a legtöbb életerővel maradt talpon, az nyer (holtversenyben mind). */
function endSurvive(lobby) {
  const alive = svAlive(lobby), hp = p => lobby.g.avatars[p.id].sv.hp;
  const best = Math.max(0, ...alive.map(hp)), win = alive.filter(p => hp(p) === best);
  endGame(lobby, { headline: '⚔️ Lejárt az idő', explain: win.length === 1 ? nameOf(lobby, win[0].id) + ' maradt a legtöbb életerővel.' : 'Holtverseny — a legtöbb életerővel maradtak nyertek.',
                   winners: win.map(p => p.id) });
}

function tickSurvive(lobby, t) {
  const game = GAME(lobby), sv = game.sv, g = lobby.g;
  tickHolds(lobby, t);
  if (game.result) return;
  tickArrows(lobby);
  if (game.result) return;
  // jelzések: vége a békének, szűkül a kör, aranyláda (a chatbe nem kerülnek)
  const say = (key, text) => { if (sv.said[key]) return; sv.said[key] = true; broadcast(lobby, { t: 'flash', text }); };
  if (t >= sv.graceUntil) say('grace', 'Vége a békének — harcra fel!');
  if (!sv.isl && t >= sv.zone.t0) say('zone', 'Szűkülni kezd a kör! Aki kívül reked, sebződik.');
  if (!sv.isl && !sv.said.feast && t >= sv.start + sv.round * SV_FEAST_AT) {
    const z = sv.zone, spots = coinSpots(lobby).map(([x, y]) => [x * T + 8, y * T + 10])
      .filter(([x, y]) => sv.chests.every(c => Math.hypot(c.x - x, c.y - y) >= T))
      .sort((p, q) => Math.hypot(p[0] - z.cx, p[1] - z.cy) - Math.hypot(q[0] - z.cx, q[1] - z.cy));
    if (spots.length) {
      const [x, y] = spots[0];
      sv.chests.push(newChest(sv, x, y, 'gold'));
      sv.feast = { x, y };
      sendChests(lobby);
      sendSv(lobby);
      fx(lobby, 'svFeast', x, y, 0, { range: 999 * T });
    }
    say('feast', 'Aranyláda jelent meg a kör közepén!');
  }
  const picking = t >= (sv.pickAt || 0);
  if (picking) sv.pickAt = t + 100;
  for (const a of Object.values(g.avatars)) {
    const s = a.sv;
    if (!s || !a.alive) continue;
    if (picking && sv.loot.length) autoPick(lobby, a, t);
    if (s.use && t >= s.use.until) {
      const slot = s.use.slot, h = s.hot[slot], it = IT[s.use.k];
      s.use = null;
      if (h && h.k === it.key) {
        if (--h.n <= 0) s.hot[slot] = null;
        s.hp = Math.min(ITEMS.HP_MAX, s.hp + it.heal);
        if (it.buff) for (const [k, ms] of Object.entries(it.buff)) { s.buff[k] = t + ms; if (k === 'regen') s.regenTick = t + 1000; }
        if (it.key === 'goldApple') s.poison = null;   // az aranyalma a mérget is kiűzi
        fx(lobby, 'svHeal', a.x, a.y, a.area, { id: a.pid, n: it.heal, buff: it.buff ? Object.keys(it.buff)[0] : undefined, range: 8 * T });
      }
      sendMe(lobby, a.pid);
      g.dirty = true;
    }
    // méreg: másodpercenként fogy (a páncél nem véd); az aranyalma gyógyítása: másodpercenként +1
    if (s.poison && t >= s.poison.next) {
      const p = s.poison;
      p.next = t + 1000;
      if (t > p.until) s.poison = null;
      hurt(lobby, a, g.avatars[p.by] || null, p.per, { kind: 'poison' });
      if (!a.alive || game.result) continue;
    }
    if (s.buff && s.buff.regen > t && t >= (s.regenTick || 0)) {
      s.regenTick = t + 1000;
      if (s.hp < ITEMS.HP_MAX) { s.hp = Math.min(ITEMS.HP_MAX, s.hp + 1); sendMe(lobby, a.pid); g.dirty = true; }
    }
    if (s.hp < SV_REGEN_CAP && t >= s.regenAt) {
      s.regenAt = t + SV_REGEN_EVERY;
      s.hp = Math.min(SV_REGEN_CAP, s.hp + 0.5);
      sendMe(lobby, a.pid);
      g.dirty = true;
    }
  }
  if (sv.isl) { tickIslands(lobby, t); if (sv.lootDirty) sendLoot(lobby); return; }
  if (t >= sv.zoneAt) {
    sv.zoneAt = t + 1000;
    const r = zoneR(sv.zone, t);
    for (const p of svAlive(lobby)) {
      const a = g.avatars[p.id], [x, y] = svWhere(lobby, a);
      if (Math.hypot(x - sv.zone.cx, y - sv.zone.cy) > r) hurt(lobby, a, null, SV_ZONE_DMG, { kind: 'zone' });
      if (game.result) return;
    }
  }
  if (sv.lootDirty) sendLoot(lobby);
}

/* ============================================================ Lámpásszigetek (csapatharc) */

// Csapatok (1v1 … 3v3v3) lebegő szigeteken. Mindenkinek a túlélőverseny harca: ládákból fegyver, páncél, étel. Minden csapatnak van egy
// lámpása a szigetén: amíg ég, a kiesett csapattárs 5 mp múlva újraéled; ha valaki eloltja (E nyomva), nincs több újraélés.
// A szigetekről három híd vezet; barikáddal (B) le lehet zárni őket, de az ellenfél idővel lebontja (E nyomva). Aki leesik, kiesik.
// Az nyer, aki utoljára marad: az a csapat, amelynek lámpása ég, vagy van még talpon lévő tagja.
const ISL_LAYOUTS = ['1v1', '2v2', '3v3', '2v2v2', '3v3v3'];
const islSpec = layout => { const p = String(layout).split('v').map(Number); return { teams: p.length, size: p[0] }; };
const isIslands = lobby => lobby.settings.variant === 'islands';
const ISL_TEAMS = [{ name: 'Piros', color: '#e0402e' }, { name: 'Kék', color: '#3a7ad8' }, { name: 'Zöld', color: '#3e9a5a' }];
const ISL_GRACE_MS = 15000;                  // béke a rajt után: építhetsz barikádot, szétnézhetsz
const ISL_RESPAWN_MS = 5000;                 // ennyi idő múlva éled újra, ha ég a lámpás
const ISL_SNUFF_MS = 5000;                   // ennyi ideig kell nyomni az [E]-t, hogy eloltsd az ellenfél lámpását
const ISL_LANTERN_REACH = 26;                // ennyire kell állni a lámpástól
const ISL_BAR_MAX = 8, ISL_BAR_START = 6, ISL_BAR_EVERY = 10000, ISL_BAR_CD = 350, ISL_BAR_REACH = 24;
const ISL_BREAK_MS = 5000, ISL_BREAK_AXE_MS = 2500, ISL_BREAK_OWN_MS = 500;   // barikád lebontása (idegené / csatabárddal / sajátod)
const ISL_FLOORS = ['.', ',', '=', ':', 'i', '#'];   // ezekre lehet barikádot rakni (fű, virág, kövezet, perem, híd)
const ISL_FALL_CREDIT_MS = 8000;             // aki ennyi időn belül meglökött, az kapja a pontot a leesésért
const ISL_INVULN_MS = 2500;                  // újraéledés után ennyi ideig nem sebezhető
const ISL_FEAST_AT = 0.4;                    // ekkor jelenik meg az aranyláda a középső szigeten

const allied = (lobby, a, b) => !!(a && b && a !== b && a.islTeam != null && a.islTeam === b.islTeam);
const islOf = lobby => { const g = GAME(lobby); return g && g.sv && g.sv.isl; };
/** Ellenfél-e (a túlélőverseny harcában a csapattárs nem sebezhető). */
const foe = (lobby, a, b) => !allied(lobby, a, b);

function islKit(s, bars) {
  s.hot[0] = { k: 'swordW', n: 1 };
  s.hot[1] = { k: 'bread', n: 2 };
  s.hot[2] = { k: 'barricade', n: bars == null ? ISL_BAR_START : bars };
  s.sel = 0;
}
const islBarCount = s => s.hot.reduce((n, h) => n + (h && h.k === 'barricade' ? h.n : 0), 0);
/** +1 barikád a gyorstáskába (a meglévő kupacra, vagy üres helyre). Igaz, ha sikerült. */
function islGiveBar(s) {
  const st = s.hot.find(h => h && h.k === 'barricade' && h.n < IT.barricade.stack);
  if (st) { st.n++; return true; }
  const i = s.hot.indexOf(null);
  if (i < 0) return false;
  s.hot[i] = { k: 'barricade', n: 1 };
  return true;
}
const islPx = ([tx, ty]) => [tx * T + 8, ty * T + 10];

function startIslands(lobby, ws) {
  const spec = islSpec(lobby.settings.islands || '2v2'), n = lobby.players.length;
  if (n < spec.teams) { send(ws, { t: 'toast', text: 'Ehhez a felálláshoz legalább ' + spec.teams + ' játékos kell.' }); return; }
  if (n > spec.teams * spec.size) { send(ws, { t: 'toast', text: 'Ebbe a felállásba legfeljebb ' + spec.teams * spec.size + ' játékos fér.' }); return; }
  const mapKey = spec.teams === 3 ? 'szigetek3' : 'szigetek2';
  lobby.settings.map = mapKey;
  // saját, változtatható pálya ebben a szobában (a barikádok miatt; nem kerül a mentésbe)
  Object.defineProperty(lobby.g, 'world', { value: FALU.get(mapKey, lobby.settings.houses, true, true), writable: true, configurable: true, enumerable: false });
  const W = WD(lobby), ISL = W.ISLANDS, t = now(), round = (W.MAP.svRound || 900) * 1000, go = t + SV_COUNT_MS;
  const order = shuffle(lobby.players.map(p => p.id));
  const teams = Array.from({ length: spec.teams }, (_, i) => {
    const [lx, ly] = islPx(ISL.islands[i].lantern);
    return { i, name: ISL_TEAMS[i].name, color: ISL_TEAMS[i].color, members: [], lantern: { x: lx, y: ly - 2, lit: true, by: null }, alertAt: 0, out: false };
  });
  order.forEach((pid, k) => teams[k % spec.teams].members.push(pid));
  const game = lobby.g.game = Object.assign(arenaGame(), {
    sv: { total: n, start: go, goAt: go, round, graceUntil: go + ISL_GRACE_MS, chests: [], loot: [], arrows: [], seq: 0, zone: null, feast: null, said: {}, zoneAt: 0,
          isl: { layout: lobby.settings.islands || '2v2', teams, bars: {}, barAt: 0 } }
  });
  lobby.players.forEach((p, i) => {
    game.roles[p.id] = 'islander'; game.shown[p.id] = 'islander';
    const a = avatarOf(lobby, p);
    a.baseHome = W.RESIDENCES[i % Math.max(1, W.RESIDENCES.length)];
    a.will = '';
    resetAvatar(a);
    delete a.need;
    a.gear = null; a.bowDrawn = false; a.slowUntil = 0; a.lamp = true;
    a.sv = svFresh(); a.hist = [];
    islKit(a.sv); a.sv.barAt = go + ISL_BAR_EVERY;
    a.islTeam = teams.findIndex(tm => tm.members.includes(p.id));
    a.respawnAt = 0;
  });
  // rajt: mindenki a saját szigetén, a középső sziget felé nézve
  teams.forEach(tm => {
    const q = ISL.islands[tm.i], ang = Math.atan2(ISL.center.cy - q.cy, ISL.center.cx - q.cx);
    tm.members.forEach((pid, j) => {
      const a = lobby.g.avatars[pid], [x, y] = islPx(q.spawn[j % q.spawn.length]);
      [a.x, a.y] = [x, y]; a.area = 0; a.budget = 0; a.aim = ang; faceTo(a, a.x + Math.cos(ang), a.y + Math.sin(ang));
      sendTo(lobby, pid, { t: 'fix', x: a.x, y: a.y });
    });
  });
  placeIslandChests(lobby);
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  setClock(lobby, 'survive', SV_COUNT_MS + round, 'end');
  sendSv(lobby); sendChests(lobby); sendLoot(lobby);
  for (const p of lobby.players) sendMe(lobby, p.id);
  broadcast(lobby, { t: 'lamp', on: true });
}

/** Ládák: a csapatszigeteken kettő-kettő (a szélek felé), a középsőn négy gazdag. */
function placeIslandChests(lobby) {
  const sv = GAME(lobby).sv, W = WD(lobby), ISL = W.ISLANDS;
  const spots = (cx, cy, r0, r1) => {
    const out = [];
    for (let y = Math.floor(cy - r1); y <= Math.ceil(cy + r1); y++) for (let x = Math.floor(cx - r1); x <= Math.ceil(cx + r1); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d >= r0 && d <= r1 && W.tileAt(x, y) === '.') out.push([x, y]);
    }
    return shuffle(out);
  };
  const put = (list, n, kind, avoid) => {
    let k = 0;
    for (const [x, y] of list) {
      if (k >= n) break;
      const [px, py] = [x * T + 8, y * T + 10];
      if (sv.chests.some(c => Math.hypot(c.x - px, c.y - py) < 4 * T) || avoid.some(([ax, ay]) => Math.hypot(ax - px, ay - py) < 3 * T)) continue;
      sv.chests.push(newChest(sv, px, py, kind)); k++;
    }
  };
  for (const q of ISL.islands) put(spots(q.cx, q.cy, 4.2, 6.2), 2, 'plain', [islPx(q.lantern)].concat(q.spawn.map(islPx)));
  put(spots(ISL.center.cx, ISL.center.cy, 2, 4.5), 4, 'rich', []);
}

const islTeamAlive = (lobby, tm) => tm.members.filter(pid => { const a = lobby.g.avatars[pid]; return a && a.alive; }).length;
/** Kiesett-e a csapat: nincs lámpása és nincs talpon lévő tagja. */
const islTeamOut = (lobby, tm) => !tm.lantern.lit && islTeamAlive(lobby, tm) === 0;

/** A többieknek (a „sv” üzenetben): csapatok, lámpások, barikádok. */
function islPublic(lobby) {
  const isl = islOf(lobby);
  if (!isl) return undefined;
  return {
    teams: isl.teams.map(tm => ({ i: tm.i, n: tm.name, c: tm.color, m: tm.members, alive: islTeamAlive(lobby, tm), total: tm.members.length, lit: tm.lantern.lit ? 1 : 0, x: Math.round(tm.lantern.x), y: Math.round(tm.lantern.y), alert: tm.alertAt > now() ? 1 : 0 })),
    bars: Object.entries(isl.bars).map(([k, b]) => { const [x, y] = k.split(',').map(Number); return [x, y, b.team]; }),
    max: ISL_BAR_MAX
  };
}

/** Amit a barikádok és a lámpások adnak az [E] gombnak (a láda előbb számít, a földön heverő tárgy később). */
function islActions(lobby, a) {
  const isl = islOf(lobby), sv = GAME(lobby).sv, t = now(), mine = a.islTeam;
  // az ellenfél lámpása
  for (const tm of isl.teams) {
    if (tm.i === mine || !tm.lantern.lit || Math.hypot(tm.lantern.x - a.x, tm.lantern.y - a.y) > ISL_LANTERN_REACH) continue;
    if (t < sv.graceUntil) return { E: { label: 'Még béke van — ' + Math.ceil((sv.graceUntil - t) / 1000) + ' mp múlva lehet lámpát oltani.' }, R: null };
    return { E: { id: 'islSnuff', label: 'Lámpás eloltása (' + tm.name + ')', ms: ISL_SNUFF_MS, target: tm.i }, R: null };
  }
  // a legközelebbi barikád
  let best = null, bd = ISL_BAR_REACH;
  for (const [k, b] of Object.entries(isl.bars)) {
    const [x, y] = k.split(',').map(Number), d = Math.hypot(x * T + 8 - a.x, y * T + 8 - a.y);
    if (d <= bd) { bd = d; best = [k, b]; }
  }
  if (best) {
    const own = best[1].team === mine, held = a.sv.hot[a.sv.sel], axe = held && held.k === 'axe';
    return { E: { id: 'islBreak', label: own ? 'Barikád lebontása (a tiéd)' : 'Barikád lebontása', ms: own ? ISL_BREAK_OWN_MS : axe ? ISL_BREAK_AXE_MS : ISL_BREAK_MS, target: best[0] }, R: null };
  }
  return null;
}

function islPerform(lobby, a, act) {
  const game = GAME(lobby), sv = game.sv, isl = sv.isl, W = WD(lobby), t = now();
  if (!isl || game.result || !a.alive) return;
  if (act.id === 'islSnuff') {
    const tm = isl.teams[act.target];
    if (!tm || !tm.lantern.lit || tm.i === a.islTeam || t < sv.graceUntil || Math.hypot(tm.lantern.x - a.x, tm.lantern.y - a.y) > ISL_LANTERN_REACH + 6) return;
    tm.lantern.lit = false; tm.lantern.by = a.pid;
    fx(lobby, 'islOut', tm.lantern.x, tm.lantern.y, 0, { team: tm.i, range: 999 * T });
    broadcast(lobby, { t: 'flash', text: tm.name + ' csapat lámpása kialudt! Nincs több újraélés.' });
    countKill(game, a.pid);
    // aki épp az újraélésre várt, az végleg kiesett
    for (const pid of tm.members) {
      const b = lobby.g.avatars[pid];
      if (b && !b.alive && b.respawnAt) { b.respawnAt = 0; game.publicDead.add(pid); sendTo(lobby, pid, { t: 'ko', text: 'A lámpásotok kialudt — nincs több újraélés.' }); }
    }
    sendSv(lobby); sendRoster(lobby);
    lobby.g.dirty = true;
    checkWin(lobby, 'survive');
  } else if (act.id === 'islBreak') {
    const b = isl.bars[act.target];
    if (!b) return;
    const [x, y] = act.target.split(',').map(Number);
    if (Math.hypot(x * T + 8 - a.x, y * T + 8 - a.y) > ISL_BAR_REACH + 8) return;
    W.setTile(x, y, b.floor);
    delete isl.bars[act.target];
    fx(lobby, 'islBreak', x * T + 8, y * T + 8, 0, { range: 12 * T });
    broadcast(lobby, { t: 'islBar', del: [[x, y, b.floor]] });
    lobby.g.dirty = true;
  }
}

/** B: barikád a nézés irányában álló csempére (a hidakon és a szigeteken; nem épülhet emberre). */
function islPlaceBar(lobby, a, t) {
  const sv = GAME(lobby).sv, isl = sv.isl, s = a.sv, W = WD(lobby);
  if (t < (s.barReady || 0)) return;
  const held = s.hot[s.sel];
  if (!held || held.k !== 'barricade') { flash(lobby, a.pid, 'Válaszd ki a barikádot a gyorstáskában (B).'); return; }
  const ang = facing(a), tx = Math.floor((a.x + Math.cos(ang) * 13) / T), ty = Math.floor((a.y - 4 + Math.sin(ang) * 13) / T), c = W.tileAt(tx, ty), key = tx + ',' + ty;
  if (!ISL_FLOORS.includes(c) || isl.bars[key]) return;
  for (const b of Object.values(lobby.g.avatars)) {
    if (!b.alive || b.area !== 0) continue;
    if (Math.abs(b.x - (tx * T + 8)) < 11 && Math.abs(b.y - (ty * T + 8)) < 13) { flash(lobby, a.pid, 'Valaki áll ott.'); return; }
  }
  if (isl.teams.some(tm => Math.hypot(tm.lantern.x - (tx * T + 8), tm.lantern.y - (ty * T + 8)) < 14)) return;   // a lámpás körül nem
  if (--held.n <= 0) s.hot[s.sel] = null;
  s.barReady = t + ISL_BAR_CD;
  isl.bars[key] = { team: a.islTeam, floor: c, by: a.pid, t };
  W.setTile(tx, ty, 'C');
  fx(lobby, 'islPlace', tx * T + 8, ty * T + 8, 0, { range: 12 * T });
  broadcast(lobby, { t: 'islBar', add: [[tx, ty, a.islTeam]] });
  sendMe(lobby, a.pid);
  lobby.g.dirty = true;
}

/** Kiesés (életerő elfogyott vagy leesett): ha ég a lámpás, újraéled; különben végleg kiesett. */
function islKO(lobby, b, killer, kind) {
  const game = GAME(lobby), isl = game.sv.isl, s = b.sv, tm = isl.teams[b.islTeam], t = now();
  b.alive = false; b.hold = null; b.moving = false; b.stunUntil = 0;
  s.block = false; s.drawAt = 0; s.use = null; s.buff = {}; s.poison = null;
  if (kind !== 'void') for (const it of s.hot.concat(ITEMS.SLOTS.map(sl => s.eq[sl]), [s.eq.off])) if (it) dropItem(lobby, b.x, b.y, b.area, it, 18);
  s.hot = Array(ITEMS.HOT_N).fill(null);
  s.eq = { head: null, body: null, legs: null, feet: null, off: null };
  fx(lobby, kind === 'void' ? 'islFall' : 'svKO', b.x, b.y, b.area, { id: b.pid, dfx: lookOf(b, 'dfx') || undefined, range: 14 * T });
  if (killer && killer.pid !== b.pid) { countKill(game, killer.pid); flash(lobby, killer.pid, (kind === 'void' ? 'Lelöktél a szigetről: ' : 'Legyőzted: ') + nameOf(lobby, b.pid)); }
  const byName = killer && killer.pid !== b.pid ? nameOf(lobby, killer.pid) : null;
  if (tm && tm.lantern.lit) {
    b.respawnAt = t + ISL_RESPAWN_MS;
    sendTo(lobby, b.pid, { t: 'ko', by: byName, respawn: ISL_RESPAWN_MS, text: kind === 'void' ? 'Leestél a szigetről.' : (byName ? byName + ' legyőzött.' : 'Elfogyott az életerőd.') });
  } else {
    b.respawnAt = 0;
    game.publicDead.add(b.pid);
    sendTo(lobby, b.pid, { t: 'ko', by: byName, text: 'Kiestél — a lámpásotok már nem ég.' });
  }
  if (tm) teleport(lobby, b, tm.lantern.x, tm.lantern.y + 12);   // szellemként a lámpásuk mellett vár
  sendMe(lobby, b.pid);
  sendSv(lobby);
  sendRoster(lobby);
  lobby.g.dirty = true;
  checkWin(lobby, 'survive');
}

function islRespawn(lobby, a, t) {
  const game = GAME(lobby), isl = game.sv.isl, tm = isl.teams[a.islTeam], W = WD(lobby), q = W.ISLANDS.islands[tm.i];
  const ok = q.spawn.map(islPx).filter(([x, y]) => !Object.values(lobby.g.avatars).some(b => b.alive && Math.hypot(b.x - x, b.y - y) < 10));
  const [x, y] = ok.length ? pick(ok) : islPx(q.spawn[0]);
  a.alive = true; a.respawnAt = 0; a.stunUntil = 0; a.hold = null;
  a.sv = svFresh(); a.hist = [];
  islKit(a.sv, 3); a.sv.barAt = t + ISL_BAR_EVERY; a.sv.invulnUntil = t + ISL_INVULN_MS;
  const ang = Math.atan2(W.ISLANDS.center.cy - q.cy, W.ISLANDS.center.cx - q.cx);
  a.aim = ang; faceTo(a, x + Math.cos(ang), y + Math.sin(ang));
  teleport(lobby, a, x, y);
  fx(lobby, 'islSpawn', x, y, 0, { id: a.pid, range: 14 * T });
  sendTo(lobby, a.pid, { t: 'respawn' });
  sendMe(lobby, a.pid);
  sendSv(lobby);
  sendRoster(lobby);
  lobby.g.dirty = true;
}

function tickIslands(lobby, t) {
  const game = GAME(lobby), sv = game.sv, isl = sv.isl, W = WD(lobby), g = lobby.g;
  if (t < sv.goAt) return;
  // újraélés, barikád-utánpótlás, leesés
  for (const p of lobby.players) {
    const a = g.avatars[p.id];
    if (!a || a.islTeam == null) continue;
    const tm = isl.teams[a.islTeam];
    if (!a.alive) {
      if (a.respawnAt && tm.lantern.lit && t >= a.respawnAt) islRespawn(lobby, a, t);
      continue;
    }
    const s = a.sv;
    if (t >= s.barAt) { s.barAt = t + ISL_BAR_EVERY; if (islBarCount(s) < ISL_BAR_MAX && islGiveBar(s)) sendMe(lobby, a.pid); }
    if (a.area === 0 && W.tileAt(Math.floor(a.x / T), Math.floor(a.y / T)) === 'z') {
      const killer = s.lastBy && t - s.lastByAt < ISL_FALL_CREDIT_MS ? g.avatars[s.lastBy] : null;
      s.hp = 0;
      islKO(lobby, a, killer || null, 'void');
      if (game.result) return;
    }
  }
  // riasztás a védőknek, ha oltják a lámpásukat
  for (const p of lobby.players) {
    const a = g.avatars[p.id];
    if (!a || !a.alive || !a.hold || a.hold.act.id !== 'islSnuff') continue;
    const tm = isl.teams[a.hold.act.target];
    if (tm && t >= tm.alertAt) {
      tm.alertAt = t + 3000;
      for (const pid of tm.members) if (g.avatars[pid] && g.avatars[pid].alive) flash(lobby, pid, '🏮 A lámpásotat oltják!');
      sv.islDirty = true;
    }
  }
  // aranyláda a középső szigeten
  if (!sv.said.feast && t >= sv.start + sv.round * ISL_FEAST_AT) {
    sv.said.feast = true;
    const c = W.ISLANDS.center, [x, y] = islPx([c.cx, c.cy + 3]);
    sv.chests.push(newChest(sv, x, y, 'gold'));
    sv.feast = { x, y };
    sendChests(lobby); sendSv(lobby);
    fx(lobby, 'svFeast', x, y, 0, { range: 999 * T });
    broadcast(lobby, { t: 'flash', text: 'Aranyláda jelent meg a középső szigeten!' });
  }
  if (sv.islDirty) { sv.islDirty = false; sendSv(lobby); }
}

function evaluateIslands(lobby) {
  const isl = islOf(lobby), left = isl.teams.filter(tm => !islTeamOut(lobby, tm));
  if (left.length > 1) return null;
  const w = left[0];
  if (!w) return { headline: '🏮 Mindenki kiesett.', explain: 'Az utolsók egyszerre estek ki.', winners: [] };
  return { headline: '🏮 ' + w.name + ' csapat nyert!', explain: w.lantern.lit ? 'A lámpásuk égve maradt, és az ellenfelek kiestek.' : 'Utolsóként maradtak talpon.', winners: w.members.slice() };
}
/** Lejárt az idő: az nyer, akinek ég a lámpása, aztán akinek több tagja van talpon, aztán a több kiesés. */
function endIslands(lobby) {
  const isl = islOf(lobby), score = tm => (tm.lantern.lit ? 1000 : 0) + islTeamAlive(lobby, tm) * 10 + tm.members.reduce((s, pid) => s + ((GAME(lobby).kills || {})[pid] || 0), 0) * 0.1;
  const live = isl.teams.filter(tm => !islTeamOut(lobby, tm)), best = Math.max(...live.map(score)), win = live.filter(tm => score(tm) === best);
  endGame(lobby, { headline: '🏮 Lejárt az idő', explain: win.length === 1 ? win[0].name + ' csapat áll a legjobban (lámpás, talpon lévők, kiesések).' : 'Döntetlen — az állás egyenlő.', winners: win.flatMap(tm => tm.members) });
}

/* ============================================================ közös: rajt körben, kiesés */

/** n hely egyenletesen egy R sugarú körön (cx, cy) körül, szabad és elérhető csempéken (ha nem fér ki: a pálya kezdőhelyei). */
function ringPlaces(lobby, n, cx, cy, R) {
  const W = WD(lobby);
  const spots = coinSpots(lobby).map(([x, y]) => [x * T + 8, y * T + 10])
    .filter(([x, y]) => !W.blocked(x, y) && Math.abs(Math.hypot(x - cx, y - cy) - R) <= T);
  const out = [], a0 = Math.random() * Math.PI * 2, spare = shuffle(W.STARTS.slice());
  for (let i = 0; i < n; i++) {
    const want = a0 + i / n * Math.PI * 2;
    let best = null, bs = Infinity;
    for (const p of spots) {
      if (out.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 14)) continue;
      const sc = angDiff(Math.atan2(p[1] - cy, p[0] - cx), want) * R + Math.abs(Math.hypot(p[0] - cx, p[1] - cy) - R);
      if (sc < bs) { bs = sc; best = p; }
    }
    out.push(best || spare[i % Math.max(1, spare.length)] || [cx, cy]);
  }
  return out;
}

/** Arénajáték indítása: szerep, alaphelyzet, rajt körben a közép felé fordulva. */
function arenaStart(lobby, role, extra, R, phase, ms, setup) {
  const game = lobby.g.game = Object.assign(arenaGame(), extra);
  lobby.players.forEach((p, i) => {
    game.roles[p.id] = role; game.shown[p.id] = role;
    const a = avatarOf(lobby, p);
    a.baseHome = WD(lobby).RESIDENCES[i % Math.max(1, WD(lobby).RESIDENCES.length)];
    a.will = '';
    resetAvatar(a);
    delete a.need;
    a.gear = null; a.bowDrawn = false; a.slowUntil = 0; a.lamp = true;
    setup(a);
  });
  const W = WD(lobby), cx = W.WELL[0] * T + 8, cy = W.WELL[1] * T + 8;
  const ring = ringPlaces(lobby, lobby.players.length, cx, cy, R);
  shuffle(lobby.players.slice()).forEach((p, i) => {
    const a = lobby.g.avatars[p.id];
    [a.x, a.y] = ring[i]; a.area = 0; a.budget = 0;
    a.aim = Math.atan2(cy - a.y, cx - a.x); faceTo(a, cx, cy);
    sendTo(lobby, p.id, { t: 'fix', x: a.x, y: a.y });
  });
  lobby.phase = 'play';
  sendLobby(lobby);
  sendRoster(lobby);
  for (const p of lobby.players) sendRole(lobby, p.id);
  broadcast(lobby, { t: 'started' });
  sendDoors(lobby); sendLamps(lobby); sendPrints(lobby); sendCorpses(lobby); sendVotes(lobby);
  setClock(lobby, phase, SV_COUNT_MS + ms, 'end');
  return { game, cx, cy };
}

/** Kiesett (kilökték, a vízbe esett): szellem lesz; aki utoljára meglökte / alóla törte a deszkát, pontot kap. Chatbe semmi. */
function arenaOut(lobby, a, by, text, fxKind) {
  const game = GAME(lobby);
  a.alive = false; a.hold = null; a.moving = false; a.stunUntil = 0;
  game.publicDead.add(a.pid);
  const killer = by && lobby.g.avatars[by] && by !== a.pid ? by : null;
  fx(lobby, fxKind, a.x, a.y, a.area, { id: a.pid, range: 16 * T });
  if (killer) { countKill(game, killer); flash(lobby, killer, (fxKind === 'spFall' ? 'A vízbe ejtetted: ' : 'Kilökted: ') + nameOf(lobby, a.pid)); }
  sendTo(lobby, a.pid, { t: 'ko', by: killer ? nameOf(lobby, killer) : null, text: text(killer ? nameOf(lobby, killer) : null) });
  sendRoster(lobby);
  lobby.g.dirty = true;
}
const roleAlive = (lobby, role) => lobby.players.filter(p => roleOf(lobby, p.id) === role && lobby.g.avatars[p.id] && lobby.g.avatars[p.id].alive);
function lastStanding(lobby, role, emo) {
  const alive = roleAlive(lobby, role);
  if (alive.length > 1) return null;
  const w = alive[0];
  return { headline: emo + ' ' + (w ? nameOf(lobby, w.id) + ' nyert!' : 'Senki sem maradt.'), explain: w ? 'Utolsóként maradt talpon.' : 'Az utolsók egyszerre estek ki.', winners: w ? [w.id] : [] };
}

/* ============================================================ Sumo (minijáték) */

// Kör alakú küzdőtér: aki kikerül a körből, kiesik. Kattintás: lökés (nyomva tartva erősebb, legfeljebb háromszoros),
// jobb gomb / Q: nekirontás. Minden kapott lökéstől „fáradtabb” leszel (százalék a fejed fölött): annál messzebbre repülsz.
// Fél perc múlva szűkülni kezd a kör. Az nyer, aki utolsóként marad bent.
const isSumo = lobby => lobby.settings.variant === 'sumo';
const SU_ROUND_MS = 180000;
const SU_R0 = 8 * T, SU_R1 = 3.5 * T, SU_SHRINK_AT = 35000, SU_SHRINK_END = 100000;
const SU_REACH = 21, SU_ARC = 0.95, SU_CD = 420, SU_KB = 10, SU_CHARGE_MS = 800;
const SU_DASH = 48, SU_DASH_CD = 2600, SU_CREDIT_MS = 5000;

function startSumo(lobby, ws) {
  const n = lobby.players.length;
  if (n < 2) { send(ws, { t: 'toast', text: 'A sumóhoz legalább 2 játékos kell.' }); return; }
  const go = now() + SV_COUNT_MS;
  const { game, cx, cy } = arenaStart(lobby, 'wrestler', { goAt: go, sumo: { total: n, goAt: go, start: go, last: {} } }, 4.5 * T, 'sumo', SU_ROUND_MS,
    a => { a.su = { tired: 0, atkReady: 0, chargeAt: 0, dashReady: 0 }; });
  Object.assign(game.sumo, { cx, cy });
  sendSumo(lobby);
}

const suRing = (su, t) => (t <= su.start + SU_SHRINK_AT ? SU_R0 : t >= su.start + SU_SHRINK_END ? SU_R1
  : SU_R0 + (SU_R1 - SU_R0) * (t - su.start - SU_SHRINK_AT) / (SU_SHRINK_END - SU_SHRINK_AT));

function sendSumo(lobby, ws) {
  const su = GAME(lobby).sumo;
  const msg = { t: 'sumo', alive: roleAlive(lobby, 'wrestler').length, total: su.total, go: su.goAt, cx: su.cx, cy: su.cy,
    r0: SU_R0, r1: SU_R1, s0: su.start + SU_SHRINK_AT, s1: su.start + SU_SHRINK_END, cd: SU_CD, dashCd: SU_DASH_CD, charge: SU_CHARGE_MS, now: now() };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}

function suMessage(lobby, a, msg) {
  const game = GAME(lobby), su = game && game.sumo, s = a.su, t = now();
  if (lobby.phase !== 'play' || !su || game.result || !s || !a.alive || t < su.goAt) return;
  if (msg.a != null && Number.isFinite(Number(msg.a))) { a.aim = Number(msg.a); faceTo(a, a.x + Math.cos(a.aim), a.y + Math.sin(a.aim)); }
  if (msg.t === 'atk') {
    if (msg.on) { if (!s.chargeAt && t >= s.atkReady - 40) { s.chargeAt = t; lobby.g.dirty = true; } return; }
    if (!s.chargeAt) return;
    const c = Math.min(1, (t - s.chargeAt) / SU_CHARGE_MS);
    s.chargeAt = 0;
    return shove(lobby, a, c, t);
  }
  if (msg.t === 'dash') return suDash(lobby, a, t);
}

/** Lökés: az előtted (az ívben) állókat hátralöki; minél fáradtabbak, annál messzebbre. */
function shove(lobby, a, c, t) {
  const su = GAME(lobby).sumo, ang = facing(a);
  a.su.atkReady = t + SU_CD;
  fx(lobby, 'suShove', a.x, a.y, a.area, { by: a.pid, ang: r3(ang), c: r2(c), range: 12 * T });
  const hit = Object.values(lobby.g.avatars).filter(b => b !== a && b.alive && b.su && b.area === a.area && [[b.x, b.y], posAgo(b, t - SV_LAG_MS)].some(([bx, by]) => {
    const d = Math.hypot(bx - a.x, by - a.y);
    return d <= SU_REACH + 5 && (d < 6 || angDiff(Math.atan2(by - a.y, bx - a.x), ang) <= SU_ARC + Math.atan2(5, d));
  })).slice(0, 3);
  for (const b of hit) push(lobby, b, a, Math.atan2(b.y - a.y, b.x - a.x), SU_KB * (1 + 1.4 * c), 7 + 9 * c, t);
  lobby.g.dirty = true;
}

/** Egy találat: nő a fáradtság, és ahhoz mérten repül. */
function push(lobby, b, a, ang, kb, tired, t) {
  const su = GAME(lobby).sumo;
  b.su.tired = Math.min(300, b.su.tired + Math.round(tired));
  su.last[b.pid] = { by: a.pid, t };
  b.su.chargeAt = 0;
  fx(lobby, 'suHit', b.x, b.y, b.area, { id: b.pid, by: a.pid, tired: b.su.tired, ang: r3(ang), range: 12 * T });
  knock(lobby, b, ang, kb * (1 + b.su.tired / 100), t);
}

/** Nekirontás: rövid, gyors előrevetődés; akibe beleütközöl, azt nagyot löki. */
function suDash(lobby, a, t) {
  const s = a.su, W = WD(lobby);
  if (t < s.dashReady || s.chargeAt) return;
  s.dashReady = t + SU_DASH_CD;
  const ang = facing(a), ux = Math.cos(ang), uy = Math.sin(ang);
  let d = 0, victim = null;
  while (d < SU_DASH) {
    const x = a.x + ux * (d + 2), y = a.y + uy * (d + 2);
    if (W.blocked(x, y)) break;
    d += 2;
    victim = Object.values(lobby.g.avatars).find(b => b !== a && b.alive && b.su && b.area === a.area && Math.hypot(b.x - x, b.y - y) <= 10);
    if (victim) break;
  }
  fx(lobby, 'suDash', a.x, a.y, a.area, { by: a.pid, ang: r3(ang), range: 12 * T });
  if (d > 0) knock(lobby, a, ang, d, t);
  if (victim) push(lobby, victim, a, ang, 16, 12, t);
  sendTo(lobby, a.pid, { t: 'sumoMe', dashReady: s.dashReady, now: now() });
}

function tickSumo(lobby, t) {
  const game = GAME(lobby), su = game.sumo;
  if (t < su.goAt) return;
  const r = suRing(su, t);
  for (const p of roleAlive(lobby, 'wrestler')) {
    const a = lobby.g.avatars[p.id];
    if (Math.hypot(a.x - su.cx, a.y - su.cy) <= r) continue;
    const last = su.last[a.pid], by = last && t - last.t < SU_CREDIT_MS ? last.by : null;
    arenaOut(lobby, a, by, k => (k ? k + ' kilökött a körből.' : 'Kiléptél a körből.'), 'suOut');
    sendSumo(lobby);
    if (checkWin(lobby, 'sumo')) return;
  }
}
const evaluateSumo = lobby => lastStanding(lobby, 'wrestler', '👊');
function endSumo(lobby) {
  endGame(lobby, { headline: '👊 Lejárt az idő', explain: 'Aki bent maradt a körben, mind nyert.', winners: roleAlive(lobby, 'wrestler').map(p => p.id) });
}

/* ============================================================ Spleef (minijáték) */

// Deszkatutaj a tó közepén. Kattintás: a közeledben lévő deszkát kitöröd (megreped, aztán letörik); jobb gomb / Q: követ dobsz
// egy távolabbi deszkára. Akinek a lába alól eltűnik a deszka, a vízbe esik, és kiesik. Később magától is korhad a tutaj.
// A pálya ebben a szobában változik: saját példánya van (lobby.g.world), a szoba végén visszaáll.
const isSpleef = lobby => lobby.settings.variant === 'spleef';
const SP_ROUND_MS = 240000;
const SP_REACH = 2.8 * T, SP_CD = 280, SP_CRACK_MS = 700, SP_STONE_CD = 2400, SP_STONE_R = 8 * T, SP_STONE_SPEED = 0.26;
const SP_ROT_AT = 50000, SP_CREDIT_MS = 6000;

function startSpleef(lobby, ws) {
  const n = lobby.players.length;
  if (n < 2) { send(ws, { t: 'toast', text: 'A spleefhez legalább 2 játékos kell.' }); return; }
  // saját, változtatható pálya ebben a szobában (nem kerül a mentésbe: újraindításkor a letört deszkákból újraépül)
  Object.defineProperty(lobby.g, 'world', { value: FALU.get(lobby.settings.map, lobby.settings.houses, true, true), writable: true, configurable: true, enumerable: false });
  const go = now() + SV_COUNT_MS;
  arenaStart(lobby, 'spleefer', { goAt: go, sp: { total: n, goAt: go, start: go, cracks: [], broken: [], stones: [], who: {}, rotAt: 0 } }, 5 * T, 'spleef', SP_ROUND_MS,
    a => { a.spl = { atkReady: 0, stoneReady: 0 }; });
  sendSpl(lobby);
}

function sendSpl(lobby, ws) {
  const sp = GAME(lobby).sp;
  sp.dirty = false;
  const msg = { t: 'spl', alive: roleAlive(lobby, 'spleefer').length, total: sp.total, go: sp.goAt, rot: sp.start + SP_ROT_AT,
    cracks: sp.cracks.map(c => [c.x, c.y, c.until]), broken: sp.broken, reach: SP_REACH, stoneR: SP_STONE_R, cd: SP_CD, stoneCd: SP_STONE_CD, now: now() };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}

/** A célzott deszka: a megadott csempe, vagy (telefonon) a nézés irányában. */
function spTarget(a, msg, dist) {
  if (Number.isInteger(msg.tx) && Number.isInteger(msg.ty)) return [msg.tx, msg.ty];
  const ang = facing(a);
  return [Math.floor((a.x + Math.cos(ang) * dist) / T), Math.floor((a.y + Math.sin(ang) * dist) / T)];
}

function spMessage(lobby, a, msg) {
  const game = GAME(lobby), sp = game && game.sp, s = a.spl, t = now(), W = WD(lobby);
  if (lobby.phase !== 'play' || !sp || game.result || !s || !a.alive || t < sp.goAt) return;
  if (msg.a != null && Number.isFinite(Number(msg.a))) { a.aim = Number(msg.a); faceTo(a, a.x + Math.cos(a.aim), a.y + Math.sin(a.aim)); }
  if (msg.t === 'atk' && msg.on) {
    const [tx, ty] = spTarget(a, msg, 1.5 * T);
    if (t < s.atkReady - 40 || W.tileAt(tx, ty) !== '#' || Math.hypot(tx * T + 8 - a.x, ty * T + 8 - a.y) > SP_REACH + 6) return;
    if (sp.cracks.some(c => c.x === tx && c.y === ty)) return;
    s.atkReady = t + SP_CD;
    faceTo(a, tx * T + 8, ty * T + 8);
    crack(lobby, tx, ty, a.pid, t, SP_CRACK_MS);
    fx(lobby, 'spHack', tx * T + 8, ty * T + 8, a.area, { by: a.pid, range: 10 * T });
  } else if (msg.t === 'dash') {
    const [tx, ty] = spTarget(a, msg, 5 * T);
    const px = tx * T + 8, py = ty * T + 8, d = Math.hypot(px - a.x, py - a.y);
    if (t < s.stoneReady || W.tileAt(tx, ty) !== '#' || d > SP_STONE_R + 6) return;
    s.stoneReady = t + SP_STONE_CD;
    const ms = Math.max(200, Math.round(d / SP_STONE_SPEED));
    sp.stones.push({ x: tx, y: ty, at: t + ms, by: a.pid });
    fx(lobby, 'spStone', a.x, a.y, a.area, { by: a.pid, tx: px, ty: py, ms, range: 16 * T });
    sendTo(lobby, a.pid, { t: 'splMe', stoneReady: s.stoneReady, now: now() });
  }
}

function crack(lobby, x, y, by, t, ms) {
  const sp = GAME(lobby).sp;
  if (sp.cracks.some(c => c.x === x && c.y === y)) return;
  sp.cracks.push({ x, y, until: t + ms, by });
  sp.dirty = true;
}

function tickSpleef(lobby, t) {
  const game = GAME(lobby), sp = game.sp, W = WD(lobby);
  if (t < sp.goAt) return;
  // a dobott kő becsapódik: a deszka megreped
  for (let i = sp.stones.length - 1; i >= 0; i--) {
    const st = sp.stones[i];
    if (t < st.at) continue;
    sp.stones.splice(i, 1);
    if (W.tileAt(st.x, st.y) === '#') crack(lobby, st.x, st.y, st.by, t, SP_CRACK_MS * 0.7);
  }
  // korhadás: a vége felé egyre gyakrabban reped meg magától egy-egy deszka
  if (t >= sp.start + SP_ROT_AT && t >= sp.rotAt) {
    sp.rotAt = t + Math.max(220, 1300 - (t - sp.start - SP_ROT_AT) / 50);
    const intact = [];
    for (let y = 0; y < W.H; y++) for (let x = 0; x < W.MAIN_W; x++) if (W.tileAt(x, y) === '#' && !sp.cracks.some(c => c.x === x && c.y === y)) intact.push([x, y]);
    if (intact.length) { const [x, y] = pick(intact); crack(lobby, x, y, null, t, 900); }
  }
  // a megrepedt deszka letörik
  for (let i = sp.cracks.length - 1; i >= 0; i--) {
    const c = sp.cracks[i];
    if (t < c.until) continue;
    sp.cracks.splice(i, 1);
    if (W.tileAt(c.x, c.y) !== '#') continue;
    W.setTile(c.x, c.y, '~');
    sp.broken.push([c.x, c.y]);
    sp.who[c.x + ',' + c.y] = { by: c.by, t };
    fx(lobby, 'spBreak', c.x * T + 8, c.y * T + 8, 0, { range: 12 * T });
    sp.dirty = true;
  }
  // akinek a lába alatt víz van, beleesik
  for (const p of roleAlive(lobby, 'spleefer')) {
    const a = lobby.g.avatars[p.id], k = Math.floor(a.x / T) + ',' + Math.floor(a.y / T);
    if (W.tileAt(Math.floor(a.x / T), Math.floor(a.y / T)) !== '~') continue;
    const w = sp.who[k], by = w && w.by && t - w.t < SP_CREDIT_MS ? w.by : null;
    arenaOut(lobby, a, by, kk => (kk ? kk + ' kitörte alólad a deszkát.' : 'Elnyelt a tó.'), 'spFall');
    toShore(lobby, a);
    sp.dirty = true;
    if (checkWin(lobby, 'spleef')) return;
  }
  if (sp.dirty) sendSpl(lobby);
}

/** A vízbe esett szellem a partra kerül (onnan nézheti a többieket). */
function toShore(lobby, a) {
  const W = WD(lobby);
  let best = null, bd = Infinity;
  for (let y = 0; y < W.H; y++) for (let x = 0; x < W.MAIN_W; x++) {
    const c = W.tileAt(x, y);
    if (c === '#' || W.solidTile(x, y) || W.blocked(x * T + 8, y * T + 10)) continue;
    const d = Math.hypot(x * T + 8 - a.x, y * T + 10 - a.y);
    if (d < bd) { bd = d; best = [x * T + 8, y * T + 10]; }
  }
  if (best) teleport(lobby, a, best[0], best[1]);
}
const evaluateSpleef = lobby => lastStanding(lobby, 'spleefer', '🌊');
function endSpleef(lobby) {
  endGame(lobby, { headline: '🌊 Lejárt az idő', explain: 'Aki a tutajon maradt, mind nyert.', winners: roleAlive(lobby, 'spleefer').map(p => p.id) });
}

/* ============================================================ visszajátszás */

/** A játék végén megmutatott „Mi történt valójában?” idővonalhoz jegyzi fel az eseményeket. */
function note(lobby, text) {
  const game = GAME(lobby);
  if (!game || game.result) return;
  (game.timeline = game.timeline || []).push({ day: game.day, night: isNight(lobby), text });
}
const who = (lobby, pid) => nameOf(lobby, pid) + ' (' + roleLabel(roleOf(lobby, pid)) + ')';

/* ============================================================ bíróság */

const TRIAL_MS = (Number(process.env.FALU_TRIAL_SEC) || 20) * 1000;   // védőbeszéd
const JUDGE_MS = (Number(process.env.FALU_JUDGE_SEC) || 15) * 1000;   // ítélet

/** A legtöbb szavazatot kapott játékos az akasztófa elé áll, és védekezhet. */
function startTrial(lobby, pid) {
  const game = GAME(lobby);
  const W = WD(lobby);
  const a = lobby.g.avatars[pid];
  game.trial = { pid, judge: {} };
  const x = W.GALLOWS.x, y = (W.GALLOWS_TILE[1] + 1) * T + 10;
  if (!W.blocked(x, y)) { a.x = x; a.y = y; }
  a.area = 0; a.budget = 0; a.dir = 0; a.hold = null; a.peek = false;
  if (a.sleeping) NEEDS.wake(lobby, needsCtx(lobby), a);
  sendTo(lobby, pid, { t: 'fix', x: a.x, y: a.y });
  setClock(lobby, 'trial', TRIAL_MS, 'judge');
  sendTrial(lobby);
  broadcast(lobby, { t: 'toast', text: '⚖️ ' + nameOf(lobby, pid) + ' a vádlottak padján — hallgassátok meg a védekezését!' });
  lobby.g.dirty = true;
}

function sendTrial(lobby, ws) {
  const game = GAME(lobby);
  const tr = game && game.trial;
  const msg = tr ? { t: 'trial', pid: tr.pid, name: nameOf(lobby, tr.pid), cast: Object.keys(tr.judge).length } : { t: 'trial', pid: null };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
}

/** Ítélet: bűnös / ártatlan / tartózkodik — bárhonnan, de csak élő és nem a vádlott. */
function onJudge(lobby, a, msg) {
  const game = GAME(lobby);
  if (!game || !game.trial || phaseOf(lobby) !== 'judge' || !a.alive || a.pid === game.trial.pid) return;
  const v = ['guilty', 'innocent', 'skip'].includes(msg.v) ? msg.v : null;
  if (!v) return;
  game.trial.judge[a.pid] = v;
  sendTo(lobby, a.pid, { t: 'judged', v });
  sendTrial(lobby);
}

function resolveJudge(lobby) {
  const game = GAME(lobby);
  const tr = game.trial;
  game.trial = null;
  if (!tr) return;
  const votes = Object.entries(tr.judge).filter(([pid]) => lobby.g.avatars[pid] && lobby.g.avatars[pid].alive);
  const weight = pid => (pid === game.mayor ? 2 : 1);   // a felfedett polgármester szavazata kettőt ér
  const guilty = votes.filter(([, v]) => v === 'guilty').reduce((n, [pid]) => n + weight(pid), 0);
  const innocent = votes.filter(([, v]) => v === 'innocent').reduce((n, [pid]) => n + weight(pid), 0);
  note(lobby, '⚖️ Bíróság: ' + who(lobby, tr.pid) + ' — bűnös ' + guilty + ', ártatlan ' + innocent + (guilty > innocent ? ' → felakasztották.' : ' → felmentették.'));
  const name = nameOf(lobby, tr.pid);
  broadcast(lobby, { t: 'verdict', pid: tr.pid, name, guilty, innocent,
    votes: votes.map(([pid, v]) => ({ name: nameOf(lobby, pid), v })) });
  sendTrial(lobby);
  if (guilty > innocent && lobby.g.avatars[tr.pid].alive) {
    broadcast(lobby, { t: 'toast', text: '⚖️ Bűnös! (' + guilty + ' : ' + innocent + ') — ' + name + ' az akasztófára kerül.' });
    hang(lobby, tr.pid);
  } else {
    broadcast(lobby, { t: 'toast', text: '⚖️ Felmentették! (' + guilty + ' : ' + innocent + ') — ' + name + ' szabadon távozhat.' });
  }
}

/* ============================================================ végrendelet, hirdetőtábla */

const WILL_MAX = 300;
function onWill(lobby, a, msg) {
  if (!a.alive && GAME(lobby)) return;   // halott már nem írhat
  a.will = String(msg.text || '').replace(/\r/g, '').slice(0, WILL_MAX);
  sendTo(lobby, a.pid, { t: 'will', text: a.will });
}

function sendBoard(lobby, ws) {
  const game = GAME(lobby);
  const msg = { t: 'board', list: (game && game.board) || [] };
  if (ws) send(ws, msg); else broadcast(lobby, msg);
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
  const wolf = (a.wolfForm ? WOLF_SPEED * (eventIs(lobby, 'moon') ? 1.15 : 1) : 1) * (a.slowUntil > now() ? 0.7 : 1)   // késsel megsebezve lassabb
    * (a.disguise ? DISGUISE_SLOW : 1)   // tárgynak álcázva lassabb
    * (GAME(lobby) && GAME(lobby).bomb && GAME(lobby).bomb.holder === a.pid ? BOMB_HOLDER_SPEED : 1)   // a bombás gyorsabb
    * (GAME(lobby) && GAME(lobby).sv ? svSpeed(a) : 1)
    * (GAME(lobby) && GAME(lobby).bomb ? runSpeed(a) : 1)
    * (a.su && a.su.chargeAt ? 0.7 : 1);   // sumo: lökésre készülve lassabb   // pajzzsal, íjjal, evés közben lassabb
  const rs = a.sv || a.run;
  if (rs && rs.notify) { rs.notify = false; sendTo(lobby, a.pid, { t: 'run', stam: Math.round(rs.stam * 10) / 10, tired: rs.tiredUntil, now: now() }); }   // kifulladt: a kliens is tudjon róla
  return FALU.SPEED * wolf * NEEDS.speedMul(lobby, needsCtx(lobby), a);
}

function frozen(lobby, a, t) {
  if (GAME(lobby) && !a.alive) return false;   // szellemként semmi sem tart vissza
  const tr = GAME(lobby) && GAME(lobby).trial;
  return a.dyingUntil > 0 || a.stunUntil > t || a.peek || a.sleeping || !!(tr && tr.pid === a.pid) || seekerCounting(lobby, a) || svWaiting(lobby, t);
}

function onMove(lobby, a, ws, msg) {
  const x = Number(msg.x), y = Number(msg.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  // Hátralökés után: amit a lökés előtt küldött (még úton volt), azt eldobjuk — a kliens a lökés helyéről folytatja.
  if (a.kbSeq && !a.isBot && (msg.k | 0) !== a.kbSeq) return false;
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
  if (msg.a != null && Number.isFinite(Number(msg.a))) a.aim = Number(msg.a);
  if (a.sv) { (a.hist = a.hist || []).push([t, a.x, a.y]); if (a.hist.length > 12) a.hist.shift(); }   // a késéskiegyenlítéshez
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
  if (!lobby.settings.bump || isArena(lobby) || !GAME(lobby) || !a.alive) return false;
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
      note(lobby, '🪤 ' + who(lobby, a.pid) + ' beleragadt ' + nameOf(lobby, tr.owner) + ' csapdájába.');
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
  if (isArena(lobby)) return enterHome(lobby, a, h);   // vadászatkor és bújócskában minden ajtó nyitva: van hova elbújni

  if (h.id === a.home || (game && game.broken.has(h.id)) || masonPartnerHome(lobby, a, h) || !a.alive) {
    return enterHome(lobby, a, h);
  }
  if (h.kind === 'church') {
    if (isNight(lobby)) toast(lobby, a.pid, 'A templom éjszakára zárva.');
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
  if (a.disguise && a.alive) { flash(lobby, a.pid, 'Álcában nem beszélhetsz — [R]: álca le.'); return; }
  // A játék vége után már nincs titok: holtak és élők újra egymás közt beszélgetnek.
  const game = GAME(lobby) && !GAME(lobby).result ? GAME(lobby) : null;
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
  if (game && game.trial && phaseOf(lobby) === 'trial') {
    if (p.id === game.trial.pid) return deliver(() => true, { ch: 'védőbeszéd' });
    sendTo(lobby, p.id, { t: 'toast', text: '🤫 Csend! Most a vádlott védekezik.' });
    return;
  }
  deliver(b => b.area === a.area && Math.hypot(b.x - a.x, b.y - a.y) <= FALU.HEAR_RADIUS && (b.alive || !game || !b.alive));
}

/* ============================================================ gyorsjelzések */

const PINGS = { 1: { emoji: '❗', text: 'Gyanús!' }, 2: { emoji: '👉', text: 'Ide gyertek!' }, 3: { emoji: '⚠️', text: 'Veszély!' }, 4: { emoji: '🆘', text: 'Segítség!' } };
const PING_RANGE = 16 * T;
const PING_COOLDOWN_MS = 2500;

/** Gyorsjelzés: mint egy kiáltás — a környéken látják. A „Gyanús!” a melletted állóra mutat. */
/** Emote (tánc, integetés…): akik a közelben látnak, látják. Farkasként, haldokolva, halottként nem. */
function onEmote(lobby, p, a, msg) {
  const k = msg.k | 0, t = now(), game = GAME(lobby) && !GAME(lobby).result ? GAME(lobby) : null;
  if (t - (a.lastEmote || 0) < 900) return;
  if (game && (!a.alive || a.wolfForm || a.dyingUntil || a.sleeping || a.disguise)) return;
  const u = p.uid && ACC ? ACC.byId(p.uid) : null;
  if (!SHOP.wearable('emote', k, u ? u.owned : [])) return;
  a.lastEmote = t;
  fx(lobby, 'emote', a.x, a.y, a.area, { id: p.id, k });
}

function onPing(lobby, p, a, msg) {
  const k = msg.k | 0;
  if (!PINGS[k] || (a.disguise && a.alive)) return;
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
  if (seekerCounting(lobby, v)) return 0;   // bújócska: a kereső csukott szemmel számol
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
  // Házfal, szikla, várfal mögé nem látni be (aki karnyújtásnyira van, azt azért észreveszed).
  if (vp.area === 0 && game && !over && d > T && WD(lobby).eyesBlocked(vp.x, vp.y, t.x, t.y)) return 0;
  // Ködben nappal is csak a közelben látni.
  if (vp.area === 0 && !isNight(lobby) && eventIs(lobby, 'fog') && v.alive && GAME(lobby) && !GAME(lobby).result) return d <= 7 * T ? 1 : 0;
  if (vp.area !== 0 || !isNight(lobby)) return 1;
  let r = NIGHT_SEE;
  if (v.peek) r = abilityOf(lobby, v.pid) === 'littlegirl' ? GIRL_SEE : NIGHT_SEE;
  else if (v.wolfForm) r = WOLF_SEE;
  else if (isArena(lobby)) r = lanternLit(lobby, v) ? LANTERN_SEE : HUNT_DARK_SEE;
  else r = NEEDS.nightSee(lobby, needsCtx(lobby), v, game && abilityOf(lobby, v.pid) === 'insomniac' ? NIGHT_SEE * 2 : LANTERN_SEE);
  if (!v.wolfForm) r *= WD(lobby).MAP.fogMul || 1;   // Halloweenkor köd
  if (v.wolfForm && eventIs(lobby, 'moon')) r *= 1.3;
  if (eventIs(lobby, 'storm') || eventIs(lobby, 'fog')) r *= v.wolfForm ? 0.8 : 0.6;
  // Viharban a lámpás sem segít sokat: csak a közvetlen környezet látszik.
  if (eventIs(lobby, 'storm') && !v.wolfForm) r = Math.min(r, NIGHT_SEE * 0.6);
  if (d <= r) return 1;
  // Aki lámpással jár, azt messziről is látni.
  // Viharban a kézi lámpás fénye is csak a közelben látszik.
  const lanternSee = eventIs(lobby, 'storm') ? 3 * T : LAMP_SEE;
  if (d <= LAMP_SEE && inLampLight(lobby, t)) return 1;
  if (d <= lanternSee && lanternLit(lobby, t)) return 1;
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
  barricade: 'hammer', seer: 'peer', task: 'task', break: 'break', transform: 'transform'
};
function actCode(a) {
  if (a.fishing) return 'fish';
  if (a.hold) return ACT_CODES[a.hold.act.id] || 'work';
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
  else if (act.id === 'break') t = tile(['D']);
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
  // Bújócska: a bújók és a szellemek névvel látják az álcázott bújókat, a keresők csak tárgyként, névtelenül.
  const hide = game && game.hide;
  const hideTeam = hide && (!me.alive || game.roles[pid] === 'hider' || !!game.result);
  const propsOut = [];
  let scentN = 0;
  for (const p of lobby.players) {
    const a = g.avatars[p.id];
    if (!a) continue;
    if (hide && a.disguise && a.alive && p.id !== pid && !hideTeam) {
      // A kereső szemében ez egy tárgy a sok közül (ugyanúgy jön, mint a csalitárgyak).
      if (!seekerCounting(lobby, me)) propsOut.push([a.propId, Math.round(a.x * 10) / 10, Math.round(a.y * 10) / 10, a.disguise, a.area]);
      continue;
    }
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
    if (lanternLit(lobby, a)) flags |= 256;
    if (a.sleeping) flags |= 2048;
    const pistol = hide && a.alive && game.roles[p.id] === 'seeker' && phaseOf(lobby) === 'seek';
    const armed = (game && game.hunt && game.hunt.gunOwner === p.id && game.hunt.drawn && a.alive) || pistol;
    if (armed) flags |= 4096;
    if (pistol) flags |= 262144;
    if (game && game.bomb && game.bomb.holder === p.id && a.alive) flags |= 524288;   // nála a bomba
    const bow = game && game.hunt && a.bowDrawn && a.alive && !a.wolfForm;
    if (bow) flags |= 32768;
    if (a.alive && a.bloodyUntil > t) flags |= a.bloodyUntil - t > BLOODY_MS - 10000 ? 8192 : 16384;
    if (hide && a.disguise && a.alive) { flags |= 131072; (out.dk = out.dk || {})[p.id] = a.disguise; }
    let id = p.id;
    if (p.id !== pid && game && !game.result) {
      if (vis === 2) id = 's:' + (scentN++);
      else if (a.wolfForm && !knowsWolves && !girl && !nameShown(lobby, me, a)) id = 'w:' + Math.max(0, game.wolfOrder.indexOf(p.id));
    }
    const row = [id, Math.round(a.x * 10) / 10, Math.round(a.y * 10) / 10, a.dir, a.moving ? 1 : 0, flags, actCode(a)];
    const fighter = game && game.sv && a.sv && a.alive;
    if (armed || bow || fighter || (game && (game.sumo || game.sp) && a.alive)) row.push(Math.round((a.aim == null ? DIR_ANGS[a.dir | 0] : a.aim) * 100) / 100);
    if (fighter) (out.sv = out.sv || {})[id] = svRow(a);
    if (game && game.sumo && a.su && a.alive) (out.su = out.su || {})[id] = [a.su.tired, a.su.chargeAt ? 1 : 0];
    // Farkasalakban a bundája (név nélkül is látszik — aki ismeri, felismerheti).
    if (a.wolfForm && a.look && a.look.fur) { if (row.length < 8) row.push(null); row.push(a.look.fur); }
    out.p.push(row);
  }
  if (game && knowsWolves) {
    out.eyes = Object.values(g.avatars).filter(a => a.peek && a.alive && abilityOf(lobby, a.pid) === 'littlegirl').map(a => a.area - 1);
  }
  if (game && game.bomb && game.bomb.roll) { const r = game.bomb.roll; out.rb = [Math.round(r.x), Math.round(r.y), r.area]; }
  if (game && game.sv && game.sv.arrows.length) {
    const vp = viewPoint(lobby, me);
    out.ar = game.sv.arrows.filter(r => r.area === vp.area).map(r => [r.id, Math.round(r.x), Math.round(r.y), r3(r.ang), r.glow]);
  }
  if (hide) {
    // Csalitárgyak és (a keresőknek) az álcázott bújók egy listában, véletlen azonosító szerint rendezve.
    out.props = seekerCounting(lobby, me) ? [] : hide.decoys.map(d => [d.id, d.x, d.y, d.kind, d.area]).concat(propsOut)
      .sort((x, y) => (x[0] < y[0] ? -1 : 1));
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
    if (h.kind === 'church') continue;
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
  if (isHunt(lobby)) return withPassage(lobby, a, huntActions(lobby, a));
  if (isHide(lobby)) return withPassage(lobby, a, hideActions(lobby, a));
  if (isBomb(lobby)) return withPassage(lobby, a, bombActions(lobby, a));
  if (isSurvive(lobby)) return withPassage(lobby, a, svActions(lobby, a));
  if (isSumo(lobby) || isSpleef(lobby)) return out;
  return withPassage(lobby, a, villageActions(lobby, a, game, t));
}

/** Titkos átjáró (a vámpírkastélyban): ha az [E]-re nincs más dolgod, és a polc / fal előtt állsz. */
const PASSAGE_MS = 1200;
function withPassage(lobby, a, out) {
  if ((out.E && out.E.id) || a.area !== 0 || a.wolfForm && out.E) return out;
  const secrets = WD(lobby).SECRETS;
  for (let i = 0; i < secrets.length; i++) {
    for (let j = 0; j < 2; j++) {
      const s = secrets[i][j];
      if (Math.hypot(a.x - s.x, a.y - s.y) > 14) continue;
      out.E = { id: 'secret', label: s.shelf ? '📕 Meghúzni a különös könyvet…' : '💀 Megnyomni a koponyát a falon…', ms: PASSAGE_MS, pair: i, to: 1 - j };
      return out;
    }
  }
  return out;
}

function villageActions(lobby, a, game, t) {
  const out = { E: null, R: null };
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
      if (h && h.kind !== 'church' && !game.broken.has(h.id)) {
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
    if (day && game.day === 1 && role === 'cupid' && !game.lovers) {
      const b = livingNear(lobby, a, TOUCH, b => !game.cupidPicks.includes(b.pid));
      if (b) return { id: 'arrow', label: 'Nyilat lőni: ' + name(b), target: b.pid };
    }
    if (day && game.day === 1 && realRole === 'doppelganger' && !game.dgDone) {
      const b = livingNear(lobby, a, TOUCH);
      if (b) return { id: 'copy', label: 'Lemásolni: ' + name(b), target: b.pid };
    }
    if (night && outside && lobby.settings.nightTasks !== false) {
      const task = WD(lobby).TASKS.find(tk => Math.hypot(a.x - tk.x, a.y - tk.y) <= 16);
      if (task && !(game.tasksDone[a.pid] && game.tasksDone[a.pid].has(task.id))) {
        return { id: 'task', label: task.label, ms: task.ms, task: task.id };
      }
    }
    if (lobby.settings.corpses === 'inspect') {
      const done = game.inspected && game.inspected[a.pid];
      const c = game.corpses.find(c => !c.hanged && game.publicDead.has(c.id) && c.area === a.area && Math.hypot(c.x - a.x, c.y - a.y) <= 20 && !(done && done.includes(c.id)));
      if (c) return { id: 'inspect', label: 'Megvizsgálni: ' + nameOf(lobby, c.id), ms: 2500, target: c.id };
    }
    const board = WD(lobby).BOARD;
    if (outside && board && Math.hypot(a.x - board.x, a.y - board.y) <= 18) return { id: 'board', label: '📜 Hirdetőtábla elolvasása' };
    // Az ablak elsőbbséget kap (mellette áll az ágy is).
    if (!outside && roomSpot(lobby, a, ['n'], 14, 1)) return { id: 'peek', label: a.peek ? 'Abbahagyni a leselkedést' : 'Kilesni az ablakon' };
    const need = NEEDS.actionE(lobby, needsCtx(lobby), a);
    if (need) return need;
    if (!outside) {
      const h = WD(lobby).HOMES[a.area - 1];
      const mx = h.mat.x * T + 8, my = h.mat.y * T + 8;
      const onMat = Math.floor(a.x / T) === h.mat.x && Math.floor(a.y / T) === h.mat.y;
      if (!onMat && Math.hypot(a.x - mx, a.y - my) <= 24 && h.kind !== 'church') {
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
    if (role === 'mayor' && day && !game.mayor && outside && WD(lobby).inPlaza(a.x, a.y)) return { id: 'reveal', label: '🎩 Felfedni magad: polgármester vagyok!' };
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
    if (a.hold && a.hold.k === k && !a.hold.act.keep) cancelHold(lobby, a);   // (a láda egy kattintásra / gombnyomásra is kinyílik)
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

/**
 * A farkas egérkattintással támad: ha egy elérhető emberre kattintott, őt kapja el,
 * különben a legközelebbit (ugyanazok a szabályok, mint az [E]-nél).
 */
function onClaw(lobby, a, msg) {
  if (!GAME(lobby) || !isWolf(lobby, a.pid) || !a.wolfForm || a.hold) return;
  const hunt = isHunt(lobby);
  const act = (hunt ? huntActions(lobby, a) : actionsFor(lobby, a)).E;
  if (!act || !act.id) { if (act) toast(lobby, a.pid, act.label); return; }
  if (act.id !== (hunt ? 'hkill' : 'attack')) return;
  const b = msg.target && lobby.g.avatars[msg.target];
  const ok = b && b.alive && !b.dyingUntil && b.area === a.area && !isWolf(lobby, b.pid) && !!roleOf(lobby, b.pid) && dist(a, b) <= (hunt ? HUNT_KILL_REACH : 22);
  if (hunt) huntPerform(lobby, a, { id: 'hkill', target: ok ? b.pid : act.target });
  else perform(lobby, a, Object.assign({}, act, { target: ok ? b.pid : act.target }));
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
    case 'hkill': case 'hpick': return huntPerform(lobby, a, act);
    case 'catch': case 'poke': case 'disguise': case 'undisguise': return hidePerform(lobby, a, act);
    case 'throwBomb': return throwBomb(lobby, a);
    case 'svOpen': case 'svPick': case 'islSnuff': case 'islBreak': return svPerform(lobby, a, act);
    case 'stab': return stab(lobby, a, act);
    case 'secret': {
      const pair = WD(lobby).SECRETS[act.pair];
      if (!pair) return;
      const from = pair[1 - act.to], to = pair[act.to];
      if (a.area !== 0 || Math.hypot(a.x - from.x, a.y - from.y) > 20) return;
      fx(lobby, 'secret', from.x, from.y - 8, 0);
      a.x = to.x; a.y = to.y; a.lastPrint = null;
      sendTo(lobby, me, { t: 'fix', x: a.x, y: a.y });
      fx(lobby, 'secret', to.x, to.y - 8, 0);
      note(lobby, '🕯️ ' + nameOf(lobby, me) + ' a titkos átjárón át ' + WD(lobby).placeName(to.x, to.y) + ' bukkant elő.');
      return;
    }
    case 'attack': return wolfAttack(lobby, a, target);

    case 'break': {
      const h = WD(lobby).HOMES[act.home];
      game.broken.add(h.id);
      sendDoors(lobby);
      fx(lobby, 'break', h.front[0], h.door.y * T + 10, 0);
      fx(lobby, 'break', h.spawn[0], h.spawn[1] + 16, h.id + 1);
      noise(lobby, h.front[0], h.front[1], '💥 Recsegve betört egy ajtó', me);
      note(lobby, '💥 ' + who(lobby, me) + ' betörte ' + ((lobby.players.filter(p => g.avatars[p.id].home === h.id).map(p => p.name).join(' és ')) || 'egy üres ház') + ' ajtaját.');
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
      note(lobby, '🧪 ' + who(lobby, me) + ' életmentő itallal megmentette: ' + nameOf(lobby, target.pid) + '.');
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
        note(lobby, '🔮 ' + who(lobby, me) + ' benézett ' + (owners.length ? owners.join(' és ') + ' házába' : 'egy házba') + ', de üres volt.');
      } else {
        const b = inside.find(x => x.home === h.id) || pick(inside);
        addJournal(lobby, me, '🔮 ' + nameOf(lobby, b.pid) + ' szerepe: ' + roleLabel(roleOf(lobby, b.pid)) + '.');
        note(lobby, '🔮 ' + who(lobby, me) + ' benézett ' + nameOf(lobby, b.pid) + ' ablakán: ' + roleLabel(roleOf(lobby, b.pid)) + '.');
      }
      return;
    }

    case 'arrow': case 'arrowSelf': {
      const pid = act.id === 'arrowSelf' ? me : act.target;
      if (game.cupidPicks.includes(pid)) return;
      game.cupidPicks.push(pid);
      toast(lobby, me, '💘 Talált! (' + game.cupidPicks.length + '/2)');
      if (game.cupidPicks.length === 2) {
        game.lovers = game.cupidPicks.slice();
        note(lobby, '💘 ' + who(lobby, me) + ' összekötötte ' + game.lovers.map(id => who(lobby, id)).join(' és ') + ' szívét.');
        for (const id of game.lovers) {
          const other = game.lovers.find(x => x !== id) || id;
          toast(lobby, id, '💘 Szerelmes lettél: ' + nameOf(lobby, other) + '! (/sz-szel írhattok egymásnak)');
          sendRole(lobby, id);
        }
      }
      return;
    }

    case 'copy': {
      if (!target) return;
      game.dgDone = true;
      const copied = roleOf(lobby, target.pid);
      game.roles[me] = copied;
      game.shown[me] = copied;
      addJournal(lobby, me, '🎭 Lemásoltad ' + nameOf(lobby, target.pid) + ' szerepét: ' + roleLabel(copied) + '.');
      note(lobby, '🎭 ' + nameOf(lobby, me) + ' (alakváltó) lemásolta ' + nameOf(lobby, target.pid) + ' szerepét: ' + roleLabel(copied) + ' lett.');
      sendRole(lobby, me);
      if (copied === 'werewolf') sendRolesTo(lobby, id => isWolf(lobby, id) || roleOf(lobby, id) === 'minion');
      if (copied === 'witch') a.home = WD(lobby).HOMES.find(h => h.kind === 'hut').id;
      return;
    }

    case 'board':
      sendTo(lobby, me, { t: 'boardOpen' });
      return;

    case 'reveal':
      if (game.mayor || abilityOf(lobby, me) !== 'mayor') return;
      game.mayor = me;
      broadcast(lobby, { t: 'toast', text: '🎩 ' + nameOf(lobby, me) + ' felfedte magát: ő a falu polgármestere! A szavazata mostantól kettőt ér.' });
      note(lobby, '🎩 ' + nameOf(lobby, me) + ' felfedte magát: polgármester.');
      sendRoster(lobby);
      return;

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
      note(lobby, '🔍 ' + who(lobby, me) + ' megvizsgálta ' + nameOf(lobby, c.id) + ' holttestét.');
      const entry = (game.board || []).find(e => e.id === c.id && !e.cause);
      if (entry) { entry.cause = c.cause; entry.by = nameOf(lobby, me); sendBoard(lobby); }
      return;
    }

    case 'peek':
      a.peek = !a.peek;
      sendTo(lobby, me, { t: 'peek', on: a.peek });
      if (a.peek && isNight(lobby) && abilityOf(lobby, me) === 'littlegirl') {
        game.peekNoted = game.peekNoted || {};
        if (game.peekNoted[me] !== game.day) { game.peekNoted[me] = game.day; note(lobby, '👧 ' + nameOf(lobby, me) + ' (kislány) kilesett az ablakán.'); }
      }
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
      note(lobby, '🐺 ' + nameOf(lobby, me) + ' farkassá változott ' + WD(lobby).placeName(a.x, a.y) + '.');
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
      note(lobby, '🧪 ' + who(lobby, me) + ' mérget csempészett ide: ' + who(lobby, target.pid) + '.');
      sendRole(lobby, me);
      return;

    case 'trap':
      game.trapUsed.add(me);
      game.traps.push({ x: Math.round(a.x), y: Math.round(a.y), owner: me });
      sendTo(lobby, me, { t: 'traps', list: game.traps.filter(x => x.owner === me) });
      toast(lobby, me, '🪤 Csapda élesítve.');
      note(lobby, '🪤 ' + who(lobby, me) + ' csapdát rakott ' + WD(lobby).placeName(a.x, a.y) + '.');
      return;

    case 'lampOut':
      game.minionUsed.add(me);
      game.lampsOut.add(act.lamp);
      sendLamps(lobby);
      fx(lobby, 'lampOut', WD(lobby).LAMPS[act.lamp][0], WD(lobby).LAMPS[act.lamp][1], 0);
      note(lobby, '🕯️ ' + who(lobby, me) + ' eloltott egy utcai lámpást.');
      return;

    case 'erase':
      game.minionUsed.add(me);
      game.pendingPrints = game.pendingPrints.filter(([x, y]) => Math.hypot(x - a.x, y - a.y) > 48);
      toast(lobby, me, '🧹 Eltüntetted a közeli nyomokat.');
      note(lobby, '🧹 ' + who(lobby, me) + ' eltüntette a mancsnyomokat ' + WD(lobby).placeName(a.x, a.y) + '.');
      return;

    case 'fake':
      game.tannerUsed.add(me);
      a.fakeUntil = t + 6000;
      a.lastPrint = null;
      toast(lobby, me, '🐾 Hat másodpercig mancsnyomokat hagysz.');
      note(lobby, '🐾 ' + who(lobby, me) + ' hamis mancsnyomokat hagyott ' + WD(lobby).placeName(a.x, a.y) + '.');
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
    note(lobby, '🛡️ ' + who(lobby, guard.pid) + ' visszaverte ' + who(lobby, wolf.pid) + ' támadását' + (guard !== target ? ' — ' + nameOf(lobby, target.pid) + ' életben maradt' : '') + '.');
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
    note(lobby, '🧓 ' + who(lobby, target.pid) + ' túlélte ' + who(lobby, wolf.pid) + ' támadását, és elmenekült.');
    return;
  }

  target.dyingUntil = t + DYING_MS;
  countKill(game, wolf.pid);
  note(lobby, '🐺 ' + who(lobby, wolf.pid) + ' támadott ' + WD(lobby).placeName(target.x, target.y) + ' — áldozat: ' + who(lobby, target.pid) + '.');
  target.peek = false;
  NEEDS.wake(lobby, needsCtx(lobby), target);
  fx(lobby, 'attack', target.x, target.y, target.area, { victim: target.pid, kfx: lookOf(wolf, 'kfx'), fur: lookOf(wolf, 'fur') });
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
  if (isHunt(lobby)) return tickHunt(lobby, t);
  if (isHide(lobby)) return tickHide(lobby, t);
  if (isBomb(lobby)) return tickBomb(lobby, t);
  if (isSurvive(lobby)) return tickSurvive(lobby, t);
  if (isSumo(lobby)) return tickSumo(lobby, t);
  if (isSpleef(lobby)) return tickSpleef(lobby, t);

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

    if (lobby.phase === 'play') { tickPlay(lobby, t); if (isArena(lobby)) { try { BOTS.tick(lobby, t, botCtx); } catch (e) { console.error('[' + lobby.code + '] bothiba: ' + e.stack); } } }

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
  meta, defaultSettings, suggest, tick, view, action, reset, restore, chatAllowed, connect, useAccounts, addBot,
  variants, setVillage: on => { VILLAGE = !!on; },
  _internal: { lobbyState, canSee, snapshotFor, litHomes, actionsFor, evaluate, makeClue, startGame, advance, sendRole, rollEvent, isNight, perform }
};
