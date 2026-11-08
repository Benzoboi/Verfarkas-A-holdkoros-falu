# 09 – Szörnyek és ellenfelek ("D" rész)

Játék: **Holdkóros Vidék**. Ez a rész a `00-alapok.md` döntéseire és a három meglévő részre épül:
- **A rész** (06): statok, sebzés-, páncél- és ellenállás-képlet, szörny-XP, csoportos skálázás, telegráf-szabály.
- **B rész** (07): tárgyesés, ezüst-képlet (S(L)), tárgy-görbék (K, D, P).
- **C rész** (08): kazamaták, nehézségi fokozatok, Holdtorony, világ-bossok, AI-állapotgép.

Ez a rész adja azt, ami eddig hiányzott: **mennyi élete, sebzése, páncélja és ellenállása van egy adott szintű ellenfélnek**, és a teljes bestiáriumot zónánként. Minden név, képlet és szám saját tervezés. Minden érték a `content/mobs/balance.json` fájlban hangolható.

---

## 1. Tervezési célok

A képletek nem önkényesek: egy **azonos szintű, a szintjének megfelelő felszerelésű** (Kiváló–Remek) játékoshoz vannak mérve. A játékos-modell a 9. fejezetben van.

| Cél | Érték | Miért |
|---|---|---|
| Normál ellenfél leütése egyedül | 4–6 mp | valós idejű harcban ennyi idő kell kitérni, pozícionálni, de még nem unalmas |
| Egy normál ellenfél egyedül ennyi idő alatt ölné meg a mozdulatlan játékost | 14–16 mp | 3 ellenfél egyszerre ~5 mp alatt öl: a csoportos húzás veszélyes, a kitérés kötelező |
| Elit leütése egyedül | 20–30 mp | mini-csata, saját mechanikával |
| Kazamata-boss Ösvényen, a tervezett létszámmal | 3–5 perc (fázisokkal együtt) | a fázisok kibontakoznak, de nem nyúlik el |
| Világ-boss 20 fővel | 5–8 perc | közösségi esemény |
| Egyetlen ütés legfeljebb (páncél után) | normál 15%, elit 25%, boss jelzett nagy képesség 60% a játékos ÉE-jéből | **nincs együtéses halál** jelzés nélkül |

A szintkülönbség (A rész 4.4, 7. lépés: ±4%/szint, ±20% plafon) és a szörny-XP (A rész 3.11) ezen felül hat.

---

## 2. Alapgörbék

L = az ellenfél szintje. Ezek a **normál rangú, közelharcos archetípusú** ellenfél értékei, minden más ezek szorzata.

```
ÉE_sz(L)     = 30 + 9·L + 0,9·L²            ; életerő
DPS_sz(L)    = 4 + 5,5·L + 0,035·L²         ; sebzés másodpercenként, páncél előtt
Páncél_sz(L) = 3·L + 20
Ell_sz(L)    = 2·L + 10                     ; minden elemre, ha az archetípus mást nem mond
Ütés         = kerekít( DPS_sz(L) × archetípus-sebzés × rang-sebzés × ütésidő )
```

Az ütés a sebzés-képlet (A rész 4.4) **1. lépésének** felel meg ellenfél oldalon: az ellenfélnek nincs fegyvere és fő statja, a 2–3. lépés helyett ez a görbe számol. A 4–10. lépés ugyanúgy fut (különleges szorzók, krit, páncél, szint, blokk). Az ellenfél kritikus esélye fix 5%, szorzója 1,5.

Az ellenfél sebzése egyenletes dobás az **Ütés × [0,9; 1,1]** tartományban.

| Szint | ÉE | Sebzés/mp | Páncél | Ellenállás |
|---|---|---|---|---|
| 1 | 40 | 9,5 | 23 | 12 |
| 3 | 65 | 20,8 | 29 | 16 |
| 6 | 116 | 38,3 | 38 | 22 |
| 10 | 210 | 62,5 | 50 | 30 |
| 12 | 268 | 75,0 | 56 | 34 |
| 15 | 368 | 94,4 | 65 | 40 |
| 18 | 484 | 114,3 | 74 | 46 |
| 20 | 570 | 128,0 | 80 | 50 |
| 24 | 764 | 156,2 | 92 | 58 |
| 30 | 1110 | 200,5 | 110 | 70 |
| 35 | 1448 | 239,4 | 125 | 80 |
| 38 | 1672 | 263,5 | 134 | 86 |
| 40 | 1830 | 280,0 | 140 | 90 |
| 46 | 2348 | 331,1 | 158 | 102 |
| 50 | 2730 | 366,5 | 170 | 110 |
| 54 | 3140 | 403,1 | 182 | 118 |
| 60 | 3810 | 460,0 | 200 | 130 |

A páncél azonos szintű játékos ellen kb. 20%-ot fog meg (A rész 4.5: 110 / (110 + 12·30 + 80) = 20,0% a 30. szinten), az ellenállás kb. 13%-ot.

---

## 3. Archetípusok

Minden ellenfél pontosan egy archetípusba tartozik. Az archetípus adja a szorzókat és az AI alapviselkedését (C rész 4.4 állapotgép).

