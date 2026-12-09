import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, notification, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { coachShortName } from '@/lib/booking/coach-name';
import { laHora, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { PUEDEN_AVISAR, SIN_PERMISO, type Equipo } from '../acceso';
import { TIPOS_AVISO_CLASE, refDeLaClave, type TipoAvisoClase } from '../entrega';
import { sinEnterarse } from './te-esperan';

/** El candado de «Ya se enteró» para un aviso. En minúsculas: un uuid en mayúsculas es el mismo aviso. */
export const candadoAviso = (avisoId: string) => `luma:aviso.enterada:${avisoId.toLowerCase()}`;

const QUE: Record<TipoAvisoClase, string> = {
  clase_cancelada: 'cancelada',
  clase_movida: 'que se movió',
  coach_cambiada: 'que cambió de coach',
  espera_movida: 'que se movió',
  lugar_cambiado: 'en la que cambió su reformer',
  reserva_cancelada: 'en la que se canceló su reserva',
};

/**
 * Lo que enseña la hoja «no se ha enterado» (spec, sección 6). El teléfono sale de `entregaDeAvisos` (`entrega.ts`), que
 * lo da a quien ve la clase y puede cambiarla o reservar por alumnas: los permisos de la tarjeta (spec, 5.2 y 9).
 */
export type NoSeEntero = {
  avisoId: string;
  que: TipoAvisoClase;
  alumna: { id: string; name: string; lastName: string; phone: string | null };
  clase: { id: string; localDate: string; time: string; startsAt: Date; coach: string; movidaDe: string | null };
};

/** La clase del aviso: la de la reserva o la de la fila de espera que lleva su clave (`refDeLaClave`). */
async function claseDelAviso(db: DbOrTx, dedupeKey: string): Promise<string | null> {
  const ref = refDeLaClave(dedupeKey);
  if (!ref) return null;
  const [deReserva] = await db.select({ classId: booking.classId }).from(booking).where(sql`${booking.id}::text = ${ref}`);
  if (deReserva) return deReserva.classId;
  const [deFila] = await db.select({ classId: waitlistEntry.classId }).from(waitlistEntry).where(sql`${waitlistEntry.id}::text = ${ref}`);
  return deFila?.classId ?? null;
}

/**
 * Un aviso de clase que sigue pidiendo «no se ha enterado»; si no, null. La regla es la de la tarjeta (`sinEnterarse`
 * de `te-esperan.ts`, sobre la clase del aviso): su último aviso de esa clase, en «no le llegó», sin abrir, sin «Ya se
 * enteró» y con la clase por empezar. Así la hoja y la tarjeta no pueden contar distinto.
 */
async function una(db: DbOrTx, e: Equipo, id: string, now: Date): Promise<NoSeEntero | null> {
  if (!PUEDEN_AVISAR.some((p) => e.permissions.has(p))) throw new UserFacingError(SIN_PERMISO);
  if (!isUuid(id)) return null;
  // Como lo guarda Postgres: así se encuentra entre los de la tarjeta y el renglón de la bitácora (texto) es el mismo.
  const avisoId = id.toLowerCase();
  const [n] = await db
    .select({ dedupeKey: studentNotification.dedupeKey })
    .from(studentNotification)
    .where(and(eq(studentNotification.id, avisoId), inArray(studentNotification.kind, [...TIPOS_AVISO_CLASE])));
  const classId = n ? await claseDelAviso(db, n.dedupeKey) : null;
  if (!classId) return null;
  const x = (await sinEnterarse(db, e, now, classId)).find((y) => y.avisoId === avisoId);
  if (!x) return null;
  const [c] = await db
    .select({ movedFrom: classSession.movedFrom, coach: teamMember.name })
    .from(classSession)
    .leftJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(eq(classSession.id, classId));
  return {
    avisoId, que: x.tipo, alumna: x.alumna,
    clase: {
      id: x.clase.id, localDate: x.clase.localDate, time: studioTime(x.clase.startsAt), startsAt: x.clase.startsAt,
      // La hoja dice «con Mary Tere», no el nombre completo.
      coach: c?.coach ? coachShortName(c.coach) : '', movidaDe: c?.movedFrom ? studioTime(c.movedFrom) : null,
    },
  };
}

/**
 * La hoja «no se ha enterado». Si ya no aplica, lanza «Ya no hace falta avisarle.»: la pantalla cierra la hoja, enseña
 * ese texto y quita la tarjeta (spec, sección 6).
 */
export async function leerNoSeEntero(db: DbOrTx, e: Equipo, input: { avisoId: string }, now: Date): Promise<NoSeEntero> {
  const r = await una(db, e, input.avisoId, now);
  if (!r) throw new UserFacingError('Ya no hace falta avisarle.');
  return r;
}

/**
 * «Ya se enteró»: un renglón en la bitácora (`aviso.enterada`, sobre el aviso de la alumna) que quita la tarjeta para todo
 * el equipo. Nunca toca el `readAt` de la alumna. En una transacción con un candado por aviso: si dos lo tocan a la vez,
 * el segundo espera, ya ve el renglón del primero y no escribe; queda uno. Si ya no aplica, no hace nada.
 */
export async function yaSeEntero(db: Db, e: Equipo, input: { avisoId: string }, now: Date): Promise<{ hecho: boolean }> {
  if (!PUEDEN_AVISAR.some((p) => e.permissions.has(p))) throw new UserFacingError(SIN_PERMISO);
  if (!isUuid(input.avisoId)) return { hecho: false }; // antes del candado: basura no toma candados
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${candadoAviso(input.avisoId)}))`);
    const r = await una(tx, e, input.avisoId, now);
    if (!r) return { hecho: false };
    await logAudit(tx, {
      actorId: e.id, action: 'aviso.enterada', entity: 'student_notification', entityId: r.avisoId,
      summary: `Le avisó a ${r.alumna.name} de la clase ${QUE[r.que]} de ${laHora(r.clase.time)}`,
    });
    return { hecho: true };
  });
}

/**
 * «Ya lo vi»: marca leídos todos los avisos propios de la misma clase que ese (el mismo `refId`), como la tarjeta, que
 * junta los de una clase. Solo los suyos: el de otra persona es `hecho: false` y no cambia nada.
 */
export async function enterada(db: DbOrTx, e: Equipo, input: { avisoId: string }, now: Date): Promise<{ hecho: boolean }> {
  if (!isUuid(input.avisoId)) return { hecho: false };
  const [n] = await db.select({ refId: notification.refId }).from(notification).where(and(eq(notification.id, input.avisoId), eq(notification.userId, e.id)));
  if (!n) return { hecho: false };
  // Sin `refId` (no es de una clase), solo ese.
  const mismos = n.refId ? eq(notification.refId, n.refId) : eq(notification.id, input.avisoId);
  await db.update(notification).set({ readAt: now }).where(and(eq(notification.userId, e.id), mismos, isNull(notification.readAt)));
  return { hecho: true };
}
