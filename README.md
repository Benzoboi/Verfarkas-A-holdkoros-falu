# 🐺 Vérfarkas: A holdkóros falu

Böngészőben futó, **szobakódos multiplayer Vérfarkas**. Több éjszakán át tartó hajtóvadászat:
a falka minden éjjel megöl valakit, nappal a falu keresi a tettest, és addig megy, míg az
egyik oldal el nem fogy. Mindenki a saját telefonján látja a szerepét, az app vezeti végig
az éjszakát a helyes ébresztési sorrendben, és kiértékeli a győzelmet.

**3–18 játékos** · 7 fő fölött az igazi · egy játék 30–60 perc · **17 szerep**

**Nem kell semmit telepíteni** — nincs egyetlen npm függősége sem, csak Node.js kell.

---

## Indítás

```
node server.js
```

vagy Windowson egyszerűen kattints a **`start.bat`** fájlra (megnyitja a böngészőt is).

A szerver kiírja a címeket:

```
Ezen a gépen:  http://localhost:4600
Helyi hálón:   http://192.168.x.x:4600     <- a te géped tényleges címe
```

- **Te** a `localhost` címet nyisd meg.
- **A többiek** (ugyanazon a wifin) a *helyi hálós* címet írják be a böngészőjükbe.
- Más port: `PORT=4700 node server.js` (PowerShellben: `$env:PORT=4700; node server.js`).

> Interneten át is játszható, ha a portot elérhetővé teszed (pl. `cloudflared tunnel`
> vagy `ngrok http 4600`), de a helyi háló a legegyszerűbb.

---

## Docker

```
docker compose up -d --build
```

A szerver a `4600`-as porton fut. A fiókok, az arany és a mentett szobák a `verfarkas-data`
kötetben maradnak meg, újraindítás és frissítés után is. Éles domainen add meg a
`PUBLIC_URL`-t (pl. `PUBLIC_URL=https://verfarkas.hu docker compose up -d`). https esetén a
belépési süti is `Secure` lesz.

**Interneten mindig https mögött fusson** (a jelszó és a belépési süti különben titkosítatlanul
utazik). A legegyszerűbb egy Caddy elé tenni, ami magától kér tanúsítványt:

```
verfarkas.hu {
    reverse_proxy localhost:4600
}
```

Beépített védelem: belépésnél 10 hibás próbálkozás után 5 perc szünet; IP-nként óránként legfeljebb
6 új fiók (`REG_PER_HOUR`); a vásárlás, tojás, öltözés fiókonként legfeljebb 12 kérés / 4 mp.
A fogadóban a profilodnál jelszót cserélhetsz (minden más eszközről kijelentkeztet) és törölheted a fiókodat.

## Fiókok, fogadó, bolt

A 2D falu (`/falu/`) **fiókkal** játszható: regisztráció és belépés után a **Holdkóros Fogadóba**
érkezel, egy bejárható kocsmába, ahol látod a többi bent lévő játékost.

- **🪙 Arany:** minden fiókhoz tartozik. 150-nel indulsz. Kapsz a játék végén (részvétel, győzelem,
  farkasként több), ha túléled, ha lelövöd a vérfarkast, és vadászatkor minden felszedett érméért.
- **🛒 Bolt** (Bendegúz, a kocsmáros): fejfedők, felsők, nadrágok, cipők, kiegészítők. Vásárlás
  előtt fel is próbálhatod. **🐾 Kisállatbolt** (Bori néni): a kisállat a játékban is követ
  (farkasalakban eltűnik, hogy ne áruljon el).
- **🪞 Ruhatár:** felveheted, amit megvettél. A kinézeted a fiókodban marad, és ezzel lépsz be a játékba.
- **👥 Csapat:** hívd meg a barátaidat név szerint. A csapat lehet **zárt** (csak meghívóval) vagy
  **nyitott** (bárki csatlakozhat a hirdetőtábláról).
- **▶ Indulás** (a kijáratnál): **zárt játék** (csak a csapat, saját szobában) vagy **nyílt játék**:
  a párosító idegenekkel tölti fel a szobát (6 főnél azonnal indul, 3 főtől 20 mp várakozás után).
- A régi **szobakódos** belépés is megmaradt (🔑 Kód), és a meghívólink belépés után egyenesen a szobába visz.

