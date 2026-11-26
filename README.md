# Vérfarkas: A holdkóros falu

Böngészőben futó, felülnézetes **2D vérfarkas-vadászat**. Egy vérfarkas emberként jár a többiek
között, egy vadásznál puska van, a falusiak aranyat gyűjtenek, és a kör közepén besötétedik.
Fiókkal játszható: a játékok között a Holdkóros Fogadóban vásárolsz, öltözöl és csapatot alakítasz.

Élesben: **https://holdkorosfalu.hu** · Nincs egyetlen npm-függősége sem, csak Node.js 22.13+ kell.

A régi, kártyás (klasszikus) változat kikerült; a `/` cím a `/falu/`-ra irányít. A falu mód
(szerepek, nappal–éjszaka, szavazás) kódja megvan, de ki van kapcsolva: `FALU_VILLAGE=1` visszahozza.

---

## Helyben

```
node server.js
```

A szerver a `http://localhost:4600` címen indul (Windowson: `start.bat`). Más port: `PORT=4700 node server.js`.
Tesztek: `npm test`.

## Szerver (holdkorosfalu.hu)

A 192.168.0.50-es gépen fut, Dockerben, a már ott lévő **Nginx Proxy Manager** (NPM) mögött:

```
cd ~/verfarkas
docker compose up -d --build
```

- A konténer az NPM Docker-hálózatán érhető el (`verfarkas:4600`); a helyi hálóra nem nyit portot,
  csak a szerveren magán: `curl http://127.0.0.1:4600/api/whoami`.
- A fiókok, az arany és a mentett szobák a `verfarkas-data` kötetben vannak.
- NPM-ben a proxy host: `holdkorosfalu.hu` → `http://verfarkas:4600`, **Websockets Support** bekapcsolva,
  SSL: Let's Encrypt, Force SSL, HTTP/2.
- A routeren csak ez van továbbítva: külső 80 → 192.168.0.50:8888, külső 443 → 192.168.0.50:4443.
  Az NPM kezelőfelületét (81), a Pi-hole-t és a többi szolgáltatást soha ne továbbítsd.
- A domain A rekordja az otthoni nyilvános IP-re mutat; ha az IP változik, frissíteni kell.

Frissítés a fejlesztőgépről: `git archive HEAD | ssh 192.168.0.50 'tar -x -C ~/verfarkas'`, aztán a
szerveren újra `docker compose up -d --build`.

Beépített védelem: belépésnél 10 hibás próbálkozás után 5 perc szünet; IP-nként óránként legfeljebb
6 új fiók (`REG_PER_HOUR`); a vásárlás, tojás, öltözés fiókonként legfeljebb 12 kérés / 4 mp.
A valódi IP-t a proxy mögött (`TRUST_PROXY=1`) az `X-Forwarded-For` utolsó eleméből veszi.

## Minijátékok

A vadászat mellett minijátékok is választhatók (a fogadóban a Játék panelen, vagy a szoba előszobájában).
Mind a vadászpályákon megy, botokkal is.

- **Bújócska** (kész): ötfőnként egy kereső. Az elején 30 mp-ig csukott szemmel számol, közben a többiek elbújnak:
  egy tárgy mellé állnak, és [R]-rel lemásolják (hordó, láda, zsák, szénakazal, bokor, Halloweenkor tök) — olyanná
  válnak, mint a mellettük álló igazi tárgy. A pályán sok ilyen csalitárgy áll. A kereső [E]-vel megböki a gyanús tárgyat: ha bújó volt, megvan, ha igazi, egy
  pillanatra megtorpan. A keresőknek a szerver is csak névtelen tárgyakat küld, így a böngészőből sem lehet kilesni,
  melyik a játékos. Fél percenként minden bújó elkiáltja magát („Kukucs!”). A keresőnél pisztoly is van: messziről is lőhet a gyanús tárgyra, de ha igazi tárgyat talál, lassabban tölt újra. Ha lejár az idő és maradt bújó, a bújók nyernek.
- **Bombás fogócska** (kész): egy játékosnál égő kanócú bomba van (a feje fölött látszik); ha hozzáér valakihez,
  átszáll rá — akitől kaptad, 1,5 mp-ig nem kaphatja vissza. A bombás kicsit gyorsabb. [E]-vel el is dobhatja:
  a bomba a hozzá legközelebbi játékos felé gurul (a falakat kerülve) — de csak ha van valaki 6 csempén belül, akihez
  rövid úton el is gurulhat; ha mindenki elfut, visszagurul a dobóhoz. Az utolsó 5 mp-ben már nem lehet eldobni. A pontos időt senki sem
  tudja, csak a ketyegés gyorsul a végén. Akinél felrobban, kiesik; 3 mp múlva új bomba jön. Az utolsó nyer.
