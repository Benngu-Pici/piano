import { chordPitchClasses } from './chords';
import { mod12 } from './notes';
import { voiceProgression } from './voicing';

const movement = (a: number[], b: number[]): number =>
  a.reduce((s, n, i) => s + Math.abs(n - (b[i] ?? n)), 0);

describe('voiceProgression', () => {
  it('voices 1–5–6–4 smoothly around C4 keeping common tones', () => {
    const v = voiceProgression(['C', 'G', 'Am', 'F']);
    expect(v).toEqual([
      [60, 64, 67],
      [59, 62, 67],
      [60, 64, 69],
      [60, 65, 69],
    ]);
    for (let i = 1; i < v.length; i++)
      expect(movement(v[i - 1] ?? [], v[i] ?? [])).toBeLessThanOrEqual(5);
  });

  it('every voicing contains exactly its chord tones', () => {
    const chords = ['C', 'G7', 'Am7', 'Fmaj7', 'Dm', 'E7', 'Bdim', 'Csus4', 'Cadd9', 'Dm9'];
    const v = voiceProgression(chords);
    v.forEach((notes, i) => {
      const pcs = [...new Set(notes.map(mod12))].sort((a, b) => a - b);
      expect(pcs).toEqual(chordPitchClasses(chords[i] ?? ''));
      expect(Math.max(...notes) - Math.min(...notes)).toBeLessThan(12);
    });
  });

  it('adds a bass an octave or more below the right hand', () => {
    const v = voiceProgression(['C', 'G', 'Am', 'F'], { bass: true });
    expect(v).toEqual([
      [48, 60, 64, 67],
      [43, 59, 62, 67],
      [45, 60, 64, 69],
      [41, 60, 65, 69],
    ]);
    for (const notes of v) expect((notes[1] ?? 0) - (notes[0] ?? 0)).toBeGreaterThanOrEqual(12);
  });

  it('follows a descending slash-chord bass line', () => {
    const chords = ['G', 'D/F#', 'Em', 'Em/D', 'C', 'G/B', 'Am', 'D'];
    const withBass = voiceProgression(chords, { bass: true });
    expect(withBass.map((n) => n[0])).toEqual([43, 42, 40, 38, 36, 35, 45, 50]);
    const noBass = voiceProgression(chords);
    // Chord-tone slash basses become the lowest right-hand note.
    expect(noBass[1]?.[0]).toBe(66);
    expect(noBass[3]?.[0]).toBe(62);
    expect(noBass[5]?.[0]).toBe(59);
  });

  it('places a non-chord-tone slash bass below, honours octave and skips N.C.', () => {
    const v = voiceProgression(['C/D', 'N.C.', 'Xyz', 'Cadd9'], { octave: 3 });
    expect(v[0]).toEqual([38, 48, 52, 55]);
    expect(v[1]).toEqual([]);
    expect(v[2]).toEqual([]);
    expect(v[3]).toEqual([48, 50, 52, 55]);
  });

  it('is deterministic', () => {
    const chords = ['Eb', 'Bb/D', 'Cm7', 'Ab', 'Fm7', 'Bb7sus4', 'Eb'];
    expect(voiceProgression(chords, { bass: true })).toEqual(
      voiceProgression(chords, { bass: true }),
    );
    expect(voiceProgression([])).toEqual([]);
  });
});
