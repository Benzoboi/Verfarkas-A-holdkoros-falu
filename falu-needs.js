'use strict';
/**
 * Szükségletek a 2D faluban: éhség, víz, meleg (tűzifa) és lámpásolaj.
 *
 * Ezek adnak okot arra, hogy éjjel is kimenj: aki éhesen, szomjasan vagy hideg
 * házban fekszik le, annak mennie kell kajáért, vízért, fáért. A farkas nem éhezik
 * (éjjel „jóllakik”), így akinek sosem korog a gyomra, az gyanús.
 *
 * A game-falu.js hívja: init() a játék indulásakor, tick() másodpercenként,
 * actionsE() a lehetséges [E]-műveletekhez, perform() a végrehajtáshoz,
 * key() a Q/T/F/G gombokhoz, dawn() hajnalban.
 */
const FALU = require('./public/falu/world.js');
const T = FALU.TILE;

const FOOD = {
  berries: { name: 'bogyó', emoji: '🫐', value: 12 },
  fish: { name: 'nyers hal', emoji: '🐟', value: 14 },
  cooked: { name: 'sült hal', emoji: '🍖', value: 40 },
  bread: { name: 'kenyér', emoji: '🍞', value: 30 }
};
const EAT_ORDER = ['cooked', 'bread', 'fish', 'berries'];

const BASKET = 3;
const PANTRY = 6;
const FLASK = 3;
const LOGS = 3;
const SIP = 35;
const LOG_FUEL = 35;
const DARK_SEE = 2.5 * T;
// ki / laza / normál / kemény
const RATES = [0, 0.6, 1, 1.5];

const CHOP_MS = 4000, BERRY_MS = 2000, WATER_MS = 2500, COOK_MS = 3000, OIL_MS = 2500;
const BITE_MIN = 1500, BITE_MAX = 4500, BITE_WINDOW = 900;

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function enabled(lobby) { return !!(lobby.g.game && (lobby.settings.needs | 0) > 0); }
function rateOf(lobby) { return RATES[lobby.settings.needs | 0] || 0; }
/** Alvás és kialvatlanság (külön kapcsolható; ha az éhség ki van kapcsolva, normál tempóval fogy). */
function sleepOn(lobby) { return !!(lobby.g.game && lobby.settings.sleep); }
function sleepRate(lobby) { return enabled(lobby) ? rateOf(lobby) : 1; }

/** A játék indulásakor mindenki tele hassal, teli lámpással kezd. */
function init(lobby, world) {
  const game = lobby.g.game;
  const n = lobby.players.length;
  game.fuel = {};
  game.pantry = {};
  for (const h of world.HOMES) if (h.kind !== 'church') { game.fuel[h.id] = 40; game.pantry[h.id] = []; }
  game.picked = new Set();
  game.breadLeft = Math.ceil(n * 0.6);
  game.breadTaken = {};
  game.breadPer = 1;
  game.oilTaken = new Set();
  for (const a of Object.values(lobby.g.avatars)) {
    a.need = { hunger: 85, thirst: 85, warm: 100, oil: 100, rest: 90, basket: [], flask: 1, logs: 0, lantern: true, bad: 0, growlAt: 0, eatAt: 0, dozeAt: 0 };
    a.fishing = null;
    a.sleeping = false;
    a.sleepUntil = 0;
  }
}

/** A farkas nem éhezik: éjszakánként „jóllakik”. */
const immuneToHunger = (ctx, a) => ctx.isWolf(a.pid);

/* ------------------------------------------------------------- hatások */

/** Részletes szükségletek (víz, meleg, olaj is) — vagy csak az erő (éhség). */
const fullNeeds = lobby => lobby.settings.needsAll !== false;

function weak(a) { return !!a.need && (a.need.hunger <= 0 || a.need.thirst <= 0); }
function cold(ctx, a) { return !!a.need && a.need.warm < 20 && !a.wolfForm; }

