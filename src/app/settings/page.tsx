import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SyncForm } from "@/components/sync-form";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "설정 | Study Planner" };

export default function SettingsPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">설정</h1>
        <Link href="/" className="text-sm text-zinc-500 underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-100">
          홈으로
        </Link>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">구글시트 연동</h2>
        <p className="text-sm text-zinc-500">
          구글시트에서 <b>파일 → 공유 → 웹에 게시</b>를 누르고, 시트를 고른 뒤 형식을 <b>CSV</b>로 해서 나온 링크를
          붙여넣으세요. 동기화하면 시험 일정은 시트 내용으로 통째로 바뀌고, 형식이 틀린 행은 건너뜁니다.
        </p>
      </section>

      {/* 사용자 데이터를 읽는 부분은 Suspense 안에 둔다 */}
      <Suspense fallback={<p className="text-sm text-zinc-400">불러오는 중…</p>}>
        <SettingsContent />
      </Suspense>
    </main>
  );
}

async function SettingsContent() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  const [{ data: settings }, { data: exams }] = await Promise.all([
    supabase
      .from("user_settings")
      .select("exam_csv_url, settings_csv_url, settings, synced_at")
      .maybeSingle(),
    supabase
      .from("exams")
      .select("id, title, subject, exam_date, target_score")
      .order("exam_date"),
  ]);

  const values = Object.entries((settings?.settings ?? {}) as Record<string, string | number>);

  return (
    <>
      <SyncForm
        defaultExamUrl={settings?.exam_csv_url ?? ""}
        defaultSettingsUrl={settings?.settings_csv_url ?? ""}
      />

      <p className="text-xs text-zinc-500">
        마지막 동기화:{" "}
        {settings?.synced_at
          ? new Date(settings.synced_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
          : "없음"}
      </p>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          저장된 시험 일정 <span className="text-sm font-normal text-zinc-500">{exams?.length ?? 0}건</span>
        </h2>
        {exams && exams.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
                <tr>
                  <th className="px-3 py-2 font-medium">시험일</th>
                  <th className="px-3 py-2 font-medium">시험명</th>
                  <th className="px-3 py-2 font-medium">과목</th>
                  <th className="px-3 py-2 text-right font-medium">목표점수</th>
                </tr>
              </thead>
              <tbody className="text-zinc-700 dark:text-zinc-300">
                {exams.map((e) => (
                  <tr key={e.id} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums">{e.exam_date}</td>
                    <td className="px-3 py-2">{e.title}</td>
                    <td className="px-3 py-2">{e.subject}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{e.target_score ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-500">아직 없습니다. 위에서 시험일정 링크를 넣고 동기화하세요.</p>
        )}
      </section>

      {values.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">설정값</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            {values.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-zinc-500">{k}</dt>
                <dd className="text-zinc-800 tabular-nums dark:text-zinc-200">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </>
  );
}
