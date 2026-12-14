'use client';

import type { ScheduleView } from '@/lib/alumna/preferencias';
import { cn } from '@/lib/utils';

/**
 * Los trazos del diseño (`IC` de pantallas.js). Día: tres renglones en celular (`lista`) y dos tarjetas en
 * computadora (`tarjetas`). Semana: el cuadro con su cabecera (`semana`).
 */
const OPCIONES = [
  ['dia', 'Ver el día', { cel: 'M4 7h16M4 12h16M4 17h16', compu: 'M4 5h16v6H4zM4 14h16v5H4z' }],
  ['semana', 'Ver la semana', { cel: 'M4 6h16v13H4zM4 10.5h16M9.3 10.5V19M14.7 10.5V19', compu: null }],
] as const;

/** Día o Semana, solo con íconos (`.seg` de celular y `.pc-tabs.ti-iconos` de computadora). Lo elegido en arena. */
export function ViewToggle({
  value,
  onChange,
  className,
  'data-apaga-con-aviso': apaga,
}: {
  value: ScheduleView;
  onChange: (v: ScheduleView) => void;
  className?: string;
  /** Lo que lo apaga mientras está un aviso encima (alumna.css). */
  'data-apaga-con-aviso'?: string;
}) {
  return (
    <div role="group" aria-label="Cómo ver las clases" data-apaga-con-aviso={apaga} className={cn('inline-flex shrink-0 gap-0.5 rounded-full bg-(--a-card) p-1 lg:gap-1 lg:shadow-[inset_0_0_0_1px_rgb(44_44_44/0.08)]', className)}>
      {OPCIONES.map(([v, label, d]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={label}
          title={label}
          onClick={() => onChange(v)}
          className="grid size-10 place-items-center rounded-full text-(--a-txt2) outline-none transition-colors duration-300 hover:text-ink focus-visible:ring-2 focus-visible:ring-ink aria-pressed:bg-(--a-sand) aria-pressed:text-ink motion-reduce:transition-none"
        >
          <svg viewBox="0 0 24 24" aria-hidden focusable="false" className="size-[1.125rem] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2] lg:[stroke-width:1.7]">
            <path d={d.cel} className={d.compu ? 'lg:hidden' : undefined} />
            {d.compu ? <path d={d.compu} className="hidden lg:block" /> : null}
          </svg>
        </button>
      ))}
    </div>
  );
}
