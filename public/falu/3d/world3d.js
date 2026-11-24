/* Csendes éj 3D: a ház felépítése a 2D-s alaprajzból (world.js), és a figurák.
   Egy csempe = 1 egység; a szerver képpontjai (x, y) a 3D-ben (x / 16, z = y / 16). */
import * as THREE from '../vendor/three.module.min.js';

export const T = 16;
export const WALL_H = 1.7;

/* ------------------------------------------------------------ textúrák (kódból rajzolva) */

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

/** Tölgy parketta (a nappaliban világosabb). */
const parquetTex = light => canvasTex(32, 32, (g) => {
  const pal = light ? ['#b07a48', '#9c6a3c', '#c48c56', '#7e5430'] : ['#8a5a34', '#784c2a', '#9c6a3e', '#5e3b20'];
  g.fillStyle = pal[0]; g.fillRect(0, 0, 32, 32);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) {
    const x = c * 12 + (r % 2 ? 6 : 0) - 6, y = r * 4, sh = hash(c, r, 3);
    g.fillStyle = sh < 0.3 ? pal[1] : sh > 0.75 ? pal[2] : pal[0]; g.fillRect(x, y, 12, 3);
    g.fillStyle = pal[3]; g.fillRect(x, y + 3, 12, 1); g.fillRect(x, y, 1, 3);
  }
}, true);

/** Krémszínű tapéta piros csíkkal, alul lambéria. */
const wallpaperTex = () => canvasTex(16, 32, (g) => {
  g.fillStyle = '#e6d5ae'; g.fillRect(0, 0, 16, 32);
  g.fillStyle = '#c4574a'; for (let x = 1; x < 16; x += 4) g.fillRect(x, 0, 1, 22);
  g.fillStyle = '#6a4426'; g.fillRect(0, 22, 16, 10);
  g.fillStyle = '#8a5a34'; g.fillRect(0, 22, 16, 1);
  g.fillStyle = '#4a2e1a'; g.fillRect(0, 31, 16, 1);
}, true);

const carpetTex = () => canvasTex(16, 16, (g) => {
  g.fillStyle = '#741424'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#8e2032'; for (let y = 1; y < 16; y += 4) for (let x = 1; x < 16; x += 4) g.fillRect(x + 1, y, 1, 3), g.fillRect(x, y + 1, 3, 1);
  g.fillStyle = '#c9a23a'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1);
}, true);

const bookTex = () => canvasTex(16, 16, (g) => {
  g.fillStyle = '#4a2e1a'; g.fillRect(0, 0, 16, 16);
  const cols = ['#b0141e', '#2f7a4a', '#3e6ab0', '#c9a23a', '#6a3a8a'];
  for (let r = 0; r < 3; r++) for (let x = 1; x < 15; x += 2) { g.fillStyle = cols[(x + r * 3) % 5]; g.fillRect(x, 1 + r * 5, 2, 4); }
});

const brickTex = () => canvasTex(16, 16, (g) => {
  g.fillStyle = '#8e3b2e'; g.fillRect(0, 0, 16, 16);
  g.fillStyle = '#a64a3a'; for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 * 4; x < 16; x += 8) g.fillRect(x, y, 7, 3);
});

/** Arc a fej elejére: szem, száj (a Télapónak izzó vörös szem és vigyor). */
const faceTex = (skin, evil) => canvasTex(8, 8, (g) => {
  g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
  g.fillStyle = evil ? '#ff2a1a' : '#1c1418'; g.fillRect(1, 3, 2, 1); g.fillRect(5, 3, 2, 1);
  g.fillStyle = evil ? '#3a0a0a' : '#8a4a3a'; g.fillRect(2, 6, 4, 1);
  if (evil) { g.fillStyle = '#f2efe6'; g.fillRect(2, 6, 1, 1); g.fillRect(5, 6, 1, 1); g.fillStyle = '#1c1418'; g.fillRect(1, 2, 2, 1); g.fillRect(5, 2, 2, 1); }
});

const mat = (color, o) => new THREE.MeshLambertMaterial(Object.assign({ color }, o || {}));

/* ------------------------------------------------------------------ a ház */

/**
 * A ház a world.js rácsából: padló csempénként (szőnyeg, parketta), a 'V' falak dobozokként (példányosítva,
 * hogy a kamera előtt álló falak lesüllyeszthetők legyenek), a bútorok egyszerű testekből.
 */
