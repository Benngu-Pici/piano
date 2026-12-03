import { mod12, pitchClass } from './notes';
import {
  degreeToStep,
  GAP_FILL_LEAP,
  generateMelody,
  getMelodyLevel,
  gradeMelody,
  MELODY_LEVELS,
  MELODY_RANGE,
  melodyToDegreeLabels,
  type DegreeToken,
  type GeneratedMelody,
  type MelodyLevel,
} from './melody';
import { gradeMelodyWithRhythm } from './melody';
import * as engine from './index';

/** Mulberry32 seeded PRNG. */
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

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

function tokenStep(t: DegreeToken): number {
  return t.octave * 7 + t.degree - 1;
}

function anchorOk(t: DegreeToken, anchor: MelodyLevel['endOn']): boolean {
  if (t.alter !== 0) return false;
  if (anchor === 'any') return true;
  if (anchor === 'tonic') return t.degree === 1;
  return t.degree === 1 || t.degree === 3 || t.degree === 5;
}

/** Asserts every documented constraint; returns a list of violations. */
function violations(level: MelodyLevel, mel: GeneratedMelody): string[] {
  const errs: string[] = [];
  const semis = mel.key.mode === 'minor' ? MINOR : MAJOR;
  const { degrees, midi } = mel;
  const [lo, hi] = level.length;
  if (degrees.length < lo || degrees.length > hi) errs.push(`length ${degrees.length}`);
  if (midi.length !== degrees.length) errs.push('midi length');
  const harmonic = level.minor === 'harmonic';
  if (level.minor !== undefined && level.minor !== false && mel.key.mode !== 'minor')
    errs.push('not minor');
  /** Harmonic minor's raised 7th is a skeleton note, not a chromatic passing tone. */
  const isLeading = (t: DegreeToken): boolean => harmonic && t.degree === 7 && t.alter === 1;
  const isPass = (t: DegreeToken): boolean => t.alter !== 0 && !isLeading(t);
  const tonicPc = pitchClass(mel.key.tonic);
  if (mod12(mel.tonicMidi) !== tonicPc) errs.push('tonic midi');

  degrees.forEach((t, i) => {
    const m = midi[i] ?? 0;
    if (m < MELODY_RANGE[0] || m > MELODY_RANGE[1]) errs.push(`range ${m}`);
    const expected = mel.tonicMidi + 12 * t.octave + (semis[t.degree - 1] ?? 0) + t.alter;
    if (expected !== m) errs.push(`midi mismatch at ${i}`);
    if (harmonic && t.degree === 7) {
      const nt = degrees[i + 1];
      const resolves = nt !== undefined && tokenStep(nt) === tokenStep(t) + 1 && nt.alter === 0;
      if (resolves !== (t.alter === 1)) errs.push(`leading tone rule at ${i}`);
    }
    if (isPass(t)) {
      if (!level.chromatic) errs.push('unexpected chromatic');
      const prev = midi[i - 1];
      const next = midi[i + 1];
      const pt = degrees[i - 1];
      const nt = degrees[i + 1];
      if (prev === undefined || next === undefined || !pt || !nt) {
        errs.push('passing tone at edge');
      } else {
        if (isPass(pt) || isPass(nt)) errs.push('adjacent chromatic');
        if (Math.abs(m - prev) !== 1 || Math.abs(next - m) !== 1) errs.push('not semitone pass');
        if (Math.sign(m - prev) !== Math.sign(next - m)) errs.push('pass changes direction');
      }
    }
  });
  if (level.chromatic && !degrees.some(isPass)) errs.push('no chromatic note');
  if (harmonic && !degrees.some(isLeading)) errs.push('no leading tone');

  const first = degrees[0];
  const last = degrees[degrees.length - 1];
  if (!first || !anchorOk(first, level.startOn)) errs.push('start');
  if (!last || !anchorOk(last, level.endOn)) errs.push('end');

  const allowed = new Set(level.degrees.map(degreeToStep));
  const skel = degrees.filter((t) => !isPass(t)).map(tokenStep);
  for (const s of skel) if (!allowed.has(s)) errs.push(`degree step ${s} not allowed`);
  let steps = 0;
  let maxLeap = 0;
  for (let i = 1; i < skel.length; i++) {
    const d = (skel[i] ?? 0) - (skel[i - 1] ?? 0);
    const a = Math.abs(d);
    maxLeap = Math.max(maxLeap, a);
    if (a === 0) errs.push('repeat');
    if (a > level.maxLeap) errs.push(`leap ${a}`);
    if (a === 1) steps++;
    const prev = i >= 2 ? (skel[i - 1] ?? 0) - (skel[i - 2] ?? 0) : 0;
    if (Math.abs(prev) >= GAP_FILL_LEAP && Math.sign(prev) === Math.sign(d)) errs.push('gap-fill');
  }
  if (skel.length > 1 && steps / (skel.length - 1) < level.stepwiseRatio - 1e-9) {
    errs.push(`stepwise ${steps}/${skel.length - 1}`);
  }
  if (level.requireLeap !== undefined && maxLeap < level.requireLeap) errs.push('no leap');
  if (level.requireBelowTonic === true && !skel.some((s) => s < 0)) errs.push('not below tonic');
  return errs;
}

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'Am', 'Em'];

