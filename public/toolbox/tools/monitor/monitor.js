import { requireLogin, load } from '../../auth.js';
import { setup } from './alerts.js';
import '../../fresh.js';
const $ = id => document.getElementById(id);
const GB = 1024 ** 3, DAY = 864e5, STALE = 3 * 60e3;
let limitGb = null, last = null, points = [], pointsAt = 0;

// Everything from the server goes in as text, never as HTML.
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const size = b => b >= 1000 * GB ? (b / GB / 1024).toFixed(1) + ' TB' : (b / GB).toFixed(b < 100 * GB ? 1 : 0) + ' GB';
const pct = v => Math.round(v) + '%';
function ago(ms) {
  const m = Math.floor(ms / 60e3), h = Math.floor(m / 60), d = Math.floor(h / 24);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : h < 48 ? h + ' h ago' : d + ' days ago';
}
function meter(name, value, note, full) {
  const fill = el('i'), m = el('div', value >= 90 ? 'bar hot' : 'bar', fill);
  fill.style.width = value + '%';
  m.setAttribute('role', 'meter'); m.ariaLabel = name; m.ariaValueMin = 0; m.ariaValueMax = 100; m.ariaValueNow = Math.round(value); m.ariaValueText = note;
  return el('div', 'm', el('div', '', el('span', '', name), el('span', value >= 90 ? 'full' : '', note + (value >= 90 && full ? ', ' + full : ''))), m);
}
const facts = list => list.filter(f => f[1] != null).map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v)));

function draw() {
  if (!last) return;
  const { data, at } = last, age = Date.now() - at, stale = age > STALE, n = { ...data.net };
  if (limitGb) n.limit = limitGb * GB;
  $('page').hidden = false; $('page').className = stale ? 'stale' : '';
  $('state').className = stale ? 'state off' : 'state';
  $('st').textContent = stale ? `Not reporting. Last update ${ago(age)}` : `Live. Updated ${ago(age)}`;

  $('net').hidden = n.used == null && n.ping == null;
  $('op').textContent = [n.operator, n.type].filter(Boolean).join(' ');
  $('used').hidden = $('usedNote').hidden = n.used == null;
  if (n.used != null) {
    $('used').textContent = size(n.used);
    $('usedNote').textContent = 'used this month' + (n.limit ? '' : '. Set your data limit under Alerts to see what is left.');
  }
  $('plan').replaceChildren(...(n.limit && n.used != null ? [meter('Plan', Math.min(100, n.used / n.limit * 100),
    n.used < n.limit ? `${size(n.limit - n.used)} left of ${size(n.limit)}` : `${size(n.used - n.limit)} over ${size(n.limit)}`)] : []));
  $('nf').replaceChildren(...facts([['Today', n.today != null ? size(n.today) : null], ['Ping', n.ping != null ? Math.round(n.ping) + ' ms' : null],
    ['Lost', n.loss ? pct(n.loss) : null], ['On the network', data.lan_count ? data.lan_count + ' devices' : null]]));

  $('devices').replaceChildren(...(data.devices || []).map(d => {
    const on = d.online && !stale, c = el('section', 'card'), h = el('h2', '', el('span', on ? 'dot' : 'dot off'), d.name);
    h.append(el('small', '', on ? 'Online' : 'Seen ' + ago(Date.now() - d.seen * 1000)));
    c.append(h);
    if (d.cpu != null) c.append(meter('CPU', d.cpu, pct(d.cpu)));
    if (d.mem != null) c.append(meter('Memory', d.mem, d.mem_total ? `${size(d.mem_used)} of ${size(d.mem_total)}` : pct(d.mem)));
    for (const k of d.disks || []) if (k.total) c.append(meter('Disk ' + k.name.replace(/\\$/, ''), k.used / k.total * 100, `${size(k.total - k.used)} free of ${size(k.total)}`, 'nearly full'));
    const f = facts([['Battery', d.battery != null ? pct(d.battery) + (d.plugged ? ', charging' : '') : null], ['GPU', d.gpu != null ? pct(d.gpu) : null]]);
    if (f.length) c.append(el('dl', 'facts', ...f));
    return c;
  }));
}

