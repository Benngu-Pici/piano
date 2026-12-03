import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { strings, t } from '@/content';
import { db, type PianoEarDB } from '@/db/db';
import { prettyKey } from '@/engine';
import type {
  PendingDelete,
  SongDraft,
  SongEditorState,
  SongLibraryApi,
  SongListItem,
} from './contract';
import {
  createSong,
  deleteSong,
  getUserSong,
  listAllSongs,
  updateSong,
  validateDraft,
} from './library';
import { matchesQuery } from './songMath';

export interface SongLibraryOptions {
  /** Database (tests). Default: the shared app DB. Read once on mount. */
  database?: PianoEarDB;
}

interface EditorCore extends SongDraft {
  open: boolean;
  mode: 'new' | 'edit';
  songId: string | null;
  saving: boolean;
}

const CLOSED: EditorCore = {
  open: false,
  mode: 'new',
  songId: null,
  saving: false,
  title: '',
  artist: '',
  chordpro: '',
};

function safePrettyKey(key: string | null): string | null {
  if (key === null) return null;
  try {
    return prettyKey(key);
  } catch {
    return key;
  }
}

/**
 * Headless Kho bài: sample + user songs, search, add/edit with live ChordPro validation, delete
 * with confirmation. Writes go to Dexie `songs`; failures set `storageError`.
 */
export function useSongLibrary(options: SongLibraryOptions = {}): SongLibraryApi {
  const database = useRef(options.database ?? db).current;
  const [lists, setLists] = useState<{ samples: SongListItem[]; userSongs: SongListItem[] } | null>(
    null,
  );
  const [query, setQuery] = useState('');
  const [core, setCore] = useState<EditorCore>(CLOSED);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [storageError, setStorageError] = useState(false);
  const mounted = useRef(true);

  const reload = useCallback(async () => {
    try {
      const next = await listAllSongs(database);
      if (mounted.current) setLists(next);
    } catch {
      if (mounted.current) {
        setStorageError(true);
        setLists((prev) => prev ?? { samples: [], userSongs: [] });
      }
    }
  }, [database]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
    };
  }, [reload]);

  const { open, title, artist, chordpro } = core;
  const validation = useMemo(
    () => (open ? validateDraft({ title, artist, chordpro }) : null),
    [open, title, artist, chordpro],
  );

  const editor: SongEditorState = useMemo(() => {
    const errors = validation?.errors ?? [];
    return {
      ...core,
      errors,
      resolvedTitle: validation?.title ?? '',
      detectedKey: validation?.originalKey ?? null,
      detectedKeyDisplay: safePrettyKey(validation?.originalKey ?? null),
      canSave: core.open && validation !== null && validation.valid && !core.saving,
    };
  }, [core, validation]);

  const openNew = useCallback(() => {
    setCore({ ...CLOSED, open: true, mode: 'new' });
  }, []);

  const openEdit = useCallback(
    (id: string) => {
      void getUserSong(id, database).then(
        (row) => {
          if (!row || !mounted.current) return;
          setCore({
            open: true,
            mode: 'edit',
            songId: id,
            saving: false,
            title: row.title,
            artist: row.artist ?? '',
            chordpro: row.chordpro,
          });
        },
        () => setStorageError(true),
      );
    },
    [database],
  );

  const updateDraft = useCallback((patch: Partial<SongDraft>) => {
    setCore((c) => ({ ...c, ...patch }));
  }, []);

  const closeEditor = useCallback(() => setCore(CLOSED), []);

  const coreRef = useRef(core);
  coreRef.current = core;

  const saveDraft = useCallback(async (): Promise<string | null> => {
    const c = coreRef.current;
    if (!c.open || c.saving) return null;
    if (!validateDraft(c).valid) return null;
    setCore((prev) => ({ ...prev, saving: true }));
    const draft: SongDraft = { title: c.title, artist: c.artist, chordpro: c.chordpro };
    try {
      const row =
        c.mode === 'edit' && c.songId !== null
          ? await updateSong(c.songId, draft, Date.now(), database)
          : await createSong(draft, Date.now(), database);
      if (mounted.current) setCore(CLOSED);
      await reload();
      return row?.id ?? null;
    } catch {
      if (mounted.current) {
        setStorageError(true);
        setCore((prev) => ({ ...prev, saving: false }));
      }
      return null;
    }
  }, [database, reload]);

  const listsRef = useRef(lists);
  listsRef.current = lists;

  const requestDelete = useCallback((id: string) => {
    const item = listsRef.current?.userSongs.find((s) => s.id === id);
    if (!item) return;
    setPendingDelete({
      id,
      title: item.title,
      message: t(strings.songs.deleteConfirm, { title: item.title }),
    });
  }, []);

  const pendingRef = useRef(pendingDelete);
  pendingRef.current = pendingDelete;

  const confirmDelete = useCallback(async () => {
    const p = pendingRef.current;
    if (!p) return;
    setPendingDelete(null);
    try {
      await deleteSong(p.id, database);
      if (coreRef.current.songId === p.id) setCore(CLOSED);
    } catch {
      setStorageError(true);
    }
    await reload();
  }, [database, reload]);

  const cancelDelete = useCallback(() => setPendingDelete(null), []);

  return useMemo((): SongLibraryApi => {
    const samples = (lists?.samples ?? []).filter((s) => matchesQuery(s.title, s.artist, query));
    const userSongs = (lists?.userSongs ?? []).filter((s) =>
      matchesQuery(s.title, s.artist, query),
    );
    return {
      status: lists === null ? 'loading' : 'ready',
      query,
      items: [...samples, ...userSongs],
      samples,
      userSongs,
      totalUserSongs: lists?.userSongs.length ?? 0,
      editor,
      pendingDelete,
      storageError,
      setQuery,
      openNew,
      openEdit,
      updateDraft,
      saveDraft,
      closeEditor,
      requestDelete,
      confirmDelete,
      cancelDelete,
      reload,
    };
  }, [
    lists,
    query,
    editor,
    pendingDelete,
    storageError,
    openNew,
    openEdit,
    updateDraft,
    saveDraft,
    closeEditor,
    requestDelete,
    confirmDelete,
    cancelDelete,
    reload,
  ]);
}