function speedMul(lobby, ctx, a) {
  if (!a.need || !a.alive) return 1;
  let k = 1;
  if (enabled(lobby)) k *= (weak(a) ? 0.8 : 1) * (cold(ctx, a) ? 0.9 : 1);
  if (sleepOn(lobby) && a.need.rest <= 0) k *= 0.85;
  return k;
}

/* --------------------------------------------------------------- alvás */

function sleep(lobby, ctx, a, until) {
  a.sleeping = true;
  a.sleepUntil = until || 0;
  a.peek = false;
  a.fishing = null;
  ctx.send(a.pid, { t: 'peek', on: false });
}

/** Felébreszti a játékost; a reason a felugró üzenet (ha van). */
function wake(lobby, ctx, a, reason) {
  if (!a.sleeping) return;
  a.sleeping = false;
  a.sleepUntil = 0;
  if (reason) ctx.toast(a.pid, reason);
}

function lanternOn(lobby, ctx, a) {
  return enabled(lobby) && ctx.isNight() && !!a.need && a.need.lantern && a.need.oil > 0 &&
         !a.wolfForm && a.alive && a.area === 0;
}

/** Éjszakai saját látótáv kint (emberként). Lámpás nélkül sokkal kisebb. */
function nightSee(lobby, ctx, a, base) {
  if (!enabled(lobby) || !a.need) return base;
  return (lanternOn(lobby, ctx, a) ? base : DARK_SEE) * (weak(a) ? 0.8 : 1);
}

/* -------------------------------------------------------------- idő */

/** Másodpercenként: fogy az étel, a víz, a meleg, a tűzifa és a lámpásolaj. */
function tick(lobby, ctx, dt) {
  const needsOn = enabled(lobby), restOn = sleepOn(lobby);
  if (!needsOn && !restOn) return;
  const game = lobby.g.game;
  const s = lobby.settings;
  const r = rateOf(lobby);
  const cycle = s.daySec + s.voteSec + s.nightSec;
  const night = ctx.isNight();
  const t = Date.now();
  // Télen és a hegyekben gyorsabban fázol, a strandon egyáltalán nem.
  const coldMul = ctx.world.MAP.coldMul;

  // A kandallók csak éjjel égnek.
  if (needsOn && night) {
    for (const id of Object.keys(game.fuel)) game.fuel[id] = Math.max(0, game.fuel[id] - 100 / s.nightSec * r * dt);
  }

  for (const a of Object.values(lobby.g.avatars)) {
    const n = a.need;
    if (!n || !a.alive) continue;

    if (restOn) {
      if (a.sleeping) {
        n.rest = Math.min(100, n.rest + 200 / s.nightSec * dt);
        if (a.sleepUntil && t >= a.sleepUntil) wake(lobby, ctx, a, '😳 Felriadtál a bóbiskolásból!');
        else if (!a.sleepUntil && n.rest >= 100 && !night) wake(lobby, ctx, a, '☀️ Kipihented magad.');
      } else {
        n.rest = Math.max(0, n.rest - 60 / cycle * sleepRate(lobby) * dt);
        // Teljesen kimerülve bárhol elbóbiskolhatsz pár másodpercre — akár kint az utcán.
        if (n.rest <= 0 && !a.dyingUntil && t >= n.dozeAt) {
          if (n.dozeAt) {
            sleep(lobby, ctx, a, t + 5000);
            ctx.toast(a.pid, '😴 Leragadt a szemed… elbóbiskoltál!');
          }
          n.dozeAt = t + rnd(30000, 50000);
        }
      }
    }
    if (!needsOn) continue;

    // Alvás közben lassabban éhezel és szomjazol.
    const slow = a.sleeping ? 0.5 : 1;
    if (!immuneToHunger(ctx, a)) n.hunger = clamp(n.hunger - 55 / cycle * r * dt * slow, 0, 100);
    else n.hunger = 100;
    if (!fullNeeds(lobby)) { n.thirst = 100; n.warm = 100; n.oil = 100; }
    else {
    n.thirst = clamp(n.thirst - 70 / cycle * r * dt * slow, 0, 100);

    const home = a.area > 0 ? ctx.world.HOMES[a.area - 1] : null;
    const fire = home && game.fuel[home.id] > 0;
    let dw;
    if (a.wolfForm) dw = 1;
    else if (night) dw = home ? (fire ? 3 : -45 / s.nightSec * r * coldMul) : -90 / s.nightSec * r * coldMul;
    else dw = home ? (fire ? 3 : 1) : 1.5;
    n.warm = clamp(n.warm + dw * dt, 0, 100);

    if (lanternOn(lobby, ctx, a)) n.oil = Math.max(0, n.oil - 100 / (s.nightSec * 0.7) * r * dt);
    }

    // Korgó gyomor: a közelben állók hallják.
    if (n.hunger < 15 && !immuneToHunger(ctx, a) && t >= n.growlAt) {
      n.growlAt = t + rnd(6000, 10000);
      ctx.fx('stomach', a.x, a.y, a.area, { range: 6 * T });
    }
  }
}

