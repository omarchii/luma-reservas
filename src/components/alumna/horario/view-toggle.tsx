'use client';

import { Rows3, Table2 } from 'lucide-react';
import type { ScheduleView } from '@/lib/alumna/preferencias';
import { cn } from '@/lib/utils';

const OPCIONES = [
  ['dia', 'Ver el día', Rows3],
  ['semana', 'Ver la semana', Table2],
] as const;

/** Día o Semana, solo con íconos (`.seg` de celular y `.pc-tabs.ti-iconos` de computadora). Lo elegido en arena. */
export function ViewToggle({ value, onChange, className }: { value: ScheduleView; onChange: (v: ScheduleView) => void; className?: string }) {
  return (
    <div role="group" aria-label="Cómo ver las clases" className={cn('inline-flex shrink-0 gap-0.5 rounded-full bg-(--a-card) p-1 lg:gap-1 lg:shadow-[inset_0_0_0_1px_rgb(44_44_44/0.08)]', className)}>
      {OPCIONES.map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={label}
          title={label}
          onClick={() => onChange(v)}
          className="grid size-10 place-items-center rounded-full text-(--a-txt2) outline-none transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-pressed:bg-(--a-sand) aria-pressed:text-ink motion-reduce:transition-none"
        >
          <Icon aria-hidden className="size-[18px]" strokeWidth={1.7} />
        </button>
      ))}
    </div>
  );
}
