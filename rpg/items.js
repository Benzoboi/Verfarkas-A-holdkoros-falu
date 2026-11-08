'use strict';
/**
 * Tárgygenerátor (docs/rpg/07 2. fejezet). Csak a szerver generál; ugyanabból a magból
 * mindig ugyanaz a tárgy születik. A példány a magot ÉS a kiszámolt értékeket is tárolja.
 */
const F = require('../public/rpg/formulas.js');
const { seedOf, stream } = require('./rng.js');
const C = require('./content/items.json');

const GEN_VER = 1;
const CLASSES = ['vasgyam', 'hajnalvadasz', 'garaboncias', 'taltos', 'arnyjaro', 'holdkoros'];
const BASES = Object.entries(C.bases).map(([id, b]) => Object.assign({ id }, b));
const MODS = Object.entries(C.mods).map(([id, m]) => Object.assign({ id }, m));

const round1 = x => Math.round(x * 10) / 10;

/** Viselheti-e az osztály az alaptípust (páncélnál a saját család és a könnyebbek). */
function usable(base, cls) {
  if (base.family) return C.families[base.family].classes.includes(cls);
  if (base.classes) return base.classes.includes(cls);
  return true;
}

/** Mely címkékre illik az alaptípus (a módosítók `slots` listájához). */
function tagsOf(base) {
  const t = new Set([base.id, base.slot]);
  if (base.kind === 'fegyver') t.add('weapon');
  if (base.kind === 'pancel') t.add('armor');
  if (base.family) t.add(base.family);
  if (base.kind === 'ekszer') t.add('jewel');
  if (base.slot === 'mellek') t.add('mellek');
  return t;
}
const modFits = (m, base) => m.slots === '*' || m.slots.some(s => tagsOf(base).has(s));

function rarityRoll(r, table, T) {
  const rows = C.dropTables[table] || C.dropTables.normal;
  const row = rows.find(x => T <= x.to) || rows[rows.length - 1];
  const ids = [1, 2, 3, 4, 5, 6, 7];
  let fok = r.weighted(ids, i => row.w[i - 1]) || 1;
  // A fok minimális tárgyszintje nem lehet nagyobb T-nél: ilyenkor lefelé lép (07 2.3/3).
  while (fok > 1 && C.rarity[fok].minT > T) fok--;
  return fok;
}

function pickBase(r, cls, slotFilter) {
  let ownClass = r.next() < C.classBias ? cls : r.pick(CLASSES);
  const slots = Object.keys(C.slotWeights).filter(s => !slotFilter || slotFilter.includes(s));
  const okFor = c => slots.filter(s => BASES.some(b => b.slot === s && usable(b, c)));
  // Csak olyan slotot választunk, amelyhez van illő alaptípus ennek az osztálynak. Ha nincs (pl. a Holdkórosnak
  // nincs mellékkeze, és a slot szűrve van), a hős osztályára, végül az első illő osztályra esünk vissza.
  let ok = okFor(ownClass);
  if (!ok.length) { ownClass = cls; ok = okFor(cls); }
  if (!ok.length) { ownClass = CLASSES.find(c => okFor(c).length) || cls; ok = okFor(ownClass); }
  const slot = r.weighted(ok, s => C.slotWeights[s]);
  const pool = BASES.filter(b => b.slot === slot && usable(b, ownClass));
  // Páncélnál a saját család az elsődleges (a könnyebbet viselheti, de arra nem kap bónuszt).
  const fam = C.ownFamily[ownClass];
  const own = pool.filter(b => !b.family || b.family === fam);
  return { base: r.weighted(own.length ? own : pool, b => b.w), cls: ownClass };
}

