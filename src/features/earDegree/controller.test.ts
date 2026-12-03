import { db, getSessionAttempts, type NewAttempt } from '@/db/db';
import { createNoteBus, type NoteBus } from '@/io';
import { degreeNote, pitchClass, type Key } from '@/engine';
import type { FeaturePersistence } from '../shared/persistence';
import type { EarAudio } from './audio';
import type { EarDegreeConfig } from './contract';
import { createEarDegreeController, type EarDegreeDeps } from './controller';

let clock = 0;
let bus: NoteBus;

function fakeAudio() {
  const log: string[] = [];
  let finishCadence: (() => void) | null = null;
  const audio: EarAudio = {
    ensureAudio: () => {
      log.push('ensure');
      return Promise.resolve();
    },
    playCadence: (key: Key) => {
      log.push(`cadence:${key.tonic}`);
      let resolve: () => void = () => {};
      const done = new Promise<void>((r) => (resolve = r));
      finishCadence = resolve;
      return { done, stop: () => (log.push('cadence-stop'), resolve()) };
    },
    playTarget: (notes) => void log.push(`target:${notes.join(',')}`),
    stopAll: () => void log.push('stopAll'),
  };
  return {
    audio,
    log,
    endCadence: async () => {
      finishCadence?.();
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

function fakePersistence() {
  const attempts: NewAttempt[] = [];
  const ends: unknown[] = [];
  const p: FeaturePersistence = {
    startSession: async () => undefined,
    recordAttempt: async (a) => void attempts.push(a),
    endSession: async (_id, stats) => void ends.push(stats),
  };
  return { p, attempts, ends };
}

const CONFIG: EarDegreeConfig = {
  keys: ['C', 'Eb'],
  mode: 'major',
  level: 'note',
  autoNext: true,
  count: 3,
};

function make(config: EarDegreeConfig = CONFIG, extra: EarDegreeDeps = {}) {
  const a = fakeAudio();
  const store = fakePersistence();
  let id = 0;
  const ctrl = createEarDegreeController(config, {
    bus,
    audio: a.audio,
    now: () => clock,
    wallNow: () => 1_700_000_000_000 + clock,
    rng: () => 0,
    persistence: store.p,
    gapMs: 300,
    autoAdvanceMs: 900,
    makeId: () => `id${id++}`,
    ...extra,
  });
  return { ctrl, ...a, ...store };
}

async function advance(ms: number) {
  clock += ms;
  await vi.advanceTimersByTimeAsync(ms);
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1000;
  bus = createNoteBus();
});
afterEach(() => vi.useRealTimers());

describe('ear degree controller', () => {
  it('cadence → gap → target, then answers with keys; auto-next on correct', async () => {
    const { ctrl, log, endCadence, attempts } = make();
    ctrl.start();
    let s = ctrl.getState();
    expect(log.slice(0, 2)).toEqual(['ensure', 'cadence:C']);
    expect(s).toMatchObject({ status: 'running', phase: 'listening', cadencePlaying: true });
    const p = s.prompt;
    expect(p).toMatchObject({ key: { tonic: 'C' }, degree: 1, targetMidi: [60] });

    ctrl.answer(1); // ignored while listening
    expect(ctrl.getState().feedback.status).toBe('idle');

    await endCadence();
    expect(log).not.toContain('target:60');
    await advance(300);
    expect(log).toContain('target:60');
    s = ctrl.getState();
    expect(s).toMatchObject({ phase: 'answering', cadencePlaying: false });

    await advance(1200);
    ctrl.answer(1);
    s = ctrl.getState();
    expect(s.feedback).toMatchObject({
      status: 'correct',
      answered: 1,
      correctDegree: 1,
      source: 'keys',
      reactionMs: 1200,
    });
    expect(s).toMatchObject({ phase: 'answered', streak: 1, progress: { current: 1, total: 3 } });
    ctrl.answer(2); // already answered → ignored
    expect(ctrl.getState().score.total).toBe(1);

    await advance(900);
    s = ctrl.getState();
    expect(s.prompt?.key.tonic).toBe('Eb'); // new random key, different from C
    expect(s.prompt?.keyChanged).toBe(true);
    expect(s.phase).toBe('listening');
    expect(log.at(-1)).toBe('cadence:Eb');
    await ctrl.whenIdle();
    expect(attempts[0]).toMatchObject({
      feature: 'earDegree',
      ok: true,
      prompt: { key: 'C', level: 'note', degree: 1, targetMidi: [60] },
      detail: { source: 'keys', answered: 1, replays: 0 },
    });
  });

  it('answers from MIDI (any octave); wrong answers wait for Enter', async () => {
    const { ctrl, endCadence } = make();
    ctrl.start();
    await endCadence();
    await advance(300);
    const p = ctrl.getState().prompt;
    if (!p) throw new Error('no prompt');
    // play the 2nd degree of the key, 2 octaves down → wrong
    const wrongPc = pitchClass(degreeNote(p.key, 2));
    bus.emit({ type: 'noteon', note: 36 + wrongPc, velocity: 80, time: clock, source: 'midi' });
    let s = ctrl.getState();
    expect(s.feedback).toMatchObject({
      status: 'wrong',
      answered: 2,
      source: 'midi',
      correctDegree: 1,
    });
    expect(s.streak).toBe(0);
    await advance(5000);
    expect(ctrl.getState().prompt?.id).toBe(p.id); // no auto-advance after wrong
    ctrl.next();
    s = ctrl.getState();
    expect(s.prompt?.id).not.toBe(p.id);
  });

  it('chromatic MIDI note is wrong with an altered label', async () => {
    const { ctrl, endCadence } = make({ ...CONFIG, keys: ['C'] });
    ctrl.start();
    await endCadence();
    await advance(300);
    bus.emit({ type: 'noteon', note: 63, velocity: 80, time: clock, source: 'midi' }); // Eb in C
    expect(ctrl.getState().feedback).toMatchObject({ status: 'wrong', answeredLabel: 'b3' });
  });

  it('replay plays only the target; replayCadence replays both; skip via next', async () => {
    const { ctrl, log, endCadence, attempts } = make({ ...CONFIG, keys: ['C'], changeKeyEvery: 5 });
    ctrl.start();
    ctrl.replay(); // during the cadence: jump straight to the target
    expect(log).toContain('cadence-stop');
    expect(log.at(-1)).toBe('target:60');
    expect(ctrl.getState().phase).toBe('answering');
    ctrl.replayCadence();
    expect(log.at(-1)).toBe('cadence:C');
    await endCadence();
    await advance(300);
    expect(log.at(-1)).toBe('target:60');
    ctrl.next(); // skip
    const s = ctrl.getState();
    expect(s.score).toMatchObject({ skipped: 1, total: 1 });
    // same key (changeKeyEvery 5) → no cadence, target straight away
    expect(s.prompt?.keyChanged).toBe(false);
    expect(s.phase).toBe('answering');
    await ctrl.whenIdle();
    expect(attempts[0]).toMatchObject({ ok: false, detail: { skipped: true, replays: 2 } });
  });

  it('finishes after count, stops audio and detaches MIDI', async () => {
    const { ctrl, log, endCadence, ends } = make({ ...CONFIG, count: 1, autoNext: false });
    ctrl.start();
    await endCadence();
    await advance(300);
    ctrl.answer(1);
    ctrl.next();
    expect(ctrl.getState().status).toBe('finished');
    expect(log.at(-1)).toBe('stopAll');
    expect(bus.size()).toBe(0);
    await ctrl.whenIdle();
    expect(ends).toEqual([expect.objectContaining({ correct: 1, total: 1 })]);
  });

  it('stop during the cadence cancels the pending target', async () => {
    const { ctrl, log, endCadence } = make();
    ctrl.start();
    ctrl.stop();
    expect(ctrl.getState().status).toBe('idle');
    await endCadence();
    await advance(1000);
    expect(log.some((l) => l.startsWith('target'))).toBe(false);
  });

  it('invalid config does not start', () => {
    const { ctrl } = make({ ...CONFIG, keys: [] });
    expect(ctrl.getState().invalidConfig).toBe(true);
    ctrl.start();
    expect(ctrl.getState().status).toBe('idle');
  });
});

describe('ear degree persistence (Dexie)', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('stores attempts and closes the session', async () => {
    const a = fakeAudio();
    let ids = 0;
    const ctrl = createEarDegreeController(
      { ...CONFIG, keys: ['C'], count: undefined },
      { bus, audio: a.audio, rng: () => 0, gapMs: 0, makeId: () => `ear${ids++}` },
    );
    ctrl.start();
    ctrl.replay(); // play target now
    ctrl.answer(1);
    ctrl.stop();
    await ctrl.whenIdle();
    expect(await db.sessions.get('ear0')).toMatchObject({
      feature: 'earDegree',
      config: { level: 'note', keys: ['C'] },
      stats: { correct: 1, total: 1 },
    });
    const attempts = await getSessionAttempts('ear0');
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ ok: true, prompt: { key: 'C', degree: 1 } });
  });
});
