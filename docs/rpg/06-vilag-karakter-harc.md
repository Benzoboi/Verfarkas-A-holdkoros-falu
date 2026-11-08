# Holdkóros Vidék – Játéktervező dokumentum, "A" rész: Világ, karakter, harc

Ez a rész a `00-alapok.md` rögzített döntéseire épül (6 osztály, 60-as szintplafon, Holdszintek, 10 zóna, gótikus-folklór hangulat). Minden név, képlet és szám saját tervezés. A számok kiinduló értékek: a hangolható konstansokat a JSON-adatfájlok tárolják (`osztalyok.json`, `kepessegek.json`, `harc.json`, `szintek.json`), így kód módosítása nélkül állíthatók.

---

## 1. Vízió és pillérek

### Vízió
A Holdkóros Vidék egy valós idejű, felülnézetes pixel-art akció-RPG. A játékos egy holdátok sújtotta, magyar mondavilágból táplálkozó vidéken harcol. A harc ügyességen múlik: a játékos maga céloz, maga tér ki, és a képességeit ő időzíti. A szerver dönt minden találatról, így a harc tisztességes és csalásbiztos. A Holdkóros Falu a közös otthon. Innen indul minden kaland, és ide tér vissza a játékos zsákmánnyal, történetekkel és gyanúval: a falu lakói között ugyanis vérfarkas rejtőzhet.

### Egy mondatban
"Gótikus népmese, amelyben te kerülöd ki a lidérc karmát, nem a kockadobás."

### Pillérek

1. **Kézzel vívott harc.** A siker a mozgáson, a célzáson és az időzítésen múlik. A statok és a felszerelés erősítik a játékost, de egy jól időzített gurulás többet ér egy szinttel. Minden ellenséges támadásnak van látható előjele (telegráf), és minden képességnek van ellenjátéka.
2. **Olvasható számok.** A sebzés és az életerő a 60. szinten is ezres nagyságrendű marad, nem milliós. A képletek csökkenő hozamúak, a statoknak plafonjuk van. Egy játékos fejben is meg tudja becsülni, mennyit üt.
3. **Minden stat számít.** Nincs halott stat. A páncél valóban csökkenti a sebzést, a szerencse kritikust ad, az akarat a státuszhatások ellen véd. A szint nemcsak életerőn keresztül hat.
4. **Szerep és csapat.** A hat osztály külön szerepet tölt be (védő, távolsági sebző, területi mágus, gyógyító, orgyilkos, kockázatvállaló alakváltó). Egyedül is lehet haladni, de csapatban jobb.
5. **Népmesei hangulat, eredeti nevekkel.** Lidércek, boszorkányok, garabonciások, tűzmadár. Minden név magyar és saját. A világ sötét, de nem reménytelen: a hajnal mindig eljön.
6. **Adatvezérelt, bővíthető tartalom.** Osztályok, képességek, szörnyek, státuszhatások JSON-ból jönnek. Új zóna vagy képesség hozzáadása adatmunka, nem kódátírás.
7. **Mérsékelt büntetés, folyamatos haladás.** A halál fáj, de nem visz el órákat. A 60. szint után a Holdszintek kis, de érezhető célt adnak.

### Amit NEM csinálunk
- Nincs automatikus, kockadobásos harc-szimuláció: a harc valós időben, a játékos irányításával zajlik.
- Nincs kemény, teljes tárgyvesztés halálkor.
- Nincs kötelező nyílt PvP: a PvP külön zónarészekben és arénában, önkéntes alapon zajlik.

---

## 2. Világ és történet

### 2.1 A vidék háttere
A Vidék egy hegyekkel körülzárt, folyókkal szabdalt medence. Lakói régóta tudják, hogy a hold nemcsak világít, hanem figyel is. A régi mesék szerint a medence legmagasabb pontján áll a **Holdkapu**, egy kőből és ezüstből rakott ív, amelyen át a hold ereje a földre szivárog. Évszázadokig a táltosok őrizték, és dobszóval tartották zárva.

Egy emberöltővel ezelőtt jött az **Ezüstszakadás** éjszakája. Valaki feltörte a kapu pecsétjét, és a holdfény szétömlött a Vidéken. Azóta minden teliholdkor erősebb a **holdkór**: az emberek egy része álmában jár, mások vadállattá válnak, a holtak nyugtalanok, a mocsárban lidércek gyújtanak fényt. A falvak kiürültek, az utak elvadultak. Csak a Holdkóros Falu tartott ki. A lakói megtanultak együtt élni az átokkal, és gyanakodni egymásra.

A játékos egy **Hajnalhozó**: olyan ember, akit a holdkór megérintett, de nem győzött le. Ettől erősebb a többieknél, és ő képes visszaszorítani az átkot. A fő történetszál a Holdkapu felé vezet. A játékos zónáról zónára felderíti, ki törte fel a pecsétet és miért, és végül a kapu előtt dönt a sorsáról. A pontos küldetésláncokat a tartalom-rész dolgozza ki. Ez a rész csak a keretet rögzíti.

**Központi titok (a tartalom-rész számára):** a pecsétet nem egy idegen gonosz törte fel, hanem a falu egykori táltosa, aki a holdból akart erőt meríteni egy járvány ellen. A jó szándék rossz vége a történet morális magja.

### 2.2 A tíz zóna

**1. Holdkóros Falu (hub, 1+).** Biztonságos zóna, harc és PvP nélkül. Részletesen lásd 2.4.

**2. Ködös Határ (1-6).** A falu körüli legelők és kiégett tanyák, ahol a köd sosem száll fel egészen. Ellenfelek: ködbe veszett kóbor kutyák, **szalmabábok** (élővé vált madárijesztők), kisebb **lápi fények**. Veszély: sűrű ködfoltok, amelyekben a látótáv a felére csökken. Ez a tanulózóna, minden ellenfél lassú és jól olvasható.

**3. Suttogó Erdő (6-12).** Vén tölgyes, amelynek fái halkan beszélnek, és hamis irányokat súgnak. Ellenfelek: **mohás vadkanok**, **ágbanyák** (fává merevedett boszorkányok), farkasfalkák, erdei **manócsapdák**. Veszély: tüskés bozót, amely Vérzést okoz, és indák, amelyek lassítanak. Itt jelennek meg az első csoportos, oldalról támadó ellenfelek.

**4. Elátkozott Szántók (12-18).** Aranyló, de terméketlen búzamezők. A kalászok között a holtak dolgoznak tovább, mintha még élnének. Ellenfelek: **kaszás holtak**, **varjúrajok**, **kalászbábák** (gabonából szőtt szellemek), ördögszekerek. Veszély: lángra kapó mezők (Égés), és nyílt terep, ahol a távolsági ellenfelek messziről lőnek.

**5. Sóhajtó Mocsár (18-24).** Párás láp, amelynek mélyéről sóhajtozás hallatszik. A víz minden lépést lelassít. Ellenfelek: **lidércek** (fénnyel csalogató, robbanó lények), **vízibanyák**, **piócakígyók**, mérges **békakirályok**. Veszély: mély víz, amely Átázott állapotot ad (lásd 4.7), mérges gázbuborékok és csalóka fények, amelyek csapdába csalnak.

**6. Kísértő Bánya (24-30).** Elhagyott ezüstbánya, ahol a csákányszó magától szól tovább. Ellenfelek: **bányarémek** (a beomlásban meghalt bányászok), **kőbe zárt törpék**, **ezüstpókok**, robbanó tárnagázok. Veszély: sötét járatok, ahol csak a fáklya fénye lát, beomló mennyezet (területi telegráf), szűk folyosók, ahol nem lehet szabadon kitérni.

**7. Hollókő Vára (30-38).** Egy kihalt grófi vár, amelyet a hollók őriznek. A falak között megállt az idő. Ellenfelek: **páncélos várőrök**, **hollóasszonyok** (madárrá váló udvarhölgyek), **vérszívó lovagok**, élő páncélok. Veszély: csapóajtók, lőrésekből érkező számszeríjlövések, és a vár ura, aki a falakon át is lát. Az első zóna, ahol a páncél és a páncéltörés valóban számít.

**8. Fagyos Hegyvidék (38-46).** Szélfútta gerincek, befagyott tengerszemek, elhagyott pásztorszállások. Ellenfelek: **jégmedvék**, **dérbáránykák** (ártatlannak látszó, fagyot lehelő nyáj), **hószellemek**, hegyi **kőóriások**. Veszély: hóvihar, amely folyamatos Dermedést ad, ha a játékos nem áll tűz mellé, vékony jég, és lavinák.

**9. Tűzmadár Pusztája (46-54).** Kiégett, végtelen síkság, amely fölött a tűzmadár köröz, és ahol lép, ott lángra kap a fű. Ellenfelek: **parázsbikák**, **délibábok** (hamis tükörképek, amelyek a játékos képességeit utánozzák), **pusztai rablólovasok**, hamuból született **zsarátnokkutyák**. Veszély: délibáb, amely hamis ellenfeleket mutat, hőség, amely gyorsabban fogyasztja az Erőnlétet (lásd 4.3), és tűzeső. A zóna peremén nyílt PvP-terület van (lásd 4.11).

**10. Holdkapu (54-60).** A medence teteje, ahol a föld és a hold közötti határ elvékonyodott. A gravitáció könnyebb, az ég ezüstös. Ellenfelek: **holdfattyak** (az átokból született torz lények), **ezüstangyalok** (hideg, szépséges őrzők), **fordított árnyak** (a játékos saját árnyéka, amely ellene fordul). Veszély: holdfény-kitörések (Hold típusú sebzés), lebegő kőszigetek, amelyekről le lehet esni. Innen nyílik a végtelen **Holdtorony** (a tartalom-rész dolgozza ki).

