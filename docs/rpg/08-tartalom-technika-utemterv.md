# 08 – Tartalom, technika és ütemterv ("C" rész)

Ez a Holdkóros Vidék tervének harmadik része. A közös döntéseket a `00-alapok.md` rögzíti: 10 zóna szintsávokkal, 6 osztály, 7 ritkaság, Ezüst és Holdkő, szintplafon 60, utána Holdszintek. Ez a rész nem ír felül semmit, ami ott áll. Az XP-képletet és a harci számokat a karakter-rész adja, a kereskedelmet a gazdaság-rész. Ahol itt szám áll ezekről, az **célérték**, amihez a többi rész képleteit hangolni kell.

Jelölések: *SZ* = szint, *TSZ* = tárgyszint (a tárgy ereje, egyezik a forrás szintjével), *ÉE* = életerő, *fő* = játékosszám.

---

## 1. Kazamaták és tartalom

### 1.1 Kazamata-típusok

| Típus | Létszám | Hossz | Lényeg |
|---|---|---|---|
| **Mélyút** | 1-5 fő | 15-25 perc | A zóna fő kazamatája. Szobák láncolata, közbülső őrök, a végén boss. Minden zónában egy van. |
| **Rejtek** | 1-2 fő | 6-10 perc | Rövid, egyszobás-háromszobás barlang a zónában szétszórva. Napi tábla-feladatokhoz, gyors tárgy-esés. |
| **Ostrom** | 3-5 fő | 12 perc | Védekezés hullámokban egy pont körül (malom, harangláb, kút). Eseményekhez és céhküldetésekhez. |
| **Holdtorony** | 1-4 fő | emeletenként 2-4 perc | Végtelen végjáték, lásd 1.6. |
| **Világ-boss** | nyílt, 10-40 fő | 5-8 perc | Nyílt zónában, menetrend szerint, lásd 1.8. |

Minden kazamata külön **példány** (instance): a szerver akkor hozza létre, amikor a csapat belép, és üresen 10 perc múlva lebontja. Ez a meglévő `server.js` `newLobby()`/`makeLobby()` mintáját követi (4. fejezet).

### 1.2 Procedurális elrendezés

A kazamata nem kézzel rajzolt térkép, hanem **szoba-sablonokból** összerakott gráf. Így egy kazamata sokszor játszható, és a tartalom-bővítés csak új sablonok rajzolása.

**Szoba-sablon** (JSON, lásd 4.8): egy rács 32 px-es mezőkkel, szabványos méretben: kicsi 12×10, közepes 16×12, nagy 24×16 mező. Minden sablon szélén **ajtóhelyek** vannak (É, K, D, NY oldalon 0-2 db), mindegyik 2 mező széles. A sablon tartalmaz még: ellenfél-pontokat (címkével: `kozelharc`, `tav`, `elit`), csapdahelyeket, láda-helyet, díszlet-réteget.

**Szobaszerepek:**
- `bejarat` – biztonságos, itt tér vissza, aki elesett.
- `folyoso` – 1-3 könnyű ellenfélcsoport.
- `harc` – 2-4 csoport, köztük 1 elit esély 30%.
- `csapda` – kevés ellenfél, mozgó csapdák (penge, tüske, mérges köd).
- `rejtveny` – kar, nyomólap, fáklyák meggyújtási sorrendje. A megfejtés mellékládát nyit.
- `kincs` – zsákutca ládával, ritkán mimik-láda.
- `piheno` – tábortűz, itt tölt a csapat (harcon kívül gyorsabb visszatöltés).
- `elotte` – a boss előtti őr (mini-boss).
- `boss` – nagy sablon, fázisjelölő pontokkal.

**Összekötés (algoritmus):**
1. A szerver egy **magból** (seed) indul: `mag = hash(kazamata_id, nap_sorszám, csapat_id)`. Ugyanaz a csapat aznap ugyanazt kapja, ha újraindít. Ez kiszámíthatóvá teszi a hibakeresést is.
2. **Fő ág**: `bejarat` → 5-8 köztes szoba → `elotte` → `boss`. A köztes szobák sorrendje: legalább 1 `piheno` a fő ág közepén, 2 egymás után következő `harc` után mindig jön egy nem-`harc` szoba (ritmus).
3. **Mellékágak**: 1-3 db, mindegyik 1-2 szoba hosszú, a végükön `kincs` vagy `rejtveny`. Ezek választhatók: idő kontra jutalom.
4. **Elhelyezés**: a szobák egy durva rácsra kerülnek (egy rácscella = 1 nagy sablon helye). A generátor mélységi bejárással tesz le szobát, és csak olyan sablont választ, amelynek ajtaja illeszkedik a szomszédhoz. Ha 40 próbálkozás után sem illik, visszalép.
5. **Ellenőrzés**: minden szoba elérhető a bejáratból (szélességi bejárás), a boss távolsága legalább 6 szoba. Ha nem teljesül, új mag, legfeljebb 5-ször. Ha akkor sem, egy kézzel rajzolt tartalék-elrendezés jön.
6. **Feltöltés**: az ellenfél-pontokra a zóna ellenfél-készletéből sorsol a szerver, a nehézségi fok szerint skálázva (1.4).

### 1.3 A tíz kazamata

Mindegyik boss **fázisos**: az ÉE-százalék vált fázist. Minden fázisban van egy **olvasható jel** (hang, földre rajzolt kör, szín), amire reagálni kell. A cél az, hogy ne a puszta sebzés döntsön, hanem a mozgás és az együttműködés.

#### 1. Holdkóros Falu – A Fogadó Borpincéje (oktató, SZ 1-3)
Téma: a meglévő fogadó alatti pince, hordók, penész, elszabadult kocsmalidérc. Egyéni, 8 perc, elrendezése fix (oktató szerep).
- Ellenfelek: **Hordópatkány** (gyors, gyenge raj), **Penészgomba** (helyben áll, mérges felhőt ereget), **Részeg Kísértet** (lassú, kiszámíthatatlan cikcakkban jár).
- **Boss: Borissza Lidérc**
  - 1. fázis (100-50%): ide-oda repül a hordók között, és tüzes köpést lő egyenesen. Tanít: kitérés.
  - 2. fázis (50-0%): meggyújt két hordót. A hordók 6 mp múlva felrobbannak. A játékosnak el kell húznia a lidércet a hordó mellé: a robbanás a lidércet is sebzi (dupla). Tanít: a környezet használata.

#### 2. Ködös Határ – Határkő-üreg (SZ 4-6)
Téma: régi határkövek alatti üregrendszer, köd szivárog be a repedéseken.
- Ellenfelek: **Ködmanó** (eltűnik a ködben, hátulról szúr), **Sárkígyó** (lassít), **Csontos Határőr** (pajzzsal véd, csak oldalról sebezhető teljesen).
- **Boss: Ködanya**
  - 1. fázis (100-60%): közelharc, széles legyintés előtt 1 mp-es felemelt kar jelez.
  - 2. fázis (60-25%): a terem megtelik köddel, a látótáv a felére csökken. A Ködanya 3 ködmásolatot idéz. Az igazi az, amelyiknek van árnyéka.
  - 3. fázis (25-0%): a köd összehúzódik egy körbe, ami 4 mp-enként szűkül. A körön kívül folyamatos sebzés.

#### 3. Suttogó Erdő – Odvaskirály Gyökércsarnoka (SZ 10-12)
Téma: egy óriás tölgy gyökerei közti csarnok, suttogó hangok, világító gombák.
- Ellenfelek: **Tövisfarkas** (falkában támad, a sebzése vérzést okoz), **Susogó Gomba** (álmosító spórákat szór: lassít, majd 2 mp kábítás, ha nem lépsz ki), **Kéregördög** (fára mászik, onnan dob tobozt).
- **Boss: Odvaskirály**
  - 1. fázis (100-70%): gyökerek törnek fel a földből vonalban, a vonalat 1,5 mp-re előre zöld repedés jelzi.
  - 2. fázis (70-35%): a királyt kéregpáncél védi (90% sebzéscsökkentés). A terem négy sarkában 4 **Nedvér** nő. Ha a csapat elvágja mindet, a páncél 12 mp-re lehull.
  - 3. fázis (35-0%): a király gyökeret ver a terem közepén, és magához húz mindenkit. A húzás ellen futni kell. Aki eléri, nagy sebzést kap.

#### 4. Elátkozott Szántók – Rozsgödör (SZ 16-18)
Téma: elhagyott cséplőház és alatta a gabonaverem, ahol az aratáskor elátkozott termés rothad.
- Ellenfelek: **Ébredt Madárijesztő** (mozdulatlan, amíg nézel rá; ha hátat fordítasz, közelít), **Dögvarjú** (rajban csíp, a riasztott raj szétrebben), **Rozsféreg** (a föld alól tör elő, a kiemelkedés helyén porfelhő jelez).
- **Boss: Kaszás Rozsbanya**
  - 1. fázis (100-65%): körkaszálás. A kör közepe biztonságos, a széle nem. Három kaszálás után egy fordított (a közép sebez).
  - 2. fázis (65-30%): kévéket szór szét. Minden kévéből 8 mp múlva madárijesztő kel. A kéve meggyújtható (bármilyen tűz vagy fáklya), akkor nem kel ki.
  - 3. fázis (30-0%): a banya megidézi az "utolsó kévét": aki ezt felveszi, lassabb, de minden ütése kétszeres a banyára. A kévét 10 mp-enként tovább kell adni, különben elszívja a hordozója ÉE-jét.

#### 5. Sóhajtó Mocsár – Elsüllyedt Harangláb (SZ 22-24)
Téma: a lápba süllyedt falu haranglába, víz alatti szobák, kongó harang.
- Ellenfelek: **Lápi Lidérc** (fénygömb, a játékost a mély víz felé csalja), **Nádi Vízibanya** (vízből húz be, kiszabadítani a társ tudja egy ütéssel), **Iszaptekergő** (széles test, a csapást elnyeli, csak a feje sebezhető).
- **Boss: Fullasztó Néne**
  - 1. fázis (100-60%): a víz 20 mp-enként emelkedik egy lépcsőfokot. A csapat a terem magasabb pontjaira húzódik, közben harcol.
  - 2. fázis (60-30%): a harang megkondul. A kondulás után 3 mp-ig, aki mozog, "elsüllyed" (kábítás). Aki áll, nem. A harangot meg lehet akasztani egy lánccal (egy játékos tartja, nem támadhat).
  - 3. fázis (30-0%): a néne kettéválik: egy test a vízben, egy a parton. Csak akkor halnak meg, ha egymástól 3 mp-en belül esnek el.

#### 6. Kísértő Bánya – Kopogók Aknája (SZ 28-30)
Téma: beomlott ezüstbánya, csillesínek, a falakban kopogó bányaszellemek.
- Ellenfelek: **Kopogó** (a falból kopog, ott bukkan elő, ahol a kopogás hallatszik; hanggal és rezgő fallal jelez), **Ércbogár** (fémpáncélos, a nyílvessző lepattan róla, a varázslat nem), **Gázlidérc** (lassan lebeg, a tűzvarázstól felrobban, a robbanás mindenkit sebez a közelben).
- **Boss: Ércszívű Bányarém**
  - 1. fázis (100-70%): sziklákat dob, a becsapódás helyét lehulló por jelzi. A leesett szikla fedezéket ad a 2. fázishoz.
  - 2. fázis (70-40%): a rém csillét indít a sínen. A csille a terem egyik oldaláról a másikra száguld. A csapat a sínváltót átállíthatja, akkor a csille a rémbe csapódik (8 mp kábulás).
  - 3. fázis (40-0%): a bánya omlani kezd. Négy támfát kell egymás után felállítani, egy-egy 3 mp-es "csatornázás". Aki csatornáz, védtelen, a többi védi. Ha egy támfa hiányzik a fázis 90. mp-éig, a mennyezet leszakad (a csapat elveszíti a harcot).

#### 7. Hollókő Vára – Hollóbörtön (SZ 36-38)
Téma: a vár alatti tömlöc, láncok, hollók a lőréseken, egy elátkozott várúr.
- Ellenfelek: **Hollós Poroszló** (őr, segítséget hív: ha 6 mp-ig harcban van, újabb őr jön), **Láncos Rab** (lánccal magához ránt), **Páncélkísértet** (üres páncél, csak a hátán lévő lélekfény sebezhető).
- **Boss: Feketeszárnyú Várúr**
  - 1. fázis (100-75%): kardvívás. Ha a Vasgyám (vagy aki a figyelmét viseli) háromszor egymás után kivédi, a várúr megtántorodik (sebzés-ablak).
  - 2. fázis (75-45%): hollóvá változik, és a terem fölé száll. Közben a 7 holló közül egyre mindig ráül egy jel. A jeles hollót le kell lőni (távolsági osztályok dolga), különben ÉE-t gyógyít a várúrnak.
  - 3. fázis (45-15%): elátkozza a csapat egy tagját: az ő ütései a társakat sebzik 8 mp-ig. A többieknek el kell kerülniük őt.
  - 4. fázis (15-0%): dühroham, gyorsabb támadások. Ha a 2. fázisban egy jeles holló sem gyógyította, ez a fázis rövidebb (a várúr kevesebb ÉE-vel indul bele). Ez jutalmazza a jó játékot.

