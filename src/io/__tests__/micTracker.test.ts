import { createMicTracker, rmsToVelocity, type MicTrackerOptions } from '../mic/tracker';
import type { NoteEvent } from '../types';
import { midiHz, PIANO_PARTIALS, rng } from './micSignals';

const SR = 48000;
const HOP = 480; // 10 ms
const WIN = 2048;

interface Strike {
  midi: number;
  startMs: number;
  endMs: number;
  amp?: number;
  /** Hằng số thời gian suy giảm (ms). */
  decayMs?: number;
  cents?: number;
}

function render(strikes: Strike[], totalMs: number, noise = 0.001): Float32Array {
  const n = Math.round((totalMs / 1000) * SR);
  const out = new Float32Array(n);
  const rand = rng(11);
  for (const s of strikes) {
    const f0 = midiHz(s.midi) * 2 ** ((s.cents ?? 0) / 1200);
    const a0 = s.amp ?? 0.1;
    const k0 = Math.round((s.startMs / 1000) * SR);
    const k1 = Math.min(n, Math.round((s.endMs / 1000) * SR));
    for (let k = k0; k < k1; k++) {
      const t = (k - k0) / SR;
      const env = Math.min(1, t / 0.005) * (s.decayMs ? Math.exp(-(t * 1000) / s.decayMs) : 1);
      let v = 0;
      PIANO_PARTIALS.forEach((a, i) => {
        const h = i + 1;
        v += a * Math.sin(2 * Math.PI * h * f0 * Math.sqrt(1 + 0.0003 * h * h) * t + i);
      });
      out[k] = out[k]! + a0 * env * v;
    }
  }
  for (let k = 0; k < n; k++) out[k] = out[k]! + (rand() * 2 - 1) * noise;
  return out;
}

/** Trượt cửa sổ 2048 mẫu với bước 10 ms; time = ms tại cuối cửa sổ. */
function run(
  signal: Float32Array,
  opts: Partial<MicTrackerOptions> = {},
  onFrame?: (ms: number) => void,
) {
  const events: NoteEvent[] = [];
  const tr = createMicTracker((e) => events.push(e), opts);
  const frames: ReturnType<typeof tr.process>[] = [];
  for (let end = WIN; end <= signal.length; end += HOP) {
    const ms = (end / SR) * 1000;
    onFrame?.(ms);
    frames.push(tr.process(signal.subarray(end - WIN, end), SR, ms));
  }
  return { events, frames, tracker: tr };
}

const summary = (events: NoteEvent[]) => events.map((e) => `${e.type}:${e.note}`);