- **Tojások** (Bori néni): fürj-, erdei és holdtojás; rulett, mellette a pontos esélyek. Ritka
  színváltozatok (jeges, arany, szellemjárta, árnyék) csak így szerezhetők. Duplikátumnál az ár egy része visszajár.
- **Kisállat:** kellékek (nyakörv, kis korona, glória…), nevet adhatsz neki, és a közös játékokkal nő a hűsége
  (5 szív). Ha meghalsz, a holttested mellett marad és gyászol.
- **Farkasbunda, ölési és halál-effekt, lábnyom, emote-ok** (Bendegúz): a boltban élő előnézettel. A bunda
  és az ölési effekt nem kapcsolható névhez (a többiek nem tudják, kié). Emote: **B** betű vagy az Emote gomb.
- **XP és szintek:** minden kör tapasztalatot ad (részvétel, győzelem, túlélés, áldozatok, lelőtt farkas, érmék);
  szintlépéskor arany jár. A nap első győzelméért +100 arany.
- **Profil és Dicsőségfal:** részletes statisztika (győzelmek, farkasként nyert, áldozatok, lelőtt farkasok,
  túlélések, érmék, leghosszabb sorozat); ranglisták a fogadó Dicsőségfalánál. Kattints egy játékosra a profiljáért.
- **Felszerelés a vadászaton** (V vagy a Vásár gomb, a kör érméiből): szerencsetalizmán (5 érme, 40% eséllyel
  visszaveri a farkast), kis kés (6 érme, két szúrás megöli a farkast), íj 2 nyíllal (8 érme, farkasalakot megöl,
  embert csak megtántorít). Amit elköltesz, azt a kör végén nem kapod meg aranyként.
- **Botok** (csak vadászatban): ha kevesen vagytok, a szobagazda botokat tehet be; a zárt játék 3 fő alatt,
  a párosító 30 mp várakozás után magától feltölti velük. A botok aranyat gyűjtenek, menekülnek, a puskás lő,
  a farkas-bot elvegyül, aztán lecsap.

Az adatbázis a Node beépített SQLite-ja (`node:sqlite`), ezért továbbra sincs npm-függőség
(Node 22.13+ kell). Jelszó: scrypt sóval, munkamenet: HttpOnly süti. Tesztek: `npm test`.

## 2D falu

A `http://localhost:4600/falu/` címen a Vérfarkas egy bejárható, felülnézetes faluban zajlik.

**Előszoba.** Amíg vártok, sétálhattok. A 🎨 gombbal szerkesztheted a karakteredet (bőr, haj,
tunika, kalap, kiegészítő). A szobagazda összeállítja a szerepeket: a panel mind a 15 szerepnél
leírja, hogyan működik térben, és létszám szerint ajánl összeállítást (3–18 fő).
Itt állítható a napszakok hossza és az első napi szavazás is. A szerepek között van 🎩 **Polgármester**
(a főtéren felfedheti magát, onnantól a szavazata kettőt ér) és 🔦 **Éjjeliőr** (kétszer messzebbre lát
a sötétben, és hajnalban megtudja, járt-e valaki a házában). A játék végén 🎬 **visszajátszás** mutatja
napról napra, mi történt valójában: ki kit támadott meg, kit nézett meg a látnok, hol őrködött a testőr…

**Játék.** Nappal beszélgettek (csak a közelben állók hallanak), utána megkondul a harang, és
**csak a főtéren lehet szavazni**. Éjjel sötét van: a saját fényköröd és a lámpások körül látsz.
Otthon barikádot építhetsz és kileshetsz az ablakon; kint ✦ jelű feladatokat csinálhatsz, amikért
hajnalban nyomot kapsz a farkasokról (📓 napló, `J`). A farkas átváltozik, kint egy ütéssel támad,
házba ajtótöréssel jut be, és mancsnyomot hagy. A megtámadott 20 mp-ig haldoklik — a boszorkány
még megmentheti. Minden szerep képessége az `E` és `R` gombbal működik; a képernyő alján mindig
látszik, épp mit lehet.

