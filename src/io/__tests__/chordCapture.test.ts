import { createNoteBus } from '../bus';
import { createChordCapture, type CapturedChord } from '../chordCapture';
import type { NoteEvent } from '../types';

let clock = 0;
const now = () => clock;
const on = (note: number, time = clock): NoteEvent => ({
  type: 'noteon',
  note,
  velocity: 80,
  time,
  source: 'midi',
});
const off = (note: number): NoteEvent => ({
  type: 'noteoff',
  note,
  velocity: 0,
  time: clock,
  source: 'midi',
});
const ped = (value: boolean): NoteEvent => ({
  type: 'sustain',
  value,
  time: clock,
  source: 'midi',
});

function advance(ms: number) {
  clock += ms;
  vi.advanceTimersByTime(ms);
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 1000;
});
afterEach(() => vi.useRealTimers());

describe('createChordCapture', () => {
  it('groups notes within 120 ms of the first note', () => {
    const chords: CapturedChord[] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c), now });
    cap.handle(on(64));
    advance(30);
    cap.handle(on(60));
    advance(80);
    cap.handle(on(67));
    expect(chords).toHaveLength(0);
    expect(cap.pending).toBe(true);
    advance(10);
    expect(chords).toEqual([
      { notes: [60, 64, 67], newNotes: [60, 64, 67], firstAt: 1000, lastAt: 1110, emittedAt: 1120 },
    ]);
    expect(cap.pending).toBe(false);
  });

  it('window is measured from the first note, not extended by later notes', () => {
    const chords: CapturedChord[] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c), now, windowMs: 100 });
    cap.handle(on(60));
    advance(90);
    cap.handle(on(64));
    advance(10);
    expect(chords).toHaveLength(1);
    cap.handle(off(60));
    cap.handle(off(64));
    advance(5);
    cap.handle(on(67)); // new group
    advance(100);
    expect(chords.map((c) => c.notes)).toEqual([[60, 64], [67]]);
  });

  it('handles 10 fast chords in a row as 10 separate chords', () => {
    const chords: number[][] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c.notes), now });
    for (let i = 0; i < 10; i++) {
      const root = 60 + i;
      cap.handle(on(root));
      advance(5);
      cap.handle(on(root + 4));
      advance(5);
      cap.handle(on(root + 7));
      advance(120);
      cap.handle(off(root));
      cap.handle(off(root + 4));
      cap.handle(off(root + 7));
      advance(30);
    }
    expect(chords).toHaveLength(10);
    expect(chords[9]).toEqual([69, 73, 76]);
  });

  it("default keeps a pedalled bass below the new chord (two-hand spread)", () => {
    const chords: CapturedChord[] = [];
    const cap = createChordCapture({
      onChord: (c) => chords.push(c),
      now,
      includeSustained: 'bass',
    });
    cap.handle(on(36)); // left hand bass
    cap.handle(ped(true));
    advance(120);
    cap.handle(off(36)); // released but pedal holds it
    advance(300);
    cap.handle(on(60));
    cap.handle(on(64));
    cap.handle(on(67));
    advance(120);
    expect(chords[1]).toMatchObject({ notes: [36, 60, 64, 67], newNotes: [60, 64, 67] });
    cap.handle(ped(false));
    cap.handle(off(60));
    cap.handle(off(64));
    cap.handle(off(67));
    cap.handle(on(62));
    advance(120);
    expect(chords[2]?.notes).toEqual([62]);
  });

  it('BUG-001: default drops notes still ringing from the previous chord under pedal (C → Am)', () => {
    const chords: CapturedChord[] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c), now });
    cap.handle(ped(true));
    for (const n of [48, 52, 55]) cap.handle(on(n)); // C3 E3 G3
    advance(150);
    for (const n of [48, 52, 55]) cap.handle(off(n)); // hands off, pedal keeps them ringing
    advance(300);
    for (const n of [45, 48, 52]) cap.handle(on(n)); // A2 C3 E3
    advance(130); // window closes before the (late) pedal change
    cap.handle(ped(false));
    cap.handle(ped(true));
    expect(chords).toHaveLength(2);
    expect(chords[0]?.notes).toEqual([48, 52, 55]);
    expect(chords[1]).toMatchObject({ notes: [45, 48, 52], newNotes: [45, 48, 52] });
  });

  it("includeSustained:'all' (or true) keeps the old merge-everything behaviour", () => {
    for (const mode of ['all', true] as const) {
      const chords: CapturedChord[] = [];
      const cap = createChordCapture({
        onChord: (c) => chords.push(c),
        now,
        includeSustained: mode,
      });
      cap.handle(ped(true));
      for (const n of [48, 52, 55]) cap.handle(on(n));
      advance(150);
      for (const n of [48, 52, 55]) cap.handle(off(n));
      advance(300);
      for (const n of [45, 48, 52]) cap.handle(on(n));
      advance(130);
      expect(chords[1]?.notes).toEqual([45, 48, 52, 55]);
    }
  });

  it("includeSustained:'group' (or false) also drops a pedalled bass from before", () => {
    for (const mode of ['group', false] as const) {
      const chords: number[][] = [];
      const cap = createChordCapture({ onChord: (c) => chords.push(c.notes), now, includeSustained: mode });
      cap.handle(ped(true));
      cap.handle(on(36));
      advance(150);
      cap.handle(off(36));
      advance(300);
      for (const n of [64, 67, 72]) cap.handle(on(n));
      advance(130);
      expect(chords[1]).toEqual([64, 67, 72]);
      cap.reset();
    }
  });

  it("includeSustained:'bass' ignores a pedalled note that is not below the new chord", () => {
    const chords: number[][] = [];
    const cap = createChordCapture({
      onChord: (c) => chords.push(c.notes),
      now,
      includeSustained: 'bass',
    });
    cap.handle(ped(true));
    for (const n of [48, 52, 55]) cap.handle(on(n));
    advance(150);
    for (const n of [48, 52, 55]) cap.handle(off(n));
    advance(300);
    for (const n of [45, 48, 52]) cap.handle(on(n));
    advance(130);
    expect(chords[1]).toEqual([45, 48, 52]);
  });

  it('default still counts a note pressed and released (under pedal) inside the current group', () => {
    const chords: number[][] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c.notes), now });
    cap.handle(ped(true));
    cap.handle(on(43)); // G2 bass, quick release
    advance(20);
    cap.handle(off(43));
    cap.handle(on(59));
    cap.handle(on(62));
    cap.handle(on(67));
    advance(120);
    expect(chords).toEqual([[43, 59, 62, 67]]);
  });

  it('default still includes notes physically held down from before', () => {
    const chords: number[][] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c.notes), now });
    cap.handle(on(36)); // held with LH
    advance(200);
    cap.handle(on(64));
    cap.handle(on(67));
    advance(120);
    expect(chords[1]).toEqual([36, 64, 67]);
  });

  it('can exclude held/sustained notes', () => {
    const chords: number[][] = [];
    const cap = createChordCapture({
      onChord: (c) => chords.push(c.notes),
      now,
      includeHeld: false,
      includeSustained: false,
    });
    cap.handle(on(48));
    advance(200);
    cap.handle(on(60));
    advance(120);
    expect(chords).toEqual([[48], [60]]);
  });

  it('a note quickly released inside the window still counts', () => {
    const chords: number[][] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c.notes), now });
    cap.handle(on(60));
    advance(20);
    cap.handle(off(60));
    cap.handle(on(64));
    advance(100);
    expect(chords).toEqual([[60, 64]]);
  });

  it('flush, reset, dispose and bus subscription', () => {
    const bus = createNoteBus();
    const chords: number[][] = [];
    const cap = createChordCapture({ onChord: (c) => chords.push(c.notes), now, bus });
    bus.emit(on(60));
    cap.flush();
    expect(chords).toEqual([[60]]);
    bus.emit(off(60));
    bus.emit(on(62));
    cap.reset();
    advance(200);
    expect(chords).toHaveLength(1);
    cap.dispose();
    expect(bus.size()).toBe(0);
    bus.emit(on(65));
    advance(200);
    expect(chords).toHaveLength(1);
  });

  it('works with injected timers', () => {
    let fire: (() => void) | null = null;
    const chords: number[][] = [];
    const cap = createChordCapture({
      onChord: (c) => chords.push(c.notes),
      now,
      setTimer: (fn) => {
        fire = fn;
        return 1;
      },
      clearTimer: () => {},
    });
    cap.handle(on(60));
    cap.handle(on(63));
    expect(fire).not.toBeNull();
    fire!();
    expect(chords).toEqual([[60, 63]]);
  });
});
