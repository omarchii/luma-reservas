import { Calendar } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { aButton } from '@/components/alumna/button';
import { EtConLiga, H1 } from '@/components/alumna/cabecera';
import { TARJETA } from '@/components/alumna/camino/camino-vista';
import { CabeceraHija, CerrarHija } from '@/components/alumna/cerrar-hija';
import { ET } from '@/components/alumna/et';
import { ListaMeses } from '@/components/alumna/camino/lista-meses';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadTomadas } from '@/lib/alumna/camino';
import { porMes } from '@/lib/alumna/camino-vista';
import { coachViews } from '@/lib/alumna/horario';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Todas mis clases' };

/** Todas mis clases (`PINTA.lista`): solo en lista, por mes; en computadora, sin columna derecha. */
export default async function ListaPage() {
  const alumna = await requireAlumna();
  const lista = await loadTomadas(db, alumna.id);
  const coaches = await coachViews(db, [...new Set(lista.map((t) => t.coachId))]);
  const cortos = Object.fromEntries(coaches.map((c) => [c.id, c.short]));
  const n = lista.length;
  return (
    <AppColumns>
      {/* Hija de Tu camino (D-32; regresa ahí, como su liga de arriba): sin campana, la ✕ en su lugar. */}
      <CabeceraHija madre={{ href: '/mis-clases/camino', nombre: 'Tu camino' }} />
      <div className="flex flex-col gap-4 lg:gap-6">
        {/* Computadora: la ✕ al final del renglón del título, donde va la campana (`ponCamp`), abajo con él (`.d2-lis .pc-tit`). */}
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            {/* La liga a Tu camino, solo en computadora (las migas); en celular la ✕ es la única salida (D-32), como en Tu camino. */}
            <EtConLiga href="/mis-clases/camino" liga="Tu camino" className="hidden lg:block">
              Todas mis clases
            </EtConLiga>
            <p className={cn(ET, 'lg:hidden')}>Todas mis clases</p>
            <h1 className={H1}>{n === 0 ? 'Todas mis clases' : `${n} ${n === 1 ? 'clase tomada' : 'clases tomadas'}`}</h1>
          </div>
          <CerrarHija href="/mis-clases/camino" nombre="Tu camino" className="hidden lg:grid" />
        </div>
        {n === 0 ? (
          <section className={cn(TARJETA, 'items-center gap-3.5 py-7 text-center')}>
            {/* `.np-i`: el ícono en un círculo blanco de 56 px. */}
            <span aria-hidden className="grid size-14 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow)">
              <Calendar className="size-6" strokeWidth={2} />
            </span>
            <p className="text-(--a-txt2)">Aún no has tomado clases. Aquí va a quedar cada una, con su fecha y su coach.</p>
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
