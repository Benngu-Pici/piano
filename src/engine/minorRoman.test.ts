import { chordPitchClasses, parseChordSymbol } from './chords';
import {
  minorCadence,
  minorProgressionInKey,
  minorRomanToChord,
  parseMinorRoman,
  scaleDegreeOf,
  toMinorRoman,
} from './degrees';
import * as engine from './index';

const DESCENDING = ['i', 'i/♯7', 'i/7', 'IV/♯6', 'VI', 'V7'];

describe('parseMinorRoman', () => {
  it('reads case, accidentals and suffixes', () => {
    expect(parseMinorRoman('i')).toEqual({
      degree: 1,
      alter: 0,
      quality: 'm',
      bass: null,
      of: null,
    });
    expect(parseMinorRoman('ii°')).toMatchObject({ degree: 2, quality: 'dim' });
    expect(parseMinorRoman('iiø7')).toMatchObject({ quality: 'm7b5' });
    expect(parseMinorRoman('III')).toMatchObject({ degree: 3, alter: 0, quality: '' });
    expect(parseMinorRoman('♭VII')).toMatchObject({ degree: 7, alter: 0, quality: '' });
    expect(parseMinorRoman('bVI')).toMatchObject({ degree: 6, alter: 0 });
    expect(parseMinorRoman('♭II')).toMatchObject({ degree: 2, alter: -1 });
    expect(parseMinorRoman('♯vii°7')).toMatchObject({ degree: 7, alter: 1, quality: 'dim7' });
    expect(parseMinorRoman('iv7')).toMatchObject({ quality: 'm7' });
    expect(parseMinorRoman('imaj7')).toMatchObject({ quality: 'mMaj7' });
    expect(parseMinorRoman('im7')).toMatchObject({ quality: 'm7' });
    expect(parseMinorRoman('isus4')).toMatchObject({ quality: 'sus4' });
    expect(parseMinorRoman('V7')).toMatchObject({ degree: 5, quality: '7' });
    expect(parseMinorRoman('VImaj7')).toMatchObject({ quality: 'maj7' });
    expect(parseMinorRoman('IIIadd9')).toMatchObject({ quality: 'add9' });
    expect(parseMinorRoman('Vsus4')).toMatchObject({ quality: 'sus4' });
    expect(parseMinorRoman('III+')).toMatchObject({ quality: 'aug' });
    expect(parseMinorRoman('I7')).toMatchObject({ degree: 1, quality: '7' });
  });

  it('reads bass degrees and applied chords', () => {
    expect(parseMinorRoman('i/♯7')?.bass).toEqual({ degree: 7, alter: 1 });
    expect(parseMinorRoman('i/♭7')?.bass).toEqual({ degree: 7, alter: 0 });
    expect(parseMinorRoman('i/7')?.bass).toEqual({ degree: 7, alter: 0 });
    expect(parseMinorRoman('IV/#6')?.bass).toEqual({ degree: 6, alter: 1 });
    expect(parseMinorRoman('V7/iv')?.of).toEqual({ degree: 4, alter: 0, mode: 'minor' });
    expect(parseMinorRoman('V/VI')?.of).toEqual({ degree: 6, alter: 0, mode: 'major' });
    expect(parseMinorRoman('bVII/III')).toMatchObject({ alter: -1 });
  });

  it('rejects junk and case/quality conflicts', () => {
    for (const t of ['', 'x', 'Vm', 'I°', 'ix', 'V/foo', 'V/8', 'i7b5x', 'iv+']) {
      expect(parseMinorRoman(t)).toBeNull();
    }
  });
});

