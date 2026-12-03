import { strings, t } from '@/content';
import { cn } from './cn';

export type ProgressRingTone = 'primary' | 'correct' | 'wrong' | 'hint' | 'active';

export interface ProgressRingProps {
  /** Giá trị phần trăm từ 0 đến 100. */
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: ProgressRingTone;
  label?: string;
  sublabel?: string;
  ariaLabel?: string;
  className?: string;
}

const TONE_STROKE: Record<ProgressRingTone, string> = {
  primary: 'stroke-primary',
  correct: 'stroke-correct',
  wrong: 'stroke-wrong',
  hint: 'stroke-hint',
  active: 'stroke-active',
};

export function ProgressRing({
  value,
  size = 96,
  strokeWidth = 8,
  tone = 'primary',
  label,
  sublabel,
  ariaLabel,
  className,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const defaultPercentLabel = t(strings.common.percent, { n: Math.round(clamped) });

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel ?? label ?? defaultPercentLabel}
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--pe-surface-muted)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn('transition-[stroke-dashoffset] duration-normal', TONE_STROKE[tone])}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="font-mono text-lg font-bold text-fg leading-none tabular-nums">
          {label ?? defaultPercentLabel}
        </span>
        {sublabel && (
          <span className="mt-1 text-ui-xs text-fg-muted leading-none">{sublabel}</span>
        )}
      </div>
    </div>
  );
}
