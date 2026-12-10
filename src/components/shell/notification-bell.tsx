'use client';

import { Bell } from 'lucide-react';
import { animate } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { CURVA_UI } from '@/lib/curva';
import type { Mecida } from '@/lib/panel/campanita';
import { AvisosDesplegable } from './avisos-desplegable';
import { EVENTO_CAMPANA } from './use-campanita';

/** `.c-ib.c-camp` (libre-c.css:26-28): 44, blanca con la sombra de tarjeta; al pasar el ratón en computadora, el ícono en tierra; al apretar se hunde (p5-v2.css:277). */
export const CAMPANA =
  'relative grid size-11 flex-none place-items-center rounded-full bg-surface text-ink shadow-card outline-none transition-[color,scale] duration-200 ease-ui focus-visible:ring-2 focus-visible:ring-em lg:hover:text-em motion-safe:active:scale-[.94]';

export const nombreCampana = (n: number) => (n === 0 ? 'Avisos, ninguno nuevo' : `Avisos, ${n} sin leer`);

/**
 * La campana con su número de sin leer. En el celular lleva a Avisos (`enlace`); en computadora los despliega
 * debajo (`despliega`, 5.19; ahí no marca «dónde estás», D-55). Se mece solo cuando el armazón lo pide
 * (`useCampanita`) y solo si tiene número y se ve. Con «menos movimiento», nunca.
 */
export function NotificationBell({ count, modo = 'enlace' }: { count: number; modo?: 'enlace' | 'despliega' }) {
  const here = usePathname() === '/panel/avisos';
  const contenido = useCampanaQueSeMece(count);
  if (modo === 'despliega') {
    return (
      <AvisosDesplegable etiqueta={nombreCampana(count)} className={CAMPANA}>
        {contenido}
      </AvisosDesplegable>
    );
  }
  return (
    <Link href="/panel/avisos" aria-label={nombreCampana(count)} aria-current={here ? 'page' : undefined} className={CAMPANA}>
      {contenido}
    </Link>
  );
}

/** El ícono y el número, con el efecto de mecerse. Lo usa también el desplegable de computadora (5.19). */
export function useCampanaQueSeMece(count: number) {
  const icono = useRef<HTMLSpanElement>(null);
  const numero = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const alMecer = (e: Event) => {
      const tipo = (e as CustomEvent<Exclude<Mecida, null>>).detail;
      const el = icono.current;
      // Sin número no se mueve; escondida (la campana del otro tamaño) tampoco.
      if (!el || !numero.current || prefersReducedMotion() || el.getClientRects().length === 0) return;
      // d-camp (libre-d.css:547), 0,7 s como el dibujo: la campanita es de lo que llega entero, la excepción de
      // DESIGN_RULES §6 (lista junta, duda 1). Al entrar, con 0,7 s de espera (p5-v2.css:327); al llegar, sin (:328).
      animate(el, { rotate: [0, 14, -10, 6, 0] }, { duration: 0.7, delay: tipo === 'entra' ? 0.7 : 0, ease: CURVA_UI });
      // b5y-num (p5-v2.css:325, 329): el número brinca solo cuando llega un aviso.
      if (tipo === 'llega') {
        animate(numero.current, { scale: [1, 1.35, 1] }, { duration: 0.25, delay: 0.12, times: [0, 0.45, 1], ease: CURVA_UI });
      }
    };
    window.addEventListener(EVENTO_CAMPANA, alMecer);
    return () => window.removeEventListener(EVENTO_CAMPANA, alMecer);
  }, []);
  return (
    <>
      <span ref={icono} data-campana-icono="" className="grid origin-[50%_10%] place-items-center">
        <Bell aria-hidden className="size-[1.375rem] stroke-[1.8]" />
      </span>
      {count > 0 && (
        <span
          ref={numero}
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-em px-1 text-xs leading-none font-bold text-white tabular-nums"
        >
          {count > 9 ? '9+' : count}
        </span>
      )}
    </>
  );
}
