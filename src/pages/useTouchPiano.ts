import { useCallback, useEffect, useRef } from 'react';
import { midiBus, playNote } from '@/io';

export function useTouchPiano(enabled: boolean) {
  const pressed = useRef(new Map<number, () => void>());
  const release = useCallback((note: number) => {
    const stop = pressed.current.get(note);
    if (!stop) return;
    pressed.current.delete(note);
    stop();
    midiBus.emit({
      type: 'noteoff',
      note,
      velocity: 0,
      source: 'pointer',
      time: performance.now(),
    });
  }, []);

  const press = useCallback((note: number) => {
    if (pressed.current.has(note)) return;
    let stop = () => {};
    try {
      stop = playNote(note, 1.5);
    } catch {
      /* Grading can proceed without audio. */
    }
    pressed.current.set(note, stop);
    midiBus.emit({
      type: 'noteon',
      note,
      velocity: 80,
      source: 'pointer',
      time: performance.now(),
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const notes = pressed.current;
    return () => {
      for (const note of notes.keys()) release(note);
    };
  }, [enabled, release]);

  return enabled ? { onKeyDown: press, onKeyUp: release } : {};
}