/** Hajnal: aki éhen/szomjan vagy fagyoskodva töltötte az éjt, gyengül; második ilyen éjjel belehal. */
function dawn(lobby, ctx) {
  for (const a of Object.values(lobby.g.avatars)) if (a.sleeping && a.alive) wake(lobby, ctx, a, '☀️ Reggel van — felébredtél.');
  if (!enabled(lobby)) return;
  const game = lobby.g.game;
  game.picked.clear();
  game.breadLeft = Math.ceil(lobby.players.filter(p => lobby.g.avatars[p.id].alive).length * 0.6);
  game.breadTaken = {};
  game.oilTaken.clear();
  for (const a of Object.values(lobby.g.avatars)) {
    const n = a.need;
    if (!n || !a.alive) continue;
    const starving = weak(a), freezing = n.warm <= 0;
    if (starving || freezing) {
      n.bad++;
      if (n.bad >= 2) { ctx.die(a.pid, starving ? 'starve' : 'cold'); continue; }
      ctx.toast(a.pid, starving ? '😵 Éhesen-szomjasan virradt rád. Még egy ilyen éjszaka, és nem éled túl!'
                                : '🥶 Átfagytál az éjjel. Még egy ilyen éjszaka, és nem éled túl!');
    } else n.bad = 0;
  }
}

/* ------------------------------------------------------------ műveletek */

const space = a => a.need.basket.length < BASKET;
const foodLabel = k => FOOD[k].emoji + ' ' + FOOD[k].name;

