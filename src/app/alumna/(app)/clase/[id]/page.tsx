import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { LugarRail } from '@/components/alumna/reservar/lugar-panel';
import { LugarSheet } from '@/components/alumna/reservar/lugar-sheet';
import { db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { getAlumna } from '@/lib/alumna/session';
import { HorarioConCuenta } from '../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Elige tu lugar' };

/** Elegir lugar: el horario con la clase marcada, y encima la hoja (celular) o en la columna derecha (computadora). */
export default async function ClasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar; al terminar regresa aquí (Conócete dice «Guardar y elegir mi lugar»).
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}`)}`);
  const clase = await loadClase(db, id, alumna.id, new Date());
  if (!clase) notFound();
  return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<LugarRail clase={clase} />} railLabel="Tu reserva" overlay={<LugarSheet clase={clase} />} />;
}
