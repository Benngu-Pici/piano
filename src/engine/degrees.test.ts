import {
  degreeNote,
  degreeToChord,
  parseDegree,
  progressionInKey,
  randomKey,
  scaleDegreeOf,
  toDegree,
  toRoman,
} from './degrees';

describe('parseDegree', () => {
  it('parses arabic tokens', () => {
    expect(parseDegree('5/7')).toEqual({
      degree: 5,
      alter: 0,
      quality: null,
      bass: { degree: 7, alter: 0 },
      of: null,
    });
    expect(parseDegree('b7')).toMatchObject({ degree: 7, alter: -1, quality: null });
    expect(parseDegree('17')).toMatchObject({ degree: 1, quality: '7' });
    expect(parseDegree('2m7')).toMatchObject({ degree: 2, quality: 'm7' });
    expect(parseDegree('#4dim')).toMatchObject({ degree: 4, alter: 1, quality: 'dim' });
    expect(parseDegree('1/b7')).toMatchObject({ bass: { degree: 7, alter: -1 } });
  });

  it('parses roman tokens', () => {
    expect(parseDegree('III7')).toMatchObject({ degree: 3, quality: '7' });
    expect(parseDegree('vii°')).toMatchObject({ degree: 7, quality: 'dim' });
    expect(parseDegree('iv')).toMatchObject({ degree: 4, quality: 'm' });
    expect(parseDegree('ii7')).toMatchObject({ quality: 'm7' });
    expect(parseDegree('iiø7')).toMatchObject({ quality: 'm7b5' });
    expect(parseDegree('Imaj7')).toMatchObject({ quality: 'maj7' });
    expect(parseDegree('bVII')).toMatchObject({ degree: 7, alter: -1, quality: '' });
    expect(parseDegree('V/7')).toMatchObject({ bass: { degree: 7, alter: 0 }, of: null });
    expect(parseDegree('V/V')).toMatchObject({ of: { degree: 5, alter: 0, mode: 'major' } });
    expect(parseDegree('V/vi')).toMatchObject({ of: { degree: 6, mode: 'minor' } });
  });

  it('returns null for junk', () => {
    expect(parseDegree('8')).toBeNull();
    expect(parseDegree('1xyz')).toBeNull();
    expect(parseDegree('Vxyz')).toBeNull();
    expect(parseDegree('V/foo')).toBeNull();
    expect(parseDegree('')).toBeNull();
  });
});

describe('progressionInKey', () => {
  it('realises the brief progressions in C', () => {
    expect(progressionInKey(['1', '5', '6m', '4'], 'C')).toEqual(['C', 'G', 'Am', 'F']);
    expect(progressionInKey(['1', '5', '6', '3', '4', '1', '4', '5'], 'C')).toEqual([
      'C',
      'G',
      'Am',
      'Em',
      'F',
      'C',
      'F',
      'G',
    ]);
    expect(
      progressionInKey(['1', '5/7', '6m', '6m/5', '4', '1/3', '2m', '5'], {
        tonic: 'C',
        mode: 'major',
      }),
    ).toEqual(['C', 'G/B', 'Am', 'Am/G', 'F', 'C/E', 'Dm', 'G']);
    expect(progressionInKey(['2m7', '57', '1maj7'], 'C')).toEqual(['Dm7', 'G7', 'Cmaj7']);
    expect(progressionInKey(['III7', '6m'], 'C')).toEqual(['E7', 'Am']);
    expect(progressionInKey(['37', '6'], 'C')).toEqual(['E7', 'Am']);
    expect(progressionInKey(['4', '4m', '1'], 'C')).toEqual(['F', 'Fm', 'C']);
    expect(progressionInKey(['1', '17', '4'], 'C')).toEqual(['C', 'C7', 'F']);
    expect(progressionInKey(['III', '3', '3M'], 'C')).toEqual(['E', 'Em', 'E']);
  });

  it('spells flat keys with flats', () => {
    expect(progressionInKey(['1', '5', '6m', '4'], 'Eb')).toEqual(['Eb', 'Bb', 'Cm', 'Ab']);
    expect(progressionInKey(['1', 'b7', '4m'], 'F')).toEqual(['F', 'Eb', 'Bbm']);
    expect(progressionInKey(['5/7'], 'Ab')).toEqual(['Eb/G']);
    expect(progressionInKey(['I', 'IV', 'V'], 'Gb')).toEqual(['Gb', 'Cb', 'Db']);
  });

  it('spells sharp keys with sharps', () => {
    expect(progressionInKey(['1', '5', '6m', '3'], 'E')).toEqual(['E', 'B', 'C#m', 'G#m']);
    expect(progressionInKey(['III7'], 'A')).toEqual(['C#7']);
  });

  it('supports minor keys and applied chords', () => {
    expect(progressionInKey(['1', '4', '5', '6', '7'], 'Am')).toEqual(['Am', 'Dm', 'Em', 'F', 'G']);
    expect(progressionInKey(['i', 'V7', 'VI'], 'Am')).toEqual(['Am', 'E7', 'F']);
    expect(progressionInKey(['V/V', 'V7/vi'], 'C')).toEqual(['D', 'E7']);
    expect(progressionInKey(['vii°', '#4dim7'], 'C')).toEqual(['Bdim', 'F#dim7']);
  });

  it('supports the Nashville (plainIsMajor) convention', () => {
    expect(progressionInKey(['1', '3', '6m', '6'], 'C', { plainIsMajor: true })).toEqual([
      'C',
      'E',
      'Am',
      'A',
    ]);
  });

  it('drops a bass equal to the root and throws on junk', () => {
    expect(degreeToChord('1/1', 'C')).toBe('C');
    expect(() => progressionInKey(['9'], 'C')).toThrow(/Invalid degree/);
  });
});

