import { _resetAppAudioActivity, markAppAudio } from '../appAudioActivity';
import * as audio from '../audio';
import { midiBus } from '../bus';
import {
  _resetMicForTests,
  calibrateTuning,
  getMicState,
  measureNoiseFloor,
  micChroma,
  setMicOptions,
  startMic,
  stopMic,
  subscribeMicChroma,
  subscribeMicState,
  type MicChromaFrame,
} from '../mic/micInput';
import type { NoteEvent } from '../types';
import { PIANO_PARTIALS, rng } from './micSignals';

vi.mock('smplr', () => ({
  SplendidGrandPiano: () => ({ ready: new Promise(() => {}), start: vi.fn(), stop: vi.fn() }),
}));

const SR = 48000;

/** Tín hiệu "phòng" hiện tại: tần số tone (null = im lặng) + nhiễu. */
const room = { freq: null as number | null, amp: 0.1, noise: 0.0005 };
let samplePos = 0;
const rand = rng(5);

function sampleAt(k: number): number {
  let v = (rand() * 2 - 1) * room.noise;
  if (room.freq !== null) {
    const t = k / SR;
    PIANO_PARTIALS.forEach((a, i) => {
      v += room.amp * a * Math.sin(2 * Math.PI * (i + 1) * room.freq! * t + i);
    });
  }
  return v;
}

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

class FakeAnalyser {
  fftSize = 2048;
  smoothingTimeConstant = 0.8;
  connect = vi.fn();
  disconnect = vi.fn();
  getFloatTimeDomainData(buf: Float32Array) {
    samplePos += 480; // mỗi lần đọc = 10 ms âm thanh mới
    const start = samplePos - buf.length;
    for (let i = 0; i < buf.length; i++) buf[i] = sampleAt(start + i);
  }
}

class FakeAudioContext {
  currentTime = 0;
  sampleRate = SR;
  state = 'running';
  destination = {};
  resume = vi.fn(async () => {});
  analysers: FakeAnalyser[] = [];
  createGain() {
    return { gain: param(), connect: (n: unknown) => n, disconnect: vi.fn() };
  }
  createMediaStreamSource() {
    return { connect: vi.fn(), disconnect: vi.fn() };
  }
  createAnalyser() {
    const a = new FakeAnalyser();
    this.analysers.push(a);
    return a;
  }
}

let ctx: FakeAudioContext;
let trackStop: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;
let events: NoteEvent[];
let unsub: () => void;

function setMediaDevices(value: unknown) {
  Object.defineProperty(navigator, 'mediaDevices', { value, configurable: true });
}

function advance(ms: number) {
  vi.advanceTimersByTime(ms);
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'],
  });
  _resetAppAudioActivity();
  ctx = new FakeAudioContext();
  audio._setAudioContextForTests(ctx as unknown as AudioContext);
  trackStop = vi.fn();
  getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: trackStop }] }));
  setMediaDevices({ getUserMedia });
  room.freq = null;
  room.amp = 0.1;
  room.noise = 0.0005;
  events = [];
  unsub = midiBus.subscribe((e) => events.push(e));
});

afterEach(() => {
  unsub();
  _resetMicForTests();
  vi.useRealTimers();
});

