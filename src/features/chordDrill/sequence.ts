/**
 * T-125 "Nối hợp âm" (Chord Drill sequence mode) — pure logic: chain generation from content
 * progressions (major degrees / minor Roman tokens), per-chord grading (chord + voice leading)
 * and session smoothness totals. No timers, no I/O.
 */
import {
  KEY_NAMES,
  progressionMode,
  progressions,
  strings,
  type ChordQuality,
  type KeyName,
  type Progression,
} from '@/content';
import {
  gradeVoiceLeading,
  matchesTarget,
  minorProgressionInKey,
  optimalNextVoicing,
  parseChordSymbol,
  pitchClass,
  prettyChord,
  prettyKey,
  progressionInKey,
  RIGHT_HAND_RANGE,
  splitHands,
  standardKey,
  type Key,
} from '@/engine';
import type {
  ChordDrillConfig,
  ChordDrillFeedback,
  ChordDrillPrompt,
  ChordSequenceState,
  ChordSequenceStats,
  ChordSequenceStep,
  DrillKeyMode,
  SequenceVoiceLeading,
} from './contract';
import { makePcNamer } from './generator';
import { IDLE_FEEDBACK } from './grading';

/* ---------------------------------------------------------------- generation */

/** Chord symbols of `tokens` in `key` (major degrees or minor Roman tokens). Throws on bad data. */
export function realiseTokens(tokens: readonly string[], key: Key): string[] {
  return key.mode === 'minor' ? minorProgressionInKey(tokens, key) : progressionInKey(tokens, key);
}

const canRealise = (p: Progression): boolean => {
  try {
    const key: Key = {
      tonic: progressionMode(p) === 'minor' ? 'A' : 'C',
      mode: progressionMode(p),
    };
    return realiseTokens(p.degrees, key).every((c) => parseChordSymbol(c) !== null);
  } catch {
    return false;
  }
};

/** Progressions a sequence config draws from (ids filter; omitted / empty = whole library). */
export function sequencePool(
  config: Pick<ChordDrillConfig, 'sequence'>,
  library: readonly Progression[] = progressions,
): Progression[] {
  const ids = config.sequence?.progressions;
  const picked =
    ids === undefined || ids.length === 0 ? library : library.filter((p) => ids.includes(p.id));
  return picked.filter(canRealise);
}

/** Key pool for a mode: major tonics from `keys`, minor tonics from `minorRoots ?? keys`. */
export function sequenceKeys(
  config: Pick<ChordDrillConfig, 'keys' | 'minorRoots'>,
  mode: DrillKeyMode,
): Key[] {
  const names: readonly KeyName[] =
    mode === 'minor' ? (config.minorRoots ?? config.keys) : config.keys;
  const seen = new Set<number>();
  const out: Key[] = [];
  for (const k of names) {
    const pc = pitchClass(k);
    if (seen.has(pc)) continue;
    seen.add(pc);
    // minor keys get their conventional spelling (D♭ → C♯ minor, A♭ → G♯ minor)
    out.push(mode === 'minor' ? standardKey(pc, 'minor') : { tonic: k, mode: 'major' });
  }
  return out;
}

/** True when sequence mode can produce a chain. */
export function isValidSequenceConfig(
  config: ChordDrillConfig,
  library: readonly Progression[] = progressions,
): boolean {
  return sequencePool(config, library).some(
    (p) => sequenceKeys(config, progressionMode(p)).length > 0,
  );
}

const pickIndex = (n: number, rng: () => number) =>
  Math.min(n - 1, Math.max(0, Math.floor(rng() * n)));

/** A generated chain before any playing. */
export interface SequenceQuestion {
  id: string;
  progression: Progression;
  key: Key;
  tokens: string[];
  chords: string[];
}

/**
 * Next chain: a progression (not the previous one when possible), a key of its mode (not the
 * previous key when possible) and a window of `sequence.length` consecutive chords (no window
 * with the same chord twice in a row when another exists). Null when the config yields nothing.
 */
