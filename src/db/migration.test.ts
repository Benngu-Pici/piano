import { Dexie } from 'dexie';
import { createDb, migrateSongRowV1 } from './db';

describe('migrateSongRowV1', () => {
  it('maps key/userKey and derives the shortest transpose offset', () => {
    expect(migrateSongRowV1({ key: 'C', userKey: 'D' })).toEqual({
      originalKey: 'C',
      yourKey: 'D',
      transpose: 2,
      labelMode: 'name',
    });
    expect(migrateSongRowV1({ key: 'C', userKey: 'A' }).transpose).toBe(-3);
    expect(migrateSongRowV1({ key: 'Am', userKey: 'F#m' }).transpose).toBe(-3);
    expect(migrateSongRowV1({ key: 'C', userKey: 'F#' }).transpose).toBe(6);
    expect(migrateSongRowV1({ key: 'Eb', userKey: null })).toMatchObject({
      originalKey: 'Eb',
      yourKey: null,
      transpose: 0,
    });
    expect(migrateSongRowV1({}).originalKey).toBe('C');
    expect(migrateSongRowV1({ key: 'C', userKey: '??' }).transpose).toBe(0);
  });
});

describe('db v1 → v2 migration', () => {
  it('reshapes existing songs and adds songPrefs', async () => {
    const name = 'pianoear-migration-test';
    const v1 = new Dexie(name);
    v1.version(1).stores({
      attempts: '++id, feature, sessionId, at, [feature+at]',
      sessions: 'id, feature, startedAt',
      practiceLog: 'date',
      settings: 'key',
      songs: 'id, title, updatedAt',
    });
    await v1.table('songs').bulkAdd([
      {
        id: 'a',
        title: 'Bài A',
        key: 'G',
        chordpro: '[G]la',
        userKey: 'Bb',
        createdAt: 1,
        updatedAt: 2,
      },
      {
        id: 'b',
        title: 'Bài B',
        key: 'Am',
        chordpro: '[Am]la',
        userKey: null,
        createdAt: 1,
        updatedAt: 3,
      },
    ]);
    await v1.table('settings').put({ key: 'keep', value: 1 });
    v1.close();

    const v2 = createDb(name);
    await v2.open();
    expect(v2.verno).toBe(2);
    expect(await v2.songs.get('a')).toEqual({
      id: 'a',
      title: 'Bài A',
      chordpro: '[G]la',
      originalKey: 'G',
      yourKey: 'Bb',
      transpose: 3,
      labelMode: 'name',
      createdAt: 1,
      updatedAt: 2,
    });
    expect(await v2.songs.get('b')).toMatchObject({
      originalKey: 'Am',
      yourKey: null,
      transpose: 0,
    });
    expect(await v2.settings.get('keep')).toEqual({ key: 'keep', value: 1 });
    await v2.songPrefs.put({
      songId: 's',
      yourKey: 'D',
      transpose: 2,
      labelMode: 'degree',
      updatedAt: 5,
    });
    expect(await v2.songPrefs.count()).toBe(1);
    v2.close();
    await Dexie.delete(name);
  });
});