| # | Archetípus | ÉE | Sebzés | Páncél | Ellenállás | Ütésidő (mp) | Mozgás (mező/s) | Viselkedés |
|---|---|---|---|---|---|---|---|---|
| 1 | **Raj** | ×0,35 | ×0,45 | ×0,5 | ×0,5 | 0,8 | 5,0 | 4–8-as csoportban, körbeveszi a célt; területi képességre tervezve |
| 2 | **Közelharcos** | ×1,0 | ×1,0 | ×1,0 | ×1,0 | 1,6 | 4,0 | egyenes üldözés, 1 különleges csapás 8 mp-enként |
| 3 | **Páncélos** | ×1,4 | ×0,9 | ×3,5 | ×0,8 | 2,0 | 3,2 | elölről blokkol (60%), oldalról/hátulról teljes sebzést kap |
| 4 | **Távolsági** | ×0,7 | ×0,9 | ×0,7 | ×1,0 | 2,0 | 3,6 | 8–12 mező távolságot tart, közelharcban hátrál |
| 5 | **Varázsló** | ×0,75 | ×1,1 | ×0,6 | ×1,8 | 2,4 | 3,4 | elemi sebzés, területi jel a földön, megszakítható varázslás |
| 6 | **Óriás** | ×2,4 | ×1,4 | ×1,5 | ×1,0 | 3,0 | 2,8 | lassú, nagy ütések hosszú (0,8–1,2 mp) jelzéssel, ellökés |
| 7 | **Orvtámadó** | ×0,65 | ×1,3 | ×0,8 | ×0,8 | 1,2 | 5,0 | rejtőzik, hátulról nyit (×1,35, mint a játékosnál), majd elugrik |
| 8 | **Támogató** | ×0,8 | ×0,6 | ×0,8 | ×1,4 | 2,5 | 3,4 | gyógyít (8 mp-enként egy szövetséges ÉE-jének 15%-a) vagy idéz; elsőként kell kiiktatni |
| 9 | **Robbanó** | ×0,3 | ×4,0 (egyszer) | ×0,3 | ×0,5 | – | 4,5 | a célhoz rohan, 1,2 mp-es jelzés után felrobban (2 mező sugár), közben meghal |
| 10 | **Helyhez kötött** | ×1,2 | ×0,8 | ×1,0 | ×1,2 | 2,5 | 0 | nem mozog (gomba, totem, csapda), területet tagad meg |

**Robbanó:** a robbanás egyszeri ütés = DPS_sz × 4,0 × rang-sebzés (ütésidő nélkül). Ha a robbanás előtt megölik, nem robban (kivéve, ha a leírása mást mond).

**Ellenőrzés a 30. szinten** (azonos szintű játékos, 1877 ÉE, 251 páncél → 36,3% csökkentés):

| Archetípus | Egy ütés (páncél előtt) | Páncél után | A játékos ÉE-jének |
|---|---|---|---|
| Közelharcos | 200,5 × 1,6 = 321 | 204 | 10,9% |
| Óriás | 200,5 × 1,4 × 3,0 = 842 | 536 | 28,6% (jelzett, kitérhető) |
| Orvtámadó hátulról | 200,5 × 1,3 × 1,2 × 1,35 = 422 | 269 | 14,3% |
| Robbanó | 200,5 × 4,0 = 802 | 511 | 27,2% (jelzett, kitérhető) |

A 15%-nál nagyobb ütések mind jelzettek (A rész 4.9 telegráf-szabály).

---

## 4. Rangok

| Rang | ÉE | Sebzés | Páncél, ellenállás | XP (A rész 3.11) | Ezüst (B rész 6.2) | Tárgyesés (B rész 1.7) | Megjelenés |
|---|---|---|---|---|---|---|---|
| **Normál** | ×1 | ×1 | ×1 | ×1 | ×1 | 7% | a zóna 70–80%-a |
| **Elit** | ×4,5 | ×1,5 | ×1,2 | ×4 | ×4 | 35% | csoportonként legfeljebb 1, arany keret, +1 képesség |
| **Terepi boss** | ×15 | ×1,8 | ×1,3 | ×10 | ×20 | 100%, 2 tárgy | zónánként 2–3 fix helyen, 15 perces újraéledés |
| **Kazamata-boss** | ×45 | ×2,0 | ×1,3 | ×25 | ×30 | garantált, B rész 1.7 | kazamata végén, fázisos |
| **Világ-boss** | ×150 | ×2,5 | ×1,5 | ×40 | ×50 | hozzájárulás szerint, C rész 1.8 | menetrend szerint |

A terepi boss és a világ-boss XP-szorzója (×10, ×40) új érték: az A rész csak a normál, elit és kazamata-boss szorzót rögzítette, ezekkel nem ütközik.

**Csoportos skálázás** (n = a harc kezdetén jelen lévő játékosok):
- Normál és elit: `ÉE × (1 + 0,35 × (n − 1))` (A rész 4.9).
- Terepi és kazamata-boss: `ÉE × (1 + 0,7 × (n − 1))`. A bossnál a nagyobb szorzó kell, mert a fázisoknak ki kell bontakozniuk akkor is, ha öt ember üti. A sebzés nem skálázik a létszámmal.
- Világ-boss: `ÉE × (0,6 + 0,4 × n)`, legfeljebb 40 főig (C rész 1.8).

**Szint-igazítás:** a világ-bossnál és a régi zónák kazamatájában a magasabb szintű játékos statjait a boss szintjére vetítjük le (C rész 1.8). Normál terepen nincs leskálázás: ott a szintkülönbség-szorzó (±20%) és az XP-csökkenés (A rész 3.11) dolgozik.

---

## 5. Módosítók

### 5.1 Nehézségi fokozat (C rész 1.4)

| Fok | ÉE | Sebzés | Ellenfél szintje |
|---|---|---|---|
| Ösvény | ×1,0 | ×1,0 | a kazamata sávja |
| Próba | ×1,9 | ×1,4 | a kazamata felső szintje + 2 |
| Rémálom | ×3,4 | ×1,9 | 60 |
| Holdtölte f | ×3,4 · 1,12^f | ×1,9 · 1,05^f | 60 |
| Holdtorony n. emelet | Rémálom × (1 + 0,06·n + 0,0008·n²) | Rémálom × (1 + 0,035·n) | 60 |

A Rémálomtól felfelé az ellenfél szintje 60 marad, és csak a szorzók nőnek. Így a páncél- és kritikus-képlet (amely a szinthez mér) nem torzul el a végjátékban.

### 5.2 Elemi profil

