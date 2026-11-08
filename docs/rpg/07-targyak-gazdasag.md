# 07 – Tárgyak és gazdaság (B rész)

Játék: **Holdkóros Vidék**. Ez a rész a `00-alapok.md` rögzített döntéseire épül: 7 ritkasági fok, 6 osztály, szintplafon 60 + Holdszintek, két pénznem (Ezüst, Holdkő). Minden név, képlet és szám saját tervezés. A karakter- és harc-rész (statok végleges neve, sebzéscsökkentési képlet, XP) más dokumentumban van. Ahol ez a rész rájuk hivatkozik, csak javaslatot ad, és jelöli: **[harc-rész]**.

Jelölések:
- **T** = tárgyszint (1–60). **L** = karakterszint (1–60). A Holdszintek **nem** hatnak a tárgyakra.
- Kerekítés: egész értékeknél a legközelebbi egészre, a .5 felfelé. Százalékos értékeknél egy tizedesre.
- Minden számot egyetlen hangolási fájl tartalmaz (`content/items/balance.json`, lásd 7. fejezet). Az itt leírt értékek az indulóértékek.

---

## 1. Tárgyrendszer áttekintés

### 1.1 Felszerelés-helyek (12 slot)

| # | Slot | Mi kerülhet bele | Alapérték | Max. foglalat |
|---|---|---|---|---|
| 1 | Fő kéz | fegyver (egy- vagy kétkezes) | sebzés | 3 (kétkezes) / 2 (egykezes) |
| 2 | Mellékkéz | pajzs, mellékfegyver, fókusz, totem, tegez | páncél vagy sebzés vagy semmi | 2 |
| 3 | Fejfedő | páncél | páncél | 2 |
| 4 | Mellvért | páncél | páncél | 3 |
| 5 | Kesztyű | páncél | páncél | 1 |
| 6 | Öv | páncél | páncél | 1 |
| 7 | Nadrág | páncél | páncél | 2 |
| 8 | Csizma | páncél | páncél | 1 |
| 9 | Köpeny | bármely osztály | páncél (családfüggetlen) | 1 |
| 10 | Nyakék | bármely osztály | beépített módosító | 1 |
| 11 | Gyűrű I | bármely osztály | beépített módosító | 1 |
| 12 | Gyűrű II | bármely osztály | beépített módosító | 1 |

Kétkezes fegyvernél a mellékkéz üres marad. Ezt a sebzés-szorzó ellentételezi (1.4).

### 1.2 Páncélcsaládok és osztály-megkötések

Három páncélcsalád van. Egy osztály a **saját családját** és a nála **könnyebbet** is viselheti, de a könnyebbre nem kap bónuszt. A saját család viselése 2 darabtól jár az osztály passzív „szokott vért” képessége **[harc-rész]**.

| Család | Szorzó (C) | Saját osztályok |
|---|---|---|
| Vértezet (nehéz) | 1,00 | Vasgyám |
| Bőrvért (közepes) | 0,65 | Hajnalvadász, Árnyjáró, Holdkóros |
| Szőttes (könnyű) | 0,40 | Garabonciás, Táltos |

A Holdkóros szörnyalakban a felszerelését „magába olvasztja”. Bőrvértet hord, hogy az átváltozás ne legyen nehézpáncél-ingyenesség.

### 1.3 Fegyvercsaládok

| Alaptípus | Kéz | Ütésidő (mp) | Szórás (s) | Osztály |
|---|---|---|---|---|
| Kard | egykezes | 1,00 | 0,15 | Vasgyám |
| Buzogány | egykezes | 1,25 | 0,25 | Vasgyám |
| Pajzs | mellékkéz | – | – | Vasgyám |
| Íj | kétkezes | 1,10 | 0,15 | Hajnalvadász |
| Számszeríj | kétkezes | 1,60 | 0,20 | Hajnalvadász |
| Tegez | mellékkéz (kétkezes íj mellé is) | – | – | Hajnalvadász |
| Bot | kétkezes | 1,40 | 0,20 | Garabonciás, Táltos |
| Könyv | egykezes | 1,00 | 0,10 | Garabonciás |
| Mécses (fókusz) | mellékkéz | – | – | Garabonciás |
| Dob | egykezes | 1,00 | 0,12 | Táltos |
| Totem | mellékkéz | – | – | Táltos |
| Tőr | egykezes, mellékkézbe is | 0,70 | 0,10 | Árnyjáró |
| Kurta kard | egykezes, mellékkézbe is | 0,90 | 0,14 | Árnyjáró |
| Karmok | kétkezes (pár) | 0,60 | 0,18 | Holdkóros |

A Tegez kivétel: kétkezes íj mellé is felvehető, mert nem kéz, hanem övre kerül. Cserébe nincs alapértéke, csak módosítói.

### 1.4 Tárgy-családok (a generátor szemével)

A generátor minden tárgyat egy **alaptípusból** (base) épít. Az alaptípus egy JSON-rekord: slot, család, kéz, ütésidő, szórás, osztálylista, a magyar név alakjai (7.4). Négy nagy család van:

1. **Fegyverek:** sebzés-alapérték, 1–3 foglalat.
2. **Páncélok:** páncél-alapérték, családhoz kötve.
3. **Mellékkéz-tárgyak:** pajzs (páncél + blokk), mellékfegyver (a fő fegyver 50%-a), fókusz/totem/tegez (alapérték nincs, +1 módosító-hely).
4. **Ékszerek:** nyakék, gyűrű. Nincs alapértékük, helyette **beépített módosítójuk** van.

### 1.5 Szint szerinti skálázás – képletek

Három alapgörbe van. Mind másodfokú, enyhén gyorsuló. A harc így késő szinten is érezhetően erősödik, de nem robban el.

**Statkeret** (a módosítók és ékkövek alapja):

> K(T) = 3 + 0,85·T + 0,011·T²

**Fegyver-DPS-alap** (másodpercenkénti átlagsebzés):

> D(T) = 3 + 1,4·T + 0,04·T²

**Páncél-alap:**

> P(T) = 6 + 2,2·T + 0,03·T²

| T | K(T) | D(T) | P(T) |
|---|---|---|---|
| 1 | 3,86 | 4,44 | 8,23 |
| 10 | 12,6 | 21,0 | 31,0 |
| 20 | 24,4 | 47,0 | 62,0 |
| 30 | 38,4 | 81,0 | 99,0 |
| 40 | 54,6 | 123,0 | 142,0 |
| 50 | 73,0 | 173,0 | 191,0 |
| 60 | 93,6 | 231,0 | 246,0 |

**Ritkasági alapszorzó (B):** a sebzést, a páncélt és a beépített módosítót szorozza (1.6).

**Alapdobás (g):** minden alapérték egy egyenletes g ∈ [0,96; 1,04] dobást kap. Két azonos tárgy így ritkán egyezik teljesen.

**Fegyversebzés:**

```
átlag_ütés = D(T) × B × H × ütésidő × g
   H = 1,35 kétkezesnél, 1,00 egykezesnél, 0,50 mellékfegyvernél
min = kerekít(átlag_ütés × (1 − s))
max = kerekít(átlag_ütés × (1 + s))
```

**Páncél:**

```
páncél = kerekít(P(T) × C × S × B × g)
```

ahol C a családszorzó (1.2), S a slotszorzó:

| Slot | S |
|---|---|
| Mellvért | 1,00 |
| Pajzs (csak Vértezet, C = 1) | 0,90 |
| Nadrág | 0,75 |
| Fejfedő | 0,55 |
| Csizma | 0,45 |
| Kesztyű | 0,40 |
| Öv | 0,30 |
| Köpeny (C mindig 0,60) | 0,25 |

**Pajzs blokkesélye:** blokk% = (12 + T/10) × B, egy tizedesre. A blokkolt ütés sebzéscsökkentése **[harc-rész]**.

**Beépített módosító (ékszer):**
- Gyűrű: Életerő = kerekít(K(T) × 3 × B × g)
- Nyakék: minden alapstat = kerekít(K(T) × 0,2 × B × g)

**Páncél a harcban:** a sebzéscsökkentés végleges képlete az A rész 4.5 fejezetében van: `P_eff / (P_eff + 12 × L_támadó + 80)`, 70%-os plafonnal. A statok neve és hatása az A rész 3.1 fejezetét követi (Erő, Ügyesség, Értelem, Kitartás, Akarat, Szerencse), az elemek: Tűz, Fagy, Vihar, Méreg, Hold.

### 1.6 A 7 ritkasági fok szabályai

| Fok | Szín | Módosítók | B (alapszorzó) | q (módosító-minőség) | Egyedi hatás | Fejlesztési plafon | Min. T |
|---|---|---|---|---|---|---|---|
| 1. Kopott | szürke | 0 | 0,80 | – | nincs | +3 | 1 |
| 2. Közönséges | fehér | 1 | 1,00 | 0,80 | nincs | +5 | 1 |
| 3. Kiváló | zöld | 2 | 1,04 | 0,90 | nincs | +7 | 1 |
| 4. Remek | kék | 3 | 1,08 | 1,00 | nincs | +9 | 6 |
| 5. Mesés | lila | 4 | 1,12 | 1,08 | 25% eséllyel 1 kisebb egyedi hatás | +10 | 12 |
| 6. Legendás | arany | 4 (ebből 2 rögzített) | 1,16 | 1,15 | 1 rögzített legendás hatás | +12 | 30 |
| 7. Holdkeltette | ezüstös-kék | 5 (ebből 3 rögzített) | 1,22 | 1,25 | 1 Holdhatás + Holdébredés | +12 | 60 |

A fejlesztés tényleges plafonja a tárgyszinttől is függ (3.3): **plafon = min(ritkasági plafon, ⌈T/5⌉)**.

**Kötés:**
- Kopott–Remek: szabadon kereskedhető.
- Mesés: felszereléskor fiókhoz kötődik.
- Legendás: felvételkor fiókhoz kötődik. A fiók karakterei között átadható.
- Holdkeltette: felvételkor karakterhez kötődik. Karakterenként egy azonos nevű, és egyszerre legfeljebb 2 Holdkeltette tárgy lehet felszerelve.

**Kovácsolhatóság:** Kopott–Mesés generált receptből is készülhet. Legendás csak ritka legendás mintarajzból. Holdkeltette semmilyen módon nem készíthető, nem bontható és nem varázsolható át (3.6).

### 1.7 Ritkasági esélytáblák

Normál szörnynél a tárgyesés esélye 7% ölésenként. Elitnél 35%, terepi bossnál 100% (2 tárgy). A táblák azt adják meg, hogy **ha** esik tárgy, milyen ritkaságú lesz.

**Normál szörny (%):**

| Tárgyszint-sáv | Kopott | Közönséges | Kiváló | Remek | Mesés | Legendás | Holdkeltette |
|---|---|---|---|---|---|---|---|
| 1–11 | 30 | 50 | 17 | 3 | 0 | 0 | 0 |
| 12–29 | 22 | 44 | 24 | 8,5 | 1,5 | 0 | 0 |
| 30–45 | 15 | 40 | 28 | 13 | 3,6 | 0,4 | 0 |
| 46–60 | 10 | 36 | 31 | 17 | 5,2 | 0,8 | 0 |

**Elit és terepi boss (%):**

| Sáv | Kopott | Közönséges | Kiváló | Remek | Mesés | Legendás |
|---|---|---|---|---|---|---|
| 1–11 | 0 | 35 | 45 | 20 | 0 | 0 |
| 12–29 | 0 | 20 | 42 | 30 | 8 | 0 |
| 30–45 | 0 | 12 | 36 | 37 | 13 | 2 |
| 46–60 | 0 | 8 | 32 | 40 | 17 | 3 |

**Kazamata-boss:** garantáltan legalább Remek. 30 alatt: Remek 75, Mesés 25. 30-tól: Remek 52, Mesés 40, Legendás 8.

**Holdkeltette:** csak három forrásból esik (a források részletei: C rész 1.5, 1.6, 1.8):
- Holdtölte fokozatú kazamata-boss ládája a 10. foktól: 1,5% + 0,25% × (f − 10), heti zárral;
- a Holdtorony toronyőre (minden 12. emelet) a 48. emelettől: 1%, csak az első heti átlépésnél;
- a Holdfaló világ-boss: 2%, hetente egyszer jár ládája.

**Garantált jutalom (balszerencse-védelem):** ez szerveroldali számláló, nem kliensoldali ígéret.
- *Legendás-számláló:* minden 30+ kazamata-boss, amely nem adott Legendást, +1. 35-nél a következő ilyen boss garantáltan Legendást ad, és a számláló nullázódik.
- *Holdfény-számláló:* minden jogosult Holdkeltette-dobás +1. 50-nél garantált Holdkeltette jár, utána nullázódik.

**Zsákmány-szerencse (zs):** események, csapatbónusz, ital. Összesen legfeljebb +25%. A Kiváló–Legendás súlyokat szorozza (1 + zs)-vel, majd a tábla újranormálódik. A Holdkeltette esélyére **nem** hat.

**Osztályhoz igazítás:** a tárgy 65%-os eséllyel a felvevő karakter osztályának megfelelő alaptípusból készül. Ékszer és köpeny mindig megfelelő. Csapatban minden tag saját, külön generált zsákmányt kap.

---

## 2. Procedurális generálás

### 2.1 Alapelvek

- **Csak a szerver generál.** A kliens kész tárgyat kap (azonosító + megjelenítendő adatok), és soha nem küld statot.
- **Determinisztikus.** Ugyanabból a magból és tartalomverzióból mindig ugyanaz a tárgy születik. Ez auditálható, és hibajelentésnél újra előállítható.
- **Al-folyamok.** Minden lépés saját véletlen-folyamot kap. Ha később új lépés jön be, a többi lépés eredménye nem tolódik el.

### 2.2 A véletlen magja

```
mag      = első 8 bájt( SHA-256( szerver_titok | forrás_id | esemény_id | karakter_id | sorszám ) )
rng(lép) = SplitMix64( mag XOR fnv1a32(lépés_neve) )
```

