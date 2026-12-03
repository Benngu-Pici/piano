import { progressionMode } from '@/content';
import type { ProgressionQuizConfig } from './contract';
import {
  defaultProgressionQuizConfig,
  isCorrectPlayedChord,
  nextQuizPrompt,
  quizKey,
  quizPool,
} from './generator';

const MINOR: ProgressionQuizConfig = {
  ...defaultProgressionQuizConfig(),
  keys: ['E'],
  modes: ['minor'],
};

describe('progression quiz in minor keys (T-125)', () => {
  it('modes filter the pool; minor progressions play in the minor key', () => {
    expect(quizPool(MINOR).every((p) => progressionMode(p) === 'minor')).toBe(true);
    expect(quizPool(MINOR).length).toBeGreaterThanOrEqual(2);
    const p = nextQuizPrompt(
      { ...MINOR, progressionIds: ['pm-i-iv-v7-i', 'pm-andalusian'] },
      () => 0,
    );
    expect(p).toMatchObject({
      mode: 'minor',
      key: { tonic: 'E', mode: 'minor' },
      keyDisplay: 'Em',
      degrees: ['i', 'iv', 'V7', 'i'],
      chords: ['Em', 'Am', 'B7', 'Em'],
    });
    // the answer option shows the minor Roman label; distractors are minor too
    expect(p?.options[p.correctIndex]?.id).toBe('pm-i-iv-v7-i');
    expect(p?.options.every((o) => o.id.startsWith('pm-'))).toBe(true);
    expect(quizKey('Ab', 'minor')).toEqual({ tonic: 'G#', mode: 'minor' });
  });

  it('mixed modes: each question uses its progression mode; play mode grades minor chords', () => {
    const cfg: ProgressionQuizConfig = { ...MINOR, keys: ['A'], modes: ['major', 'minor'] };
    let prev = null;
    for (let i = 0; i < 30; i++) {
      const p = nextQuizPrompt(cfg, Math.random, prev);
      if (!p) throw new Error('no prompt');
      expect(p.key.mode).toBe(p.mode);
      prev = p;
    }
    expect(isCorrectPlayedChord([64, 68, 71, 74], 'E7')).toBe(true);
    expect(isCorrectPlayedChord([64, 67, 71, 74], 'E7')).toBe(false);
  });
});
