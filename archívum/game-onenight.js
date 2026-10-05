'use strict';
/**
 * JÁTÉKMÓD: „Egy éjszaka" (One Night Ultimate Werewolf).
 * Egyetlen éjszaka, egyetlen szavazás, nincs éjjeli gyilkosság.
 * A lapok az éjszaka során gazdát cserélhetnek — reggelre nem tudod, ki vagy.
 */
const WW = require('./public/roles.js');
const { ROLES, NIGHT_STEPS, CENTER_LABELS, teamOfRole, suggestRoles, validateSelection } = WW;
const { now, rid, rnd, clamp, shuffle, nameOf } = require('./util.js');

const CENTER_SLOTS = ['c0', 'c1', 'c2'];

function slotLabel(lobby, slot) {
  const idx = CENTER_SLOTS.indexOf(slot);
  if (idx >= 0) return CENTER_LABELS[idx];
  const p = lobby.players.find(x => x.id === slot);
  return p ? p.name : '???';
}

/* -------------------------------------------------------- játék indítása */

function effRole(lobby, pid) {
  const r = (lobby.startRole || {})[pid];
  if (r === 'doppelganger') return lobby.dg && lobby.dg.copied ? lobby.dg.copied : null;
  return r;
}

function buildSteps(lobby) {
  const sel = lobby.settings.selected;
  return NIGHT_STEPS.filter(s => sel.includes(s.role)).map(s => ({
    key: s.key, title: s.title, text: s.text,
    actors: [], done: [], startedAt: 0, minMs: 0, maxMs: 0, emptyMs: 0
  }));
}

function startGame(lobby) {
  const deck = shuffle(lobby.settings.selected.slice());
  lobby.startRole = {};
  lobby.cards = {};
  lobby.info = {};
  lobby.swapLog = [];
  lobby.dg = null;
  lobby.votes = {};
  lobby.result = null;
  lobby.round++;

  lobby.players.forEach((p, i) => {
    p.ready = false;
    lobby.startRole[p.id] = deck[i];
    lobby.cards[p.id] = deck[i];
    lobby.info[p.id] = [];
  });
  const n = lobby.players.length;
  CENTER_SLOTS.forEach((s, i) => { lobby.cards[s] = deck[n + i]; });
  lobby.startCards = Object.assign({}, lobby.cards);

  lobby.steps = buildSteps(lobby);
  lobby.stepIndex = -1;
  lobby.phase = 'reveal';
  lobby.deadline = now() + 90000;
}

function startNight(lobby) {
  lobby.phase = 'night';
  lobby.players.forEach(p => { p.ready = false; });
  lobby.stepIndex = 0;
  if (!lobby.steps.length) return startDay(lobby);
  beginStep(lobby);
}

function computeActors(lobby, key) {
  const ids = lobby.players.map(p => p.id);
  const byStart = role => ids.filter(id => lobby.startRole[id] === role);
  const byEff = role => ids.filter(id => effRole(lobby, id) === role);
  switch (key) {
    case 'doppelganger': return byStart('doppelganger');
    case 'dg-action': {
      if (!lobby.dg) return [];
      return ['seer', 'robber', 'troublemaker', 'drunk'].includes(lobby.dg.copied) ? [lobby.dg.pid] : [];
    }
    case 'werewolf': return byEff('werewolf');
    case 'minion': return byEff('minion');
    case 'mason': return byEff('mason');
    case 'insomniac': return byStart('insomniac');
    case 'dg-insomniac': return lobby.dg && lobby.dg.copied === 'insomniac' ? [lobby.dg.pid] : [];
    default: return byStart(key); // seer, robber, troublemaker, drunk
  }
}

function beginStep(lobby) {
  const st = lobby.steps[lobby.stepIndex];
  st.startedAt = now();
  st.done = [];
  st.actors = computeActors(lobby, st.key);

  const minMs = lobby.settings.nightMinSec * 1000;
  const maxMs = Math.max(minMs + 3000, lobby.settings.nightMaxSec * 1000);
  // A minimum kicsit véletlenszerű, hogy a lépések hossza ne áruljon el semmit.
  st.minMs = lobby.settings.fairTiming ? minMs + rnd(3500) : 1500;
  st.maxMs = maxMs;
  st.emptyMs = lobby.settings.fairTiming
    ? st.minMs + rnd(Math.max(1, maxMs - st.minMs))
    : st.minMs + rnd(2500);

  // Azonnal megszerezhető információk (felismerős szerepek)
  for (const pid of st.actors) grantStepInfo(lobby, st, pid);
  lobby.deadline = st.startedAt + st.maxMs;
}

