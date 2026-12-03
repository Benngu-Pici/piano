/**
 * Song library logic: draft validation (pure) + Dexie repository (`songs`, `songPrefs`).
 * Every repo function takes the database as last argument (tests use isolated DBs).
 */
import { songs as sampleSongs, type Song } from '@/content';
import {
  createId,
  db,
  type PianoEarDB,
  type SongLabelMode,
  type SongPrefRow,
  type SongRow,
} from '@/db/db';
import { keyToString, parseChordPro, parseKey, prettyKey, songKey } from '@/engine';
import type { SongDraft, SongEditorError, SongListItem } from './contract';
import { draftError, hasBlockingError, parseErrorMessage } from './messages';
import { offsetBetween, wrapOffset } from './songMath';

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

export interface DraftValidation {
  /** Errors and warnings; only `severity: 'error'` blocks saving. */
  errors: SongEditorError[];
  /** True when no error blocks saving (unknown-chord warnings are allowed). */
  valid: boolean;
  /** Field title, else `{title:}`; '' when none. */
  title: string;
  artist: string | null;
  /** ASCII original key, null when the text is empty. */
  originalKey: string | null;
}

/**
 * Validates a draft with `parseChordPro`: parse problems (line + reason), title, non-empty text.
 * Unknown chord symbols are warnings (BUG-014): they do not make the draft invalid.
 */
export function validateDraft(draft: SongDraft): DraftValidation {
  const text = draft.chordpro;
  if (text.trim() === '') {
    return {
      errors: [draftError('empty')],
      valid: false,
      title: draft.title.trim(),
      artist: draft.artist.trim() || null,
      originalKey: null,
    };
  }
  const parsed = parseChordPro(text);
  const errors = parsed.errors.map(parseErrorMessage);
  const title = draft.title.trim() || parsed.meta.title?.trim() || '';
  if (title === '') errors.push(draftError('missing-title'));
  const artist = draft.artist.trim() || parsed.meta.artist?.trim() || null;
  const originalKey = keyToString(songKey(parsed));
  return { errors, valid: !hasBlockingError(errors), title, artist, originalKey };
}

/* ------------------------------------------------------------------ */
/* Samples                                                             */
/* ------------------------------------------------------------------ */

export function findSample(id: string): Song | undefined {
  return sampleSongs.find((s) => s.id === id);
}

export function isSampleId(id: string): boolean {
  return findSample(id) !== undefined;
}

/* ------------------------------------------------------------------ */
/* List items                                                          */
/* ------------------------------------------------------------------ */

function displayKey(key: string | null): string | null {
  if (key === null) return null;
  try {
    return prettyKey(key);
  } catch {
    return key;
  }
}

export function sampleListItem(s: Song, prefs: SongPrefRow | undefined): SongListItem {
  return {
    id: s.id,
    title: s.title,
    artist: null,
    isSample: true,
    originalKey: s.key,
    originalKeyDisplay: displayKey(s.key) ?? s.key,
    yourKeyDisplay: displayKey(prefs?.yourKey ?? null),
    updatedAt: null,
  };
}

export function userListItem(row: SongRow): SongListItem {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist ?? null,
    isSample: false,
    originalKey: row.originalKey,
    originalKeyDisplay: displayKey(row.originalKey) ?? row.originalKey,
    yourKeyDisplay: displayKey(row.yourKey),
    updatedAt: row.updatedAt,
  };
}

/** User songs, newest edit first. */
export async function listUserSongs(database: PianoEarDB = db): Promise<SongRow[]> {
  return (await database.songs.orderBy('updatedAt').reverse().toArray()) as SongRow[];
}

/** Sample items with their saved prefs, then user items. */
export async function listAllSongs(database: PianoEarDB = db): Promise<{
  samples: SongListItem[];
  userSongs: SongListItem[];
}> {
  const [prefs, rows] = await Promise.all([database.songPrefs.toArray(), listUserSongs(database)]);
  const bySong = new Map(prefs.map((p) => [p.songId, p]));
  return {
    samples: sampleSongs.map((s) => sampleListItem(s, bySong.get(s.id))),
    userSongs: rows.map(userListItem),
  };
}

/* ------------------------------------------------------------------ */
/* CRUD (user songs)                                                   */
/* ------------------------------------------------------------------ */

