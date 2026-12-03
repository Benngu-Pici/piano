/**
 * UI contract of F4 Kho bài + đổi tone (routes `/songs`, `/songs/:id`). Boundary with the styled
 * pages: keep stable, add fields rather than rename/remove.
 *
 * - List + editor page: `useSongLibrary()` → {@link SongLibraryApi}
 * - Song page: `useSongView(songId)` → {@link SongViewApi}; feed `ChordProView` directly with
 *   `<ChordProView lines={v.lines} renderChord={v.renderChord} mode={v.chordProMode}
 *   fontScale={v.fontScale} />`.
 *
 * Persistence: user songs live in Dexie `songs` (their view prefs on the row); prefs of the
 * read-only sample songs live in Dexie `songPrefs` (v2). Font scale is global
 * (`useSettings().songFontScale`).
 */
import type { Key, ParseErrorReason, SongLine } from '@/engine';
import type { SongLabelMode } from '@/db/db';
import type { SongFontScale } from '@/store/settings';

export type { Key, ParseErrorReason, SongFontScale, SongLabelMode, SongLine };

/* ------------------------------------------------------------------ */
/* Library                                                             */
/* ------------------------------------------------------------------ */

/** One row of the song list (sample or user song). */
export interface SongListItem {
  id: string;
  title: string;
  artist: string | null;
  /** Read-only sample from `@/content` (lyrics are self-written placeholders → show the badge). */
  isSample: boolean;
  /** Original key, ASCII ('Eb', 'Am'). */
  originalKey: string;
  /** Original key for display ('E♭', 'Am'). */
  originalKeyDisplay: string;
  /** Saved "tone của bạn" for display, null when none. */
  yourKeyDisplay: string | null;
  /** Last edit (user songs), null for samples. */
  updatedAt: number | null;
}

/** Validation problem kind: a ChordPro parse problem, or no title anywhere, or empty text. */
export type SongEditorErrorReason = ParseErrorReason | 'missing-title' | 'empty';

/**
 * - `'error'`: blocks saving (`unclosed-bracket`, `bad-directive`, `missing-title`, `empty`).
 * - `'warning'`: shown but does not block saving (`unknown-chord`: the chord is kept and shown
 *   as written; it is transposed when its root is readable, and left out of the chord strip /
 *   degree summary).
 */
export type SongEditorErrorSeverity = 'error' | 'warning';

/** One validation problem, ready to display. */
export interface SongEditorError {
  /** 1-based ChordPro line, 0 when not tied to a line (missing title, empty text). */
  line: number;
  reason: SongEditorErrorReason;
  /** Style warnings differently from errors; only errors block saving. */
  severity: SongEditorErrorSeverity;
  /** Offending text (chord token / directive), '' when not applicable. */
  text: string;
  /** Full Vietnamese message, e.g. "Không đọc được ChordPro ở dòng 3: hợp âm lạ "Hx"". */
  message: string;
}

/** Fields the user types in the editor. */
export interface SongDraft {
  /** Empty = take `{title:}` from the ChordPro text. */
  title: string;
  artist: string;
  chordpro: string;
}

/** Add / edit form state. Validation runs live on every change. */
export interface SongEditorState extends SongDraft {
  open: boolean;
  mode: 'new' | 'edit';
  /** Song being edited (null for 'new'). */
  songId: string | null;
  /** Errors and warnings (see {@link SongEditorError.severity}), in line order then non-line. */
  errors: SongEditorError[];
  /** Title that will be saved (field, else `{title:}`), '' when none. */
  resolvedTitle: string;
  /** Original key detected from `{key:}` or the chords, ASCII; null while the text is empty. */
  detectedKey: string | null;
  detectedKeyDisplay: string | null;
  /** No blocking error (warnings allowed) and not saving. */
  canSave: boolean;
  saving: boolean;
}

/** Delete confirmation in progress. */
export interface PendingDelete {
  id: string;
  title: string;
  /** strings.songs.deleteConfirm filled with the title. */
  message: string;
}

export interface SongLibraryState {
  status: 'loading' | 'ready';
  query: string;
  /** Samples then user songs (newest edit first), filtered by `query`. */
  items: SongListItem[];
  /** `items` split for two list sections. */
  samples: SongListItem[];
  userSongs: SongListItem[];
  /** Count before filtering (to tell "empty library" from "no match"). */
  totalUserSongs: number;
  editor: SongEditorState;
  pendingDelete: PendingDelete | null;
  storageError: boolean;
}

