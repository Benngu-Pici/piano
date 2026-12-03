import { describe, expect, it } from 'vitest';
import {
  checkpointHref,
  checkpointLaunch,
  launchedBlock,
  practiceDay,
  practiceHref,
  practiceStreak,
} from './plan';

describe('curriculum calendar', () => {
  it('uses Sundays and the Saturday exam without shifting month boundaries', () => {
    expect(practiceDay('2026-12-06')).toMatchObject({ week: { index: 1 }, checkpointDay: false });
    expect(practiceDay('2026-12-13')).toMatchObject({ week: { index: 1 }, checkpointDay: true });
    expect(practiceDay('2027-02-06')).toMatchObject({
      week: { index: 9 },
      checkpointDay: true,
      daysToExam: 0,
    });
    expect(practiceDay('2027-02-07')).toMatchObject({
      week: { index: 9 },
      checkpointDay: false,
      daysToExam: -1,
    });
  });

  it('reopens only a block or checkpoint matching the active exercise', () => {
    const { week } = practiceDay('2026-12-07');
    const index = week.planNoInstrument.findIndex((block) => block.activity === 'melodyEcho');
    const block = week.planNoInstrument[index]!;
    const url = new URL(
      practiceHref(block, week.index, 'planNoInstrument', index)!,
      'https://pianoear.test',
    );
    expect(launchedBlock(url.searchParams, 'melodyEcho')).toEqual(block);
    expect(launchedBlock(url.searchParams, 'earDegree')).toBeNull();
    const checkpoint = new URL(checkpointHref(week.index, 'melody'), 'https://pianoear.test');
    expect(checkpointLaunch(checkpoint.searchParams, 'melody')).toMatchObject({
      count: 10,
      week: { index: 1 },
    });
  });

  it('keeps a streak through yesterday and stops at an omitted day', () => {
    const dates = new Set(['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01']);
    expect(practiceStreak(dates, '2027-01-02')).toBe(3);
    expect(practiceStreak(dates, '2027-01-03')).toBe(0);
  });
});
