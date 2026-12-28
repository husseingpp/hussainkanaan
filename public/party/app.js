const API = 'https://vbywhzomcwfowueqehrm.supabase.co/functions/v1/party';
const $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage[k] || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage[k] = v; } catch { } } };
let code = '', hostKey = '', isHost = false, photos = [], endsAt = 0, known = -1, timer;
const pageUrl = location.origin + location.pathname;

async function api(action, body = {}) {
  let r;
  try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, code, hostKey: hostKey || undefined, ...body }) }); }
  catch { throw new Error('No connection. Check the internet and try again.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong. Try again.'), { status: r.status });
  return d;
}
function screen(id) { for (const s of ['home', 'party', 'over']) $(s).hidden = s !== id; }

// ---------- open or create ----------
function route() {
  clearTimeout(timer);
  const [c, h] = location.hash.slice(1).split('.');
  code = c || ''; hostKey = h || ''; photos = []; known = -1; isHost = false;
  if (!code) { $('pw').value = store.get('hostPassword'); return screen('home'); }
  if (hostKey) store.set('host_' + code, hostKey); else hostKey = store.get('host_' + code);
  $('who').value = store.get('who'); who();
  refresh();
}
const who = () => { $('opts').textContent = $('who').value.trim() || 'Your name'; };
$('opts').onclick = () => $('od').showModal();
$('od').onclose = () => { store.set('who', $('who').value.trim()); who(); };
// In-page replacement for confirm(). Resolves true only when the action button is pressed.
function ask(title, message, action) {
  $('at').textContent = title; $('am').textContent = message; $('ay').textContent = action;
  $('ask').returnValue = ''; $('ask').showModal();
  return new Promise(done => { $('ask').onclose = () => done($('ask').returnValue === 'yes'); });
}
async function refresh() {
  clearTimeout(timer);
  const mine = code;
  try {
    const d = await api('info', { have: known });
    if (mine !== code) return;
    endsAt = Date.now() + d.left * 1000; isHost = d.host;
    $('name').textContent = document.title = d.name;
    $('host').hidden = !d.host;
    if (d.host && !$('qr').src) $('qr').src = 'data:image/svg+xml,' + encodeURIComponent(qrSvg(pageUrl + '#' + code));
    if (d.photos) { photos = d.photos; known = d.count; draw(); }
    clock(); screen('party');
  } catch (e) {
    if (mine !== code) return;
    if (e.status === 410 || $('party').hidden) { $('ot').textContent = e.status === 410 ? 'This party is over' : 'Album not available'; $('om').textContent = e.message; $('retry').hidden = e.status === 410; screen('over'); if (e.status === 410) return; }
  }
  timer = setTimeout(() => document.hidden ? 0 : refresh(), 15000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && code && $('over').hidden) refresh(); });
$('retry').onclick = refresh;
addEventListener('hashchange', () => { $('qr').removeAttribute('src'); route(); });

$('cf').onsubmit = async e => {
  e.preventDefault(); $('cb').disabled = true; $('ce').textContent = '';
  try {
    const d = await api('create', { name: $('pn').value, hours: +document.querySelector('[name=ph]:checked').value, password: $('pw').value.trim() });
    store.set('hostPassword', $('pw').value.trim());
    location.hash = d.code + '.' + d.hostKey;
  } catch (err) { $('ce').textContent = err.message; }
  $('cb').disabled = false;
};

