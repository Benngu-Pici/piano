/**
 * UI contract of F1 Chord Drill (route `/drill`). This file is the boundary with the styled page:
 * keep it stable, add fields rather than rename/remove.
 *
 * The page uses `useChordDrill(config)` → {@link ChordDrillApi}.
 *
 * Scoring (T-054) is per QUESTION, not per try: a prompt counts as correct only if its first
 * graded try is correct. Wrong tries keep the prompt on screen (retry allowed), are stored as
 * attempt rows (`detail.tryIndex`) and appear in `feedback` / `history`, but `score.correct /
 * wrong / total` count prompts; `score.tries` counts graded tries.
 */
import type { ChordQuality, KeyName } from '@/content';
import type { Key, MatchReason, VoiceLeadingVerdict } from '@/engine';
import type { TouchSnapshot } from '@/io';
import type { InputSource } from '@/store/settings';
import type { ScoreSummary } from '../shared/score';

export type { ChordQuality, InputSource, Key, KeyName, ScoreSummary, TouchSnapshot };
export type { VoiceLeadingVerdict };

/** Major or minor key (T-125). */
export type DrillKeyMode = 'major' | 'minor';

/**
 * T-125 "Nối hợp âm" (sequence mode): every question is a chain of `length` chords cut from a
 * content progression (major or minor), played one after the other in any inversion.
 */
export interface ChordSequenceConfig {
  /** Chords per question (a shorter progression is used whole). */
  length: 2 | 3 | 4;
  /** Content progression ids the chains come from (major and/or minor); omitted / empty = all. */
  progressions?: string[];
}

/** 0 = root position, 1..3 = inversion. */
export type DrillInversion = 0 | 1 | 2 | 3;

/**
 * What to drill. Combinations are `keys × qualities × inversions`, filtered per quality:
 * - triads (`major`, `minor`): inversions 0–2
 * - 7th chords (`7`, `maj7`, `m7`): inversions 0–3
 * - `sus4`, `add9`: root position only (0) — inversions of these are ambiguous on the keyboard
 *   (Csus4/F ≈ Fsus2, add9 inversions put the 9th next to the root) so they are not drilled.
 * If none of the selected inversions apply to a quality, that quality is drilled in root position.
 */
export interface ChordDrillConfig {
  /** Chord roots (12 tones). */
  keys: KeyName[];
  qualities: ChordQuality[];
  inversions: DrillInversion[];
  /** Number of prompts in the session; undefined = endless (until Esc). */
  count?: number;
  /** Curriculum week for a scored checkpoint session. */
  checkpointWeek?: number;
  /** Per-prompt time limit (ms). On expiry the prompt is wrong (`reason: 'timeout'`) and the
   *  drill moves on. Undefined = no limit. */
  timeLimitMs?: number;
  /**
   * T-103: pick chords by Leitner mastery (weak / due chords more often, never the same chord
   * twice in a row) instead of uniformly. Undefined = false; the "Buổi tập hôm nay" flow sets it
   * to true. Mastery (`chord:<key>:<quality>:<inv>`) is recorded after every prompt either way.
   */
  adaptive?: boolean;
  /**
   * T-125: roots of minor-family chords (`minor`, `m7`), e.g. the relative minors of `keys`
   * (C → A, G → E…). Omitted = `keys` for every quality. In sequence mode: tonics of minor
   * progressions (omitted = `keys`).
   */
  minorRoots?: KeyName[];
  /**
   * T-125: sequence mode ("Nối hợp âm"). When set, `qualities` / `inversions` / `adaptive` are
   * ignored: prompts are chains of chords (see {@link ChordSequenceState}); major progressions use
   * a tonic from `keys`, minor ones from `minorRoots ?? keys`.
   */
  sequence?: ChordSequenceConfig;
  /**
   * T-126: analyse touch quality (hand balance, muddy low voicings, pedal changes) while the
   * session runs — MIDI input only. Snapshot in {@link ChordDrillState.touch}, summary stored in
   * the session row (`summary.touch`).
   */
  touchQuality?: boolean;
}

/**
 * How answers are graded (T-106):
 * - `notes`  NoteEvents (MIDI / computer keyboard / on-screen keys), inversion checked
 * - `chroma` microphone chroma: correct when matchChroma ≥ settings.micChordThreshold for
 *            ≥ 250 ms; inversions are NOT checked (prompts are root position only) and there are no
 *            wrong tries from the mic (only correct / timeout / skip)
 */
export type DrillGradingMode = 'notes' | 'chroma';