#### 8. Fagyos Hegyvidék – Dérkirály Jégcsarnoka (SZ 44-46)
Téma: gleccser belsejébe vájt csarnok, fagyott harcosok a jégfalban, csúszós padló.
- Ellenfelek: **Dérfarkas** (a harapása fagyást halmoz, 5 halomnál 2 mp-re megfagysz), **Zúzmaraóriás** (lassú, nagy ütés, a földet jéggé fagyasztja maga körül), **Hógörgeteg-szellem** (gurul, egyre nagyobb, a falnak ütközve szétesik).
- **Boss: Dérbanya**
  - 1. fázis (100-65%): jégcsapokat ejt a mennyezetről (árnyék jelzi). A lehullott jégcsap a padlón marad akadályként.
  - 2. fázis (65-35%): a padló csúszóssá válik. A mozgás lendületes, nehéz megállni. A terem szélén szakadék. A Vasgyám pajzsfala ideiglenesen tapadós talajt ad.
  - 3. fázis (35-0%): "Fagyos szív". Minden játékos fagyhalmot gyűjt. A halmot csak a terem két tűzrakásánál lehet leolvasztani, de a tűzrakás mellett a banya erősebb (+30% sebzés). Döntés: hol harcoljon a csapat.

#### 9. Tűzmadár Pusztája – Hamufészek (SZ 52-54)
Téma: kiégett puszta közepén egy óriás fészek, délibáb, parázs-viharok.
- Ellenfelek: **Parázsszarvas** (nekiront, tüzes nyomot hagy), **Forgószél-ördög** (behúz, majd kidob), **Délibáb-mása** (a játékos tükörképe, a játékos saját képességeinek gyengített változatát használja).
- **Boss: Hamvas Tűzmadár**
  - 1. fázis (100-70%): körbe repül, tűzcsíkot húz, a csíkon belül a terület égni kezd. A csapatnak a már leégett területre kell lépnie (az már nem ég).
  - 2. fázis (70-40%): a madár leszáll, és három tojást rak. Minden tojásból 15 mp múlva parázsfióka kel. A tojás összetörhető, de ha összetörik, a madár dühbe gurul (+20% sebzés 10 mp). Döntés: törni vagy kezelni a fiókákat.
  - 3. fázis (40-0%): a madár "elég", és hamvaiból a terem közepén 6 mp múlva újjászületik 25% ÉE-vel. Ha a csapat a 6 mp alatt a hamvakat szétszórja (4 ütés a hamukupacra, különböző játékosoktól), az újjászületés elmarad, és a madár 10% ÉE-vel jön vissza.

#### 10. Holdkapu – Ezüstküszöb Szentélye (SZ 58-60)
Téma: a Holdkapu mögötti szentély, ahol a hold fénye anyaggá válik. A játék történetének csúcspontja.
- Ellenfelek: **Holdárnyék** (csak holdfényben látható; a terem fénysávjai mozognak), **Éjféli Lovag** (két alakja van: emberként pajzsos, farkasként gyors; váltáskor 1 mp-ig védtelen), **Kapuőr Szörnyalak** (elit, a Holdkóros osztály tükre: minél kevesebb az ÉE-je, annál erősebb).
- **Boss: A Fogyó Hold Királynéja**
  - 1. fázis, Újhold (100-75%): sötét. Csak a lámpások körül látni (a meglévő játék lámpás-fény ötletének továbbvitele). A csapat négy lámpást gyújthat meg, de a királyné kioltja azt, amelyik mellett nem áll senki.
  - 2. fázis, Növő hold (75-50%): minden 10 mp-ben egy játékos "holdkóros" lesz: 6 mp-ig a szerver irányítja egy lassú sétával a szakadék felé. A társak lökéssel vagy kábítással mentik meg.
  - 3. fázis, Telihold (50-20%): a királyné megidézi minden játékos szörnyalakját (a Holdkóros osztály vadság-mechanikájának ellenfél-változata). Mindenki a sajátjával harcol, de segíthet a másiknak.
  - 4. fázis, Fogyó hold (20-0%): a terem 4 negyedre oszlik, 8 mp-enként egy negyed sötétbe borul és sebez. A biztonságos negyed körbe forog. Eközben a királyné ÉE-je csak akkor csökken, ha legalább két játékos egyszerre üti.

**Létszám-szabály a mechanikákhoz.** A Mélyút 1-5 fős. Amelyik mechanika több játékost kíván (Odvaskirály Nedvérei, Bányarém támfái, Tűzmadár hamvai), annak van egyéni és kétfős változata: kevesebb elem, hosszabb időablak, a "különböző játékosoktól" feltétel 1-2 főnél kiesik. Kivétel az Ezüstküszöb Szentélye: az csak 3-5 fővel indítható, mert a történet csúcsa közös élmény.

### 1.4 Nehézségi fokozatok

| Fok | Feltétel | Ellenfél ÉE | Ellenfél sebzés | Mechanika | Tárgy-esés |
|---|---|---|---|---|---|
| **Ösvény** | a zóna főküldetés-láncának 2. lépése | ×1,0 | ×1,0 | alap | Kopott-Remek, ritkán Mesés |
| **Próba** | Ösvényen a boss legyőzve ezzel a karakterrel; SZ ≥ a kazamata felső szintje | ×1,9 | ×1,4 | +1 új elem fázisonként (pl. Ködanya 4 másolat) | Kiváló-Mesés, ritkán Legendás |
| **Rémálom** | SZ 60, Próbán legyőzve, felszerelés átlag-TSZ ≥ 58 | ×3,4 | ×1,9 | rövidebb jelzések (−25%), dühroham-időzítő 6 perc | Remek-Legendás, Holdkő |
| **Holdtölte** (1-20. fok) | Holdpecsét (kulcs) | ×3,4 · 1,12^f | ×1,9 · 1,05^f | heti 2 módosító + 4. foktól 3 | Mesés-Legendás, 10. foktól Holdkeltette esély |

Ahol *f* a Holdtölte fok (1-20). Számpélda: a 10. fokon ÉE-szorzó 3,4 · 1,12¹⁰ ≈ 10,6, sebzés-szorzó 1,9 · 1,05¹⁰ ≈ 3,1. A sebzés lassabban nő, mint az ÉE: a magas fok így hosszabb, de nem azonnal halálos. Ez taktikát kér, nem csak felszerelést.

**Holdtölte-módosítók** (hetente sorsolt kettő, a 4. foktól három): *Vérszag* (az elesett ellenfél 4 mp-ig erősíti a szomszédait), *Lidércláng* (halálkor tűzfolt marad), *Ködfátyol* (látótáv −30%), *Holdfogyatkozás* (gyógyítás −25%), *Gúzsba kötve* (a kitérő képesség 30%-kal lassabban tölt), *Kísértő Ének* (90 mp-enként egy láthatatlan ellenfél kel a csapat mögött), *Ezüstláz* (a kritikus találat sebzi a támadót is kicsit).

**Holdtölte-időzítő:** minden fok 30 perces célidővel fut. Időn belül: a Holdpecsét +1 fokkal jön vissza (+2, ha a célidő 70%-án belül). Időn túl: a pecsét fok −1, de a jutalom megmarad (csökkentett ládával).

### 1.5 Kulcsok, korlátok, jutalmak

**Kulcsok és korlátok**
- **Szintkapu** a szerveren: a belépési kérést a szerver ellenőrzi (nem csak a kliens menüje). Ösvény: SZ ≥ a kazamata alsó szintje − 1.
- **Sorrend**: Ösvény → Próba → Rémálom → Holdtölte, karakterenként.
- **Holdpecsét**: az első pecsétet a Rémálom-boss adja garantáltan. Egyszerre csak egy pecsét lehet nálad. Új pecsét bármelyik Rémálom-bossból jön.
- **Heti zár (lockout)**: a Rémálom és a Holdtölte boss-ládája karakterenként és kazamatánként hetente egyszer nyitható "teljes" jutalommal. Utána is lehet menni (társaknak segíteni, gyakorolni), de csak Ezüst és alap esés jár.
- **Ösvény és Próba**: korlátlan, de a 4. lefutás után aznap a ládában kevesebb tárgy van (a napi első 3 adja a teljes ládát). Ez a robotszerű farmolást fékezi, nem a játékot.

**Jutalmak**
- **Tárgyszint (TSZ)**: Ösvény = kazamata felső szintje, Próba = +2, Rémálom = 62, Holdtölte fok *f* = 62 + ⌊f/2⌋ (20. fokon 72). A 60 feletti TSZ csak felszerelés-erő, nem karakterszint. A karakter-rész a TSZ alapján számol statot.
- **Boss-láda**: 1 garantált tárgy a csapat minden tagjának (személyes zsákmány, nincs veszekedés), plusz a szobák ládái.
- **Holdkő**: csak Rémálomtól. Rémálom-boss: 6 Holdkő (heti zárral). Holdtölte: 6 + f Holdkő. A napi és heti Holdkő-plafont a gazdaság-rész rögzíti. Ez a rész csak a forrást adja.
- **Holdkeltette** (7. ritkaság): csak Holdtölte 10. foktól (esély 1,5% + 0,25% fokonként a boss-ládában), a Holdtorony 48. emeletétől és a Holdfaló világ-bossból. Egyedi, kovácsolhatatlan.
- **Szerencse-korrekció**: a balszerencse-védelmet a B rész 1.7 számlálói adják (Legendás-számláló: 35 boss után garantált Legendás; Holdfény-számláló: 50 jogosult dobás után garantált Holdkeltette). A balszerencse így nem végtelen.
- **Gyűjtői jutalom**: egy kazamata minden fokozatának legyőzése egy kozmetikai címet és egy falu-díszt ad (3. fejezet).

### 1.6 A Holdtorony (végtelen mód)

A Holdtorony a Holdkapu zóna közepén áll. SZ 60-tól nyílik. 1-4 fő. Minden emelet egy procedurális szoba (1 közepes vagy nagy sablon).

**Emeletek ritmusa** (12-es ciklus):
- 1-5., 7-11. emelet: harci emelet, cél: minden ellenfél legyőzése.
- 6. emelet: **mellékkihívás** (túlélés 60 mp-ig, vagy kísérő védelme, vagy csapdafolyosó).
- 12. emelet: **toronyőr** (a 10 kazamata-boss egyike, sorsolva, egyszerűsített 2 fázissal).

**Skálázás** (*n* = emelet):
- Ellenfél ÉE-szorzó: `H(n) = 1 + 0,06·n + 0,0008·n²`
- Ellenfél sebzés-szorzó: `D(n) = 1 + 0,035·n`
- Ellenfélszám emeletenként: `3 + ⌊n/8⌋`, legfeljebb 9 csoport.
- 24. emelettől minden emelet kap 1 módosítót, 60. emelettől 2-t (a Holdtölte-listából).
- Számpélda: 12. emelet: H = 1,84, D = 1,42. 48. emelet: H ≈ 5,72, D ≈ 2,68. 96. emelet: H ≈ 14,1, D ≈ 4,36.

A szorzók a Rémálom alapértékeire vonatkoznak, de **a toronyban nincs** felszerelés-alsó korlát. A felső határ a játékos ügyessége.

**Időkorlát**: emeletenként 4 perc. Ha lejár, a futás véget ér. A 6. emeleti mellékkihívás kudarca nem állítja meg a futást, csak a jutalmat veszi el.

**Jutalmak**:
- Minden 6. emelet: láda (Ezüst + 1 tárgy, TSZ = 60 + ⌊n/6⌋, legfeljebb 76).
- Minden 12. emelet (toronyőr): 4 Holdkő az **első** heti átlépésnél.
- **Toronyáldás**: állandó, kicsi bónusz a legmagasabb valaha elért emelet után: `+0,3% sebzés és ÉE minden megkezdett 12 emelet után, legfeljebb +3%`. Ez kicsi és plafonos, hogy ne nyomja el a felszerelést.
- 48. emelettől minden toronyőrnél Holdkeltette esély 1%.

**Ellenőrzőpontok**: a futás a legutóbbi 12-es emeletről indítható újra (12, 24, 36…). Szezonkezdetkor (3.5) az ellenőrzőpont a legmagasabb elért fele, lefelé kerekítve 12-re. A ranglista szezononként nullázódik.

### 1.7 Napi és heti tartalom