// ---------- gallery ----------
function clock() {
  const m = Math.max(0, Math.round((endsAt - Date.now()) / 60000));
  $('time').textContent = 'Deleted in ' + (m >= 60 ? Math.floor(m / 60) + ' h ' + m % 60 + ' min' : m + ' min');
  $('time').classList.toggle('soon', m < 30);
}
setInterval(() => { if (!$('party').hidden) clock(); }, 30000);
function draw() {
  $('count').textContent = photos.length + (photos.length === 1 ? ' photo' : ' photos');
  $('empty').hidden = photos.length > 0;
  const old = new Map([...$('grid').children].map(x => [x.dataset.id, x]));
  $('grid').replaceChildren(...photos.map(p => {
    if (old.has(p.id)) return old.get(p.id);
    const b = document.createElement('button'), video = p.mime.startsWith('video');
    b.dataset.id = p.id; b.setAttribute('aria-label', 'Open ' + p.name + (p.guest ? ' from ' + p.guest : ''));
    if (p.thumb) { const i = new Image(); i.loading = 'lazy'; i.alt = ''; i.src = p.thumb; b.append(i); }
    else { const s = document.createElement('span'); s.className = 'file'; s.textContent = (video ? 'Video: ' : '') + p.name; b.append(s); }
    if (p.guest && p.thumb) { const s = document.createElement('span'); s.className = 'by'; s.textContent = p.guest; b.append(s); }
    b.onclick = () => openPhoto(p); return b;
  }));
}
let current;
async function openPhoto(p) {
  current = p;
  const at = photos.findIndex(x => x.id === p.id);
  $('prev').disabled = at < 1; $('next').disabled = at < 0 || at >= photos.length - 1;
  $('cap').textContent = (p.guest ? 'From ' + p.guest : p.name) + (at >= 0 ? ', ' + (at + 1) + ' of ' + photos.length : '');
  $('del').hidden = !isHost;
  // Show the small preview at once, then swap in the full photo.
  if (p.thumb) { const i = new Image(); i.className = 'pre'; i.alt = ''; i.src = p.thumb; $('view').replaceChildren(i); } else $('view').textContent = 'Loading';
  if (!$('dlg').open) $('dlg').showModal();
  try {
    const { url } = await api('url', { id: p.id }); if (current !== p) return;
    const video = p.mime.startsWith('video'), el = document.createElement(video ? 'video' : 'img');
    const swap = () => { if (current === p) $('view').replaceChildren(el); };
    el.onerror = () => { if (current === p) $('view').textContent = 'This browser cannot show this file. You can still download it.'; };
    if (video) { el.controls = true; el.playsInline = true; el.preload = 'metadata'; el.src = url; swap(); } else { el.alt = p.name; el.onload = swap; el.src = url; }
  } catch (e) { if (current === p) $('view').textContent = e.message; }
}
function step(by) { const at = photos.findIndex(x => x.id === (current || {}).id), p = photos[at + by]; if (at >= 0 && p) openPhoto(p); }
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('dlg').onkeydown = e => { if (e.target.tagName === 'VIDEO') return; if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
let touch = null;
$('view').addEventListener('touchstart', e => { touch = e.touches.length === 1 && e.target.tagName !== 'VIDEO' ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('view').addEventListener('touchend', e => {
  if (!touch || (window.visualViewport && visualViewport.scale > 1.05)) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1]; touch = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
});
$('close').onclick = () => $('dlg').close();
$('dlg').onclose = () => { current = null; $('view').replaceChildren(); };
$('save').onclick = async () => { try { const { url } = await api('url', { id: current.id, download: true }); location.href = url; } catch (e) { $('cap').textContent = e.message; } };
$('del').onclick = async () => {
  const p = current;
  if (!await ask('Delete this photo?', 'It will be removed for everyone. This cannot be undone.', 'Delete')) return;
  try { await api('delete', { id: p.id }); $('dlg').close(); known = -1; refresh(); } catch (e) { $('cap').textContent = e.message; }
};

// ---------- upload ----------
const EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
let queue = [], failed = [], busy = false, sent = 0, total = 0;
async function shrink(bmp, side, q) {
  const s = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not read this photo')), 'image/jpeg', q));
}
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { }
  const u = URL.createObjectURL(file);
  try { const i = new Image(); i.src = u; await i.decode(); i.width = i.naturalWidth; i.height = i.naturalHeight; return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 60000); }
}
function putFile(url, blob, mime, progress) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('PUT', url);
    x.setRequestHeader('Content-Type', mime); x.setRequestHeader('Cache-Control', 'max-age=3600');
    if (progress) x.upload.onprogress = e => { if (e.lengthComputable) progress(e.loaded / e.total); };
    x.onload = () => x.status < 300 ? ok() : no(new Error('The upload was refused.'));
    x.onerror = () => no(new Error('The connection was lost.')); x.send(blob);
  });
}
async function sendOne(file) {
  let mime = EXT[(file.name.split('.').pop() || '').toLowerCase()] || file.type, blob = file, name = file.name, thumb = null;
  if (!Object.values(EXT).includes(mime)) throw Object.assign(new Error('Only photos and videos are accepted.'), { status: 415 });
  if (mime.startsWith('image/')) {
    let bmp = null; try { bmp = await decode(file); } catch { }
    if (bmp) {
      thumb = await shrink(bmp, 360, .7);
      if (!$('orig').checked && mime !== 'image/gif') { blob = await shrink(bmp, 2048, .82); mime = 'image/jpeg'; name = name.replace(/\.[^.]+$/, '') + '.jpg'; }
      if (bmp.close) bmp.close();
    }
  }
  if (blob.size > 5e7) throw Object.assign(new Error('Larger than 50 MB.'), { status: 413 });
  const s = await api('start', { name, mime, size: blob.size, thumb: !!thumb, guest: $('who').value });
  await putFile(s.url, blob, mime, v => { $('bar').value = v; });
  if (thumb) await putFile(s.thumbUrl, thumb, 'image/jpeg');
  await api('done', { id: s.id });
}
function status() {
  $('bar').hidden = !busy;
  $('sum').textContent = busy ? `Sending ${sent + failed.length + 1} of ${total}. Keep this page open.` : total ? `${sent} sent${failed.length ? `, ${failed.length} failed` : '. Thank you!'}` : '';
  $('bad').replaceChildren(...failed.map(x => { const l = document.createElement('li'); l.textContent = x.file.name + ': ' + x.why; return l; }));
  $('again').hidden = busy || !failed.some(x => !x.never);
}
async function work() {
  if (busy) return; busy = true;
  while (queue.length) {
    const file = queue.shift(); $('bar').value = 0; status();
    try { await sendOne(file); sent++; } catch (e) { failed.push({ file, why: e.message, never: [413, 415].includes(e.status) }); }
  }
  busy = false; status(); refresh();
}
$('f').onchange = e => { const n = [...e.target.files]; e.target.value = ''; total += n.length; queue.push(...n); work(); };
$('again').onclick = () => { queue.push(...failed.filter(x => !x.never).map(x => x.file)); failed = failed.filter(x => x.never); work(); };
addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });

