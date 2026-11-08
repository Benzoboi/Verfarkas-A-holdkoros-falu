'use strict';
/**
 * Automatikus párbaj (docs/rpg/10 3.). A szerver egyben kiszámolja az egész harcot egy magból,
 * a kliens csak visszajátssza a naplót. Egy kör ≈ 3 mp-nyi harc a 09-es dokumentum DPS-görbéihez mérve.
 *
 * Harcos: { name, level, hpMax, cls?, hit: [min, max] (körönkénti nyers ütés), mainMul, armor, res{}, resPct{},
 *           critChance, critMul, block (0–1), dodge (0–1), haste (0–1), lifesteal, traits[], weak[], strong[], el }
 */
const F = require('../public/rpg/formulas.js');
const { stream } = require('./rng.js');

const ROUND_S = 3;          // egy kör ennyi másodpercnyi harcnak felel meg
const MAX_ROUNDS = 30;

/**
 * Osztályhangolás az automatikus harchoz: a páncélos-pajzsos osztály párbajban magától erősebb,
 * a törékeny sebzők több sebzést kapnak. Szimulációval beállítva (tests/rpg-sim.js, egyensúly-blokk).
 */
const CLASS_TUNE = {
  vasgyam: { dmg: 0.75, hp: 1.0 }, hajnalvadasz: { dmg: 1.2, hp: 1.0 }, garaboncias: { dmg: 1.35, hp: 1.0 },
  taltos: { dmg: 1.2, hp: 1.0 }, arnyjaro: { dmg: 1.2, hp: 1.0 }, holdkoros: { dmg: 1.05, hp: 1.0 }
};
/** Küldetés-szörny erőssége a 09-es alapgörbékhez képest (szimulációval hangolva, lásd fent). */
const QUEST_MOB = { hp: 3.0, dmg: 1.1 };
/** Kezdő könnyítés: az első szinteken a hősnek még nincs teljes felszerelése, ezért a szörny gyengébb;
 *  a 6. szinttől teljes erejű (szimulációval: csak kezdőfelszereléssel is a küldetések többsége nyerhető). */
function questMob(L) {
  const k = Math.min(1, 0.5 + 0.1 * (L - 1));
  return { hp: QUEST_MOB.hp * k, dmg: QUEST_MOB.dmg * k };
}

/** A hős harci értékei a karakterből (rpg/character.js derive kimenete). */
function fromHero(name, char, d) {
  const tune = CLASS_TUNE[char.class] || { dmg: 1, hp: 1 };
  return {
    name, level: char.level, cls: char.class, hpMax: Math.round(d.hpMax * tune.hp), mainMul: d.mainMul * tune.dmg,
    // Körönkénti ütés: a fegyver DPS-e × kör hossza + a szint lapos része (06 3.3)
    hit: [d.weapon.dmg[0] / d.weapon.speed * ROUND_S + 0.8 * char.level, d.weapon.dmg[1] / d.weapon.speed * ROUND_S + 0.8 * char.level],
    // A fegyver elemi módosítója ütésenként jár (07 2.4); körre vetítve a fegyver ütésidejével osztjuk.
    elem: Object.fromEntries(Object.entries(d.elem).map(([k, v]) => [k, v / d.weapon.speed])), armor: d.armor, res: d.res, resPct: d.resPct,
    critChance: (Ltarget) => F.critChance(d.luck, Ltarget, d.critBonus), critMul: d.critMul,
    block: d.shield ? Math.min(0.5, d.block / 100 + 0.1) : 0,
    dodge: Math.min(0.3, 0.25 * d.stats.ugy / (d.stats.ugy + 400) + (char.class === 'arnyjaro' ? 0.12 : 0)),
    haste: Math.min(0.4, d.haste), lifesteal: d.lifesteal || 0, traits: [], weak: [], strong: []
  };
}

