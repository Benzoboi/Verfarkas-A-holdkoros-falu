/* A bolt kínálata és a ruhatár szabályai — a szerver és a böngésző közösen használja.
   Egy kinézet (look) mezői: bőr, haj, frizura, tunika színe (ingyenesek), valamint
   kalap, kiegészítő, ing szabása, nadrág, cipő és kisállat (ezek egy része a boltban vehető). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FALU_SHOP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Hány változat van egy-egy helyen (a rajzoló ugyanennyit ismer).
  // fur: vérfarkas-bunda; pv: a kisállat színváltozata (csak tojásból); pacc: kisállat-kiegészítő;
  // kfx: ölési effekt (farkasként); dfx: halál-effekt (amikor téged ér a vég).
  const SLOTS = { skin: 4, hair: 8, style: 5, tunic: 12, hat: 36, extra: 25, shirt: 26, pants: 14, shoes: 10, pet: 25,
                  fur: 13, pv: 5, pacc: 11, kfx: 9, dfx: 8, trail: 10 };
  // Ezek mindig ingyenesek (minden változatuk)
  const ALWAYS_FREE = ['skin', 'hair', 'style', 'tunic'];

  const SLOT_NAMES = { hat: 'Fejfedők', extra: 'Kiegészítők', shirt: 'Felsők', pants: 'Nadrágok', shoes: 'Cipők', pet: 'Kisállatok',
                       fur: 'Farkasbundák', pacc: 'Állatkellékek', kfx: 'Ölési effektek', dfx: 'Halál-effektek', egg: 'Tojások',
                       trail: 'Lábnyomok', emote: 'Emote-ok' };
  const SLOT_EMOJI = { hat: '🎩', extra: '🕶️', shirt: '👕', pants: '👖', shoes: '👢', pet: '🐾', fur: '🐺', pacc: '🎀', kfx: '💥', dfx: '👻', egg: '🥚', trail: '✨', emote: '🎵' };
  // Ezek elárulnák, ki a farkas: a többiek nem kapják meg (csak a farkasalak sorában, név nélkül).
  const PRIVATE = ['fur', 'kfx'];

  // [hely, változat, név, ár] — a 0 ár ingyenest jelent.
  const LIST = [
    ['hat', 0, 'Nincs kalap', 0], ['hat', 1, 'Szalmakalap', 0], ['hat', 2, 'Csuklya', 0],
    ['hat', 3, 'Kötött sapka', 60], ['hat', 4, 'Virágkoszorú', 80], ['hat', 5, 'Cilinder', 150],
    ['hat', 6, 'Arany korona', 600], ['hat', 7, 'Kalózkalap', 250], ['hat', 8, 'Boszorkánysüveg', 220],
    ['hat', 9, 'Vikingsisak', 300], ['hat', 10, 'Baseballsapka', 90], ['hat', 11, 'Farkasfül', 400],
    ['hat', 12, 'Lovagi sisak', 700], ['hat', 13, 'Szamurájsisak', 750], ['hat', 14, 'Varázslósüveg', 320], ['hat', 15, 'Glória', 900],
    ['hat', 16, 'Ördögszarv', 450], ['hat', 17, 'Fejhallgató', 280], ['hat', 18, 'Kalózkendő', 160], ['hat', 19, 'Szakácssapka', 140],
    ['hat', 20, 'Cowboykalap', 260], ['hat', 21, 'Mikulássapka', 200], ['hat', 22, 'Lángkorona', 1500], ['hat', 23, 'Tökfej', 550],
    ['hat', 24, 'Űrhajós sisak', 1100], ['hat', 25, 'Nyuszifül', 180],
    ['hat', 26, 'Macskafül', 250], ['hat', 27, 'Medvefül', 250], ['hat', 28, 'Tűzoltósisak', 320], ['hat', 29, 'Rizskalap', 200],
    ['hat', 30, 'Pizsamasapka', 170], ['hat', 31, 'Papírkorona', 120], ['hat', 32, 'Pilótasisak', 340], ['hat', 33, 'Unikornisszarv', 500],
    ['hat', 34, 'Szombrero', 380], ['hat', 35, 'Gombakalap', 420],
    ['extra', 0, 'Semmi', 0], ['extra', 1, 'Szakáll', 0], ['extra', 2, 'Szemüveg', 70], ['extra', 3, 'Sál', 60],
    ['extra', 4, 'Kalóz szemkötő', 180], ['extra', 5, 'Pödrött bajusz', 120], ['extra', 6, 'Monokli', 200], ['extra', 7, 'Vámpírfogak', 350],
    ['extra', 8, 'Napszemüveg', 220], ['extra', 9, 'Aranylánc', 600], ['extra', 10, 'Kendőmaszk', 190], ['extra', 11, 'Sebhely', 150],
    ['extra', 12, 'Bohócorr', 110], ['extra', 13, 'Denevérszárny', 1300],
    ['extra', 14, 'Angyalszárny', 1100], ['extra', 15, 'Sárkányszárny', 1400], ['extra', 16, 'Pillangószárny', 1000], ['extra', 17, 'Hátizsák', 350],
    ['extra', 18, 'Szívszemüveg', 160], ['extra', 19, 'Orvosi maszk', 90], ['extra', 20, 'Virág a fülnél', 100], ['extra', 21, 'Pipa', 210],
    ['extra', 22, 'Medál', 520], ['extra', 23, 'Szeplők', 60], ['extra', 24, 'Tündérfül', 380],
    ['shirt', 0, 'Sima tunika', 0], ['shirt', 1, 'Csíkos ing', 90], ['shirt', 2, 'Kockás flanel', 120],
    ['shirt', 3, 'Mellényes ing', 160], ['shirt', 4, 'Láncing', 380], ['shirt', 5, 'Vámpírköpeny', 500],
    ['shirt', 6, 'Lovagi páncél', 900], ['shirt', 7, 'Tech fleece', 650], ['shirt', 8, 'Kapucnis pulóver', 240], ['shirt', 9, 'Bőrdzseki', 480],
    ['shirt', 10, 'Varázslóköpeny', 520], ['shirt', 11, 'Kalózkabát', 460], ['shirt', 12, 'Szamurájpáncél', 950], ['shirt', 13, 'Szmoking', 700],
    ['shirt', 14, 'Focimez', 300], ['shirt', 15, 'Nindzsaruha', 420], ['shirt', 16, 'Terepmintás dzseki', 340], ['shirt', 17, 'Arany díszpáncél', 2500],
    ['shirt', 18, 'Hawaii ing', 280], ['shirt', 19, 'Kertésznadrág', 220], ['shirt', 20, 'Karácsonyi pulcsi', 260], ['shirt', 21, 'Méhecske-csíkos', 190],
    ['shirt', 22, 'Laborköpeny', 400], ['shirt', 23, 'Szivárványos pulóver', 360], ['shirt', 24, 'Szakácskabát', 240], ['shirt', 25, 'Űrruha', 1000],
    ['pants', 0, 'Barna nadrág', 0], ['pants', 1, 'Fekete nadrág', 0], ['pants', 2, 'Farmer', 60], ['pants', 3, 'Zöld vadásznadrág', 70],
    ['pants', 4, 'Piros bricsesz', 90], ['pants', 5, 'Fehér nadrág', 80], ['pants', 6, 'Kockás nadrág', 140], ['pants', 7, 'Aranyhímzéses', 420],
    ['pants', 8, 'Terepmintás', 180], ['pants', 9, 'Tech fleece jogger', 450], ['pants', 10, 'Lovagi lábvért', 600], ['pants', 11, 'Melegítő csíkkal', 220],
    ['pants', 12, 'Szakadt farmer', 160], ['pants', 13, 'Skót kilt', 260],
    ['shoes', 0, 'Bocskor', 0], ['shoes', 1, 'Lovaglócsizma', 80], ['shoes', 2, 'Piros cipő', 70],
    ['shoes', 3, 'Fehér cipő', 70], ['shoes', 4, 'Aranycipő', 450], ['shoes', 5, 'Mezítláb', 20],
    ['shoes', 6, 'Lovagi vascipő', 400], ['shoes', 7, 'Sneaker', 260], ['shoes', 8, 'Neon cipő', 380], ['shoes', 9, 'Varázscipő', 300],
    ['pet', 0, 'Nincs kisállat', 0], ['pet', 1, 'Fekete macska', 300], ['pet', 2, 'Kutyus', 300], ['pet', 3, 'Denevér', 450],
    ['pet', 4, 'Holló', 400], ['pet', 5, 'Béka', 250], ['pet', 6, 'Kis sárkány', 1200],
    ['pet', 7, 'Róka', 500], ['pet', 8, 'Bagoly', 550], ['pet', 9, 'Nyuszi', 280], ['pet', 10, 'Kis szellem', 800],
    ['pet', 11, 'Pingvin', 600], ['pet', 12, 'Főnix', 2000], ['pet', 13, 'Teknős', 350], ['pet', 14, 'Csontkutya', 900],
    ['pet', 15, 'Egyszarvú', 1800], ['pet', 16, 'Farkaskölyök', 1000],
    ['pet', 17, 'Panda', 900], ['pet', 18, 'Mosómedve', 520], ['pet', 19, 'Sün', 400], ['pet', 20, 'Csibe', 300],
    ['pet', 21, 'Kis robot', 1100], ['pet', 22, 'Pillangó', 1500], ['pet', 23, 'Hóember', 600], ['pet', 24, 'Kis dínó', 1400],
    ['fur', 0, 'Szürke bunda', 0], ['fur', 1, 'Éjfekete', 400], ['fur', 2, 'Ezüst', 550], ['fur', 3, 'Vörös', 450],
    ['fur', 4, 'Albínó', 700], ['fur', 5, 'Erdei barna', 300], ['fur', 6, 'Sebhelyes veterán', 650], ['fur', 7, 'Fagyos', 900],
    ['fur', 8, 'Lángoló', 1200], ['fur', 9, 'Ősfarkas', 2200], ['fur', 10, 'Arany', 3000], ['fur', 11, 'Zombi', 800], ['fur', 12, 'Árnyék', 1500],
    ['pacc', 0, 'Semmi', 0], ['pacc', 1, 'Piros nyakörv', 80], ['pacc', 2, 'Csengős nyakörv', 150], ['pacc', 3, 'Masni', 120],
    ['pacc', 4, 'Kis cilinder', 260], ['pacc', 5, 'Kis korona', 600], ['pacc', 6, 'Partisapka', 140], ['pacc', 7, 'Kis varázslósüveg', 300],
    ['pacc', 8, 'Glória', 800], ['pacc', 9, 'Tüskés nyakörv', 220], ['pacc', 10, 'Mikulássapka', 180],
    ['kfx', 0, 'Csak vér', 0], ['kfx', 1, 'Denevérraj', 700], ['kfx', 2, 'Holdfény', 900], ['kfx', 3, 'Füstfelhő', 500],
    ['kfx', 4, 'Rózsaszirmok', 600], ['kfx', 5, 'Lángcsóva', 1100], ['kfx', 6, 'Villámcsapás', 1400], ['kfx', 7, 'Varjak', 800], ['kfx', 8, 'Vérhold', 2000],
    ['dfx', 0, 'Semmi különös', 0], ['dfx', 1, 'Felszálló lélek', 400], ['dfx', 2, 'Csillagpor', 500], ['dfx', 3, 'Galambok', 600],
    ['dfx', 4, 'Pillangók', 450], ['dfx', 5, 'Sírkő', 700], ['dfx', 6, 'Konfetti', 350], ['dfx', 7, 'Jégszilánkok', 800],
    ['trail', 0, 'Nincs lábnyom', 0], ['trail', 1, 'Szikrák', 250], ['trail', 2, 'Rózsaszirmok', 300], ['trail', 3, 'Hópelyhek', 250],
    ['trail', 4, 'Lángnyom', 450], ['trail', 5, 'Szívecskék', 300], ['trail', 6, 'Csillagpor', 400], ['trail', 7, 'Falevelek', 200],
    ['trail', 8, 'Buborékok', 300], ['trail', 9, 'Szivárvány', 900],
    // Emote-ok: nem viseled, hanem megveszed, és bármikor eljátszhatod (B betű vagy az Emote gomb).
    ['emote', 0, 'Integetés', 0], ['emote', 1, 'Meghajlás', 0], ['emote', 2, 'Taps', 0], ['emote', 3, 'Tánc', 300],
    ['emote', 4, 'Piruett', 250], ['emote', 5, 'Ugrálás', 200], ['emote', 6, 'Izmozás', 350], ['emote', 7, 'Hátraszaltó', 600],
    ['emote', 8, 'Üvöltés a holdra', 500], ['emote', 9, 'Szívecskék', 300]
  ];
  // Rövid leírás a látványos (nem ruha) darabokhoz.
  const DESC = {
    'kfx:0': 'Karomvillanás és vérspriccelés.', 'kfx:1': 'Az áldozatból denevérek rebbennek szét.', 'kfx:2': 'Hideg holdsugár csap le az áldozatra.',
    'kfx:3': 'Fekete füstfelhő robban szét.', 'kfx:4': 'Vérvörös rózsaszirmok hullanak.', 'kfx:5': 'Lángcsóva csap fel a helyén.',
    'kfx:6': 'Villám vág le az égből, mennydörgéssel.', 'kfx:7': 'Károgó varjúcsapat száll fel.', 'kfx:8': 'Vörös hold-gyűrű hullámzik szét — mindenki látja, ki volt a vacsora.',
    'dfx:0': 'Egyszerűen összeesel.', 'dfx:1': 'A lelked lassan felszáll az égbe.', 'dfx:2': 'Csillogó csillagpor marad utánad.',
    'dfx:3': 'Fehér galambok rebbennek fel.', 'dfx:4': 'Színes pillangók szállnak szét.', 'dfx:5': 'Egy kis sírkő bukkan fel a helyeden.',
    'dfx:6': 'Konfetti! Legalább vidáman mész el.', 'dfx:7': 'Jégszilánkokra törsz szét.',
    'trail:0': 'Séta közben nem hagysz nyomot.', 'trail:1': 'Arany szikrák pattognak a lépteid nyomán.', 'trail:2': 'Vörös rózsaszirmok hullanak utánad.',
    'trail:3': 'Hópelyhek kavarognak a nyomodban.', 'trail:4': 'Apró lángnyelvek csapnak fel, ahol jársz.', 'trail:5': 'Szívecskék szállnak fel a lépteidből.',
    'trail:6': 'Csillagpor csillog utánad.', 'trail:7': 'Őszi falevelek kavarognak mögötted.', 'trail:8': 'Buborékok szállnak fel, ahol elmész.',
    'trail:9': 'Szivárványos csík fut a nyomodban.',
    'emote:0': 'Barátságos integetés.', 'emote:1': 'Elegáns meghajlás.', 'emote:2': 'Tapsolsz, csillagok pattognak.', 'emote:3': 'Táncra perdülsz, szól a zene.',
    'emote:4': 'Pörgés-forgás, mint egy balerina.', 'emote:5': 'Ugrálsz örömödben.', 'emote:6': 'Megmutatod az izmaidat.',
    'emote:7': 'Hátraszaltó a levegőben!', 'emote:8': 'Felüvöltesz a holdra (farkasként is ijesztő).', 'emote:9': 'Szívecskéket szórsz magad körül.'
  };
  const ITEMS = LIST.map(([slot, v, name, price]) => ({ id: slot + ':' + v, slot, v, name, price, desc: DESC[slot + ':' + v] }));

  const DEFAULT_LOOK = { skin: 0, hair: 0, style: 0, tunic: 0, hat: 0, extra: 0, shirt: 0, pants: 0, shoes: 0, pet: 0, fur: 0, pv: 0, pacc: 0, kfx: 0, dfx: 0, trail: 0 };

  /* --------------------------------- vadászat: felszerelés a kör érméiből */

  // A körben felszedett érméből vehető (V / Vásár gomb); amit elköltesz, azt nem viszed haza aranynak.
  // qty: egy vásárlás mennyi, cap: egyszerre legfeljebb ennyi lehet nálad.
  const GEAR = [
    { key: 'talisman', price: 5, qty: 1, cap: 1, name: 'Szerencsetalizmán', icon: 'clover',
      desc: '40% eséllyel visszaveri a farkas támadását: ő megtántorodik, te elugrasz. Ha rád támadnak, elhasználódik.' },
    { key: 'knife', price: 6, qty: 1, cap: 1, name: 'Kis kés', icon: 'knife',
      desc: 'Ha a farkas (farkasalakban) melletted van: E — beledöfsz. 3 mp-re megbénul, utána lassabb; két szúrás megöli.' },
    { key: 'arrow', price: 8, qty: 2, cap: 4, name: 'Íj (2 nyíl)', icon: 'bow',
      desc: 'Q: elő az íjat, célozz, lőj (5 kocka). Farkasalakban egy nyíl megöli; embert csak megtántorít.' }
  ];

  /* ----------------------------------------------------- tojások (Bori néni) */

  // Ritkaság szerint csoportosított kisállatok; a tojás előbb ritkaságot sorsol, aztán azon belül állatot.
  const TIERS = [
    { id: 'common', name: 'Gyakori', color: '#b8b0a4', pets: [1, 2, 5, 9, 13, 19, 20] },
    { id: 'uncommon', name: 'Ritkább', color: '#5ac85a', pets: [3, 4, 7, 8, 11, 18, 23] },
    { id: 'rare', name: 'Ritka', color: '#4a9aff', pets: [10, 14, 16, 17, 21] },
    { id: 'epic', name: 'Epikus', color: '#b45aff', pets: [6, 15, 22, 24] },
    { id: 'legend', name: 'Legendás', color: '#ffb02a', pets: [12] }
  ];
  // Színváltozatok: a tojásból kikelő állat kis eséllyel különleges bundát kap.
  const VARIANTS = [
    { v: 0, name: 'Normál', color: '#b8b0a4' }, { v: 1, name: 'Jeges', color: '#8ae0ff' }, { v: 2, name: 'Arany', color: '#ffd040' },
    { v: 3, name: 'Szellemjárta', color: '#c8f0ff' }, { v: 4, name: 'Árnyék', color: '#c04aff' }
  ];
  // Esélyek százalékban: tiers = a ritkaságok, variants = Jeges, Arany, Szellemjárta, Árnyék.
  const EGGS = [
    { id: 'kis', name: 'Fürjtojás', price: 100, refund: 40, tiers: [75, 21, 3.5, 0.5, 0], variants: [3, 1, 0.5, 0] },
    { id: 'erdei', name: 'Erdei tojás', price: 250, refund: 100, tiers: [60, 28, 9, 2.5, 0.5], variants: [6, 2.5, 1.5, 0.5] },
    { id: 'hold', name: 'Holdtojás', price: 900, refund: 360, tiers: [25, 35, 25, 11, 4], variants: [12, 6, 4, 2] }
  ];
  const tierOf = pet => TIERS.find(t => t.pets.includes(pet)) || TIERS[0];
  const variantId = (pet, pv) => 'pet:' + pet + '@' + pv;

  /** Egy tojás feltörése: { pet, pv, tier } (rand: 0..1 közötti számokat adó függvény). */
  function rollEgg(eggId, rand) {
    const egg = EGGS.find(e => e.id === eggId);
    if (!egg) return null;
    const pickW = ws => { let r = rand() * ws.reduce((a, b) => a + b, 0); for (let i = 0; i < ws.length; i++) { r -= ws[i]; if (r < 0) return i; } return ws.length - 1; };
    const ti = pickW(egg.tiers);
    const tier = TIERS[ti];
    const pet = tier.pets[Math.floor(rand() * tier.pets.length)];
    const vr = rand() * 100;
    let pv = 0, acc = 0;
    for (let i = 0; i < egg.variants.length; i++) { acc += egg.variants[i]; if (vr < acc) { pv = i + 1; break; } }
    return { pet, pv, tier: tier.id };
  }

  /* --------------------------------------------------- hűség (a kisállatoké) */

  // Ennyi közös játék után lép szintet a kisállat (1–5 szív).
  const LOYALTY = [0, 3, 8, 15, 30];
  const loyaltyOf = games => { let lv = 0; for (const n of LOYALTY) if ((games | 0) >= n) lv++; return lv; };
  /** Kisállatnév: rövid, csak betű, szám, szóköz, kötőjel. */
  const cleanPetName = s => String(s || '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);

  function cleanLook(raw, fallback) {
    const fb = Object.assign({}, DEFAULT_LOOK, fallback || {});
    const out = {};
    for (const k of Object.keys(SLOTS)) {
      const v = raw && Number.isInteger(raw[k]) ? raw[k] : NaN;
      out[k] = v >= 0 && v < SLOTS[k] ? v : (Number.isInteger(fb[k]) && fb[k] >= 0 && fb[k] < SLOTS[k] ? fb[k] : 0);
    }
    return out;
  }

  const itemOf = (slot, v) => ITEMS.find(i => i.slot === slot && i.v === v);
  /** Felveheti-e: ingyenes, vagy megvette. */
  function wearable(slot, v, owned) {
    if (ALWAYS_FREE.includes(slot)) return true;
    if (slot === 'pv') return v === 0;
    const it = itemOf(slot, v);
    if (!it) return false;
    if (it.price === 0 || (owned || []).includes(it.id)) return true;
    // Tojásból kikelt kisállat (bármelyik színváltozata) a tiéd.
    return slot === 'pet' && (owned || []).some(id => id.startsWith(it.id + '@'));
  }
  /** Az egész kinézet felvehető-e (a színváltozat csak ahhoz a kisállathoz jár, amelyikből kikelt). */
  function lookAllowed(look, owned) {
    for (const slot of Object.keys(SLOTS)) if (slot !== 'pv' && !wearable(slot, look[slot], owned)) return false;
    if (look.pv && (!look.pet || !(owned || []).includes(variantId(look.pet, look.pv)))) return false;
    return true;
  }
  /** A többieknek küldött kinézet: a farkast leleplező darabok nélkül. */
  function publicLook(look) {
    const out = Object.assign({}, look);
    for (const k of PRIVATE) delete out[k];
    return out;
  }

  function randomFreeLook(seed) {
    let s = seed >>> 0;
    const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = slot => { const free = ITEMS.filter(i => i.slot === slot && i.price === 0); return free[Math.floor(r() * free.length)].v; };
    return {
      skin: Math.floor(r() * SLOTS.skin), hair: Math.floor(r() * SLOTS.hair), style: Math.floor(r() * SLOTS.style), tunic: Math.floor(r() * SLOTS.tunic),
      hat: r() < 0.6 ? 0 : pick('hat'), extra: r() < 0.6 ? 0 : pick('extra'), shirt: 0, pants: pick('pants'), shoes: 0, pet: 0,
      fur: 0, pv: 0, pacc: 0, kfx: 0, dfx: 0, trail: 0
    };
  }

  /* Jutalmak egy játék végén (arany). A vadászatkor felszedett érmék darabonként 2 aranyat érnek. */
  const REWARDS = {
    play: 20,          // részvétel
    win: 60,           // a győztes csapat tagjai
    winWolf: 120,      // farkasként nyerni
    survive: 20,       // a végén életben maradni
    kill: 15,          // farkasként minden áldozat
    wolfShot: 100,     // lelőtted a vérfarkast (vadászat)
    daily: 100,        // a nap első győzelme
    coin: 2            // egy felszedett érme
  };

  /* -------------------------------------------------- tapasztalat és szint */

  // A következő szinthez 100 × (jelenlegi szint) XP kell: 1→2: 100, 2→3: 200, … (összesen 50·L·(L−1)).
  const xpToReach = L => 50 * L * (L - 1);
  const levelOf = xp => { let L = 1; while (xpToReach(L + 1) <= (xp | 0)) L++; return L; };
  /** Egy kör tapasztalata. */
  const xpFor = s => 25 + (s.won ? 50 : 0) + (s.won && s.wolf ? 25 : 0) + (s.alive ? 15 : 0) + 15 * (s.kills | 0) + (s.wolfShot ? 50 : 0) + (s.coins | 0);
  /** Szintlépéskor járó arany (minden ötödik szint dupla). */
  const levelReward = L => 25 * L * (L % 5 === 0 ? 2 : 1);

  return { SLOTS, SLOT_NAMES, SLOT_EMOJI, ITEMS, ALWAYS_FREE, PRIVATE, DEFAULT_LOOK, REWARDS, TIERS, VARIANTS, EGGS, LOYALTY,
           cleanLook, wearable, lookAllowed, publicLook, randomFreeLook, itemOf, rollEgg, tierOf, variantId, loyaltyOf, cleanPetName,
           xpToReach, levelOf, xpFor, levelReward, GEAR };
});
