import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, classLabel, inBookingTx, lockClass, notifyStudent, packageOf, type BookingActor } from './core';
import { notices } from './notices';

/** Solo el equipo (2B) o el sistema cancelan una clase; nunca una alumna. */
export type StudioActor = Exclude<BookingActor, { kind: 'alumna' }>;

/**
 * El estudio cancela una clase (regla 10): todas sus reservas en pie regresan a su paquete, sin importar cuánto
 * falte (en el Ilimitado queda libre el día), su lista de espera se cierra sin avisos de tiempo y se avisa a cada
 * alumna que tenía lugar. Una reserva que la alumna ya había cancelado tarde no se toca: esa clase ya se había
 * perdido. La pantalla llega en la 2B.
 */
export async function cancelClass(db: Db, actor: StudioActor, input: { classId: string; reason?: string }, now: Date): Promise<{ returned: number }> {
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
    // La fila se cierra en silencio, también las ofertas en pie o ya pasadas de su hora: no hay «Se acabó el tiempo».
    await tx
      .update(waitlistEntry)
      .set({ status: 'vencida', updatedAt: now })
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    return { returned: rows.length };
  });
}
