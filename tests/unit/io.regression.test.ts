import { afterEach, describe, expect, it } from 'vitest';
import { identifyChord } from '@/engine';
import {
  createChordCapture,
  createNoteBus,
  disableKeyboardFallback,
  enableKeyboardFallback,
  keyboardCodeToMidi,
  type CapturedChord,
  type NoteEvent,
} from '@/io';

function manualClock() {
  let t = 0;
  let pending: { fn: () => void; at: number } | null = null;
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => {
      pending = { fn, at: t + ms };
      return pending;
    },
    clearTimer: (h: unknown) => {
      if (h === pending) pending = null;
    },
    advance(ms: number) {
      t += ms;
      const p = pending;
      if (p && t >= p.at) {
        pending = null;
        p.fn();
      }
    },
  };
}

const on = (note: number, time: number): NoteEvent => ({
  type: 'noteon',
  note,
  velocity: 80,
  time,
  source: 'midi',
});
const off = (note: number, time: number): NoteEvent => ({
  type: 'noteoff',
  note,
  velocity: 0,
  time,
  source: 'midi',
});
const pedal = (value: boolean, time: number): NoteEvent => ({
  type: 'sustain',
  value,
  time,
  source: 'midi',
});

describe('chordCapture with sustain pedal (QA regression)', () => {
  it('bass struck first, released under pedal, RH chord later → full chord C', () => {
    const clock = manualClock();
    const got: CapturedChord[] = [];
    const cap = createChordCapture({
      ...clock,
      includeSustained: 'bass',
      onChord: (c) => got.push(c),
    });
    cap.handle(pedal(true, 0));
    cap.handle(on(36, 0)); // C2
    clock.advance(150); // window closes → bass-only group
    cap.handle(off(36, 200)); // released, pedal holds it
    clock.advance(300);
    cap.handle(on(64, 500)); // E4 G4 C5
    cap.handle(on(67, 510));
    cap.handle(on(72, 520));
    clock.advance(130);
    expect(got).toHaveLength(2);
    const last = got[1]!;
    expect(last.newNotes).toEqual([64, 67, 72]);
    expect(last.notes).toEqual([36, 64, 67, 72]);
    expect(identifyChord(last.notes)?.symbol).toBe('C');
  });

  it('pedal released before next chord → old notes dropped', () => {
    const clock = manualClock();
    const got: CapturedChord[] = [];
    const cap = createChordCapture({ ...clock, onChord: (c) => got.push(c) });
    cap.handle(pedal(true, 0));
    cap.handle(on(36, 0));
    clock.advance(150);
    cap.handle(off(36, 160));
    cap.handle(pedal(false, 300));
    cap.handle(on(57, 400));
    cap.handle(on(60, 405));
    cap.handle(on(64, 410));
    clock.advance(400);
    expect(got[1]?.notes).toEqual([57, 60, 64]);
    expect(identifyChord(got[1]!.notes)?.symbol).toBe('Am');
  });

  it('noteoff BEFORE pedal down is not sustained', () => {
    const clock = manualClock();
    const got: CapturedChord[] = [];
    const cap = createChordCapture({ ...clock, onChord: (c) => got.push(c) });
    cap.handle(on(36, 0));
    clock.advance(150);
    cap.handle(off(36, 160));
    cap.handle(pedal(true, 170));
    cap.handle(on(64, 300));
    cap.handle(on(67, 300));
    clock.advance(200);
    expect(got[1]?.notes).toEqual([64, 67]);
  });

  it('includeSustained:false ignores pedal-held notes', () => {
    const clock = manualClock();
    const got: CapturedChord[] = [];
    const cap = createChordCapture({
      ...clock,
      includeSustained: false,
      onChord: (c) => got.push(c),
    });
    cap.handle(pedal(true, 0));
    cap.handle(on(36, 0));
    clock.advance(150);
    cap.handle(off(36, 160));
    cap.handle(on(64, 300));
    cap.handle(on(67, 300));
    cap.handle(on(72, 300));
    clock.advance(200);
    expect(got[1]?.notes).toEqual([64, 67, 72]);
  });

  it('legato pedal change: lifting pedal inside the window drops previous chord', () => {
    const clock = manualClock();
    const got: CapturedChord[] = [];
    const cap = createChordCapture({ ...clock, onChord: (c) => got.push(c) });
    cap.handle(pedal(true, 0));
    for (const n of [48, 52, 55]) cap.handle(on(n, 0)); // C
    clock.advance(150);
    for (const n of [48, 52, 55]) cap.handle(off(n, 600));
    clock.advance(450);
    for (const n of [45, 48, 52]) cap.handle(on(n, 600)); // Am
    cap.handle(pedal(false, 650)); // pedal change 50 ms after attack
    cap.handle(pedal(true, 680));
    clock.advance(130);
    expect(got[1]?.notes).toEqual([45, 48, 52]);
  });

  it('subscribes to a provided bus and stops after dispose', () => {
    const bus = createNoteBus();
    const clock = manualClock();
    const got: CapturedChord[] = [];
    const cap = createChordCapture({ ...clock, bus, onChord: (c) => got.push(c) });
    bus.emit(on(60, 0));
    bus.emit(on(64, 5));
    bus.emit(on(67, 10));
    clock.advance(120);
    expect(got[0]?.notes).toEqual([60, 64, 67]);
    cap.dispose();
    expect(bus.size()).toBe(0);
  });
});

