import {
  _resetAppAudioActivity,
  cutAppAudio,
  getAppAudioTailMs,
  isAppAudioActive,
  markAppAudio,
  setAppAudioTailMs,
} from '../appAudioActivity';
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
  currentTime = 0;
  state = 'running';
  destination = {};
  resume = vi.fn(async () => {});
  createGain() {
    return { gain: param(), connect: (n: unknown) => n };
  }
  createOscillator() {
    return {
      type: 'sine',
      frequency: { value: 0 },
      connect: (n: unknown) => n,
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  _resetAppAudioActivity();
  audio._setAudioContextForTests(new FakeAudioContext() as unknown as AudioContext);
});
afterEach(() => {
  audio.stopAll();
  vi.useRealTimers();
});

describe('appAudioActivity', () => {
  it('interval + 150 ms tail', () => {
    expect(getAppAudioTailMs()).toBe(150);
    const t = performance.now();
    markAppAudio(t + 100, t + 300);
    expect(isAppAudioActive(t + 50)).toBe(false);
    expect(isAppAudioActive(t + 100)).toBe(true);
    expect(isAppAudioActive(t + 440)).toBe(true);
    expect(isAppAudioActive(t + 460)).toBe(false);
  });

  it('cutAppAudio drops future intervals and shortens current ones', () => {
    const t = performance.now();
    markAppAudio(t, t + 5000);
    markAppAudio(t + 1000, t + 2000);
    cutAppAudio(t + 10);
    expect(isAppAudioActive(t + 100)).toBe(true);
    expect(isAppAudioActive(t + 200)).toBe(false);
    expect(isAppAudioActive(t + 1500)).toBe(false);
  });

  it('tail is configurable', () => {
    setAppAudioTailMs(0);
    const t = performance.now();
    markAppAudio(t, t + 100);
    expect(isAppAudioActive(t + 101)).toBe(false);
  });

  it('playChord marks the app busy for duration + release + tail; stopAll cuts it', () => {
    audio.playChord([60, 64, 67], 1); // bắt đầu sau 10 ms
    vi.advanceTimersByTime(10);
    expect(isAppAudioActive()).toBe(true);
    vi.advanceTimersByTime(1000 + 300 + 100);
    expect(isAppAudioActive()).toBe(true);
    vi.advanceTimersByTime(100);
    expect(isAppAudioActive()).toBe(false);

    audio.playChord([60], 3);
    vi.advanceTimersByTime(100);
    audio.stopAll();
    vi.advanceTimersByTime(160);
    expect(isAppAudioActive()).toBe(false);
  });
});
