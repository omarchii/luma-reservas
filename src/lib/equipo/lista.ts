import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { markAttendance, type Mark } from '@/lib/booking/attendance';
import { getBookingRules } from '@/lib/booking/rules';
import { dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { SIN_PERMISO, acceso, termino, type Equipo } from './acceso';

const MIN = 60_000;
export const claseEnTexto = (c: { localDate: string; startsAt: Date }) => `la clase del ${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

export async function pasarLista(db: Db, e: Equipo, input: { bookingId: string; mark: Mark }, now: Date) {
  const [row] = isUuid(input.bookingId)
    ? await db.select({ c: classSession }).from(booking).innerJoin(classSession, eq(classSession.id, booking.classId)).where(eq(booking.id, input.bookingId))
    : [];
  const rules = await getBookingRules(db);
  const a = row ? acceso(e, row.c, now, rules) : null;
  if (!row || !a?.ver) throw new UserFacingError('No encontramos esa reserva.');
  if (row.c.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
  if (!a.pasarLista && !a.corregirLista) {
    const c = row.c;
    if (a.esSuya && e.permissions.has('lista.pasar')) {
      const abre = new Date(c.startsAt.getTime() - rules.listaAbreMinutos * MIN);
      if (now < abre) throw new UserFacingError(`Podrás pasar lista desde ${laHora(studioTime(abre))}.`);
      throw new UserFacingError('Esta lista ya solo la corrige Gerencia.');
    }
    if (e.permissions.has('lista.corregir') && !termino(c, now)) throw new UserFacingError('Podrás corregirla cuando termine la clase.');
    throw new UserFacingError(SIN_PERMISO);
  }
  // Con la clase ya bloqueada se vuelve a mirar el acceso: si entre tanto le cambiaron la coach (tarea 11), la de antes
  // ya no marca. Gerencia corrigiendo no depende de la coach y sigue igual.
  const r = await markAttendance(db, { kind: 'equipo', id: e.id }, input, now, (cls) => {
    const b = acceso(e, cls, now, rules);
    if (!b.pasarLista && !b.corregirLista) throw new UserFacingError(a.esSuya && !b.esSuya ? 'Esta clase ya no es tuya.' : SIN_PERMISO);
  });
  // A la bitácora («Lo último») va toda corrección (decisión 14): la de quien corrige con la clase terminada y la de la
  // coach cuando el reloj ya la cerró (ya le quitó o le regresó la clase a la alumna). Pasar lista no: es de todos los días.
  if (r.cambio && (!a.pasarLista || r.cerrada)) {
    await logAudit(db, { actorId: e.id, action: 'lista.corregir', entity: 'clase', entityId: row.c.id, summary: `Corrigió la lista de ${claseEnTexto(row.c)}` });
  }
  return { status: r.status, attendance: r.attendance };
}