export class SongValidationError extends Error {
  constructor(readonly errors: SongEditorError[]) {
    super(errors.map((e) => e.message).join('\n'));
    this.name = 'SongValidationError';
  }
}

function validOrThrow(draft: SongDraft): DraftValidation & { originalKey: string } {
  const v = validateDraft(draft);
  if (!v.valid || v.originalKey === null) {
    throw new SongValidationError(v.errors.filter((e) => e.severity === 'error'));
  }
  return { ...v, originalKey: v.originalKey };
}

/** Adds a user song; throws {@link SongValidationError} when the draft has a blocking error. */
export async function createSong(
  draft: SongDraft,
  now: number = Date.now(),
  database: PianoEarDB = db,
): Promise<SongRow> {
  const v = validOrThrow(draft);
  const row: SongRow = {
    id: createId(),
    title: v.title,
    ...(v.artist !== null ? { artist: v.artist } : {}),
    chordpro: draft.chordpro,
    originalKey: v.originalKey,
    yourKey: null,
    transpose: 0,
    labelMode: 'name',
    createdAt: now,
    updatedAt: now,
  };
  await database.songs.add(row);
  return row;
}

/**
 * Edits a user song. When the original key changes, "tone của bạn" is kept if it has the same
 * mode (offset recomputed), else cleared; the saved offset is reset to that key (or 0).
 * Resolves with the new row, or null when the song does not exist.
 */
export async function updateSong(
  id: string,
  draft: SongDraft,
  now: number = Date.now(),
  database: PianoEarDB = db,
): Promise<SongRow | null> {
  const v = validOrThrow(draft);
  return database.transaction('rw', database.songs, async () => {
    const prev = await database.songs.get(id);
    if (!prev) return null;
    let { yourKey, transpose } = prev;
    if (prev.originalKey !== v.originalKey) {
      const mode = parseKey(v.originalKey).mode;
      const sameMode = yourKey !== null && parseKey(yourKey).mode === mode;
      yourKey = sameMode ? yourKey : null;
      transpose = yourKey !== null ? offsetBetween(v.originalKey, yourKey) : 0;
    }
    const row: SongRow = {
      id,
      title: v.title,
      ...(v.artist !== null ? { artist: v.artist } : {}),
      chordpro: draft.chordpro,
      originalKey: v.originalKey,
      yourKey,
      transpose,
      labelMode: prev.labelMode,
      createdAt: prev.createdAt,
      updatedAt: now,
    };
    await database.songs.put(row);
    return row;
  });
}

export async function deleteSong(id: string, database: PianoEarDB = db): Promise<void> {
  await database.songs.delete(id);
}

export async function getUserSong(
  id: string,
  database: PianoEarDB = db,
): Promise<SongRow | undefined> {
  return database.songs.get(id);
}

/* ------------------------------------------------------------------ */
/* View prefs                                                          */
/* ------------------------------------------------------------------ */

export interface SongPrefs {
  yourKey: string | null;
  transpose: number;
  labelMode: SongLabelMode;
}

export const DEFAULT_SONG_PREFS: Readonly<SongPrefs> = {
  yourKey: null,
  transpose: 0,
  labelMode: 'name',
};

/** Prefs of a sample song (defaults when never saved). */
export async function getSamplePrefs(
  songId: string,
  database: PianoEarDB = db,
): Promise<SongPrefs> {
  const row = await database.songPrefs.get(songId);
  return row
    ? { yourKey: row.yourKey, transpose: wrapOffset(row.transpose), labelMode: row.labelMode }
    : { ...DEFAULT_SONG_PREFS };
}

/**
 * Saves view prefs: on the `songs` row for user songs, in `songPrefs` for samples.
 * Does not touch `updatedAt` of user songs (that tracks content edits).
 */
export async function saveSongPrefs(
  songId: string,
  isSample: boolean,
  prefs: SongPrefs,
  now: number = Date.now(),
  database: PianoEarDB = db,
): Promise<void> {
  const clean: SongPrefs = { ...prefs, transpose: wrapOffset(prefs.transpose) };
  if (isSample) {
    await database.songPrefs.put({ songId, ...clean, updatedAt: now });
  } else {
    await database.songs.update(songId, clean);
  }
}
