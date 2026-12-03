import { createNoteBus, type NoteBus } from '@/io';
import { chordPitchClasses } from '@/engine';
import { DAY_MS, type MasteryRow } from '../shared/adaptive';
import type { ChromaFrameLike } from '../shared/chromaHold';
import { fakeMasteryStore } from '../shared/fakeMastery';
import type { QuizAudio } from './audio';
import type { ProgressionQuizConfig } from './contract';
import { createProgressionQuizController, type ProgressionQuizDeps } from './controller';

let clock = 0;
let bus: NoteBus;
let chromaListeners: Set<(f: ChromaFrameLike) => void>;
const WALL = 1_700_000_000_000;

const audio: QuizAudio = {
  ensureAudio: () => Promise.resolve(),
  playSequence: () => ({ done: new Promise<void>(() => undefined), stop: () => undefined }),
  stopAll: () => undefined,
};

function holdChord(symbol: string, ms = 300, suppressed = false) {
  const chroma = new Float64Array(12);
  for (const p of chordPitchClasses(symbol)) chroma[p] = 1;
  for (let t = 0; t <= ms; t += 50) {
    for (const l of [...chromaListeners]) l({ chroma, time: clock, suppressed });
    clock += 50;
  }
  // a gap between chords
  for (const l of [...chromaListeners])
    l({ chroma: new Float64Array(12), time: clock, suppressed });
}

const CONFIG: ProgressionQuizConfig = {
  progressionIds: ['p-1-5-6-4', 'p-6-4-1-5', 'p-1-6-4-5', 'p-2-5-1'],
  keys: ['C'],
  answerMode: 'play',
  bpm: 90,
  beatsPerChord: 2,
  choicesCount: 3,
  count: 3,
  playBass: false,
};

function make(config: ProgressionQuizConfig, extra: ProgressionQuizDeps = {}) {
  let id = 0;
  return createProgressionQuizController(config, {
    bus,
    audio,
    now: () => clock,
    wallNow: () => WALL + clock,
    rng: () => 0,
    persistence: null,
    getWindowMs: () => 100,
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

describe('progression quiz — play mode via mic (chroma), T-106', () => {
  it('accepts each chord held above the threshold and scores the question', async () => {
    const mastery = fakeMasteryStore();
    const ctrl = make(CONFIG, { getInputSource: () => 'mic', mastery });
    expect(ctrl.getState().chromaPlay).toBe(true);
    ctrl.start();
    const p = ctrl.getState().prompt;
    if (!p) throw new Error('no prompt');
    // app playback (suppressed) never counts
    holdChord(p.chords[0] ?? '', 400, true);
    expect(ctrl.getState().playProgress?.current).toBe(0);
    for (const [i, c] of p.chords.entries()) {
      holdChord(c);
      expect(ctrl.getState().playProgress?.current ?? p.chords.length).toBe(i + 1);
    }
    const s = ctrl.getState();
    expect(s.phase).toBe('answered');
    expect(s.feedback).toMatchObject({ status: 'correct', source: 'play', wrongTries: 0 });
    expect(s.playProgress?.lastTry?.played).toEqual([]);
    await ctrl.whenIdle();
    expect(mastery.records).toEqual([{ item: `prog:${p.progressionId}`, ok: true }]);
    ctrl.stop();
    expect(chromaListeners.size).toBe(0);
  });

  it('choice mode with the mic is unchanged (chromaPlay false)', () => {
    const ctrl = make({ ...CONFIG, answerMode: 'choice' }, { getInputSource: () => 'mic' });
    expect(ctrl.getState().chromaPlay).toBe(false);
  });
});

describe('progression quiz — adaptive, T-103', () => {
  it('prefers weak progressions, never the same twice in a row', async () => {
    const known = (id: string): MasteryRow => ({
      item: `prog:${id}`,
      kind: 'prog',
      box: 5,
      due: WALL + 30 * DAY_MS,
      lastAt: WALL,
      seen: 4,
      correct: 4,
      wrong: 0,
    });
    const mastery = fakeMasteryStore([
      known('p-1-5-6-4'),
      known('p-6-4-1-5'),
      known('p-1-6-4-5'),
      { ...known('p-2-5-1'), box: 1, due: WALL },
    ]);
    let r = 0;
    const ctrl = make(
      { ...CONFIG, answerMode: 'choice', count: undefined, adaptive: true },
      { getInputSource: () => 'midi', mastery, rng: () => ((r += 0.29), r % 1) },
    );
    ctrl.start();
    await ctrl.whenIdle();
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      // known progressions answered right (stay known), the weak one skipped (stays in box 1)
      const cur = ctrl.getState().prompt;
      if (cur && cur.progressionId !== 'p-2-5-1') ctrl.choose(cur.correctIndex);
      ctrl.next();
      ids.push(ctrl.getState().prompt?.progressionId ?? '');
    }
    for (let i = 1; i < ids.length; i++) expect(ids[i]).not.toBe(ids[i - 1]);
    expect(ids.filter((x) => x === 'p-2-5-1').length).toBeGreaterThanOrEqual(5);
    ctrl.stop();
  });
});
