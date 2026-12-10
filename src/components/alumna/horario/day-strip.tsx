'use client';

import { useEffect, useRef, useState } from 'react';
import type { DayView } from '@/lib/alumna/horario';
import { cn } from '@/lib/utils';

/**
 * La tira de días (`.dias` del diseño). El elegido en carbón, que pasa por tierra al tocarlo; un puntito si ese día
 * tiene clase suya. En celular se queda arriba al bajar. Enseña 6; desde 600 px (D-58, tableta y computadora) 7, y 7 y
 * medio si hay más de 7 días.
 */
export function DayStrip({ days, selected, onSelect, apagados }: { days: DayView[]; selected: string; onSelect: (date: string) => void; /** Días en que la coach elegida no da clase. */ apagados?: Set<string> }) {
  // El destello de «a-elige» es solo al tocar: no al cargar ni al volver de Semana a Día.
  const [tocado, setTocado] = useState<string | null>(null);
  // El día elegido se trae a la vista al abrir y al cambiar.
  // Solo se mueve la tira (no la ventana) y solo si se desliza.
  const tira = useRef<HTMLDivElement>(null);
  const elegido = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = tira.current;
    const el = elegido.current;
    if (!t || !el || t.scrollWidth <= t.clientWidth) return;
    // Sin `offsetLeft`: en computadora (`lg:static`) se mide desde otro ancestro.
    t.scrollTo({ left: t.scrollLeft + el.getBoundingClientRect().left - t.getBoundingClientRect().left - parseFloat(getComputedStyle(t).paddingLeft) });
  }, [selected]);
  return (
    <div
      ref={tira}
      role="group"
      aria-label="Días"
      className="sticky top-0 z-10 -mx-5 flex snap-x snap-proximity scroll-px-5 gap-2 lg:scroll-px-0 overflow-x-auto bg-background px-5 py-2 [scrollbar-width:none] lg:static lg:-m-1 lg:p-1 [&::-webkit-scrollbar]:hidden"
    >
      {days.map((d) => {
        const on = d.date === selected;
        const sin = apagados?.has(d.date) ?? false;
        return (
          <button
            key={d.date}
            ref={on ? elegido : undefined}
            type="button"
            aria-pressed={on}
            // El nombre lleva el texto que se ve («HOY 1», «MAR 2»): WCAG 2.5.3.
            aria-label={`${d.short}, ${d.tag === 'HOY' ? d.title.replace(/^Hoy, /, '') : d.title.toLowerCase()}${d.mine ? ', tienes clase' : ''}${sin ? ', sin clases de esta coach' : ''}`}
            onClick={() => {
              setTocado(d.date);
              onSelect(d.date);
            }}
            className={cn(
              'relative flex min-h-16 shrink-0 grow-0 basis-[calc((100%-40px)/6)] snap-start min-[600px]:basis-[calc((100%-48px)/7)]',
              days.length > 7 && 'min-[600px]:basis-[calc((100%-56px)/7.5)]',
              'flex-col items-center gap-0.5 rounded-full bg-(--a-card) pt-2.5 pb-3 outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
              on && 'bg-ink text-background',
              on && tocado === d.date && 'a-elige',
              sin && 'opacity-40',
            )}
          >
            <i className={cn('text-[11px] leading-normal font-semibold tracking-[.08em] not-italic', on ? 'opacity-85' : 'text-(--a-txt2)')}>{d.tag}</i>
            <b className="font-heading text-xl leading-[1.1] font-normal">{d.day}</b>
            {d.mine ? <u aria-hidden className={cn('absolute bottom-[5px] size-[5px] rounded-full', on ? 'bg-background' : 'bg-em')} /> : null}
          </button>
        );
      })}
    </div>
  );
}
