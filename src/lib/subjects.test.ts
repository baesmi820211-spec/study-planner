import { describe, expect, it } from "vitest";
import {
  assignSubjectColors,
  categoryOf,
  filterWorkbooks,
  GUIDES,
  guideFor,
  parseGrade,
  recommendWorkbooks,
  stageGuides,
  SUBJECT_PALETTE,
  subjectProgress,
  type Workbook,
} from "@/lib/subjects";

describe("categoryOf", () => {
  it.each([
    ["국어", "국어"],
    ["문학", "국어"],
    ["수학Ⅰ", "수학"],
    ["확률과 통계", "수학"],
    ["영어 문법", "영어"],
    ["English", "영어"],
    ["물리학Ⅰ", "과학"],
    ["통합과학", "과학"],
    ["한국사", "사회"],
    ["생활과 윤리", "사회"],
    ["정보", "기타"],
    ["음악", "기타"],
  ])("%s → %s", (subject, category) => {
    expect(categoryOf(subject)).toBe(category);
  });
});

describe("guideFor", () => {
  it("과목·단계에 맞는 멘트를 준다", () => {
    expect(guideFor("수학", "concept")).toBe("개념과 공식을 직접 유도해 보고 예제를 풀어보세요");
    expect(guideFor("영어", "practice")).toBe("본문 변형 문제를 풀고 문법 오답을 정리하세요");
    expect(guideFor("사회", "final")).toBe("용어 빈칸 테스트로 암기를 확인하세요");
  });

  it("시험 전날 총정리는 실전 단계 멘트를 쓴다", () => {
    expect(guideFor("국어", "review")).toBe(GUIDES.국어.final);
  });

  it("분류되지 않는 과목은 기타 멘트", () => {
    expect(guideFor("기술가정", "concept")).toBe(GUIDES.기타.concept);
  });
});