Minden ellenfélnek van egy **támadó eleme** (vagy fizikai), és ellenállás-profilja:
- **Gyenge** egy elemre: `Ell = −(L + 20)`. Az A rész 4.5 negatív ellenállás-képletével ez 30. szinten −50 / (50 + 360) = −12%, vagyis +12% sebzést jelent.
- **Erős** egy elemre: `Ell = Ell_sz(L) × archetípus × 3`. 30. szinten közelharcosnál 210 → 210 / (210 + 360) = 37% csökkentés.
- **Normál:** `Ell_sz(L) × archetípus`.

**Tulajdonságok** (a sebzés-képlet 4. lépésében, különleges szorzóként):

| Tulajdonság | Hatás | Kik |
|---|---|---|
| **Testetlen** | fizikai sebzés ×0,7, Hold ×1,3 | kísértetek, lidércek, árnyak |
| **Holt** | gyógyítás rajta: sebez (a gyógyítás 50%-a), Hold ×1,2 | élőholtak |
| **Átkozott** | Hold ×1,25 | a holdkór teremtményei |
| **Szerkezet** | méreg- és vérzés-immunis, vihar ×1,2 | élő páncélok, bábok, gólemszerűek |
| **Falka** | +8% sebzés minden 4 mezőn belüli fajtársért (legfeljebb +32%) | farkasok, kutyák |
| **Pajzsos** | elölről 60% blokk (A rész 4.4, 9. lépés) | páncélos archetípus |

### 5.3 Szintsáv a zónán belül

Egy zóna ellenfelei a zóna sávjában oszlanak el, a bejárattól a zóna mélye felé nőve. Egy ellenfél tényleges szintje: `L = sáv_alja + kerekít((sáv_teteje − sáv_alja) × mélység)`, ahol a mélység 0–1 a zóna-térkép régiójából jön (a térkép-szerkesztőben jelölve). Elit +1 szint, terepi boss a sáv teteje.

---

## 6. Bestiárium zónánként

Jelölések: **Arch.** = archetípus (3. fejezet). **Elem** = amivel támad (F = fizikai). **Gy / E** = gyenge / erős elem. A nevek a zóna-leírásokból (A rész 2.2) és a kazamata-leírásokból (C rész 1.3) jönnek. Ahol új ellenfél kellett (terepi bossok, kiegészítő fajták), azt **(új)** jelöli.

Minden sor egy `mobs.json` rekord (11. fejezet). A pontos számok a 2–5. fejezet képleteiből jönnek, itt csak a szerep áll.

### 6.1 Holdkóros Falu – A Fogadó Borpincéje (oktató kazamata, 1–3)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Hordópatkány | 1–2 | Raj | normál | F | Tűz / – | – | 5-ös csapat, cikázik; egy területi ütés szétszórja |
| Penészgomba | 1–2 | Helyhez kötött | normál | Méreg | Tűz / Méreg | – | 3 mezős méregfelhő 5 mp-enként, 1 mp jelzés; ki kell lépni belőle |
| Részeg Kísértet | 2–3 | Közelharcos | normál | F | Hold / – | Testetlen | kiszámíthatatlan cikcakk; tanítja a célzást |
| **Borissza Lidérc** | 3 | – | kazamata-boss | Tűz | Fagy / Tűz | Testetlen | C rész 1.3; a hordórobbanás a bosst ×2-vel sebzi |

### 6.2 Ködös Határ (1–6)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Kóbor kutya | 1–4 | Közelharcos | normál | F | – / – | Falka | 3-as falka, egyszerre ugrik (0,5 mp guggolás jelez) |
| Szalmabáb | 2–5 | Közelharcos | normál | F | Tűz / Méreg | Szerkezet | mozdulatlan, amíg 4 mezőn belülre nem érsz; tűztől 3 mp-ig ég |
| Lápi fény | 3–6 | Varázsló | normál | Hold | Vihar / Hold | Testetlen | lassú fénygolyó (1,5 mező/s), kitérésre tanít |
| Ködben bolyongó (új) | 4–6 | Orvtámadó | normál | F | Hold / – | Holt | csak a ködfoltban rejtett; a köd szélén áll meg |
| **Vén Csordás** (új) | 6 | Óriás | terepi boss | F | Tűz / – | Holt | kampós bot: maga elé ránt (1 mp jelzés), majd körbecsap; 2 kóbor kutyát hív 50%-nál |
| *Határkő-üreg:* Ködmanó | 4–6 | Orvtámadó | normál | F | Vihar / – | – | eltűnik a ködben, hátulról szúr; a lába nyoma látszik |
| *Határkő-üreg:* Sárkígyó | 4–6 | Távolsági | normál | Méreg | Tűz / Méreg | – | sárköpés: 2 mp lassítás 30%-kal |
| *Határkő-üreg:* Csontos Határőr | 5–6 | Páncélos | normál | F | Hold / – | Holt, Pajzsos | csak oldalról sebezhető teljesen |
| **Ködanya** | 6 | – | kazamata-boss | Fagy | Tűz / Fagy | Testetlen | C rész 1.3 |

