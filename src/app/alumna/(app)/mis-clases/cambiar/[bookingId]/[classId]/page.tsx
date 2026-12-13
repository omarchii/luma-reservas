import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { CambioEncabezado } from '@/components/alumna/mis-clases/cambio-encabezado';
import { CambioLugarRail, CambioLugarSheet, type CambioLugarProps } from '@/components/alumna/mis-clases/cambio-lugar';
import { db } from '@/db';
import { loadCambio, loadCambioHecho } from '@/lib/alumna/cambiar-clase';
import { deAhoraTexto } from '@/lib/alumna/cambio-vista';
import { loadClase } from '@/lib/alumna/clase';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';
import { isUuid } from '@/lib/validation';
import { HorarioConCuenta } from '../../../../horario-con-cuenta';

// Con una dirección que no es de una clase, la página llama a notFound() y Next pone este título: el de la 404.
export async function generateMetadata({ params }: { params: Promise<{ bookingId: string; classId: string }> }): Promise<Metadata> {
  return { title: isUuid((await params).classId) ? 'Cambia tu clase' : 'No encontramos esa página' };
}

/** Paso 2: el lugar en la clase nueva, sobre el mismo horario (la hoja en celular, la columna en computadora). */
export default async function CambiarLugarPage({ params }: { params: Promise<{ bookingId: string; classId: string }> }) {
  const { bookingId, classId } = await params;
  const alumna = await requireAlumna();
  const now = new Date();
  const paso1 = `/mis-clases/cambiar/${bookingId}`;
  const cambio = await loadCambio(db, alumna.id, bookingId, now);
  // Al cambiarse, la acción vuelve a pedir esta página y la reserva vieja ya no está en pie: si se cambió a esta clase,
  // la pantalla sigue igual («Me quedo con el 5» u otro lugar). Si no es suya o se canceló, a Mis clases.
  const hecho = cambio ? null : await loadCambioHecho(db, alumna.id, bookingId, classId);
  const viene = cambio?.desde ?? hecho;
  if (!viene) redirect('/mis-clases');
  if (cambio && (cambio.cerrado || classId === cambio.desde.classId)) redirect(paso1);
  const [clase, desde] = await Promise.all([loadClase(db, classId, alumna.id, now), loadClase(db, viene.classId, alumna.id, now)]);
  if (!clase) {
    if (!isUuid(classId)) notFound();
    redirect(paso1);
  }
  // `cambio.fuera` trae el texto de `fueraDelPaquete` para cada fecha del horario que no cabe en ninguno de sus paquetes
  // (con varios dice «tus paquetes»); `fueraOtra` es el genérico de esa misma función, por si la fecha no estaba.
  const fuera = !cambio || cambio.fechas.includes(clase.date) ? null : (cambio.fuera[clase.date] ?? cambio.fueraOtra);
  const props: CambioLugarProps = { clase, bookingId, desde: { date: viene.date, time: viene.time }, fuera, today: studioDate(now), paso1 };
  return (
    <HorarioConCuenta
      alumna={alumna}
      dia={clase.date}
      selectedId={clase.id}
      claseHref={`${paso1}/`}
      listaDeEspera={false}
      encabezado={<CambioEncabezado ahora={deAhoraTexto(viene)} coach={desde?.coach.short ?? null} />}
      rail={<CambioLugarRail {...props} />}
      railLabel="Tu nueva clase"
      overlay={<CambioLugarSheet {...props} />}
    />
  );
}
