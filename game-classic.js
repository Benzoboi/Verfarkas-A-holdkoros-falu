'use strict';
/**
 * JÁTÉKMÓD: „Klasszikus" Vérfarkas (Thiercelieux).
 * Több éjszaka-nappal ciklus, a farkasok minden éjjel ölnek, a kiesettek néma
 * szellemként végignézik a maradékot. Addig megy, míg az egyik oldal el nem fogy.
 */
const WWC = require('./public/roles-classic.js');
const { ROLES, SPECIALS, NIGHT_STEPS, SHUFFLERS, usesCenter, teamOfRole,
        suggestWolves, suggestSpecials, buildDeck, validateSetup } = WWC;

const CENTER_SLOTS = ['c0', 'c1', 'c2'];
const CENTER_LABELS = ['Bal középső lap', 'Középső lap', 'Jobb középső lap'];
const isCenter = k => typeof k === 'string' && k.length === 2 && k[0] === 'c';
const { now, rid, rnd, clamp, shuffle, nameOf, pick } = require('./util.js');

const meta = {
  key: 'classic',
  name: 'Több éjszakás',
  tagline: 'Több éjszakán át tartó hajtóvadászat. Minden hajnalra hiányzik valaki, és addig megy, míg az egyik oldal el nem fogy.',
  emoji: '🏚️',
  minPlayers: 3,
  maxPlayers: 18,
  lengthHint: '30-60 perc',
  players: '3-18 fő'
};

/* --------------------------------------------------------------- segédek */

const G = lobby => lobby.g;
const alivePlayers = lobby => lobby.players.filter(p => G(lobby).alive[p.id]);
const aliveIds = lobby => alivePlayers(lobby).map(p => p.id);
const isAlive = (lobby, pid) => !!G(lobby).alive[pid];

/** A lap, ami éppen a játékos előtt van (az alakváltó lapja önmaga). */
const cardOf = (lobby, pid) => G(lobby).role[pid];

/** Amit ez a lap valójában jelent — az alakváltó a lemásolt szerep. */
function roleOf(lobby, pid) {
  const g = G(lobby);
  const c = g.role[pid];
  if (c === 'doppelganger') return g.dg && g.dg.copied ? g.dg.copied : 'villager';
  return c;
}

/**
 * Amivel MA ÉJJEL cselekszik. Az éjszaka elején készült pillanatkép dönt:
 * az aznapi cserék már csak a következő éjszakára hatnak.
 */
function nightRoleOf(lobby, pid) {
  const g = G(lobby);
  const snap = g.nightRole || g.role;
  const c = snap[pid];
  if (c === 'doppelganger') return g.dg && g.dg.copied ? g.dg.copied : null;
  return c;
}

const aliveWolves = lobby => aliveIds(lobby).filter(id => roleOf(lobby, id) === 'werewolf');

/** Csendes éjszaka: az „első éjjel nincs gyilkosság” szabály miatt ma senki sem halhat meg. */
/** Tartózkodás jelölője a szavazatok között — nem számít senkire. */
const ABSTAIN = 'skip';

const isSafeNight = lobby => G(lobby).nightNo === 1 && !!lobby.settings.firstNightSafe;
const aliveNightWolves = lobby => aliveIds(lobby).filter(id => nightRoleOf(lobby, id) === 'werewolf');

/** Lapcsere két hely között (játékos vagy középső lap). */
function swapCards(lobby, a, b) {
  const g = G(lobby);
  const get = k => (isCenter(k) ? g.center[+k[1]] : g.role[k]);
  const set = (k, v) => { if (isCenter(k)) g.center[+k[1]] = v; else g.role[k] = v; };
  const t = get(a);
  set(a, get(b));
  set(b, t);
  g.swapLog.push({ night: g.nightNo, a, b });
}

const slotLabel = (lobby, k) => (isCenter(k) ? CENTER_LABELS[+k[1]] : nameOf(lobby, k));

function addInfo(lobby, pid, e) {
  (lobby.info[pid] = lobby.info[pid] || []).push(Object.assign({ night: G(lobby).nightNo }, e));
}

function announce(lobby, text) {
  G(lobby).log.push({ night: G(lobby).nightNo, text });
  lobby.chat.push({ id: rid(4), sys: true, text, at: now() });
}

/* ---------------------------------------------------------- játék indítása */

function defaultSettings() {
  return {
    wolves: 2,
    roles: { seer: true, witch: true, bodyguard: true, hunter: true,
             cupid: false, littlegirl: false, mason: false, minion: false, tanner: false, elder: false },
    custom: false,
    nightMinSec: 10,
    nightMaxSec: 40,
    daySec: 240,
    voteSec: 90,
    lynchSec: 14,
    fairTiming: true,
    safeTouched: false,     // a gazda kézzel állította-e az „első éjjel nincs gyilkosság”-ot
    peekRisk: 30,
    peekPenalty: 'reveal',  // 'reveal' = a farkasok megtudják | 'death' = azonnal meghal
    openVoting: false,      // látszik-e szavazás közben, ki kire szavazott
    firstNightSafe: false,  // az első éjjel nincs gyilkosság (kis létszámhoz)
    anomalyChance: 15       // esély rá, hogy valaki véletlenül meglát egy farkast
  };
}

/** A lobby nézetéhez: a beállításokból számolt pakli. */
function suggest(lobby) {
  const n = Math.max(meta.minPlayers, lobby.players.length);
  lobby.settings.wolves = suggestWolves(n);
  lobby.settings.roles = suggestSpecials(n);
  return buildDeck(lobby.settings, n);
}

/**
 * Létszámfüggő alapértékek. Ez akkor is lefut, ha a gazda már kézzel állított
 * szerepeket — különben a kis létszámhoz beállított „első éjjel nincs gyilkosság”
 * beragadna egy nagy játékban, és a falka öléseit csendben elnyelné.
 */
function onRoster(lobby) {
  const s = lobby.settings;
  if (!s.safeTouched) s.firstNightSafe = lobby.players.length < 5;
}

