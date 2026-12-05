'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ET } from '@/components/alumna/et';
import { caminoFaltaTexto } from '@/lib/alumna/mis-clases-textos';
import { cn } from '@/lib/utils';

const MARCAS = [1, 10, 25, 50, 75, 100];

/** Lo que tapa abajo la barra del celular (`.ln` de mas-2d.js le resta 96 px): ahí la línea todavía no se ve. */
const BARRA_CEL = 96;

/**
 * Tu camino dentro de Mis clases (H7, `caminoL` y `.d2-cm`/`.d2-ln` de mas-2d): una línea de 0 a 100 con las marcas de
 * las metas. Se llena cuando llega entera a la vista y otra vez si sale y regresa («si no, el efecto se pierde porque
 * queda abajo»); con «reducir movimiento», quieta (alumna.css, `.a-linea`). Toda la tarjeta lleva a Tu camino.
 */
export function CaminoLinea({
  tomadas,
  siguiente,
  faltan,
  ultima,
}: {
  tomadas: number;
  siguiente: number | null;
  faltan: number;
  /** La meta más alta (`mis.camino.metas`), para «Más de 100 clases. ¡Qué constancia!». */
  ultima: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const abajo = window.matchMedia('(width < 64rem)').matches ? BARRA_CEL : 0;
    // Entera a la vista (como el dibujo): se llena; en cuanto sale, aunque sea un poco, se vacía para volver a llenarse.
    const io = new IntersectionObserver(([e]) => setVisto(e.intersectionRatio >= 0.98), { threshold: [0, 0.98], rootMargin: `0px 0px -${abajo}px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const clases = `${tomadas} ${tomadas === 1 ? 'clase' : 'clases'}`;
  return (
    <Link
      href="/mis-clases/camino"
      className="flex flex-col gap-3 rounded-[24px] border border-transparent bg-(--a-card) p-4 text-left shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span className="flex flex-col gap-2.5">
        <span className="flex items-center justify-between gap-3">
          <span className={ET}>Tu camino</span>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{clases}</span>
        </span>
        <span
          ref={ref}
          role="img"
          aria-label={`${clases} de 100`}
          data-visto={visto ? '' : undefined}
          className="a-linea relative block pb-[22px]"
          style={{ '--w': `${Math.min(tomadas, 100)}%` } as React.CSSProperties}
        >
          <span className="block h-1.5 overflow-hidden rounded-[3px] bg-ink/12">
            <u className="block h-full rounded-[3px] bg-ink no-underline" />
          </span>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-3.5">
            {MARCAS.map((m, i) => (
              <i
                key={m}
                style={{ left: i === 0 ? 0 : `${m}%` }}
                className={cn(
                  'absolute top-0 font-heading text-xs leading-[14px] not-italic',
                  i === 0 ? '' : i === MARCAS.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
                  m <= tomadas ? 'text-ink' : m === siguiente ? 'text-em' : 'text-(--a-txt2)',
                )}
              >
                {m}
              </i>
            ))}
          </span>
        </span>
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{caminoFaltaTexto(faltan, siguiente, ultima)}</span>
      </span>
      <span className="inline-flex items-center gap-1.5 self-end text-sm leading-[1.45] font-medium">
        Ver mi camino
        <ChevronRight aria-hidden className="size-4" />
      </span>
    </Link>
  );
}
