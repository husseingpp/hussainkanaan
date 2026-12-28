-- Everything here is reached only through the "party" edge function.
create table public.party_config (id int primary key default 1 check (id = 1), host_password_sha256 text not null);
create table public.parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_key_sha256 text not null,
  name text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties on delete cascade,
  guest text not null default '',
  filename text not null,
  mime text not null,
  size bigint not null check (size > 0),
  has_thumb boolean not null default false,
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index photos_party on public.photos (party_id, created_at);
alter table public.party_config enable row level security;
alter table public.parties enable row level security;
alter table public.photos enable row level security;
revoke all on public.party_config, public.parties, public.photos from anon, authenticated;
grant select, insert, update, delete on public.party_config, public.parties, public.photos to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('party', 'party', false, 50000000, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/quicktime','video/webm']);

-- Books space for one file, one at a time, so all parties together stay under 500 MB.
create function public.party_reserve(p_party uuid, p_guest text, p_filename text, p_mime text, p_size bigint, p_thumb boolean)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare new_id uuid;
begin
  perform pg_advisory_xact_lock(778201);
  if (select coalesce(sum(size), 0) from public.photos) + p_size > 500000000
     or (select count(*) from public.photos where party_id = p_party) >= 2000 then
    return null;
  end if;
  insert into public.photos (party_id, guest, filename, mime, size, has_thumb)
  values (p_party, p_guest, p_filename, p_mime, p_size, p_thumb) returning id into new_id;
  return new_id;
end $$;

-- Stored files that should no longer exist: party over, upload never finished, or no record of them.
create function public.party_garbage() returns setof text
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
  left join public.photos f on f.id::text = replace(split_part(o.name, '/', 2), '_t', '')
  left join public.parties p on p.id = f.party_id
  where o.bucket_id = 'party'
    and ((f.id is null and o.created_at < now() - interval '1 minute')
      or p.expires_at < now()
      or (not f.ready and f.created_at < now() - interval '1 hour'))
  limit 500
$$;

-- Removes records once their files are gone.
create function public.party_sweep() returns void
language sql security definer set search_path = '' as $$
  delete from public.photos f where not f.ready and f.created_at < now() - interval '1 hour'
    and not exists (select 1 from storage.objects o where o.bucket_id = 'party' and o.name like f.party_id || '/' || f.id || '%');
  delete from public.parties p where p.expires_at < now()
    and not exists (select 1 from storage.objects o where o.bucket_id = 'party' and o.name like p.id || '/%');
$$;
revoke execute on function public.party_reserve, public.party_garbage, public.party_sweep from public, anon, authenticated;
grant execute on function public.party_reserve, public.party_garbage, public.party_sweep to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;
