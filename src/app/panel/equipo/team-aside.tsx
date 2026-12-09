'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useId } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SLIDE, type TeamItem } from './use-team-order';

/** Una solicitud por revisar, ya en palabras ("Gaby pidió cambiar la foto"). */
export type TeamRequest = { id: string; name: string; title: string; when: string; photoUrl: string | null };

/** El antetítulo de tarjeta (d-et, libre-d.css:4): 12, 600, .2em, mayúsculas, gris. */
const ET = 'font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';

/** Una solicitud en un renglón (d-pe, p5-v2.css:110-115): foto redonda de 38, la frase entera (se parte, no se corta) y «Revisar» chico a la derecha. */
function RequestRow({ r, detail }: { r: TeamRequest; detail: string }) {
  return (
    <>
      <span aria-hidden className="size-[2.375rem] shrink-0 overflow-hidden rounded-full bg-arena">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {r.photoUrl && <img src={r.photoUrl} alt="" className="size-full object-cover object-[50%_18%]" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
        <b className="text-[0.9375rem] font-medium break-words text-ink">{r.title}</b>
        <span className="text-[0.8125rem] text-muted-ink">{detail}</span>
      </span>
      {/* Con dos solicitudes no quedan dos ligas iguales: cada «Revisar» lleva su frase. Mide 40 y toca 48 (p5-v2.css:115-116). */}
      <Link href={`/panel/equipo/solicitudes/${r.id}`} aria-label={`Revisar: ${r.title}`} className={cn(buttonVariants({ variant: 'secondary' }), 'h-auto min-h-10 shrink-0 px-4 text-[0.875rem] after:absolute after:inset-x-0 after:-inset-y-1 after:content-[""]')}>
        Revisar
      </Link>
    </>
  );
}

/** Computadora (con la columna): la tarjeta «Por revisar · N» (p5-v2.js:152, p5-v2.css:109-116), o que no hay (p5-linea.css:333). */
export function DesktopRequests({ requests }: { requests: TeamRequest[] }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn('hidden flex-col rounded-card bg-surface shadow-card @min-[56rem]:flex', requests.length > 0 ? 'gap-2.5 px-5 py-[1.125rem]' : 'gap-3 p-[1.375rem]')}>
      <h2 id={titleId} className={ET}>
        {requests.length > 0 ? `Por revisar · ${requests.length}` : 'Por revisar'}
      </h2>
      {requests.length === 0 ? (
        <p className="text-[0.875rem] leading-normal text-muted-ink">No hay solicitudes.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {requests.map((r) => (
            <li key={r.id} className="flex items-center gap-3">
              <RequestRow r={r} detail={r.when} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Celular y angosto: cada solicitud, una tarjeta chica de un renglón arriba de la lista (p5-v2.js:153). */
export function PhoneRequests({ requests }: { requests: TeamRequest[] }) {
  return (
    <ul className="flex flex-col gap-3 @min-[56rem]:hidden" aria-label="Por revisar">
      {requests.map((r) => (
        <li key={r.id} className="flex items-center gap-3 rounded-card bg-surface px-3.5 py-3 shadow-card">
          <RequestRow r={r} detail={`Por revisar · ${r.when}`} />
        </li>
      ))}
    </ul>
  );
}

/** La tira de la página (solo quienes salen), en el orden de la lista; se desliza al reordenar. */
export function Film({ items, moves }: { items: TeamItem[]; moves: number }) {
  const titleId = useId();
  const shown = items.filter((i) => i.visible);
  return (
    <section aria-labelledby={titleId}>
      {/* Cabecera de la vista previa (b5h-pvh, p5-linea.css:303-304). No es "en vivo": la página cambia hasta que se publica. */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={titleId} className={ET}>
          Así salen en tu página
        </h2>
        <small className="shrink-0 text-[0.8125rem] text-muted-ink">Vista previa</small>
      </div>
      {shown.length === 0 ? (
        <p className="text-[0.875rem] text-muted-ink">Nadie sale en tu página por ahora.</p>
      ) : (
        <>
          {/* Se desliza de lado: con tabIndex se puede recorrer con las flechas del teclado. */}
          <div
            tabIndex={0}
            aria-labelledby={titleId}
            // Sin barra en celular (se desliza con el dedo, como el dibujo); en computadora una delgada, para llegar con el ratón.
            className="relative flex snap-x snap-proximity gap-2.5 overflow-x-auto rounded-[0.875rem] outline-none [scrollbar-width:none] lg:pb-2 lg:[scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            role="list"
          >
            {shown.map((i) => (
              // Cada retrato (b5h-tira span, p5-linea.css:335-337): 92×122, radio 14, arena sin foto, degradado de la
              // mitad para abajo y el nombre en blanco, 14, serif.
              <motion.figure layout="position" layoutDependency={moves} transition={SLIDE} key={i.id} role="listitem" className="relative h-[7.625rem] w-[5.75rem] flex-none snap-start overflow-hidden rounded-[0.875rem] bg-arena">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.photoUrl && <img src={i.photoUrl} alt="" className="size-full object-cover object-top" />}
                <span aria-hidden className="absolute inset-x-0 top-[45%] bottom-0 bg-[linear-gradient(transparent,rgba(44,44,44,.72))]" />
                {/* Se ve el primer nombre, como el dibujo (tiraH, p5-linea.js:397); el lector lee el completo. */}
                <figcaption className="absolute inset-x-0 bottom-0 truncate p-2 font-heading text-[0.875rem] leading-[1.2] text-background">
                  <span aria-hidden>{i.name.trim().split(/\s+/)[0]}</span>
                  <span className="sr-only">{i.name}</span>
                </figcaption>
              </motion.figure>
            ))}
          </div>
          <p className="mt-2.5 text-[0.875rem] leading-normal text-muted-ink">Tus alumnas las ven de izquierda a derecha.</p>
        </>
      )}
    </section>
  );
}
