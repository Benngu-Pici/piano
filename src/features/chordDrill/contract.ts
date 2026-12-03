/**
 * UI contract of F1 Chord Drill (route `/drill`). This file is the boundary with the styled page:
 * keep it stable, add fields rather than rename/remove.
 *
 * The page uses `useChordDrill(config)` → {@link ChordDrillApi}.
 */
import type { ChordQuality, KeyName } from '@/content';
import type { MatchReason } from '@/engine';
import type { ScoreSummary } from '../shared/score';

export type { ChordQuality, KeyName, ScoreSummary };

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
  /** Per-prompt time limit (ms). On expiry the attempt is wrong (`reason: 'timeout'`) and the
   *  drill moves on. Undefined = no limit. */
  timeLimitMs?: number;
}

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

/** Result of the latest attempt on the current prompt. */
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
}

/** One past attempt (newest first in `history`). */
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
}

export type ChordDrillStatus = 'idle' | 'running' | 'finished';

/** Snapshot rendered by the page (immutable; a new object on every change). */
export interface ChordDrillState {
  status: ChordDrillStatus;
  /** Current prompt; null before start. Kept after finish for the summary. */
  prompt: ChordDrillPrompt | null;
  feedback: ChordDrillFeedback;
  score: ScoreSummary;
  /** Current run of consecutive correct attempts. */
  streak: number;
  /** Last attempts, newest first (max 20). */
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