- `forrás_id`: pl. `mob:ködös_határ:farkas_elit`, `bolt:kovács`, `kézmű:recept_142`.
- `esemény_id`: az ölés / vásárlás / készítés egyedi, szerver által kiosztott sorszáma.
- `sorszám`: hányadik tárgy az adott eseményből (0, 1, …).
- `szerver_titok` nincs a kliensnél, így a dobás nem jósolható meg előre.
- A Node beépített `crypto` modulja elég hozzá. Nem kell npm-csomag.
- A tárgy-példány a magot **és** a kiszámolt értékeket is tárolja (7. fejezet). Egy későbbi hangolás így nem írja át visszamenőleg a meglévő tárgyakat.

### 2.3 A generálás sorrendje (rögzített)

| # | Lépés | Al-folyam neve | Kimenet |
|---|---|---|---|
| 1 | Kontextus | – | forrás, szörnyszint, felvevő osztálya, zsákmány-szerencse, számlálók |
| 2 | Tárgyszint | `szint` | T |
| 3 | Ritkaság | `ritkasag` | fok (1–7) |
| 4 | Slot és alaptípus | `alap` | alaptípus-id |
| 5 | Alapértékek | `alapdobas` | g, sebzés / páncél / blokk / beépített |
| 6 | Módosítók | `mod` | lista: id, oldal, érték, dobás (u) |
| 7 | Foglalatok | `foglalat` | darabszám |
| 8 | Egyedi hatás | `hatas` | hatás-id vagy semmi |
| 9 | Név | `nev` | megjelenített név |
| 10 | Leírás | `leiras` | 2–4 mondat |
| 11 | Érték | – | ezüstérték (6.6) |
| 12 | Mentés | – | ellenőrző összeg, egy SQLite-tranzakció |

**2. Tárgyszint.**
- Szörny: T = szörnyszint + {−1, 0, 0, +1} egyike, 1 és 60 közé szorítva.
- Terepi boss: +1.
- Kazamata: a kazamata szintje.
- Bolt: T = L.
- Kézművesség: T = min(L, szakmaszint, a recept felső szintje).

**3. Ritkaság.**
- Az 1.7 táblájából dob, a zsákmány-szerencsével átsúlyozva.
- Utána a számlálókat nézi. Ha valamelyik telt, a garantált fok jár.
- Ha a dobott fok minimális tárgyszintje nagyobb T-nél, egy fokkal lejjebb lép, amíg megengedett nem lesz. Például T = 4-en a Remek-dobásból Kiváló lesz.

**4. Slot és alaptípus.**
- 65%-os eséllyel a felvevő osztályához illő tárgy jön, egyébként bármely osztályé.
- Slot-súlyok: Fő kéz 14, Mellékkéz 8, Fejfedő 9, Mellvért 9, Kesztyű 9, Öv 8, Nadrág 9, Csizma 9, Köpeny 7, Nyakék 6, Gyűrű 12. Az összeg 100.
- A slothoz illő alaptípusok közül a JSON-ban megadott súly szerint választ.

**5. Alapértékek:** az 1.5 képletei szerint, egyetlen g dobással.

**6. Módosítók.**
1. A darabszám (n) a ritkaságtól függ (1.6). Fókusz, totem és tegez +1-et kap.
2. Rögzített módosítók (Legendás, Holdkeltette) kerülnek előre, a JSON-ból.
3. Oldalkorlát: legfeljebb ⌈n/2⌉ előtag és ⌈n/2⌉ utótag.
4. Az **első szabad módosító** 55% eséllyel a célosztály fő statja (utótag). Fő stat: Vasgyám és Holdkóros – Erő; Hajnalvadász és Árnyjáró – Ügyesség; Garabonciás és Táltos – Értelem.
5. A többi helyre 50–50% eséllyel előtag vagy utótag jön. Ha az egyik oldal megtelt, a másik.
6. A jelöltek szűrése: slot engedi, T ≥ a módosító minimális szintje, még nincs a tárgyon, és a csoportkorlát nem sérül. Ezek közül súly szerint választ.
7. Érték: dobás u ∈ [0; 1), r = 0,85 + 0,30·u.
   - Lapos módosító: **érték = kerekít(K(T) × w × q × r)**
   - Százalékos módosító: **érték = (a + (b − a)·(T − 1)/59) × q × r**, egy tizedesre.

**Csoportkorlátok:**
- Elemi sebzés: legfeljebb 1 tárgyanként.
- Ellenállás: legfeljebb 2 tárgyanként (a „minden ellenállás” 2-nek számít).
- Alapstat: legfeljebb 2 különböző tárgyanként.

### 2.4 Módosító-táblák

**Utótagok** (birtokos lény-nevek). A név a tárgyszint-fokozattól függ: I = 1–19, II = 20–39, III = 40–60.

| id | Kategória | Hatás | Típus | w vagy (a→b) | Súly | Slotok | I | II | III |
|---|---|---|---|---|---|---|---|---|---|
| u_ero | Alapstat | Erő | lapos | w 1,0 | 100 | mind | a Borz | a Bölény | a Sárkánykígyó |
| u_ugy | Alapstat | Ügyesség | lapos | w 1,0 | 100 | mind | a Menyét | a Hiúz | a Szélanya |
| u_ert | Alapstat | Értelem | lapos | w 1,0 | 100 | mind | a Bagoly | a Remete | a Révült |
| u_kit | Alapstat | Kitartás | lapos | w 1,0 | 100 | mind | a Tölgy | a Bivaly | a Hegyóriás |
| u_akarat | Alapstat | Akarat | lapos | w 1,0 | 60 | mind | a Zarándok | a Vezeklő | a Hitvalló |
| u_szer | Alapstat | Szerencse | lapos | w 1,0 | 60 | mind | a Szarka | a Patkós | a Tündérfi |
| u_elet | Védő | Életerő | lapos | w 6,0 | 70 | páncél, ékszer, mellékkéz | a Vadkan | a Medve | az Ősmedve |
| u_lopas | Támadó | Életlopás % | százalék | 0,3 → 2,0 | 30 | fegyver, gyűrű | a Lidérc | a Lidérc | a Lidérc |
| u_gyogy | Hasznos | Gyógyítás ereje % | százalék | 2 → 12 | 40 | bot, dob, totem, szőttes, ékszer | a Javasasszony | a Javasasszony | a Javasasszony |
| u_forras | Hasznos | Erőforrás-visszatöltés % | százalék | 2 → 10 | 50 | fegyver, mellékkéz, fejfedő, nyakék | a Kútanyó | a Kútanyó | a Kútanyó |
| u_lehul | Hasznos | Lehűlés-csökkentés % | százalék | 1 → 6 | 40 | fejfedő, kesztyű, nyakék, mellékkéz | a Harangozó | a Harangozó | a Harangozó |
| u_mozog | Hasznos | Mozgássebesség % | százalék | 2 → 8 | 35 | csizma | a Szélkergető | a Szélkergető | a Szélkergető |

**Előtagok** (melléknevek):

| id | Kategória | Hatás | Típus | w vagy (a→b) | Súly | Slotok | Előtag | Min. T |
|---|---|---|---|---|---|---|---|---|
| e_krit | Támadó | Kritikus esély % | százalék | 1,0 → 5,0 | 60 | fegyver, kesztyű, gyűrű, nyakék | éles | 1 |
| e_kritseb | Támadó | Kritikus sebzés % | százalék | 4 → 20 | 50 | fegyver, kesztyű, nyakék | kegyetlen | 8 |
| e_gyors | Támadó | Támadási sebesség % | százalék | 1 → 6 | 50 | fegyver, kesztyű, gyűrű | szapora | 1 |
| e_tuz | Elemi | Tűzsebzés / ütés | lapos | w 0,5 | 40 | fegyver | parázsló | 1 |
| e_fagy | Elemi | Fagysebzés / ütés | lapos | w 0,5 | 40 | fegyver | dérlepte | 1 |
| e_vihar | Elemi | Viharsebzés / ütés | lapos | w 0,5 | 40 | fegyver | zengő | 6 |
| e_mereg | Elemi | Méregsebzés / ütés | lapos | w 0,5 | 40 | fegyver | fullánkos | 12 |
| e_hold | Elemi | Holdsebzés / ütés | lapos | w 0,5 | 30 | fegyver | holdsápadt | 18 |
| e_pancel | Védő | Páncél | lapos | w 2,5 | 80 | páncél, mellékkéz, köpeny | edzett | 1 |
| e_tuzell | Védő | Tűzellenállás % | százalék | 3 → 15 | 40 | páncél, ékszer | kormos | 1 |
| e_fagyell | Védő | Fagyellenállás % | százalék | 3 → 15 | 40 | páncél, ékszer | bundás | 1 |
| e_viharell | Védő | Viharellenállás % | százalék | 3 → 15 | 40 | páncél, ékszer | gyantás | 6 |
| e_meregell | Védő | Méregellenállás % | százalék | 3 → 15 | 40 | páncél, ékszer | ürmös | 12 |
| e_holdell | Védő | Holdellenállás % | százalék | 3 → 15 | 30 | páncél, ékszer | ráolvasott | 18 |
| e_mindell | Védő | Minden ellenállás % | százalék | 1,5 → 7 | 20 | páncél, köpeny, ékszer | szentelt | 24 |
| e_blokk | Védő | Blokkesély % | százalék | 2 → 8 | 50 | pajzs | pántos | 1 |

Az utótagok minimális tárgyszintje 1. A százalékos utótagoknak egyetlen nevük van, mert a nevük nem a szinttel, hanem a hatással azonosít.

Az elemi sebzés ütésenként adódik a fegyver min–max értékéhez. Egy fix ütésenkénti érték a gyors fegyvert jobban segítené, mert az többször üt. Ezért az elemi érték a fegyver ütésidejével is szorzódik, így a DPS-hozzájárulás minden fegyvernél azonos: **elemi = kerekít(K(T) × 0,5 × q × r × ütésidő)**. Mellékkézbe vett tőrnél és kurta kardnál ugyanez az ütésidő számít.

### 2.5 Egyedi hatások (Mesés, 25%)

Kisebb, feltételes hatások. Mindegyiknek van egy **-val/-vel alakú névtoldaléka** (2.6/5. szabály).

| id | Hatás | Név-főnév | Slot |
|---|---|---|---|
| h_villamfeny | Kritikus találat 20% eséllyel láncvillámot ugrat (2 cél, a találat 30%-a) | villámfény | fegyver |
| h_ludtoll | Kitérés után 2 mp-ig +15% mozgássebesség | lúdtoll | csizma, nadrág |
| h_tuzcsok | Égő célpont ellen +8% sebzés | tűzcsók | fegyver, kesztyű |
| h_dercsipes | A fagyott cél 10%-kal lassabban támad | dércsípés | fegyver |
| h_szentelt_viz | 30% élet alatt 5 mp-ig +20% gyógyulás | szenteltvíz | páncél, nyakék |
| h_harangszo | Erőforrás-képesség után 3 mp-ig +5% sebzés a közeli társaknak | harangszó | mellékkéz, nyakék |
| h_lidercfeny | Ölés után 2 mp alatt az élet 3%-a visszatöltődik | lidércfény | fegyver, gyűrű |
| h_csend | Hátulról mért találat +10% kritikus esélyt kap | csend | fegyver (Árnyjáró), köpeny |
| h_dobszo | Totem lerakásakor 4 mp-ig +6% támadási sebesség a csapatnak | dobszó | dob, totem |
| h_holdtolte | Szörnyalakban +5% életlopás | holdtölte | karmok, mellvért |

A hatás nem módosító-hely, hanem a meglévő 4 mellé jön. A hatás ereje nem skálázódik a szinttel, mert százalékos és feltételes.

### 2.6 Névgenerátor

Az alaptípus JSON-rekordja minden névalakot tárol. A nyelvtani szabályok csak akkor számolnak, ha egy alak hiányzik:
- `nev`: alapalak („vaskard”)
- `birtokos`: egyes szám 3. személyű birtokos alak („vaskardja”)
- `hangrend`: `mely` vagy `magas`

**Minták ritkaság szerint:**

| Fok | Minta | Példa |
|---|---|---|
| Kopott | [állapot-jelző] [alap] | Csorba vaskard |
| Közönséges | [alap] | Vaskard |
| Kiváló | [előtag] [alap] **vagy** [utótag] [alap-birtokos]: az elsőként dobott módosító oldala dönt | Éles vaskard / A Borz vaskardja |
| Remek | [utótag] [előtag] [alap-birtokos] | A Borz éles vaskardja |
| Mesés | mint a Remek, + egyedi hatásnál [hatás-főnév + -val/-vel] | A Hiúz szapora tőre villámfénnyel |
| Legendás | rögzített név a JSON-ból | Hajnalhasító |
| Holdkeltette | rögzített név + jelző „…” között | Ezüstkönny „a Holdat Sirató” |

Ha egy oldalon két módosító van, az **elsőként dobott** adja a névrészt.

**Állapot-jelzők (Kopott):**
- fém: csorba, rozsdás, repedt
- bőr és szőttes: foltos, molyrágta, szakadt
- ékszer: fakó, homályos
- fa (bot, íj, dob): korhadt, vetemedett

**Nyelvtani szabályok:**

1. **Névelő:** „a” mássalhangzó előtt, „az” magánhangzó előtt (a, á, e, é, i, í, o, ó, ö, ő, u, ú, ü, ű). A név elején nagybetű: „A”, „Az”.
2. **Kis- és nagybetű:** a név első betűje nagy. Az utótag lény-neve tulajdonnévként mindig nagy kezdőbetűs („a Bölény”). Az előtag és az alaptípus a név belsejében kisbetűs.
3. **Birtokos alak** (ha nincs a JSON-ban):
   - Magánhangzóra végződő tő: -ja/-je, a tővégi a → á, e → é (csizma → csizmája, kesztyű → kesztyűje).
   - Mássalhangzós tőnél a -a/-e és a -ja/-je választása szótári, ezért a JSON-ban **kötelező** megadni (kard → kardja, de tőr → tőre, buzogány → buzogánya, pajzs → pajzsa).
   - Hangrend: az utolsó összetételi tag dönt. Mély, ha van benne a, á, o, ó, u, ú, különben magas. A `számszeríj` utolsó tagja az „íj”, ezért magas: számszeríja.
   - Többes számú alaptípus: a birtokos többes alak tárolt (karmok → karmai).