describe('mic tracker (note stabilizer)', () => {
  it('silence → note → silence gives exactly one noteon/noteoff with source mic', () => {
    const { events } = run(render([{ midi: 69, startMs: 200, endMs: 700 }], 1000));
    expect(summary(events)).toEqual(['noteon:69', 'noteoff:69']);
    expect(events.every((e) => e.source === 'mic')).toBe(true);
    const on = events[0]!;
    // Độ trễ phân tích (chưa tính trễ thu âm của trình duyệt): onset 200 ms.
    expect(on.time - 200).toBeLessThan(80);
    expect(on.velocity).toBeGreaterThan(0);
    expect(events[1]!.time - 700).toBeLessThan(120);
  });

  it.each([36, 48, 60, 72, 84, 96])('low/high notes are stabilised: MIDI %i', (m) => {
    const { events } = run(render([{ midi: m, startMs: 100, endMs: 500 }], 700));
    expect(summary(events)).toEqual([`noteon:${m}`, `noteoff:${m}`]);
  });

  it('needs ≥ stableFrames consecutive frames of the same note', () => {
    const tone = (m: number) => render([{ midi: m, startMs: 0, endMs: 60 }], 50).subarray(0, WIN);
    const silence = new Float32Array(WIN);
    const events: NoteEvent[] = [];
    const tr = createMicTracker((e) => events.push(e), { stableFrames: 3 });
    let t = 0;
    const feed = (buf: Float32Array) => tr.process(buf, SR, (t += 10));
    // 2 khung C4, 2 khung D4, 2 khung C4: không khung nào đủ 3 liên tiếp.
    [60, 60, 62, 62, 60, 60].forEach((m) => feed(tone(m)));
    feed(silence);
    feed(silence);
    expect(events).toEqual([]);
    [60, 60, 60].forEach((m) => feed(tone(m)));
    expect(summary(events)).toEqual(['noteon:60']);
  });

  it('changing note emits noteoff then noteon', () => {
    const { events } = run(
      render(
        [
          { midi: 60, startMs: 100, endMs: 400 },
          { midi: 64, startMs: 400, endMs: 700 },
        ],
        900,
      ),
    );
    expect(summary(events)).toEqual(['noteon:60', 'noteoff:60', 'noteon:64', 'noteoff:64']);
  });

  it('re-striking the same note is detected by onset', () => {
    const { events, frames } = run(
      render(
        [
          { midi: 67, startMs: 100, endMs: 600, decayMs: 150 },
          { midi: 67, startMs: 600, endMs: 1000, decayMs: 300 },
        ],
        1200,
      ),
    );
    expect(summary(events)).toEqual(['noteon:67', 'noteoff:67', 'noteon:67', 'noteoff:67']);
    expect(frames.filter((f) => f.onset).length).toBe(2);
  });

  it('a steady sustained note does not retrigger', () => {
    const { events } = run(render([{ midi: 57, startMs: 50, endMs: 1500, decayMs: 2000 }], 1700));
    expect(summary(events)).toEqual(['noteon:57', 'noteoff:57']);
  });

  it('noise below the gate produces nothing', () => {
    const { events } = run(render([], 500, 0.004), { noiseFloor: 0.003 });
    expect(events).toEqual([]);
  });

  it('suppressed while the app plays: no events; resumes after', () => {
    let suppress = true;
    const sig = render([{ midi: 62, startMs: 100, endMs: 900 }], 1000);
    const events: NoteEvent[] = [];
    const tr = createMicTracker((e) => events.push(e), { isSuppressed: () => suppress });
    for (let end = WIN; end <= sig.length; end += HOP) {
      const ms = (end / SR) * 1000;
      suppress = ms < 500;
      const f = tr.process(sig.subarray(end - WIN, end), SR, ms);
      if (ms < 500) expect(f.suppressed).toBe(true);
    }
    expect(summary(events)).toEqual(['noteon:62', 'noteoff:62']);
    expect(events[0]!.time).toBeGreaterThanOrEqual(500);
  });

  it('holding a note across a suppression window does not retrigger', () => {
    let suppress = false;
    const sig = render([{ midi: 62, startMs: 100, endMs: 900 }], 1000);
    const events: NoteEvent[] = [];
    const tr = createMicTracker((e) => events.push(e), { isSuppressed: () => suppress });
    for (let end = WIN; end <= sig.length; end += HOP) {
      const ms = (end / SR) * 1000;
      suppress = ms > 400 && ms < 550;
      tr.process(sig.subarray(end - WIN, end), SR, ms);
    }
    expect(summary(events)).toEqual(['noteon:62', 'noteoff:62']);
  });

  it('tuningCents shifts the reference (piano tuned +30 cents)', () => {
    const sig = render([{ midi: 69, startMs: 50, endMs: 500, cents: 30 }], 600);
    const plain = run(sig);
    const tuned = run(sig, { tuningCents: 30 });
    const c = (r: typeof plain) => r.frames.find((f) => f.active === 69)!.cents!;
    expect(c(plain)).toBeGreaterThan(20);
    expect(Math.abs(c(tuned))).toBeLessThan(10);
  });

  it('reset releases the active note', () => {
    const { tracker, events } = run(render([{ midi: 60, startMs: 0, endMs: 400 }], 300));
    expect(tracker.getActive()).toBe(60);
    tracker.reset(999);
    expect(events.at(-1)).toMatchObject({ type: 'noteoff', note: 60, time: 999 });
    expect(tracker.getActive()).toBeNull();
  });

  it('rmsToVelocity is monotonic and clamped', () => {
    expect(rmsToVelocity(0)).toBe(1);
    expect(rmsToVelocity(1)).toBe(127);
    expect(rmsToVelocity(0.01)).toBeLessThan(rmsToVelocity(0.1));
  });
});
