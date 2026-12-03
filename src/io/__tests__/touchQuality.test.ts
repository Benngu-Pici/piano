import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNoteBus } from '../bus';
import {
  analyzeTouchEvents,
  createTouchQualityMonitor,
  splitHands,
  type TouchSnapshot,
} from '../touchQuality';
import type { NoteEvent, NoteSource } from '../types';

const on = (note: number, time: number, velocity = 70, source: NoteSource = 'midi'): NoteEvent => ({
  type: 'noteon',
  note,
  velocity,
  time,
  source,
});
const off = (note: number, time: number): NoteEvent => ({
  type: 'noteoff',
  note,
  velocity: 0,
  time,
  source: 'midi',
});
const ped = (down: boolean, time: number): NoteEvent => ({
  type: 'sustain',
  value: down,
  time,
  source: 'midi',
});
/** Hợp âm: các nốt cách nhau 5 ms (vẫn trong cụm 60 ms). */
const chord = (notes: number[], time: number, velocity = 70): NoteEvent[] =>
  notes.map((n, i) => on(n, time + i * 5, velocity));

// Tiến trình C – F – G – C, mỗi hợp âm 1 s. LH: bass + quãng 5 ở quãng 2–3, RH: hợp âm quanh C4–C5.
const PROG: { lh: number[]; rh: number[] }[] = [
  { lh: [36, 43], rh: [64, 67, 72] },
  { lh: [41, 48], rh: [65, 69, 72] },
  { lh: [43, 50], rh: [62, 67, 71] },
  { lh: [36, 43], rh: [64, 67, 72] },
];

describe('splitHands', () => {
  it('splits at a gap > 12 semitones inside a cluster', () => {
    // 60 < split? không — có khoảng 48→64 = 16 > 12 nên tách ở đó.
    expect(splitHands([48, 52, 64, 67])).toEqual({ lh: [48, 52], rh: [64, 67] });
  });
  it('falls back to splitMidi when there is no big gap', () => {
    expect(splitHands([55, 59, 62, 65])).toEqual({ lh: [55, 59], rh: [62, 65] });
  });
  it('a big gap above 60 still splits there (LH may reach above C4)', () => {
    expect(splitHands([48, 55, 62, 79, 83])).toEqual({ lh: [48, 55, 62], rh: [79, 83] });
  });
});

describe('analyzeTouchEvents — hand balance', () => {
  function play(lhVel: number, rhVel: number, reps = 3): NoteEvent[] {
    const evs: NoteEvent[] = [];
    let t = 1000;
    for (let r = 0; r < reps; r++) {
      for (const c of PROG) {
        evs.push(...chord(c.lh, t, lhVel), ...chord(c.rh, t + 10, rhVel));
        t += 1000;
      }
    }
    return evs;
  }

  it('flags a heavy left hand', () => {
    const s = analyzeTouchEvents(play(100, 70));
    expect(s.hands.avgLH).toBe(100);
    expect(s.hands.avgRH).toBe(70);
    expect(s.hands.balance).toBe(30);
    expect(s.hands.lhCount).toBe(20); // trung bình động 20 nốt
    expect(s.hands.lhTooHeavy).toBe(true);
  });

  it('does not flag a balanced or soft-but-relatively-louder LH', () => {
    expect(analyzeTouchEvents(play(75, 72)).hands.lhTooHeavy).toBe(false);
    // LH > RH + 12 nhưng LH chỉ 80 (≤ 85) → không cờ.
    const s = analyzeTouchEvents(play(80, 60));
    expect(s.hands.balance).toBe(20);
    expect(s.hands.lhTooHeavy).toBe(false);
  });

  it('needs at least 8 recent LH notes', () => {
    // 1 lượt PROG = 8 nốt LH; dùng 3 hợp âm = 6 nốt LH → chưa đủ.
    const evs: NoteEvent[] = [];
    PROG.slice(0, 3).forEach((c, i) => {
      evs.push(...chord(c.lh, 1000 + i * 1000, 110), ...chord(c.rh, 1010 + i * 1000, 60));
    });
    const s = analyzeTouchEvents(evs);
    expect(s.hands.lhCount).toBe(6);
    expect(s.hands.lhTooHeavy).toBe(false);
  });

  it('moving average recovers once the LH softens', () => {
    const heavy = play(105, 70, 3);
    const soft = play(70, 70, 3).map((e) => ({ ...e, time: e.time + 20000 }));
    const s = analyzeTouchEvents([...heavy, ...soft]);
    expect(s.hands.avgLH).toBe(70);
    expect(s.hands.lhTooHeavy).toBe(false);
  });

  it('ignores non-MIDI sources', () => {
    const evs = play(110, 60).map((e) => ({ ...e, source: 'keyboard' as const }));
    const s = analyzeTouchEvents(evs);
    expect(s.notes).toBe(0);
    expect(s.hands.avgLH).toBeNull();
    expect(s.hands.balance).toBeNull();
  });
});