**Túlélés.** Ha a lobbyban be van kapcsolva (laza / normál / kemény), figyelned kell az éhségedre,
a vízre, a melegre és a lámpásod olajára. Kaja: horgászat a tónál (kapáskor `E`), bogyó a bokrokról,
kenyér a főtéri péktől (naponta egy); a nyers halat otthon a kandallónál megsütheted. Víz: a kútnál
megtöltöd a kulacsod. Meleg: fát vágsz, és a kandallóba rakod — ahol ég a tűz, füstöl a kémény.
Olaj: nappal a templomban. Lámpás nélkül éjjel alig látsz, lámpással viszont messziről látnak.
Aki két éjszakát éhen, szomjan vagy átfagyva tölt, belehal. A farkas nem éhezik.
`Q` enni · `T` inni · `F` lámpás · `G` kaját adni. **Barikádot csak vágott fából lehet építeni**
(deszkánként 1 fa) — ez akkor is így van, ha a túlélés ki van kapcsolva.

**Alvás.** Otthon az ágynál `E`-vel lefekhetsz: alvás közben kipihened magad és lassabban éhezel,
de semmit sem látsz — a dörömbölés, sikoly, betörés felriaszt. Aki keveset alszik, furcsa dolgokat
lát és hall (árnyfarkasok, suttogás, kopogás a semmiből, eltűnő mancsnyomok); teljesen kimerülve
bárhol elbóbiskolhat pár másodpercre.

**Kapcsolható szabályok a lobbyban:** a farkas neve farkasalakban (rejtett / közelről felismerhető /
mindig látható), a holttestek (a halál oka ikonként látszik / meg kell vizsgálni — ilyenkor hajnalban
csak annyi derül ki, hogy holttestet találtak, és a vizsgáló hazudhat is), alvás be/ki, és hogy a
játékosok egymásba léphetnek-e.

**Térképek.** A gazda hat térkép közül választhat, mindegyik saját elrendezéssel és taktikával:
☀️ **nyári falu** (két házsor, középen a tér — a kiegyensúlyozott alap), ❄️ **téli falu** (zárt, tömör
falu; a hóban éjjel mindenki nyomot hagy, reggel látszik, ki merre járt), 🎄 **karácsonyi falu** (hosszú
utcák a főtértől a templomig — nagy távolságok), 🎃 **Halloween** (szétszórt házak, temető, sövény-
labirintus, éjjel köd), 🏖️ **nyári strand** (a lagúna kettévágja a falut, csak két híd vezet át —
lesállás és őrködés a hidaknál) és ⛰️ **hegyi falu** (felső és alsó falu, köztük sziklafal egyetlen
szerpentinnel; a sziklák eltakarják a kilátást). A faluban annyi lakóház épül, ahányan játszanak
(legalább 4, legfeljebb 12 — afölött ketten laknak egy házban); az előszobában a falu élőben nő, ahogy
jönnek a játékosok, és a főtérhez legközelebbi házak maradnak. Ezen felül mindenhol van egy kunyhó, egy
templom és egy főtér, így minden szerep ugyanúgy működik. A játék elején mindenki a saját háza ajtaja
előtt kezd. A `+`/`−` gombbal nagyíthatsz és kicsinyíthetsz.

**Bíróság, hirdetőtábla, végrendelet** (a Town of Salem mintájára). Szavazáskor a legtöbb szavazatot
kapott játékos az akasztófa elé áll, és 20 másodpercig védekezhet — ilyenkor csak ő beszél, de mindenki
hallja. Utána 15 másodperc ítélet: 👎 bűnös vagy 👍 ártatlan; ha több a bűnös, felakasztják, különben
felmentik. A főtéri **hirdetőtáblán** (E) ott áll, ki mikor halt meg, milyen szerepe volt, hogyan halt
meg (vizsgálós módban csak akkor, ha valaki megvizsgálta a holttestet), és a **végrendelete**, amit a
naplóban (J) bármikor megírhatsz. A halottak szellemként egymással beszélgethetnek.

**🎯 Vadászat mód** (az előszobában a „Játék” résznél választható). Gyors, pörgős kör: mindenki látja
mindenki nevét, nincs éjszaka és szavazás. Egy **vérfarkas** emberként jár a többiek között, és a
közelben állókat — de csak farkassá változva ([R] 2 mp-ig, ezt a közelben látják) — [E]-vel megtámadhatja (4 mp-enként); [R]-rel vissza is változhat. Egy **vadásznál** puska van: nézz a célpont felé,
[E]: lövés — ha a farkast találod, nyer a falu, de ha ártatlant lősz le, te is meghalsz, és a puska
a földre esik, ahonnan bármelyik falusi felveheti. A falusiak közben **aranyat 🪙** gyűjtenek (csak rá
kell lépni); a gyűjtött arany névhez kötve megmarad, később boltban költhető lesz. Ha lejár az idő
(alapból 4 perc), a falu nyer.

