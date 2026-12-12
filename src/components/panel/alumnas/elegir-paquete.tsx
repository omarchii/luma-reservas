'use client';

import { Star } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, type KeyboardEvent } from 'react';
import { moverEn } from '@/components/kit/pista';
import { CURVA_UI } from '@/lib/curva';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { formatMXN } from '@/lib/formato-dinero';
import { cn } from '@/lib/utils';

/**
 * Una tarjeta para escoger (b2-pk, p2-linea.css:198): blanca con sombra, radio 20, todo al centro. La usan los paquetes y
 * las formas de pago (b2-fp); cada una pone su alto y su relleno.
 */
export const TARJETA_OPCION =
  'flex flex-col items-center justify-center rounded-[1.25rem] bg-surface py-3 text-center text-ink shadow-card outline-none transition-[scale,box-shadow,background-color] duration-200 ease-ui not-disabled:active:scale-[.98] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ink motion-reduce:transition-none motion-reduce:not-disabled:active:scale-100';
/** La elegida: aro de 1.5 en carbón, sin sombra (p2-linea.css:199). */
export const TARJETA_OPCION_ON = 'shadow-[inset_0_0_0_1.5px_var(--ink)]';
/** Al pasar el ratón, en computadora, las que se pueden tocar y no están elegidas (p2-linea.css:206). */
export const TARJETA_OPCION_OFF = 'lg:not-disabled:hover:bg-arena';

/*
 * Elegir el paquete (spec 8.1; bloque 2, `paquetes()`, p2-linea.js:268-274): un grupo de radio con cada paquete a la
 * venta, su nombre, «N días · $…» y «El recomendado». La muestra que ya tomó (ella u otra cuenta con su celular) sale
 * apagada con «Ya la tomó», como el dibujo. Las flechas mueven la elección (las mismas de la `Pista`) y solo la elegida
 * (o la primera que se puede) entra con Tab. Sin paquetes no pinta nada: la hoja pone su vacío. `apagado`: mientras la
 * hoja guarda, ninguno se puede tocar y se ven igual (el dibujo no los cambia).
 */
export function ElegirPaquete({
  paquetes,
  elegido,
  alElegir,
  etiqueta = 'Qué paquete',
  apagado = false,
}: {
  paquetes: PaqueteParaVender[];
  elegido: string | null;
  alElegir: (key: string) => void;
  etiqueta?: string;
  apagado?: boolean;
}) {
  const quieto = useReducedMotion();
  const refs = useRef(new Map<string, HTMLButtonElement>());
  if (paquetes.length === 0) return null;

  const libres = paquetes.filter((p) => !p.yaLaTomo);
  const conTab = libres.some((p) => p.key === elegido) ? elegido : (libres[0]?.key ?? null);
  const mover = (e: KeyboardEvent<HTMLButtonElement>, key: string) => {
    const a = moverEn(
      e.key,
      libres.findIndex((p) => p.key === key),
      libres.length - 1,
    );
    if (a === null) return;
    e.preventDefault();
    const otro = libres[a];
    if (otro.key !== elegido) alElegir(otro.key);
    refs.current.get(otro.key)?.focus();
  };

  return (
    // b2-pks: dos columnas con 8; en computadora, tres (p2-linea.css:197, 207).
    <div role="radiogroup" aria-label={etiqueta} className="grid grid-cols-2 gap-2 lg:grid-cols-3">
      {paquetes.map((p) => {
        const on = !p.yaLaTomo && p.key === elegido;
        return (
          <motion.button
            key={p.key}
            ref={(n) => {
              if (n) refs.current.set(p.key, n);
              else refs.current.delete(p.key);
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={p.key === conTab ? 0 : -1}
            disabled={p.yaLaTomo || apagado}
            onClick={() => alElegir(p.key)}
            onKeyDown={(e) => mover(e, p.key)}
            // La elegida da un brinquito (spec 3, «Efectos»); al llegar, quieta.
            initial={false}
            animate={on && !quieto ? { scale: [1, 1.04, 1] } : { scale: 1 }}
            transition={quieto ? { duration: 0 } : { duration: 0.25, ease: CURVA_UI }}
            className={cn(
              TARJETA_OPCION,
              'min-h-[4.875rem] gap-0.5 px-2',
              on ? TARJETA_OPCION_ON : TARJETA_OPCION_OFF,
              // Ya la tomó (p2-linea.css:204-205): sin fondo, línea de 1 y el nombre a .45.
              p.yaLaTomo && 'cursor-default bg-transparent shadow-[inset_0_0_0_1px_var(--line)] [&>b]:opacity-45',
            )}
          >
            {/*
             * 20/1.15 (p2-linea.css:200). En tres columnas, 17 (como `b2-hs`, :210): dentro de la hoja de 500, «Clase muestra» en 20 se
             * sale de su tarjeta (en el dibujo también). Sin `nowrap`: los nombres se cambian en Ajustes; el que no quepa baja de renglón.
             */}
            <b className="max-w-full font-heading text-[1.25rem] leading-[1.15] font-normal text-balance lg:text-[1.0625rem] lg:leading-[1.15] wrap-anywhere">{p.name}</b>
            <em className="text-[0.8125rem] text-muted-ink not-italic">{p.yaLaTomo ? 'Ya la tomó' : `${p.validityDays} días · ${formatMXN(p.priceCents)}`}</em>
            {p.recommended && !p.yaLaTomo ? (
              <small className="mt-0.5 inline-flex items-center gap-1 text-[0.75rem] font-medium [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-em">
                <Star strokeWidth={1.8} aria-hidden />
                El recomendado
              </small>
            ) : null}
          </motion.button>
        );
      })}
    </div>
  );
}
