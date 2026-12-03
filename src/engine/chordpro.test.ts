import { songs } from '../content/songs';
import {
  detectKey,
  isNoChord,
  parseChordPro,
  renderChordLabel,
  songChords,
  songKey,
} from './chordpro';

describe('parseChordPro — lyric lines', () => {
  it('places each chord above the syllable that follows it', () => {
    const s = parseChordPro('[C]Lời [G]bài');
    expect(s.lines).toEqual([
      {
        kind: 'lyric',
        segments: [
          { chord: 'C', text: 'Lời ' },
          { chord: 'G', text: 'bài' },
        ],
      },
    ]);
    expect(s.errors).toEqual([]);
  });

  it('handles leading text, trailing chords, consecutive chords and plain text', () => {
    const s = parseChordPro('Mở [Am]đầu [F][G]\nchỉ có lời\n[N.C.]nói');
    expect(s.lines[0]).toEqual({
      kind: 'lyric',
      segments: [
        { chord: null, text: 'Mở ' },
        { chord: 'Am', text: 'đầu ' },
        { chord: 'F', text: '' },
        { chord: 'G', text: '' },
      ],
    });
    expect(s.lines[1]).toEqual({ kind: 'lyric', segments: [{ chord: null, text: 'chỉ có lời' }] });
    expect(s.lines[2]).toEqual({ kind: 'lyric', segments: [{ chord: 'N.C.', text: 'nói' }] });
    expect(s.errors).toEqual([]);
  });

  it('keeps unknown chords but reports them', () => {
    const s = parseChordPro('ok\n[C]a [Xyz]b [ ]c');
    expect(s.lines[1]).toEqual({
      kind: 'lyric',
      segments: [
        { chord: 'C', text: 'a ' },
        { chord: 'Xyz', text: 'b ' },
        { chord: '', text: 'c' },
      ],
    });
    expect(s.errors).toEqual([
      { line: 2, reason: 'unknown-chord', text: 'Xyz' },
      { line: 2, reason: 'unknown-chord', text: '' },
    ]);
  });

  it('reports an unclosed bracket and keeps the rest as text', () => {
    const s = parseChordPro('[C]một [G hai');
    expect(s.lines[0]).toEqual({
      kind: 'lyric',
      segments: [{ chord: 'C', text: 'một [G hai' }],
    });
    expect(s.errors).toEqual([{ line: 1, reason: 'unclosed-bracket', text: '[G hai' }]);
  });

  it('parses empty lines, skips # comments and handles CRLF', () => {
    const s = parseChordPro('# ghi chú\r\n\r\n[D]x\r\n');
    expect(s.lines).toEqual([
      { kind: 'empty' },
      { kind: 'lyric', segments: [{ chord: 'D', text: 'x' }] },
    ]);
    expect(parseChordPro('').lines).toEqual([{ kind: 'empty' }]);
  });
});

describe('parseChordPro — directives', () => {
  it('collects metadata and emits directive lines', () => {
    const s = parseChordPro(
      [
        '{title: Bài A}',
        '{t: Bài B}',
        '{st: Phụ đề}',
        '{artist: Ai đó}',
        '{key: Bbm}',
        '{tempo: 90}',
        '{capo: 0}',
        '{time: 3/4}',
        '{new_page}',
      ].join('\n'),
    );
    expect(s.meta).toEqual({
      title: 'Bài B',
      subtitle: 'Phụ đề',
      artist: 'Ai đó',
      key: { tonic: 'Bb', mode: 'minor' },
      tempo: 90,
      capo: 0,
      time: '3/4',
      comment: [],
    });
    expect(s.lines[0]).toEqual({ kind: 'directive', name: 'title', value: 'Bài A' });
    expect(s.lines[8]).toEqual({ kind: 'directive', name: 'new_page', value: '' });
    expect(s.errors).toEqual([]);
  });

  it('turns section starts and comments into section lines', () => {
    const s = parseChordPro(
      '{start_of_chorus: ĐK}\n{eoc}\n{soc}\n{sov}\n{sob}\n{c: Nhẹ nhàng}\n{comment_box: Hộp}\n{eov}',
    );
    expect(s.lines).toEqual([
      { kind: 'section', section: 'chorus', label: 'ĐK' },
      { kind: 'directive', name: 'end_of_chorus', value: '' },
      { kind: 'section', section: 'chorus', label: 'Điệp khúc' },
      { kind: 'section', section: 'verse', label: 'Phiên khúc' },
      { kind: 'section', section: 'bridge', label: 'Cầu nối' },
      { kind: 'section', section: 'comment', label: 'Nhẹ nhàng' },
      { kind: 'section', section: 'comment', label: 'Hộp' },
      { kind: 'directive', name: 'end_of_verse', value: '' },
    ]);
    expect(s.meta.comment).toEqual(['Nhẹ nhàng', 'Hộp']);
  });

  it('reports malformed directives and bad values', () => {
    const s = parseChordPro(
      '{title: x\n{}\n{: x}\n{key: H}\n{tempo: nhanh}\n{capo: -1}\n{title:}\n{tempo: 0}\n{capo: 2}',
    );
    expect(s.errors.map((e) => [e.line, e.reason])).toEqual([
      [1, 'bad-directive'],
      [2, 'bad-directive'],
      [3, 'bad-directive'],
      [4, 'bad-directive'],
      [5, 'bad-directive'],
      [6, 'bad-directive'],
      [7, 'bad-directive'],
      [8, 'bad-directive'],
    ]);
    // Unclosed directive is kept as lyric text.
    expect(s.lines[0]).toEqual({ kind: 'lyric', segments: [{ chord: null, text: '{title: x' }] });
    expect(s.meta.key).toBeUndefined();
    expect(s.meta.tempo).toBeUndefined();
    expect(s.meta.capo).toBe(2);
  });
});

