import { songs as samples } from '@/content';
import { createDb, type PianoEarDB } from '@/db/db';
import {
  createSong,
  deleteSong,
  getSamplePrefs,
  getUserSong,
  listAllSongs,
  SongValidationError,
  saveSongPrefs,
  updateSong,
  validateDraft,
} from './library';

let database: PianoEarDB;
let n = 0;

beforeEach(async () => {
  n += 1;
  database = createDb(`pianoear-songs-lib-${n}`);
  await database.open();
});
afterEach(() => {
  database.close();
});

const GOOD = '{title: Bài thử}\n{key: G}\n[G]Một [D]hai [Em]ba [C]bốn';

describe('validateDraft', () => {
  it('accepts a valid song and reads title / key from ChordPro', () => {
    expect(validateDraft({ title: '', artist: '', chordpro: GOOD })).toEqual({
      errors: [],
      valid: true,
      title: 'Bài thử',
      artist: null,
      originalKey: 'G',
    });
  });

  it('field title wins and key is detected when there is no {key:}', () => {
    const v = validateDraft({
      title: ' Riêng ',
      artist: 'Tôi',
      chordpro: '[Am]a [Dm]b [E7]c [Am]d',
    });
    expect(v).toMatchObject({ title: 'Riêng', artist: 'Tôi', originalKey: 'Am', errors: [] });
  });

  it('reports parse errors with line + reason message', () => {
    const v = validateDraft({
      title: 'X',
      artist: '',
      chordpro: '[C]ok\n[Hx]lạ\n[G thiếu\n{key: ???}',
    });
    expect(v.errors.map((e) => [e.line, e.reason, e.severity])).toEqual([
      [2, 'unknown-chord', 'warning'],
      [3, 'unclosed-bracket', 'error'],
      [4, 'bad-directive', 'error'],
    ]);
    expect(v.valid).toBe(false);
    expect(v.errors[0]?.message).toBe(
      'Dòng 2: hợp âm lạ "Hx" — vẫn lưu được, hợp âm sẽ hiện đúng như bạn gõ.',
    );
    expect(v.errors[1]?.message).toMatch(/^Không đọc được ChordPro ở dòng 3: /);
  });

  it('unknown chords are warnings only (BUG-014)', () => {
    const v = validateDraft({ title: 'X', artist: '', chordpro: '[C]a [Cxyz]b [Hx]c [G]d' });
    expect(v.errors.map((e) => [e.reason, e.severity, e.text])).toEqual([
      ['unknown-chord', 'warning', 'Cxyz'],
      ['unknown-chord', 'warning', 'Hx'],
    ]);
    expect(v.valid).toBe(true);
    expect(v.originalKey).toBe('C');
    // a warning does not hide a blocking error
    const w = validateDraft({ title: '', artist: '', chordpro: '[Hx]a' });
    expect(w.errors.map((e) => [e.reason, e.severity])).toEqual([
      ['unknown-chord', 'warning'],
      ['missing-title', 'error'],
    ]);
    expect(w.valid).toBe(false);
  });

  it('requires a title and some text', () => {
    expect(
      validateDraft({ title: '', artist: '', chordpro: '[C]la' }).errors.map((e) => e.reason),
    ).toEqual(['missing-title']);
    expect(
      validateDraft({ title: 'X', artist: '', chordpro: '  ' }).errors.map((e) => e.reason),
    ).toEqual(['empty']);
  });
});

