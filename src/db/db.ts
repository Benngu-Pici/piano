import { Dexie, type EntityTable } from 'dexie';
import type { Activity } from '@/content';

/**
 * Local database `pianoear` (IndexedDB via Dexie).
 *
 * Versioning: every schema change adds a new `db.version(n)` block below the previous ones
 * (never edit an old block) with an `.upgrade()` when existing rows need migrating.
 *
 * v1 tables:
 * - `attempts`    one graded answer (`++id`), indexed by feature, sessionId, at, [feature+at]
 * - `sessions`    one practice session (string id), indexed by feature, startedAt
 * - `practiceLog` minutes practised per local day (pk `date` = 'YYYY-MM-DD')
 * - `settings`    key/value store for data that should not live in localStorage
 * - `songs`       user songs (ChordPro) — used from S4
 *
 * v2 (T-071, F4 Kho bài):
 * - `songs` rows reshaped to {@link SongRow}: `key` → `originalKey`, `userKey` → `yourKey`, plus
 *   `artist?`, `transpose` (last offset shown, −11..11) and `labelMode`. The upgrade derives
 *   `transpose` from the old `userKey` (0 when none) and sets `labelMode: 'name'`.
 * - `songPrefs` (pk `songId`) — per-song view prefs ({@link SongPrefRow}) for the read-only
 *   SAMPLE songs shipped in `@/content` (user songs keep their prefs on their own row).
 *
 * v3 (T-103, thích ứng + ôn điểm yếu):
 * - `mastery` (pk `item`, indexed by `kind`, `due`) — Leitner box per practice item
 *   ({@link MasteryRow}). New table only: existing rows are untouched (no upgrade needed).
 */

/** Feature that produced a row (same ids as roadmap activities). */
export type FeatureId = Activity;

/** JSON-serialisable value (what we store in `prompt`/`detail`/`config`). */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue | undefined };

export type JsonObject = { readonly [key: string]: JsonValue | undefined };

export interface AttemptRow {
  /** Auto-increment primary key. */
  id: number;
  feature: FeatureId;
  /** Session the attempt belongs to (null when practising outside a session). */
  sessionId: string | null;
  /** Wall-clock time of the answer (ms since epoch). */
  at: number;
  /** What was asked (e.g. `{ symbol: 'Ebm7', inversion: 1 }`). */
  prompt: JsonObject;
  ok: boolean;
  /** Prompt shown / target played → answer (ms), null when not measured (skip, timeout…). */
  reactionMs: number | null;
  /** Free-form extra data (reason, played notes, hint used…). */
  detail?: JsonObject;
}

/** Aggregate result of a session, written by {@link endSession}. */
export interface SessionStats {
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  /** 0..1 */
  accuracy: number;
  avgReactionMs: number | null;
  bestStreak: number;
  /** Graded tries incl. retries (T-054; absent on older rows). */
  tries?: number;
}

export interface SessionRow {
  id: string;
  feature: FeatureId;
  startedAt: number;
  /** null while the session is running (or if the tab was closed). */
  endedAt: number | null;
  config: JsonObject;
  stats: SessionStats | null;
  /**
   * Optional feature summary written at the end (T-125/T-126), e.g. `{ touch: {...},
   * sequence: {...} }`. Not indexed → no schema version needed; absent on older rows.
   */
  summary?: JsonObject;
}

export interface PracticeLogRow {
  /** Local date 'YYYY-MM-DD'. */
  date: string;
  /** Minutes practised that day (fractional, round for display). */
  minutes: number;
  /** Features practised that day (unique). */
  features: FeatureId[];
}

export interface SettingRow {
  key: string;
  value: JsonValue;
}

/** How chord symbols are labelled in the song view (C → 'C' | '1' | 'I'). */
export type SongLabelMode = 'name' | 'degree' | 'roman';