/** A lehetséges [E]-művelet a szükségletekhez (vagy null). */
function actionE(lobby, ctx, a) {
  if (!a.need) return null;
  // A favágás mindig elérhető: a barikádhoz akkor is fa kell, ha az éhség ki van kapcsolva.
  if (!enabled(lobby)) {
    const tree = a.area === 0 && ctx.world.nearTile(a.x, a.y, ['T'], 20);
    if (tree && a.need.logs < LOGS) return { id: 'n:chop', label: 'Fát vágni (' + a.need.logs + '/' + LOGS + ')', ms: CHOP_MS, spot: tree.x + ',' + tree.y };
    if (sleepOn(lobby) && a.area > 0 && a.area - 1 === a.home && ctx.world.nearTile(a.x, a.y, ['b', 'v'], 16) && a.need.rest < 95) {
      return { id: 'n:sleep', label: 'Lefeküdni aludni' };
    }
    return null;
  }
  const game = lobby.g.game;
  const n = a.need;
  const out = a.area === 0;
  const day = !ctx.isNight();

  if (out) {
    if (ctx.world.FISH_SPOTS.some(([x, y]) => Math.hypot(a.x - x, a.y - y) <= 14)) {
      return space(a) ? { id: 'n:fish', label: 'Horgászni' } : { label: 'Tele a kosarad' };
    }
    if (Math.hypot(a.x - ctx.world.BAKERY.x, a.y - ctx.world.BAKERY.y) <= 18) {
      if ((game.breadTaken[a.pid] || 0) >= (game.breadPer || 1)) return { label: 'Ma már kaptál kenyeret' };
      if (game.breadLeft <= 0) return { label: 'Elfogyott a mai kenyér' };
      if (!space(a)) return { label: 'Tele a kosarad' };
      return { id: 'n:bread', label: 'Kenyeret kérni (' + game.breadLeft + ' maradt)' };
    }
    const well = ctx.world.nearTile(a.x, a.y, ['W'], 22);
    if (well && n.flask < FLASK && fullNeeds(lobby)) return { id: 'n:water', label: 'Kulacsot megtölteni', ms: WATER_MS };
    const bush = ctx.world.nearTile(a.x, a.y, ['B'], 20);
    if (bush) {
      const key = bush.x + ',' + bush.y;
      if (game.picked.has(key)) return { label: 'Ma már leszedték ezt a bokrot' };
      if (space(a)) return { id: 'n:berry', label: 'Bogyót szedni', ms: BERRY_MS, spot: key };
    }
    const tree = ctx.world.nearTile(a.x, a.y, ['T'], 20);
    if (tree && n.logs < LOGS) return { id: 'n:chop', label: 'Fát vágni (' + n.logs + '/' + LOGS + ')', ms: CHOP_MS, spot: tree.x + ',' + tree.y };
    return null;
  }

  const h = ctx.world.HOMES[a.area - 1];
  if (sleepOn(lobby) && h.id === a.home && ctx.world.nearTile(a.x, a.y, ['b', 'v'], 16)) {
    if (n.rest < 95) return { id: 'n:sleep', label: 'Lefeküdni aludni' };
  }
  if (h.kind === 'church') {
    if (ctx.world.nearTile(a.x, a.y, ['a'], 24)) {
      if (!day || !fullNeeds(lobby)) return null;
      if (game.oilTaken.has(a.pid)) return { label: 'Ma már kaptál olajat' };
      return { id: 'n:oil', label: 'Olajat kérni a lámpásodba', ms: OIL_MS };
    }
    return null;
  }
  const hearth = ctx.world.nearTile(a.x, a.y, ['f', 'u'], 24);
  if (hearth) {
    if (n.logs > 0 && fullNeeds(lobby)) return { id: 'n:wood', label: 'Fát rakni a tűzre (+' + n.logs + ')' };
    if (n.basket.includes('fish')) {
      if (game.fuel[h.id] > 0 || !fullNeeds(lobby)) return { id: 'n:cook', label: 'Halat sütni', ms: COOK_MS };
      return { label: 'Nem ég a tűz — előbb fát kell rakni rá' };
    }
  }
  if (h.id === a.home && ctx.world.nearTile(a.x, a.y, ['c'], 24)) {
    const pantry = game.pantry[h.id];
    if (n.basket.length && pantry.length < PANTRY) return { id: 'n:store', label: 'Elpakolni a kamrába' };
    if (!n.basket.length && pantry.length) return { id: 'n:take', label: 'Ételt kivenni a kamrából (' + pantry.length + ')' };
  }
  return null;
}

