-- 004_guides_workbooks.sql
-- 학습 가이드(F6)·문제집 추천(F7): study_tips에 과목·단계, workbooks에 출판사·학년·수준 추가
-- 003_study_blocks.sql 실행 후 Supabase SQL Editor에서 실행. 여러 번 실행해도 안전함.

-- =========================================================
-- 1. study_tips: 과목별 단계 멘트
--    subject·phase가 비어 있는 기존 행은 공통 학습 팁으로 그대로 둔다.
--    subject는 분류명(국어·수학·영어·과학·사회·기타)
-- =========================================================

alter table public.study_tips add column if not exists subject text;
alter table public.study_tips add column if not exists phase text
  check (phase in ('concept', 'practice', 'final'));

create unique index if not exists study_tips_subject_phase_key
  on public.study_tips (subject, phase)
  where subject is not null and phase is not null;

-- 작업지시서 3장 F6 멘트 (기타는 명세에 없어 따로 정함). 다시 실행하면 내용을 이 값으로 맞춘다
insert into public.study_tips (title, content, category, subject, phase)
values
  ('국어 · 개념', '교과서 지문을 2회 읽고 주제·표현법을 정리하세요', '학습 가이드', '국어', 'concept'),
  ('국어 · 문제풀이', '작품별 기출 문제를 풀고 근거를 지문에서 찾아 표시하세요', '학습 가이드', '국어', 'practice'),
  ('국어 · 실전', '시간을 재며 모의고사를 풀고 틀린 유형을 다시 보세요', '학습 가이드', '국어', 'final'),
  ('수학 · 개념', '개념과 공식을 직접 유도해 보고 예제를 풀어보세요', '학습 가이드', '수학', 'concept'),
  ('수학 · 문제풀이', '유형별로 하루 20문제, 틀린 문제는 오답노트에 적으세요', '학습 가이드', '수학', 'practice'),
  ('수학 · 실전', '오답노트 문제를 다시 풀고 서술형을 연습하세요', '학습 가이드', '수학', 'final'),
  ('영어 · 개념', '본문을 해석하고 단어·문법 포인트를 암기하세요', '학습 가이드', '영어', 'concept'),
  ('영어 · 문제풀이', '본문 변형 문제를 풀고 문법 오답을 정리하세요', '학습 가이드', '영어', 'practice'),
  ('영어 · 실전', '본문을 빈칸 없이 떠올리며 서술형을 대비하세요', '학습 가이드', '영어', 'final'),
  ('과학 · 개념', '개념을 그림·도표로 정리하고 실험 과정을 이해하세요', '학습 가이드', '과학', 'concept'),
  ('과학 · 문제풀이', '실험·그래프 해석 문제를 집중적으로 푸세요', '학습 가이드', '과학', 'practice'),
  ('과학 · 실전', '헷갈리는 개념을 비교표로 만들어 최종 점검하세요', '학습 가이드', '과학', 'final'),
  ('사회 · 개념', '단원별 핵심 용어와 흐름을 마인드맵으로 정리하세요', '학습 가이드', '사회', 'concept'),
  ('사회 · 문제풀이', '자료·지도·통계 해석 문제를 풀어보세요', '학습 가이드', '사회', 'practice'),
  ('사회 · 실전', '용어 빈칸 테스트로 암기를 확인하세요', '학습 가이드', '사회', 'final'),
  ('기타 · 개념', '교과서 핵심 내용을 소단원별로 요약 노트에 정리하세요', '학습 가이드', '기타', 'concept'),
  ('기타 · 문제풀이', '단원별 기본 문제를 풀고 틀린 부분은 교과서에서 다시 확인하세요', '학습 가이드', '기타', 'practice'),
  ('기타 · 실전', '요약 노트를 보며 핵심 내용을 소리 내어 설명해 보세요', '학습 가이드', '기타', 'final')
on conflict (subject, phase) where subject is not null and phase is not null
do update set title = excluded.title, content = excluded.content, category = excluded.category;

-- =========================================================
-- 2. workbooks: 출판사·학년·수준 (F7 필터)
--    grade가 비어 있으면 모든 학년에 해당하는 문제집으로 본다.
-- =========================================================

alter table public.workbooks add column if not exists publisher text;
alter table public.workbooks add column if not exists grade text
  check (grade in ('중1', '중2', '중3', '고1', '고2', '고3'));
alter table public.workbooks add column if not exists level text
  check (level in ('기초', '실력', '심화'));

create index if not exists workbooks_subject_idx on public.workbooks (subject);
