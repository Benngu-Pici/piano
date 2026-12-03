import { z } from 'zod';
import { curriculumPhases, melodyLevels, rhythmLevels, songProtocol } from './curriculum';
import { lessonBook } from './lessonBook';
import { patterns } from './patterns';
import { progressions } from './progressions';
import { roadmap } from './roadmap';
import {
  AccompPatternSchema,
  BookLessonSchema,
  CurriculumPhaseSchema,
  MELODY_LEVEL_IDS,
  MelodyLevelSchema,
  ProgressionSchema,
  ProtocolStepSchema,
  RHYTHM_LEVEL_IDS,
  RhythmLevelSchema,
  RoadmapSchema,
  SongSchema,
  type PracticeBlock,
} from './schemas';
import { songs } from './songs';

export * from './schemas';
export { progressions } from './progressions';
export { roadmap, ROADMAP_START, ROADMAP_END, EXAM_DATE } from './roadmap';
export { melodyLevels, rhythmLevels, curriculumPhases, songProtocol } from './curriculum';
export { patterns } from './patterns';
export { songs } from './songs';
export {
  lessonBook,
  lessonForWeek,
  lessonNotes,
  lessonSequence,
  lessonEvents,
  lessonSubdivision,
  lessonCellsPerBar,
  lessonBeatsPerCell,
  type BookLesson,
  type LessonEvent,
  type LessonHand,
} from './lessonBook';
export { strings, t, type Strings, type TemplateVars } from './strings.vi';

const uniqueIds = <T extends { id: string }>(label: string) =>
  z.array(z.custom<T>()).superRefine((items, ctx) => {
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(item.id)) {
        ctx.addIssue({ code: 'custom', message: `${label}: id trùng "${item.id}"` });
      }
      seen.add(item.id);
    }
  });

function blockRefs(
  block: PracticeBlock,
): { kind: 'progression' | 'pattern' | 'song'; id: string }[] {
  if (!block.config) return [];
  switch (block.activity) {
    case 'progressionQuiz':
      return block.config.progressionIds.map((id) => ({ kind: 'progression' as const, id }));
    case 'chordDrill':
      return (block.config.sequence?.progressions ?? []).map((id) => ({
        kind: 'progression' as const,
        id,
      }));
    case 'songs':
      return block.config.songIds.map((id) => ({ kind: 'song' as const, id }));
    case 'rhythm':
      return [{ kind: 'pattern', id: block.config.patternId }];
    default:
      return [];
  }
}

/** Chạy zod trên toàn bộ seed + kiểm tra tham chiếu chéo. Ném lỗi nếu có vấn đề. */
export function validateContent(): void {
  const parsedProgressions = z.array(ProgressionSchema).parse(progressions);
  const parsedPatterns = z.array(AccompPatternSchema).parse(patterns);
  const parsedSongs = z.array(SongSchema).parse(songs);
  const parsedRoadmap = RoadmapSchema.parse(roadmap);
  const parsedLevels = z.array(MelodyLevelSchema).parse(melodyLevels);
  const parsedRhythmLevels = z.array(RhythmLevelSchema).parse(rhythmLevels);
  const parsedPhases = z.array(CurriculumPhaseSchema).length(4).parse(curriculumPhases);
  const parsedProtocol = z.array(ProtocolStepSchema).length(6).parse(songProtocol);
  const parsedLessons = z.array(BookLessonSchema).min(1).parse(lessonBook);

  uniqueIds('progressions').parse(parsedProgressions);
  uniqueIds('patterns').parse(parsedPatterns);
  uniqueIds('songs').parse(parsedSongs);
  uniqueIds('lessonBook').parse(parsedLessons);

  const ids = {
    progression: new Set(parsedProgressions.map((p) => p.id)),
    pattern: new Set(parsedPatterns.map((p) => p.id)),
    song: new Set(parsedSongs.map((s) => s.id)),
  };
  const errors: string[] = [];

  if (parsedLevels.map((l) => l.id).join() !== MELODY_LEVEL_IDS.join()) {
    errors.push('melodyLevels phải đủ MELODY_LEVEL_IDS theo thứ tự');
  }
  if (parsedRhythmLevels.map((l) => l.id).join() !== RHYTHM_LEVEL_IDS.join()) {
    errors.push('rhythmLevels phải đủ r1..r5 theo thứ tự');
  }
  parsedPhases.forEach((p, i) => {
    if (p.phase !== i + 1) errors.push(`curriculumPhases[${i}]: phase phải là ${i + 1}`);
  });
  parsedProtocol.forEach((s, i) => {
    if (s.step !== i + 1) errors.push(`songProtocol[${i}]: step phải là ${i + 1}`);
  });

  for (const song of parsedSongs) {
    if (!ids.pattern.has(song.patternId)) {
      errors.push(`song ${song.id}: patternId "${song.patternId}" không tồn tại`);
    }
    const pattern = parsedPatterns.find((p) => p.id === song.patternId);
    if (pattern && pattern.timeSignature !== song.timeSignature) {
      errors.push(`song ${song.id}: nhịp khác với điệu đệm ${pattern.id}`);
    }
    for (const pid of song.progressionIds) {
      if (!ids.progression.has(pid))
        errors.push(`song ${song.id}: progression "${pid}" không tồn tại`);
    }
  }

  for (const week of parsedRoadmap) {
    const blocks = [
      ...week.plan30,
      ...week.plan40,
      ...week.planNoInstrument,
      ...week.planCheckpoint,
    ];
    for (const block of blocks) {
      for (const ref of blockRefs(block)) {
        if (!ids[ref.kind].has(ref.id)) {
          errors.push(`tuần ${week.index}: ${ref.kind} "${ref.id}" không tồn tại`);
        }
      }
      if (block.activity === 'progressionQuiz' && block.config) {
        const modes = block.config.modes ?? ['major'];
        for (const pid of block.config.progressionIds) {
          const p = parsedProgressions.find((x) => x.id === pid);
          if (p && !modes.includes(p.mode ?? 'major')) {
            errors.push(`tuần ${week.index}: vòng "${pid}" khác giọng với modes của khối đố vòng`);
          }
        }
      }
    }
  }

  parsedLessons.forEach((lesson, i) => {
    const prev = parsedLessons[i - 1];
    if (prev && lesson.week < prev.week) {
      errors.push(`lessonBook ${lesson.id}: tuần phải tăng dần theo thứ tự sách`);
    }
  });

  if (errors.length > 0) {
    throw new Error(`validateContent thất bại:\n${errors.join('\n')}`);
  }
}