function startGame(lobby) {
  const n = lobby.players.length;
  const withCenter = usesCenter(lobby.settings);
  const size = n + (withCenter ? 3 : 0);

  // Kiosztás úgy, hogy legalább egy vérfarkas a játékosok közé kerüljön —
  // különben a falu az első hajnalon minden nélkül nyerne.
  let deck;
  for (let tries = 0; tries < 200; tries++) {
    deck = shuffle(buildDeck(lobby.settings, size));
    if (deck.slice(0, n).includes('werewolf')) break;
  }

  lobby.g = {
    role: {},
    nightRole: null,
    center: withCenter ? deck.slice(n, n + 3) : [],
    startCards: {},
    swapLog: [],
    dg: null,
    alive: {},
    lovers: null,
    witch: { heal: true, poison: true },
    hunterAim: {},
    lastProtected: null,
    elderUsed: false,
    exposed: {},      // kislány lebukott-e a farkasoknál
    nightNo: 0,
    night: null,
    lastDeaths: [],
    log: []
  };
  lobby.info = {};
  lobby.votes = {};
  lobby.result = null;
  lobby.round++;

  lobby.players.forEach((p, i) => {
    p.ready = false;
    lobby.g.role[p.id] = deck[i];
    lobby.g.startCards[p.id] = deck[i];
    lobby.g.alive[p.id] = true;
    lobby.info[p.id] = [];
  });
  lobby.g.startCenter = lobby.g.center.slice();

  lobby.phase = 'reveal';
  lobby.deadline = now() + 90000;
}

function resetToLobby(lobby) {
  lobby.phase = 'lobby';
  lobby.deadline = 0;
  lobby.steps = [];
  lobby.stepIndex = -1;
  lobby.votes = {};
  lobby.result = null;
  lobby.info = {};
  lobby.g = {};
  lobby.players.forEach(p => { p.ready = false; });
}

/* ------------------------------------------------------------- éjszaka */

function buildSteps(lobby) {
  const g = G(lobby);
  const first = g.nightNo === 1;
  // A középen heverő lapok is „játékban vannak”: a lépésük lefut, hogy a csend ne áruljon el semmit.
  const pool = Object.values(g.role).concat(g.center || [], Object.values(g.startCards || {}));
  const inPlay = key => pool.includes(key);
  return NIGHT_STEPS
    .filter(s => inPlay(s.role) && (!s.firstNightOnly || first))
    .map(s => ({
      key: s.key, title: s.title, text: s.text,
      actors: [], done: [], startedAt: 0, minMs: 0, maxMs: 0, emptyMs: 0
    }));
}

function startNight(lobby) {
  const g = G(lobby);
  g.nightNo++;
  g.night = { victim: null, wolfVotes: {}, healed: false, poisoned: null, peeked: false, protectedId: null, peekCaught: null };
  // Pillanatkép: ma éjjel mindenki a MOSTANI lapja szerint cselekszik.
  g.nightRole = Object.assign({}, g.role);
  lobby.phase = 'night';
  lobby.players.forEach(p => { p.ready = false; });
  lobby.steps = buildSteps(lobby);
  lobby.stepIndex = 0;
  if (!lobby.steps.length) return dawn(lobby);
  beginStep(lobby);
}

function computeActors(lobby, key) {
  const g = G(lobby);
  const living = aliveIds(lobby);
  if (key === 'lovers') return g.lovers ? g.lovers.filter(id => isAlive(lobby, id)) : [];
  if (key === 'doppelganger') {
    // az alakváltó a SAJÁT lapja szerint ébred, nem a lemásolt szerint
    return living.filter(id => (g.nightRole || g.role)[id] === 'doppelganger');
  }
  return living.filter(id => nightRoleOf(lobby, id) === key);
}

function beginStep(lobby) {
  const st = lobby.steps[lobby.stepIndex];
  const s = lobby.settings;
  st.startedAt = now();
  st.done = [];
  st.actors = computeActors(lobby, st.key);

  const minMs = s.nightMinSec * 1000;
  const maxMs = Math.max(minMs + 3000, s.nightMaxSec * 1000);
  st.minMs = s.fairTiming ? minMs + rnd(3500) : 1500;
  st.maxMs = maxMs;
  st.emptyMs = s.fairTiming ? st.minMs + rnd(Math.max(1, maxMs - st.minMs)) : st.minMs + rnd(2500);

  for (const pid of st.actors) grantStepInfo(lobby, st, pid);
  lobby.deadline = st.startedAt + st.maxMs;
}

