'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRef } from 'react';
import { CURVA_UI } from '@/lib/curva';
import { cn } from '@/lib/utils';
import { medidasDePista, PISTA, PISTA_ELEGIDA, PISTA_OPCION, PISTA_OPCION_OFF, PISTA_OPCION_ON, PISTA_PALABRA } from './pista-estilos';

export type PistaOpcion<T extends string> = { value: T; label: string };

/** A qué opción lleva una tecla desde la `i` (null: esa tecla no mueve). Las flechas dan la vuelta. */
export function moverEn(tecla: string, i: number, ultimo: number): number | null {
  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') return i === ultimo ? 0 : i + 1;
  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') return i === 0 ? ultimo : i - 1;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return ultimo;
  return null;
}

/** El brinquito de la elegida (b5x-pop, p5-v2.css:226 y 258): de .9 y opacidad .4 a su tamaño, en .22 s con la curva única (técnica 8). */
const BRINCO = { initial: { opacity: 0.4, scale: 0.9 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0.22, ease: CURVA_UI } };

/**
 * Elegir entre pocas opciones (D-49): una pista blanca con línea fina; la elegida en una pastilla arena con la letra
 * carbón. Cada palabra al centro y sin partirse (si no cabe, se aprieta sola: pista-estilos.ts); en celular a todo lo ancho. La elegida da un brinquito al cambiar
 * (no al cargar; nada con menos movimiento). Es un grupo de opciones (radiogroup): Tab entra a la elegida y las flechas
 * cambian de opción (o solo mueven el foco, con selectOnFocus={false}; Espacio o Enter eligen).
 *
 * `disabled` no apaga los botones: los marca con aria-disabled e ignora los toques, así el foco no se pierde mientras se guarda.
 */
export function Pista<T extends string>({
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
  options: readonly PistaOpcion<T>[];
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
  /** true: las flechas mueven y eligen. false: solo mueven el foco (para lo que se guarda solo, como el rol). */
  selectOnFocus?: boolean;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const quieta = useReducedMotion();
  const current = options.findIndex((o) => o.value === value);
  // Sin elegida, la primera recibe el Tab.
  const tabStop = current >= 0 ? current : 0;

  function pick(i: number) {
    if (disabled) return;
    const o = options[i];
    if (o.value !== value) onChange(o.value);
  }

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const to = moverEn(e.key, i, options.length - 1);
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
      style={medidasDePista(options.map((o) => o.label)) as React.CSSProperties}
      className={cn(PISTA, className)}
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
            className={cn(PISTA_OPCION, on ? PISTA_OPCION_ON : PISTA_OPCION_OFF)}
          >
            {/* initial={false}: la que ya estaba elegida al cargar no brinca; solo la que se elige después. */}
            <AnimatePresence initial={false}>
              {on && (
                <motion.span
                  key="elegida"
                  aria-hidden
                  className={PISTA_ELEGIDA}
                  initial={quieta ? false : BRINCO.initial}
                  animate={BRINCO.animate}
                  transition={BRINCO.transition}
                />
              )}
            </AnimatePresence>
            <span className={PISTA_PALABRA}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
