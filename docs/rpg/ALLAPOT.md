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

## Mérföldkövek (08-as dokumentum, 5. fejezet)
| # | Név | Állapot |
|---|---|---|
| 0 | Terv | KÉSZ (2026-11-08, commit 79509a2) |
| 1 | Függőleges szelet: kapu a hubból, Ködös Határ, Vasgyám 4 képességgel, 3 szörny, tárgyesés (Kopott–Remek), Határkő-üreg + Ködanya, mentés | FOLYAMATBAN |
| 2–14 | lásd 08-as dokumentum | – |

## Napló
- 2026-11-08: terv elkészült és ellenőrizve (a 07 6–8. fejezetét és a 09-et a második fiók írta, miután az első fiók ügynökei limitbe futottak). Az `rpg` ág létrehozva. Az 1. mérföldkő elkezdve.

## Következő lépés
Az 1. mérföldkő megvalósítása. Részletes állapot az alábbi szakaszban, munka közben frissítve.

## M1 részletes állapot
- [ ] meglévő kód áttekintése (server.js, hub.js, ws-lite.js, accounts.js, public/falu)
