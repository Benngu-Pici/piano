import { createNoteBus } from '../bus';
import { attachHeldNotes, createHeldNotesTracker } from '../heldNotes';
import type { NoteEvent } from '../types';

const on = (note: number): NoteEvent => ({
  type: 'noteon',
  note,
  velocity: 90,
  time: 0,
  source: 'midi',
});
const off = (note: number): NoteEvent => ({
  type: 'noteoff',
  note,
  velocity: 0,
  time: 0,
  source: 'midi',
});
const ped = (value: boolean): NoteEvent => ({ type: 'sustain', value, time: 0, source: 'midi' });

describe('noteBus', () => {
  it('delivers events, unsubscribes, isolates listener errors', () => {
    const bus = createNoteBus();
    const a = vi.fn();
    const bad = vi.fn(() => {
      throw new Error('boom');
    });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const unA = bus.subscribe(a);
    bus.subscribe(bad);
    bus.emit(on(60));
    expect(a).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalled();
    unA();
    bus.emit(on(61));
    expect(a).toHaveBeenCalledTimes(1);
    expect(bus.size()).toBe(1);
    err.mockRestore();
  });
});

describe('heldNotes tracker', () => {
  it('tracks held notes sorted', () => {
    const t = createHeldNotesTracker();
    t.handle(on(67));
    t.handle(on(60));
    t.handle(on(64));
    expect(t.getHeld()).toEqual([60, 64, 67]);
    t.handle(off(64));
    expect(t.getHeld()).toEqual([60, 67]);
    expect(t.getSounding()).toEqual([60, 67]);
  });

  it('keeps released notes sounding while pedal is down', () => {
    const t = createHeldNotesTracker();
    t.handle(on(48));
    t.handle(ped(true));
    t.handle(off(48));
    t.handle(on(64));
    expect(t.getHeld()).toEqual([64]);
    expect(t.getSounding()).toEqual([48, 64]);
    expect(t.isSustainOn()).toBe(true);
    t.handle(ped(false));
    expect(t.getSounding()).toEqual([64]);
  });

  it('re-pressing a sustained note makes it held again', () => {
    const t = createHeldNotesTracker();
    t.handle(ped(true));
    t.handle(on(60));
    t.handle(off(60));
    t.handle(on(60));
    t.handle(ped(false));
    expect(t.getHeld()).toEqual([60]);
    expect(t.getSounding()).toEqual([60]);
  });

  it('caches arrays and notifies only on change', () => {
    const bus = createNoteBus();
    const { tracker, detach } = attachHeldNotes(bus);
    const l = vi.fn();
    tracker.subscribe(l);
    bus.emit(on(60));
    const a = tracker.getHeld();
    expect(tracker.getHeld()).toBe(a);
    bus.emit(off(61)); // not held → no change
    bus.emit(ped(false)); // already off → no change
    expect(l).toHaveBeenCalledTimes(1);
    detach();
    bus.emit(on(62));
    expect(tracker.getHeld()).toEqual([60]);
  });
});
