import { memo } from 'react';
import { strings, t } from '@/content';
import type {
  ChordSequenceState,
  ChordSequenceStats,
  ChordSequenceStep,
  VoiceLeadingVerdict,
} from '@/features';
import { Badge, Button, CheckIcon, LightbulbIcon, type BadgeVariant } from '@/ui';
import { cn } from '@/ui/cn';
import { TODO_PAGE_STRINGS } from './pageUtils';

const vl = strings.voiceLeading;

const VERDICT_TONE: Record<VoiceLeadingVerdict, BadgeVariant> = {
  smooth: 'correct',
  ok: 'hint',
  jumpy: 'wrong',
};

const STEP_CLASSES: Record<ChordSequenceStep['status'], string> = {
  correct: 'border-correct-border bg-correct-soft text-correct-text',
  current: 'border-primary bg-primary-soft text-primary-text shadow-sm ring-1 ring-primary-border',
  pending: 'border-border bg-surface-muted text-fg-muted',
};

const ARROW = '→';

interface ChordSequenceStripProps {
  seq: ChordSequenceState;
}

/**
 * Dãy hợp âm của chuỗi "Nối hợp âm": ô hợp âm đang đàn nổi bật (viền primary + aria-current),
 * ô đã xong màu đúng, ô chưa tới mờ. Mỗi ô từ hợp âm 2 có chip verdict độ mượt.
 */
