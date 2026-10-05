/* Klasszikus Vérfarkas (Thiercelieux) — szereptábla, szerver és böngésző közösen használja. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WWC = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROLES = {
    werewolf: {
      key: 'werewolf', name: 'Vérfarkas', emoji: '🐺', team: 'wolf', color: '#e0524b', count: 1,
      short: 'Minden éjjel áldozatot választotok.',
      desc: 'Minden éjjel felismeritek egymást, és közösen kiválasztjátok, ki ne érje meg a reggelt (a legtöbb szavazatot kapó áldozat hal meg). Akkor nyertek, ha annyian maradtok, mint a többiek.'
    },
    villager: {
      key: 'villager', name: 'Falusi', emoji: '🧑‍🌾', team: 'village', color: '#6fa8dc', count: 1,
      short: 'Nincs képességed — csak a fejed.',
      desc: 'Éjjel alszol, nappal beszélsz. Nincs semmilyen különleges képességed: az egyetlen fegyvered a figyelem és a meggyőzés.'
    },
    seer: {
      key: 'seer', name: 'Látnok', emoji: '🔮', team: 'village', color: '#8fb7ff', count: 1,
      short: 'Minden éjjel megnézed egy ember szerepét.',
      desc: 'Minden éjszaka kiválasztasz egy játékost, és megtudod a pontos szerepét. Te vagy a falu legerősebb fegyvere — és emiatt a farkasok első számú célpontja.'
    },
    witch: {
      key: 'witch', name: 'Boszorkány', emoji: '🧪', team: 'village', color: '#9fd18a', count: 1,
      short: 'Egy életmentő és egy méregital — egyszer-egyszer.',
      desc: 'Minden éjjel megtudod, kit szemeltek ki a farkasok. Egyetlen alkalommal megmentheted őt, és egyetlen alkalommal megmérgezhetsz bárkit. Ha elhasználtad, nincs több.'
    },
    bodyguard: {
      key: 'bodyguard', name: 'Testőr', emoji: '🛡️', team: 'village', color: '#7ec8e3', count: 1,
      short: 'Minden éjjel megvédesz valakit a falkától.',
      desc: 'Minden éjszaka kiválasztasz valakit — akár magadat is —, akit a vérfarkasok aznap éjjel nem tudnak megölni. Ugyanazt az embert nem védheted két éjjel egymás után. A méreg ellen nem véd a pajzsod.'
    },
    hunter: {
      key: 'hunter', name: 'Vadász', emoji: '🏹', team: 'village', color: '#7fbf8e', count: 1,
      short: 'Ha meghalsz, magaddal viszel valakit.',
      desc: 'Minden éjjel megcélzol valakit. Ha bármikor meghalsz — akár éjjel, akár akasztófán —, az elsül, és a megcélzott is meghal.'
    },
    cupid: {
      key: 'cupid', name: 'Ámor', emoji: '💘', team: 'village', color: '#e08bd0', count: 1,
      short: 'Az első éjjel szerelmespárt alkotsz.',
      desc: 'Az első éjszakán kiválasztasz két embert (akár magadat is) — ők szerelmesek lesznek, és megtudják egymást. Ha egyikük meghal, a másik is belehal a bánatba. Ha ellentétes oldalról valók, csak ketten nyerhetnek: ha rajtuk kívül senki sem marad életben.'
    },
    littlegirl: {
      key: 'littlegirl', name: 'Kislány', emoji: '👧', team: 'village', color: '#f0c26b', count: 1,
      short: 'Leselkedhetsz a farkasokra — de lebukhatsz.',
      desc: 'Minden éjjel kilesheted a takaró alól, ki az egyik farkas. Csakhogy ez veszélyes: időnként észreveszik, és a következő éjjel már tudni fogják a nevedet.'
    },
    mason: {
      key: 'mason', name: 'Szabadkőműves', emoji: '🧱', team: 'village', color: '#9fd18a', count: 2,
      short: 'Ketten vagytok, és tudjátok egymásról.',
      desc: 'Egy titkos társaság két tagja vagytok. Minden éjjel felismeritek egymást, tehát mindig tudjátok, ki tartja épp a másik szabadkőműves lapot. Ha egyedül ébredsz, a társad lapja gazdát cserélt vagy középen hever. Mindig párban kerültök a játékba.'
    },
    minion: {
      key: 'minion', name: 'Csatlós', emoji: '😈', team: 'wolf', color: '#c2603f', count: 1,
      short: 'Ismered a farkasokat — ők téged nem.',
      desc: 'Minden éjjel megtudod, kik éppen a vérfarkasok, ők viszont sosem tudják, ki vagy. Nem vagy farkas: a falka létszámába nem számítasz bele. A farkasokkal együtt nyersz — akkor is, ha közben meghalsz.'
    },
    tanner: {
      key: 'tanner', name: 'Tímár', emoji: '🪢', team: 'tanner', color: '#b3805a', count: 1,
      short: 'Csak akkor nyersz, ha téged akasztanak fel.',
      desc: 'Meghalni vágysz — de csak a saját kezed által nem megy. Egyedül akkor nyersz, ha a falu akasztófára küld: ilyenkor a játék azonnal véget ér, és rajtad kívül mindenki veszít. Ha a farkasok ölnek meg, hiába haltál meg.'
    },
    robber: {
      key: 'robber', name: 'Rabló', emoji: '🥷', team: 'village', color: '#d9a441', count: 1,
      short: 'Minden éjjel lapot lophatsz — és látod, mivé lettél.',
      desc: 'Minden éjszaka elcserélheted a lapodat egy másik játékos lapjával, és megnézed az újat. Aznap éjjel még a régi szereped szerint cselekedtél; a következő éjszakától már az új szerinted. Az áldozatod nem tudja, hogy megváltozott.'
    },
    troublemaker: {
      key: 'troublemaker', name: 'Bajkeverő', emoji: '🃏', team: 'village', color: '#e08bd0', count: 1,
      short: 'Két másik ember lapját cseréled meg — vakon.',
      desc: 'Minden éjszaka megcserélheted két másik játékos lapját anélkül, hogy megnéznéd őket. Egyikük sem tudja meg, hogy már nem az, aki volt.'
    },
    drunk: {
      key: 'drunk', name: 'Részeges', emoji: '🍺', team: 'village', color: '#c9a227', count: 1,
      short: 'Középső lapra cserélsz — anélkül, hogy megnéznéd.',
      desc: 'Minden éjszaka kicseréled a lapodat az egyik középen heverő lappal, de nem nézheted meg. Ha a részeges játékban van, három extra lap kerül középre. Sosem tudod, mivé lettél — hacsak valaki meg nem mondja.'
    },
    insomniac: {
      key: 'insomniac', name: 'Éjjeli bagoly', emoji: '🦉', team: 'village', color: '#a99cf0', count: 1,
      short: 'Hajnal előtt megnézed a saját lapodat.',
      desc: 'Minden éjszaka legvégén megnézed a saját lapodat: kiderül, nyúlt-e hozzá valaki. Azt viszont nem látod, ki tette. Csak akkor van értelme, ha a rabló, a bajkeverő vagy a részeges is játékban van.'
    },
    doppelganger: {
      key: 'doppelganger', name: 'Alakváltó', emoji: '🎭', team: 'village', color: '#b07cf0', count: 1,
      short: 'Az első éjjel lemásolsz valakit — és az leszel.',
      desc: 'Az első éjszaka legelején megnézed egy játékos lapját, és attól kezdve az a szereped, célostul és csapatostul — a következő éjszakákon is a lemásolt szerep szerint ébredsz. A lapod viszont alakváltó marad: a látnok csak annyit lát rólad, hogy alakváltó vagy, azt nem, kit másoltál le.'
    },
    elder: {
      key: 'elder', name: 'Vén', emoji: '🧓', team: 'village', color: '#c9a227', count: 1,
      short: 'Az első farkastámadást túléled.',
      desc: 'Régi, szívós csont vagy: az első vérfarkas-támadást megúszod, és reggel semmi sem árulja el, hogy próbálkoztak nálad. A második támadás viszont már végez veled — ahogy a méreg és az akasztófa is.'
    }
  };

  /* A falusi mindig „feltöltő” szerep, ezért nincs a választható extrák közt. */
  const SPECIALS = ['seer', 'witch', 'bodyguard', 'hunter', 'cupid', 'littlegirl', 'mason',
    'minion', 'tanner', 'elder', 'robber', 'troublemaker', 'drunk', 'insomniac', 'doppelganger'];
  const PICK_ORDER = ['werewolf', 'villager', 'seer', 'witch', 'bodyguard', 'hunter',
    'cupid', 'littlegirl', 'mason', 'minion', 'tanner', 'elder',
    'robber', 'troublemaker', 'drunk', 'insomniac', 'doppelganger'];

  /* Ezek a szerepek minden éjjel átrendezik, ki milyen lapot tart. */
  const SHUFFLERS = ['robber', 'troublemaker', 'drunk', 'doppelganger'];
  /** Kell-e három középső lap? Csak a részegesnek van rá szüksége. */
  const usesCenter = settings => !!(settings.roles && settings.roles.drunk);

  /**
   * Éjszakai ébresztési sorrend. `firstNightOnly`: csak az első éjjel fut le.
   * A halál-blokk (testőr → farkasok → kislány → boszorkány) szándékosan MEGELŐZI
   * a kavaró blokkot (rabló → bajkeverő → részeges → bagoly): az éjszaka áldozata
   * még az aznapi szerepek szerint dől el, a cserék pedig a másnapra hatnak.
   */
  const NIGHT_STEPS = [
    { key: 'doppelganger', role: 'doppelganger', firstNightOnly: true, title: 'Alakváltó',
      text: 'Az alakváltó felébred, és lemásolja egy játékos szerepét.' },
    { key: 'cupid', role: 'cupid', firstNightOnly: true, title: 'Ámor',
      text: 'Ámor felébred, és két embert szerelmesekké tesz.' },
    { key: 'lovers', role: 'cupid', firstNightOnly: true, title: 'Szerelmesek',
      text: 'A szerelmesek felébrednek, és megismerik egymást.' },
    { key: 'mason', role: 'mason', title: 'Szabadkőművesek',
      text: 'A szabadkőművesek felébrednek és felismerik egymást.' },
    { key: 'minion', role: 'minion', title: 'Csatlós',
      text: 'A csatlós felébred, és megnézi, kik a vérfarkasok.' },
    { key: 'seer', role: 'seer', title: 'Látnok',
      text: 'A látnok felébred, és megnézi egy játékos lapját.' },
    { key: 'bodyguard', role: 'bodyguard', title: 'Testőr',
      text: 'A testőr felébred, és pajzsot borít valakire erre az éjszakára.' },
    { key: 'werewolf', role: 'werewolf', title: 'Vérfarkasok',
      text: 'A vérfarkasok felébrednek, és kiválasztják az éjszaka áldozatát.' },
    { key: 'littlegirl', role: 'littlegirl', title: 'Kislány',
      text: 'A kislány kileshet a takaró alól — ha mer.' },
    { key: 'witch', role: 'witch', title: 'Boszorkány',
      text: 'A boszorkány felébred, megnézi az áldozatot, és dönt az italairól.' },
    { key: 'robber', role: 'robber', title: 'Rabló',
      text: 'A rabló felébred, lapot cserélhet valakivel, majd megnézi az új lapját.' },
    { key: 'troublemaker', role: 'troublemaker', title: 'Bajkeverő',
      text: 'A bajkeverő felébred, és megcserélheti két másik játékos lapját.' },
    { key: 'drunk', role: 'drunk', title: 'Részeges',
      text: 'A részeges felébred, és lapot cserél az egyik középső lappal.' },
    { key: 'hunter', role: 'hunter', title: 'Vadász',
      text: 'A vadász megcélozza azt, akit magával vinne.' },
    { key: 'insomniac', role: 'insomniac', title: 'Éjjeli bagoly',
      text: 'Az éjjeli bagoly felébred, és hajnal előtt megnézi a saját lapját.' }
  ];

  /** Csapat: a csatlós a farkasokkal nyer, de nem farkas; a tímár magának játszik. */
  function teamOfRole(role) {
    if (role === 'werewolf' || role === 'minion') return 'wolf';
    if (role === 'tanner') return 'tanner';
    return 'village';
  }

  /** Ajánlott vérfarkasszám n játékoshoz. */
  function suggestWolves(n) {
    if (n <= 6) return 1;   // kis létszámnál két farkas azonnal megnyerné a játékot
    if (n <= 11) return 2;
    if (n <= 15) return 3;
    return 4;
  }

  /** Ajánlott extra szerepek n játékoshoz. */
  function suggestSpecials(n) {
    const out = {};
    SPECIALS.forEach(k => { out[k] = false; });
    out.seer = true;
    if (n >= 7) out.witch = true;
    if (n >= 8) out.hunter = true;
    if (n >= 9) out.bodyguard = true;
    if (n >= 11) out.cupid = true;
    if (n >= 13) out.littlegirl = true;
    if (n >= 15) out.mason = true;
    return out;
  }

  /** Hány lapot foglal egy extra szerep (a szabadkőműves párban jön). */
  const slotsOf = key => (ROLES[key] && ROLES[key].count) || 1;

  /** A beállításokból összeállítja a tényleges paklit (pontosan n lap). */
  function buildDeck(settings, n) {
    const deck = [];
    for (let i = 0; i < settings.wolves; i++) deck.push('werewolf');
    for (const k of SPECIALS) {
      if (settings.roles && settings.roles[k]) {
        for (let i = 0; i < slotsOf(k); i++) deck.push(k);
      }
    }
    while (deck.length < n) deck.push('villager');
    return deck;
  }

  /** Hány helyet foglalnak a bekapcsolt extrák. */
  function specialSlots(settings) {
    return SPECIALS.reduce((sum, k) => sum + (settings.roles && settings.roles[k] ? slotsOf(k) : 0), 0);
  }

  /** Ellenőrzés. Visszatérés: null (rendben) vagy hibaüzenet. */
  function validateSetup(settings, n) {
    const wolves = settings.wolves | 0;
    if (wolves < 1) return 'Legalább egy vérfarkas kell.';
    // A részeges 3 extra lapot tesz középre, tehát annyival több szerep fér bele.
    const room = n + (usesCenter(settings) ? 3 : 0);
    const used = wolves + specialSlots(settings);
    if (used > room) {
      return 'Túl sok szerep: ' + used + ' lap, de csak ' + room + ' hely van. Kapcsolj ki valamit.';
    }
    if (wolves * 2 >= n) {
      return 'Túl sok a vérfarkas (' + wolves + ' / ' + n + ' fő) — így a farkasok azonnal nyernének.';
    }
    return null;
  }

  return {
    ROLES, SPECIALS, PICK_ORDER, NIGHT_STEPS, SHUFFLERS, usesCenter, teamOfRole,
    suggestWolves, suggestSpecials, buildDeck, specialSlots, slotsOf, validateSetup
  };
});
