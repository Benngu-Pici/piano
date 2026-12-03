import { act, renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db/db';
import { useSettings } from '@/store/settings';
import type { ChordProViewProps } from '@/ui/ChordProView';
import { createSong } from './library';
import { useSongView } from './useSongView';

const SAMPLE = 'mau-chieu-pho-nho'; // key C: C G Am F …

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  useSettings.getState().reset();
});

async function ready(id: string) {
  const hook = renderHook(({ songId }) => useSongView(songId), { initialProps: { songId: id } });
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  return hook;
}

describe('useSongView', () => {
  it('transposes a sample, wraps offsets and saves prefs in songPrefs', async () => {
    const { result, unmount } = await ready(SAMPLE);
    expect(result.current.song).toMatchObject({ id: SAMPLE, isSample: true, tempo: 72 });
    expect(result.current.currentKeyDisplay).toBe('C');
    expect(result.current.degreeSummary).toBe('1–5–6m–4–3m–4m');
    expect(result.current.chords.map((c) => c.label).slice(0, 4)).toEqual(['C', 'G', 'Am', 'F']);

    act(() => result.current.transposeUp());
    expect(result.current.offset).toBe(1);
    expect(result.current.offsetDisplay).toBe('+1');
    expect(result.current.currentKeyDisplay).toBe('D♭');
    expect(result.current.chords.map((c) => c.symbol).slice(0, 4)).toEqual([
      'Db',
      'Ab',
      'Bbm',
      'Gb',
    ]);
    expect(result.current.degreeSummary).toBe('1–5–6m–4–3m–4m');

    // the lines fed to ChordProView are transposed too
    const props: ChordProViewProps = {
      lines: result.current.lines,
      renderChord: result.current.renderChord,
      mode: result.current.chordProMode,
      fontScale: result.current.fontScale,
    };
    const first = props.lines.find((l) => l.kind === 'lyric');
    expect(first?.kind === 'lyric' && first.segments[0]?.chord).toBe('Db');
    expect(props.renderChord('Bbm')).toBe('B♭m');

    act(() => result.current.setOffset(11));
    act(() => result.current.transposeUp());
    expect(result.current.offset).toBe(0);
    act(() => result.current.setOffset(-11));
    act(() => result.current.transposeDown());
    expect(result.current.offset).toBe(0);
    act(() => result.current.transposeDown());
    expect(result.current.currentKeyDisplay).toBe('B');

    await waitFor(async () =>
      expect(await db.songPrefs.get(SAMPLE)).toMatchObject({ transpose: -1, yourKey: null }),
    );
    unmount();
    const again = await ready(SAMPLE);
    expect(again.result.current.offset).toBe(-1);
  });

  it('handles "tone của bạn"', async () => {
    const { result } = await ready(SAMPLE);
    act(() => result.current.saveYourKey('D'));
    expect(result.current).toMatchObject({ yourKey: 'D', offset: 2, isYourKey: true });
    act(() => result.current.resetToOriginal());
    expect(result.current).toMatchObject({ offset: 0, yourKey: 'D', isYourKey: false });
    act(() => result.current.applyYourKey());
    expect(result.current.offset).toBe(2);
    act(() => result.current.saveYourKey('A#')); // spelled conventionally, shortest offset
    expect(result.current).toMatchObject({ yourKey: 'Bb', offset: -2, yourKeyDisplay: 'B♭' });
    act(() => result.current.setKey('F'));
    act(() => result.current.saveYourKey());
    expect(result.current.yourKey).toBe('F');
    act(() => result.current.saveYourKey(null));
    expect(result.current).toMatchObject({ yourKey: null, offset: 5 });
    await waitFor(async () =>
      expect(await db.songPrefs.get(SAMPLE)).toMatchObject({ yourKey: null, transpose: 5 }),
    );
  });

  it('label modes and font scale', async () => {
    const { result } = await ready(SAMPLE);
    act(() => result.current.toggleDegree());
    expect(result.current.labelMode).toBe('degree');
    expect(result.current.chordProMode).toBe('degree');
    expect(result.current.renderChord('Am')).toBe('6m');
    expect(result.current.chords.map((c) => c.label).slice(0, 4)).toEqual(['1', '5', '6m', '4']);
    act(() => result.current.transposeUp());
    expect(result.current.renderChord('Bbm')).toBe('6m'); // degree uses the current key
    act(() => result.current.setLabelMode('roman'));
    expect(result.current.renderChord('Bbm')).toBe('vi');
    expect(result.current.chordProMode).toBe('degree');
    act(() => result.current.toggleDegree());
    expect(result.current.labelMode).toBe('degree');
    act(() => result.current.toggleDegree());
    expect(result.current.labelMode).toBe('name');
    expect(result.current.renderChord('Bbm')).toBe('B♭m');

    act(() => result.current.setFontScale(1.5));
    expect(result.current.fontScale).toBe(1.5);
    expect(useSettings.getState().songFontScale).toBe(1.5);
  });

  it('shows unknown chords as written, transposed when the root is readable (BUG-014)', async () => {
    const s = await createSong(
      { title: 'Lạ', artist: '', chordpro: '{key: C}\n[C]a [Cxyz]b [Hx]c [G]d' },
      1,
      db,
    );
    const { result } = await ready(s.id);
    const chordsOf = () =>
      result.current.lines.flatMap((l) =>
        l.kind === 'lyric'
          ? l.segments.flatMap((seg) => (seg.chord === null ? [] : [seg.chord]))
          : [],
      );
    expect(chordsOf()).toEqual(['C', 'Cxyz', 'Hx', 'G']);
    expect(result.current.renderChord('Cxyz')).toBe('Cxyz');
    expect(result.current.chords.map((c) => c.symbol)).toEqual(['C', 'G']);
    expect(result.current.parseErrors.map((e) => [e.reason, e.severity])).toEqual([
      ['unknown-chord', 'warning'],
      ['unknown-chord', 'warning'],
    ]);
    act(() => result.current.transposeUp());
    act(() => result.current.transposeUp());
    expect(chordsOf()).toEqual(['D', 'Dxyz', 'Hx', 'A']);
    act(() => result.current.setLabelMode('degree'));
    expect(result.current.renderChord('Dxyz')).toBe('Dxyz');
    expect(result.current.renderChord('Hx')).toBe('Hx');
  });

  it('stores prefs of user songs on their row; unknown id → not-found', async () => {
    const s = await createSong(
      { title: 'Của tôi', artist: '', chordpro: '{key: Am}\n[Am]a [E7]b' },
      1,
      db,
    );
    const { result, rerender } = await ready(s.id);
    expect(result.current.song).toMatchObject({ isSample: false, title: 'Của tôi' });
    expect(result.current.keyOptions.every((o) => o.key.endsWith('m'))).toBe(true);
    act(() => result.current.saveYourKey('C'));
    expect(result.current.yourKey).toBe('Cm');
    expect(result.current.chords.map((c) => c.symbol)).toEqual(['Cm', 'G7']);
    await waitFor(async () =>
      expect(await db.songs.get(s.id)).toMatchObject({ yourKey: 'Cm', transpose: 3 }),
    );
    expect(await db.songPrefs.count()).toBe(0);

    rerender({ songId: 'nope' });
    await waitFor(() => expect(result.current.status).toBe('not-found'));
    expect(result.current.lines).toEqual([]);
  });
});
