import * as audio from '../audio';

vi.mock('smplr', () => ({
  SplendidGrandPiano: () => ({ ready: new Promise(() => {}), start: vi.fn(), stop: vi.fn() }),
}));

function param() {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}

class FakeAudioContext {
  currentTime = 10;
  state = 'running';
  destination = {};
  oscillators: { freq: number; start: number; stop: number[] }[] = [];
  resume = vi.fn(async () => {});
  createGain() {
    return { gain: param(), connect: (n: unknown) => n };
  }
  createOscillator() {
    const rec = { freq: 0, start: -1, stop: [] as number[] };
    this.oscillators.push(rec);
    const o = {
      type: 'sine',
      frequency: {
        set value(v: number) {
          rec.freq = v;
        },
        get value() {
          return rec.freq;
        },
      },
      connect: (n: unknown) => n,
      start: (t: number) => {
        rec.start = t;
      },
      stop: (t: number) => rec.stop.push(t),
    };
    return o;
  }
}

let ctx: FakeAudioContext;

beforeEach(() => {
  vi.useFakeTimers();
  ctx = new FakeAudioContext();
  audio._setAudioContextForTests(ctx as unknown as AudioContext);
});
afterEach(() => {
  audio.stopAll();
  vi.useRealTimers();
});

describe('audio (oscillator fallback while samples load)', () => {
  it('playChord schedules one voice per note at the right pitch', () => {
    audio.playChord([60, 69], 1);
    const fundamentals = ctx.oscillators.filter((_, i) => i % 2 === 0).map((o) => o.freq);
    expect(fundamentals[0]).toBeCloseTo(261.63, 1);
    expect(fundamentals[1]).toBeCloseTo(440, 5);
    expect(ctx.oscillators.every((o) => o.start === ctx.oscillators[0]!.start)).toBe(true);
  });

  it('playSequence spaces chords by bpm × beatsPerChord and reports progress', async () => {
    const onChord = vi.fn();
    const h = audio.playSequence([[60], [62], [64]], 120, 2, { onChord });
    const start = await h.started;
    const starts = [...new Set(ctx.oscillators.map((o) => o.start))];
    expect(starts).toEqual([start, start + 1, start + 2]);
    vi.advanceTimersByTime(1100);
    expect(onChord).toHaveBeenCalledTimes(2);
    let finished = false;
    void h.done.then(() => (finished = true));
    vi.advanceTimersByTime(3000);
    await Promise.resolve();
    expect(finished).toBe(true);
  });

  it('stop() cuts a sequence and resolves done', async () => {
    const h = audio.playCadence({ tonic: 'G', mode: 'major' });
    await h.started;
    expect(ctx.oscillators.length).toBe(4 * 4 * 2);
    audio.stopAll();
    await expect(h.done).resolves.toBeUndefined();
    expect(ctx.oscillators.every((o) => o.stop.length >= 2)).toBe(true);
  });

  it('playCadence rejects an invalid tonic', () => {
    expect(() => audio.playCadence({ tonic: 'H' })).toThrow();
  });

  it('setVolume clamps to 0..1', () => {
    audio.setVolume(2);
    expect(audio.getVolume()).toBe(1);
    audio.setVolume(-1);
    expect(audio.getVolume()).toBe(0);
    audio.setVolume(0.8);
  });

  it('reports loading status when piano samples start loading', async () => {
    const statuses: string[] = [];
    const un = audio.onAudioStatus((s) => statuses.push(s));
    await audio.ensureAudio();
    expect(statuses).toContain('loading');
    un();
  });
});