4. **Melléknév a főnév előtt nem ragozódik:** „a Borz éles vaskardja”, nem „éleske”.
5. **-val/-vel toldalék** (egyedi hatás névrésze és a leírások):
   - Hangrend szerint -val vagy -vel.
   - Magánhangzós tőnél v-vel: a → á, e → é (szikra → szikrával).
   - Mássalhangzós tőnél a v hasonul, vagyis a tővégi mássalhangzó megkettőződik: tűz → tűzzel, csend → csenddel.
   - Kettős betűnél csak az első betű kettőződik: sz → ssz, zs → zzs, cs → ccs, gy → ggy, ny → nny, ty → tty, ly → lly (villámfény → villámfénnyel, dércsípés → dércsípéssel).
   - Ha a tő már hosszú mássalhangzóra végződik, nem lesz hármas: toll → tollal, lúdtoll → lúdtollal.
6. **Hosszkorlát:** legfeljebb 42 karakter. Ha hosszabb, először a hatás-rész marad el, aztán az előtag. A teljes adat a leírásban megmarad.
7. **Ütközésszűrő:** egy név nem tartalmazhat kétszer ugyanazt a szótövet. A szűrő egy kis tiltólistán is átfut, mert a véletlen szókapcsolat is lehet nevetséges.

**Algoritmus (pszeudokód):**

```
nev(t):
  ha t.fok == 1: return nagybetu(valaszt(allapot[t.anyag]) + " " + t.alap.nev)
  ha t.fok == 2: return nagybetu(t.alap.nev)
  ha t.fok >= 6: return t.rogzitett_nev
  E = első előtag, U = első utótag (dobási sorrendben)
  ha t.fok == 3:
     ha t.mod[0].oldal == "elo": s = E.nev + " " + t.alap.nev
     egyébként:                  s = nevelo(U.lenyfok(T)) + " " + U.lenyfok(T) + " " + t.alap.birtokos
  egyébként: s = nevelo(U...) + " " + U.lenyfok(T) + " " + E.nev + " " + t.alap.birtokos
  ha t.hatas: s += " " + val_vel(t.hatas.fonev)
  return rovidit(nagybetu(s), 42)
```

### 2.7 Leírás-generálás

A leírás 2–4 mondat. Minden mondat **kész mondat-töredék** a JSON-ban, így futás közben csak a -val/-vel és a birtokos alak képződik.

1. **Alapmondat:** az alaptípus 2–4 változatából egy (pl. vaskard: „Falusi kovács munkája, a markolatát bőrszíj tekeri.”).
2. **Előtag-mondat:** az első előtag 1–2 mondatából egy (pl. parázsló: „A pengéje alatt pattog a levegő, mint a tűzhely szélén.”).
3. **Utótag-mondat:** az első utótag mondata, a lény-fokozat szerint (pl. a Bölény: „Azt mondják, aki forgatja, nem hátrál meg.”).
4. **Ritkasági zárómondat:** Mesés tárgynál egy általános sor („Ilyet nem a vásárban vesz az ember.”). Legendásnál és Holdkeltettenél rögzített, kézzel írt történet.

A mechanikai adat (sebzés, páncél, módosítók, foglalatok, kötés, érték) **nem része** a leírásnak. A kliens külön blokkban, a szerver adataiból rajzolja ki.

---

## 3. Varázslat-rendszer: foglalatok, ékkövek, rúnák, fejlesztés, szettek

Három NPC dolgozik a hubban:
- **Kovács** (Holdkóros Falu, kohó): fejlesztés, foglalatfúrás, fémtárgy-javítás.
- **Kézműves** (műhely): bőr-, szőttes-, fa- és ékszerjavítás, ékkő-csiszolás.
- **Rúnavető** (a fogadó mögötti kunyhó): rúnavésés, átvarázslás.

### 3.1 Foglalatok

**Foglalat generáláskor** (2.3, 7. lépés):

| Fok | Feltétel | Foglalat |
|---|---|---|
| Kopott, Közönséges | – | 0 |
| Kiváló | T ≥ 15 | 15% eséllyel 1 |
| Remek | T ≥ 10 | 35% eséllyel 1 |
| Mesés | – | 1, és T ≥ 40 esetén 30% eséllyel 2 |
| Legendás | – | 1, és T ≥ 40 esetén 50% eséllyel 2 |
| Holdkeltette | – | 2 (rögzített) |

**Foglalatfúrás** a kovácsnál: +1 foglalat. A végső darabszám nem haladhatja meg sem a slot maximumát (1.1), sem a ritkasági plafont:

| Fok | Kopott | Közönséges | Kiváló | Remek | Mesés | Legendás | Holdkeltette |
|---|---|---|---|---|---|---|---|
| Fúrható foglalat-plafon | 0 | 1 | 1 | 2 | 2 | 3 | nem fúrható (2) |

A fúrás ára: `kerekít(V(T) × R_ár × 0,30 × (meglévő foglalatok + 1))` ezüst, plusz 1 db fokozati anyag (4.3). A fúrás mindig sikerül. A V(T) és az R_ár a 6.6 fejezetben van.

### 3.2 Ékkövek

**8 ékkőtípus:**

| Ékkő | Hatás | Típus | w vagy (a→b) |
|---|---|---|---|
| Parázskő | Erő | lapos | 1,0 |
| Szélkő | Ügyesség | lapos | 1,0 |
| Ködkő | Értelem | lapos | 1,0 |
| Gyökérkő | Kitartás | lapos | 1,0 |
| Vérkő | Életerő | lapos | 6,0 |
| Villámkő | Kritikus esély % | százalék | 1,0 → 5,0 |
| Jégkő | Minden ellenállás % | százalék | 1,5 → 7 |
| Lápkő | Erőforrás-visszatöltés % | százalék | 2 → 10 |

**7 csiszolási rang:**

| r | Rang | ρ(r) | A viselő min. szintje |
|---|---|---|---|
| 1 | Nyers | 0,100 | 1 |
| 2 | Hasított | 0,135 | 8 |
| 3 | Csiszolt | 0,170 | 16 |
| 4 | Fényes | 0,205 | 26 |
| 5 | Hibátlan | 0,240 | 36 |
| 6 | Királyi | 0,275 | 46 |
| 7 | Csillagos | 0,310 | 55 |

ρ(r) = 0,10 + 0,035 × (r − 1).

**Az ékkő ereje a viselő szintjéhez igazodik** (nem a tárgyhoz, és nem rögzített):
- lapos: `kerekít(K(L) × w × ρ(r))`
- százalékos: `(a + (b − a)·(L − 1)/59) × 2 × ρ(r)`, egy tizedesre

Ha a viselő szintje kisebb a rang minimumánál, a kő a legmagasabb megengedett rangon hat. Így egy 20. szintű karakter Királyi köve Csiszoltként működik. A régi kő tehát nem lesz „értéktelen”, és az új sem „túl erős”.

*Ellenőrző példa:* Fényes Parázskő egy 40. szintű viselőn: K(40) = 54,6; 54,6 × 1,0 × 0,205 = 11,19, kerekítve **+11 Erő**.

**Behelyezés és kivétel:**
- A behelyezés ingyenes. Foglalt foglalatba nem tehető kő: előbb ki kell venni.
- A kivétel **soha nem rombolja** a követ. Ára `kerekít(15 + K(L) × 2 × r)` ezüst.
- **Összeolvasztás** a Kézművesnél: 3 azonos típusú és rangú kő ad 1 db eggyel magasabb rangút. Ára `kerekít(40 × r²)` ezüst. Mindig sikerül.

**Ékkő-forrás:**
- Kazamata-bossok: 1 kő, a rang a kazamata szintsávjától függ (1–2 a Ködös Határban, 5–6 a Holdkapunál).
- Bányatelérek a Kísértő Bányában és a Fagyos Hegyvidéken: Nyers–Csiszolt kő.
- Bontás: Mesés és Legendás tárgyból kis eséllyel (4.2).

### 3.3 Fejlesztés (+1 … +12)

**Plafon:** `plafon = min(ritkasági plafon, ⌈T/5⌉)`. A ritkasági plafont az 1.6 adja. A legmagasabb érték **+12**, és ezt semmilyen hatás nem lépheti át. A szerver minden kérésnél ellenőrzi.

**Hatás:**
- Alapérték (sebzés min és max, páncél, pajzsblokk, ékszer beépített módosítója) × `F(n) = 1 + 0,035·n + 0,0015·n²`
- Lapos módosítók × `(1 + 0,01·n)`
- A százalékos módosítók nem nőnek. Így a krit és a sebesség nem száll el.

| n | +1 | +3 | +5 | +7 | +9 | +10 | +12 |
|---|---|---|---|---|---|---|---|
| F(n) | 1,037 | 1,119 | 1,213 | 1,319 | 1,437 | 1,500 | 1,636 |

**Költség** (n → n+1):

```
ezüst  = kerekít( V(T) × R_ár × 0,08 × (n+1)^1,5 )
anyag  = (2 + n) db fokozati fém vagy szál (4.3)
esszencia (a +7. lépéstől) = (n − 5) db, a tárgy ritkaságának megfelelő porból
```

A Holdkeltette tárgy esszencia helyett Holdport kér. A +10. lépéstől `5 × (n − 8)` Holdkő is kell.

**Sikeresély** a célszintre:

| Cél | +1–+4 | +5 | +6 | +7 | +8 | +9 | +10 | +11 | +12 |
|---|---|---|---|---|---|---|---|---|---|
| Esély | 100% | 90% | 80% | 70% | 60% | 50% | 40% | 30% | 25% |

**Kudarc:**
- **+5 … +8 célnál:** a szint marad, az anyag elvész, az ezüst fele visszajár.
- **+9 … +12 célnál:** a tárgy egy szintet visszaesik, de +8 alá soha. Az anyag elvész, ezüst nem jár vissza.
- **Ezüstkapocs** (15 Holdkő, 6.3): egy próbálkozásnál megakadályozza a visszaesést. Az esélyt nem növeli.
- **A tárgy soha nem semmisül meg.**
- **Kitartás-bónusz:** minden kudarc ugyanarra a célszintre +5 százalékponttal növeli a következő esélyt. Ez a tárgyon tárolódik, és siker után nullázódik.
- A Holdkeltette tárgy kudarc esetén sosem esik vissza.

**Determinisztikus dobás:** `hash(szerver_titok, tárgy_uid, célszint, próbálkozás_sorszáma)`. A kapcsolat bontása, az újracsatlakozás vagy a megszakítás nem ad új dobást. A kérés egyetlen tranzakció: levonás, dobás, eredmény.

### 3.4 Javítás

- **Tartósság:** 0–100.
- **Kopás:**
  - halálkor −5 minden felszerelt tárgyon (A rész 4.10);
  - fegyveren −1 minden 150. ütés után;
  - páncélon −1 minden 150. kapott találat után, egy véletlen páncél-sloton.
- **0 tartósság:** a tárgy hatástalan (mintha nem lenne felszerelve), de nem törik el.
- **Javítás NPC-nél:** `kerekít(hiányzó pont × V(T) × R_ár × 0,004)` ezüst.
- **Javítókészlet** (Kézműves-recept): terepen 25 pontot javít, 30 mp-es lehűléssel.
- A Holdkeltette tárgy fele ilyen gyorsan kopik.

### 3.5 Rúnavésés és átvarázslás

**Rúnavésés** (enchant): Kopott kivételével minden tárgynak **1 véset-helye** van. A rúna egy extra hatást ad, amely nem számít bele a módosítók számába. Az értékét a tárgy szintje adja, q = 0,9 szorzóval.

| Rúna | Hatás | w vagy (a→b) | Slot |
|---|---|---|---|
| Tüske | Visszavert közelharci sebzés % | 3 → 12 | páncél, pajzs |
| Fecske | Mozgássebesség % | 1 → 4 | csizma, nadrág |
| Szem | Kritikus esély % | 0,5 → 2,5 | fegyver, fejfedő |
| Kút | Erőforrás-visszatöltés % | 1 → 5 | fegyver, mellékkéz |
| Pajzs | Páncél (lapos) | w 1,2 | páncél, köpeny |
| Tölgy | Életerő (lapos) | w 3,0 | páncél, ékszer |
| Szikra | Elemi sebzés / ütés (a fegyver elemét követi, ha nincs, vihar) | w 0,25 × ütésidő | fegyver |

- Vésés ára: `kerekít(V(T) × R_ár × 0,15)` ezüst + maga a rúna. A rúna kazamatából, bontásból és Kézműves-receptből jön.
- Ha már van véset, a felülírás előtt a kliens **külön megerősítést kér**. A régi rúna elvész, kivéve, ha előtte **kivéseted**: ez a vésés árának felébe kerül, és a rúna sértetlenül visszakerül a táskába.

**Átvarázslás** (egy módosító újradobása):
1. Válassz ki egy módosítót. A tárgyon ez lesz a **zárolt index**: a későbbi átvarázslások csak ezt a helyet érinthetik.
2. A szerver 3 jelöltet mutat: a régi módosítót új dobással, és 2 új módosítót ugyanarról az oldalról (előtag vagy utótag), a 2.3 szabályai szerint.
3. Kiválasztod az egyiket. A név a 2.6 szabályai szerint újraképződik.

További szabályok:
- **Ár:** `kerekít(V(T) × R_ár × 0,20 × 1,4^k)` ezüst, ahol k az eddigi átvarázslások száma a tárgyon. Plusz 1 db ritkasági esszencia. Tárgyanként legfeljebb 20 alkalom.
- **Nem lehet:** Kopott és Holdkeltette tárgyon, illetve Legendás tárgy rögzített módosítóján.
- **Nincs kudarc.** A 3 jelölt magja `hash(tárgy_uid, k)`, így a kilépés és a visszalépés nem ad új jelölteket.

### 3.6 Szettek

**Szabályok:**
- A szettdarab **Mesés** ritkaságú, T ≥ 30. Kötött kazamatából esik (kazamata-boss Mesés dobásánál 30% eséllyel szettdarab lesz).
- A neve rögzített: a darab neve és a szett neve.
- Módosítói: 2 rögzített (a JSON-ból) + 2 véletlen (a 2.3 szerint). Egyedi hatása nincs, ezt a szettbónusz pótolja.
- A szettdarab tárgyszintje a dobáskori szintet követi. A bónuszok százalékosak, így egy szint felett is érvényesek.
- Egy szettnek pontosan 6 különböző darabja van. Két egyforma darab (pl. két azonos szettgyűrű) 1-nek számít.
- Bónusz 2, 4 és 6 darabnál jár. A bónuszok összeadódnak.