**Napi tábla** (minden nap 05:00-kor frissül, szerveridő):
- 6 feladatot kínál, ebből **4-et** kell elvégezni a napi ládához. A játékos választ, ami illik az idejéhez és osztályához.
- Feladatpéldák: "Tisztíts meg 2 Rejteket a Suttogó Erdőben", "Fejezz be egy Mélyutat holtan maradás nélkül", "Gyűjts 12 lápi gyökeret", "Nyerj egy Ostromot", "Segíts egy 10 szinttel alacsonyabb játékosnak egy kazamatában" (mentor-feladat).
- Az el nem végzett napi láda **egyszer átvihető** a következő napra (legfeljebb 2 láda halmozódik). Aki egy napot kihagy, nem marad le.
- A feladatok a karakter szintjéhez igazodnak: mindig a jelenlegi és az előző zónából jönnek.

**Heti tartalom** (hétfő 05:00-kor frissül):
- **Heti Rémálom-kiemelés**: egy sorsolt kazamata Rémálom-ládája +1 tárgyat ad.
- **Heti Holdtölte-módosítók** (1.4).
- **Heti céhvadászat** (3.3): közös, megmaradó ÉE-jű boss.
- **Heti hírmondó**: 3 nagyobb feladat (pl. "Győzz le 4 különböző kazamata-bosst", "Juss el a Holdtorony 24. emeletéig"), Holdkő-jutalommal.

### 1.8 Világ-bossok

Négy világ-boss van, mindegyik a saját zónájában, menetrend szerint, **3 óránként váltakozva**. A megjelenés előtt 10 perccel a zóna minden csatornáján hír szól (a meglévő `toast` üzenet mintájára).

| Boss | Zóna | Szint | Lényeg |
|---|---|---|---|
| **Szántóbika** | Elátkozott Szántók | 18 | Hatalmas, átkozott fekete bika. Nekiront, a nyomában termőföld kel ki, ami lassít. A gazdák ostora kábítja. |
| **Ércevő Sárkánykígyó** | Kísértő Bánya (külszíni fejtő) | 30 | Kibújik a földből a csapat alatt, három fej, mindegyik más elem. A fejeket sorrendben kell lefejteni. |
| **Garabonc-Sárkány** | Fagyos Hegyvidék | 46 | Viharfelhőben repül, villámot hív. A garabonciás osztály számára extra jutalom-célpont: villámrudat lehet vele visszaverni. |
| **Holdfaló** | Holdkapu | 60 | Óriás farkasárnyék, el akarja nyelni a holdat. A fázisai a hold fényét fogyasztják: minél tovább tart a harc, annál sötétebb a zóna. |

Szabályok:
- **Szint-igazítás**: aki magasabb szintű, azt a boss szintjére skálázzuk le (statjait arányosan), így a régi zóna boss-ja is tét marad. Holdkőt csak a Holdfaló ad.
- **Személyes zsákmány hozzájárulás szerint**: aki legalább a teljes ÉE 0,5%-át sebezte, vagy ugyanennyit gyógyított, vagy 30 mp-ig a boss figyelmét viselte, az kap ládát. Nincs "utolsó ütés" verseny.
- **Létszám-skálázás**: a boss ÉE-je a harc kezdetén jelen lévő játékosok számával nő: `ÉE = alap · (0,6 + 0,4·fő)`, legfeljebb 40 főig. Utána csatlakozók nem növelik.

### 1.9 Események

- **Holdtölte-éjszaka**: a valódi naptári telihold éjszakáján (a hold fázisa kiszámolható, nem kell külső adat). 20:00-tól 02:00-ig minden zónában az éjszakai fény, a holdkóros ellenfelek gyakoribbak, a Holdkóros osztály +10% XP-t kap. Ez a meglévő vérfarkas-játék hangulatához köt.
- **Lidércjárás**: véletlen zónainvázió (naponta 2-3, előre nem hirdetve). Egy zóna egy pontján lidércrés nyílik. Ha 15 percen belül a játékosok bezárják (3 hullám + résőrző), a zóna 1 órára +15% Ezüst-esést kap.
- **Vásárnap**: hetente szombaton a hubban vándorárusok (kozmetikai holmi, ritka alapanyag Ezüstért).
- **Ostrom-hívás**: egy zóna faluját megtámadják. Ostrom-típusú tartalom a nyílt zónában, 10-20 fővel.
- A nagy, szezonális ünnepek naptára a 3.6 pontban.

---

## 2. Küldetések

### 2.1 Alapelvek

- Minden küldetésnek legyen **oka** (ki kéri, miért), **döntése** (legalább egy elágazás vagy vállalt kockázat) és **nyoma** (a világ vagy a kapcsolatok változnak tőle).
- A döntés ne legyen "jó és rossz" között. Mindkét ágnak legyen ára és haszna.
- A következmény lehet: **hírnév** egy frakciónál, **állapotjelző** (flag) a karakteren, ami később más küldetést nyit vagy zár, **személyes világállapot** (az adott játékos egy NPC-t lát vagy nem lát, egy híd áll vagy leégett), vagy **jutalomválasztás**.

**Négy frakció** (hírnév −3000 és +6000 között, 6 fokozat: Ellenség, Gyanús, Semleges, Ismerős, Megbecsült, Testvér):
- **Csőszök Rendje** – a földek és utak őrei, a rend pártján.
- **Füveskör** – javasasszonyok, bábák, gyógyítók; a régi tudás őrzői.
- **Hollókő Őrsége** – a vár katonái, kemények és gyanakvók.
- **Holdvárók** – titkos kör, akik szerint a holdkórosság nem átok, hanem ajándék. Velük jóban lenni a többi frakciónál gyanús.

A frakciók hírneve boltokat, receptet, kozmetikumot és a 2.3-as szint-kapuk egy részét nyitja.

### 2.2 Küldetéstípusok

1. **Főtörténet-lánc.** Zónánként 6-9 lépés, a zóna történetét meséli. Minden zóna láncában van egy **fordulópont-döntés**, ami a 10. zóna végkifejletét is befolyásolja (2.4, 8. minta). Kötelező a zóna Mélyútjához (2. lépés), de a többi lépés kihagyható.
2. **Dilemma.** Két NPC egymásnak ellentmondó kérése. Csak az egyiket lehet teljesíteni. Hírnév az egyiknél nő, a másiknál csökken, és a jutalom típusa is más (pl. fegyver vagy recept).
3. **Nyomozás.** A vérfarkas-játék gyökere. A játékos nyomokat gyűjt (lábnyom, tanúvallomás, elhullajtott tárgy), majd **megnevez egy gyanúsítottat**. A szerver előre eldönti az igazságot (a karakterhez tartozó mag alapján), a nyomok ehhez igazodnak. A téves vád következménye: egy ártatlan NPC elhagyja a falut (a játékos személyes világában), a valódi tettes később visszatér.
4. **Kíséret és útválasztás.** Egy NPC-t kell eljuttatni A-ból B-be. A játékos választ: rövid, veszélyes út (több ellenfél, nagyobb jutalom, az NPC meghalhat) vagy hosszú, biztonságos út (kevesebb jutalom, de az NPC bizalma nő, ami később kedvezményt ad).
5. **Alku (vállalt nehezítés).** A küldetés elfogadásakor a játékos 0-3 nehezítést vállalhat (pl. "lámpás nélkül", "gyógyital nélkül", "időkorláttal"). Minden vállalt nehezítés +25% jutalom. Ha megszegi, a küldetés nem bukik el, csak az alap jutalmat kapja.
6. **Tabu (hiedelem-próba).** A népi hiedelmekre épül: "ne nézz hátra", "ne szólj, amíg ki nem érsz a ködből", "ne vegyél fel semmit a keresztútnál". A szerver figyeli a tilalmat (a nézési irány, a csevegés, a tárgyfelvétel valódi adat). A megszegés nem bukás, hanem más ág: másik ellenfél, másik jutalom, néha jobb.
7. **Kísértés (Holdvárók-ajánlat).** Egy ideiglenes, kockázatos erő: például 3 napig +12% sebzés, de éjszaka a karakter néha magától fordul szörnyalakba (rövid, irányítható, de a többi frakció NPC-i ilyenkor nem állnak szóba vele). Elutasítható. Ha elfogadja, a Holdvárók hírneve nő, a Csőszöké csökken.
8. **Zóna-ügy (közösségi).** A zóna állapotától függő közös feladat: például "a malom égése" – ha a zóna játékosai együtt 30 percen belül nem oltják el, a malom egy napig nem működik (a zóna minden játékosának drágább a liszt alapú étel). Egyéni részvétel mérve, jutalom hozzájárulás szerint.

### 2.3 Nyolc mintaküldetés

**1. "Kinek a határköve?" (Dilemma, Ködös Határ, SZ 3)**
Két gazda vitatkozik: valaki éjjel arrébb tette a határkövet. Kordás Gáspár szerint a szomszéd volt, Bodnár Ilka szerint egy ködmanó.
- A ág: hiszel Gáspárnak, és visszaviszed a követ. Csőszök +150, Gáspár egy vasbárdot ad.
- B ág: lesben állsz éjjel a kőnél. Ha ezt választod, valóban ködmanók jönnek (harc), és kiderül, hogy mindkét gazda téved: a kő alatt üreg van. Füveskör +150, és megnyílik a Határkő-üreg egy titkos mellékága.
- Következmény: az A ágon Ilka később nem ad kedvezményt; a B ágon Gáspár egy ideig morcos (a napi tábla egyik feladata nem jön tőle 3 napig).

**2. "Az erdő suttog" (Tabu, Suttogó Erdő, SZ 8)**
Egy anyóka kéri, hogy hozd el az unokája elveszett furulyáját a tisztás közepéről. Feltétel: visszafelé ne nézz hátra.
- Ha betartod (a kliens nem küld 90°-nál nagyobb fordulást a hazaúton; ezt a szerver a mozgási irányból is ellenőrzi): a furulya tiszta, a Táltos és Hajnalvadász számára egy használható fegyver-díszítőt ad.
- Ha hátranézel: a furulya "elátkozott" lesz, a hazaúton egy Tövisfarkas-falka üldöz. Ha mégis hazaérsz, az anyóka egy átoktörő recepttel jutalmaz (Füveskör +100), ami máshonnan nem szerezhető.
- Mindkét ág ad valamit, a második nehezebb és ritkább.

**3. "A gabona nem hazudik" (Nyomozás, Elátkozott Szántók, SZ 14)**
Valaki megmérgezte a falu közös gabonáját. Négy gyanúsított: a molnár, a béres, a pap öccse, egy vándor. Nyomok: lisztes lábnyom (molnár vagy béres), egy elszakadt szalag (vándor), a béres ellentmondó vallomása (csak akkor derül ki, ha két tanút is kikérdezel), egy üres méregesüveg (a pap öccsénél, de oda valaki csempészte).
- A tettes karakterenként más (mag alapján), 4 lehetséges megoldással, mindegyikhez más nyomkép.
- Helyes vád: +300 Csőszök, a tettes elfogása rövid harc, jutalom: Remek fegyver.
- Téves vád: az ártatlan elmegy, a valódi tettes a zóna következő fő-lépésénél "bosszúállóként" visszatér (nehezebb ellenfél). Jutalom kisebb, de a karakter "Elhamarkodott" címet kap, ami egy későbbi dilemmában (Hollókő Vára) befolyásolja, hogy hisznek-e neki.

**4. "Lápon át" (Kíséret és útválasztás, Sóhajtó Mocsár, SZ 20)**
Egy lázas gyereket kell elvinni a Füveskör kunyhójához.
- Gyors út a lápon: 4 perc, lápi lidércek, ha a gyerek ÉE-je elfogy, a küldetés sikertelen (újrakezdhető, de 1 órás várakozással). Jutalom: Ezüst ×1,5.
- Lassú út a gáton: 9 perc, kevés harc. Jutalom: Ezüst ×1, de a gyerek anyja a Füveskörnél állandó 10% gyógyital-kedvezményt ad.
- Egy harmadik lehetőség csak a Táltosnak: totemmel lehűti a lázat, ekkor a gyerek a gyors úton nem veszít ÉE-t. Az osztálynak így saját megoldása van.

**5. "Kopogás a mélyből" (Alku, Kísértő Bánya, SZ 26)**
A bányamester kéri, hogy hozd fel a beszorult bányászok jelvényeit a 3. tárnából.
- Vállalható nehezítések: *Sötétben* (fáklya nélkül, csak a kopogó szellemek kék fénye), *Csendben* (ha 3 Kopogót riasztasz, megbuksz a nehezítésből), *Sietve* (8 perc).
- Mindhárom vállalása +75% jutalom és egy egyedi kozmetikum (bányászlámpás a fejre, rétegezett sprite-elem).
- A teljesítés után a bányamester megkérdezi: "Mondjam meg az özvegyeknek, hogy te hoztad?" Ha igen: hírnév a faluban, de a Holdvárók szerint "hivalkodó vagy" (−50). Kis döntés, de érezhető karakter.

