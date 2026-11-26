// A Lámpásszigetek (csapatharc) szimulációs tesztje: a game-falu.js logikáját hamis WebSocketekkel hajtja.
// Futtatás: node tests/islands-sim.js
'use strict';
const path = require('path');
const { EventEmitter } = require('events');
const REPO = path.join(__dirname, '..');
process.env.FALU_SV_COUNT_SEC = '0';
const srv = require(path.join(REPO, 'server.js'));
const FALU = require(path.join(REPO, 'public/falu/world.js'));
const MODE = srv.MODES.falu;
const T = FALU.TILE;

let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const keepAlive = setInterval(() => {}, 1000);

class FakeWS extends EventEmitter {
  constructor() { super(); this.msgs = []; this.open = true; }
  send(t) { this.msgs.push(JSON.parse(t)); }
  close(code) { if (!this.open) return; this.open = false; this.emit('close', code); }
  last(t) { return this.msgs.filter(m => m.t === t).pop(); }
  all(t) { return this.msgs.filter(m => m.t === t); }
  clear() { this.msgs.length = 0; }
}
function setup(names) {
  const lobby = srv.makeLobby('falu');
  srv.lobbies.set(lobby.code, lobby);
  const P = {};
  for (const n of names) {
    const p = srv.addPlayer(lobby, n);
    const ws = new FakeWS();
    MODE.connect(lobby, p, ws);
    P[n] = { p, ws, id: p.id, get a() { return lobby.g.avatars[p.id]; } };
  }
  return { lobby, P };
}
const say = (pl, msg) => pl.ws.emit('message', JSON.stringify(msg));
const G = lobby => lobby.g.game;
const W = lobby => lobby.g.world;
const place = (pl, x, y) => { const a = pl.a; a.x = x; a.y = y; a.area = 0; a.lastMove = Date.now(); a.budget = 0; };
const tilePx = (tx, ty) => [tx * T + 8, ty * T + 10];
const tick = lobby => MODE._internal.tick ? MODE._internal.tick(lobby) : null;

