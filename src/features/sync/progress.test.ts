import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addPracticeMinutes,
  db,
  endSession,
  recordAttempt,
  startSession,
  toDateKey,
} from '@/db/db';
import { syncProgress } from './progress';

type CloudRow = { kind: string; record_id: string; revision: number; payload: object };

function remote() {
  const rows = new Map<string, CloudRow>();
  return {
    rows,
    account(userId: string) {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        range: async (start: number, end: number) => ({
          data: Array.from(rows.values()).slice(start, end + 1),
          error: null,
        }),
      };
      return {
        auth: { getSession: async () => ({ data: { session: { user: { id: userId } } } }) },
        from: () => query,
        rpc: async (
          _function: string,
          { expected_user, records }: { expected_user: string; records: CloudRow[] },
        ) => {
          if (expected_user !== userId) throw new Error('Wrong account');
          for (const row of records) {
            const key = `${row.kind}:${row.record_id}`;
            if (row.revision > (rows.get(key)?.revision ?? -1)) rows.set(key, row);
          }
          return { error: null };
        },
      } as unknown as SupabaseClient;
    },
  };
}

const user = 'piano-learner';
const day = new Date(2026, 11, 7, 12).getTime();
const stats = {
  correct: 1,
  wrong: 0,
  skipped: 0,
  total: 1,
  accuracy: 1,
  avgReactionMs: null,
  bestStreak: 1,
};
const clear = () => Promise.all(db.tables.map((table) => table.clear()));

describe('progress sync', () => {
  beforeEach(clear);

  it('imports a session and its attempts only once and adds practice minutes by device', async () => {
    const server = remote();
    const client = server.account(user);
    await startSession({
      id: 'session-a',
      feature: 'melodyEcho',
      startedAt: day,
      config: { count: 10 },
    });
    await recordAttempt({
      feature: 'melodyEcho',
      sessionId: 'session-a',
      at: day + 1000,
      prompt: {},
      ok: true,
      reactionMs: null,
    });
    await endSession('session-a', stats, { endedAt: day + 60_000 });
    await syncProgress(client, user);
    expect(server.rows.size).toBe(2);

    await clear();
    await addPracticeMinutes(4, 'free', day);
    await syncProgress(client, user);
    await syncProgress(client, user);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.attempts.count()).toBe(1);
    expect(await db.practiceLog.get(toDateKey(day))).toMatchObject({ minutes: 5 });
    expect(server.rows.size).toBe(3);
  });

  it('does not send local progress to a different account in the same browser', async () => {
    const server = remote();
    await syncProgress(server.account(user), user);
    await addPracticeMinutes(2, 'free', day);
    await expect(syncProgress(server.account('another-user'), 'another-user')).rejects.toThrow(
      'tài khoản khác',
    );
    expect(server.rows.size).toBe(0);
  });
});
