import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GuideTabs } from "@/components/guide-tabs";
import { loadGuideData } from "@/lib/guide-data";
import { isCategory } from "@/lib/subjects";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "학습 가이드 | Study Planner" };

export default function GuidePage({ searchParams }: PageProps<"/guide">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">학습 가이드</h1>
        <Link href="/" className="text-sm text-zinc-500 underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-100">
          달력으로
        </Link>
      </div>
      {/* 세션·searchParams를 읽는 부분은 Suspense 안에 둔다 */}
      <Suspense fallback={<p className="text-sm text-zinc-400">불러오는 중…</p>}>
        <GuideContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function GuideContent({ searchParams }: Pick<PageProps<"/guide">, "searchParams">) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  const [{ subject }, data] = await Promise.all([searchParams, loadGuideData(supabase)]);

  return (
    <>
      {data.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {data.error}
        </p>
      )}
      <GuideTabs
        tips={data.tips}
        workbooks={data.workbooks}
        initialCategory={isCategory(subject) ? subject : "국어"}
        initialGrade={data.grade}
      />
    </>
  );
}
