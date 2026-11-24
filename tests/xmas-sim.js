// Csendes éj (karácsonyi minijáték): ajándékok, csapda, hógolyó, jégcsap, puska, győzelem, botok.
// Hálózat nélkül, memóriabeli adatbázissal. Futtatás: node tests/xmas-sim.js
'use strict';
const path = require('path');
const { EventEmitter } = require('events');
const REPO = path.join(__dirname, '..');
const srv = require(path.join(REPO, 'server.js'));
const MODE = srv.MODES.falu;
const I = MODE._internal;

let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const keepAlive = setInterval(() => {}, 1000);

function call(pathname, body, cookie) {
  return new Promise(resolve => {
    const req = { headers: { cookie: cookie || '' }, socket: { remoteAddress: '1.2.3.4' } };
    const res = {
      headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      writeHead(code) { this.code = code; return this; },
      end(b) { const set = this.headers['set-cookie']; resolve({ code: this.code, body: JSON.parse(String(b)), cookie: set ? set.split(';')[0] : null }); }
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

/** Egy ember és három bot egy Csendes éj szobában; a botok gondolkodása leállítva, a szerepek rögzítve. */
async function room(name) {
  const r = await call('/api/register', { name, pass: 'jelszo1' });
  const rm = await call('/api/create', { mode: 'falu' }, r.cookie);
  const L = srv.lobbies.get(rm.body.code), hp = L.players[0], w = new FakeWS();
  MODE.connect(L, hp, w);
  const say = m => w.emit('message', JSON.stringify(m));
  say({ t: 'opts', variant: 'xmas' });
  for (let i = 0; i < 3; i++) say({ t: 'bot', op: 'add' });
  return { L, hp, w, say };
}

/** Az ember (me) a megadott ajándék mellé áll, és végigcsinálja a kibontást. */
function open(L, a, c) {
  a.x = c.x; a.y = c.y; a.area = 0;
  const act = I.actionsFor(L, a).E;
  if (!act || act.id !== 'gift') return null;
  I.perform(L, a, act);
  return act;
}

(async () => {
  {
    const { L, hp, w, say } = await room('Mikulas');
    ok(L.settings.map === 'haz', 'a Csendes éj a családi házban játszódik');
    say({ t: 'start' });
    const G = L.g.game, h = G.hunt;
    ok(L.phase === 'play' && h.gifts.length >= 8 && h.goal === 14 && !h.gunOwner, 'elindult: ajándékok a házban, cél 14, senkinél sincs puska');
    ok(Object.values(G.roles).filter(r => r === 'santa').length === 1 && Object.values(G.roles).filter(r => r === 'guest').length === 3, 'egy Gonosz Télapó, három vendég');
    const coins = w.last('coins');
    ok(coins && coins.gifts && coins.list.length === h.gifts.length && coins.list[0].length === 4, 'a kliens megkapja a csomagokat (helyük és kinézetük)');

    const [b1, b2, b3] = L.players.filter(p => p.bot);
    for (const p of L.players) { G.roles[p.id] = p === b1 ? 'santa' : 'guest'; L.g.avatars[p.id].bot = { think: Infinity, path: null, goal: null }; }
    const me = L.g.avatars[hp.id], santa = L.g.avatars[b1.id];
    santa.x = santa.y = 9999;   // messze, hogy ne zavarjon

    // Kibontás: a számláló nő, és valami kerül a zsebbe (a véletlen rögzítve: szén)
    const rnd = Math.random;
    Math.random = () => 0.99;   // nem puska (az esély kicsi), és a súlyok végéről: őrangyal
    const act = open(L, me, h.gifts[0]);
    Math.random = rnd;
    ok(act && act.ms > 0 && h.opened === 1 && me.gear.talisman === 1, 'E nyomva tartva kinyílik: a számláló nő, őrangyal a zsebben');

    // A Télapó „kibont” egyet: csapda kerül máshova, a számláló nem nő
    santa.x = h.gifts[0].x; santa.y = h.gifts[0].y; santa.area = 0; santa.wolfForm = false;
    const before = h.gifts.length, sAct = I.actionsFor(L, santa).E;
    ok(sAct && sAct.id === 'gift' && sAct.label === act.label, 'a Télapó ugyanazt a gombot látja a csomagnál, mint bárki');
    I.perform(L, santa, sAct);
    const trap = h.gifts.find(c => c.trap === b1.id);
    ok(trap && h.gifts.length === before && h.opened === 1, 'a Télapó csapdát rejtett: a csomag máshol újra megjelenik, a számláló nem nő');
    ok(!w.last('coins').list.some(c => c.length > 4), 'a kliens nem tudja meg, melyik csomag csapda');
    santa.x = santa.y = 9999;
    open(L, me, trap);
    ok(me.stunUntil > Date.now() && h.opened === 1 && /Csapda/.test(w.last('toast').text), 'a csapda megbénít, és nem számít bele a célba');
    me.stunUntil = 0;

    // Hógolyó: a Télapót megdermeszti, de nem öli meg
    Math.random = () => 0.5;   // hógolyó (a súlyok közepe)
    h.gunGone = true;          // most ne a puska jöjjön
    open(L, me, h.gifts[0]);
    Math.random = rnd;
    ok(me.gear.arrow === 2, 'két hógolyó a zsebben');
    say({ t: 'key', k: 'Q' });
    me.x = 18 * 16 + 8; me.y = 16 * 16 + 10;   // a nappali közepén, fal nélkül
    santa.wolfForm = true; santa.x = me.x + 30; santa.y = me.y; santa.area = 0; santa.stunUntil = 0;
    say({ t: 'fire', a: 0 });
    ok(santa.alive && santa.stunUntil > Date.now() + 2000 && me.gear.arrow === 1, 'a hógolyó megdermeszti a Télapót, de nem öli meg');
    const fx = w.msgs.filter(m => m.t === 'fx' && m.kind === 'snowball').pop();
    ok(!!fx, 'a kliens hógolyót lát repülni, nem nyilat');

    // Őrangyal: visszaveri a támadást (a véletlen rögzítve)
    santa.stunUntil = 0; santa.x = me.x + 10; h.cd = {};
    Math.random = () => 0.1;
    I.perform(L, santa, { id: 'hkill', target: hp.id });
    Math.random = rnd;
    ok(me.alive && !me.gear.talisman && santa.stunUntil > Date.now(), 'az őrangyal megvédett, a Télapó megtántorodott');

    // Diótörő puskája az ajándékból: a Télapót lelőve a vendégek nyernek
    h.gunGone = false;
    Math.random = () => 0;
    open(L, me, h.gifts[0]);
    Math.random = rnd;
    ok(h.gunOwner === hp.id && w.last('gun').mine, 'Diótörő puskája az ajándékban — most nálad van');
    say({ t: 'key', k: 'Q' });
    me.x = 18 * 16 + 8; me.y = 16 * 16 + 10;
    santa.stunUntil = 0; santa.x = me.x + 40; santa.y = me.y;
    for (const p of [b2, b3]) L.g.avatars[p.id].y = me.y + 300;
    say({ t: 'fire', a: 0 });
    ok(!santa.alive && G.result && /Télapót/.test(G.result.headline) && G.result.winners.includes(hp.id), 'lelőtted a Gonosz Télapót — a vendégek győztek');
    const rw = w.last('reward');
    ok(rw && rw.won && rw.lines.some(l => /beváltva/.test(l[0])), 'jutalom: győzelem és a kibontott ajándékok aranyként');
  }

  {
    // Győzelem a cél elérésével, és a Télapó virgáccsal öl
    const { L, hp, w, say } = await room('Angyal');
    say({ t: 'start' });
    const G = L.g.game, h = G.hunt;
    const [b1] = L.players.filter(p => p.bot);
    for (const p of L.players) { G.roles[p.id] = p === b1 ? 'santa' : 'guest'; L.g.avatars[p.id].bot = { think: Infinity, path: null, goal: null }; }
    const me = L.g.avatars[hp.id], santa = L.g.avatars[b1.id];
    const victim = L.g.avatars[L.players[2].id];
    santa.wolfForm = true; santa.area = victim.area = 0; santa.x = victim.x - 10; santa.y = victim.y; h.cd = {};
    const kill = I.actionsFor(L, santa).E;
    ok(kill && kill.id === 'hkill' && /Virgács/.test(kill.label), 'Télapó-ruhában E: virgács');
    I.perform(L, santa, kill);
    ok(!victim.alive && G.corpses.some(c => c.cause === 'santa'), 'a Gonosz Télapó végzett egy vendéggel');
    santa.x = santa.y = 9999;
    h.gunGone = true;
    h.opened = h.goal - 1;
    open(L, me, h.gifts[0]);
    ok(G.result && /ajándék kibontva/.test(G.result.headline) && !G.result.winners.includes(b1.id), 'elég ajándék kibontva — a vendégek győztek');
  }

  {
    // Éjfél: lejár az idő
    const { L, say } = await room('Rudolf');
    say({ t: 'start' });
    L.g.clock.end = 0;
    I.advance(L);
    ok(L.g.game.result && /Éjfélt/.test(L.g.game.result.headline), 'éjfélkor a vendégek nyernek');
  }

  {
    // Botok: mennek az ajándékokért, és ki is bontják őket
    const { L, say } = await room('Manó');
    say({ t: 'start' });
    const h = L.g.game.hunt;
    await new Promise(r => setTimeout(r, 9000));
    ok(h.opened > 0 || h.gifts.some(c => c.trap), 'a botok kibontják az ajándékokat (' + h.opened + ' kibontva)');
  }

  console.log(fails ? '\n' + fails + ' HIBA' : '\nMinden rendben.');
  clearInterval(keepAlive);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
