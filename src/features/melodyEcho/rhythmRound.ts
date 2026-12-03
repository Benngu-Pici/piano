/**
 * T-125 pure helpers for rhythm rounds of "Đàn lại giai điệu": playback schedule from note
 * durations, grading (pitch + timing) and per-note verdicts with 'early' / 'late'.
 */
import {
  gradeMelody,
  gradeMelodyWithRhythm,
  type GeneratedMelody,
  type MelodyGrade,
  type MelodyRhythmGrade,
  type RhythmVerdict,
} from '@/engine';
import type { MelodyEchoNoteVerdict } from './contract';

/** Playback tempo (quarter notes per minute): normal / slow. Even (no rhythm) playback keeps
 *  135 / 90 one note per beat. */
export const RHYTHM_BPM = 90;
export const RHYTHM_SLOW_BPM = 66;
export const EVEN_BPM = 135;
export const EVEN_SLOW_BPM = 90;

export interface ScheduledNote {
  midi: number;
  /** Offset from the start (s). */
  startSec: number;
  durationSec: number;
}

/**
 * Playback schedule. With `durations` (beats) every note lasts its real length (legato 0.92);
 * without, notes are one beat each.
 */
export function melodySchedule(
  melody: Pick<GeneratedMelody, 'midi' | 'durations' | 'onsets'>,
  bpm: number,
  legato = 0.92,
): { notes: ScheduledNote[]; totalSec: number } {
  const beat = 60 / Math.max(1, bpm);
  const durations = melody.durations ?? melody.midi.map(() => 1);
  const notes: ScheduledNote[] = [];
  let t = 0;
  melody.midi.forEach((midi, i) => {
    const d = durations[i] ?? 1;
    const start = melody.onsets?.[i] ?? t;
    notes.push({ midi, startSec: start * beat, durationSec: d * beat * legato });
    t = start + d;
  });
  return { notes, totalSec: t * beat };
}

/**
 * Pitch verdicts (with 'extra' entries) merged with timing: a target note whose pitch is 'ok'
 * but whose onset is early / late becomes 'early' / 'late'.
 */
export function mergeVerdicts(
  pitch: readonly MelodyEchoNoteVerdict[],
  timing: readonly RhythmVerdict[],
): MelodyEchoNoteVerdict[] {
  let t = 0;
  return pitch.map((v) => {
    if (v === 'extra') return v;
    const r = timing[t++];
    return v === 'ok' && (r === 'early' || r === 'late') ? r : v;
  });
}

export interface RoundGrade {
  grade: MelodyGrade;
  rhythmGrade: MelodyRhythmGrade | null;
  timing: RhythmVerdict[] | null;
  perNote: MelodyEchoNoteVerdict[];
  correct: boolean;
  accuracy: number;
}

/**
 * Grades a round. Rhythm rounds (melody with onsets) use engine `gradeMelodyWithRhythm` with the
 * playback tempo as reference (±25 %); others `gradeMelody`. `times` aligned with `notes`.
 */
export function gradeRound(
  melody: Pick<GeneratedMelody, 'midi' | 'onsets'>,
  notes: readonly number[],
  times: readonly number[],
  bpm: number,
): RoundGrade {
  if (melody.onsets === undefined) {
    const grade = gradeMelody(melody.midi, notes);
    return {
      grade,
      rhythmGrade: null,
      timing: null,
      perNote: [...grade.perNote],
      correct: grade.correct,
      accuracy: grade.accuracy,
    };
  }
  const played = notes.map((midi, i) => ({ midi, timeMs: times[i] ?? 0 }));
  const r = gradeMelodyWithRhythm({ midi: melody.midi, onsets: melody.onsets }, played, {
    tempoBpm: bpm,
  });
  return {
    grade: r.pitch,
    rhythmGrade: r,
    timing: [...r.rhythm.perNote],
    perNote: mergeVerdicts(r.pitch.perNote, r.rhythm.perNote),
    correct: r.correct,
    accuracy: r.accuracy,
  };
}
