'use strict';
/**
 * A Holdkóros Fogadó: a belépés után ide érkezel. Látod, ki van még bent (sétálnak, beszélgetnek),
 * itt vásárolsz és öltözöl, csapatot alakítasz a barátaiddal, és innen indultok játszani —
 * zártan (csak a csapat) vagy nyíltan (a párosító idegenekkel tölti fel a szobát).
 */

const { now, rid } = require('./util.js');
const SHOP = require('./public/falu/shop.js');

const HUB_W = 34 * 16, HUB_H = 22 * 16;     // a fogadó (hegyi falu) mérete képpontban — a kliens fogado.js-ével egyezik
const PARTY_MAX = 12;
const MATCH_MIN = 3, MATCH_TARGET = 6, MATCH_WAIT_MS = 20000;
// Vadászatra: ha 30 mp után sincs meg a 3 ember, botokkal indul (legalább 4 fő legyen).
const BOT_WAIT_MS = 30000, BOT_FILL = 4;
const MODES = ['village', 'hunt'];
// Aki játszani ment, annak a csapata ennyi ideig megvárja (utána a fogadó elfelejti).
const PLAY_GRACE_MS = 45 * 60e3, LEAVE_GRACE_MS = 15000;

// Üzenetkorlát egy fogadó-kapcsolaton (a mozgás 10/mp; ami ennél jóval több, az már árasztás).
const MAX_MSG_PER_SEC = 30;
// Játékindítás (új szoba) között legalább ennyi idő teljen el fiókonként.
const PLAY_COOLDOWN_MS = 5000;

