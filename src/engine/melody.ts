/**
 * Melody generation and grading for the "Đàn lại giai điệu" exercise (T-101).
 *
 * Degree encoding used by {@link MelodyLevel.degrees} (signed scale degrees):
 * - `1..7`   — degrees in the tonic octave (1 = tonic).
 * - `-7..-1` — the same degree one octave lower: `-5` = low 5 (dominant below the tonic),
 *              `-6` = low 6, `-7` = low 7 (leading tone below the tonic).
 * - `8..14`  — the octave above: `8` = high 1, `9` = high 2, `10` = high 3 …
 *
 * Internally every degree is converted to a diatonic "step" counted from the tonic
 * (`1 → 0`, `5 → 4`, `8 → 7`, `-5 → -3`, `-7 → -1`).
 */
import { mod12, parseKey, pitchClass } from './notes';
import type { Alteration, DegreeNumber, Key } from './types';

export type MelodyLevelId = 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'm6' | 'm7' | 'm8';

/** Where a melody may start/end: the tonic (degree 1), a tonic-triad tone (1/3/5), or anywhere. */
export type MelodyAnchor = 'tonic' | 'chordTone' | 'any';

/** Configuration of one melody difficulty level. */
export interface MelodyLevel {
  id: MelodyLevelId;
  /** Inclusive range of the number of notes (passing tones included). */
  length: readonly [number, number];
  /** Allowed diatonic degrees in the signed encoding described in the module header. */
  degrees: readonly number[];
  /** Largest interval between consecutive diatonic notes, in scale steps (1 = 2nd, 2 = 3rd, 4 = 5th). */
  maxLeap: number;
  /** Minimum fraction (0..1) of diatonic intervals that are steps (a 2nd). */
  stepwiseRatio: number;
  startOn: MelodyAnchor;
  endOn: MelodyAnchor;
  /** Insert chromatic passing tones (♯/♭) between two diatonic notes a whole tone apart. */
  chromatic: boolean;
  /** Generate in minor: the key's tonic is kept and the mode forced to (natural) minor. */
  minor?: boolean;
  /** When set, at least one interval of at least this many steps must occur. */
  requireLeap?: number;
  /** When true, at least one note must lie below the tonic (e.g. low 5 / low 6). */
  requireBelowTonic?: boolean;
}

/** One note of a generated melody, relative to the key. */
export interface DegreeToken {
  degree: DegreeNumber;
  /** Octave relative to the tonic octave: -1 = below the tonic, 0 = tonic octave, 1 = above. */
  octave: number;
  /** -1 = lowered (♭), 1 = raised (♯) — only on chromatic passing tones. */
  alter: Alteration;
}

export interface GeneratedMelody {
  degrees: DegreeToken[];
  midi: number[];
  /** Key actually used (mode is 'minor' for levels with `minor: true`). */
  key: Key;
  /** MIDI number of degree 1 in the tonic octave. */
  tonicMidi: number;
}

