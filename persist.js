'use strict';
/**
 * A szobák mentése lemezre, hogy egy újraindítás ne vesse el a futó játékokat.
 *
 * A szerver pár másodpercenként és leálláskor kiírja az összes szobát egy
 * JSON-fájlba (atomikusan: előbb ideiglenes fájlba, aztán átnevezi). Induláskor
 * visszatölti őket. Az élő kapcsolatok (SSE, WebSocket) nem menthetők: azokat
 * üresen állítjuk vissza, a böngészők pedig maguktól újracsatlakoznak — a
 * munkamenet-tokenek a mentésben vannak, így mindenki ugyanoda tér vissza.
 */
const fs = require('fs');
const path = require('path');

const VERSION = 1;
// Ezek élő objektumok (kapcsolatok, folyamatban lévő mozdulatok): nem kerülnek a fájlba.
const SKIP = new Set(['clients', 'sockets', 'hold']);

function replacer(key, value) {
  if (SKIP.has(key)) return undefined;
  if (value instanceof Set) return { $set: [...value] };
  if (value instanceof Map) return { $map: [...value] };
  return value;
}

function reviver(key, value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if (Array.isArray(value.$set) && Object.keys(value).length === 1) return new Set(value.$set);
    if (Array.isArray(value.$map) && Object.keys(value).length === 1) return new Map(value.$map);
  }
  return value;
}

function create({ file, lobbies, modeOf, log }) {
  const dir = path.dirname(file);
  let lastJson = '';

  function save() {
    const data = { version: VERSION, savedAt: Date.now(), lobbies: [...lobbies.values()] };
    let json;
    try {
      json = JSON.stringify(data, replacer);
    } catch (e) {
      log('⚠️  A mentés nem sikerült: ' + e.message);
      return;
    }
    // A savedAt mindig változik; csak akkor írunk, ha maguk a szobák változtak.
    const body = json.slice(json.indexOf('"lobbies"'));
    if (body === lastJson) return;
    lastJson = body;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, json);
      fs.renameSync(tmp, file);
    } catch (e) {
      log('⚠️  A mentés nem sikerült: ' + e.message);
    }
  }

  /** Visszatölti a mentett szobákat; a leállás alatt eltelt idővel eltolja az időzítőket. */
  function load() {
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch (e) { return 0; }
    let data;
    try {
      data = JSON.parse(raw, reviver);
    } catch (e) {
      const bad = file + '.hibas-' + Date.now();
      try { fs.renameSync(file, bad); } catch (e2) { /* mindegy */ }
      log('⚠️  A mentés sérült, félretettem: ' + bad);
      return 0;
    }
    if (!data || data.version !== VERSION || !Array.isArray(data.lobbies)) return 0;
    const delta = Math.max(0, Date.now() - (data.savedAt || Date.now()));
    let n = 0;
    for (const lobby of data.lobbies) {
      if (!lobby || !lobby.code || !Array.isArray(lobby.players)) continue;
      lobby.clients = [];
      for (const p of lobby.players) p.connected = false;
      lobby.touched = Date.now();
      // Közös időzítők (klasszikus mód): határidő és az éjszakai lépések kezdete.
      if (lobby.deadline) lobby.deadline += delta;
      if (Array.isArray(lobby.steps)) for (const st of lobby.steps) if (st && st.startedAt) st.startedAt += delta;
      const mode = modeOf(lobby);
      if (!mode) continue;
      if (mode.restore) mode.restore(lobby, delta);
      lobbies.set(lobby.code, lobby);
      n++;
    }
    return n;
  }

  return { save, load };
}

module.exports = { create, replacer, reviver };