describe('MELODY_LEVELS', () => {
  it('has levels m1..m8 plus m6h with sane config', () => {
    expect(MELODY_LEVELS.map((l) => l.id)).toEqual([
      'm1',
      'm2',
      'm3',
      'm4',
      'm5',
      'm6',
      'm7',
      'm8',
      'm6h',
    ]);
    for (const l of MELODY_LEVELS) {
      expect(l.length[0]).toBeLessThanOrEqual(l.length[1]);
      expect(l.stepwiseRatio).toBeGreaterThanOrEqual(0);
      expect(l.stepwiseRatio).toBeLessThanOrEqual(1);
    }
  });

  it('follows the curriculum', () => {
    expect(getMelodyLevel('m1')).toMatchObject({ length: [3, 3], maxLeap: 1, startOn: 'tonic' });
    expect(getMelodyLevel('m4').degrees).toEqual(expect.arrayContaining([-5, -6]));
    expect(getMelodyLevel('m5').maxLeap).toBe(4);
    expect(getMelodyLevel('m6').minor).toBe(true);
    expect(getMelodyLevel('m7').chromatic).toBe(true);
    const m8 = getMelodyLevel('m8').degrees.map(degreeToStep);
    expect(Math.max(...m8) - Math.min(...m8)).toBe(11); // a 12th = octave and a half
  });

  it('getMelodyLevel throws on unknown id', () => {
    expect(() => getMelodyLevel('m9')).toThrow();
  });
});

describe('degreeToStep', () => {
  it('maps the signed encoding', () => {
    expect(degreeToStep(1)).toBe(0);
    expect(degreeToStep(5)).toBe(4);
    expect(degreeToStep(8)).toBe(7);
    expect(degreeToStep(-5)).toBe(-3);
    expect(degreeToStep(-6)).toBe(-2);
    expect(degreeToStep(-7)).toBe(-1);
    expect(degreeToStep(-1)).toBe(-7);
  });
  it('rejects invalid values', () => {
    for (const d of [0, 15, -8, 1.5]) expect(() => degreeToStep(d)).toThrow();
  });
});

