"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import FullCalendar, { type CalendarRef, type EventInput } from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import listPlugin from "@fullcalendar/react/list";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import koLocale from "@fullcalendar/react/locales/ko";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";

import { setBlockCompleted } from "@/app/study-blocks/actions";
import type { Phase } from "@/lib/scheduler";
import { WorkbookBadges } from "@/components/workbook-card";
import {
  assignSubjectColors,
  categoryOf,
  guideFor,
  PHASE_LABELS,
  recommendWorkbooks,
  subjectProgress,
  type Grade,
  type StageTip,
  type Workbook,
} from "@/lib/subjects";

export type CalendarBlock = {
  id: string;
  block_date: string;
  subject: string;
  exam_title: string;
  scope: string | null;
  phase: Phase;
  minutes: number;
  is_completed: boolean;
  /** 시험 범위 분량(페이지·단원 수). 시험이 지워졌으면 null */
  amount: number | null;
};

// ---------------------------------------------------------------------------
// 브라우저 상태 (서버 렌더링 때는 기본값)

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const noop = () => () => {};
/** 달력은 화면 크기에 따라 보기가 달라서 브라우저에서만 그린다 */
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

// ---------------------------------------------------------------------------

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );

const PHASE_SHORT: Record<Phase, string> = { concept: "개념", practice: "문제", final: "실전", review: "총정리" };

const formatMinutes = (m: number) => {
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h === 0 ? `${rest}분` : rest === 0 ? `${h}시간` : `${h}시간 ${rest}분`;
};

type Props = {
  initialBlocks: CalendarBlock[];
  /** study_tips의 과목 단계 멘트 (없으면 기본 멘트) */
  tips?: StageTip[];
  workbooks?: Workbook[];
  /** 설정 시트의 학년. 추천 문제집을 거른다 */
  grade?: Grade | null;
};

