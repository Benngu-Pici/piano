import { progressions, type Progression } from '@/content';
import type { ChordDrillConfig } from './contract';
import { drillCombos, nextPrompt } from './generator';
import {
  addVoiceLeading,
  advanceChain,
  chainChordOk,
  chainPrompt,
  EMPTY_SEQUENCE_STATS,
  gradeChainChord,
  initialChainState,
  isValidSequenceConfig,
  nextSequenceQuestion,
  sequenceKeys,
  sequencePool,
  summarizeSequence,
} from './sequence';

const byId = (id: string): Progression => {
  const p = progressions.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};

const SEQ: ChordDrillConfig = {
  keys: ['C'],
  qualities: ['major'],
  inversions: [0],
  sequence: { length: 4, progressions: ['p-1-5-6-4'] },
};

describe('drillCombos with minorRoots (T-125)', () => {
  it('takes minor / m7 roots from minorRoots, other qualities from keys', () => {
    const config: ChordDrillConfig = {
      keys: ['C', 'G', 'F', 'D', 'Bb', 'A'],
      minorRoots: ['A', 'E', 'D', 'B', 'G', 'F#'],
      qualities: ['major', 'minor'],
      inversions: [0],
    };
    const combos = drillCombos(config);
    const minors = combos.filter((c) => c.quality === 'minor').map((c) => c.root);
    const majors = combos.filter((c) => c.quality === 'major').map((c) => c.root);
    expect(new Set(minors)).toEqual(new Set(['A', 'E', 'D', 'B', 'G', 'F#']));
    expect(new Set(majors)).toEqual(new Set(['C', 'G', 'F', 'D', 'Bb', 'A']));
    expect(minors).not.toContain('C');
    expect(combos).toHaveLength(12);
    // every generated prompt is one of the intended chords
    const allowed = new Set(['C', 'G', 'F', 'D', 'Bb', 'A', 'Am', 'Em', 'Dm', 'Bm', 'Gm', 'F#m']);
    let r = 0;
    for (let i = 0; i < 40; i++) {
      const p = nextPrompt(config, () => (r = (r + 0.137) % 1));
      expect(allowed.has(p?.symbol ?? '')).toBe(true);
    }
  });

  it('m7 uses minorRoots too; without minorRoots keys are used for every quality', () => {
    const m7 = drillCombos({
      keys: ['C'],
      minorRoots: ['A'],
      qualities: ['m7', '7'],
      inversions: [0],
    });
    expect(m7.map((c) => `${c.root}${c.quality}`).sort()).toEqual(['Am7', 'C7']);
    const plain = drillCombos({ keys: ['C'], qualities: ['minor'], inversions: [0] });
    expect(plain.map((c) => c.root)).toEqual(['C']);
  });
});

describe('sequence generation (T-125)', () => {
  it('cuts a chain of `length` chords from a major progression in a key of `keys`', () => {
    const q = nextSequenceQuestion(
      SEQ,
      () => 0,
      null,
      () => 's1',
    );
    expect(q).toMatchObject({
      id: 's1',
      key: { tonic: 'C', mode: 'major' },
      tokens: ['1', '5', '6m', '4'],
      chords: ['C', 'G', 'Am', 'F'],
    });
    const short = nextSequenceQuestion(
      { ...SEQ, sequence: { length: 2, progressions: ['p-1-5-6-4'] } },
      () => 0.99,
      null,
      () => 's2',
    );
    expect(short?.chords).toEqual(['Am', 'F']);
  });

  it('plays minor progressions in a minor key from minorRoots (or keys), minor Roman tokens', () => {
    const config: ChordDrillConfig = {
      keys: ['G'],
      minorRoots: ['E'],
      qualities: ['major'],
      inversions: [0],
      sequence: { length: 4, progressions: ['pm-i-iv-v7-i'] },
    };
    const q = nextSequenceQuestion(
      config,
      () => 0,
      null,
      () => 'm',
    );
    expect(q?.key).toEqual({ tonic: 'E', mode: 'minor' });
    expect(q?.tokens).toEqual(['i', 'iv', 'V7', 'i']);
    expect(q?.chords).toEqual(['Em', 'Am', 'B7', 'Em']);
    const noMinorRoots = nextSequenceQuestion(
      { ...config, minorRoots: undefined, keys: ['A'] },
      () => 0,
      null,
      () => 'm2',
    );
    expect(noMinorRoots?.chords).toEqual(['Am', 'Dm', 'E7', 'Am']);
    // D♭ as a minor tonic is spelled C♯ minor
    expect(sequenceKeys({ keys: ['Db'] }, 'minor')).toEqual([{ tonic: 'C#', mode: 'minor' }]);
  });

  it('avoids repeating the previous progression and key; validates the pool', () => {
    const config: ChordDrillConfig = {
      ...SEQ,
      keys: ['C', 'G'],
      sequence: { length: 3, progressions: ['p-1-5-6-4', 'p-6-4-1-5'] },
    };
    const a = nextSequenceQuestion(
      config,
      () => 0,
      null,
      () => 'a',
    );
    const b = nextSequenceQuestion(
      config,
      () => 0,
      a,
      () => 'b',
    );
    expect(b?.progression.id).not.toBe(a?.progression.id);
    expect(b?.key.tonic).not.toBe(a?.key.tonic);
    expect(isValidSequenceConfig(config)).toBe(true);
    expect(
      isValidSequenceConfig({ ...config, sequence: { length: 2, progressions: ['nope'] } }),
    ).toBe(false);
    expect(sequencePool({ sequence: { length: 2 } }).length).toBeGreaterThan(10);
  });

  it('never cuts a window with the same chord twice in a row when another window exists', () => {
    const p = byId('pm-i-vi-vii-i'); // i VI VII i: no repeats inside any window
    for (let r = 0; r < 1; r += 0.1) {
      const q = nextSequenceQuestion(
        { ...SEQ, keys: ['A'], sequence: { length: 2, progressions: [p.id] } },
        () => r,
        null,
        () => 'w',
      );
      const [x, y] = q?.chords ?? [];
      expect(x).not.toBe(y);
    }
  });
});