**Telefonon** érintős vezérlés van (joystick, akciógombok); fektetve kényelmesebb: a felület ilyenkor
kompakt, a szavazás középre kerül, a ⛶ gombbal teljes képernyőre válthatsz (Androidon fekvő helyzetbe
is rögzíti).

**Hangok és látvány.** Harang, bagoly és tücskök, madárcsicsergés, dörömbölés, sikoly, üvöltés —
mind kódból generálva, irány és távolság szerint (🔊 gombbal némítható). A lépteknek is hangja van
a talaj szerint (fű, földút, kő, fapadló, hó, homok; a farkas tompán dobban), és szinte minden
cselekvés szól: lámpás, csapda, leselkedés, lövés, elalvás, figyelmeztetés, győzelem / vereség.

**Zene.** Térképenként saját, megírt dallam nappalra és éjszakára, kódból szintetizálva (🎵 gombbal kapcsolható): a nyári faluban furulya
és pengetős, télen csengettyűk, karácsonykor zenedoboz és szánkócsengő, halloweenkor pizzicato és orgona,
a strandon marimba és konga, a hegyekben kürt és mély bordúnzúgás. Nappal nyugodt, a szavazáskor dobok
szólnak, éjjel mollra vált, lüktető basszussal és szívdobbanással — és egyre feszültebb, minél
mélyebb az éj (telihold, vihar és haldoklás még rá is tesz). Akasztófa a főtéren,
vér, füst, szilánkok, szentjánosbogarak, lepkék, kéményfüst és szavazási nyilak.

Teszteléshez a napszakok rövidíthetők: `FALU_DAY_SEC=20 FALU_NIGHT_SEC=30 FALU_VOTE_SEC=15 node server.js`.
A játéklogika szimulációs tesztje: `npm run test:falu`.

```
game-falu.js         a 2D mód szervere: előszoba, napszakok, látótér, minden képesség, győzelem
falu-needs.js        túlélés: éhség, víz, meleg (tűzifa), lámpásolaj, horgászat, kamra
ws-lite.js           függőség nélküli WebSocket a valós idejű mozgáshoz
persist.js           a szobák mentése és visszatöltése (mindkét játékmódhoz)
public/falu/         a kliens: térkép (world.js), szerepek (roles-falu.js), grafika (art.js),
                     hangok (sound.js), zene (music.js), effektek (fx.js), panelek (ui.js),
                     játék (game.js)
public/falu/vendor/  Phaser 3 (MIT), helyben kiszolgálva
tests/falu-sim.js    a teljes játékmenet, minden szerep és a túlélés szimulációs tesztje
```

---

## Hogyan játsszatok

1. Egyvalaki készít egy **új szobát** — kap egy négyjegyű kódot (pl. `K7QM`).
2. A többiek a **Csatlakozás** dobozba beírják a nevüket és a kódot. (A „Meghívó link”
   gombbal egy kattintható linket is küldhetsz, amiben már benne van a kód.)
3. A szobagazda kiválasztja a szerepeket: **játékosszám + 3 lap** kell.
   Legalább egy vérfarkas kell (1 vagy 2), a szabadkőművesek pedig csak párban jöhetnek.
   A **🎲 Ajánlott összeállítás** gomb kitölti helyetted — a szabálykönyv 3–5 fős
   kezdőösszeállításait adja vissza.
4. Indítás → mindenki megnézi a lapját → jön az **éjszaka**, ahol az app szerepenként,
   a hivatalos sorrendben szólít mindenkit.
5. Reggel **tanácskozás** (beépített chattel), majd **szavazás**.
6. Az app kiértékeli a győzelmet, és felfedi **az összes lapot** plusz az éjszaka
   történéseit (ki mit cserélt el kire).

**3–10 játékos.** 5 fő alatt döcögős, 10 fővel káosz — az édes pont 5–8 fő.

---

## Amit az app pontosan a szabály szerint csinál

- **Éjszakai sorrend:** alakváltó → vérfarkasok → csatlós → szabadkőművesek → látnok →
  rabló → bajkeverő → részeges → éjjeli bagoly → alakváltó (ha bagoly lett).