describe('sample songs', () => {
  it.each(songs.map((s) => [s.id, s] as const))('%s parses with zero errors', (_id, song) => {
    const parsed = parseChordPro(song.chordpro);
    expect(parsed.errors).toEqual([]);
    expect(parsed.meta.title).toBe(song.title);
    expect(parsed.meta.tempo).toBe(song.tempo);
    expect(parsed.meta.comment).toHaveLength(1);
    expect(parsed.lines.some((l) => l.kind === 'section' && l.section === 'chorus')).toBe(true);
    // Without the key directive the detector should still find the same key.
    const stripped = parseChordPro(song.chordpro.replace(/\{key:[^}]*\}/, ''));
    expect(stripped.meta.key).toBeUndefined();
    expect(songKey(stripped)).toEqual(songKey(parsed));
    expect(songKey(parsed).tonic).toBe(song.key);
  });

  it('lists unique chords in order', () => {
    const first = songs[0];
    expect(first).toBeDefined();
    expect(songChords(parseChordPro(first?.chordpro ?? ''))).toEqual([
      'C',
      'G',
      'Am',
      'F',
      'Em',
      'Fm',
    ]);
    expect(songChords(parseChordPro('[C]a [N.C.]b [Xyz]c [C]d [G/B]'))).toEqual(['C', 'G/B']);
  });
});

describe('detectKey / songKey', () => {
  it('guesses major and minor keys', () => {
    expect(detectKey([])).toEqual({ tonic: 'C', mode: 'major' });
    expect(detectKey(['C', 'G', 'Am', 'F'])).toEqual({ tonic: 'C', mode: 'major' });
    expect(detectKey(['Am', 'Dm', 'E7', 'Am'])).toEqual({ tonic: 'A', mode: 'minor' });
    expect(detectKey(['Eb', 'Bb', 'Cm', 'Ab'])).toEqual({ tonic: 'Eb', mode: 'major' });
    expect(detectKey(['Em', 'C', 'D', 'B7', 'Em'])).toEqual({ tonic: 'E', mode: 'minor' });
    expect(detectKey(['D', 'Bm', 'G', 'A7'])).toEqual({ tonic: 'D', mode: 'major' });
    expect(detectKey(['???', 'F', 'C7', 'F'])).toEqual({ tonic: 'F', mode: 'major' });
  });

  it('prefers the key directive', () => {
    expect(songKey(parseChordPro('{key: Am}\n[C]a [G]b'))).toEqual({ tonic: 'A', mode: 'minor' });
    expect(songKey(parseChordPro('[G]a [C]b [D]c [G]d'))).toEqual({ tonic: 'G', mode: 'major' });
  });
});

describe('renderChordLabel', () => {
  it('renders names, degrees and roman numerals', () => {
    expect(renderChordLabel('Bbm7', 'name', 'F')).toBe('B♭m7');
    expect(renderChordLabel('Bb', 'degree', 'F')).toBe('4');
    expect(renderChordLabel('Bbm', 'degree', 'F')).toBe('4m');
    expect(renderChordLabel('Bbm', 'roman', 'F')).toBe('iv');
    expect(renderChordLabel('Bb', 'degree', 'C')).toBe('♭7');
    expect(renderChordLabel('Bb', 'roman', { tonic: 'C', mode: 'major' })).toBe('♭VII');
    expect(renderChordLabel('D/F#', 'degree', 'G')).toBe('5/7');
    expect(renderChordLabel('Bm7b5', 'degree', 'C')).toBe('7m7♭5');
    expect(renderChordLabel('F#', 'degree', 'C')).toBe('♯4');
  });

  it('returns N.C. and unknown chords unchanged', () => {
    expect(renderChordLabel('N.C.', 'roman', 'C')).toBe('N.C.');
    expect(renderChordLabel('Xyz', 'degree', 'C')).toBe('Xyz');
    expect(renderChordLabel('Cfoo', 'roman', 'C')).toBe('Cfoo');
    expect(isNoChord(' NC ')).toBe(true);
    expect(isNoChord('C')).toBe(false);
  });
});