describe('generateMelody', () => {
  for (const level of MELODY_LEVELS) {
    it(`${level.id}: 200 melodies satisfy all constraints`, () => {
      const rng = seeded(level.id.charCodeAt(1) * 7919);
      for (let k = 0; k < 200; k++) {
        const key = KEYS[k % KEYS.length] ?? 'C';
        const mel = generateMelody(level, key, rng);
        const errs = violations(level, mel);
        if (errs.length > 0) {
          throw new Error(
            `${level.id} ${key} ${melodyToDegreeLabels(mel.degrees).join(' ')}: ${errs.join(', ')}`,
          );
        }
      }
    });
  }

  it('is deterministic with a seeded rng and varied across seeds', () => {
    const a = generateMelody('m5', 'Eb', seeded(42));
    const b = generateMelody('m5', 'Eb', seeded(42));
    expect(a).toEqual(b);
    const shapes = new Set<string>();
    for (let s = 0; s < 30; s++) {
      shapes.add(melodyToDegreeLabels(generateMelody('m5', 'C', seeded(s)).degrees).join(' '));
    }
    expect(shapes.size).toBeGreaterThan(10);
  });

  it('m1 only produces 1-2-3 or 1-2-1', () => {
    const rng = seeded(1);
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++)
      seen.add(melodyToDegreeLabels(generateMelody('m1', 'C', rng).degrees).join(' '));
    expect([...seen].sort()).toEqual(['1 2 1', '1 2 3']);
  });

  it('m6 forces minor on the given tonic and accepts minor keys', () => {
    expect(generateMelody('m6', 'C', seeded(3)).key).toEqual({ tonic: 'C', mode: 'minor' });
    expect(generateMelody('m3', 'Am', seeded(3)).key).toEqual({ tonic: 'A', mode: 'minor' });
  });

  it('places C major tonic around C4', () => {
    expect(generateMelody('m1', 'C', seeded(1)).midi).toEqual(expect.arrayContaining([60, 62]));
  });

  it('works with Math.random by default', () => {
    expect(generateMelody('m8', 'G').midi).toHaveLength(8);
  });

  it('throws for impossible or invalid custom levels', () => {
    const base: MelodyLevel = { ...getMelodyLevel('m1') };
    expect(() => generateMelody({ ...base, degrees: [] }, 'C')).toThrow();
    expect(() => generateMelody({ ...base, length: [4, 3] }, 'C')).toThrow();
    expect(() => generateMelody({ ...base, degrees: [1, 3], maxLeap: 1 }, 'C', seeded(1))).toThrow(
      /Cannot generate/,
    );
  });

  it('handles single-note levels and short chromatic levels', () => {
    const one = generateMelody(
      { ...getMelodyLevel('m1'), length: [1, 1], endOn: 'tonic' },
      'D',
      seeded(2),
    );
    expect(melodyToDegreeLabels(one.degrees)).toEqual(['1']);
    const short = generateMelody({ ...getMelodyLevel('m8'), length: [2, 2] }, 'C', seeded(2));
    expect(short.degrees.every((t) => t.alter === 0)).toBe(true);
  });

  it('falls back to the closest register when the pool cannot fit C3..G5', () => {
    const wide: MelodyLevel = {
      ...getMelodyLevel('m8'),
      degrees: [-1, 1, 14],
      maxLeap: 13,
      stepwiseRatio: 0,
      startOn: 'any',
      endOn: 'any',
      chromatic: false,
      length: [2, 2],
    };
    const mel = generateMelody(wide, 'C', seeded(5));
    expect(mel.midi).toHaveLength(2);
  });
});

describe('melodyToDegreeLabels', () => {
  it('formats octave and accidentals', () => {
    expect(
      melodyToDegreeLabels([
        { degree: 5, octave: -1, alter: 0 },
        { degree: 1, octave: 0, alter: 0 },
        { degree: 4, octave: 0, alter: 1 },
        { degree: 7, octave: -1, alter: -1 },
        { degree: 1, octave: 1, alter: 0 },
        { degree: 3, octave: 2, alter: 0 },
      ]),
    ).toEqual(['5↓', '1', '♯4', '♭7↓', '1↑', '3↑↑']);
  });
});

