import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Tx } from '@/db';
import { booking, classSession, freezeRequest, studentPackage } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { HOLDING, addMovement, balanceOf, type StudioActor } from './core';
import { acomodarFila } from './fila';
import { addDays, studioDate } from './time';

/** El de siempre ante un paquete que no está; también el de Devolver y Ajustar ante uno anulado (decisión 4 del plan del 3a). */
export const NO_PAQUETE = 'No encontramos ese paquete.';
/**
 * Con reservas en pie no se anula (spec del dinero, §11.3, «quitar el paquete»): primero se cancelan desde Clases. Texto
 * provisional: en el 3a nadie anula; Fable lo ve con las pantallas del 3c y del 3d.
 */
export const ANULAR_CON_RESERVAS = 'Ese paquete tiene clases reservadas: primero cancélalas desde Clases.';

/** El día de la última clase en pie (reservada, tomada o falta) de ese paquete, o null. */
async function ultimaEnPie(tx: Tx, packageId: string): Promise<string | null> {
  const [u] = await tx
    .select({ d: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.packageId, packageId), inArray(booking.status, HOLDING)))
    .orderBy(desc(classSession.localDate))
    .limit(1);
  return u?.d ?? null;
}

/**
 * Anula un paquete (3a; lo usan Anular y Rehacer del 3c y Reembolsar con «quitar el paquete» del 3d, que escriben su
 * bitácora). **La alumna ya está bloqueada** por quien llama: así no se cruza con una reserva suya con ese paquete (spec
 * del dinero, §9, carrera 14). Sin reservas `reservada` en pie (las tomadas y las faltas se quedan). En orden:
 * 1. la marca (`voided_at`, `voided_by`, `void_reason`; la base no deja anular dos veces);
 * 2. el movimiento `anulacion` por sus clases libres, **siempre**, de 0 en el Ilimitado o sin clases: así «Deshacer» un
 *    ajuste de antes ve que el paquete cambió (`CAMBIO_DESPUES`);
 * 3. su pausa en revisión, `no_aceptada` por quien anula (ya no hay paquete que pausar; `retirada` sería «la retiró
 *    ella»). Sin aviso ni nota: lo que le toca saber, se lo dice quien anula (3c, 3d). Las ya aceptadas se quedan: es lo
 *    que pasó, y nada enseña las pausas de un paquete anulado (las pantallas las buscan por sus paquetes sin anular);
 * 4. la fila (I17): quien lo esperaba pasa a esperar al de adelante del anulado; si ya no espera a nadie y no ha
 *    empezado, empieza hoy y vence a sus días o a su última clase en pie (la regla de `filaFechas`), y `acomodarFila`
 *    recalcula el resto.
 */
export async function anularPaqueteTx(tx: Tx, actor: StudioActor, input: { packageId: string; motivo: string }, now: Date): Promise<{ clasesQuitadas: number }> {
  const motivo = input.motivo.trim();
  if (motivo.length < 1 || motivo.length > 140) throw new Error('anularPaqueteTx: el motivo va de 1 a 140 letras.');
  const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, input.packageId));
  if (!pkg || pkg.voidedAt) throw new UserFacingError(NO_PAQUETE);
  const [enPie] = await tx
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.packageId, pkg.id), eq(booking.status, 'reservada')))
    .limit(1);
  if (enPie) throw new UserFacingError(ANULAR_CON_RESERVAS);
  const today = studioDate(now);
  const libres = pkg.classes === null ? 0 : Math.max(await balanceOf(tx, pkg.id), 0);
  await tx
    .update(studentPackage)
    .set({ voidedAt: now, voidedBy: actor.kind === 'equipo' ? actor.id : null, voidReason: motivo })
    .where(eq(studentPackage.id, pkg.id));
  await addMovement(tx, actor, { pkg, studentId: pkg.studentId, delta: libres === 0 ? 0 : -libres, reason: 'anulacion' });
  await tx
    .update(freezeRequest)
    .set({ status: 'no_aceptada', decidedBy: actor.kind === 'equipo' ? actor.id : null, decidedAt: now })
    .where(and(eq(freezeRequest.packageId, pkg.id), eq(freezeRequest.status, 'en_revision')));
  const detras = await tx
    .update(studentPackage)
    .set({ followsId: pkg.followsId })
    .where(and(eq(studentPackage.studentId, pkg.studentId), eq(studentPackage.followsId, pkg.id), isNull(studentPackage.voidedAt)))
    .returning({ id: studentPackage.id, followsId: studentPackage.followsId, startsOn: studentPackage.startsOn, validityDays: studentPackage.validityDays });
  for (const q of detras) {
    if (q.followsId !== null || q.startsOn <= today) continue;
    const vence = addDays(today, q.validityDays);
    const ultima = await ultimaEnPie(tx, q.id);
    await tx
      .update(studentPackage)
      .set({ startsOn: today, expiresOn: ultima && ultima > vence ? ultima : vence })
      .where(eq(studentPackage.id, q.id));
  }
  await acomodarFila(tx, pkg.studentId, today);
  return { clasesQuitadas: libres };
}
