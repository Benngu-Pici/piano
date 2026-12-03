/** Session score shown on screen and stored as session stats. */
export interface ScoreSummary {
  /** Correct attempts. */
  correct: number;
  /** Wrong attempts (incl. timeouts). A retry after a wrong answer is a new attempt. */
  wrong: number;
  /** Prompts skipped without a correct answer. */
  skipped: number;
  /** correct + wrong + skipped. */
  total: number;
  /** correct / total, 0..1 (0 when total = 0). */
  accuracy: number;
  /** Mean reaction time of correct attempts (ms), null if none yet. */
  avgReactionMs: number | null;
  /** Longest run of consecutive correct attempts. */
  bestStreak: number;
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
}

export type AttemptOutcome =
  { kind: 'correct'; reactionMs: number | null } | { kind: 'wrong' } | { kind: 'skipped' };

export const EMPTY_SCORE: Readonly<ScoreAccumulator> = {
  correct: 0,
  wrong: 0,
  skipped: 0,
  streak: 0,
  bestStreak: 0,
  reactionSum: 0,
  reactionCount: 0,
};

/** Applies one attempt. Wrong and skipped reset the streak. */
export function applyOutcome(acc: ScoreAccumulator, outcome: AttemptOutcome): ScoreAccumulator {
  switch (outcome.kind) {
    case 'correct': {
      const streak = acc.streak + 1;
      const timed = outcome.reactionMs !== null && Number.isFinite(outcome.reactionMs);
      return {
        ...acc,
        correct: acc.correct + 1,
        streak,
        bestStreak: Math.max(acc.bestStreak, streak),
        reactionSum: acc.reactionSum + (timed ? (outcome.reactionMs ?? 0) : 0),
        reactionCount: acc.reactionCount + (timed ? 1 : 0),
      };
    }
    case 'wrong':
      return { ...acc, wrong: acc.wrong + 1, streak: 0 };
    case 'skipped':
      return { ...acc, skipped: acc.skipped + 1, streak: 0 };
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
  };
}
