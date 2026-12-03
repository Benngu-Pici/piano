import { Dexie } from 'dexie';
import { createDb, type MasteryRow, type PianoEarDB } from '@/db/db';
import { DAY_MS } from './adaptive';
import {
  createDbMasteryStore,
  createMasteryTracker,
  loadMastery,
  recordMastery,
  type MasteryStore,
} from './mastery';

const NAME = 'pianoear-mastery-test';
let database: PianoEarDB;

beforeEach(async () => {
  database = createDb(NAME);
  await database.open();
});
afterEach(async () => {
  database.close();
  await Dexie.delete(NAME);
});

describe('mastery table (Dexie)', () => {
  it('records Leitner answers with read-modify-write', async () => {
    await recordMastery('degree:4', true, 1000, database);
    await recordMastery('degree:4', true, 2000, database);
    const r = await recordMastery('chord:C:major:0', false, 3000, database);
    expect(r).toMatchObject({ box: 1, kind: 'chord', due: 3000 });
    expect(await database.mastery.get('degree:4')).toMatchObject({
      box: 3,
      due: 2000 + 2 * DAY_MS,
      seen: 2,
      correct: 2,
    });
    expect((await loadMastery('degree', database)).map((x) => x.item)).toEqual(['degree:4']);
  });

  it('tracker loads, picks weak items, records without blocking', async () => {
    const store = createDbMasteryStore(database);
    await recordMastery('degree:1', true, 0, database);
    await recordMastery('degree:1', true, 0, database);
    await recordMastery('degree:1', true, 0, database); // box 4, due in 4 days
    const tracker = createMasteryTracker(['degree'], store);
    tracker.load();
    await tracker.whenIdle();
    expect(tracker.get('degree:1')?.box).toBe(4);
    // degree:2 never seen → much heavier than a known, not-due degree:1
    let twos = 0;
    for (let i = 0; i < 20; i++)
      if (tracker.pick(['degree:1', 'degree:2'], DAY_MS, () => i / 20) === 'degree:2') twos++;
    expect(twos).toBeGreaterThanOrEqual(18);
    tracker.record('degree:1', false, DAY_MS);
    expect(tracker.get('degree:1')?.box).toBe(1); // local update is synchronous
    await tracker.whenIdle();
    expect(await database.mastery.get('degree:1')).toMatchObject({ box: 1, wrong: 1 });
  });

  it('a late load does not overwrite local answers; errors are reported', async () => {
    let release: () => void = () => undefined;
    const loaded = new Promise<MasteryRow[]>((resolve) => {
      release = () =>
        resolve([
          {
            item: 'prog:a',
            kind: 'prog',
            box: 5,
            due: 0,
            lastAt: 0,
            seen: 9,
            correct: 9,
            wrong: 0,
          },
        ]);
    });
    const errors: unknown[] = [];
    const store: MasteryStore = {
      load: () => loaded,
      record: () => Promise.reject(new Error('quota')),
    };
    const tracker = createMasteryTracker(['prog'], store, (e) => errors.push(e));
    tracker.load();
    tracker.record('prog:a', false, 5);
    release();
    await tracker.whenIdle();
    expect(tracker.get('prog:a')?.box).toBe(1);
    expect(errors).toHaveLength(1);
  });
});
