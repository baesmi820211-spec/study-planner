"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { BlocksResult, SheetResult, SyncResponse } from "@/app/api/sync/route";

type Props = {
  defaultExamUrl: string;
  defaultSettingsUrl: string;
};

const labelClass = "flex flex-col gap-1 text-sm font-medium text-zinc-700 dark:text-zinc-300";
const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-300";

export function SyncForm({ defaultExamUrl, defaultSettingsUrl }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<SyncResponse | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setFatal(null);
    setResult(null);

    startTransition(async () => {
      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            examCsvUrl: form.get("examCsvUrl"),
            settingsCsvUrl: form.get("settingsCsvUrl"),
          }),
        });
        const json = await res.json().catch(() => ({ error: `서버 오류 (${res.status})` }));
        if (!res.ok) {
          setFatal(json.error ?? `서버 오류 (${res.status})`);
          return;
        }
        setResult(json as SyncResponse);
        router.refresh();
      } catch {
        setFatal("서버에 연결할 수 없습니다.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <label className={labelClass}>
          시험일정 시트 CSV 링크
          <input
            name="examCsvUrl"
            type="url"
            defaultValue={defaultExamUrl}
            placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
            className={inputClass}
          />
          <span className="text-xs font-normal text-zinc-500">헤더: 시험명, 과목, 시험일 / 선택: 목표점수, 범위, 분량, 난이도(1~3), 중요도(1~3)</span>
        </label>
        <label className={labelClass}>
          설정 시트 CSV 링크
          <input
            name="settingsCsvUrl"
            type="url"
            defaultValue={defaultSettingsUrl}
            placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
            className={inputClass}
          />
          <span className="text-xs font-normal text-zinc-500">헤더: 항목, 값 (예: 하루 공부시간 = 3, 휴식일 = 2026-12-05, 2026-12-12)</span>
        </label>
        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {pending ? "동기화 중…" : "저장하고 동기화"}
        </button>
      </form>

      {fatal && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {fatal}
        </p>
      )}

      {result && <SyncResult result={result} />}
    </div>
  );
}

function describe(r: SheetResult) {
  switch (r.status) {
    case "skipped":
      return "링크 없음";
    case "failed":
      return "실패 (기존 데이터 유지)";
    case "ok":
      return `${r.saved}건 저장` + (r.skipped ? `, ${r.skipped}건 건너뜀` : "");
  }
}

function describeBlocks(r: BlocksResult) {
  if (r.status === "skipped") return "변경 없음";
  return `${r.from}부터 ${r.saved}개 생성 (하루 ${r.dailyMinutes}분 기준)`;
}

function SyncResult({ result }: { result: SyncResponse }) {
  const hasErrors = result.errors.length > 0;
  return (
    <section
      role="status"
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800"
    >
      <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">동기화 결과</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-zinc-700 dark:text-zinc-300">
        <dt className="text-zinc-500">시험일정</dt>
        <dd>{describe(result.exams)}</dd>
        <dt className="text-zinc-500">설정</dt>
        <dd>{describe(result.settings)}</dd>
        <dt className="text-zinc-500">학습 일정</dt>
        <dd>{describeBlocks(result.blocks)}</dd>
      </dl>

      {hasErrors ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium text-red-700 dark:text-red-400">오류 {result.errors.length}건</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs text-zinc-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">시트</th>
                  <th className="py-1 pr-3 font-medium">행</th>
                  <th className="py-1 font-medium">내용</th>
                </tr>
              </thead>
              <tbody className="text-zinc-700 dark:text-zinc-300">
                {result.errors.map((e, i) => (
                  <tr key={i} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="whitespace-nowrap py-1.5 pr-3">{e.sheet}</td>
                    <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums">{e.row ?? "–"}</td>
                    <td className="py-1.5">{e.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="text-emerald-700 dark:text-emerald-400">오류 없이 모두 저장했습니다.</p>
      )}
    </section>
  );
}