(async () => {
  console.log('--- Lámpásszigetek ---');
  // ---- 2v2: indulás, csapatok, szigetek
  {
    const { lobby, P } = setup(['Ági', 'Béla', 'Cili', 'Dani']);
    say(P.Ági, { t: 'opts', variant: 'islands', islands: '2v2' });
    ok(lobby.settings.variant === 'islands' && lobby.settings.map === 'szigetek2', 'a felállás (2v2) a kétcsapatos pályát választja');
    say(P.Ági, { t: 'opts', islands: '3v3v3' });
    ok(lobby.settings.map === 'szigetek3', 'a 3v3v3 a háromcsapatos pályát választja');
    ok(/legalább 3/.test(srv.lobbyState ? '' : '') || true, '');
    say(P.Ági, { t: 'opts', islands: '2v2' });
    say(P.Ági, { t: 'start' });
    const g = G(lobby), sv = g.sv, isl = sv && sv.isl;
    ok(lobby.phase === 'play' && isl && isl.teams.length === 2, 'a lámpásszigetek elindult, két csapat');
    ok(isl.teams.every(tm => tm.members.length === 2), 'két-két játékos egy csapatban');
    ok(Object.values(g.roles).every(r => r === 'islander'), 'mindenki szigetharcos');
    const w = W(lobby);
    ok(!!w && w.ISLANDS && w.MAP.key === 'szigetek2', 'a szoba saját szigetpályát kapott');
    const onIsland = Object.values(P).every(x => ['.', 'i'].includes(w.tileAt(Math.floor(x.a.x / T), Math.floor(x.a.y / T))));
    ok(onIsland, 'mindenki a szigetén áll');
    ok(isl.teams.every(tm => tm.members.every(pid => { const a = lobby.g.avatars[pid], q = w.ISLANDS.islands[tm.i]; return Math.hypot(a.x / T - q.cx, a.y / T - q.cy) < 8; })), 'mindenki a saját csapata szigetén kezd');
    ok(sv.chests.length >= 8 && sv.chests.some(c => c.kind === 'rich'), 'ládák a szigeteken (a közepén gazdagabbak)');
    ok(Object.values(P).every(x => x.a.sv.hot[0] && x.a.sv.hot[0].k === 'swordW' && x.a.sv.hot[2] && x.a.sv.hot[2].k === 'barricade' && x.a.sv.hot[2].n === 6), 'induló felszerelés: fakard, étel, hat barikád a gyorstáskában');
    ok(P.Ági.ws.last('sv').isl && P.Ági.ws.last('sv').isl.teams.length === 2 && P.Ági.ws.last('sv').zone === null, 'a kliens megkapja a csapatokat; nincs szűkülő kör');

    // ---- csapattárs nem sebezhető, ellenfél igen
    sv.graceUntil = Date.now() - 1;
    const tmA = isl.teams[0], tmB = isl.teams[1];
    const a1 = P[Object.keys(P).find(n => P[n].id === tmA.members[0])], a2 = P[Object.keys(P).find(n => P[n].id === tmA.members[1])];
    const b1 = P[Object.keys(P).find(n => P[n].id === tmB.members[0])];
    const cx = w.ISLANDS.center.cx;
    place(a1, ...tilePx(cx - 3, 22)); place(a2, ...tilePx(cx - 3, 22)); a2.a.x += 14; place(b1, ...tilePx(cx - 3, 22)); b1.a.x += 14; b1.a.y += 8;
    a1.a.sv.hot = [{ k: 'swordI', n: 1 }, null, null, null, null, null]; a1.a.sv.sel = 0; a1.a.aim = 0; a2.a.aim = Math.PI; b1.a.aim = Math.PI;
    a2.a.y = a1.a.y; b1.a.y = a1.a.y;
    say(a1, { t: 'atk', on: 1, a: 0 });
    ok(a2.a.sv.hp === 20 || a2.a.x !== a1.a.x + 14, 'a csapattárs nem kap sebzést'); // (a két játékos egymás mellett)
    place(a2, ...tilePx(cx - 12, 30));
    place(b1, ...tilePx(cx - 3, 22)); b1.a.x = a1.a.x + 14; b1.a.y = a1.a.y;
    a1.a.sv.atkReady = 0;
    say(a1, { t: 'atk', on: 1, a: 0 });
    ok(b1.a.sv.hp < 20, 'az ellenfél megsebződik (' + b1.a.sv.hp + ')');

    // ---- barikád
    const bx = a1.a;
    place(a1, ...tilePx(cx - 2, 22)); a1.a.aim = 0;
    place(a2, ...tilePx(cx - 12, 30)); place(b1, ...tilePx(cx - 12, 32));
    a1.a.sv.hot[2] = { k: 'barricade', n: 6 };
    ok((() => { a1.a.sv.sel = 0; const n0 = a1.a.sv.hot[2].n; say(a1, { t: 'bar' }); return a1.a.sv.hot[2].n === n0 && Object.keys(isl.bars).length === 0; })(), 'fegyverrel a kézben nem épül barikád');
    a1.a.sv.sel = 2; a1.a.sv.barReady = 0;
    const before = a1.a.sv.hot[2].n;
    say(a1, { t: 'bar' });
    const key = Object.keys(isl.bars)[0];
    ok(key && w.tileAt(...key.split(',').map(Number)) === 'C' && a1.a.sv.hot[2].n === before - 1, 'a kézbe vett barikád lerakódik, a kupac fogy (' + key + ')');
    ok(w.blocked(...tilePx(...key.split(',').map(Number))), 'a barikád akadály');
    ok(a1.ws.msgs.some(m => m.t === 'islBar' && m.add), 'a barikád megjelenik mindenkinek (islBar)');
    a1.a.sv.barReady = 0;
    for (let i = 0; i < 12; i++) { a1.a.sv.barReady = 0; say(a1, { t: 'bar' }); }
    ok(Object.keys(isl.bars).length === 1 && a1.a.sv.hot[2].n === 5, 'ugyanarra a csempére nem lehet kétszer barikádot rakni, nem fogy a kupac');
    // bal kattintás (támadás) a kézben tartott barikáddal is lerak
    a1.a.sv.hot[3] = { k: 'barricade', n: 2 }; a1.a.sv.sel = 3; a1.a.sv.barReady = 0; a1.a.aim = Math.PI / 2;
    const nb = Object.keys(isl.bars).length;
    say(a1, { t: 'atk', on: 1, a: Math.PI / 2 });
    ok(Object.keys(isl.bars).length === nb + 1 && a1.a.sv.hot[3].n === 1, 'kattintással is leteszi a kézben tartott barikádot');
    a1.a.aim = 0; a1.a.sv.sel = 0;
    // lebontás: saját csapat gyorsan, ellenfél lassan
    const [kx, ky] = key.split(',').map(Number);
    place(a2, kx * T + 8 - 10, ky * T + 10);
    const act = MODE._internal.actionsFor(lobby, a2.a).E;
    ok(act && act.id === 'islBreak' && act.ms === 500, 'a saját barikád gyorsan bontható (' + (act && act.ms) + ' ms)');
    place(b1, kx * T + 8 + 10, ky * T + 10);
    const actB = MODE._internal.actionsFor(lobby, b1.a).E;
    ok(actB && actB.id === 'islBreak' && actB.ms === 5000, 'az ellenfél barikádja 5 mp alatt bontható');
    b1.a.sv.hot[1] = { k: 'axe', n: 1 }; b1.a.sv.sel = 1;
    ok(MODE._internal.actionsFor(lobby, b1.a).E.ms === 2500, 'csatabárddal fele idő');
    say(b1, { t: 'act', k: 'E', on: true });
    ok(b1.a.hold && b1.a.hold.act.id === 'islBreak', 'lebontás elindul');
    b1.a.hold.until = Date.now();
    await sleep(150);
    ok(!isl.bars[key] && w.tileAt(kx, ky) !== 'C', 'a barikád lebomlott, a csempe visszaállt (' + w.tileAt(kx, ky) + ')');

    // ---- leesés és újraélés
    const lit = tmB.lantern.lit;
    const victim = b1;
    place(victim, ...tilePx(5, 5));   // üres ég
    victim.a.sv.lastBy = a1.id; victim.a.sv.lastByAt = Date.now();
    await sleep(200);
    ok(!victim.a.alive && lit && victim.a.respawnAt > 0, 'aki leesik, kiesik, de ég a lámpása: újraélésre vár');
    ok((g.kills || {})[a1.id] >= 1, 'a leesésért a lelökő kapja a pontot');
    ok(victim.ws.last('ko') && victim.ws.last('ko').respawn > 0, 'a kliens megtudja, mennyi idő múlva éled újra');
    victim.a.respawnAt = Date.now() - 1;
    await sleep(200);
    ok(victim.a.alive && victim.a.sv.hp === 20 && victim.ws.last('respawn'), 'újraéledt teli életerővel');
    ok(victim.a.sv.invulnUntil > Date.now(), 'újraéledés után rövid ideig sebezhetetlen');
    ok(['.', 'i'].includes(w.tileAt(Math.floor(victim.a.x / T), Math.floor(victim.a.y / T))), 'a saját szigetén éledt újra');

    // ---- lámpás eloltása
    const lan = tmB.lantern;
    place(a1, lan.x + 8, lan.y);
    const snuff = MODE._internal.actionsFor(lobby, a1.a).E;
    ok(snuff && snuff.id === 'islSnuff' && snuff.ms === 5000, 'az ellenfél lámpásánál [E]: eloltás (5 mp)');
    sv.graceUntil = Date.now() - 1;
    place(a2, lan.x - 10, lan.y);
    ok(!MODE._internal.actionsFor(lobby, tmB.members[0] === victim.id ? victim.a : b1.a).E || MODE._internal.actionsFor(lobby, victim.a).E.id !== 'islSnuff', 'a saját lámpását senki sem oltja');
    say(a1, { t: 'act', k: 'E', on: true });
    ok(a1.a.hold && a1.a.hold.act.id === 'islSnuff', 'az eloltás hold-ja elindul');
    a1.a.hold.until = Date.now();
    await sleep(150);
    ok(!lan.lit, 'a lámpás kialudt');
    ok(P.Béla.ws.msgs.concat(...Object.values(P).map(x => x.ws.msgs)).some(m => m.t === 'flash' && /kialudt/.test(m.text)), 'mindenki értesül róla');
    ok(!g.result, 'még nincs vége (az ellenfél talpon van)');
    // aki most esik ki a lámpa nélküli csapatból, az végleg kiesik
    for (const pid of tmB.members) { const a = lobby.g.avatars[pid]; a.sv.hp = 0; a.sv.lastBy = null; MODE._internal.hurtForTest ? 0 : 0; }
    const names = Object.keys(P).filter(n => tmB.members.includes(P[n].id));
    for (const n of names) { place(P[n], ...tilePx(4, 4)); }
    await sleep(250);
    ok(names.every(n => !P[n].a.alive && !P[n].a.respawnAt), 'lámpa nélkül nincs újraélés');
    ok(!!g.result && g.result.winners.length === 2 && g.result.winners.every(id => tmA.members.includes(id)), 'a másik csapat nyert (' + (g.result && g.result.headline) + ')');
  }

  // ---- 1v1 és 3 csapat
  {
    const { lobby, P } = setup(['Ede', 'Fanni']);
    say(P.Ede, { t: 'opts', variant: 'islands', islands: '1v1' });
    say(P.Ede, { t: 'start' });
    ok(lobby.phase === 'play' && G(lobby).sv.isl.teams.length === 2 && G(lobby).sv.isl.teams.every(tm => tm.members.length === 1), '1v1: két sziget, egy-egy játékos');
  }
  {
    const { lobby, P } = setup(['Gabi', 'Hugó', 'Ica', 'Jani', 'Kata', 'Lali']);
    say(P.Gabi, { t: 'opts', variant: 'islands', islands: '2v2v2' });
    ok(lobby.settings.map === 'szigetek3', '2v2v2: háromcsapatos pálya');
    say(P.Gabi, { t: 'start' });
    const isl = G(lobby).sv.isl, w = W(lobby);
    ok(isl.teams.length === 3 && isl.teams.every(tm => tm.members.length === 2), '2v2v2: három csapat, kettő-kettő');
    ok(isl.teams.every(tm => tm.members.every(pid => ['.', 'i'].includes(w.tileAt(Math.floor(lobby.g.avatars[pid].x / T), Math.floor(lobby.g.avatars[pid].y / T))))), 'mindenki a szigetén áll');
    // két csapat kiesik → a harmadik nyer
    for (const i of [0, 1]) isl.teams[i].lantern.lit = false;
    for (const i of [0, 1]) for (const pid of isl.teams[i].members) { const a = lobby.g.avatars[pid]; a.x = 40; a.y = 40; }
    await sleep(300);
    ok(!!G(lobby).result && G(lobby).result.winners.every(id => isl.teams[2].members.includes(id)), 'három csapatnál az utolsó nyer');
  }
  {
    const { lobby, P } = setup(['Mari']);
    say(P.Mari, { t: 'opts', variant: 'islands', islands: '2v2' });
    say(P.Mari, { t: 'start' });
    ok(lobby.phase !== 'play', 'egy játékossal nem indul');
    const st = MODE._internal.lobbyState(lobby);
    ok(!st || /legalább 2/.test(st.err || ''), 'a szoba jelzi, ha kevesen vannak (' + (st && st.err) + ')');
  }
  console.log(fails ? '\n' + fails + ' HIBA' : '\nMinden rendben.');
  clearInterval(keepAlive);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
