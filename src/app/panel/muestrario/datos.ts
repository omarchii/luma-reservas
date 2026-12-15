import 'server-only';
import { notFound } from 'next/navigation';
import { db } from '@/db';
import { cancelKind } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { claseParaEquipo, diaParaEquipo, type ClaseEquipo } from '@/lib/equipo/dia';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { existeElMuestrario } from '@/lib/panel/muestrario';
import { requireMember } from '@/lib/session';

/** Fuera de pruebas, «no existe». La llaman el layout y cada página (Next pinta los dos a la vez). */
export async function puertaDelMuestrario(): Promise<void> {
  if (!existeElMuestrario(process.env)) notFound();
  await requireMember();
}

export type DeMuestra = { dia: string; clase: ClaseEquipo | null; permisos: string[] };

/**
 * En los próximos 8 días de la semilla, una clase a tiempo (aún se cancela sin costo, `cancelKind`) con alguien sin
 * marcar «Llegó» y un lugar libre (A3, A7, A8, A9). A tiempo, para que «Cambiarla» (solo a tiempo) salga en el
 * muestrario de A9 a cualquier hora (cambio aceptado 26).
 */
export async function claseDeMuestra(): Promise<DeMuestra> {
  const r = await runEquipoRead(async (e) => {
    const now = new Date();
    const hoy = studioDate(now);
    const reglas = await getBookingRules(db);
    for (let i = 0; i < 8; i++) {
      const dia = addDays(hoy, i);
      const c = (await diaParaEquipo(db, e, dia, now)).find(
        (x) =>
          x.status === 'programada' &&
          !x.terminada &&
          cancelKind(x.startsAt, now, reglas) === 'a_tiempo' &&
          x.lugares.some((l) => l.reserva && l.reserva.attendance !== 'llego') &&
          x.lugares.some((l) => !l.reserva && !l.apartado),
      );
      if (c) return { dia, clase: await claseParaEquipo(db, e, c.id, now), permisos: [...e.permissions] };
    }
    return { dia: hoy, clase: null, permisos: [...e.permissions] };
  }, 'claseDeMuestra');
  if (!r.ok) throw new Error(r.message);
  return r.data;
}