function grantStepInfo(lobby, st, pid) {
  const g = G(lobby);

  if (isSafeNight(lobby) && ['werewolf', 'witch', 'bodyguard'].includes(st.key)) {
    addInfo(lobby, pid, {
      key: 'safenight', title: 'Csendes éjszaka', icon: '🌙',
      text: 'Ma éjjel senki sem halhat meg — a szobában be van kapcsolva az „Első éjjel nincs '
        + 'gyilkosság” szabály. Nincs teendőd; a képességed a következő éjszakától él.'
    });
  }

  if (st.key === 'werewolf') {
    const mates = aliveNightWolves(lobby).filter(id => id !== pid);
    addInfo(lobby, pid, {
      key: 'wolves', title: 'Vérfarkas társak', icon: '🐺',
      text: mates.length ? 'Rajtad kívül ők a farkasok:' : 'Egyedül maradtál farkasnak.',
      names: mates.map(id => nameOf(lobby, id))
    });
    // ha a kislány korábban lebukott, a farkasok megtudják
    const busted = Object.keys(g.exposed).filter(id => isAlive(lobby, id));
    if (busted.length) {
      addInfo(lobby, pid, {
        key: 'busted', title: 'Leselkedőt fogtatok', icon: '👁️',
        text: 'Múlt éjjel rajtakaptátok:', names: busted.map(id => nameOf(lobby, id))
      });
    }
  }

  if (st.key === 'mason') {
    const others = aliveIds(lobby).filter(id => id !== pid && nightRoleOf(lobby, id) === 'mason');
    addInfo(lobby, pid, {
      key: 'mason', title: 'Szabadkőművesek', icon: '🧱',
      text: others.length ? 'A szövetséges társad — róla biztosan tudod, hogy nem farkas:' : 'Egyedül maradtál a társaságból.',
      names: others.map(id => nameOf(lobby, id))
    });
  }

  if (st.key === 'minion') {
    const wolves = aliveNightWolves(lobby);
    addInfo(lobby, pid, {
      key: 'minion', title: 'A gazdáid', icon: '😈',
      text: wolves.length ? 'Ők a vérfarkasok — ők viszont nem tudják, ki vagy:' : 'Egyetlen farkas sincs életben.',
      names: wolves.map(id => nameOf(lobby, id))
    });
  }

  if (st.key === 'lovers') {
    const other = (g.lovers || []).find(id => id !== pid);
    addInfo(lobby, pid, {
      key: 'lovers', title: 'Szerelmesek', icon: '💘',
      text: other ? 'Ámor nyila összekötött vele — ha ő meghal, te is belehalsz:' : 'Egyedül maradtál a párodból.',
      names: other ? [nameOf(lobby, other)] : []
    });
  }

  if (st.key === 'insomniac') {
    const card = cardOf(lobby, pid);
    const started = (G(lobby).nightRole || {})[pid];
    addInfo(lobby, pid, {
      key: 'insomniac', title: 'Hajnal előtt', icon: '🦉',
      text: card !== started
        ? 'A lapod megváltozott az éjjel! Most ez vagy:'
        : 'A lapod érintetlen. Még mindig ez vagy:',
      cards: [{ label: 'A te lapod', role: card }]
    });
  }

  if (st.key === 'witch') {
    const v = g.night.victim;
    addInfo(lobby, pid, {
      key: 'victim', title: 'Az éjszaka áldozata', icon: '🧪',
      text: v ? 'A farkasok őt szemelték ki:'
        : isSafeNight(lobby)
          ? 'Ma éjjel senki sem halhat meg — a szobában be van kapcsolva az „Első éjjel nincs gyilkosság” szabály. Tedd el az italaidat.'
          : 'A farkasok nem jelöltek meg senkit.',
      names: v ? [nameOf(lobby, v)] : []
    });
  }
}

/* ------------------------------------------------------ éjszakai akciók */

function actionKind(lobby, st, pid) {
  const g = G(lobby);
  // Csendes éjjelen semmi sem okozhat halált, ezért nem is kérünk döntést ezekben
  // a lépésekben — a felkínált, de hatástalan választás csak félrevezetne.
  if (isSafeNight(lobby) && ['werewolf', 'witch', 'bodyguard'].includes(st.key)) return 'ack';
  switch (st.key) {
    case 'cupid': return 'cupid';
    case 'lovers': return 'ack';
    case 'seer': return 'seer';
    case 'doppelganger': return 'dg';
    case 'robber': return 'rob';
    case 'troublemaker': return 'swap2';
    case 'drunk': return 'drunkswap';
    case 'insomniac': return 'ack';
    case 'bodyguard': return 'protect';
    case 'mason': return 'ack';
    case 'minion': return 'ack';
    case 'werewolf': return 'kill';
    case 'littlegirl': return 'peek';
    case 'witch': return 'witch';
    case 'hunter': return 'aim';
    default: return 'ack';
  }
}

function actionSpec(lobby, st, pid) {
  const g = G(lobby);
  const spec = { kind: actionKind(lobby, st, pid), stepKey: st.key };
  if (st.key === 'witch') {
    spec.safeNight = isSafeNight(lobby);
    spec.victim = g.night.victim;
    spec.victimName = g.night.victim ? nameOf(lobby, g.night.victim) : null;
    spec.heal = g.witch.heal;
    spec.poison = g.witch.poison;
  }
  if (st.key === 'werewolf') {
    spec.safeNight = g.nightNo === 1 && !!lobby.settings.firstNightSafe;
    spec.picked = g.night.wolfVotes[pid] || null;
    // A falka lássa élőben, ki mire mutat — különben döntetlennél a sors dönt.
    spec.mates = aliveNightWolves(lobby).filter(id => id !== pid).map(id => ({
      id, name: nameOf(lobby, id),
      pick: g.night.wolfVotes[id] || null,
      pickName: g.night.wolfVotes[id] ? nameOf(lobby, g.night.wolfVotes[id]) : null
    }));
    spec.tally = Object.values(g.night.wolfVotes).reduce((m, t) => (m[t] = (m[t] || 0) + 1, m), {});
  }
  if (st.key === 'hunter') spec.aim = g.hunterAim[pid] || null;
  if (st.key === 'drunk') spec.centerLabels = CENTER_LABELS;
  if (st.key === 'bodyguard') {
    spec.blocked = g.lastProtected;
    spec.blockedName = g.lastProtected ? nameOf(lobby, g.lastProtected) : null;
  }
  return spec;
}

