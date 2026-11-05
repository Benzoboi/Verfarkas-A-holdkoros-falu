'use strict';
/**
 * Botok a vadászathoz: gép irányította játékosok, hogy kevesen is lehessen játszani.
 * Ugyanazokon az utakon mozognak, mint az emberek (a szerver mozgás- és akcióellenőrzésén át),
 * vagyis nem csalnak: falon nem mennek át, csak azt látják, amit egy ember is látna.
 *
 *  - falusi: aranyat gyűjt, a farkas elől menekül, a földre esett puskát felveszi;
 *  - puskás: ugyanígy, de ha farkasalakot lát lőtávon belül, előveszi a puskát, céloz, és lő
 *    (kis késéssel és pontatlansággal, hogy ne legyen tökéletes);
 *  - farkas: eleinte emberként gyűjtöget, aztán magányos áldozatot keres, átváltozik, üldözi,
 *    lecsap, majd visszaváltozik és elvegyül.
 *
 * Bújócskában:
 *  - bújó: egy csalitárgy mellé siet, lemásolja, és mozdulatlanul vár; ha a kereső nagyon
 *    közel ér, néha pánikba esik, leveszi az álcát és elfut;
 *  - kereső: tárgyról tárgyra jár és megböki őket (nem tudja, melyik a játékos — csak azt, amit egy ember
 *    is látna); akit álca nélkül lát, azt üldözi.
 */

const NAMES = ['Pista', 'Mari', 'Józsi', 'Erzsi', 'Feri', 'Juci', 'Laci', 'Teri', 'Gazsi', 'Rozi', 'Bandi', 'Panna'];
const THINK_MS = 350;
const fakeWs = { send() {}, close() {} };
const rnd = (a, b) => a + Math.random() * (b - a);

function botName(lobby) {
  const used = new Set(lobby.players.map(p => p.name.toLowerCase()));
  const free = NAMES.filter(n => !used.has((n + ' (bot)').toLowerCase()));
  return (free.length ? free[Math.floor(Math.random() * free.length)] : 'Bot ' + (lobby.players.length + 1)) + ' (bot)';
}

/** Szélességi keresés csempéken a céltól a botig; az út csempeközéppontok sora. */
function findPath(W, T, from, to, maxN) {
  const w = W.MAIN_W || 48, h = W.H || 36;
  const sx = Math.floor(from[0] / T), sy = Math.floor(from[1] / T), gx = Math.floor(to[0] / T), gy = Math.floor(to[1] / T);
  if (sx === gx && sy === gy) return [[to[0], to[1]]];
  const prev = new Map(), key = (x, y) => y * w + x;
  const q = [[gx, gy]];
  prev.set(key(gx, gy), -1);
  let n = 0, found = false;
  while (q.length && n++ < (maxN || 2600)) {
    const [x, y] = q.shift();
    if (x === sx && y === sy) { found = true; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || prev.has(k)) continue;
      if (W.solidTile(nx, ny) && !(nx === sx && ny === sy)) continue;
      prev.set(k, key(x, y));
      q.push([nx, ny]);
    }
  }
  if (!found) return null;
  const out = [];
  let k = prev.get(key(sx, sy));
  while (k != null && k !== -1) { const x = k % w, y = (k - x) / w; out.push([x * T + 8, y * T + 10]); k = prev.get(k); }
  out[out.length - 1] = [to[0], to[1]];
  return out;
}

/**
 * ctx: a játékmotor függvényei (game-falu.js adja):
 * { T, WD, GAME, isWolf, roleOf, canSee, onMove, onAct, perform, fireGun, toggleGun, coinSpots, speedOf, clearShot, SHOT_RANGE, KILL_REACH }
 */
