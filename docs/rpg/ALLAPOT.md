# RPG mód (Holdkóros Vidék) – állapot és átadás

Ezt a fájlt minden munkamenet végén frissíteni kell. Ha egy másik Claude (vagy fiók) veszi át a munkát, innen tudja, hol tartunk.

## Hol van minden
- **Terv:** `docs/rpg/` (00 alapok és döntések, 06 A: világ/karakter/harc, 07 B: tárgyak/gazdaság, 08 C: tartalom/technika/mérföldkövek, 09 D: szörnyek). A `00-alapok.md` a rögzített döntések forrása, ellentmondás esetén az nyer.
- **Kód:** ebben a repóban, `rpg` ágon. Az RPG a `RPG=1` környezeti változó mögött van, kikapcsolva az élő oldal (vadászat, minijátékok) változatlan.
- **Kutatás** (S&F-mechanikák saját szavakkal): `~/Asztal/RPG-terv/kutatas/`. Szándékosan NINCS a repóban, mert név szerint említi a referenciajátékot.
- **Az eredeti szerverfájlok:** `~/Downloads/Shakes & Fidget 15.200 Serverfiles/v15` (csak referencia).

## Szabályok (kötelező)
- Semmilyen S&F név, szöveg, szám, képlet vagy tábla nem kerülhet a kódba vagy a tartalomba, még átnevezve sem. Csak a saját tervünk (docs/rpg) számai.
- Nulla npm-függőség marad (node:sqlite, saját ws-lite.js).
- Nincs emoji sehol (pixel-ikonok: public/falu/icons.js).
- Minden játékos-szöveg magyar és angol nyelvi fájlból jön (`content/lang/hu.json`, `en.json`).
- Élesítés (deploy a 192.168.0.50-re) és push csak a felhasználó kérésére.
- A minijátékok és a vadászat teljesen külön maradnak, nincs közös jutalom vagy pénz.

## Felhasználói döntések (2026-11-08)
Valós idejű harc; részletes 2D pixel-art; kis zónák; minijátékok külön; magyar + angol; van kereskedés; 3 karakter/fiók; nem gyerekek játszanak; egyelőre nincs fizetős rész (később esetleg vásárolható pénznem, javaslat: külön, csak kozmetikai); a mostani arany külön marad, az RPG nulláról indul.

## IRÁNYVÁLTÁS (2026-11-08) – ez az érvényes
Az M1 (valós idejű akciós RPG) kipróbálása után a felhasználó irányt váltott: **tábor-RPG automatikus harccal**, fiókonként 1 hőssel, a mostani lobby bővítésével. Részletek: `docs/rpg/10-uj-irany.md` (felülírja a régi terv ellentmondó részeit). A régi M1 kódja kikerült, de a git-történetben megvan (commit 44af098).

**Ami megmaradt a régi M1-ből:** rpg/items.js, rpg/rng.js, rpg/content/items.json (tárgygenerátor), rpg/db.js (adatbázis, 1 hősre szűkítendő), rpg/character.js (statok, felszerelés), public/rpg/formulas.js, public/rpg/lang.js, public/rpg/art.js (tárgyikonok, figurák), tests/rpg-sim.js (képletek és tárgyak, 13 ellenőrzés).
**Kikerült:** rpg/sim.js, rpg/maps.js, rpg/index.js, rpg/content/mobs.json, public/rpg/game.js/index.html/rpg.css, a "Határkapu" a Fogadóban, az RPG-bekötés a server.js-ben (az accounts.js `db` exportja maradt).

## Mérföldkövek (új, 10-es dokumentum 5.)
| # | Név | Állapot |
|---|---|---|
| U1 | Tábor átalakítása, hős-ablak, automatikus harc, kocsma küldetésekkel, tárgyesés, mentés | KÓD KÉSZ, játékteszt hátravan |

