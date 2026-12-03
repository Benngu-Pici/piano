import { EXAM_DATE, ROADMAP_START, roadmap, WEEKDAYS, type PracticeBlock } from '@/content';
import { toDateKey } from '@/db/db';
import type { DegreeNumber } from '@/engine';
import type { ChordDrillConfig, DrillInversion } from '../chordDrill/contract';
import type { EarDegreeConfig } from '../earDegree/contract';
import type { MelodyEchoOptions } from '../melodyEcho/contract';
import type { ProgressionQuizConfig } from '../progressionQuiz/contract';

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

/* ------------------------------------------------------------------------------------------ */
/* T-125/T-126: block config → feature config (pages call these instead of mapping by hand)    */
/* ------------------------------------------------------------------------------------------ */

type BlockConfig<A extends PracticeBlock['activity']> = NonNullable<
  Extract<PracticeBlock, { activity: A }>['config']
>;

const isInversion = (n: number): n is DrillInversion => n === 0 || n === 1 || n === 2 || n === 3;
const isDegree = (n: number): n is DegreeNumber => Number.isInteger(n) && n >= 1 && n <= 7;

/**
 * Chord Drill config of a Today block: keys, minorRoots, qualities, inversions, sequence,
 * touchQuality (+ adaptive). Fields the block omits keep `defaults`.
 */
export function chordDrillConfigFromBlock(
  block: BlockConfig<'chordDrill'>,
  defaults: ChordDrillConfig,
): ChordDrillConfig {
  return {
    ...defaults,
    keys: [...block.keys],
    qualities: [...block.qualities],
    inversions: block.inversions.filter(isInversion),
    adaptive: true,
    ...(block.minorRoots && { minorRoots: [...block.minorRoots] }),
    ...(block.sequence && {
      sequence: {
        length: block.sequence.length,
        ...(block.sequence.progressions && { progressions: [...block.sequence.progressions] }),
      },
    }),
    ...(block.touchQuality !== undefined && { touchQuality: block.touchQuality }),
  };
}

/**
 * Nghe bậc config of a Today block: level (`mode`), key mode (`keyMode` → `mode`), minorScale,
 * degrees, keys (+ adaptive).
 */
export function earDegreeConfigFromBlock(
  block: BlockConfig<'earDegree'>,
  defaults: EarDegreeConfig,
): EarDegreeConfig {
  const mode = block.keyMode ?? 'major';
  return {
    ...defaults,
    level: block.mode,
    mode,
    degrees: block.degrees.filter(isDegree),
    adaptive: true,
    ...(block.keys && { keys: [...block.keys] }),
    ...(mode === 'minor' && block.minorScale && { minorScale: block.minorScale }),
  };
}

/** Đố vòng config of a Today block: progressionIds, answerMode, keys, modes (+ adaptive). */
export function progressionQuizConfigFromBlock(
  block: BlockConfig<'progressionQuiz'>,
  defaults: ProgressionQuizConfig,
): ProgressionQuizConfig {
  return {
    ...defaults,
    progressionIds: [...block.progressionIds],
    answerMode: block.answerMode,
    adaptive: true,
    ...(block.keys && { keys: [...block.keys] }),
    ...(block.modes && { modes: [...block.modes] }),
  };
}

/** Đàn lại giai điệu options of a Today block: levels, keys, rhythm (+ adaptive). */
export function melodyEchoOptionsFromBlock(
  block: BlockConfig<'melodyEcho'>,
): Pick<MelodyEchoOptions, 'levels' | 'keys' | 'rhythm' | 'adaptive'> {
  return {
    levels: [...block.levels],
    adaptive: true,
    ...(block.keys && { keys: [...block.keys] }),
    ...(block.rhythm && block.rhythm.length > 0 && { rhythm: [...block.rhythm] }),
  };
}
