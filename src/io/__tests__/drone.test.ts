import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as audio from '../audio';
import { isAppAudioActive } from '../appAudioActivity';
import { DRONE_FADE_SEC, droneNotes, droneTonicMidi, isDroneOn, startDrone, stopDrone } from '../drone';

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

interface OscRec {
  type: string;
  freq: number;
  start: number;
  stop: number[];
}

class FakeAudioContext {
  currentTime = 10;
  state = 'running';
  destination = {};
  oscillators: OscRec[] = [];
  gains: { gain: ReturnType<typeof param>; connectedTo: unknown[] }[] = [];
  resume = vi.fn(async () => {});
  createGain() {
    const g = { gain: param(), connectedTo: [] as unknown[], connect: (n: unknown) => n };
    g.connect = (n: unknown) => {
      g.connectedTo.push(n);
      return n;
    };
    this.gains.push(g);
    return g;
  }
  createOscillator() {
    const rec: OscRec = { type: 'sine', freq: 0, start: -1, stop: [] };
    this.oscillators.push(rec);
    return {
      set type(v: string) {
        rec.type = v;
      },
      get type() {
        return rec.type;
      },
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
  }
}

let ctx: FakeAudioContext;

beforeEach(() => {
  ctx = new FakeAudioContext();
  audio._setAudioContextForTests(ctx as unknown as AudioContext);
});
afterEach(() => {
  stopDrone();
});

describe('drone', () => {
  it('maps key names and pitch classes into C3..B3, keeps MIDI notes as-is', () => {
    expect(droneTonicMidi('C')).toBe(48);
    expect(droneTonicMidi('F#')).toBe(54);
    expect(droneTonicMidi('Bb')).toBe(58);
    expect(droneTonicMidi(7)).toBe(55);
    expect(droneTonicMidi(62)).toBe(62);
    expect(() => droneTonicMidi('H')).toThrow();
    expect(() => droneTonicMidi(200)).toThrow();
  });

  it('droneNotes: octave, plus fifth when requested', () => {
    expect(droneNotes(48)).toEqual([48, 60]);
    expect(droneNotes(48, true)).toEqual([48, 55, 60]);
  });

  it('starts sine+triangle pairs at the right pitches and fades in through master', () => {
    const master = audio.getMasterOutput();
    startDrone('A', { withFifth: true, volume: 0.3 });
    expect(isDroneOn()).toBe(true);
    expect(ctx.oscillators).toHaveLength(6);
    expect(ctx.oscillators.filter((o) => o.type === 'sine')).toHaveLength(3);
    expect(ctx.oscillators.filter((o) => o.type === 'triangle')).toHaveLength(3);
    const freqs = [...new Set(ctx.oscillators.map((o) => Math.round(o.freq)))];
    expect(freqs).toEqual([220, 330, 440]);
    expect(ctx.oscillators.every((o) => o.start === 10)).toBe(true);
    const out = ctx.gains.find((g) => g.connectedTo.includes(master));
    expect(out).toBeDefined();
    expect(out!.gain.setValueAtTime).toHaveBeenCalledWith(0, 10);
    expect(out!.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.3, 10 + DRONE_FADE_SEC);
  });

  it('does not mark app audio (mic keeps listening)', () => {
    startDrone('C');
    expect(isAppAudioActive()).toBe(false);
  });

  it('stopDrone fades out then stops all oscillators', () => {
    const master = audio.getMasterOutput();
    startDrone(60);
    const out = ctx.gains.find((g) => g.connectedTo.includes(master))!;
    ctx.currentTime = 15;
    stopDrone();
    expect(isDroneOn()).toBe(false);
    expect(out.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 15 + DRONE_FADE_SEC);
    expect(ctx.oscillators.every((o) => o.stop.length === 1 && o.stop[0]! > 15 + DRONE_FADE_SEC)).toBe(
      true,
    );
    stopDrone(); // idempotent
  });

  it('restarting replaces the previous drone', () => {
    startDrone('C');
    const first = ctx.oscillators.slice();
    startDrone('G');
    expect(first.every((o) => o.stop.length === 1)).toBe(true);
    expect(ctx.oscillators).toHaveLength(8);
    expect(isDroneOn()).toBe(true);
  });

  it('stopAll() leaves the drone running', () => {
    startDrone('D');
    audio.stopAll();
    expect(isDroneOn()).toBe(true);
    expect(ctx.oscillators.every((o) => o.stop.length === 0)).toBe(true);
  });
});