| # | Szett | Osztály | Darabok (slot) | Forrás |
|---|---|---|---|---|
| 1 | A Kapuőr Esküje | Vasgyám | fejfedő, mellvért, kesztyű, öv, nadrág, pajzs | Hollókő Vára |
| 2 | Pirkadati Nyomolvasó | Hajnalvadász | íj, tegez, fejfedő, mellvért, nadrág, csizma | Fagyos Hegyvidék |
| 3 | A Fergetegfaggató | Garabonciás | bot, fejfedő, mellvért, kesztyű, nadrág, köpeny | Fagyos Hegyvidék |
| 4 | Révület Öltözete | Táltos | dob, totem, fejfedő, mellvért, öv, csizma | Tűzmadár Pusztája |
| 5 | A Hallgatag Penge | Árnyjáró | tőr, kurta kard (mellékkéz), fejfedő, mellvért, kesztyű, csizma | Hollókő Vára |
| 6 | Teliholdas Bunda | Holdkóros | karmok, fejfedő, mellvért, kesztyű, öv, nadrág | Tűzmadár Pusztája |
| 7 | Lidércfény Ékszerei | bármely | nyakék, gyűrű, köpeny, öv, csizma, kesztyű | Holdkapu |

**Bónuszok:**

| Szett | 2 darab | 4 darab | 6 darab |
|---|---|---|---|
| A Kapuőr Esküje | +10% blokkesély | Blokkolás után 3 mp-ig +12% páncél, legfeljebb 3-szor halmozódik | A terelés 4 mp-ig 15%-kal csökkenti a 8 m-en belüli társak kapott sebzését |
| Pirkadati Nyomolvasó | +6% kritikus esély | Csapda kioldásakor a következő lövés +25% sebzést okoz | 12 m-nél távolabbi célra +15% sebzés, és minden 5. lövés átüti a célt |
| A Fergetegfaggató | +10% Szikra-visszatöltés | A villám-varázslat 20% eséllyel újra lecsap, 50%-os erővel | Ha a területi varázslat legalább 3 célt talál, 4 mp-ig −15% lehűlés |
| Révület Öltözete | +10% gyógyítás ereje | Totem lerakásakor a körében állók életük 5%-ának megfelelő pajzsot kapnak | Alakváltás után 6 mp-ig a gyógyítás 20%-a sebzésként a legközelebbi ellenségbe csap |
| A Hallgatag Penge | +8% támadási sebesség | Hátba támadásnál +20% kritikus sebzés | Ölés után 1,5 mp láthatatlanság (30 mp lehűlés) |
| Teliholdas Bunda | +10% Vadság-termelés | Szörnyalakban, 50% élet alatt +8% életlopás | A szörnyalak 3 mp-cel tovább tart. Ha 20% élet alatt lépsz ki belőle, 2 mp sebezhetetlenség jár (90 mp lehűlés) |
| Lidércfény Ékszerei | +5% mozgássebesség | Ölésnél 15% eséllyel lidérc idéződik 6 mp-re, amely a viselő sebzésének 25%-ával támad | +8% minden ellenállás. Halálos ütés helyett 1 életerőn maradsz (5 percenként egyszer) |

A harc-rész felülírhatja a számokat, ha az osztály-képességek ezt kívánják. A szerkezet (2/4/6, százalékos hatás) marad.

### 3.7 Legendás tárgyak

**Szabályok:**
- Rögzített név, alaptípus, 2 rögzített módosító, 1 rögzített legendás hatás. Mellé 2 véletlen módosító jön.
- T ≥ 30. A tárgyszint a dobáskori szintet követi, így ugyanaz a Legendás több szinten is eshet.
- Felvételkor fiókhoz kötődik. Bontható (4.2).
- Kovácsolható, de csak a ritka **legendás mintarajzból** (4.4).

**Indulókészlet:**

| Név | Alaptípus | Osztály | Rögzített módosítók | Legendás hatás |
|---|---|---|---|---|
| Hajnalhasító | íj | Hajnalvadász | Ügyesség, Kritikus esély | Minden új célpontra leadott első lövés biztos kritikus találat |
| Vén Harangöntő | buzogány | Vasgyám | Erő, Életerő | Minden 4. ütés 1,5 m-es körben 0,6 mp-re elkábít |
| Ördögszekér | bot | Garabonciás | Értelem, Lehűlés-csökkentés | A forgószél-varázslat a célzás irányába halad, és magába húzza a kis ellenségeket |
| Égigérő Dob | dob | Táltos | Értelem, Gyógyítás ereje | Gyógyításkor a túlgyógyítás 40%-a pajzzsá alakul (max. az élet 10%-a) |
| Kísértetfog | tőr | Árnyjáró | Ügyesség, Kritikus sebzés | Kritikus találat után 1 mp-ig nem lehet célba venni |
| Ezüstsörény | mellvért (bőrvért) | Holdkóros | Erő, Kitartás | Szörnyalakba váltáskor az élet 12%-a visszatöltődik |
| Mostohák Gyűrűje | gyűrű | bármely | Kitartás, Minden ellenállás | Az első kapott sebzés 10 mp-enként 30%-kal kisebb |
| Szélkötő Csizma | csizma (bármely család) | bármely | Ügyesség, Mozgássebesség | Kitérés után 2 mp-ig a mozgás nem lassítható |

### 3.8 A Holdkeltette fok

- **Forrás:** csak a 1.7-ben leírt két forrás és a Holdfény-számláló. Bolt, piac, kézművesség, esemény-bolt **nem** adhat Holdkeltette tárgyat.
- **T = 60** mindig.
- **Szunnyadó állapot:** a tárgy szunnyadva esik. Felszerelhető, de a Holdhatása nem él. A **Holdébresztés** ára 60 Holdkő + 10 Holdpor, és egyszeri.
- **Egyedi:** karakterenként egy azonos nevű lehet. Egyszerre legfeljebb 2 Holdkeltette tárgy lehet felszerelve.
- **Kötés:** felvételkor karakterhez. Nem kereskedhető, nem adható át, nem bontható, nem varázsolható át, és nem fúrható bele foglalat.
- **Megengedett:** fejlesztés +12-ig (visszaesés nélkül, 3.3), rúnavésés, ékkő a 2 rögzített foglalatba.
- **Holdoltár:** a nem kellő Holdkeltette tárgy feláldozható. 40 Holdkő jár érte (ébresztett tárgynál), illetve 15 Holdkő (szunnyadónál). Ez **mindig kevesebb**, mint amennyibe az ébresztés került, így nincs Holdkő-hurok.
- **Holdfázis:** a játékbeli hold 8 valós napos ciklusban jár. A Holdhatás teliholdkor ×1,10, újholdkor ×0,95 erővel hat, közte lineárisan változik. Csak ízesítés, nem kényszer.

**Indulókészlet:**

| Név | Alaptípus | Osztály | Rögzített módosítók (3) | Holdhatás |
|---|---|---|---|---|
| Ezüstkönny „a Holdat Sirató” | bot | Garabonciás, Táltos | Értelem, Lehűlés-csökkentés, Holdsebzés | Minden 8. varázslat holdsugarat idéz a célra: 3 mp alatt a fegyver átlagsebzésének 400%-a holdsebzésként |
| Holdfogó „Kútba Nézett” | mellvért (vértezet) | Vasgyám | Erő, Életerő, Minden ellenállás | Ha 2 mp alatt az élet 25%-ánál többet veszítenél, a többlet 4 mp alatt, elosztva érkezik (20 mp lehűlés) |
| Farkasének „Kilencedik Éj” | karmok | Holdkóros | Erő, Életlopás, Kritikus sebzés | Szörnyalakban minden kritikus találat 1 mp-cel meghosszabbítja az alakot (legfeljebb +8 mp alakonként) |

---

## 4. Kézművesség

### 4.1 Szakmák

| Szakma | NPC / állomás | Mit készít | Mit javít |
|---|---|---|---|
| Kovács | kohó | fémfegyverek (kard, buzogány, tőr, kurta kard, karmok, számszeríj), vértezet, pajzs | fémtárgyak |
| Kézműves | műhely | bőrvért, szőttes, köpeny, fafegyverek (íj, bot, dob), könyv, mécses, totem, tegez, ékszer, javítókészlet | minden más |

- Minden karakter mindkét szakmát tanulhatja.
- Szakmaszint: 1–60, szakmánként külön. Egy szinthez szükséges szakma-XP: `XP(n → n+1) = 50 + 12·n^1,4`. Egy készítés `10 × anyagfokozat` XP-t ad.
- **A készített tárgy szintje:** `T = min(L, szakmaszint, a recept felső szintje)`.

### 4.2 Bontás

Bármely tárgy bontható, kivéve a Holdkeltettét. A bontás a tárgyat megsemmisíti, nyersanyag jár érte. A foglalatokban lévő köveket és a rúnát a szerver **előbb visszarakja a táskába**. Ha nincs hely, a bontás nem indul el.

**Alaphozam** (a tárgyszint fokozatának anyagából):
- kétkezes fegyver: 4
- fegyver, mellvért, nadrág: 3
- egyéb páncél és mellékkéz: 2
- ékszer: 1
- fejlesztett tárgynál ehhez jön még ⌊n/2⌋ db

**Esszencia-hozam:**

| Fok | Esszencia | Ritka extra (a tárgy uid-jából képzett determinisztikus dobással) |
|---|---|---|
| Kopott | 1 Pernye | – |
| Közönséges | 2 Pernye | – |
| Kiváló | 2 Fénypor + 1 Pernye | – |
| Remek | 2 Égszínpor | 30%: +1 Fénypor |
| Mesés | 2 Lidércpor | 10%: 1 rúna, 5%: 1 ékkő (Nyers–Fényes) |
| Legendás | 3 Aranyszikra + 1 Lidércpor | 20%: 1 rúna |

**Csökkentett hozam:**
- **Boltban vett** tárgy (jelző: `bolti`): csak 1 Pernye.
- **Készített** tárgy (jelző: `keszitett`): minden hozam fele, lefelé kerekítve, de legalább 1 Pernye.

### 4.3 Nyersanyagok

Öt anyagfokozat, a tárgyszint-sávok szerint:

| Fokozat | T | Fém | Szál (bőr / kelme) | Fa | Hol |
|---|---|---|---|---|---|
| I | 1–12 | Gyepvas | Nyersbőr / Kender | Fűzfa | Ködös Határ, Suttogó Erdő |
| II | 13–24 | Bányavas | Cserzett bőr / Len | Kőris | Elátkozott Szántók, Sóhajtó Mocsár |
| III | 25–36 | Feketevas | Lápbőr / Gyapjú | Tiszafa | Kísértő Bánya, Hollókő Vára |
| IV | 37–48 | Csillagvas | Fagyott irha / Selyem | Vasfa | Fagyos Hegyvidék |
| V | 49–60 | Égvas | Parázsirha / Holdselyem | Villámfa | Tűzmadár Pusztája, Holdkapu |

**Esszenciák:** Pernye < Fénypor < Égszínpor < Lidércpor < Aranyszikra. Ezeket csak bontás adja.

**Holdpor:** a Holdkapu és a Holdtorony 40. emelet feletti ellenfeleiből esik. Bontás nem adja. A Holdkeltette tárgyak fejlesztéséhez és ébresztéséhez kell.

**Gyűjtés:**
- bányatelér (fém, ékkő);
- nyúzás vadállatból (bőr);
- favágás (fa);
- a kelme szörnyzsákmányból és NPC-ből jön.

A telér és a fa a zónában mindenki számára külön (személyes) példány. Így nincs „telér-lopás”, és nincs bot-verseny a csomópontokért. Csomópontonként 10 perc az újraéledés, karakterenként.

**NPC-bolt:** az I–II. fokozatú anyagot fix áron árulja: `V(T_sáv_közepe) × 0,05` darabonként. Az NPC minden anyagot az ár 10%-áért vesz vissza.

### 4.4 Receptek logikája

A recept (mintarajz) JSON-rekord:
- kimeneti alaptípus;
- anyagfokozat;
- bemenetek;
- ezüstdíj;
- Ihlet-költség.

A kimenet **nem kézzel írt tárgy**: a recept a 2. fejezet generátorát hívja `kézmű` forrással. A ritkaságot a felhasznált **katalizátor** szabja meg.

**Anyagigény:**

```
fokozati anyag = kerekít( (6 + 2·fokozat) × slot-tényező )
   slot-tényező: kétkezes 1,5 · mellvért, nadrág 1,2 · egyéb 1,0 · ékszer 0,8
ezüstdíj       = kerekít( V(T) × 0,15 )
Ihlet          = 6 × fokozat
```

**Katalizátor és ritkaság:**

| Katalizátor | Közönséges | Kiváló | Remek | Mesés | Feltétel |
|---|---|---|---|---|---|
| nincs | 60% | 35% | 5% | – | – |
| 3 Fénypor | – | 60% | 35% | 5% | – |
| 3 Égszínpor | – | – | 70% | 30% | T ≥ 6 |
| 3 Lidércpor | – | – | – | 100% | T ≥ 12 |

- Kopott tárgy nem készíthető.
- **Legendás mintarajz:** kazamata-bossból esik, egyszer használatos. Bemenete 10 Aranyszikra, 2 Lidércpor, a fokozat anyagának háromszorosa és `V(T) × 2` ezüst. A kimenet a rajz által megadott Legendás tárgy (3.7), szabad módosítókkal.
- **Mesterdarab-számláló:** ha 15 egymást követő készítés egyike sem lett Remek vagy jobb, a 16. legalább Remek lesz.
- **Kísérlet nincs:** a készítés magja `hash(szerver_titok, karakter_id, recept_id, készítés_sorszáma)`. A megszakítás nem ad új dobást.

**Kiegészítő receptek:**
- javítókészlet: 2 Ihlet, 2 db fokozati anyag;
- ékkő-összeolvasztás: 2 Ihlet (3.2);
- rúnakészítés: 10 Ihlet, 4 Égszínpor + 1 Lidércpor, véletlen rúna.

### 4.5 Napi korlátok és exploit-védelem

