/**
 * UI contract of F3 Đố vòng hòa âm (route `/quiz`). Boundary with the styled page: keep stable,
 * add fields rather than rename/remove. The page uses `useProgressionQuiz(config)` →
 * {@link ProgressionQuizApi}.
 *
 * Flow: a random quizable progression is played in a random key from the pool. The user either
 * picks it among {@link ProgressionQuizConfig.choicesCount} options (`choice`) or plays its
 * chords back on MIDI (`play`). Scoring is per QUESTION (see shared/score.ts): `play` is correct
 * only if every chord was right on the first try.
 */
import type { KeyName } from '@/content';
import type { Key } from '@/engine';
import type { InputSource } from '@/store/settings';
import type { ScoreSummary } from '../shared/score';

export type { InputSource, Key, KeyName, ScoreSummary };

/** Key mode of a progression (content `Progression.mode`, default major). (T-125) */
export type QuizKeyMode = 'major' | 'minor';

/** `choice` = pick the progression; `play` = play its chords back on MIDI (any inversion). */
export type QuizAnswerMode = 'choice' | 'play';

export interface ProgressionQuizConfig {
  /**
   * Progression ids asked (content `progressions`). Only `quizable` ones are used; empty or
   * omitted = every quizable progression. Needs ≥ 2 usable ids (strings.quiz.chooseAtLeastTwo).
   */
  progressionIds: string[];
  /**
   * Key pool; a new random key is drawn every question. Must not be empty. Minor progressions use
   * the same names as MINOR tonics (A = A minor; D♭ / A♭ spelled C♯ / G♯ minor). (T-125)
   */
  keys: KeyName[];
  /**
   * T-125: modes of the progressions asked; omitted / empty = ['major'] (minor `pm-*`
   * progressions are skipped). Filters `progressionIds`.
   */
  modes?: QuizKeyMode[];
  answerMode: QuizAnswerMode;
  /** Playback tempo (default 80). */
  bpm: number;
  /** Beats each chord lasts during playback (default 2). */
  beatsPerChord: number;
  /** Options shown in `choice` mode, incl. the correct one (default 4, capped by the pool). */
  choicesCount: number;
  /** Questions per session; undefined = endless (until Esc). */
  count?: number;
  /** Curriculum week for a scored checkpoint session. */
  checkpointWeek?: number;
  /** Add a bass note (chord root / slash bass, octave 2–3) under every chord during playback. */
  playBass: boolean;
  /**
   * T-103: pick progressions (`prog:<id>`) by Leitner mastery — weak / due ones more often, no
   * immediate repeat. Undefined = false; "Buổi tập hôm nay" sets true. Mastery is recorded after
   * every question either way.
   */
  adaptive?: boolean;
}

/** One answer option (choice mode). */
export interface ProgressionQuizOption {
  /** Progression id. */
  id: string;
  /** Content name, e.g. 'Vòng 1–5–6–4'. */
  name: string;
  /** Degree label, e.g. '1–5–6–4'. */
  label: string;
}

export interface ProgressionQuizPrompt {
  /** Unique per question. */
  id: string;
  progressionId: string;
  /** T-125: mode of the progression (= key.mode). */
  mode: QuizKeyMode;
  key: Key;
  /** Key with ♭/♯, e.g. 'E♭'. */
  keyDisplay: string;
  /** True when the key differs from the previous question's. */
  keyChanged: boolean;
  /** Content tokens: degrees ['1', '5', '6m', '4'], or minor Roman ['i', 'VI', 'III', 'VII']. */
  degrees: string[];
  /** Chord symbols in the key (ASCII), e.g. ['Eb', 'Bb', 'Cm', 'Ab']. */
  chords: string[];
  /** Chords for display (♭/♯), revealed after answering: strings.quiz.showInKey. */
  chordsDisplay: string[];
  /** Answer options (choice mode; also filled in play mode for the reveal). Shuffled. */
  options: ProgressionQuizOption[];
  /** Index of the correct option in `options`. */
  correctIndex: number;
  /** MIDI notes played per chord (incl. bass when config.playBass). */
  voicings: number[][];
  /** Bass note of every chord (used by "Chỉ nghe bass"). */
  bassLine: number[];
}

