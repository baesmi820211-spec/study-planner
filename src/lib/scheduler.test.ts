import { describe, expect, it } from "vitest";
import {
  addDays,
  DEFAULT_DAILY_MINUTES,
  diffDays,
  examWeight,
  generateSchedule,
  phaseFor,
  scheduleOptionsFromSettings,
  toLocalDate,
  type ScheduleExam,
  type StudyBlock,
} from "@/lib/scheduler";

const TODAY = "2026-12-01";

/** TODAY로부터 days일 뒤에 시험 보는 과목 (가중치 기본 1) */
function exam(subject: string, days: number, extra: Partial<ScheduleExam> = {}): ScheduleExam {
  return {
    id: `id-${subject}`,
    title: `${subject} 기말`,
    subject,
    exam_date: addDays(TODAY, days),
    amount: 1,
    difficulty: 1,
    importance: 1,
    ...extra,
  };
}

const onDay = (blocks: StudyBlock[], offset: number) => blocks.filter((b) => b.date === addDays(TODAY, offset));
const minutesOf = (blocks: StudyBlock[], subject: string) =>
  blocks.filter((b) => b.subject === subject).reduce((sum, b) => sum + b.minutes, 0);

describe("날짜 유틸", () => {
  it("월·연도 경계를 넘어 더하고 뺀다", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(diffDays("2026-12-25", "2027-01-05")).toBe(11);
  });

  it("한국 시간 기준 날짜를 구한다", () => {
    expect(toLocalDate(new Date("2026-11-29T15:30:00Z"))).toBe("2026-11-30");
    expect(toLocalDate(new Date("2026-11-29T14:59:00Z"))).toBe("2026-11-29");
  });
});

describe("규칙 1: 가중치 = 분량 × 난이도 × 중요도", () => {
  it("세 값을 곱한다", () => {
    expect(examWeight({ amount: 10, difficulty: 3, importance: 2 })).toBe(60);
  });

  it("가중치 비율대로 시간을 나눈다 (2:1)", () => {
    const blocks = generateSchedule({
      exams: [exam("수학", 20, { amount: 2 }), exam("영어", 20)],
      today: TODAY,
      dailyMinutes: 180,
    });
    const day0 = onDay(blocks, 0);
    expect(minutesOf(day0, "수학")).toBe(120);
    expect(minutesOf(day0, "영어")).toBe(60);
  });
});

describe("규칙 2: 하루 가능 시간을 30분 블록으로 배분", () => {
  it("모든 블록은 30분 단위이고, 하루 합계는 가능 시간을 30분 단위로 내린 값이다", () => {
    const blocks = generateSchedule({
      exams: [exam("국어", 15, { amount: 3 }), exam("수학", 15, { amount: 5 }), exam("과학", 15)],
      today: TODAY,
      dailyMinutes: 100,
    });
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) expect(b.minutes % 30).toBe(0);
    for (let d = 0; d < 14; d++) {
      expect(onDay(blocks, d).reduce((s, b) => s + b.minutes, 0)).toBe(90);
    }
  });

  it("하루 몫이 1블록이 안 되는 과목도 여러 날에 걸쳐 비율만큼 받는다", () => {
    // 9:1, 하루 2블록 → 영어 몫은 하루 0.2블록. 가산 없는 17일(D-20 ~ D-4) 동안 이상값 3.4블록
    const blocks = generateSchedule({
      exams: [exam("수학", 20, { amount: 9 }), exam("영어", 20)],
      today: TODAY,
      dailyMinutes: 60,
    });
    const early = blocks.filter((b) => diffDays(TODAY, b.date) <= 16);
    const englishBlocks = minutesOf(early, "영어") / 30;
    expect(englishBlocks).toBeGreaterThanOrEqual(3);
    expect(englishBlocks).toBeLessThanOrEqual(4);
  });

  it("가능 시간이 30분 미만이면 블록을 만들지 않는다", () => {
    expect(generateSchedule({ exams: [exam("수학", 10)], today: TODAY, dailyMinutes: 20 })).toEqual([]);
  });
});

describe("규칙 3: 시험이 가까운 과목 우선", () => {
  it("시험 3일 전부터 그 과목 비중을 키운다", () => {
    const blocks = generateSchedule({
      exams: [exam("영어", 30), exam("수학", 10)],
      today: TODAY,
      dailyMinutes: 120,
    });
    // D-4: 같은 가중치 → 반반
    expect(minutesOf(onDay(blocks, 6), "수학")).toBe(60);
    expect(minutesOf(onDay(blocks, 6), "영어")).toBe(60);
    // D-3: 수학 가중치 2배 → 4블록 중 3블록
    expect(minutesOf(onDay(blocks, 7), "수학")).toBe(90);
    expect(minutesOf(onDay(blocks, 7), "영어")).toBe(30);
  });

  it("블록이 나뉘지 않으면 시험이 가까운 과목에 주고, 하루 안에서도 먼저 배치한다", () => {
    const blocks = generateSchedule({
      exams: [exam("영어", 30), exam("수학", 10)], // 시트 순서는 영어가 먼저
      today: TODAY,
      dailyMinutes: 90,
    });
    const day0 = onDay(blocks, 0);
    expect(day0.map((b) => [b.subject, b.minutes])).toEqual([
      ["수학", 60],
      ["영어", 30],
    ]);
  });
});

