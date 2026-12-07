import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { markAttendance, type Mark } from '@/lib/booking/attendance';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, dayLabelShort, dayMonth, laHora, studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { MIN, SIN_PERMISO, acceso, termino, type Acceso, type ClaseParaAcceso, type Equipo } from './acceso';

export const claseEnTexto = (c: { localDate: string; startsAt: Date }) => `la clase del ${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

const SOLO_LA_COACH = 'Solo la coach de la clase pasa lista.';
/** La coach de la clase con «Pasar lista» pero sin «Ver sus clases» (casos de Fable del panel, 12): es suya, así que se le dice. */
const SIN_VER_SUS_CLASES = 'Para pasar lista te falta el permiso «Ver sus clases». Pídele acceso a gerencia.';

/**
 * «las 7:30 AM» si abre hoy; «mañana a las 7:30 AM» o «el mié 25 nov a las 7:30 AM» si no (casos de Fable del panel, 16):
 * a las 9:00, «desde las 7:30» de otro día se leería como una hora que ya pasó. El día es el de la hora en que abre.
 */
function desdeCuando(abre: Date, now: Date): string {
  const dia = studioDate(abre);
  const hora = laHora(studioTime(abre));
  if (dia === studioDate(now)) return hora;
  if (dia === addDays(studioDate(now), 1)) return `mañana a ${hora}`;
  return `el ${dayLabelShort(dia).toLowerCase()} a ${hora}`;
}

/** Por qué no puede marcar ni corregir esta lista (con la clase como se leyó o ya bloqueada): el mismo texto en las dos. */
function porQueNo(e: Equipo, c: ClaseParaAcceso, a: Acceso, now: Date, rules: Pick<BookingRules, 'listaAbreMinutos'>): string {
  if (a.esSuya && e.permissions.has('lista.pasar')) {
    const abre = new Date(c.startsAt.getTime() - rules.listaAbreMinutos * MIN);
    if (now < abre) return `Podrás pasar lista desde ${desdeCuando(abre, now)}.`;
    return 'Esta lista ya solo la corrige Gerencia.';
  }
  if (e.permissions.has('lista.corregir') && !termino(c, now)) return 'Podrás corregirla cuando termine la clase.';
  // Tiene «Pasar lista» pero no da esta clase (Recepción a la que se lo marcaron; casos de Fable del panel, 12).
  if (e.permissions.has('lista.pasar') && !a.esSuya) return SOLO_LA_COACH;
  return SIN_PERMISO;
}

const CANCELADA = 'El estudio canceló esta clase.';

export async function pasarLista(db: Db, e: Equipo, input: { bookingId: string; mark: Mark }, now: Date) {
  const [row] = isUuid(input.bookingId)
    ? await db.select({ c: classSession }).from(booking).innerJoin(classSession, eq(classSession.id, booking.classId)).where(eq(booking.id, input.bookingId))
    : [];
  const rules = await getBookingRules(db);
  const a = row ? acceso(e, row.c, now, rules) : null;
  // Su clase, con «Pasar lista» y sin «Ver sus clases»: le falta ese permiso; si el estudio la canceló, eso primero.
  if (row && !a?.ver && e.coachId !== null && e.coachId === row.c.coachId && e.permissions.has('lista.pasar')) {
    throw new UserFacingError(row.c.status !== 'programada' ? CANCELADA : SIN_VER_SUS_CLASES);
  }
  if (!row || !a?.ver) throw new UserFacingError('No encontramos esa reserva.');
  if (row.c.status !== 'programada') throw new UserFacingError(CANCELADA);
  if (!a.pasarLista && !a.corregirLista) throw new UserFacingError(porQueNo(e, row.c, a, now, rules));
  // Con la clase ya bloqueada se vuelve a mirar el acceso: si entre tanto le cambiaron la coach (tarea 11), la de antes
  // ya no marca; si la movieron más tarde, se le dice desde qué hora. Gerencia corrigiendo no depende de la coach.
  let b: Acceso = a;
  const r = await markAttendance(
    db,
    { kind: 'equipo', id: e.id },
    input,
    now,
    (cls) => {
      b = acceso(e, cls, now, rules);
      if (b.pasarLista || b.corregirLista) return;
      throw new UserFacingError(a.esSuya && !b.esSuya ? 'Esta clase ya no es tuya.' : porQueNo(e, cls, b, now, rules));
    },
    // A la bitácora («Lo último») va toda corrección (decisión 14), en la misma transacción y con la clase bloqueada: la
    // de quien corrige con la clase terminada y la de la coach cuando el reloj ya la cerró (ya le quitó o le regresó la
    // clase a la alumna). Pasar lista no: es de todos los días.
    async (tx, cls, { cerrada }) => {
      if (b.pasarLista && !cerrada) return;
      await logAudit(tx, { actorId: e.id, action: 'lista.corregir', entity: 'clase', entityId: cls.id, summary: `Corrigió la lista de ${claseEnTexto(cls)}` });
    },
  );
  return { status: r.status, attendance: r.attendance };
}
