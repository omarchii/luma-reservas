import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ClaseNoEstaHoja, ClaseNoEstaRail } from '@/components/alumna/reservar/clase-no-esta';
import { LugarRail } from '@/components/alumna/reservar/lugar-panel';
import { LugarSheet } from '@/components/alumna/reservar/lugar-sheet';
import { SinClasesAviso } from '@/components/alumna/reservar/sin-clases';
import { db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { noClassesNoticeDue } from '@/lib/alumna/preferencias';
import { getAlumna } from '@/lib/alumna/session';
import { lastPackage, noClassesLead, palomitas, vencioTexto } from '@/lib/alumna/sin-clases';
import { isUuid } from '@/lib/validation';
import { HorarioConCuenta } from '../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Elige tu lugar' };

/** Elegir lugar: el horario con la clase marcada, y encima la hoja (celular) o en la columna derecha (computadora). */
export default async function ClasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar; al terminar regresa aquí (Conócete dice «Guardar y elegir mi lugar»).
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}`)}`);
  const clase = await loadClase(db, id, alumna.id, new Date());
  if (!clase) {
    // Lectura 28: una dirección que no es de una clase da 404; una clase que ya no existe sale como «ya no está en el horario».
    if (!isUuid(id)) notFound();
    return <HorarioConCuenta alumna={alumna} rail={<ClaseNoEstaRail />} railLabel="Tu reserva" overlay={<ClaseNoEstaHoja />} />;
  }
  // Lectura 9: el aviso al centro a quien se le acabaron las clases, una vez cada vez que se le acaban. Las siguientes
  // veces, el botón apagado. Quien nunca ha tenido paquete no lo ve (corrección 3, aprobada por el usuario).
  if (!clase.closed && clase.credit.kind === 'sin' && clase.credit.reason === 'terminado' && (await noClassesNoticeDue(db, alumna.id))) {
    const last = await lastPackage(db, alumna.id, new Date());
    const vencio = vencioTexto(last);
    return <HorarioConCuenta alumna={alumna} dia={clase.date} overlay={<SinClasesAviso lead={noClassesLead(last)} palomitas={vencio ? null : palomitas(last)} vencio={vencio} dia={clase.date} />} />;
  }
  return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<LugarRail clase={clase} />} railLabel="Tu reserva" overlay={<LugarSheet clase={clase} />} />;
}
