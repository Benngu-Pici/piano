import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { MELODY_LEVEL_IDS, type MelodyLevelId } from '@/content';
import { db } from '@/db/db';
import { levelDecision, type LevelDecision } from '../shared/adaptive';

export const MELODY_PRACTICE_COUNT = 10;

async function loadRecommendation(): Promise<{ level: MelodyLevelId; decision: LevelDecision }> {
  const sessions = await db.sessions
    .where('feature')
    .equals('melodyEcho')
    .filter(
      (row) =>
        row.endedAt !== null &&
        row.config.checkpointWeek === undefined &&
        row.stats?.total === MELODY_PRACTICE_COUNT &&
        row.config.count === MELODY_PRACTICE_COUNT &&
        Array.isArray(row.config.levels) &&
        row.config.levels.length === 1,
    )
    .sortBy('endedAt');
  const latest = sessions.at(-1);
  const previous = sessions.at(-2);
  const level = Array.isArray(latest?.config.levels) ? latest.config.levels[0] : null;
  const index = MELODY_LEVEL_IDS.findIndex((candidate) => candidate === level);
  if (index < 0 || !latest?.stats) return { level: 'm1', decision: 'stay' };
  const sameLevel = Array.isArray(previous?.config.levels) && previous.config.levels[0] === level;
  const stats = sameLevel && previous.stats ? [previous.stats, latest.stats] : [latest.stats];
  const decision = levelDecision(stats);
  const next = Math.max(
    0,
    Math.min(
      MELODY_LEVEL_IDS.length - 1,
      index + (decision === 'up' ? 1 : decision === 'down' ? -1 : 0),
    ),
  );
  return { level: MELODY_LEVEL_IDS[next]!, decision: next === index ? 'stay' : decision };
}

export function useMelodyRecommendation() {
  const [value, setValue] = useState<{ level: MelodyLevelId; decision: LevelDecision }>({
    level: 'm1',
    decision: 'stay',
  });
  useEffect(() => {
    const subscription = liveQuery(loadRecommendation).subscribe({
      next: setValue,
      error: () => setValue({ level: 'm1', decision: 'stay' }),
    });
    return () => subscription.unsubscribe();
  }, []);
  return value;
}
