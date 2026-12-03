/**
 * T-103 — Thích ứng + ôn điểm yếu (pure, no I/O).
 *
 * - Item keys: `chord:<key>:<quality>:<inv>`, `degree:<n>`, `prog:<id>`, `melody:<levelId>`,
 *   `key:<keyName>`.
 * - Leitner, 5 boxes: correct on the first try → one box up, wrong → box 1. Review interval per
 *   box: 0 / 1 / 2 / 4 / 8 days.
 * - {@link pickWeighted}: favours due items and low boxes, never the same item twice in a row
 *   when there is an alternative (interleaving).
 * - {@link levelDecision}: 'up' when the last two sessions are ≥ 85 %, 'down' when the last one is
 *   < 65 %, else 'stay'.
 */
import type { LeitnerBox, MasteryKind, MasteryRow } from '@/db/db';

export type { LeitnerBox, MasteryKind, MasteryRow };

/* ------------------------------------------------------------------ */
/* Item keys                                                           */
/* ------------------------------------------------------------------ */

export const chordItem = (key: string, quality: string, inversion: number): string =>
  `chord:${key}:${quality}:${inversion}`;
export const degreeItem = (degree: number): string => `degree:${degree}`;
export const progItem = (id: string): string => `prog:${id}`;
export const melodyItem = (levelId: string): string => `melody:${levelId}`;
export const keyItem = (keyName: string): string => `key:${keyName}`;

const KINDS: readonly MasteryKind[] = ['chord', 'degree', 'prog', 'melody', 'key'];

/** Kind of an item key (its prefix), null when unknown. */
export function itemKind(item: string): MasteryKind | null {
  const prefix = item.slice(0, item.indexOf(':'));
  return (KINDS as readonly string[]).includes(prefix) ? (prefix as MasteryKind) : null;
}

/* ------------------------------------------------------------------ */
/* Leitner                                                             */
/* ------------------------------------------------------------------ */

export const DAY_MS = 86_400_000;

/** Review interval (days) of each box. */
export const LEITNER_INTERVAL_DAYS: Readonly<Record<LeitnerBox, number>> = {
  1: 0,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
};

const clampBox = (n: number): LeitnerBox => Math.min(5, Math.max(1, Math.round(n))) as LeitnerBox;

/**
 * New state after one answer (the FIRST try of a question). A never-seen item starts in box 1,
 * so a first correct answer puts it in box 2.
 */
export function applyAnswer(
  prev: MasteryRow | null | undefined,
  item: string,
  ok: boolean,
  now: number,
): MasteryRow {
  const box: LeitnerBox = ok ? clampBox((prev?.box ?? 1) + 1) : 1;
  return {
    item,
    kind: prev?.kind ?? itemKind(item) ?? 'chord',
    box,
    due: now + LEITNER_INTERVAL_DAYS[box] * DAY_MS,
    lastAt: now,
    seen: (prev?.seen ?? 0) + 1,
    correct: (prev?.correct ?? 0) + (ok ? 1 : 0),
    wrong: (prev?.wrong ?? 0) + (ok ? 0 : 1),
  };
}

/* ------------------------------------------------------------------ */
/* Weighted pick                                                       */
/* ------------------------------------------------------------------ */

/** Base weight per box (low box = asked more). */
export const BOX_WEIGHT: Readonly<Record<LeitnerBox, number>> = { 1: 8, 2: 4, 3: 2, 4: 1, 5: 0.5 };
/** Multiplier when the item is due / not due yet. */
export const DUE_FACTOR = 3;
export const NOT_DUE_FACTOR = 0.5;
/** Weight of an item never answered (between a due box 1 and a due box 2). */
export const NEW_ITEM_WEIGHT = 10;

/** Selection weight of an item at `now`. */
export function itemWeight(m: MasteryRow | null | undefined, now: number): number {
  if (!m) return NEW_ITEM_WEIGHT;
  return BOX_WEIGHT[clampBox(m.box)] * (m.due <= now ? DUE_FACTOR : NOT_DUE_FACTOR);
}

export interface WeightedItem {
  /** Item key (see the key builders above). */
  item: string;
  /** Stored state, null/undefined = never answered. */
  mastery?: MasteryRow | null;
}

export interface PickOptions {
  /** Returns [0, 1). Default Math.random. */
  rng?: () => number;
  /** Item asked just before — skipped when another item exists (interleaving). */
  avoid?: string | null;
}

/**
 * Weighted random pick favouring due items and low boxes; never returns `opts.avoid` when another
 * item is available. Null for an empty list.
 */
export function pickWeighted<T extends WeightedItem>(
  items: readonly T[],
  now: number,
  opts: PickOptions = {},
): T | null {
  if (items.length === 0) return null;
  const rng = opts.rng ?? Math.random;
  const avoid = opts.avoid ?? null;
  const others = avoid === null ? items : items.filter((i) => i.item !== avoid);
  const pool = others.length > 0 ? others : items;
  const weights = pool.map((i) => itemWeight(i.mastery, now));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.min(0.999999999, Math.max(0, rng())) * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i] ?? 0;
    if (r < 0) return pool[i] ?? null;
  }
  return pool[pool.length - 1] ?? null;
}

/* ------------------------------------------------------------------ */
/* Level adjustment                                                    */
/* ------------------------------------------------------------------ */

export const LEVEL_UP_ACCURACY = 0.85;
export const LEVEL_DOWN_ACCURACY = 0.65;

export type LevelDecision = 'up' | 'down' | 'stay';

/**
 * Level change from the accuracies (0..1) of past sessions at the current level, OLDEST FIRST:
 * 'up' when the last two are both ≥ 0.85, 'down' when the last one is < 0.65, else 'stay'.
 * Accepts plain numbers or session stats (`{ accuracy }`).
 */
export function levelDecision(history: readonly (number | { accuracy: number })[]): LevelDecision {
  const acc = history.map((h) => (typeof h === 'number' ? h : h.accuracy));
  const last = acc[acc.length - 1];
  const before = acc[acc.length - 2];
  if (last === undefined) return 'stay';
  if (before !== undefined && last >= LEVEL_UP_ACCURACY && before >= LEVEL_UP_ACCURACY) return 'up';
  if (last < LEVEL_DOWN_ACCURACY) return 'down';
  return 'stay';
}