function create({ ACC, FALU, newLobby, addPlayer, lobbies, addBot, variants, maxLobbies }) {
  // Melyik játékmódok választhatók most (a falu mód egyelőre ki van kapcsolva).
  const modes = () => (variants ? variants() : MODES);
  const users = new Map();     // uid → online jelenlét
  const parties = new Map();   // id → csapat
  const queue = [];            // { party, mode, since }
  let dirty = false;

  const send = (ws, m) => { try { ws.send(JSON.stringify(m)); } catch (e) { /* lezárult */ } };
  const toUser = (uid, m) => { const u = users.get(uid); if (u) for (const ws of u.socks) send(ws, m); };
  const all = m => { for (const u of users.values()) for (const ws of u.socks) send(ws, m); };
  const online = u => u.socks.size > 0;
  const byName = name => [...users.values()].find(u => online(u) && u.name.toLowerCase() === String(name || '').trim().toLowerCase());

  // Aki épp játszik, az nem áll a fogadóban (de a csapata megvárja).
  function roster() {
    return [...users.values()].filter(online).map(u => ({ uid: u.uid, name: u.name, look: SHOP.publicLook(u.look), level: u.level || 1, emote: u.emote || null, party: u.party, x: Math.round(u.x), y: Math.round(u.y) }));
  }
  function partyView(p) {
    if (!p) return null;
    return { id: p.id, leader: p.leader, open: p.open, mode: p.mode, map: p.map, queued: queue.some(q => q.party === p),
      members: p.members.map(uid => { const u = users.get(uid); return { uid, name: (u || {}).name || '?', away: !u || !online(u) }; }) };
  }
  function sendParty(p) { for (const uid of p.members) toUser(uid, { t: 'party', party: partyView(p) }); }
  function sendPartiesList() {
    const list = [...parties.values()].filter(p => p.open && p.members.length < PARTY_MAX)
      .map(p => ({ id: p.id, leader: (users.get(p.leader) || {}).name, n: p.members.length, mode: p.mode, queued: queue.some(q => q.party === p) }));
    all({ t: 'parties', list });
  }
  const refresh = () => { all({ t: 'roster', users: roster() }); sendPartiesList(); };

  /* ------------------------------------------------------------ csapat */

  function partyOf(uid) { const u = users.get(uid); return u && u.party ? parties.get(u.party) : null; }

  function newParty(leader, open) {
    const p = { id: rid(6), leader, members: [leader], open: !!open, mode: 'hunt', map: null, invites: new Map() };
    parties.set(p.id, p);
    users.get(leader).party = p.id;
    return p;
  }

  function joinParty(uid, p) {
    leaveParty(uid);
    if (p.members.length >= PARTY_MAX) { toUser(uid, { t: 'toast', text: 'A csapat megtelt.' }); return; }
    p.members.push(uid);
    users.get(uid).party = p.id;
    unqueue(p);
    sendParty(p);
    refresh();
  }

  function leaveParty(uid) {
    const p = partyOf(uid);
    const u = users.get(uid);
    if (u) u.party = null;
    if (!p) return;
    p.members = p.members.filter(x => x !== uid);
    toUser(uid, { t: 'party', party: null });
    unqueue(p);
    if (!p.members.length) { parties.delete(p.id); return; }
    if (p.leader === uid) p.leader = p.members[0];
    sendParty(p);
  }

  function unqueue(p) {
    const i = queue.findIndex(q => q.party === p);
    if (i >= 0) queue.splice(i, 1);
  }

  /* -------------------------------------------------- játék indítása */

  /** Szoba a megadott játékosokkal; mindegyikük megkapja a belépőjét, és átkerül a játékba. */
  function startRoom(uids, mode, map) {
    if (maxLobbies && lobbies.size > maxLobbies) { for (const uid of uids) toUser(uid, { t: 'toast', text: 'Túl sok aktív szoba, próbáld később.' }); return null; }
    const lobby = newLobby('falu');
    lobbies.set(lobby.code, lobby);
    lobby.settings.variant = modes().includes(mode) ? mode : 'hunt';
    const arena = lobby.settings.variant !== 'village';   // vadászat és minijátékok: vadászpályák, botok
    const ok = k => FALU.mapOk(k, lobby.settings.variant);
    // (a túlélőversenyhez alapból a nagy pálya; a többi módhoz egy véletlen, ami ott választható)
    const maps = FALU.MAP_KEYS.filter(k => ok(k) && !FALU.MAPS[k].only);
    lobby.settings.map = ok(map) ? map : FALU.modeMap(lobby.settings.variant) || maps[Math.floor(Math.random() * maps.length)];
    for (const uid of uids) {
      const u = users.get(uid);
      // Aki nincs itt (épp egy másik játékban van), azt nem rakjuk be — csak foglalná a helyet.
      if (!u || !online(u)) continue;
      const p = addPlayer(lobby, u.name, uid);
      u.playing = lobby.code;
      toUser(uid, { t: 'go', code: lobby.code, pid: p.id, token: p.token });
    }
    // Lámpásszigetek: a felállás a létszámhoz igazodik (a szobában később átállítható)
    if (lobby.settings.variant === 'islands') {
      const n = lobby.players.length;
      lobby.settings.islands = n <= 2 ? '1v1' : n <= 4 ? '2v2' : '3v3';
    }
    // Vadászat kevesen: botok töltik fel (a szobagazda az előszobában ki is veheti őket).
    if (arena && addBot && uids.length < MATCH_MIN) while (lobby.players.length < BOT_FILL) if (typeof addBot(lobby) === 'string') break;
    return lobby;
  }

  /** Párosító: a sorban álló csapatokat egy szobába rakja, ha elég sokan vannak (vagy már régóta várnak). */
  function matchmake() {
    for (const mode of modes()) {
      const waiting = queue.filter(q => q.mode === mode);
      const total = waiting.reduce((n, q) => n + q.party.members.length, 0);
      for (const q of waiting) for (const uid of q.party.members) toUser(uid, { t: 'queue', mode, waiting: total, need: MATCH_TARGET });
      if (!waiting.length) continue;
      if (mode === 'islands' && total < 2) continue;   // csapatharc: legalább két játékos kell (botok nincsenek)
      const oldest = Math.min(...waiting.map(q => q.since));
      const botsOk = mode !== 'village' && now() - oldest >= BOT_WAIT_MS;
      if (total < MATCH_TARGET && !(total >= MATCH_MIN && now() - oldest >= MATCH_WAIT_MS) && !botsOk) continue;
      const take = [];
      let n = 0;
      for (const q of waiting) { if (n + q.party.members.length > PARTY_MAX) continue; take.push(q); n += q.party.members.length; }
      for (const q of take) unqueue(q.party);
      startRoom(take.flatMap(q => q.party.members), mode, null);
      for (const q of take) sendParty(q.party);
      sendPartiesList();
    }
  }
  setInterval(matchmake, 1000).unref();

  /* ------------------------------------------------------- üzenetek */

  function onParty(u, m) {
    const p = partyOf(u.uid);
    const lead = p && p.leader === u.uid;
    switch (m.op) {
      case 'create':
        if (p) return;
        sendParty(newParty(u.uid, m.open));
        refresh();
        return;
      case 'leave':
        leaveParty(u.uid); refresh(); return;
      case 'set':
        if (!lead) return;
        if (m.open != null) p.open = !!m.open;
        if (modes().includes(m.mode)) p.mode = m.mode;
        if (m.map === null || FALU.MAPS[m.map]) p.map = m.map;
        if (p.map && !FALU.mapOk(p.map, p.mode)) p.map = null;   // ami ebben a módban nem választható (pl. a nagy túlélőpálya máshol)
        unqueue(p);
        sendParty(p); sendPartiesList();
        return;
      case 'invite': {
        const t = byName(m.name);
        if (!t) { toUser(u.uid, { t: 'toast', text: 'Nincs ilyen nevű játékos a fogadóban.' }); return; }
        if (t.uid === u.uid) return;
        const party = p || newParty(u.uid, false);
        party.invites.set(t.uid, now() + 60000);
        toUser(t.uid, { t: 'invite', from: u.name, party: party.id });
        toUser(u.uid, { t: 'toast', text: '📨 Meghívtad: ' + t.name });
        sendParty(party); refresh();
        return;
      }
      case 'accept': {
        const party = parties.get(m.party);
        if (!party || !((party.invites.get(u.uid) || 0) > now())) { toUser(u.uid, { t: 'toast', text: 'A meghívó lejárt.' }); return; }
        party.invites.delete(u.uid);
        joinParty(u.uid, party);
        return;
      }
      case 'join': {
        const party = parties.get(m.party);
        if (!party || !party.open) { toUser(u.uid, { t: 'toast', text: 'Ez a csapat zárt — csak meghívóval lehet belépni.' }); return; }
        joinParty(u.uid, party);
        return;
      }
      case 'kick': {
        if (!lead || m.uid === u.uid || !p.members.includes(m.uid)) return;
        leaveParty(m.uid);
        toUser(m.uid, { t: 'toast', text: 'Kikerültél a csapatból.' });
        refresh();
        return;
      }
      case 'play': {
        // Egyedül is lehet: ilyenkor egyfős „csapatként” indulsz.
        const party = p || newParty(u.uid, false);
        if (party.leader !== u.uid) { toUser(u.uid, { t: 'toast', text: 'A csapat vezetője indítja a játékot.' }); return; }
        if (!m.match && now() - (u.lastPlay || 0) < PLAY_COOLDOWN_MS) { toUser(u.uid, { t: 'toast', text: 'Egy pillanat…' }); return; }
        if (!m.match) u.lastPlay = now();
        const mode = modes().includes(m.mode) ? m.mode : modes().includes(party.mode) ? party.mode : 'hunt';
        party.mode = mode;
        if (m.match) {
          if (!queue.some(q => q.party === party)) queue.push({ party, mode, since: now() });
          sendParty(party); sendPartiesList();
          matchmake();
        } else {
          unqueue(party);
          startRoom(party.members.slice(), mode, m.map || party.map);
          sendParty(party);
        }
        return;
      }
      case 'unqueue':
        if (p) { unqueue(p); sendParty(p); sendPartiesList(); }
        return;
    }
  }

  function connect(ws, req, user) {
    let u = users.get(user.id);
    if (!u) {
      u = { uid: user.id, name: user.name, look: user.look, level: user.level, x: 16.5 * 16 + (Math.random() * 30 - 15), y: 16.5 * 16, dir: 3, moving: false, socks: new Set(), party: null, lastSay: 0, gone: 0 };
      users.set(user.id, u);
    }
    u.gone = 0;
    u.playing = null;
    clearTimeout(u.forget);
    u.socks.add(ws);
    send(ws, { t: 'hello', uid: u.uid, me: ACC.byId(u.uid), x: u.x, y: u.y, modes: modes() });
    send(ws, { t: 'party', party: partyView(partyOf(u.uid)) });
    refresh();

    const rate = { n: 0, at: now() };
    ws.on('message', raw => {
      const t = now();
      if (t - rate.at > 1000) { rate.at = t; rate.n = 0; }
      if (++rate.n > MAX_MSG_PER_SEC) { ws.close(1008); return; }
      let m;
      try { m = JSON.parse(raw); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'mv') {
        const x = Number(m.x), y = Number(m.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        u.x = Math.max(8, Math.min(HUB_W - 8, x)); u.y = Math.max(8, Math.min(HUB_H - 4, y));
        u.dir = [0, 1, 2, 3].includes(m.d) ? m.d : u.dir; u.moving = !!m.m;
        dirty = true;
      } else if (m.t === 'say') {
        const text = String(m.text || '').trim().slice(0, 140);
        if (!text || now() - u.lastSay < 600) return;
        u.lastSay = now();
        all({ t: 'say', uid: u.uid, name: u.name, text });
      } else if (m.t === 'emote') {
        // Emote: csak ami ingyenes vagy megvetted; másodpercenként legfeljebb egy.
        const k = m.k | 0, fresh = ACC.byId(u.uid);
        if (!fresh || !SHOP.wearable('emote', k, fresh.owned) || now() - (u.lastEmote || 0) < 900) return;
        u.lastEmote = now();
        all({ t: 'emote', uid: u.uid, k });
      } else if (m.t === 'party') onParty(u, m);
    });
    ws.on('close', () => {
      u.socks.delete(ws);
      if (u.socks.size) return;
      // Türelmi idő: ha csak oldalt váltott, ne essen szét a csapat. Aki játszani ment, arra
      // a játék végéig vár a csapata (különben minden kör után újra össze kéne állnotok).
      u.gone = now();
      clearTimeout(u.forget);
      u.forget = setTimeout(() => {
        if (u.socks.size) return;
        leaveParty(u.uid);
        users.delete(u.uid);
        refresh();
      }, u.playing ? PLAY_GRACE_MS : LEAVE_GRACE_MS);
      if (u.forget.unref) u.forget.unref();
      refresh();
    });
  }

  // Valakinek változott a ruhája vagy az aranya: frissül a fogadóban is.
  ACC.onChange(uid => {
    const u = users.get(uid);
    if (!u) return;
    const fresh = ACC.byId(uid);
    if (!fresh) { for (const ws of [...u.socks]) ws.close(4001); return; }   // törölte a fiókját
    const lookChanged = JSON.stringify(fresh.look) !== JSON.stringify(u.look) || fresh.level !== u.level;
    u.look = fresh.look; u.level = fresh.level;
    toUser(uid, { t: 'me', me: fresh });
    if (lookChanged) all({ t: 'roster', users: roster() });
  });

  // Mozgás: 10-szer másodpercenként mindenki megkapja, ki hol áll.
  setInterval(() => {
    if (!dirty) return;
    dirty = false;
    const list = [...users.values()].filter(u => u.socks.size).map(u => [u.uid, Math.round(u.x), Math.round(u.y), u.dir, u.moving ? 1 : 0]);
    all({ t: 's', p: list });
  }, 100).unref();

  return { connect, _state: { users, parties, queue }, matchmake };
}

module.exports = { create, HUB_W, HUB_H };
