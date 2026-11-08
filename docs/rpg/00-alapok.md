# Közös alapok (kötelező minden tervrészre)

Ezek a döntések rögzítettek. Minden részdokumentumnak ezekhez kell igazodnia, hogy a három rész egymásnak ne mondjon ellent. Ami itt nincs megadva, azt a részdokumentum szerzője tervezi meg (és ide nem írhat ellentmondót).

## Játék
- Munkacím: **Holdkóros Vidék** (a "Vérfarkas: A holdkóros falu" RPG módja). Valós idejű, készségalapú harc, szerver által hitelesített találatok.
- 2D felülnézetes pixel-art, 24-32 px mezők, rétegezett felszerelés a karakteren. Zónánként kb. 20-40 játékos.
- Hub: a **Holdkóros Falu** (a meglévő fogadó/falu), biztonságos zóna.

## Szintek
- Szintplafon: **60**. Utána **Holdszintek** (paragon), korlátlanul, kis, lassan csökkenő hozamú bónuszokkal.
- Az XP-igényt egy matematikai képlet adja (nem kézzel írt tábla); a pontos képletet a karakter-rész tervezi meg.

## Osztályok (6, eredeti)
| Osztály | Szerep | Fegyver | Erőforrás |
|---|---|---|---|
| Vasgyám | páncélos védő, terelő | kard/buzogány + pajzs | Elszántság |
| Hajnalvadász | távolsági sebző, csapdák | íj, számszeríj | Fókusz |
| Garabonciás | területi mágus, viharvarázs | bot, könyv | Szikra |
| Táltos | gyógyító, támogató, totem-alakváltás | dob, bot | Lélek |
| Árnyjáró | gyors, hátbatámadó | tőrök, kurta kard | Lendület |
| Holdkóros | alakváltó közelharcos, kockázat/jutalom | karmok, szörnyalak | Vadság |

## Ritkaságok (7 fok, szürkétől fel)
1. **Kopott** (szürke), 2. **Közönséges** (fehér), 3. **Kiváló** (zöld), 4. **Remek** (kék), 5. **Mesés** (lila), 6. **Legendás** (arany), 7. **Holdkeltette** (ezüstös-kék, egyedi, kovácsolhatatlan, csak a legnehezebb tartalomból).

## Pénznemek
- **Ezüst**: játékbeli fő pénz (küldetés, zsákmány, eladás).
- **Holdkő**: ritka, korlátozott mennyiségben játékkal szerezhető valuta (kazamata-bossok, események, ranglista). Nem lehet közvetlenül ezüstért vásárolni; a kereskedelmi szabályait a gazdaság-rész tervezi meg.

## Zónák (10, szintsávokkal)
| # | Zóna | Szint |
|---|---|---|
| 1 | Holdkóros Falu (hub) | 1+ |
| 2 | Ködös Határ | 1-6 |
| 3 | Suttogó Erdő | 6-12 |
| 4 | Elátkozott Szántók | 12-18 |
| 5 | Sóhajtó Mocsár | 18-24 |
| 6 | Kísértő Bánya | 24-30 |
| 7 | Hollókő Vára | 30-38 |
| 8 | Fagyos Hegyvidék | 38-46 |
| 9 | Tűzmadár Pusztája | 46-54 |
| 10 | Holdkapu | 54-60 |
A zónákhoz tartozó kazamaták, bossok, tárgy-szintek részleteit a tartalom-rész dolgozza ki. Plusz egy végtelen **Holdtorony** a végjátékhoz.

## Hangulat és elnevezés
Gótikus-folklór, magyar mondavilág (lidérc, garabonciás, táltos, boszorkány, tűzmadár stb. inspirációként). Minden név eredeti és magyar. **Tilos** bármilyen név, szöveg, szám- vagy képlet-átvétel a referenciajátékból (még átnevezve is).

## Technika
- Meglévő projekt: Node szerver, nulla npm függőség, SQLite (node:sqlite), fiókok, hub, bolt. Phaser kliens, WebSocket (ws-lite.js).
- Tartalom JSON-adatfájlokból, hogy cserélhető/bővíthető legyen. Grafika cserélhető (kódból generált pixelart, később csomag).

## Dokumentumok
- `06-vilag-karakter-harc.md` (A): világ, osztályok, statok, szintek, harc.
- `07-targyak-gazdasag.md` (B): tárgyak, generálás, enchant, kézművesség, gazdaság, adatmodell, felszerelés-áttekintő.
- `08-tartalom-technika-utemterv.md` (C): kazamaták, küldetések, társak, céh, technikai terv, 14 mérföldkő, nyitott kérdések.
- `09-szornyek.md` (D): szörny-képletek, archetípusok, rangok, bestiárium (89 ellenfél), boss-értékek, játékos-referenciamodell.
- Egységes nevek: statok Erő, Ügyesség, Értelem, Kitartás, Akarat, Szerencse; elemek Tűz, Fagy, Vihar, Méreg, Hold; halálbüntetés: Holdfáradtság; fejlesztés-védelem: Ezüstkapocs; Holdtölte-kulcs: Holdpecsét.

## A felhasználó döntései (2026-11-08, a C rész 6. fejezetének kérdéseire)
- **Vadászat és minijátékok (13.):** teljesen elkülönülnek az RPG-től, nincs közöttük jutalom vagy átjárás.
- **Nyelv (15.):** magyar és angol. Minden játékos-szöveg (UI, tárgynevek, leírások, küldetések) a kezdetektől külön nyelvi fájlban van (`content/lang/hu.json`, `en.json`). A névgenerátornak (B rész 2.6) angol szabálykészlet is kell.
- **Kereskedés (5.):** van, a B rész 6.7 szerint (közvetlen csere + Vásártér).
- **Karakterek (11.):** fiókonként 3.
- **Életkor (9.):** a játékot nem gyerekek játsszák; nincs külön gyermekvédelmi korlátozás, a csevegés-moderáció általános szabályai érvényesek.
- **Üzleti modell (1–2.):** egyelőre nincs fizetős rész. Később esetleg pénznemet lehet majd venni valódi pénzért (nyitott: melyiket és mire lehet költeni, lásd lent).
- **A mostani arany és kozmetikumok (3.):** külön maradnak a minijátékoknál; az RPG nulláról indul, saját pénznemekkel (Ezüst, Holdkő).
- **Nyitott:** ha később lesz vásárolható pénznem, az ne az Ezüst vagy a Holdkő legyen (a kereskedés miatt az erővé válna), hanem egy külön, csak kozmetikumra költhető pénznem. Erről a fizetős rész bevezetése előtt kell dönteni.

## IRÁNYVÁLTÁS (2026-11-08, második döntés) – lásd `10-uj-irany.md`
- A valós idejű, akciós harc kikerült. **Automatikus harc** (S&F-szerkezet, saját szabályokkal), a világ a **mostani tábor-lobby, kibővítve**: minden helyen lehet csinálni valamit (kocsma, kovács, boltok, aréna, kazamata, céhház).
- **Fiókonként 1 hős** (a lobby-avatár maga a hős). Ez felülírja a fenti "3 karakter/fiók" döntést.
- A minijátékok indítása ugyanabban a táborban marad, a pénzük és a játékmenetük külön.