### 6.3 Suttogó Erdő (6–12)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Mohás vadkan | 6–10 | Közelharcos | normál | F | Tűz / – | – | roham 6 mezőn (0,6 mp kaparás jelez); falnak futva 2 mp-ig kábult |
| Farkas | 7–11 | Raj | normál | F | – / – | Falka | 4–6-os falka, körbeveszi a célt, a sebzése vérzést okoz |
| Ágbanya | 8–12 | Támogató | normál | Méreg | Tűz / Méreg | – | gyógyítja a farkasokat, indát nevel (lassít); elsőként kell kiiktatni |
| Manócsapda | 6–12 | Helyhez kötött | normál | F | Tűz / – | Szerkezet | rejtett, 2 mező közelben látszik; 1,5 mp gyökérbe zár |
| **Sudárkirály Bika** (új) | 12 | Óriás | terepi boss | F | Tűz / Méreg | – | szarvdöfés vonalban, majd tölgyet dönt, ami akadállyá válik |
| *Gyökércsarnok:* Tövisfarkas | 10–12 | Közelharcos | normál | F | Tűz / – | Falka | vérzés 3 halomig |
| *Gyökércsarnok:* Susogó Gomba | 10–12 | Helyhez kötött | normál | Méreg | Tűz / Méreg | – | spórafelhő: lassít, 3 mp után 2 mp kábítás |
| *Gyökércsarnok:* Kéregördög | 10–12 | Távolsági | normál | F | Tűz / – | – | fáról dob tobozt; a fa kivágható alóla |
| **Odvaskirály** | 12 | – | kazamata-boss | F, Méreg | Tűz / Méreg | – | C rész 1.3 |

### 6.4 Elátkozott Szántók (12–18)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Kaszás holt | 12–16 | Közelharcos | normál | F | Hold / Méreg | Holt | félkörös kaszálás (0,7 mp hátralendülés jelez) |
| Varjúraj | 12–17 | Raj | normál | F | Vihar / – | – | 8-as raj, a riasztott raj szétrebben és 5 mp múlva visszatér |
| Kalászbába | 13–18 | Varázsló | normál | Tűz | Fagy / Tűz | Testetlen | lángra lobbantja a mezőt (2×2 mező, 1,2 mp jelzés) |
| Ördögszekér | 14–18 | Robbanó | normál | F | Tűz / – | – | szél irányában gurul, nekiütközve szétrobban (tüskék); kikerülhető |
| **Csűrkirály** (új) | 18 | Páncélos | terepi boss | F | Hold / Méreg | Holt, Pajzsos | csépelővel ver (3 egymás utáni ütés vonalban), kévéket hajít |
| *Rozsgödör:* Ébredt Madárijesztő | 16–18 | Közelharcos | normál | F | Tűz / – | Szerkezet | csak akkor közelít, ha hátat fordítasz neki |
| *Rozsgödör:* Dögvarjú | 16–18 | Raj | normál | F | Vihar / – | – | riasztható raj |
| *Rozsgödör:* Rozsféreg | 16–18 | Orvtámadó | normál | F | Fagy / – | – | föld alól tör elő, porfelhő jelez 1 mp-cel előtte |
| **Kaszás Rozsbanya** | 18 | – | kazamata-boss | F | Tűz / Méreg | Holt | C rész 1.3 |
| **Szántóbika** | 18 | – | világ-boss | F | Hold / – | Átkozott | C rész 1.8 |

### 6.5 Sóhajtó Mocsár (18–24)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Lidérc | 18–23 | Robbanó | normál | Tűz | Fagy / Tűz | Testetlen | fénnyel a mély víz felé csalogat, majd felrobban |
| Vízibanya | 18–22 | Közelharcos | normál | Fagy | Vihar / Fagy | – | a vízbe ránt (2 mp Átázott + lassítás) |
| Piócakígyó | 19–24 | Orvtámadó | normál | F | Tűz / Méreg | – | a sebzése 30%-át visszagyógyítja; a sárból bukkan fel |
| Békakirály | 20–24 | Varázsló | normál | Méreg | Vihar / Méreg | – | méregbuborékot köp (3 mező, ívben, földi jel) |
| **Ingoványpásztor** (új) | 24 | Támogató | terepi boss | Méreg | Vihar / Méreg | Holt | 2 békakirályt idéz, és ködöt húz; amíg a pásztor él, a békák 20%-kal erősebbek |
| *Harangláb:* Lápi Lidérc | 22–24 | Varázsló | normál | Hold | Vihar / Hold | Testetlen | a mély víz felé csalja a játékost |
| *Harangláb:* Nádi Vízibanya | 22–24 | Közelharcos | normál | Fagy | Vihar / Fagy | – | behúz; a társ egy ütéssel kiszabadít |
| *Harangláb:* Iszaptekergő | 22–24 | Óriás | normál | F | Vihar / Méreg | – | csak a feje sebezhető (a test 90% csökkentés) |
| **Fullasztó Néne** | 24 | – | kazamata-boss | Fagy | Vihar / Fagy | Holt | C rész 1.3 |

### 6.6 Kísértő Bánya (24–30)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Bányarém | 24–28 | Közelharcos | normál | F | Hold / – | Holt, Testetlen | a csákánycsapás után 1 mp-ig a falba olvad |
| Kőbe zárt törpe | 25–30 | Páncélos | normál | F | Vihar / Fagy | Szerkezet, Pajzsos | kőhéj: az első 3 találat ×0,5 |
| Ezüstpók | 24–30 | Raj | normál | Méreg | Tűz / Méreg | – | a mennyezetről ereszkedik, hálót lő (1,5 mp gyökér) |
| Tárnagáz | 26–30 | Robbanó | normál | Tűz | – / Tűz | Testetlen | tűzsebzéstől azonnal robban: a játékos használhatja ellenfelek ellen |
| **Vakvájár** (új) | 30 | Óriás | terepi boss | F | Vihar / – | Holt | sötétben harcol: a fáklya fénykörén kívül láthatatlan |
| *Kopogók Aknája:* Kopogó | 28–30 | Orvtámadó | normál | F | Hold / – | Testetlen | a falból jön elő; kopogás és rezgő fal jelez |
| *Kopogók Aknája:* Ércbogár | 28–30 | Páncélos | normál | F | Vihar / – | Szerkezet | a nyílvessző lepattan róla (fizikai távolsági ×0,3), a varázslat nem |
| *Kopogók Aknája:* Gázlidérc | 28–30 | Robbanó | normál | Tűz | – / Tűz | Testetlen | tűztől felrobban, mindenkit sebez a közelben |
| **Ércszívű Bányarém** | 30 | – | kazamata-boss | F | Vihar / Fagy | Holt | C rész 1.3 |
| **Ércevő Sárkánykígyó** | 30 | – | világ-boss | Tűz, Fagy, Méreg | fejenként más | – | C rész 1.8; három fej, mindegyik más elemre gyenge |

