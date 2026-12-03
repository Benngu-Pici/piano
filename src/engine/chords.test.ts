import {
  chordNotes,
  chordPitchClasses,
  chordToMidi,
  identifyChord,
  matchesTarget,
  parseChordSymbol,
  prettyChord,
} from './chords';
import { parseKey } from './notes';

describe('parseChordSymbol', () => {
  it.each([
    ['C', 'C', '', null, 'C'],
    ['Bbm7', 'Bb', 'm7', null, 'Bbm7'],
    ['B♭m7', 'Bb', 'm7', null, 'Bbm7'],
    ['G/B', 'G', '', 'B', 'G/B'],
    ['C#m7b5', 'C#', 'm7b5', null, 'C#m7b5'],
    ['CM7', 'C', 'maj7', null, 'Cmaj7'],
    ['Cmin', 'C', 'm', null, 'Cm'],
    ['C°7', 'C', 'dim7', null, 'Cdim7'],
    ['Csus', 'C', 'sus4', null, 'Csus4'],
    ['C/C', 'C', '', null, 'C'],
  ])('%s', (input, root, quality, bass, symbol) => {
    expect(parseChordSymbol(input)).toEqual({ root, quality, bass, symbol });
  });

  it('rejects unknown symbols', () => {
    expect(parseChordSymbol('Cmaj13#11')).toBeNull();
    expect(parseChordSymbol('H')).toBeNull();
    expect(parseChordSymbol('')).toBeNull();
  });
});

describe('chordNotes / chordPitchClasses', () => {
  it('spells flats in flat chords', () => {
    expect(chordNotes('Eb')).toEqual(['Eb', 'G', 'Bb']);
    expect(chordNotes('Ebmaj7')).toEqual(['Eb', 'G', 'Bb', 'D']);
    expect(chordNotes('Bbm7')).toEqual(['Bb', 'Db', 'F', 'Ab']);
    expect(chordNotes('Cadd9')).toEqual(['C', 'E', 'G', 'D']);
  });

  it('includes the slash bass in pitch classes', () => {
    expect(chordPitchClasses('Am/G')).toEqual([0, 4, 7, 9]);
    expect(chordPitchClasses('C')).toEqual([0, 4, 7]);
  });

  it('throws on unknown symbol', () => {
    expect(() => chordNotes('Xyz')).toThrow();
  });
});

describe('chordToMidi', () => {
  it('voices root position and inversions', () => {
    expect(chordToMidi('C')).toEqual([60, 64, 67]);
    expect(chordToMidi('C', 1)).toEqual([64, 67, 72]);
    expect(chordToMidi('C', 2)).toEqual([67, 72, 76]);
    expect(chordToMidi('G7', 3, 3)).toEqual([65, 67, 71, 74]);
    expect(chordToMidi('Eb', 1)).toEqual([67, 70, 75]);
  });

  it('voices add9 with the 9th above', () => {
    expect(chordToMidi('Cadd9')).toEqual([60, 64, 67, 74]);
  });

  it('uses the slash bass', () => {
    expect(chordToMidi('C/E')).toEqual([64, 67, 72]);
    expect(chordToMidi('G/B')).toEqual([71, 74, 79]);
    expect(chordToMidi('C/D')).toEqual([50, 60, 64, 67]);
    expect(chordToMidi('Am/G')).toEqual([67, 69, 72, 76]);
  });

  it('rejects impossible inversions', () => {
    expect(() => chordToMidi('C', 3)).toThrow(RangeError);
    expect(() => chordToMidi('C', 'slash')).toThrow();
  });
});