| Korlát | Érték | Mit véd ki |
|---|---|---|
| Ihlet | fiókonként 150 / nap, legfeljebb 300 halmozható | alternatív karakteres anyagfarmot, botot |
| Bontás teljes hozammal | 80 tárgy / nap / fiók | tömeges bolti vagy piaci felvásárlás bontásra |
| Bontás 81–200. tárgy | csak a fokozati anyag fele, esszencia nélkül | ugyanezt |
| Bontás 200 felett | tiltva aznap | ugyanezt |
| Bolti tárgy bontása | 1 Pernye | „vegyél–bonts” ezüst → esszencia hurkot |
| Készített tárgy NPC-ára | a normál ár 50%-a | „készíts–adj el” ezüstgyárat |
| Készített tárgy bontása | 50% hozam | „készíts–bonts” anyag-sokszorozást |
| NPC anyag-visszavásárlás | 10% | ezüstpénzmosást anyagon keresztül |
| Determinisztikus mag | – | megszakításos újrapróbálkozást |

A számlálók UTC 04:00-kor nullázódnak, egyszerre a napi táblával.

---

## 5. Mintatárgyak (12 db, számolt értékekkel)

**Számítási megállapodás:**
- Minden alapérték és módosító először kerekül, és ez kerül tárolásra.
- A fejlesztési szorzó a tárolt, kerekített értéket szorozza, majd újra kerekít.
- r = 0,85 + 0,30·u. Az u és a g a tárgy magjából jön. Itt kiírva szerepelnek, hogy a számolás ellenőrizhető legyen.
- Az Érték (Ér) képlete a 6.6 fejezetben van. NPC-eladási ár = Ér × 20%.

Képletek röviden: K(T) = 3 + 0,85T + 0,011T², D(T) = 3 + 1,4T + 0,04T², P(T) = 6 + 2,2T + 0,03T², V(T) = 20 + 3,2·T^1,7.

### 5.1 Rozsdás kard — Kopott, T3, Vasgyám

- Alaptípus: kard (egykezes, ütésidő 1,0, s = 0,15). B = 0,80, g = 0,98.
- D(3) = 7,56. Átlagütés = 7,56 × 0,80 × 1,00 × 1,0 × 0,98 = 5,927.
- **Sebzés: 5–7.** (5,927 × 0,85 = 5,04 → 5; 5,927 × 1,15 = 6,82 → 7)
- Módosító: nincs. Foglalat: 0. Fejlesztési plafon: min(+3, ⌈3/5⌉ = 1) = **+1**.
- Név: Kopott fém tárgy, állapot-jelző a „rozsdás”.
- Érték: V(3) = 40,71; × 0,3 = **12** ezüst. NPC: 2 ezüst.
- Leírás: „Falusi kovács munkája, a markolatát bőrszíj tekeri. Több esőt látott, mint csatát.”

### 5.2 Íj — Közönséges, T8, Hajnalvadász

- Alaptípus: íj (kétkezes, H = 1,35, ütésidő 1,1, s = 0,15). B = 1,00, g = 1,02.
- D(8) = 16,76. Átlagütés = 16,76 × 1,00 × 1,35 × 1,1 × 1,02 = 25,386.
- **Sebzés: 22–29.** (21,58 → 22; 29,19 → 29)
- Módosító (n = 1): u_ugy, u = 0,40 → r = 0,970. K(8) = 10,504; 10,504 × 1,0 × 0,80 × 0,970 = 8,15 → **+8 Ügyesség**.
- Név: Közönséges, csak az alaptípus: **„Íj”**.
- Plafon: min(+5, ⌈8/5⌉ = 2) = +2.
- Érték: V(8) = 129,75 × 0,6 × 1,3 (kétkezes) = **101** ezüst. NPC: 20.

### 5.3 A Bagoly köntöse — Kiváló, T15, Táltos

- Alaptípus: köntös (Szőttes mellvért, C = 0,40, S = 1,00). B = 1,04, g = 1,01.
- P(15) = 45,75. 45,75 × 0,40 × 1,00 × 1,04 × 1,01 = 19,22 → **Páncél 19**.
- Módosítók (n = 2, q = 0,90, K(15) = 18,225):
  1. u_ert (célzott, fő stat), u = 0,70 → r = 1,060: 18,225 × 0,90 × 1,060 = 17,39 → **+17 Értelem**
  2. e_tuzell, u = 0,25 → r = 0,925: (3 + 12 × 14/59) = 5,8475; × 0,90 × 0,925 = 4,87 → **+4,9% tűzellenállás**
- Foglalat: T ≥ 15, a 15%-os dobás sikerült → **1**.
- Név: Kiváló, az első módosító utótag, I. fokozat („a Bagoly”) + birtokos „köntöse”.
- Plafon: min(+7, 3) = +3.
- Érték: V(15) = 339,53 × 1,0 × 1,1 (1 foglalat) = **373**. NPC: 75.

### 5.4 Éles gyűrű — Kiváló, T22, Árnyjáró találta

- Alaptípus: gyűrű, beépített Életerő. K(22) = 27,024. B = 1,04, g = 0,97.
- Beépített: 27,024 × 3 × 1,04 × 0,97 = 81,79 → **+82 Életerő**.
- Módosítók (q = 0,90):
  1. e_krit, u = 0,55 → r = 1,015: (1 + 4 × 21/59) = 2,4237; × 0,90 × 1,015 = 2,21 → **+2,2% kritikus esély**
  2. u_ugy, u = 0,10 → r = 0,880: 27,024 × 0,90 × 0,880 = 21,40 → **+21 Ügyesség**
- Foglalat: 0. Név: az első módosító előtag → „Éles gyűrű”.
- Plafon: min(+7, ⌈22/5⌉ = 5) = +5.
- Érték: V(22) = 632,73 → **633**. NPC: 127.

### 5.5 A Remete zengő varázskönyve — Remek, T27, Garabonciás

- Alaptípus: varázskönyv (egykezes, ütésidő 1,0, s = 0,10). B = 1,08, g = 1,00.
- D(27) = 69,96. Átlagütés = 69,96 × 1,08 = 75,557.
- **Sebzés: 68–83.** (68,00 → 68; 83,11 → 83)
- Módosítók (n = 3, q = 1,00, K(27) = 33,969):
  1. u_ert, u = 0,80 → r = 1,090: 33,969 × 1,090 = 37,03 → **+37 Értelem**
  2. e_vihar, u = 0,50 → r = 1,000: 33,969 × 0,5 × 1,000 × 1,0 (ütésidő) = 16,98 → **+17 viharsebzés / ütés**
  3. u_forras, u = 0,30 → r = 0,940: (2 + 8 × 26/59) = 5,5254; × 0,940 = 5,19 → **+5,2% erőforrás-visszatöltés**
- Foglalat: a 35%-os dobás nem sikerült → 0.
- Név: első utótag II. fokozat („a Remete”) + első előtag („zengő”) + birtokos.
- Plafon: min(+9, 6) = +6.
- Érték: V(27) = 887,90 × 1,8 = **1598**. NPC: 320.

### 5.6 A Bölény kegyetlen karmai — Remek, T33, Holdkóros

- Alaptípus: karmok (kétkezes, H = 1,35, ütésidő 0,6, s = 0,18). B = 1,08, g = 0,99.
- D(33) = 92,76. Átlagütés = 92,76 × 1,08 × 1,35 × 0,6 × 0,99 = 80,335.
- **Sebzés: 66–95.** (65,88 → 66; 94,80 → 95)
- Módosítók (q = 1,00, K(33) = 43,029):
  1. u_ero, u = 0,62 → r = 1,036: 43,029 × 1,036 = 44,58 → **+45 Erő**
  2. e_kritseb, u = 0,90 → r = 1,120: (4 + 16 × 32/59) = 12,678; × 1,120 = 14,20 → **+14,2% kritikus sebzés**
  3. u_lopas, u = 0,15 → r = 0,895: (0,3 + 1,7 × 32/59) = 1,2220; × 0,895 = 1,09 → **+1,1% életlopás**
- Foglalat: **1** (a 35%-os dobás sikerült).
- Név: többes számú alaptípus, birtokos többes alak: „karmai”.
- Plafon: min(+9, 7) = +7.
- Érték: V(33) = 1240,74 × 1,8 × 1,1 × 1,3 = **3194**. NPC: 639.

### 5.7 A Bivaly pántos pajzsa — Mesés, T38, Vasgyám

- Alaptípus: pajzs (Vértezet, C = 1,00, S = 0,90). B = 1,12, g = 1,03.
- P(38) = 132,92. 132,92 × 0,90 × 1,12 × 1,03 = 138,00 → **Páncél 138**.
- Blokk: (12 + 3,8) × 1,12 = 17,70 → **17,7%**.
- Módosítók (n = 4, q = 1,08, K(38) = 51,184). A célzott dobás (55%) nem sikerült, ezért az első módosító súly szerint jött:
  1. u_kit, u = 0,33 → r = 0,949: 51,184 × 1,08 × 0,949 = 52,46 → **+52 Kitartás**
  2. e_blokk, u = 0,77 → r = 1,081: (2 + 6 × 37/59) = 5,7627; × 1,08 × 1,081 = 6,73 → **+6,7% blokkesély**
  3. u_elet, u = 0,48 → r = 0,994: 51,184 × 6 × 1,08 × 0,994 = 329,68 → **+330 Életerő**
  4. e_pancel, u = 0,05 → r = 0,865: 51,184 × 2,5 × 1,08 × 0,865 = 119,54 → **+120 Páncél**
- Egyedi hatás: a 25%-os dobás nem sikerült. Foglalat: 1 (T < 40, nincs második dobás).
- Kötés: felszereléskor. Plafon: min(+10, 8) = +8.
- Érték: V(38) = 1571,61 × 3,2 × 1,1 = **5532**. NPC: 1106.
- Összes blokk: 17,7 + 6,7 = 24,4%.

### 5.8 A Szélanya bundás bőrcsizmája lúdtollal — Mesés, T44, Hajnalvadász

- Alaptípus: bőrcsizma (Bőrvért, C = 0,65, S = 0,45). B = 1,12, g = 0,97.
- P(44) = 160,88. 160,88 × 0,65 × 0,45 × 1,12 × 0,97 = 51,12 → **Páncél 51**.
- Módosítók (q = 1,08, K(44) = 61,696):
  1. u_ugy (célzott), u = 0,91 → r = 1,123: 61,696 × 1,08 × 1,123 = 74,83 → **+75 Ügyesség**
  2. e_fagyell, u = 0,20 → r = 0,910: (3 + 12 × 43/59) = 11,7458; × 1,08 × 0,910 = 11,54 → **+11,5% fagyellenállás**
  3. u_mozog, u = 0,66 → r = 1,048: (2 + 6 × 43/59) = 6,3729; × 1,08 × 1,048 = 7,21 → **+7,2% mozgássebesség**
  4. e_pancel, u = 0,38 → r = 0,964: 61,696 × 2,5 × 1,08 × 0,964 = 160,58 → **+161 Páncél**
- Egyedi hatás: **lúdtoll** (kitérés után 2 mp-ig +15% mozgássebesség).
- Név: III. fokozatú utótag („a Szélanya”) + „bundás” + „bőrcsizmája” + lúdtoll → „lúdtollal” (a hosszú ll nem lesz hármas). 39 karakter, belefér a 42-be.
- Foglalat: 1 (a csizma slot-maximuma 1, ezért a második dobás elmarad).
- Plafon: min(+10, 9) = +9.
- Érték: V(44) = 2010,76 × 3,2 × 1,1 = **7078**. NPC: 1416.

### 5.9 Ördögszekér — Legendás, T50, Garabonciás

- Alaptípus: bot (kétkezes, H = 1,35, ütésidő 1,4, s = 0,20). B = 1,16, g = 1,01.
- D(50) = 173. Átlagütés = 173 × 1,16 × 1,35 × 1,4 × 1,01 = 383,08.
- **Sebzés: 306–460.** (306,46 → 306; 459,69 → 460)
- Módosítók (q = 1,15, K(50) = 73,0). Rögzített: 1–2. Véletlen: 3–4. A két rögzített utótag kitölti az utótag-oldalt (⌈4/2⌉ = 2), ezért a véletlenek előtagok.
  1. u_ert, u = 0,72 → r = 1,066: 73,0 × 1,15 × 1,066 = 89,49 → **+89 Értelem**
  2. u_lehul, u = 0,45 → r = 0,985: (1 + 5 × 49/59) = 5,1525; × 1,15 × 0,985 = 5,84 → **+5,8% lehűlés-csökkentés**
  3. e_krit, u = 0,85 → r = 1,105: (1 + 4 × 49/59) = 4,3220; × 1,15 × 1,105 = 5,49 → **+5,5% kritikus esély**
  4. e_vihar, u = 0,12 → r = 0,886: 73,0 × 0,5 × 1,15 × 0,886 × 1,4 = 52,07 → **+52 viharsebzés / ütés**
- Legendás hatás: a forgószél a célzás irányába halad, és magába húzza a kis ellenségeket.
- Foglalat: 1 + a második (T ≥ 40, 50%) sikerült → **2**.
- Kötés: felvételkor fiókhoz. Plafon: min(+12, 10) = +10.
- Érték: V(50) = 2494,00 × 6,0 × 1,2 × 1,3 = **23 344**. NPC: 4669.

### 5.10 Kísértetfog +8 — Legendás, T55, Árnyjáró

- Alaptípus: tőr (fő kéz, H = 1,00, ütésidő 0,7, s = 0,10). B = 1,16, g = 0,96.
- D(55) = 201. Átlagütés = 201 × 1,16 × 0,7 × 0,96 = 156,68.
- Tárolt sebzés: 141–172 (141,02 → 141; 172,35 → 172).
- **+8 fejlesztés:** F(8) = 1 + 0,28 + 0,096 = 1,376. 141 × 1,376 = 194,0 → 194; 172 × 1,376 = 236,7 → 237. **Sebzés: 194–237.**
- Módosítók (q = 1,15, K(55) = 83,025):
  1. u_ugy (rögzített), u = 0,58 → r = 1,024: 83,025 × 1,15 × 1,024 = 97,77 → 98. Fejlesztve: 98 × 1,08 = 105,84 → **+106 Ügyesség**
  2. e_kritseb (rögzített), u = 0,36 → r = 0,958: (4 + 16 × 54/59) = 18,644; × 1,15 × 0,958 = 20,54 → **+20,5% kritikus sebzés** (százalékos, nem nő)
  3. u_lopas, u = 0,95 → r = 1,135: (0,3 + 1,7 × 54/59) = 1,8559; × 1,15 × 1,135 = 2,42 → **+2,4% életlopás**
  4. e_gyors, u = 0,21 → r = 0,913: (1 + 5 × 54/59) = 5,5763; × 1,15 × 0,913 = 5,85 → **+5,9% támadási sebesség**