function baseStats(base, T, rar, g) {
  const B = rar.B, st = {};
  if (base.kind === 'fegyver') {
    const avg = F.D(T) * B * base.H * base.speed * g;
    st.dmg = [F.round(avg * (1 - base.s)), F.round(avg * (1 + base.s))];
    st.speed = base.speed;
  } else if (base.kind === 'pancel') {
    st.armor = F.round(F.P(T) * C.families[base.family].C * C.slotMul[base.slot] * B * g);
  } else if (base.kind === 'pajzs') {
    st.armor = F.round(F.P(T) * 1.0 * C.slotMul.pajzs * B * g);
    st.block = round1((12 + T / 10) * B);
  } else if (base.kind === 'kopeny') {
    st.armor = F.round(F.P(T) * 0.60 * C.slotMul.kopeny * B * g);
  } else if (base.id === 'j_gyuru') {
    st.hp = F.round(F.K(T) * 3 * B * g);
  } else if (base.id === 'j_nyakek') {
    st.allstat = F.round(F.K(T) * 0.2 * B * g);
  }
  return st;
}

function rollMods(r, base, T, rar, cls) {
  let n = rar.mods + (base.kind === 'fokusz' ? 1 : 0);
  const out = [];
  if (!n) return out;
  const sideCap = Math.ceil(n / 2);
  const count = side => out.filter(m => m.side === side).length;
  const groupUse = g => out.reduce((s, m) => s + (C.mods[m.id].group === g ? (C.mods[m.id].groupCost || 1) : 0), 0);
  const limit = { elem: 1, ell: 2, stat: 2 };
  for (let i = 0; i < n; i++) {
    let cand;
    // Az első szabad módosító 55%-kal a célosztály fő statja (07 2.3/6.4).
    if (i === 0 && r.next() < 0.55) {
      const id = 'u_' + C.mainStat[cls];
      if (C.mods[id] && modFits(C.mods[id], base)) cand = MODS.find(m => m.id === id);
    }
    if (!cand) {
      let side = r.next() < 0.5 ? 'e' : 'u';
      if (count(side) >= sideCap) side = side === 'e' ? 'u' : 'e';
      const pool = MODS.filter(m => m.side === side && modFits(m, base) && T >= m.minT && !out.some(o => o.id === m.id)
        && (!m.group || groupUse(m.group) + (m.groupCost || 1) <= limit[m.group]));
      cand = r.weighted(pool, m => m.weight);
      if (!cand) continue;
    }
    const u = r.next(), rr = 0.85 + 0.30 * u;
    let val;
    if (cand.kind === 'flat') val = F.round(F.K(T) * cand.w * rar.q * rr);
    else if (cand.kind === 'elem') val = F.round(F.K(T) * cand.w * rar.q * rr * (base.speed || 1));
    else val = round1((cand.a + (cand.b - cand.a) * (T - 1) / 59) * rar.q * rr);
    out.push({ id: cand.id, side: cand.side, val, u: Math.round(u * 1000) / 1000 });
  }
  return out;
}

function socketsOf(r, fok, T) {
  if (fok === 3) return T >= 15 && r.next() < 0.15 ? 1 : 0;
  if (fok === 4) return T >= 10 && r.next() < 0.35 ? 1 : 0;
  if (fok === 5) return 1 + (T >= 40 && r.next() < 0.30 ? 1 : 0);
  if (fok === 6) return 1 + (T >= 40 && r.next() < 0.50 ? 1 : 0);
  if (fok === 7) return 2;
  return 0;
}

/* ------------------------------------------------------------ névnyelvtan */

const VOWELS = 'aáeéiíoóöőuúüű';
const nevelo = w => (VOWELS.includes(w[0].toLowerCase()) ? 'az' : 'a');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const tierOf = T => (T < 20 ? 0 : T < 40 ? 1 : 2);
const creature = (m, T, lang) => { const l = C.mods[m.id][lang]; return Array.isArray(l) ? l[Math.min(tierOf(T), l.length - 1)] : l; };

