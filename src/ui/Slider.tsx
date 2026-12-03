import { useId } from 'react';
import { cn } from './cn';

export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  label?: string;
  valueLabel?: string;
  unit?: string;
  hint?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
  valueLabel,
  unit,
  hint,
  disabled = false,
  id,
  className,
}: SliderProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;

  const formattedValue = valueLabel ?? (unit ? `${value} ${unit}` : String(value));

  return (
    <div className={cn('flex flex-col gap-2', disabled && 'opacity-50', className)}>
      {(label || formattedValue) && (
        <div className="flex items-baseline justify-between gap-3">
          {label && (
            <label htmlFor={controlId} className="text-base font-medium text-fg">
              {label}
            </label>
          )}
          <span className="font-mono text-ui-sm font-semibold text-primary-text tabular-nums">
            {formattedValue}
          </span>
        </div>
      )}
      <input
        id={controlId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-describedby={hintId}
        onChange={(e) => onChange(Number(e.target.value))}
        className="pe-slider w-full h-7 disabled:cursor-not-allowed"
      />
      {hint && (
        <p id={hintId} className="text-ui-xs text-fg-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