describe("규칙 4: 학습 단계 50% / 30% / 20%", () => {
  it("10일 기간이면 개념 5일, 문제풀이 3일, 실전 2일", () => {
    const phases = Array.from({ length: 10 }, (_, i) => phaseFor(i, 10));
    expect(phases).toEqual([
      "concept", "concept", "concept", "concept", "concept",
      "practice", "practice", "practice",
      "final", "final",
    ]);
  });

  it("스케줄에 단계가 들어가고, 마지막 날(시험 전날)은 총정리로 바뀐다", () => {
    const blocks = generateSchedule({ exams: [exam("수학", 10)], today: TODAY, dailyMinutes: 60 });
    expect(blocks.map((b) => b.phase)).toEqual([
      "concept", "concept", "concept", "concept", "concept",
      "practice", "practice", "practice",
      "final",
      "review",
    ]);
  });

  it("단계는 시험마다 자기 기간 기준으로 정한다", () => {
    const blocks = generateSchedule({
      exams: [exam("수학", 4), exam("영어", 20)],
      today: TODAY,
      dailyMinutes: 120,
    });
    const day2 = onDay(blocks, 2); // 수학 4일 중 3번째(2/4=50%) → 문제풀이, 영어 20일 중 3번째 → 개념
    expect(day2.find((b) => b.subject === "수학")?.phase).toBe("practice");
    expect(day2.find((b) => b.subject === "영어")?.phase).toBe("concept");
  });
});

describe("규칙 5: 시험 전날 총정리, 휴식일 비움", () => {
  it("시험 전날은 그 과목 총정리만 하루 전부 배치한다", () => {
    const blocks = generateSchedule({
      exams: [exam("수학", 5), exam("영어", 20)],
      today: TODAY,
      dailyMinutes: 180,
    });
    expect(onDay(blocks, 4)).toEqual([
      expect.objectContaining({ subject: "수학", phase: "review", minutes: 180 }),
    ]);
  });

  it("시험 당일과 그 뒤에는 그 과목을 배치하지 않는다", () => {
    const blocks = generateSchedule({
      exams: [exam("수학", 5), exam("영어", 20)],
      today: TODAY,
      dailyMinutes: 180,
    });
    const after = blocks.filter((b) => b.subject === "수학" && diffDays(TODAY, b.date) >= 5);
    expect(after).toEqual([]);
    expect(onDay(blocks, 5)).toEqual([expect.objectContaining({ subject: "영어", minutes: 180 })]);
  });

  it("같은 날 시험이 여럿이면 전날 총정리를 가중치대로 나눈다", () => {
    const blocks = generateSchedule({
      exams: [exam("국어", 3, { importance: 2 }), exam("사회", 3)],
      today: TODAY,
      dailyMinutes: 180,
    });
    const eve = onDay(blocks, 2);
    expect(eve.every((b) => b.phase === "review")).toBe(true);
    expect(minutesOf(eve, "국어")).toBe(120);
    expect(minutesOf(eve, "사회")).toBe(60);
  });

  it("휴식일은 비우고, 시험 전날이 휴식일이어도 비운다", () => {
    const restDays = [addDays(TODAY, 2), addDays(TODAY, 4)];
    const blocks = generateSchedule({
      exams: [exam("수학", 5), exam("영어", 20)],
      today: TODAY,
      dailyMinutes: 120,
      restDays,
    });
    expect(onDay(blocks, 2)).toEqual([]);
    expect(onDay(blocks, 4)).toEqual([]);
    expect(onDay(blocks, 3).length).toBeGreaterThan(0);
  });
});

describe("입력 경계", () => {
  it("오늘이거나 지난 시험은 무시한다", () => {
    expect(
      generateSchedule({ exams: [exam("수학", 0), exam("영어", -3)], today: TODAY, dailyMinutes: 120 }),
    ).toEqual([]);
  });

  it("내일 시험이면 오늘 총정리 하나만 만든다", () => {
    expect(generateSchedule({ exams: [exam("수학", 1)], today: TODAY, dailyMinutes: 60 })).toEqual([
      {
        date: TODAY,
        exam_id: "id-수학",
        exam_title: "수학 기말",
        subject: "수학",
        scope: null,
        phase: "review",
        minutes: 60,
      },
    ]);
  });

  it("입력이 같으면 결과도 같다 (순수 함수)", () => {
    const input = {
      exams: [exam("국어", 12, { amount: 3 }), exam("수학", 9, { difficulty: 3 }), exam("과학", 15)],
      today: TODAY,
      dailyMinutes: 150,
      restDays: [addDays(TODAY, 3)],
    };
    const copy = structuredClone(input);
    expect(generateSchedule(input)).toEqual(generateSchedule(copy));
    expect(input).toEqual(copy); // 입력을 바꾸지 않는다
  });
});

describe("scheduleOptionsFromSettings", () => {
  it("하루 공부시간(시간)을 분으로 바꾼다", () => {
    expect(scheduleOptionsFromSettings({ "하루 공부시간": 2.5 }).dailyMinutes).toBe(150);
  });

  it("하루 공부분(분)도 받는다", () => {
    expect(scheduleOptionsFromSettings({ "하루 가능 분": 90 }).dailyMinutes).toBe(90);
  });

  it("값이 없거나 숫자가 아니면 기본값", () => {
    expect(scheduleOptionsFromSettings({}).dailyMinutes).toBe(DEFAULT_DAILY_MINUTES);
    expect(scheduleOptionsFromSettings({ "하루 공부시간": "많이" }).dailyMinutes).toBe(DEFAULT_DAILY_MINUTES);
  });

  it("휴식일 목록에서 올바른 날짜만 꺼낸다", () => {
    expect(scheduleOptionsFromSettings({ 휴식일: "2026-12-05, 2026. 12. 10., 엉터리" }).restDays).toEqual([
      "2026-12-05",
      "2026-12-10",
    ]);
  });
});
