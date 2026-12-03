import { db, getSessionAttempts, type NewAttempt } from '@/db/db';
import { createNoteBus, type NoteBus, type NoteEvent } from '@/io';
import type { FeaturePersistence } from '../shared/persistence';
import type { ChordDrillConfig } from './contract';
import { createChordDrillController, type ChordDrillDeps } from './controller';

let clock = 0;
let bus: NoteBus;

const ev = (type: 'noteon' | 'noteoff', note: number): NoteEvent => ({
  type,
  note,
  velocity: type === 'noteon' ? 80 : 0,
  time: clock,
  source: 'midi',
});

function advance(ms: number) {
  clock += ms;
  vi.advanceTimersByTime(ms);
}

/** Presses notes one by one, `gapMs` apart, then releases them. */
function play(notes: number[], gapMs = 10, release = true) {
  for (const n of notes) {
    bus.emit(ev('noteon', n));
    advance(gapMs);
  }
  if (release) for (const n of notes) bus.emit(ev('noteoff', n));
}

function fakePersistence() {
  const calls = {
    start: [] as unknown[],
    attempts: [] as NewAttempt[],
    end: [] as unknown[],
  };
  const p: FeaturePersistence = {
    startSession: async (i) => void calls.start.push(i),
    recordAttempt: async (a) => void calls.attempts.push(a),
    endSession: async (id, stats) => void calls.end.push({ id, stats }),
  };
  return { p, calls };
}

const C_ONLY: ChordDrillConfig = { keys: ['C'], qualities: ['major'], inversions: [0] };
const C_AND_D: ChordDrillConfig = { keys: ['C', 'D'], qualities: ['major'], inversions: [0] };

function make(config: ChordDrillConfig, extra: ChordDrillDeps = {}) {
  const { p, calls } = fakePersistence();
  let id = 0;
  const ctrl = createChordDrillController(config, {
    bus,
    now: () => clock,
    wallNow: () => 1_700_000_000_000 + clock,
    rng: () => 0,
    getWindowMs: () => 120,
    persistence: p,
    makeId: () => `id${id++}`,
    ...extra,
  });
  return { ctrl, calls };
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1000;
  bus = createNoteBus();
});
afterEach(() => vi.useRealTimers());