describe('analyzeTouchEvents — muddy low voicing', () => {
  it('counts close-third triads below E3 in the left hand', () => {
    const evs = [
      ...chord([36, 40, 43], 1000), // C2 E2 G2 — đục
      ...chord([64, 67, 72], 1010),
      ...chord([41, 45, 48], 2000), // F2 A2 C3 — đục
      ...chord([36, 43], 3000), // C2 G2 (quãng 5 mở) — ổn
      ...chord([48, 52, 55], 4000), // C3 E3 G3 — chỉ 48 dưới 52 → ổn
      ...chord([36, 43, 48], 5000), // 3 nốt trầm nhưng không có quãng 3 → ổn
    ];
    const s = analyzeTouchEvents(evs);
    expect(s.muddyLowVoicing).toBe(2);
    expect(s.recentMuddy.map((m) => m.notes)).toEqual([
      [36, 40, 43],
      [41, 45, 48],
    ]);
    expect(s.recentMuddy[0]!.time).toBe(1000);
  });
});

describe('analyzeTouchEvents — pedal on chord changes', () => {
  /** Tạo tiến trình với một hàm sinh event pedal quanh mỗi onset. */
  function progression(pedalAround: (onset: number, idx: number) => NoteEvent[]): NoteEvent[] {
    const evs: NoteEvent[] = [];
    PROG.forEach((c, i) => {
      const t = 1000 + i * 1000;
      evs.push(...pedalAround(t, i).filter((e) => e.time < t));
      evs.push(...chord([...c.lh, ...c.rh], t));
      evs.push(...pedalAround(t, i).filter((e) => e.time >= t));
      // nhả phím trước hợp âm sau
      for (const n of [...c.lh, ...c.rh]) evs.push(off(n, t + 900));
    });
    return evs.sort((a, b) => a.time - b.time);
  }

  it('legato pedal (release at onset, re-press after) is clean', () => {
    const evs = progression((t, i) =>
      i === 0 ? [ped(true, t + 100)] : [ped(false, t + 20), ped(true, t + 150)],
    );
    const s = analyzeTouchEvents(evs);
    expect(s.pedal.changes).toBe(3);
    expect(s.pedal.cleanChanges).toBe(3);
    expect(s.pedal.blurredChanges).toBe(0);
    expect(s.pedal.cleanRatio).toBe(1);
    expect(s.pedal.recent[0]).toEqual({
      time: 2000,
      kind: 'clean',
      releaseOffsetMs: 20,
      repedalOffsetMs: 150,
    });
  });

  it('release slightly before the onset (within -80 ms) is still clean', () => {
    const evs = progression((t, i) =>
      i === 0 ? [ped(true, t + 100)] : [ped(false, t - 50), ped(true, t + 120)],
    );
    const s = analyzeTouchEvents(evs);
    expect(s.pedal.cleanChanges).toBe(3);
    expect(s.pedal.recent[2]!.releaseOffsetMs).toBe(-50);
  });

  it('pedal held through changes is blurred', () => {
    const evs = progression((t, i) => (i === 0 ? [ped(true, t + 100)] : []));
    const s = analyzeTouchEvents(evs);
    expect(s.pedal.changes).toBe(3);
    expect(s.pedal.blurredChanges).toBe(3);
    expect(s.pedal.cleanRatio).toBe(0);
    expect(s.pedal.recent.map((r) => r.kind)).toEqual(['blurred', 'blurred', 'blurred']);
  });

  it('releasing too late (> +250 ms) counts as blurred', () => {
    const evs = progression((t, i) =>
      i === 0 ? [ped(true, t + 100)] : [ped(false, t + 400), ped(true, t + 500)],
    );
    expect(analyzeTouchEvents(evs).pedal.blurredChanges).toBe(3);
  });

  it('pressing the pedal just before the new chord (still held) blurs it', () => {
    const evs = progression((t, i) => (i === 0 ? [] : [ped(true, t - 40), ped(false, t + 700)]));
    const s = analyzeTouchEvents(evs);
    expect(s.pedal.blurredChanges).toBe(3);
  });

  it('no pedal at all → noPedalChanges, cleanRatio null', () => {
    const s = analyzeTouchEvents(progression(() => []));
    expect(s.pedal.changes).toBe(3);
    expect(s.pedal.noPedalChanges).toBe(3);
    expect(s.pedal.cleanChanges + s.pedal.blurredChanges).toBe(0);
    expect(s.pedal.cleanRatio).toBeNull();
  });

  it('mixed: ratio over pedalled changes, recent keeps last 5', () => {
    const evs: NoteEvent[] = [];
    // 8 hợp âm luân phiên C / G; đổi lẻ sạch, đổi chẵn nhòe.
    const C = [48, 52, 55, 60];
    const G = [43, 50, 55, 59];
    evs.push(ped(true, 900));
    for (let i = 0; i < 8; i++) {
      const t = 1000 + i * 1000;
      evs.push(...chord(i % 2 === 0 ? C : G, t));
      if (i > 0 && i % 2 === 1) evs.push(ped(false, t + 30), ped(true, t + 160));
    }
    const s = analyzeTouchEvents(evs);
    expect(s.pedal.changes).toBe(7);
    expect(s.pedal.cleanChanges).toBe(4);
    expect(s.pedal.blurredChanges).toBe(3);
    expect(s.pedal.cleanRatio).toBeCloseTo(4 / 7);
    expect(s.pedal.recent).toHaveLength(5);
    expect(s.pedal.recent.map((r) => r.time)).toEqual([4000, 5000, 6000, 7000, 8000]);
  });

  it('same chord repeated or single melody notes are not changes', () => {
    const evs = [
      ...chord([48, 52, 55], 1000),
      ...chord([48, 52, 55], 2000),
      ...chord([60, 64, 67], 3000), // cùng pc
      on(62, 3500),
      on(65, 3700), // nốt đơn: bỏ qua
      ...chord([48, 52, 57], 4000), // C-E-A vs C-E-G: diff 2 → đổi
    ];
    const s = analyzeTouchEvents(evs);
    expect(s.pedal.changes).toBe(1);
  });
});

