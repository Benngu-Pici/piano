import { memo, useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { strings, t } from '@/content';
import {
  songText,
  useSongLibrary,
  type SongDraft,
  type SongEditorError,
  type SongLibraryApi,
  type SongListItem,
} from '@/features';
import {
  Badge,
  Button,
  Card,
  CheckIcon,
  CrossIcon,
  InfoIcon,
  Modal,
  MusicNoteIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
} from '@/ui';
import { cn } from '@/ui/cn';
import { TODO_PAGE_STRINGS } from './pageUtils';

const FIELD_CLASSES = cn(
  'w-full min-h-11 rounded-md border border-border-strong bg-surface px-3.5 py-2.5 text-base text-fg',
  'placeholder:text-fg-subtle transition-colors duration-fast hover:border-fg-muted',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
);

const ICON_BUTTON_CLASSES = cn(
  'relative z-10 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-transparent text-fg-muted cursor-pointer',
  'transition-colors duration-fast hover:border-border hover:bg-surface-muted hover:text-fg',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-surface',
);

/* ------------------------------------------------------------------ */
/* Thẻ bài                                                             */
/* ------------------------------------------------------------------ */

interface SongCardProps {
  item: SongListItem;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

/** Cả thẻ bấm được (link phủ bằng `after:inset-0`), nút Sửa/Xóa nằm trên lớp link. */
const SongCard = memo(function SongCard({ item, onEdit, onDelete }: SongCardProps) {
  return (
    <li
      data-testid="song-card"
      className={cn(
        'group relative flex min-h-[132px] flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-sm',
        'transition-colors duration-fast hover:border-border-strong hover:bg-surface-elevated',
        'focus-within:border-primary-border',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-xl font-bold leading-tight tracking-tight text-fg">
            <Link
              to={`/songs/${encodeURIComponent(item.id)}`}
              aria-label={`${songText('openSong')}: ${item.title}`}
              className={cn(
                'rounded-sm after:absolute after:inset-0 after:rounded-lg after:content-[""]',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              {item.title}
            </Link>
          </h3>
          {item.artist && <p className="mt-1 truncate text-ui-sm text-fg-muted">{item.artist}</p>}
        </div>
        {!item.isSample && (
          <div className="-mr-2 -mt-2 flex shrink-0">
            <button
              type="button"
              onClick={() => onEdit(item.id)}
              aria-label={`${strings.common.edit}: ${item.title}`}
              title={strings.common.edit}
              className={ICON_BUTTON_CLASSES}
            >
              <PencilIcon size={18} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label={`${strings.common.delete}: ${item.title}`}
              title={strings.common.delete}
              className={cn(ICON_BUTTON_CLASSES, 'hover:text-wrong-text')}
            >
              <TrashIcon size={18} />
            </button>
          </div>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2">
        <Badge variant="neutral" size="sm">
          {t(strings.songs.originalKey, { key: item.originalKeyDisplay })}
        </Badge>
        {item.yourKeyDisplay !== null && (
          <Badge variant="primary" size="sm" icon={<StarIcon size={13} />}>
            {`${strings.songs.yourKey}: ${item.yourKeyDisplay}`}
          </Badge>
        )}
        {item.isSample && (
          <Badge variant="hint" size="sm">
            {strings.common.sampleLyricsBadge}
          </Badge>
        )}
      </div>
    </li>
  );
});

function SongGrid({
  items,
  lib,
  labelledBy,
}: {
  items: readonly SongListItem[];
  lib: SongLibraryApi;
  labelledBy: string;
}) {
  return (
    <ul aria-labelledby={labelledBy} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <SongCard key={item.id} item={item} onEdit={lib.openEdit} onDelete={lib.requestDelete} />
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Trình soạn bài                                                      */
/* ------------------------------------------------------------------ */

/** Chọn dòng `line` (1-based) trong textarea và cuộn tới đó. */
function focusTextareaLine(textarea: HTMLTextAreaElement, line: number) {
  const rows = textarea.value.split('\n');
  const index = Math.max(0, Math.min(line - 1, rows.length - 1));
  let start = 0;
  for (let i = 0; i < index; i += 1) start += (rows[i]?.length ?? 0) + 1;
  const end = start + (rows[index]?.length ?? 0);
  textarea.focus();
  textarea.setSelectionRange(start, end);
  const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight) || 24;
  textarea.scrollTop = Math.max(0, (index - 2) * lineHeight);
}

function EditorProblems({
  errors,
  textareaRef,
}: {
  errors: readonly SongEditorError[];
  textareaRef: RefObject<HTMLTextAreaElement>;
}) {
  const lineErrors = errors.filter((e) => e.line > 0);
  const generalErrors = errors.filter((e) => e.line === 0);

  return (
    <div aria-live="polite" className="flex flex-col gap-2">
      {lineErrors.length > 0 && (
        <ul data-testid="song-editor-errors" className="flex flex-col gap-1.5">
          {lineErrors.map((e, i) => {
            const isWarning = e.severity === 'warning';
            return (
              <li
                key={`${e.line}-${e.reason}-${i}`}
                data-severity={e.severity}
                className={cn(
                  'flex items-start gap-2.5 rounded-md border px-3 py-2 text-ui-sm',
                  isWarning
                    ? 'border-hint-border bg-hint-soft text-hint-text'
                    : 'border-wrong-border bg-wrong-soft text-wrong-text',
                )}
              >
                {isWarning ? (
                  <InfoIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                ) : (
                  <CrossIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                )}
                <span className="sr-only">
                  {isWarning
                    ? TODO_PAGE_STRINGS.songs.problemWarning
                    : TODO_PAGE_STRINGS.songs.problemError}
                  :{' '}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (textareaRef.current) focusTextareaLine(textareaRef.current, e.line);
                  }}
                  aria-label={`${t(strings.songs.goToLine, { line: e.line })}: ${e.message}`}
                  className={cn(
                    'text-left underline underline-offset-4 cursor-pointer',
                    isWarning ? 'decoration-hint-border' : 'decoration-wrong-border',
                    'hover:decoration-current rounded-sm',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  )}
                >
                  {e.message}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {generalErrors.length > 0 && (
        <ul className="flex flex-col gap-1.5" data-testid="song-editor-hints">
          {generalErrors.map((e) => (
            <li key={e.reason} className="flex items-start gap-2 text-ui-sm text-fg-muted">
              <InfoIcon size={16} className="mt-0.5 shrink-0" />
              <span>{e.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SongEditor({ lib }: { lib: SongLibraryApi }) {
  const { editor } = lib;
  const formId = useId();
  const titleId = useId();
  const artistId = useId();
  const chordproId = useId();
  const helpId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const heading = editor.mode === 'new' ? strings.songs.addSong : strings.songs.editSong;
  const hasLineErrors = editor.errors.some((e) => e.line > 0 && e.severity === 'error');

  // BUG-017: chụp bản nháp lúc mở editor; Esc / X / Hủy hỏi trước khi bỏ nội dung đã đổi.
  const sessionKey = editor.open ? `${editor.mode}:${editor.songId ?? ''}` : null;
  const [initial, setInitial] = useState<{ key: string | null; draft: SongDraft }>(() => ({
    key: sessionKey,
    draft: { title: editor.title, artist: editor.artist, chordpro: editor.chordpro },
  }));
  if (initial.key !== sessionKey) {
    setInitial({
      key: sessionKey,
      draft: { title: editor.title, artist: editor.artist, chordpro: editor.chordpro },
    });
  }
  const dirty =
    editor.open &&
    (editor.title !== initial.draft.title ||
      editor.artist !== initial.draft.artist ||
      editor.chordpro !== initial.draft.chordpro);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  if (!editor.open && confirmDiscard) setConfirmDiscard(false);

  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  const { closeEditor } = lib;
  const requestClose = useCallback(() => {
    if (dirtyRef.current) setConfirmDiscard(true);
    else closeEditor();
  }, [closeEditor]);
  const keepEditing = useCallback(() => setConfirmDiscard(false), []);
  const discard = useCallback(() => {
    setConfirmDiscard(false);
    closeEditor();
  }, [closeEditor]);

  return (
    <>
      <Modal
        open={editor.open}
        onClose={requestClose}
        title={heading}
        size="xl"
        closeOnBackdrop={false}
        closeLabel={strings.common.close}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose}>
              {strings.common.cancel}
            </Button>
            <Button
              type="submit"
              form={formId}
              disabled={!editor.canSave}
              leftIcon={<CheckIcon size={18} />}
            >
              {editor.saving ? strings.songs.saving : strings.common.save}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          aria-label={heading}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void lib.saveDraft();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={titleId} className="text-base font-medium text-fg">
                {songText('titleLabel')}
              </label>
              <input
                id={titleId}
                type="text"
                value={editor.title}
                placeholder={editor.resolvedTitle}
                autoComplete="off"
                onChange={(e) => lib.updateDraft({ title: e.target.value })}
                className={FIELD_CLASSES}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={artistId} className="text-base font-medium text-fg">
                {songText('artistLabel')}
              </label>
              <input
                id={artistId}
                type="text"
                value={editor.artist}
                autoComplete="off"
                onChange={(e) => lib.updateDraft({ artist: e.target.value })}
                className={FIELD_CLASSES}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <label htmlFor={chordproId} className="text-base font-medium text-fg">
                {songText('chordproLabel')}
              </label>
              {editor.detectedKeyDisplay !== null && (
                <Badge variant="primary" size="sm" data-testid="song-editor-key">
                  {t(songText('detectedKey'), { key: editor.detectedKeyDisplay })}
                </Badge>
              )}
            </div>
            <p id={helpId} className="text-ui-xs text-fg-muted">
              {strings.songs.chordproHelp}
            </p>
            <EditorProblems errors={editor.errors} textareaRef={textareaRef} />
            <textarea
              ref={textareaRef}
              id={chordproId}
              rows={14}
              spellCheck={false}
              value={editor.chordpro}
              placeholder={strings.songs.chordproPlaceholder}
              aria-describedby={helpId}
              aria-invalid={hasLineErrors}
              onChange={(e) => lib.updateDraft({ chordpro: e.target.value })}
              className={cn(
                FIELD_CLASSES,
                'min-h-[16rem] resize-y font-mono text-base leading-relaxed sm:min-h-[20rem]',
                hasLineErrors && 'border-wrong',
              )}
            />
          </div>
        </form>
      </Modal>
      <Modal
        open={editor.open && confirmDiscard}
        onClose={keepEditing}
        title={TODO_PAGE_STRINGS.songs.discardTitle}
        size="sm"
        closeLabel={strings.common.close}
        footer={
          <>
            <Button variant="secondary" onClick={keepEditing}>
              {strings.common.back}
            </Button>
            <Button variant="danger" onClick={discard} leftIcon={<TrashIcon size={18} />}>
              {TODO_PAGE_STRINGS.songs.discardConfirm}
            </Button>
          </>
        }
      >
        <p className="text-body text-fg">{TODO_PAGE_STRINGS.songs.discardMessage}</p>
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Trang                                                               */
/* ------------------------------------------------------------------ */

export function SongsPage() {
  const lib = useSongLibrary();
  const searchId = useId();
  const sampleHeadingId = useId();
  const userHeadingId = useId();
  const query = lib.query.trim();
  const filtering = query !== '';
  const noMatch = filtering && lib.items.length === 0;

  return (
    <section aria-labelledby="songs-title" className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            id="songs-title"
            className="font-display text-heading font-bold tracking-tight text-fg"
          >
            {strings.songs.title}
          </h1>
          <p className="mt-1 text-body text-fg-muted">{strings.songs.subtitle}</p>
        </div>
        <Button
          size="lg"
          onClick={lib.openNew}
          disabled={lib.editor.open}
          leftIcon={<PlusIcon size={20} />}
          className="self-start sm:self-auto"
        >
          {strings.songs.addSong}
        </Button>
      </header>

      <div role="search" className="relative max-w-xl">
        <label htmlFor={searchId} className="sr-only">
          {strings.common.search}
        </label>
        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-fg-muted">
          <SearchIcon size={20} />
        </span>
        <input
          id={searchId}
          type="search"
          value={lib.query}
          placeholder={strings.songs.searchPlaceholder}
          onChange={(e) => lib.setQuery(e.target.value)}
          className={cn(FIELD_CLASSES, 'min-h-12 pl-11 text-body')}
        />
      </div>

      {lib.storageError && (
        <p
          role="alert"
          className="rounded-md border border-wrong-border bg-wrong-soft px-4 py-3 text-ui-sm text-wrong-text"
        >
          {strings.errors.storageFailed}
        </p>
      )}

      {lib.status === 'loading' ? (
        <p role="status" className="text-body text-fg-muted">
          {strings.common.loading}
        </p>
      ) : (
        <>
          {noMatch && (
            <p role="status" className="text-body text-fg-muted">
              {t(songText('noResults'), { query })}
            </p>
          )}

          {lib.samples.length > 0 && (
            <section aria-labelledby={sampleHeadingId} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <h2
                  id={sampleHeadingId}
                  className="flex items-center gap-3 font-display text-2xl font-bold tracking-tight text-fg"
                >
                  {strings.songs.sampleSongs}
                  <Badge variant="neutral" size="sm" className="font-mono tabular-nums">
                    {lib.samples.length}
                  </Badge>
                </h2>
                <p className="flex items-start gap-2.5 rounded-md border border-hint-border bg-hint-soft px-4 py-3 text-ui-sm text-hint-text">
                  <InfoIcon size={18} className="mt-0.5 shrink-0" />
                  <span>{strings.songs.sampleNotice}</span>
                </p>
              </div>
              <SongGrid items={lib.samples} lib={lib} labelledBy={sampleHeadingId} />
            </section>
          )}

          {(!filtering || lib.userSongs.length > 0) && (
            <section aria-labelledby={userHeadingId} className="flex flex-col gap-4">
              <h2
                id={userHeadingId}
                className="flex items-center gap-3 font-display text-2xl font-bold tracking-tight text-fg"
              >
                {strings.songs.mySongs}
                <Badge variant="neutral" size="sm" className="font-mono tabular-nums">
                  {lib.userSongs.length}
                </Badge>
              </h2>
              {lib.totalUserSongs === 0 ? (
                <Card
                  variant="muted"
                  padding="lg"
                  className="flex flex-col items-center gap-4 border-dashed text-center"
                >
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary-text">
                    <MusicNoteIcon size={28} />
                  </span>
                  <p className="max-w-md text-body text-fg-muted">{strings.songs.empty}</p>
                  <Button
                    variant="outline"
                    onClick={lib.openNew}
                    disabled={lib.editor.open}
                    leftIcon={<PlusIcon size={18} />}
                  >
                    {strings.songs.addSong}
                  </Button>
                </Card>
              ) : (
                <SongGrid items={lib.userSongs} lib={lib} labelledBy={userHeadingId} />
              )}
            </section>
          )}
        </>
      )}

      <SongEditor lib={lib} />

      <Modal
        open={lib.pendingDelete !== null}
        onClose={lib.cancelDelete}
        title={strings.songs.deleteSong}
        size="sm"
        closeLabel={strings.common.close}
        footer={
          <>
            <Button variant="secondary" onClick={lib.cancelDelete}>
              {strings.common.cancel}
            </Button>
            <Button
              variant="danger"
              onClick={() => void lib.confirmDelete()}
              leftIcon={<TrashIcon size={18} />}
            >
              {strings.common.delete}
            </Button>
          </>
        }
      >
        <p className="text-body text-fg">{lib.pendingDelete?.message}</p>
      </Modal>
    </section>
  );
}
