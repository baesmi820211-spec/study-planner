"use client";

import { useId, useMemo, useRef, useState } from "react";
import { WorkbookCard } from "@/components/workbook-card";
import {
  CATEGORIES,
  filterWorkbooks,
  GRADES,
  GUIDE_STAGES,
  LEVELS,
  STAGE_LABELS,
  stageGuides,
  type Grade,
  type Level,
  type StageTip,
  type SubjectCategory,
  type Workbook,
} from "@/lib/subjects";

type Props = {
  tips: StageTip[];
  workbooks: Workbook[];
  initialCategory: SubjectCategory;
  /** 설정 시트의 학년. 필터 기본값 */
  initialGrade: Grade | null;
};

const STAGE_HINTS = ["시험 기간 앞 50%", "다음 30%", "마지막 20%"];

export function GuideTabs({ tips, workbooks, initialCategory, initialGrade }: Props) {
  const [category, setCategory] = useState(initialCategory);
  const [grade, setGrade] = useState<Grade | null>(initialGrade);
  const [level, setLevel] = useState<Level | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const id = useId();

  const guides = useMemo(() => stageGuides(category, tips), [category, tips]);
  const filtered = useMemo(() => filterWorkbooks(workbooks, { category, grade, level }), [workbooks, category, grade, level]);
  const totalInCategory = useMemo(() => filterWorkbooks(workbooks, { category }).length, [workbooks, category]);

  function select(next: SubjectCategory, focus = false) {
    setCategory(next);
    // 새로고침·공유해도 같은 탭이 열리도록 주소만 바꾼다
    const url = new URL(window.location.href);
    url.searchParams.set("subject", next);
    window.history.replaceState(null, "", url);
    if (focus) tabRefs.current[next]?.focus();
  }

  function onTabKeyDown(e: React.KeyboardEvent) {
    const i = CATEGORIES.indexOf(category);
    const moves: Record<string, number> = {
      ArrowRight: (i + 1) % CATEGORIES.length,
      ArrowLeft: (i - 1 + CATEGORIES.length) % CATEGORIES.length,
      Home: 0,
      End: CATEGORIES.length - 1,
    };
    if (e.key in moves) {
      e.preventDefault();
      select(CATEGORIES[moves[e.key]], true);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 과목 탭: 좁은 화면에서는 옆으로 밀어서 본다 */}
      <div
        role="tablist"
        aria-label="과목"
        onKeyDown={onTabKeyDown}
        className="-mx-4 flex gap-1 overflow-x-auto border-b border-zinc-200 px-4 [scrollbar-width:none] dark:border-zinc-800"
      >
        {CATEGORIES.map((c) => {
          const selected = c === category;
          return (
            <button
              key={c}
              ref={(el) => {
                tabRefs.current[c] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${c}`}
              aria-selected={selected}
              aria-controls={`${id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(c)}
              className={`-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                selected
                  ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${category}`} className="flex flex-col gap-10">
        <section aria-labelledby={`${id}-stages`} className="flex flex-col gap-3">
          <h2 id={`${id}-stages`} className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {category} 단계별 학습법
          </h2>
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {GUIDE_STAGES.map((stage, i) => (
              <li
                key={stage}
                className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <p className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {i + 1}. {STAGE_LABELS[stage]}
                  </span>
                  <span className="text-xs text-zinc-500">{STAGE_HINTS[i]}</span>
                </p>
                <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{guides[stage]}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby={`${id}-books`} className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2 id={`${id}-books`} className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              추천 문제집{" "}
              <span className="text-sm font-normal text-zinc-500 tabular-nums">
                {filtered.length}
                {filtered.length !== totalInCategory && ` / ${totalInCategory}`}권
              </span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                학년
                <select
                  value={grade ?? ""}
                  onChange={(e) => setGrade((e.target.value || null) as Grade | null)}
                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                >
                  <option value="">전체</option>
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <div role="group" aria-label="수준" className="flex rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-700">
                {[null, ...LEVELS].map((l) => (
                  <button
                    key={l ?? "all"}
                    type="button"
                    aria-pressed={level === l}
                    onClick={() => setLevel(l)}
                    className={`rounded-md px-3 py-1 text-sm transition-colors ${
                      level === l
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {l ?? "전체"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filtered.length > 0 ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((w) => (
                <li key={w.id}>
                  <WorkbookCard workbook={w} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
              {totalInCategory === 0 ? (
                <p>아직 등록된 {category} 문제집이 없습니다.</p>
              ) : (
                <>
                  <p>조건에 맞는 문제집이 없습니다.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setGrade(null);
                      setLevel(null);
                    }}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    필터 초기화
                  </button>
                </>
              )}
            </div>
          )}
          <p className="text-xs text-zinc-500">학년이 정해지지 않은 문제집은 모든 학년에 표시됩니다.</p>
        </section>
      </div>
    </div>
  );
}
