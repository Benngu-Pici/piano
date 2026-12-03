import type { ReactNode } from 'react';
import { cn } from './cn';

export type StatTileTone = 'neutral' | 'correct' | 'wrong' | 'hint' | 'primary';

export interface StatTileProps {
  label: string;
  value: string | number;
  unit?: string;
  delta?: string;
  tone?: StatTileTone;
  hint?: string;
  icon?: ReactNode;
  className?: string;
}

const VALUE_TONE: Record<StatTileTone, string> = {
  neutral: 'text-fg',
  primary: 'text-primary-text',
  correct: 'text-correct-text',
  wrong: 'text-wrong-text',
  hint: 'text-hint-text',
};

export function StatTile({
  label,
  value,
  unit,
  delta,
  tone = 'neutral',
  hint,
  icon,
  className,
}: StatTileProps) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-lg border border-border bg-surface p-5 shadow-sm',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-ui-sm font-medium text-fg-muted">{label}</span>
        {icon && <span className="text-fg-muted">{icon}</span>}
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span
          className={cn(
            'font-display text-3xl font-bold tracking-tight tabular-nums leading-none',
            VALUE_TONE[tone],
          )}
        >
          {value}
        </span>
        {unit && <span className="font-mono text-ui-sm text-fg-muted">{unit}</span>}
      </div>
      {(delta || hint) && (
        <div className="mt-2 flex items-center gap-2 text-ui-xs text-fg-muted">
          {delta && <span className={cn('font-medium', VALUE_TONE[tone])}>{delta}</span>}
          {hint && <span>{hint}</span>}
        </div>
      )}
    </div>
  );
}