// ---------- host ----------
$('qrb').onclick = () => { $('qn').textContent = $('name').textContent; $('qx').src = $('qr').src; $('qd').showModal(); };
$('qc').onclick = () => $('qd').close();
async function copyText(t, b) { const old = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch { prompt('Copy this link:', t); } setTimeout(() => b.textContent = old, 1500); }
$('share').onclick = async e => {
  const url = pageUrl + '#' + code;
  if (navigator.share) try { await navigator.share({ title: $('name').textContent, url }); return; } catch (x) { if (x.name === 'AbortError') return; }
  copyText(url, e.target);
};
$('keep').onclick = e => copyText(pageUrl + '#' + code + '.' + hostKey, e.target);
$('end').onclick = async () => {
  if (!await ask('End the party now?', 'Every photo is permanently deleted for everyone. Download them first if you want to keep them.', 'End and delete')) return;
  try { await api('end'); refresh(); } catch (e) { $('hm').textContent = e.message; }
};
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
function crc(b) { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }
function record(sig, central, name, sum, size, offset) {
  const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const w2 = v => { b.setUint16(o, v, true); o += 2; }, w4 = v => { b.setUint32(o, v, true); o += 4; };
  w4(sig); if (central) w2(20); w2(20); w2(0x800); w2(0); w2(0); w2(0x21); w4(sum); w4(size); w4(size); w2(name.length); w2(0);
  if (central) { w2(0); w2(0); w2(0); w4(0); w4(offset); }
  return b.buffer;
}
$('all').onclick = async () => {
  const list = [...photos].reverse(); if (!list.length) { $('hm').textContent = 'There are no photos yet.'; return; }
  $('all').disabled = true; const parts = [], central = []; let offset = 0, n = 0, missed = 0;
  for (const p of list) {
    $('hm').textContent = `Downloading ${++n} of ${list.length}`;
    try {
      const { url } = await api('url', { id: p.id }); const r = await fetch(url); if (!r.ok) throw 0;
      const data = new Uint8Array(await r.arrayBuffer()), sum = crc(data);
      const name = new TextEncoder().encode(String(n).padStart(4, '0') + ' ' + (p.guest ? p.guest + ' - ' : '') .replace(/[<>:"/\\|?*]/g, '_') + p.name.replace(/[<>:"/\\|?*]/g, '_'));
      central.push(record(0x02014b50, true, name, sum, data.length, offset), name);
      parts.push(record(0x04034b50, false, name, sum, data.length), name, new Blob([data])); offset += 30 + name.length + data.length;
    } catch { missed++; }
  }
  const got = list.length - missed, clen = central.reduce((a, x) => a + (x.byteLength), 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, got, true); end.setUint16(10, got, true); end.setUint32(12, clen, true); end.setUint32(16, offset, true);
  if (got) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([...parts, ...central, end.buffer], { type: 'application/zip' }));
    a.download = ($('name').textContent.replace(/[<>:"/\\|?*]/g, '_') || 'party') + '.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 600000);
  }
  $('hm').textContent = missed ? `${got} saved, ${missed} could not be downloaded. Try again before the party ends.` : `All ${got} saved. Check that the zip opens before you end the party.`;
  $('all').disabled = false;
};
route();