### U1 részletes állapot (frissítve munka közben)
- [x] `rpg/combat.js` – automatikus párbaj (körönként; 1 kör ≈ 3 mp a 09-es DPS-görbékhez mérve), osztályképességek (Vasgyám kábító döfés, Hajnalvadász páncéltörő lövés és kezdés, Garabonciás villám, Táltos gyógyítás, Árnyjáró biztos kritikus nyitás, Holdkóros szörnyalak 50% ÉE alatt), kitérés, blokk, gyorsaság plusz ütés, determinisztikus mag, napló a visszajátszáshoz.
- [x] Hangolás szimulációval (átlagos Kiváló/Remek felszerelés, 3–60. szint, 5 szörnytípus): `CLASS_TUNE` és `QUEST_MOB` = { hp ×3,0, sebzés ×1,1 }. Eredmény: azonos szintű küldetés-szörny ellen 86–96% győzelem, +2 szint ellen 64–76%, a harc 4–10 kör.
- [x] Tárgygenerátor-javítás: szűrt slotnál (pl. mellékkéz) visszaesés illő osztályra (a Holdkórosnak nincs mellékkeze; korábban összeomlott).
- [x] Szerver: `rpg/index.js` – hős (1/fiók, a fiók neve, kezdőfelszerelés osztályonként), statpont, felszerelés/levétel, kocsma: 3 ajánlat (szint ±1, zóna a szint szerint, 1/3/5 perc + 10 szintenként +1; RPG_DEV=1 mellett másodperc), indítás, lemondás, újrasorsolás, lezárás → harc (combat.js) → XP, ezüst (napló), tárgy esély (20% + 5%/perc, max 60%). `rpg/content/monsters.json`: 9 zóna × 4 szörny a 09-es bestiáriumból. REST: POST `/api/rpg/<state|create|stat|equip|unequip|quest/start|quest/finish|quest/cancel|quest/reroll>` (server.js, RPG=1, sütis fiók, kéréskorlát).
- [x] Kezdő könnyítés (`combat.questMob`): 1–5. szinten gyengébb szörny, a 6.-tól teljes erő. Csak kezdőfelszereléssel a küldetések 68–88%-a nyerhető.
- [x] Teszt: tests/rpg-sim.js 34 ellenőrzés (képletek, tárgyak, harc-egyensúly minden osztályra, kocsma végig, napló).
- [x] Tábor: keleti RPG-negyed a patakon túl (`public/falu/rpg-camp.js`; fogado.js HW 34 → 54, hub.js HUB_W is). A régi tábor csempéi és fái pontosan ugyanazok (a keleti rész saját véletlennel épül). Épületek: Kocsma (működik), Kovács, Kazamata, Aréna ("Hamarosan" ablak). Interakció a tábor szokásos [E] gombjával.
- [x] Kliens (`public/falu/hero.js`, `hero.css`, panelek a falu/index.html-ben): hősválasztás (6 osztály), karakterlap (statok + pontelosztás, felszerelés, táska, tárgy-tooltip összehasonlítással), kocsma (3 ajánlat, futó küldetés visszaszámlálással, lemondás, újrasorsolás), harc-visszajátszás vásznon (a saját tábori avatárod oldalnézetből, a szörny figurája, ütések, kritikus, blokk, kitérés, képességnevek, győzelem/vereség, jutalom). "Hős" gomb a tábor menüjében (futó küldetésnél visszaszámlál), C billentyű.
- [x] Fej nélküli böngészővel végigpróbálva (regisztráció → séta keletre → kocsma → hős → küldetés → harc → karakterlap), konzolhiba nincs.
- Hangolás: a Vasgyám a harcban ugyanannyi életű, mint a lapon (CLASS_TUNE vasgyam: sebzés ×0,75, élet ×1,0).
- Hiányzó figurák: vadkan, banya, varju, pok (a szörnyek egy része hasonló figurát kap); a hős felszerelése még nem látszik a tábori avataron.

### U1 állapota: KÓD KÉSZ – a felhasználó játéktesztje hátravan.

## SZÉTVÁLASZTÁS (2026-11-08, felhasználói döntés) – ez az érvényes szerkezet
- **A minijátékos rész (`/falu/`, fogado.js, hub.js, falu/index.html) pontosan az RPG előtti állapotban van** (git: azonos a 2a06319-cel). Semmilyen RPG-elem, gomb vagy választó nincs benne. Így is kell maradnia, amíg a felhasználó mást nem kér.
- **Az RPG saját oldalon él: `/rpg/`** (public/rpg/index.html, town.js, town.css, hero.js, hero.css, rpg-camp.js). Saját bejelentkezés ugyanazzal a fiókkal; saját falu (28×22): Kocsma, Kovács, Boltos, Javasasszony, Kazamata, Aréna, nyugaton útjelző vissza a minijátékokhoz.
- **Szerver:** egy folyamat, közös fiók-adatbázis. RPG=1 mellett: REST `/api/rpg/*` (rpg/index.js) és a falu jelenléte `/rpgw` WebSocket (rpg/town.js: pozíció, csevegés, névsor a kézben lévő fegyverrel/mellékkézzel). Pénz, felszerelés, karakter teljesen külön a minijátékok aranyától és kozmetikumaitól.
- A korábbi "keleti negyed a táborban" megoldás kikerült (a 14640cc commitban látható).

