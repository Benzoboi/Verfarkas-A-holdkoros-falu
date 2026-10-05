/* Közös szerep-adatbázis: a szerver (CommonJS) és a böngésző (window.WW) is ezt használja. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WW = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROLES = {
    werewolf: {
      key: 'werewolf', name: 'Vérfarkas', emoji: '🐺', team: 'wolf', max: 2, color: '#e0524b',
      short: 'Rád vadászik a falu. Bújj el a tömegben!',
      desc: 'Éjjel felismered a másik vérfarkast. Ha egyedül vagy farkas, megnézhetsz egy középső lapot. Akkor nyersz, ha reggel egyetlen vérfarkast sem akasztanak fel.'
    },
    villager: {
      key: 'villager', name: 'Falusi', emoji: '🧑‍🌾', team: 'village', max: 3, color: '#6fa8dc',
      short: 'Mélyen alszol, semmit sem tudsz.',
      desc: 'Nincs éjszakai képességed, egy neszre sem ébredsz fel. Az egyetlen fegyvered a beszéd és a megérzés.'
    },
    mason: {
      key: 'mason', name: 'Szabadkőműves', emoji: '🧱', team: 'village', max: 2, color: '#9fd18a',
      short: 'Felismered a szövetséges társadat.',
      desc: 'Éjjel felismered a másik szabadkőművest. Ha nem látsz senkit, a másik szabadkőműves lapja középen lapul.'
    },
    seer: {
      key: 'seer', name: 'Látnok', emoji: '🔮', team: 'village', max: 1, color: '#8fb7ff',
      short: 'Meglesheted egy lapot — vagy kettőt középről.',
      desc: 'Éjjel megnézheted EGY játékostárs lapját, VAGY a középen lévő három lapból kettőt. Te vagy a falu legfontosabb információforrása.'
    },
    robber: {
      key: 'robber', name: 'Rabló', emoji: '🥷', team: 'village', max: 1, color: '#d9a441',
      short: 'Lapot cserélsz, és megnézed, mivé lettél.',
      desc: 'Elcserélheted a lapodat egy másik játékos lapjával, majd megnézed az újat. Innentől az új szerep szerint játszol (de az éjszakai képességét már nem használhatod).'
    },
    troublemaker: {
      key: 'troublemaker', name: 'Bajkeverő', emoji: '🃏', team: 'village', max: 1, color: '#e08bd0',
      short: 'Két másik játékos lapját cseréled meg — vakon.',
      desc: 'Megcserélheted két másik játékos lapját anélkül, hogy megnéznéd őket. Ők nem tudják, hogy megváltoztak.'
    },
    tanner: {
      key: 'tanner', name: 'Tímár', emoji: '🪢', team: 'tanner', max: 1, color: '#b3805a',
      short: 'Csak akkor nyersz, ha téged akasztanak fel.',
      desc: 'Meghalni vágysz. Egyedül akkor nyersz, ha reggel téged akasztanak fel — és ekkor a vérfarkasok is veszítenek. A falusiak csak akkor nyernek melletted, ha egy vérfarkas is meghal.'
    },
    drunk: {
      key: 'drunk', name: 'Részeges', emoji: '🍺', team: 'village', max: 1, color: '#c9a227',
      short: 'Középső lapra cserélsz — anélkül, hogy megnéznéd.',
      desc: 'Kötelezően kicseréled a lapodat egy középen lévő lapra, de NEM nézheted meg. Fogalmad sincs, mivé lettél reggelre.'
    },
    hunter: {
      key: 'hunter', name: 'Vadász', emoji: '🏹', team: 'village', max: 1, color: '#7fbf8e',
      short: 'Ha meghalsz, magaddal viszed a célpontodat.',
      desc: 'Ha reggel akasztófára kerülsz, az a játékos is meghal, akire szavaztál. Ezért gondold meg jól, kire mutatsz!'
    },
    insomniac: {
      key: 'insomniac', name: 'Éjjeli bagoly', emoji: '🦉', team: 'village', max: 1, color: '#a99cf0',
      short: 'Hajnal előtt megnézed a saját lapodat.',
      desc: 'Az éjszaka legvégén megnézed a saját lapodat: kiderül, hogy nyúlt-e hozzá valaki. Csak azt látod, mi lettél — azt nem, hogy ki cserélte el.'
    },
    minion: {
      key: 'minion', name: 'Csatlós', emoji: '😈', team: 'wolf', max: 1, color: '#c2603f',
      short: 'Ismered a farkasokat. Védd meg őket!',
      desc: 'Megtudod, kik a vérfarkasok — ők viszont nem tudják, ki vagy. A farkasokkal együtt nyersz, akkor is, ha téged akasztanak fel. Ha nincs farkas a játékosok közt, akkor nyersz, ha rajtad kívül bárki meghal.'
    },
    doppelganger: {
      key: 'doppelganger', name: 'Alakváltó', emoji: '🎭', team: 'village', max: 1, color: '#b07cf0',
      short: 'Lemásolod egy játékos szerepét — és az leszel.',
      desc: 'Az éjszaka legelején megnézed egy játékos lapját, és attól kezdve az a szereped (célostul, csapatostul). Ha aktív szerepet másoltál (látnok, rabló, bajkeverő, részeges), azonnal végre is hajtod a feladatát.'
    }
  };

  // A doboz szerinti sorrend a szerepválasztó rácshoz
  const PICK_ORDER = ['werewolf', 'villager', 'mason', 'seer', 'troublemaker', 'robber',
    'tanner', 'drunk', 'hunter', 'insomniac', 'minion', 'doppelganger'];

  // Éjszakai ébresztési sorrend (a mesélő / applikáció sorrendje)
  const NIGHT_STEPS = [
    { key: 'doppelganger', role: 'doppelganger', title: 'Alakváltó',
      text: 'Az alakváltó felébred, és megnézi egy játékos lapját.' },
    { key: 'dg-action', role: 'doppelganger', title: 'Alakváltó cselekszik',
      text: 'Az alakváltó végrehajtja a lemásolt szerep éjszakai feladatát.' },
    { key: 'werewolf', role: 'werewolf', title: 'Vérfarkasok',
      text: 'A vérfarkasok felébrednek és felismerik egymást.' },
    { key: 'minion', role: 'minion', title: 'Csatlós',
      text: 'A csatlós felébred, és megnézi, kik a vérfarkasok.' },
    { key: 'mason', role: 'mason', title: 'Szabadkőművesek',
      text: 'A szabadkőművesek felébrednek és felismerik egymást.' },
    { key: 'seer', role: 'seer', title: 'Látnok',
      text: 'A látnok felébred, és megnéz egy játékos lapot vagy két középső lapot.' },
    { key: 'robber', role: 'robber', title: 'Rabló',
      text: 'A rabló felébred, lapot cserélhet valakivel, majd megnézi az új lapját.' },
    { key: 'troublemaker', role: 'troublemaker', title: 'Bajkeverő',
      text: 'A bajkeverő felébred, és megcserélheti két másik játékos lapját.' },
    { key: 'drunk', role: 'drunk', title: 'Részeges',
      text: 'A részeges felébred, és lapot cserél az egyik középső lappal.' },
    { key: 'insomniac', role: 'insomniac', title: 'Éjjeli bagoly',
      text: 'Az éjjeli bagoly felébred, és megnézi a saját lapját.' },
    { key: 'dg-insomniac', role: 'doppelganger', title: 'Alakváltó — bagoly',
      text: 'Az alakváltó, ha éjjeli bagoly lett, megnézi a saját lapját.' }
  ];

  const CENTER_LABELS = ['Bal középső lap', 'Középső lap', 'Jobb középső lap'];

  function teamOfRole(role) {
    if (role === 'werewolf' || role === 'minion') return 'wolf';
    if (role === 'tanner') return 'tanner';
    return 'village';
  }

  /** Ajánlott összeállítás n játékoshoz (n+3 lap kell). */
  function suggestRoles(n) {
    const need = Math.max(4, n + 3);
    const priority = ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker', 'villager',
      'villager', 'villager', 'mason', 'mason', 'insomniac', 'minion', 'drunk', 'tanner',
      'hunter', 'doppelganger'];
    let out = priority.slice(0, Math.min(need, priority.length));
    // szabadkőműves csak párban kerülhet játékba
    if (out.filter(r => r === 'mason').length === 1) {
      const rest = priority.slice(out.length).filter(r => r !== 'mason');
      out = out.filter(r => r !== 'mason');
      while (out.length < need && rest.length) out.push(rest.shift());
    }
    while (out.length < need) out.push('villager');
    return out.slice(0, need);
  }

  /** Ellenőrzi az összeállítást. Visszatérés: null (rendben) vagy hibaüzenet. */
  function validateSelection(selected, playerCount) {
    const need = playerCount + 3;
    const counts = {};
    for (const r of selected) {
      if (!ROLES[r]) return 'Ismeretlen szerep: ' + r;
      counts[r] = (counts[r] || 0) + 1;
    }
    for (const r in counts) {
      if (counts[r] > ROLES[r].max) return ROLES[r].name + ' szerepből legfeljebb ' + ROLES[r].max + ' lehet.';
    }
    if ((counts.werewolf || 0) < 1) return 'Legalább egy vérfarkas lapnak játékban kell lennie.';
    if ((counts.mason || 0) === 1) return 'A szabadkőműveseket csak párban lehet játékba tenni.';
    if (selected.length !== need) {
      return 'Pontosan ' + need + ' lap kell (' + playerCount + ' játékos + 3 középre), most ' + selected.length + ' van kiválasztva.';
    }
    return null;
  }

  /** Nem hiba, csak jó tanács a szabálykönyvből. Visszatérés: null vagy szöveg. */
  function setupHint(selected) {
    const c = {};
    for (const r of selected) c[r] = (c[r] || 0) + 1;
    if (c.insomniac && !c.robber && !c.troublemaker) {
      return 'Az éjjeli bagolynak csak akkor van értelme, ha a rabló vagy a bajkeverő is játékban van — különben mindig ugyanazt látja.';
    }
    if ((c.werewolf || 0) === 1) {
      return 'Egyetlen vérfarkassal játszotok — izgalmas variáns, de nagyobb eséllyel marad farkas nélkül a falu.';
    }
    return null;
  }

  return { ROLES, PICK_ORDER, NIGHT_STEPS, CENTER_LABELS, teamOfRole, suggestRoles, validateSelection, setupHint };
});
