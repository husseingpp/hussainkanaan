import { user, load, startSso, finishSso, signOut } from '../toolbox/auth.js';
import '../toolbox/fresh.js';
import { t, lang, setLang, name, section, SECTIONS, same, finds, plain } from './text.js';
import { db, put, drop, sync, wipe, role } from './data.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const btn = (cls, act, ...kids) => { const b = el('button', cls, ...kids); b.type = 'button'; b.onclick = act; return b; };
const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
const TICK = '<path d="m5 12.500 4.500 4.500L19 7.500"/>';
const box = (on, cls, act, ...kids) => { const b = btn(cls + (on ? ' on' : ''), act, el('span', 'box', icon(TICK)), ...kids); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', !!on); return b; };
const press = (b, on) => { b.setAttribute('aria-pressed', !!on); return b; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = n => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
const MEALS = ['breakfast', 'lunch', 'dinner'], KINDS = [...MEALS, 'mezze', 'sweet'];
const HEART = '<path d="M12 20.500C5 15.800 3 12.600 3 9a4.700 4.700 0 0 1 9-2 4.700 4.700 0 0 1 9 2c0 3.600-2 6.800-9 11.500z"/>';
const isPinned = id => db.pins.some(p => p.dish_id === id);
const pin = d => { const on = isPinned(d.id); (on ? drop : put)('pins', { dish_id: d.id }); tell(t(on ? 'unpinned' : 'pinned', { x: name(d) })); go(true); };
const item = id => db.items.find(i => i.id === id), dish = id => db.dishes.find(d => d.id === id);
const planOf = (day, meal) => dish(db.plan.find(p => p.day === day && p.meal === meal)?.dish_id);
const byName = (a, b) => name(a).localeCompare(name(b), lang);
let tab = 'eat', h = new Date().getHours(), meal = h < 10 ? 'breakfast' : h < 16 ? 'lunch' : 'dinner', picks = [], seen = new Set(), who = role.get(), away = false;
const filters = { quick: false, noMeat: false, have: false };
const tell = x => { $('told').textContent = x || (away ? t('offline') : ''); $('told').hidden = !$('told').textContent; };
const saved = () => { draw(); go(true); };

// ---------- what to eat ----------
const missing = d => d.items.map(item).filter(i => i && !i.at_home);
const allowed = d => !d.items.some(i => item(i)?.avoid);
const recent = () => { const from = plus(-4), to = plus(3); return new Set(db.plan.filter(p => p.day >= from && p.day <= to).map(p => p.dish_id)); };
function ideas(m, not = new Set(), f = {}) {
  const old = recent(), fits = db.dishes.filter(d => d.meals.includes(m) && allowed(d) && (!f.quick || d.quick) && (!f.noMeat || !d.meat));
  const fresh = fits.filter(d => !old.has(d.id)), pool = (fresh.length >= 3 ? fresh : fits).filter(d => !not.has(d.id));
  const mixed = pool.map(d => [f.have ? missing(d).length : 0, Math.random(), d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return mixed.map(x => x[2]);
}
function suggest(more) {
  if (more) for (const id of picks) seen.add(id); else seen = new Set();
  let got = ideas(meal, seen, filters);
  if (!got.length && seen.size) { seen = new Set(); got = ideas(meal, seen, filters); } // been through them all: start again
  picks = got.slice(0, 3).map(d => d.id);
}
const need = d => { const m = missing(d).length; return m ? `${t('missing')}: ${m}` : t('haveAll'); };
const card = d => btn('card', () => openDish(d.id), el('h3', '', name(d)), el('p', '', [d.quick && t('quick'), need(d)].filter(Boolean).join(' · ')));
function toList(ids) {
  let n = 0;
  for (const id of new Set(ids)) { const i = item(id); if (!i || i.at_home || db.list.some(l => l.item_id === id && !l.done)) continue; put('list', { item_id: id, qty: '', done: false }); n++; }
  tell(n ? t('added', { n }) : t('nothingToAdd'));
}

// ---------- drawing ----------
function draw() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = t('app');
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll('[data-p]')) e.placeholder = e.ariaLabel = t(e.dataset.p);
  for (const e of document.querySelectorAll('[data-l]')) e.ariaLabel = t(e.dataset.l);
  $('lang').textContent = t('other'); $('lang').lang = lang === 'ar' ? 'en' : 'ar';
  const u = user(), inside = !!u && (who === 'owner' || who === 'member');
  $('welcome').hidden = !!u; $('denied').hidden = !u || who !== 'none'; $('app').hidden = $('tabs').hidden = $('gear').hidden = !inside; $('mail').textContent = u?.email || '';
  if (!inside) return;
  $('tabs').replaceChildren(...[['eat', '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2 10h20M9 6.500h6M12 6.500V4"/>'], ['week', '<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>'], ['list', '<path d="M3 4h2l2.500 11h10l2.500-8H6"/><circle cx="9" cy="19.500" r="1.300"/><circle cx="16" cy="19.500" r="1.300"/>']]
    .map(([k, d]) => { const n = k === 'list' ? db.list.filter(l => !l.done).length : 0, b = btn('', () => { tab = k; tell(''); draw(); scrollTo(0, 0); }, icon(d), t(k) + (n ? ` (${n})` : '')); if (k === tab) b.setAttribute('aria-current', 'page'); b.dataset.tab = k; return b; }));
  for (const k of ['eat', 'week', 'list']) $('t-' + k).hidden = k !== tab;

  $('meals').replaceChildren(...MEALS.map(m => press(btn('', () => { meal = m; suggest(); draw(); }, t(m)), m === meal)));
  $('filters').replaceChildren(...Object.keys(filters).map(f => press(btn('', () => { filters[f] = !filters[f]; suggest(); draw(); }, t(f)), filters[f])));
  picks = picks.filter(id => dish(id) && allowed(dish(id))); if (!picks.length) suggest();
  const now = planOf(plus(0), meal);
  $('now').replaceChildren(...(now ? [btn('card', () => openDish(now.id), el('p', '', t('chosen')), el('h3', '', name(now)), el('p', '', need(now)))] : []));
  $('picks').replaceChildren(...(picks.length ? picks.map(id => card(dish(id))) : [el('p', 'card', t('none'))])); $('more').hidden = !picks.length;

  const mine = db.pins.map(p => dish(p.dish_id)).filter(Boolean).sort(byName);
  $('mine').replaceChildren(el('h3', 'sec', t('mine')), ...(mine.length ? [] : [el('p', 'hint', t('pinEmpty'))]), el('div', 'chips', ...mine.slice(0, 8).map(d => btn('', () => openDish(d.id), name(d))),
    ...(mine.length > 8 ? [btn('', () => chooser(t('mine'), () => db.dishes.filter(d => isPinned(d.id)), d => openDish(d.id), { hearts: true }), `${t('seeAll')} (${mine.length})`)] : []),
    btn('plus', () => chooser(t('pinMore'), () => db.dishes, d => openDish(d.id), { hearts: true, kinds: true, extra: [el('p', '', t('pinHelp'))] }), '+ ' + t('pinMore'))));

  $('days').replaceChildren(...[...Array(7).keys()].map(n => {
    const day = plus(n), d = new Date(day + 'T12:00'), title = n < 2 ? t(n ? 'tomorrow' : 'today') : d.toLocaleDateString(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en', { weekday: 'long', day: 'numeric', month: 'long' });
    return el('div', 'card dayc', el('h3', '', title), ...MEALS.map(m => { const x = planOf(day, m); return btn('slot', () => pickFor(day, m, title), el('small', '', t(m)), el('span', x ? '' : 'no', x ? name(x) : t('choose'))); }));
  }));

  const rows = db.list.map(l => ({ l, i: item(l.item_id) })).filter(r => r.i), open = rows.filter(r => !r.l.done), done = rows.filter(r => r.l.done);
  const line = ({ l, i }) => el('div', 'li', box(l.done, 'tick', () => { put('list', { ...l, done: !l.done }); saved(); }, el('span', l.done ? 'done' : '', name(i))), btn('qty', () => openLine(l, i), l.qty || t('qty')));
  const group = (title, list) => [el('h3', 'sec', title), el('div', 'rows', ...list.sort((a, b) => byName(a.i, b.i)).map(line))];
  $('rows').replaceChildren(...(rows.length ? [] : [el('div', 'card', el('h3', '', t('empty')), el('p', '', t('emptyText')))]), ...SECTIONS.flatMap(s => { const g = open.filter(r => r.i.section === s); return g.length ? group(section(s), g) : []; }), ...(done.length ? group(t('bought'), done) : []));
  $('clear').hidden = !done.length; $('share').hidden = !open.length;
  const usual = db.items.filter(i => i.usual && !db.list.some(l => l.item_id === i.id)).sort(byName);
  $('usual').replaceChildren(...(usual.length ? [el('h3', 'sec', t('usual')), el('div', 'chips', ...usual.map(i => btn('', () => { put('list', { item_id: i.id, qty: '', done: false }); saved(); }, '+ ' + name(i))))] : []));
  $('known').replaceChildren(...db.items.map(i => { const o = el('option'); o.value = name(i); return o; }));
}

// ---------- dialogs ----------
let redraw = null;
const show = make => { redraw = () => { const y = $('d').scrollTop; $('dc').replaceChildren(...make()); $('d').scrollTop = y; }; redraw(); if (!$('d').open) $('d').showModal(); $('d').scrollTop = 0; };
const shut = () => $('d').close();
$('d').onclose = () => { redraw = null; $('dc').replaceChildren(); draw(); };
const sure = (label, act) => { let at = 0; const b = btn('wide danger', () => { if (Date.now() - at < 4000) return act(); at = Date.now(); b.textContent = t('sure'); setTimeout(() => { b.textContent = label; }, 4000); }, label); return b; };
// Finds a food by name in either language, or makes it.
function food(text) {
  const n = text.trim().replace(/\s+/g, ' '); if (!n) return null;
  let i = db.items.find(x => same(x, n));
  if (!i) { const arabic = /[\u0600-\u06ff]/.test(n); i = { id: crypto.randomUUID(), ar: arabic ? n : '', en: arabic ? '' : n, section: 'other', usual: false, at_home: false, avoid: false }; put('items', i); }
  return i;
}
function openDish(id) {
  show(() => {
    const d = dish(id); if (!d) return [btn('wide', shut, t('close'))];
    return [el('h2', '', name(d)), el('p', '', [...d.meals.map(m => t(m)), d.quick && t('quick')].filter(Boolean).join(' · ')),
      // Mezze and sweets alone are not a meal, so they do not replace one in the plan.
      ...(d.meals.some(m => MEALS.includes(m)) ? [btn('go wide', () => { const m = d.meals.includes(meal) ? meal : MEALS.find(m => d.meals.includes(m)); put('plan', { day: plus(0), meal: m, dish_id: id }); tell(t('planned', { x: name(d) })); shut(); go(true); }, t('cook'))] : []),
      btn('wide pinb', () => { pin(d); redraw(); }, icon(HEART), t(isPinned(id) ? 'unpin' : 'pin')),
      ...(missing(d).length ? [btn('wide', () => { toList(d.items); shut(); go(true); }, t('addMissing'))] : []),
      el('h3', 'sec', t('ingredients')), el('p', '', t('tapHave')),
      el('div', 'rows', ...d.items.map(item).filter(Boolean).map(i => el('div', 'li', box(i.at_home, 'tick', () => { put('items', { ...i, at_home: !i.at_home }); redraw(); go(true); }, name(i))))),
      el('div', 'two', btn('', () => editDish(d), t('edit')), btn('', shut, t('close')))];
  });
}
function chooser(title, list, act, { extra = [], hearts, kinds } = {}) {
  let q = '', kind = ''; const out = el('div');
  const heart = d => { const on = isPinned(d.id), b = press(btn('heart', () => { pin(d); fill(); }, icon(HEART)), on); b.ariaLabel = `${t('pin')}: ${name(d)}`; return b; };
  const fill = () => out.replaceChildren(...list().filter(d => finds(d, q) && (!kind || d.meals.includes(kind))).sort(byName).map(d => { const b = card(d); b.onclick = () => act(d); return hearts ? el('div', 'pair', b, heart(d)) : b; }));
  show(() => { const s = el('input'); s.type = 'search'; s.placeholder = s.ariaLabel = t('search'); s.value = q; s.oninput = () => { q = s.value; fill(); }; fill(); return [el('h2', '', title), ...extra, el('div', 'field', s), ...(kinds ? [el('div', 'chips', ...['', ...KINDS].map(k => press(btn('', () => { kind = k; redraw(); }, t(k || 'any')), k === kind)))] : []), out, btn('wide', shut, t('close'))]; });
}
const pickFor = (day, m, title) => chooser(`${title}: ${t(m)}`, () => db.dishes.filter(d => d.meals.includes(m) && allowed(d)), d => { put('plan', { day, meal: m, dish_id: d.id }); shut(); go(true); },
  { hearts: false, extra: planOf(day, m) ? [btn('wide', () => openDish(planOf(day, m).id), name(planOf(day, m))), btn('wide danger', () => { drop('plan', { day, meal: m }); shut(); go(true); }, t('remove'))] : [] });
function editDish(d) {
  const x = d ? { ...d, meals: [...d.meals], items: [...d.items] } : { id: crypto.randomUUID(), ar: '', en: '', meals: [meal], quick: false, meat: false, items: [] };
  let title = name(x), typed = '', wrong = '';
  show(() => {
    const n = el('input'); n.maxLength = 80; n.value = title; n.oninput = () => { title = n.value; }; n.id = 'dn';
    const g = el('input'); g.setAttribute('list', 'known'); g.maxLength = 60; g.value = typed; g.placeholder = g.ariaLabel = t('addIng'); g.oninput = () => { typed = g.value; }; g.id = 'di';
    const addIng = () => { const i = food(typed); typed = ''; if (i && !x.items.includes(i.id)) x.items.push(i.id); redraw(); $('di').focus(); };
    g.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addIng(); } };
    return [el('h2', '', t(d ? 'editDish' : 'newDish')), el('label', 'field', t('dishName'), n), el('p', 'field', t('when')),
      el('div', 'chips', ...KINDS.map(m => press(btn('', () => { x.meals = x.meals.includes(m) ? x.meals.filter(y => y !== m) : [...x.meals, m]; redraw(); }, t(m)), x.meals.includes(m)))),
      box(x.quick, 'check', () => { x.quick = !x.quick; redraw(); }, t('isQuick')), box(x.meat, 'check', () => { x.meat = !x.meat; redraw(); }, t('isMeat')),
      el('p', 'field', t('ingredients')), el('div', 'addrow', g, btn('go', addIng, t('add'))),
      el('div', 'chips', ...x.items.map(item).filter(Boolean).map(i => { const b = btn('', () => { x.items = x.items.filter(y => y !== i.id); redraw(); }, name(i) + ' ✕'); b.ariaLabel = `${t('remove')}: ${name(i)}`; return b; })),
      el('p', 'err', wrong),
      btn('go wide', () => {
        if (typed.trim()) { const i = food(typed); typed = ''; if (i && !x.items.includes(i.id)) x.items.push(i.id); }
        const v = title.trim().replace(/\s+/g, ' '); wrong = !v ? t('needName') : !x.meals.length ? t('needMeal') : ''; if (wrong) return redraw();
        // Only a changed name is written, so the other language keeps its own.
        if (v !== name(x)) { const arabic = /[\u0600-\u06ff]/.test(v); if (!d) { x.ar = arabic ? v : ''; x.en = arabic ? '' : v; } else if (lang === 'ar' ? x.ar : !x.en) x.ar = v; else x.en = v; }
        put('dishes', x); shut(); go(true);
      }, t('save')), btn('wide', shut, t('cancel')), ...(d ? [sure(t('del'), () => { for (const p of db.plan.filter(p => p.dish_id === d.id)) drop('plan', p); if (isPinned(d.id)) drop('pins', { dish_id: d.id }); drop('dishes', d); shut(); go(true); })] : [])];
  });
}
function openLine(l, i) {
  let q = l.qty, s = i.section, us = i.usual;
  show(() => {
    const n = el('input'); n.maxLength = 40; n.value = q; n.placeholder = t('qtyHint'); n.oninput = () => { q = n.value; }; n.id = 'lq';
    const c = el('select', '', ...SECTIONS.map(k => { const o = el('option', '', section(k)); o.value = k; return o; })); c.value = s; c.onchange = () => { s = c.value; };
    return [el('h2', '', name(i)), el('label', 'field', t('qty'), n), el('label', 'field', t('section'), c), box(us, 'check', () => { us = !us; redraw(); }, t('isUsual')),
      btn('go wide', () => { put('list', { ...l, qty: q.trim() }); if (s !== i.section || us !== i.usual) put('items', { ...i, section: s, usual: us }); shut(); go(true); }, t('save')),
      btn('wide danger', () => { drop('list', l); shut(); go(true); }, t('remove')), btn('wide', shut, t('cancel'))];
  });
}
function openSettings() {
  let people = [], typed = '', av = '', wrong = '';
  const read = async () => { people = await load('kitchen_people?select=email,user_id&order=added_at'); };
  const act = async work => { wrong = ''; try { await work(); await read(); } catch (e) { wrong = e.status === 400 ? t('badMail') : t('needNet'); } redraw?.(); };
  show(() => {
    const a = el('input'); a.setAttribute('list', 'known'); a.value = av; a.placeholder = a.ariaLabel = t('addIng'); a.oninput = () => { av = a.value; }; a.id = 'av';
    const m = el('input'); m.type = 'email'; m.dir = 'ltr'; m.value = typed; m.placeholder = 'name@gmail.com'; m.ariaLabel = t('gmail'); m.oninput = () => { typed = m.value; }; m.id = 'pm';
    return [el('h2', '', t('settings')), el('h3', 'sec', t('avoid')), el('p', '', t('avoidText')),
      el('div', 'addrow', a, btn('go', () => { const i = food(av); av = ''; if (i) put('items', { ...i, avoid: true }); redraw(); go(true); }, t('add'))),
      el('div', 'chips', ...db.items.filter(i => i.avoid).sort(byName).map(i => { const b = btn('', () => { put('items', { ...i, avoid: false }); redraw(); go(true); }, name(i) + ' ✕'); b.ariaLabel = `${t('remove')}: ${name(i)}`; return b; })),
      ...(who === 'owner' ? [el('h3', 'sec', t('people')), el('p', '', t('peopleText')),
        el('div', 'addrow', m, btn('go', () => act(async () => { const e = typed.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw { status: 400 }; await load('kitchen_people', { method: 'POST', prefer: 'resolution=ignore-duplicates', body: { email: e } }); typed = ''; }), t('add'))),
        el('p', 'err', wrong), ...people.map(p => { const e = el('span', '', p.email, el('small', '', t(p.user_id ? 'joined' : 'waiting'))); e.dir = 'auto'; return el('div', 'person', e, btn('danger', () => act(() => load('kitchen_people?email=eq.' + encodeURIComponent(p.email), { method: 'DELETE' })), t('remove'))); })] : []),
      ...(who === 'member' ? [btn('wide danger', leave, t('signOut'))] : []), btn('wide', shut, t('close'))];
  });
  if (who === 'owner') act(async () => {});
}

// ---------- actions ----------
$('lang').onclick = () => { setLang(lang === 'ar' ? 'en' : 'ar'); tell(''); draw(); redraw?.(); };
$('gear').onclick = openSettings; $('more').onclick = () => { suggest(true); draw(); $('meals').scrollIntoView({ block: 'center' }); };
$('all').onclick = () => chooser(t('all'), () => db.dishes, d => openDish(d.id), { hearts: true, kinds: true }); $('newdish').onclick = () => editDish(null);
$('fill').onclick = () => {
  const used = new Set(db.plan.filter(p => p.day >= plus(0) && p.day <= plus(6)).map(p => p.dish_id));
  for (let n = 0; n < 7; n++) { if (planOf(plus(n), 'lunch')) continue; const d = ideas('lunch', used)[0]; if (!d) break; used.add(d.id); put('plan', { day: plus(n), meal: 'lunch', dish_id: d.id }); }
  tell(t('filled')); saved();
};
$('weekshop').onclick = () => { toList(db.plan.filter(p => p.day >= plus(0) && p.day <= plus(6)).flatMap(p => dish(p.dish_id)?.items || [])); saved(); };
$('addf').onsubmit = e => {
  e.preventDefault(); const i = food($('what').value); $('what').value = ''; if (!i) return;
  const old = db.list.find(l => l.item_id === i.id); if (i.at_home) put('items', { ...i, at_home: false });
  put('list', { item_id: i.id, qty: old && !old.done ? old.qty : '', done: false }); saved(); $('what').focus();
};
$('clear').onclick = () => { for (const l of db.list.filter(l => l.done)) { const i = item(l.item_id); if (i && !i.at_home) put('items', { ...i, at_home: true }); drop('list', l); } saved(); };
$('share').onclick = async () => {
  const text = SECTIONS.flatMap(s => db.list.filter(l => !l.done && item(l.item_id)?.section === s).map(l => '- ' + name(item(l.item_id)) + (l.qty ? ` (${l.qty})` : ''))).join('\n');
  try { if (navigator.share) await navigator.share({ text }); else await navigator.clipboard.writeText(text); } catch { /* closed without sending */ }
};
async function leave() { if ($('d').open) shut(); wipe(); for (const k in db) db[k] = []; who = ''; await signOut(); draw(); }
$('leave').onclick = leave; $('retry').onclick = () => start();
$('google').onclick = () => startSso('google', '', new URL('./', location.href).href).catch(() => tell(t('needNet')));
let offer; addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('install').hidden = false; }); addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = async () => { $('install').hidden = true; await offer?.prompt(); offer = null; };

// ---------- start and sync ----------
async function go(some) {
  if (!user() || !who || who === 'none') return;
  try { const r = await sync(some); if (away) { away = false; tell(''); } if (r.lost) tell(t('failed')); }
  catch (e) { if (e.signedOut) { who = ''; draw(); return; } away = true; tell(''); }
  const typing = document.activeElement?.matches('input,select');
  if (!$('d').open || !typing) { if ($('d').open) redraw?.(); draw(); }
}
async function start() {
  if (user()) {
    try { who = await load('rpc/kitchen_join', { method: 'POST', body: {} }); role.set(who); if (who === 'none') { wipe(); role.set(who); } }
    catch (e) { if (e.signedOut) who = ''; else { away = true; tell(''); } }
  }
  draw(); await go();
}
try { await finishSso(); } catch { tell(t('signFail')); }
draw(); start();
setInterval(() => { if (!document.hidden) go(true); }, 20e3);
addEventListener('online', () => go()); document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
