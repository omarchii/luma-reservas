import { and, eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { packageType, studentPackage } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, assertStudio, inBookingTx, loadPackages, lockStudent, type StudioActor } from './core';
import { acomodarFila, ultimoDeLaFila } from './fila';
import { MuestraOtraCuentaError, candadoCelularMuestra, muestraConMismoCelular } from './muestra';
import { addDays, studioDate } from './time';

/**
 * Le da un paquete a una alumna. En el 2a lo usan el script y las pruebas; recepción (2B) y el pago (3) llamarán a esta misma.
 * Empieza hoy (o en `startsOn`) y vence a los días de su vigencia: del 23 de noviembre, 30 días, al 23 de diciembre.
 * Si ya tiene un paquete vigente con clases (o un Ilimitado), espera en fila detrás del último (regla 1), salvo la clase
 * muestra. La muestra, una vez por persona: por cuenta y por celular (`muestra.ts`).
 * Solo el equipo o el sistema: una alumna nunca se da un paquete.
 * Dentro de una transacción ya abierta (la alumna se bloquea aquí); devuelve el paquete y su tipo. `grantPackage` abre la suya.
 */
export async function grantPackageTx(
  tx: Tx,
  actor: StudioActor,
  input: { studentId: string; typeKey: string; startsOn?: string },
  now: Date,
): Promise<{ id: string; name: string; classes: number | null; validityDays: number; priceCents: number; isTrial: boolean; visible: boolean }> {
  assertStudio(actor, 'Ese paquete no existe.');
  await lockStudent(tx, input.studentId);
  // Con `for key share` (el mismo candado que la FK toma al insertar, pero desde aquí): si el paquete se está eliminando, se
  // espera y luego ya no está («Ese paquete no existe.»), en vez de chocar con la FK al insertar (crítica 1, F5).
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey)).for('key share');
  if (!type) throw new UserFacingError('Ese paquete no existe.');
  if (type.isTrial) {
    const before = await tx
      .select({ id: studentPackage.id })
      .from(studentPackage)
      .where(and(eq(studentPackage.studentId, input.studentId), eq(studentPackage.typeId, type.id)))
      .limit(1);
    if (before.length > 0) throw new UserFacingError('La clase muestra es una sola vez.');
    // Y una vez por persona: tampoco si otra cuenta con su mismo celular ya la tomó (el usuario, 2026-12-08). Su propia
    // clase, con un texto que no nombra a nadie: quien la atrapa decide qué enseñar (al equipo
    // con «Ver las alumnas», el nombre de esa cuenta).
    // Antes, el candado de su celular: si otra cuenta con el mismo la está tomando a la vez, se espera y la ve (menor 4).
    await candadoCelularMuestra(tx, input.studentId);
    const otra = await muestraConMismoCelular(tx, input.studentId);
    if (otra) throw new MuestraOtraCuentaError(otra);
  }
  // Regla 1: si ya tiene uno vigente con clases (o un Ilimitado), este espera en fila detrás del último. Con una fecha
  // fija (`startsOn`: el script y las pruebas) no entra en fila: quien lo da ya decidió sus fechas. La clase muestra
  // tampoco: es para probar y empieza hoy (revisión, menor 4).
  const today = studioDate(now);
  const leader = input.startsOn || type.isTrial ? null : ultimoDeLaFila(await loadPackages(tx, input.studentId), today);
  // En fila, la fecha provisional de arranque: el día siguiente al vencimiento del de adelante (`acomodarFila` la afina).
  const startsOn = input.startsOn ?? (leader ? addDays(leader.expiresOn, 1) : today);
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
      followsId: leader?.id ?? null,
      origin: actor.kind === 'equipo' ? 'recepcion' : 'script',
      createdBy: actor.kind === 'equipo' ? actor.id : null,
    })
    .returning({ id: studentPackage.id, classes: studentPackage.classes });
  await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: type.classes ?? 0, reason: 'alta' });
  if (leader) await acomodarFila(tx, input.studentId, today);
  return { id: pkg.id, name: type.name, classes: type.classes, validityDays: type.validityDays, priceCents: type.priceCents, isTrial: type.isTrial, visible: type.visible };
}

/** Lo mismo que `grantPackageTx`, en su propia transacción. Devuelve el id del paquete. */
export async function grantPackage(db: Db, actor: StudioActor, input: { studentId: string; typeKey: string; startsOn?: string }, now: Date): Promise<string> {
  assertStudio(actor, 'Ese paquete no existe.');
  return inBookingTx(db, async (tx) => (await grantPackageTx(tx, actor, input, now)).id);
}