**6. "A várúr vendége" (Dilemma és kísértés, Hollókő Vára, SZ 33)**
A várnagy szerint a tömlöcben egy holdkóros rab ül, akit holnap kivégeznek. A rab azt állítja, ártatlan, és ha kiszabadítod, elárulja a Hollóbörtön rejtett ajtaját.
- Kiszabadítod: Holdvárók +400, Hollókő Őrsége −400. A Hollóbörtön Ösvényén egy rövidebb út nyílik (két szobát kihagy). Az Őrség boltja 1 hétig zárva.
- Hagyod: Őrség +400, a várnagy egy Mesés pajzsot vagy íjat ad (osztály szerint).
- Ha a 3. mintában "Elhamarkodott" címet kaptál, a rab nem hisz neked, és csak a "Hagyod" ág választható. A korábbi döntés így később visszaköszön.

**7. "Jégbe zárt eskü" (Zóna-ügy, Fagyos Hegyvidék, SZ 41)**
A hegyi menedékház üzemanyaga fogy. A zóna játékosainak 40 perc alatt 400 egység fát kell összehordaniuk a jégből kiolvasztott fák tuskóiból. Közben a Dérfarkasok megtámadják a hordozókat.
- Siker: a menedékház 24 órán át +20% hidegellenállást ad mindenkinek a zónában, a hozzájárulók ládát kapnak.
- Kudarc: a menedékház 6 órára bezár. A zóna újraéledési pontja messzebb kerül.
- Egyéni döntés közben: tűzifát vihetsz a menedékháznak (közös cél) vagy a saját táborodnak (személyes, 30 percig tartó melegítő buff). A ranglista mindkettőt mutatja, a közösség látja, ki mit tett.

**8. "A Holdkapu kulcsa" (Főtörténet fordulópont, Holdkapu, SZ 58)**
A történet csúcsa. A korábbi zónák fordulópont-döntései (mindegyik zónában 1) összeadódnak egy **Hold-mérlegben** (−9 és +9 között: a rend vagy a holdkórosság felé).
- Mérleg ≤ −3: a Csőszök oldalán zárod le a Holdkaput. A végső jelenet a falu védelme.
- Mérleg ≥ +3: a Holdvárók oldalán nyitod ki. A végső jelenet a holdkórosok "felszabadítása", a karakter Holdkóros megjelenést kap (kozmetikum, minden osztálynak).
- −2 és +2 között: harmadik ág, a "Közvetítő": egyik oldal sem lesz ellenséges, de a jutalom egy választható Legendás tárgy, nem egyedi kozmetikum.
- Mind a három ág ugyanazt a végjátékot nyitja (Holdtorony, Rémálom). A végkifejlet a falu hubban is látszik: más zászló, más NPC-szöveg az adott játékos számára.

### 2.4 Szint-kapuk

Minden kapu a szerveren is ellenőrzött (a kérés elutasítva, ha a feltétel nem teljesül), a kliens csak elrejti, ami még nem elérhető.

| SZ | Ami megnyílik |
|---|---|
| 1 | Holdkóros Falu, Ködös Határ, A Fogadó Borpincéje (oktató) |
| 3 | Határkő-üreg Ösvény (a főlánc 2. lépése után), Rejtekek |
| 5 | Napi tábla, céhbe belépés |
| 6 | Suttogó Erdő, Próba fokozat (először a Határkő-üregben, ha Ösvényen már legyőzted) |
| 8 | Első segítő-tojás (3.1), Dilemma- és Tabu-küldetések |
| 10 | Csapatkereső a Mélyutakhoz, falu-porta (bázis, 3.2) |
| 12 | Elátkozott Szántók, frakció-boltok |
| 15 | Céhalapítás, Alku-küldetések |
| 16 | Világ-boss: Szántóbika (SZ 16-tól csatlakozhat, felette leskálázva) |
| 18 | Sóhajtó Mocsár, Ostrom-események |
| 24 | Kísértő Bánya, Kísértés-küldetések (Holdvárók) |
| 28 | Világ-boss: Ércevő Sárkánykígyó |
| 30 | Hollókő Vára, céhharc (3.3) |
| 38 | Fagyos Hegyvidék |
| 44 | Világ-boss: Garabonc-Sárkány |
| 46 | Tűzmadár Pusztája |
| 54 | Holdkapu |
| 60 | Rémálom, Holdtölte, Holdtorony, Holdfaló, Holdszintek, szezonális ranglisták |

### 2.5 A haladás ütemterve

Két játékostípust becsülünk:
- **Új játékos**: első karakter, tanulja a harcot, sokat olvas, sétál. Napi kb. 1,5 óra.
- **Rendszeres játékos**: ismeri a rendszert, csapatban megy, a napi táblát hatékonyan végzi. Napi kb. 2 óra.

A karakter-rész XP-képletét úgy kell hangolni, hogy ezek a célidők kijöjjenek. A szimulációs teszt (4.10) ellenőrzi.

| SZ-sáv | Fő tartalom | Új játékos (óra / összesen) | Rendszeres (óra / összesen) |
|---|---|---|---|
| 1-6 | Ködös Határ, Borpince, Határkő-üreg | 4 / 4 | 2,5 / 2,5 |
| 6-12 | Suttogó Erdő, Odvaskirály, első segítő, porta | 8 / 12 | 5 / 7,5 |
| 12-18 | Elátkozott Szántók, Rozsgödör, frakciók, céh | 11 / 23 | 7 / 14,5 |
| 18-24 | Sóhajtó Mocsár, Harangláb, Szántóbika, Ostrom | 14 / 37 | 9 / 23,5 |
| 24-30 | Kísértő Bánya, Kopogók Aknája, Kísértés | 16 / 53 | 10 / 33,5 |
| 30-38 | Hollókő Vára, Hollóbörtön, céhharc | 22 / 75 | 14 / 47,5 |
| 38-46 | Fagyos Hegyvidék, Jégcsarnok, Garabonc-Sárkány | 25 / 100 | 16 / 63,5 |
| 46-54 | Tűzmadár Pusztája, Hamufészek | 28 / 128 | 18 / 81,5 |
| 54-60 | Holdkapu, Ezüstküszöb, főtörténet vége | 30 / 158 | 19 / 100,5 |
| 60+ | Rémálom (10 kazamata), Holdtölte, Holdtorony, Holdszintek | korlátlan | korlátlan |

Naptári időben: új játékos kb. 105 nap (3,5 hónap), rendszeres kb. 50 nap a 60. szintig. Egy 10 hetes szezonba (3.5) a rendszeres játékos így egy új karakterrel is beér a végjátékba.

**Végjáték-ütem (SZ 60 után, rendszeres játékos):**
- 1-2. hét: Rémálom mind a 10 kazamatában, átlag-TSZ 62 felé.
- 3-6. hét: Holdtölte 1-8. fok, Holdtorony 24-36. emelet.
- 7. héttől: Holdtölte 10+ (Holdkeltette esély), torony 48+, céhvadászat és ranglista.
- A Holdszintek (paragon) ebben a szakaszban adják a lassú, folyamatos fejlődést. A számait a karakter-rész adja.

**Arányok a sávokon belül** (célérték, rendszeres játékos): kb. 45% főtörténet és mellékküldetés, 25% kazamata, 15% napi tábla és Rejtek, 15% egyéb (világ-boss, esemény, porta, céh). Ha egy forrás a szimulációban 40% fölé nő az XP-ből (a főtörténeten kívül), az túl hatékony, hangolni kell.

---

## 3. Társak, bázis és közösség

### 3.1 Segítők (kisállat-rendszer)

A meglévő projektben már vannak kozmetikai kisállatok és tojások (`public/falu/shop.js`: `SLOTS.pet`, `EGGS`, `rollEgg`; `accounts.js`: `openEgg`, `pets` oszlop). Ezek **megmaradnak kozmetikumnak**. Az RPG-ben új réteg jön: a **segítő**, ami harcol is. A kozmetikai kisállat a segítő "bőre" lehet: a segítő szerepe és statjai a fajtájától függenek, a kinézete lehet bármelyik megvett kisállat. Így a régi vásárlások értéke megmarad, de nem adnak erőt.

**Szerzés**
- Az első segítő-tojás SZ 8-on, a főtörténet része (Bori néni, a meglévő tojásárus NPC kapja ezt a szerepet).
- További tojások: Mélyút-boss ládából (Próbától 4% esély), Rejtek-kincsszobából (1%), frakció-boltból (Megbecsült fokozattól, Ezüstért), eseményekből.
- A tojást a porta **Tyúkólában** (3.2) kell kikeltetni: 2-12 óra a ritkaságtól függően. Egy karakternek legfeljebb 12 segítője lehet, egyszerre 1 kísér.

**Négy szerep, fajtánként egy:**

| Szerep | Példafajták | Mit tesz |
|---|---|---|
| **Óvó** | Bundás komondorkölyök, Kőteknős | Magára vonzza egy-egy gyenge ellenfél figyelmét, a gazdát érő sebzés egy részét elnyeli. |
| **Csipkedő** | Varjú, Menyét | Kis sebzés, gyengítő hatás (vérzés, lassítás). |
| **Gyógyfű** | Fehér nyúl, Gyógyító pirók | Lassú gyógyítás, harc után gyorsabb visszatöltés. |
| **Kutató** | Lidércfény, Szarka | Felfedi a rejtett ládát és csapdát 6 mezőn belül, felveszi a földre esett Ezüstöt. |

**Erő-korlát (kemény szabály):** a segítő hozzájárulása legfeljebb a gazda sebzésének 8%-a, illetve a gyógyítás 6%-a lehet. Erős segítővel sem lehet "kiváltani" a játékost, és a csapatban sem nyomja el a Táltost vagy a Vasgyámot.

**Fejlődés**
- A segítő **a harcból** kap tapasztalatot (a gazda XP-jének 20%-a jut neki, a segítő szintje nem lehet magasabb a gazdáénál).
- Napi **gondozás** a portán (etetés, simogatás, 1 perc): +1 nap "jókedv" (3 nap jókedv +10% segítő-XP). Kihagyás nem büntet, csak nem ad bónuszt.
- Segítő-szint 1-30. **Három alak**: a 10. és 22. szinten új kinézet és egy új képesség (pl. a Varjú a 10. szinten "Riasztás": jelzi a hátulról közelítő ellenfelet).
- **Gyűjtői bónusz**: minden szerepből legalább 1 segítő 22. szinten: "Teljes Kotlós" cím és állandó +2% segítő-XP.

### 3.2 A falu-bázis: a porta

SZ 10-től minden karakter kap egy **portát** (telket) a Holdkóros Falu szélén, egy saját, példányos falurészben. A porta térbeli: a játékos dönti el, mi hova kerül, és ennek hatása is van (a Kút melletti Füvesház gyorsabban termel). Látogatható: barát vagy céhtárs bejöhet, és megnézheti.

**Tíz épület** (mindegyik 1-5. szintig):

| Épület | Hatás |
|---|---|
| **Vasverő műhely** | Javítás olcsóbban, felszerelés-fejlesztés (a gazdaság-rész szabályai szerint). 3. szinttől a kovácsolás sikeresélye nő. |
| **Füvesház** | Gyógyfüvet termel (óránként), gyógyital-recept. A Kút mellett +15% hozam. |
| **Kemence** | Étel-buffok (90 perces, egyszerre 1): ÉE, gyorsabb visszatöltés, ellenállás. |
| **Tyúkól** | Tojás-keltetés (3.1). Szintenként −10% keltetési idő, 4. szinttől 2 tojás egyszerre. |
| **Kút** | A szomszédos épületek +15% hozama, a portán gyorsabb visszatöltés. |
| **Ácsműhely** | Plusz építési sor: 1. szinten 2 sor, 3. szinten 3 sor. Bontott fából deszka. |
| **Kamra** | Tárhely (+20 rekesz szintenként), és az alapanyagok romlását megállítja. |
| **Kápolna** | Napi egy "áldás": a következő kazamata első halálát megakadályozza (a karakter 1 ÉE-n marad). |
| **Őrtorony** | Felderítők: 4-8 órás "portya" a már bejárt zónákba, alapanyagot és Ezüstöt hoz. A portya nem ad XP-t, így nem vált ki játékot. |
| **Holdoltár** | SZ 60-tól. A Holdszintek egy részét itt lehet "felszentelni" (a karakter-rész szabályai szerint), és a Holdkeltette tárgyak megjelenése (kozmetikai fényeffekt) itt állítható. |

**Költség és idő (saját képlet):**
- Ezüst-költség: `K(L) = alap · L^1,8`, ahol az alap épületenként 400-1500 Ezüst.
- Építési idő: `T(L) = 12 perc · L^2,2` (1. szint 12 perc, 3. szint ≈ 2,2 óra, 5. szint ≈ 6,9 óra).
- A görbe szándékosan ellaposodik: a leghosszabb építés is egy éjszaka alatt kész.
- Megszakításkor 80% visszatérítés.
- Holdkőért gyorsítani **nem lehet** (ezt a nyitott kérdések között jelzem, 6. fejezet).

**Döntés a játékosnak:** a teljes porta (10 épület × 5 szint) kb. 4-5 hét rendszeres játékkal épül ki. A sorrend számít: korán a Tyúkól és az Ácsműhely gyorsít, a Kemence és a Kápolna a kazamatákban segít.

