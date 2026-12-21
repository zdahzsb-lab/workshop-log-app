-- 设备维护与工作日志 · Supabase 建表与安全策略
-- 用法：Supabase 后台 → SQL Editor → New query → 整段粘贴 → Run。
-- 可重复运行（不会清空已有数据）。
-- 安全模型：两张表都开启 RLS；仅 authenticated 角色可读写，且 user_id 必须等于 auth.uid()。
-- 删除采用 deleted_at 软删除，所以不授予 DELETE 权限。
-- 请勿在任何前端代码或环境变量里使用 service_role / secret 私钥。
begin;
create table if not exists public.work_logs (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id uuid not null default gen_random_uuid(),
 log_date date not null default current_date,
 equipment_code text not null check (length(trim(equipment_code)) > 0),
 project_code text not null default '', channel text not null default '',
 fault_codes text[] not null default '{}', tags text[] not null default '{}',
 description text not null default '',
 status text not null default 'pending' check(status in ('pending','observing','quoted','do_not_touch','done')),
 is_sample boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 deleted_at timestamptz, primary key(user_id,id)
);
create index if not exists work_logs_date on public.work_logs(user_id,log_date desc);
create index if not exists work_logs_updated on public.work_logs(user_id,updated_at);
create index if not exists work_logs_equipment on public.work_logs(user_id,equipment_code);
create table if not exists public.work_options (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check(kind in ('tags','fault_codes','project_code')),
 name text not null check(length(trim(name))>0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 deleted_at timestamptz, primary key(user_id,kind,name)
);
create index if not exists work_options_updated on public.work_options(user_id,updated_at);

create or replace function public.work_stamp() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then new.created_at:=old.created_at; end if;
 new.updated_at:=clock_timestamp(); return new;
end; $$;
do $$
declare t text;
begin
 foreach t in array array['work_logs','work_options'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update on public.%I to authenticated',t);
  execute format('drop policy if exists own_rows on public.%I',t);
  execute format('create policy own_rows on public.%I for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id)',t);
  execute format('drop trigger if exists stamp on public.%I',t);
  execute format('create trigger stamp before insert or update on public.%I for each row execute function public.work_stamp()',t);
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end; $$;
commit;
