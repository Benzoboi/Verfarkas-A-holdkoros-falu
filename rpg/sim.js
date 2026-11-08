'use strict';
/**
 * Holdkóros Vidék – szerveroldali szimuláció (docs/rpg/06 4. fejezet, 09).
 * Egy Instance egy zóna vagy egy kazamata-futás. 20 Hz-es tick; minden találatot a szerver számol.
 * Egységek: mező (tile) és ezredmásodperc.
 */
const F = require('../public/rpg/formulas.js');
const MAPS = require('./maps.js');
const MOBS = require('./content/mobs.json');
const CH = require('./character.js');
const ITEMS = require('./items.js');

const TICK_MS = 50;
const VIEW = 26;                 // ennyi mezőn belül látszanak az entitások
const PLAYER_R = 0.4;
const LEASH = 30;                // 06 4.8
const DOWN_MS = 20000;           // ájulás (06 4.10)
const FATIGUE_MS = 180000;       // Holdfáradtság halmonként
const LOOT_MS = 120000;
const MOB_RESPAWN = 90000;       // 09 10.
const ELITE_RESPAWN = 300000;

const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };
const rand = (a, b) => a + Math.random() * (b - a);

/* ------------------------------------------------------------------ pálya */

class Field {
  constructor(map) {
    this.map = map;
    this.w = map.w; this.h = map.h;
    this.rows = map.rows;
  }
  tile(x, y) { const tx = Math.floor(x), ty = Math.floor(y); return ty < 0 || tx < 0 || ty >= this.h || tx >= this.w ? 'x' : this.rows[ty][tx]; }
  solid(x, y) { return MAPS.BLOCK.has(this.tile(x, y)); }
  /** Egy r sugarú kör elfér-e (x, y)-on. */
  free(x, y, r) {
    for (const [dx, dy] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) if (this.solid(x + dx, y + dy)) return false;
    return true;
  }
  /** Mozgás tengelyenként (a fal mentén csúszik). */
  move(e, dx, dy, r) {
    if (dx && this.free(e.x + dx, e.y, r)) e.x += dx;
    if (dy && this.free(e.x, e.y + dy, r)) e.y += dy;
  }
  slow(x, y) { return MAPS.SLOW[this.tile(x, y)] || 1; }
  /** Látóvonal (lövedékekhez, láncokhoz): durva lépésekkel. */
  los(ax, ay, bx, by) {
    const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d * 3);
    for (let i = 1; i < n; i++) { const t = i / n; if (this.solid(ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
    return true;
  }
}

/* --------------------------------------------------------------- példány */

let nextEnt = 1;

class Instance {
  /**
   * opts: { world, map, key, kind: 'zone' | 'dungeon', level? }
   */
  constructor(opts) {
    this.world = opts.world;
    this.map = opts.map;
    this.key = opts.key;
    this.kind = opts.map.kind;
    this.field = new Field(opts.map);
    this.players = new Map();     // charId → P
    this.mobs = new Map();
    this.loot = new Map();
    this.projs = [];
    this.events = [];             // ebben a tickben mindenkinek
    this.t = 0;
    this.created = Date.now();
    this.spawns = opts.map.spawns.map((s, i) => Object.assign({ i, alive: [], respawnAt: 0 }, s));
    this.fogCircle = null;        // Ködanya 3. fázis
    this.dark = false;            // Ködanya 2. fázis
    this.done = false;
    for (const s of this.spawns) this.spawnGroup(s);
  }

  /* ---------------------------------------------------------- szörnyek */

  spawnGroup(s) {
    s.alive = [];
    const def = MOBS[s.mob];
    for (let k = 0; k < s.n; k++) {
      // Elit csoportonként legfeljebb egy, 12% eséllyel (09 10.); a tanulósávban (2. szint alatt) nincs elit.
      const elite = (s.elite && k === 0) || (!s.boss && def.rank === 'normal' && s.level >= 2 && k === 0 && Math.random() < (this.kind === 'zone' ? 0.12 : 0));
      const m = this.addMob(s.mob, s.x + (k ? rand(-1.2, 1.2) : 0), s.y + (k ? rand(-1.2, 1.2) : 0), s.level + (elite ? 1 : 0), { elite, spawn: s });
      s.alive.push(m.id);
    }
  }

  addMob(key, x, y, level, extra) {
    const def = MOBS[key];
    const rankDef = extra && extra.elite ? Object.assign({}, def, { rank: 'elit' }) : def;
    const n = Math.max(1, this.kind === 'dungeon' ? this.players.size : 1);
    const st = F.mobStats(rankDef, level, n);
    // Ha a kezdőpont falba esne, keresünk a közelben szabad helyet.
    if (!this.field.free(x, y, def.radius)) {
      for (let r = 0.5; r < 4; r += 0.5) { let ok = false; for (let a = 0; a < 8; a++) { const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r; if (this.field.free(nx, ny, def.radius)) { x = nx; y = ny; ok = true; break; } } if (ok) break; }
    }
    const m = {
      id: 'm' + (nextEnt++), key, def, level, rank: rankDef.rank, elite: !!(extra && extra.elite),
      x, y, hx: x, hy: y, ang: Math.PI / 2, hp: st.hp, hpMax: st.hp, st,
      state: def.dormant ? 'alszik' : 'pihen', target: null, threat: new Map(), dmgBy: new Map(),
      cast: null, cds: {}, nextSwing: 0, wanderAt: 0, wx: x, wy: y, stun: 0, taunt: null, slowUntil: 0,
      hidden: (def.traits || []).includes('rejtozik'), revealUntil: 0, spawn: extra && extra.spawn, ccCount: 0, ccAt: 0,
      phase: 1, engagedN: 0
    };
    this.mobs.set(m.id, m);
    return m;
  }

  /* ---------------------------------------------------------- játékosok */

  addPlayer(P, at) {
    P.inst = this;
    const sp = at || this.map.spawn;
    P.x = sp.x; P.y = sp.y;
    if (!this.field.free(P.x, P.y, PLAYER_R)) { P.x = this.map.spawn.x; P.y = this.map.spawn.y; }
    P.seen = new Set();
    this.players.set(P.id, P);
    this.world.sendEnter(P, this);
  }

  removePlayer(P) {
    this.players.delete(P.id);
    for (const m of this.mobs.values()) { m.threat.delete(P.id); if (m.target === P.id) m.target = null; }
    for (const [id, l] of this.loot) if (l.owner === P.id) this.loot.delete(id);
  }

  /* ---------------------------------------------------------------- tick */

  tick(now) {
    this.t = now;
    const dt = TICK_MS / 1000;
    for (const P of this.players.values()) this.tickPlayer(P, now, dt);
    for (const m of this.mobs.values()) this.tickMob(m, now, dt);
    this.tickProjs(now, dt);
    this.tickBossArena(now);
    // Újraéledés (csak a nyílt zónában)
    if (this.kind === 'zone') for (const s of this.spawns) {
      if (s.respawnAt && now >= s.respawnAt) { s.respawnAt = 0; this.spawnGroup(s); }
    }
    for (const [id, l] of this.loot) if (now > l.until) this.loot.delete(id);
    this.world.broadcast(this, now);
    this.events = [];
  }

  /* ------------------------------------------------------- játékos-tick */

  tickPlayer(P, now, dt) {
    const d = P.d;
    if (P.down) {
      if (now >= P.down.until) this.world.respawn(P);
      return;
    }
    // Holdfáradtság lejárta (06 4.10: pihenve kétszer gyorsabban)
    if (P.fatigue.length && now >= P.fatigue[0]) { P.fatigue.shift(); this.world.recalc(P); }
    // Erőnlét: 1 s szünet után +25/s
    if (now - P.staUsed > 1000) P.sta = Math.min(100, P.sta + 25 * dt);
    // Elszántság: harcon kívül 5 s után −8/s
    if (now - P.combatAt > 5000) {
      P.res = Math.max(0, P.res - 8 * dt);
      // harcon kívül lassú életerő-visszatöltés (Kitartás, 06 3.1)
      P.hp = Math.min(d.hpMax, P.hp + (0.05 * d.stats.kit + d.hpMax * 0.01) * dt);
    }
    const stunned = now < P.stunUntil;
    // Gurulás
    if (P.roll) {
      const r = P.roll, t = (now - r.t0) / r.ms;
      if (t >= 1) { P.roll = null; P.recoverUntil = now + 150; }
      else this.field.move(P, r.vx * dt, r.vy * dt, PLAYER_R);
    } else if (P.dash) {
      this.tickDash(P, now, dt);
    } else if (!stunned) {
      let mx = P.in.mx, my = P.in.my;
      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len; my /= len;
        let sp = d.move * this.field.slow(P.x, P.y);
        if (P.blocking) sp *= 0.5;
        if (now < P.slowUntil) sp *= 1 - P.slowPct;
        // hátrálás: >120° a célzás és a mozgás között → −20% (06 4.1)
        if (angDiff(Math.atan2(my, mx), P.ang) > 2 * Math.PI / 3) sp *= 0.8;
        this.field.move(P, mx * sp * dt, my * sp * dt, PLAYER_R);
      }
      P.ang = P.in.ang;
    }
    // A játékos és a szörny nem megy át egymáson (06 4.1): kitoljuk a játékost az átfedésből.
    if (!P.roll) for (const m of this.mobs.values()) {
      const rr = PLAYER_R + m.def.radius, q = dist2(P.x, P.y, m.x, m.y);
      if (q < rr * rr && q > 1e-6) { const d = Math.sqrt(q), k = (rr - d) / d; this.field.move(P, (P.x - m.x) * k, (P.y - m.y) * k, PLAYER_R); }
    }
    // Pajzsfal (jobb egér, tartva): csak pajzzsal
    const wantBlock = !!(P.in.b & 2) && !stunned && !P.roll && d.shield && now >= P.kibillentUntil && P.level >= CH.UNLOCK.rmb;
    P.blocking = wantBlock && P.sta > 0;
    if (P.blocking) P.staUsed = now;
    // Alaptámadás (bal egér, tartva)
    if ((P.in.b & 1) && !stunned && !P.roll && !P.blocking && now >= P.recoverUntil && now >= P.nextSwing) this.basicAttack(P, now);
    // Szövetséges felélesztése (E tartva egy ájult társ mellett, 3 s)
    if (P.reviving) {
      const T = this.players.get(P.reviving.id);
      if (!T || !T.down || dist2(P.x, P.y, T.x, T.y) > 2.25 || stunned) P.reviving = null;
      else if (now - P.reviving.t0 >= 3000) { P.reviving = null; this.world.revive(T, 0.3); }
    }
    // Interakció: kapu, kazamata-bejárat, Lidércmécses
    this.world.touch(P, this);
    // Személyes zsákmány felvétele, ha ráléptél
    for (const [id, l] of this.loot) if (l.owner === P.id && dist2(P.x, P.y, l.x, l.y) < 0.6) this.world.pickup(P, id);
  }

  tickDash(P, now, dt) {
    const s = P.dash;
    const step = s.speed * dt;
    const before = { x: P.x, y: P.y };
    this.field.move(P, Math.cos(s.ang) * step, Math.sin(s.ang) * step, PLAYER_R);
    s.left -= step;
    if (!s.hit) {
      for (const m of this.mobs.values()) {
        if (m.hp <= 0 || dist2(P.x, P.y, m.x, m.y) > (PLAYER_R + m.def.radius + 0.3) ** 2) continue;
        s.hit = true;
        this.hitMob(P, m, { pct: 0.9, flat: 0.8, threatMul: 3 }, now);
        this.applyStun(m, 1000, now);
        break;
      }
    }
    if (s.left <= 0 || s.hit || (P.x === before.x && P.y === before.y)) P.dash = null;
  }

  basicAttack(P, now) {
    const d = P.d;
    const interval = d.weapon.speed * 1000 / (1 + d.haste);
    P.nextSwing = now + interval;
    P.swingAt = now;
    P.combatAt = now;
    this.events.push({ t: 'sw', id: P.id, a: +P.ang.toFixed(2) });
    let hitAny = false;
    for (const m of this.mobs.values()) {
      if (m.hp <= 0) continue;
      const r = 1.6 + m.def.radius;
      if (dist2(P.x, P.y, m.x, m.y) > r * r) continue;
      if (angDiff(Math.atan2(m.y - P.y, m.x - P.x), P.ang) > (100 / 2) * Math.PI / 180) continue;
      if (!this.field.los(P.x, P.y, m.x, m.y)) continue;
      // Alaptámadás: 100% fegyver + 0,8 × szint (a képességek lapos szintrésze, 06 3.3)
      this.hitMob(P, m, { pct: 1.0, flat: 0.8, basic: true }, now);
      hitAny = true;
    }
    if (hitAny) this.gainRes(P, 5);
    // Fegyverkopás: 150 ütésenként −1 (07 3.4)
    if (hitAny && ++P.swings % 150 === 0) this.world.wear(P, ['fo_kez'], 1);
  }

  gainRes(P, v) { P.res = Math.min(100, P.res + v * P.d.resGen); }

  /** Képesség (Q, E, R) vagy gurulás. */
  cast(P, k, ang, now) {
    if (P.down || now < P.stunUntil) return;
    const d = P.d;
    if (k === 'roll') {
      const c = CH.CLASSES[P.cls].roll;
      if (P.roll || P.sta < c.cost || now < P.rollLockUntil) return;
      P.sta -= c.cost; P.staUsed = now;
      if (P.sta < c.cost) P.rollLockUntil = now + 1200;
      const mx = P.in.mx, my = P.in.my, len = Math.hypot(mx, my);
      const a = len > 0 ? Math.atan2(my, mx) : ang;
      const v = c.dist / (c.ms / 1000);
      P.roll = { t0: now, ms: c.ms, vx: Math.cos(a) * v, vy: Math.sin(a) * v, iframe: [now + c.iframe[0], now + c.iframe[1]] };
      P.blocking = false;
      this.events.push({ t: 'roll', id: P.id });
      return;
    }
    if (P.roll || now < P.gcdUntil) return;
    const ab = ABILITIES[k];
    if (!ab || P.level < CH.UNLOCK[k]) return;
    if ((P.cds[k] || 0) > now || P.res < ab.cost) return;
    if (ab.run(this, P, ang, now) === false) return;
    P.res -= ab.cost;
    P.cds[k] = now + ab.cd * (1 - d.cdr);
    P.gcdUntil = now + 400;
    P.combatAt = now;
  }

  /* -------------------------------------------------------------- sebzés */

  /** Játékos → szörny (06 4.4). opt: { pct, flat, threatMul, basic } */
  hitMob(P, m, opt, now) {
    if (m.hp <= 0) return 0;
    const d = P.d, L = P.level;
    const traits = m.def.traits || [];
    // 1–3. lépés: alap, stat, additív (M1-ben nincs additív forrás)
    const roll = d.weapon.dmg[0] + Math.random() * (d.weapon.dmg[1] - d.weapon.dmg[0]);
    let phys = (roll * opt.pct + (opt.flat || 0) * L) * d.mainMul;
    // 4. különleges szorzók
    if (traits.includes('testetlen')) phys *= 0.7;
    // 5. kritikus
    const crit = Math.random() < F.critChance(d.luck, m.level, d.critBonus);
    if (crit) phys *= d.critMul;
    // 6. páncél
    let armor = m.st.armor;
    phys *= 1 - F.armorRed(armor, L);
    // Pajzsos szörny elölről 60%-ot fog (09 5.2)
    if (traits.includes('pajzsos') && angDiff(Math.atan2(P.y - m.y, P.x - m.x), m.ang) < Math.PI / 3 && m.state !== 'stun') phys *= 0.4;
    // Elemi rész a fegyver módosítóiból: ugyanaz a képesség-szorzó, saját ellenállás ellen
    let elem = 0;
    for (const e of F.ELEMENTS) {
      const v = d.elem[e];
      if (!v) continue;
      let x = v * opt.pct * d.mainMul * (crit ? d.critMul : 1) * (1 - F.resRed(m.st.res[e], L));
      if (e === 'hold' && traits.includes('testetlen')) x *= 1.3;
      if (e === 'hold' && traits.includes('holt')) x *= 1.2;
      elem += x;
    }
    // 7. szintkülönbség (PvE)
    const lm = F.levelMul(L, m.level);
    let dmg = Math.max(1, Math.round((phys + elem) * lm));
    // Másolat (Ködanya ködmásolata): minden találat szétoszlatja.
    this.damageMob(m, dmg, P, opt.threatMul || 1, now);
    this.events.push({ t: 'd', x: +m.x.toFixed(2), y: +(m.y - 0.6).toFixed(2), v: dmg, c: crit ? 1 : 0, to: 'm' });
    if (d.lifesteal) P.hp = Math.min(d.hpMax, P.hp + dmg * d.lifesteal);
    if (m.hidden) m.revealUntil = now + 4000;
    return dmg;
  }

  damageMob(m, dmg, P, threatMul, now) {
    m.hp -= dmg;
    m.dmgBy.set(P.id, (m.dmgBy.get(P.id) || 0) + dmg);
    m.threat.set(P.id, (m.threat.get(P.id) || 0) + dmg * P.d.threat * threatMul);
    if (m.state === 'pihen' || m.state === 'alszik' || m.state === 'vissza') this.aggro(m, P, now);
    if (m.hp <= 0) this.killMob(m, now);
  }

  /** Szörny → játékos. hit: alapsebzés (páncél előtt), el: elem ('fiz' vagy elemnév) */
  hitPlayer(m, P, raw, el, now, opt) {
    if (P.down || this.done) return 0;
    if (P.roll && now >= P.roll.iframe[0] && now <= P.roll.iframe[1] && !(opt && opt.ground)) {
      this.events.push({ t: 'miss', x: +P.x.toFixed(2), y: +(P.y - 0.6).toFixed(2) });
      return 0;
    }
    const d = P.d, Lm = m ? m.level : P.level;
    let dmg = raw;
    if (m && Math.random() < 0.05) dmg *= 1.5;
    if (el === 'fiz') dmg *= 1 - F.armorRed(d.armor, Lm);
    else dmg *= 1 - Math.min(0.7, F.resRed(d.res[el] || 0, Lm) + (d.resPct[el] || 0) / 100);
    if (m) dmg *= F.levelMul(Lm, P.level);
    let blocked = false;
    const front = m && angDiff(Math.atan2(m.y - P.y, m.x - P.x), P.ang) < Math.PI / 3;   // 120°-os ív
    if (P.blocking && front && !(opt && opt.ground)) {
      dmg *= 0.4; blocked = true;
      P.sta -= 8; P.staUsed = now;
      if (P.sta <= 0) { P.sta = 0; P.blocking = false; P.kibillentUntil = now + 1000; P.rollLockUntil = now + 1000; this.events.push({ t: 'kib', id: P.id }); }
    } else if (d.shield && front && !(opt && opt.ground) && Math.random() * 100 < d.block) {
      dmg *= 0.7; blocked = true;
    }
    dmg = Math.max(1, Math.round(dmg));
    P.hp -= dmg;
    P.combatAt = now;
    this.gainRes(P, dmg / d.hpMax * 120 + (blocked ? 4 : 0));
    this.events.push({ t: 'd', x: +P.x.toFixed(2), y: +(P.y - 0.6).toFixed(2), v: dmg, b: blocked ? 1 : 0, to: 'p', id: P.id });
    // páncélkopás: 150 kapott találatonként −1 egy véletlen páncél-sloton
    if (++P.hitsTaken % 150 === 0) this.world.wear(P, [['fej', 'mell', 'kesztyu', 'ov', 'nadrag', 'csizma'][Math.floor(Math.random() * 6)]], 1);
    if (P.hp <= 0) this.world.down(P, now);
    return dmg;
  }

  /** Kontroll kopással (06 4.7): 100% → 60% → 30% → immun, 12 s után nullázódik; boss 50%. */
  applyStun(m, ms, now) {
    if (now - m.ccAt > 12000) m.ccCount = 0;
    const mul = [1, 0.6, 0.3, 0][Math.min(3, m.ccCount)] * (m.rank === 'boss' ? 0.5 : 1);
    m.ccCount++; m.ccAt = now;
    if (mul <= 0) return;
    m.stun = now + ms * mul;
    m.cast = null;
    this.events.push({ t: 'stun', id: m.id, ms: Math.round(ms * mul) });
  }

  killMob(m, now) {
    m.hp = 0;
    this.mobs.delete(m.id);
    this.events.push({ t: 'die', id: m.id });
    if ((m.def.traits || []).includes('masolat')) return;
    // Jutalom mindenkinek, aki az ÉE legalább 20%-át lesebezte (06 4.9)
    const eligible = [];
    for (const [pid, dm] of m.dmgBy) {
      const P = this.players.get(pid);
      if (P && dm >= m.hpMax * (m.rank === 'boss' ? 0.0 : 0.2) - 0.5) eligible.push(P);
    }
    if (!eligible.length) {
      // Ha senki nem érte el a 20%-ot (pl. sokan ütötték), a legtöbbet sebző kapja.
      let best = null, bv = 0;
      for (const [pid, dm] of m.dmgBy) if (dm > bv && this.players.get(pid)) { best = this.players.get(pid); bv = dm; }
      if (best) eligible.push(best);
    }
    const n = eligible.length;
    for (const P of eligible) this.world.reward(P, m, n, now);
    if (m.spawn) {
      const s = m.spawn;
      s.alive = s.alive.filter(id => id !== m.id);
      if (!s.alive.length && this.kind === 'zone') s.respawnAt = now + (m.elite ? ELITE_RESPAWN : MOB_RESPAWN);
    }
    if (m.def.boss) this.world.bossDown(this, m, now);
  }

  /* ---------------------------------------------------------- szörny-AI */

  aggro(m, P, now) {
    if (m.state === 'alszik') this.events.push({ t: 'wake', id: m.id });
    m.state = 'harc';
    m.target = P.id;
    if (!m.threat.has(P.id)) m.threat.set(P.id, 1);
    if (m.def.boss && !m.engagedN) this.world.bossEngage(this, m, now);
  }

  pickTarget(m) {
    if (m.taunt && m.taunt.until > this.t && this.players.has(m.taunt.id) && !this.players.get(m.taunt.id).down) return m.taunt.id;
    let cur = m.target && this.players.get(m.target);
    if (cur && cur.down) { m.threat.delete(cur.id); cur = null; }
    let best = cur, bv = cur ? (m.threat.get(cur.id) || 0) : 0;
    for (const [pid, v] of m.threat) {
      const P = this.players.get(pid);
      if (!P || P.down || pid === (cur && cur.id)) continue;
      const near = dist2(P.x, P.y, m.x, m.y) <= 9;
      if (v > bv * (near ? 1.1 : 1.3)) { best = P; bv = v; }
    }
    return best ? best.id : null;
  }

  tickMob(m, now, dt) {
    if (m.hp <= 0) return;
    const def = m.def;
    if (now < m.stun) return;
    // Észlelés
    if (m.state === 'pihen' || m.state === 'alszik') {
      const sight = m.state === 'alszik' ? 4 : def.sight;
      for (const P of this.players.values()) {
        if (P.down) continue;
        const range = P.level > m.level + 5 ? 3 : sight;
        if (dist2(P.x, P.y, m.x, m.y) <= range * range && this.field.los(m.x, m.y, P.x, P.y)) { this.aggro(m, P, now); break; }
      }
      if (m.state === 'pihen' && def.arch !== 'helyhez' && now > m.wanderAt) {
        m.wanderAt = now + rand(3000, 7000);
        m.wx = m.hx + rand(-3, 3); m.wy = m.hy + rand(-3, 3);
      }
      if (m.state === 'pihen') this.walkTo(m, m.wx, m.wy, m.st.speed * 0.35, dt);
      return;
    }
    if (m.state === 'vissza') {
      if (this.walkTo(m, m.hx, m.hy, m.st.speed * 1.4, dt) < 0.5) { m.state = def.dormant ? 'alszik' : 'pihen'; }
      return;
    }
    // Harc
    if (dist2(m.x, m.y, m.hx, m.hy) > LEASH * LEASH) return this.resetMob(m);
    const tid = this.pickTarget(m);
    if (!tid) return this.resetMob(m);
    m.target = tid;
    const P = this.players.get(tid);
    const dx = P.x - m.x, dy = P.y - m.y, dist = Math.hypot(dx, dy);
    if (m.cast) return this.tickCast(m, now, dt);
    m.ang = Math.atan2(dy, dx);
    // Képességválasztás: a különleges (cd > 0) előbb, ha kész és hatótávon belül
    const ready = def.abilities.filter(a => (m.cds[a.id] || 0) <= now && dist <= a.range + (a.kind === 'melee' ? m.def.radius : 0) && dist >= (a.min || 0)
      && (a.kind !== 'projectile' || this.field.los(m.x, m.y, P.x, P.y)));
    const special = ready.find(a => a.cd > 0);
    const basic = ready.find(a => a.cd === 0);
    const ab = special || (now >= m.nextSwing ? basic : null);
    if (ab) return this.startCast(m, ab, P, now);
    // Mozgás: távolságtartók hátrálnak/közelítenek, mindenki más üldöz
    if (def.keep) {
      if (dist < def.keep - 1) this.walkTo(m, m.x - dx, m.y - dy, m.st.speed * 0.8, dt);
      else if (dist > def.keep + 1 || !this.field.los(m.x, m.y, P.x, P.y)) this.walkTo(m, P.x, P.y, m.st.speed, dt);
    } else if (dist > 0.9 + m.def.radius) {
      this.walkTo(m, P.x, P.y, m.st.speed * (now < m.slowUntil ? 0.6 : 1), dt);
    }
  }

  resetMob(m) {
    m.state = 'vissza'; m.target = null; m.threat.clear(); m.dmgBy.clear(); m.cast = null; m.taunt = null;
    m.hp = m.hpMax;
    if (m.def.boss) this.world.bossReset(this, m);
  }

  /** Lép a cél felé (egyszerű csúszó mozgás falak mentén). Visszaadja a maradék távolságot. */
  walkTo(m, tx, ty, speed, dt) {
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
    if (d < 0.05 || !speed) return d;
    const step = Math.min(d, speed * dt * this.field.slow(m.x, m.y));
    const ox = m.x, oy = m.y;
    this.field.move(m, dx / d * step, dy / d * step, m.def.radius * 0.9);
    // Elakadt? Próbáljon oldalra kerülni.
    if (Math.abs(m.x - ox) + Math.abs(m.y - oy) < step * 0.2) {
      const side = (m.id.charCodeAt(m.id.length - 1) % 2 ? 1 : -1);
      this.field.move(m, -dy / d * step * side, dx / d * step * side, m.def.radius * 0.9);
    }
    // Szörnyek egymást taszítják (ne olvadjanak egybe)
    for (const o of this.mobs.values()) {
      if (o === m) continue;
      const rr = m.def.radius + o.def.radius, q = dist2(m.x, m.y, o.x, o.y);
      if (q < rr * rr && q > 1e-4) { const k = (rr - Math.sqrt(q)) * 0.5 / Math.sqrt(q); this.field.move(m, (m.x - o.x) * k, (m.y - o.y) * k, m.def.radius * 0.9); }
    }
    return d - step;
  }

  startCast(m, ab, P, now) {
    const wind = ab.wind * (m.rank === 'boss' && this.phaseFast ? 0.75 : 1);
    m.cast = { ab, t0: now, end: now + wind, ang: m.ang, tx: P.x, ty: P.y, tid: P.id };
    if (ab.cd) m.cds[ab.id] = now + ab.cd;
    else m.nextSwing = now + Math.max(wind, m.st.swing * 1000);
    // Telegráf a kliensnek (06 3.3: minden ellenfél-képességnek van jelzése)
    const tg = { t: 'tg', id: m.id, k: ab.kind, x: +m.x.toFixed(2), y: +m.y.toFixed(2), a: +m.ang.toFixed(2), r: ab.range, arc: ab.arc || 360, ms: wind };
    if (ab.kind === 'pounce' || ab.kind === 'blink') { tg.tx = +P.x.toFixed(2); tg.ty = +P.y.toFixed(2); }
    this.events.push(tg);
    if (m.hidden) m.revealUntil = now + 4000;
  }

  /** Alapütés egy képességre: DPS × ütésidő × szorzó (09 2.), vagy a modell-játékos ÉE-jének %-a (bossnál). */
  abilityDamage(m, ab) {
    if (ab.pct) return ab.pct * playerModelHp(m.level) * (m.def.dmgMul || 1);
    if (m.def.arch === 'robbano') return m.st.dps;
    return m.st.dps * m.st.swing * (ab.seb || 1) * rand(0.9, 1.1);
  }

  tickCast(m, now, dt) {
    const c = m.cast, ab = c.ab;
    if (now < c.end) return;
    const el = m.def.element;
    if (ab.kind === 'melee') {
      for (const P of this.players.values()) {
        if (P.down) continue;
        const r = ab.range + PLAYER_R + m.def.radius * 0.5;
        if (dist2(P.x, P.y, m.x, m.y) > r * r) continue;
        if (angDiff(Math.atan2(P.y - m.y, P.x - m.x), c.ang) > (ab.arc / 2) * Math.PI / 180) continue;
        this.hitPlayer(m, P, this.abilityDamage(m, ab), el, now);
      }
      m.cast = null;
    } else if (ab.kind === 'nova') {
      for (const P of this.players.values()) {
        if (P.down) continue;
        if (dist2(P.x, P.y, m.x, m.y) <= (ab.range + PLAYER_R) ** 2) this.hitPlayer(m, P, this.abilityDamage(m, ab), el, now);
      }
      this.events.push({ t: 'fx', k: 'nova', x: +m.x.toFixed(2), y: +m.y.toFixed(2), r: ab.range });
      m.cast = null;
    } else if (ab.kind === 'projectile') {
      const a = Math.atan2(c.ty - m.y, c.tx - m.x);
      this.projs.push({ id: 'p' + (nextEnt++), x: m.x, y: m.y, vx: Math.cos(a) * ab.speed, vy: Math.sin(a) * ab.speed, r: ab.r, left: ab.range,
        dmg: this.abilityDamage(m, ab), el, from: m.id, slow: ab.slow, kind: m.key });
      m.cast = null;
    } else if (ab.kind === 'pounce' || ab.kind === 'charge') {
      // Ugrás / roham: a cél felé (a jelzéskori helyére) száguld; az első eltalált játékos kap sebzést.
      if (!c.moving) { c.moving = true; c.left = ab.kind === 'pounce' ? Math.min(ab.range, Math.hypot(c.tx - m.x, c.ty - m.y)) : ab.range; c.a = Math.atan2(c.ty - m.y, c.tx - m.x); c.hit = new Set(); }
      const step = Math.min(c.left, (ab.kind === 'pounce' ? 14 : 11) * dt);
      const ox = m.x, oy = m.y;
      this.field.move(m, Math.cos(c.a) * step, Math.sin(c.a) * step, m.def.radius * 0.9);
      c.left -= step;
      for (const P of this.players.values()) {
        if (P.down || c.hit.has(P.id)) continue;
        if (dist2(P.x, P.y, m.x, m.y) <= (m.def.radius + PLAYER_R + 0.2) ** 2) {
          c.hit.add(P.id);
          if (this.hitPlayer(m, P, this.abilityDamage(m, ab), el, now) && ab.stun) this.stunPlayer(P, ab.stun, now);
          if (ab.kind === 'charge') c.left = 0;
        }
      }
      if (c.left <= 0 || (m.x === ox && m.y === oy)) m.cast = null;
    } else if (ab.kind === 'blink') {
      // Hátba ugrás: a cél mögé kerül, majd azonnal szúr (×1,35, mint a játékos hátbatámadása)
      const P = this.players.get(c.tid);
      if (P && !P.down) {
        const bx = P.x - Math.cos(P.ang) * 1.0, by = P.y - Math.sin(P.ang) * 1.0;
        if (this.field.free(bx, by, m.def.radius)) { m.x = bx; m.y = by; }
        m.ang = Math.atan2(P.y - m.y, P.x - m.x);
        this.events.push({ t: 'fx', k: 'blink', x: +m.x.toFixed(2), y: +m.y.toFixed(2) });
        if (dist2(P.x, P.y, m.x, m.y) <= 2.6) this.hitPlayer(m, P, this.abilityDamage(m, ab), el, now);
      }
      m.cast = null;
    } else m.cast = null;
  }

  stunPlayer(P, ms, now) {
    const t = ms * (1 - P.d.statusRes);
    P.stunUntil = Math.max(P.stunUntil, now + t);
    P.blocking = false; P.dash = null;
    this.events.push({ t: 'pstun', id: P.id, ms: Math.round(t) });
  }

  tickProjs(now, dt) {
    const keep = [];
    for (const p of this.projs) {
      const sx = p.vx * dt, sy = p.vy * dt;
      p.x += sx; p.y += sy; p.left -= Math.hypot(sx, sy);
      if (p.left <= 0 || this.field.solid(p.x, p.y)) continue;
      let hit = false;
      if (p.chain) {
        // A játékos lánca (Vasbilincs) szörnyet keres
        for (const m of this.mobs.values()) {
          if (dist2(p.x, p.y, m.x, m.y) <= (p.r + m.def.radius) ** 2) { hit = true; this.chainHit(p, m, now); break; }
        }
      } else {
        for (const P of this.players.values()) {
          if (P.down) continue;
          if (dist2(p.x, p.y, P.x, P.y) <= (p.r + PLAYER_R) ** 2) {
            const m = this.mobs.get(p.from);
            const dealt = this.hitPlayer(m || null, P, p.dmg, p.el, now);
            if (dealt && p.slow) { P.slowUntil = now + p.slow.ms * (1 - P.d.statusRes); P.slowPct = p.slow.pct; }
            hit = true;
            break;
          }
        }
      }
      if (!hit) keep.push(p);
    }
    this.projs = keep;
  }

  chainHit(p, m, now) {
    const P = this.players.get(p.owner);
    if (!P) return;
    this.hitMob(P, m, { pct: 0.7, flat: 0 }, now);
    if (m.hp <= 0) return;
    const heavy = m.rank === 'boss' || m.rank === 'terepi' || m.def.arch === 'orias';
    const a = Math.atan2(m.y - P.y, m.x - P.x), d = Math.hypot(m.x - P.x, m.y - P.y) - (m.def.radius + PLAYER_R + 0.3);
    if (d <= 0) return;
    if (heavy) { P.dash = { ang: a, left: d, speed: 16, hit: true }; }
    else {
      const tx = P.x + Math.cos(a) * (PLAYER_R + m.def.radius + 0.3), ty = P.y + Math.sin(a) * (PLAYER_R + m.def.radius + 0.3);
      if (this.field.free(tx, ty, m.def.radius)) { m.x = tx; m.y = ty; }
      m.cast = null;
    }
    this.events.push({ t: 'fx', k: 'chain', x: +P.x.toFixed(2), y: +P.y.toFixed(2), tx: +m.x.toFixed(2), ty: +m.y.toFixed(2) });
  }

  /* ---------------------------------------------- Ködanya (08 1.3, 2. kazamata) */

  tickBossArena(now) {
    const boss = [...this.mobs.values()].find(m => m.def.boss === 'kodanya');
    if (!boss || boss.state !== 'harc') return;
    const pct = boss.hp / boss.hpMax;
    const room = this.map.bossRoom;
    // 2. fázis: köd, három ködmásolat; az igazinak van árnyéka
    if (boss.phase === 1 && pct <= 0.6) {
      boss.phase = 2; this.dark = true;
      this.events.push({ t: 'phase', k: 'kodanya', p: 2 });
      this.summonCopies(boss, now);
      boss.copyAt = now + 15000;
    }
    if (boss.phase === 2 && now > boss.copyAt) {
      if (![...this.mobs.values()].some(m => m.key === 'kodmasolat')) this.summonCopies(boss, now);
      boss.copyAt = now + 15000;
    }
    // 3. fázis: a köd körré húzódik, 4 s-onként szűkül; kívül folyamatos sebzés
    if (boss.phase === 2 && pct <= 0.25) {
      boss.phase = 3; this.dark = false;
      for (const m of [...this.mobs.values()]) if (m.key === 'kodmasolat') { this.mobs.delete(m.id); this.events.push({ t: 'die', id: m.id }); }
      this.fogCircle = { x: room.x + room.w / 2, y: room.y + room.h / 2, r: Math.min(room.w, room.h) / 2 - 0.5, next: now + 4000, tick: now + 500 };
      this.events.push({ t: 'phase', k: 'kodanya', p: 3 });
    }
    const fc = this.fogCircle;
    if (fc) {
      if (now >= fc.next) { fc.r = Math.max(3, fc.r - 1); fc.next = now + 4000; }
      if (now >= fc.tick) {
        fc.tick = now + 500;
        for (const P of this.players.values()) {
          if (P.down) continue;
          if (dist2(P.x, P.y, fc.x, fc.y) > fc.r * fc.r) this.hitPlayer(boss, P, P.d.hpMax * 0.04 / (1 - F.resRed(P.d.res.fagy, boss.level)), 'fagy', now, { ground: true });
        }
      }
    }
  }

  summonCopies(boss, now) {
    const room = this.map.bossRoom;
    const spots = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(3, Math.min(room.w, room.h) / 2 - 2);
      spots.push({ x: room.x + room.w / 2 + Math.cos(a) * r, y: room.y + room.h / 2 + Math.sin(a) * r });
    }
    // Az igazi is helyet cserél, hogy ne a régi helyén legyen.
    const real = spots.shift();
    if (this.field.free(real.x, real.y, boss.def.radius)) { boss.x = real.x; boss.y = real.y; }
    for (const s of spots) {
      const c = this.addMob('kodmasolat', s.x, s.y, boss.level, {});
      c.state = 'harc'; c.target = boss.target;
      for (const [k, v] of boss.threat) c.threat.set(k, v);
    }
    this.events.push({ t: 'fx', k: 'kod', x: +boss.x.toFixed(2), y: +boss.y.toFixed(2) });
  }
}

