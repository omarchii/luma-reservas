'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ET } from '@/components/alumna/et';
import { caminoFaltaTexto } from '@/lib/alumna/mis-clases-textos';
import { isDesktop } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';

/** Lo que tapa abajo la barra del celular (`.ln` de mas-2d.js le resta 96 px): ahí la línea todavía no se ve. */
const BARRA_CEL = 96;

/**
 * Tu camino dentro de Mis clases (H7, `caminoL` y `.d2-cm`/`.d2-ln` de mas-2d): una línea de 0 a la meta más alta con
 * las marcas de las metas del ajuste del estudio (`metas`; las de siempre llegan a 100). Se llena cuando llega entera a la vista y otra vez si sale y regresa («si no, el efecto se pierde porque
 * queda abajo»); con «reducir movimiento», quieta (alumna.css, `.a-linea`). Toda la tarjeta lleva a Tu camino.
 */
export function CaminoLinea({
  tomadas,
  siguiente,
  faltan,
  metas,
}: {
  tomadas: number;
  siguiente: number | null;
  faltan: number;
  /** Las metas del estudio (`mis.camino.metas`); la más alta cierra la línea y, pasándola, dice «Más de <la más alta> clases. ¡Qué constancia!». */
  metas: number[];
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const abajo = isDesktop() ? 0 : BARRA_CEL;
    // Entera a la vista (como el dibujo): se llena; en cuanto sale, aunque sea un poco, se vacía para volver a llenarse.
    const io = new IntersectionObserver(([e]) => setVisto(e.intersectionRatio >= 0.98), { threshold: [0, 0.98], rootMargin: `0px 0px -${abajo}px 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const clases = `${tomadas} ${tomadas === 1 ? 'clase' : 'clases'}`;
  const ultima = metas.at(-1) ?? 100;
  const pct = (n: number) => `${(Math.min(n, ultima) / ultima) * 100}%`;
  /** La primera marca, si cae casi en el arranque (el 1 de 100), va pegada a la orilla izquierda; si no, centrada en su lugar. */
  const alArranque = (i: number) => i === 0 && (metas[0] / ultima) * 100 < 5;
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
          aria-label={`${clases} de ${ultima}`}
          data-visto={visto ? '' : undefined}
          className="a-linea relative block pb-[22px]"
          style={{ '--w': pct(tomadas) } as React.CSSProperties}
        >
          <span className="block h-1.5 overflow-hidden rounded-[3px] bg-ink/12">
            <u className="block h-full rounded-[3px] bg-ink no-underline" />
          </span>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-3.5">
            {metas.map((m, i) => (
              <i
                key={m}
                style={{ left: alArranque(i) ? 0 : pct(m) }}
                className={cn(
                  'absolute top-0 font-heading text-xs leading-[14px] not-italic',
                  alArranque(i) ? '' : i === metas.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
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
