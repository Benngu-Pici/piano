import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ActivitySchema } from '@/content';
import { createId, db, type JsonValue, type NewAttempt } from '@/db/db';

const DEVICE_KEY = 'sync-device';
const OWNER_KEY = 'sync-owner';
const LEDGER_KEY = 'sync-remote-minutes';
const BATCH_SIZE = 100;

const int = z.number().int().nonnegative();
const ratio = z.number().min(0).max(1);
const jsonObject = z.record(z.string(), z.json());
const statsSchema = z.object({
  correct: int,
  wrong: int,
  skipped: int,
  total: int,
  accuracy: ratio,
  avgReactionMs: z.number().nonnegative().nullable(),
  bestStreak: int,
  tries: int.optional(),
});
const sessionSchema = z.object({
  id: z.string().min(1),
  feature: ActivitySchema,
  startedAt: int,
  endedAt: int,
  config: jsonObject,
  stats: statsSchema,
});
const attemptSchema = z.object({
  feature: ActivitySchema,
  sessionId: z.string().min(1),
  at: int,
  prompt: jsonObject,
  ok: z.boolean(),
  reactionMs: z.number().nonnegative().nullable(),
  detail: jsonObject.optional(),
});
const masterySchema = z.object({
  item: z.string().min(1),
  kind: z.enum(['chord', 'degree', 'prog', 'melody', 'key']),
  box: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  due: z.number().nonnegative(),
  lastAt: int,
  seen: int,
  correct: int,
  wrong: int,
});
const minutesSchema = z.object({
  date: z.iso.date(),
  minutes: z.number().nonnegative(),
  features: z.array(ActivitySchema),
});
const remoteRow = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('session'),
    record_id: z.string(),
    payload: z.object({ session: sessionSchema, attempts: z.array(attemptSchema) }),
  }),
  z.object({ kind: z.literal('mastery'), record_id: z.string(), payload: masterySchema }),
  z.object({ kind: z.literal('minutes'), record_id: z.string(), payload: minutesSchema }),
]);
type RemoteRow = z.infer<typeof remoteRow>;
type LocalRow = RemoteRow & { revision: number };

type Minutes = z.infer<typeof minutesSchema>;
const ledgerSchema = z.record(z.string(), z.number().nonnegative());
const readLedger = (value: JsonValue | undefined) => ledgerSchema.safeParse(value).data ?? {};

async function bindDevice(userId: string) {
  return db.transaction('rw', db.settings, async () => {
    const owner = (await db.settings.get(OWNER_KEY))?.value;
    if (owner && owner !== userId)
      throw new Error(
        'Tiến độ trong trình duyệt này đã liên kết với một tài khoản khác. Hãy mở hồ sơ trình duyệt riêng để dùng tài khoản này.',
      );
    const current = (await db.settings.get(DEVICE_KEY))?.value;
    const deviceId = typeof current === 'string' ? current : createId();
    await db.settings.bulkPut([
      { key: OWNER_KEY, value: userId },
      { key: DEVICE_KEY, value: deviceId },
    ]);
    return deviceId;
  });
}

async function localRows(deviceId: string): Promise<LocalRow[]> {
  return db.transaction(
    'r',
    [db.sessions, db.attempts, db.mastery, db.practiceLog, db.settings],
    async () => {
      const ledger = readLedger((await db.settings.get(LEDGER_KEY))?.value);
      const [sessions, attempts, mastery, days] = await Promise.all([
        db.sessions.toArray(),
        db.attempts.toArray(),
        db.mastery.toArray(),
        db.practiceLog.toArray(),
      ]);
      const attemptsBySession = new Map<string, NewAttempt[]>();
      for (const { id: _id, ...attempt } of attempts) {
        if (!attempt.sessionId) continue;
        const entries = attemptsBySession.get(attempt.sessionId) ?? [];
        entries.push(attempt);
        attemptsBySession.set(attempt.sessionId, entries);
      }
      const rows: LocalRow[] = [];
      for (const session of sessions) {
        if (session.endedAt === null || !session.stats?.total) continue;
        const payload = remoteRow.parse({
          kind: 'session',
          record_id: session.id,
          payload: {
            session: JSON.parse(JSON.stringify(session)),
            attempts: JSON.parse(JSON.stringify(attemptsBySession.get(session.id) ?? [])),
          },
        });
        rows.push({ ...payload, revision: session.endedAt });
      }
      for (const item of mastery) {
        rows.push({
          kind: 'mastery',
          record_id: `${deviceId}:${item.item}`,
          revision: item.lastAt,
          payload: item,
        });
      }
      for (const day of days) {
        const minutes = Math.max(0, day.minutes - (ledger[day.date] ?? 0));
        const revision = Math.round(minutes * 60_000);
        if (!revision) continue;
        rows.push({
          kind: 'minutes',
          record_id: `${deviceId}:${day.date}`,
          revision,
          payload: { ...day, minutes: revision / 60_000 },
        });
      }
      return rows;
    },
  );
}