function applyNightAction(lobby, pid, payload) {
  const st = lobby.steps[lobby.stepIndex];
  if (!st || !st.actors.includes(pid)) return;
  // A farkasok a lépés végéig átgondolhatják: minden újabb mutatás felülírja az előzőt.
  const canRedo = st.key === 'werewolf';
  if (st.done.includes(pid) && !canRedo) return;
  const g = G(lobby);
  const p = payload || {};
  const validTarget = id => id && isAlive(lobby, id) && lobby.players.some(x => x.id === id);

  switch (actionKind(lobby, st, pid)) {
    case 'ack':
      break;

    case 'cupid': {
      let t = Array.isArray(p.targets) ? [...new Set(p.targets)].filter(validTarget) : [];
      if (t.length !== 2) {
        const pool = aliveIds(lobby);
        t = shuffle(pool.slice()).slice(0, 2);
      }
      g.lovers = t;
      addInfo(lobby, pid, {
        key: 'cupid', title: 'Ámor nyila', icon: '💘',
        text: 'Összekötötted őket — sorsuk közös lett:',
        names: t.map(id => nameOf(lobby, id))
      });
      break;
    }

    case 'seer': {
      if (validTarget(p.target) && p.target !== pid) {
        addInfo(lobby, pid, {
          key: 'seer', title: 'Látomás', icon: '🔮',
          text: nameOf(lobby, p.target) + ' szerepe:',
          cards: [{ label: nameOf(lobby, p.target), role: cardOf(lobby, p.target) }]
        });
      } else {
        addInfo(lobby, pid, { key: 'skip', title: 'Kihagytad', icon: '💤', text: 'Nem néztél meg senkit.' });
      }
      break;
    }

    case 'kill': {
      if (validTarget(p.target) && nightRoleOf(lobby, p.target) !== 'werewolf') {
        g.night.wolfVotes[pid] = p.target;
      }
      if (!st.done.includes(pid)) st.done.push(pid);
      return;
    }

    case 'peek': {
      if (p.peek) {
        const wolves = aliveWolves(lobby);
        const seen = pick(wolves);
        g.night.peeked = true;
        if (seen) {
          addInfo(lobby, pid, {
            key: 'peek', title: 'Kilestél', icon: '👧',
            text: 'A takaró alól megláttad az egyik farkast:',
            names: [nameOf(lobby, seen)]
          });
        } else {
          addInfo(lobby, pid, { key: 'peek', title: 'Kilestél', icon: '👧', text: 'Egyetlen farkast sem láttál életben.' });
        }
        // lebukás esélye
        if (rnd(100) < clamp(lobby.settings.peekRisk | 0, 0, 100)) {
          if (lobby.settings.peekPenalty === 'death' && !isSafeNight(lobby)) {
            g.night.peekCaught = pid;
            addInfo(lobby, pid, {
              key: 'busted', title: 'Rajtakaptak!', icon: '💀',
              text: 'A falka észrevette a kíváncsi szempárt a takaró alatt. Nem éred meg a reggelt.'
            });
          } else {
            g.exposed[pid] = true;
            addInfo(lobby, pid, {
              key: 'busted', title: 'Megláttak!', icon: '⚠️',
              text: 'Az egyik farkas felkapta a fejét. Holnap éjjel már tudni fogják, ki vagy.'
            });
          }
        }
      } else {
        addInfo(lobby, pid, { key: 'skip', title: 'Nem mertél', icon: '💤', text: 'A takaró alatt maradtál. Biztonságos — de vak.' });
      }
      break;
    }

    case 'dg': {
      let t = validTarget(p.target) && p.target !== pid ? p.target : null;
      if (!t) t = pick(aliveIds(lobby).filter(id => id !== pid));
      if (!t) break;
      const copied = roleOf(lobby, t);
      g.dg = { pid, target: t, copied };
      addInfo(lobby, pid, {
        key: 'dg', title: 'Alakváltás', icon: '🎭',
        text: nameOf(lobby, t) + ' lapját másoltad le — mostantól ez vagy:',
        cards: [{ label: nameOf(lobby, t), role: copied }]
      });
      break;
    }

    case 'rob': {
      if (validTarget(p.target) && p.target !== pid) {
        swapCards(lobby, pid, p.target);
        addInfo(lobby, pid, {
          key: 'rob', title: 'Rablás', icon: '🥷',
          text: nameOf(lobby, p.target) + ' lapját loptad el. Mostantól ez vagy:',
          cards: [{ label: 'Az új lapod', role: cardOf(lobby, pid) }]
        });
      } else {
        addInfo(lobby, pid, { key: 'skip', title: 'Nem raboltál', icon: '💤', text: 'Maradtál, aki voltál.' });
      }
      break;
    }

    case 'swap2': {
      const t = Array.isArray(p.targets)
        ? [...new Set(p.targets)].filter(x => validTarget(x) && x !== pid) : [];
      if (t.length === 2) {
        swapCards(lobby, t[0], t[1]);
        addInfo(lobby, pid, {
          key: 'swap2', title: 'Bajkeverés', icon: '🃏',
          text: 'Megcserélted a lapjukat — hogy mire, azt te sem tudod:',
          names: [nameOf(lobby, t[0]), nameOf(lobby, t[1])]
        });
      } else {
        addInfo(lobby, pid, { key: 'skip', title: 'Nem kavartál', icon: '💤', text: 'Ma éjjel senkit sem cseréltél meg.' });
      }
      break;
    }

    case 'drunkswap': {
      const i = Number.isInteger(p.center) && p.center >= 0 && p.center <= 2 ? p.center : rnd(3);
      swapCards(lobby, pid, CENTER_SLOTS[i]);
      addInfo(lobby, pid, {
        key: 'drunkswap', title: 'Részeg csere', icon: '🍺',
        text: 'Elcserélted a lapodat a(z) „' + CENTER_LABELS[i] + '”-ra. Fogalmad sincs, mi lettél.'
      });
      break;
    }

    case 'protect': {
      if (validTarget(p.target) && p.target !== g.lastProtected) {
        g.night.protectedId = p.target;
        addInfo(lobby, pid, {
          key: 'protect', title: 'Pajzs alatt', icon: '🛡️',
          text: 'Ma éjjel a farkasok nem tudják bántani:', names: [nameOf(lobby, p.target)]
        });
      } else {
        addInfo(lobby, pid, { key: 'skip', title: 'Nem védtél', icon: '💤', text: 'Ma éjjel senki sem áll pajzs alatt.' });
      }
      break;
    }

    case 'witch': {
      const v = g.night.victim;
      if (p.heal && g.witch.heal && v) {
        g.witch.heal = false;
        g.night.healed = true;
        addInfo(lobby, pid, {
          key: 'heal', title: 'Életmentő ital', icon: '💚',
          text: 'Megmentetted őt. Több gyógyitalod nincs.', names: [nameOf(lobby, v)]
        });
      }
      if (p.poison && g.witch.poison && validTarget(p.poison)) {
        g.witch.poison = false;
        g.night.poisoned = p.poison;
        addInfo(lobby, pid, {
          key: 'poison', title: 'Méregital', icon: '☠️',
          text: 'Megmérgezted őt. Több mérged nincs.', names: [nameOf(lobby, p.poison)]
        });
      }
      break;
    }

    case 'aim': {
      if (validTarget(p.target) && p.target !== pid) {
        g.hunterAim[pid] = p.target;
        addInfo(lobby, pid, {
          key: 'aim', title: 'Célra tartasz', icon: '🏹',
          text: 'Ha ma meghalsz, ő is veled tart:', names: [nameOf(lobby, p.target)]
        });
      } else {
        g.hunterAim[pid] = null;
        addInfo(lobby, pid, { key: 'skip', title: 'Leengedted a puskát', icon: '💤', text: 'Most senkit sem célzol meg.' });
      }
      break;
    }
  }
  st.done.push(pid);
}

