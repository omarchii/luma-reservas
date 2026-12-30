import { and, eq, gte } from 'drizzle-orm';
import type { Db } from '@/db';
import { notification, student } from '@/db/schema';
import { lockStudentRow } from '@/lib/booking/core';
import { studioDate, studioInstant } from '@/lib/booking/time';
import { REF_CORREO_PAGO, notifyUsers, personasCon } from '@/lib/notifications/service';
import { hrefDeAlumna } from '@/lib/panel/alumnas/direccion';

/**
 * El aviso al estudio cuando Conekta no acepta el correo de una alumna (Parte zk, puntos 5 y 6): un renglón en la campana de quien
 * puede cobrar en Caja, que abre su ficha. Una vez al día de Cancún por alumna. Cuenta el día en que ella empezó ese pago: el reloj lo
 * vuelve a pedir cada minuto y, pasada la medianoche, eso no es un intento nuevo. Su fila, bloqueada, forma a dos intentos a la vez.
 */
export async function avisarCorreoNoAceptado(db: Db, pago: { studentId: string; createdAt: Date }, now: Date): Promise<void> {
  const refId = `${REF_CORREO_PAGO}${pago.studentId}`;
  const desde = studioInstant(studioDate(pago.createdAt), '00:00');
  await db.transaction(async (tx) => {
    await lockStudentRow(tx, pago.studentId);
    const [ya] = await tx.select({ id: notification.id }).from(notification).where(and(eq(notification.refId, refId), gte(notification.createdAt, desde))).limit(1);
    if (ya) return;
    const [alumna] = await tx.select({ name: student.name }).from(student).where(eq(student.id, pago.studentId));
    if (!alumna) return;
    await notifyUsers(tx, await personasCon(tx, 'paquetes.vender'), {
      message: `${alumna.name.trim()} no pudo pagar en línea: Conekta no acepta su correo`,
      href: hrefDeAlumna(pago.studentId),
      refId,
      createdAt: now,
    });
  });
}
