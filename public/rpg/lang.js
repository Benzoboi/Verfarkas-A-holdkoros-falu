/* Holdkóros Vidék – nyelvi fájl (magyar és angol). Minden játékos-szöveg innen jön. */
(function (root) {
  'use strict';
  const L = {
    hu: {
      title: 'Holdkóros Vidék', subtitle: 'A holdkór szétömlött a Vidéken. Fogj fegyvert.',
      loading: 'Betöltés…', need_login: 'Előbb jelentkezz be a Fogadóban.', to_hub: 'Vissza a Fogadóba', disabled: 'Az RPG mód még nincs bekapcsolva ezen a szerveren.',
      chars: 'Karaktereid', new_char: 'Új karakter', play: 'Indulás', del: 'Törlés', del_confirm: 'Biztosan törlöd ezt a karaktert? Nem visszavonható.',
      name: 'Név', cls: 'Osztály', create: 'Létrehozás', cancel: 'Mégse', soon: 'hamarosan', level: 'szint', slots_left: '{0} / {1} hely',
      bad_name: 'A név 2–18 karakter, betűvel kezdődjön.', bad_class: 'Ez az osztály még nem játszható.', max_chars: 'Fiókonként legfeljebb 3 karakter lehet.', name_taken: 'Ez a név már foglalt.',
      replaced: 'Ez a karakter egy másik lapon vagy eszközön lépett be.', disconnected: 'Megszakadt a kapcsolat. Újracsatlakozás…',
      classes: {
        vasgyam: ['Vasgyám', 'Páncélos védő. Pajzzsal fog, terel, a sűrűjében erős.'],
        hajnalvadasz: ['Hajnalvadász', 'Távolsági sebző, csapdákkal.'],
        garaboncias: ['Garabonciás', 'Viharmágus, területi varázslatok.'],
        taltos: ['Táltos', 'Gyógyító és alakváltó támogató.'],
        arnyjaro: ['Árnyjáró', 'Gyors orvtámadó.'],
        holdkoros: ['Holdkóros', 'Alakváltó közelharcos, kockázat és jutalom.']
      },
      res: { vasgyam: 'Elszántság' }, hp: 'Életerő', sta: 'Erőnlét', xp: 'Tapasztalat', silver: 'ezüst',
      ab: {
        lmb: ['Alaptámadás', 'Fegyvercsapás maga előtt. +5 Elszántság találatonként.'],
        rmb: ['Pajzsfal', 'Tartva: az elölről jövő sebzés −60%, mozgás −50%. Blokkonként −8 Erőnlét; ha elfogy, 1 mp-ig kibillensz. Pajzs kell hozzá.'],
        q: ['Pajzsdöfés', '2 mezős előrelökés: 90% fegyver + 0,8 × szint sebzés, 1 mp kábulás, sok fenyegetés.'],
        e: ['Hívó kiáltás', '5 mezőn belül minden ellenfél 3 mp-ig téged támad.'],
        r: ['Vasbilincs', 'Lánc 7 mezőre: 70% fegyver sebzés, magadhoz rántod. Nehéz célhoz te húzódsz oda.'],
        roll: ['Gurulás', '2 mező, rövid sérthetetlenség. 40 Erőnlét.']
      },
      unlock_at: '{0}. szinten nyílik', cost: 'Költség: {0}', cooldown: 'Újratöltés: {0} mp',
      keys: { lmb: 'Bal egér', rmb: 'Jobb egér', q: 'Q', e: 'E', r: 'R', roll: 'Szóköz' },
      inv: 'Felszerelés és táska', bag: 'Táska', equip: 'Felszerelve', stats_title: 'Jellemzők', free_points: 'Szabad pont: {0}',
      stats: { ero: 'Erő', ugy: 'Ügyesség', ert: 'Értelem', kit: 'Kitartás', akarat: 'Akarat', szer: 'Szerencse' },
      stat_help: {
        ero: 'Vasgyámnál fő stat (sebzés). Mindenkinek: +0,6 páncél pontonként.', ugy: 'Gyorsaság (támadás).', ert: 'Újratöltés-csökkentés.',
        kit: 'Életerő.', akarat: 'Státusz-időtartam csökkentése, elemi ellenállás.', szer: 'Kritikus esély.'
      },
      derived: { hpMax: 'Életerő', armor: 'Páncél', dmg: 'Fegyversebzés', crit: 'Kritikus esély', critMul: 'Kritikus szorzó', haste: 'Gyorsaság', cdr: 'Újratöltés-csökk.', block: 'Blokkesély (pajzs)', move: 'Mozgás' },
      slots: { fo_kez: 'Fő kéz', mellek: 'Mellékkéz', fej: 'Fejfedő', mell: 'Mellvért', kesztyu: 'Kesztyű', ov: 'Öv', nadrag: 'Nadrág', csizma: 'Csizma', kopeny: 'Köpeny', nyakek: 'Nyakék', gyuru1: 'Gyűrű', gyuru2: 'Gyűrű', gyuru: 'Gyűrű' },
      rarity: ['', 'Kopott', 'Közönséges', 'Kiváló', 'Remek', 'Mesés', 'Legendás', 'Holdkeltette'],
      item: { ilvl: 'Tárgyszint {0}', dmg: '{0}–{1} sebzés', speed: '{0} mp ütésidő', armor: '{0} páncél', block: '{0}% blokk', hp: '+{0} életerő', allstat: '+{0} minden alapstat',
        sockets: '{0} foglalat', dura: 'Tartósság: {0}/100', broken: 'Eltört: javításig hatástalan', value: 'Érték: {0} ezüst', twohand: 'kétkezes', bound: 'Fiókhoz kötött',
        equip: 'Felvétel', unequip: 'Levétel', sell: 'Eladás ({0})', cant: 'Nem viselheted' },
      mods: {
        ero: '+{0} Erő', ugy: '+{0} Ügyesség', ert: '+{0} Értelem', kit: '+{0} Kitartás', akarat: '+{0} Akarat', szer: '+{0} Szerencse', hp: '+{0} életerő',
        lopas: '+{0}% életlopás', gyogy: '+{0}% gyógyítás ereje', forras: '+{0}% erőforrás-töltődés', lehul: '+{0}% újratöltés-csökkentés', mozog: '+{0}% mozgássebesség',
        krit: '+{0}% kritikus esély', kritseb: '+{0}% kritikus sebzés', gyors: '+{0}% támadási sebesség', el_tuz: '+{0} tűzsebzés ütésenként', el_fagy: '+{0} fagysebzés ütésenként',
        el_vihar: '+{0} viharsebzés ütésenként', el_mereg: '+{0} méregsebzés ütésenként', el_hold: '+{0} holdsebzés ütésenként', pancel: '+{0} páncél',
        r_tuz: '+{0}% tűzellenállás', r_fagy: '+{0}% fagyellenállás', r_vihar: '+{0}% viharellenállás', r_mereg: '+{0}% méregellenállás', r_hold: '+{0}% holdellenállás', r_mind: '+{0}% minden ellenállás',
        blokk: '+{0}% blokkesély'
      },
      mobs: {
        kobor_kutya: 'Kóbor kutya', szalmabab: 'Szalmabáb', lapi_feny: 'Lápi fény', kodmano: 'Ködmanó', sarkigyo: 'Sárkígyó', csontos_hataror: 'Csontos Határőr',
        kodanya: 'Ködanya', kodmasolat: 'Ködanya'
      },
      elite: 'Elit', zones: { kodos_hatar: 'Ködös Határ', hatarko_ureg: 'Határkő-üreg' },
      npc: { kovacs: 'Tábori kovács' }, npc_hello: 'Mit hozott a köd? Eladhatod, amit nem viselsz, és megjavítom a felszerelésed.', repair_all: 'Mindent megjavítok ({0} ezüst)',
      repair_none: 'Nincs mit javítani.', repaired: 'Megjavítva: {0} ezüst.', no_silver: 'Nincs elég ezüstöd.', sold: '{0} eladva: {1} ezüst.',
      use_portal: '[G] Vissza a Holdkóros Fogadóba', use_dungeon: '[G] Belépés: Határkő-üreg (Ösvény)', use_exit: '[G] Kilépés a kazamatából', use_npc: '[G] Tábori kovács', use_revive: '[G] tartva: felélesztés',
      dungeon_level: 'A Határkő-üreg a {0}. szinttől nyílik.', dungeon_new: 'Új futás indult. Akik 1 percen belül a bejáratnál belépnek, hozzád csatlakoznak.', dungeon_join: 'Csatlakoztál egy futáshoz.',
      lamp: 'Lidércmécses meggyújtva. Itt éledsz újra.', bag_full: 'Tele a táskád.', picked: 'Felvetted: {0}',
      cant_equip_osztaly: 'Ezt az osztályod nem viselheti.', cant_equip_szint: 'Ehhez legalább {0}. szint kell.', cant_equip_ismeretlen: 'Ismeretlen tárgy.',
      down_title: 'Elájultál', down_sub: 'Egy társad felélleszthet, vagy újraéledhetsz a legutóbbi Lidércmécsesnél.', respawn: 'Újraéledés', respawn_in: 'Automatikus újraéledés: {0} mp',
      fatigue: 'Holdfáradtság ×{0}: −{1}% alapstat', level_up: '{0}. szint!', level_up_sub: '+4 szabad pont a Jellemzőkben (C)',
      boss_phase2: 'A Ködanya köddé válik. Az igazinak van árnyéka.', boss_phase3: 'A köd összehúzódik. Maradj a körön belül!', boss_won: 'A Ködanya elpárolgott!', boss_won_sub: 'A kapu megnyílt a terem közepén.',
      help: 'WASD mozgás · egér célzás · bal egér támadás · jobb egér Pajzsfal · Q/E/R képességek · Szóköz gurulás · G használat · I táska · C jellemzők · Enter csevegés',
      chat_ph: 'Üzenet…', lang: 'English', kib: 'Kibillentél!', right_click: 'jobb klikk', dodged: 'kitérve'
    },
    en: {
      title: 'Moonsick Vale', subtitle: 'The moon-sickness has spilled across the Vale. Take up arms.',
      loading: 'Loading…', need_login: 'Log in at the Tavern first.', to_hub: 'Back to the Tavern', disabled: 'RPG mode is not enabled on this server yet.',
      chars: 'Your characters', new_char: 'New character', play: 'Play', del: 'Delete', del_confirm: 'Delete this character? This cannot be undone.',
      name: 'Name', cls: 'Class', create: 'Create', cancel: 'Cancel', soon: 'coming soon', level: 'level', slots_left: '{0} / {1} slots',
      bad_name: 'Names are 2–18 characters and start with a letter.', bad_class: 'This class is not playable yet.', max_chars: 'At most 3 characters per account.', name_taken: 'That name is taken.',
      replaced: 'This character logged in from another tab or device.', disconnected: 'Connection lost. Reconnecting…',
      classes: {
        vasgyam: ['Ironward', 'Armored protector. Blocks with a shield, holds the line, thrives in the thick of it.'],
        hajnalvadasz: ['Dawnhunter', 'Ranged damage and traps.'],
        garaboncias: ['Stormcaller', 'Storm mage with area spells.'],
        taltos: ['Shaman', 'Healer and shapeshifting support.'],
        arnyjaro: ['Shadowstep', 'Fast ambusher.'],
        holdkoros: ['Moonsick', 'Shapeshifting brawler, risk and reward.']
      },
      res: { vasgyam: 'Resolve' }, hp: 'Health', sta: 'Stamina', xp: 'Experience', silver: 'silver',
      ab: {
        lmb: ['Basic attack', 'Weapon swing in front of you. +5 Resolve per hit.'],
        rmb: ['Shield Wall', 'Hold: frontal damage −60%, movement −50%. Each block costs 8 Stamina; if it runs out you are staggered for 1 s. Needs a shield.'],
        q: ['Shield Bash', '2-tile lunge: 90% weapon + 0.8 × level damage, 1 s stun, high threat.'],
        e: ['Rallying Shout', 'All enemies within 5 tiles attack you for 3 s.'],
        r: ['Iron Shackle', 'Chain up to 7 tiles: 70% weapon damage and pulls the target. Heavy targets pull you instead.'],
        roll: ['Roll', '2 tiles with brief invulnerability. 40 Stamina.']
      },
      unlock_at: 'Unlocks at level {0}', cost: 'Cost: {0}', cooldown: 'Cooldown: {0} s',
      keys: { lmb: 'LMB', rmb: 'RMB', q: 'Q', e: 'E', r: 'R', roll: 'Space' },
      inv: 'Equipment and bag', bag: 'Bag', equip: 'Equipped', stats_title: 'Attributes', free_points: 'Free points: {0}',
      stats: { ero: 'Strength', ugy: 'Agility', ert: 'Intellect', kit: 'Stamina', akarat: 'Willpower', szer: 'Luck' },
      stat_help: {
        ero: 'Main stat for Ironward (damage). For everyone: +0.6 armor per point.', ugy: 'Haste (attacks).', ert: 'Cooldown reduction.',
        kit: 'Health.', akarat: 'Shorter status effects, elemental resistance.', szer: 'Critical chance.'
      },
      derived: { hpMax: 'Health', armor: 'Armor', dmg: 'Weapon damage', crit: 'Critical chance', critMul: 'Critical multiplier', haste: 'Haste', cdr: 'Cooldown red.', block: 'Block chance (shield)', move: 'Movement' },
      slots: { fo_kez: 'Main hand', mellek: 'Off hand', fej: 'Head', mell: 'Chest', kesztyu: 'Gloves', ov: 'Belt', nadrag: 'Legs', csizma: 'Boots', kopeny: 'Cloak', nyakek: 'Amulet', gyuru1: 'Ring', gyuru2: 'Ring', gyuru: 'Ring' },
      rarity: ['', 'Worn', 'Common', 'Fine', 'Superior', 'Fabled', 'Legendary', 'Moonborn'],
      item: { ilvl: 'Item level {0}', dmg: '{0}–{1} damage', speed: '{0} s per swing', armor: '{0} armor', block: '{0}% block', hp: '+{0} health', allstat: '+{0} all attributes',
        sockets: '{0} socket(s)', dura: 'Durability: {0}/100', broken: 'Broken: no effect until repaired', value: 'Value: {0} silver', twohand: 'two-handed', bound: 'Account bound',
        equip: 'Equip', unequip: 'Unequip', sell: 'Sell ({0})', cant: 'You cannot wear this' },
      mods: {
        ero: '+{0} Strength', ugy: '+{0} Agility', ert: '+{0} Intellect', kit: '+{0} Stamina', akarat: '+{0} Willpower', szer: '+{0} Luck', hp: '+{0} health',
        lopas: '+{0}% life steal', gyogy: '+{0}% healing power', forras: '+{0}% resource generation', lehul: '+{0}% cooldown reduction', mozog: '+{0}% movement speed',
        krit: '+{0}% critical chance', kritseb: '+{0}% critical damage', gyors: '+{0}% attack speed', el_tuz: '+{0} fire damage per hit', el_fagy: '+{0} frost damage per hit',
        el_vihar: '+{0} storm damage per hit', el_mereg: '+{0} poison damage per hit', el_hold: '+{0} moon damage per hit', pancel: '+{0} armor',
        r_tuz: '+{0}% fire resistance', r_fagy: '+{0}% frost resistance', r_vihar: '+{0}% storm resistance', r_mereg: '+{0}% poison resistance', r_hold: '+{0}% moon resistance', r_mind: '+{0}% all resistances',
        blokk: '+{0}% block chance'
      },
      mobs: {
        kobor_kutya: 'Stray Dog', szalmabab: 'Strawman', lapi_feny: 'Marsh Light', kodmano: 'Mist Imp', sarkigyo: 'Mud Serpent', csontos_hataror: 'Bone Warden',
        kodanya: 'Mist Mother', kodmasolat: 'Mist Mother'
      },
      elite: 'Elite', zones: { kodos_hatar: 'Misty Borderland', hatarko_ureg: 'Boundary Stone Hollow' },
      npc: { kovacs: 'Camp Smith' }, npc_hello: 'What did the mist bring you? I buy what you don\'t wear, and I can mend your gear.', repair_all: 'Repair everything ({0} silver)',
      repair_none: 'Nothing to repair.', repaired: 'Repaired for {0} silver.', no_silver: 'Not enough silver.', sold: 'Sold {0} for {1} silver.',
      use_portal: '[G] Back to the Moonsick Tavern', use_dungeon: '[G] Enter: Boundary Stone Hollow (Path)', use_exit: '[G] Leave the dungeon', use_npc: '[G] Camp Smith', use_revive: '[Hold G] revive',
      dungeon_level: 'Boundary Stone Hollow opens at level {0}.', dungeon_new: 'A new run started. Anyone entering at the gate within 1 minute joins you.', dungeon_join: 'You joined a run.',
      lamp: 'Wisp lantern lit. You will revive here.', bag_full: 'Your bag is full.', picked: 'Picked up: {0}',
      cant_equip_osztaly: 'Your class cannot wear this.', cant_equip_szint: 'Requires level {0}.', cant_equip_ismeretlen: 'Unknown item.',
      down_title: 'You fainted', down_sub: 'A companion can revive you, or revive at the last Wisp lantern.', respawn: 'Revive', respawn_in: 'Automatic revive in {0} s',
      fatigue: 'Moon fatigue ×{0}: −{1}% attributes', level_up: 'Level {0}!', level_up_sub: '+4 free points under Attributes (C)',
      boss_phase2: 'The Mist Mother turns to mist. The real one casts a shadow.', boss_phase3: 'The mist closes in. Stay inside the circle!', boss_won: 'The Mist Mother has dissolved!', boss_won_sub: 'A gate opened in the middle of the hall.',
      help: 'WASD move · mouse aim · LMB attack · RMB Shield Wall · Q/E/R abilities · Space roll · G use · I bag · C attributes · Enter chat',
      chat_ph: 'Message…', lang: 'Magyar', kib: 'Staggered!', right_click: 'right-click', dodged: 'dodged'
    }
  };
  // ---- Tábor-RPG (docs/rpg/10): kocsma, küldetések, harc, helyek ----
  Object.assign(L.hu, {
    hero: 'Hős', hero_create: 'Válassz hőst', hero_create_sub: 'Fiókonként egy hősöd lehet; a neve a fiókod neve. A felszerelése rajtad lesz a táborban.', choose: 'Ezt választom',
    place: { tavern: 'Kocsma', forge: 'Kovács', dungeon: 'Kazamata', arena: 'Aréna' },
    soon_title: 'Hamarosan', soon_text: 'Ez a hely még épül. A kocsmában már vállalhatsz küldetést.', rpg_off: 'A Holdkóros Vidék még nincs bekapcsolva ezen a szerveren.',
    tavern_sub: 'A kocsmáros három munkát ajánl. Amíg dolgozol, nyugodtan sétálgass a táborban.',
    quest_go: 'Indulás', quest_min: '{0} perc', quest_sec: '{0} mp', quest_reward: '{0} XP · {1} ezüst · {2}% tárgy', quest_reroll: 'Új ajánlatok', quest_cancel: 'Feladom',
    quest_running: 'Úton vagy: {0}', quest_left: 'Még {0}', quest_done: 'Visszaértél. Harcra fel!', quest_fight: 'Harc', quest_busy: 'Már úton vagy egy küldetésen.',
    quest_tpl: ['{mob} garázdálkodik: {zone}', 'Vadászat: {mob}', '{zone}: valaki eltűnt, a nyoma {mob} felé vezet', 'Kocsmai fogadás: {mob} fülét kérik'],
    duel_win: 'Győzelem!', duel_loss: 'Vereség', duel_skip: 'Átugrás', duel_close: 'Rendben', duel_round: '{0}. kör',
    duel_miss: 'kitért', duel_block: 'blokk', duel_crit: 'kritikus', duel_stun: 'kábult', duel_heal: '+{0}', duel_level: 'Szintlépés: {0}. szint!', duel_item: 'Zsákmány:', duel_bag_full: 'Tele a táskád, a zsákmány elveszett.', duel_nothing: 'A vereségért nem jár jutalom. Próbáld újra, vagy erősödj meg előbb!',
    skills: { pajzsdofes: 'Pajzsdöfés', ezusthegy: 'Ezüsthegy', villamcsapas: 'Villámcsapás', gyogyito_dob: 'Gyógyító dob', hatbaszuras: 'Hátbaszúrás', szornyalak: 'Szörnyalak' },
    sheet: 'Hős', sheet_btn: 'Hős (C)', close: 'Bezár',
    place2: { shop: 'Boltos', herbs: 'Javasasszony' },
    town_login_sub: 'Lépj be a fiókoddal (ugyanaz, mint a minijátékoknál).', pass: 'Jelszó', login: 'Belépés', register: 'Regisztráció', to_mini: 'Minijátékok',
    forge_sub: 'Válassz tárgyat: fejlesztés, bontás nyersanyagra, vagy javítsd meg a felszerelésed.', forge_pick: 'Válassz egy tárgyat a felszerelésedből vagy a táskádból.',
    upg: 'Fejlesztés', upg_to: '+{0} → +{1}', upg_chance: 'Esély: {0}%', upg_cost: 'Ár: {0} ezüst', upg_cap: 'Plafon: +{0}', upg_max: 'Ez a tárgy elérte a fejlesztési plafonját.',
    upg_ok: 'Sikerült! +{0}', upg_fail: 'Nem sikerült. A szint maradt, az ezüst fele visszajárt; a következő próbánál nagyobb az esély.', upg_drop: 'Nem sikerült, a tárgy visszaesett: +{0}.',
    upg_rule: '+5-től lehet kudarc. +9-től kudarcnál a tárgy egy szintet visszaesik (de +8 alá soha), a tárgy sosem semmisül meg.',
    salvage: 'Bontás', salvage_yield: 'Bontásból: {0}', salvaged: 'Szétbontva. Kaptál: {0}', repair_btn: 'Felszerelés javítása ({0} ezüst)', mats_title: 'Nyersanyagok',
    no_mats: 'Nincs elég nyersanyagod.', no_silver: 'Nincs elég ezüstöd.', repair_none: 'Nincs mit javítani.',
    mats: { fem: 'Fém', szal: 'Szál', fa: 'Fa', pernye: 'Pernye', fenypor: 'Fénypor', egszinpor: 'Égszínpor', lidercpor: 'Lidércpor', aranyszikra: 'Aranyszikra', holdpor: 'Holdpor' },
    tier: ['', 'I', 'II', 'III', 'IV', 'V'],
    shop_sub: 'Naponta új kínálat a szintedhez. Eladni is itt tudsz.', buy: 'Megveszem ({0})', sold_out: 'Elkelt', sell_title: 'Eladás', sell_btn: 'Eladom ({0})', sold_msg: 'Eladva: {0} ezüst.',
    herbs_sub: 'A főzetek a következő 3 harcodban hatnak.', potion_buy: 'Kérem ({0} ezüst)', potion_active: 'Hat még {0} harcig',
    potions: { medvehagyma: ['Medvehagymás főzet', '+12% életerő'], csalanbor: ['Csalánbor', '+10% sebzés'], ezustfu: ['Ezüstfű-tea', '+6% kritikus esély'] },
    wear_msg: 'A vereségben megkopott a felszerelésed (−{0} tartósság).',
    no_points: 'Nincs szabad pontod.', bag_full: 'Tele a táskád.', has_hero: 'Már van hősöd.', no_hero: 'Előbb válassz hőst.', busy: 'Próbáld újra.', slow: 'Lassabban!', server: 'Szerverhiba, próbáld újra.'
  });
  Object.assign(L.hu.zones, { suttogo_erdo: 'Suttogó Erdő', elatkozott_szantok: 'Elátkozott Szántók', sohajto_mocsar: 'Sóhajtó Mocsár', kiserto_banya: 'Kísértő Bánya', hollokovara: 'Hollókő Vára',
    fagyos_hegyvidek: 'Fagyos Hegyvidék', tuzmadar_pusztaja: 'Tűzmadár Pusztája', holdkapu: 'Holdkapu' });
  Object.assign(L.hu.mobs, { kodben_bolyongo: 'Ködben bolyongó', mohas_vadkan: 'Mohás vadkan', farkas: 'Farkasfalka', agbanya: 'Ágbanya', manocsapda: 'Manócsapda',
    kaszas_holt: 'Kaszás holt', varjuraj: 'Varjúraj', kalaszbaba: 'Kalászbába', ordogszeker: 'Ördögszekér', liderc: 'Lidérc', vizibanya: 'Vízibanya', piocakigyo: 'Piócakígyó', bekakiraly: 'Békakirály',
    banyarem: 'Bányarém', kobe_zart_torpe: 'Kőbe zárt törpe', ezustpok: 'Ezüstpók', tarnagaz: 'Tárnagáz', pancelos_varor: 'Páncélos várőr', hollo_asszony: 'Hollóasszony', verszivo_lovag: 'Vérszívó lovag',
    elo_pancel: 'Élő páncél', jegmedve: 'Jégmedve', derbaranyka: 'Dérbárányka', hoszellem: 'Hószellem', koorias: 'Kőóriás', parazsbika: 'Parázsbika', delibab: 'Délibáb', pusztai_rablolovas: 'Pusztai rablólovas',
    zsaratnokkutya: 'Zsarátnokkutya', holdfattyu: 'Holdfattyú', ezustangyal: 'Ezüstangyal', forditott_arny: 'Fordított árny', holdko_or: 'Holdkő-őr' });
  Object.assign(L.en, {
    hero: 'Hero', hero_create: 'Choose your hero', hero_create_sub: 'One hero per account, named after your account. Their gear shows on you in the camp.', choose: 'Choose',
    place: { tavern: 'Tavern', forge: 'Smithy', dungeon: 'Dungeon', arena: 'Arena' },
    soon_title: 'Coming soon', soon_text: 'This place is still being built. You can already take jobs at the tavern.', rpg_off: 'Moonsick Vale is not enabled on this server yet.',
    tavern_sub: 'The innkeeper offers three jobs. Feel free to walk around the camp while you work.',
    quest_go: 'Go', quest_min: '{0} min', quest_sec: '{0} s', quest_reward: '{0} XP · {1} silver · {2}% item', quest_reroll: 'New offers', quest_cancel: 'Give up',
    quest_running: 'On the road: {0}', quest_left: '{0} left', quest_done: 'You are back. To battle!', quest_fight: 'Fight', quest_busy: 'You are already on a job.',
    quest_tpl: ['{mob} is causing trouble: {zone}', 'Hunt: {mob}', '{zone}: someone went missing, the trail leads to {mob}', 'Tavern wager: bring back proof of {mob}'],
    duel_win: 'Victory!', duel_loss: 'Defeat', duel_skip: 'Skip', duel_close: 'OK', duel_round: 'Round {0}',
    duel_miss: 'dodged', duel_block: 'block', duel_crit: 'critical', duel_stun: 'stunned', duel_heal: '+{0}', duel_level: 'Level up: level {0}!', duel_item: 'Loot:', duel_bag_full: 'Your bag is full, the loot was lost.', duel_nothing: 'No reward for a defeat. Try again, or get stronger first!',
    skills: { pajzsdofes: 'Shield Bash', ezusthegy: 'Silver Point', villamcsapas: 'Lightning Strike', gyogyito_dob: 'Healing Drum', hatbaszuras: 'Backstab', szornyalak: 'Beast Form' },
    sheet: 'Hero', sheet_btn: 'Hero (C)', close: 'Close',
    place2: { shop: 'Merchant', herbs: 'Herb Woman' },
    town_login_sub: 'Log in with your account (the same as for the minigames).', pass: 'Password', login: 'Log in', register: 'Register', to_mini: 'Minigames',
    forge_sub: 'Pick an item: upgrade it, salvage it for materials, or repair your gear.', forge_pick: 'Pick an item from your gear or bag.',
    upg: 'Upgrade', upg_to: '+{0} → +{1}', upg_chance: 'Chance: {0}%', upg_cost: 'Cost: {0} silver', upg_cap: 'Cap: +{0}', upg_max: 'This item has reached its upgrade cap.',
    upg_ok: 'Success! +{0}', upg_fail: 'Failed. The level stays, half the silver is refunded; your next try has a better chance.', upg_drop: 'Failed, the item dropped to +{0}.',
    upg_rule: 'Failures are possible from +5. From +9 a failure drops the item one level (never below +8); items are never destroyed.',
    salvage: 'Salvage', salvage_yield: 'Salvage yields: {0}', salvaged: 'Salvaged. You got: {0}', repair_btn: 'Repair gear ({0} silver)', mats_title: 'Materials',
    no_mats: 'Not enough materials.', no_silver: 'Not enough silver.', repair_none: 'Nothing to repair.',
    mats: { fem: 'Metal', szal: 'Fiber', fa: 'Wood', pernye: 'Ash', fenypor: 'Lightdust', egszinpor: 'Skydust', lidercpor: 'Wispdust', aranyszikra: 'Goldspark', holdpor: 'Moondust' },
    tier: ['', 'I', 'II', 'III', 'IV', 'V'],
    shop_sub: 'New stock every day for your level. You can sell here too.', buy: 'Buy ({0})', sold_out: 'Sold', sell_title: 'Sell', sell_btn: 'Sell ({0})', sold_msg: 'Sold for {0} silver.',
    herbs_sub: 'Potions last for your next 3 fights.', potion_buy: 'Buy ({0} silver)', potion_active: 'Active for {0} more fights',
    potions: { medvehagyma: ['Ramson Draught', '+12% health'], csalanbor: ['Nettle Wine', '+10% damage'], ezustfu: ['Silverleaf Tea', '+6% critical chance'] },
    wear_msg: 'Your gear wore down in the defeat (−{0} durability).',
    no_points: 'No free points.', bag_full: 'Your bag is full.', has_hero: 'You already have a hero.', no_hero: 'Choose a hero first.', busy: 'Try again.', slow: 'Slow down!', server: 'Server error, try again.'
  });
  Object.assign(L.en.zones, { suttogo_erdo: 'Whispering Wood', elatkozott_szantok: 'Cursed Fields', sohajto_mocsar: 'Sighing Marsh', kiserto_banya: 'Haunted Mine', hollokovara: 'Ravenstone Keep',
    fagyos_hegyvidek: 'Frozen Highlands', tuzmadar_pusztaja: 'Firebird Steppe', holdkapu: 'Moongate' });
  Object.assign(L.en.mobs, { kodben_bolyongo: 'Mist Wanderer', mohas_vadkan: 'Mossy Boar', farkas: 'Wolf Pack', agbanya: 'Branch Hag', manocsapda: 'Goblin Snare',
    kaszas_holt: 'Scythe Corpse', varjuraj: 'Crow Swarm', kalaszbaba: 'Wheat Wraith', ordogszeker: 'Tumble Devil', liderc: 'Will-o\'-wisp', vizibanya: 'Water Hag', piocakigyo: 'Leech Serpent', bekakiraly: 'Frog King',
    banyarem: 'Mine Haunt', kobe_zart_torpe: 'Stonebound Dwarf', ezustpok: 'Silver Spider', tarnagaz: 'Shaft Gas', pancelos_varor: 'Armored Warden', hollo_asszony: 'Raven Lady', verszivo_lovag: 'Blood Knight',
    elo_pancel: 'Living Armor', jegmedve: 'Ice Bear', derbaranyka: 'Frost Lamb', hoszellem: 'Snow Spirit', koorias: 'Stone Giant', parazsbika: 'Ember Bull', delibab: 'Mirage', pusztai_rablolovas: 'Steppe Raider',
    zsaratnokkutya: 'Cinder Hound', holdfattyu: 'Moonspawn', ezustangyal: 'Silver Angel', forditott_arny: 'Inverted Shadow', holdko_or: 'Moonstone Guard' });

  let cur = 'hu';
  try { cur = localStorage.getItem('rpg_lang') === 'en' ? 'en' : 'hu'; } catch (e) { /* privát mód */ }
  function get(path) {
    let o = L[cur];
    for (const k of path.split('.')) { if (o == null) break; o = o[k]; }
    if (o == null) { o = L.hu; for (const k of path.split('.')) { if (o == null) break; o = o[k]; } }
    return o;
  }
  function t(path, ...args) {
    const s = get(path);
    if (typeof s !== 'string') return s == null ? path : s;
    return s.replace(/\{(\d+)\}/g, (_, i) => (args[i] != null ? args[i] : ''));
  }
  root.RPG_L = {
    t, get,
    get lang() { return cur; },
    set(v) { cur = v === 'en' ? 'en' : 'hu'; try { localStorage.setItem('rpg_lang', cur); } catch (e) { /* mindegy */ } }
  };
})(window);