- Az éjszakai képességedet mindig a **kezdő** lapod szerint hajtod végre, akkor is,
  ha közben valaki elcserélte.
- A **rabló** megnézi az új lapját; a **részeges** nem. Az **éjjeli bagoly** azt látja,
  ami a lapján a *csere-hullám után* van.
- Az **alakváltó** a lemásolt szerep szerint ébred: farkasként a farkasokkal,
  szabadkőművesként a kőművesekkel, baglyként a legvégén, aktív szerepként azonnal.
- **Szavazás:** a legtöbb szavazatot kapó játékos(ok) meghalnak. Ha *mindenki* pontosan
  egy szavazatot kapott, **senki sem hal meg** — ez a húzás akkor jó, ha szerintetek
  mindkét farkas középen lapul.
- **Vadász:** ha felakasztják, magával viszi azt, akire szavazott (láncban is).
- **Győzelem:** a falu nyer, ha legalább egy farkas meghal. A farkasok (és a csatlós)
  nyernek, ha legalább egy játékos farkas, és egy farkas sem hal meg. Ha nincs farkas a
  játékosok közt, a falu akkor nyer, ha senki sem hal meg; ha mégis ártatlant akasztanak,
  a csatlós viszi a győzelmet — kivéve, ha **egyedül a csatlós** hal meg, mert akkor
  mindenki veszít. A **tímár** csak a saját halálával nyer, és ilyenkor a farkasok veszítenek.
- **Magányos farkas:** ha csak egy játékos farkas, megnézhet egy középső lapot. Ez a
  szabálykönyvben opcionális variáns — a szobagazda kikapcsolhatja.

### „Igazságos időzítés”

Az igazi játékban a mesélő minden szerepet felszólít, akkor is, ha az a lap középen lapul —
különben a csendből kitalálnátok, mi van a pakliban. Az app is így csinál: **minden
kiválasztott szerep lépése lefut**, és ha éppen senki sem tartozik hozzá, akkor is eltart
egy véletlenszerű ideig. A szobagazda ezt kikapcsolhatja (gyorsabb, de árulkodóbb).

---

## Beállítások (szobagazda)

| Beállítás | Mit csinál | Alap |
|---|---|---|
| Tanácskozás hossza | reggeli vita a szavazás előtt | 300 mp |
| Szavazás hossza | ennyi idő van rámutatni valakire | 90 mp |
| Éjszakai lépés — max | ennyi után a szerep automatikusan kimarad | 25 mp |
| Éjszakai lépés — min | ennyi ideig biztosan tart minden lépés | 8 mp |
| Igazságos időzítés | az üres lépések is „eltartanak” | be |

---

## Jó tudni

- **Frissítés/lecsatlakozás nem gond:** a böngésző eltárolja a munkamenetet, visszatéréskor
  ugyanoda lépsz vissza. Ha valaki kiesik, az éjszakai lépése az időkorlát után kimarad,
  a szavazata pedig nem számít.
- **Éjszaka nincs chat** — csend van, ahogy kell.
- **A szobák mentődnek:** a szerver 5 másodpercenként és leálláskor a `data/szobak.json` fájlba írja
  őket, induláskor pedig visszatölti. Újraindítás után mindenki automatikusan visszatér, és a játék
  ott folytatódik, ahol abbamaradt (a leállás ideje nem számít bele a visszaszámlálásba).
  Más helyre a `DATA_FILE=/út/fájl.json` környezeti változóval menthetsz.
  Üresen álló szobák 6 óra után maguktól törlődnek.
- Hangjelzés a fázisváltásokra: a 🔊 gombbal némítható.

## Fájlok

```
server.js          zero-függőségű Node szerver (HTTP + SSE), teljes játéklogika
public/roles.js    a 16 karakterlap adatai + éjszakai sorrend (szerver és kliens közösen)
public/index.html  a lap váza
public/style.css   megjelenés
public/app.js      kliens: fázisképernyők, éjszakai akciók, chat, eredmény
public/fonts.css   @font-face deklarációk
public/fonts/      Cinzel + Alegreya Sans (SIL OFL 1.1), helyben kiszolgálva
start.bat          Windows indító
```

## Kinézet