/** A user song (v2 shape). */
export interface SongRow {
  id: string;
  title: string;
  artist?: string;
  /** ChordPro source as typed by the user (in the original key). */
  chordpro: string;
  /** Original key, e.g. 'C', 'Eb', 'Am' (from `{key:}` or detected from the chords). */
  originalKey: string;
  /** User's preferred key for this song ("tone của bạn"), same mode as the original; null = none. */
  yourKey: string | null;
  /** Saved transpose offset in semitones (−11..11) — the view reopens at this offset. */
  transpose: number;
  labelMode: SongLabelMode;
  createdAt: number;
  updatedAt: number;
}

/** View prefs of a read-only sample song (`songPrefs` table, v2). */
export interface SongPrefRow {
  /** Sample song id (from `@/content` songs). */
  songId: string;
  yourKey: string | null;
  transpose: number;
  labelMode: SongLabelMode;
  updatedAt: number;
}

/** Kind of a mastery item = prefix of its key (`chord:C:major:0`, `degree:5`, …). */
export type MasteryKind = 'chord' | 'degree' | 'prog' | 'melody' | 'key';

/** Leitner box 1 (weakest) … 5 (known). */
export type LeitnerBox = 1 | 2 | 3 | 4 | 5;

/** Spaced-repetition state of one practice item (`mastery` table, v3). */
export interface MasteryRow {
  /** Item key, e.g. 'chord:Eb:m7:1', 'degree:4', 'prog:pop-1564', 'melody:s1-3', 'key:Bb'. */
  item: string;
  kind: MasteryKind;
  box: LeitnerBox;
  /** Next review time (ms since epoch); due when `due <= now`. */
  due: number;
  /** Last answer (ms since epoch). */
  lastAt: number;
  /** Answers recorded (first try per question). */
  seen: number;
  correct: number;
  wrong: number;
}

export type PianoEarDB = Dexie & {
  attempts: EntityTable<AttemptRow, 'id'>;
  sessions: EntityTable<SessionRow, 'id'>;
  practiceLog: EntityTable<PracticeLogRow, 'date'>;
  settings: EntityTable<SettingRow, 'key'>;
  songs: EntityTable<SongRow, 'id'>;
  songPrefs: EntityTable<SongPrefRow, 'songId'>;
  mastery: EntityTable<MasteryRow, 'item'>;
};

export const DB_NAME = 'pianoear';

/** Creates a DB handle (tests may use another name). Schema/migrations live here. */
export function createDb(name: string = DB_NAME): PianoEarDB {
  const d = new Dexie(name) as PianoEarDB;
  d.version(1).stores({
    attempts: '++id, feature, sessionId, at, [feature+at]',
    sessions: 'id, feature, startedAt',
    practiceLog: 'date',
    settings: 'key',
    songs: 'id, title, updatedAt',
  });
  d.version(2)
    .stores({ songPrefs: 'songId' })
    .upgrade((tx) =>
      tx
        .table('songs')
        .toCollection()
        .modify((row: Record<string, unknown>) => {
          Object.assign(row, migrateSongRowV1(row));
          delete row.key;
          delete row.userKey;
        }),
    );
  d.version(3).stores({ mastery: 'item, kind, due' });
  return d;
}