describe('createTouchQualityMonitor', () => {
  let clock = 0;
  beforeEach(() => {
    vi.useFakeTimers();
    clock = 1000;
  });
  afterEach(() => vi.useRealTimers());

  function step(ms: number) {
    clock += ms;
    vi.advanceTimersByTime(ms);
  }

  it('subscribes to the bus, ignores non-midi, snapshot resolves pending windows', () => {
    const bus = createNoteBus();
    const m = createTouchQualityMonitor({ bus, now: () => clock });
    m.start();
    expect(bus.size()).toBe(1);
    const emitAll = (evs: NoteEvent[]) => evs.forEach((e) => bus.emit(e));

    emitAll([ped(true, clock)]);
    emitAll(chord([48, 52, 55], clock, 100));
    bus.emit(on(30, clock + 20, 127, 'keyboard')); // bị bỏ qua
    step(1000);
    emitAll(chord([53, 57, 60], clock, 100)); // đổi hợp âm, pedal vẫn giữ
    step(100);
    // Cửa sổ +250 ms chưa hết → chưa chốt.
    expect(m.snapshot().pedal.blurredChanges).toBe(0);
    step(300);
    const s = m.snapshot();
    expect(s.notes).toBe(6);
    expect(s.pedal.changes).toBe(1);
    expect(s.pedal.blurredChanges).toBe(1);

    m.stop();
    expect(bus.size()).toBe(0);
    expect(m.isRunning()).toBe(false);
    emitAll(chord([43, 47, 50], clock));
    expect(m.snapshot().notes).toBe(6);
  });

  it('notifies listeners throttled (~4 Hz) and re-notifies while pending', () => {
    const bus = createNoteBus();
    const m = createTouchQualityMonitor({ bus, now: () => clock });
    m.start();
    const seen: TouchSnapshot[] = [];
    const unsub = m.subscribe((s) => seen.push(s));

    for (let i = 0; i < 10; i++) {
      bus.emit(on(60 + i, clock, 80));
      step(20);
    }
    // 200 ms trôi qua, chưa tới 250 ms → chưa báo.
    expect(seen).toHaveLength(0);
    step(60);
    expect(seen).toHaveLength(1);
    step(1000);
    // Không còn gì chờ → không báo thêm khi im lặng.
    const n = seen.length;
    step(2000);
    expect(seen.length).toBe(n);
    expect(seen.at(-1)!.notes).toBe(10);

    unsub();
    bus.emit(on(40, clock));
    step(1000);
    expect(seen.length).toBe(n);
    m.stop();
  });

  it('reset clears stats but keeps the physical pedal state', () => {
    const bus = createNoteBus();
    const m = createTouchQualityMonitor({ bus, now: () => clock });
    m.start();
    bus.emit(ped(true, clock));
    chord([48, 52, 55], clock, 110).forEach((e) => bus.emit(e));
    step(500);
    m.reset();
    expect(m.snapshot().notes).toBe(0);
    chord([48, 52, 55], clock).forEach((e) => bus.emit(e));
    step(1000);
    chord([53, 57, 60], clock).forEach((e) => bus.emit(e));
    step(400);
    // Pedal đạp từ trước reset vẫn được coi là đang giữ → nhòe.
    expect(m.snapshot().pedal.blurredChanges).toBe(1);
    m.stop();
  });
});
