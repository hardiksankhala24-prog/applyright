-- Run this in Supabase SQL Editor AFTER your original schema.sql.
create table if not exists public.discovered_items (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  title text not null,
  source_url text not null unique,
  notification_url text,
  status text not null default 'needs_review'
    check (status in ('needs_review','approved','rejected')),
  detected_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  notes text
);

alter table public.discovered_items enable row level security;

-- Public visitors cannot read this internal queue.
create policy "admins read discovery queue" on public.discovered_items
for select using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
create policy "admins update discovery queue" on public.discovered_items
for update using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
-- Server scanner uses SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS.
-- Never expose that key in NEXT_PUBLIC_* variables or browser code.

create index if not exists discovered_items_status_idx
on public.discovered_items(status, detected_at desc);
