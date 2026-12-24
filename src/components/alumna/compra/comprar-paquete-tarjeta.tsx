'use client';

import { ChevronRight, Layers2 } from 'lucide-react';
import { useState } from 'react';
import { Spinner } from '@/components/publish/spinner';
import { PAQUETES_Y_HORARIO as T } from '@/lib/alumna/compra-textos';
import { cn } from '@/lib/utils';
import { useRecargarAlVolver } from './use-recargar-al-volver';

/**
 * «Comprar paquete» en la columna derecha del horario de computadora (N4 de la compra, T8; `railC` y `.gn-c-una` de la pieza
 * c, `.rc-m` de linea.css): una tarjeta acostada a todo el ancho. Con el cursor sube 4 px y el círculo pasa a tierra (300
 * ms); al tocarla, el aro toma el lugar de la flecha mientras carga Elige tu paquete (`<a>`: carga completa).
 */
export function ComprarPaqueteTarjeta({ desdeCents }: { desdeCents: number }) {
  const [cargando, setCargando] = useState(false);
  useRecargarAlVolver(cargando);
  return (
    <a
      href="/comprar"
      aria-busy={cargando || undefined}
      onClick={(e) => {
        // Con otra pestaña (Ctrl, Cmd, Mayús) esta página no se va: sin aro.
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        if (cargando) return e.preventDefault();
        setCargando(true);
      }}
      className={cn(
        'group flex w-full items-center gap-3 rounded-[24px] border border-transparent bg-(--a-card) p-4 text-left text-ink no-underline shadow-(--a-card-shadow) outline-none transition-[translate,box-shadow] duration-300 ease-(--a-ease) focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
        cargando ? 'cursor-progress' : 'hover:-translate-y-1 hover:shadow-[0_12px_40px_rgb(178_102_90/0.12)] motion-reduce:hover:translate-y-0',
      )}
    >
      <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-background transition-colors duration-300 motion-reduce:transition-none', !cargando && 'group-hover:bg-em group-hover:text-background')}>
        <Layers2 className="size-5" strokeWidth={1.6} />
      </span>
      <span className="mr-auto flex min-w-0 flex-col gap-0.5">
        <b className="font-medium">{T.tarjeta}</b>
        <span className="text-sm text-(--a-txt2)">{T.desde(desdeCents)}</span>
      </span>
      {cargando ? (
        // `.gn-c-aro`: 18, trazo 1.6, gris de texto; una vuelta en 0.8 s (2.4 con menos movimiento).
        <Spinner className="size-[18px] border-[1.6px] border-current border-r-transparent text-(--a-txt2) [animation-duration:.8s] motion-reduce:[animation-duration:2.4s]!" />
      ) : (
        <ChevronRight aria-hidden className="size-[18px] shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
      )}
    </a>
  );
}