function autoAction(lobby, st, pid) {
  const kind = actionKind(lobby, st, pid);
  if (kind === 'cupid') return applyNightAction(lobby, pid, {});
  if (kind === 'dg') return applyNightAction(lobby, pid, {});
  if (kind === 'drunkswap') return applyNightAction(lobby, pid, { center: rnd(3) });
  if (kind === 'protect') {
    const g = G(lobby);
    const pool = aliveIds(lobby).filter(id => id !== g.lastProtected);
    return applyNightAction(lobby, pid, { target: pick(pool) });
  }
  if (kind === 'kill') {
    const targets = aliveIds(lobby).filter(id => nightRoleOf(lobby, id) !== 'werewolf');
    return applyNightAction(lobby, pid, { target: pick(targets) });
  }
  return applyNightAction(lobby, pid, {});
}

function stepReady(lobby) {
  const st = lobby.steps[lobby.stepIndex];
  if (!st) return true;
  const elapsed = now() - st.startedAt;
  if (elapsed >= st.maxMs) return true;
  if (!st.actors.length) return elapsed >= st.emptyMs;
  if (elapsed < st.minMs) return false;
  if (!st.actors.every(a => st.done.includes(a))) return false;
  // A falka addig egyeztethet, amíg nem mutat mindenki ugyanarra — vitánál az időkorlát dönt.
  if (st.key === 'werewolf' && actionKind(lobby, st) === 'kill') {
    return new Set(st.actors.map(a => G(lobby).night.wolfVotes[a])).size <= 1;
  }
  return true;
}

function finishStep(lobby) {
  const st = lobby.steps[lobby.stepIndex];
  for (const pid of st.actors) if (!st.done.includes(pid)) autoAction(lobby, st, pid);

  // a farkasok szavazatából áldozat lesz, mielőtt a boszorkány felébred
  // Csendes éjjelen nem születik áldozat — különben a boszorkány hamis jelzést kapna,
  // és elpazarolná az egyetlen gyógyitalát olyasvalakire, aki amúgy sem halna meg.
  if (st.key === 'werewolf' && !isSafeNight(lobby)) resolveWolfVictim(lobby);

  lobby.stepIndex++;
  if (lobby.stepIndex >= lobby.steps.length) dawn(lobby);
  else beginStep(lobby);
}

function resolveWolfVictim(lobby) {
  const g = G(lobby);
  const counts = {};
  for (const t of Object.values(g.night.wolfVotes)) counts[t] = (counts[t] || 0) + 1;
  const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  if (!best.length) {
    const pool = aliveIds(lobby).filter(id => nightRoleOf(lobby, id) !== 'werewolf');
    g.night.victim = pick(pool);
    return;
  }
  const top = counts[best[0]];
  g.night.victim = pick(best.filter(id => counts[id] === top));
}

/* ------------------------------------------------------------ hajnal */

/**
 * Halállánc: a vadász magával viszi a célpontját, a szerelmes belehal a párja
 * halálába — és ezek egymást is kiválthatják. Fixpontig futtatjuk.
 */
function killChain(lobby, seed) {
  const g = G(lobby);
  const dead = new Set(seed.filter(id => id && isAlive(lobby, id)));
  for (let guard = 0; guard <= lobby.players.length + 2; guard++) {
    let changed = false;
    for (const id of [...dead]) {
      if (roleOf(lobby, id) === 'hunter') {
        const t = g.hunterAim[id];
        if (t && isAlive(lobby, t) && !dead.has(t)) { dead.add(t); changed = true; }
      }
      if (g.lovers && g.lovers.includes(id)) {
        const other = g.lovers.find(x => x !== id);
        if (other && isAlive(lobby, other) && !dead.has(other)) { dead.add(other); changed = true; }
      }
    }
    if (!changed) break;
  }
  return [...dead];
}

function applyDeaths(lobby, ids, causeOf) {
  const g = G(lobby);
  const out = [];
  for (const id of ids) {
    if (!g.alive[id]) continue;
    g.alive[id] = false;
    out.push({ id, name: nameOf(lobby, id), role: roleOf(lobby, id), cause: causeOf(id) });
  }
  return out;
}

