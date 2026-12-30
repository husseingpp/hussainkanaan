import { requireLogin, load, user } from '../../auth.js';
import '../../fresh.js';
const $ = id => document.getElementById(id);
const CATS = ['Groceries', 'Eating out', 'Transport', 'Bills', 'Health', 'Shopping', 'Fun', 'Other'];
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('toolbox.expenses.' + k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem('toolbox.expenses.' + k, JSON.stringify(v)) };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d); };
const money = (cents, cur) => new Intl.NumberFormat('en', { style: 'currency', currency: cur, currencyDisplay: cur === 'LBP' ? 'code' : 'symbol',
  minimumFractionDigits: cur === 'LBP' || cents % 100 === 0 ? 0 : 2, maximumFractionDigits: cur === 'LBP' ? 0 : 2 }).format(cents / 100);

// "1,500,000", "12.5", "12,5" and Arabic digits all work. Gives null when it is not an amount.
function amount(text) {
  let t = text.trim().replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/٫/g, '.').replace(/[\s٬]/g, '');
  t = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Math.round(Number(t) * 100) / 100;
  return /^\d*\.?\d+$|^\d+\.$/.test(t) && n > 0 && n < 1e12 ? n : null;
}

// ---------- entries ----------
// Every change goes into a queue on this phone first, then to the server. Without a signal it simply waits there.
let first = new Date(); first = new Date(first.getFullYear(), first.getMonth(), 1);
let rows = [], edit = null, sending = false;
const key = () => iso(first).slice(0, 7);
const queue = () => store.get('queue', []);
const put = x => { store.set('queue', [...queue().filter(q => q.id !== x.id), x]); };
function shown() {
  const q = queue(), ids = new Set(q.map(x => x.id));
  return [...rows.filter(r => !ids.has(r.id)), ...q.filter(x => !x.gone && x.spent_on.startsWith(key())).map(x => ({ ...x, waiting: true }))]
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || (b.created_at || '').localeCompare(a.created_at || ''));
}
async function flush() {
  if (sending) return;
  sending = true;
  try {
    for (let q; (q = queue()).length;) {
      const x = q[0], sent = JSON.stringify(x);
      if (x.gone) await load('expenses?id=eq.' + x.id, { method: 'DELETE' });
      else await load('expenses', { method: 'POST', prefer: 'resolution=merge-duplicates', body: x });
      // Shown from memory until the next reload; an edit made meanwhile stays queued.
      rows = rows.filter(r => r.id !== x.id); if (!x.gone && x.spent_on.startsWith(key())) rows.push(x);
      store.set('queue', queue().filter(y => JSON.stringify(y) !== sent));
    }
  } finally { sending = false; }
}
async function refresh() {
  const want = key(), end = new Date(first.getFullYear(), first.getMonth() + 1, 1);
  try {
    await flush();
    const got = await load(`expenses?select=*&spent_on=gte.${want}-01&spent_on=lt.${iso(end)}&order=spent_on.desc,created_at.desc`);
    if (want !== key()) return; // another month was opened meanwhile
    rows = got; store.set('month.' + want, got); $('error').hidden = true;
  } catch (e) {
    if (e.signedOut) return requireLogin('expenses');
    if (want !== key()) return;
    const n = queue().length;
    $('error').textContent = e.message + (n ? ` ${n === 1 ? '1 change is' : n + ' changes are'} saved on this device and will be sent later.` : ''); $('error').hidden = false;
  }
  draw();
}