A betűtípusok **helyben vannak kiszolgálva** (`public/fonts/`), tehát internet nélkül,
csak a helyi hálón is ugyanúgy néznek ki:

- **Cinzel** — vésett római nagybetűk a címekhez, szerepnevekhez, szobakódhoz.
  Ez adja a társasjáték-doboz hangulatot.
- **Alegreya Sans** — meleg, humanista talpatlan a szövegtörzshöz és a gombokhoz.

Mindkettő tartalmazza a teljes magyar ékezetkészletet (ő, ű is), mert a `latin` mellett
a `latin-ext` részhalmazt is letöltöttük.

A szerepkártyák valódi kártyalapként vannak megrajzolva: szerepszínű felső szalag,
körportré-medalion, arany hajszálkeret és vésett név. A középső három lap kártyahát-mintát
kap egy hold-medalionnal. A panelek arany belső kerete a játéktábla-mezők érzetét adja.

---

## Jogi jegyzet

Ez a játék a **Vérfarkas / Mafia** közkincs társasjáték-mechanikáján alapul (Dimitrij Davidov, 1986),
amit azóta több száz kiadás dolgozott fel. A szerzői jogi törvény (1999. évi LXXVI. tv. **1. § (6)**)
szerint *„valamely ötlet, elv, elgondolás, eljárás, működési módszer… nem lehet tárgya a szerzői jogi
védelemnek"* — a játékszabály tehát szabadon megvalósítható.

A projekt **nem áll kapcsolatban** a Bezier Games, a Lui-même vagy a Reflexshop kiadványaival,
és nem használja azok címét, grafikáját vagy szabálykönyvi szövegét. Minden szerepleírás,
kód és megjelenés saját munka; a képanyag kizárólag rendszer-emojikból és CSS-ből készült.

**Betűtípusok:** Cinzel és Alegreya Sans, SIL Open Font License 1.1 alatt — a teljes licencszöveg
a `public/fonts/OFL-Cinzel.txt` és `public/fonts/OFL-AlegreyaSans.txt` fájlokban. Ezeket a
betűkkel együtt kell tartani, ha a projektet továbbadod.

---

## Publikálás és SEO

Az oldal keresőoptimalizálva van, de **a helyezéshez ki kell tenni a netre**: publikus domain,
HTTPS és idő kell hozzá. A technikai rész kész.

### Domain beállítása

A forrásban a `https://verfarkas.hu` **helyőrző** szerepel. Éles indításkor add meg a valódi címet:

```
PUBLIC_URL=https://sajatdomain.hu node server.js
```

A szerver ilyenkor kiszolgáláskor lecseréli a helyőrzőt a `canonical`, az Open Graph, a
`sitemap.xml`, a `robots.txt` és a manifest minden hivatkozásában. Nem kell fájlt szerkeszteni.

### Ami be van építve

| Elem | Állapot |
|---|---|
| Indexelhető szöveg a HTML-ben | ~4900 karakter (JS futtatása nélkül is) |
| Címstruktúra | 1 db H1, 5 db H2, 9 db H3 |
| `title` / `description` | optimális hosszal |
| Open Graph + Twitter Card | teljes, 1200×630-as megosztóképpel (`og.png`) |
| Strukturált adat (JSON-LD) | `VideoGame`, `WebSite`, `HowTo`, `FAQPage` |
| `robots.txt`, `sitemap.xml`, manifest | kiszolgálva, helyes MIME-mal |
| Nyelv | `lang="hu"`, `og:locale=hu_HU` |

A GYIK-blokk `FAQPage` jelöléssel van ellátva, ezért a Google kibontható kérdésekként is
megjelenítheti a találatnál. A `HowTo` a „hogyan játssz" lépéseket írja le.

### Célzott kulcsszavak

*vérfarkas online*, *vérfarkas játék online*, *vérfarkas online játék barátokkal*,
*vérfarkas szabályok*, *vérfarkas szerepek*, *online társasjáték barátokkal*,
*mafia játék online magyar*, *társas dedukciós játék*.

### Ami nem a kódon múlik

A helyezéshez kellenek **hivatkozások** más oldalakról. Reális belépők: magyar társasjátékos
Facebook-csoportok, a tarsasjatekok.com fóruma, az r/hungary. A legerősebb érv, amivel
megosztható: **ez az egyetlen magyar nyelvű online vérfarkas.**