### 2.3 Frakciók

| Frakció | Kik ők | Viszony a játékoshoz |
|---|---|---|
| **Holdőrség** | A falu fegyveres védői, főleg Vasgyámok. Fegyelmezett, de gyanakvó rend. | Szövetséges. Őrjárat- és védelmi küldetések. |
| **Füvesasszonyok Köre** | Gyógyító asszonyok és Táltosok, akik a régi dobos hagyományt őrzik. | Szövetséges. Gyógyítás, átoktörés, Táltos-tanítás. |
| **Tizenharmadik Iskola** | Vándor Garabonciás-diákok, akik a viharokat tanulmányozzák. Kíváncsiak és veszélyesek. | Semleges, kegyük szerint segítenek. Tudás, varázskönyvek. |
| **Hajnalvadászok Társasága** | Szörnyvadászok, akik pénzért és dicsőségért irtják az átok teremtményeit. | Semleges-szövetséges. Fejvadász-megbízások, ranglisták. |
| **Szekeres Nép** | Vándorkereskedők, akik minden zónában megfordulnak. Senki pártját nem fogják. | Semleges. Kereskedés, ritka áruk (a gazdaság-rész részletezi). |
| **Mécsesvivők** | Lidércimádó szekta a mocsárban. A holdfényt szent tűznek tartják. | Ellenséges. |
| **Vérhold Gyülekezete** | Holdkórosok, akik nem gyógyulni akarnak, hanem még erősebbé válni. Az ő soraikban él tovább a vérfarkas-legenda. | Ellenséges, de egy holdkóros játékos titokban kapcsolatba léphet velük (opcionális szál). |
| **Hollószárnyú Udvar** | Hollókő Vára élőholt nemessége és szolgái. | Ellenséges. |

A frakcióhírnév öt fokú: Ellenség, Gyanús, Semleges, Megbecsült, Esküdt. A hírnév jutalmait (boltok, receptek, címek) a tartalom- és a gazdaság-rész rögzíti.

### 2.4 A Holdkóros Falu mint hub
A falu a játék szíve. **Biztonságos zóna**: itt nincs harc, nincs PvP, a képességek ki vannak kapcsolva (a mozgás és a gurulás nem). Funkciók:
- **A fogadó:** gyülekezőhely, csapatkeresés. Itt fut a "ki a vérfarkas?" társasjáték-mód is, a falu eredeti játéka.
- **Lidércmécses:** egy szelídített lidércfény a falu közepén. Ez a gyorsutazási és újraéledési pont. A zónákban kisebb mécsesek vannak (lásd 4.10).
- **Kovács, boltok, piactér:** felszerelés és kereskedés (a tárgy- és a gazdaság-rész részletezi).
- **Gyakorlóudvar:** szalmabábok, amelyeken mérhető a sebzés (sebzésmérő), és ahol a képességek ingyen kipróbálhatók.
- **Ágtanító:** a specializáció-ágak átállítása (lásd 3.10).
- **Holdtábla:** küldetéstábla, ranglisták, a heti események hirdetései.

A falu látványa a történettel együtt változik: ahogy a játékos zónákat szabadít fel, új lakók költöznek be, és kigyúlnak az ablakok.

---

## 3. Karakter

### 3.1 Alapstatok
Hat alapstat van. Mindegyiknek van egy osztályfüggő fő szerepe és egy mindenkire érvényes másodlagos hatása. Így nincs halott stat, egyik osztálynál sem.

| Stat | Fő stat ennél | Mindenkire érvényes hatás |
|---|---|---|
| **Erő** | Vasgyám, Holdkóros | +0,6 páncél pontonként. Ellökés elleni ellenállás: ellökési táv × (1 − E/(E+300)). |
| **Ügyesség** | Hajnalvadász, Árnyjáró | Gyorsaság (támadás- és varázslatsebesség): 25% × Ü/(Ü+400). |
| **Értelem** | Garabonciás, Táltos | Újratöltés-csökkentés: 20% × É/(É+400). |
| **Kitartás** | – | Életerő (lásd 3.2), és +0,05 életerő-visszatöltés/s pontonként harcon kívül. |
| **Akarat** | – | Státuszhatás-időtartam csökkentése: 50% × A/(A+250). +0,5 elemi ellenállás pontonként. Erőforrás-regeneráció +0,1% pontonként (legfeljebb +30%). |
| **Szerencse** | – | Kritikus esély (lásd 4.6). +0,1% ezüst-zsákmány pontonként (legfeljebb +25%). |

A fő stat a sebzést és (Táltosnál) a gyógyítást szorozza, csökkenő hozammal:

`Stat_szorzó = 1 + 2 × FS / (FS + 300)`

Ez 0 pontnál ×1, 100 pontnál ×1,5, 300 pontnál ×2, 600 pontnál ×2,33. A plafon ×3, de ezt sosem éri el senki. A görbe azt biztosítja, hogy a fő stat mindig érjen valamit, de a második 300 pont kevesebbet adjon, mint az első. Így a mellékstatok is vonzók maradnak.

**Kezdőértékek (1. szint):** minden stat 10, a fő stat 14. A Kitartás osztályonként eltér (lásd az osztálytáblát).

### 3.2 Származtatott értékek

| Érték | Képlet / szabály |
|---|---|
| Életerő (ÉE) | `ÉE_max = (90 + 14 × szint + 9 × Kitartás) × osztály_ÉE_szorzó` |
| Erőnlét | 100 minden osztálynál. A gurulás és a blokk használja (lásd 4.3). |
| Páncél | Felszerelésből + 0,6 × Erő. Csak fizikai sebzés ellen hat (lásd 4.5). |
| Elemi ellenállás | Felszerelésből + 0,5 × Akarat, típusonként külön (Tűz, Fagy, Vihar, Méreg, Hold). |
| Mozgássebesség | Alap 4,5 mező/s (32 px-es mezővel 144 px/s). Felszerelés legfeljebb +15%-ot adhat. |

| Osztály | ÉE-szorzó | Kezdő Kitartás | Páncéltípus |
|---|---|---|---|
| Vasgyám | 1,30 | 16 | nehéz |
| Holdkóros | 1,15 | 14 | közepes |
| Táltos | 1,00 | 12 | könnyű |
| Árnyjáró | 0,95 | 12 | közepes |
| Hajnalvadász | 0,90 | 11 | közepes |
| Garabonciás | 0,85 | 10 | könnyű |

Példa: egy 30. szintű Táltos 110 Kitartással: (90 + 420 + 990) × 1,00 = **1500 ÉE**.

### 3.3 Közös képességrendszer
- **Gombkiosztás:** bal egérgomb = alaptámadás (nincs költsége; sebzése 100% fegyver + 0,8 × szint), jobb egérgomb = 1. képesség, Q, E, R, F = 2-5. képesség, V = végső képesség, Szóköz = gurulás, **G = használat** (kapu, NPC, kazamata, társ felélesztése; az E képesség, ezért a használat külön gombra került). Kontrolleren ugyanez a bal és a jobb oldali gombokra.
- **Nyitási szintek:** 1. képesség: 1. szint, Q: 3., E: 7., R: 12., F: 18., V (végső): 26. szint. A specializáció-ágak a 10. szinten nyílnak.
- **Skálázás:** a képességek sebzése "X% fegyver + c × szint" alakú. A fegyver-rész a felszereléssel, a lapos rész a szinttel nő. Így a szint akkor is számít, ha a felszerelés elmarad. Képességrangok nincsenek, a fejlődést az ágak adják.
- **Telegráf:** minden ellenfél-képességnek és minden 0,3 s-nál hosszabb játékos-felhúzásnak látható jelzése van (földre rajzolt alak, felvillanó fegyver).
- **Globális várakozás:** két képesség között legalább 0,4 s (az alaptámadás és a gurulás nem tartozik bele).

Az alábbi táblákban: **Költség** = az osztály erőforrásából. **Újratöltés** = alapérték, Értelemmel csökken. **Ellenjáték** = hogyan védekezhet ellene az ellenfél.

---

### 3.4 Vasgyám – a páncélos védő
**Szerep:** tank, terelő, csapatvédő. Közelharc, kard vagy buzogány és pajzs. Lassabb, de a legtöbbet bírja.

**Erőforrás – Elszántság (0-100).** Harc elején 0. Termelődik: alaptámadás-találat +5; elszenvedett sebzés után + (sebzés / ÉE_max) × 120; blokkolt találat +4. Fogy: a képességek költik, és harcon kívül 5 s után másodpercenként −8. A Vasgyám tehát akkor erős, ha a sűrűjében áll.