### 3.3 Céh

**Alapadatok**
- Alapítás SZ 15-től, 5000 Ezüst. Belépés SZ 5-től.
- Létszám: alap 24, a **Céhház** fejlesztésével legfeljebb 45.
- Egy karakter egyszerre 1 céhben. Kilépés után 24 óra, amíg új céh jutalmait kaphatja (belépni azonnal lehet). Ez a céhugrálás ellen véd heti jutalmaknál.

**Rangok**

| Rang | Jogok |
|---|---|
| **Céhmester** (1) | Minden. Átadhatja a rangot. Ha 21 napig nem lép be, a legrégebbi Öregbíró automatikusan átveszi. |
| **Öregbíró** (legfeljebb 3) | Felvétel, kizárás (Tizedes és alatta), céhkassza-költés szavazásra bocsátása, céhharc-felállás. |
| **Tizedes** (legfeljebb 8) | Felvétel, meghívás a céhvadászatra, céhüzenet. |
| **Legény** | Teljes tag, szavazhat a kassza-kérdésekben. |
| **Inas** | Próbaidős (7 nap), nem szavaz, a céhkasszából nem kap. |

**Közös célok**
- **Céhkassza**: Ezüst-adomány. Költés **szavazással** (a Legények és felette, 48 óra, egyszerű többség), vagy kis összegnél (legfeljebb 10 000 Ezüst) Öregbíró-döntéssel. Minden mozgás a céhnaplóban.
- **Céhház** (a falu terén közös épület): 5 fejlesztés, mindegyik céhszintű bónusz (pl. +3% Ezüst-esés, +1 céhbolt-kínálat, +5 létszám).
- **Céhvadászat** (heti): egy rotáló boss **megmaradó ÉE-vel**. Minden tag naponta 2 próbát kap (egyenként 3 perc, valós idejű harc), a sebzése megmarad. Ha a boss a héten elesik, mindenki ládát kap, a hozzájárulás szerinti sávban.
- **Hozzájárulás-pont**: minden egyéni tett (adomány, vadászat-sebzés, céhküldetés) pontot ad. A pont a **céhboltban** költhető. Így látszik az egyéni munka, és nincs potyautas-előny.

**Céhharc: Határvillongás**
- Heti egy alkalom (szombat 20:00), SZ 30-tól, 2 céh 10-10 fővel egy külön harcmezőn.
- A mezőn 3 zászló (malom, kút, harangláb). Pont: a birtokolt zászlók 5 mp-enként.
- **Szerepek és felállás**: a céh előre kijelöl 4 **frontvonal**, 4 **hátvéd** és 2 **hírvivő** helyet. A hírvivő gyorsabb, de gyengébb, és csak ő tud zászlót "átfesteni" (gyorsabban foglal). Ez valódi taktikai döntés, nem csak szintsorrend.
- **Párosítás** a céhharc-pontszám alapján (saját értékszám: kezdés 1000, harc után ± 24 · (eredmény − várható), ahol a várható = 1 / (1 + 10^((ellenfél − saját) / 500))).
- **Korlátok**: harc közben a statokat egy közös szintre igazítjuk (SZ 60, átlag-TSZ legfeljebb 64), hogy a Holdtölte-felszerelés ne döntse el egyedül. Egy játékos hetente csak egy céh harcában vehet részt.
- **Jutalom**: Holdkő a győztesnek, céhpont mindkettőnek, szezonvégi céhzászló-díszek.

**Létszám-arányos bónuszok:** a céhbónuszok a **heti aktív tagok** számától függnek, nem az összlétszámtól: `bónusz = alap · min(1, aktív / 20)`. Egy 20 aktív tagú kis céh ugyanannyit kap, mint egy 45 fős, így a kis céhek is versenyképesek.

### 3.4 Ranglisták

A meglévő `accounts.js` már tud ranglistát (`boardQ`, kategóriánként `level` és társai). Ezt bővítjük karakterszintű listákkal.

| Lista | Mérték | Nullázás |
|---|---|---|
| **Holdtorony** | legmagasabb emelet, egyezésnél a gyorsabb idő | szezononként |
| **Holdtölte-fok** | kazamatánként a legmagasabb fok és idő, plusz összesített pont | szezononként |
| **Céh** | céhharc-pontszám és céhvadászat-idő | szezononként |
| **Hírnév** | frakciónként a legtöbb hírnév (csak dicsőség) | soha |
| **Gyűjtő** | segítők, kozmetikumok, kazamata-címek száma | soha |
| **Osztály** | a Holdtorony-lista osztályonként szűrve | szezononként |

**Sávok, nem csak helyezés.** A szezon végén a jutalom sávokban jár: *Réz* (a résztvevők felső 60%-a), *Ezüst* (felső 25%), *Arany* (felső 6%), *Holdfény* (az első 50 fő). Így a közepes játékos is kap jutalmat, és mindig van következő cél.

**Csalás-szűrés**: a ranglistára csak a szerver által rögzített futás kerül (`runs` tábla, 4.5 és 4.6). Gyanús futás (pl. a lehetségesnél rövidebb idő) automatikusan zárolva, kézi ellenőrzésig.

### 3.5 Szezonok

- Egy szezon **10 hét**. A szezon végén nullázódik: a Holdtorony és Holdtölte ranglista, a céhharc-pontszám (a felére esik, nem nullára, hogy a jó céhek ne kezdjenek a legaljáról).
- **Nem** nullázódik: karakter, szint, felszerelés, Holdszint, porta, segítők. A szezon tehát nem új szerver, hanem új verseny.
- Minden szezonnak van **témája**: egy új Holdtölte-módosító, egy új toronyőr, egy szezonális kozmetikum-sor, és egy szezonküldetés-lánc (8-10 lépés, hetente nyíló).
- A szezonális kozmetikum csak abban a szezonban szerezhető, de **erőt nem ad**.

### 3.6 Események naptára

**Heti ritmus (szerveridő)**

| Nap | Esemény |
|---|---|
| Hétfő 05:00 | Heti frissítés: lockout, Holdtölte-módosítók, heti hírmondó, céhvadászat új boss |
| Kedd és csütörtök este | Lidércjárás-gyakoriság dupla |
| Szerda | Ostrom-hívás egy sorsolt zónában (20:00) |
| Péntek | Céhvadászat-hajrá: aznap 3 próba jár 2 helyett |
| Szombat | Vásárnap (egész nap), Határvillongás (20:00) |
| Vasárnap | Pihenőnap: Rejtekek +25% Ezüst, nincs új heti tartalom |

**Éves ünnepek** (mindegyik 7-14 nap, magyar néphagyományból ihletve, saját tartalommal):

| Időszak | Ünnep | Tartalom |
|---|---|---|
| február | **Rémjárás** (télűző maszkos mulatság) | Maszkos ellenfelek a hubban, télkergető menet (Ostrom-szerű), maszk-kozmetikumok |
| március | **Kikelet** | Tojás-esemény: minden Rejtekben segítő-tojás esély ×2 |
| június 21. körül | **Szentiváni Tűz** | Tűzugrás-minijáték (a meglévő minijáték-keretből), Hamufészek-módosító, tűzvirág-kozmetikum |
| szeptember | **Szüreti Mulatság** | Szántók-esemény, Szántóbika gyakrabban, szőlő-alapanyag a Kemencéhez |
| október vége | **Halottak Hete** | A meglévő Halloween-tökös díszletre építve: kísértet-ellenfelek, lidércláng-ösvény a Suttogó Erdőben |
| december 13-tól | **Luca Széke** | 12 napos napi feladatsor ("minden nap egy darab a székhez"), a 12. napon különleges boss: Lucaboszorkány a hubban |
| minden telihold | **Holdtölte-éjszaka** | lásd 1.9 |

Az ünnepek tartalma JSON-adatfájlból töltődik (4.8), dátumhoz kötve. Így bekapcsolni vagy eltolni kódváltoztatás nélkül lehet.

---

## 4. Technikai megvalósítási terv (a meglévő kódbázisra építve)

A kiinduló projekt: `/home/benzo/Asztal/Verfarkas-A-holdkoros-falu`. Node 22.13+, **nulla npm-függőség**, `node:sqlite`, saját WebSocket (`ws-lite.js`), Phaser kliens (`public/falu/vendor/phaser.min.js`). Ezt a szabályt az RPG is megtartja: semmi új külső csomag.

### 4.1 Szerver-kliens architektúra és újrahasznosítás

A meglévő szerkezet már **mód-modulos**: a `server.js` egy `MODES` táblában tartja a játékmódokat (`MODES = { falu: require('./game-falu.js') }`), és a `modeOf(lobby)` választja ki, melyik modul kezeli a szobát. A modul ugyanazt a felületet adja (`reset`, `connect`, `defaultSettings`, `restore`, `addBot` stb.). Az RPG ide egy új modulként kerül: `MODES.rpg = require('./game-rpg.js')`. A régi vadászat és minijátékok érintetlenek maradnak.

**Modul-térkép**

| Meglévő modul | Mit ad ma | Mire használjuk az RPG-ben |
|---|---|---|
| `server.js` | HTTP, statikus fájlok (tömörítve, `packed` gyorsítótár), `/api/*`, CSP, IP-korlát, `/ws` és `/hub` WebSocket-végpont, `newLobby`/`addPlayer`, `auth({code,pid,token})` | Változatlan váz. Új: `MODES.rpg`, `/api/char/*` végpontok (karakter létrehozás, választás), a zóna-példányok a `lobbies` térképben élnek, ugyanúgy, mint a szobák. |
| `accounts.js` | `users`, `sessions`, `ledger` táblák, scrypt jelszó, `vf_sid` süti, `onChange` esemény, `boardQ` ranglista, `openEgg` | A fiók marad a belépés alapja. Új táblák ugyanebben az adatbázisban (4.5). A `ledger` mintáját minden pénzmozgásra kiterjesztjük (Ezüst, Holdkő külön oszloppal). |
| `hub.js` | A fogadó: jelenlét, mozgás 10 Hz-en (`t:'s'`), csevegés, emote, csapat (`PARTY_MAX = 12`), párosítás (`matchmake`), indítás (`play` → `startRoom` → `t:'go'`) | A **Holdkóros Falu hub** RPG-ben is ez. A `play` üzenet új módja `rpg`: a csapat egy zóna-csatornára vagy kazamata-példányra kerül. A `go` üzenet változatlan formában viszi a `code`/`pid`/`token` hármast. A csapat a hubban alakul, a zónákban megmarad. |
| `ws-lite.js` | RFC 6455, szöveges keretek, ping/pong, `MAX_PAYLOAD = 64 KB`, `MAX_BACKLOG = 1 MB` | A teljes RPG-forgalom. A 64 KB-os keretkorlát elég (egy zóna-pillanatkép 2-6 KB). A backlog-korlát véd a lassú kliens ellen. Később kiegészíthető bináris kerettel, ha a sávszélesség szűk (4.7). |
| `persist.js` | A szobák JSON-mentése 5 mp-enként, atomikus átnevezéssel, `SKIP` kulcsok, `Set`/`Map` szerializálás | A **zóna-példányok rövid állapota** (ellenfelek helyzete, élő kazamata-futás) ezzel mentődik, így egy újraindítás nem dobja ki a csapatot a kazamatából. A **karakter** nem ide kerül, hanem SQLite-ba. |
| `util.js` | `now`, `rid`, `rnd` (`crypto.randomInt`), `clamp`, `shuffle`, `cleanName` | Közös segédek. Új: egy **magos (seedelhető) álvéletlen** a kazamata-generátorhoz (a `rnd` kriptográfiai, nem ismételhető). Zsákmány-sorsoláshoz marad a `rnd`. |
| `public/falu/world.js` | Térképek és ütközés, **szerver és kliens közösen** használja | Ugyanez a minta: `public/rpg/world-rpg.js` a zónák és szobasablonok ütközéséhez. A kliens ugyanúgy jósol, ahogy a szerver ellenőriz. |
| `public/falu/items.js` | Túlélőverseny-tárgyak, UMD-minta (szerver `require`, böngésző `window.FALU_ITEMS`) | Ugyanez a minta a tárgy-, képesség- és ellenfél-definíciókhoz, de a tartalom JSON-ból töltődik (4.8). |
| `public/falu/shop.js` | Kinézet (`look`) mezői, `SLOTS`, `EGGS`, `publicLook` | A rétegezett karakter-sprite kinézet-része (4.9). A kozmetikumok megmaradnak. |
| `public/falu/art.js` | Kódból rajzolt pixelart, 16×16 csempék és karakterek | Az első grafika forrása (4.9). |
| `game-falu.js` | 20 Hz-es tick (`TICK_MS = 50`), mozgásellenőrzés (`onMove`: `MOVE_BUDGET_SEC`, `throughWall`, `fix`), látás-szűrt pillanatkép (`snapshotFor`), `broadcast`/`sendTo`, harc a túlélőversenyben | A minta az RPG zóna-ciklusához. Az `onMove` logikája szinte változatlanul átvehető. |
| `falu-bots.js` | Botok, amelyek ugyanazon a mozgás- és akcióellenőrzésen át mozognak | A minta az **ellenfél-AI-hoz** (4.4) és a terheléses teszt-botokhoz (4.10). |
| `public/falu/game.js`, `arena.js`, `fx.js`, `icons.js`, `sound.js`, `ui.js` | Phaser-jelenet, hálózat, harc-rajzolás (szívek, táska, nyilak), effektek, saját pixel-ikonok, hangok | Az RPG-kliens kiindulópontja. Az `arena.js` közelharc- és nyílkezelése az RPG harc első változata. Az `icons.js` marad az egyetlen ikonkészlet (emoji nincs). |
| `tests/falu-sim.js` | `FakeWS`, hálózat nélküli szimulációs teszt | `tests/rpg-sim.js` ugyanezzel a mintával (4.10). |

