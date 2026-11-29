import type { Workbook } from "@/lib/subjects";

const LEVEL_STYLE: Record<string, string> = {
  기초: "bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-400/20",
  실력: "bg-blue-50 text-blue-800 ring-blue-600/20 dark:bg-blue-950/50 dark:text-blue-300 dark:ring-blue-400/20",
  심화: "bg-rose-50 text-rose-800 ring-rose-600/20 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-400/20",
};
const BADGE = "inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset";
const NEUTRAL = "bg-zinc-50 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-400/20";

export function WorkbookBadges({ workbook }: { workbook: Workbook }) {
  return (
    <span className="flex flex-wrap gap-1">
      {workbook.level && <span className={`${BADGE} ${LEVEL_STYLE[workbook.level]}`}>{workbook.level}</span>}
      <span className={`${BADGE} ${NEUTRAL}`}>{workbook.grade ?? "전 학년"}</span>
    </span>
  );
}

/** /guide의 문제집 카드 */
export function WorkbookCard({ workbook }: { workbook: Workbook }) {
  return (
    <article className="flex h-full flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <WorkbookBadges workbook={workbook} />
      <h3 className="font-semibold leading-snug text-zinc-900 dark:text-zinc-100">{workbook.title}</h3>
      <p className="text-xs text-zinc-500">
        {[workbook.publisher, workbook.subject, `${workbook.total_units}단원`].filter(Boolean).join(" · ")}
      </p>
      {workbook.description && (
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{workbook.description}</p>
      )}
    </article>
  );
}