function tick(lobby, t, ctx) {
  const game = ctx.GAME(lobby);
  if (!game || game.result) return;
  if (game.hide) return tickHide(lobby, t, ctx, game);
  if (game.bomb) return tickBomb(lobby, t, ctx, game);
  if (!game.hunt) return;
  const g = lobby.g, h = game.hunt, W = ctx.WD(lobby), T = ctx.T;
  const dtMs = Math.min(200, t - (g.botAt || t)) || 50;
  g.botAt = t;
  const all = Object.values(g.avatars);
  for (const p of lobby.players) {
    if (!p.bot) continue;
    const a = g.avatars[p.id];
    if (!a || !a.alive || !ctx.roleOf(lobby, p.id)) continue;
    const B = a.bot = a.bot || { path: null, goal: null, think: 0, mode: 'gather', blendUntil: t + rnd(15000, 30000) };
    const wolf = ctx.isWolf(lobby, p.id);
    if (t >= B.think) { B.think = t + (B.alert ? 150 : THINK_MS + rnd(0, 150)); (wolf ? thinkWolf : thinkVillager)(lobby, a, B, t, ctx, all); }
    // fegyver: a puskás bot célzás után lő
    if (B.shootAt && t >= B.shootAt) {
      const tg = g.avatars[B.shootTarget];
      B.shootAt = 0;
      if (tg && tg.alive && tg.wolfForm && h.gunOwner === a.pid && h.drawn && h.readyAt <= t && ctx.clearShot(lobby, a, tg)) {
        const ang = Math.atan2(tg.y - a.y, tg.x - a.x) + rnd(-0.1, 0.1);
        ctx.fireGun(lobby, a, ang);
      }
    }
    if (!a.hold && !a.stunUntil) walk(lobby, a, B, dtMs, ctx, W, T);
    else if (a.moving) { ctx.onMove(lobby, a, fakeWs, { x: a.x, y: a.y, d: a.dir, m: 0 }); }
  }
}

/** Egy lépés az út mentén (a szerver mozgásellenőrzésén keresztül, mint egy embernél). */
function walk(lobby, a, B, dtMs, ctx, W, T) {
  if (!B.goal) { if (a.moving) ctx.onMove(lobby, a, fakeWs, { x: a.x, y: a.y, d: a.dir, m: 0 }); return; }
  if (!B.path || !B.path.length) {
    B.path = findPath(W, T, [a.x, a.y], B.goal);
    if (!B.path) { B.goal = null; return; }
  }
  let step = ctx.speedOf(lobby, a) * dtMs / 1000 * 0.92;
  let x = a.x, y = a.y, dir = a.dir;
  while (step > 0 && B.path.length) {
    const [tx, ty] = B.path[0];
    const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
    if (d <= step) { x = tx; y = ty; step -= d; B.path.shift(); }
    else { x += dx / d * step; y += dy / d * step; step = 0; }
    if (d > 0.01) dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
  }
  const ok = ctx.onMove(lobby, a, fakeWs, { x, y, d: dir, m: B.path.length ? 1 : 0 });
  if (!ok) { B.path = null; B.stuck = (B.stuck || 0) + 1; if (B.stuck > 4) { B.goal = null; B.stuck = 0; } return; }
  B.stuck = 0;
  if (!B.path.length) B.goal = null;
}

function setGoal(B, x, y) {
  if (B.goal && Math.hypot(B.goal[0] - x, B.goal[1] - y) < 6) return;
  B.goal = [x, y]; B.path = null;
}

