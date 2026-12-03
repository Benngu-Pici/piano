import { applyOutcome, EMPTY_SCORE, summarize } from './score';

describe('score', () => {
  it('tracks streaks, accuracy and mean reaction of correct attempts', () => {
    let acc = EMPTY_SCORE;
    acc = applyOutcome(acc, { kind: 'correct', reactionMs: 1000 });
    acc = applyOutcome(acc, { kind: 'correct', reactionMs: 2000 });
    acc = applyOutcome(acc, { kind: 'wrong' });
    acc = applyOutcome(acc, { kind: 'correct', reactionMs: null });
    acc = applyOutcome(acc, { kind: 'skipped' });
    expect(acc.streak).toBe(0);
    expect(summarize(acc)).toEqual({
      correct: 3,
      wrong: 1,
      skipped: 1,
      total: 5,
      accuracy: 0.6,
      avgReactionMs: 1500,
      bestStreak: 2,
    });
  });

  it('empty score', () => {
    expect(summarize(EMPTY_SCORE)).toMatchObject({ total: 0, accuracy: 0, avgReactionMs: null });
  });
});
