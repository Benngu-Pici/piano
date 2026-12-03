import { cadenceVoicings, parseTonicPc } from '../cadence';

describe('parseTonicPc', () => {
  it.each([
    ['C', 0],
    ['c#', 1],
    ['Db', 1],
    ['Eb', 3],
    ['E♭', 3],
    ['F#', 6],
    ['Bb', 10],
    ['Cb', 11],
    ['B#', 0],
    ['Fx', 7],
  ])('%s → %i', (name, pc) => expect(parseTonicPc(name)).toBe(pc));
  it('rejects junk', () => {
    expect(parseTonicPc('H')).toBeNull();
    expect(parseTonicPc('')).toBeNull();
  });
});

describe('cadenceVoicings', () => {
  it('C major: I–IV–V–I with smooth voice leading around C4', () => {
    expect(cadenceVoicings(0)).toEqual([
      [48, 60, 64, 67],
      [41, 60, 65, 69],
      [43, 59, 62, 67],
      [48, 60, 64, 67],
    ]);
  });

  it('A minor uses harmonic-minor V (G#)', () => {
    const v = cadenceVoicings(9, 'minor');
    expect(v[2]?.map((n) => n % 12)).toContain(8); // G#
    expect(v[0]?.slice(1).map((n) => n % 12)).toEqual([9, 0, 4]);
  });

  it('all 12 keys × 2 modes: correct pitch classes, ranges, small voice movement', () => {
    for (const mode of ['major', 'minor'] as const) {
      for (let pc = 0; pc < 12; pc++) {
        const v = cadenceVoicings(pc, mode);
        expect(v).toHaveLength(4);
        const third = mode === 'major' ? 4 : 3;
        const i = v[0]!;
        expect(new Set(i.map((n) => (n - pc + 120) % 12))).toEqual(new Set([0, third, 7]));
        // V chord: root 7, major third 11, fifth 2
        expect(new Set(v[2]!.map((n) => (n - pc + 120) % 12))).toEqual(new Set([7, 11, 2]));
        for (const chord of v) {
          const [bass, ...upper] = chord;
          expect(bass).toBeGreaterThanOrEqual(40);
          expect(bass).toBeLessThanOrEqual(52);
          for (const n of upper) {
            expect(n).toBeGreaterThanOrEqual(53);
            expect(n).toBeLessThanOrEqual(76);
            expect(n).toBeGreaterThan(bass!);
          }
        }
        // each upper voice moves ≤ 3 semitones (common-tone voice leading) between consecutive chords
        for (let k = 1; k < 4; k++) {
          v[k]!.slice(1).forEach((n, j) => {
            expect(Math.abs(n - v[k - 1]![j + 1]!)).toBeLessThanOrEqual(3);
          });
        }
      }
    }
  });
});
