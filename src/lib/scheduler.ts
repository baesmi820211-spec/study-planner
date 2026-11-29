/**
 * 자동 스케줄 생성 (작업지시서 3장 F3). DB·현재 시각에 의존하지 않는 순수 함수만 둔다.
 *
 * 규칙
 * 1. 과목별 가중치 = 분량 × 난이도(1~3) × 중요도(1~3)
 * 2. 하루 가능 시간을 가중치 비율로 나눠 과목별 시간을 정한다. 블록 단위는 30분.
 * 3. 시험일이 가까운 과목을 우선 배치한다. 시험 3일 전부터(D-3, D-2) 가중치를 BOOST_FACTOR배로 키운다.
 * 4. 학습 단계: 기간(오늘 ~ 시험 전날)의 앞 50% 개념, 다음 30% 문제풀이, 마지막 20% 실전.
 * 5. 시험 전날(D-1)은 그 과목 총정리만 배치한다. 휴식일은 비운다.
 *
 * 날짜는 모두 "YYYY-MM-DD" 문자열(달력 날짜)로 다룬다.
 */
import { parseRestDays } from "@/lib/sync/parsers";

export const BLOCK_MINUTES = 30;
/** 시험 며칠 전부터 비중을 키우는지 (D-3부터) */
export const BOOST_DAYS = 3;
export const BOOST_FACTOR = 2;
/** 시트에 하루 가능 시간이 없을 때 */
export const DEFAULT_DAILY_MINUTES = 180;
/** 시험일을 잘못 입력해 수십 년 뒤로 잡혀도 블록이 끝없이 생기지 않도록 */
export const MAX_DAYS = 366;

/** concept: 개념 정리, practice: 문제풀이, final: 실전·오답 복습, review: 시험 전날 총정리 */
export type Phase = "concept" | "practice" | "final" | "review";

export type ScheduleExam = {
  id?: string | null;
  title: string;
  subject: string;
  exam_date: string;
  scope?: string | null;
  /** 범위 분량 (페이지 또는 단원 수, 1 이상) */
  amount: number;
  /** 1~3 */
  difficulty: number;
  /** 1~3 */
  importance: number;
};

export type ScheduleInput = {
  exams: ScheduleExam[];
  /** 스케줄 시작일 (보통 오늘) */
  today: string;
  /** 하루 가능 시간(분). 30분 단위로 내림한다 */
  dailyMinutes: number;
  /** 블록을 두지 않는 날 */
  restDays?: Iterable<string>;
};

/** 하루·시험 하나당 블록 1개. minutes는 30의 배수 */
export type StudyBlock = {
  date: string;
  exam_id: string | null;
  exam_title: string;
  subject: string;
  scope: string | null;
  phase: Phase;
  minutes: number;
};

// ---------------------------------------------------------------------------
// 날짜 유틸

