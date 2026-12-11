-- 第四版：造訪紀錄（去過幾次）
create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  visited_at date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists visits_place_idx on public.visits(place_id);
alter table public.visits enable row level security;
drop policy if exists "visits read" on public.visits;
create policy "visits read" on public.visits for select to authenticated using (is_member(group_id));
drop policy if exists "visits own" on public.visits;
create policy "visits own" on public.visits for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(group_id));

-- 已經標記「吃過」的，各算一次造訪
insert into public.visits (place_id, group_id, user_id, visited_at)
select r.place_id, r.group_id, r.user_id, r.visited_at from public.reviews r
where not exists (select 1 from public.visits v where v.place_id = r.place_id and v.user_id = r.user_id);

do $$ begin
  alter publication supabase_realtime add table public.visits;
exception when others then null; end $$;
