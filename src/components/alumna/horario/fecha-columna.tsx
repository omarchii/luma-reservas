'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { ET } from '@/components/alumna/et';
import { DOW, MESES } from '@/lib/alumna/fechas';
import type { DayParts } from '@/lib/alumna/horario';
import { weekdayOf } from '@/lib/booking/time';
import { capitalizar } from '@/lib/text';
import { cn } from '@/lib/utils';

/** «Mié 16 de diciembre»: el día en tres letras. Hoy no tiene forma corta (null): «Hoy · miércoles 16» ya es corta. */
export function fechaCorta(day: Pick<DayParts, 'date' | 'tag' | 'day'>): string | null {
  if (day.tag === 'HOY') return null;
  const dow = DOW[weekdayOf(day.date)].toLowerCase();
  return `${capitalizar(dow)} ${day.day} de ${MESES[Number(day.date.slice(5, 7)) - 1]}`;
}

/**
 * La fecha de la clase en la columna de computadora («Tu reserva», «Tu nueva clase»; 4c, quinta página, grupo 21,
 * `h-fec-*`): completa si cabe en un renglón; si no, con el día corto («Mié 16 de diciembre»), en un renglón sin partir.
 * Se mide el texto completo, no un ancho fijo (en Linux las letras salen más anchas). Quien la contiene le da todo su
 * ancho (`flex-1`): si midiera lo que mide su texto, al pasar a la corta ya nunca cabría la completa.
 */
export function FechaColumna({ day }: { day: DayParts }) {
  const corta = fechaCorta(day);
  const caja = useRef<HTMLSpanElement>(null);
  const medida = useRef<HTMLSpanElement>(null);
  const [cabe, setCabe] = useState(true);
  useLayoutEffect(() => {
    const c = caja.current;
    const m = medida.current;
    if (!corta || !c || !m) return;
    // Las dos en px de pantalla (`clientWidth` va sin el zoom del monitor grande, crítica 1, PC3).
    const medir = () => setCabe(m.getBoundingClientRect().width <= c.getBoundingClientRect().width + 0.5);
    medir();
    const mira = new ResizeObserver(medir);
    mira.observe(c);
    mira.observe(m);
    return () => mira.disconnect();
  }, [corta]);
  return (
    <span ref={caja} className={cn(ET, corta && 'relative whitespace-nowrap')}>
      {corta && !cabe ? corta : day.eyebrow}
      {/* La completa, para medirla: sin ancho y recortada (no ensancha nada), su texto mide lo suyo. */}
      {corta ? (
        <span aria-hidden className="pointer-events-none invisible absolute top-0 left-0 h-0 w-0 overflow-hidden">
          <span ref={medida} className="inline-block whitespace-nowrap">
            {day.eyebrow}
          </span>
        </span>
      ) : null}
    </span>
  );
}
