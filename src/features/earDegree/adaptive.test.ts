import { createNoteBus } from '@/io';
import { DAY_MS, type MasteryRow } from '../shared/adaptive';
import { fakeMasteryStore } from '../shared/fakeMastery';
import type { EarAudio } from './audio';
import type { EarDegreeConfig } from './contract';
import { createEarDegreeController } from './controller';

const WALL = 1_700_000_000_000;
const audio: EarAudio = {
  ensureAudio: () => Promise.resolve(),
  playCadence: () => ({ done: Promise.resolve(), stop: () => undefined }),
  playTarget: () => undefined,
  stopAll: () => undefined,
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const known = (item: string, kind: MasteryRow['kind']): MasteryRow => ({
  item,
  kind,
  box: 5,
  due: WALL + 30 * DAY_MS,
  lastAt: WALL,
  seen: 4,
  correct: 4,
  wrong: 0,
});

describe('nghe bậc — adaptive + mastery, T-103', () => {
  it('asks weak degrees more often and records degree + key items', async () => {
    const mastery = fakeMasteryStore([
      ...[1, 2, 3, 5, 6, 7].map((d) => known(`degree:${d}`, 'degree')),
      { ...known('degree:4', 'degree'), box: 1, due: WALL },
      known('key:C', 'key'),
    ]);
    let r = 0;
    let clock = 0;
    const config: EarDegreeConfig = {
      keys: ['C', 'G'],
      mode: 'major',
      level: 'note',
      autoNext: false,
      adaptive: true,
    };
    const ctrl = createEarDegreeController(config, {
      bus: createNoteBus(),
      audio,
      now: () => clock,
      wallNow: () => WALL + clock,
      rng: () => ((r += 0.31), r % 1),
      persistence: null,
      mastery,
    });
    ctrl.start();
    await ctrl.whenIdle();
    const degrees: number[] = [];
    for (let i = 0; i < 12; i++) {
      // known degrees answered right (stay known), the weak one answered wrong (stays in box 1)
      const cur = ctrl.getState().prompt;
      if (cur) ctrl.answer(cur.degree === 4 ? 3 : cur.degree);
      ctrl.next();
      clock += 10;
      await vi.advanceTimersByTimeAsync(400);
      degrees.push(ctrl.getState().prompt?.degree ?? 0);
    }
    for (let i = 1; i < degrees.length; i++) expect(degrees[i]).not.toBe(degrees[i - 1]);
    expect(degrees.filter((d) => d === 4).length).toBeGreaterThanOrEqual(5);

    const p = ctrl.getState().prompt;
    if (!p) throw new Error('no prompt');
    mastery.records.length = 0;
    ctrl.answer(p.degree);
    await ctrl.whenIdle();
    expect(mastery.records).toEqual([
      { item: `degree:${p.degree}`, ok: true },
      { item: `key:${p.key.tonic}`, ok: true },
    ]);
    ctrl.stop();
  });
});