describe('gradeMelody', () => {
  const T = [60, 62, 64, 65, 67]; // C D E F G

  it('accepts an exact match', () => {
    expect(gradeMelody(T, T)).toEqual({
      correct: true,
      perNote: ['ok', 'ok', 'ok', 'ok', 'ok'],
      firstErrorIndex: -1,
      accuracy: 1,
    });
  });

  it('accepts the whole phrase in another octave by default', () => {
    expect(
      gradeMelody(
        T,
        T.map((n) => n + 12),
      ).correct,
    ).toBe(true);
    expect(
      gradeMelody(
        T,
        T.map((n) => n - 24),
      ).correct,
    ).toBe(true);
  });

  it('rejects other octaves when octaveAgnostic is false', () => {
    const g = gradeMelody(
      T,
      T.map((n) => n + 12),
      { octaveAgnostic: false },
    );
    expect(g.correct).toBe(false);
    expect(g.perNote).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'wrong']);
    expect(g.accuracy).toBe(0);
    expect(gradeMelody(T, T, { octaveAgnostic: false }).correct).toBe(true);
  });

  it('flags a note whose octave breaks the contour', () => {
    // C D E5? -> E an octave up still goes up: allowed. G below F breaks contour.
    expect(gradeMelody(T, [60, 62, 76, 77, 79]).correct).toBe(true);
    const g = gradeMelody(T, [60, 62, 64, 65, 55]);
    expect(g.perNote).toEqual(['ok', 'ok', 'ok', 'ok', 'wrong']);
    expect(g.firstErrorIndex).toBe(4);
    expect(g.accuracy).toBeCloseTo(0.8);
  });

  it('does not cascade after a misplaced note', () => {
    // D played an octave up: D5 up from C ok, E4 down from D5 wrong, F/G back on track.
    const g = gradeMelody(T, [60, 74, 64, 65, 67]);
    expect(g.perNote).toEqual(['ok', 'ok', 'wrong', 'ok', 'ok']);
  });

  it('checks repeated notes keep unison', () => {
    expect(gradeMelody([60, 60, 62], [60, 72, 74]).perNote).toEqual(['ok', 'wrong', 'ok']);
  });

  it('reports a wrong note', () => {
    const g = gradeMelody(T, [60, 62, 63, 65, 67]);
    expect(g.perNote).toEqual(['ok', 'ok', 'wrong', 'ok', 'ok']);
    expect(g.firstErrorIndex).toBe(2);
    expect(g.correct).toBe(false);
    expect(g.accuracy).toBeCloseTo(0.8);
  });

  it('reports a missing note', () => {
    const g = gradeMelody(T, [60, 62, 65, 67]);
    expect(g.perNote).toEqual(['ok', 'ok', 'missing', 'ok', 'ok']);
    expect(g.firstErrorIndex).toBe(2);
    expect(g.accuracy).toBeCloseTo(0.8);
  });

  it('reports an extra note', () => {
    const g = gradeMelody(T, [60, 62, 63, 64, 65, 67]);
    expect(g.perNote).toEqual(['ok', 'ok', 'extra', 'ok', 'ok', 'ok']);
    expect(g.firstErrorIndex).toBe(2);
    expect(g.accuracy).toBeCloseTo(5 / 6);
  });

  it('reports trailing missing / extra notes', () => {
    expect(gradeMelody(T, [60, 62, 64]).perNote).toEqual(['ok', 'ok', 'ok', 'missing', 'missing']);
    expect(gradeMelody([60, 62], [60, 62, 64]).perNote).toEqual(['ok', 'ok', 'extra']);
  });

  it('handles empty inputs', () => {
    expect(gradeMelody([], [])).toEqual({
      correct: true,
      perNote: [],
      firstErrorIndex: -1,
      accuracy: 1,
    });
    expect(gradeMelody(T, []).perNote).toEqual(Array(5).fill('missing'));
    expect(gradeMelody(T, []).accuracy).toBe(0);
    expect(gradeMelody([], [60])).toMatchObject({
      perNote: ['extra'],
      accuracy: 0,
      firstErrorIndex: 0,
    });
  });

  it('grades generated melodies against themselves', () => {
    const mel = generateMelody('m7', 'Bb', seeded(9));
    expect(
      gradeMelody(
        mel.midi,
        mel.midi.map((n) => n + 12),
      ).correct,
    ).toBe(true);
  });

  it('is exported from the engine index', () => {
    expect(typeof engine.generateMelody).toBe('function');
    expect(typeof engine.gradeMelody).toBe('function');
    expect(engine.MELODY_LEVELS).toHaveLength(9);
  });
});

describe('harmonic minor (m6h)', () => {
  it('raises 7 only when it resolves up to the tonic', () => {
    const rng = seeded(77);
    let raisedSeen = 0;
    for (let k = 0; k < 200; k++) {
      const mel = generateMelody('m6h', KEYS[k % KEYS.length] ?? 'C', rng);
      expect(mel.key.mode).toBe('minor');
      mel.degrees.forEach((t, i) => {
        if (t.alter === 1) {
          raisedSeen++;
          const next = mel.degrees[i + 1];
          expect(t.degree).toBe(7);
          expect(next?.degree).toBe(1);
          expect(mod12((mel.midi[i + 1] ?? 0) - (mel.midi[i] ?? 0))).toBe(1);
        }
      });
      expect(melodyToDegreeLabels(mel.degrees).some((l) => l.startsWith('♯7'))).toBe(true);
    }
    expect(raisedSeen).toBeGreaterThanOrEqual(200);
  });

  it("accepts minor: 'natural' as an alias of true and custom harmonic levels", () => {
    const natural: MelodyLevel = { ...getMelodyLevel('m6'), minor: 'natural' };
    const a = generateMelody(natural, 'D', seeded(4));
    const b = generateMelody('m6', 'D', seeded(4));
    expect(a).toEqual(b);
    const off: MelodyLevel = { ...getMelodyLevel('m6'), minor: false };
    expect(generateMelody(off, 'D', seeded(4)).key.mode).toBe('major');
    // Chromatic + harmonic: passing tones never touch a raised 7th.
    const both: MelodyLevel = { ...getMelodyLevel('m7'), minor: 'harmonic', id: 'm6h' };
    const rng = seeded(8);
    for (let k = 0; k < 100; k++) {
      const mel = generateMelody(both, 'A', rng);
      mel.degrees.forEach((t, i) => {
        if (t.alter === 1 && t.degree === 7 && mel.degrees[i + 1]?.degree === 1) {
          expect(mel.degrees[i - 1]?.alter ?? 0).toBe(0);
        }
      });
    }
    // No 7 → 1 possible in the pool: no requirement.
    const noSeven: MelodyLevel = { ...getMelodyLevel('m1'), minor: 'harmonic' };
    expect(generateMelody(noSeven, 'A', seeded(1)).degrees.every((t) => t.alter === 0)).toBe(true);
  });
});