/** Szörny harci értékei a 09-es képletekből. mult: küldetés-szörny erőssége. */
function fromMob(name, def, level, mult) {
  const st = F.mobStats(def, level, 1);
  const hpMul = (mult && mult.hp) || 1, dmgMul = (mult && mult.dmg) || 1;
  const per = st.dps * ROUND_S * dmgMul;
  const resPct = {};
  return {
    name, level, mob: def.key, hpMax: Math.round(st.hp * hpMul), mainMul: 1, hit: [per * 0.9, per * 1.1], elem: {}, el: def.element || 'fiz',
    armor: st.armor, res: st.res, resPct, critChance: () => 0.05, critMul: 1.5, block: (def.traits || []).includes('pajzsos') ? 0.25 : 0,
    dodge: def.arch === 'orvtamado' || def.arch === 'raj' ? 0.12 : 0, haste: def.arch === 'raj' ? 0.2 : 0, lifesteal: 0,
    traits: def.traits || [], weak: def.weak || [], strong: def.strong || []
  };
}

/* ------------------------------------------------------------ osztályképességek */
/* Körönként automatikusan elsülő hatások. A számok saját tervezésűek (06 3. osztályleírásaiból egyszerűsítve). */
const CLASS_SKILL = {
  vasgyam:      { every: 3, kind: 'stun', mul: 0.9, id: 'pajzsdofes' },        // ütés + a célpont kihagy egy kört
  hajnalvadasz: { every: 3, kind: 'pierce', mul: 1.4, pen: 0.15, id: 'ezusthegy', first: true },
  garaboncias:  { every: 3, kind: 'storm', mul: 1.6, id: 'villamcsapas' },     // vihar-sebzés, ellenállás ellen
  taltos:       { every: 4, kind: 'heal', pct: 0.18, id: 'gyogyito_dob' },
  arnyjaro:     { every: 0, kind: 'opener', mul: 2.0, id: 'hatbaszuras' },      // az első ütés biztos kritikus ×2
  holdkoros:    { every: 0, kind: 'frenzy', below: 0.5, dmg: 0.4, steal: 0.1, id: 'szornyalak' }
};

/**
 * Lejátssza a párbajt. Visszaad: { win: true/false (az A fél nyert-e), rounds, log: [...], hpA, hpB }
 * A napló eseményei: { r, a: 'A'|'B' (támadó), t: 'hit'|'miss'|'block'|'crit'|'heal'|'stun'|'skill', v, hp: [hpA, hpB] }
 */
