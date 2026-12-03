import {
  KEY_NAMES,
  progressionMode,
  progressions,
  type KeyName,
  type Progression,
} from '@/content';
import {
  matchesTarget,
  minorProgressionInKey,
  pitchClass,
  prettyChord,
  prettyKey,
  progressionInKey,
  randomKey,
  standardKey,
  type Key,
} from '@/engine';
import type {
  QuizKeyMode,
  ProgressionQuizConfig,
  ProgressionQuizOption,
  ProgressionQuizPrompt,
} from './contract';
import { upperSymbol, voiceQuizProgression } from './voicing';

export const DEFAULT_QUIZ_BPM = 80;
export const DEFAULT_QUIZ_BEATS_PER_CHORD = 2;
export const DEFAULT_CHOICES_COUNT = 4;

/** Every quizable progression of the content library. */
export const QUIZABLE_PROGRESSIONS: readonly Progression[] = progressions.filter((p) => p.quizable);

export function defaultProgressionQuizConfig(
  preferredKeys: readonly KeyName[] = [],
): ProgressionQuizConfig {
  return {
    progressionIds: QUIZABLE_PROGRESSIONS.map((p) => p.id),
    keys: preferredKeys.length > 0 ? [...preferredKeys] : [...KEY_NAMES],
    answerMode: 'choice',
    bpm: DEFAULT_QUIZ_BPM,
    beatsPerChord: DEFAULT_QUIZ_BEATS_PER_CHORD,
    choicesCount: DEFAULT_CHOICES_COUNT,
    count: 10,
    playBass: true,
  };
}

/** Modes asked by a config (omitted / empty = major only). */
export function quizModes(config: Pick<ProgressionQuizConfig, 'modes'>): QuizKeyMode[] {
  return config.modes && config.modes.length > 0 ? [...new Set(config.modes)] : ['major'];
}

/**
 * Usable progressions of a config: quizable ones among `progressionIds` (empty = all) whose mode
 * is in `modes` (default major only).
 */
export function quizPool(
  config: Pick<ProgressionQuizConfig, 'progressionIds' | 'modes'>,
  library: readonly Progression[] = progressions,
): Progression[] {
  const modes = quizModes(config);
  const quizable = library.filter((p) => p.quizable && modes.includes(progressionMode(p)));
  if (config.progressionIds.length === 0) return quizable;
  const ids = new Set(config.progressionIds);
  return quizable.filter((p) => ids.has(p.id));
}

/** Key of a pool name for a progression mode (minor: conventional spelling). */
export function quizKey(name: KeyName, mode: QuizKeyMode): Key {
  return mode === 'minor' ? standardKey(pitchClass(name), 'minor') : { tonic: name, mode };
}

/** Chord symbols of a progression in a key (major degrees / minor Roman tokens). */
export function progressionChords(p: Progression, key: Key): string[] {
  return progressionMode(p) === 'minor'
    ? minorProgressionInKey(p.degrees, key)
    : progressionInKey(p.degrees, key);
}

/** True when the config can produce a question (≥ 2 progressions, ≥ 1 key). */
export function isValidQuizConfig(
  config: ProgressionQuizConfig,
  library: readonly Progression[] = progressions,
): boolean {
  return config.keys.length > 0 && quizPool(config, library).length >= 2;
}

const pickIndex = (n: number, rng: () => number) =>
  Math.min(n - 1, Math.max(0, Math.floor(rng() * n)));

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = pickIndex(i + 1, rng);
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

const toOption = (p: Progression): ProgressionQuizOption => ({
  id: p.id,
  name: p.name,
  label: p.label,
});

/**
 * Options for a question: the correct progression + up to `count - 1` distractors from `pool`
 * (unique ids and labels, never the correct one), preferring progressions with the same number of
 * chords. Shuffled; returns the options and the correct index.
 */