export const ChordSequenceStrip = memo(function ChordSequenceStrip({
  seq,
}: ChordSequenceStripProps) {
  const total = seq.steps.length;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-ui-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary" size="sm">
            {t(strings.common.keyOf, { key: seq.keyDisplay })}
          </Badge>
          {seq.mode === 'minor' && (
            <Badge variant="neutral" size="sm">
              {strings.minor.minorTag}
            </Badge>
          )}
          <span className="font-mono text-ui-xs font-semibold text-fg-muted">
            {seq.progressionLabel}
          </span>
        </div>
        <span className="font-mono text-ui-xs tabular-nums text-fg-muted" aria-live="polite">
          {t(vl.stepOf, { current: Math.min(seq.current + 1, total), total })}
        </span>
      </div>
      <ol
        aria-label={vl.title}
        data-testid="drill-sequence"
        className="grid gap-2 sm:gap-3"
        style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
      >
        {seq.steps.map((step, i) => (
          <li
            key={`${seq.id}-${i}`}
            aria-current={step.status === 'current' ? 'step' : undefined}
            data-step-status={step.status}
            className={cn(
              'relative flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center',
              'transition-colors duration-fast sm:min-h-[100px]',
              STEP_CLASSES[step.status],
            )}
          >
            {step.status === 'correct' && (
              <CheckIcon size={14} className="absolute right-1.5 top-1.5" aria-hidden="true" />
            )}
            {step.wrongTries > 0 && (
              <span
                aria-hidden="true"
                className="absolute left-1.5 top-1.5 h-2 w-2 rounded-full bg-wrong"
              />
            )}
            <span className="max-w-full truncate font-display text-[clamp(1.05rem,5vw,2rem)] font-extrabold leading-none tracking-tight">
              {step.display}
            </span>
            <span className="font-mono text-ui-xs font-semibold opacity-80">{step.token}</span>
            {step.voiceLeading ? (
              <Badge
                variant={VERDICT_TONE[step.voiceLeading.verdict]}
                size="sm"
                className="mt-0.5 max-w-full"
              >
                {vl.verdict[step.voiceLeading.verdict]}
              </Badge>
            ) : (
              <span aria-hidden="true" className="h-5" />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
});

interface ChordSequenceDetailsProps {
  seq: ChordSequenceState;
  /** Các nốt gợi ý đang xem trên bàn phím (để đánh dấu nút đang bật). */
  previewKey: string | null;
  onPreview: (key: string | null, notes: readonly number[]) => void;
}

/** Kết quả từng lần đổi hợp âm: verdict, nốt chung giữ được, di chuyển thừa, gợi ý thế bấm. */
export const ChordSequenceDetails = memo(function ChordSequenceDetails({
  seq,
  previewKey,
  onPreview,
}: ChordSequenceDetailsProps) {
  if (!seq.smoothnessGraded) {
    return <p className="text-ui-xs leading-relaxed text-fg-muted">{strings.touch.midiOnlyHint}</p>;
  }
  const changes = seq.steps
    .map((step, i) => ({ step, i }))
    .filter(({ step }) => step.voiceLeading !== null);
  if (changes.length === 0) {
    return <p className="text-ui-sm text-fg-muted">{vl.instruction}</p>;
  }
  return (
    <ul className="flex flex-col gap-2" aria-label={vl.title} data-testid="drill-sequence-results">
      {changes.map(({ step, i }) => {
        const lead = step.voiceLeading;
        if (!lead) return null;
        const prev = seq.steps[i - 1];
        const key = `${seq.id}-${i}`;
        const previewing = previewKey === key;
        const tone = VERDICT_TONE[lead.verdict];
        return (
          <li
            key={key}
            className={cn(
              'flex flex-col gap-2 rounded-lg border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4',
              tone === 'correct'
                ? 'border-correct-border bg-correct-soft/50'
                : tone === 'wrong'
                  ? 'border-wrong-border bg-wrong-soft/50'
                  : 'border-hint-border bg-hint-soft/50',
            )}
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-base font-bold text-fg">
                  {prev ? `${prev.display} ${ARROW} ${step.display}` : step.display}
                </span>
                <Badge variant={tone} size="sm" withStatusIcon>
                  {vl.verdict[lead.verdict]}
                </Badge>
              </div>
              <p className="text-ui-xs text-fg-muted">
                {[
                  lead.possibleCommonTones > 0 &&
                    t(vl.keptCommon, {
                      kept: lead.keptCommonTones,
                      possible: lead.possibleCommonTones,
                    }),
                  lead.extraMovement > 0 && t(vl.extraMotion, { n: lead.extraMovement }),
                ]
                  .filter((x): x is string => typeof x === 'string')
                  .join(' · ')}
              </p>
              {lead.extraMovement > 0 && lead.suggestionNames.length > 0 && (
                <p className="font-mono text-ui-xs text-fg">
                  {t(vl.suggestionValue, { voicing: lead.suggestionNames.join(' · ') })}
                </p>
              )}
            </div>
            {lead.extraMovement > 0 && lead.suggestion.length > 0 && (
              <Button
                variant={previewing ? 'secondary' : 'outline'}
                size="sm"
                aria-pressed={previewing}
                leftIcon={<LightbulbIcon size={15} />}
                onClick={() => (previewing ? onPreview(null, []) : onPreview(key, lead.suggestion))}
                className="self-start sm:self-center"
              >
                {vl.showSuggestion}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
});

/** Tổng kết độ mượt cả phiên (sequenceStats). */
export function ChordSequenceSummary({ stats }: { stats: ChordSequenceStats }) {
  if (stats.changes === 0) return null;
  const counts: Array<{ verdict: VoiceLeadingVerdict; n: number }> = [
    { verdict: 'smooth', n: stats.smooth },
    { verdict: 'ok', n: stats.ok },
    { verdict: 'jumpy', n: stats.jumpy },
  ];
  return (
    <div className="border-t border-border pt-4" data-testid="drill-sequence-summary">
      <h3 className="mb-2.5 text-ui-xs font-mono uppercase tracking-wider text-fg-muted">
        {TODO_PAGE_STRINGS.sequenceSummary}
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-ui-sm font-medium text-fg">
          {t(TODO_PAGE_STRINGS.sequenceChanges, { n: stats.changes })}
        </span>
        {counts.map(({ verdict, n }) => (
          <Badge key={verdict} variant={VERDICT_TONE[verdict]} size="sm">
            {`${vl.verdict[verdict]} ${n}`}
          </Badge>
        ))}
      </div>
      <p className="mt-2 text-ui-xs text-fg-muted">
        {[
          stats.keptRatio !== null &&
            t(TODO_PAGE_STRINGS.sequenceKeptRatio, { n: Math.round(stats.keptRatio * 100) }),
          stats.avgExtraMovement !== null &&
            t(TODO_PAGE_STRINGS.sequenceAvgExtra, {
              n: Math.round(stats.avgExtraMovement * 10) / 10,
            }),
        ]
          .filter((x): x is string => typeof x === 'string')
          .join(' · ')}
      </p>
    </div>
  );
}