describe('minorProgressionInKey', () => {
  it.each([
    [
      'Am',
      {
        pop: ['Am', 'F', 'C', 'G'],
        andalusian: ['Am', 'G', 'F', 'E7'],
        cadence: ['Am', 'Dm', 'E7', 'Am'],
        descending: ['Am', 'Am/G#', 'Am/G', 'D/F#', 'F', 'E7'],
        applied: ['A7', 'Dm'],
      },
    ],
    [
      'Em',
      {
        pop: ['Em', 'C', 'G', 'D'],
        andalusian: ['Em', 'D', 'C', 'B7'],
        cadence: ['Em', 'Am', 'B7', 'Em'],
        descending: ['Em', 'Em/D#', 'Em/D', 'A/C#', 'C', 'B7'],
        applied: ['E7', 'Am'],
      },
    ],
    [
      'F#m',
      {
        pop: ['F#m', 'D', 'A', 'E'],
        andalusian: ['F#m', 'E', 'D', 'C#7'],
        cadence: ['F#m', 'Bm', 'C#7', 'F#m'],
        descending: ['F#m', 'F#m/E#', 'F#m/E', 'B/D#', 'D', 'C#7'],
        applied: ['F#7', 'Bm'],
      },
    ],
  ])('realises the V-pop minor progressions in %s', (key, want) => {
    expect(minorProgressionInKey(['i', 'VI', 'III', 'VII'], key)).toEqual(want.pop);
    expect(minorProgressionInKey(['i', '♭VI', '♭III', '♭VII'], key)).toEqual(want.pop);
    expect(minorProgressionInKey(['i', 'VII', 'VI', 'V7'], key)).toEqual(want.andalusian);
    expect(minorProgressionInKey(['i', 'iv', 'V7', 'i'], key)).toEqual(want.cadence);
    expect(minorCadence(key)).toEqual(want.cadence);
    expect(minorProgressionInKey(DESCENDING, key)).toEqual(want.descending);
    expect(minorProgressionInKey(['I7', 'iv'], key)).toEqual(want.applied);
    expect(minorProgressionInKey(['V7/iv', 'iv'], key)).toEqual(want.applied);
  });

  it('handles diminished, Neapolitan, natural v and suffixes in A minor', () => {
    expect(
      minorProgressionInKey(
        ['ii°', 'iiø7', '♯vii°7', '♭II', 'v', 'iv7', 'VImaj7', 'IIIadd9', 'Vsus4', 'i/5'],
        { tonic: 'A', mode: 'minor' },
      ),
    ).toEqual(['Bdim', 'Bm7b5', 'G#dim7', 'Bb', 'Em', 'Dm7', 'Fmaj7', 'Cadd9', 'Esus4', 'Am/E']);
    expect(minorRomanToChord('V/VI', 'Am')).toBe('C');
    expect(minorRomanToChord('V7/III', 'Am')).toBe('G7');
    expect(minorRomanToChord('i/1', 'Am')).toBe('Am');
  });

  it('treats a major key as its parallel minor and uses flat spelling in flat minors', () => {
    expect(minorProgressionInKey(['i', 'VI', 'III', 'VII'], 'C')).toEqual([
      'Cm',
      'Ab',
      'Eb',
      'Bb',
    ]);
    expect(minorCadence('Dm')).toEqual(['Dm', 'Gm', 'A7', 'Dm']);
    expect(minorProgressionInKey(['i', 'VI', 'III', 'VII'], 'Bbm')).toEqual([
      'Bbm',
      'Gb',
      'Db',
      'Ab',
    ]);
  });

  it('throws on invalid tokens', () => {
    expect(() => minorProgressionInKey(['i', 'nope'], 'Am')).toThrow(/nope/);
  });
});

