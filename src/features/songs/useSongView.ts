import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { db, type PianoEarDB } from '@/db/db';
import { keyToString, parseChordPro, parseKey, prettyKey, type Key } from '@/engine';
import { useSettings } from '@/store/settings';
import type {
  SongFontScale,
  SongLabelMode,
  SongViewApi,
  SongViewMeta,
  SongViewState,
} from './contract';
import {
  DEFAULT_SONG_PREFS,
  findSample,
  getSamplePrefs,
  getUserSong,
  saveSongPrefs,
  type SongPrefs,
} from './library';
import { parseErrorMessage } from './messages';
import {
  chordItems,
  chordLabel,
  degreeSummary,
  formatOffset,
  keyInMode,
  keyOptionsFor,
  offsetBetween,
  renderSong,
  sameKey,
  targetKeyOf,
  wrapOffset,
} from './songMath';

export interface SongViewOptions {
  /** Database (tests). Default: the shared app DB. Read once on mount. */
  database?: PianoEarDB;
}

interface LoadedSong {
  meta: SongViewMeta;
  chordpro: string;
  originalKey: Key;
}

type LoadState =
  | { status: 'loading'; id: string }
  | { status: 'not-found'; id: string }
  | { status: 'ready'; id: string; song: LoadedSong };

const noLabel = (symbol: string): string => symbol;

function parseKeySafe(key: string): Key | null {
  try {
    return parseKey(key);
  } catch {
    return null;
  }
}

async function loadSong(
  id: string,
  database: PianoEarDB,
): Promise<{ song: LoadedSong; prefs: SongPrefs } | null> {
  const sample = findSample(id);
  if (sample) {
    return {
      song: {
        meta: {
          id,
          title: sample.title,
          artist: null,
          isSample: true,
          tempo: sample.tempo,
          time: sample.timeSignature,
        },
        chordpro: sample.chordpro,
        originalKey: parseKey(sample.key),
      },
      prefs: await getSamplePrefs(id, database),
    };
  }
  const row = await getUserSong(id, database);
  if (!row) return null;
  const parsed = parseChordPro(row.chordpro);
  return {
    song: {
      meta: {
        id,
        title: row.title,
        artist: row.artist ?? null,
        isSample: false,
        tempo: parsed.meta.tempo ?? null,
        time: parsed.meta.time ?? null,
      },
      chordpro: row.chordpro,
      originalKey: parseKeySafe(row.originalKey) ?? { tonic: 'C', mode: 'major' },
    },
    prefs: { yourKey: row.yourKey, transpose: wrapOffset(row.transpose), labelMode: row.labelMode },
  };
}

/**
 * Headless song view: transposes + parses the song for ChordProView, label modes, "tone của bạn".
 * Every pref change is saved (fire-and-forget) to Dexie; font scale goes to the settings store.
 */
