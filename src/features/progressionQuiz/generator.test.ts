import { KEY_NAMES, progressions, type Progression } from '@/content';
import { chordPitchClasses, mod12, pitchClass, progressionInKey } from '@/engine';
import type { ProgressionQuizConfig } from './contract';
import {
  buildOptions,
  defaultProgressionQuizConfig,
  isCorrectChoice,
  isCorrectPlayedChord,
  isPlayGradable,
  isValidQuizConfig,
  nextQuizPrompt,
  QUIZABLE_PROGRESSIONS,
  quizPool,
} from './generator';
import { voiceQuizProgression } from './voicing';

const byId = (id: string): Progression => {
  const p = progressions.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};

const CONFIG: ProgressionQuizConfig = defaultProgressionQuizConfig();

describe('progression quiz generator', () => {
  it('default pool = every quizable MAJOR progression; non-quizable ids are ignored', () => {
    const majors = QUIZABLE_PROGRESSIONS.filter((p) => p.mode !== 'minor');
    expect(quizPool(CONFIG).map((p) => p.id)).toEqual(majors.map((p) => p.id));
    expect(quizPool({ ...CONFIG, modes: ['major', 'minor'] }).map((p) => p.id)).toEqual(
      QUIZABLE_PROGRESSIONS.map((p) => p.id),
    );
    expect(QUIZABLE_PROGRESSIONS.every((p) => p.quizable)).toBe(true);
    expect(quizPool({ progressionIds: ['p-canon', 'p-1-5-6-4'] }).map((p) => p.id)).toEqual([
      'p-1-5-6-4',
    ]);
    expect(quizPool({ progressionIds: [] })).toHaveLength(majors.length);
    expect(isValidQuizConfig({ ...CONFIG, progressionIds: ['p-canon', 'p-1-5-6-4'] })).toBe(false);
    expect(isValidQuizConfig({ ...CONFIG, keys: [] })).toBe(false);
    expect(nextQuizPrompt({ ...CONFIG, keys: [] })).toBeNull();
  });

  it('options: unique, contain the correct one, prefer the same length', () => {
    const pool = quizPool(CONFIG);
    for (const correct of pool) {
      for (let i = 0; i < 20; i++) {
        const { options, correctIndex } = buildOptions(correct, pool, 4, Math.random);
        expect(options).toHaveLength(4);
        expect(options[correctIndex]?.id).toBe(correct.id);
        expect(new Set(options.map((o) => o.id)).size).toBe(4);
        expect(new Set(options.map((o) => o.label)).size).toBe(4);
        const sameLen = pool.filter(
          (p) => p.id !== correct.id && p.degrees.length === correct.degrees.length,
        ).length;
        const lens = options
          .filter((o) => o.id !== correct.id)
          .map((o) => byId(o.id).degrees.length);
        const matching = lens.filter((l) => l === correct.degrees.length).length;
        expect(matching).toBe(Math.min(3, sameLen));
      }
    }
  });

  it('options are capped by the pool and the correct index is spread', () => {
    const pool = [byId('p-1-5-6-4'), byId('p-6-4-1-5')];
    const r = buildOptions(pool[0] as Progression, pool, 4, () => 0.99);
    expect(r.options.map((o) => o.id).sort()).toEqual(['p-1-5-6-4', 'p-6-4-1-5']);
    expect(r.correctIndex).toBe(1);
    expect(buildOptions(pool[0] as Progression, pool, 4, () => 0).correctIndex).toBe(0);
    const one = buildOptions(pool[0] as Progression, pool, 1);
    expect(one).toEqual({
      options: [expect.objectContaining({ id: 'p-1-5-6-4' })],
      correctIndex: 0,
    });
  });

  it('prompts realise the progression in a key from the pool, never repeating key/progression', () => {
    let prev = null;
    for (let i = 0; i < 100; i++) {
      const p = nextQuizPrompt(CONFIG, Math.random, prev);
      expect(p).not.toBeNull();
      if (!p) return;
      const prog = byId(p.progressionId);
      expect(p.degrees).toEqual(prog.degrees);
      expect(p.chords).toHaveLength(prog.degrees.length);
      expect(p.options[p.correctIndex]?.id).toBe(p.progressionId);
      expect(p.voicings).toHaveLength(p.chords.length);
      expect(p.bassLine).toHaveLength(p.chords.length);
      if (prev) {
        expect(p.progressionId).not.toBe(prev.progressionId);
        expect(pitchClass(p.key.tonic)).not.toBe(pitchClass(prev.key.tonic));
      }
      prev = p;
    }
  });

  it('1–5–6–4 in Eb', () => {
    const p = nextQuizPrompt(
      { ...CONFIG, progressionIds: ['p-1-5-6-4', 'p-6-4-1-5'], keys: ['Eb'] },
      () => 0,
    );
    expect(p).toMatchObject({
      progressionId: 'p-1-5-6-4',
      keyDisplay: 'E♭',
      chords: ['Eb', 'Bb', 'Cm', 'Ab'],
      chordsDisplay: ['E♭', 'B♭', 'Cm', 'A♭'],
    });
  });

  it('voicings: every quizable progression, every key — chord tones around C4 + bass', () => {
    for (const prog of QUIZABLE_PROGRESSIONS) {
      for (const k of KEY_NAMES) {
        const chords = progressionInKey(prog.degrees, { tonic: k, mode: 'major' });
        const { voicings, bassLine } = voiceQuizProgression(chords, { bass: true });
        chords.forEach((symbol, i) => {
          const notes = voicings[i] ?? [];
          const bass = bassLine[i] ?? 0;
          expect(notes[0]).toBe(bass);
          const upper = notes.slice(1);
          expect(Math.min(...upper) - bass).toBeGreaterThanOrEqual(12);
          expect(Math.min(...upper)).toBeGreaterThanOrEqual(55);
          expect(Math.max(...upper)).toBeLessThanOrEqual(84);
          expect(new Set(upper.map(mod12))).toEqual(new Set(chordPitchClasses(symbol)));
          expect(isCorrectPlayedChord(upper, symbol)).toBe(true);
        });
      }
    }
  });

  it('voicing without bass still exposes the bass line (slash bass included)', () => {
    const v = voiceQuizProgression(['C', 'G/B', 'Am'], { bass: false });
    expect(v.voicings.map((n) => new Set(n.map(mod12)))).toEqual([
      new Set([0, 4, 7]),
      new Set([7, 11, 2]),
      new Set([9, 0, 4]),
    ]);
    expect(v.bassLine.map(mod12)).toEqual([0, 11, 9]);
    expect(Math.max(...v.bassLine)).toBeLessThan(55);
  });

  it('grades choices and played chords (any inversion)', () => {
    expect(isCorrectChoice({ correctIndex: 2 }, 2)).toBe(true);
    expect(isCorrectChoice({ correctIndex: 2 }, 1)).toBe(false);
    expect(isCorrectPlayedChord([64, 67, 72], 'C')).toBe(true); // 1st inversion
    expect(isCorrectPlayedChord([36, 55, 64, 72], 'C')).toBe(true); // spread + doubled
    expect(isCorrectPlayedChord([60, 63, 67], 'C')).toBe(false); // Cm
    expect(isCorrectPlayedChord([55, 60, 64, 69], 'Am')).toBe(false); // Am7 is not Am
    expect(isCorrectPlayedChord([62, 65, 72], 'Dm7')).toBe(true); // 5th omitted
    expect(isCorrectPlayedChord([57, 60, 64], 'Am/G')).toBe(true); // slash bass optional
    expect(isCorrectPlayedChord([43, 57, 60, 64], 'Am/G')).toBe(true);
    expect(isCorrectPlayedChord([], 'C')).toBe(false);
    expect(isPlayGradable([60, 72])).toBe(false);
    expect(isPlayGradable([60, 64, 67])).toBe(true);
  });
});
