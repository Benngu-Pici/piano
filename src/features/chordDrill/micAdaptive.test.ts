import { createNoteBus, type NoteBus } from '@/io';
import { DAY_MS, type MasteryRow } from '../shared/adaptive';
import type { ChromaFrameLike } from '../shared/chromaHold';
import { fakeMasteryStore } from '../shared/fakeMastery';
import type { ChordDrillConfig } from './contract';
import { createChordDrillController, type ChordDrillDeps } from './controller';

let clock = 0;
let bus: NoteBus;
let chromaListeners: Set<(f: ChromaFrameLike) => void>;

const WALL = 1_700_000_000_000;

function chromaFrame(pcs: number[], suppressed = false): ChromaFrameLike {
  const chroma = new Float64Array(12);
  for (const p of pcs) chroma[p] = 1;
  return { chroma, time: clock, suppressed };
}
/** Emits the same chroma every 50 ms for `ms`. */
function holdChroma(pcs: number[], ms: number) {
  for (let t = 0; t <= ms; t += 50) {
    for (const l of [...chromaListeners]) l(chromaFrame(pcs));
    clock += 50;
    vi.advanceTimersByTime(50);
  }
}

function make(config: ChordDrillConfig, extra: ChordDrillDeps = {}) {
  let id = 0;
  return createChordDrillController(config, {
    bus,
    now: () => clock,
    wallNow: () => WALL + clock,
    rng: () => 0,
    getWindowMs: () => 120,
    persistence: null,
    makeId: () => `id${id++}`,
    subscribeChroma: (l) => {
      chromaListeners.add(l);
      return () => chromaListeners.delete(l);
    },
    getMicChordThreshold: () => 0.75,
    ...extra,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1000;
  bus = createNoteBus();
  chromaListeners = new Set();
});
afterEach(() => vi.useRealTimers());

describe('chord drill — mic (chroma) mode, T-106', () => {
  const CONFIG: ChordDrillConfig = { keys: ['C', 'D'], qualities: ['major'], inversions: [1, 2] };

  it('grades by chroma held ≥ 250 ms, root position only, no inversion check', async () => {
    const mastery = fakeMasteryStore();
    const ctrl = make(CONFIG, { getInputSource: () => 'mic', mastery });
    expect(ctrl.getState()).toMatchObject({ gradingMode: 'chroma', inversionCheck: false });
    ctrl.start();
    expect(chromaListeners.size).toBe(1);
    const p = ctrl.getState().prompt;
    expect(p).toMatchObject({ symbol: 'C', inversion: 0 });
    // MIDI/mic NoteEvents are not graded in chroma mode
    bus.emit({ type: 'noteon', note: 62, velocity: 80, time: clock, source: 'mic' });
    bus.emit({ type: 'noteon', note: 66, velocity: 80, time: clock, source: 'mic' });
    vi.advanceTimersByTime(200);
    expect(ctrl.getState().feedback.status).toBe('idle');

    clock += 300; // user needs 300 ms + hold
    holdChroma([2, 6, 9], 200); // D major: wrong chord, never correct
    expect(ctrl.getState().feedback.status).toBe('idle');
    const reachedAt = clock;
    holdChroma([0, 4, 7], 300);
    const s = ctrl.getState();
    expect(s.feedback).toMatchObject({ status: 'correct', scoredCorrect: true, reason: 'ok' });
    expect(s.feedback.reactionMs).toBe(reachedAt - 1000);
    expect(s.score.correct).toBe(1);
    await ctrl.whenIdle();
    expect(mastery.records).toEqual([{ item: 'chord:C:major:0', ok: true }]);
    vi.advanceTimersByTime(400);
    expect(ctrl.getState().prompt).toMatchObject({ symbol: 'D', inversion: 0 });
    ctrl.stop();
    expect(chromaListeners.size).toBe(0);
  });

  it('suppressed frames (app audio) never count', () => {
    const ctrl = make(CONFIG, { getInputSource: () => 'mic', mastery: null });
    ctrl.start();
    for (let i = 0; i < 10; i++) {
      for (const l of [...chromaListeners]) l(chromaFrame([0, 4, 7], true));
      clock += 50;
    }
    expect(ctrl.getState().feedback.status).toBe('idle');
  });

  it('switching the source while running re-attaches input', () => {
    const ctrl = make(CONFIG, { getInputSource: () => 'midi', mastery: null });
    ctrl.start();
    expect(ctrl.getState().inversionCheck).toBe(true);
    expect(chromaListeners.size).toBe(0);
    ctrl.setInputSource('mic');
    expect(ctrl.getState()).toMatchObject({ inputSource: 'mic', inversionCheck: false });
    expect(chromaListeners.size).toBe(1);
    ctrl.setInputSource('keyboard');
    expect(chromaListeners.size).toBe(0);
    ctrl.stop();
  });
});

describe('chord drill — adaptive + mastery, T-103', () => {
  const known = (item: string): MasteryRow => ({
    item,
    kind: 'chord',
    box: 5,
    due: WALL + 30 * DAY_MS,
    lastAt: WALL,
    seen: 5,
    correct: 5,
    wrong: 0,
  });
  const CONFIG: ChordDrillConfig = {
    keys: ['C', 'D', 'E'],
    qualities: ['major'],
    inversions: [0],
    adaptive: true,
  };

  it('asks the weak chord most often without immediate repeats', async () => {
    const mastery = fakeMasteryStore([
      known('chord:C:major:0'),
      known('chord:D:major:0'),
      { ...known('chord:E:major:0'), box: 1, due: WALL },
    ]);
    let r = 0;
    const ctrl = make(CONFIG, {
      getInputSource: () => 'midi',
      mastery,
      rng: () => ((r += 0.37), r % 1),
    });
    ctrl.start();
    await ctrl.whenIdle(); // mastery loaded
    const seen: string[] = [];
    const VOICING: Record<string, number[]> = {
      C: [60, 64, 67],
      D: [62, 66, 69],
      E: [64, 68, 71],
    };
    for (let i = 0; i < 12; i++) {
      // known chords played right (stay known), the weak one skipped (stays in box 1)
      const cur = ctrl.getState().prompt?.symbol ?? '';
      if (cur !== 'E') ctrl.submit(VOICING[cur] ?? []);
      ctrl.skip();
      seen.push(ctrl.getState().prompt?.symbol ?? '');
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    expect(seen.filter((s) => s === 'E').length).toBeGreaterThanOrEqual(5);
    ctrl.stop();
  });

  it('records the first try only (wrong then correct → wrong)', async () => {
    const mastery = fakeMasteryStore();
    const ctrl = make({ ...CONFIG, keys: ['C'], adaptive: false }, { mastery });
    ctrl.start();
    ctrl.submit([60, 63, 67]); // Cm: wrong
    ctrl.submit([60, 64, 67]); // C: correct retry
    await ctrl.whenIdle();
    expect(mastery.records).toEqual([{ item: 'chord:C:major:0', ok: false }]);
    expect(mastery.rows.get('chord:C:major:0')?.box).toBe(1);
    ctrl.stop();
  });
});
