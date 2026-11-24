/* Csendes éj 3D (prototípus): ugyanaz a szoba és szerver, mint a 2D-s jatek.html-é, csak a megjelenítés
   és az irányítás más — Three.js, harmadik személyű kamera a karakter mögött és fölött.
   A szerver a régi: pozíció (mv), akció (act), fegyver (key Q, fire), pillanatkép (s). */
import * as THREE from '../vendor/three.module.min.js';
import { T, buildHouse, makeFigure, makeGift } from './world3d.js';

const F = window.FALU, ROLES = window.FALU_ROLES.ROLES;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SESSION_KEY = 'falu-session';
const SEND_MS = 50;

const S = { myId: null, phase: 'lobby', host: null, settings: {}, roster: [], role: null, alive: true, coins: null, gun: null, gear: null, hold: null, clock: null };
let ws = null, timeOffset = 0, session = null;
const serverNow = () => Date.now() + timeOffset;

/* ------------------------------------------------------------------ Three.js */

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07060c);
scene.fog = new THREE.Fog(0x07060c, 14, 30);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
scene.add(new THREE.HemisphereLight(0xffe8c8, 0x2a1a10, 0.55));
const moon = new THREE.DirectionalLight(0x9ab0ff, 0.35);
moon.position.set(-10, 20, -6); scene.add(moon);
const myLight = new THREE.PointLight(0xffd8a0, 4, 7, 1.5);   // a lámpásod: a közelben mindig látsz
scene.add(myLight);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

let house = null, mapKey = null;
function buildWorld(key) {
  if (key === mapKey) return;
  mapKey = key;
  F.select(key, S.settings.houses, true);
  if (house) scene.remove(house.group);
  house = buildHouse(scene, F);
}

/* ------------------------------------------------------------------ szereplők */

const ents = new Map();   // id → { fig, x, z, tx, tz, dir, moving, flags, label, seen }
const me = { x: 0, y: 0, dir: 0, moving: false, ready: false, sent: '', sentAt: 0, yaw: Math.PI };   // háttal a kamerának
const labels = $('labels');

function lookOf(id) { const p = S.roster.find(r => r.id === id); return p ? p.look : null; }
function nameOf(id) { const p = S.roster.find(r => r.id === id); return p ? p.name : ''; }

function entOf(id) {
  let e = ents.get(id);
  if (e) return e;
  const anon = id.includes(':');
  const fig = makeFigure(anon ? {} : lookOf(id));
  scene.add(fig.root);
  const label = document.createElement('div');
  label.className = 'label' + (id === S.myId ? ' me' : '');
  label.textContent = anon ? (id[0] === 'w' ? 'Gonosz Télapó' : '') : nameOf(id);
  labels.appendChild(label);
  e = { fig, x: 0, z: 0, tx: 0, tz: 0, dir: 0, moving: false, flags: 0, label, seen: false, yaw: 0 };
  ents.set(id, e);
  return e;
}
function dropEnt(id) {
  const e = ents.get(id);
  if (!e) return;
  scene.remove(e.fig.root); e.label.remove(); ents.delete(id);
}
/** Ha új a névsor (kinézet, név), a figurák újraépülnek. */
function refreshRoster() {
  for (const id of [...ents.keys()]) if (!id.includes(':')) dropEnt(id);
}

const DIR_YAW = [0, -Math.PI / 2, Math.PI / 2, Math.PI];   // le, balra, jobbra, fel → merre néz a figura (a +z „lefelé”)

function applyPositions(list, initial) {
  const seen = new Set();
  for (const [id, x, y, dir, moving, flags] of list) {
    const e = entOf(id);
    seen.add(id);
    e.flags = flags || 0;
    if (id === S.myId) {
      if (initial || !me.ready) { me.x = x; me.y = y; me.dir = dir; me.ready = true; }
      continue;
    }
    if (!e.seen) { e.x = x / T; e.z = y / T; }
    e.tx = x / T; e.tz = y / T; e.dir = dir; e.moving = !!moving; e.seen = true;
  }
  for (const [id, e] of ents) {
    if (id === S.myId || seen.has(id)) continue;
    e.seen = false;
    if (id.includes(':')) dropEnt(id);
  }
}

/* ------------------------------------------------------------------ ajándékok */

