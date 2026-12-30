import { requireLogin, load, user } from '../../auth.js';
import '../../fresh.js';
import { store, iso, day, cents, money, amount, meta, loadMeta, categories, usd, total, queue, put, kindOf, flush, loadMonth, overlay, nextDate, csv } from './data.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const options = (sel, list) => sel.replaceChildren(...list.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
const EVERY = { week: 'Every week', month: 'Every month', year: 'Every year' };
const account = id => meta.accounts.find(a => a.id === id);
const nice = s => day(s).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });

let first = new Date(); first = new Date(first.getFullYear(), first.getMonth(), 1);
let rows = [], tab = 'overview', edit = null;
const key = () => iso(first).slice(0, 7);
const tell = t => { $('told').textContent = t; $('told').hidden = !t; };

async function refresh() {
  const want = key();
  try {
    const sent = await flush();
    if (sent.length) rows = [...rows.filter(r => !sent.some(x => x.id === r.id)), ...sent.filter(x => !x.gone && x.spent_on.startsWith(key()))];
    const [got] = await Promise.all([loadMonth(want), loadMeta()]);
    $('error').hidden = true;
    if (want === key()) rows = got; // else another month was opened meanwhile
  } catch (e) {
    if (e.signedOut) return requireLogin('expenses');
    const n = queue().filter(x => !x.bad).length;
    $('error').textContent = e.message + (n ? ` ${n === 1 ? '1 change is' : n + ' changes are'} saved on this device and will be sent later.` : ''); $('error').hidden = false;
  }
  draw();
}

// ---------- screens ----------
const left = rest => Object.entries(rest).map(([c, v]) => money(v, c)).join(' and ');
const missing = rest => Object.keys(rest).length ? `Not included: ${left(rest)}. Set the exchange rate under Plan.` : '';
function draw() {
  const list = overlay(rows, key()), of = k => list.filter(x => kindOf(x) === k), sum = l => total(l.map(x => [cents(x.amount), x.currency]));
  $('mt').textContent = first.toLocaleDateString('en', { month: 'long', year: 'numeric' });
  for (const b of $('tabs').children) b.dataset.t === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  for (const t of ['overview', 'entries', 'accounts', 'plan']) $('t-' + t).hidden = t !== tab;
  $('month').hidden = tab === 'accounts' || tab === 'plan';

  // overview
  const out = sum(of('expense')), inc = sum(of('income')), only = Object.keys(out.rest);
  $('spent').textContent = !out.usd && only.length === 1 ? money(out.rest[only[0]], only[0]) : money(out.usd, 'USD');
  $('sums').replaceChildren(...(of('income').length ? [['Income', inc.usd], ['Left over', inc.usd - out.usd]] : []).map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', money(v, 'USD')))));
  const rest = { ...out.rest }; for (const c in inc.rest) rest[c] = (rest[c] || 0) + inc.rest[c];
  $('rest').textContent = !out.usd && only.length === 1 && !of('income').length ? '' : missing(rest);
  const cats = {}; // category -> list of [cents, currency]
  for (const x of of('expense')) (cats[x.category] ??= []).push([cents(x.amount), x.currency]);
  for (const c in meta.budgets) cats[c] ??= [];
  const sized = Object.entries(cats).map(([name, l]) => ({ name, ...total(l), cap: meta.budgets[name] * 100 || 0 })).sort((a, b) => b.usd - a.usd);
  const top = Math.max(1, ...sized.map(c => c.usd));
  $('bars').replaceChildren(...(sized.length ? sized.map(c => {
    const over = c.cap && c.usd >= c.cap, extra = left(c.rest), fill = el('i');
    fill.style.width = Math.min(100, c.usd / (c.cap || top) * 100) + '%';
    const text = [c.usd || !extra ? money(c.usd, 'USD') + (c.cap ? ' of ' + money(c.cap, 'USD') : '') : '', extra].filter(Boolean).join(' and ') + (over ? c.usd > c.cap ? ', over budget' : ', used up' : '');
    return el('div', 'm', el('div', '', el('span', '', c.name), el('span', over ? 'full' : '', text)), el('div', over ? 'bar hot' : 'bar', fill));
  }) : [el('p', '', 'Nothing spent this month yet.')]));
  trend();

  // entries
  let last = '';
  $('list').replaceChildren(...(list.length ? list.flatMap(x => {
    const k = kindOf(x), a = account(x.account_id)?.name, c = cents(x.amount);
    const title = k === 'transfer' ? `${a || 'Account'} to ${account(x.to_account_id)?.name || 'account'}` : x.note || x.category;
    const sub = [k === 'transfer' ? x.note || 'Transfer' : x.note && x.category, k !== 'transfer' && a, x.bad ? 'Could not be saved. Tap to fix' : x.waiting && 'Not sent yet'].filter(Boolean).join(' · ');
    const b = el('button', 'item', el('span', '', title, el('small', '', sub)), el('b', k === 'income' ? 'in' : '', (k === 'income' ? '+' : '') + money(c, x.currency)));
    b.onclick = () => openEntry(x);
    const head = x.spent_on === last ? [] : [el('p', 'day', day(x.spent_on).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }))];
    last = x.spent_on;
    return [...head, b];
  }) : [el('p', '', 'No entries this month yet.')]));

  // accounts
  const live = meta.accounts.filter(a => !a.archived), hidden = meta.accounts.filter(a => a.archived), worth = total(live.map(a => [cents(meta.balances[a.id] || 0), a.currency]));
  $('worth').textContent = money(worth.usd, 'USD');
  $('wrest').textContent = [missing(worth.rest), queue().length ? 'Entries that are not sent yet are not counted.' : ''].filter(Boolean).join(' ');
  $('accs').replaceChildren(...[...live, ...hidden].map(a => {
    const b = el('button', 'item', el('span', '', a.name, ...(a.archived ? [el('small', '', 'Hidden, not counted')] : [])), el('b', '', money(cents(meta.balances[a.id] || 0), a.currency)));
    b.onclick = () => openAccount(a); return b;
  }));

  // plan
  if (!$('buds').contains(document.activeElement)) $('buds').replaceChildren(...categories('expense').map(c => {
    const i = el('input'); i.inputMode = 'decimal'; i.placeholder = 'None'; i.value = meta.budgets[c] ?? ''; i.autocomplete = 'off';
    i.onchange = () => budget(c, i);
    return el('label', 'bud', c, i);
  }));
  $('reps').replaceChildren(...(meta.recurring.length ? meta.recurring.map(r => {
    const b = el('button', 'item', el('span', '', r.note || r.category, el('small', '', `${EVERY[r.every]}, next ${nice(r.next_on)}`)), el('b', r.kind === 'income' ? 'in' : '', (r.kind === 'income' ? '+' : '') + money(cents(r.amount), r.currency)));
    b.onclick = () => openRepeat(r); return b;
  }) : [el('p', '', 'Nothing repeats yet. Choose Repeat when you add rent, a subscription or your salary.')]));
  if (!$('rf').contains(document.activeElement)) { $('lbp').value = meta.settings.lbp_per_usd ?? ''; $('eur').value = meta.settings.usd_per_eur ?? ''; }
}

