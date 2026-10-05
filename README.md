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
- A szerver memóriában tartja a szobákat: ha leállítod, minden szoba eltűnik.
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
