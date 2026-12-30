// Login for private tools. The key below is the public one, meant to be in web pages.
// It gives no access by itself: private tables must have row level security.
const URL_ = 'https://vbywhzomcwfowueqehrm.supabase.co';
const KEY = 'sb_publishable_XSTanUwsH8am_4KqOAmdAQ_AvUnxjMF';
const SLOT = 'toolbox.session';

const read = () => { try { return JSON.parse(localStorage.getItem(SLOT)); } catch { return null; } };
const save = d => {
  const s = { access: d.access_token, refresh: d.refresh_token, email: d.user?.email || '', until: Date.now() + d.expires_in * 1000 };
  localStorage.setItem(SLOT, JSON.stringify(s));
  return s;
};
async function call(path, body, token) {
  let r;
  try {
    r = await fetch(URL_ + '/auth/v1/' + path, { method: 'POST', body: JSON.stringify(body || {}),
      headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) } });
  } catch { throw Object.assign(new Error('No connection. Check the internet and try again.'), { offline: true }); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.msg || 'Something went wrong. Try again.'), { status: r.status, code: d.error_code });
  return d;
}

export const user = () => read();

export async function signIn(email, password) {
  try { return save(await call('token?grant_type=password', { email, password })); }
  catch (e) {
    if (e.code === 'invalid_credentials') e.message = 'Wrong email or password.';
    if (e.status === 429) e.message = 'Too many tries. Wait a minute, then try again.';
    throw e;
  }
}

export async function signOut() {
  const s = read();
  localStorage.removeItem(SLOT);
  // Saved copies go too. Entries still waiting to be sent stay, so they are not lost.
  for (const k of Object.keys(localStorage)) if (k.startsWith('toolbox.expenses.month.')) localStorage.removeItem(k);
  if (s) await call('logout?scope=local', {}, s.access).catch(() => {});
}

// ---------- sign in with Google or GitHub ----------
const PENDING = 'toolbox.sso';
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

// Which of them are switched on in Supabase.
export async function providers() {
  const r = await fetch(URL_ + '/auth/v1/settings', { headers: { apikey: KEY } });
  const on = r.ok ? (await r.json()).external : {};
  return ['google', 'github'].filter(p => on[p]);
}

// back: the page to return to, for an app outside this folder (Kitchen). Its address must be allowed in Supabase;
// if it is not, Supabase returns to Toolbox, which passes the person on.
export async function startSso(provider, toolId, back) {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem(PENDING, JSON.stringify({ verifier, toolId: toolId || '', back: back || '' }));
  location.href = URL_ + '/auth/v1/authorize?' + new URLSearchParams({ provider,
    redirect_to: back || new URL('./', import.meta.url).href, code_challenge: challenge, code_challenge_method: 's256' });
}

// On return from the provider. Gives null when this is a normal visit, else { toolId } or throws.
export async function finishSso() {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  const code = q.get('code'), error = q.get('error_description') || h.get('error_description') || q.get('error') || h.get('error');
  if (!code && !error) return null;
  history.replaceState(null, '', location.pathname);
  let p = null;
  try { p = JSON.parse(localStorage.getItem(PENDING)); } catch { /* treated as missing */ }
  localStorage.removeItem(PENDING);
  if (error) throw new Error(/signups? not allowed/i.test(error) ? 'This account is not allowed to use Toolbox.' : 'Sign in did not finish: ' + error);
  if (!p?.verifier) throw new Error('Sign in did not finish. Try again.');
  save(await call('token?grant_type=pkce', { auth_code: code, code_verifier: p.verifier }));
  return { toolId: p.toolId, back: p.back && new URL(p.back).origin === location.origin ? p.back : '' };
}

// Reads or changes a private table, for example load('monitor_latest?select=data').
export async function load(query, { method = 'GET', body, prefer } = {}) {
  const t = await token();
  if (!t) throw Object.assign(new Error('Signed out.'), { signedOut: true });
  let r;
  try {
    r = await fetch(URL_ + '/rest/v1/' + query, { method, body: body && JSON.stringify(body),
      headers: { apikey: KEY, Authorization: 'Bearer ' + t, ...(body && { 'Content-Type': 'application/json' }), ...(prefer && { Prefer: prefer }) } });
  }
  catch { throw Object.assign(new Error('No connection. Check the internet and try again.'), { offline: true }); }
  if (!r.ok) throw Object.assign(new Error(method === 'GET' ? 'Could not load the data. Try again.' : 'Could not save. Try again.'), { status: r.status });
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

// A valid access token, or null when signed out. Throws when offline and the token needs renewing.
// The lock stops two open pages from renewing with the same one-time refresh token.
export async function token() {
  const fresh = s => s && s.until - Date.now() > 60000;
  let s = read();
  if (!s || fresh(s)) return s?.access || null;
  const renew = async () => {
    s = read();
    if (!s || fresh(s)) return s?.access || null;
    try { return save(await call('token?grant_type=refresh_token', { refresh_token: s.refresh })).access; }
    catch (e) {
      if (e.status === 400 || e.status === 401 || e.status === 403) { localStorage.removeItem(SLOT); return null; }
      throw e;
    }
  };
  return navigator.locks ? navigator.locks.request(SLOT, renew) : renew();
}

// Call first in every private tool page. Sends signed-out visitors to the login, then back.
// This only decides what the page shows; the data itself is protected in Supabase.
export async function requireLogin(id) {
  const t = await token();
  if (t) return t;
  location.replace(new URL('./#login=' + id, import.meta.url));
  return new Promise(() => {});
}
