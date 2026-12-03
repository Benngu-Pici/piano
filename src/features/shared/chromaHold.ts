/**
 * Mic chord grading by chroma (T-106). The mic gives no NoteEvent for chords, so a chord counts
 * as played when `matchChroma(chroma, target pitch classes) ≥ threshold` holds continuously for
 * ≥ {@link MIC_CHORD_HOLD_MS}. Inversions cannot be told apart this way.
 */
import { matchChroma } from '@/io';

/** Minimum time the match must stay above the threshold. */
export const MIC_CHORD_HOLD_MS = 250;

/** What a chroma frame must provide (structurally compatible with io's MicChromaFrame). */
export interface ChromaFrameLike {
  chroma: ArrayLike<number>;
  /** ms, same clock as the controller's `now` (performance.now). */
  time: number;
  /** App audio is playing — frame ignored (and the hold restarts). */
  suppressed: boolean;
}

export interface ChromaHoldOptions {
  /** Score 0..1 to reach (settings.micChordThreshold). */
  threshold: number;
  /** Default {@link MIC_CHORD_HOLD_MS}. */
  holdMs?: number;
  /** Scoring function (default io `matchChroma`). */
  match?: (chroma: ArrayLike<number>, pcs: readonly number[]) => number;
}

export interface ChromaHold {
  /**
   * Feeds one frame against `targetPcs`. Returns the time the threshold was FIRST reached in the
   * current run once it has been held ≥ holdMs (reaction time ends there), else null. After a
   * match the detector waits for the score to drop below the threshold before it can fire again
   * (a held chord does not answer the next, identical target twice).
   */
  feed(frame: ChromaFrameLike, targetPcs: readonly number[]): number | null;
  /** Forgets the current run (new prompt). The release requirement is kept. */
  reset(): void;
  /** Score of the last non-suppressed frame (debug / meters). */
  lastScore(): number;
}

export function createChromaHold(opts: ChromaHoldOptions): ChromaHold {
  const holdMs = opts.holdMs ?? MIC_CHORD_HOLD_MS;
  const match = opts.match ?? ((c: ArrayLike<number>, p: readonly number[]) => matchChroma(c, p));
  let since: number | null = null;
  let armed = true;
  let last = 0;
  return {
    feed(frame, targetPcs) {
      if (frame.suppressed || targetPcs.length === 0) {
        since = null;
        return null;
      }
      last = match(frame.chroma, targetPcs);
      if (last < opts.threshold) {
        since = null;
        armed = true;
        return null;
      }
      if (!armed) return null;
      since ??= frame.time;
      if (frame.time - since < holdMs) return null;
      const reachedAt = since;
      since = null;
      armed = false;
      return reachedAt;
    },
    reset() {
      since = null;
    },
    lastScore: () => last,
  };
}
