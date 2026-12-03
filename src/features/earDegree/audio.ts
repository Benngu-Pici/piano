import { ensureAudio, playCadence, playChord, playNote, stopAll } from '@/io';
import type { Key } from '@/engine';

/** Audio used by Nghe bậc (injectable so tests don't need Web Audio). */
export interface EarAudio {
  /** Unlocks/creates the AudioContext — call from a user gesture. */
  ensureAudio(): Promise<unknown>;
  /** I–IV–V–I in the key; `done` resolves when it has finished (or was stopped). */
  playCadence(key: Key): { done: Promise<void>; stop(): void };
  /** Plays the question notes together. */
  playTarget(notes: readonly number[]): void;
  stopAll(): void;
}

export const ioEarAudio: EarAudio = {
  ensureAudio: () => ensureAudio(),
  playCadence: (key) => playCadence({ tonic: key.tonic, mode: key.mode }),
  playTarget: (notes) => {
    const [first] = notes;
    if (notes.length === 1 && first !== undefined) playNote(first, 1.4);
    else playChord([...notes], 1.6);
  },
  stopAll: () => stopAll(),
};