| Képesség | Hatás | Hatótáv / alak | Költség | Újratöltés | Ellenjáték |
|---|---|---|---|---|---|
| **Pajzsfal** (jobb egér, tartva) | Az elölről érkező sebzés −60%. Mozgás −50%. Blokkolt találatonként −8 Erőnlét. Ha az Erőnlét elfogy, a blokk megszűnik, és 1 s Kibillent állapot jön (nem blokkolhat, nem gurulhat). | 120°-os ív elöl | Erőnlét | – | Hátba vagy oldalba támadás. Gyors, sok kis ütéssel az Erőnlét kifárasztása. Páncéltörés. |
| **Pajzsdöfés** (Q) | 2 mezős előrelökés. Az első eltalált célpont 90% fegyver + 0,8 × szint sebzést kap és 1 s Kábult lesz. Nagy fenyegetést termel (×3). | egyenes, 2 mező | 25 | 8 s | 0,25 s felvillanás előtte. Gurulással kikerülhető. Kontroll-kopás (4.7). |
| **Hívó kiáltás** (E) | Kihívja a közeli ellenfeleket: 3 s-ig őt támadják. PvP-ben a kihívott játékos 3 s-ig −25% sebzést okoz mindenki másnak. | 5 mező sugarú kör | 20 | 12 s | Bossok ismételt kihívásnál kopást kapnak (4.8). PvP-ben nem vesz el irányítást. |
| **Vasbilincs** (R) | Láncot vet. Az eltalált célpontot magához rántja, 70% fegyver sebzés. Nehéz (boss) célpontnál a Vasgyám húzza oda magát. | lövedék, 7 mező | 30 | 14 s | A lánc lövedék: kitérhető, a falak és a Pajzsfal megállítják. |
| **Eskütétel** (F) | 6 s-ig a 4 mezőn belüli szövetségeseket ért sebzés 25%-át magára veszi, és saját páncélja +30%. | 4 mező sugarú aura | 40 | 30 s | A Vasgyám fókuszálása, a szövetségesek kicsalása az aurából, páncéltörés. |
| **Hajthatatlan Bástya** (V, végső) | 1 s felkészülés után 8 s-ig kontroll-immunis, sebzés −40%, minden blokk +8 Elszántságot ad, és körülötte az ellenfelek 20%-kal lassulnak. | önmaga + 5 mező aura | 100 | 90 s | Az 1 s felkészülés Kábulattal megszakítható. A 8 s kivárható: távolodni, mást támadni. |

**Specializáció-ágak**
- **Bástya** (védő): a Pajzsfal 75%-ot fog meg; a blokk Erőnlét-költsége −25%; az Eskütétel 35%-ot vesz át. Csúcs-passzív: *Utolsó Fal*: halálos találatnál 3 s-ig 1 ÉE alatt nem eshet (5 percenként egyszer).
- **Kalapács** (támadó-tank): minden 25 elköltött Elszántság után a következő alaptámadás +60% sebzés és Kiszolgáltatott állapotot ad. A Pajzsdöfés 3 mezőre lök. Csúcs-passzív: *Vasharag*: az Elszántság 50 felett +12% sebzés.

---

### 3.5 Hajnalvadász – a távolsági vadász
**Szerep:** távolsági sebző, csapdák, célpont-megjelölés. Íj (gyorsabb, kisebb ütés) vagy számszeríj (lassabb, nagyobb ütés, +10% páncéltörés).

**Erőforrás – Fókusz (0-120).** Alapból teli. Termelődik: +12/s, ha a vadász 1 s-ig nem gurult és nem futott teljes sebességgel, akkor +18/s. Ha 1,5 s-ig teli, *Higgadt* lesz: a következő lövés kritikus esélye +15%. Fogy: a képességek költik. A Fókusz a nyugodt helyezkedést jutalmazza, a menekülést bünteti.

**Alaptámadás:** lövedék, 18 mező/s, 12 mező hatótáv, 100% fegyver.

| Képesség | Hatás | Hatótáv / alak | Költség | Újratöltés | Ellenjáték |
|---|---|---|---|---|---|
| **Feszített lövés** (jobb egér, tartva) | 0,3-1,2 s felhúzás: 100%-tól 220% fegyverig + 1,2 × szint. Teljes felhúzásnál 1 célponton áthatol. | lövedék, 14 mező | 15 | – | Felhúzás közben −40% mozgás. Teljes felhúzásnál látható célzóvonal. Kitérhető. |
| **Ezüsthegy** (Q) | 140% fegyver + 0,8 × szint, 15% páncéltörés. A célpont 6 s-ig Megjelölt. | lövedék, 14 mező | 25 | 6 s | Kitérhető. A Megjelölt állapot tisztítható. |
| **Vasfogú csapda** (E) | Lerak egy csapdát, ami 1 s múlva élesedik. Rálépéskor 2 s Rögzítés, 60% fegyver sebzés és Vérzés. Egyszerre legfeljebb 3 csapda. 2 töltet. | 1 mezős, a vadász lába elé | 20 | 10 s / töltet | Élesedés előtt látható. PvP-ben 4 mezőn belül halványan látszik. Gurulás közben (sérthetetlenség alatt) nem sül el. |
| **Hátraszökkenés** (R) | 4 mezőt hátraugrik, és a kiinduló helyén füstbombát hagy: benne 2 s Vakult. | önmaga, 2 mező sugarú füst | 20 | 12 s | Az ugrás iránya kiszámítható. Az Akarat rövidíti a Vakultságot. |
| **Nyílzápor** (F) | 1,5 s alatt 5 hullám, hullámonként 35% fegyver + 0,4 × szint és 20% lassítás. | 3 mező sugarú kör, 10 mezőig | 45 | 16 s | 0,5 s földi telegráf. Ki kell lépni a körből. |
| **Hajnalcsillag** (V, végső) | 1,2 s felhúzás, utána fénylő nyíl: 400% fegyver + 3 × szint mindenen áthatolva. Megjelölt célponton +30%. | egyenes, 20 mező hosszú, 3 mező széles | 100 | 75 s | Felhúzáskor fényes célzóvonal látszik: oldalra kell lépni. Kábulat megszakítja. |

**Specializáció-ágak**
- **Messzelátó** (mesterlövész): a Feszített lövés teljes felhúzása 0,9 s; 10 mezőn túli találat +15% sebzés; Higgadt állapotban +30% kritikus sebzés. Csúcs-passzív: *Sasszem*: a Megjelölt célpontok ellen a vadász kritikus esélye +10%.
- **Csapdász** (kontroll): 5 csapda lehet kint egyszerre; a csapdák Vérzése 2 halmot ad; a Hátraszökkenés egy csapdát is lerak. Csúcs-passzív: *Vadonjárás*: csapda közelében (3 mező) +20% mozgássebesség és +8 Fókusz/s.

---

### 3.6 Garabonciás – a viharmágus
**Szerep:** területi sebző, viharvarázs, mezőkontroll. Bot (nagyobb sebzés) vagy könyv (+10% Szikra-regeneráció, kisebb sebzés). Törékeny, ezért a helyezkedés neki a legfontosabb.

**Erőforrás – Szikra (0-100).** Alapból teli. Termelődik: +7/s (Akarattal nő), alaptámadás-találat +3. Fogy: a varázslatok költik. **Vérszikra:** ha nincs elég Szikra, a varázslat a hiányzó pontokat életerőből fizeti, pontonként 1% ÉE_max áron. Ezzel végszükségben tovább lehet harcolni, de ez veszélyes. **Vihartöltet:** minden 4. elkészült varázslat után a következő varázslat területe +25%.

**Alaptámadás:** Szikranyíl, lövedék, 15 mező/s, 11 mező, 90% fegyver Vihar sebzés.

| Képesség | Hatás | Hatótáv / alak | Költség | Újratöltés | Ellenjáték |
|---|---|---|---|---|---|
| **Villámcsapás** (jobb egér) | 0,6 s varázslás, utána 0,4 s késéssel villám csap le: 150% fegyver + 1,4 × szint Vihar. Átázott célponton +40%, és a cél Megrázott lesz. | 1,5 mező sugarú kör, 11 mezőig | 18 | 2 s | A becsapódás helye 0,4 s-ig világít. Ki kell lépni. |
| **Szélroham** (Q) | Széllökés: 80% fegyver Vihar, és 3 mezőre ellök. | 60°-os kúp, 6 mező | 20 | 9 s | Az Erő csökkenti az ellökést. Gurulással átvészelhető. Pajzsfal megfogja. |
| **Felhőszakadás** (E) | 6 s-ig esőfelhő: alatta mindenki Átázott (a szövetséges is), a tüzek kialszanak, az ellenfelek 10%-kal lassulnak. | 4 mező sugarú kör, 10 mezőig | 25 | 18 s | Ki kell lépni alóla. A saját csapatot is Átázottá teszi: rossz helyen veszélyes. |
| **Gömbvillám** (R) | Lassú villámgömb (6 mező/s, 4 s-ig él). A 2 mezőn belüli ellenfeleket másodpercenként 4-szer sebzi (30% fegyver + 0,3 × szint). Újra megnyomva felrobban: 120% fegyver. | lövedék, 12 mező | 30 | 12 s | Lassú és jól látható: el lehet lépni előle. |
| **Ködlépés** (F) | 6 mezőt teleportál a kurzor irányába. 1 s-ig a következő elszenvedett találat −50%. | 6 mező | 20 | 14 s | Az érkezési pont 0,1 s-ig felvillan. Falon nem megy át. |
| **Sárkányvihar** (V, végső) | 1,5 s csatornázás, utána 6 s-ig vihar, amely lassan (2 mező/s) követi a kurzort. 0,5 s-onként villám csap egy véletlen ellenfélre a körben: 90% fegyver + 0,8 × szint. Átázott célponton +40%. | 7 mező sugarú, mozgó kör | 100 | 100 s | A csatornázás megszakítható. A villámok helye 0,3 s-ig jelez. A kör elhagyható. |

