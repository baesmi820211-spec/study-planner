-- 002_exams_settings.sql
-- 구글시트 동기화용 테이블: exams(시험 일정), user_settings(시트 링크 + 설정값)
-- 001_init.sql 실행 후 Supabase SQL Editor에서 실행. 여러 번 실행해도 안전함.

-- =========================================================
-- 1. 테이블
-- =========================================================

-- 사용자별 시험 일정 (시험일정 시트에서 동기화)
create table if not exists public.exams (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  title         text not null,
  subject       text not null,
  exam_date     date not null,
  target_score  int check (target_score between 0 and 100),
  created_at    timestamptz not null default now()
);

create index if not exists exams_user_id_exam_date_idx on public.exams (user_id, exam_date);

-- 사용자별 설정: 시트 CSV 링크 2개와 설정 시트 값(key → value)
create table if not exists public.user_settings (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  exam_csv_url      text,
  settings_csv_url  text,
  settings          jsonb not null default '{}'::jsonb,
  synced_at         timestamptz,
  updated_at        timestamptz not null default now()
);

-- updated_at 자동 갱신 (set_updated_at 함수는 001_init.sql에서 만듦)
drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- =========================================================
-- 2. RLS: 본인 데이터만
-- =========================================================

alter table public.exams         enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "exams_select_own" on public.exams;
create policy "exams_select_own" on public.exams
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "exams_insert_own" on public.exams;
create policy "exams_insert_own" on public.exams
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "exams_update_own" on public.exams;
create policy "exams_update_own" on public.exams
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "exams_delete_own" on public.exams;
create policy "exams_delete_own" on public.exams
  for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own" on public.user_settings
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =========================================================
-- 3. 시험 일정 통째로 교체 (삭제 + 삽입을 한 트랜잭션으로)
--    security invoker라 위 RLS가 그대로 적용됨
-- =========================================================

create or replace function public.replace_exams(p_rows jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count int;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  delete from public.exams where user_id = v_uid;

  insert into public.exams (user_id, title, subject, exam_date, target_score)
  select v_uid, r.title, r.subject, r.exam_date, r.target_score
  from jsonb_to_recordset(p_rows) as r(title text, subject text, exam_date date, target_score int);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.replace_exams(jsonb) from public, anon;
grant execute on function public.replace_exams(jsonb) to authenticated;
