-- 第二版：必點、雷品項、價位、Google 地圖資料
alter table public.places add column if not exists price_level smallint check (price_level between 1 and 4);
alter table public.places add column if not exists must_try text[] not null default '{}';
alter table public.places add column if not exists avoid text[] not null default '{}';
alter table public.places add column if not exists google_place_id text;
alter table public.places add column if not exists google_rating real;
alter table public.places add column if not exists opening_hours jsonb;
