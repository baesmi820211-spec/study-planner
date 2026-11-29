import type { CsvRow } from "@/lib/csv";

export type SheetName = "시험일정" | "설정";

export type SyncError = {
  sheet: SheetName;
  /** 시트 행 번호. 시트 전체 문제면 null */
  row: number | null;
  message: string;
};

export type ExamRow = {
  title: string;
  subject: string;
  exam_date: string; // YYYY-MM-DD
  target_score: number | null;
  scope: string | null;
  /** 범위 분량 (페이지 또는 단원 수) */
  amount: number;
  /** 1~3 */
  difficulty: number;
  /** 1~3 */
  importance: number;
};

/** 시트에 분량·난이도·중요도가 없을 때 쓰는 값 */
export const EXAM_DEFAULTS = { amount: 1, difficulty: 2, importance: 2 } as const;

export type SettingValue = string | number;

type ParseResult<T> = { ok: true; data: T; errors: SyncError[] } | { ok: false; errors: SyncError[] };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");

/** 헤더 행에서 각 컬럼의 위치를 찾는다. 별칭 중 하나와 일치하면 된다. */
function findColumns<K extends string>(header: string[], aliases: Record<K, string[]>) {
  const normalized = header.map(norm);
  const result = {} as Record<K, number>;
  for (const key of Object.keys(aliases) as K[]) {
    result[key] = normalized.findIndex((h) => aliases[key].some((a) => norm(a) === h));
  }
  return result;
}

/**
 * 날짜 파싱. 2026-12-15, 2026.12.15, 2026/12/15, 2026. 12. 15.(구글시트 한국어 형식) 허용.
 * 존재하지 않는 날짜(2026-02-30 등)는 null.
 */
