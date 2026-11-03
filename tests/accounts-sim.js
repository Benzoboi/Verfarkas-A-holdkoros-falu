// Fiókok, bolt, ruhatár és jutalmak — hálózat nélkül, memóriabeli adatbázissal.
// Futtatás: npm run test:accounts
'use strict';
const path = require('path');
const { EventEmitter } = require('events');
const REPO = path.join(__dirname, '..');
const srv = require(path.join(REPO, 'server.js'));
const SHOP = require(path.join(REPO, 'public/falu/shop.js'));
const MODE = srv.MODES.falu;

let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const keepAlive = setInterval(() => {}, 1000);

/** Egy API-hívás a szerver kezelőjén át, sütivel. */
function call(pathname, body, cookie) {
  return new Promise(resolve => {
    const req = { headers: { cookie: cookie || '' }, socket: { remoteAddress: '1.2.3.4' } };
    const res = {
      headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      writeHead(code) { this.code = code; return this; },
      end(b) {
        const set = this.headers['set-cookie'];
        resolve({ code: this.code, body: JSON.parse(String(b)), cookie: set ? set.split(';')[0] : null });
      }
    };
    srv.handleApi(pathname, body, res, req);
  });
}

class FakeWS extends EventEmitter {
  constructor() { super(); this.msgs = []; }
  send(t) { this.msgs.push(JSON.parse(t)); }
  close() {}
  last(t) { return this.msgs.filter(m => m.t === t).pop(); }
}