describe('micInput', () => {
  it('reports unsupported without mediaDevices', async () => {
    setMediaDevices(undefined);
    expect((await startMic()).status).toBe('unsupported');
  });

  it('reports denied when permission is refused', async () => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    expect((await startMic()).status).toBe('denied');
  });

  it('requests raw audio and falls back to AnalyserNode + timer when AudioWorklet is missing', async () => {
    const s = await startMic({ deviceId: 'mic-1' });
    expect(s.status).toBe('running');
    expect(s.mode).toBe('analyser');
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        deviceId: { exact: 'mic-1' },
      }) as unknown,
    });
    expect(ctx.analysers[0]!.fftSize).toBe(8192);
  });

  it('emits noteon/noteoff with source "mic" into midiBus, stopMic releases', async () => {
    const states: number[] = [];
    subscribeMicState(() => states.push(1));
    await startMic();
    advance(100);
    expect(events).toEqual([]);
    room.freq = 440;
    advance(150);
    expect(events).toMatchObject([{ type: 'noteon', note: 69, source: 'mic' }]);
    expect(getMicState().note).toBe(69);
    expect(Math.abs(getMicState().cents!)).toBeLessThan(10);
    room.freq = null;
    advance(150);
    expect(events.map((e) => e.type)).toEqual(['noteon', 'noteoff']);
    // Trạng thái được phát có giới hạn (~15 Hz), không phải 100 lần/giây.
    expect(states.length).toBeLessThan(15);

    room.freq = 261.63;
    advance(150);
    expect(events.at(-1)).toMatchObject({ type: 'noteon', note: 60 });
    stopMic();
    expect(events.at(-1)).toMatchObject({ type: 'noteoff', note: 60 });
    expect(trackStop).toHaveBeenCalled();
    expect(getMicState().status).toBe('idle');
    const n = events.length;
    advance(200);
    expect(events.length).toBe(n);
  });

  it('stays silent while the app is playing sound', async () => {
    await startMic();
    markAppAudio(performance.now(), performance.now() + 300);
    room.freq = 440;
    advance(200);
    expect(events).toEqual([]);
    expect(getMicState().suppressed).toBe(true);
    advance(400); // 300 ms + 150 ms tắt
    expect(events).toMatchObject([{ type: 'noteon', note: 69 }]);
  });

  it('muteWhileAppPlays: false ignores app audio', async () => {
    await startMic({ muteWhileAppPlays: false });
    markAppAudio(performance.now(), performance.now() + 1000);
    room.freq = 440;
    advance(150);
    expect(events).toHaveLength(1);
  });

  it('measureNoiseFloor returns ~RMS of the room and applies it', async () => {
    await startMic();
    room.noise = 0.01;
    const p = measureNoiseFloor();
    expect(getMicState().calibrating).toBe('noise');
    advance(1000);
    const floor = await p;
    // nhiễu đều ±0.01 → RMS ≈ 0.0058
    expect(floor).toBeGreaterThan(0.004);
    expect(floor).toBeLessThan(0.008);
    expect(getMicState().noiseFloor).toBe(floor);
    expect(getMicState().calibrating).toBeNull();
  });

  it('calibrateTuning finds a +20 cent piano and applies it', async () => {
    await startMic();
    room.freq = 220 * 2 ** (20 / 1200);
    const p = calibrateTuning();
    advance(2000);
    const r = await p;
    expect(r).not.toBeNull();
    expect(r!.cents).toBeGreaterThan(17);
    expect(r!.cents).toBeLessThan(23);
    expect(getMicState().tuningCents).toBe(r!.cents);
    advance(100);
    expect(Math.abs(getMicState().cents!)).toBeLessThan(5);
  });

  it('calibrateTuning returns null when nothing is played', async () => {
    await startMic();
    const p = calibrateTuning();
    advance(2000);
    expect(await p).toBeNull();
  });

  it('calibration rejects when mic is off, and when stopped mid-way', async () => {
    await expect(measureNoiseFloor()).rejects.toThrow();
    await startMic();
    const p = calibrateTuning();
    stopMic();
    await expect(p).rejects.toThrow('mic stopped');
  });

  it('setMicOptions updates state and is remembered across restarts', async () => {
    setMicOptions({ tuningCents: -12, noiseFloor: 0.004 });
    const s = await startMic();
    expect(s.tuningCents).toBe(-12);
    expect(s.noiseFloor).toBe(0.004);
  });

  it('streams chroma at ~20 Hz only while subscribed', async () => {
    await startMic();
    room.freq = 220; // A3
    const frames: MicChromaFrame[] = [];
    const off = subscribeMicChroma((f) => frames.push(f));
    advance(1000);
    expect(frames.length).toBeGreaterThanOrEqual(18);
    expect(frames.length).toBeLessThanOrEqual(21);
    const last = frames.at(-1)!;
    expect(last.chroma[9]).toBe(1);
    expect(micChroma.getLatest()).toBe(last);
    off();
    const n = frames.length;
    advance(500);
    expect(frames.length).toBe(n);
  });
});