// ---------- 6 month chart ----------
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; };
function trend() {
  const now = new Date(), data = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1), k = iso(d).slice(0, 7);
    const sum = kind => total(meta.months.filter(m => m.month === k && m.kind === kind).map(m => [cents(m.total), m.currency])).usd;
    data.push({ d, inc: sum('income'), out: sum('expense') });
  }
  const most = Math.max(...data.flatMap(m => [m.inc, m.out]));
  $('trend').hidden = !most;
  const W = $('plot').clientWidth;
  if (!most || !W) return;
  const step = [1, 2, 2.5, 5, 10].map(n => n * 10 ** Math.floor(Math.log10(most / 200))).find(n => n * 200 >= most) * 100, max = step * 2;
  const H = 190, L = 52, B = 24, T = 8, w = (W - L) / 6, bw = Math.min(20, w / 2 - 5), y = v => T + (1 - v / max) * (H - T - B);
  const short = c => '$' + new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(c / 100);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Income and spending by month' }), tip = el('div'); tip.id = 'tip'; tip.hidden = true;
  for (const v of [0, step, max]) svg.append(s('line', { class: 'grid', x1: L, x2: W, y1: y(v), y2: y(v) }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, short(v)));
  data.forEach((m, i) => {
    const mid = L + w * (i + .5), col = (v, x, cls) => { if (v <= 0) return; const t = Math.min(y(v), H - B - 1), r = Math.min(4, H - B - t); svg.append(s('path', { class: cls, d: `M${x} ${H - B}V${t + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${H - B}z` })); };
    col(m.inc, mid - bw - 1, 'f1'); col(m.out, mid + 1, 'f2');
    const name = m.d.toLocaleDateString('en', { month: 'short' });
    svg.append(s('text', { x: mid, y: H - 4, 'text-anchor': 'middle' }, name));
    const hit = s('rect', { class: 'hit', x: mid - w / 2, y: 0, width: w, height: H, tabindex: 0, role: 'img', 'aria-label': `${name}: income ${money(m.inc, 'USD')}, spending ${money(m.out, 'USD')}` });
    const row = (c, v, t) => el('div', '', el('i', c), el('b', '', money(v, 'USD')), el('span', '', ' ' + t));
    hit.onpointerenter = hit.onpointerdown = hit.onfocus = () => {
      tip.hidden = false; tip.replaceChildren(el('span', '', m.d.toLocaleDateString('en', { month: 'long' })), row('c1', m.inc, 'income'), row('c2', m.out, 'spending'));
      tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, mid < W / 2 ? mid + w / 2 : mid - w / 2 - tip.offsetWidth)) + 'px';
    };
    hit.onpointerleave = hit.onblur = () => { tip.hidden = true; };
    svg.append(hit);
  });
  $('plot').replaceChildren(svg, tip);
  $('rows').replaceChildren(...[...data].reverse().map(m => el('tr', '', el('td', '', m.d.toLocaleDateString('en', { month: 'long' })), el('td', '', money(m.inc, 'USD')), el('td', '', money(m.out, 'USD')))));
}

