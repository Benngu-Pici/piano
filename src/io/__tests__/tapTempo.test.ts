import { describe, expect, it } from 'vitest';
import { createTapTempo } from '../tapTempo';

function tapAll(times: number[], t = createTapTempo()) {
  return times.map((x) => t.tap(x));
}

describe('createTapTempo', () => {
  it('needs 4 taps before reporting', () => {
    const r = tapAll([0, 500, 1000, 1500]);
    expect(r.slice(0, 3)).toEqual([null, null, null]);
    expect(r[3]).toBe(120);
  });

  it('averages the most recent intervals only (window 6 by default)', () => {
    const t = createTapTempo();
    // 4 khoảng 1000 ms (60 bpm) rồi 6 khoảng 500 ms (120 bpm) → chỉ còn 500 ms trong cửa sổ.
    let time = 0;
    t.tap(time);
    for (let i = 0; i < 4; i++) t.tap((time += 1000));
    let bpm: number | null = null;
    for (let i = 0; i < 6; i++) bpm = t.tap((time += 500));
    expect(bpm).toBe(120);
  });

  it('window can be set (e.g. 4)', () => {
    const t = createTapTempo({ window: 4 });
    const r = tapAll([0, 1000, 2000, 3000, 3500, 4000, 4500, 5000], t);
    expect(r[7]).toBe(120);
  });

  it('a gap > 2 s restarts the measurement', () => {
    const t = createTapTempo();
    tapAll([0, 500, 1000, 1500], t);
    expect(t.tap(4000)).toBeNull();
    expect(t.tap(4600)).toBeNull();
    expect(t.tap(5200)).toBeNull();
    expect(t.tap(5800)).toBe(100);
  });

  it('ignores non-increasing timestamps and reset() clears state', () => {
    const t = createTapTempo();
    tapAll([0, 500, 1000, 1500], t);
    expect(t.tap(1500)).toBeNull();
    t.reset();
    expect(t.tap(2000)).toBeNull();
    expect(tapAll([2500, 3000, 3500], t)[2]).toBe(120);
  });

  it('rounds to 0.1 bpm', () => {
    expect(tapAll([0, 700, 1400, 2100])[3]).toBe(85.7);
  });
});