**Specializáció-ágak**
- **Viharhozó** (villám): az Átázott bónusz +60%; a Villámcsapás 1 további célpontra átugrik (50% sebzés); minden Megrázott célpont +5 Szikrát ad. Csúcs-passzív: *Égzengés*: a Vihartöltet minden 3. varázslat után jön, és +40% területet ad.
- **Jégverő** (kontroll): a Felhőszakadás jégesőt hoz (Dermedés másodpercenként 1 halom, Fagy sebzés); a Szélroham Fagy sebzést okoz és 1 halom Dermedést ad. Csúcs-passzív: *Zúzmarapáncél*: Megfagyott ellenfél 4 mezőn belül +20% páncélt ad.

---

### 3.7 Táltos – a gyógyító és alakváltó
**Szerep:** gyógyító, támogató, tisztító, végszükségben közelharcos bika-alakban. Dob (gyorsabb gyógyítás) vagy bot (erősebb Hold sebzés). A Táltos a Hold elem tiszta formáját használja, amely az átok teremtményeit jobban sebzi.

**Erőforrás – Lélek (0-100).** Alapból teli. Termelődik: +5/s (Akarattal nő), alaptámadás-találat +4, a túlgyógyítás 20%-a Lélekként visszajön. Fogy: a képességek költik. A Táltos így nem csak állva gyógyít: ha néha ő is támad, tovább bírja.

**Gyógyerő:** `Gyógyerő = (fegyver_átlag + 1,5 × szint) × Stat_szorzó(Értelem)`. A gyógyítások ennek százalékában vannak megadva.

**Célzás szövetségesre:** a kurzor alatti szövetséges. Ha a kurzor 2 mezőn belül nincs senki, a Táltos önmagát gyógyítja.

**Alaptámadás:** Dobszó, rövid hanghullám, 8 mező, 80% fegyver Hold sebzés.

| Képesség | Hatás | Hatótáv / alak | Költség | Újratöltés | Ellenjáték |
|---|---|---|---|---|---|
| **Gyógyító dobszó** (jobb egér, tartva) | Csatornázás: 0,5 s-onként 40% Gyógyerő a célzott szövetségesnek. Közben −50% mozgás. | 7 mező | 6 / 0,5 s | – | Kábulat megszakítja. A Méreg csökkenti a gyógyítást. A Táltos fókuszálása. |
| **Lélekfonal** (Q) | Azonnali gyógyítás (180% Gyógyerő) és 6 s-os pajzs (100% Gyógyerő). | 7 mező | 25 | 8 s | A pajzsot gyors sebzéssel le lehet bontani. |
| **Szellemtotem** (E) | 10 s-ig álló totem: a körben a szövetségesek másodpercenként 15% Gyógyerőt kapnak és +10% Akaratot. A totem életereje a Táltos ÉE_max-ának 20%-a. | 5 mező sugarú kör | 30 | 20 s | A totem elpusztítható. A szövetségesek kicsalhatók a körből. |
| **Ősök kiáltása** (R) | A közeli szövetségesekről leveszi a legrosszabb negatív státuszt. Az ellenfeleket 2 mezőre ellöki. | 4 mező sugarú kör | 20 | 15 s | Az újratöltést ki kell csalni egy gyengébb státusszal. |
| **Táltosbika-alak** (F) | 12 s-ig bikává válik: +40% páncél és elemi ellenállás, az alaptámadás közelharci öklelés (110% fegyver), a jobb egérgomb Roham lesz (4 mező, ellök, 1 s Kábult). Ebben az alakban nem gyógyíthat, de minden találata a 6 mezőn belüli legsérültebb szövetségest 20% Gyógyerővel gyógyítja. | önmaga | 30 | 25 s | Bika-alakban nincs varázsgyógyítás: ekkor kell a csapatát nyomni. |
| **Égig érő fa** (V, végső) | 1 s varázslás, utána 8 s-ig egy fa nő ki. A körben a szövetségesek 0,5 s-onként 25% Gyógyerőt kapnak, és a halálos sebzés nem viszi őket 1 ÉE alá (szövetségesenként egyszer). | 6 mező sugarú kör, 8 mezőig | 100 | 120 s | Méreg, ellökés a körből, a varázslás megszakítása. |

**Specializáció-ágak**
- **Ősök Hangja** (gyógyító): a Gyógyító dobszó 0,4 s-onként tikkel; a Szellemtotem 14 s-ig áll; a Lélekfonal 2 töltetet kap. Csúcs-passzív: *Dobkör*: ha 3 vagy több szövetséges van 6 mezőn belül, minden gyógyítás +15%.
- **Bikaszív** (harcos-támogató): a Táltosbika-alak 18 s; a bika-találatok gyógyítása 30%; bika-alakban a Lélek +3/s. Csúcs-passzív: *Táltosviadal*: bika-alakban a Roham a szövetségesekre 4 s-os, 120% Gyógyerős pajzsot rak.

---

### 3.8 Árnyjáró – a gyors orvtámadó
**Szerep:** egycélpontos közelharci sebző, hátbatámadás, felbukkanás és eltűnés. Két tőr (gyorsabb, az alaptámadás-kombó 4 ütéses: 60%, 60%, 60%, 100%) vagy kurta kard (lassabb, +15% páncéltörés).

**Erőforrás – Lendület (0-100).** Harc elején 0. Termelődik: mozgás közben +5/s, gurulásonként +10, alaptámadás-találat +6, hátbatámadás-találat +12. Fogy: a képességek költik, és ha az Árnyjáró 2 s-ig egy helyben áll, másodpercenként −10. Az Árnyjáró tehát csak mozgásban erős.

**Passzív – Orvtámadás:** a célpont hátsó 120°-os ívéből minden találat +35% sebzést okoz.

**Alaptámadás:** háromütéses kombó (70%, 70%, 110% fegyver), 1,5 mezős ív.

| Képesség | Hatás | Hatótáv / alak | Költség | Újratöltés | Ellenjáték |
|---|---|---|---|---|---|
| **Árnyékszúrás** (jobb egér) | 120% fegyver + 1 × szint. Hátulról 2 halom Vérzést is ad. | közelharc, 1,5 mező | 15 | 3 s | A hát fedezése: fal mellé állás, a Vasgyám mögé húzódás. |
| **Árnylépés** (Q) | A kurzor alatti ellenfél mögé teleportál. A következő támadása biztosan hátbatámadásnak számít. | 6 mező | 25 | 12 s | A cél mögött 0,15 s-ig árnyék jelenik meg. PvP-ben a célpont hangjelet kap. Falon át nem működik. |
| **Méregpenge** (E) | 10 s-ig minden találat 1 halom Mérget ad (legfeljebb 3). | önmaga | 20 | 18 s | Tisztítás. Az Akarat rövidíti a Mérget. |
| **Füstfátyol** (R) | 3 s-ig Rejtett. Sebzés vagy képességhasználat megszünteti. Az első ütés kilépéskor +50%. | önmaga | 30 | 20 s | 2 mezőn belül halvány körvonal látszik. A területi sebzés felfedi. Megjelölt állapotban nem lehet elrejtőzni. |
| **Pengetánc** (F) | 1,2 s pörgés, 6 ütés, ütésenként 40% fegyver + 0,3 × szint. Közben +30% mozgás. | 2 mező sugarú kör | 40 | 14 s | Kábulat megszakítja. Rögzítés helyben tartja (a mozgásbónusz elvész). A Pajzsfal elölről megfogja. |
| **Éjféli ítélet** (V, végső) | 0,4 s alatt 5 csapás egy célpontra, mindegyik 90% fegyver + 1 × szint. A cél hiányzó életerejének minden 10%-a után +6% sebzés. Ha megöli a célt, 50 Lendület visszajön. | közelharc, 3 mező | 100 | 80 s | Távolság tartása, gurulás az indításkor, sebzéscsökkentés. |

**Specializáció-ágak**
- **Orgyilkos** (robbanó sebzés): az Orvtámadás +50%; Rejtett állapotból az első ütés kritikus esélye +25%; az Árnylépés újratöltése 9 s. Csúcs-passzív: *Csendes halál*: ha a célpont 30% ÉE alatt van, a hátbatámadás figyelmen kívül hagyja a páncél felét.
- **Méregkeverő** (tartós sebzés): a Méreg legfeljebb 5 halom; a Méregpenge 15 s; minden Méreg-halom +3% sebzést ad az Árnyjárónak az adott célpont ellen. Csúcs-passzív: *Fekete üröm*: 5 halom Méregnél a célpont Gyengített (−15% okozott sebzés).

---

### 3.9 Holdkóros – a kockázatvállaló alakváltó
**Szerep:** közelharci sebző és fél-tank, aki a saját életerejével és józanságával fizet az erőért. Karmok (a fegyverhelyen karomkesztyű) és a Farkasalak.

**Erőforrás – Vadság (0-100).** Harc elején 0. Termelődik: találat +7; elszenvedett sebzés után + (sebzés / ÉE_max) × 100. Hatása emberalakban: minden 10 Vadság +2% sebzést és −2% páncélt ad (100-nál +20% / −20%). **Holdkór:** ha a Vadság 100-on áll, és a Holdkóros 4 s-on belül nem vált Farkasalakba vagy nem költi el, Tébolyult lesz: másodpercenként 2% ÉE_max önsebzés, amíg a Vadság 90 alá nem esik. Harcon kívül 5 s után −6/s. A kockázat tehát a saját kezében van: a magas Vadság erős, de törékeny.

**Farkasalak:** a Holdkóros szörnyalakja (lásd F). Benne a Vadság 6/s sebességgel fogy. Ha eléri a 0-t, az alak megszűnik, és 4 s-ig Kimerült (−20% sebzés).

