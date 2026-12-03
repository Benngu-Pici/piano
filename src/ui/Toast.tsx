import type { ReactNode } from 'react';
import { strings } from '@/content';
import { cn } from './cn';
import { CheckIcon, CrossIcon, InfoIcon, LightbulbIcon, MusicPulseIcon } from './icons';

export type ToastVariant = 'neutral' | 'correct' | 'wrong' | 'hint' | 'active';

export interface ToastProps {
  variant?: ToastVariant;
  title: string;
  description?: string;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  neutral: 'bg-surface-elevated border-border-strong text-fg',
  correct: 'bg-correct-soft border-correct-border text-fg',
  wrong: 'bg-wrong-soft border-wrong-border text-fg',
  hint: 'bg-hint-soft border-hint-border text-fg',
  active: 'bg-active-soft border-active-border text-fg',
};

const ICON_TONE: Record<ToastVariant, string> = {
  neutral: 'text-fg-muted',
  correct: 'text-correct-text',
  wrong: 'text-wrong-text',
  hint: 'text-hint-text',
  active: 'text-active-text',
};

function renderToastIcon(variant: ToastVariant) {
  switch (variant) {
    case 'correct':
      return <CheckIcon size={20} />;
    case 'wrong':
      return <CrossIcon size={20} />;
    case 'hint':
      return <LightbulbIcon size={20} />;
    case 'active':
      return <MusicPulseIcon size={20} />;
    default:
      return <InfoIcon size={20} />;
  }
}

export function Toast({
  variant = 'neutral',
  title,
  description,
  action,
  onDismiss,
  dismissLabel = strings.a11y.dismissToast,
  className,
}: ToastProps) {
  const isUrgent = variant === 'wrong';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      className={cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3.5 shadow-md transition-opacity duration-fast',
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      <span className={cn('mt-0.5 inline-flex shrink-0', ICON_TONE[variant])}>
        {renderToastIcon(variant)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold text-fg leading-snug">{title}</p>
        {description && (
          <p className="mt-0.5 text-ui-sm text-fg-muted leading-snug">{description}</p>
        )}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className={cn(
            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-muted cursor-pointer',
            'hover:bg-surface/60 hover:text-fg transition-colors duration-fast',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        >
          <CrossIcon size={16} />
        </button>
      )}
    </div>
  );
}
