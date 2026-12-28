import { createClient } from "npm:@supabase/supabase-js@2";

// Called without a Supabase login. Each action checks its own secret:
// the host password (create), the party code (guests) or the party's host key.
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")["default"];
const db = createClient(Deno.env.get("SUPABASE_URL")!, secret, { auth: { persistSession: false } });
const files = db.storage.from("party");

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif",
  "video/mp4", "video/quicktime", "video/webm"];
const MAX_FILE = 50_000_000, THUMB = 100_000;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

class Stop extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
const text = (v: unknown, max: number) =>
  // deno-lint-ignore no-control-regex
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const randomKey = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");

type Party = { id: string; code: string; name: string; host_key_sha256: string; expires_at: string };
type Photo = { id: string; party_id: string; guest: string; filename: string; mime: string; size: number; has_thumb: boolean };
const path = (p: { party_id: string; id: string }, thumb = false) => `${p.party_id}/${p.id}${thumb ? "_t" : ""}`;
const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

async function cleanup() {
  for (let i = 0; i < 5; i++) {
    const names = ok(await db.rpc("party_garbage")) as unknown as string[];
    if (!names.length) break;
    ok(await files.remove(names));
  }
  const r = await db.rpc("party_sweep");
  if (r.error) throw r.error;
}

async function getPhoto(party: Party, id: unknown): Promise<Photo> {
  if (!isId(id)) throw new Stop(400, "Bad photo.");
  const r = await db.from("photos").select().eq("id", id).eq("party_id", party.id).maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) throw new Stop(404, "That photo was removed.");
  return r.data;
}

async function run(b: Record<string, unknown>) {
  // Only ever deletes things that are already over, so anyone may trigger it.
  if (b.action === "cleanup") { await cleanup(); return {}; }

  if (b.action === "create") {
    const cfg = ok(await db.from("party_config").select().single());
    if (await sha(text(b.password, 100)) !== cfg.host_password_sha256) throw new Stop(403, "Wrong host password.");
    const hours = Number(b.hours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 48) throw new Stop(400, "Choose 1 to 48 hours.");
    const code = randomKey(), hostKey = randomKey();
    ok(await db.from("parties").insert({
      code, name: text(b.name, 60) || "Party", host_key_sha256: await sha(hostKey),
      expires_at: new Date(Date.now() + hours * 3600_000).toISOString(),
    }).select().single());
    return { code, hostKey };
  }

  const found = await db.from("parties").select().eq("code", text(b.code, 40)).maybeSingle();
  if (found.error) throw found.error;
  const party = found.data as Party | null;
  const left = party ? Math.floor((Date.parse(party.expires_at) - Date.now()) / 1000) : 0;
  if (!party || left <= 0) throw new Stop(410, "This party has ended and its photos are deleted.");
  const host = typeof b.hostKey === "string" && await sha(b.hostKey) === party.host_key_sha256;
  const needHost = () => { if (!host) throw new Stop(403, "Only the host can do that."); };

  switch (b.action) {
    case "info": {
      // "have" = how many the page already shows. The full list is sent only when that changed.
      const c = await db.from("photos").select("id", { count: "exact", head: true }).eq("party_id", party.id).eq("ready", true);
      if (c.error) throw c.error;
      const base = { name: party.name, left, host, count: c.count ?? 0 };
      if (b.have === base.count) return base;
      const list: Photo[] = [];
      for (let from = 0; ; from += 1000) {
        const part = ok(await db.from("photos").select().eq("party_id", party.id).eq("ready", true)
          .order("created_at", { ascending: false }).order("id").range(from, from + 999)) as Photo[];
        list.push(...part);
        if (part.length < 1000) break;
      }
      const withThumb = list.filter((p) => p.has_thumb);
      const urls = new Map<string, string>();
      if (withThumb.length) {
        const signed = ok(await files.createSignedUrls(withThumb.map((p) => path(p, true)), left));
        signed.forEach((s, i) => urls.set(withThumb[i].id, s.signedUrl));
      }
      return { ...base, photos: list.map((p) => ({ id: p.id, guest: p.guest, name: p.filename, mime: p.mime, size: p.size, thumb: urls.get(p.id) })) };
    }
    case "start": {
      const size = Number(b.size), mime = text(b.mime, 40);
      if (!TYPES.includes(mime)) throw new Stop(415, "Only photos and videos are accepted.");
      if (!Number.isInteger(size) || size < 1) throw new Stop(400, "That file is empty.");
      if (size > MAX_FILE) throw new Stop(413, "That file is larger than 50 MB.");
      const thumb = b.thumb === true;
      const r = await db.rpc("party_reserve", {
        p_party: party.id, p_guest: text(b.guest, 30), p_filename: text(b.name, 120) || "photo",
        p_mime: mime, p_size: size + (thumb ? THUMB : 0), p_thumb: thumb,
      });
      if (r.error) throw r.error;
      if (!r.data) throw new Stop(507, "The party storage is full.");
      const p = { party_id: party.id, id: r.data as string };
      return {
        id: p.id,
        url: ok(await files.createSignedUploadUrl(path(p))).signedUrl,
        thumbUrl: thumb ? ok(await files.createSignedUploadUrl(path(p, true))).signedUrl : undefined,
      };
    }
    case "done": {
      const p = await getPhoto(party, b.id);
      // Trust the stored size, not the size the browser claimed.
      const main = await files.info(path(p));
      const small = p.has_thumb ? await files.info(path(p, true)) : null;
      const total = (main.data?.size ?? 0) + (small?.data?.size ?? 0);
      if (main.error || small?.error || !main.data?.size || total > Number(p.size)) {
        await files.remove([path(p), path(p, true)]);
        ok(await db.from("photos").delete().eq("id", p.id).select());
        throw new Stop(400, "The upload did not finish correctly.");
      }
      ok(await db.from("photos").update({ ready: true, size: total }).eq("id", p.id).select());
      return {};
    }
    case "url": {
      const p = await getPhoto(party, b.id);
      const opt = b.download ? { download: p.filename } : undefined;
      return { url: ok(await files.createSignedUrl(path(p), Math.min(left, 3600), opt)).signedUrl };
    }
    case "delete": {
      needHost();
      const p = await getPhoto(party, b.id);
      ok(await files.remove([path(p), path(p, true)]));
      ok(await db.from("photos").delete().eq("id", p.id).select());
      return {};
    }
    case "end": {
      needHost();
      ok(await db.from("parties").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", party.id).select());
      await cleanup();
      return {};
    }
  }
  throw new Stop(400, "Unknown action.");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method !== "POST") return reply(405, { error: "Use POST." });
  try {
    const raw = await req.text();
    let body: unknown = null;
    if (raw.length < 5000) try { body = JSON.parse(raw); } catch { /* handled below */ }
    if (!body || typeof body !== "object") throw new Stop(400, "Bad request.");
    return reply(200, await run(body as Record<string, unknown>));
  } catch (e) {
    if (e instanceof Stop) return reply(e.status, { error: e.message });
    console.error(e);
    return reply(500, { error: "Something went wrong. Try again." });
  }
});
