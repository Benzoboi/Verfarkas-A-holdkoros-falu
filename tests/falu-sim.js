// A 2D falu mód szimulációs tesztje: a game-falu.js logikáját hamis WebSocketekkel hajtja,
// hálózat és várakozás nélkül. Futtatás: npm run test:falu
'use strict';
const path = require('path');
const { EventEmitter } = require('events');
const REPO = path.join(__dirname, '..');
// A falu mód most ki van kapcsolva, de a kódja megmaradt: a tesztek bekapcsolva nézik végig.
process.env.FALU_VILLAGE = '1';
process.env.FALU_SV_COUNT_SEC = '0';   // a túlélőverseny visszaszámlálása nélkül (külön teszt nézi)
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
  // A régi tesztek minden funkciót néznek: a „Teljes” előbeállítással futnak.
  Object.assign(lobby.settings, MODE.PRESETS.full, { preset: 'full', trial: false });
  const P = {};
  for (const n of names) {
    const p = srv.addPlayer(lobby, n);
    const ws = new FakeWS();
    MODE.connect(lobby, p, ws);
    P[n] = { p, ws, id: p.id, get a() { return lobby.g.avatars[p.id]; } };
  }
  // A falu annyi házzal épül, ahányan vannak: a teszt is ezt a világot nézi.
  FALU.select(lobby.settings.map, lobby.settings.houses);
  return { lobby, P };
}
const say = (pl, msg) => pl.ws.emit('message', JSON.stringify(msg));
const place = (pl, x, y) => { const a = pl.a; a.x = x; a.y = y; a.area = FALU.areaAt(x, y); a.lastMove = Date.now(); };
const placeHome = (pl, hid) => { const h = FALU.HOMES[hid]; place(pl, h.spawn[0], h.spawn[1]); };
const placeFront = (pl, hid) => { const h = FALU.HOMES[hid]; place(pl, h.front[0], h.front[1]); };
const game = lobby => lobby.g.game;
function setRoles(lobby, P, map) {
  for (const [n, r] of Object.entries(map)) { game(lobby).roles[P[n].id] = r; game(lobby).shown[P[n].id] = r; }
  const hut = FALU.HOMES.find(h => h.kind === 'hut').id;
  for (const [n, r] of Object.entries(map)) P[n].a.home = r === 'witch' ? hut : P[n].a.baseHome;
  for (const n of Object.keys(map)) MODE._internal.sendRole(lobby, P[n].id);
}
async function toPhase(lobby, phase) {
  for (let i = 0; i < 6 && lobby.g.clock && lobby.g.clock.phase !== phase; i++) { lobby.g.clock.end = Date.now(); await sleep(80); }
  return lobby.g.clock && lobby.g.clock.phase;
}
async function hold(pl, k) {
  say(pl, { t: 'act', k, on: true });
  if (pl.a.hold) pl.a.hold.until = Date.now();
  await sleep(80);
}
// Mindenkit messze egymástól a felső útra állít, hogy ne zavarják egymást.
function scatter(P) { Object.values(P).forEach((pl, i) => place(pl, (5 + i * 5) * T + 8, 10 * T + 8)); }
const plaza = (dx, dy) => [21 * T + 8 + dx, 15 * T + 8 + dy];

