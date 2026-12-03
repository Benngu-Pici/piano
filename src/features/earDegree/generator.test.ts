import { pitchClass, scaleDegreeOf, type Key } from '@/engine';
import type { EarDegreeConfig } from './contract';
import {
  answerFromMidi,
  buildTarget,
  defaultEarDegreeConfig,
  isCorrectAnswer,
  nextEarPrompt,
  placeDegree,
  rangeOf,
} from './generator';

const C: Key = { tonic: 'C', mode: 'major' };
const Eb: Key = { tonic: 'Eb', mode: 'major' };
const seq = (...v: number[]) => {
  let i = 0;
  return () => v[i++ % v.length] ?? 0;
};

describe('ear degree generator', () => {
  it('places degrees inside the range (any fitting octave)', () => {
    expect(placeDegree(C, 5, { low: 60, high: 79 }, seq(0))).toBe(67);
    expect(placeDegree(C, 5, { low: 60, high: 79 }, seq(0.99))).toBe(79);
    expect(placeDegree(Eb, 1, { low: 60, high: 72 }, seq(0))).toBe(63);
    // no fit → octave nearest the centre
    expect(placeDegree(C, 4, { low: 60, high: 62 }, seq(0))).toBe(65);
  });

  it('builds note / bass / chord targets', () => {
    expect(buildTarget(Eb, 3, 'note', { low: 60, high: 72 }, seq(0))).toEqual({
      targetMidi: [67],
      targetLabel: 'G4',
    });
    const bass = buildTarget(C, 4, 'bass', rangeOf({ level: 'bass' }), seq(0));
    expect(bass.targetMidi[0]).toBe(41);
    expect(buildTarget(C, 2, 'chord', { low: 48, high: 60 }, seq(0))).toEqual({
      targetMidi: [50, 53, 57],
      targetLabel: 'Dm',
    });
    expect(buildTarget(Eb, 7, 'chord', { low: 48, high: 60 }, seq(0))).toMatchObject({
      targetMidi: [50, 53, 56],
      targetLabel: 'Ddim',
    });
  });

  it('every target note is the asked degree of the key, in range', () => {
    const cfg = defaultEarDegreeConfig('note');
    let prev = null;
    for (let i = 0; i < 200; i++) {
      const p = nextEarPrompt(cfg, i, Math.random, prev);
      expect(p).not.toBeNull();
      if (!p) return;
      const [n] = p.targetMidi;
      expect(n).toBeGreaterThanOrEqual(60);
      expect(n).toBeLessThanOrEqual(79);
      expect(scaleDegreeOf(n ?? 0, p.key)).toMatchObject({ degree: p.degree, alter: 0 });
      expect(p.answerDegree).toBe(p.degree);
      if (prev) {
        // key changes every question (pool of 12) and the degree never repeats
        expect(pitchClass(p.key.tonic)).not.toBe(pitchClass(prev.key.tonic));
        expect(p.keyChanged).toBe(true);
        expect(p.degree).not.toBe(prev.degree);
      }
      prev = p;
    }
  });

  it('keeps the key for changeKeyEvery questions and honours the degree pool', () => {
    const cfg: EarDegreeConfig = {
      ...defaultEarDegreeConfig('chord'),
      degrees: [1, 4, 5],
      changeKeyEvery: 3,
    };
    const p0 = nextEarPrompt(cfg, 0, Math.random, null);
    const p1 = nextEarPrompt(cfg, 1, Math.random, p0);
    const p2 = nextEarPrompt(cfg, 2, Math.random, p1);
    const p3 = nextEarPrompt(cfg, 3, Math.random, p2);
    expect(p0?.keyChanged).toBe(true);
    expect(p1?.key).toEqual(p0?.key);
    expect(p1?.keyChanged).toBe(false);
    expect(p2?.key).toEqual(p0?.key);
    expect(p3?.key).not.toEqual(p0?.key);
    for (const p of [p0, p1, p2, p3]) expect([1, 4, 5]).toContain(p?.degree);
    expect(p0?.targetMidi).toHaveLength(3);
  });

  it('single key / single degree pools still work; empty pools give null', () => {
    const cfg: EarDegreeConfig = { ...defaultEarDegreeConfig(), keys: ['G'], degrees: [6] };
    const p = nextEarPrompt(cfg, 0, Math.random, null);
    expect(p).toMatchObject({ keyDisplay: 'G', degree: 6 });
    expect(nextEarPrompt(cfg, 1, Math.random, p)).toMatchObject({ keyDisplay: 'G', degree: 6 });
    expect(nextEarPrompt({ ...cfg, keys: [] }, 0)).toBeNull();
    expect(nextEarPrompt({ ...cfg, degrees: [] }, 0)).toBeNull();
  });

  it('evaluates answers from MIDI in any octave', () => {
    const prompt = { answerDegree: 3 as const };
    expect(answerFromMidi(43, Eb)).toEqual({ degree: 3, alter: 0, label: '3' }); // G2 in Eb
    expect(
      isCorrectAnswer(prompt, answerFromMidi(91, Eb) ?? { degree: 1, alter: 0, label: '' }),
    ).toBe(true);
    const flat3 = answerFromMidi(66, Eb); // Gb = b3
    expect(flat3).toEqual({ degree: 3, alter: -1, label: 'b3' });
    expect(isCorrectAnswer(prompt, flat3 ?? { degree: 3, alter: 0, label: '' })).toBe(false);
    expect(isCorrectAnswer(prompt, { degree: 3, alter: 0, label: '3' })).toBe(true);
    expect(isCorrectAnswer(prompt, { degree: 2, alter: 0, label: '2' })).toBe(false);
  });
});
