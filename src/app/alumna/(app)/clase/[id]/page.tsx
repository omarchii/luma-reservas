import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { EsperaHoja, EsperaRail } from '@/components/alumna/espera/clase-espera';
import { ClaseNoEstaHoja, ClaseNoEstaRail } from '@/components/alumna/reservar/clase-no-esta';
import { LugarRail } from '@/components/alumna/reservar/lugar-panel';
import { LugarSheet } from '@/components/alumna/reservar/lugar-sheet';
import { SinClasesAviso } from '@/components/alumna/reservar/sin-clases';
import { db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { loadEspera } from '@/lib/alumna/espera';
import { AVISO_LUGAR, momentoLista, pantallaEspera } from '@/lib/alumna/espera-textos';
import { noClassesNoticeDue } from '@/lib/alumna/preferencias';
import { getAlumna } from '@/lib/alumna/session';
import { lastPackage, noClassesLead, palomitas, vencioTexto } from '@/lib/alumna/sin-clases';
import { isUuid } from '@/lib/validation';
import { HorarioConCuenta } from '../../horario-con-cuenta';

export const metadata: Metadata = { title: 'Elige tu lugar' };

/**
 * Elegir lugar: el horario con la clase marcada, y encima la hoja (celular) o en la columna derecha (computadora).
 * Si la clase está llena, su lista de espera (2e-espera, lectura 20).
 */
export default async function ClasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const q = await searchParams;
  const uno = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);
  const aviso = uno(q.aviso);
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar; al terminar regresa aquí (Conócete dice «Guardar y elegir mi lugar»), con la marca del
  // aviso para todas si la traía (G15).
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent(`/clase/${id}${aviso === AVISO_LUGAR ? `?aviso=${AVISO_LUGAR}` : ''}`)}`);
  const now = new Date();
  // Lectura 9: primero la lista (vence lo vencido, lectura 5) y después la clase, con la misma hora.
  const espera = await loadEspera(db, id, alumna.id, now);
  const clase = await loadClase(db, id, alumna.id, now);
  if (!clase) {
    // Lectura 28: una dirección que no es de una clase da 404; una clase que ya no existe sale como «ya no está en el horario».
    if (!isUuid(id)) notFound();
    return <HorarioConCuenta alumna={alumna} rail={<ClaseNoEstaRail />} railLabel="Tu reserva" overlay={<ClaseNoEstaHoja />} />;
  }
  // La lista de espera (lectura 20): «Estás en la lista», «Se acabó el tiempo» o «Esta clase está llena». Su oferta en pie
  // («Se liberó tu lugar») es de la tarea 11: mientras, esa clase cae en lo del 2c.
  const pantalla = espera ? pantallaEspera(espera.estado, { mine: clase.mine !== null, razon: clase.razon, hayLugar: clase.seats.some((s) => s.free) }) : null;
  if (espera && pantalla && pantalla !== 'ofrecida') {
    const props = { espera, clase, pantalla, momento: momentoLista({ anotada: uno(q.anotada), aviso }) };
    return <HorarioConCuenta alumna={alumna} dia={clase.date} selectedId={clase.id} rail={<EsperaRail {...props} />} railLabel="Lista de espera" overlay={<EsperaHoja {...props} />} />;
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
