/**
 * UI contract of F2 Nghe bậc (route `/ear`). Boundary with the styled page: keep stable, add
 * fields rather than rename/remove. The page uses `useEarDegree(config)` → {@link EarDegreeApi}.
 */
import type { KeyName } from '@/content';
import type { DegreeNumber, Key } from '@/engine';
import type { ScoreSummary } from '../shared/score';

export type { DegreeNumber, Key, KeyName, ScoreSummary };

/**
 * What is played after the cadence:
 * - `note`  one diatonic melody note
 * - `bass`  one diatonic note in the bass register
 * - `chord` the diatonic triad of a degree (root position); the answer is its root degree
 */
export type EarLevel = 'note' | 'bass' | 'chord';

/** MIDI range (inclusive). */
export interface MidiRange {
  low: number;
  high: number;
}

/** Minor scale used to number degrees in minor keys (T-125). */
export type EarMinorScale = 'natural' | 'harmonic';

export interface EarDegreeConfig {
  /**
   * Key pool; a random key is drawn from it (see `changeKeyEvery`). With `mode: 'minor'` these are
   * the MINOR tonics (A = A minor; D♭ / A♭ are spelled C♯ / G♯ minor).
   */
  keys: KeyName[];
  /**
   * T-125: 'minor' → minor keys: the cadence is i–iv–V7–i (engine minorCadence) and degrees are
   * counted from the minor tonic (natural minor; see `minorScale`). Content block field `keyMode`.
   */
  mode: 'major' | 'minor';
  /**
   * T-125, minor only (default 'natural'). 'harmonic': degree 7 is the leading tone ♯7 (G♯ in A
   * minor) — targets use it, the "7" button means ♯7, and MIDI ♮7 is wrong. Chord level uses
   * V and ♯vii° instead of v and VII.
   */
  minorScale?: EarMinorScale;
  level: EarLevel;
  /**
   * Where target notes are placed (for `chord`: the root). Default per level
   * (see DEFAULT_EAR_RANGES): note C4–G5, bass C2–E3, chord C3–C4.
   */
  range?: MidiRange;
  /** After a correct answer move on automatically (wrong answers always wait for Enter). */
  autoNext: boolean;
  /** Degrees asked (default 1–7). */
  degrees?: DegreeNumber[];
  /** Draw a new key every N questions (default 1 = every question, "Tone đổi ngẫu nhiên"). */
  changeKeyEvery?: number;
  /** Questions per session; undefined = endless. */
  count?: number;
  /** Curriculum week for a scored checkpoint session. */
  checkpointWeek?: number;
  /**
   * T-103: pick degrees (`degree:<n>`) and keys (`key:<keyName>`) by Leitner mastery — weak / due
   * ones more often, no immediate repeat. Undefined = false; "Buổi tập hôm nay" sets true.
   * Mastery is recorded after every question either way.
   */
  adaptive?: boolean;
}

export interface EarDegreePrompt {
  /** Unique per question. */
  id: string;
  key: Key;
  /** Key with ♭/♯ for display, e.g. 'E♭'. */
  keyDisplay: string;
  /** True when this question's key differs from the previous one (show strings.ear.keyChanged). */
  keyChanged: boolean;
  level: EarLevel;
  /** T-125: key mode of this question (= key.mode). */
  mode: 'major' | 'minor';
  /** T-125: minor scale in use ('natural' for major keys). */
  minorScale: EarMinorScale;
  /** T-125: display label of the expected degree: '5', or '♯7' (harmonic minor leading tone). */
  degreeLabel: string;
  /** T-125: cadence chords (display, ♭/♯), e.g. ['Am', 'Dm', 'E7', 'Am'] or ['C', 'F', 'G', 'C']. */
  cadence: string[];
  /** Notes played as the question (1 note, or 3 for `chord`), ascending. */
  targetMidi: number[];
  /** Degree of the target (note, or chord root). */
  degree: DegreeNumber;
  /** Expected answer (1–7). Equals `degree` in all MVP levels. */
  answerDegree: DegreeNumber;
  /** Revealed after answering: note name ('E♭4') or chord ('Cm'), spelled in the key. */
  targetLabel: string;
}

export interface EarDegreeFeedback {
  status: 'idle' | 'correct' | 'wrong';
  /** Degree the user gave (null before answering / when skipped). */
  answered: DegreeNumber | null;
  /** Label of the answer: '3', or 'b3' / '#4' when a MIDI note outside the scale was played. */
  answeredLabel: string | null;
  source: 'keys' | 'midi' | null;
  /** Correct degree (always set once answered, for the reveal). */
  correctDegree: DegreeNumber | null;
  /** Target first played → answer (ms). */
  reactionMs: number | null;
  /** Question skipped with Enter before answering. */
  skipped: boolean;
}

export interface EarDegreeHistoryItem {
  promptId: string;
  keyDisplay: string;
  degree: DegreeNumber;
  answered: DegreeNumber | null;
  ok: boolean;
  reactionMs: number | null;
  at: number;
}

export type EarDegreeStatus = 'idle' | 'running' | 'finished';

/**
 * - `listening`  cadence (then target) is being played for the first time — answers ignored
 * - `answering`  target has been played, waiting for 1–7 / MIDI
 * - `answered`   feedback shown; Enter (or autoNext) for the next question
 */
export type EarDegreePhase = 'listening' | 'answering' | 'answered';

export interface EarDegreeState {
  status: EarDegreeStatus;
  phase: EarDegreePhase;
  /** Cadence currently sounding (show strings.ear.playingCadence). */
  cadencePlaying: boolean;
  prompt: EarDegreePrompt | null;
  feedback: EarDegreeFeedback;
  score: ScoreSummary;
  streak: number;
  /** Newest first (max 20). */
  history: EarDegreeHistoryItem[];
  /** Questions finished (answered or skipped); `total` = config.count or null. */
  progress: { current: number; total: number | null };
  /** Config has no key or no degree. */
  invalidConfig: boolean;
  storageError: boolean;
  config: EarDegreeConfig;
}

export interface EarDegreeApi extends EarDegreeState {
  /** Starts a session — call from a user gesture (unlocks audio). Enter when idle/finished. */
  start(): void;
  /** Next question (skips the current one if unanswered); starts when idle. Enter. */
  next(): void;
  /** Replays the target (Space). */
  replay(): void;
  /** Replays cadence then target. */
  replayCadence(): void;
  /** Answer with a degree (keys 1–7 / buttons). */
  answer(degree: DegreeNumber): void;
  /** Answer with a MIDI note (any octave); MIDI input is handled automatically, this is for the
   *  on-screen keyboard. */
  answerNote(midi: number): void;
  /** Ends the session (Esc). */
  stop(): void;
  setConfig(config: EarDegreeConfig): void;
}

export interface EarDegreeOptions {
  /** Delay before the next question after a correct answer when autoNext (default 900 ms). */
  autoAdvanceMs?: number;
  /** Pause between the end of the cadence and the target (default 300 ms). */
  gapMs?: number;
}