- Legendás hatás: kritikus találat után 1 mp-ig nem lehet célba venni.
- Foglalat: 1 (a második dobás nem sikerült). Plafon: min(+12, 11) = +11.
- Érték: V(55) = 2929,15 × 6,0 × 1,1 × 1,24 (+8 → 1 + 0,03 × 8) = **23 972**. NPC: 4794.

### 5.11 Farkasének „Kilencedik Éj” +6 — Holdkeltette, T60, Holdkóros

- Alaptípus: karmok (kétkezes, H = 1,35, ütésidő 0,6, s = 0,18). B = 1,22, g = 1,03.
- D(60) = 231. Átlagütés = 231 × 1,22 × 1,35 × 0,6 × 1,03 = 235,12.
- Tárolt sebzés: 193–277 (192,80 → 193; 277,44 → 277).
- **+6 fejlesztés:** F(6) = 1 + 0,21 + 0,054 = 1,264. 193 × 1,264 = 243,95 → 244; 277 × 1,264 = 350,13 → 350. **Sebzés: 244–350.**
- Módosítók (n = 5, q = 1,25, K(60) = 93,6). Rögzített: 1–3. Oldalkorlát ⌈5/2⌉ = 3.
  1. u_ero, u = 0,99 → r = 1,147: 93,6 × 1,25 × 1,147 = 134,20 → 134. Fejlesztve: × 1,06 = 142,04 → **+142 Erő**
  2. u_lopas, u = 0,80 → r = 1,090: 2,0 × 1,25 × 1,090 = 2,73 → **+2,7% életlopás**
  3. e_kritseb, u = 0,67 → r = 1,051: 20 × 1,25 × 1,051 = 26,28 → **+26,3% kritikus sebzés**
  4. e_gyors, u = 0,40 → r = 0,970: 6 × 1,25 × 0,970 = 7,28 → **+7,3% támadási sebesség**
  5. u_kit, u = 0,07 → r = 0,871: 93,6 × 1,25 × 0,871 = 101,91 → 102. Fejlesztve: × 1,06 = 108,12 → **+108 Kitartás**
- Holdhatás: szörnyalakban minden kritikus találat +1 mp alakidőt ad (legfeljebb +8 mp). Állapot: **ébresztett**.
- Foglalat: 2 (rögzített). Kötés: karakterhez, egyedi.
- Érték: nem eladható. Költségalap a képletekhez: V(60) = 3392,93 × 8,0 × 1,2 × 1,18 × 1,3 = 49 966.
- *Ellenőrzés:* a 4–5. véletlen módosító nem sérti a csoportkorlátot (alapstat: Erő + Kitartás = 2).

### 5.12 A Révült ráolvasott toteme dobszóval +4 — Mesés, T60, Táltos

- Alaptípus: totem (mellékkéz, alapérték nincs, +1 módosító-hely → n = 5). Oldalkorlát 3/3.
- Módosítók (q = 1,08, K(60) = 93,6). A T = 60 miatt a százalékos sáv a felső érték (b).
  1. u_ert (célzott), u = 0,52 → r = 1,006: 93,6 × 1,08 × 1,006 = 101,70 → 102. Fejlesztve: × 1,04 = 106,08 → **+106 Értelem**
  2. e_holdell, u = 0,88 → r = 1,114: 15 × 1,08 × 1,114 = 18,05 → **+18,0% holdellenállás**
  3. u_gyogy, u = 0,30 → r = 0,940: 12 × 1,08 × 0,940 = 12,18 → **+12,2% gyógyítás ereje**
  4. e_tuzell, u = 0,61 → r = 1,033: 15 × 1,08 × 1,033 = 16,73 → **+16,7% tűzellenállás** (ellenállás-csoport: 2/2)
  5. u_forras, u = 0,14 → r = 0,892: 10 × 1,08 × 0,892 = 9,63 → **+9,6% erőforrás-visszatöltés**
- Egyedi hatás: **dobszó** → „dobszóval” (ó-ra végződő, mély hangrendű tő: -val).
- Foglalat: 1 + a második (30%) sikerült → **2** (a mellékkéz slot-maximuma 2).
- Név: 36 karakter. Plafon: min(+10, 12) = +10.
- Érték: V(60) = 3392,93 × 3,2 × 1,2 × 1,12 (+4) = **14 592**. NPC: 2918.

**Összesítés:**

| # | Fok | T | Osztály | Slot |
|---|---|---|---|---|
| 1 | Kopott | 3 | Vasgyám | fő kéz |
| 2 | Közönséges | 8 | Hajnalvadász | fő kéz |
| 3 | Kiváló | 15 | Táltos | mellvért |
| 4 | Kiváló | 22 | (Árnyjáró) | gyűrű |
| 5 | Remek | 27 | Garabonciás | fő kéz |
| 6 | Remek | 33 | Holdkóros | fő kéz |
| 7 | Mesés | 38 | Vasgyám | mellékkéz |
| 8 | Mesés | 44 | Hajnalvadász | csizma |
| 9 | Legendás | 50 | Garabonciás | fő kéz |
| 10 | Legendás | 55 | Árnyjáró | fő kéz |
| 11 | Holdkeltette | 60 | Holdkóros | fő kéz |
| 12 | Mesés | 60 | Táltos | mellékkéz |

Minden fok és minden osztály legalább egyszer szerepel.

---

## 6. Gazdaság

### 6.1 Alapelvek

- **Két külön kör:** az Ezüst a mindennapi, kereskedhető pénz. A Holdkő ritka, **fiókhoz kötött**, nem adható át és nem váltható Ezüstre egyik irányban sem. Így a Holdkőnek nincs piaci ára, nincs mit „valódi pénzért” eladni.
- **Minden forrás és nyelő szerveroldali**, és a `cur_ledger` naplózza (lásd 7.1 és a C rész 4.5).
- **Célállapot:** egy rendszeres játékos a saját szintjén egy Remek tárgyat bolti áron (6.6) a 10. szinttől kb. 0,6–1 óra játékkal fizet ki, és a bevétele 55–70%-a a nyelőkbe (javítás, fejlesztés, készítés, adó) folyik vissza.
- Minden szám a `content/items/balance.json` `economy` ágában hangolható.

### 6.2 Ezüst: források és nyelők

**Szörny-ezüst** (L = a szörny szintje):

> S(L) = 1 + 0,2·L + 0,0015·L²   (normál szörny, átlag; a tényleges érték S × [0,8; 1,2])

Elit: × 4. Terepi boss: × 20. Kazamata-boss: × 30, nehézségi szorzóval (C rész 1. fejezet). A Szerencse stat zsákmány-bónusza (A rész) erre hat, legfeljebb +25%.

**Források:**

| Forrás | Mennyiség | Megjegyzés |
|---|---|---|
| Szörny-ezüst | S(L) | lásd fent |
| Tárgy eladása NPC-nek | Érték × 20% | 6.6; készített tárgy 10% (4.5) |
| Küldetés-jutalom | `kerekít(12 × S(L) × küldetés-súly)` | súly 1–5, a C rész 2. fejezete adja |
| Napi és heti feladatok | napi 3 × `25 × S(L)`, heti `150 × S(L)` | fiókonként egyszer |
| Anyag eladása NPC-nek | bolti ár 10%-a | 4.3 |
| Piaci eladás | vevő fizet, 8% adó levonva | játékosok közti mozgás, nem teremt pénzt |

**Nyelők:**

| Nyelő | Képlet / ár | Hol van |
|---|---|---|
| Javítás | `hiányzó pont × V(T) × R_ár × 0,004` | 3.4 |
| Foglalat-fúrás | `V(T) × R_ár × 0,30 × (meglévő + 1)` | 3.1 |
| Fejlesztés | `V(T) × R_ár × 0,08 × (n+1)^1,5` | 3.3 |
| Ékkő kivétele, összeolvasztása | 3.2 képletei | 3.2 |
| Rúnavésés, átvarázslás | 3.5 képletei | 3.5 |
| Készítés ezüstdíja | `V(T) × 0,15` | 4.4 |
| NPC-bolti tárgy | Érték × 2,5 | 6.6 |
| Fogyóeszközök (ital, fáklya, csapdakészlet) | `kerekít(4 × S(L))` darabonként | NPC-bolt |
| Ágátállítás | `40 × szint` | A rész |
| Gyorsutazás (holdkő-oszlopok között) | `kerekít(2 × S(L))` | zóna-szint |
| Piaci adó | 8% a vevő árából + 1% hirdetési díj | 6.7 |
| Táska- és raktárbővítés | 6.5 | egyszeri, lépcsős |

### 6.3 Holdkő: szerzés, költés, plafonok

**Szerzés** (forrásokat a C rész adja, a plafont ez a fejezet):

| Forrás | Mennyiség | Korlát |
|---|---|---|
| Rémálom fokozatú kazamata-boss | 6 | heti zár bossonként |
| Holdtölte-esemény | 6 + f | eseményenként |
| Holdtorony, minden 12. emelet | 4 | csak az első heti átlépés |
| Heti hírmondó feladatai | 5 / feladat | 3 feladat / hét |
| Világ-boss (Holdfaló) | 8 | hetente egyszer |
| Céhharc győzelme | 5 / tag | hetente egyszer |
| Szezonvégi ranglista | 20–150 | szezononként, egyszer |
| Holdoltár (Holdkeltette feláldozása) | 15 / 40 | 3.8; heti plafonba **nem** számít, mert csak visszaad |

**Plafon:** a játékból szerezhető Holdkő fiókonként **heti 90**, **napi 30**. A szezonvégi jutalom és az Oltár ezen kívül esik. A plafon fölötti Holdkő nem vész el: a „Holdtartóba” kerül, és a következő héten elsőként jóváíródik, de a tartó legfeljebb 45-öt őriz. Ez megakadályozza, hogy egy hosszú szünet utáni „behozó hét” elvigye a gazdaságot, de a lemaradót sem bünteti erősen.

**Költés:**

| Mire | Ár |
|---|---|
| Ezüstkapocs (fejlesztésnél véd a visszaeséstől) | 15 |
| Holdkeltette fejlesztése +10, +11, +12 | 10, 15, 20 (3.3) |
| Holdébresztés | 60 + 10 Holdpor (3.8) |
| Kozmetikum (fegyverfény, köpenyminta, segítő-bőr, porta-dísz) | 30–200 |
| Ágátállítás a falun kívül is (harcon kívül) | 20 |
| Extra mentett elrendezés (3. hely) | 80, egyszeri |

Holdkőért **nem** lehet: tárgyat, balszerencse-számlálót, XP-t, időgyorsítást (porta, építés) vagy ritkasági esélyt venni. Ez a C rész nyitott kérdéseinél javasolt elvvel egyezik.

### 6.4 Ezüst-áramlás szintenként

Feltételezés: rendszeres játékos, óránként kb. 180 normál ölés (vagy ennek megfelelő elit/boss). Ez az A rész 3.11 ütemének (5 szörny-egyenérték/perc = 300/óra) kb. 60%-a, a többi XP küldetésből és kazamatából jön. 7% tárgyesés, a tárgyak nagyobb részét NPC-nek adja el (Érték × 20%, átlagos R_ár ≈ 0,85), a küldetés-ezüst a vadászat kb. 40%-a. Javítás: óránként kb. 84 tartóssági pont (fegyver ~24, páncél ~10, egy halál ~50), átlagos R_ár = 1,8.

| Szint | V(L) | S(L) | Ölés/óra | Eladás/óra | Küldetés/óra | **Bevétel/óra** | Javítás/óra | Remek tárgy a boltban (óra) |
|---|---|---|---|---|---|---|---|---|
| 1 | 23 | 1,2 | 216 | 50 | 106 | **≈ 370** | ≈ 14 (4%) | 0,3 |
| 10 | 180 | 3,1 | 567 | 386 | 381 | **≈ 1 335** | ≈ 109 (8%) | 0,6 |
| 20 | 541 | 5,6 | 1 008 | 1 159 | 867 | **≈ 3 030** | ≈ 327 (11%) | 0,8 |
| 30 | 1 058 | 8,3 | 1 503 | 2 267 | 1 508 | **≈ 5 280** | ≈ 640 (12%) | 0,9 |
| 40 | 1 713 | 11,4 | 2 052 | 3 669 | 2 288 | **≈ 8 010** | ≈ 1 036 (13%) | 0,96 |
| 50 | 2 494 | 14,8 | 2 655 | 5 342 | 3 199 | **≈ 11 200** | ≈ 1 508 (13%) | 1,0 |
| 60 | 3 393 | 18,4 | 3 312 | 7 268 | 4 232 | **≈ 14 810** | ≈ 2 052 (14%) | 1,03 |

A javítás a bevétel 8–14%-át viszi el. A nagy nyelő a fejlesztés: egy tárgy +0 → +12 sikeres lépéseinek ezüstje `0,08 × Σ(k^1,5, k = 1…12) ≈ 17,7 × V(T) × R_ár`. Ez egy T60 Legendásnál ≈ 360 000 ezüst, kb. 24 óra bevétel (a kudarcok nélkül). A fejlesztés, készítés és piaci adó együtt a bevétel 40–55%-át célozza. A szimuláció (`tests/rpg-econ-sim.js`, 7.6) ezt az arányt méri; ha a nettó felhalmozás hetente 3 egymást követő mérésnél a bevétel 45%-a fölé megy, a hangolási fájlban emelni kell a nyelőket.

### 6.5 Inflációvédelem

1. **Arányos nyelők:** minden nyelő V(T)-vel vagy S(L)-lel skálázik, nem fix összeg, így a magas szinten sem válik jelképessé.
2. **Növekvő fejlesztési ár:** a (n+1)^1,5 tag miatt a +9…+12 lépés a teljes fejlesztés költségének több mint felét adja, és a kudarc ezüstje ott nem jár vissza (3.3).
3. **Piaci adó** (8% + 1%): a kereskedés pénzt vesz ki a rendszerből.
4. **Lépcsős bővítés:** táska (alap 30 hely) és raktár (alap 40 hely), 10 helyes lépésekben, a k-adik lépés ára `500 × 2,2^k` ezüst, legfeljebb 6 lépés mindkettőből.
5. **Napi plafonok** a magas hozamú forrásokra: napi feladatok, bontás (4.5), Holdkő (6.3).
6. **Ezüstplafon karakterenként:** 2 000 000 000 (egész típushatár védelme). Ennél nagyobb összeget a szerver elutasít, és jelzést küld a moderátornak.
7. **Szezon-pénzkivonás:** a szezonvégi kozmetikus jutalmak egy része ezüstért is „kiváltható” (pl. díszkeret), ami önkéntes, nagy nyelő a felső rétegnek.
8. **Mérés:** a napi karbantartás kiszámolja a teljes forgalomban lévő ezüstöt és a forrás/nyelő arányt, és a moderátor-felületen grafikonon mutatja.