### 6.7 Hollókő Vára (30–38)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Páncélos várőr | 30–36 | Páncélos | normál | F | Vihar / – | Pajzsos | pajzsroham (1 mp jelzés), utána 2 mp-ig nyitott a háta |
| Hollóasszony | 31–37 | Távolsági | normál | Vihar | Tűz / Vihar | Átkozott | hollóvá válva repül át a falakon; tollzáport lő |
| Vérszívó lovag | 32–38 | Közelharcos | normál | F | Hold / – | Holt | a sebzése 25%-át visszagyógyítja; a Méreg ezt felezi |
| Élő páncél | 33–38 | Páncélos | normál | F | Vihar / – | Szerkezet | elesés után 6 mp múlva újra feláll, ha a sisakja nem törik össze (külön célpont, 10% ÉE) |
| **Tömlöctartó Kapitány** (új) | 38 | Páncélos | terepi boss | F | Vihar / – | Holt, Pajzsos | kulcscsomóval rácsot zár le (két teremrészre vágja a csatát), őröket hív |
| *Hollóbörtön:* Hollós Poroszló | 36–38 | Közelharcos | normál | F | Vihar / – | – | 6 mp harc után segítséget hív |
| *Hollóbörtön:* Láncos Rab | 36–38 | Távolsági | normál | F | Hold / – | Holt | lánccal magához ránt (5 mező, 0,8 mp jelzés) |
| *Hollóbörtön:* Páncélkísértet | 36–38 | Páncélos | normál | F | Hold / – | Testetlen, Szerkezet | csak a hátán lévő lélekfény sebezhető |
| **Feketeszárnyú Várúr** | 38 | – | kazamata-boss | F, Vihar | Hold / – | Átkozott | C rész 1.3 |

### 6.8 Fagyos Hegyvidék (38–46)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Jégmedve | 38–44 | Óriás | normál | F | Tűz / Fagy | – | felágaskodás (1 mp), majd két mancs; lavinát indíthat ordításával |
| Dérbárányka | 38–43 | Raj | normál | Fagy | Tűz / Fagy | – | ártatlanul legel, közelségre fagyot lehel (kúp, 0,8 mp jelzés) |
| Hószellem | 40–46 | Varázsló | normál | Fagy | Tűz / Fagy | Testetlen | hóviharban láthatatlan; jégfal-varázslat elvágja a menekülőutat |
| Kőóriás | 41–46 | Óriás | normál | F | Vihar / Fagy | Szerkezet | sziklát dob (földi árnyék jelez), a szikla fedezékként marad |
| **Zúzmarás Pásztorkirály** (új) | 46 | Támogató | terepi boss | Fagy | Tűz / Fagy | Holt | dérbárányka-nyájat terel a játékosra, és fagyott pásztorkutyákat idéz |
| *Jégcsarnok:* Dérfarkas | 44–46 | Közelharcos | normál | Fagy | Tűz / Fagy | Falka | fagyhalom; 5 halomnál 2 mp fagyás |
| *Jégcsarnok:* Zúzmaraóriás | 44–46 | Óriás | normál | Fagy | Tűz / Fagy | – | maga körül jéggé fagyasztja a földet (csúszás) |
| *Jégcsarnok:* Hógörgeteg-szellem | 44–46 | Robbanó | normál | Fagy | Tűz / Fagy | Testetlen | gurul és nő; falnak ütközve szétesik, a játékos falhoz csalhatja |
| **Dérbanya** | 46 | – | kazamata-boss | Fagy | Tűz / Fagy | – | C rész 1.3 |
| **Garabonc-Sárkány** | 46 | – | világ-boss | Vihar | Fagy / Vihar | Átkozott | C rész 1.8 |

### 6.9 Tűzmadár Pusztája (46–54)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Parázsbika | 46–52 | Óriás | normál | Tűz | Fagy / Tűz | – | hosszú roham égő nyommal; a nyom 4 mp-ig sebez |
| Délibáb | 47–54 | Támogató | normál | Hold | Vihar / Hold | Testetlen | 2 hamis másolatot mutat (1 ÉE, nem sebeznek); a valódinak van árnyéka |
| Pusztai rablólovas | 48–54 | Távolsági | normál | F | Fagy / – | – | lóháton köröz és nyilaz; a lovat leszedve gyalogos közelharcos lesz (50% ÉE) |
| Zsarátnokkutya | 46–54 | Raj | normál | Tűz | Fagy / Tűz | Falka | halálakor parázsfoltot hagy (2 mp) |
| **Hamukirály Betyár** (új) | 54 | Közelharcos | terepi boss | Tűz | Fagy / Tűz | – | ostorral lefegyverez (3 mp-ig csak alaptámadás), rablólovasokat hív |
| *Hamufészek:* Parázsszarvas | 52–54 | Közelharcos | normál | Tűz | Fagy / Tűz | – | nekiront, tüzes nyomot hagy |
| *Hamufészek:* Forgószél-ördög | 52–54 | Varázsló | normál | Vihar | Fagy / Vihar | Testetlen | behúz, majd kidob (a kidobás iránya jelzett) |
| *Hamufészek:* Délibáb-mása | 52–54 | Orvtámadó | normál | a játékosé | a játékosé | Testetlen | a célpont saját képességeinek 60%-os változatát használja |
| **Hamvas Tűzmadár** | 54 | – | kazamata-boss | Tűz | Fagy / Tűz | – | C rész 1.3 |

### 6.10 Holdkapu (54–60)

