import {
  BEATS_PER_BAR,
  durationsToOnsets,
  generateRhythm,
  getRhythmLevel,
  gradeRhythm,
  PHRASE_BEATS,
  RHYTHM_LEVELS,
  type RhythmLevelId,
} from './rhythm';
import * as engine from './index';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const close = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

/** True when `cell` occurs in `durs` starting on a whole beat. */
function hasCell(durs: readonly number[], cell: readonly number[]): boolean {
  const on = durationsToOnsets(durs);
  for (let i = 0; i + cell.length <= durs.length; i++) {
    if (!close((on[i] ?? 0) % 1, 0)) continue;
    if (cell.every((c, k) => close(durs[i + k] ?? -1, c))) return true;
  }
  return false;
}

const ALLOWED: Record<RhythmLevelId, number[]> = {
  r1: [1, 2],
  r2: [1, 2, 0.5],
  r3: [1, 2, 0.5, 1.5],
  r4: [1, 2, 0.5, 1.5],
  r5: [1, 2, 0.5, 1.5, 1 / 3],
};

describe('RHYTHM_LEVELS', () => {
  it('has r1..r5 with whole-beat cells', () => {
    expect(RHYTHM_LEVELS.map((l) => l.id)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    for (const l of RHYTHM_LEVELS) {
      for (const c of l.cells) expect(Number.isInteger(Math.round(sum(c) * 1e9) / 1e9)).toBe(true);
      if (l.signature) expect(l.cells).toContain(l.signature);
    }
    expect(getRhythmLevel('r4').signature).toEqual([0.5, 1, 0.5]);
    expect(() => getRhythmLevel('r9')).toThrow();
    expect(PHRASE_BEATS).toBe(2 * BEATS_PER_BAR);
  });
});

describe('generateRhythm', () => {
  for (const level of RHYTHM_LEVELS) {
    it(`${level.id}: valid two-bar phrases for 3..10 notes`, () => {
      const rng = seeded(level.id.charCodeAt(1) * 31);
      let withSignature = 0;
      let total = 0;
      for (let notes = 3; notes <= 10; notes++) {
        for (let k = 0; k < 25; k++) {
          let durs: number[];
          try {
            durs = generateRhythm(level.id, 8, rng, { notes });
          } catch {
            // Only r1 cannot fit 9+ notes (no eighths).
            expect(level.id === 'r1' && notes > 8).toBe(true);
            continue;
          }
          total++;
          expect(durs).toHaveLength(notes);
          expect(sum(durs)).toBeCloseTo(8, 9);
          const on = durationsToOnsets(durs);
          const last = durs[durs.length - 1] ?? 0;
          const lastOn = on[on.length - 1] ?? 0;
          expect(lastOn).toBeGreaterThanOrEqual(4);
          expect(last).toBeGreaterThanOrEqual(1);
          // No note except the final one crosses the bar line at beat 4.
          durs.slice(0, -1).forEach((d, i) => {
            const o = on[i] ?? 0;
            expect(o < 4 && o + d > 4 + 1e-9).toBe(false);
            expect(ALLOWED[level.id].some((a) => close(a, d))).toBe(true);
          });
          if (level.signature && hasCell(durs.slice(0, -1), level.signature)) withSignature++;
        }
      }
      if (level.signature) expect(withSignature / total).toBeGreaterThan(0.6);
    });
  }

  it('r4 contains syncopation and r5 triplets when the note count allows', () => {
    for (let s = 0; s < 20; s++) {
      expect(hasCell(generateRhythm('r4', 8, seeded(s), { notes: 6 }), [0.5, 1, 0.5])).toBe(true);
      expect(hasCell(generateRhythm('r5', 8, seeded(s), { notes: 6 }), [1 / 3, 1 / 3, 1 / 3])).toBe(
        true,
      );
    }
  });

  it('works without a note count and with default arguments', () => {
    const d = generateRhythm('r2', 8, seeded(5));
    expect(sum(d)).toBeCloseTo(8, 9);
    expect(sum(generateRhythm('r1'))).toBeCloseTo(PHRASE_BEATS, 9);
    expect(sum(generateRhythm('r3', 4, seeded(1)))).toBeCloseTo(4, 9);
    expect(sum(generateRhythm('r2', 6, seeded(2)))).toBeCloseTo(6, 9);
  });

  it('is deterministic and validates input', () => {
    expect(generateRhythm('r4', 8, seeded(9), { notes: 7 })).toEqual(
      generateRhythm('r4', 8, seeded(9), { notes: 7 }),
    );
    expect(() => generateRhythm('r1', 0)).toThrow();
    expect(() => generateRhythm('r1', 2.5)).toThrow();
    expect(() => generateRhythm('r1', 8, seeded(1), { notes: 20 })).toThrow(/20 notes/);
    expect(() => generateRhythm('r1', 8, seeded(1), { notes: 0 })).toThrow();
    expect(() => generateRhythm('x' as RhythmLevelId)).toThrow();
  });

  it('falls back when the signature cannot fit (3 notes at r5)', () => {
    const d = generateRhythm('r5', 8, seeded(3), { notes: 3 });
    expect(d).toHaveLength(3);
    expect(d.some((x) => close(x, 1 / 3))).toBe(false);
  });
});

describe('durationsToOnsets', () => {
  it('accumulates durations', () => {
    expect(durationsToOnsets([1, 0.5, 0.5, 2])).toEqual([0, 1, 1.5, 2]);
    const t = durationsToOnsets([1 / 3, 1 / 3, 1 / 3, 1]);
    expect(t[3]).toBe(1);
    expect(t[1]).toBeCloseTo(1 / 3, 9);
    expect(durationsToOnsets([])).toEqual([]);
  });
});

describe('gradeRhythm', () => {
  const target = [0, 1, 1.5, 2, 3, 4, 4.5, 5]; // in beats
  const play = (bpm: number, start = 1000, jitter: number[] = []): number[] =>
    target.map((b, i) => start + (b + (jitter[i] ?? 0)) * (60000 / bpm));

  it('accepts a perfect performance at the playback tempo', () => {
    const g = gradeRhythm(target, play(100), { tempoBpm: 100 });
    expect(g.correct).toBe(true);
    expect(g.accuracy).toBe(1);
    expect(g.tempoBpm).toBeCloseTo(100, 6);
    for (const d of g.deviations) expect(Math.abs(d ?? 1)).toBeLessThan(1e-6);
  });

  it('accepts uniformly faster/slower playing within ±25 %', () => {
    expect(gradeRhythm(target, play(120), { tempoBpm: 100 }).correct).toBe(true);
    expect(gradeRhythm(target, play(80), { tempoBpm: 100 }).tempoBpm).toBeCloseTo(80, 6);
    // Without a reference tempo any steady tempo is fine.
    expect(gradeRhythm(target, play(200)).correct).toBe(true);
  });

  it('rejects a tempo far outside the range (clamped fit)', () => {
    const g = gradeRhythm(target, play(160), { tempoBpm: 100 });
    expect(g.correct).toBe(false);
    expect(g.tempoBpm).toBeCloseTo(125, 6);
  });

  it('tolerates small jitter and flags early / late notes', () => {
    const small = gradeRhythm(target, play(90, 0, [0, 0.05, -0.08, 0.03, 0, -0.05, 0.06, 0]));
    expect(small.correct).toBe(true);
    const g = gradeRhythm(target, play(90, 0, [0, 0, 0.3, 0, 0, -0.25, 0, 0]), { tempoBpm: 90 });
    expect(g.perNote).toEqual(['ok', 'ok', 'late', 'ok', 'ok', 'early', 'ok', 'ok']);
    expect(g.accuracy).toBeCloseTo(6 / 8, 9);
    expect(g.deviations[2]).toBeCloseTo(0.3, 6);
    expect(g.tempoBpm).toBeCloseTo(90, 6);
  });

  it('detects a straight-eighth vs dotted rhythm error (ratio, not tempo)', () => {
    // Target: dotted quarter + eighth; played: two even quarters.
    const t = [0, 1.5, 2, 3];
    const p = [0, 600, 1200, 1800];
    const g = gradeRhythm(t, p, { tempoBpm: 100 });
    expect(g.correct).toBe(false);
  });

  it('supports triplets', () => {
    const t = durationsToOnsets([1 / 3, 1 / 3, 1 / 3, 1, 1]);
    const p = t.map((b) => 200 + b * 500);
    expect(gradeRhythm(t, p, { tempoBpm: 120 }).correct).toBe(true);
    // Uneven "triplet" (2nd note ~0.27 beat late) is flagged.
    const g = gradeRhythm(t, [200, 500, 533, 700, 1200], { tempoBpm: 120 });
    expect(g.correct).toBe(false);
    expect(g.perNote.slice(0, 2)).toEqual(['ok', 'late']);
    // Known limit: sixteenths vs triplets differ by 1/12 beat, below the default tolerance.
    expect(gradeRhythm(t, [200, 325, 450, 700, 1200], { tempoBpm: 120 }).correct).toBe(true);
  });

  it('handles missing notes and degenerate input', () => {
    const g = gradeRhythm([0, 1, 2], [0, null, 1000]);
    expect(g.perNote).toEqual(['ok', 'missing', 'ok']);
    expect(g.deviations[1]).toBeNull();
    expect(gradeRhythm([0, 1, 2], [500]).perNote).toEqual(['ok', 'missing', 'missing']);
    expect(gradeRhythm([0, 1], [500], { tempoBpm: 60 }).tempoBpm).toBe(60);
    expect(gradeRhythm([0, 1], [500]).tempoBpm).toBe(120);
    const none = gradeRhythm([0, 1], []);
    expect(none.perNote).toEqual(['missing', 'missing']);
    expect(none.tempoBpm).toBeNull();
    expect(none.accuracy).toBe(0);
    expect(gradeRhythm([], [])).toMatchObject({ accuracy: 1, correct: true, perNote: [] });
    // Played backwards: no positive tempo pair → nominal fallback, still graded.
    const back = gradeRhythm([0, 1, 2], [2000, 1000, 0], { tempoBpm: 60 });
    expect(back.perNote).toHaveLength(3);
    expect(back.tempoBpm).toBe(60);
    expect(gradeRhythm([0, 0], [100, 100]).tempoBpm).toBe(120);
  });

  it('honours a custom tolerance', () => {
    const p = play(100, 0, [0, 0.1, 0, 0, 0, 0, 0, 0]);
    expect(gradeRhythm(target, p, { tempoBpm: 100 }).correct).toBe(true);
    expect(gradeRhythm(target, p, { tempoBpm: 100, tolerance: 0.05 }).perNote[1]).toBe('late');
  });

  it('is exported from the index', () => {
    expect(engine.RHYTHM_LEVELS).toHaveLength(5);
    expect(typeof engine.gradeRhythm).toBe('function');
    expect(typeof engine.generateRhythm).toBe('function');
  });
});
