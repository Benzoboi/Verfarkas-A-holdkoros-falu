/* Holdkóros Vidék – közös képletek (szerver és kliens). Forrás: docs/rpg/06, 07, 09.
   Minden szám a tervdokumentumokból jön; ha itt változtatsz, a tervet is frissítsd. */
(function (root) {
  'use strict';

  const round = x => Math.floor(x + 0.5);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* ---------------------------------------------------- tárgy-görbék (07 1.5, 6.6) */
  const K = T => 3 + 0.85 * T + 0.011 * T * T;          // statkeret
  const D = T => 3 + 1.4 * T + 0.04 * T * T;            // fegyver-DPS-alap
  const P = T => 6 + 2.2 * T + 0.03 * T * T;            // páncél-alap
  const V = T => 20 + 3.2 * Math.pow(T, 1.7);           // értékgörbe
  const UPG = n => 1 + 0.035 * n + 0.0015 * n * n;      // fejlesztési szorzó (07 3.3)

  /* ---------------------------------------------------- szintek (06 3.11) */
  const xpNeed = L => 10 * round(18 * Math.pow(L, 1.5) * Math.pow(1.03, L));
  function mobXp(Ls, Lp, mult) {
    let x = round(8 + 3 * Math.pow(Ls, 1.45)) * (mult || 1);
    const d = Ls - Lp;
    if (d <= -4) x *= Math.max(0.1, 1 - 0.1 * (-d - 3));
    else if (d > 0) x *= 1 + Math.min(0.25, 0.05 * d);
    return Math.max(1, round(x));
  }

  /* ---------------------------------------------------- karakter (06 3.1–3.2) */
  const statMul = fs => 1 + 2 * fs / (fs + 300);
  const hpMax = (L, kit, classMul) => (90 + 14 * L + 9 * kit) * classMul;
  const haste = ugy => 0.25 * ugy / (ugy + 400);
  const cdr = ert => 0.20 * ert / (ert + 400);
  const statusResist = ak => 0.5 * ak / (ak + 250);

  /* ---------------------------------------------------- harc (06 4.4–4.6) */
  function armorRed(armor, Latt) {
    return Math.min(0.70, Math.max(0, armor) / (Math.max(0, armor) + 12 * Latt + 80));
  }
  function resRed(R, Latt) {
    if (R >= 0) return Math.min(0.70, R / (R + 10 * Latt + 60));
    return Math.max(-0.50, R / (-R + 10 * Latt + 60));
  }
  function critChance(luck, Ltarget, bonus) {
    return Math.min(0.75, 0.05 + 0.45 * luck / (luck + 8 * Ltarget + 100) + (bonus || 0));
  }
  const levelMul = (La, Lt) => 1 + 0.04 * clamp(La - Lt, -5, 5);

  /* ---------------------------------------------------- szörnyek (09 2–4) */
  const mobHp = L => 30 + 9 * L + 0.9 * L * L;
  const mobDps = L => 4 + 5.5 * L + 0.035 * L * L;
  const mobArmor = L => 3 * L + 20;
  const mobRes = L => 2 * L + 10;
  const ARCH = {
    raj:       { hp: 0.35, dmg: 0.45, arm: 0.5, res: 0.5, swing: 0.8, speed: 5.0 },
    kozel:     { hp: 1.0,  dmg: 1.0,  arm: 1.0, res: 1.0, swing: 1.6, speed: 4.0 },
    pancelos:  { hp: 1.4,  dmg: 0.9,  arm: 3.5, res: 0.8, swing: 2.0, speed: 3.2 },
    tavolsagi: { hp: 0.7,  dmg: 0.9,  arm: 0.7, res: 1.0, swing: 2.0, speed: 3.6 },
    varazslo:  { hp: 0.75, dmg: 1.1,  arm: 0.6, res: 1.8, swing: 2.4, speed: 3.4 },
    orias:     { hp: 2.4,  dmg: 1.4,  arm: 1.5, res: 1.0, swing: 3.0, speed: 2.8 },
    orvtamado: { hp: 0.65, dmg: 1.3,  arm: 0.8, res: 0.8, swing: 1.2, speed: 5.0 },
    tamogato:  { hp: 0.8,  dmg: 0.6,  arm: 0.8, res: 1.4, swing: 2.5, speed: 3.4 },
    robbano:   { hp: 0.3,  dmg: 4.0,  arm: 0.3, res: 0.5, swing: 0,   speed: 4.5 },
    helyhez:   { hp: 1.2,  dmg: 0.8,  arm: 1.0, res: 1.2, swing: 2.5, speed: 0 }
  };
  const RANK = {
    normal: { hp: 1,   dmg: 1,   def: 1,   xp: 1,  silver: 1 },
    elit:   { hp: 4.5, dmg: 1.5, def: 1.2, xp: 4,  silver: 4 },
    terepi: { hp: 15,  dmg: 1.8, def: 1.3, xp: 10, silver: 20 },
    boss:   { hp: 45,  dmg: 2.0, def: 1.3, xp: 25, silver: 30 },
    vilag:  { hp: 150, dmg: 2.5, def: 1.5, xp: 40, silver: 50 }
  };
  const ELEMENTS = ['tuz', 'fagy', 'vihar', 'mereg', 'hold'];
  /** Egy szörny-példány harci értékei. n = a harc kezdetén jelen lévő játékosok. */
  function mobStats(def, L, n) {
    const a = ARCH[def.arch], r = RANK[def.rank || 'normal'];
    const big = def.rank === 'boss' || def.rank === 'terepi';
    const group = def.rank === 'vilag' ? 0.6 + 0.4 * Math.min(40, n || 1) : 1 + (big ? 0.7 : 0.35) * Math.max(0, (n || 1) - 1);
    const hpBase = mobHp(L) * a.hp * r.hp * (def.hpMul || 1);
    const res = {};
    for (const e of ELEMENTS) {
      const base = mobRes(L) * a.res * r.def;
      res[e] = (def.weak || []).includes(e) ? -(L + 20) : (def.strong || []).includes(e) ? base * 3 : base;
    }
    return {
      hp: round(hpBase * group),
      dps: mobDps(L) * (a.dmg) * r.dmg * (def.dmgMul || 1),
      swing: def.swing || a.swing,
      armor: round(mobArmor(L) * a.arm * r.def),
      res,
      speed: def.speed != null ? def.speed : a.speed
    };
  }
  const silverOf = L => 1 + 0.2 * L + 0.0015 * L * L;

  /* ---------------------------------------------------- tárgyérték (07 6.6) */
  const PRICE = [0, 0.3, 0.6, 1.0, 1.8, 3.2, 6.0, 8.0];
  function itemValue(it) {
    return round(V(it.ilvl) * PRICE[it.rarity] * (it.hands === 2 ? 1.3 : 1) * (1 + 0.1 * (it.sockets || 0)) * (1 + 0.03 * (it.upg || 0)));
  }

  const api = { round, clamp, K, D, P, V, UPG, xpNeed, mobXp, statMul, hpMax, haste, cdr, statusResist, armorRed, resRed, critChance, levelMul,
    mobHp, mobDps, mobArmor, mobRes, ARCH, RANK, ELEMENTS, mobStats, silverOf, PRICE, itemValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RPG_F = api;
})(typeof window !== 'undefined' ? window : globalThis);
