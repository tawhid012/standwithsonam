-- ============================================================
-- Stand With Sonam — full database schema (PostgreSQL / Supabase)
-- ============================================================

create extension if not exists "pgcrypto"; -- for gen_random_uuid()

-- Supporters: one row per person who submits the support form
create table if not exists public.supporters (
  id              uuid primary key default gen_random_uuid(),
  full_name       text not null,
  email           text not null,
  phone           text,
  city            text not null,
  district        text not null,
  state           text not null,
  country         text not null,
  age             integer check (age is null or (age >= 13 and age <= 120)),
  message         text,
  user_agent      text,
  status          text not null default 'confirmed'
                    check (status in ('confirmed', 'flagged', 'removed')),
  created_at      timestamptz not null default now()
);

-- MIGRATION: `create table if not exists` above is a no-op on a table that
-- already exists — it won't retroactively add columns. These lines bring
-- any existing version of the table up to date column-by-column. Safe to
-- re-run any time; every line is a no-op once its column/constraint exists.
alter table public.supporters add column if not exists district   text;
alter table public.supporters add column if not exists user_agent text;
alter table public.supporters add column if not exists status     text not null default 'confirmed';
update public.supporters set district = city where district is null;
alter table public.supporters alter column district set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'supporters_status_check') then
    alter table public.supporters
      add constraint supporters_status_check
      check (status in ('confirmed', 'flagged', 'removed'));
  end if;
end $$;

create index if not exists supporters_created_at_idx on public.supporters (created_at desc);
create index if not exists supporters_email_idx on public.supporters (email);
create index if not exists supporters_district_idx on public.supporters (district);
create index if not exists supporters_state_idx on public.supporters (state);

-- Certificates: one row per certificate issued, linked back to a supporter
create table if not exists public.certificates (
  id               uuid primary key default gen_random_uuid(),
  supporter_id     uuid not null references public.supporters(id) on delete cascade,
  certificate_id   text not null unique,       -- e.g. SWS-2026-000001
  issued_at        timestamptz not null default now()
);

create index if not exists certificates_supporter_id_idx on public.certificates (supporter_id);

-- Sequence-backed, collision-proof certificate numbering
create sequence if not exists public.certificate_seq start 1;

create or replace function public.next_certificate_id()
returns text language sql as $$
select 'SWS-' || extract(year from now()) || '-' || lpad(nextval('public.certificate_seq')::text, 6, '0');
$$;

-- REQUIRED: without this grant, the anon (public site visitor) role gets a
-- "permission denied for function next_certificate_id" error when the form
-- calls it via supabase.rpc(...) — this was missing from the schema you ran.
grant execute on function public.next_certificate_id() to anon;

-- Row Level Security
alter table public.supporters enable row level security;
alter table public.certificates enable row level security;

-- create policy has no "if not exists" in Postgres, so drop-then-create
-- keeps this script safely re-runnable.
drop policy if exists "Public can submit support" on public.supporters;
create policy "Public can submit support"
on public.supporters for insert to anon with check (true);

drop policy if exists "Public can create their own certificate" on public.certificates;
create policy "Public can create their own certificate"
on public.certificates for insert to anon with check (true);

-- No select/update/delete policies for anon: public visitors can never
-- read or modify supporter/certificate data — admin-only via dashboard
-- or a service-role key.
--
-- Because there's no anon SELECT policy, the client deliberately never
-- calls .select() after an insert (Postgres/PostgREST would just return an
-- empty row set — RLS filters what a role can read back, not just insert).
-- Instead, the supporter's id is generated client-side with
-- crypto.randomUUID() and sent explicitly, and the certificate id comes
-- from the next_certificate_id() RPC above, so nothing needs to be read
-- back after either insert. See js/supabase-client.js.

-- ---------------------------------------------------------------------------
-- FUTURE: admin dashboard / certificate verification
-- ---------------------------------------------------------------------------
-- The anon role intentionally has no select/update/delete policy above, so
-- an admin tool must authenticate (Supabase Auth) and use either:
--   (a) a service-role key from a trusted backend/edge function, or
--   (b) an authenticated-role RLS policy restricted to admin user IDs.
-- A public certificate-verification page should call a read-only
-- security-definer RPC (not a direct table SELECT) that looks up one row
-- by certificate_id and returns only public-safe fields (name, state,
-- district, issue date) — never email/phone.
