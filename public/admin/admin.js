/* Admin felület: játékosok listája, arany, kitiltás, jelszó, rang, törlés. A jogosultságot a szerver ellenőrzi. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const num = n => Number(n).toLocaleString('hu-HU');
  const date = t => new Date(t).toLocaleDateString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric' });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let me = null, users = [], openId = null;

  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Szerverhiba (' + r.status + ').');
    return j;
  }
  function say(text, err) { $('msg').textContent = text || ''; $('msg').classList.toggle('err', !!err); }
  function deny(text) { $('notice').textContent = text; $('notice').hidden = false; $('panel').hidden = true; }

  async function load() {
    try {
      const r = await api('/api/admin/users', { q: $('search').value });
      users = r.users;
      $('count').textContent = users.length < r.total ? users.length + ' / ' + num(r.total) + ' játékos' : num(r.total) + ' játékos';
      render();
    } catch (e) { say(e.message, true); }
  }

  /** Egy művelet a kinyitott játékoson: elküldi, frissíti a sorát, kiírja az eredményt. */
  async function act(u, op, body, done) {
    try {
      const r = await api('/api/admin/' + op, Object.assign({ id: u.id }, body));
      if (r.user) users[users.indexOf(u)] = r.user; else { users.splice(users.indexOf(u), 1); openId = null; }
      say(done);
      render();
    } catch (e) { say(e.message, true); }
  }

  function render() {
    const rows = $('rows');
    rows.textContent = '';
    if (!users.length) { const td = el('td', 'empty', 'Nincs találat.'); td.colSpan = 6; rows.append(el('tr')); rows.lastChild.append(td); return; }
    for (const u of users) {
      const tr = el('tr', u.banned ? 'banned' : '');
      const name = el('td');
      name.append(el('span', 'name', u.name));
      if (u.admin) name.append(el('span', 'tag admin', 'ADMIN'));
      if (u.banned) name.append(el('span', 'tag ban', 'KITILTVA'));
      const btn = el('button', '', openId === u.id ? 'Bezár' : 'Kezelés');
      btn.onclick = () => { openId = openId === u.id ? null : u.id; say(''); render(); };
      const last = el('td', 'num');
      last.append(btn);
      tr.append(name, el('td', 'num', u.level), el('td', 'num gold', num(u.gold) + ' 🪙'), el('td', 'num', u.games + ' / ' + u.wins), el('td', '', date(u.created)), last);
      rows.append(tr);
      if (openId === u.id) rows.append(detail(u));
    }
  }

  function detail(u) {
    const tr = el('tr', 'detail'), td = el('td');
    td.colSpan = 6;
    const acts = el('div', 'acts');
    const self = u.id === me.id;

    const amount = el('input');
    amount.type = 'number'; amount.min = '1'; amount.step = '1'; amount.placeholder = 'Mennyiség';
    amount.setAttribute('aria-label', 'Arany mennyisége');
    const gold = sign => () => {
      const n = Math.floor(Number(amount.value));
      if (!(n > 0)) { say('Írj be egy pozitív számot!', true); amount.focus(); return; }
      act(u, 'gold', { delta: sign * n }, u.name + ': ' + (sign > 0 ? '+' : '−') + num(n) + ' arany.');
    };
    const give = el('button', 'gold', 'Arany adása'), take = el('button', '', 'Arany elvétele');
    give.onclick = gold(1); take.onclick = gold(-1);
    amount.onkeydown = e => { if (e.key === 'Enter') give.click(); };

    const pass = el('button', '', 'Új jelszó');
    pass.onclick = () => {
      const p = prompt('Új jelszó ' + u.name + ' fiókjához (legalább 6 karakter). Mindenhonnan kijelentkezik.');
      if (p != null) act(u, 'pass', { pass: p }, u.name + ' jelszava megváltozott.');
    };
    const role = el('button', '', u.admin ? 'Admin rang elvétele' : 'Admin rang adása');
    role.disabled = self;
    role.onclick = () => {
      if (confirm(u.admin ? 'Elveszed ' + u.name + ' admin rangját?' : u.name + ' admin lesz: ő is kezelheti a játékosokat. Biztos?')) act(u, 'role', { on: !u.admin }, u.name + (u.admin ? ' már nem admin.' : ' mostantól admin.'));
    };
    const ban = el('button', u.banned ? '' : 'danger', u.banned ? 'Kitiltás feloldása' : 'Kitiltás');
    ban.disabled = self || u.admin;
    ban.onclick = () => {
      if (u.banned || confirm('Kitiltod ' + u.name + ' fiókját? Nem tud majd belépni.')) act(u, 'ban', { on: !u.banned }, u.name + (u.banned ? ' újra beléphet.' : ' kitiltva.'));
    };
    const del = el('button', 'danger', 'Fiók törlése');
    del.disabled = self || u.admin;
    del.onclick = () => {
      if (prompt('A törlés végleges: ' + u.name + ' minden adata elvész.\nA megerősítéshez írd be a nevét:') === u.name) act(u, 'delete', {}, u.name + ' fiókja törölve.');
    };
    acts.append(amount, give, take, el('span', 'sep'), pass, role, ban, del);

    const ledger = el('ul', 'ledger');
    ledger.append(el('li', '', 'Aranynapló betöltése…'));
    api('/api/admin/ledger', { id: u.id }).then(r => {
      ledger.textContent = '';
      for (const l of r.ledger) {
        const li = el('li');
        li.append(el('span', 'd' + (l.delta < 0 ? ' neg' : ''), (l.delta > 0 ? '+' : '') + num(l.delta)), el('span', 'r', l.reason), el('span', '', new Date(l.at).toLocaleString('hu-HU')));
        ledger.append(li);
      }
      if (!r.ledger.length) ledger.append(el('li', '', 'Még nincs aranymozgás.'));
    }).catch(e => { ledger.textContent = ''; ledger.append(el('li', '', e.message)); });

    td.append(acts, ledger);
    tr.append(td);
    return tr;
  }

  let timer;
  $('search').oninput = () => { clearTimeout(timer); timer = setTimeout(load, 250); };

  api('/api/me').then(r => {
    me = r.user;
    if (!me.admin) return deny('Ehhez az oldalhoz admin rang kell.');
    $('who').textContent = me.name + ' · admin';
    $('panel').hidden = false;
    load();
  }).catch(() => deny('Előbb jelentkezz be a játékban, aztán töltsd újra ezt az oldalt.'));
})();
