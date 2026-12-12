'use client';

/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { moverEn } from '@/components/kit/pista';
import type { CoachView } from '@/lib/alumna/horario';
import { CURVA_UI, CURVA_UI_CSS } from '@/lib/curva';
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

/**
 * La elegida entra con un pulso (b5x-pop, p5-v2.css:226; bloque 8, vuelta 3, p8-clases.css:74): de .9 y opacidad .4 a su
 * tamaño, en .22 s. No al abrir (la que ya viene elegida no brinca); con menos movimiento, nada.
 */
export function brincoDe(on: boolean, quieta: boolean | null) {
  return quieta ? {} : { initial: false as const, animate: on ? { scale: [0.9, 1], opacity: [0.4, 1] } : { scale: 1, opacity: 1 }, transition: { duration: 0.22, ease: CURVA_UI } };
}
/** `brincoDe` con el movimiento que pidió la persona. Lo usa también B8. */
export function useBrinco(on: boolean) {
  return brincoDe(on, useReducedMotion());
}

/** El pulso, para lo que se anima con `el.animate` (la hora del boleto al agregar): el mismo b5x-pop, desde el 50 % 60 % (p8-clases.css:73). */
export const PULSO: Keyframe[] = [
  { opacity: 0.4, transform: 'scale(.9)', transformOrigin: '50% 60%' },
  { opacity: 1, transform: 'none', transformOrigin: '50% 60%' },
];
/** El botón principal despierta cuando ya se puede usar (b8-despierta, p8-clases.css:71): de opacidad .38 y .97 a su tamaño. */
export const DESPIERTA: Keyframe[] = [
  { opacity: 0.38, transform: 'scale(.97)' },
  { opacity: 1, transform: 'none' },
];

/**
 * Corre `efecto` cuando `valor` cambia, no al abrir, y antes de pintar (así no se ve un cuadro sin efecto). Con menos
 * movimiento, nada.
 */
export function useAlCambiar(valor: unknown, efecto: () => void) {
  const quieta = useReducedMotion();
  const antes = useRef(valor);
  const correr = useRef(efecto);
  useLayoutEffect(() => {
    correr.current = efecto;
  });
  useLayoutEffect(() => {
    if (Object.is(antes.current, valor)) return;
    antes.current = valor;
    if (!quieta) correr.current();
  }, [valor, quieta]);
}

/**
 * El botón principal de las hojas de Clases despierta (`DESPIERTA`, 0.3 s) al pasar de apagado a listo: al elegir la hora o
 * quién la da. Devuelve el `ref` del botón (va en las dos versiones, la apagada y la lista: es el mismo botón).
 */
export function useDespierta(activo: boolean) {
  const boton = useRef<HTMLButtonElement>(null);
  useAlCambiar(activo, () => {
    if (activo) boton.current?.animate(DESPIERTA, { duration: 300, easing: CURVA_UI_CSS });
  });
  return boton;
}

/** Lo que se toca para elegir: blanco con sombra; al pasar el ratón, arena; al apretar se hunde; el foco, por fuera. */
export const OPCION =
  'bg-surface text-center shadow-card outline-none transition-[scale,box-shadow,background-color] duration-200 ease-ui focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink active:not-disabled:scale-[.97] motion-reduce:transition-none motion-reduce:active:not-disabled:scale-100 lg:not-disabled:aria-[checked=false]:hover:bg-arena';
/** La elegida: el aro de 1.5 en carbón toma el lugar de la sombra (.b2-pk.on, p2-linea.css:199; .b1-co.on, p1-linea.css:114). */
const ELEGIDA = 'shadow-[inset_0_0_0_1.5px_var(--ink)]';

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