export function buildOptions(
  correct: Progression,
  pool: readonly Progression[],
  count: number,
  rng: () => number = Math.random,
): { options: ProgressionQuizOption[]; correctIndex: number } {
  const want = Math.max(1, Math.floor(count)) - 1;
  const seen = new Set([correct.id]);
  const labels = new Set([correct.label]);
  const candidates = pool.filter((p) => {
    if (seen.has(p.id) || labels.has(p.label)) return false;
    seen.add(p.id);
    labels.add(p.label);
    return true;
  });
  const len = correct.degrees.length;
  const mode = progressionMode(correct);
  // same mode first (a lone minor option would give the answer away), then same length
  const rank = (p: Progression) =>
    (progressionMode(p) === mode ? 0 : 2) + (p.degrees.length === len ? 0 : 1);
  const shuffled = shuffle(candidates, rng);
  const distractors = shuffled
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map((x) => x.p)
    .slice(0, want);
  const options = distractors.map(toOption);
  const correctIndex = pickIndex(options.length + 1, rng);
  options.splice(correctIndex, 0, toOption(correct));
  return { options, correctIndex };
}

let counter = 0;
const defaultId = () => `q${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Next question: random progression from the pool (not the previous one when possible), random
 * key from the pool (not the previous one when possible), options and voicings.
 * Returns null for an invalid config.
 */
export function nextQuizPrompt(
  config: ProgressionQuizConfig,
  rng: () => number = Math.random,
  prev: Pick<ProgressionQuizPrompt, 'key' | 'progressionId'> | null = null,
  makeId: () => string = defaultId,
  library: readonly Progression[] = progressions,
  /** Adaptive chooser among candidate progressions (T-103); null/undefined = uniform. */
  pickProgression?: (candidates: readonly Progression[]) => Progression | null,
): ProgressionQuizPrompt | null {
  if (!isValidQuizConfig(config, library)) return null;
  const pool = quizPool(config, library);
  const fresh = prev ? pool.filter((p) => p.id !== prev.progressionId) : pool;
  const choices = fresh.length > 0 ? fresh : pool;
  const progression = pickProgression?.(choices) ?? choices[pickIndex(choices.length, rng)];
  if (!progression) return null;
  const mode = progressionMode(progression);
  const keyPool = config.keys.map((k) => quizKey(k, mode));
  const key = randomKey(keyPool, rng, prev ? { exclude: prev.key } : {});
  const chords = progressionChords(progression, key);
  const { options, correctIndex } = buildOptions(progression, pool, config.choicesCount, rng);
  const { voicings, bassLine } = voiceQuizProgression(chords, { bass: config.playBass });
  return {
    id: makeId(),
    progressionId: progression.id,
    mode,
    key,
    keyDisplay: prettyKey(key),
    keyChanged: !prev || pitchClass(prev.key.tonic) !== pitchClass(key.tonic),
    degrees: [...progression.degrees],
    chords,
    chordsDisplay: chords.map(prettyChord),
    options,
    correctIndex,
    voicings,
    bassLine,
  };
}

/** Choice mode: correct when the chosen option is the asked progression. */
export function isCorrectChoice(
  prompt: Pick<ProgressionQuizPrompt, 'correctIndex'>,
  index: number,
): boolean {
  return index === prompt.correctIndex;
}

/** Fewer distinct pitch classes than this is noise (stray keys / a lone bass), not a try. */
export const MIN_PLAY_PITCH_CLASSES = 3;

/** True when the notes are worth grading as a chord. */
export function isPlayGradable(notes: readonly number[]): boolean {
  return new Set(notes.map((n) => ((n % 12) + 12) % 12)).size >= MIN_PLAY_PITCH_CLASSES;
}

/**
 * Play mode: notes form `symbol` in any inversion (a slash bass is optional; doublings and
 * octaves are fine; 7th chords may omit the 5th).
 */
export function isCorrectPlayedChord(notes: readonly number[], symbol: string): boolean {
  if (notes.length === 0) return false;
  const opts = { allowOmit5: true };
  if (matchesTarget(notes, { symbol: upperSymbol(symbol) }, opts).ok) return true;
  // 'Am/G' played with its G bass: same notes as the full slash chord
  return symbol.includes('/') && matchesTarget(notes, { symbol }, opts).ok;
}
