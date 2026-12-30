'use client';

import type { InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({
  label,
  error,
  hint,
  id,
  className = '',
  ...props
}: InputProps) {
  const inputId = id ?? props.name;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-medium text-text-secondary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-[15px] text-text placeholder:text-text-secondary focus:outline-none transition-colors ${
          error ? 'border-error focus:border-error' : 'border-border focus:border-primary'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-[12px] text-error">{error}</p>
      ) : hint ? (
        <p className="text-[12px] text-text-secondary">{hint}</p>
      ) : null}
    </div>
  );
}