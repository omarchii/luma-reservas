import type { Metadata } from 'next';
import { MisClasesVista } from '@/components/alumna/mis-clases/mis-clases-vista';
import { db } from '@/db';
import { loadClase } from '@/lib/alumna/clase';
import { coachViews } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { pausaAQuitar } from '@/lib/alumna/mis-clases-vista';
import { requireAlumna } from '@/lib/alumna/session';
import { studioDate } from '@/lib/booking/time';

export const metadata: Metadata = { title: 'Mis clases' };

type Busqueda = { clase?: string | string[]; cancelar?: string | string[]; quitar?: string | string[]; paquete?: string | string[] };

/**
 * Mis clases. Lo que se abre encima va en la dirección: `?clase=<bookingId>` («Tu clase», con su salón leído aquí),
 * `?quitar=pausa&paquete=<packageId>` («¿Quitamos la pausa?» de ese paquete, `pausaAQuitar`) y `?cancelar=<bookingId>`
 * (la ventana de cancelar, H9). Una dirección que ya no aplica (la clase ya empezó o no es suya, ese paquete no tiene una
 * pausa que quitar) solo enseña la pantalla.
 */
export default async function MisClasesPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  const alumna = await requireAlumna();
  const now = new Date();
  const today = studioDate(now);
  const [sp, mis] = await Promise.all([searchParams, loadMisClases(db, alumna.id, now)]);
  // Las coaches de sus reservas y de sus filas en listas de espera (2e-espera), en una sola lectura.
  const coaches = await coachViews(db, [...new Set([...mis.proximas, ...mis.espera].map((c) => c.coachId))]);

  const abierta = typeof sp.clase === 'string' ? (mis.proximas.find((c) => c.bookingId === sp.clase && c.puede.cambiarLugar) ?? null) : null;
  const salon = abierta ? await loadClase(db, abierta.classId, alumna.id, now) : null;
  const pausa = pausaAQuitar(mis.paquetes, sp.quitar, sp.paquete);
  const cancela = typeof sp.cancelar === 'string' ? (mis.proximas.find((c) => c.bookingId === sp.cancelar && c.puede.cancelar !== null) ?? null) : null;

  return (
    <MisClasesVista
      mis={mis}
      coaches={coaches}
      today={today}
      tuClase={abierta && salon ? { clase: abierta, seats: salon.seats, coach: salon.coach, duration: salon.duration } : null}
      quitar={pausa ? { requestId: pausa.requestId, venceSiQuita: pausa.venceSiQuita, empieza: pausa.from > today ? pausa.from : null } : null}
      cancelar={cancela}
    />
  );
}
