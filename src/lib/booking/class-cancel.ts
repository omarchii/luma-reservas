import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, student, waitlistEntry } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { SIN_MARCA, addMovement, assertStudio, classLabel, inBookingTx, lockClass, notifyStudent, packageOf, type StudioActor } from './core';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { getBookingRules } from './rules';
import { studioDate, studioTime } from './time';

/**
 * El estudio cancela una clase (regla 10): todas sus reservas en pie regresan a su paquete, sin importar cuánto
 * falte (en el Ilimitado queda libre el día), su lista de espera se cierra sin avisos de tiempo y se avisa a cada
 * alumna que tenía lugar. A la que ya la había cancelado tarde se le regresa lo que le costó, y se le avisa (duda 3
 * de Fable, decidido por el usuario el 2026-12-04). A cada alumna que le regresó una clase se le acomoda la fila
 * (regla 1, revisión C2).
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
    // Las que ella ya había cancelado tarde (duda 3 de Fable, decidido por el usuario el 2026-12-04): la clase no se da,
    // así que se le regresa lo que le costó cancelarla tarde. Con clases, la clase a su paquete (+1, como las en pie;
    // también si el paquete ya venció o está en pausa: el saldo es siempre sus clases menos las gastadas). Con Ilimitado,
    // el día: deja de contar para el tope del día, diga lo que diga `ilimitadoTardeGastaDia`. Quedan como las que canceló
    // el estudio (`cancelada`), así ningún contador la ve gastada; la hora en que la canceló ella se queda.
    const tarde = await tx
      .select()
      .from(booking)
      .where(and(eq(booking.classId, cls.id), eq(booking.status, 'cancelada_tarde')))
      .for('no key update');
    // Cada alumna se bloquea antes de tocar nada suyo, en el orden de siempre (clases, luego alumnas, estas por id; dos
    // cancelaciones a la vez las toman en el mismo orden). Así lo que ella haga a la vez (reservar otra ese día, quitar
    // la pausa) espera a que esto se guarde y ya ve la clase regresada y el día libre, o va antes y esto la espera.
    // Se bloquea como `lockStudent`, pero sin pedir la cuenta activa: una dada de baja no hace fallar la cancelación de
    // toda la clase, y su fila queda al día si la vuelven a activar.
    const alumnas = [...new Set([...rows, ...tarde].map((b) => b.studentId))].sort();
    for (const studentId of alumnas) await tx.select({ id: student.id }).from(student).where(eq(student.id, studentId)).for('no key update');
    for (const b of rows) {
      await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
      await addMovement(tx, actor, { pkg: await packageOf(tx, b.packageId), studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
      await notifyStudent(tx, b.studentId, notices.claseCancelada(b.id, label));
    }
    // Un solo aviso por alumna en esta clase: si tenía una en pie, el de siempre; si no, uno de «cancelaste tarde» aunque
    // la haya cancelado tarde más de una vez (revisiones del 2026-12-05). Lo de cada cancelada tarde se regresa igual.
    const avisadas = new Set(rows.map((b) => b.studentId));
    const tardeGastaDia = tarde.length > 0 && (await getBookingRules(tx)).ilimitadoTardeGastaDia;
    for (const b of tarde) {
      await tx.update(booking).set({ status: 'cancelada', updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
      const pkg = await packageOf(tx, b.packageId);
      await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
      // Con Ilimitado y el ajuste apagado, cancelar tarde no le gastó el día: no hay nada que decirle. Si volvió a
      // reservar esta misma clase, ya le llegó el aviso de siempre: uno solo (revisión del 2026-12-05, decidido por el
      // usuario); lo de la cancelada tarde se le regresa igual, sin otro aviso.
      if (!avisadas.has(b.studentId) && (pkg.classes !== null || tardeGastaDia)) {
        avisadas.add(b.studentId);
        await notifyStudent(tx, b.studentId, notices.claseCanceladaTarde(b.id, cls.localDate, studioTime(cls.startsAt), pkg.classes === null));
      }
    }
    // Regla 1: a cada alumna que le regresó una clase se le acomoda la fila (ya bloqueada arriba).
    const today = studioDate(now);
    for (const studentId of alumnas) await acomodarFila(tx, studentId, today);
    // La fila se cierra en silencio, también las ofertas en pie o ya pasadas de su hora: no hay «Se acabó el tiempo».
    await tx
      .update(waitlistEntry)
      .set({ status: 'vencida', updatedAt: now })
      .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
    return { returned: rows.length + tarde.length };
  });
}
