import { ensureAudio, playSequence, stopAll } from '@/io';

/** Handle of a playback in progress. */
export interface QuizPlayback {
  /** Resolves when playback ends or is stopped. */
  done: Promise<void>;
  stop(): void;
}

/** Audio used by Đố vòng (injectable so tests don't need Web Audio). */
export interface QuizAudio {
  /** Unlocks/creates the AudioContext — call from a user gesture. */
  ensureAudio(): Promise<unknown>;
  /** Plays chords in sequence; `onChord(i)` fires when chord i starts sounding. */
  playSequence(
    chords: number[][],
    bpm: number,
    beatsPerChord: number,
    onChord: (index: number) => void,
  ): QuizPlayback;
  stopAll(): void;
}

export const ioQuizAudio: QuizAudio = {
  ensureAudio: () => ensureAudio(),
  playSequence: (chords, bpm, beatsPerChord, onChord) =>
    playSequence(chords, bpm, beatsPerChord, { onChord }),
  stopAll: () => stopAll(),
};