const gifts = new Map();
function drawGifts() {
  const want = new Map(((S.coins && S.coins.list) || []).map(([id, x, y, look]) => [id, [x, y, look]]));
  for (const [id, g] of gifts) if (!want.has(id)) { scene.remove(g); gifts.delete(id); }
  for (const [id, [x, y, look]] of want) {
    if (gifts.has(id)) continue;
    const g = makeGift(look);
    g.position.set(x / T, 0, y / T); g.userData.id = id;
    scene.add(g); gifts.set(id, g);
  }
}

/* ------------------------------------------------------------------ effektek */

const parts = [];
function burst(x, z, y, colors, n, speed, life) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random());
    parts.push({ m, vx: Math.cos(a) * s, vy: 2 + Math.random() * 3, vz: Math.sin(a) * s, life, age: 0 });
    scene.add(m);
  }
}
const flying = [];
function onFx(m) {
  const x = m.x / T, z = m.y / T;
  if (m.kind === 'gift') burst(x, z, 0.4, [0xd0303a, 0x2f7a4a, 0xe8c860, 0xffffff], 22, 2.5, 900);
  else if (m.kind === 'giftBoom') { burst(x, z, 0.5, [0xffd25a, 0xff8a2a, 0x555555], 34, 4, 800); shake = 0.25; }
  else if (m.kind === 'snowball' || m.kind === 'shot') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(m.kind === 'shot' ? 0.05 : 0.1, 8, 6), new THREE.MeshBasicMaterial({ color: m.kind === 'shot' ? 0xffe070 : 0xffffff }));
    ball.position.set(x, 1.0, (m.y + 7) / T);
    scene.add(ball);
    flying.push({ m: ball, from: new THREE.Vector3(x, 1.0, (m.y + 7) / T), to: new THREE.Vector3(m.tx / T, 1.0, (m.ty + 7) / T), t0: performance.now(), dur: m.kind === 'shot' ? 90 : 260, snow: m.kind === 'snowball' });
  } else if (m.kind === 'attack') { burst(x, z, 0.9, [0x8a0d0d, 0xb01a1a], 26, 2.5, 900); if (m.victim === S.myId) shake = 0.4; }
  else if (m.kind === 'stab') burst(x, z, 0.9, [0xffffff, 0xaee8ff], 16, 2, 500);
  else if (m.kind === 'talisman') burst(x, z, 0.9, m.ok ? [0xfff2a0, 0xffffff] : [0x777777], 18, 2, 700);
}
let shake = 0;

/* ------------------------------------------------------------------ felület */

function toast(text) {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = text;
  $('toasts').prepend(d);
  setTimeout(() => d.remove(), 5000);
  while ($('toasts').children.length > 5) $('toasts').lastChild.remove();
}
function status(t) { $('status').hidden = !t; $('status').textContent = t || ''; }

function renderLobby() {
  const inLobby = S.phase === 'lobby';
  $('lobby').hidden = !inLobby;
  if (!inLobby) return;
  $('players').innerHTML = S.roster.map(p => '<li>' + (p.host ? '👑 ' : '') + esc(p.name) + (p.id === S.myId ? ' <span class="muted">(te)</span>' : '') + '</li>').join('');
  const host = S.host === S.myId;
  $('hostTools').hidden = !host;
  const xmas = S.settings.variant === 'xmas';
  $('lobbyNote').textContent = !host ? 'A szobagazda indítja a játékot.' : !xmas ? 'A szoba átáll Csendes éj módra…' : S.err || 'Indulhat!';
  $('start').disabled = !xmas || !!S.err;
}

function renderHud() {
  const c = S.coins && S.coins.gifts ? S.coins : null;
  $('gifts').hidden = !(c && S.phase === 'play');
  if (c) $('gifts').innerHTML = '🎁 <b>' + c.opened + ' / ' + c.goal + '</b> kibontva';
  const role = S.role && ROLES[S.role.role];
  $('roleChip').hidden = !role || S.phase !== 'play';
  if (role) $('roleChip').textContent = role.emoji + ' ' + role.name;
  const inv = [];
  const G = (S.gear && S.gear.gear) || {};
  if (S.gun && S.gun.mine) inv.push('<span class="' + (S.gun.drawn ? 'on' : '') + '">🔫 Diótörő puskája [Q]</span>');
  if (G.arrow > 0) inv.push('<span class="' + (S.gear.bow ? 'on' : '') + '">❄️ ' + G.arrow + ' hógolyó [Q]</span>');
  if (G.knife > 0) inv.push('<span>🧊 jégcsap [E]</span>');
  if (G.talisman > 0) inv.push('<span>👼 őrangyal</span>');
  $('inv').innerHTML = S.phase === 'play' && S.alive ? inv.join('') : '';
}

