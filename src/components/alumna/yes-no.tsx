'use client';

import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  question: string;
  icon?: LucideIcon;
  /** null = todavía no contesta (nacen sin marcar). */
  value: boolean | null;
  onChange: (value: boolean) => void;
  /**
   * Tocó «Continuar» sin contestar (`.pv-q.gh-falta` de la 4c): «No» y «Sí» con línea de 1 px en tierra más su aro de 1 px,
   * como la casilla sin marcar. El aviso va fuera, bajo el renglón (`errorId`).
   */
  invalid?: boolean;
  errorId?: string;
};

/**
 * Una pregunta con «No / Sí» en el mismo renglón (Conócete: `.pv-qr` y `.opc2.mini` de linea.css). Si la pieza mide
 * menos de 310 px (Tu salud a 360), la pregunta va arriba y «No / Sí» abajo, al centro (D-60). Lo elegido va en
 * carbón y, al tocarlo, pasa por tierra (`.a-elige`).
 */
export function AYesNo({ id, question, icon: Icon, value, onChange, invalid, errorId }: Props) {
  // Solo lo que se acaba de tocar pasa por tierra; lo que ya venía elegido no.
  const [touched, setTouched] = useState<boolean | null>(null);
  return (
    <div className="@container">
      <div className="flex flex-col items-center gap-2.5 @min-[310px]:flex-row @min-[310px]:justify-between @min-[310px]:gap-3">
        <p id={id} className="flex min-w-0 items-center gap-2.5 self-stretch text-(length:--a-l-txt) leading-normal font-medium text-balance text-ink @min-[310px]:self-auto">
          {Icon ? (
            <span aria-hidden className="grid size-5 shrink-0 place-items-center text-em">
              <Icon className="size-[17px]" strokeWidth={1.6} />
            </span>
          ) : null}
          {question}
        </p>
        <div role="group" aria-labelledby={id} aria-describedby={invalid ? errorId : undefined} className="flex shrink-0 gap-2">
          {(
            [
              [false, 'No'],
              [true, 'Sí'],
            ] as const
          ).map(([option, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={value === option}
              onClick={() => {
                setTouched(option);
                onChange(option);
              }}
              className={cn(
                'min-h-11 min-w-[60px] rounded-full border border-ink px-[18px] text-sm font-medium text-ink outline-none transition-[background-color,border-color,color] duration-300',
                'active:border-em active:bg-em active:text-background focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
                'aria-pressed:bg-ink aria-pressed:text-background',
                value === option && touched === option && 'a-elige',
                invalid && value !== option && 'border-em shadow-[0_0_0_1px_var(--em)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