| Ellenfél | Szint | Arch. | Rang | Elem | Gy / E | Tulajdonság | Képesség és ellenjáték |
|---|---|---|---|---|---|---|---|
| Holdfattyú | 54–60 | Közelharcos | normál | F, Hold | Vihar / Hold | Átkozott | 50% ÉE alatt dühödt: +25% sebzés, +20% mozgás |
| Ezüstangyal | 55–60 | Varázsló | normál | Hold | Méreg / Hold | Átkozott | holdsugár vonalban (1,2 mp jelzés), szárnyával elhárítja az első lövedéket |
| Fordított árny | 56–60 | Orvtámadó | normál | a játékosé | Hold / – | Testetlen | a célpont árnyékából kel; ha a célpont fényben áll, 50%-kal gyengébb |
| Holdkő-őr (új) | 56–60 | Páncélos | normál | Hold | Vihar / Hold | Szerkezet, Pajzsos | a lebegő szigetek hídjain áll; ellökéssel a mélybe taszít |
| **Ezüstküszöb Hírnöke** (új) | 60 | Varázsló | terepi boss | Hold | Méreg / Hold | Átkozott | holdfény-kitörést idéz (a zóna veszélye) célzottan; 3 ezüstangyal kíséri |
| *Szentély:* Holdárnyék | 58–60 | Orvtámadó | normál | Hold | Tűz / Hold | Testetlen | csak a mozgó fénysávokban látható |
| *Szentély:* Éjféli Lovag | 58–60 | Páncélos | normál | F | Hold / – | Átkozott, Pajzsos | két alak; váltáskor 1 mp-ig védtelen |
| *Szentély:* Kapuőr Szörnyalak | 59–60 | Közelharcos | **elit** | F, Hold | Vihar / Hold | Átkozott | minél kevesebb az ÉE-je, annál erősebb (+1% sebzés minden elvesztett 2% ÉE után) |
| **A Fogyó Hold Királynéja** | 60 | – | kazamata-boss | Hold | – / Hold | Átkozott | C rész 1.3; gyengesége nincs, a történet csúcsa |
| **Holdfaló** | 60 | – | világ-boss | Hold | Tűz / Hold | Átkozott | C rész 1.8 |

**Összesen:** 36 terepi fajta, 30 kazamata-fajta, 9 terepi boss, 10 kazamata-boss, 4 világ-boss = **89 ellenfél**. Minden fajtának lehet elit változata (4. fejezet), saját névelőtaggal (pl. „Vén”, „Veszett”, „Ezüstszőrű”, „Vérszemű”), amely a ritka plusz képességét jelzi.

---

## 7. Kazamata-bossok értékei

Képlet: `ÉE = ÉE_sz(L) × 45 × (1 + 0,7 × (n − 1)) × fokozat`, `Sebzés/mp = DPS_sz(L) × 2,0 × fokozat`, `Páncél = Páncél_sz(L) × 1,3`. A sebzés a boss **alaptámadásának** sebzése másodpercenként. A fázis-képességek ennek többszörösét viszik, a 8. fejezet szabályai szerint.

| Boss | L | Ösvény, 1 fő | Ösvény, 3 fő | Ösvény, 5 fő | Próba, 5 fő (L + 2 nélkül) | Sebzés/mp (Ösvény) | Páncél |
|---|---|---|---|---|---|---|---|
| Borissza Lidérc | 3 | 2 929 | 7 031 | 11 132 | 21 151 | 42 | 38 |
| Ködanya | 6 | 5 238 | 12 571 | 19 904 | 37 818 | 77 | 49 |
| Odvaskirály | 12 | 12 042 | 28 901 | 45 760 | 86 943 | 150 | 73 |
| Kaszás Rozsbanya | 18 | 21 762 | 52 229 | 82 696 | 157 122 | 229 | 96 |
| Fullasztó Néne | 24 | 34 398 | 82 555 | 130 712 | 248 354 | 312 | 120 |
| Ércszívű Bányarém | 30 | 49 950 | 119 880 | 189 810 | 360 639 | 401 | 143 |
| Feketeszárnyú Várúr | 38 | 75 222 | 180 533 | 285 844 | 543 103 | 527 | 174 |
| Dérbanya | 46 | 105 678 | 253 627 | 401 576 | 762 995 | 662 | 205 |
| Hamvas Tűzmadár | 54 | 141 318 | 339 163 | 537 008 | 1 020 316 | 806 | 237 |
| A Fogyó Hold Királynéja | 60 | 171 450 | 411 480 | 651 510 | 1 237 869 | 920 | 260 |

A „Próba” oszlop a ×1,9 ÉE-szorzót mutatja az Ösvény szintjén; a tényleges Próba-boss 2 szinttel magasabb (5.1), ezt a szerver a képletből számolja. Az Ezüstküszöb Szentélye csak 3–5 fővel indítható (C rész 1.3), ezért ott az 1 fős érték csak referencia.

**Időellenőrzés** (Odvaskirály, Ösvény, L12): egy 12. szintű játékos DPS-e ≈ 77 (9. fejezet), a boss páncélja 73 → 73 / (73 + 144 + 80) = 24,6% csökkentés. Egyedül: 12 042 / (77 × 0,754) ≈ 207 mp ≈ 3,5 perc. Öt fővel: 45 760 / (5 × 58,1) ≈ 158 mp, plusz a 2. fázis kéregpáncélja (amíg a Nedvérek állnak) → kb. 3,5–4 perc. Mindkettő a célsávban van (1. fejezet).

**Fázis-sebzés költségvetés** (minden kazamata-bossra):

