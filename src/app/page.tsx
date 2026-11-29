import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/auth/actions";
import { StudyCalendar, type CalendarBlock } from "@/components/study-calendar";
import { loadGuideData } from "@/lib/guide-data";
import type { Phase } from "@/lib/scheduler";
import { createClient } from "@/lib/supabase/server";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
      {/* 세션·사용자 데이터를 읽는 부분은 요청 시점에 렌더링되므로 Suspense 안에 둔다 */}
      <Suspense fallback={<p className="text-sm text-zinc-400">불러오는 중…</p>}>
        <Content />
      </Suspense>
    </main>
  );
}

type BlockRow = Omit<CalendarBlock, "amount" | "phase"> & {
  phase: string;
  exams: { amount: number } | null;
};

async function Content() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  const [{ data, error }, guide] = await Promise.all([
    supabase
      .from("study_blocks")
      .select("id, block_date, subject, exam_title, scope, phase, minutes, is_completed, exams(amount)")
      .order("block_date")
      .order("created_at"),
    loadGuideData(supabase),
  ]);

  if (error) console.error("[home] study_blocks", error);
  const blocks: CalendarBlock[] = ((data ?? []) as unknown as BlockRow[]).map(({ exams, ...b }) => ({
    ...b,
    phase: b.phase as Phase,
    amount: exams?.amount ?? null,
  }));

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">학습 달력</h1>
          <p className="truncate text-sm text-zinc-500">{auth.claims.email}</p>
        </div>
        <nav className="flex items-center gap-2">
          <Link
            href="/guide"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            학습 가이드
          </Link>
          <Link
            href="/settings"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            설정 · 동기화
          </Link>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
            >
              로그아웃
            </button>
          </form>
        </nav>
      </header>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          학습 일정을 불러오지 못했습니다.
          {["42P01", "PGRST205", "PGRST200"].includes(error.code) &&
            " supabase/migrations/003_study_blocks.sql을 실행했는지 확인하세요."}
        </p>
      ) : (
        <StudyCalendar initialBlocks={blocks} tips={guide.tips} workbooks={guide.workbooks} grade={guide.grade} />
      )}
    </>
  );
}
