// The shared tables, and this person's own pins, kept on the phone and synced. Changes show at once, wait in a queue, and go out when there is internet.
import { load } from '../toolbox/auth.js';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem('kitchen.' + k)) ?? d; } catch { return d; } };
const set = (k, v) => localStorage.setItem('kitchen.' + k, JSON.stringify(v));
const KEYS = { items: ['id'], dishes: ['id'], plan: ['day', 'meal'], list: ['item_id'], pins: ['dish_id'] };
export const db = get('data', { items: [], dishes: [], plan: [], list: [], pins: [] });
db.pins ??= []; // saved by a version that had no pins
export const wipe = () => { for (const k of ['data', 'queue', 'role']) localStorage.removeItem('kitchen.' + k); };
export const role = { get: () => get('role', ''), set: v => set('role', v) };
const match = (t, a, b) => KEYS[t].every(k => a[k] === b[k]);
function apply(op) {
  const i = db[op.t].findIndex(x => match(op.t, x, op.row));
  if (op.gone) { if (i >= 0) db[op.t].splice(i, 1); } else if (i >= 0) db[op.t][i] = op.row; else db[op.t].push(op.row);
}
const queue = () => get('queue', []);
const change = op => { apply(op); set('data', db); set('queue', [...queue().filter(q => !(q.t === op.t && match(q.t, q.row, op.row))), op]); };
export const put = (t, row) => change({ t, row });
export const drop = (t, row) => change({ t, row, gone: true });

let running = null;
// Sends what is waiting, then reads. some: only the list and the plan, for the regular check.
// Gives { lost: true } when the server refused a change for good.
export const sync = some => running ??= run(some).finally(() => { running = null; });
async function run(some) {
  let lost = false;
  for (let q; (q = queue()).length;) {
    // New foods go before the list and dishes that mention them.
    const op = q.find(o => o.t === 'items' && !o.gone) || q.find(o => o.t === 'dishes' && !o.gone) || q[0], sent = JSON.stringify(op);
    try {
      if (op.gone) await load(`kitchen_${op.t}?` + KEYS[op.t].map(k => `${k}=eq.${op.row[k]}`).join('&'), { method: 'DELETE' });
      else await load('kitchen_' + op.t, { method: 'POST', prefer: 'resolution=merge-duplicates', body: op.t === 'pins' ? { dish_id: op.row.dish_id } : op.row });
    } catch (e) { if (![400, 409, 422].includes(e.status)) throw e; lost = true; }
    set('queue', queue().filter(o => JSON.stringify(o) !== sent));
  }
  const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const want = { list: '', plan: '&day=gte.' + since, ...(!some && { items: '', dishes: '', pins: '' }) };
  const got = await Promise.all(Object.entries(want).map(async ([t, f]) => [t, await load(`kitchen_${t}?select=*${f}`)]));
  for (const [t, rows] of got) db[t] = rows;
  for (const op of queue()) apply(op); // changed while reading
  set('data', db);
  if (queue().length) { const again = await run(true); lost ||= again.lost; } // changed while reading: send it now
  return { lost };
}