**Alaptámadás:** kétütéses karomvágás (80%, 100% fegyver), 1,5 mezős ív. Farkasalakban háromütéses (70%, 70%, 120%) és 2 mezős.

| Képesség | Hatás | Hatótáv / alak | Költség | Újratöltés | Ellenjáték |
|---|---|---|---|---|---|
| **Hasító karom** (jobb egér) | 130% fegyver + 1 × szint és 1 halom Vérzés. +10 Vadság. Farkasalakban 3 mezős ív és 2 halom Vérzés. | 90°-os ív, 2 mező | 0 | 4 s | 0,2 s felhúzás: kihátrálható. Pajzsfal megfogja. |
| **Torokugrás** (Q) | A célpontra ugrik: 100% fegyver, és a cél 4 s-ig Kiszolgáltatott. | ugrás, 5 mező | 5% ÉE_max | 8 s | Az ugrás közben Rögzítés vagy Kábulat leveszi a földre. Gurulással kikerülhető. |
| **Vérszag** (E) | 8 s-ig +10% életlopás, de az elszenvedett sebzés is +10%. | önmaga | 20 | 20 s | Ekkor kell erősen sebezni: a Holdkóros sérülékenyebb. Méreg csökkenti az életlopást (gyógyításnak számít). |
| **Rémüvöltés** (R) | 1,5 s Rettegés a körben lévő ellenfeleken. +20 Vadság. | 4 mező sugarú kör | 0 | 18 s | Akarat, kontroll-kopás. A bossok immunisak. |
| **Farkasalak** (F) | Átváltozás: +25% mozgás, +15% sebzés, 8% életlopás, de a kívülről kapott gyógyítás −30%. Legalább 60 Vadság kell hozzá. Újra megnyomva visszavált. | önmaga | ≥60 Vadság (utána 6/s) | 10 s a visszaváltás után | Kiting és lassítás: a Vadság magától fogy. A Kimerült ablak büntethető. |
| **Telihold** (V, végső) | 10 s-ig a Vadság nem fogy, azonnal Farkasalakba vált, +30% sebzés, és minden 3. találat 2 mezős lökéshullámot ad (60% fegyver). Utána 6 s-ig Kimerült (−30% sebzés, −30% mozgás). | önmaga | 50 Vadság + 10% ÉE_max | 120 s | Kivárni, távolságot tartani, utána a Kimerült ablakban visszatámadni. |

**Specializáció-ágak**
- **Falkavezér** (tartós): a Rémüvöltés a 6 mezőn belüli szövetségeseknek 6 s-ig +8% sebzést ad; Farkasalakban az életlopás 12%; a Tébolyult önsebzése 1%/s. Csúcs-passzív: *Falka szíve*: Farkasalakban minden szövetséges 6 mezőn belül +5% páncélt kap.
- **Holdtébolyult** (maximális kockázat): a hiányzó életerő minden 10%-a +4% sebzést ad; a Tébolyult állapotban az önsebzés helyett +25% támadássebesség jár, de a kapott gyógyítás −50%. Csúcs-passzív: *Vérhold*: 25% ÉE alatt a Torokugrás nem kerül életerőbe, és újratöltés nélkül újra használható egyszer.

---

### 3.10 Specializáció-ágak – általános szabályok
- Minden osztálynak **két ága** van (lásd fent). Az ágak a 10. szinten nyílnak.
- **Ágpont:** a 10. szinttől szintenként 1, így a 60. szinten **51 ágpont**. (A Holdszintek nem adnak ágpontot, lásd 3.12.)
- Egy ágban 13 csomópont van: 10 kisebb (egyenként legfeljebb 3 pont) és 3 nagy (egyenként 1 pont). A nagy csomópontok akkor nyílnak, ha az adott ágban már 6, 14, illetve 24 pont el van költve. Egy ág teljes kitöltése 33 pont. A csúcs-passzív a harmadik nagy csomópont.
- Így az egyik ág teljesen kitölthető (33 pont), a másikba 18 pont jut. Ez elég a második ág első két nagy csomópontjához (6 és 14 pontnál), de a csúcs-passzívhoz (24 pont) nem. Két csúcs-passzív együtt tehát nem lehet.
- **Átállítás:** a falu Ágtanítójánál ezüstért. Az ár `40 × szint` ezüst, harcon kívül, a Holdkóros Faluban. Mentett elrendezés: 2 hely, köztük ingyen lehet váltani a faluban.
- A csomópontok teljes listáját a `kepessegfak.json` tartalmazza. Ez a dokumentum az ágak irányát és a csúcs-passzívokat rögzíti.

---

### 3.11 Szintlépés és tapasztalat

**XP-képlet.** Az L. szintről az (L+1). szintre lépéshez szükséges tapasztalat:

`XP_kell(L) = 10 × kerekít( 18 × L^1,5 × 1,03^L )`

- Az `L^1,5` tag a korai szinteken ad lassan növekvő igényt.
- Az `1,03^L` tag a késői szinteken fokozatosan meredekíti a görbét, de a 60-as plafonig nem robban el.
- A `10 ×` és a kerekítés miatt minden érték tízzel osztható, így könnyen olvasható.
- A szerver induláskor ebből generálja a `szintek.json` táblát. Kézzel írt XP-tábla nincs.

**Szörny-XP:** `XP_szörny(Ls) = kerekít(8 + 3 × Ls^1,45) × típusszorzó`. Típusszorzó: sima ×1, elit ×4, kazamata-boss ×25. Szintkülönbség: ha a szörny legalább 4 szinttel a játékos alatt van, minden további szint −10% (legfeljebb −90%). Ha a játékos felett van, szintenként +5% (legfeljebb +25%). A küldetések XP-je szörny-egyenértékben van megadva (egy átlagos küldetés 10-15 szörnynyi), így ugyanez a görbe skálázza.

| Szint (L) | XP a következő szinthez | Összesített XP az L. szint eléréséig | XP egy azonos szintű sima szörnyért | Szörny-egyenérték a szinthez |
|---|---|---|---|---|
| 1 | 190 | 0 | 11 | ~17 |
| 10 | 7 650 | 24 460 | 93 | ~82 |
| 20 | 29 080 | 183 690 | 239 | ~122 |
| 30 | 71 790 | 644 710 | 424 | ~169 |
| 40 | 148 540 | 1 673 070 | 639 | ~232 |
| 50 | 278 990 | 3 690 780 | 880 | ~317 |
| 60 | 492 870 (az 1. Holdszint alapja) | 7 358 610 | 1 144 | ~431 |

A 60. szintig összesen kb. 11 200 szörny-egyenérték kell. Percenként átlag 5 egyenértékkel (harc, küldetés és kazamata együtt) ez kb. 37 óra tiszta játékidő, a valóságban a kitérőkkel együtt 50-70 óra. A szintenkénti idő a 10. szint körüli kb. 15 perctől a 60. szint előtti kb. 85 percig nő.

**Központi szintkorlát:** a 60. szint felett minden XP-forrás (szörny, küldetés, kazamata, esemény) Holdszint-XP-be megy. Nincs olyan XP-forrás, amely megkerüli a plafont.

**Szintenként nyert értékek**

| Mi | Mennyi |
|---|---|
| Fő stat | +1 automatikusan |
| Kitartás | +1 automatikusan |
| Szabad statpont | +4 (bármely alapstatba) |
| Életerő | a képlet szerint +14 × osztály_ÉE_szorzó a szintből, plusz a Kitartás hatása |
| Ágpont | +1 a 10. szinttől (összesen 51) |
| Képesség | az 1., 3., 7., 12., 18. és 26. szinten új képesség (3.3) |
| Lapos sebzés | minden képesség "c × szint" része nő |

A 60. szinten így a felszerelés nélküli alapstatok: fő stat 14 + 59 = 73, Kitartás kezdő + 59, és 236 szabad pont. A statpontok a 20. szintig ingyen átrakhatók, utána a falu Ágtanítójánál ugyanazért az árért, mint az ágak.

### 3.12 Holdszintek (paragon)
A 60. szint után a játékos **Holdszinteket** gyűjt, korlát nélkül.

- **XP-igény:** `XP_hold(n) = 10 × kerekít( XP_kell(60) × (1 + 0,01 × min(n, 50)) / 10 )`. Az 1. Holdszint 497 800 XP, az 50. Holdszinttől kezdve mindegyik 739 310 XP. A költség tehát a 60. szinti lépés körül marad, és 50 után már nem nő tovább.
- **Holdpont:** Holdszintenként 1. Öt sávba lehet elosztani. Egy sáv bónusza csökkenő hozamú: `bónusz = Max × k / (k + H)`, ahol k az adott sávba tett pontok száma.

| Sáv | Max | H | 10 pont | 50 pont | 200 pont |
|---|---|---|---|---|---|
| Életerő | +12% ÉE_max | 60 | +1,7% | +5,5% | +9,2% |
| Sebzés | +8% sebzés | 80 | +0,9% | +3,1% | +5,7% |
| Védelem | +10% páncél és elemi ellenállás | 60 | +1,4% | +4,5% | +7,7% |
| Regeneráció | +10% erőforrás-regeneráció | 50 | +1,7% | +5,0% | +8,0% |
| Szerencsés kéz | +15% ezüst-zsákmány | 40 | +3,0% | +8,3% | +12,5% |