/** Last chord graded in play mode. */
export interface PlayTry {
  /** Index of the chord that was expected (0-based). */
  index: number;
  ok: boolean;
  /** Played notes, ascending. */
  played: number[];
  /** Expected chord for display (♭/♯). Only show once answered if you don't want to give it away. */
  expectedDisplay: string;
}

/** Play-mode progress of the current question. */
export interface PlayProgress {
  /** Chords already played correctly (= 0-based index of the chord expected now). */
  current: number;
  total: number;
  /** Wrong chords played on this question (any > 0 → the question is wrong). */
  wrongTries: number;
  lastTry: PlayTry | null;
}

export interface ProgressionQuizFeedback {
  status: 'idle' | 'correct' | 'wrong';
  /** Option chosen (choice mode), null otherwise. */
  chosenIndex: number | null;
  /** Correct option index (set once answered). */
  correctIndex: number | null;
  source: QuizAnswerMode | null;
  /** First playback start → answer (ms); null when skipped. */
  reactionMs: number | null;
  /** Gave up / skipped before answering (Enter or `reveal`). */
  skipped: boolean;
  /** Play mode: wrong chords played on this question. */
  wrongTries: number;
}

export interface ProgressionQuizHistoryItem {
  promptId: string;
  progressionId: string;
  /** Degree label of the asked progression, e.g. '1–5–6–4'. */
  label: string;
  keyDisplay: string;
  /** Label of the chosen option (choice mode), null otherwise. */
  chosenLabel: string | null;
  ok: boolean;
  skipped: boolean;
  reactionMs: number | null;
  at: number;
}

export type ProgressionQuizStatus = 'idle' | 'running' | 'finished';

/**
 * - `answering` waiting for an option / the chords (answers are accepted while it plays)
 * - `answered`  feedback + reveal shown; Enter for the next question
 */
export type ProgressionQuizPhase = 'answering' | 'answered';

export interface ProgressionQuizState {
  status: ProgressionQuizStatus;
  phase: ProgressionQuizPhase;
  /** Playback in progress (full progression or bass only). */
  playing: boolean;
  /** Index of the chord currently sounding (null when silent). Changes once per chord. */
  playingIndex: number | null;
  prompt: ProgressionQuizPrompt | null;
  feedback: ProgressionQuizFeedback;
  /** Play mode progress (null in choice mode / before the first question). */
  playProgress: PlayProgress | null;
  score: ScoreSummary;
  streak: number;
  /** Newest first (max 20). */
  history: ProgressionQuizHistoryItem[];
  /** Questions finished; `total` = config.count or null. */
  progress: { current: number; total: number | null };
  /** Fewer than 2 usable progressions or no key. */
  invalidConfig: boolean;
  storageError: boolean;
  config: ProgressionQuizConfig;
  /** Input source in use (settings.inputSource). (T-106) */
  inputSource: InputSource;
  /**
   * Play mode with the mic (T-106): each chord is graded by chroma (held ≥ 250 ms above
   * settings.micChordThreshold), so there are no wrong chords from the mic and `lastTry.played`
   * is empty. Frames while the app is playing are ignored.
   */
  chromaPlay: boolean;
}

export interface ProgressionQuizApi extends ProgressionQuizState {
  /** Starts a session — call from a user gesture (unlocks audio). */
  start(): void;
  /** Next question (an unanswered one counts as skipped); starts when idle. Enter. */
  next(): void;
  /** Replays the progression (Space). */
  replay(): void;
  /** Plays only the bass line. */
  playBassOnly(): void;
  /** Choice mode: answer with an option index (0-based; keys 1–N / buttons). */
  choose(index: number): void;
  /** Play mode: grade notes as one chord (on-screen keyboard; MIDI is handled automatically). */
  submitChord(notes: readonly number[]): void;
  /** Gives up on the current question: counts as skipped (wrong if a wrong chord was played)
   *  and shows the answer. */
  reveal(): void;
  /** Ends the session (Esc). */
  stop(): void;
  setConfig(config: ProgressionQuizConfig): void;
}
