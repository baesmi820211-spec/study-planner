import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import { EXAM_DEFAULTS, parseExams, parseRestDays, parseSettings } from "@/lib/sync/parsers";

describe("parseExams: 스케줄용 선택 컬럼", () => {
  it("범위·분량·난이도·중요도를 읽는다", () => {
    const result = parseExams(
      parseCsv("시험명,과목,시험일,범위,분량,난이도,중요도\n기말,수학,2026-12-15,1~3단원,120,3,2\n"),
    );
    expect(result.ok && result.data).toEqual([
      {
        title: "기말",
        subject: "수학",
        exam_date: "2026-12-15",
        target_score: null,
        scope: "1~3단원",
        amount: 120,
        difficulty: 3,
        importance: 2,
      },
    ]);
  });

  it("컬럼이 없거나 비어 있으면 기본값을 쓴다", () => {
    const result = parseExams(parseCsv("시험명,과목,시험일,난이도\n기말,영어,2026-12-16,\n"));
    expect(result.ok && result.data[0]).toMatchObject({ scope: null, ...EXAM_DEFAULTS });
  });

  it("범위를 벗어난 값은 그 행을 건너뛰고 오류로 알린다", () => {
    const result = parseExams(
      parseCsv("시험명,과목,시험일,분량,난이도,중요도\n기말,수학,2026-12-15,0,4,1.5\n기말,영어,2026-12-16,10,1,1\n"),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.map((e) => e.subject)).toEqual(["영어"]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ sheet: "시험일정", row: 2 });
    expect(result.errors[0].message).toContain("분량");
    expect(result.errors[0].message).toContain("난이도");
    expect(result.errors[0].message).toContain("중요도");
  });
});

describe("휴식일", () => {
  it("parseRestDays: 여러 형식을 YYYY-MM-DD로 맞추고 중복을 뺀다", () => {
    expect(parseRestDays("2026-12-05; 2026/12/06, 2026-12-05, 12월 7일")).toEqual({
      dates: ["2026-12-05", "2026-12-06"],
      invalid: ["12월 7일"],
    });
  });

  it("parseSettings: 올바른 날짜만 저장하고 나머지는 오류로 알린다", () => {
    const result = parseSettings(parseCsv('항목,값\n하루 공부시간,3\n휴식일,"2026.12.05, 2026-02-30"\n'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toEqual({ "하루 공부시간": 3, 휴식일: "2026-12-05" });
    expect(result.errors).toEqual([
      { sheet: "설정", row: 3, message: expect.stringContaining("2026-02-30") },
    ]);
  });
});
