import { KEY_NAMES, type KeyName } from '@/content';
import {
  chordToMidi,
  degreeNote,
  degreeToChord,
  midiToNoteName,
  minorCadence,
  minorRomanToChord,
  mod12,
  pitchClass,
  prettyChord,
  prettyKey,
  prettyNote,
  progressionInKey,
  randomKey,
  scaleDegreeOf,
  standardKey,
  type DegreeNumber,
  type Key,
} from '@/engine';
import type {
  EarDegreeConfig,
  EarDegreePrompt,
  EarLevel,
  EarMinorScale,
  MidiRange,
} from './contract';

export const ALL_DEGREES: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];

/** Default target ranges: melody C4–G5, bass C2–E3, chord roots C3–C4. */
export const DEFAULT_EAR_RANGES: Readonly<Record<EarLevel, MidiRange>> = {
  note: { low: 60, high: 79 },
  bass: { low: 36, high: 52 },
  chord: { low: 48, high: 60 },
};

export function rangeOf(config: Pick<EarDegreeConfig, 'level' | 'range'>): MidiRange {
  return config.range ?? DEFAULT_EAR_RANGES[config.level];
}

export function defaultEarDegreeConfig(
  level: EarLevel = 'note',
  preferredKeys: readonly KeyName[] = [],
): EarDegreeConfig {
  return {
    keys: preferredKeys.length > 0 ? [...preferredKeys] : [...KEY_NAMES],
    mode: 'major',
    level,
    autoNext: true,
    count: 20,
  };
}

/** Key of a pool name in a mode (minor: conventional spelling, D♭ → C♯ minor). */
export function earKey(name: KeyName, mode: 'major' | 'minor'): Key {
  return mode === 'minor' ? standardKey(pitchClass(name), 'minor') : { tonic: name, mode };
}

/** Alteration of `degree` vs the key's (natural) scale: +1 for ♯7 in harmonic minor. */
export function degreeAlter(key: Key, degree: DegreeNumber, minorScale: EarMinorScale): 0 | 1 {
  return key.mode === 'minor' && minorScale === 'harmonic' && degree === 7 ? 1 : 0;
}

/** Display label of an expected degree ('5', '♯7'). */
export function degreeLabel(key: Key, degree: DegreeNumber, minorScale: EarMinorScale): string {
  return `${degreeAlter(key, degree, minorScale) === 1 ? '♯' : ''}${degree}`;
}

/** Minor-key Roman tokens of the diatonic triads (chord level). */
const MINOR_TRIADS: Readonly<Record<EarMinorScale, readonly string[]>> = {
  natural: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
  harmonic: ['i', 'ii°', 'III', 'iv', 'V', 'VI', '♯vii°'],
};

/** Triad symbol of a degree (minor keys: natural / harmonic minor). */
export function degreeTriad(key: Key, degree: DegreeNumber, minorScale: EarMinorScale): string {
  if (key.mode !== 'minor') return degreeToChord(String(degree), key);
  return minorRomanToChord(MINOR_TRIADS[minorScale][degree - 1] ?? 'i', key);
}

/** Cadence chords that establish the key: I–IV–V–I (major) or i–iv–V7–i (minor). */
export function cadenceChords(key: Key): string[] {
  return key.mode === 'minor' ? minorCadence(key) : progressionInKey(['1', '4', '5', '1'], key);
}

const pick = <T>(items: readonly T[], rng: () => number): T | undefined =>
  items[Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)))];

/**
 * MIDI note of `degree` inside `range` (random octave when several fit). If none fits, the
 * octave closest to the range centre is used.
 */
export function placeDegree(
  key: Key,
  degree: DegreeNumber,
  range: MidiRange,
  rng: () => number,
  alter: 0 | 1 = 0,
): number {
  const pc = mod12(pitchClass(degreeNote(key, degree)) + alter);
  const fits: number[] = [];
  for (let m = range.low; m <= range.high; m++) if (mod12(m) === pc) fits.push(m);
  const chosen = pick(fits, rng);
  if (chosen !== undefined) return chosen;
  const centre = (range.low + range.high) / 2;
  return pc + 12 * Math.round((centre - pc) / 12);
}

/** Notes + label of a question target. */
export function buildTarget(
  key: Key,
  degree: DegreeNumber,
  level: EarLevel,
  range: MidiRange,
  rng: () => number,
  minorScale: EarMinorScale = 'natural',
): { targetMidi: number[]; targetLabel: string } {
  const alter = level === 'chord' ? 0 : degreeAlter(key, degree, minorScale);
  const root = placeDegree(key, degree, range, rng, alter);
  if (level !== 'chord')
    return { targetMidi: [root], targetLabel: prettyNote(midiToNoteName(root, key)) };
  const symbol = degreeTriad(key, degree, minorScale);
  const triad = chordToMidi(symbol, 0, 4);
  const shift = root - Math.min(...triad);
  return { targetMidi: triad.map((n) => n + shift), targetLabel: prettyChord(symbol) };
}

