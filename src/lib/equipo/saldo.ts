import { and, count, eq, isNull } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, creditMovement, packageAdjustment, studentPackage, type AdjustReason } from '@/db/schema';
import { clasesQuedan } from '@/lib/alumna/saldo';
import { logAudit } from '@/lib/audit';
import { addMovement, balanceOf, inBookingTx, loadPackages, lockClass, lockStudent } from '@/lib/booking/core';
import { acomodarFila } from '@/lib/booking/fila';
import { SIN_USAR_VENCIDO } from '@/lib/booking/notas';
import { addDays, studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isStudentId, isUuid } from '@/lib/validation';
import { puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { nombreDe } from './reservas';

/*
 * Devolver una clase, ajustar un paquete y deshacer (D-37). Los movimientos de clases van a `credit_movement` (que no se
 * edita ni se borra); el porqué y lo necesario para deshacer, a `package_adjustment`. Con la alumna bloqueada, en una
 * transacción, con su bitácora.
 */

export { SIN_USAR_VENCIDO };
export const MOTIVOS_DEVOLVER = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro'] as const;
export const MOTIVOS_AJUSTAR = ['salud_viaje', 'correccion', 'cortesia', 'otro'] as const;
export const MOTIVO_TEXTO: Record<AdjustReason, string> = {
  se_enfermo: 'Se enfermó', error_nuestro: 'Error nuestro', cortesia: 'Cortesía', otro: 'Otro', salud_viaje: 'Salud o viaje', correccion: 'Corrección',
};
/** Días que se le dan con el paquete vencido (D-37, 3). */
export const DIAS_VENCIDO = [7, 15, 30] as const;

const NO_CLASE = 'No encontramos esa clase.';

/** La alumna bloqueada, con el texto para el equipo. */
async function bloquear(tx: Tx, studentId: string) {
  try {
    await lockStudent(tx, studentId);
  } catch (err) {
    if (err instanceof UserFacingError) throw new UserFacingError(NO_ALUMNA);
    throw err;
  }
}

/** Cuántos movimientos tiene el paquete: deshacer compara este número con el de justo después del cambio (B6). */
export async function movimientosDe(tx: Tx, packageId: string): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(creditMovement).where(eq(creditMovement.packageId, packageId));
  return n;
}

const resumen = async (tx: Tx, studentId: string, packageId: string, today: string) => {
  const pkgs = await loadPackages(tx, studentId);
  return { quedan: clasesQuedan(pkgs, today), vence: pkgs.find((p) => p.id === packageId)!.expiresOn };
};

/**
 * Le regresa una clase concreta que perdió (faltó o canceló tarde). Con el paquete vencido, pide `dias` (7, 15 o 30, desde
 * hoy) y «Devolver con el paquete vencido»; sin ese permiso, se lo pide a Gerencia. Con el paquete vencido queda con esa
 * sola clase: antes del +1 se le quitan las que no usó (B4). Nunca sale sola: es para un error.
 * Candados: la clase de esa reserva y luego la alumna, como `markAttendance` (C8): así no se cruza con corregir la lista.
 */
export async function devolverClase(
  db: Db,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: (typeof MOTIVOS_DEVOLVER)[number]; dias?: (typeof DIAS_VENCIDO)[number] },
  now: Date,
) {
  const actor = puede(e, 'clases.devolver');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  const today = studioDate(now);
  const [seen] = await db.select({ classId: booking.classId }).from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId)));
  if (!seen) throw new UserFacingError(NO_CLASE);
  return inBookingTx(db, async (tx) => {
    await lockClass(tx, seen.classId);
    await bloquear(tx, input.studentId);
    const [b] = await tx.select().from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId))).for('no key update');
    if (!b || b.classId !== seen.classId) throw new UserFacingError(NO_CLASE);
    if (b.status !== 'falta' && b.status !== 'cancelada_tarde') throw new UserFacingError('Esa clase no se perdió: no hay nada que devolver.');
    const [ya] = await tx
      .select({ id: packageAdjustment.id })
      .from(packageAdjustment)
      .where(and(eq(packageAdjustment.bookingId, b.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
    if (ya) throw new UserFacingError('Esa clase ya se le devolvió.');
    const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, b.packageId));
    if (pkg.classes === null) throw new UserFacingError('Su paquete es ilimitado: no hay clase que devolver.');
    const vencido = pkg.expiresOn < today;
    let expiresAfter = pkg.expiresOn;
    let vencidasQuitadas = 0;
    if (vencido) {
      if (!e.permissions.has('clases.devolver_vencido')) throw new UserFacingError('Su paquete ya venció. Pídele a Gerencia que se la devuelva.');
      if (!input.dias) throw new UserFacingError('Su paquete ya venció: elige cuántos días darle.', 'dias');
      expiresAfter = addDays(today, input.dias);
      await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
      // Las que no usó no regresan (decidido por el usuario el 2026-12-07, pregunta 5): queda exactamente con la devuelta.
      const sinUsar = await balanceOf(tx, pkg.id);
      if (sinUsar > 0) {
        await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -sinUsar, reason: 'ajuste', note: SIN_USAR_VENCIDO });
        vencidasQuitadas = sinUsar;
      }
    } else if (input.dias) {
      throw new UserFacingError('Su paquete sigue vigente: no hace falta darle días.', 'dias');
    }
    await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: 1, reason: 'devolucion', bookingId: b.id, note: MOTIVO_TEXTO[input.motivo] });
    const filaMovida = (await acomodarFila(tx, input.studentId, today)) > 0;
    const [adj] = await tx
      .insert(packageAdjustment)
      .values({
        studentId: input.studentId, packageId: pkg.id, kind: 'devolver', bookingId: b.id, reason: input.motivo, classesDelta: 1, vencidasQuitadas,
        expiresBefore: pkg.expiresOn, expiresAfter, movimientosDespues: await movimientosDe(tx, pkg.id), filaMovida, createdBy: e.id, createdAt: now,
      })
      .returning({ id: packageAdjustment.id });
    const dias = vencido ? ` y ${input.dias} días` : '';
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.devolver', entity: 'alumna', entityId: input.studentId,
      summary: `Le regresó a ${await nombreDe(tx, input.studentId)} una clase${dias} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    // `puedeDeshacer`: el aviso «Listo» enseña «Deshacer» solo si es true (C7).
    return { adjustmentId: adj.id, puedeDeshacer: !filaMovida, ...(await resumen(tx, input.studentId, pkg.id, today)) };
  });
}