export function nextSequenceQuestion(
  config: ChordDrillConfig,
  rng: () => number,
  prev: Pick<SequenceQuestion, 'progression' | 'key'> | null,
  makeId: () => string,
  library: readonly Progression[] = progressions,
): SequenceQuestion | null {
  const length = config.sequence?.length ?? 2;
  const usable = sequencePool(config, library).filter(
    (p) => sequenceKeys(config, progressionMode(p)).length > 0,
  );
  if (usable.length === 0) return null;
  const fresh = prev ? usable.filter((p) => p.id !== prev.progression.id) : usable;
  const choices = fresh.length > 0 ? fresh : usable;
  const progression = choices[pickIndex(choices.length, rng)];
  if (!progression) return null;
  const mode = progressionMode(progression);
  const keys = sequenceKeys(config, mode);
  const otherKeys = prev
    ? keys.filter(
        (k) => k.mode !== prev.key.mode || pitchClass(k.tonic) !== pitchClass(prev.key.tonic),
      )
    : keys;
  const keyPool = otherKeys.length > 0 ? otherKeys : keys;
  const key = keyPool[pickIndex(keyPool.length, rng)];
  if (!key) return null;
  const all = realiseTokens(progression.degrees, key);
  const len = Math.min(length, all.length);
  const starts: number[] = [];
  for (let s = 0; s + len <= all.length; s++) {
    const w = all.slice(s, s + len);
    if (w.every((c, i) => i === 0 || c !== w[i - 1])) starts.push(s);
  }
  const startPool = starts.length > 0 ? starts : [0];
  const start = startPool[pickIndex(startPool.length, rng)] ?? 0;
  return {
    id: makeId(),
    progression,
    key,
    tokens: progression.degrees.slice(start, start + len),
    chords: all.slice(start, start + len),
  };
}

/* ---------------------------------------------------------------- voicings / prompts */

/**
 * Right-hand range used for hints: from C4 (the engine's hand split — a lower note would be graded
 * as left hand) up to an octave above the previous right hand (at least C6).
 */
function hintRange(prevRight: readonly number[]): [number, number] {
  const lo = RIGHT_HAND_RANGE[0];
  const top = prevRight[prevRight.length - 1];
  const hi = top === undefined ? RIGHT_HAND_RANGE[1] : Math.max(RIGHT_HAND_RANGE[1], top + 12);
  return [lo, hi];
}

/** Right hand of played notes (engine splitHands). */
export function rightHand(notes: readonly number[]): number[] {
  return notes.length === 0 ? [] : splitHands(notes).right;
}

/** "Gợi ý thế bấm": smoothest right-hand voicing of `symbol` after `prevRight` ([] = centred). */
export function suggestVoicing(prevRight: readonly number[], symbol: string): number[] {
  try {
    return optimalNextVoicing(prevRight, symbol, hintRange(prevRight));
  } catch {
    return [];
  }
}

/** Pitch-class display names of notes, spelled like the chord. */
export function chordNoteNames(symbol: string, notes: readonly number[]): string[] {
  const p = parseChordSymbol(symbol);
  const name = makePcNamer(symbol, p?.root ?? 'C');
  return notes.map(name);
}

/** Closest drill quality of an engine symbol (approximation for `ChordDrillPrompt.quality`). */
export function drillQualityOf(symbol: string): ChordQuality {
  const q = parseChordSymbol(symbol)?.quality ?? '';
  switch (q) {
    case '':
      return 'major';
    case 'm':
      return 'minor';
    case '7':
    case 'maj7':
    case 'm7':
    case 'sus4':
    case 'add9':
      return q;
    default:
      return q.startsWith('m') && !q.startsWith('maj') ? 'minor' : q === 'dim' ? 'minor' : 'major';
  }
}