describe('identifyChord', () => {
  const id = (notes: number[]) => identifyChord(notes)?.symbol ?? null;

  it('names basic qualities in root position', () => {
    expect(id([60, 64, 67])).toBe('C');
    expect(id([57, 60, 64])).toBe('Am');
    expect(id([55, 59, 62, 65])).toBe('G7');
    expect(id([60, 64, 67, 71])).toBe('Cmaj7');
    expect(id([62, 65, 69, 72])).toBe('Dm7');
    expect(id([60, 65, 67])).toBe('Csus4');
    expect(id([60, 62, 67])).toBe('Csus2');
    expect(id([60, 62, 64, 67])).toBe('Cadd9');
    expect(id([59, 62, 65])).toBe('Bdim');
    expect(id([60, 64, 68])).toBe('Caug');
    expect(id([63, 67, 70])).toBe('Eb');
    expect(id([58, 61, 65, 68])).toBe('Bbm7');
    expect(id([60, 63, 67, 69])).toBe('Cm6');
    expect(id([59, 62, 65, 69])).toBe('Bm7b5');
    expect(id([59, 62, 65, 68])).toBe('Bdim7');
    expect(id([60, 65, 67, 70])).toBe('C7sus4');
  });

  it('handles spread voicings and doubled notes', () => {
    const m = identifyChord([36, 48, 55, 64, 72, 76]);
    expect(m).toMatchObject({ symbol: 'C', root: 'C', quality: '', bass: 'C', inversion: 0 });
    expect(m?.pitchClasses).toEqual([0, 4, 7]);
  });

  it('reports inversions', () => {
    expect(identifyChord([40, 60, 67])).toMatchObject({ symbol: 'C/E', inversion: 1, bass: 'E' });
    expect(identifyChord([43, 60, 64])).toMatchObject({ symbol: 'C/G', inversion: 2 });
    expect(identifyChord([53, 59, 62, 67])).toMatchObject({ symbol: 'G7/F', inversion: 3 });
    expect(identifyChord([47, 55, 62])).toMatchObject({ symbol: 'G/B', inversion: 1 });
  });

  it('chooses C6 vs Am7 by bass', () => {
    expect(id([48, 64, 67, 69])).toBe('C6');
    expect(id([45, 60, 64, 67])).toBe('Am7');
    expect(id([43, 57, 60, 64])).toBe('Am7/G');
  });

  it('distinguishes add9 and sus2', () => {
    expect(id([48, 62, 64, 67])).toBe('Cadd9');
    expect(id([48, 62, 67])).toBe('Csus2');
  });

  it('reports non-chord-tone bass as slash', () => {
    const m = identifyChord([50, 60, 64, 67]);
    expect(m).toMatchObject({ symbol: 'C/D', inversion: 'slash', bass: 'D' });
    // D also in the upper voices → add9 with its 9th in the bass
    expect(identifyChord([50, 60, 62, 64, 67])).toMatchObject({
      symbol: 'Cadd9/D',
      inversion: 'slash',
    });
  });

  it('recognises 7th chords without a 5th', () => {
    expect(identifyChord([55, 59, 65])).toMatchObject({ symbol: 'G7', omitted5: true });
    expect(identifyChord([55, 59, 65], { allowOmit5: false })).toBeNull();
  });

  it('spells by key', () => {
    const e = parseKey('E');
    expect(identifyChord([56, 59, 63], { key: e })?.symbol).toBe('G#m');
    expect(identifyChord([56, 59, 63])?.symbol).toBe('Abm');
    expect(identifyChord([52, 56, 59], { key: parseKey('A') })?.symbol).toBe('E');
    expect(identifyChord([44, 52, 59], { key: e })).toMatchObject({ symbol: 'E/G#', bass: 'G#' });
  });

  it('returns null for too few or unknown notes', () => {
    expect(identifyChord([])).toBeNull();
    expect(identifyChord([60, 67, 72])).toBeNull();
    expect(identifyChord([60, 61, 62])).toBeNull();
  });

  it('runs fast for 10 notes', () => {
    const notes = [36, 43, 48, 52, 55, 60, 64, 67, 71, 74];
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) identifyChord(notes);
    expect((performance.now() - t0) / 200).toBeLessThan(1);
  });
});

describe('matchesTarget', () => {
  it('accepts the right chord in any voicing', () => {
    expect(matchesTarget([48, 64, 67, 72], { symbol: 'C' })).toEqual({
      ok: true,
      reason: 'ok',
      missing: [],
      extra: [],
    });
  });

  it('checks inversion via the bass', () => {
    expect(matchesTarget([52, 60, 67], { symbol: 'C', inversion: 1 }).reason).toBe('ok');
    expect(matchesTarget([48, 64, 67], { symbol: 'C', inversion: 1 }).reason).toBe(
      'wrong-inversion',
    );
    expect(matchesTarget([55, 63, 70], { symbol: 'Eb', inversion: 1 }).reason).toBe('ok');
    expect(matchesTarget([47, 55, 62], { symbol: 'G/B' }).reason).toBe('ok');
    expect(matchesTarget([43, 59, 62], { symbol: 'G/B' }).reason).toBe('wrong-inversion');
  });

  it('reports missing / extra / wrong notes', () => {
    expect(matchesTarget([60, 64], { symbol: 'C' })).toMatchObject({
      reason: 'missing-notes',
      missing: [7],
    });
    expect(matchesTarget([60, 64, 67, 70], { symbol: 'C' })).toMatchObject({
      reason: 'extra-notes',
      extra: [10],
    });
    expect(matchesTarget([60, 63, 67], { symbol: 'C' }).reason).toBe('wrong-notes');
    expect(matchesTarget([], { symbol: 'C' }).reason).toBe('missing-notes');
  });

  it('optionally allows omitting the 5th of 7th chords', () => {
    expect(matchesTarget([55, 59, 65], { symbol: 'G7' }).reason).toBe('missing-notes');
    expect(matchesTarget([55, 59, 65], { symbol: 'G7' }, { allowOmit5: true }).ok).toBe(true);
    expect(matchesTarget([60, 64], { symbol: 'C' }, { allowOmit5: true }).ok).toBe(false);
  });

  it('throws on an invalid inversion', () => {
    expect(() => matchesTarget([60, 64, 67], { symbol: 'C', inversion: 3 })).toThrow(RangeError);
  });
});

