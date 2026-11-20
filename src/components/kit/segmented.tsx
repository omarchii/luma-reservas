'use client';

import { useRef } from 'react';
import { cn } from '@/lib/utils';

export type SegmentedOption<T extends string> = { value: T; label: string };

/**
 * Selector de pocas opciones (kit .seg): pastillas dentro de una pista clara; la elegida va en superficie.
 * Es un grupo de opciones (radiogroup): Tab entra a la elegida y las flechas cambian de opción
 * (o solo mueven el foco, con selectOnFocus={false}; Espacio o Enter eligen).
 * En el celular la pista se desplaza de lado si no cabe.
 *
 * `disabled` no apaga los botones: los marca con aria-disabled e ignora los toques, así el foco no se pierde
 * mientras se guarda.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  describedBy,
  disabled = false,
  busyValue,
  selectOnFocus = true,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  /** null: ninguna elegida todavía. */
  value: T | null;
  onChange: (value: T) => void;
  /** Nombre del grupo para el lector (si no hay un texto visible que lo nombre). */
  label?: string;
  labelledBy?: string;
  /** Id del texto que describe el grupo (por ejemplo, un mensaje de error). */
  describedBy?: string;
  disabled?: boolean;
  /** La opción que se está guardando: se marca como ocupada. */
  busyValue?: T | null;
  /**
   * true (por omisión): las flechas mueven y eligen, como un grupo de opciones normal.
   * false: las flechas solo mueven el foco y Espacio o Enter eligen. Para lo que se guarda solo
   * (por ejemplo el rol), así no se guardan las opciones por las que solo se pasó.
   */
  selectOnFocus?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = options.findIndex((o) => o.value === value);
  // Sin elegida, la primera recibe el Tab.
  const tabStop = current >= 0 ? current : 0;

  function pick(i: number) {
    if (disabled) return;
    const o = options[i];
    if (o.value !== value) onChange(o.value);
  }

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const last = options.length - 1;
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i === last ? 0 : i + 1)
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (to === null) return;
    e.preventDefault();
    if (disabled) return; // mientras guarda, el foco se queda donde está
    refs.current[to]?.focus();
    if (selectOnFocus) pick(to);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      className={cn('inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-tint p-1 [scrollbar-width:none]', className)}
    >
      {options.map((o, i) => {
        const on = i === current;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-disabled={disabled || undefined}
            aria-busy={busyValue === o.value || undefined}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => pick(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'min-h-11 shrink-0 rounded-full px-4 text-base font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-(--t-fast) outline-none focus-visible:ring-2 focus-visible:ring-(--em) motion-reduce:transition-none',
              on ? 'bg-surface text-ink shadow-[0_1px_3px_rgba(0,0,0,.14)]' : 'text-muted-foreground hover:text-ink',
              'aria-disabled:cursor-not-allowed aria-busy:cursor-progress',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