function dawn(lobby) {
  const g = G(lobby);
  const n = g.night || {};
  const seed = [];

  // A farkasok áldozata háromféleképpen élheti túl: testőri pajzs, boszorkány itala,
  // vagy — egyetlen egyszer — a vén szívóssága. A méreg ezeken átüt.
  // Kis létszámnál (vagy ha a gazda így kérte) az első éjjel senki sem hal meg.
  g.lastDawnReason = null;
  if (isSafeNight(lobby)) {
    // Ez a végső zár: csendes éjjelen SEMMI nem ölhet — sem a falka, sem a méreg,
    // sem a rajtakapott leselkedés. Enélkül a hajnali üzenet önmagának mondana ellent.
    announce(lobby, '🌙 Az első éjszaka csendben telt — a falka még csak szimatolt.');
    g.lastDawnReason = 'firstNightSafe';
    n.victim = null;
    n.poisoned = null;
    n.peekCaught = null;
  }

  if (n.victim) {
    let saved = false;
    if (n.protectedId === n.victim) saved = true;
    else if (n.healed) saved = true;
    else if (nightRoleOf(lobby, n.victim) === 'elder' && !g.elderUsed) { g.elderUsed = true; saved = true; }
    if (!saved) seed.push(n.victim);
  }
  if (n.poisoned) seed.push(n.poisoned);
  // A leselkedésen rajtakapott kislányt semmi sem menti meg — a falka a helyszínen végez vele.
  if (n.peekCaught) seed.push(n.peekCaught);

  // Csendes éjjelen a pajzs sem „használódott el”: a testőr holnap is védheti ugyanazt.
  g.lastProtected = isSafeNight(lobby) ? null : (n.protectedId || null);

  const direct = new Set(seed);
  const all = killChain(lobby, seed);
  const deaths = applyDeaths(lobby, all, id =>
    direct.has(id)
      ? (id === n.peekCaught ? 'leselkedés' : id === n.poisoned ? 'méreg' : 'vérfarkasok')
      : (g.lovers && g.lovers.includes(id) ? 'szerelem' : 'vadász'));

  g.lastDeaths = deaths;

  rollAnomaly(lobby);

  if (!deaths.length) {
    announce(lobby, '☀️ Hajnalodik — és csodák csodája, mindenki életben van!');
  } else {
    announce(lobby, '☀️ Hajnalodik. ' + deaths.map(d => d.name + ' (' + ROLES[d.role].name + ')').join(', ') + ' nem érte meg a reggelt.');
  }

  if (checkEnd(lobby, 'dawn')) return;
  startDay(lobby);
}

/**
 * Véletlen éjszakai észlelés: valaki nem tudott aludni, és meglátott valakit kiosonni.
 * Négyből háromszor tényleg farkast lát — de sosem tudhatja biztosan, hogy nem álmodta-e.
 */
function rollAnomaly(lobby) {
  const g = G(lobby);
  const chance = clamp(lobby.settings.anomalyChance | 0, 0, 60);
  if (!chance || rnd(100) >= chance) return;

  const wolves = aliveNightWolves(lobby);
  if (!wolves.length) return;
  const witnesses = aliveIds(lobby).filter(id => nightRoleOf(lobby, id) !== 'werewolf');
  const witness = pick(witnesses);
  if (!witness) return;

  const truthful = rnd(4) > 0;                       // 75% eséllyel igazi farkas
  const pool = truthful ? wolves : aliveIds(lobby).filter(id => id !== witness && !wolves.includes(id));
  const seen = pick(pool.length ? pool : wolves);
  if (!seen) return;

  g.anomalies = (g.anomalies || []).concat({ night: g.nightNo, witness, seen, truthful });
  addInfo(lobby, witness, {
    key: 'anomaly', title: 'Nem jött álom a szemedre', icon: '🌙',
    text: 'Az ablakból láttad, ahogy valaki kioson a sötétbe. Csak egy pillanat volt — lehet, hogy csak álmodtad:',
    names: [nameOf(lobby, seen)]
  });
}

/**
 * Az ítélet külön képernyőt kap. Enélkül a szavazás eredménye egyetlen chat-sorban
 * villanna fel, és a játék azonnal éjszakába fordulna — az akasztott játékos pedig
 * észre sem venné, hogy meghalt.
 */
function startLynchReport(lobby) {
  lobby.phase = 'lynch';
  lobby.deadline = now() + clamp(lobby.settings.lynchSec | 0, 4, 60) * 1000;
}

function startDay(lobby) {
  lobby.phase = 'day';
  lobby.deadline = now() + lobby.settings.daySec * 1000;
}

function startVote(lobby) {
  lobby.phase = 'vote';
  lobby.votes = {};
  lobby.deadline = now() + lobby.settings.voteSec * 1000;
  announce(lobby, '🗳️ Szavazás: kit küldjön a falu akasztófára?');
}

function resolveVote(lobby) {
  const g = G(lobby);
  const living = aliveIds(lobby);
  const counts = {};
  living.forEach(id => { counts[id] = 0; });
  for (const voter of living) {
    const t = lobby.votes[voter];
    if (t && counts[t] != null) counts[t]++;
  }

  // Csak az kerül akasztófára, aki EGYEDÜL kapta a legtöbb szavazatot.
  // Holtversenynél a falu nem tudott dönteni: ma senki sem hal meg.
  const max = Math.max(0, ...living.map(id => counts[id]));
  const top = max > 0 ? living.filter(id => counts[id] === max) : [];
  const tie = top.length > 1;
  const lynched = top.length === 1 ? [top[0]] : [];
  const abstained = living.filter(id => lobby.votes[id] === ABSTAIN).length;

  const direct = new Set(lynched);
  const deaths = applyDeaths(lobby, killChain(lobby, lynched), id =>
    direct.has(id) ? 'akasztás'
      : (g.lovers && g.lovers.includes(id) ? 'szerelem' : 'vadász'));

  g.lastVote = { counts, votes: Object.assign({}, lobby.votes), deaths, tie, top: top.slice(), abstained };

  // A tímár csak akkor nyer, ha a FALU akasztja fel — ilyenkor a játék azonnal véget ér.
  const tanner = lynched.find(id => roleOf(lobby, id) === 'tanner');
  if (tanner) {
    announce(lobby, '💀 ' + deaths.map(d => d.name + ' (' + ROLES[d.role].name + ')').join(', ') + ' meghalt.');
    lobby.phase = 'result';
    lobby.deadline = 0;
    lobby.result = buildResult(lobby, {
      headline: '🪢 A tímár győzött — egyedül!',
      explain: 'A falu pont azt akasztotta fel, aki erre vágyott. A tímár célt ért, és rajta kívül mindenki veszített.',
      winners: [tanner]
    });
    announce(lobby, '🪢 A tímár győzött — egyedül!');
    return;
  }

  if (!deaths.length) {
    announce(lobby, tie
      ? '⚖️ Szavazategyenlőség — a falu nem tudott dönteni, ma senki sem kerül akasztófára. ('
        + top.map(id => nameOf(lobby, id)).join(' és ') + ' holtversenyben.)'
      : abstained === living.length
        ? '🤐 Mindenki tartózkodott — a falu ma nem akasztott senkit.'
        : '🤷 Nem született döntés — a falu ma nem akasztott senkit.');
  } else {
    announce(lobby, '💀 ' + deaths.map(d => d.name + ' (' + ROLES[d.role].name + ')').join(', ') + ' meghalt.');
  }

  if (checkEnd(lobby, 'vote')) return;
  startLynchReport(lobby);
}

