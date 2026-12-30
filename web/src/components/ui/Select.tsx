import type { SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Select({
  label,
  error,
  hint,
  id,
  className = '',
  children,
  ...props
}: SelectProps) {
  const selectId = id ?? props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-[13px] font-medium text-text-secondary">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`w-full appearance-none rounded-xl border bg-surface py-2.5 ps-3.5 pe-9 text-[15px] text-text focus:outline-none transition-colors disabled:opacity-50 ${
            error ? 'border-error focus:border-error' : 'border-border focus:border-primary'
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
          strokeWidth={1.75}
        />
      </div>
      {error ? (
        <p className="text-[12px] text-error">{error}</p>
      ) : hint ? (
        <p className="text-[12px] text-text-secondary">{hint}</p>
      ) : null}
    </div>
  );
}