-- 美食地圖 資料庫結構
-- 在 Supabase 專案的 SQL Editor 貼上整份執行一次即可


-- 使用者顯示名稱
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(split_part(new.email, '@', 1), ''))
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 群組
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 12),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- 分類：group_id 為 null 的是預設分類，所有群組共用
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  name text not null,
  emoji text not null default '🍽️',
  sort int not null default 100,
  created_at timestamptz not null default now()
);

-- 地點
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null,
  address text not null default '',
  lat double precision,
  lng double precision,
  category_id uuid references public.categories(id) on delete set null,
  tags text[] not null default '{}',
  note text not null default '',
  url text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.places add column if not exists price_level smallint check (price_level between 1 and 4);
alter table public.places add column if not exists must_try text[] not null default '{}';
alter table public.places add column if not exists avoid text[] not null default '{}';
alter table public.places add column if not exists google_place_id text;
alter table public.places add column if not exists google_rating real;
alter table public.places add column if not exists opening_hours jsonb;
create index if not exists places_group_idx on public.places(group_id);

-- 吃過的評價：每人每家一筆
create table if not exists public.reviews (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  verdict text not null check (verdict in ('good','ok','bad')),
  comment text not null default '',
  visited_at date not null default current_date,
  updated_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index if not exists reviews_group_idx on public.reviews(group_id);

-- 權限輔助函式
create or replace function public.is_member(gid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

create or replace function public.is_admin(gid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid() and role = 'admin');
$$;

-- 建立群組（建立者自動成為管理者）
create or replace function public.create_group(group_name text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into groups (name, created_by) values (group_name, auth.uid()) returning * into g;
  insert into group_members (group_id, user_id, role) values (g.id, auth.uid(), 'admin');
  return g;
end $$;

-- 用邀請碼加入群組
create or replace function public.join_group(code text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into g from groups where invite_code = code;
  if g.id is null then raise exception '邀請碼無效'; end if;
  insert into group_members (group_id, user_id) values (g.id, auth.uid()) on conflict do nothing;
  return g;
end $$;

-- 管理者重設邀請碼（舊連結失效）
create or replace function public.reset_invite(gid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_admin(gid) then raise exception 'only admins'; end if;
  update groups set invite_code = substr(md5(random()::text || clock_timestamp()::text), 1, 12) where id = gid returning invite_code into c;
  return c;
end $$;

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.categories enable row level security;
alter table public.places enable row level security;
alter table public.reviews enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update to authenticated using (id = auth.uid());

drop policy if exists "groups read" on public.groups;
create policy "groups read" on public.groups for select to authenticated using (is_member(id));
drop policy if exists "groups update" on public.groups;
create policy "groups update" on public.groups for update to authenticated using (is_admin(id));
drop policy if exists "groups delete" on public.groups;
create policy "groups delete" on public.groups for delete to authenticated using (is_admin(id));

drop policy if exists "members read" on public.group_members;
create policy "members read" on public.group_members for select to authenticated using (is_member(group_id));
drop policy if exists "members leave or kick" on public.group_members;
create policy "members leave or kick" on public.group_members for delete to authenticated
  using (user_id = auth.uid() or is_admin(group_id));
drop policy if exists "members role" on public.group_members;
create policy "members role" on public.group_members for update to authenticated using (is_admin(group_id));

drop policy if exists "categories read" on public.categories;
create policy "categories read" on public.categories for select to authenticated
  using (group_id is null or is_member(group_id));
drop policy if exists "categories write" on public.categories;
create policy "categories write" on public.categories for all to authenticated
  using (group_id is not null and is_member(group_id))
  with check (group_id is not null and is_member(group_id));

drop policy if exists "places all" on public.places;
create policy "places all" on public.places for all to authenticated
  using (is_member(group_id)) with check (is_member(group_id));

drop policy if exists "reviews read" on public.reviews;
create policy "reviews read" on public.reviews for select to authenticated using (is_member(group_id));
drop policy if exists "reviews write own" on public.reviews;
create policy "reviews write own" on public.reviews for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(group_id));

-- 即時同步
do $$ begin
  alter publication supabase_realtime add table public.places, public.reviews, public.categories;
exception when others then null; end $$;

-- 預設分類
insert into public.categories (group_id, name, emoji, sort)
select null, v.name, v.emoji, v.sort from (values
  ('義大利麵','🍝',1),('Pizza','🍕',2),('漢堡','🍔',3),('拉麵','🍜',4),('壽司/日料','🍣',5),
  ('火鍋','🍲',6),('燒肉/燒烤','🥩',7),('小吃','🥟',8),('早午餐','🥞',9),('咖啡廳','☕',10),
  ('甜點','🍰',11),('飲料','🧋',12),('韓式','🌶️',13),('東南亞','🍛',14),('素食','🥗',15),('其他','🍽️',99)
) as v(name, emoji, sort)
where not exists (select 1 from public.categories where group_id is null);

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