/** ChordDrillPrompt for chord `index` of a chain (any inversion; `targetMidi` = the hint). */
export function chainPrompt(
  q: SequenceQuestion,
  index: number,
  hint: readonly number[],
): ChordDrillPrompt {
  const symbol = q.chords[index] ?? '';
  const display = prettyChord(symbol);
  const rootName = parseChordSymbol(symbol)?.root ?? 'C';
  const root: KeyName = KEY_NAMES[pitchClass(rootName)] ?? 'C';
  return {
    id: `${q.id}:${index}`,
    symbol,
    display,
    root,
    quality: drillQualityOf(symbol),
    inversion: 0,
    inversionLabel: strings.theory.inversions[0],
    fullLabel: display,
    keyContext: prettyKey(q.key),
    targetMidi: [...hint],
    noteNames: chordNoteNames(symbol, hint),
  };
}

/** Initial chain state (first chord current, hint from `prevHint` — [] = centred). */
export function initialChainState(
  q: SequenceQuestion,
  smoothnessGraded: boolean,
  prevHint: readonly number[] = [],
): ChordSequenceState {
  const hint = suggestVoicing(rightHand(prevHint), q.chords[0] ?? '');
  const steps: ChordSequenceStep[] = q.chords.map((symbol, i) => ({
    token: q.tokens[i] ?? '',
    symbol,
    display: prettyChord(symbol),
    status: i === 0 ? 'current' : 'pending',
    wrongTries: 0,
    played: [],
    voiceLeading: null,
  }));
  return {
    id: q.id,
    progressionId: q.progression.id,
    progressionName: q.progression.name,
    progressionLabel: q.progression.label,
    mode: q.key.mode,
    key: q.key,
    keyDisplay: prettyKey(q.key),
    steps,
    current: 0,
    complete: false,
    hint,
    hintNames: chordNoteNames(q.chords[0] ?? '', hint),
    smoothnessGraded,
  };
}

/* ---------------------------------------------------------------- grading */

/** Notes form `symbol` in any inversion (slash bass optional; 7th chords may omit the 5th). */
export function chainChordOk(notes: readonly number[], symbol: string): boolean {
  if (notes.length === 0) return false;
  const p = parseChordSymbol(symbol);
  if (!p) return false;
  const opts = { allowOmit5: true };
  const upper = p.bass ? symbol.slice(0, symbol.indexOf('/')) : symbol;
  if (matchesTarget(notes, { symbol: upper }, opts).ok) return true;
  return p.bass !== null && matchesTarget(notes, { symbol }, opts).ok;
}

/** Result of grading one chord of a chain. */
export interface ChainChordGrade {
  /** tryIndex / wrongTries / scoredCorrect are filled by the controller. */
  feedback: ChordDrillFeedback;
  /** Null for the first chord / when smoothness is not graded / for a wrong chord. */
  voiceLeading: SequenceVoiceLeading | null;
}

/**
 * Grades notes as chord `symbol` of a chain (synchronous, well under 1 ms for 3–6 notes).
 * `prevPlayed` = notes of the previous chord of the chain (null for the first chord): when the
 * chord is right, its smoothness is graded with engine `gradeVoiceLeading` and the optimal voicing
 * is returned as the suggestion.
 */
export function gradeChainChord(
  symbol: string,
  notes: readonly number[],
  prevPlayed: readonly number[] | null,
  reactionMs: number | null,
): ChainChordGrade {
  const played = [...new Set(notes)].sort((a, b) => a - b);
  const ok = chainChordOk(played, symbol);
  const p = parseChordSymbol(symbol);
  const upper = p?.bass ? symbol.slice(0, symbol.indexOf('/')) : symbol;
  const r = matchesTarget(played, { symbol: upper }, { allowOmit5: true });
  const name = makePcNamer(symbol, p?.root ?? 'C');
  const missing = ok ? [] : r.missing;
  const extra = ok ? [] : r.extra;
  const feedback: ChordDrillFeedback = {
    ...IDLE_FEEDBACK,
    status: ok ? 'correct' : 'wrong',
    reason: ok ? 'ok' : r.ok ? 'wrong-notes' : r.reason,
    played,
    playedNames: played.map(name),
    missing,
    extra,
    missingNames: missing.map(name),
    extraNames: extra.map(name),
    reactionMs,
  };
  if (!ok || prevPlayed === null || prevPlayed.length === 0)
    return { feedback, voiceLeading: null };
  let voiceLeading: SequenceVoiceLeading | null = null;
  try {
    const g = gradeVoiceLeading(prevPlayed, played, symbol);
    const suggestion = suggestVoicing(rightHand(prevPlayed), symbol);
    voiceLeading = {
      verdict: g.verdict,
      keptCommonTones: g.keptCommonTones,
      possibleCommonTones: g.possibleCommonTones,
      extraMovement: g.extraMovement,
      cost: g.cost,
      optimalCost: g.optimalCost,
      suggestion,
      suggestionNames: chordNoteNames(symbol, suggestion),
    };
  } catch {
    voiceLeading = null;
  }
  return { feedback, voiceLeading };
}