- A bónuszok soha nem érik el a maximumot. A sávok közti szétosztás jobb, mint egyetlen sáv halmozása, mert az első pontok érnek a legtöbbet.
- A Holdpontok a faluban ingyen újraoszthatók (naponta egyszer).
- **PvP:** a rangsoros arénában a Holdszint-bónuszok ki vannak kapcsolva. A nyílt PvP-területen a felük érvényes (4.11).
- **Látható jel:** minden 25. Holdszint után egy kozmetikai holdgyűrű-fokozat jelenik meg a karakter neve mellett. Ez nem ad erőt.
- A Holdszint nem ad statpontot, ágpontot és új képességet: a karakter erejének gerince a 60. szinten lezárul. A Holdszint csak finomhangol.

---

## 4. Harcrendszer

### 4.1 Valós idejű mozgás
- **Irányítás:** WASD (vagy bal kar) nyolc irányba. Az alap mozgássebesség 4,5 mező/s. A gyorsulás azonnali, a megállás 0,05 s. Így a mozgás pontos és kiszámítható.
- **Hátrálás:** ha a mozgás iránya és a célzás iránya között 120°-nál nagyobb a szög, a sebesség −20%. A menekülés így lassabb, mint a támadás.
- **Ütközés:** a játékos és a szörnyek nem mennek át egymáson (kör alakú ütközőtest, 0,4 mező sugár, nagy szörnyeknél több). PvE-ben a játékosok átmennek egymáson. PvP-ben az ellenséges játékosok ütköznek, így a Vasgyám valódi falat alkot.
- **Terep:** mély víz −40%, bozót −25%, jég (a csúszás a mozgás 30%-át megtartja irányváltáskor). A terephatásokat a pályaadat jelöli mezőnként.

### 4.2 Célzás és képességhasználat
- **Célzás egérrel:** a karakter mindig a kurzor felé néz. A képességek alakja szerint háromféle célzás van:
  - **Irányított** (lövedék, ív, kúp, vonal): a kurzor irányába indul.
  - **Területi** (kör a kurzor helyén): a hatótávon túli kurzor a hatótáv szélére vetül.
  - **Célzott** (egy entitás): a kurzor alatti célpont, 1 mezős segítő sugárral. Ha nincs ott célpont, a képesség nem indul el, és nem kerül semmibe.
- **Kontroller:** a jobb kar célzásához 15°-os segítő kúp tartozik. Ez csak a játékos irányát igazítja, a találatot nem garantálja.
- **Felhúzás és csatornázás:** felhúzás közben a mozgás −40%, csatornázás közben −50% (a képesség felülírhatja). Kábult és Rettegés megszakítja a felhúzást és a csatornázást. Rögzítés nem szakítja meg, csak a mozgást tiltja.
- **Saját megszakítás:** a gurulás megszakítja a saját felhúzást. Ha a hatás még nem indult el, a költség teljesen visszajár, az újratöltés nem indul el.
- **Bemeneti puffer:** a 0,2 s-on belül, a globális várakozás vagy egy animáció alatt lenyomott képesség sorba áll és elindul, amint lehet. Egyszerre csak egy képesség várhat a sorban.

### 4.3 Kitérés, gurulás és az Erőnlét
**Nincs véletlen kitérés-dobás.** A támadás elkerülése a játékos dolga: oldalra lépés, kihátrálás vagy gurulás. Így a védekezés kiszámítható, és a szerencse nem írja felül az ügyességet.

**Erőnlét:** 100 pont minden osztálynál. Ha 1 s-ig nem költöttek belőle, másodpercenként +25-tel töltődik vissza. Tűzmadár Pusztájában a hőség miatt a töltődés −30% (2.2).

| Osztály | Gurulás távja | Időtartam | Sérthetetlenség | Erőnlét-költség |
|---|---|---|---|---|
| Vasgyám | 2 mező | 0,40 s | 0,05-0,25 s | 40 |
| Árnyjáró | 3,5 mező | 0,30 s | 0,04-0,26 s | 25 |
| Többi osztály | 3 mező | 0,35 s | 0,05-0,30 s | 30 |

- A gurulás után 0,15 s helyreállás jön: ekkor nem lehet támadni.
- Teli Erőnlétről az Árnyjáró 4-et, a többi osztály 3-at, a Vasgyám 2-t tud gurulni egymás után. Utána legalább 1,2 s várakozás kell az újabb guruláshoz.
- A sérthetetlenség minden közvetlen találat (lövedék, ív, csapás) ellen véd. A **talajhatások** (égő föld, méregtócsa) ellen nem: azok a mezőn állót sebzik.
- A **kitérhetetlen** ellenfél-támadásokat piros telegráf jelzi. Ezeket csak helyezkedéssel (kilépés a területből) lehet elkerülni.
- A Vasgyám Pajzsfala szintén Erőnlétet használ (3.4). A Vasgyámnak így választania kell, hogy blokkol vagy gurul.

### 4.4 Sebzés-képlet
Minden találatot a szerver számol, a következő sorrendben. A szorzók sorrendje rögzített, így a játékos tudja, mi mire hat.

```
1. Alap        = véletlen(F_min..F_max) × Képesség% + c × L_támadó
2. Stat        = Alap × Stat_szorzó(FS)              ; 1 + 2·FS/(FS+300)
3. Bónusz      = Stat × (1 + Σ additív_bónusz%)      ; felszerelés, ág, buff, Holdszint
4. Különleges  = Bónusz × Π különleges_szorzók        ; hátbatámadás, Megjelölt, kombók
5. Krit        = Különleges × (krit ? Krit_szorzó : 1)
6. Védelem     = Krit × (1 − Páncél_csökk)            ; fizikai sebzésnél
              vagy Krit × (1 − Ell_csökk[típus])     ; elemi sebzésnél
7. Szint (PvE) = Védelem × (1 + 0,04 × korlát(L_támadó − L_cél, −5, +5))
8. PvP         = × PvP_szorzó (alap 0,6; képességenként felülírható)
9. Blokk       = × (1 − blokk%)                      ; pl. Pajzsfal elölről 60%
10. Végső      = kerekít(...), legalább 1
```

- **Additív bónuszok** (3. lépés) egy közös vödörbe kerülnek, és összeadódnak. Így a sok kis bónusz nem robbantja fel a számokat.
- **Különleges szorzók** (4. lépés): ezek ritkák és feltételhez kötöttek, ezért szorzódnak. Ilyen a hátbatámadás (×1,35), a Megjelölt (×1,12), a Vihar Átázott célponton (×1,40), és a Gyengített támadó (×0,85).
- **Gyógyítás** ugyanezt a sort követi az 1-5. lépésig (a Táltosnál Gyógyerővel), utána jön a Méreg (−40%) és PvP-ben a gyógyítási szorzó (×0,75).
- **Sebzéstípusok:** Fizikai (páncél ellen), valamint öt elem: Tűz, Fagy, Vihar, Méreg, Hold (ellenállás ellen).

### 4.5 Páncél és ellenállás
A páncél valódi védelem, és a támadó szintjéhez mér. Így egy magas szintű támadó ellen ugyanaz a páncél kevesebbet ér.

```
P_eff        = Páncél × (Kiszolgáltatott ? 0,7 : 1) × (1 − Páncéltörés%)
Páncél_csökk = min( 0,70 ; P_eff / (P_eff + 12 × L_támadó + 80) )

R_eff        = Ellenállás[típus] × (1 − Ellenállás-áttörés%)
Ell_csökk    = min( 0,70 ; R_eff / (R_eff + 10 × L_támadó + 60) )
```

- **Plafon:** egyik sem lehet több 70%-nál. Teljes immunitás nincs.
- **Páncéltörés:** képességekből és felszerelésből, legfeljebb 50% összesen.
- **Negatív ellenállás (gyengeség):** egyes szörnyek egy elemre érzékenyek (például az átok teremtményei a Hold elemre). Ha R < 0: `Ell_csökk = R / (|R| + 10 × L_támadó + 60)`, de legfeljebb −50%. Ez negatív csökkentés, tehát a sebzés nő.
- **Egy 40. szintű támadó ellen** 300 páncél 300 / (300 + 560) ≈ 35%, 600 páncél ≈ 52%, 1200 páncél ≈ 68% csökkentést ad. Az első pontok érnek a legtöbbet, a plafon közelében a hozam ellaposodik.

### 4.6 Kritikus találat és szerencse

```
Krit_esély  = 5% + 45% × Sz / (Sz + 8 × L_cél + 100)  + képességbónuszok
            (összesen legfeljebb 75%)
Krit_szorzó = 1,5 + kritikus-sebzés bónusz            (legfeljebb 2,5; PvP-ben legfeljebb 1,8)
```

- A szerencse a **célpont szintjéhez** mér. Egy erősebb ellenfél ellen ugyanaz a szerencse kevesebb kritikust ad.
- A Szerencséből jövő rész legfeljebb 45%, csökkenő hozammal. A szerencse soha nem halott stat, de nem is lehet rá mindent építeni.
- A kritikus találat látható és hallható (nagyobb, fényes szám, rövid képkocka-megállás 40 ms). Ez a visszajelzés fontos a harc érzetéhez.

#### Mintaszámítás – egy teljes találat levezetése
**Helyzet:** egy 30. szintű Hajnalvadász (Messzelátó ág) Ezüsthegyet lő egy 32. szintű páncélos várőrre Hollókő Várában, 11 mezőről. A várőr egy korábbi lövéstől Megjelölt. A vadász Higgadt állapotban van.

