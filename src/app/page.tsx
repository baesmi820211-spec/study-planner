import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 bg-zinc-50 px-4 dark:bg-black">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Study Planner</h1>
      {/* 세션을 읽는 부분은 요청 시점에 렌더링되므로 Suspense 안에 둔다 */}
      <Suspense fallback={<p className="text-zinc-400">불러오는 중…</p>}>
        <Welcome />
      </Suspense>
    </main>
  );
}

async function Welcome() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  return (
    <>
      <p className="text-zinc-600 dark:text-zinc-400">{data.claims.email}님, 환영합니다.</p>
      <Link
        href="/settings"
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        설정 · 구글시트 연동
      </Link>
      <form action={logout}>
        <button
          type="submit"
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          로그아웃
        </button>
      </form>
    </>
  );
}
