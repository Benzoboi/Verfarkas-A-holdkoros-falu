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