**Új fájlok (terv)**
- `game-rpg.js` – a mód belépési pontja (zóna-ciklus, üzenetek).
- `rpg/zone.js` – zóna-példány: entitások, rács, tick.
- `rpg/combat.js` – képességek, találat, sebzés (a karakter-rész képleteivel).
- `rpg/ai.js` – ellenfél-viselkedés.
- `rpg/dungeon-gen.js` – szoba-sablonokból elrendezés (1.2).
- `rpg/loot.js` – zsákmánytáblák.
- `rpg/quests.js` – küldetés-állapotgép.
- `rpg/store.js` – SQLite-réteg a karakterhez (az `accounts.js` adatbázisát használja).
- `rpg/content.js` – JSON-betöltés és -ellenőrzés.
- `public/rpg/*.js` – kliens.
- `data/rpg/**/*.json` – tartalom.

### 4.2 Tick-ciklus és hálózati protokoll

**Ciklus (zónánként):**
- **Szimuláció: 20 Hz** (50 ms, a meglévő `TICK_MS`). Ebben: bejövő parancsok feldolgozása, mozgás, képességek, lövedékek, sebzés, halál, zsákmány.
- **AI: 5 Hz** (minden 4. tick). Az ellenfél döntése ritkább, a mozgása 20 Hz-es.
- **Pillanatkép: 10 Hz** (minden 2. tick), mint a hub 100 ms-es küldése. Csak a változott entitások.
- **Mentés:** a karakter "piszkos" állapota 30 mp-enként és zónaváltáskor, kilépéskor, ritka eseménynél (Legendás vagy jobb tárgy, Holdkő, kereskedés) **azonnal**.

Egy szerverfolyamat egy `setInterval` hurkot futtat minden zóna-példányra (a `game-falu.js` végén lévő hurok mintájára), de a zóna-példányok saját tick-számlálót kapnak, hogy később szálakra szedhetők legyenek (4.7).

**Üzenetek** (JSON, `t` kulccsal, ahogy a meglévő protokollban; rövid kulcsnevek a sávszélesség miatt)

Kliens → szerver:

| `t` | Mezők | Jelentés |
|---|---|---|
| `mv` | `x, y, d, m, q` | Mozgás (a meglévő `onMove` szerint), `q` = sorszám |
| `cast` | `s, ax, ay, q` | Képesség (`s` = rekesz 1-6), célzási pont |
| `use` | `i` | Tárgy használata (ital, étel) |
| `pick` | `id` | Zsákmány felvétele |
| `talk` | `npc, opt` | Párbeszéd, választás |
| `quest` | `op, id` | Elfogadás, leadás, elvetés |
| `inv` | `op, from, to` | Felszerelés, áthelyezés |
| `trade` | `op, …` | Kereskedés (a gazdaság-rész szabályai) |
| `zone` | `to` | Átjárás kérése (portál előtt állva) |
| `say`, `emote`, `party` | mint ma | Csevegés, emote, csapat |

Szerver → kliens:

| `t` | Jelentés |
|---|---|
| `hello` | Belépés: karakter, zóna-azonosító, térkép-kulcs, közeli entitások teljes listája |
| `s` | Pillanatkép: `[[id, x, y, d, állapot, ÉE%], …]` csak a látótávon belülről, csak változás |
| `spawn` / `gone` | Entitás belépett / kilépett a látótérből |
| `hit` | Találat: `src, dst, dmg, krit, elem` (a kliens ebből rajzol számot és effektet) |
| `cast` | Más képességének indulása (animációhoz és jelzéshez, pl. boss-figyelmeztető kör) |
| `me` | Saját állapot: ÉE, erőforrás, újratöltések, buffok |
| `loot` | Zsákmány a földön (csak annak, akinek jár) |
| `inv` | Táska változása |
| `quest` | Küldetés-állapot |
| `fix` | Helyzet-javítás (a meglévő mintával) |
| `zone` | Zónaváltás: új `code/pid/token`, térkép-kulcs |
| `phase` | Boss-fázisváltás |
| `toast`, `fx` | Mint ma |

A kliens a saját mozgását azonnal mutatja (jóslás), a szerver `fix`-szel javít. A többi entitást a kliens két pillanatkép között **100 ms késleltetéssel interpolálja**.

### 4.3 Zóna-kezelés és átjárás

- **Zóna-példány = egy `lobby`-szerű objektum** a `lobbies` térképben, `mode: 'rpg'`, saját `g` állapottal (entitások, rács). A szobakód-rendszer (`CODE_ALPHABET`, `newCode`) a példány-azonosítót adja.
- **Csatornák**: egy zónából annyi példány fut, ahány kell. Új játékos a legtelibb, de **32 főnél kevesebbet** számláló csatornára kerül. 40 fő a kemény plafon. A csapattagok mindig ugyanarra a csatornára kerülnek (ha kell, a csatorna 40 fölé mehet legfeljebb 44-ig).
- **Üres csatorna** 5 perc után leáll, ha van másik csatorna ugyanebből a zónából.
- **Kazamata-példány**: a csapat belépésekor jön létre a 1.2-es generátorral, a csapat kilépése után 10 perccel bomlik le. A hub `PARTY_MAX = 12` korlátja a kazamatára 5 főre szűkül.
- **Átjárás** (zóna széle vagy portál):
  1. A kliens `zone` kérést küld, a szerver ellenőrzi: a portál közelében áll-e, nincs-e harcban (5 mp-en belül sebzés), teljesíti-e a szintkaput.
  2. A szerver a karaktert **elmenti** (SQLite, egy tranzakcióban), kiveszi a régi példányból.
  3. A célzóna csatornáján `addPlayer` új `pid/token` párt ad. A kliens `zone` üzenetet kap, és ugyanazzal a `/ws?code=&pid=&token=` útvonallal újracsatlakozik (a meglévő `auth` ezt már kezeli).
  4. A kliens közben a "töltés" képernyőn betölti az új térképet (JSON).
- **Visszatérés a hubba**: a hub saját WebSocket-végponton fut (`/hub`). A faluba lépés a `/ws` bontása és a `/hub` újranyitása. A hub csak a karakter megjelenését és szintjét mutatja, harc ott nincs (biztonságos zóna).

### 4.4 AI és ellenfél-szimuláció a szerveren

- Minden ellenfél egy **állapotgép**: `pihen → őrjárat → észlel → üldöz → támad → visszatér`. A `visszatér` állapotban teljesen gyógyul, ha a kiindulóponttól 30 mezőnél messzebb vitték (a kiráncigálás ellen, A rész 4.8).
- **Észlelés**: látótáv és látóvonal (a meglévő `throughWall` ütközés-ellenőrzés újrahasznosítva). Zajra (képesség-hang) nagyobb távolságból is felfigyel, ahogy a `game-falu.js` `noise()` függvénye ma a játékosoknál.
- **Útkeresés**: A* a csemperácson, de **zónánként gyorsítótárazott** távolságmezővel a gyakori célpontokhoz (kiindulópont, portál). Egy tick alatt legfeljebb 20 útkeresés fut, a többi a következő tickre vár.
- **Viselkedés-adatból**: az ellenfél képességeit és fázisait JSON írja le (4.8): `{ "ha": "ee<60", "akkor": "fazis2" }`, `{ "jel": "kor", "sugar": 3, "kesleltetes": 1500, "hatas": "seb:40" }`. Új boss így nagyrészt adat, nem kód.
- **Csak az fut, ami számít**: az a csoport, amelynek 24 mezőn belül nincs játékos, "alszik" (nem kap AI-tickot). Ez a zóna-terhelés nagy részét megfogja.
- **Ugyanazon a szabályon**: az ellenfél sebzése és mozgása ugyanazon a `combat.js` és ütközés-ellenőrzésen megy át, mint a játékosé. A `falu-bots.js` elve ("nem csalnak, csak azt látják, amit egy ember") itt is áll.

### 4.5 Mentés és adatbázis-táblák (vázlat)

Az RPG-táblák ugyanabba a `verfarkas.db`-be kerülnek, amit az `accounts.js` nyit (WAL-mód, idegen kulcsok bekapcsolva). Az új oszlopok bevezetése ugyanúgy megy, mint ma (`PRAGMA table_info` + `ALTER TABLE`), így a régi adatbázis is működik.

```sql
CREATE TABLE characters (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  class     TEXT NOT NULL,            -- vasgyam | hajnalvadasz | garaboncias | taltos | arnyjaro | holdkoros
  level     INTEGER NOT NULL DEFAULT 1,
  xp        INTEGER NOT NULL DEFAULT 0,
  moon_lvl  INTEGER NOT NULL DEFAULT 0,  -- Holdszint
  silver    INTEGER NOT NULL DEFAULT 0,
  moonstone INTEGER NOT NULL DEFAULT 0,
  zone      TEXT NOT NULL DEFAULT 'falu',
  x REAL, y REAL,
  stats     TEXT NOT NULL DEFAULT '{}',   -- képességpontok, képességfa (karakter-rész)
  flags     TEXT NOT NULL DEFAULT '{}',   -- küldetés-döntések, Hold-mérleg, címek
  rep       TEXT NOT NULL DEFAULT '{}',   -- frakció-hírnév
  look      TEXT NOT NULL DEFAULT '{}',
  created   INTEGER NOT NULL, seen INTEGER NOT NULL
);
CREATE TABLE items (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  owner     INTEGER REFERENCES characters(id) ON DELETE CASCADE,
  base      TEXT NOT NULL,        -- alaptárgy kulcs a JSON-ból
  rarity    INTEGER NOT NULL,     -- 1 Kopott … 7 Holdkeltette
  ilvl      INTEGER NOT NULL,     -- TSZ
  affixes   TEXT NOT NULL DEFAULT '[]',
  slot      TEXT,                 -- felvett rekesz vagy NULL (táska)
  bag_pos   INTEGER,
  bound     INTEGER NOT NULL DEFAULT 0,
  origin    TEXT NOT NULL,        -- pl. 'dung:rozsgodor:proba:run123' (nyomon követés)
  created   INTEGER NOT NULL
);
CREATE INDEX items_owner ON items(owner);
CREATE TABLE quests (
  char_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  quest   TEXT NOT NULL,
  state   TEXT NOT NULL,          -- aktiv | kesz | leadva | bukott
  step    INTEGER NOT NULL DEFAULT 0,
  data    TEXT NOT NULL DEFAULT '{}',  -- vállalt nehezítések, nyomok, mag
  updated INTEGER NOT NULL,
  PRIMARY KEY (char_id, quest)
);
CREATE TABLE lockouts (char_id INTEGER, dungeon TEXT, tier TEXT, week INTEGER, PRIMARY KEY (char_id, dungeon, tier, week));
CREATE TABLE runs (id TEXT PRIMARY KEY, kind TEXT, dungeon TEXT, tier TEXT, level INTEGER,
  party TEXT, started INTEGER, ended INTEGER, result TEXT, season INTEGER, checks TEXT);
CREATE TABLE guilds (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE, tag TEXT UNIQUE,
  bank INTEGER NOT NULL DEFAULT 0, hall TEXT NOT NULL DEFAULT '{}', rating INTEGER NOT NULL DEFAULT 1000, created INTEGER);
CREATE TABLE guild_members (guild_id INTEGER REFERENCES guilds(id) ON DELETE CASCADE,
  char_id INTEGER UNIQUE REFERENCES characters(id) ON DELETE CASCADE, rank INTEGER, points INTEGER DEFAULT 0, joined INTEGER);
CREATE TABLE guild_log (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER, char_id INTEGER, kind TEXT, data TEXT, at INTEGER);
CREATE TABLE helpers (id INTEGER PRIMARY KEY AUTOINCREMENT, char_id INTEGER REFERENCES characters(id) ON DELETE CASCADE,
  kind TEXT, level INTEGER DEFAULT 1, xp INTEGER DEFAULT 0, skin INTEGER DEFAULT 0, mood_until INTEGER DEFAULT 0, active INTEGER DEFAULT 0);
CREATE TABLE porta (char_id INTEGER PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  layout TEXT NOT NULL DEFAULT '[]',    -- épületek helye és szintje
  queue  TEXT NOT NULL DEFAULT '[]');   -- építési sorok, kész-időpont
CREATE TABLE cur_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, char_id INTEGER, cur TEXT, delta INTEGER, reason TEXT, at INTEGER);
```

