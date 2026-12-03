import type { ChordDrillConfig } from './contract';
import {
  buildPrompt,
  defaultChordDrillConfig,
  drillCombos,
  inversionsFor,
  nextPrompt,
} from './generator';
import { gradeChord, isGradable } from './grading';

const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
};

describe('chord drill generator', () => {
  it('filters inversions per quality', () => {
    expect(inversionsFor('major', [0, 1, 2, 3])).toEqual([0, 1, 2]);
    expect(inversionsFor('m7', [3])).toEqual([3]);
    expect(inversionsFor('sus4', [1, 2])).toEqual([0]);
    expect(inversionsFor('add9', [0, 1, 2, 3])).toEqual([0]);
    expect(inversionsFor('minor', [3])).toEqual([0]);
  });

  it('enumerates combos', () => {
    const c: ChordDrillConfig = {
      keys: ['C', 'Eb'],
      qualities: ['major', '7'],
      inversions: [0, 3],
    };
    // major: [0] (3 not allowed) ; 7: [0, 3]
    expect(drillCombos(c)).toHaveLength(2 * (1 + 2));
    expect(drillCombos({ ...c, keys: [] })).toEqual([]);
    expect(drillCombos({ ...c, inversions: [] })).toEqual([]);
    expect(nextPrompt({ ...c, qualities: [] })).toBeNull();
  });

  it('builds a pretty prompt with a playable reference voicing', () => {
    const p = buildPrompt({ root: 'Eb', quality: 'minor', inversion: 1 }, 'x');
    expect(p).toMatchObject({
      id: 'x',
      symbol: 'Ebm',
      display: 'E♭m',
      inversionLabel: 'đảo 1',
      fullLabel: 'E♭m – đảo 1',
    });
    expect(p.targetMidi).toEqual([54, 58, 63]); // Gb3 Bb3 Eb4
    expect(p.noteNames).toEqual(['G♭', 'B♭', 'E♭']);
    expect(gradeChord(p, p.targetMidi, 0).status).toBe('correct');

    for (const root of ['C', 'F#', 'B'] as const) {
      const q = buildPrompt({ root, quality: '7', inversion: 3 }, 'y');
      expect(Math.min(...q.targetMidi)).toBeLessThanOrEqual(62);
      expect(Math.min(...q.targetMidi)).toBeGreaterThanOrEqual(50);
      expect(gradeChord(q, q.targetMidi, 0).status).toBe('correct');
    }
    expect(buildPrompt({ root: 'A', quality: 'major', inversion: 0 }, 'z').fullLabel).toBe('A');
  });

  it('never repeats the previous chord when alternatives exist', () => {
    const c = defaultChordDrillConfig();
    let prev = nextPrompt(c, Math.random);
    for (let i = 0; i < 300; i++) {
      const p = nextPrompt(c, Math.random, prev);
      expect(p).not.toBeNull();
      expect(p?.symbol).not.toBe(prev?.symbol);
      prev = p;
    }
  });

  it('falls back to another inversion, then to the same chord', () => {
    const one: ChordDrillConfig = { keys: ['C'], qualities: ['major'], inversions: [0, 1] };
    const first = nextPrompt(one, seq(0));
    expect(first).toMatchObject({ symbol: 'C', inversion: 0 });
    expect(nextPrompt(one, seq(0), first)).toMatchObject({ symbol: 'C', inversion: 1 });
    const single: ChordDrillConfig = { keys: ['C'], qualities: ['major'], inversions: [0] };
    expect(nextPrompt(single, seq(0.99), first)).toMatchObject({ symbol: 'C', inversion: 0 });
  });

  it('uses the rng and gives unique ids', () => {
    const c: ChordDrillConfig = { keys: ['C', 'D', 'E'], qualities: ['major'], inversions: [0] };
    expect(nextPrompt(c, seq(0))?.root).toBe('C');
    expect(nextPrompt(c, seq(0.5))?.root).toBe('D');
    expect(nextPrompt(c, seq(0.999))?.root).toBe('E');
    expect(nextPrompt(c, seq(0))?.id).not.toBe(nextPrompt(c, seq(0))?.id);
  });

  it('default config uses preferred keys', () => {
    expect(defaultChordDrillConfig(['G', 'D']).keys).toEqual(['G', 'D']);
    expect(defaultChordDrillConfig().keys).toHaveLength(12);
  });
});

describe('gradeChord', () => {
  const p = buildPrompt({ root: 'C', quality: 'major', inversion: 1 }, 'c1');

  it('accepts any octave spread with the right bass', () => {
    expect(gradeChord(p, [52, 60, 67, 72], 10)).toMatchObject({ status: 'correct', reason: 'ok' });
  });

  it('explains wrong answers with spelled names', () => {
    expect(gradeChord(p, [48, 52, 55], 0)).toMatchObject({
      status: 'wrong',
      reason: 'wrong-inversion',
      playedNames: ['C', 'E', 'G'],
    });
    expect(gradeChord(p, [52, 60], 0)).toMatchObject({
      reason: 'missing-notes',
      missingNames: ['G'],
    });
    expect(gradeChord(p, [52, 55, 60, 63], 0)).toMatchObject({
      reason: 'extra-notes',
      extraNames: ['E♭'],
    });
  });

  it('ignores single stray notes', () => {
    expect(isGradable([60])).toBe(false);
    expect(isGradable([60, 72])).toBe(false);
    expect(isGradable([60, 64])).toBe(true);
  });
});
