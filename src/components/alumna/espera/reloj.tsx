'use client';

import { useEffect, useRef, useState } from 'react';
import { POCO_TIEMPO, RELOJ_LARGO, relojTexto, relojVozFrase } from '@/lib/alumna/espera-textos';
import { cn } from '@/lib/utils';

/**
 * La diferencia con el reloj del aparato, una por cada `ahora` que llega del servidor, tomada la primera vez que se ve. Vive
 * fuera de la pieza: al regresar con «atrás», Next pinta la página con lo que guardó (el mismo `ahora`, ya viejo) y la pieza
 * se monta de nuevo; si la diferencia se calculara otra vez, el reloj creería que sigue en la hora de la primera carga. Se
 * guardan las últimas 50.
 */
const diferencias = new Map<string, number>();
function diferenciaDe(ahora: string, ya = Date.now()): number {
  let d = diferencias.get(ahora);
  if (d === undefined) {
    d = Date.parse(ahora) - ya;
    diferencias.set(ahora, d);
    if (diferencias.size > 50) diferencias.delete(diferencias.keys().next().value!);
  }
  return d;
}

/**
 * La hora del servidor, cada segundo (lectura 23), con la diferencia de `diferenciaDe` (no la de cuando vuelve a correr ni
 * la de cuando se vuelve a montar: un `ahora` de la primera carga ya es viejo). Solo corre mientras `activo`, es decir,
 * mientras hay algo a la vista. Lo llama quien contiene la ventana o el renglón.
 */
export function useHoraServidor(ahora: string, activo = true): number {
  // En el servidor y al hidratar (la primera vez que se ve ese `ahora`) da justo `ahora`: las dos pinturas coinciden.
  const [t, setT] = useState(() => {
    if (typeof window === 'undefined') return Date.parse(ahora);
    const ya = Date.now();
    return ya + diferenciaDe(ahora, ya);
  });
  const diferencia = useRef(0);
  useEffect(() => {
    diferencia.current = diferenciaDe(ahora);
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
  const largo = seg >= RELOJ_LARGO;
  return (
    <span role="timer" aria-label={relojVozFrase(seg)} className="relative grid size-[148px] shrink-0 place-items-center rounded-full bg-(--a-card) shadow-[0_8px_28px_rgb(178_102_90/0.14),0_0_0_1px_rgb(44_44_44/0.05)]">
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
        {/* 36 px como el dibujo («26:41»). Con 100 minutos o más (G25, `.rj-largo` de mas-2e.css:35-36) dice «3 h 56 min» en
            un renglón a 18 px (mide unos 97 px; el aro deja unos 107 por dentro) y se va la palabra «min» de abajo. */}
        <b className={cn('font-heading leading-none font-normal tabular-nums', largo ? 'text-[18px] whitespace-nowrap' : 'text-[36px]', poco && 'text-em')}>{relojTexto(seg)}</b>
        {largo ? null : <i className="mt-[5px] text-[11px] font-semibold tracking-[.14em] text-(--a-txt2) uppercase not-italic">min</i>}
      </span>
    </span>
  );
}