function nameOf(it, lang, r) {
  const base = C.bases[it.base], fok = it.rarity;
  const E = it.mods.find(m => m.side === 'e'), U = it.mods.find(m => m.side === 'u');
  if (lang === 'hu') {
    if (fok === 1) return cap(r.pick(C.worn[base.mat].hu) + ' ' + base.hu.n);
    if (fok === 2 || (!E && !U)) return cap(base.hu.n);
    if (fok === 3 || !E || !U) {
      if ((it.mods[0].side === 'e' && E) || !U) return cap(C.mods[E.id].hu + ' ' + base.hu.n);
      const c = creature(U, it.ilvl, 'hu');
      return cap(nevelo(c) + ' ' + c + ' ' + base.hu.p);
    }
    const c = creature(U, it.ilvl, 'hu');
    let s = cap(nevelo(c) + ' ' + c + ' ' + C.mods[E.id].hu + ' ' + base.hu.p);
    if (s.length > 42) s = cap(nevelo(c) + ' ' + c + ' ' + base.hu.p);
    return s;
  }
  if (fok === 1) return r.pick(C.worn[base.mat].en) + ' ' + base.en;
  if (fok === 2 || (!E && !U)) return base.en;
  if (fok === 3 || !E || !U) {
    if ((it.mods[0].side === 'e' && E) || !U) return C.mods[E.id].en + ' ' + base.en;
    return base.en + ' of the ' + creature(U, it.ilvl, 'en');
  }
  return C.mods[E.id].en + ' ' + base.en + ' of the ' + creature(U, it.ilvl, 'en');
}

/**
 * Új tárgy. ctx: { secret, source, event, charId, index, mobLevel?, T?, table, cls, slots?, rarity? }
 * Visszaad egy tárolható példányt (a `uid`-ot és az azonosítót a mentés adja).
 */
function generate(ctx) {
  const seed = seedOf(ctx.secret, ctx.source, ctx.event, ctx.charId, ctx.index || 0);
  const rs = name => stream(seed, name);
  let T = ctx.T;
  if (T == null) {
    const r = rs('szint');
    T = ctx.mobLevel + r.pick([-1, 0, 0, 1]) + (ctx.table === 'terepi' ? 1 : 0);
  }
  T = F.clamp(T, 1, 60);
  const fok = ctx.rarity || rarityRoll(rs('ritkasag'), ctx.table || 'normal', T);
  const rar = C.rarity[fok];
  const { base, cls } = pickBase(rs('alap'), ctx.cls, ctx.slots);
  const g = 0.96 + 0.08 * rs('alapdobas').next();
  const it = {
    base: base.id, slot: base.slot, rarity: fok, ilvl: T, seed: seed.toString(), gen_ver: GEN_VER,
    hands: base.hands || 0,
    stats: baseStats(base, T, rar, g),
    mods: fok > 1 ? rollMods(rs('mod'), base, T, rar, cls) : [],
    sockets: socketsOf(rs('foglalat'), fok, T),
    upg: 0, dura: 100, bind: fok >= 5 ? 1 : 0, flags: ctx.flags || 0
  };
  const rn = rs('nev');
  it.name = { hu: nameOf(it, 'hu', rn), en: nameOf(it, 'en', stream(seed, 'nev')) };
  // A Kopott jelző mindkét nyelven ugyanabból a dobásból jöjjön.
  if (fok === 1) {
    const i = stream(seed, 'nev').int(C.worn[base.mat].hu.length);
    it.name.hu = cap(C.worn[base.mat].hu[i] + ' ' + base.hu.n);
    it.name.en = C.worn[base.mat].en[i] + ' ' + base.en;
  }
  it.value = F.itemValue(it);
  return it;
}

/** Egy tárgy statjai a viselőnek (a fejlesztés a tárolt alapot szorozza, 07 3.3). */
function effective(it) {
  const f = F.UPG(it.upg || 0), s = Object.assign({}, it.stats);
  if (s.dmg) s.dmg = [F.round(s.dmg[0] * f), F.round(s.dmg[1] * f)];
  if (s.armor != null) s.armor = F.round(s.armor * f);
  if (s.hp != null) s.hp = F.round(s.hp * f);
  if (s.allstat != null) s.allstat = F.round(s.allstat * f);
  const mods = it.mods.map(m => {
    const def = C.mods[m.id];
    return { id: m.id, stat: def.stat, val: def.kind === 'pct' ? m.val : F.round(m.val * (1 + 0.01 * (it.upg || 0))) };
  });
  return { stats: s, mods };
}

module.exports = { generate, effective, usable, nameOf, GEN_VER, CONTENT: C, CLASSES };