function grantStepInfo(lobby, st, pid) {
  const add = e => lobby.info[pid].push(e);
  const ids = lobby.players.map(p => p.id);

  if (st.key === 'werewolf') {
    const wolves = ids.filter(id => id !== pid && effRole(lobby, id) === 'werewolf');
    if (wolves.length) {
      add({
        key: 'werewolf', title: 'Vérfarkas társak', icon: '🐺',
        text: 'Rajtad kívül ők a vérfarkasok:',
        cards: wolves.map(id => ({ label: nameOf(lobby, id), role: 'werewolf' }))
      });
    } else {
      add({
        key: 'werewolf', title: 'Magányos farkas', icon: '🐺',
        text: lobby.settings.loneWolfPeek === false
          ? 'Egyedül vagy vérfarkas a játékosok között — a másik farkaslap középen lapul.'
          : 'Egyedül vagy vérfarkas a játékosok között. Megnézhetsz egy középső lapot.',
        cards: []
      });
    }
  }

  if (st.key === 'minion') {
    const wolves = ids.filter(id => effRole(lobby, id) === 'werewolf');
    add({
      key: 'minion', title: 'A gazdáid', icon: '😈',
      text: wolves.length ? 'Ők a vérfarkasok (ők nem tudják, ki vagy):'
        : 'Egyetlen játékos sem vérfarkas! Mindkét farkaslap középen lapul. Akkor nyersz, ha rajtad kívül bárki meghal.',
      cards: wolves.map(id => ({ label: nameOf(lobby, id), role: 'werewolf' }))
    });
  }

  if (st.key === 'mason') {
    const others = ids.filter(id => id !== pid && effRole(lobby, id) === 'mason');
    add({
      key: 'mason', title: 'Szabadkőművesek', icon: '🧱',
      text: others.length ? 'A szövetséges társad:' : 'Egyedül vagy — a másik szabadkőműves lapja középen van.',
      cards: others.map(id => ({ label: nameOf(lobby, id), role: 'mason' }))
    });
  }

  if (st.key === 'insomniac' || st.key === 'dg-insomniac') {
    const role = lobby.cards[pid];
    const changed = role !== lobby.startRole[pid];
    add({
      key: 'insomniac', title: 'Hajnal előtt', icon: '🦉',
      text: changed ? 'A lapod megváltozott! Most ez vagy:' : 'A lapod érintetlen. Még mindig ez vagy:',
      cards: [{ label: 'A te lapod', role }]
    });
  }
}

/* ------------------------------------------------------- éjszakai akciók */

function actionKind(lobby, st, pid) {
  switch (st.key) {
    case 'doppelganger': return 'dg';
    case 'dg-action': return lobby.dg ? lobby.dg.copied : 'ack';
    case 'werewolf': {
      const others = lobby.players.filter(p => p.id !== pid && effRole(lobby, p.id) === 'werewolf');
      // A szabálykönyv szerint a magányos farkas középlap-nézése opcionális variáns.
      if (others.length) return 'ack';
      return lobby.settings.loneWolfPeek === false ? 'ack' : 'wolf-center';
    }
    case 'minion':
    case 'mason':
    case 'insomniac':
    case 'dg-insomniac': return 'ack';
    default: return st.key; // seer | robber | troublemaker | drunk
  }
}

function actionSpec(lobby, st, pid) {
  const kind = actionKind(lobby, st, pid);
  const spec = { kind, stepKey: st.key };
  if (st.key === 'dg-action') spec.copied = lobby.dg ? lobby.dg.copied : null;
  return spec;
}

function doSwap(lobby, a, b, by) {
  const t = lobby.cards[a];
  lobby.cards[a] = lobby.cards[b];
  lobby.cards[b] = t;
  lobby.swapLog.push({ a, b, by });
}