| Képesség-típus | Sebzés | Jelzés | Ellenjáték |
|---|---|---|---|
| Alaptámadás | DPS × ütésidő (2,0 mp) | nincs vagy rövid | páncél, blokk |
| Közepes képesség | az azonos szintű játékos ÉE-jének 25–35%-a (páncél után) | 0,8–1,2 mp | kitérés |
| Nagy képesség | 45–60% | 1,5–2,5 mp, földre rajzolt alak | kitérés, fedezék, mechanika |
| Csapatpróba (pl. támfák, Nedvér) | kudarc esetén 80–100%, vagy a harc elvesztése (csak ahol a C rész így írja) | a fázis elején bejelentve, időzítővel | együttműködés |

A százalék a boss szintjén lévő, a 9. fejezet modellje szerinti játékos ÉE-jéhez mér. A szerver a boss JSON-jában a sebzést `"seb": "jatekos_ee:0.30"` formában is elfogadja: ez induláskor számmá alakul a modellből, így a boss nem válik egyesével kézzel hangolandóvá.

---

## 8. Világ-bossok és végjáték

### 8.1 Világ-bossok

Képlet: `ÉE = ÉE_sz(L) × 150 × (0,6 + 0,4 × fő)`, legfeljebb 40 főig (C rész 1.8). `Sebzés/mp = DPS_sz(L) × 2,5`.

| Boss | L | Alap ÉE (×150) | 10 fő | 20 fő | 40 fő | Sebzés/mp |
|---|---|---|---|---|---|---|
| Szántóbika | 18 | 72 540 | 333 684 | 623 844 | 1 204 164 | 286 |
| Ércevő Sárkánykígyó | 30 | 166 500 | 765 900 | 1 431 900 | 2 763 900 | 501 |
| Garabonc-Sárkány | 46 | 352 260 | 1 620 396 | 3 029 436 | 5 847 516 | 828 |
| Holdfaló | 60 | 571 500 | 2 628 900 | 4 914 900 | 9 486 900 | 1 150 |

Ellenőrzés: Holdfaló, 20 fő, játékosonként ≈ 957 DPS, a boss páncélja 300 (200 × 1,5) → 300 / (300 + 800) = 27% csökkentés. 4 914 900 / (20 × 957 × 0,73) ≈ 352 mp ≈ 5,9 perc tiszta sebzés. A fázisváltásokkal együtt kb. 7–8 perc, a célsávban.

**Ércevő Sárkánykígyó feje:** a három fej ÉE-je az összes 30%-a fejenként, a test 10%. A fejek gyengesége: tűzfej → Fagy, fagyfej → Tűz, méregfej → Vihar. A sorrend (C rész 1.8) a fejek fölött megjelenő rúnajelből olvasható.

### 8.2 Végjátékbeli ellenfél-készlet

A Rémálom, a Holdtölte és a Holdtorony nem hoz új ellenfélfajtát. A már ismert fajtákat **60. szintre emelve** és a 5.1 szorzóival használja. A Holdtorony emeletei így keverik az összes zóna ellenfeleit:

| Emelet | Ellenfél-készlet |
|---|---|
| 1–11 | 2–5. zóna fajtái (6.2–6.5) |
| 13–23 | 6–7. zóna (6.6–6.7) |
| 25–35 | 8–9. zóna (6.8–6.9) |
| 37–47 | 10. zóna (6.10) + véletlen elitek bármelyik zónából |
| 49+ | bármelyik zóna, minden csoportban 1 elit, és a 60. emelettől 2 Holdtölte-módosító (C rész 1.6) |

Számpélda: egy normál közelharcos ÉE-je Rémálomban 3810 × 3,4 = 12 954. A Holdtorony 48. emeletén ez × 5,72 = 74 138.

---

## 9. A játékos-referenciamodell

Ez a modell nem szabály a játékosra, hanem a **hangolás mérőpontja**: ehhez mérjük a szörnyeket. A szerver a `tests/rpg-balance.js` tesztben ugyanezt számolja, és figyelmeztet, ha egy képlet-módosítás után a célsávok (1. fejezet) kiesnek.

Feltételezések (L szintű karakter, a szintjének megfelelő T = L tárgyakkal):
- Átlagos ritkaság: Kiváló–Remek (B ≈ 1,06, q ≈ 0,95).
- Fő stat: 14 + (L − 1) automatikus + 2 × (L − 1) a szabad pontokból + 2,5 db fő-stat módosító × K(L) × 0,95.
- Kitartás: kezdő 12 + (L − 1) + 1 × (L − 1) szabad pont + 1,5 db Kitartás-módosító × K(L) × 0,95, plusz két gyűrű beépített ÉE-je (2 × K(L) × 3 × 1,06).
- DPS: fegyver-DPS D(L) × 1,06 × 1,45 (képességek átlagos többlete) + 0,8 × L (a képességek lapos része), × Stat_szorzó, × 1,10 (additív bónuszok).
- Páncél: teljes bőrvért + köpeny, T = L (közepes páncél, a hat osztály középértéke).

| Szint | Játékos ÉE | Játékos DPS | Páncél | Normál ellenfél leütése (mp) | Egy normál ellenfél ennyi idő alatt öl (mp) |
|---|---|---|---|---|---|
| 1 | 286 | 10 | 21 | 5,2 | 36,8 |
| 10 | 742 | 61 | 79 | 4,3 | 16,5 |
| 20 | 1 288 | 155 | 157 | 4,6 | 15,0 |
| 30 | 1 877 | 291 | 251 | 4,8 | 14,7 |
| 40 | 2 508 | 469 | 360 | 4,9 | 14,7 |
| 50 | 3 181 | 691 | 484 | 4,9 | 14,9 |
| 60 | 3 896 | 957 | 624 | 5,0 | 15,1 |

Az 1. szinten a hosszabb túlélés szándékos: a tanulózónában (Ködös Határ, A rész 2.2) minden ellenfél lassú és jól olvasható. Az A rész 3.2 példája (30. szintű Táltos, 110 Kitartás, 1500 ÉE) kevesebb, mint a modell 1877-je, mert abban nincs gyűrű és Kitartás-módosító. A két érték összhangban van.