function draw() {
  const list = shown();
  $('mt').textContent = first.toLocaleDateString('en', { month: 'long', year: 'numeric' });
  $('next').disabled = key() >= iso(new Date()).slice(0, 7);
  const sums = {}; // currency -> category -> cents; currencies are never mixed
  for (const x of list) { const c = sums[x.currency] ??= {}; c[x.category] = (c[x.category] || 0) + Math.round(x.amount * 100); }
  const curs = Object.keys(sums).sort((a, b) => list.filter(x => x.currency === b).length - list.filter(x => x.currency === a).length);
  const total = c => Object.values(sums[c]).reduce((a, b) => a + b, 0);
  $('totals').replaceChildren(...(curs.length ? curs.map(c => el('p', 'big', money(total(c), c))) : [el('p', '', 'Nothing spent this month yet.')]));
  $('bars').replaceChildren(...curs.flatMap(c => {
    const cats = Object.entries(sums[c]).sort((a, b) => b[1] - a[1]);
    return [...(curs.length > 1 ? [el('p', 'day', c)] : []), ...cats.map(([name, v]) => {
      const fill = el('i'); fill.style.width = v / cats[0][1] * 100 + '%';
      return el('div', 'm', el('div', '', el('span', '', name), el('span', '', `${money(v, c)}, ${Math.round(v / total(c) * 100)}%`)), el('div', 'bar', fill));
    })];
  }));
  $('listc').hidden = !list.length;
  let last = '';
  $('list').replaceChildren(...list.flatMap(x => {
    const b = el('button', 'item', el('span', '', x.note || x.category, el('small', '', [x.note && x.category, x.waiting && 'Not sent yet'].filter(Boolean).join('. '))), el('b', '', money(Math.round(x.amount * 100), x.currency)));
    b.onclick = () => open(x);
    const head = x.spent_on === last ? [] : [el('p', 'day', day(x.spent_on).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }))];
    last = x.spent_on;
    return [...head, b];
  }));
}

// ---------- form ----------
$('cats').append(...CATS.map(c => { const i = el('input'); i.type = 'radio'; i.name = 'cat'; i.value = c; return el('label', '', i, el('span', '', c)); }));
const say = (t, bad) => { $('xm').textContent = t; $('xm').className = bad ? 'err' : ''; };
function open(x) {
  edit = x; say('');
  $('xt').textContent = x ? 'Change this expense' : 'Add an expense'; $('save').textContent = x ? 'Save' : 'Add'; $('editing').hidden = !x;
  $('amount').value = x ? String(x.amount) : ''; $('note').value = x ? x.note : ''; $('date').value = x ? x.spent_on : iso(new Date());
  $('currency').value = x ? x.currency : store.get('currency', 'USD');
  for (const i of document.querySelectorAll('[name=cat]')) i.checked = !!x && i.value === x.category;
  if (x) { $('xf').scrollIntoView({ block: 'start' }); $('amount').focus({ preventScroll: true }); }
}
$('xf').onsubmit = e => {
  e.preventDefault();
  const n = amount($('amount').value), cat = document.querySelector('[name=cat]:checked')?.value;
  if (!n) { say('Enter an amount, like 12.50.', true); return $('amount').focus(); }
  if (!cat) return say('Choose a category.', true);
  if (!$('date').value) return say('Choose a date.', true);
  put({ id: edit?.id || crypto.randomUUID(), amount: n, currency: $('currency').value, category: cat, note: $('note').value.trim(), spent_on: $('date').value, created_at: edit?.created_at || new Date().toISOString() });
  store.set('currency', $('currency').value);
  const text = `${edit ? 'Saved' : 'Added'} ${money(Math.round(n * 100), $('currency').value)}.`;
  open(null); say(text); draw(); refresh();
};
$('cancel').onclick = () => open(null);
let sure = 0;
$('del').onclick = () => {
  if (Date.now() - sure > 4000) { sure = Date.now(); $('del').textContent = 'Tap again to delete'; setTimeout(() => { $('del').textContent = 'Delete'; }, 4000); return; }
  sure = 0; $('del').textContent = 'Delete';
  put({ id: edit.id, spent_on: edit.spent_on, gone: true });
  open(null); say('Deleted.'); draw(); refresh();
};
const move = by => { first = new Date(first.getFullYear(), first.getMonth() + by, 1); rows = store.get('month.' + key(), []); draw(); refresh(); };
$('prev').onclick = () => move(-1); $('next').onclick = () => move(1);

if (!user()) await requireLogin('expenses');
rows = store.get('month.' + key(), []);
open(null); draw(); refresh();
addEventListener('online', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
