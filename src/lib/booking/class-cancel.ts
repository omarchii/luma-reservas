import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, student, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, assertStudio, classLabel, inBookingTx, lockClass, notifyStudent, packageOf, type StudioActor } from './core';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { studioDate } from './time';

/**
 * El estudio cancela una clase (regla 10): todas sus reservas en pie regresan a su paquete, sin importar cuánto
 * falte (en el Ilimitado queda libre el día), su lista de espera se cierra sin avisos de tiempo y se avisa a cada
 * alumna que tenía lugar. Una reserva que la alumna ya había cancelado tarde no se toca: esa clase ya se había
 * perdido. A cada alumna que le regresó una clase se le acomoda la fila (regla 1, revisión C2).
 * La pantalla llega en la 2B. Solo el equipo o el sistema: una alumna nunca cancela una clase.
 */
export async function cancelClass(db: Db, actor: StudioActor, input: { classId: string; reason?: string }, now: Date): Promise<{ returned: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    // Ya terminó, aunque el reloj todavía no la haya cerrado. Durante la clase sí se puede.
    if (cls.closedAt || now.getTime() >= cls.startsAt.getTime() + cls.durationMinutes * 60_000) throw new UserFacingError('Esta clase ya terminó.');
    await tx
      .update(classSession)
      .set({ status: 'cancelada', cancelledAt: now, cancelReason: input.reason?.trim() || null })
      .where(eq(classSession.id, cls.id));
    const label = await classLabel(tx, cls);
    const rows = await tx
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')))
      .for('no key update');
    for (const b of rows) {
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now }).where(eq(booking.id, b.id));
      await addMovement(tx, actor, { pkg: await packageOf(tx, b.packageId), studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
      await notifyStudent(tx, b.studentId, notices.claseCancelada(b.id, label));
    }
    // Regla 1: a cada alumna que le regresó una clase se le acomoda la fila. Ya con la clase bloqueada (el orden de
    // siempre: clases, luego alumnas); las alumnas por id, para que dos cancelaciones a la vez las tomen en el mismo orden.
    // Se bloquea como `lockStudent`, pero una cuenta dada de baja no hace fallar la cancelación de toda la clase:
    // nadie mueve sus paquetes (todas sus operaciones pasan por `lockStudent`), así que su fila se deja como está.
    const today = studioDate(now);
    for (const studentId of [...new Set(rows.map((b) => b.studentId))].sort()) {
      const [who] = await tx.select({ active: student.active }).from(student).where(eq(student.id, studentId)).for('no key update');
      if (who?.active) await acomodarFila(tx, studentId, today);
    }
    // La fila se cierra en silencio, también las ofertas en pie o ya pasadas de su hora: no hay «Se acabó el tiempo».
    await tx
      .update(waitlistEntry)
      .set({ status: 'vencida', updatedAt: now })
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    return { returned: rows.length };
  });
}
