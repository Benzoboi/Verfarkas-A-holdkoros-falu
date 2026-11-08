'use strict';
/**
 * Karakter: kezdőstatok, szintlépés, felszerelés, származtatott értékek (docs/rpg/06 3.1–3.2, 3.11).
 */
const F = require('../public/rpg/formulas.js');
const ITEMS = require('./items.js');

const STATS = ['ero', 'ugy', 'ert', 'kit', 'akarat', 'szer'];
const CLASSES = {
  vasgyam:      { main: 'ero', hpMul: 1.30, kit: 16, family: 'vertezet', threat: 1.8, playable: true, roll: { dist: 2, ms: 400, iframe: [50, 250], cost: 40 } },
  hajnalvadasz: { main: 'ugy', hpMul: 0.90, kit: 11, family: 'borvert', threat: 1.0, playable: false },
  garaboncias:  { main: 'ert', hpMul: 0.85, kit: 10, family: 'szottes', threat: 1.0, playable: false },
  taltos:       { main: 'ert', hpMul: 1.00, kit: 12, family: 'szottes', threat: 1.0, playable: false },
  arnyjaro:     { main: 'ugy', hpMul: 0.95, kit: 12, family: 'borvert', threat: 1.0, playable: false },
  holdkoros:    { main: 'ero', hpMul: 1.15, kit: 14, family: 'borvert', threat: 1.0, playable: false }
};
const EQUIP_SLOTS = ['fo_kez', 'mellek', 'fej', 'mell', 'kesztyu', 'ov', 'nadrag', 'csizma', 'kopeny', 'nyakek', 'gyuru1', 'gyuru2'];

/** Képesség-nyitási szintek (06 3.3): 1. képesség 1., Q 3., E 7., R 12. */
const UNLOCK = { rmb: 1, q: 3, e: 7, r: 12 };

function newStats(cls) {
  const c = CLASSES[cls];
  const base = { ero: 10, ugy: 10, ert: 10, kit: c.kit, akarat: 10, szer: 10 };
  base[c.main] = 14;
  return { base, alloc: { ero: 0, ugy: 0, ert: 0, kit: 0, akarat: 0, szer: 0 }, free: 0 };
}

/** Szintlépéskor: +1 fő stat, +1 Kitartás automatikusan, +4 szabad pont (06 3.11). */
function onLevelUp(char) {
  const c = CLASSES[char.class];
  char.stats.base[c.main] += 1;
  char.stats.base.kit += 1;
  char.stats.free += 4;
}

/** A gyűrűk két helyre mehetnek; minden más a saját slotjába. */
function equipSlotFor(item, gear) {
  if (item.slot === 'gyuru') return gear.gyuru1 ? (gear.gyuru2 ? 'gyuru1' : 'gyuru2') : 'gyuru1';
  return item.slot;
}

function canEquip(char, item) {
  const base = ITEMS.CONTENT.bases[item.base];
  if (!base) return 'ismeretlen';
  if (!ITEMS.usable(Object.assign({ id: item.base }, base), char.class)) return 'osztaly';
  if (item.ilvl > char.level + 3) return 'szint';
  return null;
}

/**
 * Minden harci érték a karakterből és a felszerelésből.
 * gear: { slot: item }, fatigue: Holdfáradtság halmok (−10% alapstat halmonként).
 */
function derive(char, gear, fatigue) {
  const cls = CLASSES[char.class];
  const s = {};
  const f = 1 - 0.1 * Math.min(3, fatigue || 0);
  for (const k of STATS) s[k] = (char.stats.base[k] + char.stats.alloc[k]) * f;
  const d = { hpFlat: 0, armor: 0, res: { tuz: 0, fagy: 0, vihar: 0, mereg: 0, hold: 0 }, resPct: { tuz: 0, fagy: 0, vihar: 0, mereg: 0, hold: 0 },
    krit: 0, kritseb: 0, gyors: 0, lopas: 0, forras: 0, lehul: 0, mozog: 0, blokk: 0, elem: { tuz: 0, fagy: 0, vihar: 0, mereg: 0, hold: 0 } };
  let weapon = null, shield = false;
  for (const slot of EQUIP_SLOTS) {
    const it = gear[slot];
    if (!it || it.dura <= 0) continue;    // 0 tartósságnál a tárgy hatástalan (07 3.4)
    const e = ITEMS.effective(it);
    if (e.stats.dmg) weapon = { dmg: e.stats.dmg, speed: e.stats.speed, hands: it.hands };
    if (e.stats.armor) d.armor += e.stats.armor;
    if (e.stats.block) { d.blokk += e.stats.block; shield = true; }
    if (e.stats.hp) d.hpFlat += e.stats.hp;
    if (e.stats.allstat) for (const k of STATS) s[k] += e.stats.allstat;
    for (const m of e.mods) {
      if (STATS.includes(m.stat)) s[m.stat] += m.val;
      else if (m.stat === 'hp') d.hpFlat += m.val;
      else if (m.stat === 'pancel') d.armor += m.val;
      else if (m.stat.startsWith('r_')) {
        const el = m.stat.slice(2);
        if (el === 'mind') for (const k in d.resPct) d.resPct[k] += m.val; else d.resPct[el] += m.val;
      } else if (m.stat.startsWith('el_')) d.elem[m.stat.slice(3)] += m.val;
      else if (m.stat in d) d[m.stat] += m.val;
    }
  }
  const L = char.level;
  const out = {
    stats: s,
    hpMax: Math.round(F.hpMax(L, s.kit, cls.hpMul) + d.hpFlat),
    armor: Math.round(d.armor + 0.6 * s.ero),
    res: {}, resPct: d.resPct,
    weapon: weapon || { dmg: [1, 3], speed: 1.0, hands: 1 },
    shield, block: Math.min(40, d.blokk),
    mainMul: F.statMul(s[cls.main]),
    haste: F.haste(s.ugy) + d.gyors / 100,
    cdr: Math.min(0.4, F.cdr(s.ert) + d.lehul / 100),
    critBonus: d.krit / 100,
    critMul: Math.min(2.5, 1.5 + d.kritseb / 100),
    luck: s.szer,
    lifesteal: d.lopas / 100,
    resGen: 1 + d.forras / 100,
    move: 4.5 * (1 + Math.min(0.15, d.mozog / 100)),
    statusRes: F.statusResist(s.akarat),
    elem: d.elem,
    threat: cls.threat
  };
  for (const k in d.res) out.res[k] = 0.5 * s.akarat;
  return out;
}

module.exports = { STATS, CLASSES, EQUIP_SLOTS, UNLOCK, newStats, onLevelUp, equipSlotFor, canEquip, derive };
