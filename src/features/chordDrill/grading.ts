import { matchesTarget } from '@/engine';
import type { ChordDrillFeedback, ChordDrillPrompt, ChordDrillReason } from './contract';
import { makePcNamer } from './generator';

export const IDLE_FEEDBACK: Readonly<ChordDrillFeedback> = {
  status: 'idle',
  reason: null,
  played: [],
  playedNames: [],
  missing: [],
  extra: [],
  missingNames: [],
  extraNames: [],
  reactionMs: null,
  tryIndex: null,
  wrongTries: 0,
  scoredCorrect: false,
};

/** Fewer distinct pitch classes than this is treated as noise (a stray key), not an attempt. */
export const MIN_PITCH_CLASSES = 2;

/** True when the notes are worth grading (≥ 2 distinct pitch classes). */
export function isGradable(notes: readonly number[]): boolean {
  return new Set(notes.map((n) => ((n % 12) + 12) % 12)).size >= MIN_PITCH_CLASSES;
}

/**
 * Grades notes against the prompt (synchronous, allocation-light; well under 1 ms).
 * Root position must have the root in the bass; inversions require the matching bass note.
 */
export function gradeChord(
  prompt: ChordDrillPrompt,
  notes: readonly number[],
  reactionMs: number | null,
): ChordDrillFeedback {
  const played = [...new Set(notes)].sort((a, b) => a - b);
  const r = matchesTarget(played, { symbol: prompt.symbol, inversion: prompt.inversion });
  const name = makePcNamer(prompt.symbol, prompt.root);
  return {
    status: r.ok ? 'correct' : 'wrong',
    reason: r.reason,
    played,
    playedNames: played.map(name),
    missing: r.missing,
    extra: r.extra,
    missingNames: r.missing.map(name),
    extraNames: r.extra.map(name),
    reactionMs,
    tryIndex: null,
    wrongTries: 0,
    scoredCorrect: false,
  };
}

/** Feedback for an attempt that was not graded from notes (timeout / skip). */
export function failedFeedback(
  reason: Extract<ChordDrillReason, 'timeout' | 'skipped'>,
): ChordDrillFeedback {
  return { ...IDLE_FEEDBACK, status: 'wrong', reason };
}