/** Chain state after chord `index` was played right (`played` = its notes, [] from the mic). */
export function advanceChain(
  s: ChordSequenceState,
  played: readonly number[],
  voiceLeading: SequenceVoiceLeading | null,
): ChordSequenceState {
  const i = s.current;
  const next = i + 1;
  const complete = next >= s.steps.length;
  const steps = s.steps.map((step, k): ChordSequenceStep => {
    if (k === i) return { ...step, status: 'correct', played: [...played], voiceLeading };
    if (k === next) return { ...step, status: 'current' };
    return step;
  });
  // next hint from the right hand just played (mic: from the previous hint)
  const from = played.length > 0 ? rightHand(played) : s.hint;
  const nextSymbol = steps[next]?.symbol;
  const hint = complete || nextSymbol === undefined ? [] : suggestVoicing(from, nextSymbol);
  return {
    ...s,
    steps,
    current: complete ? s.steps.length : next,
    complete,
    hint,
    hintNames: nextSymbol === undefined ? [] : chordNoteNames(nextSymbol, hint),
  };
}

/** Chain state after a wrong try on the current chord. */
export function markWrongTry(s: ChordSequenceState): ChordSequenceState {
  return {
    ...s,
    steps: s.steps.map((step, k) =>
      k === s.current ? { ...step, wrongTries: step.wrongTries + 1 } : step,
    ),
  };
}

/* ---------------------------------------------------------------- stats */

/** Running totals behind {@link ChordSequenceStats}. */
export interface SequenceStatsAcc {
  changes: number;
  smooth: number;
  ok: number;
  jumpy: number;
  extraSum: number;
  kept: number;
  possible: number;
}

export const EMPTY_SEQUENCE_STATS: Readonly<SequenceStatsAcc> = {
  changes: 0,
  smooth: 0,
  ok: 0,
  jumpy: 0,
  extraSum: 0,
  kept: 0,
  possible: 0,
};

export function addVoiceLeading(acc: SequenceStatsAcc, vl: SequenceVoiceLeading): SequenceStatsAcc {
  return {
    changes: acc.changes + 1,
    smooth: acc.smooth + (vl.verdict === 'smooth' ? 1 : 0),
    ok: acc.ok + (vl.verdict === 'ok' ? 1 : 0),
    jumpy: acc.jumpy + (vl.verdict === 'jumpy' ? 1 : 0),
    extraSum: acc.extraSum + vl.extraMovement,
    kept: acc.kept + Math.min(vl.keptCommonTones, vl.possibleCommonTones),
    possible: acc.possible + vl.possibleCommonTones,
  };
}

export function summarizeSequence(acc: SequenceStatsAcc): ChordSequenceStats {
  return {
    changes: acc.changes,
    smooth: acc.smooth,
    ok: acc.ok,
    jumpy: acc.jumpy,
    avgExtraMovement: acc.changes === 0 ? null : Math.round((acc.extraSum / acc.changes) * 10) / 10,
    keptRatio: acc.possible === 0 ? null : acc.kept / acc.possible,
  };
}