export function buildHouse(scene, F) {
  const W = F.MAIN_W, H = F.H;
  const group = new THREE.Group();
  scene.add(group);
  const lights = [];

  // Padló: egy nagy sík a parkettával, rajta a szőnyegek és a nappali világosabb padlója külön
  const floorTex = parquetTex(false); floorTex.repeat.set(W / 2, H / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat(0xffffff, { map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, H / 2);
  group.add(floor);
  const tileGeo = new THREE.PlaneGeometry(1, 1);
  const lightFloor = mat(0xffffff, { map: parquetTex(true) }), rug = mat(0xffffff, { map: carpetTex() });
  const planks = mat(0xffffff, { map: parquetTex(false) });

  const walls = [];
  const boxes = [];   // [x, z, w, h, d, material, y]
  const add = (x, z, w, h, d, m, y) => boxes.push([x, z, w, h, d, m, y || 0]);
  const M = {
    wood: mat(0x6a4426), woodL: mat(0x8a5a34), dark: mat(0x3a2618), blanket: mat(0x2f7a4a), linen: mat(0xf2e8d2),
    red: mat(0xb8202a), white: mat(0xf2ecea), metal: mat(0x9aa0aa), pot: mat(0xa8542c), leaf: mat(0x2a6a3a),
    cloth: mat(0x741424), gold: mat(0xd8b040, { emissive: 0x3a2a00 }), books: mat(0xffffff, { map: bookTex() }),
    brick: mat(0xffffff, { map: brickTex() }), crate: mat(0x9a6a3c), snow: mat(0xf4f8ff), sofa: mat(0x8e2a2a),
    fire: new THREE.MeshBasicMaterial({ color: 0xffa040 })
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = F.tileAt(x, y), cx = x + 0.5, cz = y + 0.5;
      if (c === '=' || c === ':') {
        const t = new THREE.Mesh(tileGeo, c === ':' ? rug : lightFloor);
        t.rotation.x = -Math.PI / 2; t.position.set(cx, 0.005, cz);
        group.add(t);
      } else if (c === 'P') {
        const t = new THREE.Mesh(tileGeo, planks);
        t.rotation.x = -Math.PI / 2; t.position.set(cx, 0.004, cz);
        group.add(t);
      }
      switch (c) {
        case 'V': walls.push([cx, cz]); break;
        case 's': walls.push([cx, cz]); add(cx, cz, 1.02, 1.3, 1.02, M.books); break;   // titkos ajtó: polcnak látszik
        case 'b': add(cx, cz, 0.9, 0.45, 0.95, M.wood); add(cx, cz - 0.2, 0.8, 0.18, 0.4, M.linen, 0.45); break;
        case 'v': add(cx, cz, 0.9, 0.5, 0.95, M.blanket); break;
        case 't': add(cx, cz, 0.85, 0.55, 0.7, M.woodL); add(cx, cz, 0.06, 0.25, 0.06, M.white, 0.55); break;
        case 'c': add(cx, cz, 0.75, 0.5, 0.55, M.wood); add(cx, cz, 0.77, 0.06, 0.57, M.gold, 0.36); break;
        case 'h': add(cx, cz - 0.25, 0.95, 1.35, 0.4, M.wood); break;
        case 'l': add(cx, cz, 0.98, 1.4, 0.6, M.books); break;
        case 'f': add(cx, cz - 0.1, 0.95, 0.85, 0.75, M.dark); add(cx, cz - 0.1, 0.5, 0.04, 0.5, M.metal, 0.85); break;
        case 'u': add(cx, cz, 0.8, 0.8, 0.75, M.white); add(cx, cz + 0.38, 0.4, 0.4, 0.02, M.metal, 0.25); break;
        case 'p': add(cx, cz, 1.0, 0.35, 0.8, M.sofa); add(cx, cz + 0.32, 1.0, 0.7, 0.2, M.sofa); break;
        case 'S': add(cx, cz, 1.0, 0.7, 0.9, M.cloth); break;
        case 'o': add(cx, cz, 0.8, 0.7, 0.8, M.crate); break;
        case 'B': add(cx, cz, 0.45, 0.35, 0.45, M.pot); add(cx, cz, 0.7, 0.5, 0.7, M.red, 0.35); add(cx, cz, 0.5, 0.25, 0.5, M.leaf, 0.55); break;
        case 'Z': {
          for (const [r, h] of [[0.4, 0.35], [0.3, 0.9], [0.2, 1.3]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), M.snow); s.position.set(cx, h, cz); group.add(s); }
          add(cx, cz + 0.2, 0.06, 0.06, 0.25, M.pot, 1.3);
          break;
        }
        case 'L': {
          add(cx, cz, 0.08, 1.4, 0.08, M.gold);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe6a0 }));
          bulb.position.set(cx, 1.45, cz); group.add(bulb);
          lights.push([cx, 1.5, cz, 0xffc070, 1.2]);
          break;
        }
        case 'W': {   // kandalló
          add(cx, cz - 0.1, 1.4, 1.3, 0.8, M.brick);
          add(cx, cz + 0.31, 0.8, 0.6, 0.02, M.dark, 0.1);
          const fire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 6), M.fire);
          fire.position.set(cx, 0.35, cz + 0.2); group.add(fire); fire.userData.flicker = true;
          lights.push([cx, 0.6, cz + 0.8, 0xff8a3a, 2.2]);
          break;
        }
        case '*': {
          // ajándékkupac a fa alatt
          for (let i = 0; i < 3; i++) add(cx - 0.3 + i * 0.3, cz + 0.25 - (i % 2) * 0.3, 0.25, 0.22, 0.25, [M.red, M.blanket, M.gold][i]);
          break;
        }
      }
    }
  }

  // Bútorok egy menetben
  for (const [x, z, w, h, d, m, y] of boxes) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y + h / 2, z);
    group.add(b);
  }

  // Falak: példányosított dobozok, tapétával; a kamera előtt állók lesüllyednek (cutaway)
  const wallGeo = new THREE.BoxGeometry(1, WALL_H, 1);
  wallGeo.translate(0, WALL_H / 2, 0);
  const wp = wallpaperTex(); wp.repeat.set(1, 1);
  const wallMats = [mat(0xffffff, { map: wp }), mat(0xffffff, { map: wp }), mat(0x3a2618), mat(0x3a2618), mat(0xffffff, { map: wp }), mat(0xffffff, { map: wp })];
  const wallMesh = new THREE.InstancedMesh(wallGeo, wallMats, walls.length);
  const m4 = new THREE.Matrix4();
  walls.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); wallMesh.setMatrixAt(i, m4); });
  group.add(wallMesh);
  const wallLow = new Float32Array(walls.length).fill(1);

  // A karácsonyfa: egymásra rakott kúpok, csúcsdísz, gömbök, és saját meleg fény
  if (F.XMAS_TILE) {
    const [tx, ty] = F.XMAS_TILE, tree = new THREE.Group();
    const greens = [0x1f5a2c, 0x2c7a3a, 0x3a9a48];
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.6, 8), M.dark);
    trunk.position.y = 0.3; tree.add(trunk);
    [[1.5, 1.4, 0.5], [1.2, 1.2, 1.4], [0.9, 1.0, 2.2], [0.6, 0.8, 2.9]].forEach(([r, h, y], i) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat(greens[i % 3]));
      cone.position.y = y + h / 2; tree.add(cone);
      for (let k = 0; k < 7 + i; k++) {
        const a = k / (7 + i) * Math.PI * 2 + i, ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6),
          new THREE.MeshBasicMaterial({ color: [0xe0605a, 0xf0d040, 0x6aa8e8, 0xe88fb4][k % 4] }));
        ball.position.set(Math.cos(a) * r * 0.75, y + 0.2, Math.sin(a) * r * 0.75); tree.add(ball);
        ball.userData.twinkle = k + i * 3;
      }
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xffe070 }));
    star.position.y = 3.85; tree.add(star);
    tree.position.set(tx + 0.5, 0, ty + 0.3);
    group.add(tree);
    lights.push([tx + 0.5, 3.4, ty + 3.2, 0xffd890, 1.6]);   // elölről és fölülről világítja a fát (belülről kiégetné)
  }

  // Fények: csak a legerősebb néhány (a sok pontfény lassú) — a többi lámpa csak világító gömb.
  lights.sort((a, b) => b[4] - a[4]);
  const used = lights.slice(0, 10);
  for (const [x, y, z, color, power] of used) {
    const l = new THREE.PointLight(color, power * 6, 9, 1.6);
    l.position.set(x, y, z);
    group.add(l);
  }

  return {
    group,
    /** A kamera és a játékos között álló falakat lesüllyeszti, hogy lássuk a figurát. */
    cutaway(cam, px, pz) {
      const ax = cam.position.x, az = cam.position.z, dx = px - ax, dz = pz - az, len2 = dx * dx + dz * dz || 1;
      let changed = false;
      walls.forEach(([x, z], i) => {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
        const qx = ax + dx * t - x, qz = az + dz * t - z;
        const near = (qx * qx + qz * qz < 2.2 && t > 0.05) || (Math.hypot(x - px, z - pz) < 1.6 && ((x - px) * dx + (z - pz) * dz) < 0);
        const want = near ? 0.12 : 1;
        const cur = wallLow[i], next = cur + (want - cur) * 0.25;
        if (Math.abs(next - cur) > 0.002) {
          wallLow[i] = next; changed = true;
          m4.makeScale(1, next, 1).setPosition(x, 0, z);
          wallMesh.setMatrixAt(i, m4);
        }
      });
      if (changed) wallMesh.instanceMatrix.needsUpdate = true;
    },
    animate(t) {
      group.traverse(o => {
        if (o.userData.flicker) o.scale.setScalar(0.85 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7.3));
        if (o.userData.twinkle != null) o.material.color.setHSL(((o.userData.twinkle * 0.13 + t * 0.15) % 1), 0.8, 0.6);
      });
    }
  };
}

