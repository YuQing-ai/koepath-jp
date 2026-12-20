-- ============================================================================
-- KoePath 声道 v2.0 — Supabase Cloud Sync Schema & Row-Level Security (RLS)
-- 在 Supabase 控制台 → SQL Editor → New query 粘贴本文件全部内容并点击 Run 即可！
-- 支持任意邮箱注册/登录，数据严格按 auth.uid() 隔离，其他人无法读取或修改。
-- ============================================================================

-- 1. 用户学习进度云同步主表（每用户 1 行结构化 JSONB + 逐条 updated_at LWW 合并）
create table if not exists public.koepath_user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  schema_version integer not null default 2,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 授予已登录用户（authenticated）对主表的表级读写权限（新版 Supabase 默认不再自动授予）
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.koepath_user_state to authenticated;

-- 启用行级安全策略（RLS）
alter table public.koepath_user_state enable row level security;

drop policy if exists "Users can read own state" on public.koepath_user_state;
create policy "Users can read own state"
  on public.koepath_user_state
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own state" on public.koepath_user_state;
create policy "Users can insert own state"
  on public.koepath_user_state
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own state" on public.koepath_user_state;
create policy "Users can update own state"
  on public.koepath_user_state
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 自动刷新 updated_at
create or replace function public.koepath_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_koepath_user_state_updated on public.koepath_user_state;
create trigger trg_koepath_user_state_updated
  before update on public.koepath_user_state
  for each row execute function public.koepath_touch_updated_at();

-- 2. 私有录音文件存储桶（月度对比录音 / 睡前独白 / 教材跟读录音跨端互通）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'koepath-recordings',
  'koepath-recordings',
  false,
  26214400, -- 单条录音上限 25 MB
  array['audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/aac']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 26214400;

-- 仅允许本人读写自己 uid 目录下的录音：{user_id}/{filename}
drop policy if exists "Users can read own recordings" on storage.objects;
create policy "Users can read own recordings"
  on storage.objects
  for select
  using (
    bucket_id = 'koepath-recordings'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can upload own recordings" on storage.objects;
create policy "Users can upload own recordings"
  on storage.objects
  for insert
  with check (
    bucket_id = 'koepath-recordings'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can update own recordings" on storage.objects;
create policy "Users can update own recordings"
  on storage.objects
  for update
  using (
    bucket_id = 'koepath-recordings'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can delete own recordings" on storage.objects;
create policy "Users can delete own recordings"
  on storage.objects
  for delete
  using (
    bucket_id = 'koepath-recordings'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