/** One question: "play this chord". */
export interface ChordDrillPrompt {
  /** Unique per prompt instance (changes on every new prompt, even for the same chord). */
  id: string;
  /** Canonical engine symbol, ASCII accidentals, e.g. 'Ebm7'. */
  symbol: string;
  /** Display symbol with ♭/♯, e.g. 'E♭m7' (big text). */
  display: string;
  /** Root as configured, e.g. 'Eb'. */
  root: KeyName;
  quality: ChordQuality;
  inversion: DrillInversion;
  /** Vietnamese inversion label from strings ('gốc', 'đảo 1', …). */
  inversionLabel: string;
  /** Ready-made line: 'E♭m7' or 'E♭m7 – đảo 1'. */
  fullLabel: string;
  /** Reserved for diatonic drills ("bậc 4 của B♭"); undefined in MVP. */
  keyContext?: string;
  /** Reference voicing around middle C, ascending (for hints / keyboard highlight). */
  targetMidi: number[];
  /** Spelled note names aligned with `targetMidi`, e.g. ['G', 'B♭', 'E♭']. */
  noteNames: string[];
}

/** Why an attempt failed (engine reasons + drill-specific ones). */
export type ChordDrillReason = MatchReason | 'timeout' | 'skipped';

/** Result of the latest try on the current prompt. */
export interface ChordDrillFeedback {
  /** 'idle' = no attempt on this prompt yet. */
  status: 'idle' | 'correct' | 'wrong';
  reason: ChordDrillReason | null;
  /** MIDI notes graded (ascending). */
  played: number[];
  /** Display names of `played` (same order; `playedNames[0]` is the bass). */
  playedNames: string[];
  /** Pitch classes (0–11) missing from the chord. */
  missing: number[];
  /** Pitch classes played that are not in the chord. */
  extra: number[];
  /** Display names of `missing` / `extra`, spelled like the target chord. */
  missingNames: string[];
  extraNames: string[];
  /** Prompt shown → last note of the chord (ms). Null when not measured. */
  reactionMs: number | null;
  /** 0-based index of this graded try on the current prompt (1 = first retry); null when idle,
   *  skipped or timed out. (T-054) */
  tryIndex: number | null;
  /** Wrong graded tries on the current prompt so far, including this one. (T-054) */
  wrongTries: number;
  /** True only when this try is correct AND it was the first graded try, i.e. the prompt
   *  counts as correct in `score`. A correct retry has `status: 'correct'` but false here. */
  scoredCorrect: boolean;
}

/** One past try (newest first in `history`); a prompt with retries has several items. */
export interface ChordDrillHistoryItem {
  promptId: string;
  symbol: string;
  display: string;
  inversion: DrillInversion;
  ok: boolean;
  reason: ChordDrillReason | null;
  reactionMs: number | null;
  /** Wall-clock ms. */
  at: number;
  /** 0-based graded-try index on that prompt; null for skipped / timeout. (T-054) */
  tryIndex: number | null;
}

export type ChordDrillStatus = 'idle' | 'running' | 'finished';

/** Snapshot rendered by the page (immutable; a new object on every change). */
export interface ChordDrillState {
  status: ChordDrillStatus;
  /** Current prompt; null before start. Kept after finish for the summary. */
  prompt: ChordDrillPrompt | null;
  feedback: ChordDrillFeedback;
  /** Per-question score (see file header); `score.tries` = graded tries incl. retries. */
  score: ScoreSummary;
  /** Current run of consecutive prompts correct on the first try (a wrong try resets it). */
  streak: number;
  /** Last tries, newest first (max 20). */
  history: ChordDrillHistoryItem[];
  /** Hint shown for the current prompt (page highlights `prompt.targetMidi`). */
  hintShown: boolean;
  /** Prompts finished (correct, skipped or timed out); `total` = config.count or null. */
  progress: { current: number; total: number | null };
  /** True when the config yields no chord (show strings.drill.noSelection). */
  invalidConfig: boolean;
  /** Set when saving to IndexedDB failed (show strings.errors.storageFailed). */
  storageError: boolean;
  config: ChordDrillConfig;
  /** Input source in use (settings.inputSource). (T-106) */
  inputSource: InputSource;
  /** 'chroma' when inputSource = 'mic'. (T-106) */
  gradingMode: DrillGradingMode;
  /**
   * False in mic mode: the inversion is not graded and prompts are root position only — the page
   * should show a note (and may hide the inversion picker). (T-106)
   */
  inversionCheck: boolean;
  /**
   * T-125: the current chain in sequence mode (`config.sequence`), null otherwise. In sequence
   * mode `prompt` is the chord expected NOW (`symbol` / `display` exact, any inversion accepted,
   * `targetMidi` = the suggested voicing, `root` / `quality` approximate — show `sequence` for the
   * chain) and `feedback` is the latest try on that chord. Score / streak / progress count chains:
   * a chain is correct only when every chord was right on its first try.
   */
  sequence: ChordSequenceState | null;
  /** T-125: smoothness totals of the session (sequence mode, MIDI/keyboard only); null otherwise. */
  sequenceStats: ChordSequenceStats | null;
  /**
   * T-126: latest touch-quality snapshot (config.touchQuality + MIDI input), updated at most ~4×/s
   * while running; kept after the session ends; null when disabled / no MIDI.
   */
  touch: TouchSnapshot | null;
}

