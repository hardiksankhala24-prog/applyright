-- APPLYRIGHT monitoring migration
-- Run once in Supabase SQL Editor. This adds scan history without changing
-- existing users, profiles, opportunities, or discovered_items.

create table if not exists public.scan_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'success', 'partial', 'failed')),
  total_sources integer not null default 0,
  successful_sources integer not null default 0,
  failed_sources integer not null default 0,
  links_found integer not null default 0,
  new_links integer not null default 0,
  report jsonb not null default '[]'::jsonb
);

create index if not exists scan_runs_started_at_idx
  on public.scan_runs(started_at desc);

alter table public.scan_runs enable row level security;

drop policy if exists "admins read scan history" on public.scan_runs;
create policy "admins read scan history" on public.scan_runs
for select using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

-- The scanner writes with the server-only service role key, which bypasses RLS.
