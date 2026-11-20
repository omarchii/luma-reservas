'use client';

import { ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useId } from 'react';
import { ArchPortrait } from '@/components/kit/arch-portrait';
import { Pill } from '@/components/kit/pill';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { TeamItem } from './use-team-order';

/** Una solicitud por revisar, ya en palabras ("Gaby pidió cambiar la foto"). */
export type TeamRequest = { id: string; name: string; title: string; when: string; photoUrl: string | null };

/** Computadora: la tarjeta "Por revisar" de la columna derecha (o el aviso de que no hay). */
export function DesktopRequests({ requests }: { requests: TeamRequest[] }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="max-lg:hidden">
      <Card variant="raised" className="px-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={titleId} className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
          Por revisar
        </h2>
        {requests.length > 0 && <Badge variant="accent">{requests.length}</Badge>}
      </div>
      {requests.length === 0 ? (
        <p className="text-muted-foreground">No hay solicitudes. Cuando una coach pida cambiar su perfil, aparecerá aquí.</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-col gap-4">
              <div className="flex items-center gap-4">
                <span aria-hidden>
                  <ArchPortrait src={r.photoUrl} alt="" className="w-[84px] rounded-[999px_999px_var(--r-m)_var(--r-m)]" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-xl leading-tight">{r.title}</h3>
                  <p className="mt-1 text-base text-muted-foreground">{r.when}</p>
                </div>
              </div>
              <Link href={`/panel/equipo/solicitudes/${r.id}`} aria-label={`Revisar: ${r.title}`} className={cn(buttonVariants(), 'w-full')}>
                Revisar
              </Link>
            </li>
          ))}
        </ul>
      )}
      </Card>
    </section>
  );
}

/** Celular: cada solicitud es una tarjeta arriba de la lista. */
export function PhoneRequests({ requests }: { requests: TeamRequest[] }) {
  return (
    <ul className="flex flex-col gap-3 lg:hidden" aria-label="Por revisar">
      {requests.map((r) => (
        <li key={r.id}>
          <Link
            href={`/panel/equipo/solicitudes/${r.id}`}
            className="flex items-center gap-3.5 rounded-lg bg-surface p-4 shadow-[var(--shadow),0_0_0_1px_var(--line)] active:scale-[.99]"
          >
            <span aria-hidden className="size-12 shrink-0 overflow-hidden rounded-full bg-tint">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.photoUrl && <img src={r.photoUrl} alt="" className="size-full object-cover object-[50%_18%]" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[13px] leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">Por revisar</span>
              <span className="font-medium">{r.title}</span>
              <span className="text-base text-muted-foreground">{r.when}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const SLIDE = { duration: 0.52, ease: [0.22, 1, 0.36, 1] } as const;

/** La tira de la página (solo quienes salen), en el orden de la lista; se desliza al reordenar. */
export function Film({ items }: { items: TeamItem[] }) {
  const titleId = useId();
  const shown = items.filter((i) => i.visible);
  return (
    <section aria-labelledby={titleId}>
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <h2 id={titleId} className="font-sans text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">
          Así salen en tu página
        </h2>
        {/* No es "en vivo": la página cambia hasta que se publica. */}
        <Pill>Vista previa</Pill>
      </div>
      {shown.length === 0 ? (
        <p className="text-base text-muted-foreground">Nadie sale en tu página por ahora.</p>
      ) : (
        <>
          {/* Se desliza de lado: con tabIndex se puede recorrer con las flechas del teclado. */}
          <div
            tabIndex={0}
            aria-labelledby={titleId}
            className="relative flex snap-x snap-proximity gap-2.5 overflow-x-auto rounded-[var(--r-m)] px-1 pt-1 pb-3 outline-none [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-(--em)"
            role="list"
          >
            {shown.map((i) => (
              <motion.figure layout transition={SLIDE} key={i.id} role="listitem" className="relative aspect-[3/4] w-[92px] flex-none snap-start overflow-hidden rounded-[16px] bg-rose">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.photoUrl ? <img src={i.photoUrl} alt="" className="size-full object-cover object-[50%_18%]" /> : <span className="block size-full bg-tint" />}
                <figcaption className="absolute inset-x-0 bottom-0 truncate bg-[linear-gradient(to_top,rgba(0,0,0,.78),transparent)] px-2 pt-[18px] pb-[7px] font-heading text-sm leading-[1.1] text-white">
                  {i.name}
                </figcaption>
              </motion.figure>
            ))}
          </div>
          <p className="mt-2.5 text-base text-muted-foreground">Tus alumnas las ven de izquierda a derecha.</p>
        </>
      )}
    </section>
  );
}
