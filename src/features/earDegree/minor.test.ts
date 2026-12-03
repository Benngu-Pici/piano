import { pitchClass, scaleDegreeOf, type Key } from '@/engine';
import { minorCadenceVoicings } from './audio';
import type { EarDegreeConfig } from './contract';
import {
  answerFromButton,
  answerFromMidi,
  buildTarget,
  cadenceChords,
  defaultEarDegreeConfig,
  earKey,
  isCorrectAnswer,
  nextEarPrompt,
} from './generator';

const Am: Key = { tonic: 'A', mode: 'minor' };

const minorConfig = (extra: Partial<EarDegreeConfig> = {}): EarDegreeConfig => ({
  ...defaultEarDegreeConfig('note'),
  keys: ['A', 'E', 'D'],
  mode: 'minor',
  ...extra,
});

describe('ear degree in minor keys (T-125)', () => {
  it('uses the pool tonics as minor keys with the minor cadence', () => {
    const p = nextEarPrompt(minorConfig(), 0, () => 0);
    expect(p?.key).toEqual({ tonic: 'A', mode: 'minor' });
    expect(p?.mode).toBe('minor');
    expect(p?.keyDisplay).toBe('Am');
    expect(p?.cadence).toEqual(['Am', 'Dm', 'E7', 'Am']);
    expect(cadenceChords({ tonic: 'C', mode: 'major' })).toEqual(['C', 'F', 'G', 'C']);
    expect(earKey('Db', 'minor')).toEqual({ tonic: 'C#', mode: 'minor' });
  });

  it('numbers targets from the minor tonic (natural minor)', () => {
    const cfg = minorConfig();
    let prev = null;
    for (let i = 0; i < 100; i++) {
      const p = nextEarPrompt(cfg, i, Math.random, prev);
      if (!p) throw new Error('no prompt');
      const d = scaleDegreeOf(p.targetMidi[0] ?? 0, p.key);
      expect(d).toMatchObject({ degree: p.degree, alter: 0 });
      prev = p;
    }
    // A minor: C is degree 3, G is degree 7
    expect(answerFromMidi(60, Am)).toMatchObject({ degree: 3, alter: 0 });
    expect(answerFromMidi(67, Am)).toMatchObject({ degree: 7, alter: 0 });
  });

  it('harmonic minor: degree 7 is the leading tone ♯7', () => {
    const t = buildTarget(Am, 7, 'note', { low: 60, high: 79 }, () => 0, 'harmonic');
    expect(pitchClass('G#')).toBe((t.targetMidi[0] ?? 0) % 12);
    const p = nextEarPrompt(
      minorConfig({ keys: ['A'], minorScale: 'harmonic', degrees: [7, 1] }),
      0,
      () => 0,
    );
    if (!p) throw new Error('no prompt');
    expect(p.degree).toBe(7);
    expect(p.degreeLabel).toBe('♯7');
    expect(p.targetMidi[0]! % 12).toBe(8); // G♯
    // MIDI G♯ correct, G♮ wrong; button "7" means ♯7
    expect(isCorrectAnswer(p, answerFromMidi(68, p.key, 'harmonic')!)).toBe(true);
    expect(isCorrectAnswer(p, answerFromMidi(67, p.key, 'harmonic')!)).toBe(false);
    expect(isCorrectAnswer(p, answerFromButton(7, p.key, 'harmonic'))).toBe(true);
    // chord level: V is major in harmonic minor, minor in natural minor
    expect(
      buildTarget(Am, 5, 'chord', { low: 48, high: 60 }, () => 0, 'harmonic').targetLabel,
    ).toBe('E');
    expect(buildTarget(Am, 5, 'chord', { low: 48, high: 60 }, () => 0).targetLabel).toBe('Em');
    expect(buildTarget(Am, 3, 'chord', { low: 48, high: 60 }, () => 0).targetLabel).toBe('C');
  });

  it('minor cadence voicings: 4 chords with the leading tone in V7', () => {
    const v = minorCadenceVoicings(Am);
    expect(v).toHaveLength(4);
    expect(v[2]?.some((n) => n % 12 === 8)).toBe(true); // G♯ in E7
  });
});
