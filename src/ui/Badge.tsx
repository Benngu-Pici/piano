import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { CheckIcon, CrossIcon, LightbulbIcon, MusicPulseIcon } from './icons';

export type BadgeVariant = 'neutral' | 'primary' | 'correct' | 'wrong' | 'hint' | 'active';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: ReactNode;
  /** Tự động gắn icon ngữ nghĩa cho correct/wrong/hint/active để không chỉ dựa vào màu. */
  withStatusIcon?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-surface-muted text-fg-muted border-border',
  primary: 'bg-primary-soft text-primary-text border-primary-border',
  correct: 'bg-correct-soft text-correct-text border-correct-border',
  wrong: 'bg-wrong-soft text-wrong-text border-wrong-border',
  hint: 'bg-hint-soft text-hint-text border-hint-border',
  active: 'bg-active-soft text-active-text border-active-border',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2.5 py-0.5 text-ui-xs gap-1',
  md: 'px-3 py-1 text-ui-sm gap-1.5',
};

function getDefaultStatusIcon(variant: BadgeVariant, size: BadgeSize): ReactNode {
  const iconSize = size === 'sm' ? 13 : 15;
  switch (variant) {
    case 'correct':
      return <CheckIcon size={iconSize} />;
    case 'wrong':
      return <CrossIcon size={iconSize} />;
    case 'hint':
      return <LightbulbIcon size={iconSize} />;
    case 'active':
      return <MusicPulseIcon size={iconSize} />;
    default:
      return null;
  }
}

export function Badge({
  variant = 'neutral',
  size = 'md',
  icon,
  withStatusIcon = false,
  className,
  children,
  ...rest
}: BadgeProps) {
  const resolvedIcon = icon ?? (withStatusIcon ? getDefaultStatusIcon(variant, size) : null);

  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full border font-medium leading-tight',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {resolvedIcon && <span className="inline-flex shrink-0">{resolvedIcon}</span>}
      <span>{children}</span>
    </span>
  );
}
