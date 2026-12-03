import {
  createMetronome,
  METER_PRESETS,
  type MetronomeTick,
  type TickLevel,
  type WakeTimer,
} from '../metronome';

class FakeClock {
  currentTime = 0;
}

function setup(opts: Partial<Parameters<typeof createMetronome>[0]> = {}) {
  const ctx = new FakeClock();
  let wake: (() => void) | null = null;
  const timer: WakeTimer = {
    start: (fn) => {
      wake = fn;
    },
    stop: () => {
      wake = null;
    },
  };
  const clicks: { time: number; level: TickLevel }[] = [];
  const scheduled: MetronomeTick[] = [];
  const later: (() => void)[] = [];
  const m = createMetronome({
    bpm: 120,
    context: ctx,
    timer,
    playClick: (time, level) => clicks.push({ time, level }),
    onSchedule: (t) => scheduled.push(t),
    setTimeoutFn: (fn) => later.push(fn),
    ...opts,
  });
  /** Tua thời gian âm thanh, đánh thức scheduler mỗi 25 ms như timer thật. */
  const run = (sec: number) => {
    const end = ctx.currentTime + sec;
    while (ctx.currentTime < end - 1e-9) {
      ctx.currentTime = Math.min(end, ctx.currentTime + 0.025);
      wake?.();
    }
  };
  return { ctx, m, clicks, scheduled, later, run, isAwake: () => wake !== null };
}

describe('metronome', () => {
  it('schedules 4/4 at 120 bpm exactly 0.5 s apart with accent on beat 1', () => {
    const { m, clicks, run } = setup({ beatsPerBar: 4 });
    m.start();
    run(4);
    expect(clicks.length).toBeGreaterThanOrEqual(8);
    clicks.slice(1).forEach((c, i) => expect(c.time - clicks[i]!.time).toBeCloseTo(0.5, 9));
    expect(clicks.slice(0, 8).map((c) => c.level)).toEqual([
      'accent',
      'beat',
      'beat',
      'beat',
      'accent',
      'beat',
      'beat',
      'beat',
    ]);
  });

  it('only schedules within the lookahead window (~100 ms)', () => {
    const { ctx, m, clicks, run } = setup();
    m.start();
    run(1.0);
    for (const c of clicks) expect(c.time).toBeLessThanOrEqual(ctx.currentTime + 0.1 + 1e-9);
    expect(clicks.at(-1)!.time).toBeGreaterThan(ctx.currentTime - 0.5);
  });

  it('is independent of wake-timer jitter (late wake-ups keep exact times)', () => {
    const { ctx, m, clicks, run } = setup({ scheduleAheadSec: 0.1 });
    m.start();
    run(0.5);
    // simulate a 90 ms stall: timer wakes late but still within lookahead
    ctx.currentTime += 0.09;
    run(1);
    const times = clicks.map((c) => c.time);
    times.slice(1).forEach((t, i) => expect(t - times[i]!).toBeCloseTo(0.5, 9));
  });

  it('6/8 preset: 2 beats × 3 subdivisions', () => {
    const { m, clicks, scheduled, run } = setup({ bpm: 60, ...METER_PRESETS['6/8'] });
    m.start();
    run(2.1);
    expect(clicks.slice(0, 6).map((c) => c.level)).toEqual([
      'accent',
      'sub',
      'sub',
      'beat',
      'sub',
      'sub',
    ]);
    expect(clicks[1]!.time - clicks[0]!.time).toBeCloseTo(1 / 3, 9);
    expect(scheduled[6]).toMatchObject({ bar: 1, beat: 0, sub: 0, level: 'accent', index: 6 });
  });

  it('3/4 without accent', () => {
    const { m, clicks, run } = setup({ ...METER_PRESETS['3/4'], accentFirst: false });
    m.start();
    run(2);
    expect(clicks.every((c) => c.level === 'beat')).toBe(true);
  });

  it('setBpm changes the interval from the next tick', () => {
    const { m, clicks, run } = setup({ bpm: 60 });
    m.start();
    run(1.2);
    const n = clicks.length;
    m.setBpm(120);
    run(2);
    const after = clicks.slice(n - 1);
    expect(after[1]!.time - after[0]!.time).toBeCloseTo(0.5, 9);
    expect(after[2]!.time - after[1]!.time).toBeCloseTo(0.5, 9);
    expect(m.bpm).toBe(120);
  });

  it('stop halts scheduling and the wake timer', () => {
    const { m, clicks, run, isAwake } = setup();
    m.start();
    expect(m.running).toBe(true);
    run(1);
    m.stop();
    expect(isAwake()).toBe(false);
    const n = clicks.length;
    run(1);
    expect(clicks.length).toBe(n);
    expect(m.running).toBe(false);
  });

  it('onTick is deferred via setTimeout for UI', () => {
    const onTick = vi.fn();
    const { m, later, run } = setup({ onTick });
    m.start();
    run(0.1);
    expect(onTick).not.toHaveBeenCalled();
    expect(later.length).toBeGreaterThan(0);
    later.forEach((fn) => fn());
    expect(onTick).toHaveBeenCalledWith(expect.objectContaining({ index: 0, level: 'accent' }));
  });

  it('skips missed ticks after a long stall instead of bursting', () => {
    const { ctx, m, clicks, run } = setup();
    m.start();
    run(0.5);
    const n = clicks.length;
    ctx.currentTime += 5; // laptop slept
    run(0.05);
    expect(clicks.length - n).toBeLessThanOrEqual(2);
    expect(clicks.at(-1)!.time).toBeGreaterThanOrEqual(ctx.currentTime - 0.6);
  });

  it('schedules further ahead when the tab is hidden', () => {
    const { ctx, m, clicks, run } = setup();
    const spy = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    m.start();
    run(0.05);
    expect(clicks.at(-1)!.time).toBeGreaterThan(ctx.currentTime + 0.3);
    spy.mockRestore();
    m.stop();
  });
});