describe('degreeNote', () => {
  it('alters degrees', () => {
    expect(degreeNote('C', 7, -1)).toBe('Bb');
    expect(degreeNote('E', 3, -1)).toBe('G');
    expect(degreeNote('E', 4, 1)).toBe('A#');
    expect(() => degreeNote({ tonic: 'H', mode: 'major' }, 1)).toThrow();
  });
});

describe('toDegree / toRoman', () => {
  it.each([
    ['C', '1', 'I'],
    ['Am', '6m', 'vi'],
    ['G/B', '5/7', 'V/7'],
    ['Fm', '4m', 'iv'],
    ['E', '3M', 'III'],
    ['E7', '37', 'III7'],
    ['Dm7', '2m7', 'ii7'],
    ['Cmaj7', '1maj7', 'Imaj7'],
    ['Bb', 'b7', 'bVII'],
    ['Bdim', '7dim', 'vii°'],
    ['Bm7b5', '7m7b5', 'viiø7'],
    ['Csus4', '1sus4', 'Isus4'],
    ['Caug', '1aug', 'I+'],
    ['C/Bb', '1/b7', 'I/b7'],
    ['F#dim7', '#4dim7', '#iv°7'],
  ])('%s in C → %s / %s', (chord, degree, roman) => {
    expect(toDegree(chord, 'C')).toBe(degree);
    expect(toRoman(chord, 'C')).toBe(roman);
    expect(degreeToChord(degree, 'C')).toBe(chord);
  });

  it('works in other keys', () => {
    expect(toDegree('Cm', 'Eb')).toBe('6m');
    expect(toRoman('Bb7', 'Eb')).toBe('V7');
    expect(toDegree('C', 'Am')).toBe('3');
    expect(toRoman('E7', 'Am')).toBe('V7');
    expect(toDegree('E', 'Am')).toBe('5M');
  });

  it('throws on unknown chords', () => {
    expect(() => toDegree('Q', 'C')).toThrow();
    expect(() => toRoman('Q', 'C')).toThrow();
  });
});

describe('scaleDegreeOf', () => {
  it('maps midi to degrees', () => {
    expect(scaleDegreeOf(67, 'C')).toEqual({ degree: 5, alter: 0, diatonic: true, label: '5' });
    expect(scaleDegreeOf(63, 'C')).toEqual({ degree: 3, alter: -1, diatonic: false, label: 'b3' });
    expect(scaleDegreeOf(66, 'C')?.label).toBe('#4');
    expect(scaleDegreeOf(70, 'Eb')?.label).toBe('5');
    expect(scaleDegreeOf(56, 'Am')?.label).toBe('#7');
    expect(scaleDegreeOf(60.5, 'C')).toBeNull();
  });
});

describe('randomKey', () => {
  it('picks deterministically with an rng', () => {
    expect(randomKey(undefined, () => 0)).toEqual({ tonic: 'C', mode: 'major' });
    expect(randomKey(undefined, () => 0.999)).toEqual({ tonic: 'B', mode: 'major' });
    expect(randomKey(['Am', 'Em'], () => 0.6)).toEqual({ tonic: 'E', mode: 'minor' });
  });

  it('excludes the current key when possible', () => {
    expect(randomKey(['C', 'G'], () => 0, { exclude: 'C' })).toEqual({ tonic: 'G', mode: 'major' });
    expect(randomKey(['C'], () => 0, { exclude: 'C' })).toEqual({ tonic: 'C', mode: 'major' });
  });

  it('uses Math.random by default and rejects empty pools', () => {
    const k = randomKey();
    expect(['major']).toContain(k.mode);
    expect(() => randomKey([])).toThrow();
  });
});

describe('9th chords in degrees', () => {
  it('parses and names m9 / 9 / maj9', () => {
    expect(parseDegree('ii9')).toMatchObject({ degree: 2, quality: 'm9' });
    expect(parseDegree('V9')).toMatchObject({ degree: 5, quality: '9' });
    expect(parseDegree('2m9')).toMatchObject({ degree: 2, quality: 'm9' });
    expect(toRoman('Dm9', 'C')).toBe('ii9');
    expect(toRoman('G9', 'C')).toBe('V9');
    expect(toRoman('Fmaj9', 'C')).toBe('IVmaj9');
  });
});