Az osztályok eltérnek a modelltől: a Vasgyám ÉE-je ×1,30, a Garabonciásé ×0,85 (A rész 3.2). A szörnyek nem igazodnak az osztályhoz; a különbséget az osztályok saját eszközei (pajzs, távolság, gyógyítás) fogják meg.

---

## 10. Elhelyezés és újraéledés

| Szabály | Érték |
|---|---|
| Csoportok zónánként | 60–90 csoport, a zóna méretétől függően |
| Csoportméret | 1–4 normál (raj: 4–8), csoportonként legfeljebb 1 elit, az elit esélye 12% |
| Normál újraéledés | 90 mp, miután a csoport utolsó tagja is elesett |
| Elit újraéledés | 5 perc |
| Terepi boss újraéledés | 15 perc, a boss helyén előtte 30 mp-es jel (kavargó köd, hollók stb.) |
| Dinamikus gyorsítás | az újraéledési idő × max(0,5; 1 − 0,02 × (játékosok a zónában − 10)) |
| Védett zóna | a Lidércmécsesek (A rész 4.10) 8 mezős körében nem kel ellenfél |
| Kiráncigálás ellen | 30 mezőnél messzebb húzva az ellenfél visszatér, teljesen gyógyul és törli a fenyegetési listáját (A rész 4.8) |
| Alvó csoport | 24 mezőn belül nincs játékos → nincs AI-tick (C rész 4.4) |

**Zsákmányjog** (A rész 4.9): aki az ÉE legalább 20%-át lesebezte, saját zsákmányt kap. Terepi bossnál ez 10%, hogy több játékos is részesülhessen.

---

## 11. Adatformátum (`content/mobs/*.json`)

```json
{
  "kaszas_holt": {
    "name": "Kaszás holt",
    "zone": "atkozott_szantok",
    "levels": [12, 16],
    "arch": "kozelharcos",
    "rank": "normal",
    "element": "fizikai",
    "weak": ["hold"],
    "strong": ["mereg"],
    "traits": ["holt"],
    "abilities": [
      { "id": "felkoros_kaszalas", "jel": "kup", "szog": 180, "sugar": 2,
        "kesleltetes": 700, "seb": "utes:1.6", "ujratoltes": 8000 }
    ],
    "loot": "szantok_alap",
    "sprite": "mobs/kaszas_holt"
  }
}
```

- A `seb` mező háromféle lehet: `"utes:X"` (az alapütés X-szerese), `"dps:X"` (DPS_sz × X, ütésidő nélkül) vagy `"jatekos_ee:X"` (a 9. fejezet modelljéből, csak bossnál).
- A `content/mobs/balance.json` tartja a 2–5. fejezet konstansait: görbék, archetípus- és rangszorzók, gyenge/erős szabály, tulajdonságok, újraéledési idők.
- Induláskor a szerver ellenőrzi: minden archetípus és tulajdonság létezik; a szint a zóna sávjában van; a nem jelzett (kesleltetes < 400 ms) képességek sebzése nem haladja meg a modell-játékos ÉE-jének 15%-át (normál), 25%-át (elit). Hibás fájllal a szerver nem indul el.

---

## 12. Mintaszámítás – egy ellenfél teljes levezetése

**Páncélos várőr, 32. szint, normál rang, Hollókő Vára.** (Ezt használja az A rész 4.6 sebzési példája is.)

1. **ÉE:** ÉE_sz(32) = 30 + 9 × 32 + 0,9 × 32² = 30 + 288 + 921,6 = 1239,6. Páncélos ×1,4 → 1735,4 → **1735 ÉE**.
2. **Sebzés/mp:** DPS_sz(32) = 4 + 5,5 × 32 + 0,035 × 32² = 4 + 176 + 35,84 = 215,84. Páncélos ×0,9 → 194,3.
3. **Ütés:** 194,3 × 2,0 mp ütésidő = 388,6 → **389** (dobás 350–428).
4. **Páncél:** Páncél_sz(32) = 3 × 32 + 20 = 116. Páncélos ×3,5 → **406**.
5. **Ellenállás:** Ell_sz(32) = 2 × 32 + 10 = 74. Páncélos ×0,8 → **59** minden elemre, kivéve a Vihart: gyenge → −(32 + 20) = **−52**.
6. **Pajzsroham** (különleges képesség, 8 mp-enként, 1 mp jelzés): `utes:1.5` → 389 × 1,5 = 584. Egy 32. szintű, a modell szerinti játékos (ÉE ≈ 2000, páncél ≈ 272 → 272 / (272 + 464) = 36,9%) ebből 368-at kap: 18,4% (jelzett, ezért 15% fölött is szabályos).
7. **Az alaptámadás páncél után:** 389 × 0,631 = 245, a játékos ÉE-jének 12,3%-a (15% alatt).
8. **XP:** kerekít(8 + 3 × 32^1,45) = kerekít(8 + 3 × 152,2) = 465 (A rész 3.11).
9. **Ezüst:** S(32) = 1 + 6,4 + 1,536 = 8,9 átlag (B rész 6.2).
10. **Időellenőrzés:** egy 32. szintű játékos (≈ 323 DPS) a 406 páncél ellen (406 / (406 + 464) = 46,7%) oldalról vagy hátulról 1735 / (323 × 0,533) ≈ 10 mp alatt üti le, szemből a 60%-os blokk miatt kb. 25 mp alatt. A páncéltörés (pl. Ezüsthegy 15%) és a Vihar elem érezhetően rövidít. Ez a szándék: „az első zóna, ahol a páncél és a páncéltörés valóban számít” (A rész 2.2).

---

*A dokumentum vége ("D" rész). Kapcsolódó részek: A (világ, karakter, harc), B (tárgyak, gazdaság), C (tartalom, technika). Minden itt rögzített konstans a `content/mobs/balance.json` fájlban hangolható.*
