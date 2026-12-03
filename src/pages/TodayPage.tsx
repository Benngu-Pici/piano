import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { curriculumPhases, strings, t, type Activity } from '@/content';
import { addPracticeMinutes, toDateKey } from '@/db/db';
import {
  PLAN_MODES,
  practiceDay,
  practiceHref,
  practiceStreak,
  type PlanMode,
} from '@/features/practice/plan';
import { usePracticeData } from '@/features/practice/usePracticeData';
import { Button, Card, Select } from '@/ui';

const copy = strings.today;
const planOptions = [
  { value: 'plan40', label: copy.modeFull },
  { value: 'plan30', label: copy.modeShort },
  { value: 'planNoInstrument', label: copy.modeNoInstrument },
  { value: 'planCheckpoint', label: strings.checkpoint.title },
] as const;
const activityLabels: Record<Activity, string> = {
  chordDrill: strings.nav.drill,
  earDegree: strings.nav.ear,
  progressionQuiz: strings.nav.quiz,
  melodyEcho: strings.melody.title,
  songs: strings.protocol.title,
  rhythm: strings.nav.rhythm,
  checkpoint: strings.checkpoint.title,
  free: 'Tập tự do',
};

type BlockResult = 'done' | 'skipped';
interface PlanState {
  mode: PlanMode;
  results: BlockResult[];
  elapsed: number;
  startedAt: number | null;
  total: number;
}

function loadDay(storageKey: string, mode: PlanMode): PlanState {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<PlanState>;
      if (
        saved.mode &&
        PLAN_MODES.includes(saved.mode) &&
        Array.isArray(saved.results) &&
        saved.results.every((r) => r === 'done' || r === 'skipped') &&
        typeof saved.elapsed === 'number' &&
        Number.isFinite(saved.elapsed) &&
        typeof saved.total === 'number' &&
        Number.isFinite(saved.total) &&
        (saved.startedAt === null ||
          (typeof saved.startedAt === 'number' && Number.isFinite(saved.startedAt)))
      ) {
        return {
          mode: saved.mode,
          results: saved.results,
          elapsed: saved.elapsed,
          total: saved.total,
          startedAt: saved.startedAt,
        };
      }
    }
  } catch {
    // The in-memory timer still works when storage is unavailable.
  }
  return { mode, results: [], elapsed: 0, startedAt: null, total: 0 };
}

