// Minimal QR encoder: version 4 (33x33), error correction L, mask 0. Up to 78 characters.
function qrSvg(text) {
  const N = 33, data = new TextEncoder().encode(text);
  if (data.length > 78) throw new Error('Text too long for the QR code');
  const bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
  put(4, 4); put(data.length, 8); data.forEach(b => put(b, 8)); put(0, 4);
  for (let pad = 0xEC; bits.length < 640; pad ^= 0xFD) put(pad, 8);
  const msg = new Uint8Array(100);
  bits.forEach((b, i) => { if (b) msg[i >> 3] |= 128 >> (i % 8); });
  const mul = (a, b) => { let r = 0; for (let i = 0; i < 8; i++) { if ((b >> i) & 1) r ^= a; a = (a << 1) ^ (a & 128 ? 0x11D : 0); } return r; };
  const gen = new Uint8Array(20); gen[19] = 1;
  for (let i = 0, root = 1; i < 20; i++, root = mul(root, 2))
    for (let j = 0; j < 20; j++) gen[j] = mul(gen[j], root) ^ (j < 19 ? gen[j + 1] : 0);
  const ecc = new Uint8Array(20);
  for (let i = 0; i < 80; i++) {
    const f = msg[i] ^ ecc[0]; ecc.copyWithin(0, 1); ecc[19] = 0;
    for (let j = 0; j < 20; j++) ecc[j] ^= mul(gen[j], f);
  }
  msg.set(ecc, 80);
  const m = Array.from({ length: N }, () => Array(N).fill(null));
  const set = (r, c, v) => { m[r][c] = !!v; };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [y, x] of [[3, 3], [3, N - 4], [N - 4, 3]])
    for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) {
      const d = Math.max(Math.abs(r), Math.abs(c));
      if (y + r >= 0 && y + r < N && x + c >= 0 && x + c < N) set(y + r, x + c, d !== 2 && d !== 4);
    }
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(26 + r, 26 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  [...'111011111000100'].forEach((ch, i) => {
    const v = ch === '1';
    if (i < 6) set(8, i, v); else if (i < 8) set(8, i + 1, v); else if (i === 8) set(7, 8, v); else set(14 - i, 8, v);
    if (i < 7) set(N - 1 - i, 8, v); else set(8, N - 15 + i, v);
  });
  set(N - 8, 8, true);
  let k = 0, up = true;
  for (let right = N - 1; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let s = 0; s < N; s++) for (let c = right; c > right - 2; c--) {
      const r = up ? N - 1 - s : s;
      if (m[r][c] !== null) continue;
      m[r][c] = (k < 800 && !!(msg[k >> 3] & (128 >> (k % 8)))) !== ((r + c) % 2 === 0); k++;
    }
  }
  let d = '';
  m.forEach((row, r) => row.forEach((v, c) => { if (v) d += `M${c + 4} ${r + 4}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h41v41H0z"/><path d="${d}"/></svg>`;
}
