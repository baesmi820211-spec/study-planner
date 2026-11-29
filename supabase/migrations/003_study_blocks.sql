-- 003_study_blocks.sql
-- 자동 스케줄(작업지시서 3장 F3): exams에 분량·난이도·중요도 추가, study_blocks(날짜별 학습 블록) 추가
-- 002_exams_settings.sql 실행 후 Supabase SQL Editor에서 실행. 여러 번 실행해도 안전함.

-- =========================================================
-- 1. exams: 스케줄 가중치용 컬럼 (시험일정 시트의 선택 컬럼)
-- =========================================================

alter table public.exams add column if not exists scope      text;
alter table public.exams add column if not exists amount     int not null default 1 check (amount > 0);
alter table public.exams add column if not exists difficulty int not null default 2 check (difficulty between 1 and 3);
alter table public.exams add column if not exists importance int not null default 2 check (importance between 1 and 3);

-- replace_exams가 새 컬럼도 저장하도록 다시 만든다 (값이 없으면 기본값)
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

  insert into public.exams (user_id, title, subject, exam_date, target_score, scope, amount, difficulty, importance)
  select v_uid, r.title, r.subject, r.exam_date, r.target_score, r.scope,
         coalesce(r.amount, 1), coalesce(r.difficulty, 2), coalesce(r.importance, 2)
  from jsonb_to_recordset(p_rows) as r(
    title text, subject text, exam_date date, target_score int,
    scope text, amount int, difficulty int, importance int
  );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.replace_exams(jsonb) from public, anon;
grant execute on function public.replace_exams(jsonb) to authenticated;

-- =========================================================
-- 2. study_blocks: 날짜별·시험별 학습 블록 (30분 단위)
--    exam_id는 동기화 때 exams가 통째로 교체되므로 삭제 시 null.
--    지난 날짜의 블록은 기록으로 남기므로 exam_title·subject를 따로 둔다.
-- =========================================================

create table if not exists public.study_blocks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  exam_id       uuid references public.exams(id) on delete set null,
  block_date    date not null,
  subject       text not null,
  exam_title    text not null,
  scope         text,
  -- concept: 개념 정리, practice: 문제풀이, final: 실전·오답 복습, review: 시험 전날 총정리
  phase         text not null check (phase in ('concept', 'practice', 'final', 'review')),
  minutes       int not null check (minutes > 0 and minutes % 30 = 0),
  is_completed  boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists study_blocks_user_id_block_date_idx on public.study_blocks (user_id, block_date);

alter table public.study_blocks enable row level security;

drop policy if exists "study_blocks_select_own" on public.study_blocks;
create policy "study_blocks_select_own" on public.study_blocks
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- exam_id는 비어 있거나 본인의 exams 행이어야 한다
drop policy if exists "study_blocks_insert_own" on public.study_blocks;
create policy "study_blocks_insert_own" on public.study_blocks
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (exam_id is null or exists (
      select 1 from public.exams e where e.id = exam_id and e.user_id = (select auth.uid())
    ))
  );

drop policy if exists "study_blocks_update_own" on public.study_blocks;
create policy "study_blocks_update_own" on public.study_blocks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (exam_id is null or exists (
      select 1 from public.exams e where e.id = exam_id and e.user_id = (select auth.uid())
    ))
  );

drop policy if exists "study_blocks_delete_own" on public.study_blocks;
create policy "study_blocks_delete_own" on public.study_blocks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- =========================================================
-- 3. p_from 이후 블록을 새 스케줄로 교체 (한 트랜잭션)
--    p_from 이전(지난 날짜) 블록은 기록으로 남긴다.
--    같은 날짜·과목·시험명·단계의 블록이 완료돼 있었다면 완료 표시를 이어받는다.
-- =========================================================

create or replace function public.replace_study_blocks(p_from date, p_rows jsonb)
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

  with old as (
    delete from public.study_blocks
    where user_id = v_uid and block_date >= p_from
    returning block_date, subject, exam_title, phase, is_completed
  )
  insert into public.study_blocks
    (user_id, exam_id, block_date, subject, exam_title, scope, phase, minutes, is_completed)
  select v_uid, r.exam_id, r.block_date, r.subject, r.exam_title, r.scope, r.phase, r.minutes,
         exists (
           select 1 from old o
           where o.is_completed
             and o.block_date = r.block_date
             and o.subject = r.subject
             and o.exam_title = r.exam_title
             and o.phase = r.phase
         )
  from jsonb_to_recordset(p_rows) as r(
    exam_id uuid, block_date date, subject text, exam_title text,
    scope text, phase text, minutes int
  );

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.replace_study_blocks(date, jsonb) from public, anon;
grant execute on function public.replace_study_blocks(date, jsonb) to authenticated;