/* ------------------------------------------------------- győzelemvizsgálat */

/** @returns {null | {headline, explain, winners}} */
function evaluate(lobby, when) {
  const g = G(lobby);
  const living = aliveIds(lobby);
  const wolves = living.filter(id => roleOf(lobby, id) === 'werewolf');
  const others = living.filter(id => roleOf(lobby, id) !== 'werewolf');

  // Vegyes párú szerelmesek: csak ők ketten maradtak
  if (g.lovers && g.lovers.length === 2) {
    const [a, b] = g.lovers;
    const mixed = roleOf(lobby, a) !== roleOf(lobby, b) &&
      (roleOf(lobby, a) === 'werewolf' || roleOf(lobby, b) === 'werewolf');
    if (mixed && living.length === 2 && living.includes(a) && living.includes(b)) {
      return {
        headline: '💘 A szerelmesek győztek!',
        explain: 'Ámor nyila erősebb volt a falunál és a falkánál is: ketten maradtak, és csak egymáshoz tartoznak.',
        winners: [a, b]
      };
    }
  }

  if (!living.length) {
    return { headline: '💀 A falu kihalt.', explain: 'Nem maradt senki életben — mindenki veszített.', winners: [] };
  }

  const teamIds = t => lobby.players.filter(p => teamOfRole(roleOf(lobby, p.id)) === t).map(p => p.id);

  if (!wolves.length) {
    // Az indoklás igazodjon ahhoz, hogyan fogyott el a falka — akasztás nélkül is
    // eltűnhetnek (éjjeli haláleset, vadász golyója, lapcsere).
    const how = when === 'vote'
      ? 'Az utolsó vérfarkas is akasztófára került.'
      : 'A falka utolsó tagja is odaveszett az éjszakában.';
    return {
      headline: '🏡 A falu győzött!',
      explain: how + ' A falu végre nyugodtan alhat.'
        + (teamIds('wolf').length > wolves.length ? ' A csatlós hiába próbálta menteni őket.' : ''),
      winners: teamIds('village')
    };
  }

  if (wolves.length >= others.length) {
    return {
      headline: '🐺 A vérfarkasok győztek!',
      explain: 'Annyian maradtak, mint a falusiak — innen már nincs visszaút, a falka átveszi a falut.'
        + (teamIds('wolf').length > wolves.length ? ' A csatlós is velük ünnepel.' : ''),
      winners: teamIds('wolf')
    };
  }
  return null;
}

function buildResult(lobby, out) {
  const g = G(lobby);
  return {
    headline: out.headline,
    explain: out.explain,
    winners: out.winners,
    nights: g.nightNo,
    lovers: g.lovers,
    log: g.log,
    reveal: lobby.players.map(p => ({
      slot: p.id,
      label: p.name,
      start: (g.startCards || {})[p.id] || null,
      card: cardOf(lobby, p.id),
      role: roleOf(lobby, p.id),
      alive: !!g.alive[p.id],
      winner: out.winners.includes(p.id),
      lover: !!(g.lovers && g.lovers.includes(p.id))
    })),
    center: (g.center || []).map((r, i) => ({ label: CENTER_LABELS[i], start: (g.startCenter || [])[i], role: r })),
    dg: g.dg,
    swaps: (g.swapLog || []).map(x => ({
      night: x.night, a: slotLabel(lobby, x.a), b: slotLabel(lobby, x.b)
    }))
  };
}

function checkEnd(lobby, when) {
  const out = evaluate(lobby, when);
  if (!out) return false;
  lobby.phase = 'result';
  lobby.deadline = 0;
  lobby.result = buildResult(lobby, out);
  announce(lobby, out.headline);
  return true;
}

/* ============================================================ MÓD-INTERFÉSZ */

function tick(lobby, t) {
  let changed = false;
  if (lobby.phase === 'reveal') {
    const all = lobby.players.length > 0 && lobby.players.every(p => p.ready || !p.connected);
    if (all || t > lobby.deadline) { startNight(lobby); changed = true; }
  } else if (lobby.phase === 'night') {
    while (lobby.phase === 'night' && stepReady(lobby)) { finishStep(lobby); changed = true; }
  } else if (lobby.phase === 'day') {
    if (t > lobby.deadline) { startVote(lobby); changed = true; }
  } else if (lobby.phase === 'vote') {
    const living = alivePlayers(lobby);
    const all = living.every(p => lobby.votes[p.id] != null || !p.connected);
    if (all || t > lobby.deadline) { resolveVote(lobby); changed = true; }
  } else if (lobby.phase === 'lynch') {
    if (t > lobby.deadline) { startNight(lobby); changed = true; }
  }
  return changed;
}