- **Túlélőverseny** (kész, harc): mindenki mindenki ellen, 10 szívvel (20 életerő). A pályán ládák vannak ([E] nyomva
  tartva nyílik), középen gazdagabbak: kés, fa-/vas-/aranykard, íj és nyílvessző, bőr-, vas- és aranypáncél (sisak,
  mellvért, lábvért, csizma), fa- és vaspajzs, kenyér, gyógyfőzet. A páncél látszik is a karakteren, és csökkenti a
  sebzést (félszívre kerekítve, legfeljebb 72%-kal). Kattintás: támadás — a kard széles ívben suhint (egyszerre több
  ellenfelet is eltalálhat) és hátralök, a kés gyors, hátba szúrva duplát sebez; az íjat nyomva tartva ajzod fel, a nyíl
  repül (ki lehet térni előle), minél jobban felajzod, annál messzebbre és nagyobbat lő. Jobb gomb vagy [Q]: pajzs —
  elölről mindent felfog, de kopik, és lassabb vagy. 1–6 / görgő: kézbe veszed, [Tab]: táska (páncél, részletek,
  csere, eldobás), [G]: eldobás. Az elején 20 mp béke van, aztán szűkülni kezd a kör (kívül másodpercenként fél szív),
  középen aranyláda is megjelenik, a vége felé besötétedik. Aki kiesik, minden holmija a földre hullik. A chatbe semmi
  sem kerül; csak a „talpon” számláló változik. A szerver dönt mindenről (sebzés, hátralökés, nyilak), könnyű
  késéskiegyenlítéssel. Telefonon: támadás-, pajzs- és táskagomb, a támadás a legközelebbi ellenfélre céloz.
  Rajt: mindenki körben áll a kör középpontja (a nagy pályán a tábor) körül, 10 mp visszaszámlálás alatt nem mozdulhat,
  aztán egyszerre indulnak; középen gazdagabb ládák vannak. A láda kattintásra / egy [E]-nyomásra nyílik, a földön
  heverő holmit rálépve magától felveszi (ha elfér). Jobb felső sarokban kis térkép (M: elrejt / mutat).
  **Ősvadon** (csak túlélőversenyre, ez az alapja): négyszer akkora pálya (96×72 csempe) — sűrű és ritkább erdő, középen a tábor
  hat ládával, Holdtó halászkunyhóval, belőle délnek folyó három híddal, északkeleten omladozó romvár sziklákkal, délkeleten
  vadászkunyhók, délnyugaton a rengeteg kőkörrel. 8 perces kör, 30 mp béke, a pálya méretével arányosan több láda.
  A pályák mérete pályánként állítható (`MAPS.*.size` a `world.js`-ben).
  **Ritkaság:** közönséges (szürke), ritka (kék), epikus (lila), legendás (arany) — a ládák ritkaság szerint sorsolnak
  (sima láda: 58/30/10/2%, középső: 15/45/30/10%, aranyláda: csak epikus és legendás). Minden tárgy másképp néz ki a kézben,
  az epikus és legendás fegyver dereng, a legendás szikrázik, a földön az epikus/legendás holmi fölött fényoszlop áll, és ha
  ilyet szerzel, nagy felirat jelenik meg. Tárgyak: kés, méregtőr (méreg 4 mp-ig), fa-/vas-/holdacél kard, Hajnalpenge
  (legendás aranykard), csatabárd (pajzstörő), lándzsa (messze ér, kettőt átdöf), tüskés buzogány (szédít), íj, hosszúíj,
  Holdíj (legendás, fénylő nyíl), számszeríj (egy kattintás, hosszú töltés); páncél bőr / vas / holdacél / arany fokozatban
  (sisak, mellvért, lábvért, csizma — a karakteren is látszik: holdacél sisak szarvval, arany taréjjal); fa-, vas-, tüskés
  (visszaszúr) pajzs és a legendás Napkorong; alma, kenyér, sült hús, gyógyfőzet, fürgeség itala, erőital, aranyalma (utána gyógyít).
  A tárgyak a `public/falu/items.js`-ben vannak (a szerver és a böngésző közösen használja), a kliens az `arena.js`-ben.
  Visszaállás előtte: `git checkout tulelo-elott`.
- **Sumo** (kész): a Holdfényes küzdőtéren (csak sumóra). Kattintás: lökés (nyomva tartva legfeljebb háromszor erősebb),
  jobb gomb / [Q]: nekirontás. Minden kapott lökéstől nő a fáradtság (a százalék a fej fölött), és annál messzebbre repülsz.
  Aki kikerül a kötélkörből, kiesik; fél perc múlva a kör szűkülni kezd. Az utolsó bent maradt nyer. Rajt körben, visszaszámlálással.
