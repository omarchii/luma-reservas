import { Clock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { aButton } from '@/components/alumna/button';
import { CambioEncabezado, CambioRail } from '@/components/alumna/mis-clases/cambio-encabezado';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { deAhoraTexto } from '@/lib/alumna/cambio-vista';
import { loadClase } from '@/lib/alumna/clase';
import { requireAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from '../../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Cambia tu clase' };

/** Paso 1 de cambiar a otra clase: el horario con «Elige tu nueva clase» encima (H10). */
export default async function CambiarPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  const alumna = await requireAlumna();
  const now = new Date();
  const cambio = await loadCambio(db, alumna.id, bookingId, now);
  // No es suya o ya no está en pie (la canceló o la cambió en otra pestaña): a Mis clases.
  if (!cambio) redirect('/mis-clases');
  if (cambio.cerrado) {
    // Ya no se puede cambiar (se hizo tarde): se dice y no se abre el horario.
    return (
      <AppColumns>
        <div className="mx-auto flex w-full max-w-[520px] flex-col items-center gap-4 pt-10 text-center">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-(--a-card)">
            <Clock className="size-5" strokeWidth={1.6} />
          </span>
          <h1 className="font-heading text-(length:--a-l-fecha) leading-[1.1]">Ya no se puede cambiar</h1>
          <p className="text-(--a-txt2) [text-wrap:balance]">{cambio.cerrado}</p>
          <Link href="/mis-clases" className={aButton({ block: true })}>
            Volver a Mis clases
          </Link>
        </div>
      </AppColumns>
    );
  }
  const desde = await loadClase(db, cambio.desde.classId, alumna.id, now);
  if (!desde) redirect('/mis-clases');
  return (
    <HorarioConCuenta
      alumna={alumna}
      dia={cambio.desde.date}
      claseHref={`/mis-clases/cambiar/${bookingId}/`}
      listaDeEspera={false}
      encabezado={<CambioEncabezado ahora={deAhoraTexto(cambio.desde)} coach={desde.coach.short} />}
      rail={<CambioRail desde={{ date: cambio.desde.date, time: cambio.desde.time, reformer: cambio.desde.reformer, coach: desde.coach }} />}
      railLabel="Cambia tu clase"
    />
  );
}
