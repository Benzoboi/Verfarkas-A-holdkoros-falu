// Fiókok, bolt, ruhatár és jutalmak — hálózat nélkül, memóriabeli adatbázissal.
// Futtatás: npm run test:accounts
'use strict';
const path = require('path');
const { EventEmitter } = require('events');
const REPO = path.join(__dirname, '..');
// A falu mód most ki van kapcsolva, de a kódja megmaradt: a tesztek bekapcsolva nézik végig.
process.env.FALU_VILLAGE = '1';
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
  const got = G.hunt.got[host.id] || 0;
  ok(got >= 1 && srv.ACC.byId(host.uid).gold === before, 'a felszedett érme a kör érméje lesz (még nem arany)');
  lobby.g.clock.end = Date.now(); await sleep(150);
  const rew = sockets[host.id].last('reward');
  ok(G.result && rew && rew.total >= SHOP.REWARDS.play + SHOP.REWARDS.win, 'a játék végén jutalom: részvétel + győzelem (+ túlélés)');
  ok(rew.lines.some(l => /érme beváltva/.test(l[0]) && l[1] === got * SHOP.REWARDS.coin), 'a kör végén a megmaradt érmék arannyá válnak');
  ok(srv.ACC.byId(host.uid).gold === before + rew.total && rew.gold === srv.ACC.byId(host.uid).gold, 'a jutalom a fiók aranyához adódik');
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

    // XP, szint, napi bónusz, statisztika, dicsőségfal, emote, jelszó, törlés, kéréskorlát
  {
    const ACC = srv.ACC;
    const r = await call('/api/register', { name: 'Xpzo', pass: 'jelszo1' });
    const uid = r.body.user.id, ck = r.cookie;
    const rec = ACC.recordGame(uid, { won: true, wolf: true, alive: true, kills: 2, coins: 5, mode: 'hunt' });
    ok(rec.xpGain === SHOP.xpFor({ won: true, wolf: true, alive: true, kills: 2, coins: 5 }) && rec.xpGain === 25 + 50 + 25 + 15 + 30 + 5, 'XP: részvétel + győzelem + farkas + túlélés + áldozatok + érmék');
    ok(rec.daily === true && ACC.recordGame(uid, { won: true }).daily === false, 'a napi első győzelem bónusza naponta egyszer jár');
    ok(rec.level === 2 && rec.prevLevel === 1 && rec.levelGold === SHOP.levelReward(2), '150 XP-vel 2. szint, szintlépési arannyal');
    const st = ACC.byId(uid).stats;
    ok(st.wins === 2 && st.wolfWins === 1 && st.kills === 2 && st.bestStreak === 2 && st.huntGames === 1, 'a statisztika (győzelem, farkasként, áldozat, sorozat) nő');
    const top = ACC.leaderboard('kills', 10);
    ok(top.length && top[0].name === 'Xpzo' && top[0].v === 2, 'a dicsőségfalon az áldozatok élén áll');
    ok(ACC.leaderboard('nincs') === null && ACC.profileByName('xpzo').level === 2 && ACC.profileByName('xpzo').owned === undefined, 'a profil nyilvános része (ruhatár nélkül)');
    ok(SHOP.wearable('emote', 0, []) && !SHOP.wearable('emote', 7, []), 'az integetés ingyenes, a hátraszaltót meg kell venni');
    ok((await call('/api/password', { old: 'rossz', pass: 'ujjelszo1' }, ck)).code === 400, 'rossz régi jelszóval nincs jelszócsere');
    const pw = await call('/api/password', { old: 'jelszo1', pass: 'ujjelszo1' }, ck);
    ok(pw.code === 200 && pw.cookie && (await call('/api/buy', { item: 'hat:3' }, ck)).code === 401, 'jelszócsere után a régi munkamenet érvénytelen');
    ok((await call('/api/login', { name: 'Xpzo', pass: 'ujjelszo1' })).code === 200, 'az új jelszóval be lehet lépni');
    let lim = 0;
    for (let i = 0; i < 20; i++) if ((await call('/api/look', { look: {} }, pw.cookie)).code === 429) lim++;
    ok(lim > 0, 'túl sok kérésre 429 (kéréskorlát)');
    await new Promise(r => setTimeout(r, 4100));
    ok((await call('/api/delete', { pass: 'rossz' }, pw.cookie)).code === 400, 'rossz jelszóval nem törölhető a fiók');
    ok((await call('/api/delete', { pass: 'ujjelszo1' }, pw.cookie)).code === 200 && !ACC.byId(uid), 'a fiók törölhető');
  }

  // Vadászat: felszerelés a kör érméiből (talizmán, kés, íj)
  {
    const r = await call('/api/register', { name: 'Vasarlo', pass: 'jelszo1' });
    const rm = await call('/api/create', { mode: 'falu' }, r.cookie);
    const L = srv.lobbies.get(rm.body.code), hp = L.players[0], w = new FakeWS();
    MODE.connect(L, hp, w);
    const s4 = m => w.emit('message', JSON.stringify(m));
    s4({ t: 'opts', variant: 'hunt', huntSec: 120 });
    for (let i = 0; i < 3; i++) s4({ t: 'bot', op: 'add' });
    s4({ t: 'start' });
    const G = L.g.game, h = G.hunt, I = MODE._internal;
    const [b1, b2, b3] = L.players.filter(p => p.bot);
    for (const p of L.players) { G.roles[p.id] = p === b1 ? 'werewolf' : p === b2 ? 'gunner' : 'villager'; L.g.avatars[p.id].bot = { think: Infinity, path: null, goal: null }; }
    h.gunOwner = b2.id;
    const me = L.g.avatars[hp.id], wolf = L.g.avatars[b1.id];
    s4({ t: 'gearBuy', i: 0 });
    ok(!me.gear.talisman && /érme kell/.test(w.last('toast').text), 'érme nélkül nem lehet vásárolni');
    h.got[hp.id] = 30;
    s4({ t: 'gearBuy', i: 0 }); s4({ t: 'gearBuy', i: 1 }); s4({ t: 'gearBuy', i: 2 });
    ok(me.gear.talisman === 1 && me.gear.knife === 1 && me.gear.arrow === 2 && w.last('coins').mine === 30 - 5 - 6 - 8, 'talizmán, kés, íj megvéve a kör érméiből');
    s4({ t: 'gearBuy', i: 0 });
    ok(me.gear.talisman === 1 && /elfér/.test(w.last('toast').text), 'egyszerre egy talizmán lehet nálad');
    // talizmán: kétszer is próbál a farkas (Math.random rögzítve: először megvéd)
    const rnd = Math.random; Math.random = () => 0.1;
    wolf.wolfForm = true; wolf.x = me.x + 10; wolf.y = me.y; wolf.area = me.area = 0; h.cd = {};
    I.perform(L, wolf, { id: 'hkill', target: hp.id });
    Math.random = rnd;
    ok(me.alive && !me.gear.talisman && wolf.stunUntil > Date.now(), 'a talizmán megvédett, a farkas megtántorodott');
    // kés: két szúrás megöli
    wolf.stunUntil = 0; wolf.x = me.x + 12; wolf.y = me.y;
    const ka = I.actionsFor(L, me).E;
    ok(ka && ka.id === 'stab', 'a farkas mellett E: szúrás a késsel');
    I.perform(L, me, ka);
    ok(wolf.alive && wolf.stunUntil > Date.now() && wolf.slowUntil > Date.now() && !me.gear.knife, 'az első szúrás megbénítja és lelassítja');
    // íj: emberre csak megtántorít, farkasalakra halálos
    const vil = L.g.avatars[b3.id];
    vil.x = me.x + 30; vil.y = me.y; vil.area = 0; wolf.x = me.x; wolf.y = me.y + 200; wolf.stunUntil = 0;
    s4({ t: 'key', k: 'Q' });
    ok(me.bowDrawn, 'Q: elő az íjat');
    s4({ t: 'fire', a: 0 });
    ok(vil.alive && vil.stunUntil > Date.now() && me.gear.arrow === 1, 'emberbe lőtt nyíl csak megtántorít');
    me.bowReady = 0; vil.y = me.y + 200; wolf.x = me.x + 30; wolf.y = me.y;
    s4({ t: 'fire', a: 0 });
    ok(!wolf.alive && G.result && h.wolfShotBy === hp.id, 'farkasalakba lőtt nyíl megöli — a falu nyert');
    const rw = w.last('reward');
    ok(rw && rw.lines.some(l => /Lelőtted/.test(l[0])) && rw.lines.some(l => /érme beváltva/.test(l[0]) && l[1] === 11 * SHOP.REWARDS.coin), 'jutalom a farkasért, és csak a meg nem költött érme vált arannyá');
  }

    // Botok a vadászatban
  {
    const r = await call('/api/register', { name: 'Botgazda', pass: 'jelszo1' });
    const rm = await call('/api/create', { mode: 'falu' }, r.cookie);
    const L = srv.lobbies.get(rm.body.code), hp = L.players[0], w = new FakeWS();
    MODE.connect(L, hp, w);
    const s3 = m => w.emit('message', JSON.stringify(m));
    s3({ t: 'bot', op: 'add' });
    ok(!L.players.some(p => p.bot) && /vadászat/i.test(w.last('toast').text), 'falu módban nincs bot');
    s3({ t: 'opts', variant: 'hunt', huntSec: 60 });
    for (let i = 0; i < 3; i++) s3({ t: 'bot', op: 'add' });
    ok(L.players.filter(p => p.bot).length === 3 && w.last('roster').players.filter(p => p.bot && p.online).length === 3, 'három bot a szobában (a névsorban jelen vannak)');
    s3({ t: 'start' });
    ok(L.phase === 'play', 'egy ember és három bot elindíthatja a vadászatot');
    const bots = L.players.filter(p => p.bot).map(p => L.g.avatars[p.id]);
    const from = bots.map(a => [a.x, a.y]);
    await new Promise(r => setTimeout(r, 2500));
    ok(bots.some((a, i) => Math.hypot(a.x - from[i][0], a.y - from[i][1]) > 20), 'a botok mozognak (aranyért mennek)');
    s3({ t: 'opts', variant: 'village' });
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
    ok(room.settings.variant === 'hunt' && room.settings.map === 'vasar' && room.players.filter(p => !p.bot).length === 2 && room.players[0].uid === Eva.user.id, 'a szoba vadászat a vásáron, Éva a gazda');
    ok(room.players.filter(p => p.bot).length === 2, 'két főre két bot töltötte fel a vadászatot (4 fő)');
    // Párosító: hat egyedül sorban álló játékos egy szobába kerül
    const solo = [];
    for (const n of ['Hanna', 'Ivett', 'Jani', 'Kata', 'Laci', 'Mari']) solo.push(await mk(n));
    for (const pl of solo) pl.say({ t: 'party', op: 'play', mode: 'village', match: true });
    const codes = new Set(solo.map(pl => (pl.ws.last('go') || {}).code));
    ok(codes.size === 1 && !codes.has(undefined), 'nyílt játék: hat idegen egy szobába került');
    ok(srv.lobbies.get([...codes][0]).players.length === 6 && srv.lobbies.get([...codes][0]).settings.variant === 'village', 'a párosított szoba falu módú, hat fővel');
  }

  // Admin: játékosok kezelése
  {
    const ACC = srv.ACC, adminId = r1.body.user.id;
    const t = await call('/api/register', { name: 'Zsola', pass: 'jelszo1' });
    const tid = t.body.user.id;
    ok((await call('/api/admin/users', {})).code === 401, 'admin: belépés nélkül nem megy');
    ok((await call('/api/admin/users', {}, cookie)).code === 403 && (await call('/api/admin/gold', { id: tid, delta: 500 }, cookie)).code === 403 && ACC.byId(tid).gold === 150, 'admin: rang nélkül sem lista, sem arany');
    ACC.setAdmin(adminId, true);
    ok(ACC.byId(adminId).admin === true, 'admin: a rang a fiókon látszik');
    const list = await call('/api/admin/users', { q: 'zso' }, cookie);
    ok(list.code === 200 && list.body.users.length === 1 && list.body.users[0].name === 'Zsola' && list.body.total > 1 && !('pass' in list.body.users[0]), 'admin: keresés név szerint, jelszó nélkül');
    ok((await call('/api/admin/users', { q: '%' }, cookie)).body.users.length === 0, 'admin: a % a keresésben sima karakter');
    const g = await call('/api/admin/gold', { id: tid, delta: 10000 }, cookie);
    ok(g.code === 200 && g.body.user.gold === 10150 && ACC.ledgerOf(tid)[0].reason === 'admin: Bence', 'admin: arany adása, a naplóban az admin nevével');
    ok((await call('/api/admin/gold', { id: tid, delta: -20000 }, cookie)).code === 400 && ACC.byId(tid).gold === 10150, 'admin: mínuszba nem vihető');
    ok((await call('/api/admin/gold', { id: tid, delta: 1.5 }, cookie)).code === 400 && (await call('/api/admin/gold', { id: 999999, delta: 5 }, cookie)).code === 404, 'admin: hibás összeg vagy nem létező játékos elutasítva');
    ok((await call('/api/admin/ledger', { id: tid }, cookie)).body.ledger.length === 2, 'admin: aranynapló');
    ok((await call('/api/admin/ban', { id: adminId, on: true }, cookie)).code === 400 && (await call('/api/admin/role', { id: adminId, on: false }, cookie)).code === 400, 'admin: saját magát nem tilthatja ki és nem fokozhatja le');
    const ws = new FakeWS();
    ws.close = c => { ws.closed = c; };
    srv.HUB.connect(ws, null, t.body.user);
    const ban = await call('/api/admin/ban', { id: tid, on: true }, cookie);
    ok(ban.code === 200 && ban.body.user.banned && (await call('/api/buy', { item: 'hat:3' }, t.cookie)).code === 401 && ws.closed === 4001, 'admin: a kitiltott munkamenete megszűnik, a fogadóból kiesik');
    ok((await call('/api/login', { name: 'Zsola', pass: 'jelszo1' })).code === 401, 'admin: a kitiltott nem tud belépni');
    await call('/api/admin/ban', { id: tid, on: false }, cookie);
    ok((await call('/api/login', { name: 'Zsola', pass: 'jelszo1' })).code === 200, 'admin: feloldás után újra beléphet');
    await sleep(4100);   // a kéréskorlát (12 kérés / 4 mp) az adminra is érvényes
    ok((await call('/api/admin/pass', { id: tid, pass: 'x' }, cookie)).code === 400 && (await call('/api/admin/pass', { id: tid, pass: 'ujjelszo9' }, cookie)).code === 200, 'admin: új jelszó (legalább 6 karakter)');
    ok((await call('/api/login', { name: 'Zsola', pass: 'jelszo1' })).code === 401 && (await call('/api/login', { name: 'Zsola', pass: 'ujjelszo9' })).code === 200, 'admin: a régi jelszó már nem jó, az új igen');
    await call('/api/admin/role', { id: tid, on: true }, cookie);
    ok(ACC.byId(tid).admin && (await call('/api/admin/delete', { id: tid }, cookie)).code === 400, 'admin: rang adása; admint nem lehet törölni');
    await call('/api/admin/role', { id: tid, on: false }, cookie);
    ok((await call('/api/admin/delete', { id: tid }, cookie)).code === 200 && !ACC.byId(tid), 'admin: fiók törlése');
    ACC.setAdmin(adminId, false);
  }

  // Kilépés
  await call('/api/logout', {}, cookie);
  ok((await call('/api/buy', { item: 'hat:4' }, cookie)).code === 401, 'kilépés után a régi süti már nem érvényes');

  console.log(fails ? '\n' + fails + ' HIBA' : '\nMinden rendben.');
  clearInterval(keepAlive);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