const PC: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Pitch class of a key/tonic string ('Eb', 'F#m', 'Bb minor'), null if unreadable. */
function tonicPc(key: string): number | null {
  const m = /^\s*([A-Ga-g])([#b♯♭]?)/.exec(key);
  const letter = m?.[1]?.toUpperCase();
  if (!m || letter === undefined) return null;
  const base = PC[letter] ?? 0;
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return (((base + acc) % 12) + 12) % 12;
}

/**
 * v1 → v2 song fields (pure, exported for tests). `transpose` = shortest offset original →
 * userKey (−5..6), 0 when there is no (readable) userKey.
 */
export function migrateSongRowV1(
  row: Readonly<Record<string, unknown>>,
): Pick<SongRow, 'originalKey' | 'yourKey' | 'transpose' | 'labelMode'> {
  const originalKey =
    typeof row.originalKey === 'string'
      ? row.originalKey
      : typeof row.key === 'string'
        ? row.key
        : 'C';
  const yourKey =
    typeof row.yourKey === 'string'
      ? row.yourKey
      : typeof row.userKey === 'string'
        ? row.userKey
        : null;
  const from = tonicPc(originalKey);
  const to = yourKey === null ? null : tonicPc(yourKey);
  let transpose = 0;
  if (from !== null && to !== null) {
    transpose = (((to - from) % 12) + 12) % 12;
    if (transpose > 6) transpose -= 12;
  }
  return { originalKey, yourKey, transpose, labelMode: 'name' };
}

/** Shared app database. */
export const db: PianoEarDB = createDb();

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Local calendar date 'YYYY-MM-DD' of a timestamp. */
export function toDateKey(time: number | Date): string {
  const d = typeof time === 'number' ? new Date(time) : time;
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

let idCounter = 0;
/** Unique-enough id for sessions/songs (randomUUID when available). */
export function createId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export type NewAttempt = Omit<AttemptRow, 'id'>;

/** Stores one attempt; resolves with its id. */
export function recordAttempt(attempt: NewAttempt, database: PianoEarDB = db): Promise<number> {
  return database.attempts.add(attempt);
}

export interface StartSessionInput {
  feature: FeatureId;
  config: JsonObject;
  /** Pre-generated id (lets callers use it synchronously). Default: {@link createId}. */
  id?: string;
  /** Default: Date.now(). */
  startedAt?: number;
}

/** Creates a session row; resolves with the session id. */
export async function startSession(
  input: StartSessionInput,
  database: PianoEarDB = db,
): Promise<string> {
  const row: SessionRow = {
    id: input.id ?? createId(),
    feature: input.feature,
    startedAt: input.startedAt ?? Date.now(),
    endedAt: null,
    config: input.config,
    stats: null,
  };
  await database.sessions.put(row);
  return row.id;
}

export interface EndSessionOptions {
  /** Default: Date.now(). */
  endedAt?: number;
  /** Also add the session duration to the practice log (default true). */
  logMinutes?: boolean;
  /** Sessions longer than this are capped when logged (default 120 min, e.g. tab left open). */
  maxMinutes?: number;
  /** Feature summary stored on the row (`SessionRow.summary`, T-126). */
  summary?: JsonObject;
}

/**
 * Closes a session: writes `endedAt` + `stats` and adds its duration to the practice log of the
 * day it started. Resolves with the logged minutes (0 when the session does not exist).
 */
export async function endSession(
  id: string,
  stats: SessionStats,
  opts: EndSessionOptions = {},
  database: PianoEarDB = db,
): Promise<number> {
  const endedAt = opts.endedAt ?? Date.now();
  return database.transaction('rw', database.sessions, database.practiceLog, async () => {
    const s = await database.sessions.get(id);
    if (!s) return 0;
    await database.sessions.update(
      id,
      opts.summary === undefined ? { endedAt, stats } : { endedAt, stats, summary: opts.summary },
    );
    if (opts.logMinutes === false) return 0;
    const minutes = Math.min(opts.maxMinutes ?? 120, Math.max(0, (endedAt - s.startedAt) / 60_000));
    if (minutes > 0) await addPracticeMinutes(minutes, s.feature, s.startedAt, database);
    return minutes;
  });
}

/** Adds minutes to the practice log of the day containing `at` (default: now). */
export async function addPracticeMinutes(
  minutes: number,
  feature: FeatureId,
  at: number | Date = Date.now(),
  database: PianoEarDB = db,
): Promise<PracticeLogRow> {
  const date = toDateKey(at);
  return database.transaction('rw', database.practiceLog, async () => {
    const prev = await database.practiceLog.get(date);
    const row: PracticeLogRow = {
      date,
      minutes: (prev?.minutes ?? 0) + Math.max(0, minutes),
      features: prev
        ? prev.features.includes(feature)
          ? prev.features
          : [...prev.features, feature]
        : [feature],
    };
    await database.practiceLog.put(row);
    return row;
  });
}

/** Attempts of a session in chronological order. */
export function getSessionAttempts(
  sessionId: string,
  database: PianoEarDB = db,
): Promise<AttemptRow[]> {
  return database.attempts.where('sessionId').equals(sessionId).sortBy('at');
}
