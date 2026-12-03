import { strings } from '@/content';
import { cn } from './cn';

export interface ShortcutItem {
  keys: string | readonly string[];
  label: string;
}

export interface KeyboardShortcutHintProps {
  items: readonly ShortcutItem[];
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function KeyboardShortcutHint({
  items,
  compact = false,
  className,
  ariaLabel = strings.shortcuts.regionLabel,
}: KeyboardShortcutHintProps) {
  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-surface/90 text-fg-muted',
        compact ? 'px-3 py-1.5 text-ui-xs' : 'px-4 py-2.5 text-ui-sm',
        className,
      )}
    >
      {items.map((item) => {
        const keyList = Array.isArray(item.keys) ? item.keys : [item.keys];
        return (
          <span
            key={`${keyList.join('+')}-${item.label}`}
            className="inline-flex items-center gap-1.5"
          >
            <span className="inline-flex items-center gap-1">
              {keyList.map((keyLabel) => (
                <kbd
                  key={keyLabel}
                  className={cn(
                    'inline-flex items-center justify-center rounded border border-border-strong bg-surface-elevated font-mono font-semibold text-fg shadow-sm',
                    compact
                      ? 'min-w-6 px-1.5 py-0.5 text-ui-xs leading-none'
                      : 'min-w-7 px-2 py-0.5 text-ui-xs leading-none',
                  )}
                >
                  {keyLabel}
                </kbd>
              ))}
            </span>
            <span className="text-fg-muted">{item.label}</span>
          </span>
        );
      })}
    </div>
  );
}