/** True when the config can produce a question. */
export function isValidEarConfig(c: EarDegreeConfig): boolean {
  return c.keys.length > 0 && (c.degrees === undefined || c.degrees.length > 0);
}

/** Adaptive choosers (T-103); each returns null to fall back to the uniform draw. */
export interface EarPicker {
  /** Degree among `degrees` (already without the previous one when possible). */
  degree?: (degrees: readonly DegreeNumber[]) => DegreeNumber | null;
  /** Key among `keys` (already without the previous key when possible). */
  key?: (keys: readonly KeyName[]) => KeyName | null;
}

let counter = 0;
const defaultId = () => `e${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Next question. `index` = 0-based question number in the session; a new key is drawn when
 * `index % changeKeyEvery === 0` (never the same key twice in a row if the pool allows).
 * The degree avoids repeating the previous one when the pool allows.
 */
export function nextEarPrompt(
  config: EarDegreeConfig,
  index: number,
  rng: () => number = Math.random,
  prev: Pick<EarDegreePrompt, 'key' | 'degree'> | null = null,
  makeId: () => string = defaultId,
  picker: EarPicker = {},
): EarDegreePrompt | null {
  if (!isValidEarConfig(config)) return null;
  const every = Math.max(1, Math.floor(config.changeKeyEvery ?? 1));
  const minorScale: EarMinorScale =
    config.mode === 'minor' ? (config.minorScale ?? 'natural') : 'natural';
  const pool = config.keys.map((k) => earKey(k, config.mode));
  const keepKey = prev !== null && index % every !== 0;
  let picked: KeyName | null = null;
  if (!keepKey && picker.key) {
    const keyNames = [...new Set(config.keys)];
    const fresh = prev
      ? keyNames.filter((k) => pitchClass(k) !== pitchClass(prev.key.tonic))
      : keyNames;
    picked = picker.key(fresh.length > 0 ? fresh : keyNames);
  }
  const key: Key = keepKey
    ? prev.key
    : picked !== null
      ? earKey(picked, config.mode)
      : randomKey(pool, rng, prev ? { exclude: prev.key } : {});
  const degrees = [...new Set(config.degrees ?? ALL_DEGREES)];
  const others = prev ? degrees.filter((d) => d !== prev.degree) : degrees;
  const candidates = others.length > 0 ? others : degrees;
  const degree = picker.degree?.(candidates) ?? pick(candidates, rng) ?? 1;
  const { targetMidi, targetLabel } = buildTarget(
    key,
    degree,
    config.level,
    rangeOf(config),
    rng,
    minorScale,
  );
  return {
    id: makeId(),
    key,
    keyDisplay: prettyKey(key),
    keyChanged: !prev || pitchClass(prev.key.tonic) !== pitchClass(key.tonic),
    level: config.level,
    mode: key.mode,
    minorScale,
    degreeLabel: degreeLabel(key, degree, minorScale),
    cadence: cadenceChords(key).map(prettyChord),
    targetMidi,
    degree,
    answerDegree: degree,
    targetLabel,
  };
}

export interface DegreeAnswer {
  degree: DegreeNumber;
  /** -1/0/1 — non-zero only for MIDI notes outside the scale. */
  alter: -1 | 0 | 1;
  label: string;
}

/**
 * Degree of a played MIDI note (any octave) in the prompt's key (minor keys: counted from the
 * minor tonic against natural minor; label '#7' for the leading tone).
 */
export function answerFromMidi(
  midi: number,
  key: Key,
  minorScale: EarMinorScale = 'natural',
): DegreeAnswer | null {
  const d = scaleDegreeOf(midi, key, { minorScale });
  return d ? { degree: d.degree, alter: d.alter, label: d.label } : null;
}

/** Answer from a degree button: the degree as used by the key/scale (harmonic minor 7 → ♯7). */
export function answerFromButton(
  degree: DegreeNumber,
  key: Key,
  minorScale: EarMinorScale = 'natural',
): DegreeAnswer {
  const alter = degreeAlter(key, degree, minorScale);
  return { degree, alter, label: `${alter === 1 ? '#' : ''}${degree}` };
}

/**
 * Correct for the expected degree with the expected alteration (0, or +1 for ♯7 in harmonic
 * minor). Prompts without `key` / `minorScale` (older callers) expect alteration 0.
 */
export function isCorrectAnswer(
  prompt: Pick<EarDegreePrompt, 'answerDegree'> &
    Partial<Pick<EarDegreePrompt, 'key' | 'minorScale'>>,
  a: DegreeAnswer,
) {
  const expected =
    prompt.key === undefined
      ? 0
      : degreeAlter(prompt.key, prompt.answerDegree, prompt.minorScale ?? 'natural');
  return a.alter === expected && a.degree === prompt.answerDegree;
}