describe('generateMelody with rhythm', () => {
  it('adds durations/onsets without changing pitches', () => {
    for (const r of ['r1', 'r2', 'r3', 'r4', 'r5'] as const) {
      for (const lvl of MELODY_LEVELS) {
        const plain = generateMelody(lvl, 'G', seeded(11));
        const mel = generateMelody(lvl, 'G', seeded(11), { rhythm: r });
        expect(mel.midi).toEqual(plain.midi);
        expect(mel.rhythm).toBe(r);
        expect(mel.durations).toHaveLength(mel.midi.length);
        expect(mel.onsets).toHaveLength(mel.midi.length);
        expect((mel.durations ?? []).reduce((a, b) => a + b, 0)).toBeCloseTo(8, 9);
        expect(mel.onsets?.[0]).toBe(0);
      }
    }
    expect(generateMelody('m1', 'C', seeded(1)).durations).toBeUndefined();
  });

  it('honours a custom phrase length', () => {
    const mel = generateMelody('m1', 'C', seeded(2), { rhythm: 'r1', beats: 4 });
    expect((mel.durations ?? []).reduce((a, b) => a + b, 0)).toBeCloseTo(4, 9);
  });
});

describe('gradeMelodyWithRhythm', () => {
  const target = { midi: [60, 62, 64, 65, 67], onsets: [0, 1, 1.5, 2, 4] };
  const at = (bpm: number, notes: number[], beats: number[]) =>
    notes.map((midi, i) => ({ midi, timeMs: 500 + (beats[i] ?? 0) * (60000 / bpm) }));

  it('accepts right notes in time (any tempo within range, any octave)', () => {
    const g = gradeMelodyWithRhythm(target, at(90, target.midi, target.onsets), { tempoBpm: 100 });
    expect(g.correct).toBe(true);
    expect(g.accuracy).toBe(1);
    const up = at(100, target.midi.map((m) => m + 12), target.onsets);
    expect(gradeMelodyWithRhythm(target, up).correct).toBe(true);
  });

  it('sorts played notes by time', () => {
    const played = at(100, target.midi, target.onsets).reverse();
    expect(gradeMelodyWithRhythm(target, played).correct).toBe(true);
  });

  it('separates pitch and rhythm errors', () => {
    const late = at(100, target.midi, [0, 1, 1.9, 2.4, 4.4]);
    const g = gradeMelodyWithRhythm(target, late, { tempoBpm: 100 });
    expect(g.pitch.correct).toBe(true);
    expect(g.rhythm.correct).toBe(false);
    expect(g.correct).toBe(false);
    expect(g.accuracy).toBeLessThan(1);

    const wrong = at(100, [60, 61, 64, 65, 67], target.onsets);
    const w = gradeMelodyWithRhythm(target, wrong);
    expect(w.pitch.perNote).toEqual(['ok', 'wrong', 'ok', 'ok', 'ok']);
    expect(w.rhythm.perNote).toEqual(['ok', 'missing', 'ok', 'ok', 'ok']);
    expect(w.accuracy).toBeCloseTo(4 / 5, 9);

    const extra = at(100, [60, 62, 63, 64, 65, 67], [0, 1, 1.25, 1.5, 2, 4]);
    const e = gradeMelodyWithRhythm(target, extra);
    expect(e.pitch.perNote).toContain('extra');
    expect(e.rhythm.correct).toBe(true);
    expect(e.accuracy).toBeCloseTo(5 / 6, 9);
  });

  it('works with a generated melody and validates onsets', () => {
    const mel = generateMelody('m3', 'F', seeded(5), { rhythm: 'r4' });
    const played = mel.midi.map((midi, i) => ({ midi, timeMs: (mel.onsets?.[i] ?? 0) * 600 }));
    expect(gradeMelodyWithRhythm(mel, played).correct).toBe(true);
    expect(() => gradeMelodyWithRhythm({ midi: [60] }, [])).toThrow();
    expect(() => gradeMelodyWithRhythm({ midi: [60], onsets: [0, 1] }, [])).toThrow();
    expect(gradeMelodyWithRhythm({ midi: [], onsets: [] }, []).accuracy).toBe(1);
    expect(typeof engine.gradeMelodyWithRhythm).toBe('function');
  });
});