const DAY_MS = 86_400_000;
const toUtc = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/** b - a (일) */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 주어진 시각의 해당 시간대 달력 날짜 (기본 한국 시간) */
export function toLocalDate(now: Date, timeZone = "Asia/Seoul"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// ---------------------------------------------------------------------------
// 규칙 1, 4

/** 규칙 1: 분량 × 난이도 × 중요도 */
export function examWeight(exam: Pick<ScheduleExam, "amount" | "difficulty" | "importance">): number {
  return exam.amount * exam.difficulty * exam.importance;
}

/**
 * 규칙 4: 기간 totalDays일 중 dayIndex(0부터)번째 날의 학습 단계.
 * 앞 50% 개념, 다음 30% 문제풀이, 나머지 20% 실전. (부동소수점 오차를 피하려고 정수로 비교)
 */
export function phaseFor(dayIndex: number, totalDays: number): Exclude<Phase, "review"> {
  if (dayIndex * 10 < totalDays * 5) return "concept";
  if (dayIndex * 10 < totalDays * 8) return "practice";
  return "final";
}

// ---------------------------------------------------------------------------
// 규칙 2, 3, 5

type Item = {
  exam: ScheduleExam;
  order: number;
  weight: number;
  /** 오늘부터 시험일까지 남은 일수 = 학습 기간(오늘 ~ 시험 전날) 일수 */
  days: number;
};

/**
 * slots개의 30분 블록을 가중치 비율대로 나눈다. 매번 몫(credit)이 가장 큰 시험에 1블록씩 준다.
 * credit을 날짜를 넘어 이어 쓰면, 하루 몫이 1블록이 안 되는 과목도 며칠에 걸쳐 제 비율만큼 받는다.
 * 동점이면 시험이 가까운 과목, 그다음 시트 순서 (규칙 3).
 */
function allocate(items: Item[], weights: number[], slots: number, credit: Map<number, number>, offset: number) {
  const total = weights.reduce((a, b) => a + b, 0);
  items.forEach((it, i) => credit.set(it.order, (credit.get(it.order) ?? 0) + (slots * weights[i]) / total));

  const counts = new Map<number, number>();
  for (let s = 0; s < slots; s++) {
    let best = items[0];
    for (const it of items.slice(1)) {
      const diff = credit.get(it.order)! - credit.get(best.order)!;
      const closer = it.days - offset < best.days - offset;
      if (diff > 1e-9 || (Math.abs(diff) <= 1e-9 && closer)) best = it;
    }
    credit.set(best.order, credit.get(best.order)! - 1);
    counts.set(best.order, (counts.get(best.order) ?? 0) + 1);
  }
  return counts;
}

export function generateSchedule({ exams, today, dailyMinutes, restDays = [] }: ScheduleInput): StudyBlock[] {
  const rest = new Set(restDays);
  const slots = Math.floor(Math.max(0, dailyMinutes) / BLOCK_MINUTES);

  const items: Item[] = exams
    .map((exam, order) => ({ exam, order, weight: examWeight(exam), days: diffDays(today, exam.exam_date) }))
    .filter((it) => it.days >= 1 && it.weight > 0); // 오늘이거나 지난 시험은 제외
  if (slots === 0 || items.length === 0) return [];

  const lastOffset = Math.min(Math.max(...items.map((it) => it.days)), MAX_DAYS);
  const credit = new Map<number, number>();
  const blocks: StudyBlock[] = [];

  for (let d = 0; d < lastOffset; d++) {
    const date = addDays(today, d);
    if (rest.has(date)) continue; // 규칙 5: 휴식일은 비운다

    const active = items.filter((it) => it.days - d >= 1);
    const eve = active.filter((it) => it.days - d === 1);

    let counts: Map<number, number>;
    let dayItems: Item[];
    if (eve.length > 0) {
      // 규칙 5: 시험 전날은 그 과목 총정리만. 같은 날 시험이 여럿이면 가중치대로 나눈다.
      dayItems = eve;
      counts = allocate(eve, eve.map((it) => it.weight), slots, new Map(), d);
    } else {
      // 규칙 2, 3
      dayItems = active;
      const weights = active.map((it) => it.weight * (it.days - d <= BOOST_DAYS ? BOOST_FACTOR : 1));
      counts = allocate(active, weights, slots, credit, d);
    }

    // 규칙 3: 하루 안에서도 시험이 가까운 과목부터
    const ordered = [...dayItems].sort((a, b) => a.days - b.days || a.order - b.order);
    for (const it of ordered) {
      const n = counts.get(it.order) ?? 0;
      if (n === 0) continue;
      blocks.push({
        date,
        exam_id: it.exam.id ?? null,
        exam_title: it.exam.title,
        subject: it.exam.subject,
        scope: it.exam.scope ?? null,
        phase: it.days - d === 1 ? "review" : phaseFor(d, it.days),
        minutes: n * BLOCK_MINUTES,
      });
    }
  }

  return blocks;
}

// ---------------------------------------------------------------------------
// 설정 시트 → 스케줄 옵션

const norm = (s: string) => s.replace(/\s+/g, "");
const HOUR_KEYS = ["하루공부시간", "하루가능시간", "하루학습시간"];
const MINUTE_KEYS = ["하루공부분", "하루가능분", "하루학습분"];
const REST_KEY = "휴식일";

/**
 * user_settings.settings(설정 시트 값)에서 하루 가능 시간과 휴식일을 꺼낸다.
 * - 하루 가능 시간: "하루 공부시간"(시간) 또는 "하루 공부분"(분). 가능/학습도 같은 뜻. 없으면 DEFAULT_DAILY_MINUTES
 * - 휴식일: 쉼표로 구분한 날짜 목록
 */
export function scheduleOptionsFromSettings(settings: Record<string, unknown>): {
  dailyMinutes: number;
  restDays: string[];
} {
  let dailyMinutes = DEFAULT_DAILY_MINUTES;
  let restDays: string[] = [];

  for (const [rawKey, value] of Object.entries(settings)) {
    const key = norm(rawKey);
    const n = typeof value === "number" ? value : Number.NaN;
    if (HOUR_KEYS.includes(key) && n > 0) dailyMinutes = Math.round(n * 60);
    else if (MINUTE_KEYS.includes(key) && n > 0) dailyMinutes = Math.round(n);
    else if (key === REST_KEY && typeof value === "string") restDays = parseRestDays(value).dates;
  }

  return { dailyMinutes, restDays };
}
