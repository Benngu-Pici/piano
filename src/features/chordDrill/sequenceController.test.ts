import 'fake-indexeddb/auto';
import { createNoteBus, type NoteBus, type NoteEvent } from '@/io';
import type { NewAttempt } from '@/db/db';
import type { ChromaFrameLike } from '../shared/chromaHold';
import type { FeaturePersistence } from '../shared/persistence';
import type { ChordDrillConfig } from './contract';
import { createChordDrillController, type ChordDrillDeps } from './controller';

let clock = 0;
let bus: NoteBus;

const ev = (type: 'noteon' | 'noteoff', note: number, velocity = 80): NoteEvent => ({
  type,
  note,
  velocity: type === 'noteon' ? velocity : 0,
  time: clock,
  source: 'midi',
});

function advance(ms: number) {
  clock += ms;
  vi.advanceTimersByTime(ms);
}

/** Plays a chord (notes 5 ms apart), waits for the capture window, releases. */
function play(notes: number[], velocity = 80) {
  for (const n of notes) {
    bus.emit(ev('noteon', n, velocity));
    advance(5);
  }
  advance(150);
  for (const n of notes) bus.emit(ev('noteoff', n));
  advance(10);
}

function fakePersistence() {
  const calls = {
    attempts: [] as NewAttempt[],
    end: [] as { id: string; summary: unknown }[],
  };
  const p: FeaturePersistence = {
    startSession: async () => undefined,
    recordAttempt: async (a) => void calls.attempts.push(a),
    endSession: async (id, _stats, _at, summary) => void calls.end.push({ id, summary }),
  };
  return { p, calls };
}

// C – G – Am – F (p-1-5-6-4), whole progression
const SEQ: ChordDrillConfig = {
  keys: ['C'],
  qualities: ['major'],
  inversions: [0],
  count: 2,
  sequence: { length: 4, progressions: ['p-1-5-6-4'] },
};

function make(config: ChordDrillConfig, extra: ChordDrillDeps = {}) {
  const { p, calls } = fakePersistence();
  let id = 0;
  const ctrl = createChordDrillController(config, {
    bus,
    now: () => clock,
    wallNow: () => 1_700_000_000_000 + clock,
    rng: () => 0,
    getWindowMs: () => 120,
    getInputSource: () => 'midi',
    persistence: p,
    mastery: null,
    makeId: () => `id${id++}`,
    autoAdvanceMs: 300,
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

describe('chord drill sequence mode (T-125)', () => {
  it('plays a chain chord by chord, grades smoothness and scores the chain', async () => {
    const { ctrl, calls } = make(SEQ);
    ctrl.start();
    let s = ctrl.getState();
    expect(s.sequence?.steps.map((x) => x.symbol)).toEqual(['C', 'G', 'Am', 'F']);
    expect(s.prompt?.symbol).toBe('C');
    expect(s.sequence?.hint.length).toBe(3);

    play([72, 76, 79]); // C (right hand only: early grading closes on the 3rd chord tone)
    s = ctrl.getState();
    expect(s.feedback.status).toBe('correct');
    expect(s.sequence?.current).toBe(1);
    expect(s.prompt?.symbol).toBe('G');
    expect(s.sequence?.steps[0]?.voiceLeading).toBeNull(); // first chord: correctness only
    expect(s.score.total).toBe(0);

    play([71, 74, 79]); // G, smooth (keeps G5)
    s = ctrl.getState();
    expect(s.sequence?.steps[1]?.voiceLeading?.verdict).toBe('smooth');
    expect(s.sequenceStats).toMatchObject({ changes: 1, smooth: 1 });

    play([72, 76, 81]); // Am, smooth (keeps C, E)
    play([72, 77, 81]); // F
    s = ctrl.getState();
    expect(s.sequence?.complete).toBe(true);
    expect(s.feedback.scoredCorrect).toBe(true);
    expect(s.score).toMatchObject({ correct: 1, total: 1, tries: 4 });
    expect(s.progress.current).toBe(1);
    await ctrl.whenIdle();
    const last = calls.attempts.at(-1);
    expect(last?.detail?.sequence).toMatchObject({ index: 3, progressionId: 'p-1-5-6-4' });

    // next chain after auto-advance; a wrong chord keeps the chord on screen, chain is wrong
    advance(300);
    s = ctrl.getState();
    expect(s.sequence?.current).toBe(0);
    play([60, 63, 67]); // Cm: wrong for whatever comes first
    s = ctrl.getState();
    expect(s.feedback.status).toBe('wrong');
    expect(s.sequence?.steps[0]?.wrongTries).toBe(1);
    expect(s.sequence?.current).toBe(0);
    ctrl.stop();
    await ctrl.whenIdle();
    expect(ctrl.getState().score).toMatchObject({ correct: 1, wrong: 1 });
    expect(calls.end[0]?.summary).toMatchObject({ sequence: { changes: 3 } });
  });

  it('mic mode: chords by chroma, no smoothness', () => {
    const sink: { emit: ((f: ChromaFrameLike) => void) | null } = { emit: null };
    const { ctrl } = make(SEQ, {
      getInputSource: () => 'mic',
      getMicChordThreshold: () => 0.5,
      micHoldMs: 100,
      subscribeChroma: (l) => {
        sink.emit = l;
        return () => {
          sink.emit = null;
        };
      },
    });
    ctrl.start();
    expect(ctrl.getState().sequence?.smoothnessGraded).toBe(false);
    const chroma = (pcs: number[]) =>
      Array.from({ length: 12 }, (_, i) => (pcs.includes(i) ? 1 : 0));
    for (let t = 0; t <= 200; t += 50) {
      clock += 50;
      sink.emit?.({ chroma: chroma([0, 4, 7]), time: clock, suppressed: false });
    }
    const s = ctrl.getState();
    expect(s.sequence?.current).toBe(1);
    expect(s.sequence?.steps[0]?.voiceLeading).toBeNull();
    expect(s.sequence?.hint.length).toBe(3);
    ctrl.dispose();
  });

  it('touch quality (T-126): snapshot while running, summary saved at the end (MIDI only)', async () => {
    const { ctrl, calls } = make({ ...SEQ, touchQuality: true });
    ctrl.start();
    expect(ctrl.getState().touch?.notes).toBe(0);
    play([72, 76, 79], 100);
    advance(300); // throttled snapshot
    expect(ctrl.getState().touch?.notes).toBe(3);
    ctrl.stop();
    await ctrl.whenIdle();
    expect(ctrl.getState().touch?.notes).toBe(3);
    expect(calls.end[0]?.summary).toMatchObject({ touch: { notes: 3 } });

    const kb = make({ ...SEQ, touchQuality: true }, { getInputSource: () => 'keyboard' });
    kb.ctrl.start();
    expect(kb.ctrl.getState().touch).toBeNull();
    kb.ctrl.dispose();
  });

  it('flags an invalid sequence config', () => {
    const { ctrl } = make({ ...SEQ, sequence: { length: 2, progressions: ['nope'] } });
    expect(ctrl.getState().invalidConfig).toBe(true);
    ctrl.start();
    expect(ctrl.getState().status).toBe('idle');
  });
});
