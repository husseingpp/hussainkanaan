// Money: amounts, the queue of unsent changes, and everything read from Supabase. No page code here.
import { load } from '../../auth.js';
const P = 'toolbox.expenses.';
export const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(P + k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(P + k, JSON.stringify(v)) };
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const day = s => { const [y, m, d] = s.split('-'); return new Date(y, m - 1, d); };
export const cents = v => Math.round(Number(v) * 100);
export const money = (c, cur) => new Intl.NumberFormat('en', { style: 'currency', currency: cur, currencyDisplay: cur === 'LBP' ? 'code' : 'symbol',
  minimumFractionDigits: cur === 'LBP' || Math.round(c) % 100 === 0 ? 0 : 2, maximumFractionDigits: cur === 'LBP' ? 0 : 2 }).format(Math.round(c) / 100).replace(/\u00a0/g, ' ');

// "1,500,000", "12.5", "12,5" and Arabic digits all work. Gives null when it is not a number above zero
// (with zero = true, zero and negative numbers are fine too).
export function amount(text, zero) {
  let t = text.trim().replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/٫/g, '.').replace(/[\s٬]/g, '');
  const minus = zero && t.startsWith('-'); if (minus) t = t.slice(1);
  t = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  const n = Math.round(Number(t) * 100) / 100;
  return /^\d*\.?\d+$|^\d+\.$/.test(t) && (zero || n > 0) && n < 1e12 ? (minus ? -n : n) : null;
}

export const SPEND = ['Groceries', 'Eating out', 'Transport', 'Bills', 'Health', 'Shopping', 'Fun', 'Other'];
export const EARN = ['Salary', 'Freelance', 'Gift', 'Other income'];
const EMPTY = { accounts: [], balances: {}, budgets: {}, recurring: [], months: [], settings: { expense_categories: [], income_categories: [] } };
export const meta = { ...EMPTY, ...store.get('month.meta', {}) }; // the "month." names are cleared on sign out

export async function loadMeta() {
  const [accounts, balances, budgets, recurring, months, [settings]] = await Promise.all([load('money_accounts?select=*&order=created_at,name'), load('money_balances?select=*'),
    load('money_budgets?select=*'), load('money_recurring?select=*&order=next_on'), load('money_months?select=*'), load('money_settings?select=*')]);
  Object.assign(meta, { accounts, recurring, months, settings: settings || EMPTY.settings,
    balances: Object.fromEntries(balances.map(b => [b.id, b.balance])), budgets: Object.fromEntries(budgets.map(b => [b.category, Number(b.usd)])) });
  store.set('month.meta', meta);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; // so repeats are added on the right day
  if (settings && tz && settings.tz !== tz) await load('money_settings?id=eq.1', { method: 'PATCH', body: { tz } }).then(() => { settings.tz = tz; }).catch(() => {});
}
export const categories = kind => kind === 'income' ? [...EARN, ...meta.settings.income_categories] : [...SPEND, ...meta.settings.expense_categories];

// USD cents, or null when that currency has no rate yet.
export function usd(c, cur) {
  const { lbp_per_usd: l, usd_per_eur: e } = meta.settings;
  return cur === 'USD' ? c : cur === 'LBP' ? (l ? c / l : null) : (e ? c * e : null);
}
// Adds [cents, currency] pairs: one USD total, plus whatever could not be converted, by currency.
export function total(pairs) {
  let sum = 0; const rest = {};
  for (const [c, cur] of pairs) { const u = usd(c, cur); if (u == null) rest[cur] = (rest[cur] || 0) + c; else sum += u; }
  return { usd: sum, rest };
}

// ---------- entries ----------
// Every change goes into a queue on this phone first, then to the server. Without a signal it simply waits there.
export const queue = () => store.get('queue', []);
export const put = x => store.set('queue', [...queue().filter(q => q.id !== x.id), x]);
export const kindOf = x => x.kind || 'expense';
let sending = null;
export const flush = () => sending ??= send().finally(() => { sending = null; });
async function send() {
  const done = [];
  for (let x; (x = queue().find(q => !q.bad));) {
    const sent = JSON.stringify(x), same = y => JSON.stringify(y) === sent;
    try {
      if (x.gone) await load('expenses?id=eq.' + x.id, { method: 'DELETE' });
      else {
        // Entries saved by the first version of this tool have no account: use the oldest one in that currency.
        const own = x.account_id === undefined ? (await load(`money_accounts?select=id&currency=eq.${x.currency}&order=created_at&limit=1`))[0]?.id : x.account_id;
        await load('expenses', { method: 'POST', prefer: 'resolution=merge-duplicates', body: { ...x, account_id: own || null } });
      }
      done.push(x); store.set('queue', queue().filter(y => !same(y)));
    } catch (e) {
      // Refused for good, for example because of a wrong value: set it aside so the others still go out.
      if (![400, 409, 422].includes(e.status)) throw e;
      store.set('queue', queue().map(y => same(y) ? { ...y, bad: true } : y));
    }
  }
  return done;
}
export async function loadMonth(key) {
  const [y, m] = key.split('-');
  const rows = await load(`expenses?select=*&spent_on=gte.${key}-01&spent_on=lt.${iso(new Date(y, m, 1))}&order=spent_on.desc,created_at.desc`);
  store.set('month.' + key, rows);
  return rows;
}
export function overlay(rows, key) {
  const q = queue(), ids = new Set(q.map(x => x.id));
  return [...rows.filter(r => !ids.has(r.id)), ...q.filter(x => !x.gone && x.spent_on.startsWith(key)).map(x => ({ ...x, waiting: true }))]
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || (b.created_at || '').localeCompare(a.created_at || ''));
}
export function nextDate(date, every, wanted) {
  const d = day(date);
  if (every === 'week') return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7));
  const y = d.getFullYear() + (every === 'year' ? 1 : 0), m = d.getMonth() + (every === 'year' ? 0 : 1);
  return iso(new Date(y, m, Math.min(wanted, new Date(y, m + 1, 0).getDate())));
}
export async function csv() {
  const all = [];
  for (let page; !page || page.length === 1000;) all.push(...page = await load(`expenses?select=*&order=spent_on,created_at,id&limit=1000&offset=${all.length}`));
  const name = id => meta.accounts.find(a => a.id === id)?.name || '';
  const cell = v => { let t = String(v ?? ''); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return /[",\n']/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  return '\ufeff' + [['Date', 'Type', 'Amount', 'Currency', 'Category', 'Note', 'Account', 'To account', 'Amount received'],
    ...all.map(x => [x.spent_on, x.kind, x.amount, x.currency, x.category, x.note, name(x.account_id), name(x.to_account_id), x.to_amount])].map(r => r.map(cell).join(',')).join('\r\n');
}
