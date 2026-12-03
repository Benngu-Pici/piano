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
    expect(v.errors.map((e) => [e.line, e.reason])).toEqual([
      [2, 'unknown-chord'],
      [3, 'unclosed-bracket'],
      [4, 'bad-directive'],
    ]);
    expect(v.errors[0]?.message).toBe('Không đọc được ChordPro ở dòng 2: hợp âm lạ "Hx"');
    expect(v.errors[1]?.message).toMatch(/^Không đọc được ChordPro ở dòng 3: /);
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
    await expect(
      createSong({ title: 'X', artist: '', chordpro: '[Hx]a' }, 1, database),
    ).rejects.toBeInstanceOf(SongValidationError);
    expect(await database.songs.count()).toBe(0);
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