/* ------------------------------------------------------------------ figurák */

const ART = window.FALU_ART;

/**
 * Kockafigura a fiók kinézetéből (bőr, haj, tunika, nadrág, cipő a 2D-s paletta színeivel).
 * A Télapó-alak külön test: nagyobb, piros bunda, fehér szakáll, sapka pomponnal, zsák a hátán, virgács.
 */
export function makeFigure(look) {
  look = look || {};
  const skin = ART.SKINS[(look.skin | 0) % ART.SKINS.length], hair = ART.HAIRS[(look.hair | 0) % ART.HAIRS.length];
  const tunic = ART.TUNICS[(look.tunic | 0) % ART.TUNICS.length], pants = ART.PANTS[look.pants | 0] || ART.PANTS[0];
  const shoe = ART.SHOES[look.shoes | 0] || '#241b16';
  const root = new THREE.Group();

  const human = new THREE.Group();
  const part = (w, h, d, color, x, y, z, map) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), map ? [mat(color), mat(color), mat(color), mat(color), mat(0xffffff, { map }), mat(color)] : mat(color));
    m.position.set(x, y, z); return m;
  };
  const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  legL.add(part(0.16, 0.38, 0.18, pants, 0, -0.19, 0), part(0.17, 0.08, 0.22, shoe, 0, -0.38, 0.02)); legL.position.set(-0.1, 0.42, 0);
  legR.add(part(0.16, 0.38, 0.18, pants, 0, -0.19, 0), part(0.17, 0.08, 0.22, shoe, 0, -0.38, 0.02)); legR.position.set(0.1, 0.42, 0);
  armL.add(part(0.12, 0.36, 0.14, tunic, 0, -0.17, 0), part(0.11, 0.08, 0.12, skin, 0, -0.38, 0)); armL.position.set(-0.26, 0.84, 0);
  armR.add(part(0.12, 0.36, 0.14, tunic, 0, -0.17, 0), part(0.11, 0.08, 0.12, skin, 0, -0.38, 0)); armR.position.set(0.26, 0.84, 0);
  human.add(legL, legR, armL, armR,
    part(0.42, 0.44, 0.24, tunic, 0, 0.64, 0),
    part(0.34, 0.32, 0.32, skin, 0, 1.03, 0, faceTex(skin, false)),
    part(0.36, 0.1, 0.34, hair, 0, 1.21, -0.01));
  if ((look.style | 0) === 1 || (look.style | 0) === 3) human.add(part(0.36, 0.26, 0.08, hair, 0, 1.05, -0.17));
  root.add(human);

  const santa = new THREE.Group();
  const red = '#b8202a', fur = '#f2ecea';
  const sL = new THREE.Group(), sR = new THREE.Group(), saL = new THREE.Group(), saR = new THREE.Group();
  sL.add(part(0.2, 0.4, 0.22, '#7e141c', 0, -0.2, 0), part(0.22, 0.12, 0.28, '#1c1418', 0, -0.4, 0.03)); sL.position.set(-0.13, 0.46, 0);
  sR.add(part(0.2, 0.4, 0.22, '#7e141c', 0, -0.2, 0), part(0.22, 0.12, 0.28, '#1c1418', 0, -0.4, 0.03)); sR.position.set(0.13, 0.46, 0);
  saL.add(part(0.15, 0.42, 0.17, red, 0, -0.2, 0), part(0.15, 0.1, 0.17, '#1c1418', 0, -0.44, 0)); saL.position.set(-0.34, 0.98, 0);
  saR.add(part(0.15, 0.42, 0.17, red, 0, -0.2, 0), part(0.15, 0.1, 0.17, '#1c1418', 0, -0.44, 0)); saR.position.set(0.34, 0.98, 0);
  // virgács a jobb kézben
  const rod = new THREE.Group();
  for (let i = -1; i <= 1; i++) { const s = part(0.03, 0.6, 0.03, '#5a3a20', i * 0.04, 0, 0); s.rotation.z = i * 0.12; rod.add(s); }
  rod.add(part(0.08, 0.06, 0.06, '#d83a3a', 0, -0.18, 0));
  rod.position.set(0, -0.5, 0.15); rod.rotation.x = 0.9; saR.add(rod);
  santa.add(sL, sR, saL, saR,
    part(0.56, 0.56, 0.36, red, 0, 0.76, 0),
    part(0.58, 0.08, 0.38, '#1c1418', 0, 0.66, 0), part(0.12, 0.09, 0.39, '#d8b040', 0, 0.66, 0),
    part(0.58, 0.07, 0.38, fur, 0, 0.5, 0),
    part(0.38, 0.36, 0.36, '#e8b898', 0, 1.24, 0, faceTex('#e8b898', true)),
    part(0.4, 0.26, 0.1, fur, 0, 1.08, 0.17),                     // szakáll
    part(0.42, 0.08, 0.4, fur, 0, 1.44, 0),                       // sapka szegélye
    part(0.6, 0.5, 0.36, '#6a4a2a', 0, 1.0, -0.32));              // zsák a hátán
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 8), mat(red));
  cap.position.set(0, 1.66, -0.04); cap.rotation.x = -0.5; santa.add(cap);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(fur)); pom.position.set(0, 1.82, -0.18); santa.add(pom);
  santa.visible = false;
  root.add(santa);

  // gyenge saját fény a fej fölött (a lámpás): így a sötét szobákban is látszik
  return {
    root, human, santa,
    pose(t, moving, form) {
      human.visible = !form; santa.visible = !!form;
      const sw = moving ? Math.sin(t * 10) * 0.6 : 0;
      const [a, b, c, d] = form ? [sL, sR, saL, saR] : [legL, legR, armL, armR];
      a.rotation.x = sw; b.rotation.x = -sw; c.rotation.x = -sw * 0.8; d.rotation.x = sw * 0.8;
      root.position.y = moving ? Math.abs(Math.sin(t * 10)) * 0.04 : 0;
    }
  };
}

/** Ajándékcsomag: doboz szalaggal és masnival (négyféle színben, mint a 2D-ben). */
const GIFT_COLS = [[0xc0303a, 0xe8c860], [0x2f7a4a, 0xd0303a], [0x3e6ab0, 0xf2ecea], [0xe8c860, 0xc0303a]];
export function makeGift(look) {
  const [box, rib] = GIFT_COLS[(look | 0) % 4];
  const g = new THREE.Group(), mb = mat(box), mr = mat(rib);
  const add = (w, h, d, m, y) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.y = y; g.add(o); };
  add(0.42, 0.34, 0.42, mb, 0.17);
  add(0.44, 0.35, 0.08, mr, 0.17); add(0.08, 0.35, 0.44, mr, 0.17);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 10), mr);
  bow.position.y = 0.38; bow.rotation.y = 0.6; g.add(bow);
  const bow2 = bow.clone(); bow2.rotation.y = -0.6; g.add(bow2);
  return g;
}
