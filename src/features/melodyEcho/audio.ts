import { ensureAudio, playNote } from '@/io';
import type { ScheduledNote } from './rhythmRound';

/** Playback in progress. */
export interface MelodyPlayback {
  stop(): void;
  /** Resolves when the last note has ended or playback was stopped. */
  done: Promise<void>;
}

/**
 * Plays a scheduled melody with real note lengths (T-125): every note is scheduled on the
 * AudioContext clock via io `playNote(…, { time })`; `done` fires from a timer at the end.
 * Rejects `done` when the AudioContext is not running.
 */
export function playMelody(notes: readonly ScheduledNote[], totalSec: number): MelodyPlayback {
  const stoppers: (() => void)[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let finish: () => void = () => undefined;
  let cancelled = false;
  const done = new Promise<void>((resolve, reject) => {
    finish = resolve;
    void ensureAudio().then(
      (ctx) => {
        if (cancelled) return;
        if (ctx.state !== 'running') {
          reject(new Error('AudioContext is not running'));
          return;
        }
        const start = ctx.currentTime + 0.06;
        for (const n of notes)
          stoppers.push(playNote(n.midi, n.durationSec, { time: start + n.startSec }));
        timer = setTimeout(resolve, (0.06 + totalSec) * 1000);
      },
      (err: unknown) => reject(err instanceof Error ? err : new Error(String(err))),
    );
  });
  return {
    stop() {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
      for (const s of stoppers) s();
      finish();
    },
    done,
  };
}