// ---------- 24 hour chart ----------
const NS = 'http://www.w3.org/2000/svg', H = 190, L = 40, B = 24, T = 8;
const s = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; };
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
let pick = -1;
function chart() {
  $('hist').hidden = points.length < 2;
  if (points.length < 2) return;
  const plot = $('plot'), W = plot.clientWidth, end = Date.now(), start = end - DAY;
  const x = t => L + (t - start) / DAY * (W - L - 4), y = v => T + (100 - v) / 100 * (H - T - B);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
  for (const v of [0, 50, 100]) svg.append(s('line', { class: 'grid', x1: L, x2: W - 4, y1: y(v), y2: y(v) }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end' }, v + '%'));
  for (const h of [24, 16, 8, 0]) svg.append(s('text', { x: x(end - h * 36e5), y: H - 4, 'text-anchor': h === 24 ? 'start' : h ? 'middle' : 'end' }, h ? clock(end - h * 36e5) : 'Now'));
  for (const [key, cls] of [['mem', 'l2'], ['cpu', 'l1']]) {
    let d = '', prev = 0; // a gap means NetPulse was not running, so the line stops there
    for (const p of points) { if (p[key] == null) { prev = 0; continue; } d += `${p.t - prev > 15 * 60e3 ? 'M' : 'L'}${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`; prev = p.t; }
    svg.append(s('path', { class: cls, d }));
  }
  const cross = s('line', { id: 'cross', y1: T, y2: H - B, visibility: 'hidden' }), tip = el('div'); tip.id = 'tip'; tip.hidden = true;
  svg.append(cross); plot.replaceChildren(svg, tip);
  const show = i => {
    pick = i; const p = points[i]; tip.hidden = !p; cross.setAttribute('visibility', p ? 'visible' : 'hidden');
    if (!p) return;
    const px = x(p.t); cross.setAttribute('x1', px); cross.setAttribute('x2', px);
    const row = (c, v, name) => el('div', '', el('i', c), el('b', '', v == null ? 'no data' : pct(v)), el('span', '', ' ' + name));
    tip.replaceChildren(el('span', '', clock(p.t)), row('c1', p.cpu, 'CPU'), row('c2', p.mem, 'Memory'));
    tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, px < W / 2 ? px + 12 : px - tip.offsetWidth - 12)) + 'px';
  };
  plot.onpointermove = plot.onpointerdown = e => {
    const t = start + (e.clientX - plot.getBoundingClientRect().left - L) / (W - L - 4) * DAY;
    show(points.reduce((b, p, i) => Math.abs(p.t - t) < Math.abs(points[b].t - t) ? i : b, 0));
  };
  plot.onpointerleave = plot.onblur = () => show(-1);
  plot.onkeydown = e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); show(pick < 0 ? points.length - 1 : Math.max(0, Math.min(points.length - 1, pick + step))); }
  };
  const hours = new Map();
  for (const p of points) { const k = Math.floor(p.t / 36e5) * 36e5; hours.set(k, [...(hours.get(k) || []), p]); }
  const avg = (l, k) => { const v = l.map(p => p[k]).filter(n => n != null); return v.length ? pct(v.reduce((a, b) => a + b) / v.length) : '–'; };
  $('rows').replaceChildren(...[...hours].reverse().map(([t, l]) => el('tr', '', el('td', '', clock(t)), el('td', '', avg(l, 'cpu')), el('td', '', avg(l, 'mem')))));
}

async function refresh() {
  try {
    const [row] = await load('monitor_latest?select=data,received_at');
    if (row) {
      last = { data: row.data, at: Date.parse(row.received_at) };
      const own = (row.data.devices || []).find(d => d.hub); $('hn').textContent = own ? own.name : '';
      if (Date.now() - pointsAt > 5 * 60e3) {
        const since = new Date(Date.now() - DAY).toISOString();
        points = (await load(`monitor_history?select=at,cpu,mem&at=gte.${since}&order=at`)).map(p => ({ t: Date.parse(p.at), cpu: p.cpu, mem: p.mem }));
        pointsAt = Date.now();
      }
    } else {
      const owner = await load('toolbox_owner?select=id');
      $('et').textContent = owner.length ? 'Nothing received yet' : 'This account has no access yet';
      $('em').textContent = owner.length ? 'Start NetPulse on your laptop. The first update arrives within a minute.' : 'Monitor only opens for the owner of this Toolbox.';
    }
    $('empty').hidden = !!row; $('error').hidden = true;
  } catch (e) {
    if (e.signedOut) return requireLogin('monitor');
    $('error').textContent = e.message; $('error').hidden = false;
  }
  draw(); if (pick < 0) chart();
}
try {
  await requireLogin('monitor');
} catch (e) { $('error').textContent = e.message; $('error').hidden = false; }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
const useLimit = s => { limitGb = s?.data_limit_gb || null; draw(); };
await Promise.all([refresh(), setup(useLimit).then(useLimit).catch(() => {})]);
setInterval(() => { if (!document.hidden) refresh(); }, 30e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('resize', chart);
