# Csendes éj – karácsonyi játékmód

Árulós minijáték a vadászat motorján (`variant: 'xmas'`, pálya: `haz`, a Nagy családi ház).
Felhasználói döntések (2026-11-24): árulós mód, a gyilkos a Gonosz Télapó, a pálya egy nagy családi ház.

## Szabályok
- **Szerepek:** 1 Gonosz Télapó (`santa`), a többiek vendégek (`guest`). Legalább 3 játékos.
- **Gonosz Télapó:** emberként jár a vendégek között. [R] nyomva tartva (2 mp, a közelben látszik) Télapóvá
  változik: gyorsabb, és [E]-vel virgáccsal öl (ugyanaz a hűlés, mint a farkasnál). [R]-rel visszaváltozik.
  Ő is „kibonthat” ajándékot: ilyenkor csapdát rejt bele (a csomag a helyén marad).
- **Ajándékok:** a házban szétszórt csomagok (mint vadászatkor az érmék). [E] nyomva tartva 1,5 mp alatt nyílik.
  Tartalom:
  - Szén (semmi; a környéken hallani a csalódott sóhajt)
  - Hógolyó (2 db, [Q]: elő / el, kattintás: dobás) – a Télapót 2,5 mp-re megdermeszti, embert 1,2 mp-re
  - Jégcsap (kés) – két szúrás a Télapó-alakba megöli
  - Angyalka (talizmán) – 40% eséllyel visszaveri a Télapó támadását
  - **Diótörő puskája** – a vadászat puskája: Télapót talál, a vendégek nyernek; ártatlant, a lövő is meghal
    (egyszerre csak egy van a játékban; minél több csomag nyílt ki, annál nagyobb eséllyel van benne)
  - Csapda (ha a Télapó előtte belerejtett valamit): 3 mp kábulat, nagy durranás
- **Győzelem:**
  - Vendégek: a Télapó meghal, VAGY kibontanak elég ajándékot (6 + 2 × játékosszám, legfeljebb 24), VAGY eljön az éjfél.
  - Télapó: mindenki meghal, mielőtt bármelyik teljesül.
- A holttestekről (mint a vadászatban) csak az tud, aki megtalálja őket.

## Megvalósítás
- Szerver: `game-falu.js` – `isXmas`, az `isHunt` az xmas-ra is igaz; az érmék helyett `h.gifts`; a gunner szerep nincs,
  a puska ajándékból jön. A `werewolf` helyett `santa` szerep (`isWolf` mindkettőre igaz).
- Pálya: `public/falu/world.js` – `MAPS.haz` (`only: 'xmas'`), `HUNT_LAYOUTS.haz`.
- Kliens: Télapó-alak (`ART.santaSheet`, a farkaslap kereteivel), ajándék-sprite, HUD (kibontott / cél).

## 3D prototípus (2026-11-24)
A felhasználó Metin2-szerű, felülről-hátulról nézett 3D-s változatot kért. Első lépésként egy prototípus
készült, ami ugyanazt a szervert és szobát használja (a szerverhez nem kellett nyúlni):
- Oldal: `public/falu/3d.html?k=KÓD` (a 2D-s játékban Csendes éj módban a „🧊 3D” gomb visz ide).
- Kód: `public/falu/3d/main.js` (kapcsolat, előszoba, irányítás, kamera, HUD, effektek),
  `public/falu/3d/world3d.js` (a ház a world.js rácsából, a figurák, a Télapó, az ajándékok), `3d/3d.css`.
- Three.js r170 a `vendor/` mappában (nulla npm-függőség marad).
- Irányítás: WASD a kamerához képest, jobb egérgomb nyomva: forgatás, görgő: közelítés, E / R / Q mint a 2D-ben,
  kattintás: lövés / hógolyó az egér alatti pontra. A kamera és a játékos közötti falak lesüllyednek.
- Ütközés: a kliens a 2D-s `F.move`-val számol, a szerver ugyanúgy ellenőriz.
- Fejlesztéshez: `?debug=1` mellett `window.X3D` (állapot, kamera, jelenet; `X3D.look = [x, z]` máshova néz).

Hátravan: igazi 3D modellek és animációk (most kockafigurák), ölés- és átváltozás-jelenet, telefonos irányítás,
hangok, a láthatóság (most a szerver szűr, a kliens nem sötétít), finomabb fények.

Megjegyzés: a `tests/falu-sim.js` túlélőverseny-része néha elbukik („a földön heverő holmit fel lehet venni”):
a kieső játékos holmija véletlenül egy láda mellé eshet, és akkor az [E] a ládát nyitja. A teszt saját véletlene.