/** A közelben látható farkasalak (a bot szemével). */
function visibleWolf(lobby, a, ctx, all, range) {
  let best = null, bd = range;
  for (const b of all) {
    if (b === a || !b.alive || !b.wolfForm || b.area !== a.area || ctx.canSee(lobby, a, b) !== 1) continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/** Menekülés: a pályán olyan pont felé, ami a fenyegetéstől messze, tőlünk nem túl messze van. */
function flee(lobby, a, B, from, ctx) {
  const spots = ctx.coinSpots(lobby), T = ctx.T;
  let best = null, bs = -1e9;
  for (let i = 0; i < 24; i++) {
    const [tx, ty] = spots[Math.floor(Math.random() * spots.length)];
    const x = tx * T + 8, y = ty * T + 10;
    const score = Math.hypot(x - from.x, y - from.y) - 0.5 * Math.hypot(x - a.x, y - a.y);
    if (score > bs) { bs = score; best = [x, y]; }
  }
  if (best) setGoal(B, best[0], best[1]);
}

/** A legközelebbi érme, amiért még nem indult másik bot (ne csapatostul rohanjanak ugyanoda). */
function nearestCoin(a, h, all) {
  const taken = new Set(all.filter(b => b !== a && b.bot && b.bot.coin).map(b => b.bot.coin));
  let best = null, bd = 1e9;
  for (const c of h.coins) {
    const d = Math.hypot(c.x - a.x, c.y - a.y) * (taken.has(c.id) ? 3 : 1);
    if (d < bd) { bd = d; best = c; }
  }
  if (a.bot) a.bot.coin = best ? best.id : null;
  return best;
}

function wander(lobby, a, B, ctx) {
  const spots = ctx.coinSpots(lobby), T = ctx.T;
  const [tx, ty] = spots[Math.floor(Math.random() * spots.length)];
  setGoal(B, tx * T + 8, ty * T + 10);
}

function thinkVillager(lobby, a, B, t, ctx, all) {
  const h = ctx.GAME(lobby).hunt;
  const armed = h.gunOwner === a.pid;
  const threat = visibleWolf(lobby, a, ctx, all, armed ? ctx.SHOT_RANGE - 6 : 7 * ctx.T);
  B.alert = !!threat;
  if (threat) {
    if (armed) {
      // puskás: elő a puskát, megáll, céloz — kis késéssel lő
      if (!h.drawn) ctx.toggleGun(lobby, a);
      if (ctx.clearShot(lobby, a, threat) && !B.shootAt) { B.shootAt = t + rnd(300, 650); B.shootTarget = threat.pid; B.goal = null; B.path = null; return; }
      if (Math.hypot(threat.x - a.x, threat.y - a.y) < 2.5 * ctx.T) flee(lobby, a, B, threat, ctx);
      else setGoal(B, threat.x, threat.y);
      return;
    }
    flee(lobby, a, B, threat, ctx);
    B.fleeUntil = t + 2500;
    return;
  }
  if (armed && h.drawn && !B.shootAt && t > (B.stowAt || 0)) { B.stowAt = t + 6000; }
  if (B.fleeUntil > t && B.goal) return;
  // a földre esett puska
  const d = h.gunDrop;
  if (!h.gunOwner && d && d.area === a.area) {
    if (Math.hypot(a.x - d.x, a.y - d.y) <= 14) { ctx.onAct(lobby, a, fakeWs, { k: 'E', on: true }); return; }
    setGoal(B, d.x, d.y);
    return;
  }
  const c = nearestCoin(a, h, all);
  if (c) setGoal(B, c.x, c.y);
  else if (!B.goal) wander(lobby, a, B, ctx);
}

function thinkWolf(lobby, a, B, t, ctx, all) {
  if (a.hold) return;   // épp átváltozik
  const game = ctx.GAME(lobby), h = game.hunt, T = ctx.T;
  B.alert = a.wolfForm;
  const prey = all.filter(b => b !== a && b.alive && !b.dyingUntil && b.area === a.area && ctx.roleOf(lobby, b.pid) && !ctx.isWolf(lobby, b.pid));
  const gunner = prey.find(b => h.gunOwner === b.pid);
  const lonely = b => !(b.pid === h.gunOwner && h.drawn) && !prey.some(o => o !== b && Math.hypot(o.x - b.x, o.y - b.y) < 5 * T) &&
    !(gunner && gunner !== b && h.drawn && Math.hypot(gunner.x - b.x, gunner.y - b.y) < 7 * T);
  if (a.wolfForm) {
    const tg = B.target && lobby.g.avatars[B.target];
    if (tg && tg.alive && !tg.dyingUntil) {
      const d = Math.hypot(tg.x - a.x, tg.y - a.y);
      if (d <= ctx.KILL_REACH && (h.cd[a.pid] || 0) <= t) {
        ctx.perform(lobby, a, { id: 'hkill', target: tg.pid });
        B.target = null; B.revertAt = t + rnd(900, 1800);
        return;
      }
      if (ctx.canSee(lobby, a, tg) === 1) B.lostAt = 0; else B.lostAt = B.lostAt || t;
      if (B.lostAt && t - B.lostAt > 5000) { B.target = null; B.revertAt = t; return; }
      setGoal(B, tg.x, tg.y);
      B.path = null;   // a préda mozog: mindig frissen
      return;
    }
    // nincs préda: vissza emberré, elvegyülni
    if (!B.revertAt) B.revertAt = t + 800;
    if (t >= B.revertAt) { ctx.onAct(lobby, a, fakeWs, { k: 'R', on: true }); B.revertAt = 0; B.blendUntil = t + rnd(8000, 16000); wander(lobby, a, B, ctx); }
    return;
  }
  // emberként: gyűjtöget, amíg nem jön alkalom
  if (t > B.blendUntil) {
    let best = null, bd = 6 * T;
    for (const b of prey) { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d < bd && lonely(b) && ctx.canSee(lobby, a, b) === 1) { bd = d; best = b; } }
    if (best) {
      if (bd < 4.5 * T) {
        // megáll és átváltozik (2 mp, ezalatt nem mozdulhat)
        B.goal = null; B.path = null;
        if (a.moving) ctx.onMove(lobby, a, fakeWs, { x: a.x, y: a.y, d: a.dir, m: 0 });
        ctx.onAct(lobby, a, fakeWs, { k: 'R', on: true });
        B.target = best.pid; B.lostAt = 0;
        return;
      }
      setGoal(B, best.x, best.y);
      return;
    }
    // senki egyedül: követi a legközelebbit, hátha elszakad a többiektől
    const near = prey.sort((x, y) => Math.hypot(x.x - a.x, x.y - a.y) - Math.hypot(y.x - a.x, y.y - a.y))[0];
    if (near && Math.random() < 0.5) { setGoal(B, near.x + rnd(-30, 30), near.y + rnd(-30, 30)); return; }
  }
  const c = nearestCoin(a, h, all);
  if (c && Math.random() < 0.8) setGoal(B, c.x, c.y);
  else if (!B.goal) wander(lobby, a, B, ctx);
}

/* ------------------------------------------------------------------ bújócska */

function tickHide(lobby, t, ctx, game) {
  const g = lobby.g, W = ctx.WD(lobby), T = ctx.T;
  const dtMs = Math.min(200, t - (g.botAt || t)) || 50;
  g.botAt = t;
  const all = Object.values(g.avatars);
  for (const p of lobby.players) {
    if (!p.bot) continue;
    const a = g.avatars[p.id];
    if (!a || !a.alive || !ctx.roleOf(lobby, p.id)) continue;
    const B = a.bot = a.bot || { path: null, goal: null, think: 0 };
    if (t >= B.think) {
      B.think = t + THINK_MS + rnd(0, 200);
      (ctx.roleOf(lobby, p.id) === 'seeker' ? thinkSeeker : thinkHider)(lobby, a, B, t, ctx, all, game);
    }
    if (!a.hold && !(a.stunUntil > t)) walk(lobby, a, B, dtMs, ctx, W, T);
    else if (a.moving) ctx.onMove(lobby, a, fakeWs, { x: a.x, y: a.y, d: a.dir, m: 0 });
  }
}

/** A közelben látható kereső (a bot szemével). */
function visibleSeeker(lobby, a, ctx, all, range) {
  let best = null, bd = range;
  for (const b of all) {
    if (b === a || !b.alive || ctx.roleOf(lobby, b.pid) !== 'seeker' || b.area !== a.area || ctx.canSee(lobby, a, b) !== 1) continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function thinkHider(lobby, a, B, t, ctx, all, game) {
  const T = ctx.T, h = game.hide, phase = ctx.phaseOf(lobby);
  const seeker = phase === 'seek' ? visibleSeeker(lobby, a, ctx, all, 6 * T) : null;
  if (a.disguise) {
    // Álcában: nem mozdul. Ha a kereső szinte ráhajol, néha pánikba esik.
    if (seeker && Math.hypot(seeker.x - a.x, seeker.y - a.y) < 1.6 * T && Math.random() < 0.08) {
      ctx.onAct(lobby, a, fakeWs, { k: 'R', on: true });   // álca le
      flee(lobby, a, B, seeker, ctx);
      B.spot = null; B.rehideAt = t + rnd(2500, 4500);
    }
    return;
  }
  if (seeker && phase === 'seek') { flee(lobby, a, B, seeker, ctx); B.spot = null; B.rehideAt = t + rnd(1500, 3000); return; }
  if (B.rehideAt && t < B.rehideAt && B.goal) return;
  // Hely: egy csalitárgy mellé, lehetőleg messze a keresőktől.
  if (!B.spot) {
    const seekers = all.filter(b => b.alive && ctx.roleOf(lobby, b.pid) === 'seeker');
    const taken = new Set(all.filter(b => b !== a && b.bot && b.bot.spot).map(b => b.bot.spot.id));
    let best = null, bs = -1e9;
    for (let i = 0; i < 16 && h.decoys.length; i++) {
      const d = h.decoys[Math.floor(Math.random() * h.decoys.length)];
      if (taken.has(d.id)) continue;
      const far = seekers.length ? Math.min(...seekers.map(s => Math.hypot(s.x - d.x, s.y - d.y))) : 999;
      const score = Math.min(far, 14 * T) - 0.3 * Math.hypot(d.x - a.x, d.y - a.y) + rnd(0, 3 * T);
      if (score > bs) { bs = score; best = d; }
    }
    if (!best) return;
    const side = Math.random() < 0.5 ? -1 : 1;
    B.spot = { id: best.id, kind: best.kind, x: best.x + side * rnd(13, 18), y: best.y + rnd(-3, 3) };
    setGoal(B, B.spot.x, B.spot.y);
  }
  const there = Math.hypot(a.x - B.spot.x, a.y - B.spot.y) < 6;
  const late = phase === 'hide' && ctx.timeLeft(lobby) < 3000;
  if (there || late || (!B.goal && Math.hypot(a.x - B.spot.x, a.y - B.spot.y) < 24)) {
    B.goal = null; B.path = null;
    ctx.onAct(lobby, a, fakeWs, { k: 'R', on: true });   // lemásolja a mellette álló tárgyat
  } else if (!B.goal) setGoal(B, B.spot.x, B.spot.y);
}

function thinkSeeker(lobby, a, B, t, ctx, all, game) {
  const T = ctx.T;
  if (ctx.phaseOf(lobby) !== 'seek') return;
  // Akit álca nélkül lát: üldözi és elkapja.
  let open = null, od = 8 * T;
  for (const b of all) {
    if (b === a || !b.alive || b.disguise || ctx.roleOf(lobby, b.pid) !== 'hider' || b.area !== a.area || ctx.canSee(lobby, a, b) !== 1) continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < od) { od = d; open = b; }
  }
  if (open) {
    if (od < 18) { ctx.onAct(lobby, a, fakeWs, { k: 'E', on: true }); return; }
    setGoal(B, open.x, open.y); B.path = null; B.prop = null;
    return;
  }
  // Tárgyról tárgyra: amit lát (csalitárgy vagy álcázott bújó — nem tudja, melyik), és amit nemrég nem bökött meg.
  B.poked = B.poked || new Map();
  for (const [k, until] of B.poked) if (until < t) B.poked.delete(k);
  if (B.prop) {
    const d = Math.hypot(B.prop.x - a.x, B.prop.y - a.y);
    if (d < 16) {
      ctx.onAct(lobby, a, fakeWs, { k: 'E', on: true });
      B.poked.set(B.prop.key, t + 40000);
      B.prop = null; B.goal = null; B.path = null;
      return;
    }
    if (B.goal) return;
  }
  const props = ctx.propsSeen(lobby, a).filter(q => !B.poked.has(q.key));
  if (!props.length) { if (!B.goal) wander(lobby, a, B, ctx); return; }
  // a közelebbieket előnyben, de nem mindig a legközelebbit (ne legyen kiszámítható)
  props.sort((x, y) => Math.hypot(x.x - a.x, x.y - a.y) - Math.hypot(y.x - a.x, y.y - a.y));
  const q = props[Math.floor(Math.random() * Math.min(4, props.length))];
  B.prop = q;
  setGoal(B, q.x + (q.x > a.x ? -10 : 10), q.y);
}

/* ------------------------------------------------------------- bombás fogócska */

// A bombás bot a legközelebbi játékost üldözi, vagy eldobja a bombát (a végén már nem);
// a többi menekül, ha a bomba (kézben vagy gurulva) a közelben van, különben kószál.
function tickBomb(lobby, t, ctx, game) {
  const g = lobby.g, W = ctx.WD(lobby), T = ctx.T, b = game.bomb;
  const dtMs = Math.min(200, t - (g.botAt || t)) || 50;
  g.botAt = t;
  const alive = Object.values(g.avatars).filter(a => a.alive && ctx.roleOf(lobby, a.pid) === 'runner');
  const holder = b.holder && g.avatars[b.holder];
  for (const p of lobby.players) {
    if (!p.bot) continue;
    const a = g.avatars[p.id];
    if (!a || !a.alive) continue;
    const B = a.bot = a.bot || { path: null, goal: null, think: 0 };
    if (t >= B.think) {
      B.think = t + 250 + rnd(0, 150);
      const threat = holder || (b.roll ? { x: b.roll.x, y: b.roll.y, area: b.roll.area } : null);
      if (holder === a && !b.urgent && t - b.givenAt > 900 && Math.random() < 0.3) {
        ctx.onAct(lobby, a, fakeWs, { k: 'E', on: true });   // eldobja: gurul a legközelebbi felé
      } else if (holder === a) {
        // üldözés: a legközelebbi (de nem az, akitől épp kapta — azt úgysem kaphatja meg)
        let best = null, bd = 1e9;
        for (const o of alive) { if (o === a || o.area !== a.area || (o.pid === b.giver && t - b.givenAt < 1500)) continue; const d = Math.hypot(o.x - a.x, o.y - a.y); if (d < bd) { bd = d; best = o; } }
        if (best) { setGoal(B, best.x, best.y); B.path = null; }
      } else if (threat && threat.area === a.area && Math.hypot(threat.x - a.x, threat.y - a.y) < 9 * T) {
        flee(lobby, a, B, threat, ctx);   // menekül a bombás (vagy a guruló bomba) elől
      } else if (!B.goal) wander(lobby, a, B, ctx);
    }
    if (!a.hold && !(a.stunUntil > t)) walk(lobby, a, B, dtMs, ctx, W, T);
  }
}

module.exports = { tick, botName, findPath };
