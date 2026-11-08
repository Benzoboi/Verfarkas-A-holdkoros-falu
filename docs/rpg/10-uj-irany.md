# 10 – Új irány: tábor-RPG automatikus harccal (2026-11-08)

A felhasználó az M1 (valós idejű, akciós RPG) kipróbálása után irányt váltott. Ez a dokumentum **felülírja** a korábbi tervek ellentmondó részeit. Ahol ez a dokumentum nem mond mást, a 00, 06, 07, 08, 09 érvényes.

## 1. A döntés

- **A világ a mostani tábor-lobby (Holdkóros Fogadó), kibővítve.** A játékos ugyanúgy sétál benne, látja a többieket, és **minden helyen lehet csinálni valamit**: odamegy, G (vagy kattintás), és megnyílik egy ablak.
- **A harc automatikus.** Nincs valós idejű harc, célzás, rohangálás, nyílt zóna és valós idejű szörny-AI. A párbaj egy ablakban játszódik le, ütésről ütésre animálva; az eredményt a statok, a felszerelés és a véletlen döntik el.
- **Fiókonként 1 hős.** A lobby-avatár maga a hős: amit felvesz, az rajta látszik. (Felülírja a korábbi "3 karakter/fiók" döntést.)
- **A minijátékok indítása ugyanabban a táborban marad**, de a játékmenetük és a pénzük (arany) teljesen külön marad az RPG-től (Ezüst, Holdkő).
- Változatlan: magyar + angol, van kereskedés, nincs fizetős rész, minden név és szám saját (S&F csak szerkezeti minta).

## 2. Mi marad és mi kerül ki

| Marad (újrahasznosítva) | Kikerül |
|---|---|
| Tárgygenerátor (rpg/items.js, rng.js, content/items.json): ritkaság, módosítók, magyar és angol nevek, érték | Valós idejű szimuláció (rpg/sim.js), zóna- és kazamata-pályák (rpg/maps.js) |
| Gazdaság (07 6.), adatbázis (rpg/db.js, egy hősre szűkítve), nyelvi rendszer | 06 4. fejezet (valós idejű harc), 09 2–5. fejezet harci részei (helyettük a 3. fejezet szabályai) |
| Statok neve és szerepe (06 3.1), szintek és XP-görbe (06 3.11), Holdszintek | Telegráfok, gurulás, Pajzsfal, mozgás-előrejelzés, minitérkép |
| Osztályok, a 10 zóna mint küldetés-helyszín, kazamaták és bossok neve, hangulata (06 2., 08 1.) | A Ködös Határ mint bejárható pálya |

## 3. Automatikus harc (új szabályok)

Körökre bontott párbaj két fél között (hős–szörny vagy hős–hős). A képletek a saját statjainkból dolgoznak, a 06 3.1 hat statjával.

- **Sorrend:** a nagyobb Ügyesség kezd; utána felváltva. Gyorsaság (06 3.1) esélyt ad egy plusz ütésre.
- **Ütés:** fegyver-sebzés × fő stat szorzó (06 3.1: 1 + 2·FS/(FS+300)), mínusz páncél (06 4.5 képlet), kritikus a Szerencséből (06 4.6).
- **Védekezés:** a védekező osztály pajzzsal blokkolhat, a gyors osztály kitérhet; esélyük a statokból jön, plafonnal.
- **Osztályképességek:** körönként automatikusan elsülő hatások (pl. Vasgyám: Pajzsdöfés, ami egy körre kábít), az osztály erőforrásából.
- **Vége:** valamelyik fél ÉE-je elfogy, vagy legfeljebb 30 kör után a több ÉE-t megtartó nyer.
- **Lejátszás:** a szerver egyben számolja ki a teljes harcot (determinisztikus mag, mint a tárgyaknál), a kliens csak visszajátssza. Így nem lehet csalni, és a szerver alig terhelődik.
- A pontos számokat a következő tervezési lépés rögzíti, szimulációval hangolva (osztályok egymás ellen, szörnyek szintenként).

## 4. Helyek a táborban

| Hely | Mit csinálsz |
|---|---|
| Kocsma (kocsmáros) | 3 küldetés közül választasz; időzítő (pl. 3–20 perc), a végén harc egy szörnnyel, jutalom: XP, Ezüst, néha tárgy |
| Kovács | tárgy fejlesztése, javítása, foglalat, ékkő |
| Fegyveres és páncélos boltos | naponta frissülő kínálat a szintedhez |
| Javasasszony | italok (ideiglenes stat-bónusz) |
| Aréna | harc más játékosok elmentett hősei ellen, rangsor |
| Kazamata-bejárat | a következő boss kihívása (boss-létra zónánként, a 08 1.3 bossaival) |
| Céhház | céh, közös célok (később) |
| Karakterlap (C) és táska (I) | bárhol a táborban |

## 5. Új mérföldkövek (a 08 5. helyett)

| # | Tartalom |
|---|---|
| U1 | Tábor átalakítása (új épületek és helyek), hős-ablak (karakterlap, táska, felszerelés), automatikus harc szerver + visszajátszás, kocsma küldetésekkel (időzítő), tárgyesés, mentés |
| U2 | Boltok, kovács (fejlesztés), javasasszony, gazdaság hangolása |
| U3 | Kazamaták boss-létrával (első 3 zóna), osztályképességek a harcban |
| U4 | Aréna és rangsor |
| U5 | Mind a 6 osztály, további zónák és bossok |
| U6 | Céh, ékkövek, szettek, legendás tárgyak, Holdszintek |