function renderClock() {
  const c = S.clock;
  if (S.phase === 'lobby' || !c) { $('clock').textContent = S.phase === 'lobby' ? 'Előszoba' : 'Vége'; return; }
  const left = Math.max(0, Math.ceil((c.end - serverNow()) / 1000));
  $('clock').textContent = '🎄 ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + ' múlva éjfél';
}
setInterval(renderClock, 500);

$('addBot').onclick = () => sendMsg({ t: 'bot', op: 'add' });
$('delBot').onclick = () => sendMsg({ t: 'bot', op: 'remove' });
$('start').onclick = () => sendMsg({ t: 'start' });
$('rcClose').onclick = () => { $('roleCard').hidden = true; };
$('again').onclick = () => { sendMsg({ t: 'toLobby' }); $('over').hidden = true; };

/* ------------------------------------------------------------------ hálózat */

function sendMsg(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

function onMessage(m) {
  switch (m.t) {
    case 'hello':
      S.myId = m.you; timeOffset = m.now - Date.now(); S.clock = m.clock;
      $('roomCode').textContent = m.code;
      S.roster = m.players; refreshRoster();
      applyPositions(m.pos, true);
      break;
    case 'roster': S.roster = m.players; refreshRoster(); renderLobby(); break;
    case 'lobby':
      S.phase = m.phase; S.host = m.host; S.settings = m.settings; S.err = m.err;
      buildWorld(m.settings.map || 'haz');   // a 3D-s ház bármelyik vadászpályából felépül, de a Csendes éjé a családi ház
      if ((m.settings.variant !== 'xmas' || m.settings.map !== 'haz') && m.host === S.myId && m.phase === 'lobby') sendMsg({ t: 'opts', variant: 'xmas', map: 'haz' });
      renderLobby(); renderHud();
      break;
    case 'role': {
      S.role = m.role ? m : null;
      const r = S.role && ROLES[S.role.role];
      if (r) {
        $('rcEmoji').textContent = r.emoji; $('rcName').textContent = r.name;
        $('rcShort').textContent = r.short; $('rcHow').textContent = r.how;
        $('roleCard').hidden = false;
      }
      renderHud();
      break;
    }
    case 'started': S.alive = true; S.phase = 'play'; $('over').hidden = true; renderLobby(); toast('🎄 Elkezdődött a Csendes éj!'); break;
    case 'reset': S.phase = 'lobby'; S.coins = null; S.gun = null; S.gear = null; drawGifts(); renderLobby(); renderHud(); break;
    case 's': applyPositions(m.p, false); break;
    case 'fix': me.x = m.x; me.y = m.y; break;
    case 'time': S.clock = m.clock; timeOffset = m.now - Date.now(); break;
    case 'toast': case 'flash': toast(m.text); break;
    case 'noise': toast(m.text + ' ' + m.place + '!'); break;
    case 'coins': S.coins = m; drawGifts(); renderHud(); break;
    case 'gun': S.gun = m; renderHud(); break;
    case 'gear': S.gear = m; renderHud(); break;
    case 'hint': {
      for (const k of ['E', 'R']) {
        const el = $('hint' + k);
        el.hidden = !m[k] || !S.alive; el.classList.toggle('off', !m[k + 'on']);
        el.querySelector('span').textContent = m[k] || '';
      }
      break;
    }
    case 'hold':
      S.hold = m.end ? null : { label: m.label, ms: m.ms, start: performance.now() };
      $('hold').hidden = !S.hold;
      if (S.hold) $('holdLabel').textContent = m.label + '…';
      break;
    case 'fx': onFx(m); break;
    case 'dead': S.alive = false; toast('👻 Meghaltál — szellemként nézheted tovább.'); renderHud(); break;
    case 'over': {
      S.phase = 'over';
      $('ovHead').textContent = m.result.headline; $('ovExplain').textContent = m.result.explain;
      $('ovList').innerHTML = m.roles.map(r => { const R = ROLES[r.role]; return '<li class="' + (r.won ? 'won' : '') + '">' + (R ? R.emoji + ' ' : '') + esc(nameOf(r.id)) + ' — ' + (R ? R.name : '') + '</li>'; }).join('');
      $('again').hidden = S.host !== S.myId;
      $('over').hidden = false;
      break;
    }
  }
}

async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Hiba');
  return j;
}

