'use client';

import { motion, useReducedMotion } from 'motion/react';
import { ICONO_DE_GRUPO } from '@/components/panel/puestos/grupo-permisos';
import { CURVA_UI } from '@/lib/curva';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { cn } from '@/lib/utils';
import { resumenAlEmpezar, tituloAlEmpezar, type PuestoParaInvitar } from './textos';

/**
 * «Al empezar va a poder» (bloque 5, `invitarH`, p5-v2.js:320-323; p5-v2.css:202-212): los siete grupos con cuántos trae
 * el puesto elegido, que cambia al tocar otro. `lado`: la tarjeta blanca de la derecha; si no, la de hueso dentro del
 * formulario, debajo de las tarjetas. Sin «Después puedes afinar sus permisos…» (tabla de la sección 3). Un grupo vacío va
 * más claro que los demás, como el dibujo, pero no a su .5 (2.98 a 1 en blanco y 2.80 en hueso): lo más claro que pasa de
 * 4.5 a 1 es .66 en blanco (4.69) y .70 en hueso (4.74).
 */
export function ResumenAlEmpezar({ puesto, lado = false, className }: { puesto: PuestoParaInvitar | null; lado?: boolean; className?: string }) {
  const quieto = useReducedMotion();
  const r = resumenAlEmpezar(PERMISSION_GROUPS, puesto?.permisos ?? []);
  return (
    <section
      aria-label="Al empezar va a poder"
      className={cn('flex flex-col gap-3', lado ? 'rounded-card bg-surface p-6 shadow-card' : 'rounded-[1.125rem] bg-hueso px-4 py-[1.125rem]', className)}
    >
      <p aria-hidden className="text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase">
        Al empezar va a poder
      </p>
      {/* Solo el título se anuncia al cambiar de puesto: los siete grupos, completos, serían demasiado. */}
      <div aria-live="polite" className="-mt-1.5">
        <motion.h2
          key={puesto?.clave ?? '-'}
          initial={quieto ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: CURVA_UI }}
          className="font-heading text-[1.375rem] leading-[1.2] font-normal wrap-anywhere"
        >
          {puesto ? tituloAlEmpezar(puesto.nombre, r.total) : 'Elige su puesto'}
        </motion.h2>
      </div>
      <ul className="flex flex-col">
        {r.filas.map((f, i) => {
          const Icono = ICONO_DE_GRUPO[f.id];
          return (
            <li key={f.id} className="relative flex min-h-11 items-center gap-2.5 pb-1.5">
              {Icono ? <Icono strokeWidth={1.8} className={cn('size-5 flex-none', f.n === 0 && 'opacity-50')} aria-hidden /> : null}
              <b className={cn('min-w-0 flex-1 text-[0.9375rem] font-medium', f.n === 0 && (lado ? 'text-ink/66' : 'text-ink/70'))}>{f.titulo}</b>
              <em className="text-[0.875rem] whitespace-nowrap text-muted-ink not-italic">{f.n ? `${f.n} de ${f.de}` : 'Nada'}</em>
              <i aria-hidden className="absolute right-0 bottom-1 left-[1.875rem] h-0.5 overflow-hidden rounded-[2px] bg-(--line)">
                <motion.u
                  className="block h-full origin-left rounded-[2px] bg-ink"
                  initial={quieto ? false : { scaleX: 0 }}
                  animate={{ scaleX: f.n / f.de }}
                  transition={{ duration: quieto ? 0 : 0.25, delay: quieto ? 0 : i * 0.04, ease: CURVA_UI }}
                />
              </i>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