describe('chord drill controller', () => {
  it('starts, grades a correct chord early (before the capture window) and auto-advances', async () => {
    const { ctrl, calls } = make(C_AND_D, { autoAdvanceMs: 400 });
    let renders = 0;
    ctrl.subscribe(() => renders++);
    ctrl.start();
    const s0 = ctrl.getState();
    expect(s0.status).toBe('running');
    expect(s0.prompt?.symbol).toBe('C');
    advance(500); // user reads the prompt

    const before = renders;
    bus.emit(ev('noteon', 60));
    advance(15);
    bus.emit(ev('noteon', 64));
    advance(15);
    // third note completes the chord → graded synchronously within the same event
    bus.emit(ev('noteon', 67));
    const s1 = ctrl.getState();
    expect(s1.feedback.status).toBe('correct');
    expect(s1.feedback.reactionMs).toBe(530);
    expect(s1.score).toMatchObject({ correct: 1, total: 1, accuracy: 1, avgReactionMs: 530 });
    expect(s1.streak).toBe(1);
    expect(s1.progress.current).toBe(1);
    expect(renders - before).toBe(1); // MIDI events themselves cause no renders

    advance(399);
    expect(ctrl.getState().prompt?.symbol).toBe('C');
    advance(1);
    const s2 = ctrl.getState();
    expect(s2.prompt?.symbol).toBe('D'); // no immediate repeat
    expect(s2.feedback.status).toBe('idle');

    await ctrl.whenIdle();
    expect(calls.start).toHaveLength(1);
    expect(calls.attempts).toHaveLength(1);
    expect(calls.attempts[0]).toMatchObject({
      feature: 'chordDrill',
      sessionId: 'id0',
      ok: true,
      reactionMs: 530,
      prompt: { symbol: 'C', root: 'C', quality: 'major', inversion: 0 },
    });
  });

  it('grading latency from capture is well under 30 ms', () => {
    const { ctrl } = make(C_AND_D, { persistence: null });
    ctrl.start();
    const t0 = performance.now();
    ctrl.submit([60, 64, 67]);
    expect(performance.now() - t0).toBeLessThan(30);
    expect(ctrl.getState().feedback.status).toBe('correct');
  });

  it('wrong chord keeps the prompt; the prompt is scored once (per question), tries counted', async () => {
    const { ctrl, calls } = make(C_AND_D);
    ctrl.start();
    play([60, 64, 67]);
    advance(400); // → D
    expect(ctrl.getState().prompt?.symbol).toBe('D');
    const promptId = ctrl.getState().prompt?.id;

    play([62, 65, 69]); // Dm instead of D → waits for window
    advance(200);
    let s = ctrl.getState();
    expect(s.feedback).toMatchObject({ status: 'wrong', reason: 'wrong-notes' });
    expect(s.feedback.missingNames).toEqual(['F♯']);
    expect(s.feedback.extraNames).toEqual(['F']);
    expect(s.feedback).toMatchObject({ tryIndex: 0, wrongTries: 1, scoredCorrect: false });
    expect(s.prompt?.id).toBe(promptId);
    expect(s.streak).toBe(0);
    // the prompt is not finished yet: only the try is counted
    expect(s.score).toMatchObject({ correct: 1, wrong: 0, total: 1, tries: 2, bestStreak: 1 });
    expect(s.progress.current).toBe(1);

    advance(300);
    play([62, 66, 69]); // correct retry → prompt done, but scored wrong
    s = ctrl.getState();
    expect(s.feedback).toMatchObject({
      status: 'correct',
      tryIndex: 1,
      wrongTries: 1,
      scoredCorrect: false,
    });
    expect(s.score).toMatchObject({
      correct: 1,
      wrong: 1,
      total: 2,
      tries: 3,
      accuracy: 0.5,
      avgReactionMs: 20, // first prompt only; the retry's reaction time is excluded
    });
    expect(s.streak).toBe(0);
    expect(s.progress.current).toBe(2);
    expect(s.history.map((h) => [h.ok, h.tryIndex])).toEqual([
      [true, 1],
      [false, 0],
      [true, 0],
    ]);
    await ctrl.whenIdle();
    expect(calls.attempts.map((a) => a.ok)).toEqual([true, false, true]);
    expect(calls.attempts[1]?.detail).toMatchObject({
      reason: 'wrong-notes',
      played: [62, 65, 69],
      promptId,
      tryIndex: 0,
      firstTry: true,
    });
    expect(calls.attempts[2]?.detail).toMatchObject({ promptId, tryIndex: 1, firstTry: false });
  });

  it('skip or stop after a wrong try scores the prompt as wrong (not skipped)', async () => {
    const { ctrl, calls } = make(C_AND_D);
    ctrl.start();
    ctrl.submit([60, 63, 67]); // Cm instead of C
    ctrl.skip();
    let s = ctrl.getState();
    expect(s.score).toMatchObject({ correct: 0, wrong: 1, skipped: 0, total: 1, tries: 1 });
    expect(s.progress.current).toBe(1);
    ctrl.submit([62, 65, 69]); // Dm instead of D
    ctrl.stop();
    s = ctrl.getState();
    expect(s.status).toBe('finished');
    expect(s.score).toMatchObject({ wrong: 2, total: 2, tries: 2 });
    await ctrl.whenIdle();
    expect(calls.attempts[1]?.detail).toMatchObject({ reason: 'skipped', tryIndex: 1 });
    expect(calls.end).toEqual([
      { id: 'id0', stats: expect.objectContaining({ wrong: 2, total: 2, tries: 2 }) as unknown },
    ]);
  });

  it('time limit after a wrong try: one wrong prompt, one try', () => {
    const { ctrl } = make({ ...C_AND_D, timeLimitMs: 3000 });
    ctrl.start();
    ctrl.submit([60, 63, 67]);
    advance(3000);
    expect(ctrl.getState().feedback).toMatchObject({ reason: 'timeout', wrongTries: 1 });
    expect(ctrl.getState().score).toMatchObject({ wrong: 1, total: 1, tries: 1 });
  });

  it('ignores stray single notes and input while advancing', () => {
    const { ctrl } = make(C_AND_D);
    ctrl.start();
    play([61]);
    advance(200);
    expect(ctrl.getState().feedback.status).toBe('idle');
    play([60, 64, 67]);
    play([62, 66, 69]); // during the auto-advance delay → ignored
    advance(200);
    expect(ctrl.getState().score.total).toBe(1);
  });

  it('finishes after `count` prompts and ends the session', async () => {
    const { ctrl, calls } = make({ ...C_AND_D, count: 2 });
    ctrl.start();
    play([60, 64, 67]);
    advance(400);
    play([62, 66, 69]);
    advance(400);
    const s = ctrl.getState();
    expect(s.status).toBe('finished');
    expect(s.progress).toEqual({ current: 2, total: 2 });
    play([60, 64, 67]); // input detached
    expect(ctrl.getState().score.total).toBe(2);
    await ctrl.whenIdle();
    expect(calls.end).toEqual([
      {
        id: 'id0',
        stats: expect.objectContaining({ correct: 2, total: 2, bestStreak: 2 }) as unknown,
      },
    ]);
  });

  it('skip / next record a skipped attempt; hint is flagged', async () => {
    const { ctrl, calls } = make(C_AND_D);
    ctrl.start();
    ctrl.hint();
    expect(ctrl.getState().hintShown).toBe(true);
    ctrl.next();
    let s = ctrl.getState();
    expect(s.prompt?.symbol).toBe('D');
    expect(s.hintShown).toBe(false);
    expect(s.score).toMatchObject({ skipped: 1, total: 1 });
    ctrl.skip();
    expect(ctrl.getState().score.skipped).toBe(2);
    await ctrl.whenIdle();
    expect(calls.attempts[0]).toMatchObject({
      ok: false,
      detail: { reason: 'skipped', hinted: true },
    });
    s = ctrl.getState();
    expect(s.history[0]?.reason).toBe('skipped');
  });

  it('time limit marks the prompt wrong and moves on', () => {
    const { ctrl } = make({ ...C_AND_D, timeLimitMs: 3000 });
    ctrl.start();
    advance(2999);
    expect(ctrl.getState().feedback.status).toBe('idle');
    advance(1);
    expect(ctrl.getState().feedback).toMatchObject({ status: 'wrong', reason: 'timeout' });
    advance(400);
    expect(ctrl.getState().prompt?.symbol).toBe('D');
    expect(ctrl.getState().score).toMatchObject({ wrong: 1, total: 1, tries: 0 });
  });

  it('checks inversions (bass note)', () => {
    const { ctrl } = make({ keys: ['C'], qualities: ['major'], inversions: [1] });
    ctrl.start();
    play([60, 64, 67]);
    advance(200);
    expect(ctrl.getState().feedback.reason).toBe('wrong-inversion');
    play([64, 67, 72]);
    expect(ctrl.getState().feedback.status).toBe('correct');
  });

  it('pedal: LH bass held by the sustain pedal counts as the bass of the RH chord', () => {
    const { ctrl } = make({ keys: ['C'], qualities: ['major'], inversions: [1] });
    ctrl.start();
    bus.emit({ type: 'sustain', value: true, time: clock, source: 'midi' });
    play([40]); // E2, released but sustained
    advance(300); // lone bass is not graded
    expect(ctrl.getState().feedback.status).toBe('idle');
    play([60, 64, 67], 10, false); // RH root-position triad, early-graded with the pedalled bass
    expect(ctrl.getState().feedback).toMatchObject({ status: 'correct', played: [40, 60, 64, 67] });
  });

  it('pedal: stale upper notes of the previous chord are dropped', () => {
    const { ctrl } = make(C_AND_D);
    ctrl.start();
    bus.emit({ type: 'sustain', value: true, time: clock, source: 'midi' });
    play([60, 64, 67]); // C, released into the pedal
    expect(ctrl.getState().feedback.status).toBe('correct');
    advance(400);
    expect(ctrl.getState().prompt?.symbol).toBe('D');
    play([50, 66, 69, 74]); // D3 bass + RH; C E G still ring ABOVE the new bass → dropped
    expect(ctrl.getState().feedback).toMatchObject({
      status: 'correct',
      played: [50, 66, 69], // early-graded on the 3rd note; stale 60/64/67 not included
    });
  });

  it('stop ends the session; Enter (next) restarts; invalid config does not start', async () => {
    const { ctrl, calls } = make(C_AND_D);
    ctrl.start();
    ctrl.stop();
    expect(ctrl.getState().status).toBe('idle'); // nothing answered
    ctrl.next();
    expect(ctrl.getState().status).toBe('running');
    ctrl.submit([60, 64, 67]);
    ctrl.stop();
    expect(ctrl.getState().status).toBe('finished');
    await ctrl.whenIdle();
    expect(calls.start).toHaveLength(2);
    expect(calls.end).toHaveLength(2);

    ctrl.setConfig({ ...C_ONLY, qualities: [] });
    expect(ctrl.getState().invalidConfig).toBe(true);
    ctrl.start();
    expect(ctrl.getState().status).toBe('finished');
    expect(bus.size()).toBe(0);
  });

  it('dispose detaches from the bus and ends a running session', async () => {
    const { ctrl, calls } = make(C_AND_D);
    ctrl.start();
    expect(bus.size()).toBe(1);
    ctrl.dispose();
    expect(bus.size()).toBe(0);
    await ctrl.whenIdle();
    expect(calls.end).toHaveLength(1);
  });

  it('flags storage errors without breaking the drill', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken: FeaturePersistence = {
      startSession: () => Promise.reject(new Error('quota')),
      recordAttempt: () => Promise.resolve(),
      endSession: () => Promise.resolve(),
    };
    const { ctrl } = make(C_AND_D, { persistence: broken });
    ctrl.start();
    await ctrl.whenIdle();
    expect(ctrl.getState().storageError).toBe(true);
    ctrl.submit([60, 64, 67]);
    expect(ctrl.getState().feedback.status).toBe('correct');
    warn.mockRestore();
  });
});

