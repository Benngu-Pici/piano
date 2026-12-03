/**
 * Mastery persistence (T-103): Leitner rows in the Dexie `mastery` table + an in-memory tracker
 * used by the drill controllers (weighted pick, fire-and-forget writes, no React state).
 */
import { db, type MasteryKind, type MasteryRow, type PianoEarDB } from '@/db/db';
import { applyAnswer, pickWeighted, type WeightedItem } from './adaptive';

/** Storage of mastery rows (default Dexie; tests can inject a fake or `null`). */
export interface MasteryStore {
  /** Every row of a kind. */
  load(kind: MasteryKind): Promise<MasteryRow[]>;
  /** Applies one answer (read-modify-write) and resolves with the stored row. */
  record(item: string, ok: boolean, at: number): Promise<MasteryRow>;
}

/** Records one answer in the `mastery` table (atomic read-modify-write). */
export function recordMastery(
  item: string,
  ok: boolean,
  at: number = Date.now(),
  database: PianoEarDB = db,
): Promise<MasteryRow> {
  return database.transaction('rw', database.mastery, async () => {
    const prev = await database.mastery.get(item);
    const row = applyAnswer(prev, item, ok, at);
    await database.mastery.put(row);
    return row;
  });
}

/** Every mastery row of a kind. */
export function loadMastery(kind: MasteryKind, database: PianoEarDB = db): Promise<MasteryRow[]> {
  return database.mastery.where('kind').equals(kind).toArray();
}

export function createDbMasteryStore(database: PianoEarDB = db): MasteryStore {
  return {
    load: (kind) => loadMastery(kind, database),
    record: (item, ok, at) => recordMastery(item, ok, at, database),
  };
}

export const dbMasteryStore: MasteryStore = createDbMasteryStore();

/**
 * In-memory view of the mastery rows of some kinds, kept in sync with the store. All methods are
 * synchronous for the caller; writes are chained in the background (never block grading).
 */
export interface MasteryTracker {
  /** (Re)loads rows of the tracked kinds in the background. */
  load(): void;
  get(item: string): MasteryRow | null;
  /** Weighted pick among `items` (see pickWeighted); null for an empty list. */
  pick(
    items: readonly string[],
    now: number,
    rng: () => number,
    avoid?: string | null,
  ): string | null;
  /** Records the first-try result of a question (local update now, store write later). */
  record(item: string, ok: boolean, at: number): void;
  /** Resolves when pending loads/writes have settled. */
  whenIdle(): Promise<void>;
}

export function createMasteryTracker(
  kinds: readonly MasteryKind[],
  store: MasteryStore | null,
  onError: (err: unknown) => void = (err) => console.warn('[mastery] storage error', err),
): MasteryTracker {
  const rows = new Map<string, MasteryRow>();
  /** Items answered locally — a late load must not overwrite them. */
  const touched = new Set<string>();
  let tail: Promise<void> = Promise.resolve();
  const chain = (task: () => Promise<unknown>) => {
    tail = tail.then(task).then(
      () => undefined,
      (err: unknown) => onError(err),
    );
  };
  return {
    load() {
      if (!store) return;
      for (const kind of kinds)
        chain(async () => {
          const list = await store.load(kind);
          for (const r of list) if (!touched.has(r.item)) rows.set(r.item, r);
        });
    },
    get: (item) => rows.get(item) ?? null,
    pick(items, now, rng, avoid = null) {
      const weighted: WeightedItem[] = items.map((item) => ({ item, mastery: rows.get(item) }));
      return pickWeighted(weighted, now, { rng, avoid })?.item ?? null;
    },
    record(item, ok, at) {
      touched.add(item);
      rows.set(item, applyAnswer(rows.get(item), item, ok, at));
      if (!store) return;
      chain(async () => {
        const stored = await store.record(item, ok, at);
        rows.set(item, stored);
      });
    },
    whenIdle: () => tail,
  };
}
