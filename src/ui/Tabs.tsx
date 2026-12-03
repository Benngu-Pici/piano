import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem<T extends string = string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'pill' | 'underline';
  ariaLabel?: string;
  className?: string;
  fullWidth?: boolean;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  variant = 'pill',
  ariaLabel,
  className,
  fullWidth = false,
}: TabsProps<T>) {
  const baseId = useId();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabledIndices = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx !== -1);
    if (enabledIndices.length === 0) return;

    const currentPos = enabledIndices.indexOf(index);
    let nextIdx: number | undefined;

    if (event.key === 'ArrowRight') {
      nextIdx = enabledIndices[(currentPos + 1) % enabledIndices.length];
    } else if (event.key === 'ArrowLeft') {
      nextIdx = enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'Home') {
      nextIdx = enabledIndices[0];
    } else if (event.key === 'End') {
      nextIdx = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIdx !== undefined) {
      event.preventDefault();
      const targetItem = items[nextIdx];
      if (targetItem) {
        onChange(targetItem.value);
        buttonRefs.current[nextIdx]?.focus();
      }
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex max-w-full items-center overflow-x-auto',
        variant === 'pill'
          ? 'rounded-lg bg-surface-muted p-1 border border-border gap-1'
          : 'border-b border-border gap-1',
        fullWidth && 'w-full',
        className,
      )}
    >
      {items.map((item, index) => {
        const isSelected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            id={`${baseId}-tab-${item.value}`}
            role="tab"
            type="button"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium cursor-pointer select-none',
              'min-h-10 px-3.5 py-2 text-ui-sm transition-colors duration-fast',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-bg',
              'disabled:opacity-45 disabled:cursor-not-allowed',
              fullWidth && 'flex-1',
              variant === 'pill' &&
                (isSelected
                  ? 'rounded-md bg-surface text-fg shadow-sm border border-border'
                  : 'rounded-md text-fg-muted hover:text-fg border border-transparent'),
              variant === 'underline' &&
                (isSelected
                  ? 'text-primary-text border-b-2 border-primary -mb-px'
                  : 'text-fg-muted hover:text-fg border-b-2 border-transparent -mb-px'),
            )}
          >
            {item.icon && <span className="inline-flex shrink-0">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 font-mono text-ui-xs leading-none tabular-nums',
                  isSelected
                    ? 'bg-primary-soft text-primary-text'
                    : 'bg-surface-elevated text-fg-muted',
                )}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
