/**
 * Rhythm generation and grading for melodies (T-120). Durations and onsets are in beats
 * (quarter note = 1, eighth = 0.5, triplet eighth = 1/3), metre 4/4.
 */

export type RhythmLevelId = 'r1' | 'r2' | 'r3' | 'r4' | 'r5';

/** One rhythm difficulty level. */
export interface RhythmLevel {
  id: RhythmLevelId;
  /**
   * Rhythmic cells (durations in beats) the phrase is built from. Every cell lasts a whole
   * number of beats and never crosses a bar line.
   */
  cells: readonly (readonly number[])[];
  /** The level's new figure: used at least once whenever the note count allows it. */
  signature: readonly number[] | null;
}

/** Beats per bar (4/4). */
export const BEATS_PER_BAR = 4;
/** Default phrase length: two 4/4 bars. */
export const PHRASE_BEATS = 8;

const Q = [1] as const;
const H = [2] as const;
const EE = [0.5, 0.5] as const;
const DOTTED = [1.5, 0.5] as const;
const SYNCOPA = [0.5, 1, 0.5] as const;
const TRIPLET = [1 / 3, 1 / 3, 1 / 3] as const;

/**
 * Rhythm levels:
 * - r1 — quarter and half notes;
 * - r2 — + pairs of eighths;
 * - r3 — + dotted quarter–eighth;
 * - r4 — + syncopation eighth–quarter–eighth (the quarter sounds across the beat);
 * - r5 — + eighth-note triplets.
 * The last note of a phrase always starts in the last bar and sustains to the end of the phrase.
 */
export const RHYTHM_LEVELS: readonly RhythmLevel[] = [
  { id: 'r1', cells: [Q, H], signature: null },
  { id: 'r2', cells: [Q, H, EE], signature: EE },
  { id: 'r3', cells: [Q, H, EE, DOTTED], signature: DOTTED },
  { id: 'r4', cells: [Q, H, EE, DOTTED, SYNCOPA], signature: SYNCOPA },
  { id: 'r5', cells: [Q, H, EE, DOTTED, TRIPLET], signature: TRIPLET },
];

