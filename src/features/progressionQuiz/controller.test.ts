import { db, getSessionAttempts, type NewAttempt } from '@/db/db';
import { createNoteBus, type NoteBus } from '@/io';
import type { FeaturePersistence } from '../shared/persistence';
import type { QuizAudio } from './audio';
import type { ProgressionQuizConfig } from './contract';
import { createProgressionQuizController, type ProgressionQuizDeps } from './controller';

let clock = 0;
let bus: NoteBus;

function fakeAudio() {
  const log: string[] = [];
  let finish: (() => void) | null = null;
  let onChord: ((i: number) => void) | null = null;
  const audio: QuizAudio = {
    ensureAudio: () => {
      log.push('ensure');
      return Promise.resolve();
    },
    playSequence: (chords, bpm, beats, cb) => {
      log.push(`seq:${chords.map((c) => c.join(',')).join('|')}@${bpm}x${beats}`);
      onChord = cb;
      let resolve: () => void = () => {};
      const done = new Promise<void>((r) => (resolve = r));
      finish = resolve;
      return { done, stop: () => (log.push('seq-stop'), resolve()) };
    },
    stopAll: () => void log.push('stopAll'),
  };
  return {
    audio,
    log,
    chordStarts: (i: number) => onChord?.(i),
    endPlayback: async () => {
      finish?.();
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

const CONFIG: ProgressionQuizConfig = {
  progressionIds: ['p-1-5-6-4', 'p-6-4-1-5', 'p-1-6-4-5', 'p-2-5-1'],
  keys: ['C'],
  answerMode: 'choice',
  bpm: 90,
  beatsPerChord: 2,
  choicesCount: 3,
  count: 2,
  playBass: false,
};

function make(config: ProgressionQuizConfig = CONFIG, extra: ProgressionQuizDeps = {}) {
  const a = fakeAudio();
  const store = fakePersistence();
  let id = 0;
  const ctrl = createProgressionQuizController(config, {
    bus,
    audio: a.audio,
    now: () => clock,
    wallNow: () => 1_700_000_000_000 + clock,
    rng: () => 0,
    persistence: store.p,
    getWindowMs: () => 100,
    makeId: () => `id${id++}`,
    ...extra,
  });
  return { ctrl, ...a, ...store };
}

async function advance(ms: number) {
  clock += ms;
  await vi.advanceTimersByTimeAsync(ms);
}

function chord(notes: number[]) {
  for (const n of notes)
    bus.emit({ type: 'noteon', note: n, velocity: 80, time: clock, source: 'midi' });
}
function release(notes: number[]) {
  for (const n of notes)
    bus.emit({ type: 'noteoff', note: n, velocity: 0, time: clock, source: 'midi' });
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1000;
  bus = createNoteBus();
});
afterEach(() => vi.useRealTimers());

describe('progression quiz controller — choice', () => {
  it('plays the progression, grades a choice, reveals, Enter goes on, finishes after count', async () => {
    const { ctrl, log, chordStarts, endPlayback, attempts, ends } = make();
    ctrl.start();
    let s = ctrl.getState();
    expect(log[0]).toBe('ensure');
    expect(log[1]).toBe('seq:60,64,67|59,62,67|60,64,69|60,65,69@90x2');
    expect(s).toMatchObject({ status: 'running', phase: 'answering', playing: true });
    expect(s.prompt).toMatchObject({
      progressionId: 'p-1-5-6-4',
      chords: ['C', 'G', 'Am', 'F'],
      correctIndex: 0,
    });
    expect(s.prompt?.options).toHaveLength(3);
    chordStarts(2);
    expect(ctrl.getState().playingIndex).toBe(2);
    await endPlayback();
    expect(ctrl.getState()).toMatchObject({ playing: false, playingIndex: null });

    await advance(2500);
    ctrl.choose(0);
    s = ctrl.getState();
    expect(s.feedback).toMatchObject({
      status: 'correct',
      chosenIndex: 0,
      correctIndex: 0,
      source: 'choice',
      reactionMs: 2500,
    });
    expect(s).toMatchObject({ phase: 'answered', streak: 1, progress: { current: 1, total: 2 } });
    ctrl.choose(1); // already answered → ignored
    expect(ctrl.getState().score.total).toBe(1);

    ctrl.next();
    s = ctrl.getState();
    expect(s.prompt?.progressionId).not.toBe('p-1-5-6-4'); // never the same twice in a row
    expect(s.phase).toBe('answering');
    const wrong = s.prompt?.correctIndex === 0 ? 1 : 0;
    ctrl.choose(wrong);
    s = ctrl.getState();
    expect(s.feedback).toMatchObject({ status: 'wrong', chosenIndex: wrong });
    expect(s.history[0]).toMatchObject({ ok: false, chosenLabel: s.prompt?.options[wrong]?.label });

    ctrl.next();
    expect(ctrl.getState().status).toBe('finished');
    expect(log.at(-1)).toBe('stopAll');
    expect(bus.size()).toBe(0);
    await ctrl.whenIdle();
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toMatchObject({
      feature: 'progressionQuiz',
      ok: true,
      reactionMs: 2500,
      prompt: { progressionId: 'p-1-5-6-4', key: 'C', chords: ['C', 'G', 'Am', 'F'] },
      detail: { mode: 'choice', chosenId: 'p-1-5-6-4', replays: 0 },
    });
    expect(ends).toEqual([expect.objectContaining({ correct: 1, wrong: 1, total: 2, tries: 2 })]);
  });

  it('replay, bass only, skip via Enter, reveal, MIDI ignored in choice mode', async () => {
    const { ctrl, log, attempts } = make({ ...CONFIG, playBass: true, count: undefined });
    ctrl.start();
    expect(log[1]).toBe('seq:48,60,64,67|43,59,62,67|45,60,64,69|41,60,65,69@90x2');
    ctrl.replay();
    expect(log).toContain('seq-stop');
    ctrl.playBassOnly();
    expect(log.at(-1)).toBe('seq:48|43|45|41@90x2');
    chord([60, 64, 67]);
    await advance(200);
    expect(ctrl.getState().phase).toBe('answering');

    ctrl.reveal();
    let s = ctrl.getState();
    expect(s).toMatchObject({ phase: 'answered' });
    expect(s.feedback).toMatchObject({ status: 'wrong', skipped: true, correctIndex: 0 });
    expect(s.score).toMatchObject({ skipped: 1, total: 1 });
    ctrl.next(); // answered → just the next question
    ctrl.next(); // unanswered → skipped
    s = ctrl.getState();
    expect(s.score).toMatchObject({ skipped: 2, total: 2 });
    ctrl.stop();
    expect(ctrl.getState().status).toBe('finished');
    await ctrl.whenIdle();
    expect(attempts[0]).toMatchObject({
      ok: false,
      reactionMs: null,
      detail: { skipped: true, replays: 1, bassReplays: 1 },
    });
  });

  it('invalid config does not start; out-of-range choices are ignored', () => {
    const bad = make({ ...CONFIG, progressionIds: ['p-1-5-6-4'] });
    expect(bad.ctrl.getState().invalidConfig).toBe(true);
    bad.ctrl.start();
    expect(bad.ctrl.getState().status).toBe('idle');

    const { ctrl } = make();
    ctrl.start();
    ctrl.choose(7);
    ctrl.choose(-1);
    expect(ctrl.getState().phase).toBe('answering');
  });
});

describe('progression quiz controller — play', () => {
  const PLAY: ProgressionQuizConfig = { ...CONFIG, answerMode: 'play' };
  const C = [60, 64, 67];
  const G1 = [59, 62, 67]; // G, 1st inversion
  const Am2 = [64, 69, 72]; // Am, 2nd inversion
  const F = [53, 57, 60];

  it('all chords right on the first try → correct; progress follows', async () => {
    const { ctrl, attempts } = make(PLAY);
    ctrl.start();
    expect(ctrl.getState().playProgress).toEqual({
      current: 0,
      total: 4,
      wrongTries: 0,
      lastTry: null,
    });
    await advance(3000);
    chord(C); // early grade: no need to wait for the window
    expect(ctrl.getState().playProgress).toMatchObject({
      current: 1,
      lastTry: { index: 0, ok: true, expectedDisplay: 'C' },
    });
    release(C);
    for (const notes of [G1, Am2]) {
      await advance(500);
      chord(notes);
      release(notes);
    }
    expect(ctrl.getState().playProgress?.current).toBe(3);
    await advance(500);
    chord([41, ...F]); // with a bass note
    const s = ctrl.getState();
    expect(s.phase).toBe('answered');
    expect(s.feedback).toMatchObject({
      status: 'correct',
      source: 'play',
      wrongTries: 0,
      reactionMs: 4500,
    });
    expect(s.score).toMatchObject({ correct: 1, total: 1, tries: 4 });
    await ctrl.whenIdle();
    expect(attempts[0]).toMatchObject({
      ok: true,
      detail: { mode: 'play', wrongTries: 0, chordTries: expect.any(Array) as unknown },
    });
    expect((attempts[0]?.detail?.chordTries as unknown[]).length).toBe(4);
  });

  it('a wrong chord stays on that index, counts a try, and the question ends wrong', async () => {
    const { ctrl, ends } = make(PLAY);
    ctrl.start();
    chord(C);
    release(C);
    chord([60, 63, 67]); // Cm instead of G → graded after the capture window
    let s = ctrl.getState();
    expect(s.playProgress?.current).toBe(1);
    await advance(100);
    s = ctrl.getState();
    expect(s.playProgress).toMatchObject({
      current: 1,
      wrongTries: 1,
      lastTry: { index: 1, ok: false, played: [60, 63, 67], expectedDisplay: 'G' },
    });
    expect(s.score).toMatchObject({ total: 0, tries: 1 });
    expect(s.streak).toBe(0);
    release([60, 63, 67]);
    chord([60, 72]); // 2 pitch classes → noise, ignored
    await advance(100);
    release([60, 72]);
    expect(ctrl.getState().playProgress?.wrongTries).toBe(1);
    for (const notes of [G1, Am2, F]) {
      chord(notes);
      release(notes);
    }
    s = ctrl.getState();
    expect(s.feedback).toMatchObject({ status: 'wrong', wrongTries: 1, skipped: false });
    expect(s.score).toMatchObject({ correct: 0, wrong: 1, total: 1, tries: 5 });
    // further notes are ignored once answered
    chord(C);
    expect(ctrl.getState().score.tries).toBe(5);
    ctrl.stop();
    await ctrl.whenIdle();
    expect(ends).toEqual([expect.objectContaining({ wrong: 1, total: 1 })]);
  });

  it('submitChord (on-screen keyboard) and stop after a wrong chord counts the question wrong', async () => {
    const { ctrl, ends } = make(PLAY);
    ctrl.start();
    ctrl.submitChord([62, 65, 69]);
    expect(ctrl.getState().playProgress?.wrongTries).toBe(1);
    ctrl.stop();
    await ctrl.whenIdle();
    expect(ends).toEqual([expect.objectContaining({ wrong: 1, total: 1, tries: 1 })]);
  });
});

describe('progression quiz persistence (Dexie)', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    await Promise.all(db.tables.map((t) => t.clear()));
  });

  it('stores attempts and closes the session', async () => {
    const a = fakeAudio();
    let ids = 0;
    const ctrl = createProgressionQuizController(
      { ...CONFIG, count: undefined },
      { bus, audio: a.audio, rng: () => 0, makeId: () => `quiz${ids++}` },
    );
    ctrl.start();
    ctrl.choose(0);
    ctrl.next();
    ctrl.choose(ctrl.getState().prompt?.correctIndex === 0 ? 1 : 0);
    ctrl.stop();
    await ctrl.whenIdle();
    expect(await db.sessions.get('quiz0')).toMatchObject({
      feature: 'progressionQuiz',
      config: { answerMode: 'choice', keys: ['C'], choicesCount: 3, count: null },
      stats: { correct: 1, wrong: 1, total: 2 },
    });
    expect(await db.practiceLog.count()).toBeLessThanOrEqual(1);
    const attempts = await getSessionAttempts('quiz0');
    expect(attempts.map((x) => x.ok)).toEqual([true, false]);
    expect(attempts[0]).toMatchObject({
      feature: 'progressionQuiz',
      prompt: { progressionId: 'p-1-5-6-4', key: 'C' },
    });
  });
});
