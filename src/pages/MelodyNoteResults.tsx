import { memo } from 'react';
import { strings, t } from '@/content';
import type { MelodyEchoNoteVerdict, MelodyEchoRound } from '@/features';
import { cn } from '@/ui/cn';
import { TODO_PAGE_STRINGS } from './pageUtils';

const VERDICT_LABEL: Record<MelodyEchoNoteVerdict, string> = {
  ok: strings.status.correct,
  wrong: strings.status.wrong,
  missing: strings.rhythm.missingNote,
  extra: TODO_PAGE_STRINGS.melodyExtra,
  early: strings.rhythm.earlyShort,
  late: strings.rhythm.lateShort,
};

const VERDICT_CLASSES: Record<MelodyEchoNoteVerdict, string> = {
  ok: 'border-correct-border bg-correct-soft text-correct-text',
  wrong: 'border-wrong-border bg-wrong-soft text-wrong-text',
  missing: 'border-dashed border-wrong-border bg-surface-muted text-wrong-text',
  extra: 'border-wrong-border bg-wrong-soft text-wrong-text',
  early: 'border-hint-border bg-hint-soft text-hint-text',
  late: 'border-hint-border bg-hint-soft text-hint-text',
};

const TIMING_MARK: Partial<Record<MelodyEchoNoteVerdict, string>> = {
  early: '←',
  late: '→',
};

interface MelodyNoteResultsProps {
  round: MelodyEchoRound;
  /** Nhãn bậc của từng nốt mục tiêu (melodyToDegreeLabels). */
  degreeLabels: readonly string[];
}

/**
 * Kết quả từng nốt: đúng / sai / thiếu / thừa, và sớm / muộn ở câu có tiết tấu.
 * Màu + chữ + ký hiệu (không chỉ dựa vào màu).
 */
export const MelodyNoteResults = memo(function MelodyNoteResults({
  round,
  degreeLabels,
}: MelodyNoteResultsProps) {
  const verdicts: readonly MelodyEchoNoteVerdict[] = round.perNote ?? round.grade?.perNote ?? [];
  if (verdicts.length === 0) return null;
  let target = 0;
  const items = verdicts.map((verdict, i) => {
    const isExtra = verdict === 'extra';
    const label = isExtra ? '+' : (degreeLabels[target] ?? '');
    const index = isExtra ? null : target + 1;
    if (!isExtra) target += 1;
    return { verdict, label, index, key: `${i}-${verdict}` };
  });
  const timing = round.timing;
  const onTime = timing ? timing.filter((v) => v === 'ok').length : 0;

  return (
    <div className="flex flex-col gap-2.5" data-testid="melody-note-results">
      <ol className="flex flex-wrap gap-2" aria-label={TODO_PAGE_STRINGS.melodyRoundResult}>
        {items.map((item) => (
          <li
            key={item.key}
            data-verdict={item.verdict}
            className={cn(
              'flex min-h-[64px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-1.5 text-center',
              VERDICT_CLASSES[item.verdict],
            )}
          >
            <span className="font-mono text-[11px] leading-none opacity-75">
              {item.index ?? '·'}
            </span>
            <span className="font-display text-lg font-extrabold leading-none tabular-nums">
              {item.label}
            </span>
            <span className="text-[11px] font-semibold leading-tight">
              {TIMING_MARK[item.verdict] ? `${TIMING_MARK[item.verdict]} ` : ''}
              {VERDICT_LABEL[item.verdict]}
            </span>
          </li>
        ))}
      </ol>
      {timing && (
        <p className="text-ui-sm text-fg-muted">
          {t(strings.rhythm.rhythmScore, { ok: onTime, total: timing.length })}
        </p>
      )}
    </div>
  );
});