function applyNightAction(lobby, pid, payload) {
  const st = lobby.steps[lobby.stepIndex];
  if (!st || !st.actors.includes(pid) || st.done.includes(pid)) return;
  const kind = actionKind(lobby, st, pid);
  const add = e => lobby.info[pid].push(e);
  const p = payload || {};
  const isPlayer = id => id && id !== pid && lobby.players.some(x => x.id === id);
  const ci = v => (Number.isInteger(v) && v >= 0 && v <= 2 ? v : -1);

  switch (kind) {
    case 'ack':
      break;

    case 'dg': {
      let target = p.target;
      if (!isPlayer(target)) target = randomOther(lobby, pid);
      if (!target) break;
      const role = lobby.cards[target];
      lobby.dg = { pid, copied: role, target };
      add({
        key: 'dg', title: 'Alakváltó', icon: '🎭',
        text: nameOf(lobby, target) + ' lapja — mostantól ez vagy te is:',
        cards: [{ label: nameOf(lobby, target), role }]
      });
      break;
    }

    case 'wolf-center': {
      const i = ci(p.center);
      if (p.skip || i < 0) {
        add({ key: 'skip', title: 'Kihagytad', icon: '💤', text: 'Nem néztél meg középső lapot.', cards: [] });
      } else {
        add({
          key: 'wolf-center', title: 'Középső lap', icon: '🐺',
          text: 'Magányos farkasként megnézted:',
          cards: [{ label: CENTER_LABELS[i], role: lobby.cards[CENTER_SLOTS[i]] }]
        });
      }
      break;
    }

    case 'seer': {
      if (p.mode === 'player' && isPlayer(p.target)) {
        add({
          key: 'seer', title: 'Látomás', icon: '🔮',
          text: nameOf(lobby, p.target) + ' lapja:',
          cards: [{ label: nameOf(lobby, p.target), role: lobby.cards[p.target] }]
        });
      } else if (p.mode === 'center' && Array.isArray(p.targets)) {
        const idxs = [...new Set(p.targets.map(ci).filter(i => i >= 0))].slice(0, 2);
        if (idxs.length === 2) {
          add({
            key: 'seer', title: 'Látomás', icon: '🔮',
            text: 'A középső lapokból kettő:',
            cards: idxs.map(i => ({ label: CENTER_LABELS[i], role: lobby.cards[CENTER_SLOTS[i]] }))
          });
        } else {
          add({ key: 'skip', title: 'Kihagytad', icon: '💤', text: 'Nem néztél meg lapot.', cards: [] });
        }
      } else {
        add({ key: 'skip', title: 'Kihagytad', icon: '💤', text: 'Nem néztél meg lapot.', cards: [] });
      }
      break;
    }

    case 'robber': {
      if (isPlayer(p.target)) {
        doSwap(lobby, pid, p.target, st.key === 'dg-action' ? 'dg-robber' : 'robber');
        add({
          key: 'robber', title: 'Rablás', icon: '🥷',
          text: nameOf(lobby, p.target) + ' lapját loptad el. Mostantól ez vagy:',
          cards: [{ label: 'Az új lapod', role: lobby.cards[pid] }]
        });
      } else {
        add({ key: 'skip', title: 'Kihagytad', icon: '💤', text: 'Nem raboltál lapot, maradtál, aki voltál.', cards: [] });
      }
      break;
    }

    case 'troublemaker': {
      const t = Array.isArray(p.targets) ? [...new Set(p.targets)].filter(isPlayer) : [];
      if (t.length === 2) {
        doSwap(lobby, t[0], t[1], st.key === 'dg-action' ? 'dg-troublemaker' : 'troublemaker');
        add({
          key: 'troublemaker', title: 'Bajkeverés', icon: '🃏',
          text: 'Megcserélted ' + nameOf(lobby, t[0]) + ' és ' + nameOf(lobby, t[1]) + ' lapját. Hogy mire, azt te sem tudod.',
          cards: []
        });
      } else {
        add({ key: 'skip', title: 'Kihagytad', icon: '💤', text: 'Nem cseréltél meg senkit.', cards: [] });
      }
      break;
    }

    case 'drunk': {
      let i = ci(p.center);
      if (i < 0) i = rnd(3);
      doSwap(lobby, pid, CENTER_SLOTS[i], st.key === 'dg-action' ? 'dg-drunk' : 'drunk');
      add({
        key: 'drunk', title: 'Részeg csere', icon: '🍺',
        text: 'Elcserélted a lapodat a(z) „' + CENTER_LABELS[i] + '”-ra. Fogalmad sincs, mi lettél.',
        cards: []
      });
      break;
    }

    default:
      break;
  }
  st.done.push(pid);
}

function randomOther(lobby, pid) {
  const others = lobby.players.filter(p => p.id !== pid).map(p => p.id);
  return others.length ? others[rnd(others.length)] : null;
}

