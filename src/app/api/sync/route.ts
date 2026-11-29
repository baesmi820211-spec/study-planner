import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parseExams, parseSettings, type SheetName, type SyncError } from "@/lib/sync/parsers";
import { fetchSheetCsv, toCsvUrl } from "@/lib/sync/sheets";
import { generateSchedule, scheduleOptionsFromSettings, toLocalDate } from "@/lib/scheduler";

export type SheetResult =
  | { status: "skipped" } // 링크가 비어 있음
  | { status: "failed" } // 시트 전체를 못 읽음 → 기존 데이터 유지
  | { status: "ok"; saved: number; skipped: number };

/** 동기화 후 학습 블록 재생성 결과. 두 시트 모두 저장되지 않았으면 skipped */
export type BlocksResult =
  | { status: "skipped" }
  | { status: "ok"; saved: number; from: string; dailyMinutes: number };

export type SyncResponse = {
  exams: SheetResult;
  settings: SheetResult;
  blocks: BlocksResult;
  errors: SyncError[];
  syncedAt: string;
};

/**
 * 설정 페이지에서 받은 구글시트 CSV 링크 2개를 저장하고 동기화한다.
 * body: { examCsvUrl?: string, settingsCsvUrl?: string }
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const examUrl = typeof body?.examCsvUrl === "string" ? body.examCsvUrl.trim() : "";
  const settingsUrl = typeof body?.settingsCsvUrl === "string" ? body.settingsCsvUrl.trim() : "";
  if (!examUrl && !settingsUrl) {
    return NextResponse.json({ error: "링크를 하나 이상 입력하세요." }, { status: 400 });
  }

  // 링크 형식 검사는 저장 전에 한다 (잘못된 링크는 저장하지 않음)
  const csvUrls: Partial<Record<SheetName, string>> = {};
  for (const [sheet, raw] of [["시험일정", examUrl], ["설정", settingsUrl]] as const) {
    if (!raw) continue;
    try {
      csvUrls[sheet] = toCsvUrl(raw);
    } catch (e) {
      return NextResponse.json({ error: `${sheet} 링크: ${(e as Error).message}` }, { status: 400 });
    }
  }

  const { error: saveError } = await supabase.from("user_settings").upsert({
    user_id: userId,
    exam_csv_url: examUrl || null,
    settings_csv_url: settingsUrl || null,
  });
  if (saveError) return dbError("링크를 저장하지 못했습니다.", saveError);

  const errors: SyncError[] = [];
  const response: SyncResponse = {
    exams: { status: "skipped" },
    settings: { status: "skipped" },
    blocks: { status: "skipped" },
    errors,
    syncedAt: new Date().toISOString(),
  };

  // 두 시트를 동시에 내려받는다
  const [examRows, settingRows] = await Promise.all(
    (["시험일정", "설정"] as const).map((sheet) =>
      csvUrls[sheet]
        ? fetchSheetCsv(csvUrls[sheet]).catch((e: Error) => {
            errors.push({ sheet, row: null, message: e.message });
            return null;
          })
        : Promise.resolve(undefined),
    ),
  );

  // 시험일정: 올바른 행만 모아 내 exams를 통째로 교체
  if (examRows === null) {
    response.exams = { status: "failed" };
  } else if (examRows) {
    const parsed = parseExams(examRows);
    errors.push(...parsed.errors);
    if (!parsed.ok) {
      response.exams = { status: "failed" };
    } else {
      const { data: saved, error } = await supabase.rpc("replace_exams", { p_rows: parsed.data });
      if (error) return dbError("시험 일정을 저장하지 못했습니다.", error);
      response.exams = { status: "ok", saved: saved as number, skipped: parsed.errors.length };
    }
  }

  // 설정: 올바른 항목만 settings(jsonb)에 저장
  const update: { synced_at: string; settings?: Record<string, unknown> } = { synced_at: response.syncedAt };
  if (settingRows === null) {
    response.settings = { status: "failed" };
  } else if (settingRows) {
    const parsed = parseSettings(settingRows);
    errors.push(...parsed.errors);
    if (!parsed.ok) {
      response.settings = { status: "failed" };
    } else {
      update.settings = parsed.data;
      response.settings = {
        status: "ok",
        saved: Object.keys(parsed.data).length,
        skipped: parsed.errors.length,
      };
    }
  }

  const { error: updateError } = await supabase.from("user_settings").update(update).eq("user_id", userId);
  if (updateError) return dbError("설정을 저장하지 못했습니다.", updateError);

  // 시험 일정이나 설정이 바뀌었으면 오늘부터의 학습 블록을 DB에 저장된 최신 값으로 다시 만든다
  if (response.exams.status === "ok" || response.settings.status === "ok") {
    const today = toLocalDate(new Date());
    const [examsQuery, settingsQuery] = await Promise.all([
      supabase
        .from("exams")
        .select("id, title, subject, exam_date, scope, amount, difficulty, importance")
        .eq("user_id", userId)
        .gt("exam_date", today)
        .order("exam_date"),
      supabase.from("user_settings").select("settings").eq("user_id", userId).single(),
    ]);
    if (examsQuery.error) return dbError("시험 일정을 불러오지 못했습니다.", examsQuery.error);
    if (settingsQuery.error) return dbError("설정을 불러오지 못했습니다.", settingsQuery.error);

    const options = scheduleOptionsFromSettings((settingsQuery.data.settings ?? {}) as Record<string, unknown>);
    const blocks = generateSchedule({ exams: examsQuery.data, today, ...options });
    const { data: saved, error } = await supabase.rpc("replace_study_blocks", {
      p_from: today,
      p_rows: blocks.map(({ date, ...b }) => ({ ...b, block_date: date })),
    });
    if (error) return dbError("학습 일정을 만들지 못했습니다.", error);
    response.blocks = { status: "ok", saved: saved as number, from: today, dailyMinutes: options.dailyMinutes };
  }

  return NextResponse.json(response);
}

function dbError(message: string, error: { message: string; code?: string }) {
  console.error("[api/sync]", message, error);
  // 테이블·함수·컬럼이 없음 → 마이그레이션을 덜 실행함
  const hint = ["42P01", "42703", "PGRST202", "PGRST204", "PGRST205"].includes(error.code ?? "")
    ? " (supabase/migrations의 002, 003 SQL을 실행했는지 확인하세요)"
    : "";
  return NextResponse.json({ error: message + hint }, { status: 500 });
}