## U2 állapota: KÓD KÉSZ (2026-11-08)
- Kovács: fejlesztés +12-ig (07 3.3: plafon min(ritkaság, ⌈T/5⌉), sikeresélyek, kudarc: +5–8 marad és fél ezüst vissza, +9–12 visszaesik de +8 alá nem, kitartás-bónusz +5 pp, determinisztikus dobás), javítás (07 3.4), bontás (07 4.2). Nyersanyagok: fém/szál/fa I–V és esszenciák (rpg_materials tábla); győztes küldetés 1–2 nyersanyagot ad, 15%-kal Pernyét.
- Boltos: napi kínálat (8 tárgy, Közönséges–Remek, szint ±2, ár = Érték × 2,5), vétel, eladás (Érték × 20%, bolti tárgy 10%).
- Javasasszony: 3 főzet (+12% ÉE, +10% sebzés, +6% krit), a következő 3 harcra.
- Vereség: −5 tartósság minden felszerelt tárgyon.
- A faluban a többi játékos kezében látszik a fegyvere és a mellékkeze.
- Holdkő még nincs (az Ezüstkapocs és a Holdkeltette későbbi lépés).
- Teszt: tests/rpg-sim.js ~51 ellenőrzés (egy feltételes ellenőrzés a véletlen táskától függ).

## Következő lépés
U3: kazamaták boss-létrával (10-es dokumentum 5.). Előtte a felhasználó játéktesztje a /rpg/ oldalon.
- [ ] Teszt: tests/rpg-sim.js bővítése (harc, küldetés, jutalom).
- Hangoló szkriptek: a scratchpadben voltak; a szimuláció lényege bekerül a tesztbe.
| U2–U6 | lásd 10-es dokumentum | – |

## Régi (érvénytelen) mérföldkövek, csak a történet kedvéért
| # | Név | Állapot |
|---|---|---|
| 0 | Terv | KÉSZ (2026-11-08, commit 79509a2) |
| 1 | Függőleges szelet: kapu a hubból, Ködös Határ, Vasgyám 4 képességgel, 3 szörny, tárgyesés (Kopott–Remek), Határkő-üreg + Ködanya, mentés | KÓD KÉSZ, tesztelve gépen; emberi játékteszt hátravan (a "kész" feltétele: 3 tesztelő 20 perc alatt eljut a Ködanyáig, és a harcot legalább "rendben"-re értékeli) |
| 2–14 | lásd 08-as dokumentum | – |

## Napló
- 2026-11-08: terv elkészült és ellenőrizve (a 07 6–8. fejezetét és a 09-et a második fiók írta, miután az első fiók ügynökei limitbe futottak). Az `rpg` ág létrehozva. Az 1. mérföldkő elkezdve.
- 2026-11-08: irányváltás (10-es dokumentum); a valós idejű kód kikerült.
- 2026-11-08: M1 kódja elkészült (rpg/, public/rpg/, tests/rpg-sim.js). Fej nélküli böngészővel végigpróbálva: karakterkészítés, harc, táska, jellemzők, kazamata, Ködanya; konzolhiba nincs. A terv két apró ellentmondása javítva (póráz 30 mező a C-ben és a D-ben).

## Következő lépés (RÉGI, érvénytelen – az új: U1, lásd fent)
1. A felhasználó kipróbálja az M1-et helyben (lásd "Futtatás"), visszajelzés alapján hangolás (harc érzete, nehézség, grafika).
2. Utána M2: karakter- és tárgyrendszer véglegesítése (08 5. fejezet). Előtte nem kell új döntés a felhasználótól.

## Futtatás (helyben)
```
cd ~/Asztal/Verfarkas-A-holdkoros-falu
RPG=1 node server.js            # tábor-RPG bekapcsolva
RPG=1 RPG_DEV=1 node server.js  # fejlesztői mód: a küldetések percei másodpercek
```
Bejelentkezés a /falu/ oldalon, a táborban keletre a hídon át: Kocsma ([E]), Hős gomb / C. RPG=1 nélkül az épületek látszanak, de "nincs bekapcsolva" üzenetet adnak.
Tesztek: `npm test` (benne `tests/rpg-sim.js`, 56 ellenőrzés). A régi falu-sim ritkán, időzítéstől függően hibát jelez; ez az RPG előtti kódon is előjön.