describe('prettyChord', () => {
  it('uses ♭ and ♯', () => {
    expect(prettyChord('Bbm7b5/Ab')).toBe('B♭m7♭5/A♭');
    expect(prettyChord('F#m')).toBe('F♯m');
    expect(prettyChord('C7#9')).toBe('C7♯9');
    expect(prettyChord('N.C.')).toBe('N.C.');
  });
});

describe('9th chords (BUG-004)', () => {
  const id = (notes: number[]) => identifyChord(notes)?.symbol ?? null;

  it('C2 + E4 G4 Bb4 D5 → C9, not Em7b5/C', () => {
    expect(identifyChord([48, 64, 67, 70, 74])).toMatchObject({
      symbol: 'C9',
      root: 'C',
      quality: '9',
      inversion: 0,
      omitted5: false,
    });
  });

  it('names maj9 and m9 in root position and close voicing', () => {
    expect(id([48, 64, 67, 71, 74])).toBe('Cmaj9');
    expect(id([50, 65, 69, 72, 76])).toBe('Dm9');
    expect(id([60, 62, 64, 67, 70])).toBe('C9');
    expect(id([45, 60, 64, 67, 71])).toBe('Am9');
  });

  it('recognises 9th chords without a 5th unless disabled', () => {
    expect(identifyChord([48, 64, 70, 74])).toMatchObject({ symbol: 'C9', omitted5: true });
    expect(id([48, 64, 71, 74])).toBe('Cmaj9');
    expect(id([48, 63, 70, 74])).toBe('Cm9');
    expect(identifyChord([48, 64, 70, 74], { allowOmit5: false })).toBeNull();
  });

  it('reports 9th-chord inversions and 9th in the bass as slash', () => {
    expect(identifyChord([52, 60, 67, 70, 74])).toMatchObject({ symbol: 'C9/E', inversion: 1 });
    expect(identifyChord([58, 62, 64, 67, 72])).toMatchObject({ symbol: 'C9/Bb', inversion: 3 });
    expect(identifyChord([38, 60, 64, 67, 70])).toMatchObject({
      symbol: 'C9/D',
      inversion: 'slash',
    });
  });

  it('keeps a slash reading when the bass is not a single low note', () => {
    // Bass C sits a whole step under D: no single-bass rule, but C9 still wins on rank.
    expect(id([60, 62, 64, 67, 70])).toBe('C9');
    // Single low bass that roots nothing supported → slash reading as before.
    expect(id([43, 57, 60, 64])).toBe('Am7/G');
  });

  it('parses, spells and voices 9th chords', () => {
    expect(parseChordSymbol('CM9')?.symbol).toBe('Cmaj9');
    expect(parseChordSymbol('C-9')?.symbol).toBe('Cm9');
    expect(parseChordSymbol('B♭9')?.symbol).toBe('Bb9');
    expect(chordNotes('Ebmaj9')).toEqual(['Eb', 'G', 'Bb', 'D', 'F']);
    expect(chordToMidi('C9')).toEqual([60, 64, 67, 70, 74]);
    expect(chordToMidi('C9', 3)).toEqual([70, 72, 74, 76, 79]);
    expect(() => chordToMidi('C9', 'slash')).toThrow();
    expect(chordToMidi('C9/D')).toEqual([50, 60, 64, 67, 70, 74]);
  });

  it('matchesTarget handles 9th chords with optional omitted 5th', () => {
    expect(matchesTarget([48, 64, 70, 74], { symbol: 'C9' }).reason).toBe('missing-notes');
    expect(matchesTarget([48, 64, 70, 74], { symbol: 'C9' }, { allowOmit5: true }).ok).toBe(true);
    expect(matchesTarget([52, 60, 67, 70, 74], { symbol: 'C9', inversion: 1 }).ok).toBe(true);
  });
});