describe('keyboard fallback mapping (QA regression)', () => {
  afterEach(() => disableKeyboardFallback());

  const press = (target: EventTarget, code: string, type: 'keydown' | 'keyup' = 'keydown') =>
    target.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));

  it('A S D F G H J K = white keys C4..C5 at default octave', () => {
    const bus = createNoteBus();
    const target = document.createElement('div');
    document.body.appendChild(target);
    const notes: number[] = [];
    bus.subscribe((e) => {
      if (e.type === 'noteon' && e.note !== undefined) notes.push(e.note);
    });
    enableKeyboardFallback({ target, bus });
    for (const code of ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK']) {
      press(target, code);
      press(target, code, 'keyup');
    }
    expect(notes).toEqual([60, 62, 64, 65, 67, 69, 71, 72]);
    target.remove();
  });

  it('keyboardCodeToMidi: A=C4, W=C#4, ;=E5', () => {
    expect(keyboardCodeToMidi('KeyA', 4)).toBe(60);
    expect(keyboardCodeToMidi('KeyW', 4)).toBe(61);
    expect(keyboardCodeToMidi('Semicolon', 4)).toBe(76);
    expect(keyboardCodeToMidi('KeyQ', 4)).toBeNull();
  });

  it('A+D+G pressed together → captured C major chord', () => {
    const bus = createNoteBus();
    const target = document.createElement('div');
    const clock = manualClock();
    const got: CapturedChord[] = [];
    createChordCapture({ ...clock, bus, onChord: (c) => got.push(c) });
    enableKeyboardFallback({ target, bus });
    press(target, 'KeyA');
    press(target, 'KeyD');
    press(target, 'KeyG');
    clock.advance(120);
    expect(got[0]?.notes).toEqual([60, 64, 67]);
    expect(identifyChord(got[0]!.notes)?.symbol).toBe('C');
  });

  it('auto-repeat keydown does not retrigger, keyup releases', () => {
    const bus = createNoteBus();
    const target = document.createElement('div');
    const events: string[] = [];
    bus.subscribe((e) => events.push(`${e.type}:${e.note ?? ''}`));
    enableKeyboardFallback({ target, bus });
    press(target, 'KeyA');
    target.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', repeat: true }));
    press(target, 'KeyA', 'keyup');
    expect(events).toEqual(['noteon:60', 'noteoff:60']);
  });

  it('X raises octave: A → C5', () => {
    const bus = createNoteBus();
    const target = document.createElement('div');
    const notes: number[] = [];
    bus.subscribe((e) => {
      if (e.type === 'noteon' && e.note !== undefined) notes.push(e.note);
    });
    enableKeyboardFallback({ target, bus });
    press(target, 'KeyX');
    press(target, 'KeyA');
    expect(notes).toEqual([72]);
  });

  it('typing in an input does not emit notes', () => {
    const bus = createNoteBus();
    const target = document.createElement('div');
    const input = document.createElement('input');
    target.appendChild(input);
    const notes: number[] = [];
    bus.subscribe((e) => {
      if (e.type === 'noteon' && e.note !== undefined) notes.push(e.note);
    });
    enableKeyboardFallback({ target, bus });
    input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', bubbles: true }));
    expect(notes).toEqual([]);
  });
});
