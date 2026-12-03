import {
  applyAnswer,
  chordItem,
  DAY_MS,
  degreeItem,
  itemKind,
  itemWeight,
  keyItem,
  levelDecision,
  melodyItem,
  pickWeighted,
  progItem,
  type MasteryRow,
} from './adaptive';

const NOW = 1_800_000_000_000;

const row = (item: string, box: MasteryRow['box'], due: number): MasteryRow => ({
  item,
  kind: itemKind(item) ?? 'chord',
  box,
  due,
  lastAt: NOW - DAY_MS,
  seen: 3,
  correct: 2,
  wrong: 1,
});

/** Deterministic rng sequence 0, 1/n, 2/n … */
const sweep = (n: number) => {
  let i = 0;
  return () => (i++ % n) / n;
};

describe('item keys', () => {
  it('builds documented keys and reads their kind', () => {
    expect(chordItem('Eb', 'm7', 1)).toBe('chord:Eb:m7:1');
    expect(degreeItem(5)).toBe('degree:5');
    expect(progItem('pop-1564')).toBe('prog:pop-1564');
    expect(melodyItem('s1-3')).toBe('melody:s1-3');
    expect(keyItem('Bb')).toBe('key:Bb');
    expect(itemKind('chord:C:major:0')).toBe('chord');
    expect(itemKind('key:F#')).toBe('key');
    expect(itemKind('nope:1')).toBeNull();
  });
});

describe('Leitner', () => {
  it('correct first try moves one box up (max 5) with 0/1/2/4/8-day intervals', () => {
    let r = applyAnswer(undefined, 'degree:3', true, NOW);
    expect(r).toMatchObject({ box: 2, due: NOW + DAY_MS, seen: 1, correct: 1, wrong: 0 });
    expect(r.kind).toBe('degree');
    const dues: number[] = [];
    for (let i = 0; i < 5; i++) {
      r = applyAnswer(r, 'degree:3', true, NOW);
      dues.push((r.due - NOW) / DAY_MS);
    }
    expect(r.box).toBe(5);
    expect(dues).toEqual([2, 4, 8, 8, 8]);
  });

  it('wrong sends the item back to box 1, due now', () => {
    const r = applyAnswer(row('prog:x', 4, NOW + 3 * DAY_MS), 'prog:x', false, NOW);
    expect(r).toMatchObject({ box: 1, due: NOW, wrong: 2, seen: 4 });
  });
});

describe('pickWeighted', () => {
  it('returns null for an empty list and the only item even when avoided', () => {
    expect(pickWeighted([], NOW)).toBeNull();
    expect(pickWeighted([{ item: 'a' }], NOW, { avoid: 'a' })?.item).toBe('a');
  });

  it('never repeats the previous item when another exists', () => {
    const items = [{ item: 'a' }, { item: 'b' }];
    for (let i = 0; i < 20; i++)
      expect(pickWeighted(items, NOW, { rng: () => i / 20, avoid: 'a' })?.item).toBe('b');
  });

  it('weights due and low-box items far above known, not-due ones', () => {
    const weak = row('chord:C:major:0', 1, NOW);
    const known = row('chord:D:major:0', 5, NOW + 5 * DAY_MS);
    const dueMid = row('chord:E:major:0', 3, NOW - 1);
    const notDueMid = row('chord:F:major:0', 3, NOW + DAY_MS);
    expect(itemWeight(weak, NOW)).toBeGreaterThan(itemWeight(dueMid, NOW));
    expect(itemWeight(dueMid, NOW)).toBeGreaterThan(itemWeight(notDueMid, NOW));
    expect(itemWeight(notDueMid, NOW)).toBeGreaterThan(itemWeight(known, NOW));
    expect(itemWeight(null, NOW)).toBeGreaterThan(itemWeight(notDueMid, NOW));

    const items = [
      { item: weak.item, mastery: weak },
      { item: known.item, mastery: known },
    ];
    const rng = sweep(100);
    const counts = new Map<string, number>();
    for (let i = 0; i < 100; i++) {
      const it = pickWeighted(items, NOW, { rng })?.item ?? '';
      counts.set(it, (counts.get(it) ?? 0) + 1);
    }
    expect(counts.get(weak.item) ?? 0).toBeGreaterThan(95);
    expect(counts.get(known.item) ?? 0).toBeGreaterThan(0);
  });
});

describe('levelDecision', () => {
  it('up after two sessions ≥ 85 %, down under 65 %, else stay', () => {
    expect(levelDecision([])).toBe('stay');
    expect(levelDecision([0.9])).toBe('stay');
    expect(levelDecision([0.85, 0.9])).toBe('up');
    expect(levelDecision([0.6, 0.85, 0.86])).toBe('up');
    expect(levelDecision([0.9, 0.8])).toBe('stay');
    expect(levelDecision([0.9, 0.64])).toBe('down');
    expect(levelDecision([0.65])).toBe('stay');
    expect(levelDecision([{ accuracy: 0.9 }, { accuracy: 0.95 }])).toBe('up');
  });
});
