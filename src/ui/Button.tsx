import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'correct';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  shortcut?: string;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-fg border border-transparent hover:bg-primary-hover shadow-sm',
  secondary:
    'bg-surface-elevated text-fg border border-border hover:border-border-strong hover:bg-surface-muted',
  outline:
    'bg-transparent text-fg border border-border-strong hover:bg-surface-elevated',
  ghost:
    'bg-transparent text-fg-muted border border-transparent hover:text-fg hover:bg-surface-elevated',
  danger:
    'bg-wrong text-wrong-fg border border-transparent hover:opacity-90 shadow-sm',
  correct:
    'bg-correct text-correct-fg border border-transparent hover:opacity-90 shadow-sm',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3.5 py-2 text-ui-sm gap-2 rounded-md',
  md: 'min-h-11 px-4.5 py-2.5 text-base gap-2 rounded-md',
  lg: 'min-h-13 px-6 py-3 text-body gap-2.5 rounded-lg',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leftIcon,
    rightIcon,
    shortcut,
    fullWidth = false,
    className,
    disabled,
    type = 'button',
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center font-medium select-none cursor-pointer',
        'transition-colors duration-fast',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
        'disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
      <span>{children}</span>
      {shortcut && (
        <kbd
          className={cn(
            'ml-1 hidden sm:inline-flex items-center rounded px-1.5 py-0.5 font-mono text-ui-xs leading-none',
            variant === 'primary' || variant === 'danger' || variant === 'correct'
              ? 'bg-black/20 text-current border border-white/20'
              : 'bg-surface-muted text-fg-muted border border-border',
          )}
        >
          {shortcut}
        </kbd>
      )}
      {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
});