function view(lobby, pid, v) {
  const g = lobby.g || {};
  v.info = lobby.info[pid] || [];
  if (!g.role) return;

  v.myRole = g.role[pid] || null;
  v.alive = !!g.alive[pid];
  v.nightNo = g.nightNo;
  v.lastDeaths = g.lastDeaths || [];
  v.lastDawnReason = g.lastDawnReason || null;
  v.lovers = g.lovers && g.lovers.includes(pid) ? g.lovers : null;

  // élők és holtak — a szellemek mindenki szerepét látják
  v.roster = lobby.players.map(p => ({
    id: p.id,
    name: p.name,
    alive: !!g.alive[p.id],
    connected: p.connected,
    // halott vagy — vagy ő halott: a szerep nyilvános
    role: (!g.alive[pid] || !g.alive[p.id]) ? g.role[p.id] : null
  }));

  if (lobby.phase === 'night') {
    const st = lobby.steps[lobby.stepIndex];
    if (st) {
      v.step = {
        key: st.key, title: st.title, text: st.text,
        index: lobby.stepIndex + 1, total: lobby.steps.length
      };
      v.deadline = st.startedAt + st.maxMs;
      v.acting = st.actors.includes(pid);
      v.actionDone = st.done.includes(pid);
      // A farkasok a lépés végéig átmutathatnak, ezért nekik a választás után is marad a felület.
      const redo = st.key === 'werewolf' && actionKind(lobby, st, pid) === 'kill';
      v.action = v.acting && (!v.actionDone || redo) ? actionSpec(lobby, st, pid) : null;
    }
  }
  if (lobby.phase === 'vote') {
    v.myVote = lobby.votes[pid] || null;
    if (lobby.settings.openVoting) v.openVotes = Object.assign({}, lobby.votes);
  }
  if (lobby.phase === 'lynch') {
    const lv = g.lastVote || {};
    v.lynch = {
      deaths: lv.deaths || [],
      tie: !!lv.tie,
      top: (lv.top || []).map(id => nameOf(lobby, id)),
      abstained: lv.abstained || 0,
      voters: alivePlayers(lobby).length + (lv.deaths || []).length
    };
  }
  if (lobby.phase === 'result') v.result = lobby.result;
}

function action(lobby, p, type, payload, isHost) {
  switch (type) {
    case 'setClassic': {
      if (!isHost) return 'Csak a szobagazda állíthatja be a szerepeket.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem módosítható.';
      const s = lobby.settings;
      if (payload.wolves != null) s.wolves = clamp(Math.round(+payload.wolves) || 1, 1, 6);
      if (payload.role && SPECIALS.includes(payload.role)) {
        s.roles = Object.assign({}, s.roles);
        s.roles[payload.role] = !!payload.on;
      }
      s.custom = true;
      return null;
    }

    case 'setSettings': {
      if (!isHost) return 'Csak a szobagazda módosíthatja a beállításokat.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem módosítható.';
      const s = lobby.settings;
      if (payload.daySec != null) s.daySec = clamp(Math.round(+payload.daySec) || 240, 30, 1800);
      if (payload.voteSec != null) s.voteSec = clamp(Math.round(+payload.voteSec) || 90, 15, 600);
      if (payload.lynchSec != null) s.lynchSec = clamp(Math.round(+payload.lynchSec) || 14, 4, 60);
      if (payload.nightMaxSec != null) s.nightMaxSec = clamp(Math.round(+payload.nightMaxSec) || 40, 10, 180);
      if (payload.nightMinSec != null) s.nightMinSec = clamp(Math.round(+payload.nightMinSec) || 10, 3, 60);
      if (s.nightMinSec > s.nightMaxSec - 3) s.nightMinSec = Math.max(3, s.nightMaxSec - 3);
      if (payload.fairTiming != null) s.fairTiming = !!payload.fairTiming;
      if (payload.peekRisk != null) s.peekRisk = clamp(Math.round(+payload.peekRisk) || 0, 0, 90);
      if (payload.peekPenalty != null) s.peekPenalty = payload.peekPenalty === 'death' ? 'death' : 'reveal';
      if (payload.openVoting != null) s.openVoting = !!payload.openVoting;
      if (payload.firstNightSafe != null) { s.firstNightSafe = !!payload.firstNightSafe; s.safeTouched = true; }
      if (payload.anomalyChance != null) s.anomalyChance = clamp(Math.round(+payload.anomalyChance) || 0, 0, 60);
      return null;
    }

    case 'start': {
      if (!isHost) return 'Csak a szobagazda indíthatja a játékot.';
      if (lobby.phase !== 'lobby') return 'A játék már elindult.';
      if (lobby.players.length < meta.minPlayers) {
        return 'Legalább ' + meta.minPlayers + ' játékos kell ehhez a módhoz (7 fő fölött az igazi).';
      }
      const e = validateSetup(lobby.settings, lobby.players.length);
      if (e) return e;
      startGame(lobby);
      return null;
    }

    case 'ready':
      if (lobby.phase !== 'reveal') return null;
      p.ready = true;
      return null;

    case 'night':
      if (lobby.phase !== 'night') return null;
      applyNightAction(lobby, p.id, payload);
      return null;

    case 'skipLynch':
      if (!isHost) return 'Csak a szobagazda léphet tovább.';
      if (lobby.phase !== 'lynch') return null;
      startNight(lobby);
      return null;

    case 'startVote':
      if (!isHost) return 'Csak a szobagazda zárhatja le a vitát.';
      if (lobby.phase !== 'day') return null;
      startVote(lobby);
      return null;

    case 'vote': {
      if (lobby.phase !== 'vote') return null;
      if (!isAlive(lobby, p.id)) return 'A holtak nem szavazhatnak.';
      // Tartózkodás: ha nincs elég információd, nem kell vaktában akasztanod.
      if (payload.skip) { lobby.votes[p.id] = ABSTAIN; return null; }
      const t = payload.target;
      if (t === p.id) return 'Magadra nem szavazhatsz.';
      if (!isAlive(lobby, t)) return 'Csak élő játékosra szavazhatsz.';
      lobby.votes[p.id] = t;
      return null;
    }

    default:
      return undefined;
  }
}

/** Éjjel csend van; a holtak néma szellemek. */
function chatAllowed(lobby, p) {
  if (lobby.phase === 'night' || lobby.phase === 'reveal') return false;
  if (lobby.g && lobby.g.alive && lobby.g.alive[p.id] === false) return false;
  return true;
}

module.exports = {
  meta, ROLES, defaultSettings, suggest, onRoster, tick, view, action,
  reset: resetToLobby,
  chatAllowed,
  /* tesztelhetőség */
  _internal: { evaluate, killChain, resolveWolfVictim, startGame, startNight, dawn, resolveVote, G,
               beginStep, finishStep, stepReady, applyNightAction, computeActors, actionKind,
               buildSteps, roleOf, cardOf, nightRoleOf, startDay, startVote }
};
