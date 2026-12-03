import { EXAM_DATE, ROADMAP_START, roadmap, WEEKDAYS, type PracticeBlock } from '@/content';
import { toDateKey } from '@/db/db';

const DAY_MS = 86_400_000;

export const PLAN_MODES = ['plan40', 'plan30', 'planNoInstrument', 'planCheckpoint'] as const;
export type PlanMode = (typeof PLAN_MODES)[number];

export const PRACTICE_ROUTES = {
  chordDrill: '/drill',
  earDegree: '/ear',
  progressionQuiz: '/quiz',
  melodyEcho: '/melody',
  songs: '/protocol',
  rhythm: '/protocol',
  checkpoint: '/checkpoint',
  free: null,
} as const;

export const CHECKPOINT_SECTIONS = {
  ear: 'earDegree',
  quiz: 'progressionQuiz',
  melody: 'melodyEcho',
  drill: 'chordDrill',
} as const;
export type CheckpointSection = keyof typeof CHECKPOINT_SECTIONS;

export function dateDistance(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

export function practiceDay(date = toDateKey(Date.now())) {
  const daysFromStart = dateDistance(ROADMAP_START, date);
  const daysToExam = dateDistance(date, EXAM_DATE);
  const week = roadmap[Math.min(8, Math.max(0, Math.floor(daysFromStart / 7)))]!;
  const weekday = WEEKDAYS[dateDistance(week.startDate, date)];
  return { week, daysToExam, checkpointDay: weekday === week.checkpointDay };
}

export function practiceHref(block: PracticeBlock, week: number, mode: PlanMode, index: number) {
  const route =
    block.activity === 'free' && block.note?.startsWith('Khởi động:')
      ? '/lessons'
      : PRACTICE_ROUTES[block.activity];
  if (!route) return null;
  const params = new URLSearchParams({ week: String(week), plan: mode, block: String(index) });
  return `${route}?${params}`;
}

export function launchedBlock<A extends PracticeBlock['activity']>(
  params: URLSearchParams,
  activity: A,
) {
  const week = roadmap.find((item) => String(item.index) === params.get('week'));
  const plan = PLAN_MODES.find((mode) => mode === params.get('plan'));
  const index = params.get('block');
  const block = week && plan && index !== null ? week[plan][Number(index)] : undefined;
  return block?.activity === activity ? (block as Extract<PracticeBlock, { activity: A }>) : null;
}

export function checkpointHref(week: number, section: CheckpointSection) {
  return `${PRACTICE_ROUTES[CHECKPOINT_SECTIONS[section]]}?checkpoint=${week}`;
}

export function checkpointLaunch(params: URLSearchParams, section: CheckpointSection) {
  const week = roadmap.find((item) => String(item.index) === params.get('checkpoint'));
  const config = week?.planCheckpoint.find((block) => block.activity === 'checkpoint')?.config;
  return week && config?.[section] ? { week, count: config[section] } : null;
}

export function practiceStreak(dates: ReadonlySet<string>, today: string): number {
  let date = Date.parse(today);
  if (!dates.has(today)) date -= DAY_MS;
  let count = 0;
  while (dates.has(new Date(date).toISOString().slice(0, 10))) {
    count += 1;
    date -= DAY_MS;
  }
  return count;
}
