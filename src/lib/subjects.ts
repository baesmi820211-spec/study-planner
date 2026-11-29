/**
 * 과목 분류·학습 가이드 멘트(F6)·문제집 추천(F7)·색상·진도율. DB에 의존하지 않는 순수 함수.
 */
import type { Phase } from "@/lib/scheduler";

export const CATEGORIES = ["국어", "수학", "영어", "과학", "사회", "기타"] as const;
export type SubjectCategory = (typeof CATEGORIES)[number];

export const isCategory = (v: unknown): v is SubjectCategory => CATEGORIES.includes(v as SubjectCategory);

/** 과목명에 이 말이 들어 있으면 그 분류. 위에서부터 검사한다 (예: "영어 문법"은 영어) */
const CATEGORY_KEYWORDS: [SubjectCategory, string[]][] = [
  ["국어", ["국어", "문학", "독서", "화법", "작문", "언어와"]],
  ["수학", ["수학", "미적분", "확률", "기하", "대수"]],
  ["영어", ["영어", "english"]],
  ["과학", ["과학", "물리", "화학", "생명", "지구"]],
  ["사회", ["사회", "역사", "한국사", "세계사", "동아시아", "지리", "윤리", "정치", "경제"]],
];

export function categoryOf(subject: string): SubjectCategory {
  const s = subject.toLowerCase();
  return CATEGORY_KEYWORDS.find(([, words]) => words.some((w) => s.includes(w)))?.[0] ?? "기타";
}

export type GuideStage = "concept" | "practice" | "final";
export const GUIDE_STAGES: GuideStage[] = ["concept", "practice", "final"];

/**
 * 작업지시서 3장 F6 멘트. "기타"는 명세에 없어 따로 만든 것.
 * study_tips(subject·phase가 있는 행)가 우선이고, DB에 없을 때 이 값을 쓴다.
 */
export const GUIDES: Record<SubjectCategory, Record<GuideStage, string>> = {
  국어: {
    concept: "교과서 지문을 2회 읽고 주제·표현법을 정리하세요",
    practice: "작품별 기출 문제를 풀고 근거를 지문에서 찾아 표시하세요",
    final: "시간을 재며 모의고사를 풀고 틀린 유형을 다시 보세요",
  },
  수학: {
    concept: "개념과 공식을 직접 유도해 보고 예제를 풀어보세요",
    practice: "유형별로 하루 20문제, 틀린 문제는 오답노트에 적으세요",
    final: "오답노트 문제를 다시 풀고 서술형을 연습하세요",
  },
  영어: {
    concept: "본문을 해석하고 단어·문법 포인트를 암기하세요",
    practice: "본문 변형 문제를 풀고 문법 오답을 정리하세요",
    final: "본문을 빈칸 없이 떠올리며 서술형을 대비하세요",
  },
  과학: {
    concept: "개념을 그림·도표로 정리하고 실험 과정을 이해하세요",
    practice: "실험·그래프 해석 문제를 집중적으로 푸세요",
    final: "헷갈리는 개념을 비교표로 만들어 최종 점검하세요",
  },
  사회: {
    concept: "단원별 핵심 용어와 흐름을 마인드맵으로 정리하세요",
    practice: "자료·지도·통계 해석 문제를 풀어보세요",
    final: "용어 빈칸 테스트로 암기를 확인하세요",
  },
  기타: {
    concept: "교과서 핵심 내용을 소단원별로 요약 노트에 정리하세요",
    practice: "단원별 기본 문제를 풀고 틀린 부분은 교과서에서 다시 확인하세요",
    final: "요약 노트를 보며 핵심 내용을 소리 내어 설명해 보세요",
  },
};

export const PHASE_LABELS: Record<Phase, string> = {
  concept: "개념 정리",
  practice: "문제풀이",
  final: "실전·오답 복습",
  review: "시험 전날 총정리",
};

/** study_tips 중 과목 단계 멘트 행 */
export type StageTip = { subject: string; phase: GuideStage; content: string };

/** 분류의 단계별 멘트. DB 값이 있으면 그것을, 없으면 기본값 */
export function stageGuides(category: SubjectCategory, tips: StageTip[] = []): Record<GuideStage, string> {
  const result = { ...GUIDES[category] };
  for (const t of tips) if (t.subject === category && t.content.trim()) result[t.phase] = t.content;
  return result;
}

/** 과목·단계에 맞는 학습 멘트. 시험 전날 총정리는 실전 단계 멘트를 쓴다 */
export function guideFor(subject: string, phase: Phase, tips: StageTip[] = []): string {
  return stageGuides(categoryOf(subject), tips)[phase === "review" ? "final" : phase];
}

export const STAGE_LABELS: Record<GuideStage, string> = {
  concept: "개념",
  practice: "문제풀이",
  final: "실전",
};

// ---------------------------------------------------------------------------
// 문제집 (F7)

export const GRADES = ["중1", "중2", "중3", "고1", "고2", "고3"] as const;
export type Grade = (typeof GRADES)[number];
export const LEVELS = ["기초", "실력", "심화"] as const;
export type Level = (typeof LEVELS)[number];

export type Workbook = {
  id: string;
  title: string;
  subject: string;
  publisher: string | null;
  description: string | null;
  total_units: number;
  /** null이면 모든 학년 */
  grade: Grade | null;
  level: Level | null;
};