- **Spleef** (kész): a Tutajos tavon (csak spleefre) — deszkatutaj a tó közepén. Kattintás egy közeli deszkára: megreped,
  0,7 mp múlva letörik; jobb gomb / [Q]: kődobás egy távolabbi deszkára. Akinek a lába alól eltűnik a deszka, a vízbe esik
  (a partra kerül szellemként). Fél perc múlva a tutaj magától is korhad. A pálya ebben a szobában változik: saját példánya
  van (`lobby.g.world`, a mentésbe nem kerül; újraindításkor a letört deszkákból újraépül), a következő körre ép.
- **Lámpásszigetek** (kész): csapatharc lebegő szigeteken, `1v1`, `2v2`, `3v3`, `2v2v2` és `3v3v3` felállásban (a szobában a Felállás
  gombokkal választható; két csapatnál a `szigetek2`, háromnál a `szigetek3` pálya jön). Minden csapat szigetén áll egy lámpás: amíg ég,
  a kiesett csapattárs 5 mp múlva újraéled a szigetén (fakarddal és kajával, 2,5 mp sebezhetetlenséggel); ha az ellenfél eloltja
  (a lámpásnál `E` nyomva, 5 mp), nincs több újraélés, és az a csapat kiesik, amelyiknek már nincs talpon lévő tagja. Minden szigetről
  három híd vezet (a középső szigetre és a többi csapat felé); a `B` barikádot épít a nézés irányába (6 db készlet, tízmásodpercenként
  +1, legfeljebb 8) — az ellenfél `E` nyomva 5 mp alatt bontja le (csatabárddal 2,5 mp; a sajátodat fél mp alatt). Aki leesik a szigetről,
  kiesik (a lelökő kapja a pontot, ha 8 mp-en belül lökte meg). A harc, a ládák, a tárgyak a túlélőverseny motorját használják
  (`isSurvive` mindkettőre igaz; a különbségek a `game.sv.isl` meglétén múlnak), a csapattárs nem sebezhető. 15 mp béke után indul a
  harc; az idő végén az nyer, akinek ég a lámpása / több tagja van talpon. Botok nincsenek. Szerver: `game-falu.js` (`Lámpásszigetek`
  szakasz), pálya: `world.js` (`islandsLayout`; új csempék: `z` üres ég, `i` sziget pereme, `C` barikád), kliens: `arena.js`
  (lámpások, barikádok, csapatpanel, újraélés), teszt: `npm run test:islands`.
- Tervben: őrtüzek, botok a lámpásszigetekre.

A felület egységes: minden panel, ablak, sáv és gomb ugyanazokból a változókból épül (`--ui-*` a `falu.css` végén),
puha beúszással; a fogadó ablakai is ugyanígy néznek ki.

Visszaállás a minijátékok előtti állapotra: `git checkout minijatekok-elott` (címke).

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

## Fájlok

```
server.js            HTTP-szerver, fiókos API, statikus fájlok
accounts.js          fiókok, arany, bolt (node:sqlite, scrypt)
hub.js               a Holdkóros Fogadó: jelenlét, csapatok, párosítás
game-falu.js         a 2D játék szervere (vadászat és a kikapcsolt falu mód)
falu-bots.js         botok a vadászathoz
falu-needs.js        túlélés (a falu módhoz)
ws-lite.js           függőség nélküli WebSocket
persist.js           a szobák mentése és visszatöltése
public/falu/         a kliens (Phaser 3, helyben kiszolgálva)
public/fonts/        Cinzel + Alegreya Sans (SIL OFL 1.1)
tests/               szimulációs tesztek (npm test)
```

## Jogi jegyzet

Ez a játék a **Vérfarkas / Mafia** közkincs társasjáték-mechanikáján alapul (Dimitrij Davidov, 1986),
amit azóta több száz kiadás dolgozott fel. A szerzői jogi törvény (1999. évi LXXVI. tv. **1. § (6)**)
szerint *„valamely ötlet, elv, elgondolás, eljárás, működési módszer… nem lehet tárgya a szerzői jogi
védelemnek"* — a játékszabály tehát szabadon megvalósítható.

A projekt **nem áll kapcsolatban** a Bezier Games, a Lui-même vagy a Reflexshop kiadványaival,
és nem használja azok címét, grafikáját vagy szabálykönyvi szövegét. Minden szerepleírás,
kód és megjelenés saját munka; a pixelgrafika kódból rajzolt, saját munka.

**Betűtípusok:** Cinzel és Alegreya Sans, SIL Open Font License 1.1 alatt — a teljes licencszöveg
a `public/fonts/OFL-Cinzel.txt` és `public/fonts/OFL-AlegreyaSans.txt` fájlokban. Ezeket a
betűkkel együtt kell tartani, ha a projektet továbbadod.