describe('chord drill persistence (Dexie)', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('stores session, attempts and practice minutes', async () => {
    let wall = new Date(2026, 11, 7, 20, 0, 0).getTime();
    let ids = 0;
    const ctrl = createChordDrillController(C_AND_D, {
      bus,
      now: () => clock,
      wallNow: () => wall,
      rng: () => 0,
      autoAdvanceMs: 0,
      makeId: () => `db${ids++}`,
    });
    ctrl.start();
    ctrl.submit([60, 64, 68]);
    ctrl.submit([60, 64, 67]);
    wall += 5 * 60_000;
    ctrl.stop();
    await ctrl.whenIdle();

    const session = await db.sessions.get('db0');
    expect(session).toMatchObject({
      feature: 'chordDrill',
      endedAt: wall,
      config: { keys: ['C', 'D'], count: null },
      stats: { correct: 0, wrong: 1, total: 1, tries: 2 },
    });
    const attempts = await getSessionAttempts('db0');
    expect(attempts.map((a) => a.ok)).toEqual([false, true]);
    expect(attempts[0]?.detail).toMatchObject({ reason: 'wrong-notes', tryIndex: 0 });
    expect(attempts[1]?.detail).toMatchObject({ tryIndex: 1 });
    expect(await db.practiceLog.get('2026-12-07')).toEqual({
      date: '2026-12-07',
      minutes: 5,
      features: ['chordDrill'],
    });
  });
});