/** A 09-es dokumentum játékos-referenciamodellje: a boss-képességek %-a ehhez mér (09 7., 9.). */
function playerModelHp(L) {
  const main = 14 + 3 * (L - 1) + 2.5 * F.K(L) * 0.95;
  const kit = 12 + 2 * (L - 1) + 1.5 * F.K(L) * 0.95;
  return 90 + 14 * L + 9 * kit + 6 * F.K(L) * 1.06 + 0 * main;
}

/* ----------------------------------------------------------- képességek */

const ABILITIES = {
  // Pajzsdöfés (Q): 2 mezős előrelökés, 90% fegyver + 0,8 × szint, 1 s kábulás, ×3 fenyegetés (06 3.4)
  q: { cost: 25, cd: 8000, run(inst, P, ang, now) {
    P.dash = { ang, left: 2, speed: 10, hit: false };
    P.ang = ang;
    inst.events.push({ t: 'ab', id: P.id, k: 'q', a: +ang.toFixed(2) });
  } },
  // Hívó kiáltás (E): 5 mezőn belül kihívja az ellenfeleket 3 s-ra (06 3.4, 4.8)
  e: { cost: 20, cd: 12000, run(inst, P, ang, now) {
    let n = 0;
    for (const m of inst.mobs.values()) {
      if (dist2(P.x, P.y, m.x, m.y) > 25) continue;
      if (m.rank === 'boss') {
        m.tauntLog = (m.tauntLog || []).filter(t => now - t < 20000);
        if (m.tauntImmune > now) continue;
        m.tauntLog.push(now);
        if (m.tauntLog.length >= 3) m.tauntImmune = now + 10000;
      }
      let top = 0; for (const v of m.threat.values()) top = Math.max(top, v);
      m.threat.set(P.id, top * 1.1 + 10);
      m.taunt = { id: P.id, until: now + 3000 };
      if (m.state !== 'harc') inst.aggro(m, P, now);
      n++;
    }
    inst.events.push({ t: 'ab', id: P.id, k: 'e', n });
  } },
  // Vasbilincs (R): lánc-lövedék 7 mezőre, 70% fegyver, magához ránt (nehéz célnál ő húzódik oda)
  r: { cost: 30, cd: 14000, run(inst, P, ang, now) {
    inst.projs.push({ id: 'c' + (nextEnt++), x: P.x, y: P.y, vx: Math.cos(ang) * 18, vy: Math.sin(ang) * 18, r: 0.35, left: 7, chain: true, owner: P.id });
    inst.events.push({ t: 'ab', id: P.id, k: 'r', a: +ang.toFixed(2) });
  } }
};

module.exports = { Instance, TICK_MS, VIEW, PLAYER_R, DOWN_MS, FATIGUE_MS, LOOT_MS, ABILITIES, playerModelHp };
