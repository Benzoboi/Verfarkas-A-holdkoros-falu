'use strict';
/**
 * Determinisztikus véletlen a tárgygeneráláshoz (docs/rpg/07 2.2):
 *   mag      = első 8 bájt( SHA-256( titok | forrás | esemény | karakter | sorszám ) )
 *   rng(lép) = SplitMix64( mag XOR fnv1a32(lépés_neve) )
 * Minden lépés saját folyamot kap, így egy új lépés nem tolja el a többit.
 */
const crypto = require('crypto');

const M64 = (1n << 64n) - 1n;

function seedOf(...parts) {
  const h = crypto.createHash('sha256').update(parts.map(String).join('|')).digest();
  return h.readBigUInt64BE(0);
}

function fnv1a32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return BigInt(h);
}

/** Egy lépés saját véletlen-folyama. */
function stream(seed, step) {
  let x = (BigInt(seed) ^ fnv1a32(step)) & M64;
  const next64 = () => {
    x = (x + 0x9E3779B97F4A7C15n) & M64;
    let z = x;
    z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M64;
    z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M64;
    return z ^ (z >> 31n);
  };
  const r = {
    /** [0; 1) */
    next: () => Number(next64() >> 11n) / 9007199254740992,
    int: n => Math.floor(r.next() * n),
    pick: arr => arr[r.int(arr.length)],
    /** Súlyozott választás: list elemei, w(elem) a súly. */
    weighted(list, w) {
      let sum = 0;
      for (const e of list) sum += Math.max(0, w(e));
      if (sum <= 0) return null;
      let t = r.next() * sum;
      for (const e of list) { t -= Math.max(0, w(e)); if (t < 0) return e; }
      return list[list.length - 1];
    }
  };
  return r;
}

module.exports = { seedOf, stream };
