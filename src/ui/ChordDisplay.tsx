import { strings } from '@/content';
import { Badge } from './Badge';
import { cn } from './cn';

export type ChordDisplayStatus = 'idle' | 'correct' | 'wrong' | 'hint';

export interface ChordDisplayProps {
  /** Tên hợp âm đã định dạng ký hiệu ♭ / ♯ sẵn từ engine (ví dụ: "E♭", "F♯m7", "Cmaj7"). */
  symbol: string;
  inversionLabel?: string;
  degreeLabel?: string;
  status?: ChordDisplayStatus;
  className?: string;
}

const CONTAINER_STATUS: Record<ChordDisplayStatus, string> = {
  idle: 'bg-surface border-border',
  correct: 'bg-correct-soft border-correct-border',
  wrong: 'bg-wrong-soft border-wrong-border',
  hint: 'bg-hint-soft border-hint-border',
};

const SYMBOL_STATUS: Record<ChordDisplayStatus, string> = {
  idle: 'text-fg',
  correct: 'text-correct-text',
  wrong: 'text-wrong-text',
  hint: 'text-hint-text',
};

const STATUS_META: Record<
  Exclude<ChordDisplayStatus, 'idle'>,
  { variant: 'correct' | 'wrong' | 'hint'; label: string }
> = {
  correct: { variant: 'correct', label: strings.status.correct },
  wrong: { variant: 'wrong', label: strings.status.wrong },
  hint: { variant: 'hint', label: strings.status.hint },
};

export function ChordDisplay({
  symbol,
  inversionLabel,
  degreeLabel,
  status = 'idle',
  className,
}: ChordDisplayProps) {
  const statusMeta = status === 'idle' ? null : STATUS_META[status];

  return (
    <section
      aria-label={`${strings.chord.targetLabel}: ${symbol}`}
      aria-live="polite"
      data-status={status}
      className={cn(
        'chord-display-shell relative flex flex-col items-center justify-center overflow-hidden rounded-xl border px-6 py-8 sm:px-10 sm:py-10 text-center',
        'transition-colors duration-fast shadow-sm',
        CONTAINER_STATUS[status],
        className,
      )}
    >
      {/* Vùng trạng thái cố định chiều cao để không gây nhảy layout khi phản hồi đúng/sai */}
      <div className="mb-3 flex min-h-8 items-center justify-center">
        {statusMeta ? (
          <Badge variant={statusMeta.variant} size="md" withStatusIcon>
            {statusMeta.label}
          </Badge>
        ) : (
          <span className="text-ui-xs font-mono uppercase tracking-widest text-fg-muted">
            {strings.chord.targetLabel}
          </span>
        )}
      </div>

      {/* Tên hợp âm cỡ Display ≥ 96px trên desktop */}
      <div
        className={cn(
          'chord-display-text font-display text-display font-extrabold tracking-tight leading-none select-none',
          'transition-colors duration-instant',
          SYMBOL_STATUS[status],
        )}
      >
        {symbol}
      </div>

      {/* Dòng phụ: thế đảo & bậc của tone (≥ 28px trên desktop) */}
      {(inversionLabel || degreeLabel) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-subtitle font-medium text-fg-muted">
          {inversionLabel && <span className="text-fg font-semibold">{inversionLabel}</span>}
          {inversionLabel && degreeLabel && (
            <span aria-hidden="true" className="text-fg-subtle">
              ·
            </span>
          )}
          {degreeLabel && <span>{degreeLabel}</span>}
        </div>
      )}
    </section>
  );
}