### 6.6 Tárgyérték és árazás

**Alapérték-görbe:**

> V(T) = 20 + 3,2 · T^1,7

**Ritkasági árszorzó (R_ár):**

| Kopott | Közönséges | Kiváló | Remek | Mesés | Legendás | Holdkeltette |
|---|---|---|---|---|---|---|
| 0,3 | 0,6 | 1,0 | 1,8 | 3,2 | 6,0 | 8,0 (csak költségalap) |

**Tárgyérték:**

```
Érték = kerekít( V(T) × R_ár × kéz × foglalat × fejlesztés )
   kéz        = 1,3 kétkezes fegyvernél, egyébként 1,0
   foglalat   = 1 + 0,1 × foglalatok száma
   fejlesztés = 1 + 0,03 × n   (n = fejlesztési szint)
```

A foglalatban ülő ékkő és a rúna értéke **nem** számít bele; azokat a szerver eladás előtt külön kéri (vagy visszarakja a táskába, mint bontásnál).

**Árak:**
- NPC-bolt eladási ára (a játékosnak): **Érték × 2,5**. A bolt drága, hogy a zsákmány és a kézművesség maradjon a fő forrás. A bolt csak Kopott–Remek tárgyat árul, a karakter szintje ± 3 sávban, naponta frissülő kínálattal (a kínálat magja: `hash(szerver_titok, nap, karakter_id)`).
- NPC felvásárlási ár: Érték × 20%. Készített tárgynál 10% (4.5), bolti tárgynál 10%.
- Holdkeltette tárgy nem adható el (csak az Oltáron áldozható fel).
- **Visszavásárlás:** az NPC-nek eladott utolsó 12 tárgy a kilépésig, de legfeljebb 30 percig, **ugyanazon az áron** visszavehető. Utána a tárgy törlődik (nem kerül vissza a forgalomba).

### 6.7 Játékosok közti kereskedés

**Közvetlen csere** (két játékos, egy ablak):
- Mindkét fél legalább 10. szintű, a fiók legalább 3 napos.
- Mindkét fél tesz be tárgyat és/vagy Ezüstöt, majd **kétszer** jóváhagy. A második jóváhagyás csak a tartalom utolsó módosítása után 3 mp-cel aktív (csere-trükk ellen).
- Bármely módosítás mindkét jóváhagyást törli.
- A csere egyetlen `BEGIN IMMEDIATE` tranzakció (C rész 4.5). Adó nincs, de napi 20 csere / fiók.

**Vásártér** (fix áras hirdetőtábla a Holdkóros Faluban, nem árverés):
- Hirdetés: tárgy + ár, 48 óráig él. Hirdetési díj: az ár 1%-a, legalább 1 ezüst, nem jár vissza.
- Eladáskor 8% adót von le a szerver. Lejáratkor a tárgy postán visszajár.
- Fiókonként egyszerre legfeljebb 20 hirdetés.
- **Ársáv:** minimum = NPC felvásárlási ár (Érték × 20%), maximum = Érték × 40. Ez kizárja a „1 ezüstért adom a másik fiókomnak” és a „milliárdért adok el egy követ” típusú pénzmosást.
- Ami kereskedhető: Kopott–Remek tárgyak, a felszerelés előtti Mesés, ékkövek, rúnák, anyagok, esszenciák (kivéve Holdpor), receptek (kivéve Legendás mintarajz). Holdkő, Holdpor, Legendás és Holdkeltette **nem**.
- Kereső: slot, osztály, szint-sáv, ritkaság, módosító-azonosító és minimum érték szerint. Az eredmény a szerveren szűrődik, oldalanként 40 tétel.
- **Ártörténet:** minden eladás bekerül a `market_history` táblába (7.1); a kliens alaptípus + ritkaság + szintsáv szerint mediánt mutat az utolsó 7 napból.

### 6.8 Exploit-megelőzés

| Kockázat | Védelem |
|---|---|
| Tárgy-duplikálás csere közben | egytranzakciós tulajdonosváltás, `version` mező optimista zárral (7.1) |
| Pénz-duplikálás leszakadáskor | minden pénzmozgás a napló-sorral együtt, egy tranzakcióban; napi egyenleg-ellenőrzés |
| Újradobás kilépéssel (fejlesztés, készítés, zsákmány) | determinisztikus mag (2.2, 4.4), a dobás eredménye a kérés pillanatában rögzül |
| Alt-fiókos pénzmosás | ársáv a Vásártéren, 3 napos fiók, 10. szint, napi csere-limit; azonos IP-láncok jelzése (C rész 4.6) |
| Bolti tárgy → bontás → esszencia | bolti jelző, 1 Pernye (4.2) |
| Készítés → NPC eladás ezüstgyár | készített tárgy 10%-os ára (4.5) |
| Botos farmolás | napi plafonok, személyes nyersanyag-csomópontok, gyanú-jelzők óránkénti hozamra |
| Holdkő-hurok | Holdkő nem kereskedhető; Oltár mindig kevesebbet ad vissza, mint az ébresztés ára (3.8) |
| Kliensoldali ár- vagy statmanipuláció | a kliens csak tárgy-azonosítót küld, minden ár és érték a szerveren számolódik |
| Visszavásárlás-trükk | visszavásárláskor az eredeti ár, és a visszavett tárgy nem adható el újra NPC-nek 30 percig |
| Lejárt hirdetés újrafeladása piaci zajhoz | hirdetési díj nem jár vissza |

---

## 7. Adatmodell vázlat

A táblák ugyanabba a `verfarkas.db`-be kerülnek, amit az `accounts.js` nyit (C rész 4.5). Ez a fejezet a C rész `items` vázlatát **pontosítja**: a tárgy-példányhoz a mag, a generátor verziója és a kiszámolt értékek is kellenek (2.2). A `characters` és `cur_ledger` táblát a C rész adja, itt csak hivatkozunk rájuk.

### 7.1 SQLite táblák

```sql
CREATE TABLE items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  uid        TEXT NOT NULL UNIQUE,          -- 16 hex; a bontás és a ritka-extra dobás magja (4.2)
  owner      INTEGER REFERENCES characters(id) ON DELETE CASCADE,
  account    INTEGER REFERENCES users(id),  -- fiókhoz kötésnél és a Vásártéren
  loc        TEXT NOT NULL DEFAULT 'bag',   -- bag | equip | stash | market | mail | buyback
  slot       TEXT,                          -- felszerelés-hely (1.1), ha loc = equip
  pos        INTEGER,                       -- táska/raktár hely
  base       TEXT NOT NULL,                 -- alaptípus kulcsa (bases.json)
  rarity     INTEGER NOT NULL,              -- 1 Kopott … 7 Holdkeltette
  ilvl       INTEGER NOT NULL,              -- T
  seed       INTEGER NOT NULL,              -- a generálás magja (2.2)
  gen_ver    INTEGER NOT NULL,              -- a generátor és a balance.json verziója a születéskor
  stats      TEXT NOT NULL,                 -- JSON: kiszámolt, kerekített alapértékek (7.2)
  mods       TEXT NOT NULL DEFAULT '[]',    -- JSON: [{id, side, val, u}]
  uniq       TEXT,                          -- egyedi / legendás / Holdhatás azonosító
  name       TEXT NOT NULL,                 -- a generált név (2.6), rögzítve
  upg        INTEGER NOT NULL DEFAULT 0,    -- fejlesztési szint, 0–12
  sockets    TEXT NOT NULL DEFAULT '[]',    -- JSON: [gem_id | null, ...]
  rune       TEXT,                          -- rúna azonosító és érték, JSON
  reroll_n   INTEGER NOT NULL DEFAULT 0,    -- átvarázslások száma (3.5)
  dura       INTEGER NOT NULL DEFAULT 100,  -- tartósság (3.4)
  bind       INTEGER NOT NULL DEFAULT 0,    -- 0 szabad, 1 fiók, 2 karakter
  flags      INTEGER NOT NULL DEFAULT 0,    -- bitek: 1 bolti, 2 keszitett, 4 szunnyado, 8 ebresztett
  origin     TEXT NOT NULL,                 -- pl. 'drop:mob:ezustpok:z6', 'craft:r_kard_iii', 'shop'
  version    INTEGER NOT NULL DEFAULT 0,    -- optimista zár: minden módosítás +1
  created    INTEGER NOT NULL
);
CREATE INDEX items_owner_loc ON items(owner, loc);
CREATE INDEX items_account   ON items(account) WHERE bind = 1;

CREATE TABLE gems (                         -- foglalaton kívüli ékkövek és rúnák (halmozható)
  owner INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  kind  TEXT NOT NULL,                      -- 'gem:holdopal:3' | 'rune:szelfutas'
  qty   INTEGER NOT NULL CHECK (qty >= 0),
  PRIMARY KEY (owner, kind)
);

CREATE TABLE materials (                    -- nyersanyag, esszencia, Holdpor (halmozható)
  owner INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  mat   TEXT NOT NULL,                      -- 'femIII', 'esz_lidercpor', 'holdpor'
  qty   INTEGER NOT NULL CHECK (qty >= 0),
  PRIMARY KEY (owner, mat)
);

CREATE TABLE pity (                         -- balszerencse-számlálók (1.7, 4.4)
  account INTEGER NOT NULL REFERENCES users(id),
  kind    TEXT NOT NULL,                    -- 'legendas' | 'holdfeny' | 'mesterdarab'
  n       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account, kind)
);

CREATE TABLE daily (                        -- napi és heti számlálók, 04:00 UTC nullázás
  account INTEGER NOT NULL REFERENCES users(id),
  key     TEXT NOT NULL,                    -- 'ihlet', 'bontas', 'csere', 'holdko_nap', 'holdko_het', 'holdtarto'
  period  INTEGER NOT NULL,                 -- napszám vagy hétszám
  n       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account, key)
);

CREATE TABLE market (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id  INTEGER UNIQUE REFERENCES items(id),   -- tárgynál
  stack    TEXT,                                  -- halmozható tételnél: 'mat:femIII:20'
  seller   INTEGER NOT NULL REFERENCES characters(id),
  price    INTEGER NOT NULL CHECK (price > 0),
  base     TEXT, rarity INTEGER, ilvl INTEGER, slot TEXT, cls TEXT,  -- kereséshez másolva
  listed   INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX market_search ON market(slot, rarity, ilvl);
CREATE INDEX market_expires ON market(expires);

CREATE TABLE market_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  base TEXT, rarity INTEGER, band INTEGER,          -- band = ilvl / 5
  price INTEGER, seller INTEGER, buyer INTEGER, at INTEGER
);
CREATE INDEX mh_lookup ON market_history(base, rarity, band, at);

CREATE TABLE item_log (                     -- minden tárgyesemény, moderáláshoz és visszaállításhoz
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER, uid TEXT, ev TEXT,       -- 'born','equip','upg_ok','upg_fail','trade','sell','salvage','buyback'
  from_c INTEGER, to_c INTEGER, data TEXT, at INTEGER
);
CREATE INDEX item_log_item ON item_log(item_id);
```

**Szabályok:**
- Tárgymódosítás: `UPDATE items SET …, version = version + 1 WHERE id = ? AND version = ?`. Ha 0 sor változott, a kérés elutasítva (párhuzamos módosítás).
- Tulajdonosváltás (csere, Vásártér, posta) mindig egy tranzakcióban az `item_log` és a `cur_ledger` sorral.
- Törölt tárgy (bontás, NPC-eladás lejárt visszavásárlása) sora törlődik, de az `item_log` 90 napig megmarad.

### 7.2 A tárgy-példány tárolása

A példány **a magot és a kiszámolt értékeket is** tárolja. A mag a hibakereséshez és az ellenőrzéshez kell (a szerver újra le tudja generálni, és összevetheti), a kiszámolt érték pedig a hangolás-biztonsághoz: egy későbbi `balance.json` módosítás nem írja át a meglévő tárgyakat.

```json
{
  "uid": "9f3c1a07b2e4d811",
  "base": "w_bot",
  "rarity": 6,
  "ilvl": 50,
  "seed": 2873310045,
  "gen_ver": 3,
  "name": "Ördögszekér",
  "stats": { "dmg": [306, 460], "speed": 1.4 },
  "mods": [
    { "id": "u_ert",  "side": "u", "val": 89,  "u": 0.72, "fixed": true },
    { "id": "u_lehul",  "side": "u", "val": 5.8, "u": 0.45, "fixed": true },
    { "id": "e_krit",   "side": "e", "val": 5.5, "u": 0.85 },
    { "id": "e_vihar", "side": "e", "val": 52,  "u": 0.12 }
  ],
  "uniq": "leg_forgoszel",
  "upg": 0, "sockets": [null, null], "rune": null, "dura": 100, "bind": 1
}
```

A kliens ennek csak a megjelenítéshez kellő részét kapja (a `seed` és az `u` dobások nem mennek ki, hogy a jövőbeli dobások ne legyenek kikövetkeztethetők). A fejlesztett értéket (3.3) a szerver menet közben számolja a tárolt alapból, nem tárolja külön.

**Migráció:** ha egy tárgy `gen_ver`-je régebbi, a szerver nem számolja újra. Csak akkor nyúl hozzá, ha egy tárgy hibás (pl. tiltott módosító-kombináció), és akkor is az `item_log`-ba írt `migrate` eseménnyel.

### 7.3 A hangolási fájl (`content/items/balance.json`)