/** "고1", "고 1", "고등학교 1학년", "중3학년" → 학년. 알 수 없으면 null */
export function parseGrade(raw: unknown): Grade | null {
  if (typeof raw !== "string") return null;
  const m = raw.replace(/\s+/g, "").match(/^(중|고)(?:등학교|학교)?([1-3])(?:학년)?$/);
  return m ? (`${m[1]}${m[2]}` as Grade) : null;
}

const levelRank = (l: Level | null) => (l === null ? LEVELS.length : LEVELS.indexOf(l));

/** 분류·학년·수준으로 거른다. 학년이 비어 있는 문제집은 어느 학년에도 보인다. 수준 → 이름순 */
export function filterWorkbooks(
  workbooks: Workbook[],
  { category, grade = null, level = null }: { category: SubjectCategory; grade?: Grade | null; level?: Level | null },
): Workbook[] {
  return workbooks
    .filter(
      (w) =>
        categoryOf(w.subject) === category &&
        (grade === null || w.grade === null || w.grade === grade) &&
        (level === null || w.level === level),
    )
    .sort((a, b) => levelRank(a.level) - levelRank(b.level) || a.title.localeCompare(b.title, "ko"));
}

/** 단계별로 먼저 권할 수준 */
const LEVEL_PREFERENCE: Record<Phase, Level[]> = {
  concept: ["기초", "실력", "심화"],
  practice: ["실력", "기초", "심화"],
  final: ["심화", "실력", "기초"],
  review: ["심화", "실력", "기초"],
};

/**
 * 달력 블록에 붙일 추천 문제집.
 * 같은 분류 중에서 ① 과목명이 같은 것(물리 → 물리) ② 분류 전체용(과학) ③ 나머지(화학) 순,
 * 그 안에서 단계에 맞는 수준(개념 → 기초, 문제풀이 → 실력, 실전 → 심화) 순, 그다음 이름순.
 */
export function recommendWorkbooks(
  workbooks: Workbook[],
  subject: string,
  phase: Phase,
  grade: Grade | null = null,
  count = 2,
): Workbook[] {
  const category = categoryOf(subject);
  const subjectRank = (w: Workbook) => (w.subject === subject ? 0 : w.subject === category ? 1 : 2);
  const pref = LEVEL_PREFERENCE[phase];
  const prefRank = (w: Workbook) => (w.level === null ? pref.length : pref.indexOf(w.level));

  return filterWorkbooks(workbooks, { category, grade })
    .sort((a, b) => subjectRank(a) - subjectRank(b) || prefRank(a) - prefRank(b) || a.title.localeCompare(b.title, "ko"))
    .slice(0, count);
}

// ---------------------------------------------------------------------------
// 색상

/** 흰 글씨와 대비가 충분한(4.5:1 이상) 색만 둔다 */
export const SUBJECT_PALETTE = [
  "#be123c", // rose-700
  "#1d4ed8", // blue-700
  "#6d28d9", // violet-700
  "#047857", // emerald-700
  "#b45309", // amber-700
  "#0e7490", // cyan-700
  "#c2410c", // orange-700
  "#be185d", // pink-700
  "#4d7c0f", // lime-700
  "#475569", // slate-600
] as const;

const CATEGORY_COLOR: Record<SubjectCategory, string> = {
  국어: SUBJECT_PALETTE[0],
  수학: SUBJECT_PALETTE[1],
  영어: SUBJECT_PALETTE[2],
  과학: SUBJECT_PALETTE[3],
  사회: SUBJECT_PALETTE[4],
  기타: SUBJECT_PALETTE[5],
};

/**
 * 과목마다 색을 정한다. 분류 대표색을 먼저 주고, 이미 쓰였으면(예: 물리·화학) 남은 색 중 첫 번째.
 * 과목 목록 순서와 상관없이 같은 결과가 나오도록 이름순으로 정한다.
 */
export function assignSubjectColors(subjects: Iterable<string>): Record<string, string> {
  const result: Record<string, string> = {};
  const used = new Set<string>();
  const sorted = [...new Set(subjects)].sort((a, b) => a.localeCompare(b, "ko"));

  for (const subject of sorted) {
    const preferred = CATEGORY_COLOR[categoryOf(subject)];
    const color = !used.has(preferred)
      ? preferred
      : (SUBJECT_PALETTE.find((c) => !used.has(c)) ?? SUBJECT_PALETTE[used.size % SUBJECT_PALETTE.length]);
    used.add(color);
    result[subject] = color;
  }
  return result;
}

// ---------------------------------------------------------------------------
// 진도율 (F5)

export type ProgressBlock = { subject: string; minutes: number; is_completed: boolean };
export type SubjectProgress = { subject: string; done: number; total: number; percent: number };

/** 과목별 완료 시간 / 전체 시간. 시험이 아니라 과목 기준으로 묶고 과목명순으로 돌려준다 */
export function subjectProgress(blocks: ProgressBlock[]): SubjectProgress[] {
  const map = new Map<string, { done: number; total: number }>();
  for (const b of blocks) {
    const p = map.get(b.subject) ?? { done: 0, total: 0 };
    p.total += b.minutes;
    if (b.is_completed) p.done += b.minutes;
    map.set(b.subject, p);
  }
  return [...map]
    .sort(([a], [b]) => a.localeCompare(b, "ko"))
    .map(([subject, { done, total }]) => ({
      subject,
      done,
      total,
      percent: total === 0 ? 0 : Math.round((done / total) * 100),
    }));
}
