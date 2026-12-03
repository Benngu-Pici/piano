/**
 * Session score shown on screen and stored as session stats. Scoring is per QUESTION (prompt),
 * not per try: a question is correct only if its first graded try is correct.
 */
export interface ScoreSummary {
  /** Questions answered correctly on the first graded try. */
  correct: number;
  /** Questions failed: first graded try wrong (even if a later retry was right), or timed out. */
  wrong: number;
  /** Questions skipped without any graded try. */
  skipped: number;
  /** Questions finished = correct + wrong + skipped. */
  total: number;
  /** correct / total, 0..1 (0 when total = 0). */
  accuracy: number;
  /** Mean reaction time of first-try-correct questions (ms), null if none yet. */
  avgReactionMs: number | null;
  /** Longest run of consecutive questions correct on the first try. */
  bestStreak: number;
  /** Graded tries (answers / chords actually graded), incl. retries; skips/timeouts excluded. */
  tries: number;
}

/** Internal running totals (pure, immutable updates). */
export interface ScoreAccumulator {
  correct: number;
  wrong: number;
  skipped: number;
  streak: number;
  bestStreak: number;
  reactionSum: number;
  reactionCount: number;
  tries: number;
}

/**
 * Outcome of one finished question. `tries` = graded tries this call adds to `tries`
 * (default 1 for correct/wrong, 0 for skipped). Pass 0 when the tries were already counted
 * with {@link applyWrongTry} or the question timed out.
 */
export type AttemptOutcome =
  | { kind: 'correct'; reactionMs: number | null; tries?: number }
  | { kind: 'wrong'; tries?: number }
  | { kind: 'skipped'; tries?: number };

export const EMPTY_SCORE: Readonly<ScoreAccumulator> = {
  correct: 0,
  wrong: 0,
  skipped: 0,
  streak: 0,
  bestStreak: 0,
  reactionSum: 0,
  reactionCount: 0,
  tries: 0,
};

/** A wrong graded try that does not finish the question (retry allowed): counts the try and
 *  breaks the streak; the question itself is scored later via {@link applyOutcome}. */
export function applyWrongTry(acc: ScoreAccumulator): ScoreAccumulator {
  return { ...acc, tries: acc.tries + 1, streak: 0 };
}

/** Applies one finished question. Wrong and skipped reset the streak. */
export function applyOutcome(acc: ScoreAccumulator, outcome: AttemptOutcome): ScoreAccumulator {
  const tries = acc.tries + (outcome.tries ?? (outcome.kind === 'skipped' ? 0 : 1));
  switch (outcome.kind) {
    case 'correct': {
      const streak = acc.streak + 1;
      const timed = outcome.reactionMs !== null && Number.isFinite(outcome.reactionMs);
      return {
        ...acc,
        tries,
        correct: acc.correct + 1,
        streak,
        bestStreak: Math.max(acc.bestStreak, streak),
        reactionSum: acc.reactionSum + (timed ? (outcome.reactionMs ?? 0) : 0),
        reactionCount: acc.reactionCount + (timed ? 1 : 0),
      };
    }
    case 'wrong':
      return { ...acc, tries, wrong: acc.wrong + 1, streak: 0 };
    case 'skipped':
      return { ...acc, tries, skipped: acc.skipped + 1, streak: 0 };
  }
}

export function summarize(acc: ScoreAccumulator): ScoreSummary {
  const total = acc.correct + acc.wrong + acc.skipped;
  return {
    correct: acc.correct,
    wrong: acc.wrong,
    skipped: acc.skipped,
    total,
    accuracy: total === 0 ? 0 : acc.correct / total,
    avgReactionMs: acc.reactionCount === 0 ? null : Math.round(acc.reactionSum / acc.reactionCount),
    bestStreak: acc.bestStreak,
    tries: acc.tries,
  };
}
