-- SnapFuel: fueling packages uploaded by line techs and read by CSRs.
create table if not exists public.snapfuel_fuelings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  fuel_type text not null check (fuel_type in ('avgas', 'jet_a')),
  tail_number text not null check (char_length(tail_number) between 2 and 10),
  meter smallint check (meter in (1, 2)),
  session_gallons numeric(10, 1) not null check (session_gallons >= 0),
  totalizer numeric(12, 1) not null check (totalizer >= 0),
  session_display text not null,
  totalizer_display text not null,
  fsii boolean,
  tail_photo_path text,
  meter_photo_path text,
  tail_ocr text,
  meter_ocr jsonb,
  tail_edited boolean not null default false,
  meter_edited boolean not null default false,
  constraint snapfuel_fuelings_meter_by_type check (
    (fuel_type = 'jet_a' and meter is not null) or (fuel_type = 'avgas' and meter is null)
  ),
  constraint snapfuel_fuelings_fsii_jet_only check (fuel_type = 'jet_a' or fsii is null)
);

create index if not exists snapfuel_fuelings_created_at_idx on public.snapfuel_fuelings (created_at desc);
create index if not exists snapfuel_fuelings_tail_idx on public.snapfuel_fuelings (tail_number);

-- Only the server (secret key) touches this table. No policies = no access for anon/authenticated.
alter table public.snapfuel_fuelings enable row level security;

-- Private bucket for QA photos; the server hands out short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snapfuel-photos', 'snapfuel-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