Szabályok:
- **Minden pénzmozgás** egy tranzakcióban a `cur_ledger` sorral együtt (a meglévő `ledger` mintája). Egyenleg-ellenőrzés: a napi karbantartás összeveti az egyenleget a napló összegével.
- **Kereskedés és tárgyátadás**: `BEGIN IMMEDIATE` tranzakció, a tárgy `owner` mezője egy lépésben vált. Tárgy soha nem másolódik, csak gazdát cserél. Így nincs duplikálás.
- **Zónaváltás és kilépés**: kötelező mentés. Összeomláskor legfeljebb a 30 mp-es ablak vész el, de a ritka események azonnal mentődnek, tehát értékes tárgy nem.

### 4.6 Csalás-megelőzés

- **A szerver dönt mindenről** (a mai `game-falu.js` elve: "a kliens csak gombnyomást küld"). Találat, sebzés, zsákmány, XP, pénz a szerveren keletkezik.
- **Mozgás**: a meglévő `onMove`-költségvetés (`MOVE_BUDGET_SEC`, sebesség × idő), `throughWall`, `fix`. Hátralökés-sorszám (`kbSeq`) a késve érkező mozgás eldobására.
- **Képesség**: újratöltés, erőforrás, hatótáv, látóvonal ellenőrzése. A célzási pontot a szerver a hatótávra vágja.
- **Késés-kompenzáció korláttal**: a szerver 1 mp-es pozíció-előzményt tart minden entitásról, és a találatot a játékos becsült késésével **legfeljebb 150 ms-ot** visszatekerve számolja. Ennél nagyobb késést nem kompenzál (különben a késleltetés előny lenne).
- **Üzenetkorlát**: a meglévő `MAX_MSG_PER_SEC` minta (hub 30, játék 40). Túllépésnél bontás `1008` kóddal. A `cast` üzenetre külön korlát: 12/mp.
- **Látás-szűrés**: a kliens csak azt kapja meg, amit lát (a `snapshotFor` elve). Rejtett láda, lopakodó Árnyjáró, csapda helye nem megy ki, amíg nem látható.
- **Zsákmány**: kriptográfiai véletlen (`util.rnd`). A tárgy `origin` mezője megmondja, honnan jött; a futás `runs` sora igazolja.
- **Gyanú-jelzők**: XP vagy Ezüst óránként a szimulált plafon kétszerese fölött; Holdtorony-emelet a lehetséges minimum idő alatt; azonos IP-ről több fiók ugyanabban a kereskedési láncban. Ezek **jelzést** adnak a moderátornak, nem automatikus tiltást.
- **Fiókvédelem**: a meglévő belépés-korlát (10 hiba → 5 perc szünet), regisztráció-korlát (`REG_PER_HOUR`), `TRUST_PROXY` mellett az `X-Forwarded-For` kezelése, CSP fejlécek.

### 4.7 Teljesítmény és méretezés

**Célérték:** zónánként 20-40 játékos (alapok), csatornánként legfeljebb 40.

**Becsült terhelés egy 40 fős zóna-csatornán:**
- Entitások: 40 játékos + kb. 150 ellenfél (ebből aktív kb. 50) + lövedékek (csúcson 60).
- Tick (20 Hz): mozgás, ütközés egy 8×8 mezős **rács-cellákra** bontott térben. Egy tick célideje **≤ 2 ms** egy átlagos szerver-magon. Így egy Node-szál kb. 10 csatornát bír (20 ms/tick tartalékkal).
- Pillanatkép (10 Hz): látótávon belül átlag 30 entitás × kb. 30 bájt JSON ≈ 0,9 KB → **kb. 9 KB/s játékosonként**, csúcson 20 KB/s (boss-harc, sok lövedék). Egy 40 fős csatorna kb. 0,4-0,8 MB/s kimenő.
- A pillanatkép **csak változást** küld, és egész számokra kerekít (a hub `Math.round` mintája).

**Otthoni szerver (192.168.0.50) korlátai:** a szűk keresztmetszet a feltöltési sávszélesség, nem a processzor. Egy 50 Mbit/s-os feltöltésnél (kb. 6 MB/s) a reális plafon **kb. 300-400 egyidejű játékos**. Ennél többhöz bérelt szerver kell (6. fejezet).

**Méretezés lépései:**
1. Egy folyamat, egy szál: az 1-6. mérföldkőig elég (néhány tucat játékos).
2. **`worker_threads`** (beépített Node-modul, nincs függőség): a zóna-csatornák munkaszálakra oszlanak, a fő szál a HTTP-t, a hubot és a WebSocket-forgalmat viszi, és üzenettel továbbít. Az SQLite-írás a fő szálon marad, sorban.
3. Több gép: zónánként külön folyamat, egy előtét-átjáró (gateway) irányít. Ez csak akkor kell, ha a szálas változat 8 magon is kevés.
4. Ha a sávszélesség szűk: bináris keret a `ws-lite.js`-ben (ma csak szövegest tud), delta-kódolt pillanatkép. Ezt mérés előzi meg, nem előre építjük.

### 4.8 Tartalom-adatformátum (JSON)

Minden tartalom a `data/rpg/` alatt, fájlonként egy típus. Induláskor a `rpg/content.js` betölti, ellenőrzi (kötelező mezők, hivatkozások léteznek-e, számok tartományban), és hiba esetén a szerver **nem indul el** (a `server.js` `selfCheck` szellemében). A kliens ugyanezeket a fájlokat kapja (tömörítve, a meglévő statikus kiszolgálóval).

```
data/rpg/
  zones/kodos-hatar.json        térkép-kulcs, szintsáv, ellenfél-készlet, portálok, NPC-k
  enemies/kodmano.json          stat-alap, viselkedés, képességek
  bosses/kodanya.json           fázisok, jelek, mechanikák
  dungeons/hatarko-ureg.json    sablon-készlet, fokozatok, zsákmány-tábla
  rooms/barlang-k-01.json       szoba-sablon (rács, ajtók, pontok)
  items/bases.json              alaptárgyak
  loot/hatarko-ureg.json        esési táblák
  quests/kinek-a-hatarkove.json küldetés-állapotgép
  events/szentivani-tuz.json    dátum, módosítók, jutalmak
```

Példa (boss, rövidítve):

```json
{
  "id": "kodanya",
  "nev": "Ködanya",
  "szint": 6,
  "ee": 4200,
  "fazisok": [
    { "tol": 100, "ig": 60, "kepessegek": ["legyintes"] },
    { "tol": 60, "ig": 25, "belepes": ["kod:latas=0.5", "idez:kodmasolat*3"], "kepessegek": ["legyintes", "masolat-csere"] },
    { "tol": 25, "ig": 0, "belepes": ["szukulo-kor:4000"], "kepessegek": ["legyintes"] }
  ],
  "kepessegdef": {
    "legyintes": { "jel": "kup", "szog": 90, "hossz": 3, "kesleltetes": 1000, "hatas": "seb:fizikai:1.0", "ujra": 4000 }
  },
  "fokozatok": { "proba": { "idez:kodmasolat": 4 } }
}
```

A szoba-sablon példája:

```json
{ "id": "barlang-k-01", "meret": [16, 12], "szerep": ["harc", "folyoso"],
  "ajtok": [{ "oldal": "NY", "pos": 5 }, { "oldal": "K", "pos": 6 }],
  "pontok": [{ "x": 7, "y": 4, "cimke": "kozelharc" }, { "x": 12, "y": 8, "cimke": "tav" }],
  "racs": "…16×12 karakteres csempe-kód sorok…" }
```

### 4.9 A grafika cserélhetősége (rétegezett sprite-rendszer)

- **Logikai méret**: a szerver mezőkben és képpontokban számol, a mező 32 px (az alapok 24-32 px sávján belül). A mai `art.js` 16×16-os rajzai 2-szeres nagyítással szolgálnak az első változatban, később natív 32 px-es csomag váltja.
- **Rétegek** (alulról felfelé, irányonként a sorrend változhat, pl. hátulnézetben a fegyver kerül alá): árnyék → test (bőrszín) → nadrág → lábbeli → törzspáncél → kézvédő → váll → fej (haj, majd sisak) → főkéz-fegyver → mellékkéz (pajzs, könyv) → effekt (Holdkeltette fény, buff).
- **Animációk**: járás (4 irány × 4 kocka), támadás (4 × 3), varázslás (4 × 3), sérülés, halál. Minden réteg ugyanazt a kocka-rácsot követi, ezért bármelyik páncél bármelyik testen működik.
- **Grafika-csomag (manifest)**: `public/rpg/packs/<csomag>/pack.json` mondja meg, melyik kulcshoz melyik kép tartozik. Ha egy kulcs hiányzik, a kódból rajzolt tartalék jön (`art.js`). Így a csomag fokozatosan cserélhető, és sosem lesz "üres" karakter.
- **Atlasz**: a kliens induláskor a rétegeket egyetlen vászon-atlaszba rajzolja (Phaser textúra), és a karakter-kombinációkat gyorsítótárazza (kinézet-hash → textúra), hogy 40 különböző karakter se lassítson.
- A meglévő `shop.js` `look` mezői (kalap, ing, nadrág, cipő…) a kozmetikai réteget adják, ami a páncél fölé "takarhat" (látszat-felszerelés).

### 4.10 Tesztelés

- **Szimulációs tesztek** a `tests/falu-sim.js` mintájára: `tests/rpg-sim.js` a `server.js`-t `require`-ral behúzva, `FakeWS` kapcsolatokkal, hálózat nélkül. Esetek: belépés, mozgás-javítás falnál, képesség-újratöltés, sebzés és halál, zsákmány csak a jogosultnak, zónaváltás mentéssel, kazamata-lockout, kereskedés duplikálás nélkül.
- **Generátor-tesztek**: 10 000 mag minden kazamatára: minden szoba elérhető, a boss távolsága ≥ 6, nincs illesztési hiba. Gyorsan fut, mert a magos véletlen ismételhető.
- **Egyensúly-szimuláció** (`tests/rpg-balance.js`): virtuális karakterek osztályonként, szintenként ellenfelek ellen. Kimenet: ölési idő (TTK), halálozási arány, XP/óra, Ezüst/óra. Hibát jelez, ha egy osztály TTK-ja 20%-kal eltér az átlagtól, vagy ha a 2.5-ös célidők 15%-nál jobban elcsúsznak.
- **Terheléses teszt**: 40 bot egy csatornán (a `falu-bots.js` mintájára, ugyanazon a mozgás-ellenőrzésen át), 10 csatorna egyszerre. Mérés: tick-idő (cél ≤ 2 ms átlag, ≤ 8 ms 99. percentilis), kimenő bájt/mp.
- **Tartalom-ellenőrzés**: a `content.js` ellenőrzője a CI-ben is fut (`npm test`).
- **A meglévő tesztek** (`npm test`: `falu-sim.js`, `accounts-sim.js`) minden mérföldkőnél zöldek maradnak: az RPG nem törheti el a vadászatot.

---

## 5. Megvalósítási sorrend: 14 mérföldkő

**Munkaigény-egység:** *munkahét* = kb. 20 óra fókuszált munka (egy fejlesztő, hobbi-tempó, AI-segítséggel). Az összes becslés kb. 80 munkahét, vagyis hobbi-tempóban kb. másfél év. A kockázatos pontokon 25% tartalék javasolt.

**Közös "kész" feltétel minden mérföldkőnél:** `npm test` zöld (a régi tesztek is), a tartalom-ellenőrző hibátlan, a holdkorosfalu.hu-n a vadászat és a minijátékok ugyanúgy működnek, és a mérföldkő funkciója egy kapcsolóval (`RPG=1`, a meglévő `FALU_VILLAGE=1` mintájára) ki-be kapcsolható.

**1. Függőleges szelet**
- Cél: bebizonyítani, hogy a valós idejű RPG működik a meglévő vázon.
- Szállítandó: a hubban egy "Határkapu" portál; `game-rpg.js` egy csatornával; a Ködös Határ zóna kicsiben (egy térkép, 3 ellenfél-típus); a Vasgyám 4 képességgel; tárgy-esés 4 ritkaságban (Kopott-Remek), táska és felvétel; a Határkő-üreg Ösvény-fokozata a generátor egyszerű változatával (5 szoba) és a Ködanya 3 fázisa; karakter-mentés SQLite-ba.
- Kockázat: a harc "érzése" (késés, találatjelzés) gyenge lehet a 20 Hz-es szerveren.
- Kész, ha: 3 tesztelő a hubból belép, 20 perc alatt eljut a Ködanyáig, legyőzi, a tárgy újraindítás után is a táskában van, és a tesztelők a harcot legalább "rendben"-re értékelik.
- Munkaigény: 6 munkahét.