/** Looks up a rhythm level. Throws on unknown ids. */
export function getRhythmLevel(id: string): RhythmLevel {
  const level = RHYTHM_LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Unknown rhythm level: "${id}"`);
  return level;
}

export interface GenerateRhythmOptions {
  /** Exact number of notes. Default: random. */
  notes?: number;
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * Random rhythm of `beats` beats (default 8 = two 4/4 bars) for a level: a sequence of the
 * level's cells, then one final note that starts in the last bar and lasts until the end.
 * Cells never cross a bar line. With `opts.notes` the rhythm has exactly that many notes; the
 * level's signature figure appears at least once when possible. Returns durations in beats.
 * Deterministic for a deterministic `rng`. Throws when `beats` is not a positive integer or the
 * note count cannot fit.
 */
export function generateRhythm(
  level: RhythmLevelId,
  beats: number = PHRASE_BEATS,
  rng: () => number = Math.random,
  opts: GenerateRhythmOptions = {},
): number[] {
  const lvl = getRhythmLevel(level);
  if (!Number.isInteger(beats) || beats < 1) throw new Error(`Invalid beats: ${beats}`);
  const lastBar = BEATS_PER_BAR * Math.floor((beats - 1) / BEATS_PER_BAR);
  const target = opts.notes;
  const END = -1;

  const attempt = (needSig: boolean): number[] | null => {
    const chosen: number[] = [];
    let budget = 5000;
    const rec = (pos: number, notes: number, usedSig: boolean): boolean => {
      if (budget-- <= 0) return false;
      if (target !== undefined && notes + 1 > target) return false;
      const options: number[] = [];
      const weights: number[] = [];
      const canEnd =
        pos >= lastBar &&
        pos <= beats - 1 &&
        (target === undefined || notes + 1 === target) &&
        (usedSig || !needSig);
      if (canEnd) {
        options.push(END);
        weights.push(target === undefined ? 1.5 : 1);
      }
      lvl.cells.forEach((cell, i) => {
        const len = sum(cell);
        const inBar = pos % BEATS_PER_BAR;
        if (inBar + len > BEATS_PER_BAR || pos + len > beats - 1) return;
        options.push(i);
        weights.push(cell === lvl.signature ? 2.5 : 1);
      });
      for (const o of weightedPick(options, weights, rng)) {
        if (o === END) {
          chosen.push(beats - pos);
          return true;
        }
        const cell = lvl.cells[o] ?? Q;
        chosen.push(...cell);
        if (rec(pos + sum(cell), notes + cell.length, usedSig || cell === lvl.signature))
          return true;
        chosen.splice(chosen.length - cell.length, cell.length);
        if (budget <= 0) return false;
      }
      return false;
    };
    return rec(0, 0, false) ? chosen : null;
  };

  const out = (lvl.signature !== null ? attempt(true) : null) ?? attempt(false);
  if (out === null) {
    throw new Error(`Cannot fit ${target ?? '?'} notes in ${beats} beats at level ${level}`);
  }
  return out;
}

/** Weighted random order (sampling without replacement). */
function weightedPick(items: readonly number[], weights: readonly number[], rng: () => number) {
  const pool = items.map((v, i) => ({ v, w: weights[i] ?? 1 }));
  const out: number[] = [];
  while (pool.length > 0) {
    let r = rng() * sum(pool.map((x) => x.w));
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i]?.w ?? 0;
      if (r < 0) {
        idx = i;
        break;
      }
    }
    const [hit] = pool.splice(idx, 1);
    if (hit) out.push(hit.v);
  }
  return out;
}

/** Onsets (beats from the start) of consecutive durations, rounded to 1e-9. */
export function durationsToOnsets(durations: readonly number[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const d of durations) {
    out.push(Math.round(t * 1e9) / 1e9);
    t += d;
  }
  return out;
}

export type RhythmVerdict = 'ok' | 'early' | 'late' | 'missing';

export interface GradeRhythmOptions {
  /** Playback tempo (BPM). When given the estimated tempo is clamped to ±`tempoRange`. */
  tempoBpm?: number;
  /** Allowed relative tempo deviation from `tempoBpm`. Default 0.25 (±25 %). */
  tempoRange?: number;
  /** Allowed onset error in beats. Default 0.12 (12 % of a beat). */
  tolerance?: number;
}

export interface RhythmGrade {
  /** One verdict per target note; 'missing' when no played onset was given for it. */
  perNote: RhythmVerdict[];
  /** Signed error in beats per target note (+ = late), null when missing. */
  deviations: (number | null)[];
  /** Tempo estimated from the player (BPM), null when it cannot be estimated. */
  tempoBpm: number | null;
  /** ok / target count; 1 when there are no targets. */
  accuracy: number;
  /** True when every verdict is 'ok'. */
  correct: boolean;
}

interface Fit {
  /** ms per beat. */
  k: number;
  /** ms at beat 0. */
  c: number;
}

/**
 * Grades onset timing against target onsets (beats). The player's tempo and start time are
 * estimated, so only the **ratios between inter-onset intervals** matter: playing the whole
 * phrase uniformly faster or slower is fine (within ±`tempoRange` of `tempoBpm` when given).
 *
 * Fit: every pair of played notes proposes a tempo (clamped to the allowed range) anchored on
 * one of them; the proposal with most notes within `tolerance` (ties: smallest squared error)
 * wins (ties: prefer fits where the first played note is on time, so an error is blamed on the
 * later note), then it is refined by least squares on those inliers. This is robust to a few badly
 * timed notes, which are then reported as 'early' / 'late'.
 *
 * `playedOnsetsMs[i]` is the time of the note played for target `i`; null / undefined / a
 * shorter array mark notes as 'missing' (they are ignored by the fit).
 */
export function gradeRhythm(
  targetOnsetsBeats: readonly number[],
  playedOnsetsMs: readonly (number | null | undefined)[],
  opts: GradeRhythmOptions = {},
): RhythmGrade {
  const tol = opts.tolerance ?? 0.12;
  const range = opts.tempoRange ?? 0.25;
  const n = targetOnsetsBeats.length;
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = playedOnsetsMs[i];
    if (p !== null && p !== undefined && Number.isFinite(p)) idx.push(i);
  }
  const tb = (i: number): number => targetOnsetsBeats[i] ?? 0;
  const pm = (i: number): number => playedOnsetsMs[i] ?? 0;

  const nominal = opts.tempoBpm !== undefined && opts.tempoBpm > 0 ? 60000 / opts.tempoBpm : null;
  const clampK = (k: number): number =>
    nominal === null ? k : Math.min(nominal / (1 - range), Math.max(nominal / (1 + range), k));
  const devOf = (f: Fit, i: number): number => (pm(i) - (f.c + f.k * tb(i))) / f.k;
  const score = (f: Fit): { inliers: number[]; err: number } => {
    const inliers = idx.filter((i) => Math.abs(devOf(f, i)) <= tol + 1e-9);
    return { inliers, err: inliers.reduce((s, i) => s + devOf(f, i) ** 2, 0) };
  };

  let fit: Fit | null = null;
  if (idx.length === 1) {
    const i = idx[0] ?? 0;
    const k = nominal ?? 500;
    fit = { k, c: pm(i) - k * tb(i) };
  } else if (idx.length >= 2) {
    const proposals: Fit[] = [];
    for (const a of idx) {
      for (const b of idx) {
        if (b <= a || tb(b) === tb(a)) continue;
        const raw = (pm(b) - pm(a)) / (tb(b) - tb(a));
        if (!(raw > 0)) continue;
        const k = clampK(raw);
        proposals.push({ k, c: pm(a) - k * tb(a) }, { k, c: pm(b) - k * tb(b) });
      }
      if (nominal !== null) proposals.push({ k: nominal, c: pm(a) - nominal * tb(a) });
    }
    const first = idx[0] ?? 0;
    let best: { fit: Fit; inliers: number[]; err: number; firstIn: boolean } | null = null;
    for (const f of proposals) {
      const s = score(f);
      const firstIn = s.inliers.includes(first);
      if (
        best === null ||
        s.inliers.length > best.inliers.length ||
        (s.inliers.length === best.inliers.length &&
          (firstIn && !best.firstIn ? true : firstIn === best.firstIn && s.err < best.err))
      )
        best = { fit: f, ...s, firstIn };
    }
    if (best === null) {
      // No usable pair (all onsets equal or decreasing): fall back to a nominal tempo.
      const k = nominal ?? 500;
      fit = { k, c: sum(idx.map((i) => pm(i) - k * tb(i))) / idx.length };
    } else {
      fit = best.fit;
      const refined = leastSquares(best.inliers, tb, pm, clampK);
      if (refined !== null && score(refined).inliers.length >= best.inliers.length) fit = refined;
    }
  }

  const perNote: RhythmVerdict[] = [];
  const deviations: (number | null)[] = [];
  for (let i = 0; i < n; i++) {
    if (fit === null || !idx.includes(i)) {
      perNote.push('missing');
      deviations.push(null);
      continue;
    }
    const d = devOf(fit, i);
    deviations.push(d);
    perNote.push(d < -tol - 1e-9 ? 'early' : d > tol + 1e-9 ? 'late' : 'ok');
  }
  const ok = perNote.filter((v) => v === 'ok').length;
  return {
    perNote,
    deviations,
    tempoBpm: fit === null ? null : 60000 / fit.k,
    accuracy: n === 0 ? 1 : ok / n,
    correct: ok === n,
  };
}

function leastSquares(
  idx: readonly number[],
  tb: (i: number) => number,
  pm: (i: number) => number,
  clampK: (k: number) => number,
): Fit | null {
  if (idx.length < 2) return null;
  const mt = sum(idx.map(tb)) / idx.length;
  const mp = sum(idx.map(pm)) / idx.length;
  let num = 0;
  let den = 0;
  for (const i of idx) {
    num += (tb(i) - mt) * (pm(i) - mp);
    den += (tb(i) - mt) ** 2;
  }
  if (den === 0 || num <= 0) return null;
  const k = clampK(num / den);
  return { k, c: mp - k * mt };
}
