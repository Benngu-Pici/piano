import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { db } from '@/db/db';

async function readPracticeData() {
  const [days, sessions] = await Promise.all([
    db.practiceLog.toArray(),
    db.sessions
      .filter((row) => typeof row.config.checkpointWeek === 'number' && row.stats !== null)
      .toArray(),
  ]);
  return { days, sessions };
}

export function usePracticeData() {
  const [data, setData] = useState<Awaited<ReturnType<typeof readPracticeData>>>({
    days: [],
    sessions: [],
  });
  const [error, setError] = useState(false);
  useEffect(() => {
    const subscription = liveQuery(readPracticeData).subscribe({
      next: (value) => {
        setData(value);
        setError(false);
      },
      error: () => setError(true),
    });
    return () => subscription.unsubscribe();
  }, []);
  return { ...data, error };
}
