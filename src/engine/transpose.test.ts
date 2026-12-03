import { transpose, transposeChord, transposeKey, transposeNote } from './transpose';

describe('transposeNote / transposeChord / transposeKey', () => {
  it('transposes notes', () => {
    expect(transposeNote('C', 3)).toBe('Eb');
    expect(transposeNote('C#', 0)).toBe('C#');
    expect(transposeNote('C', 1, 'sharp')).toBe('C#');
    expect(transposeNote('A', 3, { tonic: 'E', mode: 'major' })).toBe('C');
    expect(transposeNote('G', -1)).toBe('F#');
  });

  it('transposes chords keeping the suffix', () => {
    expect(transposeChord('Bbm7/Ab', 2)).toBe('Cm7/Bb');
    expect(transposeChord('Am7b5', 3, { tonic: 'Eb', mode: 'major' })).toBe('Cm7b5');
    expect(transposeChord('N.C.', 2)).toBe('N.C.');
  });

  it('transposes keys to conventional names', () => {
    expect(transposeKey('C', 1)).toEqual({ tonic: 'Db', mode: 'major' });
    expect(transposeKey('Am', 1)).toEqual({ tonic: 'Bb', mode: 'minor' });
    expect(transposeKey('Am', 4)).toEqual({ tonic: 'C#', mode: 'minor' });
  });
});

describe('transpose ChordPro', () => {
  const song = '{title: Bài mẫu}\n{key: C}\n[C]Lời một [G/B]lời hai [Am]lời [F]ba [N.C.]';

  it('transposes chords and the key directive', () => {
    expect(transpose(song, 3)).toBe(
      '{title: Bài mẫu}\n{key: Eb}\n[Eb]Lời một [Bb/D]lời hai [Cm]lời [Ab]ba [N.C.]',
    );
    expect(transpose(song, -1)).toBe(
      '{title: Bài mẫu}\n{key: B}\n[B]Lời một [F#/A#]lời hai [G#m]lời [E]ba [N.C.]',
    );
  });

  it('returns the text unchanged for 0 / 12 semitones', () => {
    expect(transpose(song, 0)).toBe(song);
    expect(transpose(song, 12)).toBe(song);
  });

  it('infers the key from the first chord when there is no directive', () => {
    expect(transpose('[Am]a [E7]b [Dm]c', 1)).toBe('[Bbm]a [F7]b [Ebm]c');
    expect(transpose('[E]a [G#m]b', 1)).toBe('[F]a [Am]b');
    expect(transpose('no chords here', 2)).toBe('no chords here');
    expect(transpose('[Xyz] [C]', 2)).toBe('[Xyz] [D]');
  });

  it('honours an explicit target key', () => {
    expect(transpose('{key: C}\n[C]a [Db]b', 6, { key: 'F#' })).toBe('{key: F#}\n[F#]a [G]b');
  });

  it('keeps an invalid key directive', () => {
    expect(transpose('{key: ???}\n[C]a', 2)).toBe('{key: ???}\n[D]a');
  });
});
