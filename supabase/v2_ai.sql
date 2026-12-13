-- v0.12.0 AI 小幫手：每個帳號每天的使用次數（避免被濫用）
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（重複執行也沒關係）

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;

-- 自己只能看自己的用量
drop policy if exists "ai_usage read own" on public.ai_usage;
create policy "ai_usage read own" on public.ai_usage for select using (auth.uid() = user_id);

-- 用一次加一次；超過上限回傳 -1。台北時間換日。
create or replace function public.ai_bump(max_per_day int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Taipei')::date;
  n int;
begin
  if uid is null then
    return -1;
  end if;
  insert into ai_usage (user_id, day, count) values (uid, today, 1)
  on conflict (user_id, day) do update set count = ai_usage.count + 1
  where ai_usage.count < max_per_day
  returning count into n;
  return coalesce(n, -1);
end;
$$;

revoke all on function public.ai_bump(int) from public, anon;
grant execute on function public.ai_bump(int) to authenticated;
