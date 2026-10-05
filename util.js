'use strict';
/* Közös segédfüggvények, amiket a szerver és mindkét játékmód használ. */
const crypto = require('crypto');

const now = () => Date.now();
const rid = (n = 16) => crypto.randomBytes(n).toString('hex');
const rnd = n => crypto.randomInt(n);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cleanName(raw) {
  return String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, 18);
}

function nameOf(lobby, pid) {
  const p = lobby.players.find(x => x.id === pid);
  return p ? p.name : '???';
}

/** Véletlen elem a tömbből (kriptográfiai forrásból). */
function pick(arr) {
  return arr.length ? arr[rnd(arr.length)] : null;
}

module.exports = { now, rid, rnd, clamp, shuffle, cleanName, nameOf, pick };
