'use client';

import { useEffect, useRef, useState } from 'react';
import { POCO_TIEMPO, relojTexto, relojVoz } from '@/lib/alumna/espera-textos';
import { cn } from '@/lib/utils';

/**
 * La hora del servidor, cada segundo (lectura 23): la diferencia con el reloj del aparato se toma una vez cada vez que
 * llega un `ahora` nuevo (no al volver a correr: un `ahora` de la primera carga ya es viejo). Solo corre mientras
 * `activo`, es decir, mientras hay algo a la vista. Lo llama quien contiene la ventana o el renglón.
 */
export function useHoraServidor(ahora: string, activo = true): number {
  const [t, setT] = useState(() => Date.parse(ahora));
  const diferencia = useRef(0);
  useEffect(() => {
    diferencia.current = Date.parse(ahora) - Date.now();
  }, [ahora]);
  useEffect(() => {
    if (!activo) return;
    const tic = () => setT(Date.now() + diferencia.current);
    // Al volver a la vista, la hora de ahora enseguida; después, cada segundo.
    const primero = setTimeout(tic, 0);
    const id = setInterval(tic, 1000);
    return () => {
      clearTimeout(primero);
      clearInterval(id);
    };
  }, [activo]);
  return t;
}

/** El reloj grande (`reloj3('blanco')`): el aro es lo que queda del tiempo que se le dio a esta oferta. 148 px. */
export function Reloj({ seg, total }: { seg: number; total: number }) {
  const poco = seg <= POCO_TIEMPO;
  const parte = total > 0 ? Math.min(1, seg / total) : 0;
  return (
    <span role="timer" aria-label={`Te quedan ${relojVoz(seg)} para tomarlo`} className="relative grid size-[148px] shrink-0 place-items-center rounded-full bg-(--a-card) shadow-[0_8px_28px_rgb(178_102_90/0.14),0_0_0_1px_rgb(44_44_44/0.05)]">
      <svg viewBox="0 0 104 104" aria-hidden className="absolute inset-[10px] size-[calc(100%-20px)]">
        <circle cx="52" cy="52" r="46" fill="none" strokeWidth="4.5" className="stroke-ink/12" />
        <circle
          cx="52"
          cy="52"
          r="46"
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={`${(289 * parte).toFixed(1)} 289`}
          transform="rotate(-90 52 52)"
          className={cn('transition-[stroke-dasharray] duration-1000 ease-linear motion-reduce:transition-none', poco ? 'stroke-em' : 'stroke-ink')}
        />
      </svg>
      <span aria-hidden className="relative flex flex-col items-center leading-none">
        {/* 36 px como el dibujo («26:41»); con 100 minutos o más (la regla llega a 240) el número es más largo y baja a 24
            para caber dentro del aro (unos 105 px por dentro). */}
        <b className={cn('font-heading leading-none font-normal tabular-nums', seg >= 6000 ? 'text-[24px]' : 'text-[36px]', poco && 'text-em')}>{relojTexto(seg)}</b>
        <i className="mt-[5px] text-[11px] font-semibold tracking-[.14em] text-(--a-txt2) uppercase not-italic">min</i>
      </span>
    </span>
  );
}
