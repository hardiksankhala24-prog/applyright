-- Run this entire file in Supabase SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  department text not null,
  category text not null check (category in ('Government Jobs','Scholarships','Admissions','Internships','Skill Programs')),
  location text default 'Rajasthan',
  posts integer,
  qualification text,
  last_date date,
  status text not null default 'Open' check (status in ('Open','Upcoming','Closed')),
  official_url text not null,
  notification_url text,
  description text,
  verified_at date,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.saved_opportunities (
  user_id uuid references auth.users(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, opportunity_id)
);

alter table public.profiles enable row level security;
alter table public.opportunities enable row level security;
alter table public.saved_opportunities enable row level security;

create policy "profiles read own" on public.profiles for select using (auth.uid() = id);
create policy "public read opportunities" on public.opportunities for select using (true);
create policy "admin insert opportunities" on public.opportunities for insert with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
create policy "admin update opportunities" on public.opportunities for update using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
create policy "admin delete opportunities" on public.opportunities for delete using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);
create policy "user manages own saved" on public.saved_opportunities for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Automatically create a basic profile after signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, role) values(new.id, 'user');
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- After creating your account, promote your own UUID to admin manually:
-- update public.profiles set role='admin' where id='YOUR-AUTH-USER-UUID';
