import {
  addPracticeMinutes,
  createDb,
  createId,
  db,
  endSession,
  getSessionAttempts,
  recordAttempt,
  startSession,
  toDateKey,
} from './db';

const STATS = {
  correct: 3,
  wrong: 1,
  skipped: 0,
  total: 4,
  accuracy: 0.75,
  avgReactionMs: 900,
  bestStreak: 3,
};

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('db', () => {
  it('has the v3 schema', () => {
    expect(db.name).toBe('pianoear');
    expect(db.verno).toBe(3);
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      'attempts',
      'mastery',
      'practiceLog',
      'sessions',
      'settings',
      'songPrefs',
      'songs',
    ]);
  });

  it('formats local date keys', () => {
    expect(toDateKey(new Date(2027, 1, 6, 23, 59))).toBe('2027-02-06');
    expect(toDateKey(new Date(2026, 11, 7, 0, 0).getTime())).toBe('2026-12-07');
  });

  it('creates unique ids', () => {
    expect(createId()).not.toBe(createId());
  });

  it('records attempts with auto-increment ids', async () => {
    const a = await recordAttempt({
      feature: 'chordDrill',
      sessionId: 's1',
      at: 2,
      prompt: { symbol: 'Am' },
      ok: true,
      reactionMs: 800,
    });
    const b = await recordAttempt({
      feature: 'chordDrill',
      sessionId: 's1',
      at: 1,
      prompt: { symbol: 'F' },
      ok: false,
      reactionMs: null,
      detail: { reason: 'missing-notes' },
    });
    expect(b).toBeGreaterThan(a);
    const rows = await getSessionAttempts('s1');
    expect(rows.map((r) => r.prompt.symbol)).toEqual(['F', 'Am']);
    expect(
      await db.attempts
        .where('[feature+at]')
        .between(['chordDrill', 0], ['chordDrill', 10])
        .count(),
    ).toBe(2);
  });

  it('starts / ends a session and logs its minutes on the start day', async () => {
    const startedAt = new Date(2026, 11, 7, 23, 50).getTime();
    const id = await startSession({ feature: 'earDegree', config: { level: 'note' }, startedAt });
    expect(await db.sessions.get(id)).toMatchObject({ endedAt: null, stats: null });
    const minutes = await endSession(id, STATS, { endedAt: startedAt + 20 * 60_000 });
    expect(minutes).toBe(20);
    expect(await db.sessions.get(id)).toMatchObject({
      stats: STATS,
      endedAt: startedAt + 1_200_000,
    });
    expect(await db.practiceLog.get('2026-12-07')).toEqual({
      date: '2026-12-07',
      minutes: 20,
      features: ['earDegree'],
    });
  });

  it('stores an optional feature summary on the session (T-126)', async () => {
    const id = await startSession({ feature: 'chordDrill', config: {}, startedAt: 0 });
    const summary = { touch: { notes: 12, lhTooHeavy: false }, sequence: { changes: 3 } };
    await endSession(id, STATS, { endedAt: 60_000, logMinutes: false, summary });
    expect(await db.sessions.get(id)).toMatchObject({ stats: STATS, summary });
    const id2 = await startSession({ feature: 'chordDrill', config: {}, startedAt: 0 });
    await endSession(id2, STATS, { endedAt: 60_000, logMinutes: false });
    expect((await db.sessions.get(id2))?.summary).toBeUndefined();
  });

  it('caps runaway sessions and can skip logging', async () => {
    const id = await startSession({ feature: 'chordDrill', config: {}, startedAt: 0 });
    expect(await endSession(id, STATS, { endedAt: 10 * 3_600_000 })).toBe(120);
    const id2 = await startSession({ feature: 'chordDrill', config: {}, startedAt: 0 });
    expect(await endSession(id2, STATS, { endedAt: 60_000, logMinutes: false })).toBe(0);
    expect(await endSession('missing', STATS)).toBe(0);
  });

  it('accumulates practice minutes per day and features', async () => {
    const day = new Date(2026, 11, 8, 19, 0);
    await addPracticeMinutes(10, 'chordDrill', day);
    await addPracticeMinutes(5.5, 'earDegree', day);
    const row = await addPracticeMinutes(4.5, 'chordDrill', day);
    expect(row).toEqual({ date: '2026-12-08', minutes: 20, features: ['chordDrill', 'earDegree'] });
  });

  it('createDb opens an isolated database', async () => {
    const other = createDb('pianoear-test-isolated');
    await other.settings.put({ key: 'x', value: 1 });
    expect(await db.settings.get('x')).toBeUndefined();
    expect(await other.settings.get('x')).toEqual({ key: 'x', value: 1 });
    other.close();
  });
});