export function useSongView(songId: string, options: SongViewOptions = {}): SongViewApi {
  const database = useRef(options.database ?? db).current;
  const [load, setLoad] = useState<LoadState>({ status: 'loading', id: songId });
  const [prefs, setPrefs] = useState<SongPrefs>(DEFAULT_SONG_PREFS);
  const [storageError, setStorageError] = useState(false);
  const fontScale = useSettings((s) => s.songFontScale);
  const setSongFontScale = useSettings((s) => s.setSongFontScale);

  useEffect(() => {
    let cancelled = false;
    setLoad({ status: 'loading', id: songId });
    loadSong(songId, database).then(
      (res) => {
        if (cancelled) return;
        if (!res) {
          setLoad({ status: 'not-found', id: songId });
          return;
        }
        setPrefs(res.prefs);
        setLoad({ status: 'ready', id: songId, song: res.song });
      },
      () => {
        if (cancelled) return;
        setStorageError(true);
        setLoad({ status: 'not-found', id: songId });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [songId, database]);

  // A stale load (songId just changed) counts as loading.
  const song = load.status === 'ready' && load.id === songId ? load.song : null;
  const status: SongViewState['status'] = load.id !== songId ? 'loading' : load.status;

  const songRef = useRef(song);
  const prefsRef = useRef(prefs);
  useEffect(() => {
    songRef.current = song;
    prefsRef.current = prefs;
  });

  /** Applies a prefs patch to state and saves it. */
  const commit = useCallback(
    (patch: (p: SongPrefs, s: LoadedSong) => Partial<SongPrefs>) => {
      const s = songRef.current;
      if (!s) return;
      const next: SongPrefs = { ...prefsRef.current, ...patch(prefsRef.current, s) };
      next.transpose = wrapOffset(next.transpose);
      prefsRef.current = next;
      setPrefs(next);
      saveSongPrefs(s.meta.id, s.meta.isSample, next, Date.now(), database).catch(() =>
        setStorageError(true),
      );
    },
    [database],
  );

  const rendered = useMemo(
    () => (song ? renderSong(song.chordpro, song.originalKey, prefs.transpose) : null),
    [song, prefs.transpose],
  );
  const currentKey = rendered?.key ?? null;
  const currentKeyStr = currentKey ? keyToString(currentKey) : null;
  const labelMode = prefs.labelMode;

  const renderChord = useCallback(
    (symbol: string) =>
      currentKeyStr === null ? noLabel(symbol) : chordLabel(symbol, labelMode, currentKeyStr),
    [labelMode, currentKeyStr],
  );

  const derived = useMemo(() => {
    if (!song || !rendered) return null;
    return {
      chords: chordItems(rendered.chordSymbols, labelMode, rendered.key),
      degreeSummary: degreeSummary(rendered.chordSymbols, rendered.key),
      keyOptions: keyOptionsFor(song.originalKey),
      parseErrors: rendered.errors.map(parseErrorMessage),
    };
  }, [song, rendered, labelMode]);

  const actions = useMemo(
    () => ({
      transposeUp: () => commit((p) => ({ transpose: p.transpose + 1 })),
      transposeDown: () => commit((p) => ({ transpose: p.transpose - 1 })),
      setOffset: (offset: number) => commit(() => ({ transpose: offset })),
      setKey: (key: string) =>
        commit((_p, s) => {
          const k = keyInMode(key, s.originalKey.mode);
          return k ? { transpose: offsetBetween(s.originalKey, k) } : {};
        }),
      saveYourKey: (key?: string | null) =>
        commit((p, s) => {
          if (key === null) return { yourKey: null };
          const k =
            key === undefined
              ? targetKeyOf(s.originalKey, p.transpose)
              : keyInMode(key, s.originalKey.mode);
          if (!k) return {};
          return { yourKey: keyToString(k), transpose: offsetBetween(s.originalKey, k) };
        }),
      applyYourKey: () =>
        commit((p, s) =>
          p.yourKey === null ? {} : { transpose: offsetBetween(s.originalKey, p.yourKey) },
        ),
      resetToOriginal: () => commit(() => ({ transpose: 0 })),
      setLabelMode: (mode: SongLabelMode) => commit(() => ({ labelMode: mode })),
      toggleDegree: () =>
        commit((p) => ({ labelMode: p.labelMode === 'degree' ? 'name' : 'degree' })),
      setFontScale: (scale: SongFontScale) => setSongFontScale(scale),
    }),
    [commit, setSongFontScale],
  );

  return useMemo((): SongViewApi => {
    const yourKey = song ? prefs.yourKey : null;
    return {
      status,
      song: song?.meta ?? null,
      originalKey: song?.originalKey ?? null,
      originalKeyDisplay: song ? prettyKey(song.originalKey) : '',
      currentKey,
      currentKeyDisplay: currentKey ? prettyKey(currentKey) : '',
      offset: song ? prefs.transpose : 0,
      offsetDisplay: formatOffset(song ? prefs.transpose : 0),
      yourKey,
      yourKeyDisplay:
        yourKey === null ? null : parseKeySafe(yourKey) ? prettyKey(yourKey) : yourKey,
      isYourKey: yourKey !== null && currentKey !== null && sameKey(yourKey, currentKey),
      keyOptions: derived?.keyOptions ?? [],
      labelMode,
      chordProMode: labelMode === 'name' ? 'name' : 'degree',
      fontScale,
      lines: rendered?.lines ?? [],
      renderChord,
      chords: derived?.chords ?? [],
      degreeSummary: derived?.degreeSummary ?? '',
      parseErrors: derived?.parseErrors ?? [],
      storageError,
      ...actions,
    };
  }, [
    status,
    song,
    prefs,
    currentKey,
    derived,
    labelMode,
    fontScale,
    rendered,
    renderChord,
    storageError,
    actions,
  ]);
}
