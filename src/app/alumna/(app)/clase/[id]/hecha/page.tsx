import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReservaHecha } from '@/components/alumna/reservar/hecha';
import { db } from '@/db';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { loadHecha } from '@/lib/alumna/hecha';
import { getAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from '../../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Reserva confirmada' };

/** Reserva hecha (lectura 12): en celular es la página; en computadora, la ventana sobre el horario. */
export default async function HechaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const alumna = await getAlumna();
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}`)}`);
  const hecha = await loadHecha(db, id, alumna.id, new Date());
  // Sin una reserva suya en pie en esa clase, no hay reserva hecha: a elegir su lugar.
  if (!hecha) redirect(`/clase/${id}`);
  return (
    <>
      <div className="hidden lg:contents">
        <HorarioConCuenta alumna={alumna} dia={hecha.date} comoInicio />
      </div>
      <ReservaHecha hecha={hecha} name={alumna.name} icono={archivosIcono(await iconoParaServir(db)).apple} />
    </>
  );
}
