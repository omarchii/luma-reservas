'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { metaVistaAction } from '@/app/alumna/_acciones/mis-clases';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { AModal, AModalDescription, AModalTitle } from '@/components/alumna/modal';
import { Papelitos } from '@/components/alumna/papelitos';
import { aTextLink } from '@/components/alumna/text-link';
import { metaFecha } from '@/lib/alumna/camino-vista';
import type { CoachView } from '@/lib/alumna/horario';
import type { Celebracion } from '@/lib/alumna/metas';
import { celebracionTexto } from '@/lib/alumna/mis-clases-textos';
import { Sello } from './sello';

/**
 * La meta lograda (H12, `PINTA.meta` con tono cálido y 20 papelitos). Sale una vez: se anota como vista al tocar
 * «Seguir», «Ver mi camino», la ✕, Escape o afuera. Si no, el `refresh()` de otra acción la volvería a traer (lectura 20).
 * En celular ocupa la pantalla; en computadora es una ventana de 560 px.
 */
export function MetaLograda({ meta, coach }: { meta: Celebracion; coach: CoachView | null }) {
  const [open, setOpen] = useState(true);
  const anotada = useRef(false);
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
  // «Llegaste a 25 clases, <em>Sofía.</em>»: el nombre en cursiva, como el dibujo.
  const corte = t.title.lastIndexOf(meta.nombre);
  const titulo =
    corte > 0 ? (
      <>
        {t.title.slice(0, corte)}
        <em>{t.title.slice(corte)}</em>
      </>
    ) : (
      t.title
    );
  return (
    <AModal open={open} onClose={cerrar} className="max-lg:inset-0 max-lg:top-0 max-lg:max-h-none max-lg:translate-y-0 max-lg:rounded-none max-lg:data-starting-style:translate-y-0 lg:w-[560px]">
      {open ? <Papelitos n={20} /> : null}
      <div className="flex min-h-full flex-col items-center gap-7 px-6 pt-14 pb-7 text-center lg:px-12 lg:pt-12">
        <div className="mt-auto lg:mt-0">
          <Sello n={meta.n} estado="rec" grande cuenta retraso="0.3s" giro={-4} />
        </div>
        <div className="a-aparece flex flex-col items-center gap-3">
          <p className={ET}>{t.eyebrow}</p>
          <AModalTitle className="max-w-[11em] font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">{titulo}</AModalTitle>
          {t.body ? <AModalDescription className="text-(--a-txt2) [text-wrap:balance]">{t.body}</AModalDescription> : null}
          {meta.clase ? (
            <p className="mt-1 flex flex-col items-center gap-0.5 border-t border-ink/15 pt-3.5 text-sm text-(--a-txt2)">
              <span>Tu sello guarda esta clase</span>
              <b className="font-medium text-ink">
                {metaFecha(meta.clase.date)} · con {coach?.short ?? meta.clase.coachName}
              </b>
            </p>
          ) : null}
        </div>
        <div className="mt-auto flex w-full flex-col items-center gap-2 lg:mt-0">
          <AButton block onClick={cerrar}>
            Seguir
          </AButton>
          <Link href="/mis-clases/camino" onClick={cerrar} className={aTextLink}>
            <span>Ver mi camino</span>
          </Link>
        </div>
      </div>
    </AModal>
  );
}