// ---------- add or change an entry ----------
const picked = n => document.querySelector(`[name=${n}]:checked`)?.value;
const radios = (box, name, list) => { for (const l of box.querySelectorAll('label')) l.remove(); box.append(...list.map(([v, t]) => { const i = el('input'); i.type = 'radio'; i.name = name; i.value = v; return el('label', '', i, el('span', '', t)); })); };
const choose = (name, v) => { for (const i of document.querySelectorAll(`[name=${name}]`)) i.checked = i.value === v; };
radios($('kinds'), 'kind', [['expense', 'Spent'], ['income', 'Income'], ['transfer', 'Transfer']]);
const NEW = '\n';
function shape(cat) { // shows the fields that belong to the chosen type
  const k = picked('kind'), a = account($('account').value), to = account($('to').value);
  $('cur').textContent = a?.currency || ''; $('fl').textContent = k === 'transfer' ? 'From' : k === 'income' ? 'Into' : 'Paid from';
  $('xfer').hidden = k !== 'transfer'; $('gotl').hidden = !a || !to || a.currency === to.currency; $('gotl').firstChild.textContent = `Amount received${to ? ' in ' + to.currency : ''}`;
  $('cats').hidden = k === 'transfer'; $('repl').hidden = !!edit || k === 'transfer';
  if (cat !== undefined) {
    const list = categories(k); if (cat && !list.includes(cat) && k !== 'transfer') list.push(cat);
    radios($('cats'), 'cat', [...list.map(c => [c, c]), [NEW, '+ New']]); choose('cat', cat);
  }
  $('newl').hidden = k === 'transfer' || picked('cat') !== NEW;
}
function openEntry(x) {
  if (!meta.accounts.length) return tell('Your accounts have not loaded yet. Connect to the internet once, then try again.');
  edit = x || null; tell(''); $('xm').textContent = '';
  const k = x ? kindOf(x) : 'expense', usable = meta.accounts.filter(a => !a.archived || a.id === x?.account_id || a.id === x?.to_account_id);
  if (!usable.length) return tell('Add an account first.');
  for (const id of ['account', 'to']) options($(id), usable.map(a => [a.id, `${a.name} (${a.currency})`]));
  const usual = store.get('account', ''), from = x ? x.account_id || usable.find(a => a.currency === x.currency)?.id : usable.some(a => a.id === usual) ? usual : usable[0].id;
  $('account').value = from || usable[0].id; $('to').value = x?.to_account_id || usable.find(a => a.id !== $('account').value)?.id || '';
  $('xt').textContent = x ? 'Change entry' : 'Add'; $('save').textContent = x ? 'Save' : 'Add'; $('del').hidden = !x; $('del').textContent = 'Delete';
  $('amount').value = x ? String(x.amount) : ''; $('got').value = x?.to_amount ? String(x.to_amount) : ''; $('note').value = x?.note || ''; $('newcat').value = ''; $('repeat').value = '';
  $('date').value = x ? x.spent_on : key() === iso(new Date()).slice(0, 7) ? iso(new Date()) : iso(first);
  choose('kind', k); shape(x ? x.category : ''); $('xd').showModal(); $('amount').focus();
}
$('kinds').onchange = () => shape(''); $('cats').onchange = () => { shape(); if (!$('newl').hidden) $('newcat').focus(); }; $('account').onchange = $('to').onchange = () => shape();
$('xf').onsubmit = async e => {
  e.preventDefault();
  const bad = (t, f) => { $('xm').textContent = t; $(f)?.focus(); };
  const k = picked('kind'), n = amount($('amount').value), a = account($('account').value), date = $('date').value, every = $('repl').hidden ? '' : $('repeat').value, move = k === 'transfer';
  if (!n) return bad('Enter an amount, like 12.50.', 'amount');
  const to = move ? account($('to').value) : null; let got = null, cat = 'Transfer';
  if (move) {
    if (!to || to.id === a.id) return bad('Choose two different accounts.', 'to');
    got = to.currency === a.currency ? n : amount($('got').value);
    if (!got) return bad('Enter the amount received.', 'got');
  } else {
    cat = picked('cat'); if (!cat) return bad('Choose a category.');
    if (cat === NEW) {
      cat = $('newcat').value.trim().replace(/\s+/g, ' '); if (!cat) return bad('Type a name for the new category.', 'newcat');
      cat = categories(k).find(c => c.toLowerCase() === cat.toLowerCase()) || cat;
    }
  }
  if (!date) return bad('Choose a date.', 'date');
  const entry = { id: edit?.id || crypto.randomUUID(), kind: k, amount: n, currency: a.currency, account_id: a.id, to_account_id: to?.id || null, to_amount: got, category: cat, note: $('note').value.trim(), spent_on: date, created_at: edit?.created_at || new Date().toISOString() };
  const later = every && date > iso(new Date());
  $('save').disabled = true;
  try {
    if (every) { // a repeat is made on the server, so this part needs a connection
      const wanted = day(date).getDate();
      await load('money_recurring', { method: 'POST', body: { id: crypto.randomUUID(), kind: k, amount: n, currency: a.currency, account_id: a.id, category: cat, note: entry.note, every, day: wanted, next_on: later ? date : nextDate(date, every, wanted) } });
    }
  } catch (err) { return bad(err.message); } finally { $('save').disabled = false; }
  if (!move && !categories(k).includes(cat)) {
    const f = k + '_categories', all = [...meta.settings[f], cat]; meta.settings[f] = all;
    load('money_settings?id=eq.1', { method: 'PATCH', body: { [f]: all } }).catch(() => {});
  }
  if (!later) put(entry);
  store.set('account', a.id); $('xd').close();
  tell(later ? `${money(cents(n), a.currency)} will be added on ${nice(date)}.` : `${edit ? 'Saved' : 'Added'} ${money(cents(n), a.currency)}${date.startsWith(key()) ? '' : ' on ' + nice(date)}.`);
  draw(); refresh();
};
// The first tap asks, the second does it.
const twice = (b, word, act) => { let at = 0; b.onclick = () => { if (Date.now() - at > 4000) { at = Date.now(); b.textContent = `Tap again to ${word.toLowerCase()}`; setTimeout(() => { b.textContent = word; }, 4000); } else { at = 0; b.textContent = word; act(); } }; };
twice($('del'), 'Delete', () => { put({ id: edit.id, spent_on: edit.spent_on, gone: true }); $('xd').close(); tell('Deleted.'); draw(); refresh(); });