/** T-125: smoothness of one chord change (chords 2..n of a chain, notes input only). */
export interface SequenceVoiceLeading {
  /** 'smooth' | 'ok' | 'jumpy' (engine gradeVoiceLeading, right hand only). */
  verdict: VoiceLeadingVerdict;
  /** Common tones held at the same key by the right hand. */
  keptCommonTones: number;
  /** Common tones that could have been held. Show "giữ {kept}/{possible} nốt chung". */
  possibleCommonTones: number;
  /** Semitones moved beyond the smoothest voicing (0 = optimal). */
  extraMovement: number;
  /** Right-hand movement played / of the optimal voicing (semitones). */
  cost: number;
  optimalCost: number;
  /** Smoothest right-hand voicing from the previous chord (optimalNextVoicing), ascending. */
  suggestion: number[];
  /** Display names of `suggestion` (e.g. ['G4', 'B4', 'D5']). */
  suggestionNames: string[];
}

/** T-125: one chord of a chain. */
export interface ChordSequenceStep {
  /** Content token: degree ('6m') for major progressions, minor Roman ('VI') for minor ones. */
  token: string;
  /** Engine symbol (ASCII), e.g. 'F#m'. */
  symbol: string;
  /** Display symbol with ♭/♯. */
  display: string;
  /** 'current' = expected now; 'correct' = done. */
  status: 'pending' | 'current' | 'correct';
  /** Wrong tries on this chord (any > 0 → the chain is wrong). */
  wrongTries: number;
  /** Notes of the correct try (ascending); [] until done / from the mic. */
  played: number[];
  /** Smoothness vs the previous chord; null for the first chord, mic input or until done. */
  voiceLeading: SequenceVoiceLeading | null;
}

/** T-125: the chain on screen in sequence mode. */
export interface ChordSequenceState {
  /** Unique per chain. */
  id: string;
  progressionId: string;
  /** Content progression name / label (e.g. 'Vòng 1–5–6–4', '1–5–6–4' or 'i–VI–III–VII'). */
  progressionName: string;
  progressionLabel: string;
  mode: DrillKeyMode;
  key: Key;
  /** E.g. 'G', 'F♯m'. */
  keyDisplay: string;
  steps: ChordSequenceStep[];
  /** Index of the chord expected now; `steps.length` once the chain is complete. */
  current: number;
  /** True once every chord was played. */
  complete: boolean;
  /**
   * "Gợi ý thế bấm": smoothest right-hand voicing for the chord expected now, from the right hand
   * just played (or, for the first chord / mic, from the previous suggestion). [] when complete.
   */
  hint: number[];
  hintNames: string[];
  /** False with the mic (chroma): only the chord is checked, smoothness is not graded. */
  smoothnessGraded: boolean;
}

/** T-125: session totals of graded chord changes (sequence mode). */
export interface ChordSequenceStats {
  /** Chord changes graded for smoothness. */
  changes: number;
  smooth: number;
  ok: number;
  jumpy: number;
  /** Mean extraMovement over graded changes (semitones), null when none. */
  avgExtraMovement: number | null;
  /** Σ kept / Σ possible common tones, null when nothing could be kept. */
  keptRatio: number | null;
}

/** Hook return value: state + actions. */
export interface ChordDrillApi extends ChordDrillState {
  /** Starts a new session (resets score). Enter when idle/finished. */
  start(): void;
  /** Next prompt; if the current one is unanswered it is recorded as skipped. Enter when running. */
  next(): void;
  /** Records the current prompt as skipped and moves on. */
  skip(): void;
  /** Shows the reference notes for the current prompt (H). */
  hint(): void;
  /** Ends the session and saves it (Esc). */
  stop(): void;
  /** Grades notes directly (on-screen keyboard, tests). MIDI input is graded automatically. */
  submit(notes: readonly number[]): void;
  /** Replaces the config; applies from the next prompt when running. */
  setConfig(config: ChordDrillConfig): void;
}

/** Options for tests / advanced use (all optional). */
export interface ChordDrillOptions {
  /** Delay before auto-advancing after a correct answer (default 400 ms). */
  autoAdvanceMs?: number;
}