function connect() {
  const q = new URLSearchParams({ code: session.code, pid: session.pid, token: session.token });
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?' + q);
  ws.onopen = () => status(null);
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } onMessage(m); };
  ws.onclose = e => {
    ws = null;
    if (e.code === 4000) { status('Ezt a játékost egy másik lapon nyitottad meg.'); return; }
    status('Megszakadt a kapcsolat — újracsatlakozás…');
    setTimeout(connect, 1500);
  };
}

(async () => {
  const code = new URLSearchParams(location.search).get('k');
  $('to2d').href = 'jatek.html' + (code ? '?k=' + code : '');
  if (!code) { status('Nincs szobakód. Nyiss szobát a fogadóban, és a címhez írd: 3d.html?k=KÓD'); return; }
  status('Csatlakozás…');
  try {
    const r = await api('/api/join', { code });
    session = { code: r.code, pid: r.pid, token: r.token };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    connect();
  } catch (e) {
    if (/Jelentkezz be/.test(e.message)) { location.href = '/falu/?k=' + encodeURIComponent(code); return; }
    status(e.message);
  }
})();

/* ------------------------------------------------------------------ irányítás */

if (/[?&]debug=1/.test(location.search)) window.X3D = { S, me, camera, scene };
const keys = new Set();
let camYaw = 0, camDist = 9, dragging = false, lastMx = 0;
const typing = () => document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
addEventListener('keydown', e => {
  if (typing()) return;
  const k = e.code;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) { keys.add(k); e.preventDefault(); }
  if (e.repeat) return;
  if (k === 'KeyE' || k === 'KeyR') sendMsg({ t: 'act', k: k === 'KeyE' ? 'E' : 'R', on: true });
  if (k === 'KeyQ') sendMsg({ t: 'key', k: 'Q' });
  if (k === 'KeyF') sendMsg({ t: 'key', k: 'F' });
});
addEventListener('keyup', e => {
  keys.delete(e.code);
  if (e.code === 'KeyE' || e.code === 'KeyR') sendMsg({ t: 'act', k: e.code === 'KeyE' ? 'E' : 'R', on: false });
});
addEventListener('blur', () => { keys.clear(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (e.button === 2) { dragging = true; lastMx = e.clientX; return; }
  if (e.button === 0) fireAt(e.clientX, e.clientY);
});
addEventListener('mouseup', e => { if (e.button === 2) dragging = false; });
addEventListener('mousemove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (dragging) { camYaw -= (e.clientX - lastMx) * 0.006; lastMx = e.clientX; }
});
canvas.addEventListener('wheel', e => { camDist = Math.max(5, Math.min(16, camDist + Math.sign(e.deltaY) * 0.8)); e.preventDefault(); }, { passive: false });
const mouse = { x: 0, y: 0 };

/** Az egér alatti padlópont (a célzáshoz): sugár a kamerából a padló síkjára. */
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
function groundAt(cx, cy) {
  ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const p = new THREE.Vector3();
  return ray.ray.intersectPlane(ground, p) ? p : null;
}
function armed() { return S.phase === 'play' && S.alive && ((S.gun && S.gun.mine && S.gun.drawn) || (S.gear && S.gear.bow)); }
function fireAt(cx, cy) {
  if (!armed()) return;
  const p = groundAt(cx, cy);
  if (!p) return;
  const a = Math.atan2(p.z * T - (me.y - 7), p.x * T - me.x);
  me.aim = a;
  sendMsg({ t: 'fire', a: +a.toFixed(3) });
}

/* ------------------------------------------------------------------ fő ciklus */

