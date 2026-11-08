'use strict';
/**
 * Az RPG-falu jelenléte (/rpgw WebSocket): ki van a faluban, hol áll, merre néz, mi van a kezében, csevegés.
 * A harc és minden más a REST-végpontokon megy (rpg/index.js); itt csak a közös tér.
 * A minijátékos tábortól (hub.js) teljesen független.
 */
const SHOP = require('../public/falu/shop.js');

const T = 16, W = 28 * T, H = 22 * T;          // a falu mérete képpontban (public/rpg/rpg-camp.js W, H)
const SPAWN = { x: 4 * T, y: 11.6 * T };

function create(opts) {
  const RPG = opts.RPG;
  const users = new Map();          // uid → { uid, name, look, x, y, d, m, socks, lastMv }

  const send = (ws, m) => { if (ws.open) ws.send(JSON.stringify(m)); };
  const all = (m, except) => { const s = JSON.stringify(m); for (const u of users.values()) for (const ws of u.socks) if (ws !== except && ws.open) ws.send(s); };

  function rosterEntry(u) {
    const H0 = RPG.heroOf({ id: u.uid });
    return { uid: u.uid, name: u.name, look: SHOP.publicLook(u.look), x: Math.round(u.x), y: Math.round(u.y), d: u.d, m: u.m,
      level: H0 ? H0.char.level : 0, cls: H0 ? H0.char.class : null, gear: RPG.gearLook(u.uid) };
  }
  const roster = () => [...users.values()].map(rosterEntry);
  const refresh = () => all({ t: 'roster', users: roster() });

  function connect(ws, user) {
    let u = users.get(user.id);
    if (!u) { u = { uid: user.id, name: user.name, look: user.look || {}, x: SPAWN.x, y: SPAWN.y, d: 2, m: 0, socks: new Set(), lastMv: 0, lastSay: 0 }; users.set(user.id, u); }
    u.look = user.look || u.look;
    u.socks.add(ws);
    send(ws, { t: 'hello', me: user.id, x: Math.round(u.x), y: Math.round(u.y) });
    refresh();
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (!m) return;
      const now = Date.now();
      if (m.t === 'mv') {
        if (now - u.lastMv < 40) return;
        u.lastMv = now;
        u.x = Math.max(8, Math.min(W - 8, Number(m.x) || u.x)); u.y = Math.max(8, Math.min(H - 4, Number(m.y) || u.y));
        u.d = (Number(m.d) | 0) & 3; u.m = m.m ? 1 : 0;
        all({ t: 'mv', uid: u.uid, x: Math.round(u.x), y: Math.round(u.y), d: u.d, m: u.m }, ws);
      } else if (m.t === 'say') {
        const text = String(m.m || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        if (!text || now - u.lastSay < 800) return;
        u.lastSay = now;
        all({ t: 'say', uid: u.uid, n: u.name, m: text });
      }
    });
    ws.on('close', () => {
      u.socks.delete(ws);
      if (!u.socks.size) { users.delete(u.uid); refresh(); }
    });
  }

  // Felszerelés-csere után (rpg/index.js) mindenki látja az új fegyvert a kezedben.
  RPG.onGear(() => refresh());

  return { connect, refresh, _users: users };
}

module.exports = { create, W, H };
