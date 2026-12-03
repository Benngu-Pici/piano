import { useId } from 'react';
import { cn } from './cn';

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  id?: string;
  className?: string;
  ariaLabel?: string;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  size = 'md',
  id,
  className,
  ariaLabel,
}: ToggleProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const descId = description ? `${controlId}-desc` : undefined;

  const trackSize = size === 'sm' ? 'h-6 w-11' : 'h-7 w-12';
  const thumbSize = size === 'sm' ? 'h-4.5 w-4.5' : 'h-5.5 w-5.5';
  const thumbTranslate =
    size === 'sm'
      ? checked
        ? 'translate-x-5'
        : 'translate-x-0.5'
      : checked
        ? 'translate-x-5.5'
        : 'translate-x-0.5';

  return (
    <div className={cn('inline-flex items-center justify-between gap-3', className)}>
      {(label || description) && (
        <label
          htmlFor={controlId}
          className={cn('flex flex-col select-none', disabled ? 'opacity-50' : 'cursor-pointer')}
        >
          {label && <span className="text-base font-medium text-fg leading-snug">{label}</span>}
          {description && (
            <span id={descId} className="text-ui-sm text-fg-muted leading-snug mt-0.5">
              {description}
            </span>
          )}
        </label>
      )}
      <button
        id={controlId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={!label ? ariaLabel : undefined}
        aria-describedby={descId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-fast cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
          'disabled:opacity-45 disabled:cursor-not-allowed',
          trackSize,
          checked ? 'bg-primary border-primary' : 'bg-surface-muted border-border-strong',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none inline-block rounded-full bg-white shadow-sm transition-transform duration-fast',
            thumbSize,
            thumbTranslate,
          )}
        />
      </button>
    </div>
  );
}