**A vadász adatai:** Közönséges íj, T30 (B rész 1.5: átlagütés = D(30) × 1,00 × 1,35 × 1,1 = 120,3), **102-138 sebzés**; Ügyesség 160; Szerencse 90; felszerelés +10% sebzés; a Messzelátó ágból 10 mezőn túl +15% sebzés; kritikus-sebzés bónusz a felszerelésből +0,1, a Messzelátó ág Higgadt-bónuszából +0,3. **Ezüsthegy:** 140% fegyver + 0,8 × szint, 15% páncéltörés. **A várőr:** 32. szint, páncélos archetípus (D rész, `09-szornyek.md`): páncél = kerekít((3 × 32 + 20) × 3,5) = 406, ÉE = 1735.

1. **Alap:** a dobás 120 (102 és 138 között). 120 × 1,40 + 0,8 × 30 = 168 + 24 = **192**
2. **Stat:** Stat_szorzó = 1 + 2 × 160 / (160 + 300) = 1 + 320/460 = 1,6957. 192 × 1,6957 = **325,57**
3. **Additív bónusz:** 10% + 15% = 25%. 325,57 × 1,25 = **406,96**
4. **Különleges:** Megjelölt ×1,12. 406,96 × 1,12 = **455,79**
5. **Kritikus:**
   - Az esély 5% + 45% × 90 / (90 + 8 × 32 + 100) = 5% + 45% × 90/446 = 5% + 9,08% = 14,08%.
   - A Higgadt állapot +15%-ot ad, így az esély 29,08%.
   - A dobás most kritikus. Krit_szorzó = 1,5 + 0,1 + 0,3 = 1,9. 455,79 × 1,9 = **866,00**
6. **Páncél:**
   - P_eff = 406 × (1 − 0,15) = 345,1.
   - Páncél_csökk = 345,1 / (345,1 + 12 × 30 + 80) = 345,1/785,1 = 0,4396, ez a 70%-os plafon alatt van.
   - 866,00 × (1 − 0,4396) = **485,31**
7. **Szintkülönbség:** 30 − 32 = −2. A szorzó 1 + 0,04 × (−2) = 0,92. 485,31 × 0,92 = **446,49**
8. **PvP:** nem PvP, ez a lépés kimarad. 9. **Blokk:** nincs.
10. **Végső:** kerekítve **446 sebzés.**

Ugyanez a lövés kritikus nélkül 235-öt sebezne. A várőr 1735 ÉE-jéből a kritikus Ezüsthegy kb. 26%-ot, a sima kb. 14%-ot visz el, így egy páncélos elit-jelölt ellenfél több lövésig tart, és a páncéltörés érezhetően számít. PvP-ben (×0,6) ugyanez a kritikus 268 lenne, ami egy 30. szintű, 1500 ÉE-s Táltos életerejének kb. 18%-a: a harc másodpercekig tart, van idő reagálni.

---

### 4.7 Státuszhatások
A sebző státuszok (DoT) a **kiváltó találat** végső sebzésének százalékában sebeznek, így a szinttel és a felszereléssel együtt skálázódnak. A tick 0,5 s. Minden negatív státusz időtartamát csökkenti az Akarat (3.1, legfeljebb −50%).

| Státusz | Hatás | Halmozás / időtartam | Kölcsönhatás |
|---|---|---|---|
| **Vérzés** | Halmonként 6 s alatt a kiváltó találat 30%-a fizikai sebzésként. Mozgás közben +50%. | legfeljebb 5 halom, 6 s | Az **Égés** kiégeti: a Vérzés megszűnik, és a hátralévő sebzés 50%-a azonnal bekövetkezik. A Megfagyott célponton szünetel. |
| **Égés** | 4 s alatt a kiváltó találat 40%-a Tűz sebzésként. Tickenként 25% eséllyel átterjed egy 1 mezőn belüli, nem Átázott célpontra. | nem halmozódik, frissül | **Átázott** célpontra nem kerülhet fel, és az Átázás eloltja. **Megfagyott** célponton felolvaszt: a Megfagyás véget ér, és a kiváltó 30%-a azonnal Tűz sebzés (hősokk). **Mérgezett** célponton a mérget felrobbantja (lásd Méreg). |
| **Átázott** | Önmagában nem sebez. | 8 s | **Vihar** sebzés +40%, és a célpont Megrázott lesz. **Fagy** találat 2 halom Dermedést ad 1 helyett. Égés nem lehet rajta. |
| **Dermedés** | Halmonként −15% mozgás és gyorsaság. | legfeljebb 3 halom, 5 s | A 3. halomnál **Megfagyott** lesz: 1,5 s mozdulatlanság (kontroll), utána a Dermedés törlődik, és 6 s-ig nem fagyhat meg újra. |
| **Kábult** | Nem mozoghat, nem támadhat, nem gurulhat. | 0,5-1,5 s | Kontroll (kontroll-kopás). Megszakítja a felhúzást. |
| **Rögzítés** | Nem mozoghat és nem gurulhat, de támadhat és varázsolhat. | legfeljebb 3 s | Kontroll. A Rögzített célpont a Vérzés mozgás-bónuszát nem kapja meg. |
| **Méreg** | Halmonként 6 s alatt a kiváltó 15%-a Méreg sebzésként, és a célpont −40% gyógyítást kap (halomszámtól függetlenül). | legfeljebb 3 halom (Méregkeverő ág: 5), 6 s | **Égés** felrobbantja: halmonként a kiváltó 20%-a Tűz sebzés 1,5 mező sugárban, a Méreg megszűnik. Az életlopás is gyógyításnak számít. |
| **Rettegés** | A célpont a forrástól elfut, nem támadhat. | 1-1,5 s | Kontroll. Megszűnik, ha a célpont közben ÉE_max-ának 15%-ánál több sebzést kap. |
| **Megjelölt** | +12% elszenvedett sebzés minden forrásból. Nem lehet Rejtett. | 6 s | A Hajnalvadász végső képessége Megjelölt célponton +30%. |
| **Vakult** | A látómező 3 mezőre szűkül, a kritikus esély 0, a lövedékek ±10° szórással repülnek. | 2 s | Nem kontroll, ezért nem kopik. |
| **Kiszolgáltatott** | −30% páncél. | 4 s | Az Ezüsthegy és más páncéltörés utána hat (4.5). |
| **Gyengített** | −15% okozott sebzés. | 5 s | Nem halmozódik. |
| **Megrázott** | 0,5 s rövid bénulás (mint a Kábult). | azonnali, célpontonként 4 s-onként legfeljebb egyszer | Kontroll. Csak Átázott célponton Vihar sebzés váltja ki. |

**Saját állapotok** (nem ellenfél rakja fel): Rejtett (Árnyjáró), Higgadt (Hajnalvadász), Kibillent (Vasgyám), Tébolyult és Kimerült (Holdkóros). Ezek leírása az osztályoknál van.

**Kontroll-kopás.** A kontroll-hatások (Kábult, Megrázott, Megfagyott, Rögzítés, Rettegés, valamint az ellökés távja) egy célponton egymás után gyengülnek: 1. alkalommal 100%, 2. alkalommal 60%, 3. alkalommal 30%, utána immunitás. A számláló az utolsó kontroll után 12 s-mal nullázódik. Ez PvE-ben és PvP-ben is érvényes.

**Bossok és a Megtörés-sáv.** A bossok a kontrollnak csak 50%-os időtartamát kapják, és a 2. kontroll után 20 s-ig immunisak. Minden kontroll-képesség viszont tölti a boss **Megtörés-sávját**. Ha a sáv megtelik, a boss 3 s-ig Megtört: nem támad, és +20% sebzést kap. A kontrolltípusú osztályok így bossharcban is hasznosak.

### 4.8 Aggro és fenyegetés
- **Fenyegetés:** a szörny minden támadóját egy fenyegetési listán tartja. Sebzés: 1 pont sebzésenként. Gyógyítás: 0,5 pont gyógyított ÉE-nként, elosztva azon szörnyek között, amelyek harcban állnak a gyógyított féllel. Pajzs: 0,3 pont elnyelt sebzésenként.
- **Osztálytényező:** a Vasgyám minden fenyegetése ×1,8 (a Bástya ágon ×2,2). Az Árnyjáró Füstfátyla 30%-kal csökkenti a saját fenyegetését.
- **Kihívás:** a Hívó kiáltás a célpont listáján a Vasgyámot a legmagasabb érték fölé teszi +10%-kal, és 3 s-ig kényszerítő célpont lesz. A bossok 20 s-on belüli 3. kihívás után 10 s-ig nem hívhatók ki.
- **Célpontváltás:** a szörny csak akkor vált, ha egy másik fél fenyegetése nagyobb a jelenlegi célpontnál ×1,1-gyel (3 mezőn belül) vagy ×1,3-mal (3 mezőn túl). Így nem ugrál folyamatosan.
- **Bomlás:** ha egy fél 8 s-ig nem okoz fenyegetést, az értéke másodpercenként 3%-kal csökken.
- **Észlelés:** a szörny 6 mezőn belül veszi észre a játékost, ha annak szintje nem több a szörnyénél 5-nél. Ha több, akkor csak 3 mezőn belül. A Rejtett játékost csak 2 mezőn belül veszi észre (ugyanott, ahol a körvonala látszik).
- **Póráz:** ha a szörny 30 mezőnél messzebb kerül a kiindulópontjától, visszafut, teljesen visszagyógyul, és törli a listáját.

