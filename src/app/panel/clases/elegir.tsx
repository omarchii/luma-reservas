'use client';

/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { motion, useReducedMotion } from 'motion/react';
import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { moverEn } from '@/components/kit/pista';
import type { CoachView } from '@/lib/alumna/horario';
import { timeLabel } from '@/lib/booking/time';
import { CURVA_UI } from '@/lib/curva';
import { porRenglon } from '@/lib/panel/clases/agregar';
import { cn } from '@/lib/utils';

/*
 * Lo que comparten las hojas de Clases que eligen entre muchas opciones (bloque 6, `abrir6`; bloque 1, `mover`): las
 * horas en pastillas, las coaches con su foto y el título chico de cada parte. Son más de cinco opciones: no van en la
 * pista (spec 3, «No parte en dos renglones»), van en rejilla. Lo usan B7, B8 y B11.
 */

export type TeclasDeRejilla = { ref: (el: HTMLButtonElement | null) => void; tabIndex: number; onKeyDown: (e: KeyboardEvent) => void };

/** Un solo lugar para Tab (la elegida o la primera que se puede) y las flechas pasan a la siguiente que se puede, eligiéndola (como la pista, 4.2). `quieto`: mientras guarda, las flechas no mueven nada y el foco se queda donde está. */
export function useRejilla<T extends string>(opciones: readonly { value: T; libre: boolean }[], elegida: T | null, elegir: (v: T) => void, quieto = false) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const libres = opciones.flatMap((o, i) => (o.libre ? [i] : []));
  const actual = opciones.findIndex((o) => o.libre && o.value === elegida);
  const parada = actual >= 0 ? actual : (libres[0] ?? -1);
  return (i: number): TeclasDeRejilla => ({
    ref: (el) => {
      refs.current[i] = el;
    },
    tabIndex: i === parada ? 0 : -1,
    onKeyDown: (e) => {
      const j = libres.indexOf(i);
      const a = j < 0 ? null : moverEn(e.key, j, libres.length - 1);
      if (a === null) return;
      e.preventDefault();
      if (quieto) return;
      const k = libres[a];
      refs.current[k]?.focus();
      elegir(opciones[k].value);
    },
  });
}

/** Columnas iguales, hasta cinco por renglón (b1-coa y b1-co5, p1-linea.css:112 y 227); con más, renglones parejos. */
export const columnas = (n: number): CSSProperties => ({ gridTemplateColumns: `repeat(${porRenglon(n, 5)}, minmax(0, 1fr))` });

/** La elegida da un brinquito (b5x-pop, p5-v2.css:226); con menos movimiento, nada. Lo usa también B8. */
export function useBrinco(on: boolean) {
  const quieta = useReducedMotion();
  return quieta ? {} : { initial: false as const, animate: on ? { scale: [0.94, 1] } : { scale: 1 }, transition: { duration: 0.22, ease: CURVA_UI } };
}

/** Lo que se toca para elegir: blanco con sombra; al pasar el ratón, arena; al apretar se hunde; el foco, por fuera. */
export const OPCION =
  'bg-surface text-center shadow-card outline-none transition-[scale,box-shadow,background-color] duration-200 ease-ui focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink active:not-disabled:scale-[.97] motion-reduce:transition-none motion-reduce:active:not-disabled:scale-100 lg:not-disabled:aria-[checked=false]:hover:bg-arena';
/** La elegida: el aro de 1.5 en carbón toma el lugar de la sombra (.b2-pk.on, p2-linea.css:199; .b1-co.on, p1-linea.css:114). */
const ELEGIDA = 'shadow-[inset_0_0_0_1.5px_var(--ink)]';

/** Una hora (b2-pk y b6-h, p2-linea.css:198-205; p6-linea.css:41-52): grande con «De siempre», o chica en «las demás». Con la letra grande, la pastilla crece antes que cortar la hora. */
export function PastillaHora({
  time,
  libre,
  on,
  deSiempre = false,
  chica = false,
  etiqueta,
  alElegir,
  teclas,
  className,
}: {
  time: string;
  libre: boolean;
  on: boolean;
  deSiempre?: boolean;
  chica?: boolean;
  etiqueta: string;
  alElegir: () => void;
  teclas: TeclasDeRejilla;
  className?: string;
}) {
  const brinco = useBrinco(on);
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={etiqueta}
      disabled={!libre}
      onClick={alElegir}
      {...teclas}
      {...brinco}
      className={cn(
        OPCION,
        'flex min-w-fit flex-col items-center justify-center gap-[3px] disabled:cursor-default disabled:bg-transparent disabled:shadow-[inset_0_0_0_1px_var(--line)]',
        chica ? 'min-h-12 rounded-[1rem] px-1 py-1.5' : 'min-h-16 rounded-[1.25rem] px-1 py-2',
        on && ELEGIDA,
        className,
      )}
    >
      <b className={cn('font-heading', chica ? 'text-[0.875rem]' : 'text-[1.0625rem]', 'leading-[1.15] font-normal whitespace-nowrap', !libre && 'line-through decoration-1 opacity-45')}>{timeLabel(time)}</b>
      {deSiempre ? <em className="text-[0.75rem] leading-[1.35] whitespace-nowrap text-muted-ink not-italic">De siempre</em> : null}
    </motion.button>
  );
}

/** La foto de una coach en su tarjeta (`.d-ft.gr` de 52×68, p1-linea.css:116; libre-d.css:11-16): esquinas en celular, arco en computadora; sin foto, su inicial sobre arena. */
export function FotoCoach({ coach }: { coach: CoachView }) {
  const cls = 'grid h-[4.25rem] w-[3.25rem] max-w-full shrink-0 place-items-center overflow-hidden rounded-[1rem] bg-arena object-cover object-top lg:rounded-[999px_999px_0.75rem_0.75rem]';
  if (coach.photo) return <img src={coach.photo} alt="" loading="lazy" decoding="async" className={cls} />;
  return (
    <span aria-hidden className={cls}>
      <b className="font-heading text-[1.625rem] font-normal">{coach.first.trim().charAt(0).toUpperCase()}</b>
    </span>
  );
}

/** Una coach para elegir (b1-co, p1-linea.css:113-119; en celular b6-co, p6-linea.css:23-25): su foto y lo que va abajo. */
export function TarjetaCoach({ coach, on, etiqueta, alElegir, teclas, children }: { coach: CoachView; on: boolean; etiqueta: string; alElegir: () => void; teclas: TeclasDeRejilla; children: ReactNode }) {
  const brinco = useBrinco(on);
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={etiqueta}
      onClick={alElegir}
      {...teclas}
      {...brinco}
      // En computadora, 8 bajo la foto: los 4 entre piezas y los 4 de su margen (p1-linea.css:113 y 115).
      className={cn(OPCION, 'flex min-w-0 flex-col items-center gap-1.5 rounded-[1.25rem] px-0.5 pt-2.5 pb-3 lg:gap-1 lg:px-1 lg:py-3 lg:[&>:first-child]:mb-1', on && ELEGIDA)}
    >
      <FotoCoach coach={coach} />
      {children}
    </motion.button>
  );
}

/** El título chico de cada parte de la hoja (d-et, libre-d.css:4; al centro y −8 abajo, p1-linea.css:18). */
export function Etiqueta({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h3 id={id} className={cn(EYEBROW_CLASS, '-mb-2 text-center')}>
      {children}
    </h3>
  );
}