describe('sequence grading (T-125)', () => {
  const q = nextSequenceQuestion(
    SEQ,
    () => 0,
    null,
    () => 'g',
  );
  if (!q) throw new Error('no chain');

  it('accepts any inversion, rejects wrong notes', () => {
    expect(chainChordOk([55, 60, 64], 'C')).toBe(true); // C/G
    expect(chainChordOk([60, 64, 69], 'Am')).toBe(true); // Am/C
    expect(chainChordOk([60, 63, 67], 'C')).toBe(false);
    expect(chainChordOk([43, 60, 64, 69], 'Am/G')).toBe(true);
  });

  it('first chord: only correctness; next chords: voice leading + suggestion', () => {
    const first = gradeChainChord('C', [48, 60, 64, 67], null, 500);
    expect(first.feedback.status).toBe('correct');
    expect(first.voiceLeading).toBeNull();

    // C (C E G) → G played as the suggested (optimal) voicing: smooth, keeps G
    // (an octave up: the engine splits hands at C4, so B3 would count as left hand)
    const probe = gradeChainChord('G', [43, 71, 74, 79], [48, 72, 76, 79], 300);
    const best = probe.voiceLeading?.suggestion ?? [];
    expect(best).toHaveLength(3);
    expect(best).toEqual([71, 74, 79]);
    expect(probe.voiceLeading?.suggestionNames).toHaveLength(3);
    const smooth = gradeChainChord('G', [43, ...best], [48, 72, 76, 79], 300);
    expect(smooth.feedback.status).toBe('correct');
    expect(smooth.voiceLeading).toMatchObject({
      verdict: 'smooth',
      keptCommonTones: 1,
      possibleCommonTones: 1,
      extraMovement: 0,
    });

    // jumping to G root position an octave+ away
    const jumpy = gradeChainChord('G', [43, 79, 83, 86], [48, 60, 64, 67], 300);
    expect(jumpy.voiceLeading?.verdict).toBe('jumpy');
    expect(jumpy.voiceLeading?.extraMovement).toBeGreaterThan(6);

    const wrong = gradeChainChord('G', [60, 64, 67], [48, 60, 64, 67], 300);
    expect(wrong.feedback.status).toBe('wrong');
    expect(wrong.feedback.missingNames.length + wrong.feedback.extraNames.length).toBeGreaterThan(
      0,
    );
    expect(wrong.voiceLeading).toBeNull();
  });

  it('chain state advances with hints from the right hand just played', () => {
    const s0 = initialChainState(q, true);
    expect(s0.steps.map((x) => x.status)).toEqual(['current', 'pending', 'pending', 'pending']);
    expect(s0.hint).toHaveLength(3);
    const prompt = chainPrompt(q, 0, s0.hint);
    expect(prompt).toMatchObject({ id: 'g:0', symbol: 'C', quality: 'major', inversion: 0 });
    const s1 = advanceChain(s0, [48, 60, 64, 67], null);
    expect(s1.current).toBe(1);
    expect(s1.steps[0]?.status).toBe('correct');
    expect(s1.steps[1]?.status).toBe('current');
    expect(s1.hint).toContain(67); // smoothest G after C E G keeps the G
    let s = s1;
    for (let i = 1; i < 4; i++) s = advanceChain(s, [], null);
    expect(s.complete).toBe(true);
    expect(s.hint).toEqual([]);
  });

  it('summarises smoothness', () => {
    const vl = gradeChainChord('G', [71, 74, 79], [72, 76, 79], 0).voiceLeading;
    const jumpy = gradeChainChord('G', [79, 83, 86], [60, 64, 67], 0).voiceLeading;
    if (!vl || !jumpy) throw new Error('missing grade');
    const sum = summarizeSequence(
      addVoiceLeading(addVoiceLeading(EMPTY_SEQUENCE_STATS, vl), jumpy),
    );
    expect(sum).toMatchObject({ changes: 2, smooth: 1, jumpy: 1, ok: 0 });
    expect(sum.keptRatio).toBe(0.5);
    expect(summarizeSequence(EMPTY_SEQUENCE_STATS)).toMatchObject({
      avgExtraMovement: null,
      keptRatio: null,
    });
  });
});
