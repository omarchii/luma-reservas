import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, studentPackage } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, assertStudio, inBookingTx, lockStudent, type StudioActor } from './core';
import { addDays, studioDate } from './time';

/**
 * Le da un paquete a una alumna. En el 2a lo usan el script y las pruebas; recepción (2B) y el pago (3) llamarán a esta misma.
 * Empieza hoy (o en `startsOn`) y vence a los días de su vigencia: del 23 de noviembre, 30 días, al 23 de diciembre.
 * Solo el equipo o el sistema: una alumna nunca se da un paquete.
 */
export async function grantPackage(db: Db, actor: StudioActor, input: { studentId: string; typeKey: string; startsOn?: string }, now: Date): Promise<string> {
  assertStudio(actor, 'Ese paquete no existe.');
  return inBookingTx(db, async (tx) => {
    await lockStudent(tx, input.studentId);
    const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
    if (!type) throw new UserFacingError('Ese paquete no existe.');
    if (type.isTrial) {
      const before = await tx
        .select({ id: studentPackage.id })
        .from(studentPackage)
        .where(and(eq(studentPackage.studentId, input.studentId), eq(studentPackage.typeId, type.id)))
        .limit(1);
      if (before.length > 0) throw new UserFacingError('La clase muestra es una sola vez.');
    }
    const startsOn = input.startsOn ?? studioDate(now);
    const [pkg] = await tx
      .insert(studentPackage)
      .values({
        studentId: input.studentId,
        typeId: type.id,
        name: type.name,
        classes: type.classes,
        startsOn,
        expiresOn: addDays(startsOn, type.validityDays),
        validityDays: type.validityDays,
        origin: actor.kind === 'equipo' ? 'recepcion' : 'script',
        createdBy: actor.kind === 'equipo' ? actor.id : null,
      })
      .returning({ id: studentPackage.id, classes: studentPackage.classes });
    await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: type.classes ?? 0, reason: 'alta' });
    return pkg.id;
  });
}
