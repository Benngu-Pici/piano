import { applyOutcome, applyWrongTry, EMPTY_SCORE, summarize } from './score';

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
      tries: 4,
    });
  });

  it('wrong tries count tries and break the streak; the question is scored once', () => {
    let acc = applyOutcome(EMPTY_SCORE, { kind: 'correct', reactionMs: 500 });
    acc = applyWrongTry(acc);
    acc = applyWrongTry(acc);
    expect(acc.streak).toBe(0);
    acc = applyOutcome(acc, { kind: 'wrong', tries: 1 }); // eventually right
    acc = applyOutcome(acc, { kind: 'wrong', tries: 0 }); // timeout
    expect(summarize(acc)).toMatchObject({
      correct: 1,
      wrong: 2,
      total: 3,
      tries: 4,
      avgReactionMs: 500,
      bestStreak: 1,
    });
  });

  it('empty score', () => {
    expect(summarize(EMPTY_SCORE)).toMatchObject({ total: 0, accuracy: 0, avgReactionMs: null });
  });
});