**2. Karakter és tárgyrendszer**
- Cél: a végleges adatmodell, hogy később ne kelljen átírni.
- Szállítandó: `characters`, `items`, `cur_ledger` táblák; karakter-létrehozás és -választás (fiókonként több karakter); mind a 7 ritkaság, tulajdonság-sorsolás (a tárgy-rész szabályai szerint); felszerelés-rekeszek; Ezüst és Holdkő naplózva.
- Kockázat: a tárgy-rész és a karakter-rész képletei még változnak.
- Kész, ha: a duplikálás-teszt (két egyidejű kereskedés ugyanazzal a tárggyal) sosem hoz létre két példányt, és a napló-egyenleg ellenőrzés hibátlan 10 000 szimulált tranzakción.
- Munkaigény: 4 munkahét.

**3. Mind a hat osztály**
- Cél: minden osztály játszható alapképességekkel.
- Szállítandó: Hajnalvadász, Garabonciás, Táltos, Árnyjáró, Holdkóros alapkészlete (osztályonként 6 képesség), erőforrás-rendszerek, késés-kompenzáció lövedékekre.
- Kockázat: egyensúly és túl sok munka egyszerre.
- Kész, ha: az egyensúly-szimuláció (4.10) szerint az osztályok ölési ideje 20%-on belül van egymáshoz képest az 1-6. szinten.
- Munkaigény: 6 munkahét.

**4. Tartalom-csővezeték**
- Cél: a tartalom adat legyen, ne kód.
- Szállítandó: `rpg/content.js` betöltő és ellenőrző, boss-leíró formátum (fázis, jel, mechanika), teljes kazamata-generátor (mellékágak, szobaszerepek, ellenőrzés, tartalék), szoba-sablon szerkesztési útmutató.
- Kockázat: a boss-leíró nyelv vagy túl gyenge, vagy túl bonyolult lesz.
- Kész, ha: a Ködanya teljesen JSON-ból fut, a generátor-teszt 10 000 magon hibátlan, és egy új Rejtek kódírás nélkül, csak adatfájlokkal hozzáadható.
- Munkaigény: 4 munkahét.

**5. Suttogó Erdő és Elátkozott Szántók, küldetések**
- Cél: az első valódi haladási ív (SZ 1-18).
- Szállítandó: Suttogó Erdő és Elátkozott Szántók, Odvaskirály és Rozsgödör kazamata, a Borpince (oktató), küldetés-állapotgép a 8 típusból 4-gyel (főtörténet, dilemma, nyomozás, tabu), 3 mintaküldetés (2.3: 1., 2., 3.).
- Kockázat: a nyomozás-küldetés logikája (mag alapján igazság) hibás lehet.
- Kész, ha: egy új tesztelő segítség nélkül eljut 18. szintig, és a 2.5-ös célidők a szimulációban 15%-on belül vannak.
- Munkaigény: 7 munkahét.

**6. Csapat, csatornák, terhelés**
- Cél: több játékos stabilan.
- Szállítandó: csatorna-rendszer (32/40 fős küszöb), csapat átvitele a hubból, csapatkereső a Mélyutakhoz, létszám-skálázás, interpoláció a kliensen, terheléses teszt botokkal.
- Kockázat: a sávszélesség az otthoni szerveren.
- Kész, ha: 40 bot + 5 ember egy csatornán, a tick-idő átlaga ≤ 2 ms, 99. percentilise ≤ 8 ms, és a kimenő forgalom ≤ 20 KB/s játékosonként.
- Munkaigény: 4 munkahét.

**7. Sóhajtó Mocsár és Kísértő Bánya, frakciók, napi tábla**
- Cél: SZ 18-30, és a napi visszatérés oka.
- Szállítandó: Sóhajtó Mocsár és Kísértő Bánya, két kazamata, négy frakció hírnévvel és boltokkal, Rejtekek mindhárom eddigi zónában, napi tábla, Próba fokozat, kíséret- és alku-küldetés.
- Kockázat: a tartalomgyártás (térképek, ellenfelek) lassabb a vártnál.
- Kész, ha: a napi tábla 7 napig hibátlanul frissül, és a Próba-fokozat mind az öt eddigi kazamatában működik.
- Munkaigény: 7 munkahét.

**8. Segítők és porta**
- Cél: hosszú távú, személyes cél a harcon kívül.
- Szállítandó: segítő-tojás, keltetés, 4 szerep, fejlődés, erőkorlát; a porta példányos falurésze, 10 épület, építési sorok, megszakítás-visszatérítés.
- Kockázat: a porta térbeli építése bonyolult felület mobilon (a meglévő `mobile.js` és `mobile.css` bővítése kell).
- Kész, ha: a segítő hozzájárulása a szimulációban sosem lépi túl a 8%-ot, és egy porta 5 épülettel újraindítás után is helyreáll.
- Munkaigény: 5 munkahét.

**9. Céh és az első világ-bossok**
- Cél: közösségi kötődés.
- Szállítandó: céhalapítás, rangok, kassza és szavazás, céhnapló, Céhház, heti céhvadászat (megmaradó ÉE), Szántóbika és Ércevő Sárkánykígyó világ-boss, hozzájárulás szerinti zsákmány.
- Kockázat: a világ-boss 40 fővel túlterheli a csatornát.
- Kész, ha: egy 30 fős teszt-világ-boss lefut, a tick-idő 99. percentilise ≤ 10 ms, és minden jogosult kapott ládát.
- Munkaigény: 5 munkahét.

**10. Hollókő Vára és Fagyos Hegyvidék, Ostrom**
- Cél: SZ 30-46.
- Szállítandó: Hollókő Vára és Fagyos Hegyvidék, Hollóbörtön és Jégcsarnok, Ostrom-típus, zóna-ügy küldetések, Garabonc-Sárkány, kísértés-küldetések.
- Kockázat: a négyfázisú bossok (Várúr) mechanikái nehezen olvashatók.
- Kész, ha: mind a két új boss Ösvényen és Próbán is legyőzhető 1, 3 és 5 fővel, és a tesztelők a jelzéseket "érthetőnek" értékelik.
- Munkaigény: 7 munkahét.

**11. Tűzmadár Pusztája, Holdkapu és a történet vége**
- Cél: SZ 46-60, a főtörténet lezárása.
- Szállítandó: Tűzmadár Pusztája és Holdkapu, Hamufészek és Ezüstküszöb Szentélye, Hold-mérleg és a három végkifejlet, a többi mintaküldetés.
- Kockázat: a Hold-mérleg korábbi döntései hibásan összegződnek (régi karaktereknél hiányzó jelzők).
- Kész, ha: mindhárom végkifejlet tesztkarakterrel elérhető, és egy migrációs teszt a régi karakterek hiányzó jelzőit alapértékre állítja.
- Munkaigény: 8 munkahét.

**12. Végjáték**
- Cél: legyen mit tenni a 60. szint után.
- Szállítandó: Rémálom és Holdtölte fokozat (módosítók, Holdpecsét, időzítő), Holdtorony (képletek, ellenőrzőpontok, toronyáldás), Holdfaló, heti zárak, Holdszintek (a karakter-rész szerint), Holdkeltette tárgyak, szerencse-korrekció.
- Kockázat: a végjáték túl gyorsan "kiégethető" vagy túl nehéz.
- Kész, ha: a szimulációban egy rendszeres játékos a 1.6-os torony-képletekkel a 4. hét végére a 24-36. emeletre ér, és a Holdkő-forrás a gazdaság-rész heti plafonján belül marad.
- Munkaigény: 6 munkahét.

**13. Verseny és naptár**
- Cél: hosszú távú ritmus.
- Szállítandó: Határvillongás céhharc (szerepek, zászlók, értékszám), ranglisták sávokkal, 10 hetes szezon-motor, heti ritmus, éves ünnepek JSON-ból, Holdtölte-éjszaka a valós holdfázisból.
- Kockázat: a céhharc kevés céh mellett nem talál párt.
- Kész, ha: egy teljes szezon gyorsított szimulációja (1 nap = 1 hét) hibátlanul nulláz és jutalmaz, és a céhharc 4 teszt-céhvel lefut.
- Munkaigény: 5 munkahét.

**14. Méretezés, grafika-csomag, indulás**
- Cél: nyilvános béta.
- Szállítandó: `worker_threads` zóna-szálak, az első natív 32 px-es grafika-csomag (legalább a karakter-rétegek és két zóna), moderátori eszközök (gyanú-jelzők, némítás, tiltás, napló), adatbázis-mentési rend, nyílt béta a holdkorosfalu.hu-n.
- Kockázat: a szálakra bontás új hibákat hoz (állapot két szál között).
- Kész, ha: 200 bot 6 zónában 24 órán át fut összeomlás nélkül, a mentés-visszaállítás próbája sikeres, és a béta első hetében nincs adatvesztés.
- Munkaigény: 6 munkahét.

---

## 6. Nyitott kérdések a tervezőnek

Ezekről érdemes dönteni, mielőtt az adott mérföldkő elindul. Zárójelben: melyik mérföldkőnél válik sürgőssé.

1. **Üzleti modell (M2).** Ingyenes marad a játék, mint ma a vadászat? Vagy legyen egyszeri támogatói csomag, havi előfizetés, esetleg csak önkéntes adomány? Ez határozza meg, mennyi szerverre futja.
2. **Fizetős elemek határa (M2).** Ha lesz fizetős rész, csak kozmetikum legyen (kinézet, segítő-bőr, porta-dísz)? A javaslatom: soha ne lehessen pénzért Holdkőt, erőt vagy időgyorsítást venni (a porta építése sem gyorsítható, 3.2). Egyetértesz?
3. **A meglévő arany és vásárlások sorsa (M2).** A fiókoknak ma aranyuk és megvett kozmetikumaik vannak (`users.gold`, `owned`). Az arany átváltódjon Ezüstre (és milyen arányban), maradjon külön a vadászathoz, vagy kapjanak a régi játékosok egyszeri ajándékot?
4. **PvP-szabályok (M9).** Csak a céhharcban és esetleg egy külön arénában legyen PvP, vagy a nyílt zónákban is (pl. a Holdkapuban, beleegyezéssel, "holdkóros" jelzéssel)? A nyílt PvP sok új játékost elriaszt, de feszültséget ad.
5. **Kereskedés (M2).** Szabad játékosok közti kereskedés legyen, árverési ház, vagy csak korlátozott (pl. a Legendás tárgyak kötöttek)? A gazdaság-rész ehhez igazodik.
6. **A grafika forrása (M14).** Maradjon a kódból rajzolt pixelart (`art.js`), legyen fizetett vagy rendelt grafikus, vagy nyílt licencű csomag (melyik licenc fogadható el)? Ez költség és idő kérdése, és a 4.9-es csomag-rendszer bármelyiket elbírja.
7. **Szerver-kapacitás (M6).** Meddig marad az otthoni szerver (192.168.0.50)? Kb. 300-400 egyidejű játékos fölött a feltöltési sáv elfogy. Mekkora havi költség fér bele egy bérelt szerverbe, és mikor költözzünk?
8. **Moderáció (M9).** Ki moderál (csevegés, nevek, csalók)? Kell-e szótár-alapú szűrés, jelentés-gomb, ideiglenes némítás? Hány moderátor kell, és ők kapnak-e eszközt a játékban (4.6 gyanú-jelzők)?
9. **Életkor és adatvédelem (M2).** A játékot gyerekek is játsszák? Ha igen, a csevegés legyen alapból korlátozott, és kell-e szülői beleegyezés? Milyen adatot tárolunk, és hogyan törölhető a fiók (a mai `/api/delete` kiterjesztése)?
10. **Mobil (M8).** A mai játék mobilon is megy (`mobile.js`). A valós idejű, képesség-alapú harc érintőképernyőn nehéz. Legyen-e teljes értékű mobilváltozat (virtuális bot és gombok), vagy csak "hub és porta" mobilon?
11. **Egy karakter vagy több (M2).** Hány karakter lehet fiókonként (javaslat: 3, később bővíthető)? A Holdszintek és a porta karakterhez vagy fiókhoz kötődjenek?
12. **Halálbüntetés (M1).** Mi történjen halálkor? Javaslat: újraéledés a legutóbbi pihenőnél, kis tartósságvesztés, a kazamatában a csapat legalább egy tagjának életben kell maradnia. Kemény mód (végleges halál) legyen külön választható?
13. **A vadászat-mód kapcsolata (M1).** A vérfarkas-vadászat és a minijátékok megmaradnak külön módnak. Adjon-e az RPG-nek jutalmat (pl. kozmetikumot, Ezüstöt naponta korlátozva), vagy maradjon teljesen külön?
14. **Szezonok hossza (M13).** A javasolt 10 hét kevés vagy sok a közösség méretéhez? Kis közösségnél a hosszabb szezon jobb, mert a ranglista nem ürül ki.
15. **Nyelv (M14).** Csak magyar legyen, vagy készüljön fel a kód a fordításra (szövegek külön JSON-ban)? Utólag a fordíthatóság sokkal drágább.