function autoAction(lobby, st, pid) {
  const kind = actionKind(lobby, st, pid);
  if (kind === 'dg') return applyNightAction(lobby, pid, { target: randomOther(lobby, pid) });
  if (kind === 'drunk') return applyNightAction(lobby, pid, { center: rnd(3) });
  return applyNightAction(lobby, pid, { skip: true });
}

function stepReady(lobby) {
  const st = lobby.steps[lobby.stepIndex];
  if (!st) return true;
  const elapsed = now() - st.startedAt;
  if (elapsed >= st.maxMs) return true;
  if (!st.actors.length) return elapsed >= st.emptyMs;
  if (elapsed < st.minMs) return false;
  return st.actors.every(a => st.done.includes(a));
}

function finishStep(lobby) {
  const st = lobby.steps[lobby.stepIndex];
  for (const pid of st.actors) if (!st.done.includes(pid)) autoAction(lobby, st, pid);
  lobby.stepIndex++;
  if (lobby.stepIndex >= lobby.steps.length) startDay(lobby);
  else beginStep(lobby);
}

/* --------------------------------------------------------- nappal / szavazás */

function startDay(lobby) {
  lobby.phase = 'day';
  lobby.deadline = now() + lobby.settings.daySec * 1000;
  lobby.chat.push({ id: rid(4), sys: true, text: '☀️ Megvirradt. Beszéljétek meg, mi történt az éjjel!', at: now() });
}

function startVote(lobby) {
  lobby.phase = 'vote';
  lobby.votes = {};
  lobby.deadline = now() + lobby.settings.voteSec * 1000;
  lobby.chat.push({ id: rid(4), sys: true, text: '🗳️ Szavazás! Mutass rá arra, akit fel akarsz akasztani.', at: now() });
}

function finalRoleOf(lobby, pid) {
  const c = lobby.cards[pid];
  if (c === 'doppelganger') return lobby.dg && lobby.dg.copied ? lobby.dg.copied : 'villager';
  return c;
}

/**
 * Tiszta függvény: ki hal meg a szavazás után.
 * A legtöbb szavazatot kapó(k) halnak meg; ha viszont mindenki legfeljebb egy
 * szavazatot kapott, senki sem hal meg. A vadász magával viszi azt, akire
 * szavazott — ez láncolódhat is (vadász vadászt húz le).
 */
function computeDeaths(ids, counts, votes, roleOf) {
  const max = Math.max(0, ...ids.map(id => counts[id] || 0));
  const deaths = new Set();
  if (max >= 2) ids.filter(id => (counts[id] || 0) === max).forEach(id => deaths.add(id));

  for (let guard = 0; guard <= ids.length; guard++) {
    let changed = false;
    for (const id of [...deaths]) {
      if (roleOf(id) !== 'hunter') continue;
      const t = votes[id];
      if (t && ids.includes(t) && !deaths.has(t)) { deaths.add(t); changed = true; }
    }
    if (!changed) break;
  }
  return [...deaths];
}

/**
 * Tiszta függvény: ki nyert. Az eredeti játékszabályok szerint.
 * @param ids     minden játékos azonosítója
 * @param roleOf  id -> a reggeli (végső) szerep
 * @param dead    a felakasztott játékosok azonosítói
 */
