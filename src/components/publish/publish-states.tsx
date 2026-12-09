'use client';

import { Check, Globe } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Arco } from '@/components/kit/arco';
import { buttonVariants } from '@/components/ui/button';
import type { PublishView } from '@/lib/publish/view-types';
import { SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';

/** La tarjeta de «al día» y «Ya va en camino» (dibujo `b5-ok`, p5-linea.css:123-125): 36 20 de relleno, título 24, texto 15. */
const TARJETA = 'rise flex flex-col items-center gap-1.5 rounded-card bg-surface px-5 py-9 text-center shadow-card';
const TITULO = 'text-2xl leading-[1.2] outline-none';
const TEXTO = 'mb-2.5 text-[0.9375rem] text-muted-ink';

/** «Ver mi página», botón secundario con el globo; se abre en otra pestaña. */
function VerMiPagina({ href = SITE_URL }: { href?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" className={buttonVariants({ variant: 'secondary' })}>
      <Globe aria-hidden />
      Ver mi página
      <span className="sr-only">(se abre en otra pestaña)</span>
    </a>
  );
}

/** Recién publicado: «Ya va en camino». El título toma el foco al llegar. `onBack` lo usa el panel lateral para cerrar. */
export function Done({ path, onBack }: { path: string; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className={TARJETA}>
      <Arco enTarjeta icon={<Check />} />
      <h2 ref={heading} tabIndex={-1} className={TITULO}>
        Ya va en camino
      </h2>
      <p className={TEXTO}>Tarda un par de minutos en verse en lumapilates.mx.</p>
      <div className="flex flex-wrap justify-center gap-2.5">
        <VerMiPagina href={new URL(path, SITE_URL).toString()} />
        <Link href="/panel" onClick={onBack} className={cn(buttonVariants({ variant: 'link' }), 'px-3!')}>
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}

/** «Tu página está al día» con la última publicación (sin «No hay cambios…»: D-54). Lo publicado va a la derecha. */
export function UpToDate({ view, ref }: { view: PublishView; ref: React.Ref<HTMLHeadingElement> }) {
  return (
    <section className={TARJETA}>
      <Arco enTarjeta icon={<Check />} />
      <h2 ref={ref} tabIndex={-1} className={TITULO}>
        Tu página está al día
      </h2>
      {view.lastDone ? <p className={TEXTO}>Última publicación: {view.lastDone.when}.</p> : <span className="mb-2.5" />}
      <VerMiPagina />
    </section>
  );
}
