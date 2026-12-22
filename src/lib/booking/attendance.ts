import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, packageAdjustment, studentNotification } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { inBookingTx, lockClass, lockStudentRow, notifyStudent, type ClassRow } from './core';
import { milestonesReached } from './decide';
import { notices } from './notices';
import { getBookingRules, type BookingRules } from './rules';

export type Mark = 'llego' | 'falta' | 'sin_marcar';

/**
 * Regla 12: con una reserva suya recién pasada a tomada, le avisa la meta a la que llegó (una vez: la clave es la meta).
 * Bloquea a la alumna antes de contar (va después de la clase, en el orden de siempre): si el reloj cierra una clase
 * suya mientras se corrige otra, la segunda cuenta ya con la primera guardada y no se salta una meta. Sin pedir la
 * cuenta activa, como `cancelClass`: una dada de baja no hace fallar el cierre.
 */
export async function revisarMetas(tx: Tx, studentId: string, rules: Pick<BookingRules, 'metas'>) {
  await lockStudentRow(tx, studentId);
  const [{ total }] = await tx
    .select({ total: sql<number>`count(*)::int` })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')));
  const metas = [...rules.metas].sort((a, b) => a - b);
  for (const m of milestonesReached(total - 1, total, metas)) await notifyStudent(tx, studentId, notices.meta(m, metas.find((x) => x > m) ?? null));
}

/**
 * Cuando el estudio cancela una clase que el reloj ya le había contado como tomada (casos de Fable del panel, 1), las
 * metas de su bandeja por encima de las clases que de verdad lleva ya no son ciertas: se quitan. Así Tu camino no le
 * celebra una meta que no tiene, y cuando la alcance de verdad el aviso vuelve a entrar (su clave es la meta). Una meta
 * que ya celebró no se le vuelve a celebrar (`celebratedGoal` no se toca). Las metas van a la bandeja y, desde R23, también
 * al celular (sin correo): lo que ya sonó en el celular no se puede quitar; la conducta no cambia, solo se quita de la bandeja. Con la alumna ya bloqueada.
 */
export async function quitarMetasQueYaNoTiene(tx: Tx, studentId: string) {
  const [{ total }] = await tx
    .select({ total: sql<number>`count(*)::int` })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')));
  const suyas = await tx
    .select({ id: studentNotification.id, key: studentNotification.dedupeKey })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, 'meta')));
  const sobran = suyas.filter((m) => /^meta:\d+$/.test(m.key) && Number(m.key.slice(5)) > total).map((m) => m.id);
  if (sobran.length > 0) await tx.delete(studentNotification).where(inArray(studentNotification.id, sobran));
}

/**
 * Pase de lista (panel). Antes de que el reloj cierre la clase solo anota (`attendance`): la reserva sigue `reservada` y
 * ninguna pantalla de la alumna cambia; al cerrar, la falta queda `falta` y lo demás `tomada` (regla 9). Ya cerrada,
 * también cambia el estado: «sin marcar» vuelve a contar como tomada. Quién puede lo decide `src/lib/equipo/lista.ts`.
 * `attendanceAt` y `attendanceBy` van siempre con `attendance`: se ponen y se quitan juntas (la base no lo exige).
 * Si la marca no cambia nada (misma marca y mismo estado) no escribe ni llama a `alGuardar`: `cambio` va en falso. Vale
 * también antes del cierre (casos de Fable del panel, 15): tocar la misma marca no reescribe su hora ni llena la bitácora.
 * `revisar` corre con la clase ya bloqueada: quien llama vuelve a comprobar ahí el acceso (la coach pudo cambiar entre
 * su lectura y el candado, tarea 11) y lanza si ya no puede. `alGuardar` corre en la misma transacción, con la clase
 * bloqueada, solo si la marca cambió algo: ahí quien llama escribe la bitácora (si falla, no se guarda nada).
 */
export async function markAttendance(
  db: Db,
  actor: { kind: 'equipo'; id: string },
  input: { bookingId: string; mark: Mark },
  now: Date,
  revisar?: (cls: ClassRow) => void,
  alGuardar?: (tx: Tx, cls: ClassRow, r: { cerrada: boolean }) => Promise<void>,
) {
  const NO_ESTA = 'No encontramos esa reserva.';
  const [seen] = isUuid(input.bookingId) ? await db.select({ classId: booking.classId, studentId: booking.studentId }).from(booking).where(eq(booking.id, input.bookingId)) : [];
  if (!seen) throw new UserFacingError(NO_ESTA);
  return inBookingTx(db, async (tx) => {
    const rules = await getBookingRules(tx);
    const cls = await lockClass(tx, seen.classId);
    if (cls.status !== 'programada') throw new UserFacingError('El estudio canceló esta clase.');
    revisar?.(cls);
    // Como en cancelClass: se bloquea a la alumna sin pedir su cuenta activa.
    await lockStudentRow(tx, seen.studentId);
    const [b] = await tx.select().from(booking).where(eq(booking.id, input.bookingId)).for('no key update');
    // La reserva se leyó sin candado: si entre tanto se cambió a otra clase, el candado tomado es el de la clase equivocada.
    if (!b || b.classId !== cls.id) throw new UserFacingError(NO_ESTA);
    if (b.status === 'cancelada' || b.status === 'cancelada_tarde') throw new UserFacingError('Esta reserva ya está cancelada.');
    const attendance = input.mark === 'sin_marcar' ? null : input.mark;
    const cerrada = cls.closedAt !== null;
    const status = cerrada ? (attendance === 'falta' ? 'falta' : 'tomada') : b.status;
    // Si el equipo ya le devolvió esta clase (devolver, panel de Alumnas), no puede quedar además como tomada: primero se
    // deshace la devolución. La devolución bloquea esta misma clase, así que las dos no se cruzan.
    if (b.status !== 'tomada' && status === 'tomada') {
      const [devuelta] = await tx
        .select({ id: packageAdjustment.id })
        .from(packageAdjustment)
        .where(and(eq(packageAdjustment.bookingId, b.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
      if (devuelta) throw new UserFacingError('Esa clase ya se le devolvió.');
    }
    if (b.attendance === attendance && b.status === status) return { status, attendance, cerrada, cambio: false };
    await tx
      .update(booking)
      .set({ attendance, attendanceAt: attendance ? now : null, attendanceBy: attendance ? actor.id : null, status, updatedAt: now })
      .where(eq(booking.id, b.id));
    if (b.status !== 'tomada' && status === 'tomada') await revisarMetas(tx, b.studentId, rules);
    await alGuardar?.(tx, cls, { cerrada });
    // `cerrada`: el reloj ya había cerrado la clase, así que esto cambió el estado de la reserva (va a la bitácora).
    return { status, attendance, cerrada, cambio: true };
  });
}
