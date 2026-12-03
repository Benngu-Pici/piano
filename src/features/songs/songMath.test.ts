import { prettyKey } from '@/engine';
import {
  chordItems,
  chordLabel,
  degreeSummary,
  formatOffset,
  keyInMode,
  keyOptionsFor,
  matchesQuery,
  normalizeSearch,
  offsetBetween,
  renderSong,
  rootDegree,
  sameKey,
  targetKeyOf,
  wrapOffset,
} from './songMath';

const SONG = `{title: Thử}
{key: C}
[C]Một [G]hai [Am]ba [F]bốn
[C]Năm [G/B]sáu [Bb]bảy [Fm]tám`;

describe('offsets', () => {
  it('wraps into −11..11', () => {
    expect(wrapOffset(0)).toBe(0);
    expect(wrapOffset(11)).toBe(11);
    expect(wrapOffset(12)).toBe(0);
    expect(wrapOffset(-11)).toBe(-11);
    expect(wrapOffset(-12)).toBe(0);
    expect(wrapOffset(13)).toBe(1);
    expect(wrapOffset(-13)).toBe(-1);
    expect(Object.is(wrapOffset(-24), 0)).toBe(true);
  });

  it('formats offsets', () => {
    expect(formatOffset(2)).toBe('+2');
    expect(formatOffset(-3)).toBe('−3');
    expect(formatOffset(0)).toBe('0');
  });

  it('computes the shortest offset between keys (yourKey math)', () => {
    expect(offsetBetween('C', 'D')).toBe(2);
    expect(offsetBetween('C', 'A')).toBe(-3);
    expect(offsetBetween('C', 'F#')).toBe(6);
    expect(offsetBetween('C', 'Gb')).toBe(6);
    expect(offsetBetween('G', 'Bb')).toBe(3);
    expect(offsetBetween('Am', 'Em')).toBe(-5);
    expect(offsetBetween('F', 'F')).toBe(0);
    // round trip: original + offset → your key
    for (const to of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'])
      expect(sameKey(targetKeyOf('G', offsetBetween('G', to)), to)).toBe(true);
  });

  it('transposes keys with conventional spelling and keeps the mode', () => {
    expect(targetKeyOf('C', 1)).toEqual({ tonic: 'Db', mode: 'major' });
    expect(targetKeyOf('C', -1)).toEqual({ tonic: 'B', mode: 'major' });
    expect(targetKeyOf('Am', 1)).toEqual({ tonic: 'Bb', mode: 'minor' });
    expect(targetKeyOf('C', 12)).toEqual({ tonic: 'C', mode: 'major' });
  });

  it('normalises a picked key to the song mode', () => {
    expect(keyInMode('D#', 'major')).toEqual({ tonic: 'Eb', mode: 'major' });
    expect(keyInMode('C', 'minor')).toEqual({ tonic: 'C', mode: 'minor' });
    expect(keyInMode('nope', 'major')).toBeNull();
  });

  it('lists 12 key options with offsets', () => {
    const opts = keyOptionsFor('G');
    expect(opts).toHaveLength(12);
    expect(opts.find((o) => o.isOriginal)).toMatchObject({ key: 'G', offset: 0 });
    expect(opts.find((o) => o.key === 'Bb')).toMatchObject({ label: 'B♭', offset: 3 });
    expect(keyOptionsFor('Am').every((o) => o.key.endsWith('m'))).toBe(true);
  });
});

describe('renderSong', () => {
  it('transposes then parses, spelled in the target key', () => {
    const r = renderSong(SONG, 'C', 3);
    expect(r.key).toEqual({ tonic: 'Eb', mode: 'major' });
    expect(r.chordSymbols).toEqual(['Eb', 'Bb', 'Cm', 'Ab', 'Bb/D', 'Db', 'Abm']);
    expect(r.errors).toEqual([]);
    const lyric = r.lines.find((l) => l.kind === 'lyric');
    expect(lyric).toMatchObject({
      segments: [{ chord: 'Eb', text: 'Một ' }, { chord: 'Bb' }, {}, {}],
    });
  });

  it('offset 0 keeps the song as written', () => {
    expect(renderSong(SONG, 'C', 0).chordSymbols).toEqual(['C', 'G', 'Am', 'F', 'G/B', 'Bb', 'Fm']);
    expect(renderSong(SONG, 'C', -12).key.tonic).toBe('C');
  });

  it('works for minor songs', () => {
    const r = renderSong('{key: Am}\n[Am]a [Dm]b [E7]c', 'Am', 2);
    expect(r.chordSymbols).toEqual(['Bm', 'Em', 'F#7']);
    expect(prettyKey(r.key)).toBe('Bm');
  });
});

describe('label modes', () => {
  it('renders name / degree / roman in the current key', () => {
    expect(chordLabel('Bbm7', 'name', 'Eb')).toBe('B♭m7');
    expect(chordLabel('Cm', 'degree', 'Eb')).toBe('6m');
    expect(chordLabel('Cm', 'roman', 'Eb')).toBe('vi');
    expect(chordLabel('Db', 'degree', 'Eb')).toBe('♭7');
    expect(chordLabel('Db', 'roman', 'Eb')).toBe('♭VII');
    expect(chordLabel('N.C.', 'degree', 'C')).toBe('N.C.');
  });

  it('builds chord strip items', () => {
    expect(chordItems(['Eb', 'Cm'], 'degree', 'Eb')).toEqual([
      { symbol: 'Eb', label: '1', name: 'E♭' },
      { symbol: 'Cm', label: '6m', name: 'Cm' },
    ]);
  });

  it('finds root degrees', () => {
    expect(rootDegree('Am', 'C')).toBe('6');
    expect(rootDegree('Bb', 'C')).toBe('♭7');
    expect(rootDegree('N.C.', 'C')).toBeNull();
  });

  it('summarises distinct degree labels, keeping quality and dropping slash bass', () => {
    expect(degreeSummary(['C', 'G', 'Am', 'F'], 'C')).toBe('1–5–6m–4');
    // F and Fm stay distinct; E7 keeps its quality; G/B collapses into G
    expect(degreeSummary(['C', 'F', 'Fm', 'E7', 'G/B', 'G', 'N.C.'], 'C')).toBe('1–4–4m–37–5');
    expect(degreeSummary(renderSong(SONG, 'C', 5).chordSymbols, targetKeyOf('C', 5))).toBe(
      '1–5–6m–4–♭7–4m',
    );
    expect(degreeSummary(['Am', 'Dm', 'E7'], 'Am')).toBe(
      ['Am', 'Dm', 'E7'].map((c) => chordLabel(c, 'degree', 'Am')).join('–'),
    );
    expect(degreeSummary([], 'C')).toBe('');
  });
});

describe('search', () => {
  it('is case- and accent-insensitive', () => {
    expect(normalizeSearch('  Chiều PHỐ nhỏ Đêm ')).toBe('chieu pho nho dem');
    expect(matchesQuery('Chiều phố nhỏ (lời mẫu)', null, 'chieu pho')).toBe(true);
    expect(matchesQuery('Bến sông quê', 'Ai đó', 'ai do')).toBe(true);
    expect(matchesQuery('Bến sông quê', null, 'mùa đông')).toBe(false);
    expect(matchesQuery('X', null, '  ')).toBe(true);
  });
});
