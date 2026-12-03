/** In-memory MasteryStore for tests (no IndexedDB). */
import type { MasteryKind, MasteryRow } from '@/db/db';
import { applyAnswer } from './adaptive';
import type { MasteryStore } from './mastery';

export function fakeMasteryStore(initial: readonly MasteryRow[] = []): MasteryStore & {
  rows: Map<string, MasteryRow>;
  records: { item: string; ok: boolean }[];
} {
  const rows = new Map(initial.map((r) => [r.item, r]));
  const records: { item: string; ok: boolean }[] = [];
  return {
    rows,
    records,
    load: (kind: MasteryKind) => Promise.resolve([...rows.values()].filter((r) => r.kind === kind)),
    record: (item, ok, at) => {
      records.push({ item, ok });
      const r = applyAnswer(rows.get(item), item, ok, at);
      rows.set(item, r);
      return Promise.resolve(r);
    },
  };
}