describe('toMinorRoman', () => {
  it.each([
    ['Am', 'i'],
    ['F', 'VI'],
    ['C', 'III'],
    ['G', 'VII'],
    ['E7', 'V7'],
    ['E', 'V'],
    ['Em', 'v'],
    ['Dm', 'iv'],
    ['Dm7', 'iv7'],
    ['Bdim', 'ii°'],
    ['Bm7b5', 'iiø7'],
    ['G#dim7', '♯vii°7'],
    ['G#dim', '♯vii°'],
    ['Bb', '♭II'],
    ['A7', 'I7'],
    ['Am/G#', 'i/♯7'],
    ['Am/G', 'i/7'],
    ['D/F#', 'IV/♯6'],
    ['Fmaj7', 'VImaj7'],
    ['Caug', 'III+'],
    ['AmMaj7', 'imaj7'],
    ['Esus4', 'Vsus4'],
  ])('%s in A minor → %s', (chord, roman) => {
    expect(toMinorRoman(chord, 'Am')).toBe(roman);
    expect(minorRomanToChord(roman, 'Am')).toBe(parseChordSymbol(chord)?.symbol);
  });

  it('round-trips by pitch class in several minor keys', () => {
    const chords = ['C#m', 'A', 'E', 'B7', 'G#7', 'D#dim', 'Dmaj7', 'F#m/E', 'B/D#', 'Fm', 'Gsus2'];
    for (const key of ['C#m', 'F#m', 'Ebm', 'Gm']) {
      for (const c of chords) {
        const back = minorRomanToChord(toMinorRoman(c, key), key);
        expect(chordPitchClasses(back)).toEqual(chordPitchClasses(c));
      }
    }
  });

  it('throws on unknown chords', () => {
    expect(() => toMinorRoman('Q', 'Am')).toThrow();
  });
});

describe('scaleDegreeOf in minor keys', () => {
  it('numbers from the minor tonic', () => {
    expect(scaleDegreeOf(57, 'Am')).toMatchObject({ degree: 1, label: '1', diatonic: true });
    expect(scaleDegreeOf(60, 'Am')).toMatchObject({ degree: 3, label: '3', diatonic: true });
    expect(scaleDegreeOf(65, 'Am')).toMatchObject({ degree: 6, label: '6', diatonic: true });
    expect(scaleDegreeOf(67, 'Am')).toMatchObject({ degree: 7, label: '7', diatonic: true });
    expect(scaleDegreeOf(66, 'Am')).toMatchObject({ degree: 6, alter: 1, label: '#6' });
    expect(scaleDegreeOf(68, 'Am')).toMatchObject({ degree: 7, alter: 1, label: '#7' });
    expect(scaleDegreeOf(61, 'Am')).toMatchObject({ degree: 3, alter: 1, label: '#3' });
  });

  it('counts ♯7 / ♯6 as diatonic for harmonic / melodic minor', () => {
    expect(scaleDegreeOf(68, 'Am')?.diatonic).toBe(false);
    expect(scaleDegreeOf(68, 'Am', { minorScale: 'harmonic' })?.diatonic).toBe(true);
    expect(scaleDegreeOf(66, 'Am', { minorScale: 'harmonic' })?.diatonic).toBe(false);
    expect(scaleDegreeOf(66, 'Am', { minorScale: 'melodic' })?.diatonic).toBe(true);
    expect(scaleDegreeOf(68, 'Am', { minorScale: 'melodic' })?.diatonic).toBe(true);
    expect(scaleDegreeOf(61, 'Am', { minorScale: 'melodic' })?.diatonic).toBe(false);
    // F# minor leading tone E# (MIDI 65).
    expect(scaleDegreeOf(65, 'F#m', { minorScale: 'harmonic' })).toMatchObject({
      degree: 7,
      alter: 1,
      diatonic: true,
    });
    // Ignored in major keys.
    expect(scaleDegreeOf(68, 'C', { minorScale: 'melodic' })?.diatonic).toBe(false);
  });
});

describe('engine index (minor)', () => {
  it('exports the minor-key API', () => {
    expect(engine.minorCadence('Em')).toEqual(['Em', 'Am', 'B7', 'Em']);
    expect(typeof engine.parseMinorRoman).toBe('function');
    expect(typeof engine.toMinorRoman).toBe('function');
    expect(typeof engine.minorProgressionInKey).toBe('function');
  });
});
