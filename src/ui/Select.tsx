import { useId, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';
import { ChevronDownIcon } from './icons';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'onChange'
> {
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  hint?: string;
  error?: string;
}

export function Select<T extends string = string>({
  options,
  value,
  onChange,
  label,
  hint,
  error,
  disabled,
  id,
  className,
  ...rest
}: SelectProps<T>) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const helpId = error ? `${controlId}-error` : hint ? `${controlId}-hint` : undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={controlId} className="text-base font-medium text-fg">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={controlId}
          value={value}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={helpId}
          onChange={(e) => onChange(e.target.value as T)}
          className={cn(
            'w-full min-h-11 appearance-none rounded-md border bg-surface px-3.5 pr-10 py-2.5',
            'text-base text-fg cursor-pointer transition-colors duration-fast',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            error
              ? 'border-wrong focus-visible:ring-wrong'
              : 'border-border-strong hover:border-fg-muted',
          )}
          {...rest}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-fg-muted">
          <ChevronDownIcon size={18} />
        </span>
      </div>
      {error && (
        <p id={helpId} role="alert" className="text-ui-xs font-medium text-wrong-text">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={helpId} className="text-ui-xs text-fg-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