function perform(lobby, ctx, a, act) {
  const game = lobby.g.game;
  const n = a.need;
  const t = Date.now();
  switch (act.id) {
    case 'n:sleep':
      sleep(lobby, ctx, a, 0);
      ctx.toast(a.pid, '😴 Alszol… [E]: felébredni');
      return true;
    case 'n:fish': {
      a.fishing = { biteAt: t + rnd(BITE_MIN, BITE_MAX), bit: false, x: a.x, y: a.y };
      // a víz felé fordul
      const w = ctx.world.nearTile(a.x, a.y, ['~'], 28);
      if (w) { const dx = w.cx - a.x, dy = w.cy - a.y; a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); }
      ctx.send(a.pid, { t: 'fish', s: 'cast', dir: a.dir });
      return true;
    }
    case 'n:bread':
      game.breadLeft--;
      game.breadTaken[a.pid] = (game.breadTaken[a.pid] || 0) + 1;
      n.basket.push('bread');
      ctx.toast(a.pid, '🍞 Kaptál egy kenyeret.');
      return true;
    case 'n:water':
      n.flask = FLASK;
      ctx.fx('water', a.x, a.y, a.area, { range: 5 * T });
      ctx.toast(a.pid, '💧 Tele a kulacsod (' + FLASK + ' korty). [T]: inni');
      return true;
    case 'n:berry':
      game.picked.add(act.spot);
      n.basket.push('berries');
      ctx.fx('rustle', a.x, a.y, a.area, { range: 5 * T });
      return true;
    case 'n:chop':
      n.logs = Math.min(LOGS, n.logs + 1);
      ctx.fx('chop', a.x, a.y, a.area, { range: 12 * T });
      return true;
    case 'n:oil':
      game.oilTaken.add(a.pid);
      n.oil = 100;
      n.lantern = true;
      ctx.toast(a.pid, '🏮 Tele a lámpásod. [F]: lámpás be/ki');
      return true;
    case 'n:wood': {
      const h = ctx.world.HOMES[a.area - 1];
      game.fuel[h.id] = Math.min(100, game.fuel[h.id] + n.logs * LOG_FUEL);
      n.logs = 0;
      ctx.fx('fire', a.x, a.y, a.area, { range: 5 * T });
      ctx.toast(a.pid, '🔥 Lobog a tűz (' + Math.round(game.fuel[h.id]) + '%).');
      return true;
    }
    case 'n:cook':
      n.basket = n.basket.map(k => (k === 'fish' ? 'cooked' : k));
      ctx.fx('fire', a.x, a.y, a.area, { range: 5 * T });
      ctx.toast(a.pid, '🍖 Megsütötted a halat.');
      return true;
    case 'n:store': {
      const pantry = game.pantry[a.area - 1];
      while (n.basket.length && pantry.length < PANTRY) pantry.push(n.basket.shift());
      ctx.toast(a.pid, '🧺 Elpakoltad a kamrába (' + pantry.length + '/' + PANTRY + ').');
      return true;
    }
    case 'n:take': {
      const pantry = game.pantry[a.area - 1];
      while (pantry.length && n.basket.length < BASKET) n.basket.push(pantry.shift());
      return true;
    }
  }
  return false;
}

/** Horgászat: kapáskor [E]. Visszaadja, hogy a gombnyomást a horgászat „elfogyasztotta”-e. */
function fishPress(lobby, ctx, a) {
  const f = a.fishing;
  if (!f) return false;
  const t = Date.now();
  a.fishing = null;
  if (t >= f.biteAt && t <= f.biteAt + BITE_WINDOW) {
    if (space(a)) a.need.basket.push('fish');
    ctx.send(a.pid, { t: 'fish', s: 'caught' });
    ctx.fx('splash', a.x, a.y, a.area, { range: 6 * T });
  } else {
    ctx.send(a.pid, { t: 'fish', s: t < f.biteAt ? 'early' : 'late' });
  }
  return true;
}

function fishTick(lobby, ctx, a, t) {
  const f = a.fishing;
  if (!f) return;
  if (Math.hypot(a.x - f.x, a.y - f.y) > 3 || !a.alive || a.dyingUntil) {
    a.fishing = null;
    ctx.send(a.pid, { t: 'fish', s: 'stop' });
    return;
  }
  if (!f.bit && t >= f.biteAt) { f.bit = true; ctx.send(a.pid, { t: 'fish', s: 'bite' }); }
  if (t > f.biteAt + BITE_WINDOW) { a.fishing = null; ctx.send(a.pid, { t: 'fish', s: 'late' }); }
}

