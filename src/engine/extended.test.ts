import { parseChordPro, renderChordLabel } from './chordpro';
import {
  chordPitchClasses,
  chordToMidi,
  identifyChord,
  matchesTarget,
  parseChordSymbol,
  prettyChord,
} from './chords';
import { progressionInKey, toDegree, toRoman } from './degrees';
import { transpose, transposeChord } from './transpose';
import { voiceProgression } from './voicing';

// BUG-014: common pop/ballad chord symbols must be accepted.
describe('extended chord symbols (BUG-014)', () => {
  it.each([
    ['C5', '5', [0, 7]],
    ['C2', 'sus2', [0, 2, 7]],
    ['C6/9', '6/9', [0, 2, 4, 7, 9]],
    ['C69', '6/9', [0, 2, 4, 7, 9]],
    ['C7b9', '7b9', [0, 1, 4, 7, 10]],
    ['C7♭9', '7b9', [0, 1, 4, 7, 10]],
    ['C7(b9)', '7b9', [0, 1, 4, 7, 10]],
    ['C7#9', '7#9', [0, 3, 4, 7, 10]],
    ['C7(#9)', '7#9', [0, 3, 4, 7, 10]],
    ['C11', '11', [0, 2, 5, 7, 10]],
    ['C13', '13', [0, 2, 4, 7, 9, 10]],
    ['Cadd11', 'add11', [0, 4, 5, 7]],
    ['C7b5', '7b5', [0, 4, 6, 10]],
    ['C7+5', '7#5', [0, 4, 8, 10]],
    ['C7#5', '7#5', [0, 4, 8, 10]],
    ['Caug7', '7#5', [0, 4, 8, 10]],
    ['CmMaj7', 'mMaj7', [0, 3, 7, 11]],
    ['Cm(maj7)', 'mMaj7', [0, 3, 7, 11]],
    ['Cmaj7#11', 'maj7#11', [0, 4, 6, 7, 11]],
    ['Cmaj7(#11)', 'maj7#11', [0, 4, 6, 7, 11]],
    ['Cm11', 'm11', [0, 2, 3, 5, 7, 10]],
    ['C9sus4', '9sus4', [0, 2, 5, 7, 10]],
    ['Cdim7', 'dim7', [0, 3, 6, 9]],
  ])('%s', (symbol, quality, pcs) => {
    expect(parseChordSymbol(symbol)?.quality).toBe(quality);
    expect(chordPitchClasses(symbol)).toEqual(pcs);
    expect(
      chordToMidi(symbol)
        .map((n) => n % 12)
        .sort((a, b) => a - b),
    ).toEqual(pcs);
  });

  it('handles 6/9 with a slash bass and keeps unknown parentheses rejected', () => {
    expect(parseChordSymbol('C6/9/E')).toEqual({
      root: 'C',
      quality: '6/9',
      bass: 'E',
      symbol: 'C6/9/E',
    });
    expect(parseChordSymbol('C6/9')?.symbol).toBe('C6/9');
    expect(parseChordSymbol('C7(b13)')).toBeNull();
    expect(parseChordSymbol('C7/9')).toBeNull();
  });

  it('voices extended chords', () => {
    expect(chordToMidi('C5')).toEqual([60, 67]);
    expect(chordToMidi('C5/G')).toEqual([67, 72]);
    expect(chordToMidi('C13', 0, 3)).toEqual([48, 52, 55, 58, 62, 69]);
    expect(chordToMidi('C11/G')).toEqual([55, 60, 67, 70, 74, 77]);
    const v = voiceProgression(['C5', 'F6/9', 'G7b9', 'Am11', 'C7(#9)']);
    expect(v.every((x) => x.length >= 2)).toBe(true);
    expect(v[1]?.map((n) => n % 12).sort((a, b) => a - b)).toEqual(chordPitchClasses('F69'));
  });

  it('identifyChord keeps its conservative vocabulary', () => {
    // C E G Bb Db is C7b9, but identifyChord does not output extended qualities.
    expect(identifyChord([60, 64, 67, 70, 73])?.quality).not.toBe('7b9');
    expect(identifyChord([60, 64, 67, 71])?.symbol).toBe('Cmaj7');
    expect(identifyChord([60, 63, 67, 71])?.quality).not.toBe('mMaj7');
    expect(matchesTarget([60, 63, 67, 71], { symbol: 'CmMaj7' }).ok).toBe(true);
  });

  it('transposes keeping the suffix text exactly', () => {
    expect(transposeChord('C6/9', 2)).toBe('D6/9');
    expect(transposeChord('C7(b9)/E', 5)).toBe('F7(b9)/A');
    expect(transposeChord('CmMaj7', 3)).toBe('EbmMaj7');
    const song = '{key: C}\n[C5]a [C2]b [C6/9]c [C7(b9)]d [Cm(maj7)]e [C7+5]f [Cmaj7#11]g';
    expect(transpose(song, 2)).toBe(
      '{key: D}\n[D5]a [D2]b [D6/9]c [D7(b9)]d [Dm(maj7)]e [D7+5]f [Dmaj7#11]g',
    );
  });

  it('parseChordPro accepts every symbol from the bug report', () => {
    const chords = [
      'C5',
      'C2',
      'C6/9',
      'C69',
      'C7b9',
      'C7#9',
      'C7(b9)',
      'C11',
      'C13',
      'Cadd11',
      'C7b5',
      'C7+5',
      'CmMaj7',
      'Cmaj7#11',
    ];
    const parsed = parseChordPro(chords.map((c) => `[${c}]la`).join(' '));
    expect(parsed.errors).toEqual([]);
  });

  it('renders labels', () => {
    expect(prettyChord('C7b9')).toBe('C7♭9');
    expect(renderChordLabel('Bb6/9', 'name', 'F')).toBe('B♭6/9');
    expect(renderChordLabel('C6/9', 'degree', 'C')).toBe('169');
    expect(renderChordLabel('G7b9', 'roman', 'C')).toBe('V7♭9');
    expect(toRoman('AmMaj7', 'C')).toBe('vimaj7');
    expect(toRoman('Dm11', 'C')).toBe('ii11');
    expect(toRoman('F6/9', 'C')).toBe('IV69');
    expect(toDegree('Dm11', 'C')).toBe('2m11');
    expect(progressionInKey([toDegree('F6/9', 'C'), toDegree('G13/B', 'C')], 'C')).toEqual([
      'F6/9',
      'G13/B',
    ]);
  });
});