async function mergeLocal(rows: RemoteRow[], deviceId: string) {
  const minutesByDate = new Map<string, Minutes>();
  await db.transaction(
    'rw',
    [db.sessions, db.attempts, db.mastery, db.practiceLog, db.settings],
    async () => {
      for (const row of rows) {
        if (row.kind === 'session') {
          const { session, attempts } = row.payload;
          if (
            row.record_id !== session.id ||
            attempts.some((a) => a.sessionId !== session.id || a.feature !== session.feature)
          )
            continue;
          const existing = await db.sessions.get(session.id);
          if (existing) continue;
          await db.sessions.add(session);
          await db.attempts.bulkAdd(attempts);
        } else if (row.kind === 'mastery') {
          const previous = await db.mastery.get(row.payload.item);
          if (!previous || previous.lastAt < row.payload.lastAt) await db.mastery.put(row.payload);
        } else if (!row.record_id.startsWith(`${deviceId}:`)) {
          const day = row.payload;
          const sum = minutesByDate.get(day.date);
          minutesByDate.set(day.date, {
            date: day.date,
            minutes: (sum?.minutes ?? 0) + day.minutes,
            features: [...new Set([...(sum?.features ?? []), ...day.features])],
          });
        }
      }
      const ledger = readLedger((await db.settings.get(LEDGER_KEY))?.value);
      for (const day of minutesByDate.values()) {
        const previous = await db.practiceLog.get(day.date);
        if (day.minutes <= (ledger[day.date] ?? 0)) continue;
        await db.practiceLog.put({
          date: day.date,
          minutes: (previous?.minutes ?? 0) + day.minutes - (ledger[day.date] ?? 0),
          features: [...new Set([...(previous?.features ?? []), ...day.features])],
        });
        ledger[day.date] = day.minutes;
      }
      await db.settings.put({ key: LEDGER_KEY, value: ledger });
    },
  );
}

export async function syncProgress(client: SupabaseClient, userId: string) {
  const deviceId = await bindDevice(userId);
  const rows: RemoteRow[] = [];
  const remoteRevisions = new Map<string, number>();
  const remoteMastery = new Map<string, number>();
  for (let offset = 0; ; offset += BATCH_SIZE) {
    const { data, error } = await client
      .from('pianoear_progress')
      .select('kind,record_id,payload,revision')
      .eq('user_id', userId)
      .order('kind')
      .order('record_id')
      .range(offset, offset + BATCH_SIZE - 1);
    if (error) throw error;
    for (const raw of data) {
      const result = remoteRow.safeParse(raw);
      if (!result.success) continue;
      rows.push(result.data);
      remoteRevisions.set(`${result.data.kind}:${result.data.record_id}`, Number(raw.revision));
      if (result.data.kind === 'mastery') {
        const { item, lastAt } = result.data.payload;
        remoteMastery.set(item, Math.max(lastAt, remoteMastery.get(item) ?? -1));
      }
    }
    if (data.length < BATCH_SIZE) break;
  }
  const local = await localRows(deviceId);
  const uploads = local.filter(
    (row) =>
      row.revision > (remoteRevisions.get(`${row.kind}:${row.record_id}`) ?? -1) &&
      (row.kind !== 'mastery' || row.revision > (remoteMastery.get(row.payload.item) ?? -1)),
  );
  for (let i = 0; i < uploads.length; i += BATCH_SIZE) {
    const { data: auth } = await client.auth.getSession();
    if (auth.session?.user.id !== userId) return;
    const { error } = await client.rpc('merge_pianoear_progress', {
      expected_user: userId,
      records: uploads.slice(i, i + BATCH_SIZE),
    });
    if (error) throw error;
  }
  const { data: auth } = await client.auth.getSession();
  if (auth.session?.user.id === userId) await mergeLocal(rows, deviceId);
}