describe('CRUD', () => {
  it('creates, lists, updates and deletes user songs', async () => {
    const a = await createSong({ title: '', artist: 'Ai', chordpro: GOOD }, 100, database);
    expect(a).toMatchObject({
      title: 'Bài thử',
      artist: 'Ai',
      originalKey: 'G',
      yourKey: null,
      transpose: 0,
      labelMode: 'name',
      createdAt: 100,
      updatedAt: 100,
    });
    const b = await createSong({ title: 'Sau', artist: '', chordpro: '[C]x' }, 200, database);
    expect(b).not.toHaveProperty('artist');

    const all = await listAllSongs(database);
    expect(all.samples.map((s) => s.id)).toEqual(samples.map((s) => s.id));
    expect(all.samples.every((s) => s.isSample)).toBe(true);
    expect(all.userSongs.map((s) => s.title)).toEqual(['Sau', 'Bài thử']); // newest first

    const edited = await updateSong(
      a.id,
      { title: 'Bài thử 2', artist: '', chordpro: GOOD.replace('Một', 'Mười') },
      300,
      database,
    );
    expect(edited).toMatchObject({ title: 'Bài thử 2', createdAt: 100, updatedAt: 300 });
    expect(edited).not.toHaveProperty('artist');
    expect(
      await updateSong('missing', { title: 'x', artist: '', chordpro: '[C]a' }, 1, database),
    ).toBeNull();

    await deleteSong(a.id, database);
    expect(await getUserSong(a.id, database)).toBeUndefined();
    expect((await listAllSongs(database)).userSongs).toHaveLength(1);
  });

  it('rejects invalid drafts', async () => {
    const err: unknown = await createSong(
      { title: 'X', artist: '', chordpro: '[Hx]a [G' },
      1,
      database,
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SongValidationError);
    // only blocking errors are reported
    expect((err as SongValidationError).errors.map((e) => e.reason)).toEqual(['unclosed-bracket']);
    await expect(
      createSong({ title: '', artist: '', chordpro: '[C]a' }, 1, database),
    ).rejects.toBeInstanceOf(SongValidationError);
    expect(await database.songs.count()).toBe(0);
  });

  it('saves songs with unknown chords as written (BUG-014)', async () => {
    const text = '{key: C}\n[C]a [Cxyz]b [Hx]c';
    const s = await createSong({ title: 'Lạ', artist: '', chordpro: text }, 1, database);
    expect(s).toMatchObject({ chordpro: text, originalKey: 'C' });
    const u = await updateSong(s.id, { title: 'Lạ 2', artist: '', chordpro: text }, 2, database);
    expect(u).toMatchObject({ title: 'Lạ 2' });
    expect(await database.songs.count()).toBe(1);
  });

  it('keeps / clears yourKey when the original key changes', async () => {
    const s = await createSong({ title: 'K', artist: '', chordpro: '{key: C}\n[C]a' }, 1, database);
    await saveSongPrefs(
      s.id,
      false,
      { yourKey: 'D', transpose: 2, labelMode: 'degree' },
      2,
      database,
    );
    const toG = await updateSong(
      s.id,
      { title: 'K', artist: '', chordpro: '{key: G}\n[G]a' },
      3,
      database,
    );
    expect(toG).toMatchObject({
      originalKey: 'G',
      yourKey: 'D',
      transpose: -5,
      labelMode: 'degree',
    });
    const toMinor = await updateSong(
      s.id,
      { title: 'K', artist: '', chordpro: '{key: Am}\n[Am]a' },
      4,
      database,
    );
    expect(toMinor).toMatchObject({ originalKey: 'Am', yourKey: null, transpose: 0 });
  });
});

describe('prefs', () => {
  it('saves sample prefs in songPrefs and user prefs on the row', async () => {
    const sampleId = samples[0]?.id ?? '';
    expect(await getSamplePrefs(sampleId, database)).toEqual({
      yourKey: null,
      transpose: 0,
      labelMode: 'name',
    });
    await saveSongPrefs(
      sampleId,
      true,
      { yourKey: 'D', transpose: 14, labelMode: 'roman' },
      9,
      database,
    );
    expect(await getSamplePrefs(sampleId, database)).toEqual({
      yourKey: 'D',
      transpose: 2,
      labelMode: 'roman',
    });
    expect((await listAllSongs(database)).samples[0]?.yourKeyDisplay).toBe('D');

    const s = await createSong({ title: 'U', artist: '', chordpro: '[C]a' }, 1, database);
    await saveSongPrefs(
      s.id,
      false,
      { yourKey: 'Eb', transpose: 3, labelMode: 'degree' },
      9,
      database,
    );
    expect(await getUserSong(s.id, database)).toMatchObject({
      yourKey: 'Eb',
      transpose: 3,
      labelMode: 'degree',
      updatedAt: 1,
    });
    expect(await database.songPrefs.count()).toBe(1);
  });
});