(async () => {
  const r1 = await call('/api/register', { name: 'Bence', pass: 'titok123' });
  ok(r1.code === 200 && r1.body.user.gold === 150 && r1.cookie, 'regisztráció: 150 kezdő arany, munkamenet-süti');
  const cookie = r1.cookie;
  ok((await call('/api/register', { name: 'bence', pass: 'masik123' })).code === 400, 'ugyanaz a név (kis-nagybetűtől függetlenül) nem foglalható le újra');
  ok((await call('/api/register', { name: 'Al', pass: 'x' })).code === 400, 'túl rövid név vagy jelszó nem jó');
  ok((await call('/api/login', { name: 'Bence', pass: 'rossz' })).code === 401, 'rossz jelszóval nem lehet belépni');
  const r2 = await call('/api/login', { name: 'BENCE', pass: 'titok123' });
  ok(r2.code === 200 && r2.body.user.name === 'Bence', 'jó jelszóval be lehet lépni');

  // Bolt és ruhatár
  ok((await call('/api/look', { look: { hat: 6 } }, cookie)).code === 400, 'meg nem vett koronát nem vehet fel');
  ok((await call('/api/buy', { item: 'hat:6' }, cookie)).code === 400, 'koronára (600) nincs elég arany');
  const b = await call('/api/buy', { item: 'hat:7' }, cookie);
  ok(b.code === 400, 'a kalózkalap 250 — 150-ből nem futja');
  const buy = await call('/api/buy', { item: 'hat:3' }, cookie);
  ok(buy.code === 200 && buy.body.user.gold === 90 && buy.body.user.owned.includes('hat:3'), 'kötött sapka megvéve: 60 arany levonva');
  ok((await call('/api/buy', { item: 'hat:3' }, cookie)).code === 400, 'kétszer nem lehet megvenni ugyanazt');
  const look = await call('/api/look', { look: { hat: 3, tunic: 5 } }, cookie);
  ok(look.code === 200 && look.body.user.look.hat === 3 && look.body.user.look.tunic === 5, 'a megvett sapkát fel lehet venni');

  // A 2D faluba csak belépve
  ok((await call('/api/create', { mode: 'falu' })).code === 401, 'bejelentkezés nélkül nem lehet 2D szobát nyitni');
  const room = await call('/api/create', { mode: 'falu' }, cookie);
  ok(room.code === 200, 'belépve lehet szobát nyitni');
  const lobby = srv.lobbies.get(room.body.code);
  const host = lobby.players[0];
  ok(host.name === 'Bence' && host.uid === r1.body.user.id, 'a játékos neve és fiókja a fiókból jön');
  const again = await call('/api/join', { code: room.body.code }, cookie);
  ok(again.body.pid === host.id, 'újrabelépéskor ugyanaz a játékos marad');

  // Vadászat: érme és jutalom aranyban
  const others = [];
  for (const n of ['Cili', 'Dani']) {
    const r = await call('/api/register', { name: n, pass: 'jelszo1' });
    const j = await call('/api/join', { code: room.body.code }, r.cookie);
    others.push(lobby.players.find(p => p.id === j.body.pid));
  }
  const sockets = {};
  for (const p of lobby.players) { const ws = new FakeWS(); sockets[p.id] = ws; MODE.connect(lobby, p, ws); }
  ok(lobby.g.avatars[host.id].look.hat === 3, 'a fogadóban felvett sapka a játékban is rajta van');
  const say = (p, m) => sockets[p.id].emit('message', JSON.stringify(m));
  say(host, { t: 'opts', variant: 'hunt', huntSec: 60 });
  say(host, { t: 'start' });
  const G = lobby.g.game;
  ok(lobby.phase === 'play', 'elindult a vadászat');
  const before = srv.ACC.byId(host.uid).gold;
  const a = lobby.g.avatars[host.id], coin = G.hunt.coins[0];
  a.x = coin.x; a.y = coin.y; a.area = 0; a.wolfForm = false;
  G.roles[host.id] = 'gunner';
  await sleep(400);
  ok(srv.ACC.byId(host.uid).gold === before + 1, 'a felszedett érme azonnal aranyként jóváíródik');
  lobby.g.clock.end = Date.now(); await sleep(150);
  const rew = sockets[host.id].last('reward');
  ok(G.result && rew && rew.total >= SHOP.REWARDS.play + SHOP.REWARDS.win, 'a játék végén jutalom: részvétel + győzelem (+ túlélés)');
  ok(srv.ACC.byId(host.uid).gold === before + 1 + rew.total && rew.gold === srv.ACC.byId(host.uid).gold, 'a jutalom a fiók aranyához adódik');
  ok(srv.ACC.byId(host.uid).games === 1, 'a játékok száma nő');

  // Tojás, színváltozat, kisállat neve és hűsége
  {
    const ACC = srv.ACC;
    const r = await call('/api/register', { name: 'Tojasos', pass: 'jelszo1' });
    const uid = r.body.user.id, ck = r.cookie;
    ACC.addGold(uid, 5000, 'teszt');
    ok((await call('/api/egg', { egg: 'nincs' }, ck)).code === 400, 'ismeretlen tojást nem lehet feltörni');
    const seq = vals => { let i = 0; return () => vals[i++ % vals.length]; };
    // ritkaság: legendás (0.999), állat: az első, szín: 15 → arany (12–18%)
    const e1 = ACC.openEgg(uid, 'hold', seq([0.999, 0, 0.15]));
    ok(e1.roll.pet === 12 && e1.roll.pv === 2 && !e1.roll.dup, 'holdtojásból arany főnix kelt');
    ok(e1.user.gold === 5150 - 900 && e1.user.owned.includes('pet:12') && e1.user.owned.includes('pet:12@2'), 'a tojás ára levonva, a főnix és az arany változata a tiéd');
    const e2 = ACC.openEgg(uid, 'hold', seq([0.999, 0, 0.15]));
    ok(e2.roll.dup && e2.user.gold === 5150 - 1800 + 360, 'duplikátumnál az ár egy része visszajár');
    ok((await call('/api/look', { look: { pet: 12, pv: 2 } }, ck)).code === 200, 'az arany főnixet fel lehet venni');
    ok((await call('/api/look', { look: { pet: 12, pv: 4 } }, ck)).code === 400, 'olyan színváltozatot, ami nem kelt ki, nem');
    ok((await call('/api/look', { look: { pet: 1, pv: 2 } }, ck)).code === 400, 'a színváltozat nem vihető át másik állatra');
    let cnt = { common: 0, legend: 0 }, rnd = Math.random;
    for (let i = 0; i < 20000; i++) { const x = SHOP.rollEgg('erdei', rnd); if (x.tier in cnt) cnt[x.tier]++; }
    ok(Math.abs(cnt.common / 20000 - 0.6) < 0.02 && cnt.legend / 20000 < 0.012, 'az erdei tojás esélyei a kiírtnak felelnek meg');
    const nm = await call('/api/petname', { pet: 12, name: 'Tűzmadár<b>!!' }, ck);
    ok(nm.code === 200 && nm.body.user.pets[12].n === 'Tűzmadárb', 'a kisállat nevet kap (a furcsa jelek kimaradnak)');
    ok((await call('/api/petname', { pet: 15, name: 'Pötyi' }, ck)).code === 400, 'idegen kisállatot nem nevezhetsz el');
    for (let i = 0; i < 3; i++) ACC.recordGame(uid, false);
    ok(ACC.byId(uid).pets[12].g === 3 && ACC.petInfo(ACC.byId(uid)).lv === 2, 'három közös játék után két szív a hűség');

    // Bunda és effektek: a többiek nem tudják meg, kié
    for (const it of ['fur:3', 'kfx:6', 'dfx:2', 'pacc:5']) await call('/api/buy', { item: it }, ck);
    const lk = await call('/api/look', { look: Object.assign({}, ACC.byId(uid).look, { fur: 3, kfx: 6, dfx: 2, pacc: 5 }) }, ck);
    ok(lk.code === 200 && lk.body.user.look.fur === 3 && lk.body.user.look.pacc === 5, 'vörös bunda, villám, csillagpor és kis korona felvéve');
    const rm = await call('/api/create', { mode: 'falu' }, ck);
    const lobby2 = srv.lobbies.get(rm.body.code);
    ok(!!lobby2, 'szoba megnyitva a bundás játékosnak');
    if (lobby2) {
      const pl = [];
      for (const n of ['Tojas1', 'Tojas2']) { const rr = await call('/api/register', { name: n, pass: 'jelszo1' }); const j = await call('/api/join', { code: rm.body.code }, rr.cookie); pl.push(lobby2.players.find(p => p.id === j.body.pid)); }
      const me2 = lobby2.players.find(p => p.uid === uid);
      const ws2 = {};
      for (const p of lobby2.players) { const w = new FakeWS(); ws2[p.id] = w; MODE.connect(lobby2, p, w); }
      const ros = ws2[pl[0].id].last('roster').players.find(p => p.id === me2.id);
      ok(ros && ros.look.fur === undefined && ros.look.kfx === undefined && ros.look.pacc === 5, 'a névsorban nincs bunda és ölési effekt (a kisállat kelléke igen)');
      ok(ros && ros.pet && ros.pet.name === 'Tűzmadárb' && ros.pet.lv === 2, 'a kisállat neve és hűsége a névsorban');
      const s2 = (p, m) => ws2[p.id].emit('message', JSON.stringify(m));
      s2(me2, { t: 'opts', variant: 'hunt', huntSec: 60 });
      s2(me2, { t: 'start' });
      const G2 = lobby2.g.game;
      for (const p of lobby2.players) G2.roles[p.id] = p === me2 ? 'werewolf' : 'villager';
      const wa = lobby2.g.avatars[me2.id], va = lobby2.g.avatars[pl[0].id];
      wa.wolfForm = true; wa.area = va.area = 0; va.x = wa.x + 8; va.y = wa.y; G2.hunt.cd = {};
      const row = MODE._internal.snapshotFor(lobby2, pl[0].id).p.find(r => r[0] !== pl[0].id && r[5] & 1);
      ok(row && row[8] === 3, 'farkasalakban a snapshot a bundát is küldi');
      MODE._internal.perform(lobby2, wa, { id: 'hkill', target: pl[0].id });
      const att = ws2[pl[1].id].msgs.find(m => m.t === 'fx' && m.kind === 'attack') || ws2[me2.id].msgs.find(m => m.t === 'fx' && m.kind === 'attack');
      ok(att && att.kfx === 6 && att.fur === 3, 'a támadásnál a villám-effekt és a bunda megy');
      ok(!va.alive, 'az áldozat meghalt');
      for (const w of Object.values(ws2)) w.msgs.length = 0;
      lobby2.g.avatars[pl[1].id].x = wa.x - 8; lobby2.g.avatars[pl[1].id].y = wa.y; lobby2.g.avatars[pl[1].id].alive = true;
      // a bundás játékos halála: csillagpor
      const meA = lobby2.g.avatars[me2.id];
      G2.roles[me2.id] = 'villager'; G2.roles[pl[1].id] = 'werewolf';
      lobby2.g.avatars[pl[1].id].wolfForm = true; G2.hunt.cd = {};
      MODE._internal.perform(lobby2, lobby2.g.avatars[pl[1].id], { id: 'hkill', target: me2.id });
      const soul = Object.values(ws2).flatMap(w => w.msgs).find(m => m.t === 'fx' && m.kind === 'soul');
      ok(!meA.alive && soul && soul.dfx === 2, 'halálkor a saját halál-effekt (csillagpor) látszik');
    }
  }

    // Fogadó: csapat, meghívó, zárt indítás, párosító
  {
    const HUB = srv.HUB;
    const mk = async n => { const r = await call('/api/register', { name: n, pass: 'jelszo1' }); const ws = new FakeWS(); HUB.connect(ws, null, r.body.user); return { ws, user: r.body.user, say: m => ws.emit('message', JSON.stringify(m)) }; };
    const Eva = await mk('Eva'), Feri = await mk('Feri'), Gizi = await mk('Gizi');
    ok(Eva.ws.last('hello') && Eva.ws.last('roster').users.some(u => u.name === 'Feri'), 'a fogadóban látod, ki van még bent');
    Eva.say({ t: 'party', op: 'invite', name: 'feri' });
    const inv = Feri.ws.last('invite');
    ok(inv && inv.from === 'Eva', 'Feri meghívót kapott Évától');
    Feri.say({ t: 'party', op: 'accept', party: inv.party });
    const party = Eva.ws.last('party').party;
    ok(party && party.members.length === 2 && party.leader === Eva.user.id && !party.open, 'Éva és Feri egy (zárt) csapatban');
    Gizi.say({ t: 'party', op: 'join', party: party.id });
    ok(Eva.ws.last('party').party.members.length === 2 && /zárt/.test(Gizi.ws.last('toast').text), 'idegen nem léphet be zárt csapatba');
    Feri.say({ t: 'party', op: 'play', mode: 'hunt' });
    ok(/vezetője/.test(Feri.ws.last('toast').text), 'csak a vezető indíthat');
    Eva.say({ t: 'party', op: 'play', mode: 'hunt', map: 'vasar' });
    const g1 = Eva.ws.last('go'), g2 = Feri.ws.last('go');
    ok(g1 && g2 && g1.code === g2.code, 'zárt indítás: a csapat együtt kerül egy új szobába');
    const room = srv.lobbies.get(g1.code);
    ok(room.settings.variant === 'hunt' && room.settings.map === 'vasar' && room.players.length === 2 && room.players[0].uid === Eva.user.id, 'a szoba vadászat a vásáron, Éva a gazda');
    // Párosító: hat egyedül sorban álló játékos egy szobába kerül
    const solo = [];
    for (const n of ['Hanna', 'Ivett', 'Jani', 'Kata', 'Laci', 'Mari']) solo.push(await mk(n));
    for (const pl of solo) pl.say({ t: 'party', op: 'play', mode: 'village', match: true });
    const codes = new Set(solo.map(pl => (pl.ws.last('go') || {}).code));
    ok(codes.size === 1 && !codes.has(undefined), 'nyílt játék: hat idegen egy szobába került');
    ok(srv.lobbies.get([...codes][0]).players.length === 6 && srv.lobbies.get([...codes][0]).settings.variant === 'village', 'a párosított szoba falu módú, hat fővel');
  }

  // Kilépés
  await call('/api/logout', {}, cookie);
  ok((await call('/api/buy', { item: 'hat:4' }, cookie)).code === 401, 'kilépés után a régi süti már nem érvényes');

  console.log(fails ? '\n' + fails + ' HIBA' : '\nMinden rendben.');
  clearInterval(keepAlive);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
