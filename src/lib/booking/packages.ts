import { eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { packageType, studentPackage } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { addMovement, assertStudio, inBookingTx, loadPackages, lockStudent, type StudioActor } from './core';
import { acomodarFila, ultimoDeLaFila } from './fila';
import { MuestraOtraCuentaError, candadoCelularMuestra, muestraConMismoCelular, muestraTomadaTx } from './muestra';
import { addDays, studioDate } from './time';

/** La muestra ya la tomó esta cuenta. La pantalla de venta lo reconoce por su texto (`esDeLaMuestra`, panel/alumnas/venta.ts). */
export const MUESTRA_UNA_VEZ = 'La clase muestra es una sola vez.';

/** Lo que se le da: la copia del renglón de una venta (3a) o el tipo de hoy (`grantPackageTx`). */
export type CopiaPaquete = { typeId: string; name: string; classes: number | null; validityDays: number; isTrial: boolean };

/**
 * Le da a una alumna el paquete de la copia: si el tipo cambió después de venderse, se entrega lo que se compró (spec del
 * dinero, §7). **La alumna ya está bloqueada** (el equipo, con `lockStudent`; la pasarela, con `lockStudentRow`, sin pedir
 * su cuenta activa, B5). Empieza hoy (o en `startsOn`) y vence a los días de su vigencia: del 23 de noviembre, 30 días, al
 * 23 de diciembre. Si ya tiene uno vigente con clases (o un Ilimitado), espera en fila detrás del último (regla 1), salvo
 * la muestra. La muestra, una vez por persona: por cuenta (`muestraTomadaTx`, sin los anulados) y por celular.
 */
export async function darPaqueteTx(
  tx: Tx,
  actor: StudioActor,
  input: { studentId: string; copia: CopiaPaquete; origin: 'script' | 'recepcion' | 'venta' | 'regalo'; startsOn?: string },
  now: Date,
): Promise<{ id: string }> {
  const { copia } = input;
  if (copia.isTrial) {
    if (await muestraTomadaTx(tx, input.studentId)) throw new UserFacingError(MUESTRA_UNA_VEZ);
    // Y una vez por persona: tampoco si otra cuenta con su mismo celular ya la tomó (el usuario, 2026-12-08). Su propia
    // clase, con un texto que no nombra a nadie: quien la atrapa decide qué enseñar (al equipo con «Ver las alumnas», el
    // nombre de esa cuenta). Antes, el candado de su celular: si otra cuenta con el mismo la está tomando a la vez, se
    // espera y la ve (menor 4).
    await candadoCelularMuestra(tx, input.studentId);
    const otra = await muestraConMismoCelular(tx, input.studentId);
    if (otra) throw new MuestraOtraCuentaError(otra);
  }
  // Regla 1: si ya tiene uno vigente con clases (o un Ilimitado), este espera en fila detrás del último. Con una fecha
  // fija (`startsOn`: el script y las pruebas) no entra en fila: quien lo da ya decidió sus fechas. La clase muestra
  // tampoco: es para probar y empieza hoy (revisión, menor 4).
  const today = studioDate(now);
  const leader = input.startsOn || copia.isTrial ? null : ultimoDeLaFila(await loadPackages(tx, input.studentId), today);
  // En fila, la fecha provisional de arranque: el día siguiente al vencimiento del de adelante (`acomodarFila` la afina).
  const startsOn = input.startsOn ?? (leader ? addDays(leader.expiresOn, 1) : today);
  const [pkg] = await tx
    .insert(studentPackage)
    .values({
      studentId: input.studentId,
      typeId: copia.typeId,
      name: copia.name,
      classes: copia.classes,
      startsOn,
      expiresOn: addDays(startsOn, copia.validityDays),
      validityDays: copia.validityDays,
      followsId: leader?.id ?? null,
      origin: input.origin,
      createdBy: actor.kind === 'equipo' ? actor.id : null,
    })
    .returning({ id: studentPackage.id, classes: studentPackage.classes });
  await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: copia.classes ?? 0, reason: 'alta' });
  if (leader) await acomodarFila(tx, input.studentId, today);
  return { id: pkg.id };
}

/**
 * Le da un paquete de un tipo de hoy (el script, las pruebas y `grantPackage`; recepción en el 2B). Solo el equipo o el
 * sistema: una alumna nunca se da un paquete. Bloquea a la alumna (con su cuenta activa) y da la copia del tipo con
 * `darPaqueteTx`; devuelve el paquete y su tipo. `grantPackage` abre su propia transacción.
 */
export async function grantPackageTx(
  tx: Tx,
  actor: StudioActor,
  input: { studentId: string; typeKey: string; startsOn?: string },
  now: Date,
): Promise<{ id: string; name: string; classes: number | null; validityDays: number; priceCents: number; isTrial: boolean; visible: boolean }> {
  assertStudio(actor, 'Ese paquete no existe.');
  await lockStudent(tx, input.studentId);
  // `for key share`: el mismo candado que la FK de `student_package.type_id` toma al insertar, tomado antes. Hoy no cambia
  // nada; queda para cuando exista borrar tipos de paquete (crítica 1, F5): entonces se esperaría al borrado y daría «Ese
  // paquete no existe.» en vez de chocar con la FK.
  const [type] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey)).for('key share');
  if (!type) throw new UserFacingError('Ese paquete no existe.');
  const copia: CopiaPaquete = { typeId: type.id, name: type.name, classes: type.classes, validityDays: type.validityDays, isTrial: type.isTrial };
  const origin = actor.kind === 'equipo' ? 'recepcion' : 'script';
  const { id } = await darPaqueteTx(tx, actor, { studentId: input.studentId, copia, origin, ...(input.startsOn ? { startsOn: input.startsOn } : {}) }, now);
  return { id, name: type.name, classes: type.classes, validityDays: type.validityDays, priceCents: type.priceCents, isTrial: type.isTrial, visible: type.visible };
}

/** Lo mismo que `grantPackageTx`, en su propia transacción. Devuelve el id del paquete. */
export async function grantPackage(db: Db, actor: StudioActor, input: { studentId: string; typeKey: string; startsOn?: string }, now: Date): Promise<string> {
  assertStudio(actor, 'Ese paquete no existe.');
  return inBookingTx(db, async (tx) => (await grantPackageTx(tx, actor, input, now)).id);
}
