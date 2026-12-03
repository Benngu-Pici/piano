/**
 * UI contract of F7 Đàn lại giai điệu (route `/melody`). The page uses
 * `useMelodyEcho(options)` → {@link MelodyEchoApi}. Keep stable: add fields, do not rename.
 */
import type { KeyName } from '@/content';
import type {
  GeneratedMelody,
  MelodyGrade,
  MelodyLevelId,
  MelodyRhythmGrade,
  NoteVerdict,
  RhythmLevelId,
  RhythmVerdict,
} from '@/engine';
import type { ScoreSummary } from '../shared/score';

export type { KeyName, MelodyLevelId, RhythmLevelId, ScoreSummary };

export interface MelodyEchoOptions {
  /** Levels drawn from (m1…m8, m6h = harmonic minor). */
  levels: readonly MelodyLevelId[];
  /** Key pool (tonics; minor levels keep the tonic in minor); omitted / empty = 12 keys. */
  keys?: readonly KeyName[];
  /** Questions per session; undefined = endless. */
  count?: number;
  checkpointWeek?: number;
  /** Pick levels by Leitner mastery (Today plan). */
  adaptive?: boolean;
  /**
   * T-125: rhythm levels (r1–r5). When non-empty every melody also gets a rhythm (2 bars of 4/4):
   * it is played with real note lengths, the onset time of each played note is recorded and the
   * answer is graded for pitch AND timing (tempo estimated from the player). Omitted / empty =
   * pitch only, played evenly (as before).
   */
  rhythm?: readonly RhythmLevelId[];
}

/** Per target note (plus 'extra' entries): pitch verdict, or 'early' / 'late' when the pitch is
 *  right but the timing is off (rhythm rounds only). */
export type MelodyEchoNoteVerdict = NoteVerdict | 'early' | 'late';

export interface MelodyEchoRound {
  melody: GeneratedMelody;
  level: MelodyLevelId;
  key: KeyName;
  /** Notes played so far (MIDI, in order). */
  notes: number[];
  /** T-125: onset time (ms, NoteEvent.time clock) of each played note, aligned with `notes`. */
  times: number[];
  /** performance.now() when answering opened. */
  readyAt: number;
  /** Pitch grade (unchanged meaning); null until submitted. */
  grade: MelodyGrade | null;
  /** T-125: rhythm level of this round, null = pitch only. */
  rhythm: RhythmLevelId | null;
  /** T-125: playback tempo (quarter = 1 beat) of the last playback. */
  bpm: number;
  /** T-125: pitch + timing grade (rhythm rounds), null otherwise / until submitted. */
  rhythmGrade: MelodyRhythmGrade | null;
  /** T-125: timing per target note ('ok' | 'early' | 'late' | 'missing'), rhythm rounds only. */
  timing: RhythmVerdict[] | null;
  /** T-125: per-note verdicts aligned like `grade.perNote`, with 'early' / 'late' (see type). */
  perNote: MelodyEchoNoteVerdict[] | null;
  /** T-125: overall result = pitch correct (and on time for rhythm rounds); null until graded. */
  correct: boolean | null;
}

export type MelodyEchoPhase = 'idle' | 'listening' | 'answer' | 'review';

export interface MelodyEchoApi {
  round: MelodyEchoRound | null;
  phase: MelodyEchoPhase;
  score: ScoreSummary;
  error: 'audio' | 'storage' | null;
  next(): void;
  replay(slow?: boolean): void;
  undo(): void;
  submit(skip?: boolean): void;
  stop(): void;
}
