'use client';

import { cn } from '@/lib/utils';

export type SegmentedOption<T extends string> = { value: T; label: string };

/**
 * Selector de pocas opciones (kit .seg): pastillas dentro de una pista clara; la elegida va en superficie.
 * Cada opción es un botón con aria-pressed. En el celular la pista se desplaza de lado si no cabe.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  disabled,
  busyValue,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Nombre del grupo para el lector (si no hay un texto visible que lo nombre). */
  label?: string;
  labelledBy?: string;
  disabled?: boolean;
  /** La opción que se está guardando: se marca como ocupada. */
  busyValue?: T | null;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={cn('inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-tint p-1 [scrollbar-width:none]', className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            aria-busy={busyValue === o.value || undefined}
            disabled={disabled}
            onClick={() => {
              if (!on) onChange(o.value);
            }}
            className={cn(
              'min-h-11 shrink-0 rounded-full px-4 text-base font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-(--t-fast) outline-none focus-visible:ring-2 focus-visible:ring-(--em) motion-reduce:transition-none',
              on ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,.14)]' : 'text-muted-foreground hover:text-ink',
              'disabled:cursor-not-allowed aria-busy:cursor-progress',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