export interface SongLibraryApi extends SongLibraryState {
  /** Search by title/artist, case- and accent-insensitive ("chieu" finds "Chiều"). */
  setQuery(query: string): void;
  openNew(): void;
  /** Opens the editor on a user song (samples are read-only → no-op). */
  openEdit(id: string): void;
  updateDraft(patch: Partial<SongDraft>): void;
  /** Validates and saves; resolves with the song id, or null when invalid / failed. */
  saveDraft(): Promise<string | null>;
  closeEditor(): void;
  /** Asks for confirmation (user songs only). */
  requestDelete(id: string): void;
  confirmDelete(): Promise<void>;
  cancelDelete(): void;
  /** Re-reads the user songs from Dexie. */
  reload(): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* Song view                                                           */
/* ------------------------------------------------------------------ */

/** Static info about the song being viewed. */
export interface SongViewMeta {
  id: string;
  title: string;
  artist: string | null;
  isSample: boolean;
  tempo: number | null;
  /** Time signature, e.g. '4/4', '12/8'. */
  time: string | null;
}

/** One entry of the key picker ("Tone của bạn"). */
export interface SongKeyOption {
  /** ASCII key in the song's mode ('Eb', 'C#m'). */
  key: string;
  /** Display ('E♭', 'C♯m'). */
  label: string;
  /** Offset from the original key (−5..6). */
  offset: number;
  isOriginal: boolean;
}

/** A chord of the chord strip (unique, first-appearance order, in the current key). */
export interface SongChordItem {
  /** Transposed ASCII symbol ('Bbm7') — pass to a chord diagram / player. */
  symbol: string;
  /** Label in the current label mode (= `renderChord(symbol)`). */
  label: string;
  /** Always the chord name ('B♭m7'), e.g. as a tooltip in degree mode. */
  name: string;
}

export interface SongViewState {
  status: 'loading' | 'ready' | 'not-found';
  song: SongViewMeta | null;
  originalKey: Key | null;
  /** 'Am', 'E♭' ('' while loading). */
  originalKeyDisplay: string;
  /** Key currently shown (original transposed by `offset`). */
  currentKey: Key | null;
  currentKeyDisplay: string;
  /** Semitones from the original key, −11..11 (wraps). */
  offset: number;
  /** '+2' / '−3' / '0'. */
  offsetDisplay: string;
  /** Saved "tone của bạn" (ASCII, same mode as the original), null when none. */
  yourKey: string | null;
  yourKeyDisplay: string | null;
  /** The current key is the saved "tone của bạn". */
  isYourKey: boolean;
  /** 12 keys in the song's mode for the key picker. */
  keyOptions: SongKeyOption[];
  labelMode: SongLabelMode;
  /** `mode` prop of ChordProView ('roman' is styled like 'degree'). */
  chordProMode: 'name' | 'degree';
  fontScale: SongFontScale;
  /** Parsed lines of the transposed song → ChordProView `lines`. */
  lines: SongLine[];
  /** Chord symbol (as found in `lines`) → label in the current mode/key → ChordProView. Stable
   *  while key and label mode do not change. */
  renderChord: (symbol: string) => string;
  /** Unique chords for the chord strip. */
  chords: SongChordItem[];
  /** Root degrees of the unique chords, e.g. '1–5–6–4' ('' when no chord). */
  degreeSummary: string;
  /** ChordPro problems of the song, with messages: mostly `unknown-chord` warnings (shown as
   *  written); errors only for user songs saved before validation. */
  parseErrors: SongEditorError[];
  storageError: boolean;
}

export interface SongViewApi extends SongViewState {
  /** +1 semitone (wraps 11 → 0). Shortcut '+'. Saved. */
  transposeUp(): void;
  /** −1 semitone (wraps −11 → 0). Shortcut '−'. Saved. */
  transposeDown(): void;
  /** Sets the offset (wrapped into −11..11). Saved. */
  setOffset(offset: number): void;
  /** Jumps to a key (any spelling; the song's mode is kept). Saved. */
  setKey(key: string): void;
  /** Saves "tone của bạn" (default: the current key) and jumps to it. `null` clears it. */
  saveYourKey(key?: string | null): void;
  /** Jumps to the saved "tone của bạn" (no-op when none). */
  applyYourKey(): void;
  /** Back to the original key (offset 0). "tone của bạn" is kept. */
  resetToOriginal(): void;
  setLabelMode(mode: SongLabelMode): void;
  /** 'degree' ↔ 'name' (from 'roman' → 'degree'). Shortcut D. */
  toggleDegree(): void;
  /** Global, persisted in the settings store. */
  setFontScale(scale: SongFontScale): void;
}
