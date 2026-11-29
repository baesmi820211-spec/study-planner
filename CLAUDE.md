@AGENTS.md

# study-planner

학습 계획을 세우고 관리하는 웹 앱.

## 기술 스택

- Next.js 16 (App Router, `src/app`) + React 19
- TypeScript (strict), import alias `@/*` → `src/*`
- Tailwind CSS v4 (`src/app/globals.css`에서 `@import "tailwindcss"`)
- ESLint (`eslint-config-next`)

## 명령어

- `npm run dev` — 개발 서버 (http://localhost:3000)
- `npm run build` — 프로덕션 빌드
- `npm run lint` — 린트
- `npm test` — Vitest 단위 테스트 (`src/**/*.test.ts`, `npm run test:watch`로 감시 모드)

## 규칙

- 환경 변수와 비밀값은 `.env.local`에만 둔다. `.gitignore`가 `.env*`, `.env.local`을 제외하므로 절대 커밋하지 않는다.
- 기본은 Server Component, 상호작용이 필요한 컴포넌트만 `"use client"`.
- Next.js 코드를 쓰기 전 `node_modules/next/dist/docs/`의 해당 가이드를 확인한다 (AGENTS.md 참고).

## 인증 (Supabase)

- 환경변수: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (`.env.example` 참고, 값은 `.env.local`에)
- 클라이언트: `src/lib/supabase/client.ts`(브라우저), `server.ts`(서버, 요청마다 생성), `proxy.ts`(세션 갱신)
- `src/proxy.ts`(Next 16에서 middleware → proxy): 세션 갱신 + 비로그인 시 `/login`으로 리다이렉트. 공개 경로는 `/login`, `/signup`, `/auth/*`
- 로그인/회원가입/로그아웃은 Server Action(`src/app/auth/actions.ts`), 인증 메일 링크는 `src/app/auth/confirm/route.ts`
- 서버에서 사용자 확인은 `supabase.auth.getClaims()` 사용 (`getSession()`은 서버에서 신뢰하지 않음)
- 세션·`searchParams`를 읽는 컴포넌트는 `<Suspense>` 안에 둔다 (안 그러면 빌드 에러)

## 기능 명세

> 작업지시서 중 받은 것은 3장(기능 명세)과 4장(DB 스키마 및 초기 데이터)이다. 나머지 장은 받는 대로 여기에 추가한다.

### 3장. 기능 명세

필수(MVP)를 먼저 끝내고 시간이 남으면 선택 기능을 한다.

| ID | 기능 | 동작 | 상태 |
|---|---|---|---|
| F1 | 로그인 | Supabase Auth(이메일 또는 Google), 사용자별 일정 분리 | 이메일 완료 |
| F2 | 구글시트 불러오기 | 시트 링크 입력 → [동기화] → 시험·범위 데이터 DB 저장 | 완료 |
| F3 | 자동 스케줄 생성 | 오늘부터 시험 전날까지 날짜별 과목 학습 블록 배분 | 완료 |
| F4 | 달력 화면 | 월/주 보기, 과목별 색상, 클릭 시 상세(범위·분량·멘트) | |
| F5 | 완료 체크 | 블록별 완료 표시(`study_blocks.is_completed`), 과목별 진도율(%) | |
| F6 | 과목별 학습 가이드 | 국어·수학·영어·과학·사회·기타, 단계(개념→문제풀이→실전)별 멘트 | |
| F7 | 문제집 추천 | 과목·학년·수준(기초/실력/심화) 필터 카드. `workbooks`에 과목당 수준별 2~3권, 최소 30권. 교재명·출판사는 실제 판매 중인지 확인 | |
| F8 | AI 맞춤 멘트 (선택) | Claude API로 진도·남은 기간에 맞춘 코칭 멘트 | |
| F9 | 일정 재계획 (선택) | 밀린 블록을 남은 날짜에 재배분 | |

**F3 스케줄링 규칙** — `src/lib/scheduler.ts`의 `generateSchedule()` (순수 함수, 테스트 `scheduler.test.ts`)

1. 가중치 = 분량(페이지/단원 수) × 난이도(1~3) × 중요도(1~3)
2. 하루 가능 시간을 가중치 비율로 나눈다. 블록 단위 30분 (남는 분은 버림)
3. 시험이 가까운 과목 우선. 시험 3일 전부터(D-3, D-2) 가중치 2배
4. 기간(오늘 ~ 시험 전날)의 앞 50% 개념(`concept`), 다음 30% 문제풀이(`practice`), 마지막 20% 실전(`final`)
5. 시험 전날은 그 과목 총정리(`review`)만, 휴식일은 비운다

구현에서 정한 것 (명세에 없던 부분):
- 블록은 하루·시험 하나당 1행, `minutes`는 30의 배수. 같은 날 시험이 여럿이면 그 전날 총정리를 가중치대로 나눈다.
- 하루 몫이 1블록이 안 되는 과목도 빠지지 않도록 남은 몫을 다음 날로 넘겨 쓴다. 동점이면 시험이 가까운 과목.
- 시트 입력: 시험일정 시트 선택 컬럼 `범위, 분량, 난이도, 중요도` (없으면 1, 2, 2). 설정 시트 `하루 공부시간`(시간) 또는 `하루 공부분`(분), 없으면 180분. `휴식일`은 쉼표로 구분한 날짜 목록.
- 동기화에서 시험일정이나 설정이 저장되면 `/api/sync`가 **오늘(한국 시간)부터**의 `study_blocks`를 다시 만든다 (`replace_study_blocks()`). 지난 날짜 블록은 기록으로 남고, 같은 날짜·과목·시험명·단계의 블록은 완료 표시를 이어받는다.
- 스키마: `supabase/migrations/003_study_blocks.sql` (exams 컬럼 추가 + `study_blocks` + RLS)

### 4장. 데이터베이스 스키마 및 초기 데이터

- 스키마: `supabase/migrations/001_init.sql` / 샘플 데이터: `supabase/seed.sql`
- Supabase SQL Editor에서 `001_init.sql` → `seed.sql` → `002_*` → `003_*` 순서로 실행한다. 모두 다시 실행해도 안전하다.
- 스키마를 바꿀 때는 `001_init.sql`을 고치지 말고 `002_*.sql`처럼 새 마이그레이션 파일을 추가한다.

| 테이블 | 구분 | 주요 컬럼 |
|---|---|---|
| `study_tips` | 공용 학습 팁 | `title`, `content`, `category` |
| `workbooks` | 공용 문제집 | `title`, `subject`, `description`, `total_units`(기본 1) |
| `study_plans` | 사용자별 공부 계획 | `user_id`, `title`, `target_date`, `is_completed` |
| `study_sessions` | 사용자별 공부 기록 | `user_id`, `plan_id`(→ `study_plans`, 삭제 시 null), `studied_minutes`(> 0), `memo`, `studied_at` |
| `workbook_progress` | 사용자별 문제집 진도 | `user_id`, `workbook_id`, `completed_units`(≥ 0), `updated_at`. (`user_id`, `workbook_id`) 유일 |

- 모든 PK는 `uuid` (`gen_random_uuid()`), 시각은 `timestamptz`. 사용자 테이블의 `user_id`는 `auth.users(id)` 참조, 회원 탈퇴 시 cascade 삭제.
- `workbook_progress.updated_at`은 UPDATE 시 트리거로 자동 갱신된다.

**RLS 정책** (5개 테이블 모두 RLS 활성화)

- `study_tips`, `workbooks`: 로그인한 사용자(`authenticated`)는 SELECT만 가능. 쓰기는 대시보드나 service role로만.
- `study_plans`, `study_sessions`, `workbook_progress`: `auth.uid() = user_id`인 본인 행만 SELECT/INSERT/UPDATE/DELETE.
- `study_sessions`에 쓸 때 `plan_id`는 비어 있거나 본인의 `study_plans` 행이어야 한다.
- INSERT할 때 앱 코드에서 `user_id`를 현재 사용자 id로 채워야 한다 (기본값 없음).

### 구글시트 동기화 (`/settings`, `POST /api/sync`)

- 스키마: `supabase/migrations/002_exams_settings.sql` — `exams`(사용자별 시험 일정), `user_settings`(시트 링크 2개 + 설정값 `settings jsonb`, 사용자당 1행), 둘 다 본인만 접근하는 RLS.
- 설정 페이지에서 링크 2개를 입력하고 "저장하고 동기화" → `/api/sync`가 링크 저장 → CSV 다운로드·파싱 → 저장 → 결과와 오류 목록 반환.
- 시험일정 시트 헤더: `시험명, 과목, 시험일` + 선택 `목표점수, 범위, 분량, 난이도, 중요도`. 동기화할 때마다 내 `exams`를 시트 내용으로 **통째로 교체**한다 (`replace_exams()` 함수, 한 트랜잭션).
  - 날짜: `2026-12-15`, `2026.12.15`, `2026/12/15`, `2026. 12. 15`(구글시트 한국어 형식) 허용. 없는 날짜(2/30 등)는 오류.
  - 목표점수: 비어 있거나 0~100 정수.
- 설정 시트 헤더: `항목, 값`. 이름이 `분/시간/수/점수`로 끝나는 항목은 숫자여야 한다. 중복 항목은 첫 값만 쓴다.
- 형식이 틀린 행은 건너뛰고 `{ sheet, row, message }` 오류로 돌려준다. 시트 전체를 못 읽으면(링크·공유·헤더 문제) 그 시트의 기존 데이터는 그대로 둔다.
- 서버가 임의 주소로 요청하지 않도록 `https://docs.google.com/spreadsheets/...` 링크만 받는다. 일반 공유 링크(`/edit#gid=`)는 CSV export 주소로 바꿔 준다.
- 코드: `src/lib/csv.ts`(CSV 파서), `src/lib/sync/parsers.ts`(행 검증), `src/lib/sync/sheets.ts`(링크 변환·다운로드), `src/app/api/sync/route.ts`, `src/app/settings/page.tsx`, `src/components/sync-form.tsx`
- `/api/*`는 proxy가 `/login`으로 리다이렉트하지 않고 라우트가 직접 401 JSON을 돌려준다.