export function StudyCalendar({ initialBlocks, tips = [], workbooks = [], grade = null }: Props) {
  const [blocks, setBlocks] = useState(initialBlocks);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const colors = useMemo(() => assignSubjectColors(initialBlocks.map((b) => b.subject)), [initialBlocks]);
  const progress = useMemo(() => subjectProgress(blocks), [blocks]);
  const selected = blocks.find((b) => b.id === selectedId) ?? null;

  async function toggle(id: string, completed: boolean) {
    setError(null);
    setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, is_completed: completed } : b)));
    setSaving((s) => new Set(s).add(id));
    const result = await setBlockCompleted(id, completed).catch(() => ({ error: "서버에 연결할 수 없습니다." }));
    if (result.error) {
      setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, is_completed: !completed } : b)));
      setError(result.error);
    }
    setSaving((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }

  if (blocks.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
        아직 학습 일정이 없습니다. 설정에서 구글시트를 동기화하면 시험 일정에 맞춰 자동으로 만들어집니다.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ProgressBars progress={progress} colors={colors} />
      <Calendar blocks={blocks} colors={colors} onSelect={setSelectedId} />
      <BlockDialog
        block={selected}
        guide={selected ? guideFor(selected.subject, selected.phase, tips) : ""}
        recommended={selected ? recommendWorkbooks(workbooks, selected.subject, selected.phase, grade) : []}
        color={selected ? colors[selected.subject] : undefined}
        saving={selected ? saving.has(selected.id) : false}
        error={error}
        onToggle={toggle}
        onClose={() => {
          setSelectedId(null);
          setError(null);
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 과목별 진도율

function ProgressBars({ progress, colors }: { progress: ReturnType<typeof subjectProgress>; colors: Record<string, string> }) {
  const done = progress.reduce((s, p) => s + p.done, 0);
  const total = progress.reduce((s, p) => s + p.total, 0);

  return (
    <section aria-labelledby="progress-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="progress-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          과목별 진도율
        </h2>
        <p className="text-xs text-zinc-500 tabular-nums">
          전체 {total === 0 ? 0 : Math.round((done / total) * 100)}% · {formatMinutes(done)} / {formatMinutes(total)}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {progress.map((p) => (
          <li key={p.subject} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: colors[p.subject] }} />
                <span className="truncate">{p.subject}</span>
              </span>
              <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                {p.percent}% <span className="hidden sm:inline">({formatMinutes(p.done)} / {formatMinutes(p.total)})</span>
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`${p.subject} 진도율`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={p.percent}
              className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
            >
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{ width: `${p.percent}%`, background: colors[p.subject] }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 달력

function Calendar({
  blocks,
  colors,
  onSelect,
}: {
  blocks: CalendarBlock[];
  colors: Record<string, string>;
  onSelect: (id: string) => void;
}) {
  const mounted = useMounted();
  const isMobile = useMediaQuery("(max-width: 639px)");
  const isDark = useMediaQuery("(prefers-color-scheme: dark)");
  const ref = useRef<CalendarRef>(null);

  // 주 보기: 넓은 화면은 칸, 좁은 화면은 목록
  const weekView = isMobile ? "listWeek" : "dayGridWeek";
  useEffect(() => {
    const api = ref.current?.getApi();
    const type = api?.view.type;
    if (api && (type === "listWeek" || type === "dayGridWeek") && type !== weekView) api.changeView(weekView);
  }, [weekView]);

  const events = useMemo<EventInput[]>(
    () =>
      blocks.map((b, i) => ({
        id: b.id,
        // 칸이 좁아 짧게: "✓ 수학 · 개념 90분" (자세한 내용은 모달)
        title: `${b.is_completed ? "✓ " : ""}${b.subject} · ${PHASE_SHORT[b.phase]} ${b.minutes}분`,
        start: b.block_date,
        allDay: true,
        color: colors[b.subject],
        className: b.is_completed ? "opacity-50" : "",
        extendedProps: { order: i, short: `${b.is_completed ? "✓" : ""}${b.subject}` },
      })),
    [blocks, colors],
  );

  if (!mounted) {
    return <div className="h-[480px] animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" aria-hidden />;
  }

  return (
    <section aria-label="학습 달력" className="study-calendar text-sm">
      <FullCalendar
        ref={ref}
        plugins={[dayGridPlugin, listPlugin, classicThemePlugin]}
        locale={koLocale}
        colorScheme={isDark ? "dark" : "light"}
        initialView={isMobile ? "listWeek" : "dayGridMonth"}
        headerToolbar={
          isMobile
            ? { start: "title", end: "prev,next" }
            : { start: "prev,next today", center: "title", end: `dayGridMonth,${weekView}` }
        }
        footerToolbar={isMobile ? { start: "today", end: `dayGridMonth,${weekView}` } : false}
        buttons={{ dayGridMonth: { text: "월" }, dayGridWeek: { text: "주" }, listWeek: { text: "주" } }}
        height="auto"
        dayMaxEvents={isMobile ? 2 : false}
        eventOrder="order"
        // 모든 블록이 종일 일정이라 목록 보기의 "종일" 칸은 숨긴다
        displayEventTime={false}
        // 휴대폰 월 보기는 칸이 좁아 과목명만
        eventContent={(arg) => (
          <span className="block truncate px-0.5">
            {isMobile && arg.view.type === "dayGridMonth" ? arg.event.extendedProps.short : arg.event.title}
          </span>
        )}
        events={events}
        eventClick={(info) => {
          info.jsEvent.preventDefault();
          onSelect(info.event.id);
        }}
      />
    </section>
  );
}

// ---------------------------------------------------------------------------
// 일정 상세 모달

function BlockDialog({
  block,
  guide,
  recommended,
  color,
  saving,
  error,
  onToggle,
  onClose,
}: {
  block: CalendarBlock | null;
  guide: string;
  recommended: Workbook[];
  color: string | undefined;
  saving: boolean;
  error: string | null;
  onToggle: (id: string, completed: boolean) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const isOpen = block !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // 바깥(배경)을 누르면 닫는다
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      aria-labelledby="block-dialog-title"
      className="mx-0 mt-auto mb-0 w-full max-w-none rounded-t-2xl bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/40 sm:m-auto sm:max-w-md sm:rounded-2xl dark:bg-zinc-900 dark:text-zinc-100"
    >
      {block && (
        <div className="flex flex-col gap-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
          <header className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-xs text-zinc-500">{formatDate(block.block_date)}</p>
              <h2 id="block-dialog-title" className="flex items-center gap-2 text-lg font-semibold">
                <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: color }} />
                <span className="truncate">{block.subject}</span>
              </h2>
              <p className="truncate text-sm text-zinc-500">{block.exam_title}</p>
            </div>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              aria-label="닫기"
              className="-mr-2 -mt-1 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="size-5" aria-hidden>
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          </header>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-zinc-500">단계</dt>
            <dd>{PHASE_LABELS[block.phase]}</dd>
            <dt className="text-zinc-500">범위</dt>
            <dd>{block.scope ?? <span className="text-zinc-400">시트에 범위가 없습니다</span>}</dd>
            <dt className="text-zinc-500">분량</dt>
            <dd className="tabular-nums">
              오늘 {formatMinutes(block.minutes)}
              {block.amount !== null && (
                <span className="text-zinc-500"> · 시험 범위 {block.amount.toLocaleString("ko-KR")}쪽(단원)</span>
              )}
            </dd>
          </dl>

          <section className="rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/60">
            <h3 className="mb-1 text-xs font-medium text-zinc-500">학습 멘트</h3>
            <p className="text-sm leading-relaxed">{guide}</p>
          </section>

          <section className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-medium text-zinc-500">추천 문제집</h3>
              <Link
                href={`/guide?subject=${encodeURIComponent(categoryOf(block.subject))}`}
                className="text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                더 보기
              </Link>
            </div>
            {recommended.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {recommended.map((w) => (
                  <li key={w.id} className="flex flex-col gap-1 rounded-xl border border-zinc-200 p-3 dark:border-zinc-700">
                    <WorkbookBadges workbook={w} />
                    <p className="text-sm font-medium leading-snug">{w.title}</p>
                    {(w.publisher || w.description) && (
                      <p className="line-clamp-1 text-xs text-zinc-500">
                        {[w.publisher, w.description].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-400">아직 등록된 {categoryOf(block.subject)} 문제집이 없습니다.</p>
            )}
          </section>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-200 p-4 has-checked:border-emerald-600 has-checked:bg-emerald-50 dark:border-zinc-700 dark:has-checked:bg-emerald-950/40">
            <input
              type="checkbox"
              checked={block.is_completed}
              disabled={saving}
              onChange={(e) => onToggle(block.id, e.target.checked)}
              className="size-5 accent-emerald-600"
            />
            <span className="text-sm font-medium">{block.is_completed ? "완료했어요" : "완료 표시"}</span>
            {saving && <span className="ml-auto text-xs text-zinc-500">저장 중…</span>}
          </label>

          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}
