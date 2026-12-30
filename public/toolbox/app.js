import { tools } from './tools.js';
import { user, signIn, signOut, providers, startSso, finishSso } from './auth.js';
import { turnOff } from './push.js';
import './fresh.js';
const $ = id => document.getElementById(id);
const ICONS = {
  photos: '<rect x="7" y="3" width="14" height="14" rx="2.5"/><path d="M17 21H5.5A2.5 2.5 0 0 1 3 18.500V7"/><path d="m7.500 14.500 4-4.500 3 3 2-2 4 4"/>',
  pulse: '<path d="M2 12h4.500l3-8 5 16 3-8H22"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16.500 14h.01"/>',
  pot: '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M2 10h20M9 6.500h6M12 6.500V4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.500"/><path d="M8 11V7.500a4 4 0 0 1 8 0V11"/>',
};
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
let next = null; // the tool to open after signing in

function draw() {
  const u = user();
  $('account').textContent = u ? 'Account' : 'Sign in';
  $('tiles').replaceChildren(...tools.map(t => {
    const a = document.createElement('a'), locked = t.private && !u;
    a.className = 'tile ' + t.id; a.href = t.href;
    a.innerHTML = `<span class="ic">${svg(t.icon)}</span><span class="tx"><b></b><small></small></span>${locked ? `<span class="lock">${svg('lock')}<span class="sr">Needs sign in</span></span>` : ''}`;
    a.querySelector('b').textContent = t.name;
    a.querySelector('small').textContent = t.soon ? t.about + '. Not connected yet.' : t.about;
    if (locked) a.onclick = e => { e.preventDefault(); ask(t); };
    return a;
  }));
}
function ask(tool, message = '') {
  next = tool || null; $('le').textContent = message;
  if (!$('login').open) $('login').showModal();
  showSso();
}
// A button for each provider that is switched on in Supabase; none until then.
async function showSso() {
  const on = await providers().catch(() => []);
  $('sso').replaceChildren(...on.map(p => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Continue with ' + { google: 'Google', github: 'GitHub' }[p];
    b.onclick = () => startSso(p, next?.id);
    return b;
  }));
  $('sso').hidden = !on.length;
}

$('account').onclick = () => {
  const u = user();
  if (!u) return ask();
  $('who').textContent = u.email || 'You are signed in on this device.'; $('me').showModal();
};
$('lc').onclick = () => $('login').close();
$('mc').onclick = () => $('me').close();
$('login').onclose = () => { $('password').value = ''; };
$('lf').onsubmit = async e => {
  e.preventDefault();
  $('lb').disabled = true; $('lb').textContent = 'Signing in…'; $('le').textContent = '';
  try {
    await signIn($('email').value.trim(), $('password').value);
    const go = $('login').open && next;
    $('login').close(); draw();
    if (go) location.href = go.href;
  } catch (err) { $('le').textContent = err.message; }
  $('lb').disabled = false; $('lb').textContent = 'Sign in';
};
$('out').onclick = async () => {
  $('out').disabled = true;
  await turnOff().catch(() => {}); // a signed-out phone should not keep getting private alerts
  const done = signOut(); $('out').disabled = false; $('me').close(); draw(); await done;
};

const net = () => { $('offline').hidden = navigator.onLine; };
addEventListener('online', net); addEventListener('offline', net); net();
addEventListener('storage', draw);
addEventListener('pageshow', e => { if (e.persisted) draw(); });

// Chrome offers installation through this event; the button appears only when it can work.
let offer;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = async () => { $('install').hidden = true; await offer?.prompt(); offer = null; };

draw();
try {
  const done = await finishSso();
  if (done) {
    draw();
    const t = tools.find(x => x.id === done.toolId);
    if (done.back) location.replace(done.back);
    else if (t) location.replace(t.href);
  }
} catch (e) { ask(null, e.message); }
const back = location.hash.match(/^#login=([\w-]+)$/);
if (back) {
  history.replaceState(null, '', location.pathname);
  const t = tools.find(x => x.id === back[1]);
  if (t && !user()) ask(t);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
