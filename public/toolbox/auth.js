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
  if (s) await call('logout?scope=local', {}, s.access).catch(() => {});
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
