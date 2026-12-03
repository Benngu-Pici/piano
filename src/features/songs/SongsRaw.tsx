import { useState } from 'react';
import { strings, t } from '@/content';
import type { SongLibraryApi, SongListItem } from './contract';
import { songText } from './messages';
import { SongViewRaw } from './SongViewRaw';
import { useSongLibrary } from './useSongLibrary';

export interface SongsRawProps {
  /** Called when a song is opened (route navigation). Without it the view opens inline. */
  onOpenSong?: (id: string) => void;
}

function SongRow({
  item,
  lib,
  onOpen,
}: {
  item: SongListItem;
  lib: SongLibraryApi;
  onOpen: (id: string) => void;
}) {
  return (
    <li data-testid="song-item">
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        aria-label={`${songText('openSong')}: ${item.title}`}
      >
        {item.title}
      </button>
      {item.isSample && ` [${strings.common.sampleLyricsBadge}]`}
      {item.artist && ` — ${item.artist}`}
      {` · ${t(strings.common.keyOf, { key: item.originalKeyDisplay })}`}
      {item.yourKeyDisplay !== null && ` · ${strings.songs.yourKey}: ${item.yourKeyDisplay}`}
      {!item.isSample && (
        <>
          {' '}
          <button type="button" onClick={() => lib.openEdit(item.id)}>
            {strings.common.edit}
          </button>
          <button type="button" onClick={() => lib.requestDelete(item.id)}>
            {strings.common.delete}
          </button>
        </>
      )}
    </li>
  );
}

function Editor({ lib }: { lib: SongLibraryApi }) {
  const { editor } = lib;
  if (!editor.open) return null;
  return (
    <form
      aria-label={editor.mode === 'new' ? strings.songs.addSong : strings.songs.editSong}
      onSubmit={(e) => {
        e.preventDefault();
        void lib.saveDraft();
      }}
    >
      <h2>{editor.mode === 'new' ? strings.songs.addSong : strings.songs.editSong}</h2>
      <p>{strings.songs.chordproHelp}</p>
      <label>
        {songText('titleLabel')}{' '}
        <input
          type="text"
          value={editor.title}
          placeholder={editor.resolvedTitle}
          onChange={(e) => lib.updateDraft({ title: e.target.value })}
        />
      </label>
      <label>
        {songText('artistLabel')}{' '}
        <input
          type="text"
          value={editor.artist}
          onChange={(e) => lib.updateDraft({ artist: e.target.value })}
        />
      </label>
      <label>
        {songText('chordproLabel')}
        <textarea
          rows={14}
          cols={60}
          value={editor.chordpro}
          placeholder={strings.songs.chordproPlaceholder}
          onChange={(e) => lib.updateDraft({ chordpro: e.target.value })}
        />
      </label>
      {editor.detectedKeyDisplay !== null && (
        <p>{t(songText('detectedKey'), { key: editor.detectedKeyDisplay })}</p>
      )}
      {editor.errors.length > 0 && (
        <ul role="alert" data-testid="song-editor-errors">
          {editor.errors.map((e, i) => (
            <li key={i} data-severity={e.severity}>
              {e.message}
            </li>
          ))}
        </ul>
      )}
      <button type="submit" disabled={!editor.canSave}>
        {strings.common.save}
      </button>
      <button type="button" onClick={lib.closeEditor}>
        {strings.common.cancel}
      </button>
    </form>
  );
}

/** Unstyled, fully usable Kho bài: list, search, add/edit/delete (T-071). */
export function SongsRaw({ onOpenSong }: SongsRawProps) {
  const lib = useSongLibrary();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = (id: string) => (onOpenSong ? onOpenSong(id) : setOpenId(id));

  if (openId !== null) {
    return (
      <SongViewRaw
        songId={openId}
        onBack={() => {
          setOpenId(null);
          void lib.reload();
        }}
      />
    );
  }

  const noMatch = lib.query.trim() !== '' && lib.items.length === 0;
  return (
    // <section>, not <main>: the App shell already provides <main id="main"> (BUG-008).
    <section aria-labelledby="songs-title">
      <h1 id="songs-title">{strings.songs.title}</h1>
      <p>{strings.songs.subtitle}</p>
      <label>
        {strings.common.search}{' '}
        <input
          type="search"
          value={lib.query}
          placeholder={strings.songs.searchPlaceholder}
          onChange={(e) => lib.setQuery(e.target.value)}
        />
      </label>{' '}
      <button type="button" onClick={lib.openNew} disabled={lib.editor.open}>
        {strings.songs.addSong}
      </button>
      <Editor lib={lib} />
      {lib.pendingDelete && (
        <div role="alertdialog" aria-label={strings.songs.deleteSong}>
          <p>{lib.pendingDelete.message}</p>
          <button type="button" onClick={() => void lib.confirmDelete()}>
            {strings.common.delete}
          </button>
          <button type="button" onClick={lib.cancelDelete}>
            {strings.common.cancel}
          </button>
        </div>
      )}
      {lib.status === 'loading' ? (
        <p>{strings.common.loading}</p>
      ) : (
        <>
          {noMatch && <p>{t(songText('noResults'), { query: lib.query.trim() })}</p>}
          {lib.samples.length > 0 && (
            <>
              <h2>{strings.songs.sampleSongs}</h2>
              <p>{strings.songs.sampleNotice}</p>
              <ul>
                {lib.samples.map((s) => (
                  <SongRow key={s.id} item={s} lib={lib} onOpen={open} />
                ))}
              </ul>
            </>
          )}
          <h2>{strings.songs.mySongs}</h2>
          {lib.totalUserSongs === 0 ? (
            <p>{strings.songs.empty}</p>
          ) : (
            <ul>
              {lib.userSongs.map((s) => (
                <SongRow key={s.id} item={s} lib={lib} onOpen={open} />
              ))}
            </ul>
          )}
        </>
      )}
      {lib.storageError && <p role="alert">{strings.errors.storageFailed}</p>}
    </section>
  );
}