function duel(A, B, seed) {
  const r = stream(seed, 'harc');
  const S = [A, B].map(x => ({ x, hp: x.hpMax, stunned: false, frenzy: false, opened: false }));
  const log = [];
  // A nagyobb Ügyességű (itt: kitérés + gyorsaság) kezd; egyenlőségnél a hős (A), a Hajnalvadász mindig.
  const skA = CLASS_SKILL[A.cls], skB = CLASS_SKILL[B.cls];
  let first = (skA && skA.first) ? 0 : (skB && skB.first) ? 1 : (B.dodge + B.haste > A.dodge + A.haste ? 1 : 0);
  let round = 0;
  const side = i => (i === 0 ? 'A' : 'B');

  function strike(ai, opt) {
    const att = S[ai], def = S[1 - ai], a = att.x, d = def.x;
    const sk = CLASS_SKILL[a.cls];
    if (r.next() < d.dodge && !(opt && opt.sure)) { log.push({ r: round, a: side(ai), t: 'miss', hp: [S[0].hp, S[1].hp] }); return; }
    let raw = (a.hit[0] + r.next() * (a.hit[1] - a.hit[0])) * a.mainMul * ((opt && opt.mul) || 1);
    if (att.frenzy) raw *= 1 + sk.dmg;
    let crit = (opt && opt.crit) || r.next() < a.critChance(d.level);
    if (crit) raw *= a.critMul;
    let dmg;
    const el = (opt && opt.el) || a.el || 'fiz';
    if (el === 'fiz') {
      let armor = d.armor * (1 - ((opt && opt.pen) || 0));
      dmg = raw * (1 - F.armorRed(armor, a.level));
      if (d.traits.includes('testetlen')) dmg *= 0.7;
    } else {
      dmg = raw * (1 - Math.min(0.7, F.resRed(d.res[el] || 0, a.level) + ((d.resPct && d.resPct[el]) || 0) / 100));
    }
    // Fegyver elemi módosítói (07 2.4): külön, a saját ellenállás ellen
    for (const e of F.ELEMENTS) {
      const v = a.elem && a.elem[e];
      if (!v) continue;
      let x = v * ROUND_S * a.mainMul * (crit ? a.critMul : 1) * (1 - F.resRed(d.res[e] || 0, a.level));
      if (e === 'hold' && (d.traits.includes('testetlen') || d.traits.includes('holt'))) x *= 1.25;
      dmg += x;
    }
    dmg *= F.levelMul(a.level, d.level);
    let blocked = false;
    if (!(opt && opt.unblockable) && r.next() < d.block) { dmg *= 0.4; blocked = true; }
    dmg = Math.max(1, Math.round(dmg));
    def.hp -= dmg;
    if (a.lifesteal || att.frenzy) att.hp = Math.min(a.hpMax, att.hp + Math.round(dmg * ((a.lifesteal || 0) + (att.frenzy ? sk.steal : 0))));
    log.push({ r: round, a: side(ai), t: blocked ? 'block' : crit ? 'crit' : 'hit', v: dmg, s: opt && opt.id, hp: [Math.max(0, S[0].hp), Math.max(0, S[1].hp)] });
    if (opt && opt.stun && def.hp > 0) { def.stunned = true; log.push({ r: round, a: side(ai), t: 'stun', hp: [S[0].hp, S[1].hp] }); }
  }

  function act(ai) {
    const me = S[ai], foe = S[1 - ai];
    if (me.hp <= 0 || foe.hp <= 0) return;
    if (me.stunned) { me.stunned = false; log.push({ r: round, a: side(ai), t: 'stunned', hp: [S[0].hp, S[1].hp] }); return; }
    const sk = CLASS_SKILL[me.x.cls];
    if (sk && sk.kind === 'frenzy' && !me.frenzy && me.hp < me.x.hpMax * sk.below) { me.frenzy = true; log.push({ r: round, a: side(ai), t: 'skill', s: sk.id, hp: [S[0].hp, S[1].hp] }); }
    if (sk && sk.kind === 'opener' && !me.opened) { me.opened = true; strike(ai, { mul: sk.mul, crit: true, sure: true, id: sk.id }); }
    else if (sk && sk.every && round % sk.every === sk.every - 1) {
      if (sk.kind === 'heal') {
        const v = Math.round(me.x.hpMax * sk.pct);
        me.hp = Math.min(me.x.hpMax, me.hp + v);
        log.push({ r: round, a: side(ai), t: 'heal', v, s: sk.id, hp: [S[0].hp, S[1].hp] });
        strike(ai);
      } else if (sk.kind === 'stun') strike(ai, { mul: sk.mul, stun: true, id: sk.id });
      else if (sk.kind === 'pierce') strike(ai, { mul: sk.mul, pen: sk.pen, id: sk.id });
      else if (sk.kind === 'storm') strike(ai, { mul: sk.mul, el: 'vihar', unblockable: true, id: sk.id });
    } else strike(ai);
    // Gyorsaság: esély egy plusz ütésre
    if (foe.hp > 0 && r.next() < me.x.haste) strike(ai);
  }

  while (round < MAX_ROUNDS && S[0].hp > 0 && S[1].hp > 0) {
    act(first); act(1 - first);
    round++;
  }
  // 30 kör után az nyer, akinek arányaiban több élete maradt
  const win = S[1].hp <= 0 ? true : S[0].hp <= 0 ? false : S[0].hp / A.hpMax >= S[1].hp / B.hpMax;
  return { win, rounds: round, log, hpA: Math.max(0, S[0].hp), hpB: Math.max(0, S[1].hp), maxA: A.hpMax, maxB: B.hpMax };
}

module.exports = { duel, fromHero, fromMob, CLASS_SKILL, CLASS_TUNE, QUEST_MOB, questMob, ROUND_S, MAX_ROUNDS };
