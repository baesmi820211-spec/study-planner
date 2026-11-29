-- 001_init.sql
-- study-planner 초기 스키마: 테이블 5개 + RLS 정책
-- Supabase SQL Editor에서 실행. 여러 번 실행해도 안전하도록 작성함.

-- =========================================================
-- 1. 공용 테이블
-- =========================================================

-- 공용 학습 팁
create table if not exists public.study_tips (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  content     text not null,
  category    text not null,
  created_at  timestamptz not null default now()
);

-- 공용 문제집
create table if not exists public.workbooks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  subject      text not null,
  description  text,
  total_units  int not null default 1,
  created_at   timestamptz not null default now()
);

-- =========================================================
-- 2. 사용자별 테이블
-- =========================================================

-- 사용자별 공부 계획
create table if not exists public.study_plans (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  title         text not null,
  target_date   date,
  is_completed  boolean not null default false,
  created_at    timestamptz not null default now()
);

-- 사용자별 공부 기록
create table if not exists public.study_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  plan_id          uuid references public.study_plans(id) on delete set null,
  studied_minutes  int not null check (studied_minutes > 0),
  memo             text,
  studied_at       timestamptz not null default now()
);

-- 사용자별 문제집 진도
create table if not exists public.workbook_progress (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  workbook_id      uuid not null references public.workbooks(id) on delete cascade,
  completed_units  int not null default 0 check (completed_units >= 0),
  updated_at       timestamptz not null default now(),
  unique (user_id, workbook_id)
);

-- 사용자별 조회용 인덱스 (workbook_progress는 unique 제약이 user_id 인덱스 역할을 함)
create index if not exists study_plans_user_id_idx    on public.study_plans (user_id);
create index if not exists study_sessions_user_id_idx on public.study_sessions (user_id, studied_at desc);
create index if not exists study_sessions_plan_id_idx on public.study_sessions (plan_id);
create index if not exists workbook_progress_workbook_id_idx on public.workbook_progress (workbook_id);

-- workbook_progress.updated_at 자동 갱신
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists workbook_progress_set_updated_at on public.workbook_progress;
create trigger workbook_progress_set_updated_at
  before update on public.workbook_progress
  for each row execute function public.set_updated_at();

-- =========================================================
-- 3. RLS 활성화
-- =========================================================

alter table public.study_tips        enable row level security;
alter table public.workbooks         enable row level security;
alter table public.study_plans       enable row level security;
alter table public.study_sessions    enable row level security;
alter table public.workbook_progress enable row level security;

-- =========================================================
-- 4. RLS 정책
--    auth.uid()를 (select auth.uid())로 감싸면 행마다가 아니라 쿼리당 한 번만 평가됨
-- =========================================================

-- study_tips: 로그인한 사용자는 조회만 가능
drop policy if exists "study_tips_select_authenticated" on public.study_tips;
create policy "study_tips_select_authenticated" on public.study_tips
  for select to authenticated
  using (true);

-- workbooks: 로그인한 사용자는 조회만 가능
drop policy if exists "workbooks_select_authenticated" on public.workbooks;
create policy "workbooks_select_authenticated" on public.workbooks
  for select to authenticated
  using (true);

-- study_plans: 본인 데이터만
drop policy if exists "study_plans_select_own" on public.study_plans;
create policy "study_plans_select_own" on public.study_plans
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "study_plans_insert_own" on public.study_plans;
create policy "study_plans_insert_own" on public.study_plans
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "study_plans_update_own" on public.study_plans;
create policy "study_plans_update_own" on public.study_plans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "study_plans_delete_own" on public.study_plans;
create policy "study_plans_delete_own" on public.study_plans
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- study_sessions: 본인 데이터만
-- 쓰기 시 plan_id는 비어 있거나 본인 계획이어야 함 (남의 계획에 기록을 붙이지 못하게)
drop policy if exists "study_sessions_select_own" on public.study_sessions;
create policy "study_sessions_select_own" on public.study_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "study_sessions_insert_own" on public.study_sessions;
create policy "study_sessions_insert_own" on public.study_sessions
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      plan_id is null
      or exists (
        select 1 from public.study_plans p
        where p.id = plan_id and p.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "study_sessions_update_own" on public.study_sessions;
create policy "study_sessions_update_own" on public.study_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (
      plan_id is null
      or exists (
        select 1 from public.study_plans p
        where p.id = plan_id and p.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "study_sessions_delete_own" on public.study_sessions;
create policy "study_sessions_delete_own" on public.study_sessions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- workbook_progress: 본인 데이터만
drop policy if exists "workbook_progress_select_own" on public.workbook_progress;
create policy "workbook_progress_select_own" on public.workbook_progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "workbook_progress_insert_own" on public.workbook_progress;
create policy "workbook_progress_insert_own" on public.workbook_progress
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "workbook_progress_update_own" on public.workbook_progress;
create policy "workbook_progress_update_own" on public.workbook_progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "workbook_progress_delete_own" on public.workbook_progress;
create policy "workbook_progress_delete_own" on public.workbook_progress
  for delete to authenticated
  using ((select auth.uid()) = user_id);
