import { Link, useSearchParams } from 'react-router-dom';
import {
  DEFAULT_CHECKPOINT_CONFIG,
  EXAM_DATE,
  roadmap,
  strings,
  t,
  type RoadmapWeek,
} from '@/content';
import type { SessionRow } from '@/db/db';
import {
  CHECKPOINT_SECTIONS,
  checkpointHref,
  practiceDay,
  type CheckpointSection,
} from '@/features/practice/plan';
import { usePracticeData } from '@/features/practice/usePracticeData';
import { Badge, Card, Select } from '@/ui';

const copy = strings.checkpoint;
const sections = Object.keys(CHECKPOINT_SECTIONS) as CheckpointSection[];

function weeklyScores(week: RoadmapWeek, sessions: SessionRow[]) {
  const config =
    week.planCheckpoint.find((block) => block.activity === 'checkpoint')?.config ??
    DEFAULT_CHECKPOINT_CONFIG;
  return sections
    .filter((section) => config[section] > 0)
    .map((section) => {
      const feature = CHECKPOINT_SECTIONS[section];
      const row = sessions.find(
        (item) =>
          item.feature === feature &&
          item.config.checkpointWeek === week.index &&
          item.endedAt !== null &&
          item.stats?.total === config[section],
      );
      return {
        section,
        count: config[section],
        score: row?.stats ?? null,
        target: week.checkpointTargets[section],
      };
    });
}

function overall(rows: ReturnType<typeof weeklyScores>) {
  if (rows.length === 0 || rows.some((row) => row.score === null)) return null;
  return Math.round(
    (100 * rows.reduce((sum, row) => sum + (row.score?.correct ?? 0), 0)) /
      rows.reduce((sum, row) => sum + row.count, 0),
  );
}

export function CheckpointPage() {
  const [params, setParams] = useSearchParams();
  const week =
    roadmap.find((item) => String(item.index) === params.get('week')) ?? practiceDay().week;
  const { sessions, error } = usePracticeData();
  const ordered = [...sessions].sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const rows = weeklyScores(week, ordered);
  const history = roadmap.map((item) => ({
    week: item.index,
    percent: overall(weeklyScores(item, ordered)),
  }));
  const current = history[week.index - 1]?.percent;
  const previous = history[week.index - 2]?.percent;
  const delta = current != null && previous != null ? current - previous : null;

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="space-y-2">
        <h1 className="font-display text-heading font-bold">{copy.title}</h1>
        <p className="text-fg-muted">{copy.subtitle}</p>
      </header>
      <Select
        label="Tuần kiểm tra"
        value={String(week.index)}
        onChange={(value) => setParams({ week: value })}
        options={roadmap.map((item) => ({
          value: String(item.index),
          label: `Tuần ${item.index} · ${item.title}`,
        }))}
      />
      {error && (
        <p role="alert" className="text-wrong-text">
          Chưa đọc được kết quả trên thiết bị.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map(({ section, count, score, target }) => (
          <Card key={section} className="flex flex-col items-start gap-2">
            <h2 className="font-display text-xl font-semibold">{copy.sections[section]}</h2>
            <p className="text-sm text-fg-muted">
              {count} câu · {t(copy.target, { n: target })}
            </p>
            {score && (
              <p className="flex items-center gap-2">
                <span className="font-mono">
                  {score.correct}/{count} · {Math.round(score.accuracy * 100)}%
                </span>
                <Badge variant={score.accuracy * 100 >= target ? 'correct' : 'neutral'}>
                  {score.accuracy * 100 >= target ? copy.passed : copy.notPassed}
                </Badge>
              </p>
            )}
            <Link
              className="mt-2 inline-flex min-h-11 items-center rounded-md border border-border-strong px-4 font-semibold text-primary-text"
              to={checkpointHref(week.index, section)}
            >
              {score ? 'Làm lại' : copy.start}{' '}
              <span className="sr-only">{copy.sections[section]}</span>
            </Link>
          </Card>
        ))}
      </div>
      <p className="text-sm text-fg-muted">{copy.noInstrumentNote}</p>
      <Card className="space-y-3">
        <h2 className="font-display text-xl font-semibold">{copy.progressChart}</h2>
        {current != null && (
          <p>
            {t(copy.overall, { n: current })}
            {delta !== null &&
              ` · ${t(copy.vsLastWeek, { delta: `${delta > 0 ? '+' : ''}${delta} điểm %` })}`}
          </p>
        )}
        {history.every((item) => item.percent === null) ? (
          <p className="text-fg-muted">{copy.noHistory}</p>
        ) : (
          <ul className="space-y-2">
            {history
              .filter((item) => item.percent !== null)
              .map((item) => (
                <li
                  key={item.week}
                  className="grid grid-cols-[3.5rem_1fr_3rem] items-center gap-3 text-sm"
                >
                  <span>Tuần {item.week}</span>
                  <progress
                    aria-label={`Tuần ${item.week}`}
                    className="h-3 w-full accent-[var(--color-primary)]"
                    max={100}
                    value={item.percent ?? 0}
                  />
                  <span className="text-right font-mono">{item.percent}%</span>
                </li>
              ))}
          </ul>
        )}
      </Card>
      {week.examDate && (
        <Card className="space-y-2">
          <h2 className="font-display text-xl font-semibold">{copy.examTitle}</h2>
          <p>{copy.examIntro}</p>
          <p>
            {t(copy.examDate, {
              date: new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC' }).format(
                new Date(EXAM_DATE),
              ),
            })}
          </p>
        </Card>
      )}
    </section>
  );
}