function decideOutcome(ids, roleOf, dead) {
  const teamOf = id => teamOfRole(roleOf(id));
  const wolvesInPlay = ids.filter(id => roleOf(id) === 'werewolf');
  const minionsInPlay = ids.filter(id => roleOf(id) === 'minion');
  const deadWolf = dead.some(id => roleOf(id) === 'werewolf');
  const deadTanners = dead.filter(id => roleOf(id) === 'tanner');

  const winners = new Set();
  let headline, explain;
  deadTanners.forEach(id => winners.add(id));

  if (deadWolf) {
    ids.filter(id => teamOf(id) === 'village').forEach(id => winners.add(id));
    headline = '🏡 A falu győzött!';
    explain = 'Legalább egy vérfarkas lógott hajnalban az akasztófán.'
      + (deadTanners.length ? ' A tímár is elérte a célját, így ő is nyert.' : '');
  } else if (deadTanners.length) {
    headline = '🪢 A tímár győzött — egyedül!';
    explain = 'A falu a tímárt akasztotta fel, farkast viszont nem. Így sem a falusiak, sem a farkasok nem nyertek.';
  } else if (wolvesInPlay.length) {
    ids.filter(id => teamOf(id) === 'wolf').forEach(id => winners.add(id));
    headline = '🐺 A vérfarkasok győztek!';
    explain = 'Egyetlen vérfarkas sem került akasztófára.';
  } else if (dead.length === 0) {
    ids.filter(id => teamOf(id) === 'village').forEach(id => winners.add(id));
    headline = '🏡 A falu győzött!';
    explain = 'Nem volt vérfarkas a játékosok között — mindkét farkaslap középen lapult —, és senkit sem akasztottatok fel. Pontosan ez volt a helyes húzás.';
  } else {
    const nonMinionDead = dead.some(id => roleOf(id) !== 'minion');
    if (minionsInPlay.length && nonMinionDead) {
      minionsInPlay.forEach(id => winners.add(id));
      headline = '😈 A csatlós győzött!';
      explain = 'Nem volt vérfarkas a játékosok között, a falu mégis ártatlant akasztott — a csatlós egyedül vitte el a győzelmet.';
    } else if (minionsInPlay.length) {
      // Szabálykönyv: „Ha csatlósként kizárólag te halsz meg, te és a falusiak is veszítenek.”
      headline = '💀 Mindenki veszített!';
      explain = 'Nem volt vérfarkas a játékosok között, és egyedül a csatlós került akasztófára. '
        + 'A falu ártatlan vért ontott, a csatlós pedig nem érte el a célját — így senki sem nyert.';
    } else {
      headline = '💀 Mindenki veszített!';
      explain = 'Nem volt vérfarkas a játékosok között, mégis ártatlan vért ontottatok. Ilyenkor senki sem nyer.';
    }
  }
  return { winners: [...winners], headline, explain };
}

function resolveVote(lobby) {
  const ids = lobby.players.map(p => p.id);
  const counts = {};
  ids.forEach(id => { counts[id] = 0; });
  for (const voter of ids) {
    const t = lobby.votes[voter];
    if (t && counts[t] != null) counts[t]++;
  }

  const dead = computeDeaths(ids, counts, lobby.votes, id => finalRoleOf(lobby, id));
  const deaths = new Set(dead);
  const outcome = decideOutcome(ids, id => finalRoleOf(lobby, id), dead);
  const { headline, explain } = outcome;
  const winners = new Set(outcome.winners);

  const revealOrder = ids.concat(CENTER_SLOTS);
  lobby.result = {
    deaths: dead,
    counts,
    votes: Object.assign({}, lobby.votes),
    winners: [...winners],
    headline,
    explain,
    dg: lobby.dg,
    swapLog: lobby.swapLog.map(s => ({
      a: s.a, b: s.b, by: s.by,
      aLabel: slotLabel(lobby, s.a), bLabel: slotLabel(lobby, s.b)
    })),
    reveal: revealOrder.map(slot => ({
      slot,
      label: slotLabel(lobby, slot),
      isCenter: CENTER_SLOTS.includes(slot),
      start: lobby.startCards[slot],
      final: lobby.cards[slot],
      effective: CENTER_SLOTS.includes(slot) ? lobby.cards[slot] : finalRoleOf(lobby, slot),
      dead: deaths.has(slot),
      winner: winners.has(slot)
    }))
  };
  lobby.phase = 'result';
  lobby.deadline = 0;
  lobby.chat.push({ id: rid(4), sys: true, text: headline, at: now() });
}

function resetToLobby(lobby) {
  lobby.phase = 'lobby';
  lobby.deadline = 0;
  lobby.steps = [];
  lobby.stepIndex = -1;
  lobby.votes = {};
  lobby.result = null;
  lobby.info = {};
  lobby.startRole = {};
  lobby.cards = {};
  lobby.startCards = {};
  lobby.swapLog = [];
  lobby.dg = null;
  lobby.players.forEach(p => { p.ready = false; });
}

/* ============================================================ MÓD-INTERFÉSZ */

const meta = {
  key: 'onenight',
  name: 'Egy éjszaka',
  tagline: 'A doboz eredeti játéka, mind a 12 karakterrel. Egy éjszaka, egy szavazás, semmi halál éjjel — reggelre az sem biztos, hogy ugyanaz vagy.',
  emoji: '\uD83C\uDF19',
  minPlayers: 3,
  maxPlayers: 10,
  lengthHint: '~10 perc',
  players: '3-10 fő'
};