// ---------- accounts, repeats, budgets, rates (these need a connection) ----------
const saving = async (button, box, work) => { button.disabled = true; $(box).textContent = ''; try { await work(); return true; } catch (e) { $(box).textContent = e.message; } finally { button.disabled = false; } };
let acc = null, rep = null;
function openAccount(a) {
  acc = a; tell(''); $('am').textContent = ''; $('at').textContent = a ? 'Change account' : 'Add an account'; $('acl').hidden = !!a; $('ahide').hidden = !a; $('ahide').textContent = a?.archived ? 'Use this account again' : 'Hide this account';
  $('aname').value = a?.name || ''; $('abal').value = a ? String(Number(meta.balances[a.id] || 0)) : ''; $('ad').showModal();
}
$('af').onsubmit = async e => {
  e.preventDefault();
  const name = $('aname').value.trim(), now = $('abal').value.trim() ? amount($('abal').value, true) : 0;
  if (!name) { $('am').textContent = 'Type a name.'; return $('aname').focus(); }
  if (now === null) { $('am').textContent = 'Enter an amount, like 250 or -40.'; return $('abal').focus(); }
  if (await saving($('asave'), 'am', async () => {
    if (!acc) return load('money_accounts', { method: 'POST', body: { name, currency: $('acur').value, opening: now } });
    // The start amount is moved so that the balance becomes what was typed; past entries stay as they are.
    await flush(); const [b] = await load(`money_balances?select=balance&id=eq.${acc.id}`), [cur] = await load(`money_accounts?select=opening&id=eq.${acc.id}`);
    const same = now === Number(meta.balances[acc.id]); // left alone: only the name changes
    await load('money_accounts?id=eq.' + acc.id, { method: 'PATCH', body: { name, ...(!same && { opening: (cents(cur.opening) + cents(now) - cents(b.balance)) / 100 }) } });
  })) { $('ad').close(); tell('Account saved.'); refresh(); }
};
$('ahide').onclick = async () => { if (await saving($('ahide'), 'am', () => load('money_accounts?id=eq.' + acc.id, { method: 'PATCH', body: { archived: !acc.archived } }))) { $('ad').close(); refresh(); } };
function openRepeat(r) {
  rep = r; tell(''); $('rm').textContent = ''; $('rt').textContent = r.note || r.category; $('rinfo').textContent = `${EVERY[r.every]}, next on ${nice(r.next_on)}. ${account(r.account_id)?.name || ''}`;
  $('rl').textContent = 'Amount in ' + r.currency; $('ramount').value = String(r.amount); $('rstop').textContent = 'Stop repeating'; $('rd').showModal();
}
$('rform').onsubmit = async e => {
  e.preventDefault(); const n = amount($('ramount').value);
  if (!n) { $('rm').textContent = 'Enter an amount, like 12.50.'; return; }
  if (await saving($('rsv'), 'rm', () => load('money_recurring?id=eq.' + rep.id, { method: 'PATCH', body: { amount: n } }))) { $('rd').close(); tell('Saved. Past entries stay as they are.'); refresh(); }
};
twice($('rstop'), 'Stop repeating', async () => { if (await saving($('rstop'), 'rm', () => load('money_recurring?id=eq.' + rep.id, { method: 'DELETE' }))) { $('rd').close(); tell('Stopped. Past entries stay as they are.'); refresh(); } });
async function budget(c, i) {
  const n = i.value.trim() ? amount(i.value) : 0;
  if (n === null) { i.value = meta.budgets[c] ?? ''; return tell('Enter a budget like 150, or leave it empty.'); }
  try {
    if (n) await load('money_budgets', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { category: c, usd: n } });
    else await load('money_budgets?category=eq.' + encodeURIComponent(c), { method: 'DELETE' });
    if (n) meta.budgets[c] = n; else delete meta.budgets[c];
    tell(n ? `${c} budget is ${money(cents(n), 'USD')} a month.` : `${c} has no budget now.`);
  } catch (e) { i.value = meta.budgets[c] ?? ''; tell(e.message); }
}
$('rf').onsubmit = async e => {
  e.preventDefault(); const rate = id => $(id).value.trim() ? amount($(id).value) : undefined, l = rate('lbp'), u = rate('eur');
  if (l === null || u === null) return tell('Enter rates as numbers above zero.');
  if (await saving($('rsave'), 'told', () => load('money_settings?id=eq.1', { method: 'PATCH', body: { lbp_per_usd: l ?? null, usd_per_eur: u ?? null } }))) { document.activeElement.blur(); tell('Rates saved.'); refresh(); } else $('told').hidden = false;
};
$('csv').onclick = async () => {
  let text; if (!await saving($('csv'), 'told', async () => { await flush(); text = await csv(); })) { $('told').hidden = false; return; }
  const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `money-${iso(new Date())}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
};

// ---------- start ----------
$('tabs').append(...[['overview', 'Overview'], ['entries', 'Entries'], ['accounts', 'Accounts'], ['plan', 'Plan']].map(([t, name]) => { const b = el('button', '', name); b.dataset.t = t; b.onclick = () => { tab = t; tell(''); draw(); scrollTo(0, 0); }; return b; }));
const move = by => { first = new Date(first.getFullYear(), first.getMonth() + by, 1); rows = store.get('month.' + key(), []); tell(''); draw(); refresh(); };
$('prev').onclick = () => move(-1); $('next').onclick = () => move(1);
$('add').onclick = () => openEntry(); $('cancel').onclick = () => $('xd').close();
$('newacc').onclick = () => openAccount(null); $('acancel').onclick = () => $('ad').close(); $('rcancel').onclick = () => $('rd').close();
if (!user()) await requireLogin('expenses');
rows = store.get('month.' + key(), []);
draw(); refresh();
addEventListener('online', refresh); addEventListener('resize', trend);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
