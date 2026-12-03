import { ensureAudio, playCadence, playChord, playNote, playSequence, stopAll } from '@/io';
import { voiceProgression, type Key } from '@/engine';
import { cadenceChords } from './generator';

/** Cadence tempo / length per chord (same as io playCadence). */
const CADENCE_BPM = 90;
const CADENCE_BEATS = 2;

/** Voicings of the minor cadence i–iv–V7–i (with bass), for playback (T-125). */
export function minorCadenceVoicings(key: Key): number[][] {
  return voiceProgression(cadenceChords({ tonic: key.tonic, mode: 'minor' }), { bass: true });
}

/** Audio used by Nghe bậc (injectable so tests don't need Web Audio). */
export interface EarAudio {
  /** Unlocks/creates the AudioContext — call from a user gesture. */
  ensureAudio(): Promise<unknown>;
  /** I–IV–V–I (minor: i–iv–V7–i) in the key; `done` resolves when finished (or stopped). */
  playCadence(key: Key): { done: Promise<void>; stop(): void };
  /** Plays the question notes together. */
  playTarget(notes: readonly number[]): void;
  stopAll(): void;
}

export const ioEarAudio: EarAudio = {
  ensureAudio: () => ensureAudio(),
  playCadence: (key) =>
    key.mode === 'minor'
      ? playSequence(minorCadenceVoicings(key), CADENCE_BPM, CADENCE_BEATS)
      : playCadence({ tonic: key.tonic, mode: key.mode }),
  playTarget: (notes) => {
    const [first] = notes;
    if (notes.length === 1 && first !== undefined) playNote(first, 1.4);
    else playChord([...notes], 1.6);
  },
  stopAll: () => stopAll(),
};