const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime, time = performance.now();
  if (!house) { renderer.render(scene, camera); return; }

  // Saját mozgás: WASD a kamera irányához képest, ütközés a 2D-s világ szabályaival (F.move)
  const self = ents.get(S.myId);
  const stunned = self && (self.flags & 32);
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  let iz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  if (S.hold || stunned || !me.ready) ix = iz = 0;
  const len = Math.hypot(ix, iz);
  me.moving = len > 0;
  if (me.moving) {
    // A kamera előre-iránya a világban: a „fel” (−z) a kamera yaw-jával elforgatva.
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const vx = (rx * ix - fx * iz) / len, vz = (rz * ix - fz * iz) / len;
    const form = self && (self.flags & 1);
    const sp = F.SPEED * (form ? 1.35 : 1);
    [me.x, me.y] = F.move(me.x, me.y, vx * sp * dt, vz * sp * dt);
    me.dir = Math.abs(vx) > Math.abs(vz) ? (vx < 0 ? 1 : 2) : (vz < 0 ? 3 : 0);
    me.yaw = Math.atan2(vx, vz);
  }
  if (S.myId) {
    const pos = { x: +me.x.toFixed(1), y: +me.y.toFixed(1), d: me.dir, m: me.moving ? 1 : 0 };
    if (armed() && me.aim != null) pos.a = +me.aim.toFixed(2);
    const st = pos.x + ',' + pos.y + ',' + pos.d + ',' + pos.m;
    if (me.ready && time - me.sentAt >= SEND_MS && (st !== me.sent || time - me.sentAt > 1000)) { sendMsg(Object.assign({ t: 'mv' }, pos)); me.sent = st; me.sentAt = time; }
  }

  // Figurák
  for (const [id, e] of ents) {
    const mine = id === S.myId;
    if (mine) { e.x = me.x / T; e.z = me.y / T; e.moving = me.moving; e.seen = me.ready; if (me.yaw != null) e.yaw = me.yaw; }
    else {
      e.x += (e.tx - e.x) * Math.min(1, dt * 12); e.z += (e.tz - e.z) * Math.min(1, dt * 12);
      const want = DIR_YAW[e.dir | 0];
      e.yaw += Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw)) * Math.min(1, dt * 10);
    }
    const ghost = !!(e.flags & 4);
    e.fig.root.visible = e.seen && (!ghost || !S.alive || mine);
    e.fig.root.position.x = e.x; e.fig.root.position.z = e.z;
    e.fig.root.rotation.y = e.yaw;
    e.fig.pose(t + (id.length % 7), e.moving, !!(e.flags & 1));
    e.fig.root.traverse(o => { if (o.material && !Array.isArray(o.material)) { o.material.transparent = ghost; o.material.opacity = ghost ? 0.4 : 1; } });
    // Átváltozás közben (flags 8) remeg
    if (e.flags & 8) e.fig.root.position.x += Math.sin(t * 60) * 0.03;
    // név a fej fölött
    tmp.set(e.x, (e.flags & 1) ? 2.1 : 1.6, e.z).project(camera);
    const vis = e.fig.root.visible && tmp.z < 1;
    e.label.style.display = vis ? '' : 'none';
    if (vis) { e.label.style.left = ((tmp.x + 1) / 2 * innerWidth) + 'px'; e.label.style.top = ((1 - tmp.y) / 2 * innerHeight) + 'px'; e.label.classList.toggle('ghost', ghost); }
  }

  // Ajándékok bólogatnak
  for (const g of gifts.values()) g.rotation.y = Math.sin(t * 1.5 + g.userData.id) * 0.25;

  // Részecskék, repülő hógolyók és golyók
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.age += dt * 1000; p.vy -= 9 * dt;
    p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.03, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
    if (p.age > p.life) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i], k = Math.min(1, (time - f.t0) / f.dur);
    f.m.position.lerpVectors(f.from, f.to, k);
    if (k >= 1) { scene.remove(f.m); flying.splice(i, 1); if (f.snow) burst(f.to.x, f.to.z, 1, [0xffffff, 0xdfeaf6], 14, 1.6, 600); }
  }

  // Kamera: a karakter mögött és fölött (kb. 55°), a falak a kamera és a karakter között lesüllyednek
  let px = me.x / T, pz = me.y / T;
  if (window.X3D && X3D.look) [px, pz] = X3D.look;   // fejlesztéshez (?debug=1): a kamera máshova néz
  const pitch = 0.95;
  camera.position.set(px + Math.sin(camYaw) * Math.cos(pitch) * camDist, Math.sin(pitch) * camDist + 0.5, pz + Math.cos(camYaw) * Math.cos(pitch) * camDist);
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt); }
  camera.lookAt(px, 0.9, pz);
  myLight.position.set(px, 2.2, pz);
  house.cutaway(camera, px, pz);
  house.animate(t);

  if (S.hold) $('holdFill').style.width = Math.min(100, (time - S.hold.start) / S.hold.ms * 100) + '%';
  renderer.render(scene, camera);
}
frame();