## M1 – mi készült el (2026-11-08)
**Szerver (`rpg/`):**
- `index.js` – világ: /rpg WebSocket (süti alapú fiók), karakterlista/létrehozás/törlés (3/fiók), példányok (zóna + kazamata-futások), jutalom (XP, ezüst, személyes zsákmány), halál/ájulás/újraéledés/felélesztés, Lidércmécses, tábori kovács (javítás, eladás), statpont-elosztás, csevegés, 30 mp-es mentés, fejlesztői parancsok (RPG_DEV=1).
- `sim.js` – 20 Hz-es szimuláció: mozgás és ütközés, gurulás sérthetetlenséggel, Pajzsfal, alaptámadás, Pajzsdöfés/Hívó kiáltás/Vasbilincs, sebzés-képlet (06 4.4), páncél/ellenállás, krit, kontroll-kopás, fenyegetés és célpontváltás, szörny-AI (észlelés, póráz 30 mező, távolságtartás, telegrafált képességek: melee, nova, ugrás, roham, lövedék, hátba ugrás), Ködanya 3 fázisa (köd + 3 másolat árnyék nélkül, szűkülő kör).
- `items.js` + `rng.js` – determinisztikus tárgygenerátor (07 2.): SHA-256 mag + SplitMix64 al-folyamok, ritkaság-táblák, alaptípus osztály-súllyal, alapértékek, módosítók csoportkorláttal, foglalatok, magyar névnyelvtan (névelő, birtokos) és angol nevek, érték.
- `character.js` – statok, szintlépés, felszerelés, származtatott értékek (06 3.1–3.2).
- `db.js` – rpg_chars, rpg_items, rpg_ledger, rpg_item_log, rpg_meta (generálási titok); optimista zár (version), tranzakciós eladás.
- `maps.js` – Ködös Határ (90×64, szántók, láp, romok, ösvény, ködfoltok, 4 Lidércmécses, 19 szörnycsoport mélység szerinti szinttel) és Határkő-üreg (procedurális: bejárat → 3 harci terem → boss-terem).
- `content/items.json`, `content/mobs.json` – tartalom adatként.
- `server.js`: RPG=1 kapcsoló, /api/rpg, /rpg WebSocket; kikapcsolva /rpg/ 404. `accounts.js`: az adatbázis-kapcsolat kiadása (`db`).

**Kliens (`public/rpg/`):** index.html, rpg.css, game.js (Phaser jelenet, saját mozgás előrejelzése, telegráfok, sebzésszámok, minitérkép, boss-sáv, táska/felszerelés, jellemzők, kovács, halál-képernyő, csevegés), art.js (32 px-es kódból rajzolt grafika), lang.js (magyar + angol), formulas.js (közös képletek szerverrel). A Fogadóban (public/falu/fogado.js) "Határkapu" pont, csak ha RPG=1.

## M1 – megvalósítási döntések (a tervet kiegészítik)
- **Használat gomb: G** (az E a Hívó kiáltás). Beírva: 06 3.3.
- **Alaptámadás:** 100% fegyver + 0,8 × szint (a képességek lapos részével azonos). Enélkül az 1. szinten 11 mp volt egy kutya, a cél 4–6 mp (09 1.); most 5,0 mp.
- **Kezdő felszerelés:** Közönséges kard, Kopott pajzs, Közönséges mellvért (T1).
- **Felvehetőség:** tárgyszint ≤ karakterszint + 3.
- **Százalékos ellenállás-módosítók** (07 2.4, pl. +5% tűzellenállás) közvetlenül hozzáadódnak az A rész 4.5 képletéből jövő csökkentéshez, a 70%-os plafonig.
- **Pajzs passzív blokkesélye** (07 1.5 blokk%): Pajzsfal nélkül, elölről érkező találatnál ekkora eséllyel −30%.
- **Tanulósáv:** a kapu körül 1–2 kutyás csoportok, 2. szint alatt nincs elit.
- **Nincs még:** falka-bónusz (+8%/társ), Égés/Vérzés/Méreg státuszok, Eskütétel (F) és végső képesség (V), specializáció-ágak, Mesés egyedi hatások, ékkövek/rúnák/fejlesztés NPC, csapat-rendszer (a kazamatába a bejáratnál 1 percen belül belépők kerülnek egy futásba), Holdszintek. Ezek a későbbi mérföldkövekben jönnek (08 5.).
- **Ismert korlátok:** a grafika kódból rajzolt (cserélhető), mobilos irányítás nincs (M8), a karakter kinézete még nem mutatja a felvett páncélt (csak a fegyvert és a pajzsot).