(async () => {
  /* ------------------------------------------------------------ előszoba */
  {
    const { lobby, P } = setup(['Anna', 'Béla']);
    await sleep(80);
    say(P.Anna, { t: 'look', look: { skin: 1, hair: 3, style: 4, tunic: 5, hat: 5, extra: 2 }, name: 'Annácska' });
    const r = P.Béla.ws.last('roster');
    const anna = r.players.find(p => p.id === P.Anna.id);
    ok(anna.name === 'Annácska' && anna.look.hat === 5 && anna.look.tunic === 5, 'karakterszerkesztés eljut a többiekhez');
    say(P.Anna, { t: 'look', look: { hat: 99 } });
    ok(lobby.g.avatars[P.Anna.id].look.hat === 5, 'érvénytelen kinézetet a szerver nem fogad el');
    say(P.Béla, { t: 'roles', wolves: 1, roles: { seer: true, witch: true } });
    ok(!lobby.settings.custom, 'nem gazda nem állíthat szerepeket');
    say(P.Anna, { t: 'start' });
    ok(lobby.phase === 'lobby' && P.Anna.ws.last('toast').text.includes('Legalább 3'), '2 fővel nem indul, hibaüzenet jön');
    say(P.Anna, { t: 'opts', daySec: 999, nightSec: 10 });
    ok(lobby.settings.daySec === 600 && lobby.settings.nightSec === 30, 'beállítások határok közé szorítva');
  }

  /* ------------------------------------------- teljes kör: farkas, boszorkány */
  const { lobby, P } = setup(['Anna', 'Béla', 'Cili', 'Dani', 'Emma', 'Feri', 'Gabi']);
  await sleep(80);
  // A véletlen események (vihar, köd…) a látótávot is változtatják — a szabálytesztekben kikapcsoljuk.
  lobby.settings.events = false;
  say(P.Anna, { t: 'roles', wolves: 1, roles: { seer: true, witch: true, bodyguard: true, hunter: true, tanner: true } });
  say(P.Anna, { t: 'start' });
  ok(lobby.phase === 'play', '7 fővel elindul a játék');
  ok(Object.keys(game(lobby).roles).length === 7, 'mindenki kapott szerepet');
  setRoles(lobby, P, { Anna: 'werewolf', Béla: 'seer', Cili: 'witch', Dani: 'bodyguard', Emma: 'hunter', Feri: 'tanner', Gabi: 'villager' });
  ok(P.Anna.ws.last('role').role !== undefined, 'szerepinfó elküldve');

  ok(await toPhase(lobby, 'night') === 'night', 'első nap után éjszaka (első napon nincs szavazás)');

  // Átváltozás
  place(P.Anna, ...plaza(0, 0));
  await hold(P.Anna, 'R');
  ok(P.Anna.a.wolfForm, 'a farkas átváltozott');

  // Névtelenség és látótáv
  place(P.Gabi, ...plaza(30, 0));
  place(P.Béla, ...plaza(200, 120));
  lobby.g.dirty = true; await sleep(80);
  const gs = P.Gabi.ws.last('s').p;
  ok(gs.some(e => e[0].startsWith('w:')) && !gs.some(e => e[0] === P.Anna.id), 'a közeli falusi névtelen farkast lát');
  const bs = P.Béla.ws.last('s').p;
  ok(!bs.some(e => e[0].startsWith('w:') || e[0] === P.Anna.id), 'a messzi falusi nem látja a farkast a sötétben');

  // Támadás → haldoklás → boszorkány riasztás → mentés
  place(P.Gabi, ...plaza(10, 0));
  await sleep(60);
  await hold(P.Anna, 'E');
  ok(P.Gabi.a.dyingUntil > 0, 'a farkas megtámadta Gabit, haldoklik');
  ok(!!P.Cili.ws.last('alert'), 'a boszorkány riasztást kapott');
  place(P.Feri, ...plaza(-10, 0));
  P.Anna.a.stunUntil = 0;
  await hold(P.Anna, 'E');
  ok(!P.Feri.a.dyingUntil, 'egy éjjel csak egy áldozat');
  place(P.Cili, ...plaza(14, 6));
  await sleep(60);
  await hold(P.Cili, 'E');
  ok(!P.Gabi.a.dyingUntil && P.Gabi.a.alive && !game(lobby).witchHeal, 'a boszorkány megmentette Gabit');

  // Feladat → nyom hajnalban
  const well = FALU.TASKS.find(t => t.id === 'well');
  place(P.Gabi, well.x, well.y);
  await hold(P.Gabi, 'E');
  ok(game(lobby).tasksDone[P.Gabi.id] && game(lobby).tasksDone[P.Gabi.id].has('well'), 'Gabi megcsinálta a kút feladatot');

  // Látnok az ablaknál: Emma otthon van
  placeHome(P.Emma, P.Emma.a.home);
  const eh = FALU.HOMES[P.Emma.a.home];
  const w0 = eh.windows[0];
  place(P.Béla, w0.x * T + 8, (w0.y + 1) * T + 7);
  await hold(P.Béla, 'E');
  const seerClue = P.Béla.ws.all('clue').pop();
  ok(seerClue && seerClue.text.includes('Emma') && seerClue.text.includes('Vadász'), 'a látnok megtudta Emma szerepét: ' + (seerClue && seerClue.text));

  // Mancsnyomok
  P.Anna.a.stunUntil = 0;
  for (let i = 0; i < 10; i++) say(P.Anna, { t: 'mv', x: P.Anna.a.x + 3, y: P.Anna.a.y, d: 2, m: 1 }), await sleep(55);
  ok(game(lobby).pendingPrints.length >= 1, 'a farkas mancsnyomot hagyott (' + game(lobby).pendingPrints.length + ')');

  // Hajnal
  P.Gabi.ws.clear();
  ok(await toPhase(lobby, 'day') === 'day', 'hajnalodik');
  ok(!P.Anna.a.wolfForm, 'hajnalban a farkas visszaváltozott');
  const gc = P.Gabi.ws.all('clue');
  ok(gc.length >= 1, 'Gabi nyomot kapott: ' + (gc[0] && gc[0].text));
  ok(P.Anna.ws.last('prints').list.length >= 1, 'a mancsnyomok reggel látszanak');

  // Szavazás: tímár felakasztva → tímár nyer?  Előbb egy sima kör: a farkast nem, egy falusit sem — döntetlen
  ok(await toPhase(lobby, 'vote') === 'vote', 'nappal után szavazás');
  for (const n of Object.keys(P)) place(P[n], ...plaza(Math.random() * 60, Math.random() * 40));
  say(P.Anna, { t: 'vote', target: P.Béla.id });
  say(P.Béla, { t: 'vote', target: P.Anna.id });
  ok(Object.keys(game(lobby).votes).length === 2, 'szavazatok rögzítve');
  place(P.Cili, 3 * T, 3 * T);
  say(P.Cili, { t: 'vote', target: P.Anna.id });
  ok(!game(lobby).votes[P.Cili.id], 'a főtéren kívül nem lehet szavazni');
  ok(await toPhase(lobby, 'night') === 'night', 'döntetlen után éjszaka');
  ok(P.Anna.a.alive && P.Béla.a.alive, 'döntetlennél senki sem hal meg');

  // 2. éjszaka: testőr visszaver
  place(P.Anna, ...plaza(0, 0));
  await hold(P.Anna, 'R');
  place(P.Dani, ...plaza(20, 0));
  place(P.Gabi, ...plaza(10, 0));
  await sleep(60);
  await hold(P.Anna, 'E');
  ok(P.Anna.a.stunUntil > Date.now() && !P.Gabi.a.dyingUntil && !P.Dani.a.dyingUntil, 'a testőr visszaverte a támadást');

  // Ajtótörés: Feri otthon, barikáddal
  P.Anna.a.stunUntil = 0;
  place(P.Dani, 3 * T, 3 * T);
  const fh = FALU.HOMES[P.Feri.a.home];
  placeHome(P.Feri, fh.id);
  place(P.Feri, fh.mat.x * T + 8 - 16, fh.mat.y * T + 8);
  await hold(P.Feri, 'E');
  ok(!game(lobby).planks[fh.id], 'fa nélkül nem lehet barikádot építeni');
  P.Feri.a.need.logs = 1;
  await hold(P.Feri, 'E');
  ok(game(lobby).planks[fh.id] === 1 && P.Feri.a.need.logs === 0, 'Feri felszegezett egy deszkát (elhasznált 1 fát)');
  placeFront(P.Anna, fh.id);
  await sleep(60);
  say(P.Anna, { t: 'act', k: 'E', on: true });
  ok(P.Anna.a.hold && P.Anna.a.hold.act.id === 'break' && P.Anna.a.hold.act.ms === 16000, 'ajtótörés 12+4 mp (1 deszka)');
  P.Anna.a.hold.until = Date.now(); P.Anna.a.hold.nextNoise = 0;
  await sleep(80);
  ok(game(lobby).broken.has(fh.id) && P.Anna.a.area === fh.id + 1, 'betört az ajtó, a farkas bent van');
  ok(P.Feri.ws.all('toast').some(m => m.text.includes('ajtó')), 'Feri hallotta a dörömbölést / betörést');
  place(P.Anna, P.Feri.a.x + 8, P.Feri.a.y);
  await hold(P.Anna, 'E');
  ok(P.Feri.a.dyingUntil > 0, 'a farkas bent megtámadta Ferit');
  P.Feri.a.dyingUntil = Date.now();
  await sleep(80);
  ok(!P.Feri.a.alive, 'Feri meghalt (lejárt a 20 mp)');
  ok(!game(lobby).publicDead.has(P.Feri.id), 'a halála hajnalig titok');
  ok(!P.Gabi.ws.all('death').some(d => d.id === P.Feri.id), 'a falu még nem tud róla');

  // Méreg: Cili megmérgezi Annát (a farkast)
  scatter(P);
  place(P.Feri, P.Feri.a.x, P.Feri.a.y);
  place(P.Cili, ...plaza(0, 0));
  place(P.Anna, ...plaza(10, 0));
  P.Anna.a.wolfForm = false;
  await sleep(60);
  await hold(P.Cili, 'R');
  ok(game(lobby).poisoned.has(P.Anna.id), 'a boszorkány megmérgezte Annát');

  // Hajnal: Feri és Anna halála kiderül, a falu nyer
  ok(await toPhase(lobby, 'day') === null || lobby.phase === 'over', 'hajnal után vége a játéknak');
  const deaths = P.Gabi.ws.all('death').map(d => d.name);
  ok(deaths.includes('Feri') && deaths.includes('Anna'), 'hajnalban kiderült: ' + deaths.join(', '));
  const over = P.Gabi.ws.last('over');
  ok(over && over.result.headline.includes('falu'), 'a falu győzött: ' + (over && over.result.headline));
  ok(over.roles.length === 7 && over.roles.find(r => r.name === 'Anna').role.includes('Vérfarkas'), 'a végén minden szerep látszik');

  // Vissza az előszobába
  say(P.Anna, { t: 'toLobby' });
  ok(lobby.phase === 'lobby' && !game(lobby) && P.Feri.a.alive, 'vissza az előszobába, mindenki újra él');

  /* --------------------------------------------- tímár, vadász, szerelmesek */
  {
    say(P.Anna, { t: 'roles', wolves: 1, roles: { cupid: true, hunter: true, tanner: true } });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'cupid', Béla: 'werewolf', Cili: 'hunter', Dani: 'villager', Emma: 'villager', Feri: 'tanner', Gabi: 'villager' });
    scatter(P);
    // Ámor: Dani + Emma
    place(P.Anna, ...plaza(0, 0)); place(P.Dani, ...plaza(10, 0));
    await sleep(60);
    await hold(P.Anna, 'E');
    place(P.Dani, ...plaza(200, 0)); place(P.Emma, ...plaza(-10, 0));
    await sleep(60);
    await hold(P.Anna, 'E');
    ok(game(lobby).lovers && game(lobby).lovers.includes(P.Dani.id) && game(lobby).lovers.includes(P.Emma.id), 'Ámor összekötötte Danit és Emmát');
    ok(P.Dani.ws.last('role').lover.name === 'Emma', 'Dani tudja, hogy Emma a párja');

    // Vadász halála → lövés
    await toPhase(lobby, 'night');
    await toPhase(lobby, 'day');
    await toPhase(lobby, 'vote');
    for (const n of Object.keys(P)) place(P[n], ...plaza(Math.random() * 60, Math.random() * 40));
    for (const n of ['Anna', 'Béla', 'Dani', 'Emma']) say(P[n], { t: 'vote', target: P.Cili.id });
    await toPhase(lobby, 'night');
    ok(!P.Cili.a.alive, 'a vadászt felakasztották');
    const sh = P.Cili.ws.last('shoot');
    ok(sh && sh.targets.length >= 3, 'a vadász lőhet (' + (sh && sh.targets.length) + ' célpont)');
    say(P.Cili, { t: 'shoot', target: P.Dani.id });
    ok(!P.Dani.a.alive && !P.Emma.a.alive, 'a vadász lelőtte Danit, Emma belehalt a bánatba');

    // Tímár akasztás → tímár nyer
    await toPhase(lobby, 'day');
    await toPhase(lobby, 'vote');
    for (const n of ['Anna', 'Béla', 'Feri', 'Gabi']) place(P[n], ...plaza(Math.random() * 60, Math.random() * 40));
    for (const n of ['Anna', 'Béla', 'Gabi']) say(P[n], { t: 'vote', target: P.Feri.id });
    await toPhase(lobby, 'night');
    const ov = P.Anna.ws.last('over');
    ok(ov && ov.result.headline.includes('tímár'), 'a felakasztott tímár győzött');
    say(P.Anna, { t: 'toLobby' });
  }

  /* ---------------------------- vén, kislány, csatlós, vadász csapda, bagoly */
  {
    say(P.Anna, { t: 'roles', wolves: 1, roles: { elder: true, littlegirl: true, minion: true, hunter: true, insomniac: true } });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'elder', Cili: 'littlegirl', Dani: 'minion', Emma: 'hunter', Feri: 'insomniac', Gabi: 'villager' });
    scatter(P);
    await toPhase(lobby, 'night');
    // csatlós tudja a farkasokat
    const dr = P.Dani.ws.all('role').pop();
    ok(dr.mates.some(m => m.name === 'Anna'), 'a csatlós tudja, hogy Anna a farkas');
    // lámpás eloltása
    const [lx, ly] = FALU.LAMPS[0];
    place(P.Dani, lx, ly + 14);
    await hold(P.Dani, 'R');
    ok(game(lobby).lampsOut.has(0), 'a csatlós eloltotta a lámpást');
    // vadász csapda + farkas belelép
    place(P.Emma, ...plaza(40, 40));
    await hold(P.Emma, 'R');
    ok(game(lobby).traps.length === 1, 'a vadász csapdát rakott');
    place(P.Anna, ...plaza(40 - 12, 40));
    await hold(P.Anna, 'R');
    say(P.Anna, { t: 'mv', x: P.Anna.a.x + 3, y: P.Anna.a.y, d: 2, m: 1 }); await sleep(55);
    say(P.Anna, { t: 'mv', x: P.Anna.a.x + 3, y: P.Anna.a.y, d: 2, m: 1 }); await sleep(55);
    say(P.Anna, { t: 'mv', x: P.Anna.a.x + 3, y: P.Anna.a.y, d: 2, m: 1 }); await sleep(55);
    ok(P.Anna.a.stunUntil > Date.now() && P.Gabi.ws.all('toast').some(m => m.text.includes('Csapda')), 'a farkas csapdába lépett, a falu hallotta');
    // vén túléli
    P.Anna.a.stunUntil = 0;
    place(P.Béla, P.Anna.a.x + 10, P.Anna.a.y);
    await sleep(60);
    await hold(P.Anna, 'E');
    ok(P.Béla.a.alive && !P.Béla.a.dyingUntil, 'a vén túlélte az első támadást');
    // kislány les: nagy látótáv
    placeHome(P.Cili, P.Cili.a.home);
    const ch = FALU.HOMES[P.Cili.a.home];
    const nWin = (() => { for (let y = ch.room.y0; y <= ch.room.y1; y++) for (let x = ch.room.x0; x <= ch.room.x1; x++) if (FALU.tileAt(x, y) === 'n') return [x * T + 8, (y + 1) * T + 8]; })();
    place(P.Cili, ...nWin);
    await hold(P.Cili, 'E');
    ok(P.Cili.a.peek, 'a kislány kilesett az ablakon');
    place(P.Anna, ch.front[0], ch.front[1] + 14 + 6 * T);   // messze, de semmi sincs közöttük (oldalt már tanya állhat)
    lobby.g.dirty = true; await sleep(80);
    const cs = P.Cili.ws.last('s');
    ok(cs.p.some(e => e[0] === P.Anna.id), 'a kislány messziről, névvel látja a farkast');
    ok((P.Anna.ws.last('s').eyes || []).includes(ch.id), 'a farkas látja a 👁 jelet a kislány házán');
    // bagoly: látogató
    placeHome(P.Feri, P.Feri.a.home);
    place(P.Gabi, P.Gabi.a.x, P.Gabi.a.y);
    await toPhase(lobby, 'day');
    ok(P.Feri.ws.all('clue').some(c => c.text.includes('🔦')), 'az éjjeliőr hajnali jelentést kapott');
    say(P.Anna, { t: 'toLobby' });
  }

  /* ------------------------------------------------ alakváltó, polgármester */
  {
    say(P.Anna, { t: 'roles', wolves: 1, roles: { doppelganger: true, seer: true, mayor: true } });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'mayor', Cili: 'villager', Dani: 'doppelganger', Emma: 'villager', Feri: 'seer', Gabi: 'villager' });
    scatter(P);
    // alakváltó lemásolja a látnokot
    place(P.Dani, ...plaza(0, 0)); place(P.Feri, ...plaza(10, 0));
    await sleep(60);
    await hold(P.Dani, 'E');
    ok(game(lobby).roles[P.Dani.id] === 'seer' && P.Dani.ws.last('role').role === 'seer', 'az alakváltó látnok lett');
    // polgármester: a főtéren felfedi magát
    place(P.Béla, 5 * T, 10 * T + 8);
    ok(!MODE._internal.actionsFor(lobby, P.Béla.a).R, 'a polgármester csak a főtéren fedheti fel magát');
    place(P.Béla, ...plaza(60, 30));
    const rv = MODE._internal.actionsFor(lobby, P.Béla.a).R;
    ok(rv && rv.id === 'reveal', 'a főtéren: „Felfedni magad: polgármester vagyok!”');
    await hold(P.Béla, 'R');
    ok(game(lobby).mayor === P.Béla.id, 'a polgármester felfedte magát');
    ok(P.Cili.ws.last('roster').players.find(p => p.id === P.Béla.id).mayor, 'mindenki látja, ki a polgármester');
    ok(P.Gabi.ws.all('toast').some(m => /polgármestere/.test(m.text)), 'a falu értesült róla');
    say(P.Anna, { t: 'toLobby' });
  }

  /* -------------------------------------------------------- farkasok győznek */
  {
    say(P.Anna, { t: 'recommend' });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'werewolf', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    for (const n of ['Dani', 'Emma', 'Feri']) { P[n].a.alive = false; }
    await toPhase(lobby, 'night');
    // most 2 farkas vs 2 falusi → a hajnali ellenőrzésnél vége
    await toPhase(lobby, 'day');
    const ov = P.Cili.ws.last('over');
    ok(ov && ov.result.headline.includes('farkasok'), 'a farkasok győztek, amikor annyian lettek, mint a falu');
  }

  /* ------------------------------------------- szükségletek: éhség, víz, tűz, olaj */
  {
    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', needs: 2 });
    say(P.Anna, { t: 'recommend' });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    scatter(P);
    const N = pl => pl.a.need;
    ok(N(P.Béla) && N(P.Béla).hunger === 85 && N(P.Béla).oil === 100, 'mindenki tele hassal és teli lámpással kezd');

    // Horgászat: kapáskor [E] → hal
    const [fx, fy] = FALU.FISH_SPOTS[0];
    place(P.Béla, fx, fy);
    say(P.Béla, { t: 'act', k: 'E', on: true });
    ok(!!P.Béla.a.fishing, 'Béla bedobta a horgot');
    P.Béla.a.fishing.biteAt = Date.now() - 100;
    say(P.Béla, { t: 'act', k: 'E', on: true });
    ok(N(P.Béla).basket.includes('fish'), 'kapáskor rántott: fogott egy halat');
    say(P.Béla, { t: 'act', k: 'E', on: true });
    say(P.Béla, { t: 'act', k: 'E', on: true });
    ok(P.Béla.ws.last('fish').s === 'early' && N(P.Béla).basket.length === 1, 'túl korai rántásnál elúszik a hal');

    // Kenyér a péktől, naponta egyszer
    place(P.Cili, FALU.BAKERY.x, FALU.BAKERY.y);
    await sleep(60);
    say(P.Cili, { t: 'act', k: 'E', on: true });
    ok(N(P.Cili).basket.includes('bread'), 'Cili kapott kenyeret');
    say(P.Cili, { t: 'act', k: 'E', on: true });
    ok(N(P.Cili).basket.length === 1, 'naponta csak egy kenyér jár');

    // Bogyó a bokorról
    const bushTile = (() => { for (let y = 0; y < FALU.H; y++) for (let x = 0; x < FALU.MAIN_W; x++) if (FALU.GRID[y][x] === 'B' && !FALU.blocked(x * T + 8, (y + 1) * T + 6)) return [x, y]; })();
    place(P.Dani, bushTile[0] * T + 8, (bushTile[1] + 1) * T + 6);
    await hold(P.Dani, 'E');
    ok(N(P.Dani).basket.includes('berries'), 'Dani bogyót szedett');

    // Favágás
    const treeTile = (() => { for (let y = 3; y < FALU.H; y++) for (let x = 3; x < FALU.MAIN_W - 3; x++) if (FALU.GRID[y][x] === 'T' && !FALU.blocked(x * T + 8, (y + 1) * T + 6)) return [x, y]; })();
    place(P.Emma, treeTile[0] * T + 8, (treeTile[1] + 1) * T + 6);
    await hold(P.Emma, 'E');
    await hold(P.Emma, 'E');
    ok(N(P.Emma).logs === 2, 'Emma vágott két fát');

    // Víz a kútból, ivás
    N(P.Feri).flask = 0; N(P.Feri).thirst = 20;
    place(P.Feri, 23 * T + 8, 17 * T + 8);
    await hold(P.Feri, 'E');
    ok(N(P.Feri).flask === 3, 'Feri megtöltötte a kulacsát');
    say(P.Feri, { t: 'key', k: 'T' });
    ok(N(P.Feri).flask === 2 && N(P.Feri).thirst >= 54, 'Feri ivott (szomjúság: ' + Math.round(N(P.Feri).thirst) + ')');

    // Kandalló: fa a tűzre, halsütés, evés
    const eh = FALU.HOMES[P.Emma.a.home];
    const hearth = (() => { for (let x = eh.room.x0; x <= eh.room.x1; x++) if (FALU.tileAt(x, eh.room.y0) === 'f') return [x * T + 8, (eh.room.y0 + 1) * T + 8]; })();
    lobby.g.game.fuel[eh.id] = 0;
    N(P.Emma).basket.push('fish');
    place(P.Emma, ...hearth);
    await sleep(60);
    say(P.Emma, { t: 'act', k: 'E', on: true });
    ok(lobby.g.game.fuel[eh.id] === 70 && N(P.Emma).logs === 0, 'Emma fát rakott a tűzre (tűz: ' + lobby.g.game.fuel[eh.id] + '%)');
    await hold(P.Emma, 'E');
    ok(N(P.Emma).basket.includes('cooked'), 'Emma megsütötte a halat');
    N(P.Emma).hunger = 30;
    say(P.Emma, { t: 'key', k: 'Q' });
    ok(N(P.Emma).hunger === 70 && !N(P.Emma).basket.includes('cooked'), 'Emma megette a sült halat (+40)');

    // Kamra
    N(P.Emma).basket = ['berries', 'bread'];
    const chest = (() => { for (let y = eh.room.y0; y <= eh.room.y1; y++) for (let x = eh.room.x0; x <= eh.room.x1; x++) if (FALU.tileAt(x, y) === 'c') return [x * T + 8 + (x === eh.room.x0 + 1 ? 14 : -14), y * T + 8]; })();
    place(P.Emma, ...chest);
    await sleep(60);
    say(P.Emma, { t: 'act', k: 'E', on: true });
    ok(lobby.g.game.pantry[eh.id].length === 2 && !N(P.Emma).basket.length, 'Emma elpakolt a kamrába');
    say(P.Emma, { t: 'act', k: 'E', on: true });
    ok(N(P.Emma).basket.length === 2, 'és ki is vette');

    // Kaja odaadása
    place(P.Gabi, P.Emma.a.x + 10, P.Emma.a.y);
    say(P.Emma, { t: 'key', k: 'G' });
    ok(N(P.Gabi).basket.length === 1 && N(P.Emma).basket.length === 1, 'Emma adott Gabinak ennivalót');

    // Olaj a templomban (nappal)
    const church = FALU.HOMES.find(h => h.kind === 'church');
    const altar = (() => { for (let y = church.room.y0; y <= church.room.y1; y++) for (let x = church.room.x0; x <= church.room.x1; x++) if (FALU.tileAt(x, y) === 'a') return [x * T + 8, (y + 1) * T + 8]; })();
    N(P.Cili).oil = 0;
    place(P.Cili, ...altar);
    await hold(P.Cili, 'E');
    ok(N(P.Cili).oil === 100, 'Cili olajat kapott a templomban');

    // Éjjel: lámpás nélkül alig látsz, a lámpást viszont messziről látni
    await toPhase(lobby, 'night');
    P.Anna.a.need.hunger = 50;
    lobby.g.needsAt = Date.now() - 1000; await sleep(120);
    ok(P.Anna.a.need.hunger === 100, 'a farkas nem éhezik');
    scatter(P);
    place(P.Béla, ...plaza(0, 0));
    place(P.Cili, ...plaza(3.5 * T, 0));
    N(P.Cili).lantern = false;
    N(P.Béla).lantern = false;
    lobby.g.dirty = true; await sleep(80);
    ok(!P.Béla.ws.last('s').p.some(e => e[0] === P.Cili.id), 'lámpás nélkül Béla nem látja a 3,5 csempére álló Cilit');
    N(P.Béla).lantern = true;
    lobby.g.dirty = true; await sleep(80);
    ok(P.Béla.ws.last('s').p.some(e => e[0] === P.Cili.id), 'lámpással már látja');
    place(P.Cili, 5 * T, 3 * T);
    N(P.Cili).lantern = true;
    place(P.Dani, 5 * T + 10 * T, 3 * T);
    N(P.Dani).lantern = false;
    lobby.g.dirty = true; await sleep(80);
    const cs2 = P.Dani.ws.last('s').p.find(e => e[0] === P.Cili.id);
    ok(cs2 && (cs2[5] & 256), 'a lámpással járó Cilit 10 csempéről is látni');

    // Éhhalál: két éhes éjszaka
    N(P.Feri).hunger = 0;
    await toPhase(lobby, 'day');
    ok(P.Feri.a.alive && N(P.Feri).bad === 1 && P.Feri.ws.all('toast').some(m => m.text.includes('Éhesen')), 'egy éhes éjszaka után Feri gyengül');
    const st = JSON.parse(JSON.stringify(require(path.join(REPO, 'falu-needs.js')).stateFor(lobby, lobby.g.needsCtx, P.Feri.a)));
    ok(st.weak && st.spd === 0.8, 'az éhező lassabb (sebesség ×' + st.spd + ')');
    await toPhase(lobby, 'vote');
    await toPhase(lobby, 'night');
    N(P.Feri).hunger = 0;
    await toPhase(lobby, 'day');
    ok(!P.Feri.a.alive && lobby.g.game.corpses.some(c => c.id === P.Feri.id && c.cause === 'starve'), 'a második éhes éjszaka után Feri éhen halt');
    const fd = P.Gabi.ws.all('death').find(d => d.id === P.Feri.id);
    ok(fd && !fd.cause && fd.text.includes('Holttestet találtak'), 'vizsgálós módban a hír nem árulja el az okot: ' + (fd && fd.text));
  }

  /* ------------------- farkasnév, ütközés, holttest-vizsgálat, alvás */
  {
    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', needs: 2, sleep: true, wolfName: 'close', bump: true, corpses: 'inspect' });
    ok(lobby.settings.wolfName === 'close' && lobby.settings.corpses === 'inspect' && lobby.settings.bump && lobby.settings.sleep, 'az új beállítások elmentve');
    say(P.Anna, { t: 'recommend' });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    scatter(P);

    // Ütközés: nem lehet ráállni a másikra
    place(P.Béla, ...plaza(0, 0));
    place(P.Cili, ...plaza(7, 0));
    P.Béla.ws.clear();
    say(P.Béla, { t: 'mv', x: P.Béla.a.x + 3, y: P.Béla.a.y, d: 2, m: 1 });
    ok(P.Béla.ws.last('fix') && P.Béla.a.x === plaza(0, 0)[0], 'nem lehet egymásba lépni');
    lobby.settings.bump = false;
    await sleep(60);
    say(P.Béla, { t: 'mv', x: P.Béla.a.x + 3, y: P.Béla.a.y, d: 2, m: 1 });
    ok(P.Béla.a.x > plaza(0, 0)[0], 'kikapcsolt ütközésnél át lehet menni');
    lobby.settings.bump = true;

    await toPhase(lobby, 'night');
    scatter(P);
    // Farkasnév: közelről felismerhető
    place(P.Anna, ...plaza(0, 0));
    await hold(P.Anna, 'R');
    place(P.Béla, ...plaza(40, 0));
    lobby.g.dirty = true; await sleep(80);
    const far = P.Béla.ws.last('s').p;
    ok(far.some(e => e[0].startsWith('w:')) && !far.some(e => e[0] === P.Anna.id), '3 csempéről csak egy névtelen farkas látszik');
    place(P.Béla, ...plaza(20, 0));
    lobby.g.dirty = true; await sleep(80);
    ok(P.Béla.ws.last('s').p.some(e => e[0] === P.Anna.id), 'közelről felismerhető: Béla látja, hogy Anna az');
    lobby.settings.wolfName = 'always';
    place(P.Béla, ...plaza(50, 0));
    lobby.g.dirty = true; await sleep(80);
    ok(P.Béla.ws.last('s').p.some(e => e[0] === P.Anna.id), '„mindig látható” módban messziről is');
    lobby.settings.wolfName = 'hidden';

    // Alvás: Cili otthon lefekszik, nem lát semmit, a dörömbölésre felriad
    const ch = FALU.HOMES[P.Cili.a.home];
    const bed = (() => { for (let y = ch.room.y0; y <= ch.room.y1; y++) for (let x = ch.room.x0; x <= ch.room.x1; x++) if (FALU.tileAt(x, y) === 'v') return [x * T + 8 + (x === ch.room.x0 + 1 ? 14 : -14), y * T + 8]; })();
    P.Cili.a.need.rest = 30;
    place(P.Cili, ...bed);
    await sleep(60);
    say(P.Cili, { t: 'act', k: 'E', on: true });
    ok(P.Cili.a.sleeping, 'Cili lefeküdt aludni');
    lobby.g.dirty = true; await sleep(80);
    ok(P.Cili.ws.last('s').p.length === 1, 'alvás közben nem lát senkit (csak magát)');
    say(P.Cili, { t: 'mv', x: P.Cili.a.x + 3, y: P.Cili.a.y, d: 2, m: 1 });
    ok(P.Cili.ws.last('fix'), 'alvás közben nem mozoghat');
    lobby.g.needsAt = Date.now() - 3000; await sleep(120);
    ok(P.Cili.a.need.rest > 30, 'alvás közben kipiheni magát (' + Math.round(P.Cili.a.need.rest) + ')');
    P.Anna.a.stunUntil = 0;
    placeFront(P.Anna, ch.id);
    await sleep(60);
    say(P.Anna, { t: 'act', k: 'E', on: true });
    P.Anna.a.hold.nextNoise = 0;
    await sleep(120);
    ok(!P.Cili.a.sleeping, 'a dörömbölésre Cili felriadt');
    say(P.Anna, { t: 'act', k: 'E', on: false });

    // Kimerültség: elbóbiskol az utcán
    P.Dani.a.need.rest = 0; P.Dani.a.need.dozeAt = Date.now() - 1;
    lobby.g.needsAt = Date.now() - 1000; await sleep(120);
    ok(P.Dani.a.sleeping && P.Dani.a.sleepUntil > Date.now(), 'kimerülten Dani elbóbiskolt');

    // Holttest-vizsgálat
    P.Anna.a.stunUntil = 0;
    place(P.Anna, ...plaza(0, 40)); place(P.Emma, ...plaza(12, 40));
    lobby.g.game.killUsed = false;
    await sleep(60);
    await hold(P.Anna, 'E');
    P.Emma.a.dyingUntil = Date.now();
    await sleep(120);
    ok(!P.Emma.a.alive, 'Emma meghalt');
    const cl = P.Gabi.ws.last('corpses');
    await toPhase(lobby, 'day');
    const ec = P.Gabi.ws.last('corpses').list.find(c => c.id === P.Emma.id);
    ok(ec && !ec.cause && ec.look === 'blood', 'a holttesten vér látszik, de az ok nincs kiírva');
    place(P.Gabi, ec.x + 10, ec.y);
    await sleep(60);
    await hold(P.Gabi, 'E');
    const ic = P.Gabi.ws.all('clue').pop();
    ok(ic && ic.text.includes('karmolás'), 'Gabi megvizsgálta: ' + (ic && ic.text));
  }

  /* ---------------------------------------------------------------- térképek */
  {
    say(P.Anna, { t: 'toLobby' });
    say(P.Béla, { t: 'opts', map: 'strand' });
    ok(lobby.settings.map !== 'strand', 'nem gazda nem választhat térképet');
    say(P.Anna, { t: 'opts', map: 'nincsilyen' });
    ok(lobby.settings.map === 'nyar', 'ismeretlen térképet nem fogad el');
    say(P.Anna, { t: 'opts', map: 'strand', needs: 2 });
    ok(lobby.settings.map === 'strand', 'a gazda strandot választott');
    say(P.Anna, { t: 'recommend' });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    scatter(P);
    const W = FALU.get('strand', lobby.settings.houses);
    const [sx, sy] = W.FISH_SPOTS.find(([x, y]) => y > 28 * T);
    place(P.Béla, sx, sy);
    await sleep(60);
    say(P.Béla, { t: 'act', k: 'E', on: true });
    ok(!!P.Béla.a.fishing, 'a strandon a tengerparton lehet horgászni');
    say(P.Béla, { t: 'act', k: 'E', on: true });
    await toPhase(lobby, 'night');
    P.Cili.a.need.warm = 50;
    lobby.g.needsAt = Date.now() - 3000; await sleep(150);
    ok(P.Cili.a.need.warm >= 50, 'a strandon éjjel sem fázol (meleg: ' + Math.round(P.Cili.a.need.warm) + ')');
    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', map: 'tel' });
    say(P.Anna, { t: 'start' });
    scatter(P);
    await toPhase(lobby, 'night');
    P.Cili.a.need.warm = 50;
    lobby.g.needsAt = Date.now() - 3000; await sleep(150);
    ok(P.Cili.a.need.warm < 50, 'télen éjjel kint gyorsan fázol (meleg: ' + Math.round(P.Cili.a.need.warm) + ')');
  }

  /* ------------------------------------------------- saját elrendezések */
  {
    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', map: 'hegy' });
    const HG = FALU.get('hegy', lobby.settings.houses);
    ok(Object.values(P).every(pl => !HG.blocked(pl.a.x, pl.a.y) && HG.inPlaza(pl.a.x, pl.a.y)), 'térképváltáskor mindenki az új főtérre kerül');
    say(P.Anna, { t: 'recommend' });
    say(P.Anna, { t: 'start' });
    ok(Object.values(P).every(pl => HG.HOMES[pl.a.home] && (HG.HOMES[pl.a.home].kind === 'house' || HG.HOMES[pl.a.home].kind === 'hut')), 'az otthonok a hegyi térkép házai');
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    // Kilátás: a felső és az alsó falu közti sziklafal eltakar
    const up = [20 * T + 8, 12 * T + 8], down = [20 * T + 8, 19 * T + 8];
    ok(!HG.blocked(...up) && !HG.blocked(...down), 'mindkét pont járható');
    place(P.Béla, ...up); place(P.Cili, ...down);
    lobby.g.dirty = true; await sleep(80);
    ok(!P.Béla.ws.last('s').p.some(e => e[0] === P.Cili.id), 'a sziklafal eltakarja a lenti Cilit (nappal is, 7 csempéről)');
    place(P.Cili, 26 * T + 8, 12 * T + 8);
    lobby.g.dirty = true; await sleep(80);
    ok(P.Béla.ws.last('s').p.some(e => e[0] === P.Cili.id), 'ugyanazon a szinten látják egymást');
    // Nyom: a környék neve
    const wolfHome = HG.HOMES[P.Anna.a.baseHome];
    const clueText = MODE._internal.makeClue(lobby, P.Béla.id, 1) + ' ' + MODE._internal.makeClue(lobby, P.Béla.id, 2);
    ok(wolfHome.district && typeof clueText === 'string', 'a farkas háza: ' + wolfHome.district);

    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', map: 'tel' });
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    const TL = FALU.get('tel', lobby.settings.houses);
    await toPhase(lobby, 'night');
    const sp = TL.SPAWNS[0];
    place(P.Béla, sp[0], sp[1]);
    for (let i = 0; i < 8; i++) { const nx = P.Béla.a.x + 3; if (TL.blocked(nx, P.Béla.a.y)) break; say(P.Béla, { t: 'mv', x: nx, y: P.Béla.a.y, d: 2, m: 1 }); await sleep(55); }
    ok(lobby.g.game.pendingPrints.some(p => p[3] === 1), 'télen a falusi is csizmanyomot hagy a hóban');
    await toPhase(lobby, 'day');
    ok(P.Gabi.ws.last('prints').list.some(p => p[3] === 1), 'reggel a csizmanyomok látszanak');

    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', map: 'strand' });
    const SD = FALU.get('strand', lobby.settings.houses);
    const westHomes = SD.HOMES.filter(h => h.district && h.district.includes('nyugati')).length;
    const eastHomes = SD.HOMES.filter(h => h.district && h.district.includes('keleti')).length;
    const S12 = FALU.get('strand', 12);
    const w12 = S12.HOMES.filter(h => h.district && h.district.includes('nyugati')).length;
    const e12 = S12.HOMES.filter(h => h.district && h.district.includes('keleti')).length;
    ok(w12 === 5 && e12 === 7, 'teli strandon a lagúna két partján 5 és 7 ház áll');
    ok(westHomes > 0 && eastHomes > 0 && westHomes + eastHomes === lobby.settings.houses, 'kevesebb játékosnál is mindkét parton van ház (' + westHomes + '+' + eastHomes + ')');
    ok(SD.tileAt(23, 9) === '#' && SD.tileAt(23, 26) === '#' && SD.solidTile(23, 15), 'két híd van, köztük víz');
  }

  /* --------------------------------------------------------- gazdaváltás */
  {
    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', map: 'nyar' });
    say(P.Anna, { t: 'start' });
    ok(lobby.hostId === P.Anna.id, 'Anna a gazda');
    P.Anna.ws.close();
    await sleep(120);
    ok(lobby.hostId === P.Anna.id, 'egy rövid kiesés után még Anna a gazda (türelmi idő)');
    lobby.g.hostGoneAt = Date.now() - 16000;
    await sleep(120);
    ok(lobby.hostId !== P.Anna.id && P.Béla.ws.all('toast').some(m => m.text.includes('új szobagazda')), 'a türelmi idő után más lett a gazda');
    const newHost = Object.values(P).find(pl => pl.id === lobby.hostId);
    say(newHost, { t: 'toLobby' });
    ok(lobby.phase === 'lobby', 'az új gazda vissza tudja vinni a társaságot az előszobába');
    // Anna visszajön
    const ws2 = new FakeWS(); MODE.connect(lobby, P.Anna.p, ws2); P.Anna.ws = ws2;
    await sleep(80);
    ok(lobby.hostId === newHost.id, 'Anna visszatérése után is az új gazda marad');
    // a Kilépés gombbal kilépő gazda azonnal átadja
    say(newHost, { t: 'leaving' }); newHost.ws.close();
    await sleep(120);
    ok(lobby.hostId !== newHost.id, 'a Kilépés gombbal távozó gazda azonnal átadja a szerepet');
    const ws3 = new FakeWS(); MODE.connect(lobby, newHost.p, ws3); newHost.ws = ws3;
    await sleep(60);
  }

  /* ---------------------------------------------------- véletlen események */
  {
    say(P.Anna, { t: 'toLobby' });
    say(P.Anna, { t: 'opts', events: true, map: 'nyar', needs: 2 });
    ok(lobby.settings.events === true, 'a véletlen események bekapcsolva');
    say(P.Anna, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    scatter(P);
    const g = () => lobby.g.game;
    const force = key => { g().event = { key, phase: 'x' }; lobby.g.dirty = true; };
    await toPhase(lobby, 'night');

    // Telihold: a farkas gyorsabb
    place(P.Anna, ...plaza(0, 0));
    await hold(P.Anna, 'R');
    force(null); g().event = null;
    const W0 = FALU.get('nyar', lobby.settings.houses);
    const step = 72 * 1.35 * 0.35 + 3;
    force('moon');
    P.Anna.a.budget = 0; P.Anna.a.lastMove = Date.now() - 1000;
    P.Anna.ws.clear();
    say(P.Anna, { t: 'mv', x: P.Anna.a.x + 32, y: P.Anna.a.y, d: 2, m: 1 });
    ok(!P.Anna.ws.last('fix'), 'teliholdkor a farkas nagyobbat léphet (gyorsabb)');

    // Vihar: kialszanak a lámpások, kisebb a látótáv
    force('storm');
    const [lx, ly] = W0.LAMPS[0];
    place(P.Béla, lx, ly + 12);
    place(P.Cili, lx + 10 * T, ly + 12);
    lobby.g.dirty = true; await sleep(80);
    ok(!P.Cili.ws.last('s').p.some(e => e[0] === P.Béla.id), 'viharban a lámpás alatt állót sem látni messziről');
    place(P.Cili, lx + 3.5 * T, ly + 12);
    lobby.g.dirty = true; await sleep(80);
    ok(!P.Cili.ws.last('s').p.some(e => e[0] === P.Béla.id), 'viharban 3,5 csempéről sem látni (lámpással sem)');

    // Hajnal után a következő nap: vásárnap
    g().event = null;
    await toPhase(lobby, 'day');
    g().event = { key: 'market' }; g().breadPer = 2; g().breadLeft = 10;
    place(P.Dani, W0.BAKERY.x, W0.BAKERY.y);
    await sleep(60);
    say(P.Dani, { t: 'act', k: 'E', on: true });
    say(P.Dani, { t: 'act', k: 'E', on: true });
    ok(P.Dani.a.need.basket.filter(f => f === 'bread').length === 2, 'vásárnapon két kenyér jár');

    // Köd nappal: 7 csempén túl nem látni
    force('fog');
    place(P.Emma, ...plaza(0, 0)); place(P.Feri, ...plaza(8 * T, 0));
    lobby.g.dirty = true; await sleep(80);
    ok(!P.Emma.ws.last('s').p.some(e => e[0] === P.Feri.id), 'ködben nappal 8 csempéről nem látni');
    place(P.Feri, ...plaza(5 * T, 0));
    lobby.g.dirty = true; await sleep(80);
    ok(P.Emma.ws.last('s').p.some(e => e[0] === P.Feri.id), 'ködben 5 csempéről még látni');

    // Esemény-dobás: elég sok próbálkozásból mindegyik előfordul
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      g().day = 3;
      MODE._internal.rollEvent(lobby, i % 2 ? 'night' : 'day');
      if (g().event) seen.add(g().event.key);
    }
    ok(['moon', 'storm', 'market', 'fog'].every(k => seen.has(k)), 'mind a négy esemény előfordul: ' + [...seen].join(', '));
    g().event = null;
  }

  /* ------------------------------------------------------------ néző mód */
  {
    say(P.Anna, { t: 'toLobby' });
    const host = Object.values(P).find(pl => pl.id === lobby.hostId);
    say(host, { t: 'opts', events: false });
    say(host, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    scatter(P);
    // Új érkező futó játékba
    const sp = srv.addPlayer(lobby, 'Néző'); sp.spectator = true;
    const sws = new FakeWS(); MODE.connect(lobby, sp, sws);
    await sleep(80);
    const sa = lobby.g.avatars[sp.id];
    ok(sa && !sa.alive && sa.spectator, 'a futó játékba érkező néző szellemként jelenik meg');
    ok(!lobby.g.game.roles[sp.id], 'a néző nem kap szerepet');
    ok(P.Béla.ws.last('roster').players.find(p => p.id === sp.id).spectator, 'a többiek látják, hogy néző');
    await toPhase(lobby, 'night');
    place(P.Anna, ...plaza(0, 0));
    await hold(P.Anna, 'R');
    place(P.Béla, ...plaza(20, 0));
    sa.x = plaza(40, 0)[0]; sa.y = plaza(40, 0)[1]; sa.area = 0;
    lobby.g.dirty = true; await sleep(80);
    ok(!P.Béla.ws.last('s').p.some(e => e[0] === sp.id), 'az élők nem látják a nézőt');
    ok(sws.last('s').p.some(e => e[0] === P.Anna.id), 'a néző látja, ki a farkas (név szerint)');
    sws.clear(); P.Béla.ws.clear();
    sws.emit('message', JSON.stringify({ t: 'say', text: 'helló' }));
    await sleep(30);
    ok(!P.Béla.ws.all('say').length, 'az élők nem hallják a nézőt');
    const ev = MODE._internal.evaluate(lobby, 'night');
    ok(!ev, 'a néző nem számít bele a győzelembe');
    say(host, { t: 'toLobby' });
    ok(!sp.spectator && lobby.g.avatars[sp.id].alive, 'új körben a néző már rendes játékos');
    sws.close();
    const i = lobby.players.indexOf(sp); if (i >= 0) lobby.players.splice(i, 1);
    await sleep(80);
  }

  /* ------------------------------------------------------- gyorsjelzések */
  {
    const host = Object.values(P).find(pl => pl.id === lobby.hostId);
    say(host, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    scatter(P);
    place(P.Béla, ...plaza(0, 0)); place(P.Cili, ...plaza(10, 0)); place(P.Dani, ...plaza(5 * T, 0));
    P.Emma.a.x = 5 * T; P.Emma.a.y = 31 * T; // messze
    for (const pl of Object.values(P)) pl.ws.clear();
    say(P.Béla, { t: 'ping', k: 1 });
    const pg = P.Dani.ws.last('ping');
    ok(pg && pg.k === 1 && pg.target === 'Cili', 'a „Gyanús!” a mellette álló Cilire mutat');
    ok(!P.Emma.ws.last('ping'), 'a messzi Emma nem látja a jelzést');
    say(P.Béla, { t: 'ping', k: 2 });
    ok(P.Dani.ws.all('ping').length === 1, 'két jelzés között várni kell (nincs spam)');
    P.Béla.a.lastPing = 0;
    say(P.Béla, { t: 'ping', k: 4 });
    ok(P.Dani.ws.last('ping').k === 4, 'a „Segítség!” jelzés is megérkezik');
  }

  /* ------------------------------------------- eszköztár: a kiválasztott étel */
  {
    const host = Object.values(P).find(pl => pl.id === lobby.hostId);
    say(host, { t: 'toLobby' });
    say(host, { t: 'opts', needs: 2 });
    say(host, { t: 'start' });
    setRoles(lobby, P, { Anna: 'werewolf', Béla: 'villager', Cili: 'villager', Dani: 'villager', Emma: 'villager', Feri: 'villager', Gabi: 'villager' });
    const n = P.Béla.a.need;
    n.basket = ['berries', 'bread', 'fish']; n.hunger = 40; n.eatAt = 0;
    say(P.Béla, { t: 'key', k: 'Q', i: 2 });
    ok(n.basket.join() === 'berries,bread' && n.hunger === 54, 'a sávban kiválasztott halat ette meg (nem a kenyeret)');
    n.eatAt = 0;
    say(P.Béla, { t: 'key', k: 'Q', i: 9 });
    ok(n.basket.join() === 'berries' && n.hunger === 84, 'érvénytelen helynél a legjobb ételt eszi (a kenyeret)');
    place(P.Béla, ...plaza(0, 0)); place(P.Cili, ...plaza(8, 0));
    P.Cili.a.need.basket = [];
    n.basket = ['berries', 'bread'];
    say(P.Béla, { t: 'key', k: 'G', i: 1 });
    ok(n.basket.join() === 'berries' && P.Cili.a.need.basket.join() === 'bread', 'a kiválasztott kenyeret adta oda Cilinek');
  }

  /* ------------------------------------- dinamikus házszám, kezdés a ház előtt */
  {
    const { lobby: L3, P: Q } = setup(['Ági', 'Bori', 'Csaba']);
    ok(L3.settings.houses === 4, '3 játékosnál 4 lakóház épül (a legkevesebb)');
    ok(FALU.get(L3.settings.map, L3.settings.houses).RESIDENCES.length === 4, 'a világban tényleg 4 lakóház van');
    // Egy negyedik és ötödik játékos érkezik: a falu nő
    for (const n of ['Dóra', 'Ede']) { const p = srv.addPlayer(L3, n); const ws = new FakeWS(); MODE.connect(L3, p, ws); Q[n] = { p, ws, id: p.id, get a() { return L3.g.avatars[p.id]; } }; }
    say(Q.Ági, { t: 'recommend' });   // ez is újraküldi az előszoba állapotát
    ok(L3.settings.houses === 5, 'öt játékosnál 5 ház');
    const W5 = FALU.get(L3.settings.map, 5);
    ok(Object.values(Q).every(pl => !W5.blocked(pl.a.x, pl.a.y)), 'senki sem ragadt bele egy újonnan épült házba');
    ok(FALU.get('nyar', 30).RESIDENCES.length === 12, '12 fölött sem lesz több ház (ketten laknak egyben)');
    // Kezdés: mindenki a saját ajtaja előtt
    say(Q.Ági, { t: 'recommend' });
    say(Q.Ági, { t: 'start' });
    ok(L3.phase === 'play', 'a kis játék elindult');
    const near = Object.values(Q).every(pl => {
      const h = W5.HOMES[pl.a.home];
      return h && pl.a.area === 0 && Math.hypot(pl.a.x - h.front[0], pl.a.y - h.front[1]) <= 21;
    });
    ok(near, 'mindenki a saját háza ajtaja előtt kezd');
    ok(Object.values(Q).every(pl => pl.ws.all('fix').length > 0), 'a kezdőhelyet minden kliens megkapja');
    // Játék közben új néző érkezik: a házak száma nem változik
    const sp = srv.addPlayer(L3, 'Néző'); sp.spectator = true; MODE.connect(L3, sp, new FakeWS());
    ok(L3.settings.houses === 5, 'játék közben a házak száma rögzített');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------------------- előbeállítások */
  {
    const fresh = srv.makeLobby('falu');
    ok(fresh.settings.preset === 'normal' && fresh.settings.needs === 2 && fresh.settings.needsAll && !fresh.settings.sleep && fresh.settings.nightTasks,
      'új szoba: normál mód (evés, ivás, favágás, olaj, éjjeli feladatok; nincs alvás)');
    const { lobby: LP, P: Q } = setup(['Olga', 'Peti', 'Rozi', 'Sanyi', 'Tibi', 'Ubul', 'Vali', 'Zoli']);
    say(Q.Olga, { t: 'opts', preset: 'simple' });
    const simpleRoles = Object.keys(LP.settings.selected.roles).filter(k => LP.settings.selected.roles[k]);
    ok(LP.settings.preset === 'simple' && simpleRoles.every(k => ['seer', 'bodyguard', 'witch'].includes(k)), 'egyszerű módban csak könnyű szerepek: ' + simpleRoles.join(', '));
    ok(LP.settings.needs === 0 && LP.settings.nightTasks === false, 'egyszerű mód: nincs szükséglet, nincs éjjeli feladat');
    say(Q.Olga, { t: 'opts', preset: 'full' });
    ok(LP.settings.preset === 'full' && LP.settings.sleep === true, 'teljes mód: alvás is');
    say(Q.Olga, { t: 'opts', preset: 'normal' });
    say(Q.Olga, { t: 'opts', needsAll: false, nightTasks: false });
    ok(LP.settings.preset === 'custom', 'ha a gazda egyenként átállít valamit, „egyéni” lesz');
    say(Q.Olga, { t: 'start' });
    const n = Q.Peti.a.need;
    n.thirst = 30; n.warm = 30; n.oil = 30;
    await sleep(500);
    ok(n.thirst === 100 && n.warm === 100 && n.oil === 100, 'csak-erő módban nincs szomjúság, fagyás, olajfogyás');
    const st = Q.Peti.ws.last('needs');
    ok(st && st.on && st.all === false, 'a kliens tudja, hogy csak az erő sáv kell');
    LP.g.clock.end = Date.now(); await sleep(120);   // éjszaka
    const tk = FALU.get(LP.settings.map, LP.settings.houses).TASKS[0];
    place(Q.Peti, tk.x, tk.y);
    const E = MODE._internal.actionsFor(LP, Q.Peti.a).E;
    ok(!E || E.id !== 'task', 'kikapcsolva nincsenek éjjeli ✦ feladatok');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ------------------------------------- bíróság, végrendelet, hirdetőtábla, szellemek */
  {
    const { lobby: LB, P: B } = setup(['Ádám', 'Bea', 'Csilla', 'Dénes', 'Edit']);
    Object.assign(LB.settings, { trial: true, corpses: 'inspect', needs: 0 });
    say(B.Ádám, { t: 'start' });
    setRoles(LB, B, { Ádám: 'werewolf', Bea: 'seer', Csilla: 'villager', Dénes: 'villager', Edit: 'villager' });
    say(B.Bea, { t: 'will', text: 'Látnok vagyok. Ádám gyanús!' });
    ok(B.Bea.a.will === 'Látnok vagyok. Ádám gyanús!' && B.Bea.ws.last('will').text === B.Bea.a.will, 'a végrendelet elmentődött');
    const G = LB.g.game;
    // a szavazás: mindenki Ádámra a főtéren
    await toPhase(LB, 'vote');
    ok(LB.g.clock.phase === 'vote', 'szavazás van');
    for (const [i, n] of ['Bea', 'Csilla', 'Dénes', 'Edit'].entries()) place(B[n], ...plaza(i * 12, 0));
    place(B.Ádám, ...plaza(0, 20));
    for (const n of ['Bea', 'Csilla', 'Dénes']) say(B[n], { t: 'vote', target: B.Ádám.id });
    say(B.Edit, { t: 'vote', target: B.Bea.id });
    LB.g.clock.end = Date.now(); await sleep(120);
    ok(LB.g.clock.phase === 'trial' && G.trial && G.trial.pid === B.Ádám.id, 'a legtöbb szavazat után Ádám bíróság elé került');
    const W = FALU.get(LB.settings.map, LB.settings.houses);
    ok(Math.hypot(B.Ádám.a.x - W.GALLOWS.x, B.Ádám.a.y - ((W.GALLOWS_TILE[1] + 1) * T + 10)) < 2, 'a vádlott az akasztófa elé állt');
    ok(B.Edit.ws.last('trial').pid === B.Ádám.id, 'mindenki tudja, ki a vádlott');
    for (const pl of Object.values(B)) pl.ws.clear();
    B.Ádám.a.lastSay = 0;
    say(B.Ádám, { t: 'say', text: 'Ártatlan vagyok!' });
    const heard = B.Edit.ws.last('say');
    ok(heard && heard.ch === 'védőbeszéd' && heard.text === 'Ártatlan vagyok!', 'a védőbeszédet mindenki hallja, bárhol van');
    B.Bea.a.lastSay = 0;
    say(B.Bea, { t: 'say', text: 'Hazudik!' });
    ok(!B.Edit.ws.last('say') || B.Edit.ws.last('say').text !== 'Hazudik!', 'védőbeszéd alatt a többiek nem beszélhetnek');
    const fx0 = B.Ádám.a.x;
    say(B.Ádám, { t: 'mv', x: fx0 + 3, y: B.Ádám.a.y, d: 0, m: 1 });
    ok(B.Ádám.a.x === fx0, 'a vádlott nem mozdulhat');
    LB.g.clock.end = Date.now(); await sleep(120);
    ok(LB.g.clock.phase === 'judge', 'jön az ítélet');
    say(B.Ádám, { t: 'judge', v: 'innocent' });
    ok(!G.trial.judge[B.Ádám.id], 'a vádlott nem szavazhat magáról');
    say(B.Bea, { t: 'judge', v: 'guilty' }); say(B.Csilla, { t: 'judge', v: 'guilty' }); say(B.Dénes, { t: 'judge', v: 'innocent' });
    LB.g.clock.end = Date.now(); await sleep(120);
    const vd = B.Edit.ws.last('verdict');
    ok(vd && vd.guilty === 2 && vd.innocent === 1, 'ítélet: 2 bűnös, 1 ártatlan');
    ok(!B.Ádám.a.alive, 'bűnös többséggel felakasztották');
    ok(G.result && /falu/i.test(G.result.headline), 'az egyetlen farkas halálával a falu nyert');
    const entry = (B.Edit.ws.last('board').list || []).find(e => e.id === B.Ádám.id);
    ok(entry && entry.cause === 'vote' && entry.day >= 1, 'a hirdetőtáblán: ki, mikor, hogyan');
    const ov = B.Edit.ws.last('over');
    ok(ov && ov.timeline.some(e => /Szavazás/.test(e.text)) && ov.timeline.some(e => /Bíróság/.test(e.text)) && ov.timeline.some(e => /☠️/.test(e.text)),
      'a játék végén visszajátszás: szavazás, bíróság, halál');
  }
  {
    // Felmentés, végrendelet a táblán, vizsgálat után a halál oka, szellemek csevegése
    const { lobby: LC, P: C } = setup(['Feri', 'Gizi', 'Hugó', 'Ica', 'Jenő', 'Kata']);
    Object.assign(LC.settings, { trial: true, corpses: 'inspect', needs: 0 });
    say(C.Feri, { t: 'start' });
    setRoles(LC, C, { Feri: 'werewolf', Gizi: 'seer', Hugó: 'villager', Ica: 'villager', Jenő: 'villager', Kata: 'werewolf' });
    const G = LC.g.game;
    say(C.Gizi, { t: 'will', text: 'Feri farkas.' });
    await toPhase(LC, 'vote');
    for (const [i, n] of ['Feri', 'Gizi', 'Hugó', 'Ica', 'Jenő', 'Kata'].entries()) place(C[n], ...plaza(i * 10, 0));
    for (const n of ['Feri', 'Hugó', 'Ica']) say(C[n], { t: 'vote', target: C.Jenő.id });
    LC.g.clock.end = Date.now(); await sleep(120);
    LC.g.clock.end = Date.now(); await sleep(120);
    for (const n of ['Feri', 'Gizi', 'Hugó', 'Kata']) say(C[n], { t: 'judge', v: 'innocent' });
    say(C.Ica, { t: 'judge', v: 'guilty' });
    G.mayor = C.Ica.id;   // Ica a felfedett polgármester: a szavazata kettőt ér
    LC.g.clock.end = Date.now(); await sleep(120);
    ok(C.Hugó.ws.last('verdict').guilty === 2 && C.Hugó.ws.last('verdict').innocent === 4, 'a polgármester ítélet-szavazata kettőt ér (2 : 4)');
    ok(C.Jenő.a.alive && LC.g.clock.phase === 'night', 'ártatlan többséggel felmentették, jön az éjszaka');
    // Éjjel a farkas megöli Gizit — a táblára a végrendelete is kikerül, a halál oka még titok
    C.Feri.a.wolfForm = true;
    place(C.Gizi, ...plaza(0, 0)); place(C.Feri, ...plaza(8, 0));
    await hold(C.Feri, 'E');
    if (C.Gizi.a.dyingUntil) { C.Gizi.a.dyingUntil = Date.now(); await sleep(120); }
    await toPhase(LC, 'day');
    const e = (C.Hugó.ws.last('board').list || []).find(x => x.id === C.Gizi.id);
    ok(e && e.will === 'Feri farkas.', 'a végrendelet kikerült a hirdetőtáblára');
    ok(G.timeline.some(x => x.night && /támadott/.test(x.text) && /Feri/.test(x.text)), 'a visszajátszásban ott az éjszakai támadás, a farkas nevével');
    ok(e && e.cause === null, 'vizsgálós módban a halál oka a táblán még ismeretlen');
    const corpse = G.corpses.find(c => c.id === C.Gizi.id);
    place(C.Hugó, corpse.x + 6, corpse.y);
    await hold(C.Hugó, 'E');
    const e2 = (C.Ica.ws.last('board').list || []).find(x => x.id === C.Gizi.id);
    ok(e2 && e2.cause === 'wolf' && e2.by === 'Hugó', 'megvizsgálás után a táblán: farkas ölte meg (Hugó vizsgálta)');
    // A hirdetőtábla elolvasása az E-vel
    const BW = FALU.get(LC.settings.map, LC.settings.houses).BOARD;
    place(C.Ica, BW.x, BW.y);
    const act = MODE._internal.actionsFor(LC, C.Ica.a).E;
    ok(act && act.id === 'board', 'a tábla előtt: „Hirdetőtábla elolvasása”');
    say(C.Ica, { t: 'act', k: 'E', on: true }); await sleep(80);
    ok(C.Ica.ws.last('boardOpen'), 'megnyílik a tábla');
    // Szellemek: a halott Gizi beszél — csak a halottak hallják
    for (const pl of Object.values(C)) pl.ws.clear();
    C.Gizi.a.lastSay = 0;
    say(C.Gizi, { t: 'say', text: 'Feri volt az!' });
    ok(!C.Hugó.ws.last('say'), 'az élők nem hallják a szellemet');
    C.Jenő.a.alive = false;
    C.Gizi.a.lastSay = 0;
    say(C.Gizi, { t: 'say', text: 'Hallasz?' });
    const gh = C.Jenő.ws.last('say');
    ok(gh && gh.ch === 'szellem' && gh.text === 'Hallasz?', 'a halottak hallják egymást, bárhol vannak');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------------------- Vadászat mód */
  {
    const { lobby: LH, P: H } = setup(['Lili', 'Misi', 'Nóra', 'Ottó', 'Panni']);
    say(H.Lili, { t: 'opts', variant: 'hunt', huntSec: 120 });
    ok(LH.settings.variant === 'hunt', 'a gazda a Vadászat módot választotta');
    say(H.Lili, { t: 'start' });
    const G = LH.g.game;
    const roles = Object.values(G.roles);
    ok(LH.phase === 'play' && LH.g.clock.phase === 'hunt', 'elindult a vadászat');
    ok(roles.filter(r => r === 'werewolf').length === 1 && roles.filter(r => r === 'gunner').length === 1, 'egy farkas, egy puskás vadász, a többiek falusiak');
    ok(G.hunt.coins.length >= 8, 'arany szóródott a faluba');
    // determinisztikus szerepek a teszthez
    for (const [n, r] of Object.entries({ Lili: 'werewolf', Misi: 'gunner', Nóra: 'villager', Ottó: 'villager', Panni: 'villager' })) { G.roles[H[n].id] = r; G.shown[H[n].id] = r; }
    G.hunt.gunOwner = H.Misi.id;
    scatter(H);
    // aranygyűjtés: rálép
    const c = G.hunt.coins[0];
    place(H.Nóra, c.x, c.y);
    await sleep(500);
    ok((G.hunt.got[H.Nóra.id] || 0) >= 1 && H.Nóra.ws.last('coins').mine >= 1, 'Nóra felszedett egy aranyat');
    ok((LH.g.wallet || {})['Nóra'] >= 1, 'az arany a pénztárcájába került (később boltban költhető)');
    scatter(H);
    // a farkas megtámad egy falusit
    place(H.Ottó, ...plaza(0, 0)); place(H.Lili, ...plaza(10, 0));
    const k0 = MODE._internal.actionsFor(LH, H.Lili.a);
    ok(k0.E && !k0.E.id && k0.R && k0.R.id === 'transform', 'emberként a farkas nem tud ölni, előbb át kell változnia');
    await hold(H.Lili, 'R');
    ok(H.Lili.a.wolfForm, 'a farkas átváltozott');
    const ka = MODE._internal.actionsFor(LH, H.Lili.a).E;
    ok(ka && ka.id === 'hkill', 'farkasként a közelben álló falusit megtámadhatja');
    say(H.Lili, { t: 'claw', target: H.Ottó.id }); await sleep(80);
    ok(!H.Ottó.a.alive, 'kattintásra a farkas megölte Ottót');
    const kfx = H.Ottó.ws.all('fx').find(m => m.kind === 'attack');
    ok(kfx && kfx.v >= 0 && kfx.v <= 2 && !kfx.by, 'halálanimáció jár hozzá, és nem árulja el a farkas nevét');
    say(H.Lili, { t: 'act', k: 'R', on: true }); await sleep(60);
    G.event = null;   // ködben Nóra nem látná messziről
    const bloody = MODE._internal.snapshotFor(LH, H.Nóra.id).p.find(r => r[0] === H.Lili.id);
    ok(!H.Lili.a.wolfForm && bloody && (bloody[5] & 8192), 'a farkas azonnal visszaváltozott, de friss vér van rajta');
    H.Lili.a.bloodyUntil = Date.now() + 5000;
    const dried = MODE._internal.snapshotFor(LH, H.Nóra.id).p.find(r => r[0] === H.Lili.id);
    ok(dried && (dried[5] & 16384) && !(dried[5] & 8192), 'később a vér megszárad');
    H.Lili.a.bloodyUntil = 0;
    await hold(H.Lili, 'R');
    ok(MODE._internal.actionsFor(LH, H.Lili.a).E === null || !MODE._internal.actionsFor(LH, H.Lili.a).E.id, 'a farkasnak utána pihennie kell');
    // Vadászatkor a halált senki sem kiáltja ki: csak az tudja meg, aki megtalálja a holttestet
    {
      const c = LH.g.clock, dur = c.end - c.start;
      c.start = Date.now() - dur * 0.5; c.end = c.start + dur;
      ok(MODE._internal.isNight(LH), 'beesteledett');
      G.hunt.cd[H.Lili.id] = 0;
      scatter(H);
      place(H.Panni, ...plaza(0, 0)); place(H.Lili, ...plaza(10, 0));
      H.Nóra.ws.clear();
      say(H.Lili, { t: 'claw', target: H.Panni.id }); await sleep(80);
      const hidden = (H.Nóra.ws.last('corpses') || { list: [] }).list.find(k => k.id === H.Panni.id);
      ok(!H.Panni.a.alive && !hidden && !H.Nóra.ws.all('death').some(m => m.id === H.Panni.id), 'a messze álló Nóra nem tud a halálról, és a holttestet sem látja');
      ok(!H.Nóra.ws.all('fx').some(m => m.kind === 'attack'), 'a támadást sem látta (nem lát oda)');
      place(H.Nóra, ...plaza(-12, 0)); H.Nóra.a.lamp = true;
      await sleep(400);
      const corpse = (H.Nóra.ws.last('corpses') || { list: [] }).list.find(k => k.id === H.Panni.id);
      const found = H.Nóra.ws.all('death').find(m => m.id === H.Panni.id);
      ok(corpse && found && /Megtalálták/.test(found.text), 'odaérve megtalálja a holttestet, és akkor tudja meg mindenki');
      G.hunt.cd[H.Lili.id] = 0;
      // a teszt többi része nappal megy tovább, élő Pannival
      H.Panni.a.alive = true; G.corpses = G.corpses.filter(k => k.id !== H.Panni.id); G.publicDead.delete(H.Panni.id);
      c.start = Date.now(); c.end = c.start + dur;
    }
    // a vadász ártatlant lő: mindketten meghalnak, a puska leesik
    scatter(H);
    place(H.Misi, ...plaza(0, 30)); place(H.Nóra, ...plaza(40, 30));
    say(H.Misi, { t: 'fire', a: 0 }); await sleep(40);
    ok(G.hunt.shots === 0 && H.Nóra.a.alive, 'eltett puskával nem lehet lőni');
    say(H.Misi, { t: 'key', k: 'Q' }); await sleep(40);
    ok(G.hunt.drawn && H.Misi.ws.last('gun').drawn, 'Q: a vadász elővette a puskát');
    const snapArmed = MODE._internal.snapshotFor(LH, H.Ottó.id).p.find(r => r[0] === H.Misi.id);
    ok(snapArmed && (snapArmed[5] & 4096) && snapArmed.length === 8, 'mindenki látja, hogy puska van a kezében, és merre céloz');
    // mellé lő (fölfelé, a semmibe): fogy a töltény, mindenki látja a lövést
    say(H.Misi, { t: 'fire', a: -Math.PI / 2 }); await sleep(40);
    const miss = H.Ottó.ws.last('fx');
    ok(G.hunt.shots === 1 && miss && miss.kind === 'shot' && miss.hitKind !== 'body' && H.Nóra.a.alive, 'bármerre lőhet: a golyó mellément');
    say(H.Misi, { t: 'fire', a: 0 }); await sleep(40);
    ok(G.hunt.shots === 1 && H.Nóra.a.alive && H.Misi.ws.last('gun').readyAt > Date.now(), 'lövés után újra kell tölteni, addig nem lő');
    G.hunt.readyAt = 0;
    say(H.Misi, { t: 'fire', a: 0 }); await sleep(80);
    ok(H.Ottó.ws.last('fx').hitKind === 'body', 'a golyó eltalálta Nórát');
    ok(!H.Nóra.a.alive && !H.Misi.a.alive, 'ártatlant lőtt: Nóra és a vadász is meghalt');
    ok(G.hunt.gunDrop && !G.hunt.gunOwner && H.Panni.ws.last('gun').drop, 'a puska a földre esett, mindenki látja');
    ok(!G.result, 'a játék megy tovább (a farkas és Panni él)');
    // Panni felveszi a puskát, és lelövi a farkast
    place(H.Panni, G.hunt.gunDrop.x, G.hunt.gunDrop.y);
    const pa = MODE._internal.actionsFor(LH, H.Panni.a).E;
    ok(pa && pa.id === 'hpick', 'a falusi felveheti a puskát');
    say(H.Panni, { t: 'act', k: 'E', on: true }); await sleep(80);
    ok(G.hunt.gunOwner === H.Panni.id && H.Panni.ws.last('gun').mine, 'Panni lett az új vadász');
    ok(!H.Panni.ws.last('gun').drawn, 'a felvett puska előbb a tarisznyába kerül');
    say(H.Panni, { t: 'key', k: 'Q' });
    G.hunt.readyAt = Date.now() + 60; await sleep(150);
    ok(H.Panni.ws.last('gun').readyAt <= Date.now(), 'a puska magától újratölt');
    place(H.Panni, ...plaza(0, 60)); place(H.Lili, ...plaza(0, 100));
    say(H.Panni, { t: 'fire', a: Math.atan2(H.Lili.a.y - H.Panni.a.y, H.Lili.a.x - H.Panni.a.x) }); await sleep(80);
    ok(!H.Lili.a.alive && G.result && /falu győzött/.test(G.result.headline), 'Panni lelőtte a farkast — a falu győzött');
    ok(G.result.winners.includes(H.Panni.id) && !G.result.winners.includes(H.Lili.id), 'a falusiak nyertek, a farkas nem');
    ok(H.Panni.ws.last('over').timeline.length === 0, 'vadászatkor nincs „Mi történt valójában?” visszajátszás');
    // Idő lejár: a falu nyer
    say(H.Lili, { t: 'toLobby' });
    say(H.Lili, { t: 'start' });
    LH.g.clock.end = Date.now(); await sleep(120);
    ok(LH.g.game.result && /Felvirradt/.test(LH.g.game.result.headline), 'ha lejár az idő, a falu győz');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- vadászpályák: házak nélkül */
  {
    const { lobby: LV, P: V } = setup(['Gyula', 'Hédi', 'Imre']);
    say(V.Gyula, { t: 'opts', map: 'vasar' });
    ok(LV.settings.map !== 'vasar', 'falu módban a csak-vadász vásár nem választható');
    say(V.Gyula, { t: 'opts', variant: 'hunt', map: 'vasar' });
    ok(LV.settings.map === 'vasar', 'vadászatkor a vásár választható');
    const W = FALU.get('vasar', 3, true);
    ok(W.HOMES.length === 0 && W.STARTS.length >= 3 && W.ROOFS.length === 2, 'a vásáron nincs ház, vannak kezdőhelyek és sátortetők');
    say(V.Gyula, { t: 'start' });
    ok(LV.phase === 'play', 'a vásáron elindult a vadászat');
    const spots = new Set(Object.values(LV.g.avatars).map(a => Math.round(a.x) + ',' + Math.round(a.y)));
    ok(spots.size === 3 && Object.values(LV.g.avatars).every(a => !W.blocked(a.x, a.y)), 'mindenki külön kezdőhelyről, szabad helyről indul');
    say(V.Gyula, { t: 'toLobby' });
    say(V.Gyula, { t: 'opts', variant: 'village' });
    ok(LV.settings.map === FALU.DEFAULT_MAP, 'falu módra váltva a térkép visszaáll az alapra');
    ok(FALU.get('kastely', 4, true).HOMES.length === 0 && FALU.get('kastely', 4, false).HOMES.length > 0, 'a kastélynak külön vadász- és faluváltozata van');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- vámpírkastély: titkos átjáró */
  {
    const { lobby: LK, P: K } = setup(['Vera', 'Zoli', 'Ábel', 'Edit']);
    say(K.Vera, { t: 'opts', map: 'kastely' });
    FALU.select('kastely', LK.settings.houses);
    say(K.Vera, { t: 'start' });
    setRoles(LK, K, { Vera: 'werewolf', Zoli: 'villager', Ábel: 'villager', Edit: 'villager' });
    const [lib, crypt] = FALU.get('kastely', LK.settings.houses).SECRETS[0];
    place(K.Zoli, lib.x, lib.y);
    const pa = MODE._internal.actionsFor(LK, K.Zoli.a).E;
    ok(pa && pa.id === 'secret' && /könyv/.test(pa.label), 'a könyvtár különös polcánál titkos átjáró nyílik');
    await hold(K.Zoli, 'E');
    ok(Math.hypot(K.Zoli.a.x - crypt.x, K.Zoli.a.y - crypt.y) < 1 && K.Zoli.ws.last('fix'), 'Zoli a kriptában bukkant elő');
    const back = MODE._internal.actionsFor(LK, K.Zoli.a).E;
    ok(back && back.id === 'secret' && /koponyát/.test(back.label), 'a kripta felől is vissza lehet jutni');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- szellem: alvás közben halt meg */
  {
    const { lobby: LG, P: Q } = setup(['Rita', 'Sára', 'Tamás', 'Ubul']);
    say(Q.Rita, { t: 'start' });
    setRoles(LG, Q, { Rita: 'werewolf', Sára: 'villager', Tamás: 'villager', Ubul: 'villager' });
    const a = Q.Sára.a;
    place(Q.Sára, ...plaza(0, 0));
    a.sleeping = true; a.stunUntil = Date.now() + 99999;
    MODE._internal.advance && 0;
    // halál alvás közben
    const die = MODE._internal.die;
    if (die) die(LG, Q.Sára.id, 'wolf'); else { a.dyingUntil = Date.now(); await sleep(450); }
    ok(!a.alive && !a.sleeping, 'a halott már nem alszik');
    Q.Sára.ws.clear();
    const x0 = a.x;
    a.lastMove = Date.now() - 1000; a.budget = 0;
    say(Q.Sára, { t: 'mv', x: x0 + 4, y: a.y, d: 2, m: 1 });
    ok(a.x === x0 + 4 && !Q.Sára.ws.last('fix'), 'a szellem szabadon mozog, nem rántja vissza a szerver');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  // Egy csempe vastag fal: aki közvetlenül alá áll, az se lásson át rajta (a szeme nem kerülhet a falba)
  {
    const T = FALU.TILE;
    let n = 0, blockedAll = true, eyeOut = true;
    for (const key of FALU.MAP_KEYS) for (const hunt of [false, true]) {
      if (hunt ? !(FALU.hasHunt(key) || FALU.huntOnly(key)) : FALU.huntOnly(key)) continue;
      const W = FALU.get(key, 8, hunt);
      for (let ty = 1; ty < FALU.H - 1; ty++) for (let tx = 1; tx < FALU.MAIN_W - 1; tx++) {
        if (!FALU.OCCLUDE.has(W.tileAt(tx, ty)) || FALU.OCCLUDE.has(W.tileAt(tx, ty - 1)) || FALU.OCCLUDE.has(W.tileAt(tx, ty + 1))) continue;
        const x = tx * T + 8, below = (ty + 1) * T + 3, above = (ty - 1) * T + 12;
        if (W.solidTile(tx, ty + 1) || W.solidTile(tx, ty - 1) || W.blocked(x, below, 1) || W.blocked(x, above, 1)) continue;
        n++;
        if (!W.eyesBlocked(x, below, x, above)) blockedAll = false;
        if (FALU.OCCLUDE.has(W.tileAt(Math.floor(x / T), Math.floor(W.eyeY(x, below) / T)))) eyeOut = false;
      }
    }
    ok(n > 50 && blockedAll, 'egy csempe vastag fal alá állva sem látsz át rajta (' + n + ' helyzet, minden pályán)');
    ok(eyeOut, 'a szem sosem kerül falba');
  }

  /* ----------------------------------------------- holttestek: éjjel titok, újracsatlakozáskor is */
  {
    const { lobby: LC, P: C } = setup(['Csaba', 'Dóra', 'Ernő', 'Fanni']);
    LC.settings.corpses = 'inspect';
    say(C.Csaba, { t: 'start' });
    setRoles(LC, C, { Csaba: 'werewolf', Dóra: 'villager', Ernő: 'villager', Fanni: 'villager' });
    await toPhase(LC, 'night');
    place(C.Dóra, ...plaza(0, 0));
    C.Dóra.a.dyingUntil = Date.now();
    await sleep(120);
    ok(!C.Dóra.a.alive && game(LC).corpses.length === 1, 'éjjel meghalt valaki');
    const ws2 = new FakeWS(); MODE.connect(LC, C.Ernő.p, ws2);
    ok(ws2.last('corpses').list.length === 0, 'éjjel oldalfrissítés után sem látszik a még ki nem hirdetett holttest');
    place(C.Ernő, C.Dóra.a.x + 4, C.Dóra.a.y);
    const ia = MODE._internal.actionsFor(LC, C.Ernő.a).E;
    ok(!ia || ia.id !== 'inspect', 'és meg sem lehet vizsgálni (a felirat elárulná)');
    await toPhase(LC, 'day');
    const after = C.Fanni.ws.last('corpses').list;
    ok(after.length === 1 && after[0].cause === undefined, 'hajnalban előkerül, vizsgálós módban ok nélkül');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- csak vadászat (a falu mód kikapcsolva) */
  MODE.setVillage(false);
  {
    const { lobby: LH, P: H } = setup(['Gitta', 'Henrik', 'Ilka']);
    ok(srv.makeLobby('falu').settings.variant === 'hunt', 'az új szoba vadászat');
    LH.settings.variant = 'village';
    say(H.Gitta, { t: 'opts', variant: 'village' });
    say(H.Gitta, { t: 'start' });
    ok(LH.settings.variant === 'hunt' && LH.phase === 'play' && game(LH).hunt, 'falu módot nem lehet választani: vadászat indul');
    { const v = H.Henrik.ws.all('lobby').pop().variants; ok(v.includes('hunt') && v.includes('hide') && !v.includes('village'), 'a kliens a vadászatot és a minijátékokat kínálja, a falu módot nem'); }

    // Vége a körnek: a halott is beszélhet az élőkhöz
    const [dead, liv] = [H.Henrik, H.Ilka];
    dead.a.alive = false; liv.a.x = dead.a.x; liv.a.y = dead.a.y; liv.a.area = dead.a.area;
    MODE._internal.advance(LH);   // lejár a vadászat → a falu nyer
    ok(LH.phase === 'over', 'a kör véget ért');
    liv.ws.clear();
    dead.a.lastSay = 0;
    say(dead, { t: 'say', text: 'gg' });
    ok(liv.ws.last('say') && liv.ws.last('say').text === 'gg', 'a kör vége után a halott is szólhat az élőkhöz');

    // Még egy kör
    ok(H.Gitta.ws.last('again') && H.Gitta.ws.last('again').need === 3, 'a kör végén indul a „Még egy kör!” számláló');
    say(H.Gitta, { t: 'again' });
    say(H.Henrik, { t: 'again' });
    ok(LH.phase === 'over' && H.Ilka.ws.last('again').ids.length === 2, 'kettő a háromból kér még egy kört — még várunk');
    say(H.Henrik, { t: 'again', off: true });
    ok(H.Ilka.ws.last('again').ids.length === 1, 'vissza is lehet vonni');
    say(H.Henrik, { t: 'again' });
    H.Ilka.ws.close();
    ok(LH.phase === 'play' && game(LH).hunt && !game(LH).result, 'aki elment, arra nem vár: a többiekkel azonnal indul az új kör');
    MODE._internal.advance(LH);
    ok(LH.phase === 'over', 'a második kör is véget ért');
    say(H.Henrik, { t: 'again', now: true });
    ok(LH.phase === 'over', 'nem a gazda nem indíthatja azonnal');
    say(H.Gitta, { t: 'again', now: true });
    ok(LH.phase === 'play', 'a gazda a „Kezdjük most!”-tal azonnal indíthat');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }
  /* ----------------------------------------------- bújócska (minijáték) */
  {
    const { lobby: LB, P: B } = setup(['Kata', 'Lali', 'Mira', 'Noel']);
    say(B.Kata, { t: 'opts', variant: 'hide', map: 'nyar' });
    FALU.select('nyar', LB.settings.houses, true);
    say(B.Kata, { t: 'start' });
    const G = game(LB);
    ok(LB.phase === 'play' && G.hide && LB.g.clock.phase === 'hide', 'a bújócska elindult: elbújás');
    const seek = Object.values(B).filter(x => G.roles[x.id] === 'seeker'), hide = Object.values(B).filter(x => G.roles[x.id] === 'hider');
    ok(seek.length === 1 && hide.length === 3, 'négy főnél egy kereső és három bújó');
    ok(G.hide.decoys.length >= 20 && G.hide.decoys.every(d => d.id.startsWith('p:')), 'csalitárgyak a pályán, névtelen azonosítóval');
    const S0 = seek[0], [H1, H2, H3] = hide;
    // számolás: a kereső nem lát és nem mozdul
    const snap0 = MODE._internal.snapshotFor(LB, S0.id);
    ok(snap0.p.length === 1 && snap0.p[0][0] === S0.id && snap0.props.length === 0, 'számolás közben a kereső senkit és semmit sem lát');
    const sx = S0.a.x; S0.a.lastMove = Date.now() - 1000;
    say(S0, { t: 'mv', x: sx + 4, y: S0.a.y, d: 2, m: 1 });
    ok(S0.a.x === sx, 'számolás közben a kereső nem mozdulhat');
    // álcázás: csak a mellette álló tárgyat másolhatja le
    // A legmagányosabb csalitárgy (a legtávolabb a többitől), és egy tárgymentes, járható pont a pályán.
    const nn = d => Math.min(...G.hide.decoys.filter(o => o !== d).map(o => Math.hypot(o.x - d.x, o.y - d.y)));
    const src = G.hide.decoys.slice().sort((a, b) => nn(b) - nn(a))[0];
    const WB = FALU.get('nyar', LB.settings.houses, true);
    let free = null;
    for (let ty = 2; ty < FALU.H - 2 && !free; ty++) for (let tx = 2; tx < FALU.MAIN_W - 2 && !free; tx++) {
      const x = tx * T + 8, y = ty * T + 8;
      if (!WB.blocked(x, y) && WB.areaAt(x, y) === 0 && G.hide.decoys.every(d => Math.hypot(d.x - x, d.y - y) > 40)) free = [x, y];
    }
    for (const x of Object.values(B)) if (x !== H1) place(x, free[0] + 200, free[1]);   // a többiek ne zavarjanak
    place(H1, free[0], free[1]);
    const r0 = MODE._internal.actionsFor(LB, H1.a).R;
    say(H1, { t: 'act', k: 'R', on: true });
    ok(r0 && !r0.id && !H1.a.disguise, 'tárgy nélkül nincs mit lemásolni');
    place(H1, src.x + 14, src.y);
    const r1 = MODE._internal.actionsFor(LB, H1.a).R;
    ok(r1 && r1.id === 'disguise' && r1.kind === src.kind, 'a tárgy mellett: „Lemásolni: …”');
    say(H1, { t: 'act', k: 'R', on: true });
    const want = src.kind;
    ok(H1.a.disguise === want && H1.a.propId && H1.a.propId.startsWith('p:'), 'a bújó lemásolta a mellette álló tárgyat (' + want + ')');
    H1.ws.clear();
    say(H1, { t: 'say', text: 'itt vagyok' });
    ok(!H1.ws.last('say') && H1.ws.last('flash'), 'álcában nem lehet beszélni');
    await toPhase(LB, 'seek');
    ok(LB.g.clock.phase === 'seek', 'indul a keresés');
    // a kereső szemében a bújó egy névtelen tárgy
    place(S0, H1.a.x + 40, H1.a.y);
    const snap1 = MODE._internal.snapshotFor(LB, S0.id);
    const ids = snap1.p.map(r => r[0]);
    ok(!ids.includes(H1.id) && snap1.props.some(pr => pr[0] === H1.a.propId && pr[3] === want), 'a kereső csak egy névtelen tárgyat lát a bújó helyén');
    ok(snap1.props.length === G.hide.decoys.length + 1 && !JSON.stringify(snap1).includes(H1.id), 'a keresőnek küldött adatban nincs nyoma, ki bújik a tárgyban');
    place(H2, H1.a.x + 14, H1.a.y);
    const snapH = MODE._internal.snapshotFor(LB, H2.id);
    ok(snapH.p.some(r => r[0] === H1.id && (r[5] & 131072)) && snapH.dk && snapH.dk[H1.id] === want, 'a bújótársak névvel látják az álcázott bújót');
    place(H2, ...plaza(-30, 20));
    // mellébökés egy csalitárgyra
    const far = G.hide.decoys.find(d => d !== src && Object.values(B).every(x => Math.hypot(x.a.x - d.x, x.a.y - d.y) > 60));
    place(S0, far.x + 10, far.y);
    const lab = MODE._internal.actionsFor(LB, S0.a).E;
    ok(lab && lab.id === 'poke' && lab.label === 'Megbökni', 'a tárgy előtt a kereső csak annyit lát: „Megbökni”');
    S0.ws.clear();
    say(S0, { t: 'act', k: 'E', on: true });
    ok(S0.a.pokeCd > Date.now() && S0.ws.last('flash') && /volt/.test(S0.ws.last('flash').text) && hide.every(x => x.a.alive), 'igazi tárgyat bökött meg: megtorpan, senki sem esik ki');
    S0.a.pokeCd = 0; S0.a.stunUntil = 0;
    // a bújó tárgy megbökése (a bújó a csalitárgy mellől a nyílt térre lép, hogy a kereső biztosan őt böki meg)
    place(H1, free[0], free[1]);   // tárgymentes hely: biztosan a bújót böki meg, nem egy közeli csalitárgyat
    place(S0, H1.a.x + 10, H1.a.y);
    const lab2 = MODE._internal.actionsFor(LB, S0.a).E;
    ok(lab2 && lab2.label === 'Megbökni', 'az álcázott bújó előtt ugyanez a felirat');
    say(S0, { t: 'act', k: 'E', on: true });
    ok(!H1.a.alive && H1.a.caught && H1.ws.last('caught') && G.kills[S0.id] === 1, 'megbökte az álcázott bújót: megvan');
    ok(!H1.ws.all('say').length && !Object.values(B).some(x => x.ws.all('death').length), 'a találatról nincs chatüzenet');
    // álca nélkül látott bújó elkapása
    S0.a.pokeCd = 0;
    place(H2, free[0], free[1]); place(S0, H2.a.x + 12, H2.a.y);
    const lab3 = MODE._internal.actionsFor(LB, S0.a).E;
    ok(lab3 && lab3.id === 'catch', 'akit álca nélkül lát, azt elkaphatja');
    say(S0, { t: 'act', k: 'E', on: true });
    ok(!H2.a.alive && H3.ws.last('hide').left === 1, 'elkapta; a számláló szerint egy bújó maradt');
    // lejár az idő: a bújók nyernek
    MODE._internal.advance(LB);
    ok(LB.phase === 'over' && G.result.winners.includes(H3.id) && G.result.winners.includes(H1.id) && !G.result.winners.includes(S0.id), 'lejárt az idő: a bújók csapata nyert');
    // még egy kör: most a keresők nyernek, ha mindenkit megtalálnak
    say(B.Kata, { t: 'again', now: true });
    const G2 = game(LB);
    ok(LB.phase === 'play' && G2.hide && G2 !== G, 'még egy kör bújócska');
    await toPhase(LB, 'seek');
    const s2 = Object.values(B).find(x => G2.roles[x.id] === 'seeker');
    for (const x of Object.values(B)) {
      if (G2.roles[x.id] !== 'hider') continue;
      s2.a.pokeCd = 0; s2.a.stunUntil = 0;
      place(x, ...plaza(-60, 30)); place(s2, x.a.x + 12, x.a.y);
      say(s2, { t: 'act', k: 'E', on: true });
    }
    ok(LB.phase === 'over' && G2.result.winners.includes(s2.id), 'mindenkit megtalált: a keresők nyertek');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- bújócska botokkal */
  {
    const { lobby: LQ, P: Q } = setup(['Olga']);
    say(Q.Olga, { t: 'opts', variant: 'hide', map: 'nyar' });
    for (let i = 0; i < 4; i++) say(Q.Olga, { t: 'bot' });
    ok(LQ.players.length === 5, 'négy bot a bújócskában');
    say(Q.Olga, { t: 'start' });
    const G = game(LQ);
    LQ.g.clock.end = Date.now() + 7000;   // rövidebb elbújás (élesben 30 mp): ennyi alatt a botok odaérnek egy tárgyhoz
    await sleep(7600);
    const bots = LQ.players.filter(p => p.bot).map(p => LQ.g.avatars[p.id]);
    const botHiders = bots.filter(a => G.roles[a.pid] === 'hider');
    ok(LQ.g.clock.phase === 'seek' && botHiders.some(a => a.disguise), 'a bot bújók elbújtak és tárggyá változtak');
    LQ.g.clock.end = Date.now() + 60000;
    for (const a of bots) if (G.roles[a.pid] === 'seeker') a.bot = null;
    await sleep(2500);
    const sk = bots.find(a => G.roles[a.pid] === 'seeker');
    ok(!sk || sk.bot && (sk.bot.poked && sk.bot.poked.size > 0 || sk.bot.prop || sk.bot.goal), 'a bot kereső tárgyakat vesz célba');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- bombás fogócska (minijáték) */
  {
    const { lobby: LM, P: M } = setup(['Rozi', 'Sanyi', 'Tibi']);
    say(M.Rozi, { t: 'opts', variant: 'bomb', map: 'nyar' });
    FALU.select('nyar', LM.settings.houses, true);
    say(M.Rozi, { t: 'start' });
    const G = game(LM), b = G.bomb;
    ok(LM.phase === 'play' && b && LM.g.clock.phase === 'bomb' && Object.values(G.roles).every(r => r === 'runner'), 'a bombás fogócska elindult, mindenki futó');
    ok(!b.holder, 'az elején rövid szünet: még senkinél sincs bomba');
    b.pauseUntil = 0; await sleep(150);
    const first = Object.values(M).find(x => x.id === b.holder);
    ok(first && M.Sanyi.ws.last('bomb').holder === first.id, 'a bomba egy véletlen játékoshoz került, és mindenki tudja, kinél van');
    // átadás érintéssel
    const others = Object.values(M).filter(x => x !== first);
    for (const x of Object.values(M)) place(x, ...plaza(-60 + Object.values(M).indexOf(x) * 60, 0));
    b.givenAt = Date.now() - 1000;
    place(others[0], first.a.x + 8, first.a.y);
    await sleep(150);
    ok(b.holder === others[0].id && b.giver === first.id, 'érintésre átszállt a bomba');
    // azonnal vissza nem adható
    b.givenAt = Date.now() - 500;
    await sleep(150);
    ok(b.holder === others[0].id, 'akitől kapta, az nem kaphatja vissza azonnal');
    // eldobás: ha senki sincs a közelben, nem lehet
    const H = others[0], T1 = first, T2 = others[1];
    place(H, ...plaza(0, 0)); place(T1, ...plaza(150, 0)); place(T2, ...plaza(-150, 0));
    b.givenAt = Date.now() - 2000; b.giver = null; b.fuseEnd = Date.now() + 20000; b.urgent = false;
    const en = MODE._internal.actionsFor(LM, H.a).E;
    say(H, { t: 'act', k: 'E', on: true });
    ok(en && !en.id && /Senki sincs/.test(en.label) && b.holder === H.id && !b.roll, 'ha senki sincs a közelben, nem lehet eldobni');
    // a közelben állóra már igen: a legközelebbi (nem a dobó) felé gurul, és annál lesz
    place(T1, ...plaza(40, 0)); place(T2, ...plaza(-90, 0));
    const ea = MODE._internal.actionsFor(LM, H.a).E;
    ok(ea && ea.id === 'throwBomb', 'a bombás [E]-vel eldobhatja a bombát');
    say(H, { t: 'act', k: 'E', on: true });
    ok(!b.holder && b.roll && b.roll.from === H.id, 'eldobta: a bomba gurul');
    for (let i = 0; i < 40 && b.roll; i++) await sleep(60);
    ok(b.holder === T1.id, 'a legközelebbi játékoshoz gurult, és most nála van');
    // ha mindenki elfutott a guruló bomba elől: visszagurul a dobóhoz
    place(H, ...plaza(150, 0)); place(T2, ...plaza(-150, 0));
    b.holder = null; b.roll = { x: T1.a.x, y: T1.a.y, area: 0, from: T1.id, path: null, target: null, repathAt: 0, at: Date.now() };
    await sleep(150);
    ok(!b.roll && b.holder === T1.id, 'ha senki sincs a közelében, a bomba visszagurul a dobóhoz');
    // a végén már nem lehet eldobni
    b.givenAt = Date.now() - 2000; b.fuseEnd = Date.now() + 3000; await sleep(120);
    const eu = MODE._internal.actionsFor(LM, T1.a).E;
    say(T1, { t: 'act', k: 'E', on: true });
    ok(b.urgent && eu && !eu.id && b.holder === T1.id && !b.roll, 'az utolsó másodpercekben már nem lehet eldobni');
    // vissza a régi menetbe: a robbanás H-nál legyen
    b.holder = H.id; b.giver = null; b.givenAt = Date.now(); b.urgent = false; b.fuseEnd = Date.now() + 20000;
    // robbanás
    place(others[0], ...plaza(80, 30));
    for (const x of Object.values(M)) x.ws.clear();
    b.fuseEnd = Date.now(); await sleep(150);
    ok(!others[0].a.alive && others[0].ws.last('boomed') && G.publicDead.has(others[0].id), 'a bomba nála robbant: kiesett');
    ok(!Object.values(M).some(x => x.ws.all('say').length || x.ws.all('death').length || x.ws.all('toast').some(m => /robban|kiesett|meghalt/i.test(m.text))), 'a robbanásról nincs chatüzenet');
    ok(!b.holder && LM.phase === 'play', 'szünet, aztán jön az új bomba');
    b.pauseUntil = 0; await sleep(150);
    const second = Object.values(M).find(x => x.id === b.holder);
    ok(second && second.a.alive, 'új bomba egy élő játékosnál');
    b.fuseEnd = Date.now(); await sleep(150);
    const winner = Object.values(M).find(x => x.a.alive);
    ok(LM.phase === 'over' && winner && G.result.winners.length === 1 && G.result.winners[0] === winner.id, 'az utolsó talpon maradt nyert');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- bombás fogócska botokkal */
  {
    const { lobby: LN, P: N } = setup(['Ubi']);
    say(N.Ubi, { t: 'opts', variant: 'bomb', map: 'nyar' });
    for (let i = 0; i < 3; i++) say(N.Ubi, { t: 'bot' });
    say(N.Ubi, { t: 'start' });
    const b = game(LN).bomb;
    b.pauseUntil = 0;
    let holderBot = null;
    for (let i = 0; i < 30 && !holderBot; i++) {   // addig várunk, amíg botnál nem lesz a bomba
      await sleep(100);
      const hp = LN.players.find(p => p.id === b.holder);
      if (hp && hp.bot) holderBot = LN.g.avatars[hp.id];
      else if (hp) { b.holder = null; b.pauseUntil = 0; }
    }
    if (holderBot) { await sleep(900); ok(holderBot.bot && (holderBot.bot.goal || holderBot.moving || b.holder !== holderBot.pid), 'a bombás bot üldözőbe vette a többieket'); }
    else ok(false, 'a bomba nem került bothoz');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- túlélőverseny (harc) */
  {
    const { lobby: LS, P: S } = setup(['Vera', 'Zoli', 'Xénia']);
    say(S.Vera, { t: 'opts', variant: 'survive', map: 'nyar' });
    FALU.select('nyar', LS.settings.houses, true);
    say(S.Vera, { t: 'start' });
    const G = game(LS), sv = G.sv;
    ok(LS.phase === 'play' && sv && LS.g.clock.phase === 'survive' && Object.values(G.roles).every(r => r === 'fighter'), 'a túlélőverseny elindult, mindenki harcos');
    ok(sv.chests.length >= 8 && sv.chests.filter(c => c.kind === 'rich').length >= 1, 'ládák a pályán, középen gazdagabbak');
    ok(Object.values(S).every(x => x.a.sv.hp === 20 && x.ws.last('svme') && x.ws.last('sv').alive === 3), 'mindenkinek 20 életereje van, és tudja, hányan vannak');
    // láda kinyitása
    const ch = sv.chests.find(c => c.kind === 'plain');
    place(S.Vera, ch.x + 6, ch.y);
    const eo = MODE._internal.actionsFor(LS, S.Vera.a).E;
    ok(eo && eo.id === 'svOpen' && eo.ms > 0, 'a láda mellett [E]: kinyitni');
    const lootBefore = sv.loot.length;
    // egy rövid gombnyomás / kattintás is elég: az elengedés nem szakítja meg
    say(S.Vera, { t: 'act', k: 'E', on: true });
    say(S.Vera, { t: 'act', k: 'E', on: false });
    ok(S.Vera.a.hold && S.Vera.a.hold.act.id === 'svOpen', 'a láda egy kattintásra is nyílik (az elengedés nem szakítja meg)');
    S.Vera.a.hold.until = Date.now();
    await sleep(120);
    const vs = S.Vera.a.sv, got = vs.hot.filter(Boolean).length + Object.values(vs.eq).filter(Boolean).length;
    ok(ch.open && (got > 0 || sv.loot.length > lootBefore) && S.Vera.ws.last('flash') && /ládában/.test(S.Vera.ws.last('flash').text), 'kinyitotta: a holmi a táskájába került');
    // béke: senki sem sebezhet
    const V = S.Vera, Z = S.Zoli, X = S.Xénia;
    V.a.sv.hot = [{ k: 'swordI', n: 1 }, null, null, null, null, null]; V.a.sv.sel = 0;
    place(V, ...plaza(0, 0)); place(Z, ...plaza(14, 0)); place(X, ...plaza(-120, 0));
    Z.a.aim = Math.PI; X.a.aim = Math.PI;   // szemben állnak (különben hátba szúrásnak számítana)
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(Z.a.sv.hp === 20, 'a béke alatt nem lehet sebezni');
    sv.graceUntil = Date.now() - 1;
    // kardcsapás: sebzés + hátralökés
    V.a.sv.atkReady = 0; Z.ws.clear();
    const zx = Z.a.x;
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(Z.a.sv.hp === 15.5, 'a vaskard 4,5-öt sebzett');
    const kb = Z.ws.last('kb');
    ok(Z.a.x > zx + 8 && kb && kb.k === Z.a.kbSeq && kb.x === Z.a.x, 'a kard hátralökte (és a kliens is tudja, hova)');
    // a lökés előtt elküldött lépés nem húzza vissza
    say(Z, { t: 'mv', x: zx + 1, y: Z.a.y, d: 1, m: 1 });
    ok(Z.a.x > zx + 8, 'a lökés előtti (úton lévő) lépést a szerver eldobja');
    await sleep(200);   // a kliens a lökés végén (160 ms) lép újra
    say(Z, { t: 'mv', x: Z.a.x - 1, y: Z.a.y, d: 1, m: 1, k: Z.a.kbSeq });
    ok(Math.abs(Z.a.x - (kb.x - 1)) < 0.01, 'a lökés után a kliens innen folytatja');
    // páncél
    Z.a.sv.eq.body = { k: 'bodyI', n: 1 }; Z.a.sv.eq.head = { k: 'headI', n: 1 };
    place(Z, ...plaza(14, 0)); V.a.sv.atkReady = 0; Z.a.sv.hp = 20; Z.a.aim = Math.PI;
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(Z.a.sv.hp === 16.5, 'a páncél csökkenti a sebzést (7 védelem: 4,5 helyett 3,5)');
    // pajzs: elölről mindent felfog, hátulról nem
    Z.a.sv.eq.off = { k: 'shieldW', n: 1, d: 18 };
    say(Z, { t: 'blk', on: 1, a: Math.PI });
    place(Z, ...plaza(14, 0)); V.a.sv.atkReady = 0; Z.a.sv.hp = 20;
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(Z.a.sv.hp === 20 && Z.a.sv.eq.off.d < 18 && Z.a.sv.block, 'a felemelt pajzs elölről felfogja a csapást (és kopik)');
    say(Z, { t: 'blk', on: 1, a: 0 });   // hátat fordít
    Z.a.aim = 0; place(Z, ...plaza(14, 0)); V.a.sv.atkReady = 0;
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(Z.a.sv.hp < 20, 'hátulról a pajzs nem véd');
    say(Z, { t: 'blk', on: 0 });
    // íj: felajzás, repülő nyíl
    Z.a.sv.eq = { head: null, body: null, legs: null, feet: null, off: null };
    V.a.sv.hot = [{ k: 'bow', n: 1 }, { k: 'arrow', n: 5 }, null, null, null, null]; V.a.sv.sel = 0;
    place(V, ...plaza(0, 0)); place(Z, ...plaza(70, 0)); Z.a.sv.hp = 20; V.a.sv.atkReady = 0;
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(V.a.sv.drawAt > 0, 'az íj felajzva');
    V.a.sv.drawAt = Date.now() - 1000;
    say(V, { t: 'atk', on: 0, a: 0 });
    ok(sv.arrows.length === 1 && V.a.sv.hot[1].n === 4, 'kilőtte: a nyíl repül, eggyel kevesebb vessző');
    for (let i = 0; i < 20 && sv.arrows.length; i++) await sleep(60);
    ok(Z.a.sv.hp === 13, 'a teljesen felajzott nyíl 7-et sebzett');
    // evés
    Z.a.sv.hot = [{ k: 'bread', n: 2 }, null, null, null, null, null]; Z.a.sv.sel = 0;
    say(Z, { t: 'atk', on: 1, a: 0 });
    ok(Z.a.sv.use && Z.a.sv.use.k === 'bread', 'eszik');
    Z.a.sv.use.until = Date.now();
    await sleep(120);
    ok(Z.a.sv.hp === 17 && Z.a.sv.hot[0].n === 1, 'a kenyér 4-et gyógyított');
    // új fegyverek és italok
    {
      const ITEMS = require(path.join(REPO, 'public/falu/items.js'));
      const cnt = { c: 0, r: 0, e: 0, l: 0 };
      for (let i = 0; i < 4000; i++) cnt[ITEMS.ITEMS[ITEMS.roll(ITEMS.TABLES.plain).k].r]++;
      ok(cnt.c > cnt.r && cnt.r > cnt.e && cnt.e > cnt.l && cnt.l > 20, 'a ládákban a legendás a legritkább (' + JSON.stringify(cnt) + ')');
      const gold = { e: 0, l: 0 };
      for (let i = 0; i < 400; i++) gold[ITEMS.ITEMS[ITEMS.roll(ITEMS.TABLES.gold).k].r]++;
      ok(gold.e + gold.l === 400 && gold.l > 150, 'az aranyládában csak epikus és legendás van');
      const ready = () => { V.a.sv.atkReady = 0; place(V, ...plaza(0, 0)); place(Z, ...plaza(14, 0)); Z.a.sv.eq = { head: null, body: null, legs: null, feet: null, off: null }; Z.a.sv.hp = 20; Z.a.stunUntil = 0; Z.a.sv.poison = null; Z.a.sv.block = false; Z.a.aim = Math.PI; };
      // méregtőr
      ready(); V.a.sv.hot = [{ k: 'dagger', n: 1 }, null, null, null, null, null]; V.a.sv.sel = 0;
      say(V, { t: 'atk', on: 1, a: 0 });
      ok(Z.a.sv.hp === 17.5 && Z.a.sv.poison, 'a méregtőr megmérgezett');
      Z.a.sv.poison.next = Date.now(); await sleep(120);
      ok(Z.a.sv.hp === 16.5, 'a méreg másodpercenként fogy');
      Z.a.sv.poison = null;
      // buzogány: szédít
      ready(); V.a.sv.hot[0] = { k: 'mace', n: 1 };
      say(V, { t: 'atk', on: 1, a: 0 });
      ok(Z.a.stunUntil > Date.now() && Z.a.sv.hp === 15.5, 'a buzogány megszédített');
      // csatabárd a pajzsra: gyorsabban töri
      ready(); V.a.sv.hot[0] = { k: 'axe', n: 1 };
      Z.a.sv.eq.off = { k: 'shieldW', n: 1, d: 18 }; Z.a.sv.block = true; Z.a.aim = Math.PI;
      say(V, { t: 'atk', on: 1, a: 0 });
      ok(Z.a.sv.hp === 20 && Z.a.sv.eq.off && Z.a.sv.eq.off.d === 3, 'a csatabárd két és félszer jobban koptatja a pajzsot (18 → 3)');
      V.a.sv.atkReady = 0; place(Z, ...plaza(14, 0));
      say(V, { t: 'atk', on: 1, a: 0 });
      ok(!Z.a.sv.eq.off, 'a második csapás szétverte a fapajzsot');
      // tüskés pajzs: visszaszúr
      ready(); V.a.sv.hot[0] = { k: 'swordW', n: 1 }; V.a.sv.hp = 20; V.a.sv.eq = { head: null, body: null, legs: null, feet: null, off: null };   // (a ládából kaphatott páncélt)
      Z.a.sv.eq.off = { k: 'shieldE', n: 1, d: 50 }; Z.a.sv.block = true; Z.a.aim = Math.PI;
      say(V, { t: 'atk', on: 1, a: 0 });
      ok(Z.a.sv.hp === 20 && V.a.sv.hp === 18.5, 'a tüskés pajzs visszaszúrt');
      Z.a.sv.block = false; V.a.sv.hp = 20;
      // számszeríj: egy kattintásra teljes erővel lő
      ready(); place(Z, ...plaza(70, 0)); V.a.sv.hot = [{ k: 'xbow', n: 1 }, { k: 'arrow', n: 3 }, null, null, null, null]; V.a.sv.sel = 0;
      say(V, { t: 'atk', on: 1, a: 0 });
      ok(sv.arrows.length === 1 && V.a.sv.atkReady > Date.now() + 1000, 'a számszeríj azonnal lőtt, és sokáig tölt');
      for (let i = 0; i < 20 && sv.arrows.length; i++) await sleep(60);
      ok(Z.a.sv.hp === 12, 'a számszeríj 8-at sebzett');
      // erőital: nagyobbat üt; fürgeség itala; aranyalma
      V.a.sv.hot = [{ k: 'strPot', n: 1 }, { k: 'swordI', n: 1 }, { k: 'goldApple', n: 1 }, null, null, null]; V.a.sv.sel = 0;
      say(V, { t: 'atk', on: 1, a: 0 });
      V.a.sv.use.until = Date.now(); await sleep(120);
      ok(V.a.sv.buff.str > Date.now(), 'az erőital hatni kezdett (teli életerővel is meg lehet inni)');
      ready(); say(V, { t: 'sel', i: 1 }); say(V, { t: 'atk', on: 1, a: 0 });
      ok(Z.a.sv.hp === 13.5, 'erőitallal a vaskard 6,5-öt üt 4,5 helyett');
      V.a.sv.hp = 10; say(V, { t: 'sel', i: 2 }); say(V, { t: 'atk', on: 1, a: 0 });
      V.a.sv.use.until = Date.now(); await sleep(120);
      ok(V.a.sv.hp === 18 && V.a.sv.buff.regen > Date.now(), 'az aranyalma +4 szív, és utána még gyógyít');
      V.a.sv.regenTick = Date.now(); await sleep(120);
      ok(V.a.sv.hp === 19, 'az aranyalma után másodpercenként gyógyul');
      V.a.sv.buff = {};
    }
    // kör: aki kívül marad, sebződik
    sv.zone.t0 = Date.now() - 2000; sv.zone.t1 = Date.now() - 1000; sv.zone.r1 = 20;
    place(X, sv.zone.cx + 200, sv.zone.cy); X.a.sv.hp = 20; sv.zoneAt = 0;
    await sleep(120);
    ok(X.a.sv.hp === 19, 'a körön kívül sebződik');
    sv.zone.r1 = 9999;
    // kiesés: minden holmija a földre hullik, chatüzenet nincs
    for (const x of Object.values(S)) x.ws.clear();
    Z.a.sv.hp = 1; Z.a.sv.eq.feet = { k: 'feetI', n: 1 };
    V.a.sv.hot = [{ k: 'knife', n: 1 }, null, null, null, null, null]; V.a.sv.sel = 0; V.a.sv.atkReady = 0;
    place(V, ...plaza(0, 0)); place(Z, ...plaza(12, 0));
    const before = sv.loot.length;
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(!Z.a.alive && Z.ws.last('ko') && Z.ws.last('ko').by === 'Vera' && sv.loot.length >= before + 2, 'kiesett, a holmija a földre hullott');
    ok(!Object.values(S).some(x => x.ws.all('say').length || x.ws.all('death').length || x.ws.all('toast').some(m => /legyőz|kiesett|meghalt/i.test(m.text))), 'a kiesésről nincs chatüzenet');
    ok(G.kills && G.kills[V.id] === 1 && V.ws.last('sv').alive === 2, 'a győztes kapott egy pontot, a számláló csökkent');
    // felvétel a földről
    const boots = sv.loot.find(l => l.k === 'feetI');
    place(V, boots.x, boots.y);
    const ep = MODE._internal.actionsFor(LS, V.a).E;
    ok(ep && ep.id === 'svPick', 'a földön heverő holmit fel lehet venni');
    say(V, { t: 'act', k: 'E', on: true });
    ok(V.a.sv.eq.feet && V.a.sv.eq.feet.k === 'feetI', 'felvette, és rögtön fel is húzta');
    // rálépve magától felveszi, ha van hely; amit eldobott, azt nem rögtön
    V.a.sv.hot = [null, null, null, null, null, null];
    sv.loot.push({ id: 'lteszt', x: Math.round(V.a.x + 4), y: Math.round(V.a.y), area: V.a.area, k: 'swordG', n: 1 });
    await sleep(250);
    ok(V.a.sv.hot.some(h => h && h.k === 'swordG') && !sv.loot.some(l => l.id === 'lteszt'), 'rálépve magától felvette a kardot');
    const si = V.a.sv.hot.findIndex(h => h && h.k === 'swordG');
    say(V, { t: 'drop', s: 'h' + si });
    await sleep(250);
    ok(!V.a.sv.hot.some(h => h && h.k === 'swordG') && sv.loot.some(l => l.k === 'swordG'), 'amit eldobott, azt nem veszi fel rögtön újra');
    // rossz szándékú üzenetek: nem törnek el semmit
    const lootN = sv.loot.length;
    for (const m of [{ t: 'drop', s: '__proto__' }, { t: 'drop', s: 'constructor' }, { t: 'swap', i: -1, j: 99 }, { t: 'sel', i: 7 }, { t: 'atk', on: 1, a: 'x' }, { t: 'blk', on: 1, a: 1e309 }]) say(V, m);
    ok(sv.loot.length === lootN && Object.getPrototypeOf(V.a.sv.eq) === Object.prototype && V.a.sv.sel >= 0 && V.a.sv.sel < 6, 'a rossz üzenetek nem rontanak el semmit');
    // az utolsó talpon maradt nyer
    X.a.sv.hp = 1; V.a.sv.atkReady = 0; X.a.sv.eq = { head: null, body: null, legs: null, feet: null, off: null };
    V.a.sv.hot[0] = { k: 'knife', n: 1 }; V.a.sv.sel = 0;
    place(V, ...plaza(0, 0)); place(X, ...plaza(12, 0));
    say(V, { t: 'atk', on: 1, a: 0 });
    ok(LS.phase === 'over' && G.result.winners.length === 1 && G.result.winners[0] === V.id, 'az utolsó talpon maradt nyert');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- túlélőverseny a nagy pályán: rajt körben */
  {
    const { lobby: LV, P: Vq } = setup(['Aladár', 'Bori', 'Cili', 'Dezső']);
    say(Vq.Aladár, { t: 'opts', variant: 'survive' });
    ok(LV.settings.map === 'vadon', 'túlélőversenyre váltva magától a nagy pálya jön');
    say(Vq.Aladár, { t: 'opts', variant: 'bomb' });
    ok(LV.settings.map !== 'vadon', 'más módban a nagy pálya nem választható');
    say(Vq.Aladár, { t: 'opts', variant: 'survive', map: 'vadon' });
    FALU.select('vadon', LV.settings.houses, true);
    say(Vq.Aladár, { t: 'start' });
    const sv = game(LV).sv, W = FALU.get('vadon', 8, true);
    ok(W.MAIN_W === 96 && W.H === 72, 'a nagy pálya négyszer akkora (96×72 csempe)');
    ok(sv.zone.cx === W.WELL[0] * T + 8 && sv.zone.cy === W.WELL[1] * T + 10, 'a kör közepe a tábor');
    const ds = Object.values(Vq).map(x => Math.hypot(x.a.x - sv.zone.cx, x.a.y - sv.zone.cy));
    ok(ds.every(d => Math.abs(d - 5 * T) <= T + 1), 'mindenki körben áll a tábor körül (' + ds.map(Math.round).join(', ') + ')');
    const rich = sv.chests.filter(c => c.kind === 'rich');
    ok(rich.length === 6 && rich.every(c => Math.hypot(c.x - sv.zone.cx, c.y - sv.zone.cy) < 5 * T), 'középen hat gazdag láda, a rajtkörön belül');
    ok(sv.chests.length >= 20, 'a nagy pályán sok láda van szétszórva (' + sv.chests.length + ')');
    // visszaszámlálás: addig senki sem mozdul, nem támad
    sv.goAt = Date.now() + 5000;
    const A = Vq.Aladár, x0 = A.a.x;
    A.a.lastMove = Date.now() - 500;
    say(A, { t: 'mv', x: x0 + 3, y: A.a.y, d: 2, m: 1 });
    ok(A.a.x === x0 && A.ws.last('fix'), 'a rajt előtt nem lehet elindulni');
    A.a.sv.hot[0] = { k: 'swordG', n: 1 }; A.a.sv.sel = 0;
    say(A, { t: 'atk', on: 1, a: 0 });
    ok(A.a.sv.atkReady === 0, 'a rajt előtt nem lehet támadni');
    sv.goAt = Date.now() - 1;
    A.a.lastMove = Date.now() - 500;
    say(A, { t: 'mv', x: x0 + 3, y: A.a.y, d: 2, m: 1 });
    ok(A.a.x === x0 + 3, 'a rajt után mindenki egyszerre indul');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- túlélőverseny botokkal */
  {
    const { lobby: LB, P: Bq } = setup(['Yvett']);
    say(Bq.Yvett, { t: 'opts', variant: 'survive', map: 'nyar' });
    for (let i = 0; i < 3; i++) say(Bq.Yvett, { t: 'bot' });
    ok(LB.players.length === 4, 'három bot a túlélőversenyben');
    say(Bq.Yvett, { t: 'start' });
    const sv = game(LB).sv;
    sv.graceUntil = Date.now() + 4000;
    const Y = Bq.Yvett.a;
    place(Bq.Yvett, sv.zone.cx, sv.zone.cy);
    const bots = LB.players.filter(p => p.bot).map(p => LB.g.avatars[p.id]);
    await sleep(6000);
    const opened = sv.chests.filter(c => c.open).length;
    const geared = bots.filter(b => b.sv.hot.some(Boolean) || Object.values(b.sv.eq).some(Boolean)).length;
    ok(opened >= 1 && geared >= 1, 'a botok ládákat nyitnak és felszerelkeznek (' + opened + ' láda, ' + geared + ' bot)');
    // összeengedjük őket: harcolni kezdenek
    for (const b of bots) { b.sv.hot[0] = { k: 'swordW', n: 1 }; b.sv.sel = 0; b.x = sv.zone.cx + (bots.indexOf(b) - 1) * 14; b.y = sv.zone.cy + 20; b.bot.goal = null; b.bot.path = null; }
    Y.x = sv.zone.cx + 400; Y.y = sv.zone.cy;
    await sleep(3000);
    ok(bots.some(b => b.sv.hp < 20 || !b.alive), 'a botok megtámadják egymást');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- sumo */
  {
    const { lobby: LU, P: U } = setup(['Ede', 'Feri', 'Gabi']);
    say(U.Ede, { t: 'opts', variant: 'sumo' });
    ok(LU.settings.map === 'kuzdoter', 'sumóra váltva a küzdőtér jön');
    FALU.select('kuzdoter', LU.settings.houses, true);
    say(U.Ede, { t: 'start' });
    const G = game(LU), su = G.sumo;
    ok(LU.phase === 'play' && su && LU.g.clock.phase === 'sumo' && Object.values(G.roles).every(r => r === 'wrestler'), 'a sumo elindult, mindenki birkózó');
    const E = U.Ede, Fq = U.Feri, Gq = U.Gabi;
    const at = (pl, dx, dy) => place(pl, su.cx + dx, su.cy + dy);
    at(E, 0, 0); at(Fq, 14, 0); at(Gq, -60, 0); Fq.a.aim = Math.PI;
    let x0 = Fq.a.x;
    say(E, { t: 'atk', on: 1, a: 0 }); say(E, { t: 'atk', on: 0, a: 0 });
    ok(Fq.a.x > x0 + 8 && Fq.a.su.tired === 7 && Fq.ws.last('kb'), 'a lökés hátralökte, és nőtt a fáradtsága');
    // nyomva tartva erősebb, és a fáradt messzebbre repül
    at(Fq, 14, 0); x0 = Fq.a.x; E.a.su.atkReady = 0;
    say(E, { t: 'atk', on: 1, a: 0 }); E.a.su.chargeAt = Date.now() - 900; say(E, { t: 'atk', on: 0, a: 0 });
    ok(Fq.a.x - x0 > 25 && Fq.a.su.tired === 23, 'a feltöltött lökés messzire repítette (' + Math.round(Fq.a.x - x0) + ' px)');
    // nekirontás
    at(Gq, 30, 20); at(E, 0, 20); Gq.a.su.tired = 0;
    say(E, { t: 'dash', a: 0 });
    ok(Gq.a.su.tired === 12 && E.a.x > su.cx + 10, 'a nekirontás nagyot lökött');
    // aki kikerül a körből, kiesik (és aki kilökte, pontot kap)
    for (const x of Object.values(U)) x.ws.clear();
    at(Fq, 140, 0);
    await sleep(120);
    ok(!Fq.a.alive && /kilökött/.test(Fq.ws.last('ko').text) && G.kills && G.kills[E.id] === 1, 'aki kikerült a körből, kiesett; aki kilökte, pontot kapott');
    ok(!Object.values(U).some(x => x.ws.all('say').length || x.ws.all('toast').some(m => /kiesett|kilök/i.test(m.text))), 'a kiesésről nincs chatüzenet');
    // a kör szűkül
    at(Gq, 70, 0); su.start = Date.now() - 200000;
    await sleep(120);
    ok(LU.phase === 'over' && G.result.winners[0] === E.id, 'a kör összeszűkült: aki kint maradt, kiesett, az utolsó nyert');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- spleef */
  {
    const { lobby: LP, P: Q } = setup(['Hedi', 'Ivó', 'Jani']);
    say(Q.Hedi, { t: 'opts', variant: 'spleef' });
    ok(LP.settings.map === 'tutajto', 'spleefre váltva a tutajos tó jön');
    FALU.select('tutajto', LP.settings.houses, true);
    say(Q.Hedi, { t: 'start' });
    const G = game(LP), sp = G.sp, Wl = LP.g.world, Wc = FALU.get('tutajto', LP.settings.houses, true);
    ok(LP.phase === 'play' && sp && Wl && Wl !== Wc && !Object.keys(LP.g).includes('world'), 'a spleef elindult, saját (mentésbe nem kerülő) pályával');
    const H = Q.Hedi, Iq = Q.Ivó, J = Q.Jani;
    const cx = Wl.WELL[0], cy = Wl.WELL[1];
    place(H, cx * T + 8, cy * T + 10); place(Iq, (cx + 2) * T + 8, cy * T + 10); place(J, (cx - 6) * T + 8, (cy + 3) * T + 10);
    say(H, { t: 'atk', on: 1, tx: cx + 2, ty: cy });
    ok(sp.cracks.some(c => c.x === cx + 2 && c.y === cy), 'a közeli deszka megrepedt');
    say(H, { t: 'atk', on: 1, tx: cx + 9, ty: cy });
    ok(!sp.cracks.some(c => c.x === cx + 9), 'messzi deszkát nem lehet kézzel kitörni');
    for (const x of Object.values(Q)) x.ws.clear();
    sp.cracks.forEach(c => { c.until = Date.now(); });
    await sleep(120);
    ok(Wl.tileAt(cx + 2, cy) === '~' && Wc.tileAt(cx + 2, cy) === '#', 'a deszka letört (csak ebben a szobában)');
    ok(!Iq.a.alive && /kitörte/.test(Iq.ws.last('ko').text) && G.kills[H.id] === 1, 'aki rajta állt, a vízbe esett; aki kitörte, pontot kapott');
    ok(Wl.tileAt(Math.floor(Iq.a.x / T), Math.floor(Iq.a.y / T)) !== '#' && !Wl.blocked(Iq.a.x, Iq.a.y), 'a szellem a partra került');
    ok(Wl.blocked((cx + 2) * T + 8, cy * T + 10), 'a lyukba nem lehet belesétálni');
    // kő: messzebbre is
    H.a.spl.stoneReady = 0;
    say(H, { t: 'dash', tx: cx - 6, ty: cy + 3 });
    ok(sp.stones.length === 1, 'kő repül a távoli deszkára');
    sp.stones[0].at = Date.now(); await sleep(80);
    sp.cracks.forEach(c => { c.until = Date.now(); }); await sleep(120);
    ok(!J.a.alive && LP.phase === 'over' && G.result.winners[0] === H.id, 'a kő alóla is kitörte a deszkát; az utolsó nyert');
    say(H, { t: 'toLobby' });
    ok(!LP.g.world && FALU.get('tutajto', LP.settings.houses, true).tileAt(cx + 2, cy) === '#', 'a következő körre a tutaj ép');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  /* ----------------------------------------------- sumo és spleef botokkal */
  for (const variant of ['sumo', 'spleef']) {
    const { lobby: LB, P: Bq } = setup(['Kata']);
    say(Bq.Kata, { t: 'opts', variant });
    for (let i = 0; i < 3; i++) say(Bq.Kata, { t: 'bot' });
    say(Bq.Kata, { t: 'start' });
    const G = game(LB);
    place(Bq.Kata, LB.g.avatars[Bq.Kata.id].x, LB.g.avatars[Bq.Kata.id].y);
    await sleep(5000);
    const bots = LB.players.filter(p => p.bot).map(p => LB.g.avatars[p.id]);
    const acted = variant === 'sumo' ? bots.some(b => !b.alive || (b.su && b.su.tired > 0)) : G.sp.broken.length + G.sp.cracks.length > 0;
    ok(acted, variant + ': a botok játszanak (' + (variant === 'sumo' ? bots.map(b => b.alive ? b.su.tired + '%' : 'ki').join(', ') : G.sp.broken.length + ' letört deszka') + ')');
    FALU.select(lobby.settings.map, lobby.settings.houses);
  }

  MODE.setVillage(true);

  console.log(fails ? '\n' + fails + ' HIBA' : '\nMinden rendben.');
  clearInterval(keepAlive);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