function formatTime(milliseconds: number) {
  const seconds = Math.ceil(Math.abs(milliseconds) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function TodayPage() {
  const today = toDateKey(Date.now());
  return <DailyPlan key={today} date={today} />;
}

function DailyPlan({ date }: { date: string }) {
  const { week, daysToExam, checkpointDay } = practiceDay(date);
  const phase = curriculumPhases.find((item) => item.phase === week.phase);
  const storageKey = `pianoear-plan:${date}`;
  const [plan, setPlan] = useState(() =>
    loadDay(storageKey, checkpointDay ? 'planCheckpoint' : 'plan40'),
  );
  const [clock, setClock] = useState(Date.now);
  const [savingError, setSavingError] = useState(false);
  const { days, error } = usePracticeData();
  const blocks = week[plan.mode];
  const index = plan.results.length;
  const block = blocks[index];
  const running = plan.startedAt !== null;
  const elapsed =
    plan.elapsed + (plan.startedAt === null ? 0 : Math.max(0, clock - plan.startedAt));
  const remaining = block ? block.minutes * 60_000 - elapsed : 0;
  const href = block ? practiceHref(block, week.index, plan.mode, index) : null;
  const daysPracticed = new Set(days.filter((day) => day.minutes > 0).map((day) => day.date));
  const streak = practiceStreak(daysPracticed, date);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setClock(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running]);

  function save(next: PlanState) {
    setPlan(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setSavingError(true);
    }
  }

  function start() {
    if (running) return;
    const startedAt = Date.now();
    setClock(startedAt);
    save({ ...plan, startedAt });
  }

  function complete(result: BlockResult) {
    if (!block) return;
    const now = Date.now();
    const duration =
      plan.elapsed + (plan.startedAt === null ? 0 : Math.max(0, now - plan.startedAt));
    const minutes = result === 'done' ? Math.min(block.minutes, duration / 60_000) : 0;
    if (
      minutes > 0 &&
      (block.activity === 'free' || block.activity === 'songs' || block.activity === 'rhythm')
    ) {
      void addPracticeMinutes(minutes, block.activity, now).catch(() => setSavingError(true));
    }
    save({
      ...plan,
      elapsed: 0,
      startedAt: null,
      results: [...plan.results, result],
      total: plan.total + minutes,
    });
  }

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="space-y-2">
        <p className="font-medium text-primary-text">
          {t(copy.weekPhase, { week: week.index, phase: week.phase, name: phase?.name ?? '' })}
        </p>
        <h1 className="font-display text-heading font-bold">{copy.title}</h1>
        <p className="text-fg-muted">{week.title}</p>
        <Link
          className="inline-block py-2 text-primary-text underline"
          to={`/lessons?week=${week.index}`}
        >
          Giáo trình tuần này và bản nhạc hai tay
        </Link>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <p className="text-sm text-fg-muted">{copy.streak}</p>
          <p className="mt-1 font-semibold">
            {streak ? t(copy.streakDays, { n: streak }) : copy.streakNone}
          </p>
        </Card>
        <Card>
          <p className="font-semibold">
            {daysToExam > 0
              ? t(copy.daysToTet, { days: daysToExam })
              : daysToExam === 0
                ? copy.tetToday
                : 'Đã qua ngày thi trong giáo án'}
          </p>
          <Link
            className="mt-1 inline-block text-sm text-primary-text underline"
            to={`/checkpoint?week=${week.index}`}
          >
            {strings.checkpoint.title}
          </Link>
        </Card>
      </div>
      {checkpointDay && <p className="text-primary-text">{copy.checkpointDayNotice}</p>}
      {(savingError || error) && (
        <p role="alert" className="text-wrong-text">
          Có lỗi khi đọc hoặc lưu dữ liệu buổi tập trên thiết bị.
        </p>
      )}
      <Card className="flex flex-col gap-5">
        <Select
          label={copy.chooseMode}
          options={planOptions}
          value={plan.mode}
          disabled={index !== 0 || running || plan.elapsed > 0}
          onChange={(mode) => save({ ...plan, mode })}
        />
        {block ? (
          <>
            <div className="space-y-2">
              <p className="text-sm font-medium text-primary-text">
                {t(copy.blockOf, { current: index + 1, total: blocks.length })}
              </p>
              <h2 className="font-display text-xl font-semibold">
                {block.activity === 'free'
                  ? (block.config?.focus ?? activityLabels.free)
                  : activityLabels[block.activity]}
              </h2>
              {block.note && <p className="text-fg-muted">{block.note}</p>}
              <p className="font-mono text-3xl tabular-nums">
                {t(remaining < 0 ? copy.blockOvertime : copy.blockTimer, {
                  time: formatTime(remaining),
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {running ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const now = Date.now();
                    save({
                      ...plan,
                      elapsed: plan.elapsed + Math.max(0, now - (plan.startedAt ?? now)),
                      startedAt: null,
                    });
                  }}
                >
                  {copy.pause}
                </Button>
              ) : (
                <Button variant={href ? 'secondary' : 'primary'} onClick={start}>
                  {plan.elapsed ? copy.resume : copy.start}
                </Button>
              )}
              {href && (
                <Link
                  onClick={start}
                  className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 font-semibold text-primary-fg"
                  to={href}
                >
                  {copy.openActivity}
                </Link>
              )}
              <Button variant="outline" onClick={() => complete('done')}>
                {copy.blockDone}
              </Button>
              <Button variant="ghost" onClick={() => complete('skipped')}>
                {copy.skipBlock}
              </Button>
            </div>
          </>
        ) : (
          <div role="status" className="space-y-2">
            <h2 className="font-display text-xl font-semibold">{copy.summaryTitle}</h2>
            <p>
              {t(copy.summaryMinutes, { n: Math.round(plan.total) })} ·{' '}
              {t(copy.summaryBlocks, {
                done: plan.results.filter((r) => r === 'done').length,
                total: blocks.length,
              })}
            </p>
          </div>
        )}
      </Card>
      <ol className="grid gap-2 text-sm sm:grid-cols-2">
        {blocks.map((item, i) => (
          <li
            key={i}
            aria-current={i === index ? 'step' : undefined}
            className="rounded-md border border-border bg-surface px-4 py-3"
          >
            {activityLabels[item.activity]} · {item.minutes} phút
            {plan.results[i] && ` · ${plan.results[i] === 'done' ? 'Đã xong' : 'Đã bỏ qua'}`}
          </li>
        ))}
      </ol>
    </section>
  );
}
