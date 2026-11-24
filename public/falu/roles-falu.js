/* A 2D falu szerepei — szerver és böngésző közösen használja.
   A szabályok a klasszikus változatéival egyeznek, csak térben működnek. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FALU_ROLES = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROLES = {
    werewolf: {
      name: 'Vérfarkas', emoji: '🐺', team: 'wolf', color: '#e0524b',
      short: 'Éjjel átváltozol, és vadászol.',
      how: 'Éjjel [R]-rel átváltozol (3 mp — ha közben meglátnak, lebuktál). Farkasként gyorsabb vagy, ' +
           'messzebbre látsz, és a közeli embereket a sötétben is kiszagolod. Kint [E]-vel támadsz; ' +
           'házba csak ajtótöréssel jutsz be ([E] nyomva tartva), ami időbe telik és zajos. ' +
           'A falka éjjelente egy áldozatot ejthet. A mancsaid nyomot hagynak, ami reggel is látszik. ' +
           'Hajnalban visszaváltozol. Farkasalakban csak a falkád hallja, amit mondasz.'
    },
    villager: {
      name: 'Falusi', emoji: '🧑‍🌾', team: 'village', color: '#6fa8dc',
      short: 'Nincs képességed — de van szemed és lábad.',
      how: 'Fát vághatsz a fákról, és otthon [E]-vel deszkát szegezhetsz belőle az ajtóra (max. 3, mindegyik lassítja a farkast); ' +
           'és az ablakon [E]-vel kileshetsz. Éjjel kimehetsz feladatokat csinálni (kút, tó, erdőszél…): ' +
           'mindegyikért hajnalban egy nyomot kapsz a farkasokról. Minél veszélyesebb a hely, annál jobb a nyom.'
    },
    seer: {
      name: 'Látnok', emoji: '🔮', team: 'village', color: '#8fb7ff',
      short: 'Ablakon benézve megtudod, ki kicsoda.',
      how: 'Éjjel állj valakinek az ablaka elé kintről, és tartsd nyomva az [E]-t 4 mp-ig: megtudod, milyen ' +
           'szerepű, aki bent van. Ha üres a ház, azt tudod meg, hogy a gazdája nincs otthon. Éjjelente egyszer.'
    },
    witch: {
      name: 'Boszorkány', emoji: '🧪', team: 'village', color: '#9fd18a',
      short: 'Életmentő és méregital — egyszer-egyszer.',
      how: 'Te laksz az erdőszéli kunyhóban. Ha valakit megtámadnak, megérzed, ki haldoklik és hol. ' +
           'A haldoklónak 20 mp-e van: ha odaérsz, [E]-vel megmentheted (egyszer a játékban). ' +
           'Éjjel valaki mellé állva [R]-rel megmérgezheted (egyszer a játékban) — hajnalban meghal.'
    },
    bodyguard: {
      name: 'Testőr', emoji: '🛡️', team: 'village', color: '#7ec8e3',
      short: 'Éjjel egy ajtó elé állsz őrségbe.',
      how: 'Éjjel állj valakinek az ajtaja elé: amíg ott állsz, azt az ajtót nem lehet betörni. Ha a farkas ' +
           'rád vagy a melletted állóra támad, éjjelente egyszer visszavered, és 3 mp-re megbénul. ' +
           'Ugyanazt az ajtót két egymás utáni éjjel nem őrizheted.'
    },
    hunter: {
      name: 'Vadász', emoji: '🏹', team: 'village', color: '#7fbf8e',
      short: 'Csapdát állítasz, és holtodban is lősz.',
      how: 'Éjjelente [R]-rel lerakhatsz egy rejtett csapdát kint. Ha farkas lép bele, 5 mp-re beragad, ' +
           'és az egész falu hallja, hol csattant. Ha meghalsz, 10 mp-ed van rálőni valakire, akit látsz.'
    },
    littlegirl: {
      name: 'Kislány', emoji: '👧', team: 'village', color: '#f0c26b',
      short: 'Az ablakodból messzire látsz — a farkasok nevét is.',
      how: 'Otthon az ablakhoz állva [E]-vel kilesel: sokkal nagyobb területet látsz, mint mások, és a ' +
           'farkasok nevét is. De amíg lesel, a farkasok egy 👁 jelet látnak a házad fölött.'
    },
    mason: {
      name: 'Szabadkőműves', emoji: '🧱', team: 'village', color: '#9fd18a', count: 2,
      short: 'Ketten vagytok, tudtok egymásról.',
      how: 'Tudjátok, ki a másik szabadkőműves, és van saját titkos csatornátok (írd az üzenet elé: /k). ' +
           'Pótkulcsotok van egymás házához. Ha éjjel egy házban vagytok, a farkasnak kétszer annyi idő betörni.'
    },
    minion: {
      name: 'Csatlós', emoji: '😈', team: 'wolf', color: '#c2603f',
      short: 'Ismered a farkasokat — ők téged nem.',
      how: 'Éjjel vörös jel mutatja, kik a farkasok. Ölni nem tudsz, de éjjelente egyszer szabotálhatsz [R]-rel: ' +
           'lámpás mellett eloltod a lámpást, máshol feltakarítod a közeli mancsnyomokat. A farkasokkal nyersz.'
    },
    elder: {
      name: 'Vén', emoji: '🧓', team: 'village', color: '#c9a227',
      short: 'Az első farkastámadást túléled.',
      how: 'Az első támadásnál fellököd a farkast és elmenekülsz — a sikolyodat a környéken mindenki hallja. ' +
           'A második támadás, a méreg és az akasztófa viszont végez veled.'
    },
    cupid: {
      name: 'Ámor', emoji: '💘', team: 'village', color: '#e08bd0',
      short: 'Az első napon szerelmespárt alkotsz.',
      how: 'Az első napon menj oda két emberhez, és lőj rájuk [E]-vel (magadra is lőhetsz [R]-rel). Ők ' +
           'szerelmesek lesznek: egy szív mindig mutatja, merre a párjuk, és saját csatornájuk van (/sz). ' +
           'Ha egyikük meghal, a másik is. Ha ellentétes oldalról valók, csak ketten nyerhetnek.'
    },
    tanner: {
      name: 'Tímár', emoji: '🪢', team: 'tanner', color: '#b3805a',
      short: 'Csak akkor nyersz, ha felakasztanak.',
      how: 'Ha a falu akasztófára küld, egyedül te nyersz. Éjjelente egyszer [R]-rel hamis mancsnyomokat ' +
           'hagyhatsz pár másodpercig, hogy gyanúsnak tűnj.'
    },
    insomniac: {
      name: 'Éjjeliőr', emoji: '🔦', team: 'village', color: '#a99cf0',
      short: 'Kétszer messzebbre látsz a sötétben, és tudod, ki járt nálad.',
      how: 'Éjjel kétszer akkora a látóköröd, mint másoké — lámpás nélkül is. Hajnalban megtudod, ' +
           'járt-e valaki éjjel a házadban.'
    },
    mayor: {
      name: 'Polgármester', emoji: '🎩', team: 'village', color: '#e8c56a',
      short: 'Felfedheted magad — onnantól a szavazatod kettőt ér.',
      how: 'Nappal a főtéren [R]-rel felfedheted magad az egész falu előtt (egyszer a játékban). Onnantól ' +
           'mindenki tudja, ki vagy, és a szavazásnál meg az ítéletnél a szavazatod kettőt ér. ' +
           'Csak vigyázz: a farkasok is tudni fogják…'
    },
    // A Vadászat mód szerepe (a vérfarkas falu szereplistájában nem szerepel).
    gunner: {
      name: 'Vadász', emoji: '🔫', team: 'village', color: '#7fbf8e', hunt: true,
      short: 'Nálad a puska — lődd le a vérfarkast!',
      how: 'A puska a tarisznyádban van — [Q]: elővenni / eltenni (elővéve mindenki látja a kezedben). ' +
           'Célozz az egérrel, és kattints (vagy [E]); telefonon koppints oda, ahova lősz. Egylövetű: minden lövés után 2,5 mp az újratöltés. ' +
           'Ha a farkast találod, a falu nyer. De ha ártatlant lősz le, a lelkifurdalás téged is elvisz — és a puska a földre esik. Éjjel [F]: lámpás.'
    },
    // Csendes éj (karácsonyi minijáték)
    santa: {
      name: 'Gonosz Télapó', emoji: '🎅', team: 'wolf', teamText: 'Egyedül vagy mindenki ellen', color: '#e0524b', hunt: true,
      short: 'Vendégnek álcázva jársz köztük. Éjfélig mindenkivel végezned kell.',
      how: 'Vendégként nem tudsz ölni: tartsd nyomva az [R]-t 2 mp-ig, és felveszed a Télapó-ruhát (ezt a közelben látják!). ' +
           'Télapóként gyorsabb vagy, és [E]-vel (vagy kattintással) virgáccsal támadsz, 4 mp-enként. [R]-rel bármikor leveted a ruhát, hogy elvegyülj. ' +
           'Ha vendégként „kibontasz” egy ajándékot, valójában csapdát rejtesz bele, és máshol teszed le: aki kibontja, beleszalad. ' +
           'Vigyázz: valamelyik ajándékban Diótörő puskája lapul, a hógolyó megdermeszt, a jégcsap két szúrással végez veled. ' +
           'Ha a vendégek elég ajándékot kibontanak, vagy éjfélt üt az óra, vesztettél.'
    },
    guest: {
      name: 'Vendég', emoji: '🎁', team: 'village', teamText: 'A vendégek oldalán állsz', color: '#7fbf8e', hunt: true,
      short: 'Bontsátok ki az ajándékokat — és vigyázz, a Télapó köztetek van!',
      how: 'A házban ajándékok vannak: állj melléjük, és tartsd nyomva az [E]-t. Lehet bennük szén, szaloncukor (gyorsabb leszel), ' +
           'hógolyó ([Q]: elő, kattintás: dobás, a Télapót megdermeszti), jégcsap ([E] a Télapó mellett, két szúrás végez vele), ' +
           'őrangyal (40% eséllyel visszaveri a támadást) — és valamelyikben Diótörő puskája. Ha a Télapót lövöd le, nyertetek; ' +
           'ha ártatlant, te is meghalsz. Az egyik vendég a Gonosz Télapó: emberként jár köztetek, és ha egyedül maradsz, felveszi a ruháját. ' +
           'Figyeld a számlálót: ha valaki „kibont” egy csomagot, de a szám nem nő, az gyanús! Ha elég ajándék nyílik ki, vagy éjfélt üt az óra, nyertetek.'
    },
    // Bújócska (minijáték)
    seeker: {
      name: 'Kereső', emoji: '🔦', team: 'seek', teamText: 'A keresők csapatában vagy', color: '#e3bd6e', hunt: true,
      short: 'Találd meg mindet, mielőtt lejár az idő!',
      how: 'Az elején 30 másodpercig csukott szemmel számolsz, közben a többiek elbújnak. Utána keresd őket! ' +
           'A bújók lemásolják a mellettük álló tárgyat (hordó, láda, szénakazal, bokor…) — ugyanolyanok, mint a pályán álló igazi tárgyak. ' +
           '[E]: megbökni a tárgyat (vagy elkapni, akit álca nélkül látsz). Ha csak egy igazi hordó volt, egy pillanatra megtorpansz. ' +
           'Fél percenként minden bújó elkiáltja magát („Kukucs!”) — fülelj! A pisztollyal (célozz, kattints) messziről is lőhetsz a gyanús tárgyra; ha igazi tárgyat lősz, lassabban töltesz újra. Éjjel [F]: lámpás.'
    },
    hider: {
      name: 'Bújó', emoji: '🙈', team: 'hide', teamText: 'A bújók csapatában vagy', color: '#7fbf8e', hunt: true,
      short: 'Bújj el, és bírd ki, amíg lejár az idő!',
      how: 'Az elején 30 másodperced van elbújni, amíg a kereső számol. Állj egy tárgy mellé (hordó, láda, szénakazal, bokor…), és [R]: lemásolod — olyan leszel, mint ő. ' +
           'Álcában lassabban mozogsz, és nem beszélhetsz — állj be a többi tárgy közé, és ne mozdulj! ' +
           'Fél percenként minden bújó elkiáltja magát („Kukucs!”) — a kereső hallja, merről. Ha a kereső megbök, megvagy — onnantól szellemként nézheted a többieket. ' +
           'Ha lejár az idő, és legalább egy bújó megmaradt, a bújók nyernek.'
    },
    // Bombás fogócska (minijáték)
    runner: {
      name: 'Futó', emoji: '💥', team: 'bomb', teamText: 'Mindenki mindenki ellen', color: '#e0524b', hunt: true,
      short: 'Ne nálad robbanjon a bomba!',
      how: 'Egy játékosnál égő kanócú bomba van — a feje fölött látszik. Ha hozzáér valakihez, a bomba átszáll rá. ' +
           'Visszaadni nem lehet azonnal: akitől kaptad, 1,5 mp-ig védett. A bombás kicsit gyorsabb, így utol tud érni. ' +
           '[E]: eldobod — de csak ha van valaki a közeledben (a kör mutatja, meddig ér). A földön gurul a legközelebbi felé, és akit elér, annál lesz; ha mindenki elfut, visszagurul hozzád. Az utolsó 5 mp-ben már nem lehet eldobni. ' +
           'Hogy mikor robban, senki sem tudja — csak a ketyegés gyorsul a végén. Akinél felrobban, kiesik; jön az új bomba. ' +
           'Az nyer, aki utolsóként marad.'
    },
    // Túlélőverseny (minijáték)
    fighter: {
      name: 'Harcos', emoji: '⚔️', team: 'survive', teamText: 'Mindenki mindenki ellen', color: '#e3bd6e', hunt: true,
      short: 'Gyűjts felszerelést, és maradj utolsóként talpon!',
      how: 'Ládák vannak a pályán: állj melléjük, és tartsd nyomva az [E]-t — fegyver, páncél, pajzs, étel van bennük. ' +
           'Kattints a támadáshoz (a kard széles ívben suhint és hátralök, a kés gyors, hátba szúrva duplát sebez); az íjat tartsd nyomva, hogy felajzd, és engedd el. ' +
           'Jobb egérgomb vagy [Q]: pajzs fel — elölről mindent felfog, de lassabb vagy. 1–6 / görgő: mit tartasz a kezedben, [Tab]: táska, [G]: eldobod. ' +
           'Az elején 20 mp béke van. Később szűkül a kör — aki kívül marad, sebződik. Középen aranyláda is megjelenik. Az nyer, aki utolsóként marad talpon.'
    },
    // Sumo és spleef (minijátékok)
    wrestler: {
      name: 'Birkózó', emoji: '👊', team: 'sumo', teamText: 'Mindenki mindenki ellen', color: '#e3bd6e', hunt: true,
      short: 'Lökd ki a többieket a körből!',
      how: 'Kattints: meglököd, aki előtted áll (nyomva tartva erősebben). Jobb gomb vagy [Q]: nekirontasz — akibe beleütközöl, nagyot repül. ' +
           'Minden kapott lökéstől fáradtabb leszel (a százalék a fejed fölött), és annál messzebbre repülsz. Aki kikerül a körből, kiesik — fél perc múlva szűkülni kezd a kör. ' +
           'Az nyer, aki utolsóként bent marad.'
    },
    spleefer: {
      name: 'Tutajos', emoji: '🌊', team: 'spleef', teamText: 'Mindenki mindenki ellen', color: '#8ad0f6', hunt: true,
      short: 'Törd ki a deszkát a többiek alól!',
      how: 'Kattints egy deszkára a közeledben: megreped, és fél másodperc múlva letörik. Jobb gomb vagy [Q]: követ dobsz egy távolabbi deszkára. ' +
           'Akinek a lába alól eltűnik a deszka, a vízbe esik, és kiesik — figyeld a repedéseket, és lépj odébb! Egy idő után a tutaj magától is korhadni kezd. ' +
           'Az nyer, aki utolsóként a tutajon marad.'
    },
    doppelganger: {
      name: 'Alakváltó', emoji: '🎭', team: 'village', color: '#b07cf0', advanced: true,
      short: 'Az első napon lemásolsz valakit.',
      how: 'Az első napon érints meg valakit [E]-vel: attól kezdve az ő szerepe a tiéd, csapatostul. ' +
           'Ha az első éjszakáig nem másolsz, falusi maradsz.'
    }
  };

  /** Vadászat módban a farkas és a falusi mást csinál, mint a falu-játékban. */
  const HUNT_HOW = {
    werewolf: { short: 'Emberként jársz köztük — és senki sem tudja, ki vagy.',
      how: 'Emberként nem tudsz ölni: tartsd nyomva az [R]-t 2 mp-ig, és átváltozol farkassá (ezt a közelben látják!). ' +
           'Farkasként gyorsabb vagy, és [E]-vel támadsz (4 mp-enként). [R]-rel bármikor visszaváltozhatsz, hogy elvegyülj. ' +
           'A piros kör mutatja, meddig ér el a karmod. Mindenkit el kell kapnod, mielőtt felvirrad — de a vadásznál puska van. ' +
           'Emberként az aranyat is felszedheted. Éjjel a lámpások fénye messziről elárulja, ki merre jár.' },
    villager: { short: 'Gyűjtsd az aranyat, és maradj életben!',
      how: 'Járd be a falut, és szedd fel a csillogó aranyakat 🪙 (csak rájuk kell lépni). Figyeld, ki viselkedik gyanúsan. ' +
           'Ha a vadász meghal, a puskája a földre esik — [E]-vel felveheted, és te lehetsz az új vadász. ' +
           'Este besötétedik: [F]: lámpás — vele messzebbre látsz, de messziről látnak téged is. A falak mögé nem látni be.' }
  };

  /** A különleges szerepek az ajánlás sorrendjében. */
  const SPECIALS = ['seer', 'bodyguard', 'witch', 'hunter', 'mayor', 'littlegirl', 'minion', 'elder', 'cupid', 'mason',
                    'tanner', 'insomniac', 'doppelganger'];
  // Ezeket nem ajánljuk magunktól — tapasztalt társaságnak valók.
  const AUTO_SPECIALS = SPECIALS.filter(k => !ROLES[k].advanced);

  const MIN_PLAYERS = 3;
  const MAX_PLAYERS = 18;

  const cost = k => ROLES[k].count || 1;
  const teamOf = k => (ROLES[k] ? ROLES[k].team : 'village');
  const wolvesFor = n => (n <= 6 ? 1 : n <= 11 ? 2 : 3);
  const villagersFor = n => (n <= 7 ? 1 : n <= 11 ? 2 : n <= 15 ? 3 : 4);
  const maxWolves = n => Math.max(1, Math.min(4, Math.floor((n - 1) / 2)));

  /** Ajánlott összeállítás n játékosra: { wolves, roles: {kulcs: true} }. */
  /** Egyszerű módhoz csak a legkönnyebben érthető szerepek. */
  const SIMPLE_SPECIALS = ['seer', 'bodyguard', 'witch'];

  function recommend(n, simple) {
    n = Math.max(MIN_PLAYERS, n);
    const wolves = wolvesFor(n);
    let slots = n - wolves - villagersFor(n);
    const roles = {};
    for (const k of simple ? SIMPLE_SPECIALS : AUTO_SPECIALS) {
      if (cost(k) <= slots) { roles[k] = true; slots -= cost(k); }
    }
    return { wolves, roles };
  }

  function specialSlots(sel) {
    return SPECIALS.filter(k => sel.roles && sel.roles[k]).reduce((s, k) => s + cost(k), 0);
  }

  /** Hiba szövege, vagy null, ha az összeállítás indítható. */
  function validate(n, sel) {
    if (n < MIN_PLAYERS) return 'Legalább ' + MIN_PLAYERS + ' játékos kell.';
    if (!sel || !Number.isInteger(sel.wolves) || sel.wolves < 1) return 'Legalább egy vérfarkas kell.';
    if (sel.wolves > maxWolves(n)) return n + ' játékoshoz legfeljebb ' + maxWolves(n) + ' farkas lehet.';
    const villagers = n - sel.wolves - specialSlots(sel);
    if (villagers < 0) return 'Túl sok szerep: ' + (-villagers) + ' lappal több van, mint játékos.';
    return null;
  }

  /** A kiosztandó pakli (n lap): farkasok, különlegesek, a maradék falusi. */
  function buildDeck(n, sel) {
    const deck = [];
    for (let i = 0; i < sel.wolves; i++) deck.push('werewolf');
    for (const k of SPECIALS) if (sel.roles[k]) for (let i = 0; i < cost(k); i++) deck.push(k);
    while (deck.length < n) deck.push('villager');
    return deck;
  }

  /** Rövid, emberi összefoglaló: „2 farkas · Látnok, Testőr · 1 falusi”. */
  function describe(n, sel) {
    const sp = SPECIALS.filter(k => sel.roles[k]).map(k => ROLES[k].name + (cost(k) > 1 ? ' ×' + cost(k) : ''));
    const v = n - sel.wolves - specialSlots(sel);
    return [sel.wolves + ' farkas', sp.join(', '), v > 0 ? v + ' falusi' : ''].filter(Boolean).join(' · ');
  }

  return { ROLES, SPECIALS, SIMPLE_SPECIALS, HUNT_HOW, MIN_PLAYERS, MAX_PLAYERS, teamOf, wolvesFor, maxWolves, recommend, validate,
           buildDeck, describe, specialSlots };
});