function defaultSettings() {
  return {
    selected: suggestRoles(1),
    custom: false,
    nightMinSec: 8,
    nightMaxSec: 25,
    daySec: 300,
    voteSec: 90,
    fairTiming: true,
    loneWolfPeek: true,
    openVoting: false
  };
}

function suggest(lobby) {
  return suggestRoles(lobby.players.length);
}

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
    const all = lobby.players.every(p => lobby.votes[p.id] != null || !p.connected);
    if (all || t > lobby.deadline) { resolveVote(lobby); changed = true; }
  }
  return changed;
}

function view(lobby, pid, v) {
  v.startRole = (lobby.startRole || {})[pid] || null;
  v.info = lobby.info[pid] || [];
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
      v.action = v.acting && !v.actionDone ? actionSpec(lobby, st, pid) : null;
    }
  }
  if (lobby.phase === 'vote') {
    v.myVote = lobby.votes[pid] || null;
    if (lobby.settings.openVoting) v.openVotes = Object.assign({}, lobby.votes);
  }
  if (lobby.phase === 'result') v.result = lobby.result;
}

/** Mód-specifikus akciók. Válasz: null (rendben) | hibaszöveg | undefined (nem ismerem). */
function action(lobby, p, type, payload, isHost) {
  switch (type) {
    case 'setRoles': {
      if (!isHost) return 'Csak a szobagazda állíthatja be a szerepeket.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem módosítható.';
      const sel = Array.isArray(payload.selected) ? payload.selected.filter(r => ROLES[r]) : [];
      const counts = {};
      for (const r of sel) {
        counts[r] = (counts[r] || 0) + 1;
        if (counts[r] > ROLES[r].max) return ROLES[r].name + ' szerepből legfeljebb ' + ROLES[r].max + ' lehet.';
      }
      if (sel.length > 16) return 'Túl sok lap.';
      lobby.settings.selected = sel;
      lobby.settings.custom = true;
      return null;
    }

    case 'setSettings': {
      if (!isHost) return 'Csak a szobagazda módosíthatja a beállításokat.';
      if (lobby.phase !== 'lobby') return 'Játék közben nem módosítható.';
      const s = lobby.settings;
      if (payload.daySec != null) s.daySec = clamp(Math.round(+payload.daySec) || 300, 30, 1800);
      if (payload.voteSec != null) s.voteSec = clamp(Math.round(+payload.voteSec) || 90, 15, 600);
      if (payload.nightMaxSec != null) s.nightMaxSec = clamp(Math.round(+payload.nightMaxSec) || 25, 10, 120);
      if (payload.nightMinSec != null) s.nightMinSec = clamp(Math.round(+payload.nightMinSec) || 8, 3, 60);
      if (s.nightMinSec > s.nightMaxSec - 3) s.nightMinSec = Math.max(3, s.nightMaxSec - 3);
      if (payload.fairTiming != null) s.fairTiming = !!payload.fairTiming;
      if (payload.loneWolfPeek != null) s.loneWolfPeek = !!payload.loneWolfPeek;
      if (payload.openVoting != null) s.openVoting = !!payload.openVoting;
      return null;
    }

    case 'start': {
      if (!isHost) return 'Csak a szobagazda indíthatja a játékot.';
      if (lobby.phase !== 'lobby') return 'A játék már elindult.';
      if (lobby.players.length < meta.minPlayers) return 'Legalább ' + meta.minPlayers + ' játékos kell (5 fő fölött az igazi).';
      const e = validateSelection(lobby.settings.selected, lobby.players.length);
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

    case 'startVote':
      if (!isHost) return 'Csak a szobagazda zárhatja le a vitát.';
      if (lobby.phase !== 'day') return null;
      startVote(lobby);
      return null;

    case 'vote': {
      if (lobby.phase !== 'vote') return null;
      const t = payload.target;
      if (t === p.id) return 'Magadra nem szavazhatsz.';
      if (!lobby.players.some(x => x.id === t)) return 'Ismeretlen célpont.';
      lobby.votes[p.id] = t;
      return null;
    }

    default:
      return undefined;
  }
}

module.exports = {
  meta, ROLES, defaultSettings, suggest, tick, view, action,
  reset: resetToLobby,
  chatAllowed: lobby => lobby.phase !== 'night' && lobby.phase !== 'reveal',
  /* tesztelhetőség */
  computeDeaths, decideOutcome
};
