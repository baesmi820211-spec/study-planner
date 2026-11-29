import type { createClient } from "@/lib/supabase/server";
import { GUIDE_STAGES, GRADES, LEVELS, parseGrade, type Grade, type GuideStage, type Level, type StageTip, type Workbook } from "@/lib/subjects";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type GuideData = {
  tips: StageTip[];
  workbooks: Workbook[];
  /** 설정 시트의 "학년" 항목. 없으면 null */
  grade: Grade | null;
  /** 004 마이그레이션 전이라 불러오지 못한 경우 등 */
  error: string | null;
};

/** /guide와 달력 모달이 쓰는 학습 멘트·문제집·학년을 한 번에 불러온다 (RLS: 로그인 사용자) */
export async function loadGuideData(supabase: Supabase): Promise<GuideData> {
  const [tipsQuery, workbooksQuery, settingsQuery] = await Promise.all([
    supabase.from("study_tips").select("subject, phase, content").not("subject", "is", null).not("phase", "is", null),
    supabase.from("workbooks").select("id, title, subject, publisher, description, total_units, grade, level").order("title"),
    supabase.from("user_settings").select("settings").maybeSingle(),
  ]);

  const failed = [tipsQuery.error, workbooksQuery.error].find(Boolean);
  if (failed) console.error("[guide-data]", failed);

  const tips = ((tipsQuery.data ?? []) as StageTip[]).filter((t) => GUIDE_STAGES.includes(t.phase as GuideStage));
  const workbooks = ((workbooksQuery.data ?? []) as Workbook[]).map((w) => ({
    ...w,
    grade: GRADES.includes(w.grade as Grade) ? w.grade : null,
    level: LEVELS.includes(w.level as Level) ? w.level : null,
  }));
  const settings = (settingsQuery.data?.settings ?? {}) as Record<string, unknown>;

  return {
    tips,
    workbooks,
    grade: parseGrade(settings["학년"]),
    error: failed
      ? ["42703", "PGRST204"].includes(failed.code)
        ? "학습 가이드를 불러오지 못했습니다. supabase/migrations/004_guides_workbooks.sql을 실행했는지 확인하세요."
        : "학습 가이드를 불러오지 못했습니다."
      : null,
  };
}