export function parseDate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})\s*\.?$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return `${m[1]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** 휴식일 값 "2026-12-05, 2026.12.10" → 올바른 날짜와 잘못된 항목으로 나눈다 */
export function parseRestDays(raw: string): { dates: string[]; invalid: string[] } {
  const dates: string[] = [];
  const invalid: string[] = [];
  for (const token of raw.split(/[,;\n]/).map((t) => t.trim()).filter(Boolean)) {
    const date = parseDate(token);
    if (date) {
      if (!dates.includes(date)) dates.push(date);
    } else {
      invalid.push(token);
    }
  }
  return { dates, invalid };
}

const EXAM_COLUMNS = {
  title: ["시험명", "시험", "title"],
  subject: ["과목", "subject"],
  exam_date: ["시험일", "날짜", "date", "exam_date"],
  target_score: ["목표점수", "목표", "target_score"],
  scope: ["범위", "시험범위", "scope"],
  amount: ["분량", "범위분량", "페이지", "페이지수", "단원수", "amount"],
  difficulty: ["난이도", "difficulty"],
  importance: ["중요도", "importance"],
};

/** 비어 있으면 기본값, 아니면 min~max 정수여야 한다 */
function parseIntCell(raw: string, label: string, min: number, max: number, fallback: number, problems: string[]) {
  if (!raw) return fallback;
  const n = Number(raw.replace(/,/g, ""));
  if (Number.isInteger(n) && n >= min && n <= max) return n;
  problems.push(`${label} "${raw}"은(는) ${max === Infinity ? `${min} 이상` : `${min}~${max} 사이`} 정수가 아닙니다`);
  return fallback;
}

/** 시험일정 시트: 시험명, 과목, 시험일 + 선택: 목표점수, 범위, 분량, 난이도(1~3), 중요도(1~3) */
export function parseExams(rows: CsvRow[]): ParseResult<ExamRow[]> {
  const sheet = "시험일정" as const;
  if (rows.length === 0) {
    return { ok: false, errors: [{ sheet, row: null, message: "시트가 비어 있습니다." }] };
  }

  const [header, ...body] = rows;
  const col = findColumns(header.cells, EXAM_COLUMNS);
  const missing = (["title", "subject", "exam_date"] as const)
    .filter((k) => col[k] < 0)
    .map((k) => EXAM_COLUMNS[k][0]);
  if (missing.length > 0) {
    return {
      ok: false,
      errors: [
        {
          sheet,
          row: header.line,
          message: `필수 컬럼이 없습니다: ${missing.join(", ")} (첫 행이 헤더여야 합니다)`,
        },
      ],
    };
  }

  const data: ExamRow[] = [];
  const errors: SyncError[] = [];
  const cell = (r: CsvRow, i: number) => (i >= 0 ? (r.cells[i] ?? "").trim() : "");

  for (const r of body) {
    const title = cell(r, col.title);
    const subject = cell(r, col.subject);
    const rawDate = cell(r, col.exam_date);
    const rawScore = cell(r, col.target_score);
    const problems: string[] = [];

    if (!title) problems.push("시험명이 비어 있습니다");
    if (!subject) problems.push("과목이 비어 있습니다");

    const exam_date = parseDate(rawDate);
    if (!exam_date) {
      problems.push(
        rawDate ? `시험일 "${rawDate}"은(는) 올바른 날짜가 아닙니다 (예: 2026-12-15)` : "시험일이 비어 있습니다",
      );
    }

    let target_score: number | null = null;
    if (rawScore) {
      if (/^\d{1,3}$/.test(rawScore) && Number(rawScore) <= 100) {
        target_score = Number(rawScore);
      } else {
        problems.push(`목표점수 "${rawScore}"은(는) 0~100 사이 정수가 아닙니다`);
      }
    }

    const scope = cell(r, col.scope) || null;
    const amount = parseIntCell(cell(r, col.amount), "분량", 1, Infinity, EXAM_DEFAULTS.amount, problems);
    const difficulty = parseIntCell(cell(r, col.difficulty), "난이도", 1, 3, EXAM_DEFAULTS.difficulty, problems);
    const importance = parseIntCell(cell(r, col.importance), "중요도", 1, 3, EXAM_DEFAULTS.importance, problems);

    if (problems.length > 0) {
      errors.push({ sheet, row: r.line, message: problems.join(", ") });
    } else {
      data.push({ title, subject, exam_date: exam_date!, target_score, scope, amount, difficulty, importance });
    }
  }

  return { ok: true, data, errors };
}

const SETTING_COLUMNS = {
  key: ["항목", "키", "key", "name"],
  value: ["값", "value"],
};

/** 이름이 이렇게 끝나는 항목은 숫자여야 한다 (예: 하루목표분, 주간목표시간) */
const NUMERIC_KEY = /(분|시간|수|점수)$/;
/** 날짜 목록 항목 (쉼표로 구분) */
const DATE_LIST_KEY = "휴식일";

/** 설정 시트: 항목, 값 */
export function parseSettings(rows: CsvRow[]): ParseResult<Record<string, SettingValue>> {
  const sheet = "설정" as const;
  if (rows.length === 0) {
    return { ok: false, errors: [{ sheet, row: null, message: "시트가 비어 있습니다." }] };
  }

  const [header, ...body] = rows;
  const col = findColumns(header.cells, SETTING_COLUMNS);
  if (col.key < 0 || col.value < 0) {
    return {
      ok: false,
      errors: [
        { sheet, row: header.line, message: "필수 컬럼이 없습니다: 항목, 값 (첫 행이 헤더여야 합니다)" },
      ],
    };
  }

  const data: Record<string, SettingValue> = {};
  const errors: SyncError[] = [];

  for (const r of body) {
    const key = (r.cells[col.key] ?? "").trim();
    const value = (r.cells[col.value] ?? "").trim();

    if (!key) {
      errors.push({ sheet, row: r.line, message: "항목 이름이 비어 있습니다" });
      continue;
    }
    if (Object.hasOwn(data, key)) {
      errors.push({ sheet, row: r.line, message: `"${key}" 항목이 중복되어 건너뜁니다` });
      continue;
    }
    if (NUMERIC_KEY.test(key)) {
      const numeric = value.replace(/,/g, "");
      if (!/^-?\d+(\.\d+)?$/.test(numeric)) {
        errors.push({ sheet, row: r.line, message: `"${key}" 값 "${value}"은(는) 숫자가 아닙니다` });
        continue;
      }
      data[key] = Number(numeric);
    } else if (norm(key) === DATE_LIST_KEY) {
      // 올바른 날짜만 YYYY-MM-DD로 맞춰 저장하고, 잘못된 것은 오류로 알린다
      const { dates, invalid } = parseRestDays(value);
      if (invalid.length > 0) {
        errors.push({
          sheet,
          row: r.line,
          message: `"${key}"의 ${invalid.map((v) => `"${v}"`).join(", ")}은(는) 올바른 날짜가 아니라 뺐습니다`,
        });
      }
      data[key] = dates.join(", ");
    } else {
      data[key] = value;
    }
  }

  return { ok: true, data, errors };
}