/** Q: enni, T: inni, F: lámpás, G: ételt adni. */
/** Billentyű / eszköztár: Q enni, T inni, F lámpás, G odaadni. i: a kosár hányadik eleme (ha a sávban kattintott rá). */
function key(lobby, ctx, a, k, i) {
  if (!enabled(lobby) || !a.need || !a.alive || a.dyingUntil) return;
  const n = a.need;
  const t = Date.now();
  const picked = Number.isInteger(i) && i >= 0 && i < n.basket.length ? n.basket[i] : null;
  if (k === 'Q') {
    if (t - n.eatAt < 800) return;
    const food = picked || EAT_ORDER.find(f => n.basket.includes(f));
    if (!food) { ctx.toast(a.pid, 'Nincs nálad ennivaló. Horgássz, szedj bogyót, vagy kérj kenyeret a péktől!'); return; }
    n.basket.splice(n.basket.indexOf(food), 1);
    n.hunger = Math.min(100, n.hunger + FOOD[food].value);
    n.eatAt = t;
    ctx.fx('eat', a.x, a.y, a.area, { range: 6 * T, id: a.pid, emoji: FOOD[food].emoji });
  } else if (k === 'T') {
    if (n.flask <= 0) { ctx.toast(a.pid, 'Üres a kulacsod — töltsd meg a kútnál!'); return; }
    n.flask--;
    n.thirst = Math.min(100, n.thirst + SIP);
    ctx.fx('drink', a.x, a.y, a.area, { range: 6 * T, id: a.pid, emoji: '💧' });
  } else if (k === 'F') {
    if (n.oil <= 0) { ctx.toast(a.pid, '🏮 Kifogyott az olaj. Nappal a templomban kaphatsz.'); return; }
    n.lantern = !n.lantern;
    ctx.fx('click', a.x, a.y, a.area, { range: 3 * T });
  } else if (k === 'G') {
    if (!n.basket.length) { ctx.toast(a.pid, 'Nincs nálad semmi, amit odaadhatnál.'); return; }
    const b = ctx.livingNear(a, 22, b => b.need && b.need.basket.length < BASKET);
    if (!b) { ctx.toast(a.pid, 'Állj valaki mellé, akinek van helye a kosarában.'); return; }
    const food = picked ? n.basket.splice(i, 1)[0] : n.basket.shift();
    b.need.basket.push(food);
    ctx.toast(a.pid, 'Odaadtad: ' + foodLabel(food) + ' → ' + ctx.nameOf(b.pid));
    ctx.toast(b.pid, ctx.nameOf(a.pid) + ' adott neked: ' + foodLabel(food));
  }
}

/** A HUD-nak: a saját szükségleteid. */
function stateFor(lobby, ctx, a) {
  if (!a.need) return { t: 'needs', on: false };
  const rest = sleepOn(lobby) ? { sleepOn: true, r: Math.round(a.need.rest), sleeping: !!a.sleeping, dozing: !!a.sleepUntil } : { sleepOn: false };
  if (!enabled(lobby)) return Object.assign({ t: 'needs', on: false, logs: a.need.logs }, rest);
  const game = lobby.g.game;
  const n = a.need;
  const inside = a.area > 0 ? a.area - 1 : -1;
  return {
    t: 'needs', on: true, all: fullNeeds(lobby),
    h: Math.round(n.hunger), w: Math.round(n.thirst), c: Math.round(n.warm), o: Math.round(n.oil),
    basket: n.basket, flask: n.flask, logs: n.logs, lantern: n.lantern,
    fuel: inside >= 0 && game.fuel[inside] != null ? Math.round(game.fuel[inside]) : null,
    pantry: inside >= 0 && inside === a.home && game.pantry[inside] ? game.pantry[inside].length : null,
    weak: weak(a), cold: cold(ctx, a), wolf: immuneToHunger(ctx, a), bad: n.bad,
    spd: speedMul(lobby, ctx, a),
    ...rest
  };
}

/** Az égő kandallójú házak (kéményfüsthöz). */
function fires(lobby) {
  const game = lobby.g.game;
  if (!enabled(lobby) || !fullNeeds(lobby) || !game || !game.fuel) return [];   // a Vadászat módban nincs kandalló
  return Object.keys(game.fuel).filter(id => game.fuel[id] > 0).map(Number);
}

module.exports = {
  FOOD, enabled, init, tick, dawn, actionE, perform, fishPress, fishTick, key, stateFor, fires,
  speedMul, lanternOn, nightSee, sleepOn, wake
};