### 4.9 PvE-szabályok
- **Szintkülönbség:** a sebzés-képlet 7. lépése (szintenként ±4%, legfeljebb ±20%). Ez csak PvE-ben érvényes, PvP-ben nem.
- **Zsákmányjog:** a szörny zsákmányát és XP-jét az a játékos vagy csoport kapja, amely az ÉE-jének legalább 20%-át lesebezte. Több ilyen fél esetén mindegyik saját zsákmányt kap (egyéni zsákmány, nincs zsákmányverseny).
- **Csoport:** legfeljebb 5 fő. Minden tag az XP `1/n × (1 + 0,15 × (n − 1))` részét kapja (n = a 30 mezőn belüli tagok száma). Ötfős csoportban így tagonként 32%, összesen 160%.
- **Csoportos skálázás (kazamaták):** a szörnyek ÉE-je `× (1 + 0,35 × (n − 1))`, a sebzésük nem változik. A részleteket a tartalom-rész adja.
- **Telegráf-szabály:** minden 15%-os ÉE_max-nál nagyobb szörnytámadásnak legalább 0,4 s-os látható jelzése van. A kitérhetetlenek piros jelzést kapnak.

---

### 4.10 Halál és újraéledés
A cél a **mérsékelt büntetés**. A halál legyen kellemetlen, és tanítson, de ne vegyen el órákat.

- **Ájulás:** 0 ÉE-nél a karakter 20 s-ig Ájult. Ekkor egy szövetséges 3 s csatornázással felélesztheti 30% ÉE-vel, harc közben is (a csatornázás megszakítható). Egyedül játszó karakter azonnal választhatja az újraéledést.
- **Újraéledés:** a legközelebbi felfedezett **Lidércmécsesnél** (zónánként 4-8 darab, az első érintéskor aktiválódnak) vagy a Holdkóros Faluban, 5 s várakozás után, teljes ÉE-vel és erőforrással.
- **Holdfáradtság:** halálonként 3 percig −10% minden alapstat. Legfeljebb 3-szor halmozódik (−30%). Harcon kívül pihenve kétszer gyorsabban telik. A Füvesasszonyok a faluban `5 × szint` ezüstért azonnal leveszik.
- **Nincs XP-vesztés**, sem a szinteken, sem a Holdszinteken. Nincs ezüst- és tárgyvesztés.
- **Felszerelés:** halálkor minden viselt tárgy 5 pont tartósságot veszít a 100-ból (B rész 3.4). Ennél súlyosabb tárgybüntetés nincs.
- **Kazamatában:** ha az egész csoport elesik, a kazamata utolsó ellenőrzőpontjánál élednek újra. Az élő bossok ÉE-je visszatöltődik.
- **PvP-halál:** az arénában nincs Holdfáradtság. A nyílt PvP-területen 1 halom Holdfáradtság jár, és a karakter 60 s-ig védett (nem támadható és nem támadhat), hogy ne lehessen az újraéledési pontnál újra és újra leölni.

### 4.11 PvP-szabályok és kiegyensúlyozás
**Hol lehet PvP:**
- **Rangsoros aréna** (1v1 és 3v3). Külön példány, amely a falu fogadójából indítható. A falu maga biztonságos zóna marad.
- **Nyílt PvP-területek:** Tűzmadár Pusztájának peremén a **Hamumező**, és a Holdkapu egy része, az **Ezüstsík**. Belépéskor figyelmeztetés jelenik meg.
- **Vérhold-zászló:** a 30. szinttől bármely harci zónában bekapcsolható (a faluban nem). A zászlós játékos csak zászlós játékost támadhat, és csak zászlós játékos támadhatja. Kikapcsolni csak harcon kívül, 30 s várakozás után lehet.

**PvP-skálázás.** A PvE-számok PvP-ben túl gyors halált okoznának, ezért külön szorzók érvényesek. Ezek a képletben a 8. lépésnél hatnak, és a `harc.json` tárolja őket.

| Mi | PvP-ben |
|---|---|
| Sebzés | ×0,6 (képességenként felülírható a `pvp_szorzo` mezővel) |
| Gyógyítás és pajzs | ×0,75 |
| Kritikus szorzó | legfeljebb 1,8 |
| Kontroll időtartama | ×0,7, és utána a kontroll-kopás |
| Végső képességek | sebzés további ×0,8 |
| Szintkülönbség-módosító (7. lépés) | nincs |
| Rejtett állapot | legfeljebb 2 s |
| Hívó kiáltás | nem vesz el irányítást, csak −25% sebzés másra (3.4) |

**Normalizálás:**
- A **rangsoros arénában** mindenki 60. szintre skálázódik. A felszerelés tárgyszintje 60-ra normalizálódik (a statok arányosan), és a Holdszint-bónuszok kikapcsolnak. Itt a játékos ügyessége és az osztályismeret dönt.
- A **nyílt területeken** nincs normalizálás, de a Holdszint-bónuszoknak csak a fele érvényes. Ha a két fél között 5 vagy több szint a különbség, a magasabb szintű fél sebzése a 4. szint feletti különbség minden szintje után −5% (legfeljebb −40%), és a győzelméért nem kap PvP-pontot.

**Párosítás és jutalom:** Elo-szerű értékszám, osztályonként és módonként külön. A jutalom a várható győzelmi esélytől függ: az erősebb ellenfél legyőzése többet ér. A PvP-pont csak rangot, címet és kozmetikumot ad. Erőt adó jutalmat a gazdaság- és a tartalom-rész ad, korlátozottan.

**Kiegyensúlyozási cél és módszer:**
- Célérték: a 3v3 arénában minden osztály győzelmi aránya 45% és 55% között legyen. 1v1-ben ez a sáv 42-58%, mert ott a párosítások élesebbek.
- A szerver minden PvP-találatot és -halált naplóz (osztály, képesség, sebzés). A hangolás havonta a JSON-szorzók módosításával történik, nem kódváltozással.
- Elsőként a PvP-szorzót kell hangolni, a PvE-számokhoz csak akkor nyúlunk, ha a gond mindkét módban fennáll.
- Minden kontroll- és robbanó képességnek kell, hogy legyen látható jele és ellenjátéka (3.3). Új képesség nem kerülhet be enélkül.

### 4.12 Szerver, tick-rate, hitelesítés, kliens-előrejelzés és lag-kompenzáció
**Tick-rate:** a szerver **20 Hz**-en (50 ms-os fix lépéssel) szimulálja a zónát: mozgás, lövedékek, ütközés, képesség-állapotok, státusz-tickek (a 0,5 s-os tick 10 szerver-tick). Egy zónapéldány 20-40 játékost kezel (00-alapok). A szimuláció egyetlen Node-folyamatban fut zónánként, külső függőség nélkül.

**Hitelesítés (szerver-autoritatív):**
- A kliens csak **bemenetet** küld: mozgásirány, célzási szög, lenyomott gombok, és egy növekvő sorszám (20 Hz). Képességkérésnél a gomb és a célzási pont megy.
- Minden eldöntendő dolgot a szerver számol: találat, sebzés, kritikus dobás, erőforrás, újratöltés, státusz, halál.
- **Ellenőrzések:** sebesség (legfeljebb a megengedett ×1,1, a tolerancia a hálózati remegés miatt kell), hatótáv (+0,5 mező tolerancia), rálátás (falak a szerver pályaadatából), újratöltés és költség. A szabálytalan kérést a szerver eldobja, és anomáliaként naplózza. Ismétlődő anomáliánál a fiók megjelölésre kerül.

**Kliens-előrejelzés:**
- A saját mozgást és a gurulást a kliens azonnal lejátssza.
- A szerver minden snapshotban visszaküldi az utolsó feldolgozott bemenet sorszámát. A kliens ettől a ponttól újraszimulálja a még nyugtázatlan bemeneteket (egyeztetés). Ha az eltérés 0,25 mezőnél kisebb, a kliens 100 ms alatt simítja. Ha nagyobb, azonnal igazít.
- A képességeknél az animáció és a hang azonnal indul a kliensen, de **sebzésszám csak a szervertől jön**. Ha a szerver elutasítja a kérést, az animáció megszakad, és "nem lehet" jelzés jelenik meg.
- A többi entitást a kliens 100 ms-os interpolációs pufferrel, két snapshot között simítva mutatja.

**Snapshotok:** 20 Hz, a változások (delta) küldésével, érdeklődési körrel. A kliens csak a 24 mezőn belüli entitásokról kap adatot. Átvitel: a meglévő `ws-lite.js` WebSocket.

**Lag-kompenzáció (röviden):**
- A szerver minden entitás pozícióját 1 s-ig visszamenőleg tárolja (20 snapshot).
- Találatvizsgálatkor a célpontokat arra az időpontra tekeri vissza, amit a támadó a képernyőjén látott. A visszatekerés mértéke: fél körbeforgási idő + 100 ms interpoláció, **legfeljebb 200 ms**.
- **Közelharci ív:** legfeljebb 150 ms visszatekerés.
- **Lövedékek:** a szerver szimulálja őket, a kilövés pillanatától legfeljebb 100 ms-mal előretekerve.
- **Gurulás-elsőbbség:** ha a célpont gurulása a szerveren a visszatekert találati időpont előtt kezdődött, a sérthetetlenség érvényes. Kétes esetben tehát a védekező nyer, mert a kitérés a fő védekezés.
- 250 ms körbeforgási idő fölött a többletre nincs kompenzáció: a nagyon lassú kapcsolat a lassú játékost hátráltatja, nem a többieket.

---

*A dokumentum vége ("A" rész). Kapcsolódó részek: tárgyak és gazdaság, tartalom (kazamaták, bossok, Holdtorony). Minden itt rögzített konstans a `harc.json`, `osztalyok.json`, `kepessegek.json` és `szintek.json` fájlokban hangolható.*
