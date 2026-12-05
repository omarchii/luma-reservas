import { CalendarDays, ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { ListaMeses } from '@/components/alumna/camino/lista-meses';
import { ET } from '@/components/alumna/et';
import { AppColumns } from '@/components/alumna/shell';
import { aInlineLink } from '@/components/alumna/text-link';
import { db } from '@/db';
import { loadTomadas } from '@/lib/alumna/camino';
import { porMes } from '@/lib/alumna/camino-vista';
import { coachViews } from '@/lib/alumna/horario';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Todas mis clases' };

/** Todas mis clases (`PINTA.lista`): solo en lista, por mes. */
export default async function ListaPage() {
  const alumna = await requireAlumna();
  const lista = await loadTomadas(db, alumna.id);
  const coaches = await coachViews(db, [...new Set(lista.map((t) => t.coachId))]);
  const cortos = Object.fromEntries(coaches.map((c) => [c.id, c.short]));
  const n = lista.length;
  return (
    <AppColumns>
      <div className="flex flex-col gap-6">
        <Link href="/mis-clases/camino" aria-label="Regresar a Tu camino" className="grid size-11 place-items-center rounded-full bg-(--a-card) lg:hidden">
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <div className="flex flex-col gap-2">
          <p className={ET}>
            <Link href="/mis-clases/camino" className={aInlineLink}>
              Tu camino
            </Link>{' '}
            · Todas mis clases
          </p>
          <h1 className="font-heading text-[27px] leading-[1.1] tracking-[-0.025em] [&_em]:text-em">
            {n === 0 ? (
              <>
                Todas mis <em>clases</em>
              </>
            ) : (
              <>
                {n} {n === 1 ? 'clase' : 'clases'} <em>{n === 1 ? 'tomada' : 'tomadas'}</em>
              </>
            )}
          </h1>
        </div>
        {n === 0 ? (
          <section className="flex flex-col items-center gap-3 rounded-[24px] bg-(--a-card) p-6 text-center shadow-(--a-card-shadow)">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-sand)">
              <CalendarDays className="size-5" strokeWidth={1.6} />
            </span>
            <p className="text-(--a-txt2) [text-wrap:balance]">Aún no has tomado clases. Aquí va a quedar cada una, con su fecha y su coach.</p>
            <Link href="/" className={aButton({ size: 'sm' })}>
              Ver el horario
            </Link>
          </section>
        ) : (
          <ListaMeses meses={porMes(lista, studioDate(new Date()))} cortos={cortos} />
        )}
      </div>
    </AppColumns>
  );
}
