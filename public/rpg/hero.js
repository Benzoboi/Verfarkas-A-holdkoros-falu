/* Holdkóros Vidék – a tábor RPG-ablakai (docs/rpg/10): hősválasztás, karakterlap és táska, kocsma
   (küldetések időzítővel), a harc visszajátszása. A Fogadó (fogado.js) hívja: RPG_HUB.open('tavern' | 'forge' | ...).
   Minden számítás a szerveren történik (/api/rpg/*); itt csak megjelenítés. */
(function (root) {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = (...a) => RPG_L.t(...a);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  let hero = null, enabled = null, dev = false, clockSkew = 0, tick = 0;
  // A régi, akciós RPG figurái és ikonjai (public/rpg/art.js) egy "ál-jelenetbe" rajzolva: vászonként használjuk őket.
  const SPR = {};
  RPG_ART.build({ textures: { addCanvas: (k, c) => { SPR[k] = c; } } });
  const SPRITE_FALLBACK = { vadkan: 'kutya', banya: 'kodmano', varju: 'kodmano', pok: 'sarkigyo' };

  async function api(name, body) {
    const r = await fetch('/api/rpg/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    let j = {};
    try { j = await r.json(); } catch (e) { /* üres válasz */ }
    if (!r.ok) throw Object.assign(new Error(j.error || 'server'), { key: j.error || 'server', args: j.args || [] });
    if (j.hero !== undefined) setHero(j.hero);
    if (j.now) clockSkew = j.now - Date.now();
    return j;
  }
  function fail(e) { toast(T(e.key || 'server', ...(e.args || []))); }
  function toast(text) { if (root.FALU_BANNER && FALU_BANNER.toast) FALU_BANNER.toast(text); else { const t = el('div', 'rpg-toast', esc(text)); document.body.appendChild(t); setTimeout(() => t.remove(), 3000); } }

  const listeners = [];
  function setHero(h) {
    hero = h;
    for (const fn of listeners) { try { fn(h); } catch (e) { /* a felület hibája ne állítsa meg a többit */ } }
    if (h && h.quests) clockSkew = h.quests.now - Date.now();
    renderAll();
  }
  const serverNow = () => Date.now() + clockSkew;

  async function ensure() {
    if (enabled === null) {
      try { enabled = !!(await (await fetch('/api/rpg')).json()).enabled; } catch (e) { enabled = false; }
    }
    if (!enabled) return false;
    if (hero === null) { try { const j = await api('state'); dev = j.dev; } catch (e) { fail(e); return false; } }
    return true;
  }

  /* -------------------------------------------------------------- belépési pont */

  let pending = null;
  async function open(kind) {
    closeAll();
    if (!(await ensure())) { showSoon(T('rpg_off')); return; }
    if (!hero) { pending = kind; openCreate(); return; }
    if (kind === 'tavern') openTavern();
    else if (kind === 'sheet') openSheet();
    else if (kind === 'forge') openForge();
    else if (kind === 'shop') openShop();
    else if (kind === 'herbs') openHerbs();
    else showSoon(T('soon_text'), T('place.' + kind));
  }

  function closeAll() { for (const id of ['rpgCreate', 'rpgSheet', 'rpgTavern', 'rpgSoon', 'rpgForge', 'rpgShop', 'rpgHerbs']) if ($(id)) $(id).hidden = true; hideTip(); }
  function showSoon(text, title) { $('rpgSoonTitle').textContent = title || T('soon_title'); $('rpgSoonText').textContent = text; $('rpgSoon').hidden = false; }

  /* ------------------------------------------------------------ hősválasztás */

  const CLASS_KEYS = ['vasgyam', 'hajnalvadasz', 'garaboncias', 'taltos', 'arnyjaro', 'holdkoros'];
  function openCreate() {
    $('rpgCreateTitle').textContent = T('hero_create'); $('rpgCreateSub').textContent = T('hero_create_sub');
    const box = $('rpgClasses'); box.innerHTML = '';
    for (const k of CLASS_KEYS) {
      const [n, d] = T('classes.' + k);
      const c = el('div', 'rpg-cls', '<b>' + esc(n) + '</b><small>' + esc(d) + '</small>');
      const b = el('button', 'mini', esc(T('choose')));
      b.onclick = async () => { try { await api('create', { cls: k }); $('rpgCreate').hidden = true; open(pending || 'sheet'); } catch (e) { fail(e); } };
      c.appendChild(b); box.appendChild(c);
    }
    $('rpgCreate').hidden = false;
  }

  /* ------------------------------------------------------------------ kocsma */

  function openTavern() { $('rpgTavernTitle').textContent = T('place.tavern'); $('rpgTavernSub').textContent = T('tavern_sub'); $('rpgTavern').hidden = false; renderTavern(); }

  const dur = sec => (sec >= 60 ? Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0') : Math.ceil(sec) + ' s');
  function questTitle(o) {
    const tpl = T('quest_tpl')[o.tpl % 4];
    return tpl.replace('{mob}', T('mobs.' + o.mob)).replace('{zone}', T('zones.' + o.zone));
  }
  function renderTavern() {
    if (!hero || $('rpgTavern').hidden) return;
    const q = hero.quests, box = $('rpgQuests'); box.innerHTML = '';
    if (q && q.active) {
      const o = q.active.offer, left = (q.active.ends - serverNow()) / 1000;
      const card = el('div', 'rpg-quest active');
      card.innerHTML = '<b>' + esc(questTitle(o)) + '</b><div class="muted">' + esc(T('zones.' + o.zone)) + ' · ' + esc(T('mobs.' + o.mob)) + ' ' + o.level + '</div>';
      const total = o.min * (dev ? 1 : 60);
      const bar = el('div', 'rpg-bar', '<i style="width:' + Math.max(0, Math.min(100, 100 * (1 - left / total))) + '%"></i>');
      card.appendChild(bar);
      card.appendChild(el('div', 'muted', esc(left > 0 ? T('quest_left', dur(left)) : T('quest_done'))));
      const row = el('div', 'rpg-row');
      const fight = el('button', 'gold', esc(T('quest_fight'))); fight.disabled = left > 0;
      fight.onclick = async () => { try { const j = await api('quest/finish'); playDuel(j); } catch (e) { fail(e); } };
      const cancel = el('button', 'ghost mini', esc(T('quest_cancel')));
      cancel.onclick = async () => { try { await api('quest/cancel'); } catch (e) { fail(e); } };
      row.append(cancel, fight); card.appendChild(row);
      box.appendChild(card);
      return;
    }
    for (const o of (q && q.offers) || []) {
      const card = el('div', 'rpg-quest');
      const time = dev ? T('quest_sec', o.min) : T('quest_min', o.min);
      card.innerHTML = '<b>' + esc(questTitle(o)) + '</b><div class="muted">' + esc(T('zones.' + o.zone)) + ' · ' + esc(T('mobs.' + o.mob)) + ' ' + o.level + '. ' + esc(T('level')) + ' · ' + esc(time) + '</div>' +
        '<div>' + esc(T('quest_reward', o.xp, o.silver, Math.round(o.item * 100))) + '</div>';
      const go = el('button', 'gold', esc(T('quest_go')));
      go.onclick = async () => { try { await api('quest/start', { i: o.i }); } catch (e) { fail(e); } };
      card.appendChild(go);
      box.appendChild(card);
    }
    const re = el('button', 'ghost mini', esc(T('quest_reroll')));
    re.onclick = async () => { try { await api('quest/reroll'); } catch (e) { fail(e); } };
    box.appendChild(re);
  }
  setInterval(() => { tick++; if (!$('rpgTavern').hidden) renderTavern(); renderHudQuest(); }, 1000);

  /** Kis jelző a tábor HUD-ján: fut-e küldetés, mennyi van hátra. */
  function renderHudQuest() {
    const b = $('rpgHudBtn'); if (!b) return;
    const a = hero && hero.quests && hero.quests.active;
    if (!a) { b.textContent = T('sheet'); b.classList.remove('ready'); return; }
    const left = (a.ends - serverNow()) / 1000;
    b.textContent = left > 0 ? T('sheet') + ' · ' + dur(left) : T('sheet') + ' · ' + T('quest_fight') + '!';
    b.classList.toggle('ready', left <= 0);
  }

  /* -------------------------------------------------------------- karakterlap */

  function openSheet() { $('rpgSheetTitle').textContent = T('sheet') + ' — ' + (hero ? hero.name : ''); $('rpgSheet').hidden = false; renderSheet(); }

  const ESLOTS = ['fej', 'nyakek', 'kopeny', 'fo_kez', 'mell', 'mellek', 'kesztyu', 'ov', 'nadrag', 'gyuru1', 'csizma', 'gyuru2'];
  const MOD_STAT = { u_ero: 'ero', u_ugy: 'ugy', u_ert: 'ert', u_kit: 'kit', u_akarat: 'akarat', u_szer: 'szer', u_elet: 'hp', u_lopas: 'lopas', u_gyogy: 'gyogy', u_forras: 'forras', u_lehul: 'lehul', u_mozog: 'mozog',
    e_krit: 'krit', e_kritseb: 'kritseb', e_gyors: 'gyors', e_tuz: 'el_tuz', e_fagy: 'el_fagy', e_vihar: 'el_vihar', e_mereg: 'el_mereg', e_hold: 'el_hold', e_pancel: 'pancel',
    e_tuzell: 'r_tuz', e_fagyell: 'r_fagy', e_viharell: 'r_vihar', e_meregell: 'r_mereg', e_holdell: 'r_hold', e_mindell: 'r_mind', e_blokk: 'blokk' };

  function itemTip(it, cmp) {
    const name = it.name[RPG_L.lang] || it.name.hu;
    let h = '<div class="n r' + it.rarity + '">' + esc(name) + (it.upg ? ' +' + it.upg : '') + '</div>';
    h += '<div class="muted">' + esc(T('rarity')[it.rarity]) + ' · ' + esc(T('slots.' + it.slot)) + (it.hands === 2 ? ' · ' + esc(T('item.twohand')) : '') + ' · ' + esc(T('item.ilvl', it.ilvl)) + '</div>';
    const s = it.stats;
    if (s.dmg) h += '<div>' + esc(T('item.dmg', s.dmg[0], s.dmg[1])) + ' · ' + esc(T('item.speed', s.speed)) + '</div>';
    if (s.armor != null) h += '<div>' + esc(T('item.armor', s.armor)) + '</div>';
    if (s.block) h += '<div>' + esc(T('item.block', s.block)) + '</div>';
    if (s.hp) h += '<div>' + esc(T('item.hp', s.hp)) + '</div>';
    if (s.allstat) h += '<div>' + esc(T('item.allstat', s.allstat)) + '</div>';
    for (const m of it.mods) h += '<div class="m">' + esc(T('mods.' + (MOD_STAT[m.id] || m.id), m.val)) + '</div>';
    if (it.sockets) h += '<div class="muted">' + esc(T('item.sockets', it.sockets)) + '</div>';
    if (hero && it.ilvl > hero.level + 3) h += '<div class="bad">' + esc(T('cant_equip_szint', it.ilvl - 3)) + '</div>';
    h += '<div class="muted">' + esc(T('item.value', it.value)) + '</div>';
    if (cmp) h += '<div class="cmp">' + esc(T('equip')) + ': ' + esc(cmp.name[RPG_L.lang] || cmp.name.hu) + (cmp.stats.armor != null ? ' · ' + esc(T('item.armor', cmp.stats.armor)) : '') + (cmp.stats.dmg ? ' · ' + esc(T('item.dmg', cmp.stats.dmg[0], cmp.stats.dmg[1])) : '') + '</div>';
    return h;
  }
  function slotEl(it, label, extra) {
    const d = el('div', 'rpg-slot' + (it ? ' r' + it.rarity : '') + (extra || ''));
    if (it) d.innerHTML = '<img alt="" src="' + RPG_ART.itemIcon(it.base, it.rarity) + '">';
    if (label) d.appendChild(el('span', 'lbl', esc(label)));
    return d;
  }
  function renderSheet() {
    if (!hero || $('rpgSheet').hidden) return;
    const h = hero, d = h.d;
    // fejléc: osztály, szint, XP, ezüst
    $('rpgSheetHead').innerHTML = '<b>' + esc(T('classes.' + h.cls)[0]) + ' · ' + h.level + '. ' + esc(T('level')) + '</b>' +
      '<div class="rpg-bar xp"><i style="width:' + Math.min(100, 100 * h.xp / h.xpNeed) + '%"></i><span>' + h.xp + ' / ' + h.xpNeed + ' XP</span></div>' +
      '<div class="silver"><img alt="" src="' + SPR.i_silver.toDataURL() + '"> ' + h.silver + ' ' + esc(T('silver')) + '</div>';
    // statok
    const st = $('rpgStats'); st.innerHTML = '';
    st.appendChild(el('div', 'muted', esc(T('free_points', h.stats.free))));
    for (const k of ['ero', 'ugy', 'ert', 'kit', 'akarat', 'szer']) {
      const row = el('div', 'rpg-st', '<span title="' + esc(T('stat_help.' + k)) + '">' + esc(T('stats.' + k)) + '</span><span class="v">' + d.stats[k] + '</span>');
      const plus = el('button', 'mini', '+'); plus.disabled = h.stats.free <= 0;
      plus.onclick = async () => { try { await api('stat', { s: k }); } catch (e) { fail(e); } };
      row.appendChild(plus); st.appendChild(row);
    }
    st.appendChild(el('div', 'rpg-sep'));
    const pct = v => (v * 100).toFixed(1) + '%';
    for (const [k, v] of [['hpMax', d.hpMax], ['armor', d.armor], ['dmg', d.dmg[0] + '–' + d.dmg[1]], ['crit', pct(d.crit)], ['critMul', '×' + d.critMul.toFixed(2)], ['haste', pct(d.haste)], ['block', d.shield ? d.block.toFixed(1) + '%' : '–']])
      st.appendChild(el('div', 'rpg-st', '<span>' + esc(T('derived.' + k)) + '</span><span class="v">' + esc(v) + '</span>'));
    // felszerelés és táska
    const eg = $('rpgEquip'); eg.innerHTML = '';
    for (const s of ESLOTS) {
      const it = h.gear[s];
      const dv = slotEl(it, it ? null : T('slots.' + s));
      if (it) {
        dv.onclick = async () => { hideTip(); try { await api('unequip', { slot: s }); } catch (e) { fail(e); } };
        dv.onmouseenter = ev => showTip(ev, itemTip(it) + '<div class="muted">' + esc(T('item.unequip')) + '</div>');
        dv.onmouseleave = hideTip;
      }
      eg.appendChild(dv);
    }
    const bg = $('rpgBag'); bg.innerHTML = '';
    for (let i = 0; i < h.bagSize; i++) {
      const it = h.bag[i];
      const dv = slotEl(it, null, it && it.ilvl > h.level + 3 ? ' cant' : '');
      if (it) {
        dv.onclick = async () => { hideTip(); try { await api('equip', { id: it.id }); } catch (e) { fail(e); } };
        dv.onmouseenter = ev => showTip(ev, itemTip(it, h.gear[it.slot === 'gyuru' ? 'gyuru1' : it.slot]) + '<div class="muted">' + esc(T('item.equip')) + '</div>');
        dv.onmouseleave = hideTip;
      }
      bg.appendChild(dv);
    }
  }
  function showTip(ev, html) {
    const t = $('rpgTip'); t.innerHTML = html; t.hidden = false;
    const r = ev.currentTarget.getBoundingClientRect();
    let x = r.right + 8, y = r.top;
    const w = t.offsetWidth, hh = t.offsetHeight;
    if (x + w > innerWidth - 8) x = r.left - w - 8;
    if (y + hh > innerHeight - 8) y = innerHeight - hh - 8;
    t.style.left = Math.max(4, x) + 'px'; t.style.top = Math.max(4, y) + 'px';
  }
  function hideTip() { if ($('rpgTip')) $('rpgTip').hidden = true; }

  function renderAll() { renderSheet(); renderTavern(); renderHudQuest(); renderForge(); renderShop(); renderHerbs(); }

  /* ------------------------------------------------------------------ kovács */

  const matName = k => { const m = /^([a-z]+?)(\d)$/.exec(k); return m ? T('mats.' + m[1]) + ' ' + T('tier')[+m[2]] : T('mats.' + k); };
  const matsText = o => Object.entries(o).map(([k, v]) => v + ' ' + matName(k)).join(', ');
  let forgeSel = null;
  function openForge() { $('rpgForgeTitle').textContent = T('place.forge'); $('rpgForgeSub').textContent = T('forge_sub'); $('rpgMatsTitle').textContent = T('mats_title'); $('rpgForge').hidden = false; renderForge(); }
  function renderForge() {
    if (!hero || $('rpgForge').hidden) return;
    const all = [...Object.values(hero.gear), ...hero.bag];
    const box = $('rpgForgeItems'); box.innerHTML = '';
    for (const it of all) {
      const d = slotEl(it, it.upg ? '+' + it.upg : null, (forgeSel === it.id ? ' sel' : '') + (Object.values(hero.gear).includes(it) ? ' worn' : ''));
      d.onclick = () => { forgeSel = it.id; renderForge(); };
      d.onmouseenter = ev => showTip(ev, itemTip(it)); d.onmouseleave = hideTip;
      box.appendChild(d);
    }
    $('rpgMats').innerHTML = Object.keys(hero.mats).length ? Object.entries(hero.mats).map(([k, v]) => '<span>' + esc(matName(k)) + ': <b>' + v + '</b></span>').join('') : '<span class="muted">–</span>';
    const det = $('rpgForgeDetail'); det.innerHTML = '';
    const repairCost = Object.values(hero.gear).reduce((x, it) => x + (hero.forge[it.id] ? hero.forge[it.id].repair : 0), 0);
    const rep = el('button', 'mini', esc(T('repair_btn', repairCost))); rep.disabled = !repairCost;
    rep.onclick = async () => { try { const j = await api('forge/repair'); toast(T('repaired', j.repaired)); } catch (e) { fail(e); } };
    const it = all.find(x => x.id === forgeSel);
    if (!it) { det.appendChild(el('p', 'muted', esc(T('forge_pick')))); det.appendChild(rep); return; }
    const f = hero.forge[it.id], up = f.up;
    det.appendChild(el('div', null, itemTip(it)));
    if (up.max) det.appendChild(el('p', 'muted', esc(T('upg_max'))));
    else {
      det.appendChild(el('div', 'rpg-upg', '<b>' + esc(T('upg_to', up.n, up.n + 1)) + '</b> · ' + esc(T('upg_chance', Math.round(up.chance * 100))) + ' · ' + esc(T('upg_cap', up.cap)) +
        '<div>' + esc(T('upg_cost', up.silver)) + ' · ' + esc(matsText(up.mats)) + '</div>'));
      const enough = hero.silver >= up.silver && Object.entries(up.mats).every(([k, v]) => (hero.mats[k] || 0) >= v);
      const b = el('button', 'gold', esc(T('upg'))); b.disabled = !enough;
      b.onclick = async () => {
        try {
          const j = await api('forge/upgrade', { id: it.id }), u = j.upgrade;
          toast(u.result === 'ok' ? T('upg_ok', u.to) : u.result === 'drop' ? T('upg_drop', u.to) : T('upg_fail'));
        } catch (e) { fail(e); }
      };
      det.appendChild(b);
      det.appendChild(el('p', 'muted small', esc(T('upg_rule'))));
    }
    if (f.salv) {
      det.appendChild(el('div', 'muted', esc(T('salvage_yield', matsText(f.salv)))));
      const sb = el('button', 'ghost mini', esc(T('salvage')));
      sb.onclick = async () => { try { const j = await api('forge/salvage', { id: it.id }); forgeSel = null; toast(T('salvaged', matsText(j.salvaged))); } catch (e) { fail(e); } };
      det.appendChild(sb);
    }
    det.appendChild(rep);
  }

  /* ------------------------------------------------------------------ boltos */

  let shopData = null;
  async function openShop() {
    $('rpgShopTitle').textContent = T('place2.shop'); $('rpgShopSub').textContent = T('shop_sub'); $('rpgSellTitle').textContent = T('sell_title');
    $('rpgShop').hidden = false;
    try { shopData = (await api('shop/state')).shop; } catch (e) { fail(e); }
    renderShop();
  }
  function renderShop() {
    if (!hero || $('rpgShop').hidden || !shopData) return;
    const box = $('rpgShopItems'); box.innerHTML = '';
    for (const o of shopData.items) {
      const card = el('div', 'rpg-offer');
      const sl = slotEl(o, null, o.ilvl > hero.level + 3 ? ' cant' : '');
      sl.onmouseenter = ev => showTip(ev, itemTip(o, hero.gear[o.slot === 'gyuru' ? 'gyuru1' : o.slot])); sl.onmouseleave = hideTip;
      card.appendChild(sl);
      card.appendChild(el('div', 'n r' + o.rarity, esc(o.name[RPG_L.lang] || o.name.hu)));
      const b = el('button', 'mini', esc(o.sold ? T('sold_out') : T('buy', o.price))); b.disabled = o.sold || hero.silver < o.price;
      b.onclick = async () => { try { shopData = (await api('shop/buy', { i: o.i })).shop; renderShop(); } catch (e) { fail(e); } };
      card.appendChild(b);
      box.appendChild(card);
    }
    const sell = $('rpgSellItems'); sell.innerHTML = '';
    for (const it of hero.bag) {
      const d = slotEl(it);
      const price = hero.forge[it.id] ? hero.forge[it.id].sell : 0;
      d.onclick = async () => { hideTip(); try { const j = await api('shop/sell', { id: it.id }); shopData = j.shop; toast(T('sold_msg', j.sold)); renderShop(); } catch (e) { fail(e); } };
      d.onmouseenter = ev => showTip(ev, itemTip(it) + '<div class="gold">' + esc(T('sell_btn', price)) + '</div>'); d.onmouseleave = hideTip;
      sell.appendChild(d);
    }
  }

  /* ------------------------------------------------------------- javasasszony */

  let potionData = null;
  async function openHerbs() {
    $('rpgHerbsTitle').textContent = T('place2.herbs'); $('rpgHerbsSub').textContent = T('herbs_sub'); $('rpgHerbs').hidden = false;
    try { potionData = (await api('herbs/state')).potions; } catch (e) { fail(e); }
    renderHerbs();
  }
  function renderHerbs() {
    if (!hero || $('rpgHerbs').hidden || !potionData) return;
    const box = $('rpgPotions'); box.innerHTML = '';
    for (const [k, p] of Object.entries(potionData)) {
      const [n, d] = T('potions.' + k);
      const left = hero.buffs[k];
      const card = el('div', 'rpg-quest', '<b>' + esc(n) + '</b><div>' + esc(d) + '</div>' + (left ? '<div class="gold">' + esc(T('potion_active', left)) + '</div>' : ''));
      const b = el('button', 'mini', esc(T('potion_buy', p.price))); b.disabled = hero.silver < p.price;
      b.onclick = async () => { try { await api('herbs/buy', { k }); } catch (e) { fail(e); } };
      card.appendChild(b); box.appendChild(card);
    }
  }

  /* ------------------------------------------------------------- harc-visszajátszás */

  let duelAnim = null;
  function playDuel(res) {
    $('rpgTavern').hidden = true;
    const box = $('rpgDuel'); box.hidden = false;
    $('rpgDuelResult').innerHTML = ''; $('rpgDuelResult').hidden = true;
    $('rpgDuelSkip').textContent = T('duel_skip');
    const f = res.fight, foeKey = f.foe.sprite;
    const cv = $('rpgDuelCanvas'), g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    // A hős: a saját tábori avatárod (FALU_ART), oldalnézetben; a szörny: a figurája (vagy hasonló alak)
    // (a 2. irány az oldalnézet, jobbra; üres kinézetnél egy alap öltözet)
    const DEF_LOOK = { skin: 1, hair: 1, style: 0, tunic: 7, hat: 0, extra: 0, shirt: 3, pants: 0, shoes: 1, pet: 0 };
    const raw = root.FOGADO_LOOK && FOGADO_LOOK();
    const look = raw && Object.keys(raw).length ? Object.assign({}, DEF_LOOK, raw, { pet: 0 }) : DEF_LOOK;
    const heroFrame = f2 => FALU_ART.characterFrame(look, 2, f2);
    const sk = SPRITE_FALLBACK[foeKey] || foeKey;
    const foeImg = k => SPR['c_' + sk + k] || SPR.c_kutya0;
    let step = -1, t0 = performance.now(), hpA = f.maxA, hpB = f.maxB, floats = [], lunge = null;
    const STEP_MS = 700;
    function draw(now) {
      const W = cv.width, H = cv.height;
      // háttér: alkonyi égbolt, föld
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#2a2438'); grd.addColorStop(0.6, '#4a3a4a'); grd.addColorStop(0.61, '#3a4a2a'); grd.addColorStop(1, '#24301c');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,240,200,0.8)'; g.beginPath(); g.arc(W - 70, 46, 18, 0, 7); g.fill();
      const ground = H * 0.78;
      const bob = Math.floor(now / 300) % 2;
      let ax = 150, bx = W - 150;
      if (lunge) { const k = Math.min(1, (now - lunge.t) / 260), off = Math.sin(k * Math.PI) * 60; if (lunge.who === 'A') ax += off; else bx -= off; }
      // hős (4× nagyítva)
      const hf = heroFrame(bob);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(ax, ground, 34, 8, 0, 0, 7); g.fill();
      g.drawImage(hf, ax - 32, ground - 80 + 4, 64, 80);
      // szörny (tükrözve, hogy a hős felé nézzen)
      const fi = foeImg(bob), sc = fi.width > 40 ? 1.6 : 3;
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(bx, ground, 34, 8, 0, 0, 7); g.fill();
      g.save(); g.translate(bx, 0); g.scale(-1, 1); g.drawImage(fi, -fi.width * sc / 2, ground - fi.height * sc + 6, fi.width * sc, fi.height * sc); g.restore();
      // élet-sávok és nevek
      const bar = (x, y, v, max, name) => {
        g.fillStyle = '#000'; g.fillRect(x - 70, y, 140, 12); g.fillStyle = '#c0392b'; g.fillRect(x - 69, y + 1, 138 * Math.max(0, v) / max, 10);
        g.fillStyle = '#fff'; g.font = '700 12px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.fillText(Math.max(0, Math.round(v)) + ' / ' + max, x, y + 10);
        g.fillStyle = '#f2d070'; g.font = '700 14px "Alegreya Sans", sans-serif'; g.fillText(name, x, y - 6);
      };
      bar(150, 30, hpA, f.maxA, hero.name + ' · ' + hero.level + '. ' + T('level'));
      bar(W - 150, 30, hpB, f.maxB, T('mobs.' + f.foe.key) + ' · ' + f.foe.level + '. ' + T('level'));
      // lebegő számok
      floats = floats.filter(x => now - x.t < 900);
      for (const x of floats) { const k = (now - x.t) / 900; g.globalAlpha = 1 - k * k; g.fillStyle = x.c; g.font = '800 ' + x.s + 'px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.fillText(x.text, x.x, x.y - k * 40); g.globalAlpha = 1; }
      if (step >= 0 && step < f.log.length) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = '12px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.fillText(T('duel_round', f.log[step].r + 1), W / 2, H - 10); }
    }
    function apply(e) {
      const now = performance.now();
      const toB = e.a === 'A';   // A (hős) támad → a B-n jelenik meg a szám
      const x = toB ? cv.width - 150 : 150, y = cv.height * 0.78 - 90;
      if (e.t === 'hit' || e.t === 'crit' || e.t === 'block') lunge = { who: e.a, t: now };
      if (e.t === 'miss') floats.push({ text: T('duel_miss'), c: '#a0d0ff', s: 16, x, y, t: now });
      else if (e.t === 'hit') floats.push({ text: String(e.v), c: '#ffffff', s: 22, x, y, t: now });
      else if (e.t === 'crit') floats.push({ text: e.v + '!', c: '#ffe060', s: 28, x, y, t: now });
      else if (e.t === 'block') floats.push({ text: e.v + ' (' + T('duel_block') + ')', c: '#a0b8ff', s: 18, x, y, t: now });
      else if (e.t === 'heal') floats.push({ text: T('duel_heal', e.v), c: '#7ce07c', s: 22, x: toB ? 150 : cv.width - 150, y, t: now });
      else if (e.t === 'stun') floats.push({ text: T('duel_stun'), c: '#ffd060', s: 16, x, y: y - 24, t: now });
      if (e.s) floats.push({ text: T('skills.' + e.s), c: '#f2d070', s: 15, x: toB ? 150 : cv.width - 150, y: y - 30, t: now });
      hpA = e.hp[0]; hpB = e.hp[1];
    }
    function finish() {
      cancelAnimationFrame(duelAnim); duelAnim = null;
      hpA = f.log.length ? f.log[f.log.length - 1].hp[0] : hpA; hpB = f.log.length ? f.log[f.log.length - 1].hp[1] : hpB;
      draw(performance.now());
      const r = res.reward, out = $('rpgDuelResult');
      let html = '<h2 class="' + (r.win ? 'win' : 'loss') + '">' + esc(r.win ? T('duel_win') : T('duel_loss')) + '</h2>';
      if (r.win) {
        html += '<div>+' + r.xp + ' XP · +' + r.silver + ' ' + esc(T('silver')) + '</div>';
        if (r.levelUp) html += '<div class="gold">' + esc(T('duel_level', hero.level)) + '</div>';
        if (r.item) html += '<div class="rpg-loot">' + esc(T('duel_item')) + ' <span class="r' + r.item.rarity + '">' + esc(r.item.name[RPG_L.lang] || r.item.name.hu) + '</span></div>';
        if (r.mats && Object.keys(r.mats).length) html += '<div class="muted">' + esc(matsText(r.mats)) + '</div>';
        if (r.bagFull) html += '<div class="bad">' + esc(T('duel_bag_full')) + '</div>';
      } else { html += '<div class="muted">' + esc(T('duel_nothing')) + '</div>'; if (r.wear) html += '<div class="bad">' + esc(T('wear_msg', r.wear)) + '</div>'; }
      out.innerHTML = html;
      const okb = el('button', 'gold', esc(T('duel_close')));
      okb.onclick = () => { $('rpgDuel').hidden = true; openTavern(); };
      out.appendChild(okb);
      out.hidden = false;
      $('rpgDuelSkip').hidden = true;
    }
    function loop(now) {
      const want = Math.floor((now - t0) / STEP_MS);
      while (step < want && step < f.log.length - 1) { step++; apply(f.log[step]); }
      draw(now);
      if (step >= f.log.length - 1 && now - t0 > (f.log.length + 1) * STEP_MS) return finish();
      duelAnim = requestAnimationFrame(loop);
    }
    $('rpgDuelSkip').hidden = false;
    $('rpgDuelSkip').onclick = () => { step = f.log.length - 1; finish(); };
    duelAnim = requestAnimationFrame(loop);
  }

  /* ----------------------------------------------------------- HUD és billentyűk */

  function addHudButton() {
    const play = $('btnPlay');
    if (!play || $('rpgHudBtn')) return;
    const b = el('button', 'rpg-hud', esc(T('sheet')));
    b.id = 'rpgHudBtn';
    b.onclick = () => open('sheet');
    play.parentElement.insertBefore(b, play);
  }
  document.addEventListener('keydown', e => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) { if ($('rpgSheet').hidden) open('sheet'); else closeAll(); }
    if (e.key === 'Escape') { closeAll(); if (!$('rpgDuel').hidden && !duelAnim) $('rpgDuel').hidden = true; }
  });
  for (const b of document.querySelectorAll('[data-rpg-close]')) b.onclick = () => { b.closest('.fp').hidden = true; hideTip(); };

  fetch('/api/rpg').then(r => r.json()).then(j => { enabled = !!j.enabled; if (enabled) addHudButton(); }).catch(() => { enabled = false; });

  root.RPG_HUB = { open, close: closeAll, refresh: () => api('state').then(j => { dev = j.dev; }).catch(() => {}), hero: () => hero,
    onChange: fn => listeners.push(fn), silverIcon: () => SPR.i_silver.toDataURL() };
})(window);
