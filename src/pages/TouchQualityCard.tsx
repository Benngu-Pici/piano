import { memo } from 'react';
import { strings, t } from '@/content';
import type { TouchSnapshot } from '@/io';
import { useSettings } from '@/store/settings';
import { Badge, Card, type BadgeVariant } from '@/ui';
import { cn } from '@/ui/cn';
import { TODO_PAGE_STRINGS } from './pageUtils';

const copy = strings.touch;

interface Line {
  id: string;
  tone: BadgeVariant;
  text: string;
}

/** Ngưỡng lệch lực hai tay (velocity) coi là "không cân bằng" — khớp TouchQualityRaw. */
const BALANCE_MARGIN = 6;

function touchLines(touch: TouchSnapshot): Line[] {
  const lines: Line[] = [];
  const { hands, pedal } = touch;
  if (hands.balance !== null) {
    const b = hands.balance;
    if (hands.lhTooHeavy || b > BALANCE_MARGIN) {
      lines.push({
        id: 'balance',
        tone: 'hint',
        text: t(copy.leftHeavier, { n: Math.round(b) }),
      });
    } else if (b < -BALANCE_MARGIN) {
      lines.push({
        id: 'balance',
        tone: 'hint',
        text: t(copy.rightHeavier, { n: Math.round(-b) }),
      });
    } else {
      lines.push({ id: 'balance', tone: 'correct', text: copy.balanced });
    }
  }
  if (touch.muddyLowVoicing > 0) {
    lines.push({ id: 'muddy', tone: 'hint', text: copy.muddyLow });
  }
  const pedaled = pedal.cleanChanges + pedal.blurredChanges;
  if (pedal.changes > 0) {
    if (pedaled === 0) {
      lines.push({ id: 'pedal', tone: 'neutral', text: copy.noPedal });
    } else {
      lines.push({
        id: 'pedal',
        tone: pedal.blurredChanges === 0 ? 'correct' : 'primary',
        text: t(copy.pedalClean, { clean: pedal.cleanChanges, total: pedaled }),
      });
    }
  }
  if (pedal.blurredChanges > 0) {
    lines.push({ id: 'blurred', tone: 'wrong', text: copy.pedalBlurred });
  }
  return lines;
}

const DOT: Record<BadgeVariant, string> = {
  neutral: 'bg-fg-subtle',
  primary: 'bg-primary',
  correct: 'bg-correct',
  wrong: 'bg-wrong',
  hint: 'bg-hint',
  active: 'bg-active',
};

export interface TouchQualityCardProps {
  touch: TouchSnapshot | null;
  /** Bản gọn (trang bài hát): không có danh sách sự kiện gần đây. */
  compact?: boolean;
  className?: string;
}

/**
 * Thẻ "Chất lượng tiếng đàn" (T-126): cân bằng hai tay, hợp âm trầm đục, pedal khi đổi hợp âm.
 * Chỉ có số liệu với nguồn MIDI — nguồn khác hiện `strings.touch.midiOnlyHint`.
 * Snapshot đã được giới hạn ~4 lần/giây ở feature, không re-render theo từng nốt.
 */
export const TouchQualityCard = memo(function TouchQualityCard({
  touch,
  compact = false,
  className,
}: TouchQualityCardProps) {
  const isMidi = useSettings((s) => s.inputSource === 'midi');
  const lines = touch ? touchLines(touch) : [];
  const recent = touch && !compact ? touch.pedal.recent.slice().reverse() : [];
  const muddyRecent = touch && !compact ? touch.recentMuddy.length : 0;

  return (
    <Card
      padding={compact ? 'sm' : 'md'}
      className={cn('flex flex-col gap-3', className)}
      data-testid="touch-quality"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-fg">{copy.title}</h2>
        <Badge variant="neutral" size="sm">
          {copy.midiOnly}
        </Badge>
      </div>

      {!isMidi ? (
        <p className="text-ui-sm leading-relaxed text-fg-muted">{copy.midiOnlyHint}</p>
      ) : lines.length === 0 ? (
        <p className="text-ui-sm text-fg-muted">{TODO_PAGE_STRINGS.touchWaiting}</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-live="polite">
          {lines.map((line) => (
            <li key={line.id} className="flex items-start gap-2.5 text-ui-sm leading-snug text-fg">
              <span
                aria-hidden="true"
                className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', DOT[line.tone])}
              />
              <span>{line.text}</span>
            </li>
          ))}
        </ul>
      )}

      {isMidi && (recent.length > 0 || muddyRecent > 0) && (
        <div className="border-t border-border pt-3">
          <h3 className="mb-2 text-ui-xs font-mono uppercase tracking-wider text-fg-muted">
            {TODO_PAGE_STRINGS.touchRecent}
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {recent.map((ev) => (
              <li key={`p-${ev.time}`}>
                <Badge
                  size="sm"
                  variant={
                    ev.kind === 'clean' ? 'correct' : ev.kind === 'blurred' ? 'wrong' : 'neutral'
                  }
                >
                  {ev.kind === 'clean'
                    ? TODO_PAGE_STRINGS.touchEventClean
                    : ev.kind === 'blurred'
                      ? TODO_PAGE_STRINGS.touchEventBlurred
                      : copy.noPedal}
                </Badge>
              </li>
            ))}
            {muddyRecent > 0 && (
              <li>
                <Badge size="sm" variant="hint">
                  {`${TODO_PAGE_STRINGS.touchEventMuddy} ×${muddyRecent}`}
                </Badge>
              </li>
            )}
          </ul>
        </div>
      )}
    </Card>
  );
});