```json
{
  "version": 3,
  "curves": {
    "K": [3, 0.85, 0.011],
    "D": [3, 1.4, 0.04],
    "P": [6, 2.2, 0.03],
    "V": { "a": 20, "b": 3.2, "exp": 1.7 }
  },
  "rarity": [
    { "id": 1, "key": "kopott",      "B": 0.80, "q": null, "mods": 0, "cap": 3,  "minT": 1,  "price": 0.3 },
    { "id": 2, "key": "kozonseges",  "B": 1.00, "q": 0.80, "mods": 1, "cap": 5,  "minT": 1,  "price": 0.6 },
    { "id": 3, "key": "kivalo",      "B": 1.04, "q": 0.90, "mods": 2, "cap": 7,  "minT": 1,  "price": 1.0 },
    { "id": 4, "key": "remek",       "B": 1.08, "q": 1.00, "mods": 3, "cap": 9,  "minT": 6,  "price": 1.8 },
    { "id": 5, "key": "meses",       "B": 1.12, "q": 1.08, "mods": 4, "cap": 10, "minT": 12, "price": 3.2 },
    { "id": 6, "key": "legendas",    "B": 1.16, "q": 1.15, "mods": 4, "cap": 12, "minT": 30, "price": 6.0 },
    { "id": 7, "key": "holdkeltette","B": 1.22, "q": 1.25, "mods": 5, "cap": 12, "minT": 60, "price": 8.0 }
  ],
  "drops": { "normal": 0.07, "elite": 0.35, "fieldBoss": [1.0, 2], "luckCap": 0.25, "classBias": 0.65 },
  "upgrade": { "F": [0.035, 0.0015], "costK": 0.08, "costExp": 1.5 },
  "economy": {
    "S": [1, 0.2, 0.0015], "S_spread": 0.2,
    "npcSell": 2.5, "npcBuy": 0.20, "npcBuyCrafted": 0.10, "npcBuyShop": 0.10,
    "valueTwoHand": 1.3, "valuePerSocket": 0.1, "valuePerUpg": 0.03,
    "marketTax": 0.08, "listFee": 0.01, "listHours": 48, "listMax": 20,
    "priceBand": [0.20, 40],
    "moonstone": { "weekCap": 90, "dayCap": 30, "holdCap": 45 },
    "buyback": { "count": 12, "minutes": 30 },
    "bagSteps": { "base": 500, "mult": 2.2, "max": 6 }
  },
  "limits": { "ihletDay": 150, "ihletMax": 300, "salvageFull": 80, "salvageHalf": 200, "tradesDay": 20 }
}
```

Minden szám, ami a 1–6. fejezetben szerepel, innen jön. A szerver induláskor ellenőrzi a fájlt (minden ritkaság megvan, a súlyok pozitívak, a plafonok monotonok), és hibás fájllal nem indul el.

### 7.4 Alaptípus-rekord (`content/items/bases.json`)

A név magyar alakjai a névgenerátornak kellenek (2.6): alapalak, birtokos alak, hangrend és a toldalék-szabály.

```json
{
  "w_bot": {
    "slot": "fo_kez", "family": "fegyver", "hands": 2,
    "H": 1.35, "speed": 1.4, "spread": 0.20,
    "classes": ["garaboncias", "taltos"],
    "name": { "base": "bot", "poss": "botja", "vowel": "mely", "with": "bottal" },
    "sockets": { "max": 3 },
    "sprite": "weapons/bot_{tier}"
  },
  "a_mellvert_bor": {
    "slot": "mell", "family": "pancel", "armor": "borvert", "Pmul": 1.0,
    "classes": ["hajnalvadasz", "arnyjaro", "holdkoros"],
    "name": { "base": "bőrvért", "poss": "bőrvértje", "vowel": "magas", "with": "bőrvérttel" },
    "sockets": { "max": 2 },
    "sprite": "armor/borvert_{tier}"
  }
}
```

A `sprite` mező a rétegezett karakter-rajzolóhoz kell (C rész 4.: cserélhető grafika). A `{tier}` az anyagfokozat (I–V), így egy alaptípus öt külön kinézetet kap szintsávonként.

### 7.5 További tartalomfájlok

| Fájl | Tartalom | Kulcs-mezők |
|---|---|---|
| `mods.json` | módosítók (2.4) | `id`, `side` (e/u), `kind` (flat/pct), `w` súly, `a`/`b` sáv, `group`, `slots`, `minT`, magyar előtag/utótag alakok |
| `uniques.json` | Mesés egyedi hatások (2.5) | `id`, `effect`, `params`, `slots`, `nameWord` |
| `legendaries.json` | legendás tárgyak (3.7) | `id`, `base`, `fixedMods`, `effect`, `minT`, `source` |
| `moonborn.json` | Holdkeltette tárgyak (3.8) | `id`, `name`, `base`, `fixedMods`, `moonEffect`, `sockets` |
| `sets.json` | szettek (3.6) | `id`, `pieces`, `bonus` {2, 4, 6} |
| `gems.json`, `runes.json` | ékkövek, rúnák (3.2, 3.5) | `id`, `ranks`, `stat`, `minLevel` rangonként |
| `recipes.json` | receptek (4.4) | `id`, `base`, `tier`, `inputs`, `fee`, `ihlet` |
| `materials.json` | anyagok, esszenciák (4.3) | `id`, `tier`, `stack`, `npcPrice` |
| `loot/*.json` | zsákmánytáblák zónánként, szörnyenként | `mob`, `silverMul`, `dropMul`, `matTable` |

Minden fájl `id` mezői a szerveren egyediek. A szerver induláskor ellenőrzi a hivatkozásokat (pl. egy szett minden darabja létező alaptípusra mutat).

### 7.6 Tesztek

- `tests/rpg-items.js`: a 12 mintatárgy (5. fejezet) újragenerálása a megadott magokkal és dobásokkal; minden értéknek egyeznie kell. Ez a képletek regressziós tesztje.
- `tests/rpg-econ-sim.js`: 200 szimulált játékos 8 hétig, a 6.4 feltételezéseivel; méri a forrás/nyelő arányt, a Holdkő-plafont és a Vásártér medián árait.
- Duplikálás-teszt: két egyidejű csere ugyanazzal a tárggyal, 10 000 ismétlés, soha nem lehet két példány (C rész M2 „kész” feltétele).


---

## 8. Felszerelés-áttekintő szintsávonként

Ez a fejezet nem új szabály, hanem az 1.5 képleteiből **kiszámolt** referencia. A generált tárgyak a véletlen g dobás miatt ±4%-kal szórnak körülötte. A táblák a szerver `tests/rpg-items.js` tesztjének elvárt értékei is.

### 8.1 Anyagfokozat és megjelenés

A tárgy neve az alaptípusból és a módosítókból jön (2.6), a kinézete viszont az anyagfokozattól (4.3). Így a játékos ránézésre is látja, melyik sávból való egy fegyver.

| Fokozat | T | Fémfegyver / vértezet | Bőrvért | Szőttes | Fafegyver (íj, bot, dob) | Zónák |
|---|---|---|---|---|---|---|
| I | 1–12 | gyepvas: rozsdabarna, kovácsolt nyomokkal | nyersbőr | kender | fűzfa | Ködös Határ, Suttogó Erdő |
| II | 13–24 | bányavas: szürke, szegecselt | cserzett bőr | len | kőris | Elátkozott Szántók, Sóhajtó Mocsár |
| III | 25–36 | feketevas: sötét, ezüst berakással | lápbőr | gyapjú | tiszafa | Kísértő Bánya, Hollókő Vára |
| IV | 37–48 | csillagvas: kékes fény a peremen | fagyott irha | selyem | vasfa | Fagyos Hegyvidék |
| V | 49–60+ | égvas: halvány izzás, rúnavonalak | parázsirha | holdselyem | villámfa | Tűzmadár Pusztája, Holdkapu |

A ritkaság a sprite körvonalának színét adja (1.6), a Legendás és a Holdkeltette saját sprite-ot kap.

### 8.2 Fegyverek sebzése (Közönséges, B = 1,00, g = 1)

Ütésenkénti sebzés min–max. A DPS = átlag / ütésidő; kétkezesnél ×1,35 (H) van benne.

| T | Kard | Buzogány | Íj | Számszeríj | Bot | Könyv | Dob | Tőr | Kurta kard | Karmok |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 4–5 | 4–7 | 6–8 | 8–12 | 7–10 | 4–5 | 4–5 | 3–3 | 3–5 | 3–4 |
| 6 | 11–15 | 12–20 | 16–22 | 22–33 | 19–29 | 12–14 | 11–14 | 8–10 | 10–13 | 9–12 |
| 12 | 22–29 | 24–40 | 32–44 | 44–66 | 39–58 | 23–28 | 22–29 | 16–20 | 20–26 | 17–24 |
| 18 | 35–47 | 39–64 | 52–70 | 71–107 | 62–93 | 37–45 | 36–46 | 26–32 | 32–42 | 27–39 |
| 24 | 51–69 | 56–93 | 75–102 | 103–155 | 90–135 | 54–66 | 52–67 | 38–46 | 46–61 | 40–57 |
| 30 | 69–93 | 76–127 | 102–138 | 140–210 | 122–184 | 73–89 | 71–91 | 51–62 | 63–83 | 54–77 |
| 36 | 89–121 | 99–164 | 133–180 | 182–273 | 159–239 | 95–116 | 93–118 | 66–81 | 81–108 | 70–101 |
| 42 | 113–152 | 124–207 | 167–226 | 229–343 | 200–300 | 119–146 | 116–148 | 83–102 | 102–136 | 88–127 |
| 48 | 138–187 | 152–254 | 205–277 | 281–421 | 245–368 | 146–179 | 143–182 | 102–125 | 126–167 | 108–155 |
| 54 | 166–225 | 183–305 | 246–333 | 337–506 | 295–443 | 176–215 | 172–219 | 123–150 | 151–200 | 130–187 |
| 60 | 196–266 | 217–361 | 292–394 | 399–599 | 349–524 | 208–254 | 203–259 | 146–178 | 179–237 | 153–221 |

**Ritkaság hatása** (példa: kard): T30-on Kopott 55–75, Közönséges 69–93, Kiváló 72–97, Remek 74–101, Mesés 77–104, Legendás 80–108, Holdkeltette 84–114. T60-on Kopott 157–213, Közönséges 196–266, Remek 212–287, Legendás 228–308, Holdkeltette 240–324. A ritkaság tehát az alapértéket csak mérsékelten emeli (legfeljebb +22%); a valódi különbséget a módosítók száma és minősége adja (1.6). Ez szándékos: egy jó Remek tárgy versenyképes marad egy rossz Mesés mellett.

A fejlesztés (3.3) ezt tovább szorozza: +5 → ×1,21, +9 → ×1,44, +12 → ×1,64.

### 8.3 Páncél (Közönséges, B = 1,00, g = 1)

„Teljes” = mellvért + nadrág + fejfedő + csizma + kesztyű + öv, azonos T-vel.

| T | Vértezet mellvért | Vértezet teljes | Pajzs | Bőrvért mellvért | Bőrvért teljes | Szőttes mellvért | Szőttes teljes | Köpeny | Pajzs blokk% |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 8 | 28 | 7 | 5 | 18 | 3 | 10 | 1 | 12,1 |
| 6 | 20 | 69 | 18 | 13 | 45 | 8 | 27 | 3 | 12,6 |
| 12 | 37 | 128 | 33 | 24 | 83 | 15 | 51 | 6 | 13,2 |
| 18 | 55 | 190 | 50 | 36 | 124 | 22 | 77 | 8 | 13,8 |
| 24 | 76 | 262 | 68 | 49 | 170 | 30 | 105 | 11 | 14,4 |
| 30 | 99 | 342 | 89 | 64 | 221 | 40 | 138 | 15 | 15,0 |
| 36 | 124 | 428 | 112 | 81 | 277 | 50 | 171 | 19 | 15,6 |
| 42 | 151 | 521 | 136 | 98 | 339 | 61 | 208 | 23 | 16,2 |
| 48 | 181 | 623 | 163 | 117 | 405 | 72 | 250 | 27 | 16,8 |
| 54 | 212 | 733 | 191 | 138 | 475 | 85 | 293 | 32 | 17,4 |
| 60 | 246 | 849 | 221 | 160 | 552 | 98 | 339 | 37 | 18,0 |

**Mit ér ez a harcban** (A rész 4.5, azonos szintű támadó ellen, Erő-bónusz és módosítók nélkül): T30 teljes vértezet + pajzs (431) → 49,5% csökkentés; teljes bőrvért (221) → 33%; teljes szőttes (138) → 24%. T60-on: vértezet + pajzs (1070) → 57%, bőrvért (552) → 41%, szőttes (339) → 30%. A „páncél” módosító (e_pancel), az Erő (+0,6/pont) és a Holdszint-védelem ezt tovább emeli, a 70%-os plafonig.

### 8.4 Mi nyílik melyik tárgyszinten

| T | Ami a tárgyakon megjelenik |
|---|---|
| 1 | Kopott, Közönséges, Kiváló; e_krit, e_gyors, e_tuz, e_fagy, e_pancel, ellenállások (tűz, fagy); minden alapstat-utótag |
| 6 | Remek ritkaság; e_vihar, e_viharell; Égszínpor-katalizátor |
| 8 | e_kritseb |
| 10 | Remek tárgyon foglalat (35%) |
| 12 | Mesés ritkaság (egyedi hatás 25%), e_mereg, e_meregell; Lidércpor-katalizátor |
| 15 | Kiváló tárgyon foglalat (15%) |
| 18 | e_hold, e_holdell |
| 20 | II. névfokozat (pl. „a Borz” → „a Bölény”) |
| 24 | e_mindell |
| 30 | Legendás ritkaság (kazamata-bossból 30-tól) |
| 40 | második foglalat esélye Mesés (30%) és Legendás (50%) tárgyon; III. névfokozat |
| 60 | Holdkeltette (csak a végjátékból, 1.7) |
| 62–76 | végjátékbeli TSZ (Rémálom 62, Holdtölte 62 + ⌊f/2⌋, Holdtorony ládák legfeljebb 76; C rész 1.5–1.6). A K, D, P görbék változatlanul folytatódnak. |

A fejlesztési plafon minden szinten `min(ritkasági plafon, ⌈T/5⌉)` (3.3): T10 → +2, T30 → +6, T45 → +9, T60 → +12.

---

*A dokumentum vége ("B" rész). Kapcsolódó részek: világ, karakter és harc (A), tartalom, technika és ütemterv (C). Minden itt rögzített konstans a `content/items/balance.json` fájlban hangolható.*
