import {
  createId,
  endSession,
  recordAttempt,
  startSession,
  type FeatureId,
  type JsonObject,
  type NewAttempt,
  type SessionStats,
} from '@/db/db';

/** Storage used by feature controllers (default: Dexie; tests can inject a fake or `null`). */
export interface FeaturePersistence {
  startSession(input: {
    id: string;
    feature: FeatureId;
    config: JsonObject;
    startedAt: number;
  }): Promise<unknown>;
  recordAttempt(attempt: NewAttempt): Promise<unknown>;
  /** `summary` (optional, T-126) is stored as `SessionRow.summary`. */
  endSession(
    id: string,
    stats: SessionStats,
    endedAt: number,
    summary?: JsonObject,
  ): Promise<unknown>;
}

export const dbPersistence: FeaturePersistence = {
  startSession: (input) => startSession(input),
  recordAttempt: (a) => recordAttempt(a),
  endSession: (id, stats, endedAt, summary) =>
    endSession(id, stats, summary === undefined ? { endedAt } : { endedAt, summary }),
};

/**
 * Fire-and-forget writer: never blocks the grading path, writes are chained so a session row
 * exists before its attempts, errors are reported once through `onError`.
 */
export interface PersistenceQueue {
  run(task: (p: FeaturePersistence) => Promise<unknown>): void;
  /** Resolves when every queued write has settled (tests, page unload). */
  whenIdle(): Promise<void>;
}

export function createPersistenceQueue(
  persistence: FeaturePersistence | null,
  onError: (err: unknown) => void,
): PersistenceQueue {
  let tail: Promise<void> = Promise.resolve();
  return {
    run(task) {
      if (!persistence) return;
      tail = tail
        .then(() => task(persistence))
        .then(
          () => undefined,
          (err: unknown) => {
            onError(err);
          },
        );
    },
    whenIdle: () => tail,
  };
}

export { createId };