describe("assignSubjectColors", () => {
  it("과목마다 다른 색을 주고, 순서가 바뀌어도 같다", () => {
    const a = assignSubjectColors(["물리", "화학", "수학", "국어"]);
    const b = assignSubjectColors(["국어", "수학", "화학", "물리", "수학"]);
    expect(a).toEqual(b);
    expect(new Set(Object.values(a)).size).toBe(4);
  });

  it("분류 대표색을 먼저 쓴다", () => {
    const colors = assignSubjectColors(["수학", "영어"]);
    expect(colors.수학).toBe(SUBJECT_PALETTE[1]);
    expect(colors.영어).toBe(SUBJECT_PALETTE[2]);
  });

  it("팔레트보다 과목이 많아도 모두 색을 받는다", () => {
    const subjects = Array.from({ length: 13 }, (_, i) => `과목${i}`);
    const colors = assignSubjectColors(subjects);
    expect(Object.keys(colors)).toHaveLength(13);
    for (const c of Object.values(colors)) expect(SUBJECT_PALETTE).toContain(c);
  });

  it("팔레트 색은 모두 흰 글씨와 4.5:1 이상 대비", () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    for (const c of SUBJECT_PALETTE) expect(1.05 / (luminance(c) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("subjectProgress", () => {
  it("과목별 완료 시간 비율을 반올림한 %로 계산한다", () => {
    expect(
      subjectProgress([
        { subject: "수학", minutes: 60, is_completed: true },
        { subject: "수학", minutes: 120, is_completed: false },
        { subject: "국어", minutes: 30, is_completed: true },
      ]),
    ).toEqual([
      { subject: "국어", done: 30, total: 30, percent: 100 },
      { subject: "수학", done: 60, total: 180, percent: 33 },
    ]);
  });

  it("블록이 없으면 빈 목록", () => {
    expect(subjectProgress([])).toEqual([]);
  });
});

describe("study_tips 멘트", () => {
  const tips = [
    { subject: "수학", phase: "concept" as const, content: "DB에서 온 수학 개념 멘트" },
    { subject: "수학", phase: "practice" as const, content: "  " },
  ];

  it("DB 멘트가 있으면 그것을, 비어 있거나 없으면 기본 멘트를 쓴다", () => {
    expect(stageGuides("수학", tips)).toEqual({
      concept: "DB에서 온 수학 개념 멘트",
      practice: GUIDES.수학.practice,
      final: GUIDES.수학.final,
    });
  });

  it("guideFor도 DB 멘트를 쓴다 (과목명 → 분류)", () => {
    expect(guideFor("수학Ⅱ", "concept", tips)).toBe("DB에서 온 수학 개념 멘트");
    expect(guideFor("국어", "concept", tips)).toBe(GUIDES.국어.concept);
  });
});

describe("parseGrade", () => {
  it.each([
    ["고1", "고1"],
    ["고 2", "고2"],
    ["고등학교 3학년", "고3"],
    ["중1학년", "중1"],
  ])("%s → %s", (raw, grade) => {
    expect(parseGrade(raw)).toBe(grade);
  });

  it.each([["고4"], ["1학년"], [""], [3], [undefined]])("%j → null", (raw) => {
    expect(parseGrade(raw)).toBeNull();
  });
});

const book = (title: string, subject: string, level: Workbook["level"], grade: Workbook["grade"] = null): Workbook => ({
  id: title,
  title,
  subject,
  publisher: null,
  description: null,
  total_units: 10,
  grade,
  level,
});

const BOOKS = [
  book("물리 심화", "물리학Ⅰ", "심화", "고2"),
  book("물리 기초", "물리학Ⅰ", "기초", "고2"),
  book("통합 과학 실력", "과학", "실력"),
  book("화학 기초", "화학Ⅰ", "기초", "고2"),
  book("중등 과학", "과학", "기초", "중3"),
  book("수학 실력", "수학", "실력", "고1"),
];

describe("filterWorkbooks", () => {
  it("분류로 거르고 수준 → 이름순으로 정렬한다", () => {
    expect(filterWorkbooks(BOOKS, { category: "과학" }).map((w) => w.title)).toEqual([
      "물리 기초",
      "중등 과학",
      "화학 기초",
      "통합 과학 실력",
      "물리 심화",
    ]);
  });

  it("학년을 고르면 그 학년과 학년이 없는 문제집만", () => {
    expect(filterWorkbooks(BOOKS, { category: "과학", grade: "중3" }).map((w) => w.title)).toEqual([
      "중등 과학",
      "통합 과학 실력",
    ]);
  });

  it("수준을 고르면 그 수준만", () => {
    expect(filterWorkbooks(BOOKS, { category: "과학", level: "심화" }).map((w) => w.title)).toEqual(["물리 심화"]);
  });
});

describe("recommendWorkbooks", () => {
  it("같은 과목 문제집을 먼저, 그 안에서 단계에 맞는 수준을 먼저 2권", () => {
    expect(recommendWorkbooks(BOOKS, "물리학Ⅰ", "concept", "고2").map((w) => w.title)).toEqual([
      "물리 기초",
      "물리 심화",
    ]);
    expect(recommendWorkbooks(BOOKS, "물리학Ⅰ", "review", "고2").map((w) => w.title)).toEqual([
      "물리 심화",
      "물리 기초",
    ]);
  });

  it("같은 과목이 모자라면 분류 전체용, 그다음 같은 분류의 다른 과목", () => {
    expect(recommendWorkbooks(BOOKS, "지구과학Ⅰ", "practice", "고2").map((w) => w.title)).toEqual([
      "통합 과학 실력",
      "물리 기초",
    ]);
  });

  it("학년이 맞지 않는 문제집은 빼고, 없으면 빈 목록", () => {
    expect(recommendWorkbooks(BOOKS, "수학", "concept", "중1")).toEqual([]);
    expect(recommendWorkbooks(BOOKS, "영어", "concept")).toEqual([]);
  });
});
