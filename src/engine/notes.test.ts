import {
  alterNote,
  keyPrefersFlats,
  keyToString,
  midiToNoteName,
  parseKey,
  pitchClass,
  prettyKey,
  prettyNote,
  spellPitchClass,
  standardKey,
} from './notes';

describe('notes', () => {
  it('pitchClass', () => {
    expect(pitchClass('Eb')).toBe(3);
    expect(pitchClass('B♭4')).toBe(10);
    expect(() => pitchClass('H')).toThrow();
  });

  it('keyPrefersFlats', () => {
    expect(keyPrefersFlats(parseKey('F'))).toBe(true);
    expect(keyPrefersFlats(parseKey('Eb'))).toBe(true);
    expect(keyPrefersFlats(parseKey('Dm'))).toBe(true);
    expect(keyPrefersFlats(parseKey('E'))).toBe(false);
    expect(keyPrefersFlats(parseKey('C'))).toBe(false);
  });

  it('spellPitchClass', () => {
    expect(spellPitchClass(10)).toBe('Bb');
    expect(spellPitchClass(6)).toBe('F#');
    expect(spellPitchClass(6, 'flat')).toBe('Gb');
    expect(spellPitchClass(10, 'sharp')).toBe('A#');
    expect(spellPitchClass(11, parseKey('Gb'))).toBe('Cb');
    expect(spellPitchClass(1, parseKey('Eb'))).toBe('Db');
    expect(spellPitchClass(8, parseKey('A'))).toBe('G#');
    expect(spellPitchClass(1, parseKey('E'))).toBe('C#');
    expect(spellPitchClass(1, parseKey('C'))).toBe('Db');
  });

  it('midiToNoteName', () => {
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(63)).toBe('Eb4');
    expect(midiToNoteName(59, parseKey('Gb'))).toBe('Cb4');
    expect(midiToNoteName(60, parseKey('C#'))).toBe('B#3');
  });

  it('prettyNote / prettyKey', () => {
    expect(prettyNote('Eb4')).toBe('E♭4');
    expect(prettyNote('F#')).toBe('F♯');
    expect(prettyNote('Bbb')).toBe('B♭♭');
    expect(prettyKey('Ebm')).toBe('E♭m');
    expect(prettyKey({ tonic: 'C#', mode: 'major' })).toBe('C♯');
  });

  it('parseKey / keyToString / standardKey', () => {
    expect(parseKey('Bb minor')).toEqual({ tonic: 'Bb', mode: 'minor' });
    expect(parseKey('f#m')).toEqual({ tonic: 'F#', mode: 'minor' });
    expect(parseKey('E♭')).toEqual({ tonic: 'Eb', mode: 'major' });
    expect(parseKey({ tonic: 'E♭', mode: 'major' })).toEqual({ tonic: 'Eb', mode: 'major' });
    expect(() => parseKey('X')).toThrow();
    expect(() => parseKey({ tonic: 'X', mode: 'major' })).toThrow();
    expect(keyToString({ tonic: 'C#', mode: 'minor' })).toBe('C#m');
    expect(standardKey(6, 'major')).toEqual({ tonic: 'Gb', mode: 'major' });
    expect(standardKey(-3, 'minor')).toEqual({ tonic: 'A', mode: 'minor' });
  });

  it('alterNote', () => {
    expect(alterNote('B', -1)).toBe('Bb');
    expect(alterNote('F#', -1)).toBe('F');
    expect(alterNote('Bb', 1)).toBe('B');
    expect(alterNote('E', 1)).toBe('E#');
    expect(alterNote('Fb', -1)).toBe('Eb');
    expect(alterNote('C', 0)).toBe('C');
  });
});
