-- 導師工作台 v0.5.0：雲端同步
-- 用法：Supabase 後台 → SQL Editor → New query → 整段貼上 → Run（重複執行也沒關係）

-- 每位老師一列：整份工作台資料（格式跟「下載備份檔」一樣）放在 data
create table if not exists public.workbench_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- 只有登入的老師能用這張表；沒登入（anon）完全不給
grant select, insert, update on public.workbench_data to authenticated;
revoke all on public.workbench_data from anon;

-- 每位老師只能讀寫自己那一列，看不到別人的
alter table public.workbench_data enable row level security;

drop policy if exists "read own data"   on public.workbench_data;
drop policy if exists "insert own data" on public.workbench_data;
drop policy if exists "update own data" on public.workbench_data;

create policy "read own data"   on public.workbench_data for select using (auth.uid() = user_id);
create policy "insert own data" on public.workbench_data for insert with check (auth.uid() = user_id);
create policy "update own data" on public.workbench_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 更新時間一律由資料庫自己填（不信任各台電腦的時鐘）；網頁用它判斷「雲端有沒有被別台電腦改過」
create or replace function public.workbench_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists workbench_touch on public.workbench_data;
create trigger workbench_touch before insert or update on public.workbench_data
  for each row execute function public.workbench_touch();

-- 每位老師的資料上限約 5 MB（一般一個班一學年遠低於這個量）
alter table public.workbench_data drop constraint if exists workbench_size;
alter table public.workbench_data add constraint workbench_size check (pg_column_size(data) < 5242880);
