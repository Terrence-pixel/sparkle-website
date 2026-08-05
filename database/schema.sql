-- ============================================================================
-- Sparkle — Database Schema (Supabase / Postgres)
-- Run this in the Supabase SQL editor once a project exists.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- serials: one row per bottle. Generated ahead of the print run, handed to
-- the label printer, loaded here as 'unused'.
-- ----------------------------------------------------------------------------
create table serials (
  id          uuid primary key default gen_random_uuid(),
  code        text unique not null,
  status      text not null default 'unused' check (status in ('unused', 'used')),
  created_at  timestamptz default now(),
  used_at     timestamptz
);

create index idx_serials_code on serials(code);

-- ----------------------------------------------------------------------------
-- registrations: one row per successful entry.
-- entry_number is the public-safe reference ("Entry #4821") — auto-incrementing,
-- safe under concurrent writes, and never reveals name/phone.
-- ----------------------------------------------------------------------------
create table registrations (
  id             uuid primary key default gen_random_uuid(),
  entry_number   bigserial unique,
  name           text not null,
  phone          text not null,
  serial_id      uuid not null unique references serials(id),
  age_confirmed  boolean not null default false,
  is_selected    boolean not null default false,
  created_at     timestamptz default now()
);

create index idx_registrations_phone on registrations(phone);

-- ----------------------------------------------------------------------------
-- draws: one row per draw run. Records the public seed and exactly which
-- entries were selected, so the draw can be independently reproduced by
-- anyone using the published seed, the published algorithm (see
-- api/admin/run-draw.js), and the published entry list.
-- ----------------------------------------------------------------------------
create table draws (
  id                    uuid primary key default gen_random_uuid(),
  seed                  text not null,
  winner_count          int not null,
  run_at                timestamptz default now(),
  selected_entry_numbers bigint[] not null,
  notes                 text
);

-- ----------------------------------------------------------------------------
-- register_entry(): the one function the API calls. Everything happens in a
-- single transaction, so there's no window where two people scanning the
-- same bottle at the same moment could both succeed, and no risk of a
-- claimed serial being left orphaned if the registration insert fails.
-- ----------------------------------------------------------------------------
create or replace function register_entry(
  p_code text,
  p_name text,
  p_phone text,
  p_age_confirmed boolean
) returns jsonb
language plpgsql
security definer
as $$
declare
  v_serial_id uuid;
  v_entry_count int;
  v_registration_id uuid;
  v_entry_number bigint;
begin
  if not p_age_confirmed then
    return jsonb_build_object('success', false, 'error', 'age_not_confirmed');
  end if;

  if p_name is null or trim(p_name) = '' or p_phone is null or trim(p_phone) = '' then
    return jsonb_build_object('success', false, 'error', 'missing_fields');
  end if;

  -- Entry cap: up to 3 per phone number for this Challenge (resolved decision).
  select count(*) into v_entry_count from registrations where phone = p_phone;
  if v_entry_count >= 3 then
    return jsonb_build_object('success', false, 'error', 'entry_limit_reached');
  end if;

  -- Atomically claim the serial. This UPDATE only succeeds for the first
  -- caller when two requests race for the same code.
  update serials
  set status = 'used', used_at = now()
  where code = p_code and status = 'unused'
  returning id into v_serial_id;

  if v_serial_id is null then
    if exists (select 1 from serials where code = p_code) then
      return jsonb_build_object('success', false, 'error', 'code_already_used');
    else
      return jsonb_build_object('success', false, 'error', 'invalid_code');
    end if;
  end if;

  insert into registrations (name, phone, serial_id, age_confirmed)
  values (trim(p_name), trim(p_phone), v_serial_id, p_age_confirmed)
  returning id, entry_number into v_registration_id, v_entry_number;

  return jsonb_build_object(
    'success', true,
    'registration_id', v_registration_id,
    'entry_number', v_entry_number,
    'serial_id', v_serial_id
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security: locked down by default. The API talks to Supabase
-- using the service role key (server-side only), which bypasses RLS —
-- these tables should never be queried directly from the browser.
-- ----------------------------------------------------------------------------
alter table serials enable row level security;
alter table registrations enable row level security;
alter table draws enable row level security;