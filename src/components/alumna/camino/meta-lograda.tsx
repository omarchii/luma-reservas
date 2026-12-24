'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState, type CSSProperties } from 'react';
import { metaVistaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { Papelitos } from '@/components/alumna/papelitos';
import { aTextLink } from '@/components/alumna/text-link';
import { giroMeta } from '@/lib/alumna/camino-vista';
import type { CoachView } from '@/lib/alumna/horario';
import type { Celebracion } from '@/lib/alumna/metas';
import { celebracionTexto, selloTexto } from '@/lib/alumna/mis-clases-textos';
import { bajoRuta } from '@/lib/rutas';
import { cn } from '@/lib/utils';
import { Sello } from './sello';

/**
 * La meta lograda (H12, `PINTA.meta` con tono cálido y 20 papelitos). Sale una vez: se anota como vista al tocar
 * «Seguir», «Ver mi camino», la ✕, Escape o tocando afuera. Si no, el `refresh()` de otra acción la volvería a traer
 * (lectura 20). En celular ocupa la pantalla; en computadora es una ventana de 560 px. La ✕ no está en el dibujo: la pide el plan.
 */
export function MetaLograda({ meta, coach }: { meta: Celebracion; coach: CoachView | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(true);
  const anotada = useRef(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const anotar = () => {
    if (anotada.current) return;
    anotada.current = true;
    // Si falla, la siguiente carga la vuelve a enseñar: mejor eso que perderla.
    void metaVistaAction({ n: meta.n }).catch(() => undefined);
  };
  const cerrar = () => {
    anotar();
    setOpen(false);
  };
  const t = celebracionTexto(meta);
  // En la compra (`/compra/*`) no sale (I3 de la revisión aparte de T3): su liga es un `<Link>` y esa página se deja con
  // carga completa (R2). No se anota como vista: sale en la siguiente carga fuera de la compra.
  if (bajoRuta(pathname, '/compra')) return null;
  return (
    <AModal open={open} onClose={cerrar} full initialFocus={titulo} className="lg:w-[560px] lg:shadow-[0_24px_80px_rgb(44_44_44/0.22)]">
      {open ? <Papelitos n={20} /> : null}
      {/* `.d2-meta`: 28 px entre el sello, el texto y los botones; en celular el sello y los botones se separan hacia las orillas. */}
      <div className="flex min-h-full flex-col items-center gap-7 px-6 pt-14 pb-7 text-center lg:px-12 lg:pt-12">
        <div className="mt-auto lg:mt-0" style={{ '--a-dur': '0.7s' } as CSSProperties}>
          <Sello n={meta.n} estado="rec" grande cuenta retraso="0.3s" giro={giroMeta(meta.n, meta.metas)} />
        </div>
        <div className="a-aparece flex flex-col items-center gap-3">
          <p className={ET}>{t.eyebrow}</p>
          <AModalTitle ref={titulo} tabIndex={-1} className="max-w-[11em] font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em] outline-none [text-wrap:balance] lg:text-[40px]">{t.title}</AModalTitle>
          {t.body ? <AModalDescription className="text-(--a-txt2)">{t.body}</AModalDescription> : null}
          {meta.clase ? (
            <p className="mt-1 flex flex-col items-center gap-0.5 border-t border-ink/15 pt-3.5 text-sm leading-[1.45] text-(--a-txt2)">
              <span>Tu sello guarda esta clase</span>
              <b className="font-medium text-ink">{selloTexto(meta.clase.date, coach?.short ?? meta.clase.coachName)}</b>
            </p>
          ) : null}
        </div>
        <div className="mt-auto flex w-full flex-col items-center gap-2 lg:mt-0">
          <AButton block onClick={cerrar}>
            Seguir
          </AButton>
          {/* `.btn.quieto`: sin fondo ni línea, 49 px de alto y 16 px a los lados. */}
          <Link href="/mis-clases/camino" onClick={cerrar} className={cn(aTextLink, 'border border-transparent px-4 py-[13px] text-sm leading-[21px]')}>
            <span>Ver mi camino</span>
          </Link>
        </div>
      </div>
    </AModal>
  );
}
