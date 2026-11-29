-- seed.sql
-- study_tips, workbooks 테스트용 샘플 데이터
-- 마이그레이션(001~004)을 모두 실행한 뒤 실행. 같은 title이 이미 있으면 건너뛰므로 여러 번 실행해도 중복되지 않음.
-- 아래 문제집은 화면 확인용 가짜 샘플이다. 실제 문제집(F7, 최소 30권)은 서점에서 판매 여부를 확인하고 따로 넣는다.

insert into public.study_tips (title, content, category)
select v.title, v.content, v.category
from (values
  ('포모도로 기법', '25분 집중하고 5분 쉬는 것을 4번 반복한 뒤 15~30분 길게 쉬세요.', '집중력'),
  ('공부 환경 정리', '휴대폰은 다른 방에 두고, 책상에는 지금 공부할 자료만 올려두세요.', '집중력'),
  ('능동적 회상', '책을 덮고 방금 배운 내용을 떠올려 적어 보세요. 다시 읽는 것보다 기억에 오래 남습니다.', '암기'),
  ('간격 반복', '배운 지 1일, 3일, 7일, 14일 뒤에 복습하면 장기 기억으로 넘어갑니다.', '암기'),
  ('오답 노트', '틀린 문제는 왜 틀렸는지 한 줄로 적고, 일주일 뒤 다시 풀어 보세요.', '문제풀이'),
  ('시간 재고 풀기', '실전처럼 시간을 정해 두고 풀면 시험장에서 시간 배분이 쉬워집니다.', '문제풀이'),
  ('작은 목표 세우기', '"수학 공부"보다 "3단원 예제 10문제"처럼 끝이 분명한 목표를 세우세요.', '계획'),
  ('주간 회고', '일요일마다 이번 주 계획 달성률을 확인하고 다음 주 계획을 조정하세요.', '계획'),
  ('충분한 수면', '잠자는 동안 낮에 배운 내용이 정리됩니다. 밤샘보다 7시간 이상 자는 것이 효율적입니다.', '생활')
) as v(title, content, category)
where not exists (
  select 1 from public.study_tips t where t.title = v.title
);

insert into public.workbooks (title, subject, description, total_units)
select v.title, v.subject, v.description, v.total_units
from (values
  ('수학 기본 개념서', '수학', '중고등 수학의 핵심 개념과 기본 예제', 12),
  ('수학 실전 문제집', '수학', '단원별 실전 문제와 모의고사 3회분', 10),
  ('영어 독해 연습', '영어', '지문 유형별 독해 전략과 연습 문제', 20),
  ('영어 필수 단어 1800', '영어', '하루 60단어씩 30일 완성', 30),
  ('국어 문학 작품 분석', '국어', '현대시·현대소설·고전 주요 작품 해설', 15),
  ('과학 통합 개념 정리', '과학', '물리·화학·생명·지구과학 핵심 정리', 16),
  ('한국사 한 권 정리', '한국사', '선사 시대부터 현대사까지 시대별 정리', 8)
) as v(title, subject, description, total_units)
where not exists (
  select 1 from public.workbooks w where w.title = v.title
);

-- 샘플 문제집의 학년·수준 (004에서 추가된 컬럼). 이미 값이 있으면 건드리지 않음
update public.workbooks w
set grade = v.grade, level = v.level
from (values
  ('수학 기본 개념서', '고1', '기초'),
  ('수학 실전 문제집', '고1', '심화'),
  ('영어 독해 연습', null, '실력'),
  ('영어 필수 단어 1800', null, '기초'),
  ('국어 문학 작품 분석', '고2', '실력'),
  ('과학 통합 개념 정리', '고1', '기초'),
  ('한국사 한 권 정리', null, '실력')
) as v(title, grade, level)
where w.title = v.title and w.level is null;