/** The 8 melody levels following docs/CURRICULUM.md (stages 1–4). Names come from content. */
export const MELODY_LEVELS: readonly MelodyLevel[] = [
  // Stage 1: 3 notes stepwise inside 1–5, starting on the tonic.
  {
    id: 'm1',
    length: [3, 3],
    degrees: [1, 2, 3, 4, 5],
    maxLeap: 1,
    stepwiseRatio: 1,
    startOn: 'tonic',
    endOn: 'any',
    chromatic: false,
  },
  // Stage 1: 4 notes stepwise inside 1–6.
  {
    id: 'm2',
    length: [4, 4],
    degrees: [1, 2, 3, 4, 5, 6],
    maxLeap: 1,
    stepwiseRatio: 1,
    startOn: 'chordTone',
    endOn: 'any',
    chromatic: false,
  },
  // Stage 2: 4–5 notes with a leap of a 3rd.
  {
    id: 'm3',
    length: [4, 5],
    degrees: [1, 2, 3, 4, 5, 6],
    maxLeap: 2,
    stepwiseRatio: 0.5,
    startOn: 'chordTone',
    endOn: 'chordTone',
    chromatic: false,
    requireLeap: 2,
  },
  // Stage 2: 5–6 notes going below the tonic (low 5, low 6).
  {
    id: 'm4',
    length: [5, 6],
    degrees: [-5, -6, -7, 1, 2, 3, 4, 5],
    maxLeap: 2,
    stepwiseRatio: 0.5,
    startOn: 'chordTone',
    endOn: 'tonic',
    chromatic: false,
    requireBelowTonic: true,
  },
  // Stage 2: 6 notes, leaps up to a 5th.
  {
    id: 'm5',
    length: [6, 6],
    degrees: [-5, -6, -7, 1, 2, 3, 4, 5, 6, 7, 8],
    maxLeap: 4,
    stepwiseRatio: 0.4,
    startOn: 'chordTone',
    endOn: 'tonic',
    chromatic: false,
    requireLeap: 3,
  },
  // Stage 3: 6–8 notes in minor.
  {
    id: 'm6',
    length: [6, 8],
    degrees: [-5, -6, -7, 1, 2, 3, 4, 5, 6, 7, 8],
    maxLeap: 4,
    stepwiseRatio: 0.5,
    startOn: 'chordTone',
    endOn: 'tonic',
    chromatic: false,
    minor: true,
  },
  // Stage 3: 6–8 notes with chromatic passing tones.
  {
    id: 'm7',
    length: [6, 8],
    degrees: [-5, -6, -7, 1, 2, 3, 4, 5, 6, 7, 8],
    maxLeap: 4,
    stepwiseRatio: 0.5,
    startOn: 'chordTone',
    endOn: 'tonic',
    chromatic: true,
  },
  // Stage 4: 8 free notes inside an octave and a half (low 5 → high 2: a 12th).
  {
    id: 'm8',
    length: [8, 8],
    degrees: [-5, -6, -7, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    maxLeap: 5,
    stepwiseRatio: 0.4,
    startOn: 'any',
    endOn: 'chordTone',
    chromatic: true,
  },
];

/** Looks up a level by id. Throws on unknown ids. */
export function getMelodyLevel(id: string): MelodyLevel {
  const level = MELODY_LEVELS.find((l) => l.id === id);
  if (!level) throw new Error(`Unknown melody level: "${id}"`);
  return level;
}

/** Singable range: C3..G5. */
export const MELODY_RANGE: readonly [number, number] = [48, 79];

/** Leaps of this many steps (a 4th) or more must be followed by motion in the other direction. */
export const GAP_FILL_LEAP = 3;

const MAJOR_SEMIS = [0, 2, 4, 5, 7, 9, 11] as const;
const MINOR_SEMIS = [0, 2, 3, 5, 7, 8, 10] as const;

/** Signed degree (module encoding) → diatonic step from the tonic. Throws on 0 or |d| > 14. */
export function degreeToStep(d: number): number {
  if (!Number.isInteger(d) || d === 0 || d < -7 || d > 14) {
    throw new Error(`Invalid melody degree: ${d}`);
  }
  return d > 0 ? d - 1 : -d - 8;
}

function mod7(n: number): number {
  return ((n % 7) + 7) % 7;
}

function scaleSemis(mode: Key['mode']): readonly number[] {
  return mode === 'minor' ? MINOR_SEMIS : MAJOR_SEMIS;
}

/** Semitones from the tonic of a diatonic step. */
function stepSemitones(step: number, semis: readonly number[]): number {
  const octave = Math.floor(step / 7);
  return 12 * octave + (semis[mod7(step)] ?? 0);
}

function stepToToken(step: number, alter: Alteration = 0): DegreeToken {
  return { degree: (mod7(step) + 1) as DegreeNumber, octave: Math.floor(step / 7), alter };
}

function matchesAnchor(step: number, anchor: MelodyAnchor): boolean {
  if (anchor === 'any') return true;
  const i = mod7(step);
  return anchor === 'tonic' ? i === 0 : i === 0 || i === 2 || i === 4;
}

function pickIndex(n: number, rng: () => number): number {
  return Math.min(n - 1, Math.max(0, Math.floor(rng() * n)));
}

/** Weighted shuffle (sampling without replacement). */
function weightedOrder(
  items: readonly number[],
  weights: readonly number[],
  rng: () => number,
): number[] {
  const pool = items.map((v, i) => ({ v, w: weights[i] ?? 1 }));
  const out: number[] = [];
  while (pool.length > 0) {
    const total = pool.reduce((s, x) => s + x.w, 0);
    let r = rng() * total;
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

/** Preference by leap size (index = steps): steps dominate, big leaps are rare. */
const LEAP_WEIGHTS = [0, 6, 2, 1.2, 0.8, 0.5] as const;

function isWholeToneStep(a: number, b: number, semis: readonly number[]): boolean {
  return Math.abs(a - b) === 1 && Math.abs(stepSemitones(a, semis) - stepSemitones(b, semis)) === 2;
}

/** Depth-first search with randomised candidate order for a diatonic skeleton. */
function searchSkeleton(
  level: MelodyLevel,
  pool: readonly number[],
  len: number,
  passCount: number,
  semis: readonly number[],
  rng: () => number,
): number[] | null {
  const intervals = len - 1;
  const needSteps = Math.ceil(level.stepwiseRatio * intervals - 1e-9);
  const path: number[] = [];
  let budget = 4000;

  const leafOk = (): boolean => {
    let leap = 0;
    let passable = 0;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1] ?? 0;
      const b = path[i] ?? 0;
      leap = Math.max(leap, Math.abs(b - a));
      if (isWholeToneStep(a, b, semis)) passable++;
    }
    if (level.requireLeap !== undefined && leap < level.requireLeap) return false;
    if (level.requireBelowTonic === true && !path.some((s) => s < 0)) return false;
    return passable >= passCount;
  };

  const rec = (stepsSoFar: number): boolean => {
    if (budget-- <= 0) return false;
    const i = path.length;
    if (i === len) return leafOk();
    let cands: number[];
    let weights: number[];
    if (i === 0) {
      cands = pool.filter(
        (s) => matchesAnchor(s, level.startOn) && (len > 1 || matchesAnchor(s, level.endOn)),
      );
      weights = cands.map((s) => (s === 0 ? 2 : 1));
    } else {
      const cur = path[i - 1] ?? 0;
      const prevInt = i >= 2 ? cur - (path[i - 2] ?? 0) : 0;
      cands = pool.filter((s) => {
        const d = s - cur;
        const a = Math.abs(d);
        if (a === 0 || a > level.maxLeap) return false;
        if (Math.abs(prevInt) >= GAP_FILL_LEAP && Math.sign(d) === Math.sign(prevInt)) return false;
        const steps = stepsSoFar + (a === 1 ? 1 : 0);
        if (steps + (intervals - i) < needSteps) return false;
        return i < len - 1 || matchesAnchor(s, level.endOn);
      });
      weights = cands.map((s) => {
        const w = LEAP_WEIGHTS[Math.abs(s - cur)] ?? 0.3;
        // Gentle pull towards the middle of the range (degrees 1..5).
        return s < -1 || s > 5 ? w * 0.6 : w;
      });
    }
    for (const c of weightedOrder(cands, weights, rng)) {
      const prev = path[i - 1];
      path.push(c);
      const step = prev !== undefined && Math.abs(c - prev) === 1 ? 1 : 0;
      if (rec(stepsSoFar + step)) return true;
      path.pop();
      if (budget <= 0) return false;
    }
    return false;
  };

  return rec(0) ? path : null;
}

/** Tonic MIDI so that the level's whole degree pool fits C3..G5, centred near E4. */
function chooseTonicMidi(tonicPc: number, lo: number, hi: number): number {
  let best = 60 + tonicPc;
  let bestScore = Infinity;
  for (let oct = 1; oct <= 7; oct++) {
    const t = 12 * oct + tonicPc;
    const fits = t + lo >= MELODY_RANGE[0] && t + hi <= MELODY_RANGE[1];
    const score = Math.abs(t + (lo + hi) / 2 - 64) + (fits ? 0 : 1000);
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

/**
 * Generates a singable melody for a level in a key.
 *
 * Rules: consecutive diatonic notes never repeat and differ by at most `maxLeap` steps; at least
 * `stepwiseRatio` of the diatonic intervals are steps; a leap of a 4th or more
 * ({@link GAP_FILL_LEAP} steps) is followed by motion in the opposite direction (gap-fill);
 * first/last notes follow `startOn` / `endOn`. With `chromatic`, 1–2 passing tones are inserted
 * between two diatonic notes a whole tone apart (♯ lower note going up, ♭ upper note going
 * down); `maxLeap`/`stepwiseRatio`/gap-fill apply to the diatonic notes. The register is chosen
 * from the level's degree pool so every note lies in C3..G5.
 *
 * Deterministic for a deterministic `rng` (returns [0, 1)). Throws when a custom level's
 * constraints cannot be satisfied.
 */
export function generateMelody(
  level: MelodyLevel | MelodyLevelId,
  key: Key | string,
  rng: () => number = Math.random,
): GeneratedMelody {
  const lvl = typeof level === 'string' ? getMelodyLevel(level) : level;
  const parsed = parseKey(key);
  const effKey: Key = lvl.minor === true ? { tonic: parsed.tonic, mode: 'minor' } : parsed;
  const semis = scaleSemis(effKey.mode);
  const pool = [...new Set(lvl.degrees.map(degreeToStep))].sort((a, b) => a - b);
  const [minLen, maxLen] = lvl.length;
  if (pool.length === 0 || minLen < 1 || maxLen < minLen) {
    throw new Error(`Invalid melody level: ${lvl.id}`);
  }

  let skeleton: number[] | null = null;
  let passCount = 0;
  for (let attempt = 0; attempt < 40 && skeleton === null; attempt++) {
    const len = minLen + pickIndex(maxLen - minLen + 1, rng);
    passCount = 0;
    if (lvl.chromatic && len >= 3) passCount = len >= 7 && rng() < 0.35 ? 2 : 1;
    skeleton = searchSkeleton(lvl, pool, len - passCount, passCount, semis, rng);
  }
  if (skeleton === null) throw new Error(`Cannot generate a melody for level ${lvl.id}`);

  // Choose which whole-tone steps get a chromatic passing tone.
  const eligible: number[] = [];
  for (let i = 1; i < skeleton.length; i++) {
    if (isWholeToneStep(skeleton[i - 1] ?? 0, skeleton[i] ?? 0, semis)) eligible.push(i);
  }
  const chosen = new Set<number>();
  while (chosen.size < passCount && chosen.size < eligible.length) {
    const rest = eligible.filter((i) => !chosen.has(i));
    chosen.add(rest[pickIndex(rest.length, rng)] ?? 0);
  }

  const tonicMidi = chooseTonicMidi(
    pitchClass(effKey.tonic),
    stepSemitones(pool[0] ?? 0, semis),
    stepSemitones(pool[pool.length - 1] ?? 0, semis),
  );
  const degrees: DegreeToken[] = [];
  const midi: number[] = [];
  skeleton.forEach((step, i) => {
    if (chosen.has(i)) {
      const prev = skeleton[i - 1] ?? 0;
      const up = step > prev;
      const from = up ? prev : step + 1;
      degrees.push(stepToToken(from, up ? 1 : -1));
      midi.push(tonicMidi + stepSemitones(from, semis) + (up ? 1 : -1));
    }
    degrees.push(stepToToken(step));
    midi.push(tonicMidi + stepSemitones(step, semis));
  });
  return { degrees, midi, key: effKey, tonicMidi };
}

/**
 * Display labels for degree tokens: accidental prefix ♯/♭, then the degree, then one '↓' per
 * octave below the tonic octave or one '↑' per octave above. E.g. low 5 → '5↓', high 1 → '1↑',
 * raised 4 → '♯4', lowered 7 below the tonic → '♭7↓'.
 */
export function melodyToDegreeLabels(degrees: readonly DegreeToken[]): string[] {
  return degrees.map((t) => {
    const acc = t.alter === 1 ? '♯' : t.alter === -1 ? '♭' : '';
    const oct = t.octave < 0 ? '↓'.repeat(-t.octave) : '↑'.repeat(t.octave);
    return `${acc}${t.degree}${oct}`;
  });
}

export type NoteVerdict = 'ok' | 'wrong' | 'missing' | 'extra';

export interface GradeMelodyOptions {
  /** Default true. See {@link gradeMelody}. */
  octaveAgnostic?: boolean;
}

export interface MelodyGrade {
  /** True when every target note is 'ok' and nothing extra was played. */
  correct: boolean;
  /**
   * Alignment in playing order: one entry per target note ('ok' | 'wrong' | 'missing'), with an
   * 'extra' entry inserted where an additional played note occurred.
   */
  perNote: NoteVerdict[];
  /** Index into `perNote` of the first non-'ok' entry, or -1. */
  firstErrorIndex: number;
  /** ok / (target.length + extra count); 1 when both are empty. */
  accuracy: number;
}

/**
 * Grades a played melody against the target, in order.
 *
 * Notes are aligned with a minimum edit distance (substitution → 'wrong', deletion → 'missing',
 * insertion → 'extra'). Matching rule:
 * - `octaveAgnostic: false`: exact MIDI numbers must match.
 * - `octaveAgnostic: true` (default): notes are aligned by pitch class, so the whole phrase may
 *   be played in any octave. Contour is then checked: for each matched note, the direction
 *   (up / down / same) from the previous matched note must equal the target's direction between
 *   the corresponding target notes; otherwise the note is marked 'wrong'. The reference always
 *   moves to the latest matched note, so a single misplaced octave flags at most the notes that
 *   break the contour, without cascading.
 */
export function gradeMelody(
  target: readonly number[],
  played: readonly number[],
  opts: GradeMelodyOptions = {},
): MelodyGrade {
  const agnostic = opts.octaveAgnostic ?? true;
  const n = target.length;
  const m = played.length;
  const eq = (i: number, j: number): boolean => {
    const a = target[i] ?? 0;
    const b = played[j] ?? 0;
    return agnostic ? mod12(a) === mod12(b) : a === b;
  };

  const dp: number[][] = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  const at = (i: number, j: number): number => dp[i]?.[j] ?? 0;
  for (let i = 1; i <= n; i++) {
    const row = dp[i] ?? [];
    for (let j = 1; j <= m; j++) {
      row[j] = Math.min(
        at(i - 1, j - 1) + (eq(i - 1, j - 1) ? 0 : 1),
        at(i - 1, j) + 1,
        at(i, j - 1) + 1,
      );
    }
  }

  interface Op {
    verdict: NoteVerdict;
    t: number;
    p: number;
  }
  const ops: Op[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const cur = at(i, j);
    if (i > 0 && j > 0 && cur === at(i - 1, j - 1) + (eq(i - 1, j - 1) ? 0 : 1)) {
      ops.push({ verdict: eq(i - 1, j - 1) ? 'ok' : 'wrong', t: i - 1, p: j - 1 });
      i--;
      j--;
    } else if (i > 0 && cur === at(i - 1, j) + 1) {
      ops.push({ verdict: 'missing', t: i - 1, p: -1 });
      i--;
    } else {
      ops.push({ verdict: 'extra', t: -1, p: j - 1 });
      j--;
    }
  }
  ops.reverse();

  if (agnostic) {
    let last: Op | null = null;
    for (const op of ops) {
      if (op.verdict !== 'ok') continue;
      if (last !== null) {
        const td = Math.sign((target[op.t] ?? 0) - (target[last.t] ?? 0));
        const pd = Math.sign((played[op.p] ?? 0) - (played[last.p] ?? 0));
        if (td !== pd) op.verdict = 'wrong';
      }
      last = op;
    }
  }

  const perNote = ops.map((o) => o.verdict);
  const ok = perNote.filter((v) => v === 'ok').length;
  const extra = perNote.filter((v) => v === 'extra').length;
  const denom = n + extra;
  const firstErrorIndex = perNote.findIndex((v) => v !== 'ok');
  return {
    correct: firstErrorIndex === -1,
    perNote,
    firstErrorIndex,
    accuracy: denom === 0 ? 1 : ok / denom,
  };
}
