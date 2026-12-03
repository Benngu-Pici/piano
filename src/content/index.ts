import { z } from 'zod';
import { patterns } from './patterns';
import { progressions } from './progressions';
import { roadmap } from './roadmap';
import {
  AccompPatternSchema,
  ProgressionSchema,
  RoadmapSchema,
  SongSchema,
  type PracticeBlock,
} from './schemas';
import { songs } from './songs';

export * from './schemas';
export { progressions } from './progressions';
export { roadmap, ROADMAP_START, ROADMAP_END } from './roadmap';
export { patterns } from './patterns';
export { songs } from './songs';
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

  uniqueIds('progressions').parse(parsedProgressions);
  uniqueIds('patterns').parse(parsedPatterns);
  uniqueIds('songs').parse(parsedSongs);

  const ids = {
    progression: new Set(parsedProgressions.map((p) => p.id)),
    pattern: new Set(parsedPatterns.map((p) => p.id)),
    song: new Set(parsedSongs.map((s) => s.id)),
  };
  const errors: string[] = [];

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
    for (const block of [...week.plan30, ...week.plan60]) {
      for (const ref of blockRefs(block)) {
        if (!ids[ref.kind].has(ref.id)) {
          errors.push(`tuần ${week.index}: ${ref.kind} "${ref.id}" không tồn tại`);
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`validateContent thất bại:\n${errors.join('\n')}`);
  }
}
