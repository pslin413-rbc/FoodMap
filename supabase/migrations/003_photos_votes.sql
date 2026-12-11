-- 第三版：照片、想吃投票

-- 照片
create table if not exists public.place_photos (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null,
  created_at timestamptz not null default now()
);
create index if not exists place_photos_place_idx on public.place_photos(place_id);
alter table public.place_photos enable row level security;
drop policy if exists "photos read" on public.place_photos;
create policy "photos read" on public.place_photos for select to authenticated using (is_member(group_id));
drop policy if exists "photos add" on public.place_photos;
create policy "photos add" on public.place_photos for insert to authenticated with check (user_id = auth.uid() and is_member(group_id));
drop policy if exists "photos delete" on public.place_photos;
create policy "photos delete" on public.place_photos for delete to authenticated using (user_id = auth.uid() or is_admin(group_id));

-- 照片檔案放在私人的 storage bucket，路徑是「群組id/地點id/檔名」
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
drop policy if exists "photos files read" on storage.objects;
create policy "photos files read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "photos files add" on storage.objects;
create policy "photos files add" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member(((storage.foldername(name))[1])::uuid));
drop policy if exists "photos files delete" on storage.objects;
create policy "photos files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (owner = auth.uid() or public.is_admin(((storage.foldername(name))[1])::uuid)));

-- 想吃投票：每人每家一票
create table if not exists public.votes (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
alter table public.votes enable row level security;
drop policy if exists "votes read" on public.votes;
create policy "votes read" on public.votes for select to authenticated using (is_member(group_id));
drop policy if exists "votes own" on public.votes;
create policy "votes own" on public.votes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(group_id));

do $$ begin
  alter publication supabase_realtime add table public.votes, public.place_photos;
exception when others then null; end $$;
