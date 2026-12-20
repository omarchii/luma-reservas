import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, studentPackage, waitlistEntry } from '@/db/schema';
import { HOLDING, loadPackages } from '@/lib/booking/core';
import { enFila, filaFechas, spanDays } from '@/lib/booking/decide';
import { fechasEnFila } from '@/lib/booking/fila';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';

/**
 * Lo que tiene que valer para una alumna después de cualquier secuencia de reservar, cancelar, cambiar, congelar,
 * quitar la pausa, dar paquetes y pasar el reloj (casos de Fable del 2d). Devuelve lo que no se cumple, en palabras;
 * vacío si todo está bien.
 *
 * 1. Ninguna clase en pie (reservada, tomada o falta) queda después del vencimiento de su paquete ni antes de su inicio.
 * 2. Ninguna clase reservada que todavía no empieza cae dentro de una pausa aceptada de su propio paquete.
 * 3. El saldo de un paquete de clases es sus clases menos las que tiene en pie o canceló tarde, y nunca baja de cero;
 *    es también la suma de sus movimientos. El Ilimitado siempre suma 0.
 * 4. La fila está acomodada: volver a calcularla (`filaFechas`) no mueve nada, y nadie espera detrás de un paquete
 *    vencido ni de uno que ya empezó y se quedó sin clases.
 * 5. Un paquete vence, a lo menos, a su inicio más su vigencia más sus días de pausa; y a lo más, eso más los días
 *    máximos de pausa (el tope de «Quitar la pausa» puede dejarle días de la pausa que quitó) o su última clase en pie.
 * 6. Una pausa por paquete (aceptada o quitada), sin pasar de los días máximos.
 * 7. Ninguna reserva en pie en una clase que el estudio canceló, y ninguna oferta en pie en una clase cancelada.
 * 8. Nadie espera en fila a un paquete anulado, y un anulado no tiene reservas en pie por venir (3a, I17).
 */
export async function invariantesReservas(db: DbOrTx, studentId: string, now: Date): Promise<string[]> {
  const out: string[] = [];
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const pkgs = await loadPackages(db, studentId, { conAnulados: true });
  const rows = await db.select().from(studentPackage).where(eq(studentPackage.studentId, studentId));
  const bks = await db
    .select({ id: booking.id, status: booking.status, packageId: booking.packageId, date: classSession.localDate, startsAt: classSession.startsAt, clase: classSession.status })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(eq(booking.studentId, studentId));
  const corto = (id: string) => id.slice(0, 4);

  for (const b of bks.filter((x) => HOLDING.includes(x.status))) {
    const p = pkgs.find((x) => x.id === b.packageId);
    if (!p) {
      out.push(`la reserva del ${b.date} es de un paquete que no es suyo`);
      continue;
    }
    if (b.date > p.expiresOn) out.push(`1: clase ${b.status} del ${b.date} después del vencimiento de su paquete (${p.expiresOn})`);
    if (b.date < p.startsOn) out.push(`1: clase ${b.status} del ${b.date} antes del inicio de su paquete (${p.startsOn})`);
    if (b.status === 'reservada' && b.startsAt > now && p.pauses.some((x) => x.from <= b.date && b.date <= x.to)) out.push(`2: clase reservada del ${b.date} dentro de la pausa de su paquete`);
    if (b.status === 'reservada' && b.clase !== 'programada') out.push(`7: reserva en pie del ${b.date} en una clase cancelada`);
    if (b.status === 'reservada' && p.anulado) out.push(`8: reserva en pie del ${b.date} de un paquete anulado`);
  }

  const sums = await db
    .select({ packageId: creditMovement.packageId, total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(eq(creditMovement.studentId, studentId))
    .groupBy(creditMovement.packageId);
  // Devolver y ajustar (panel de Alumnas) mueven el saldo sin reserva gastada de por medio: cuentan aparte. Los que van
  // con una reserva cuentan solo mientras esa reserva siga gastada (falta o cancelada tarde). Anular (3a) quita las libres
  // sin reserva de por medio: cuenta igual.
  const extrasMov = await db
    .select({ packageId: creditMovement.packageId, delta: creditMovement.delta, bookingStatus: booking.status })
    .from(creditMovement)
    .leftJoin(booking, eq(booking.id, creditMovement.bookingId))
    .where(and(eq(creditMovement.studentId, studentId), inArray(creditMovement.reason, ['devolucion', 'ajuste', 'anulacion'])));
  const cuentaExtra = (m: (typeof extrasMov)[number]) => m.bookingStatus === null || m.bookingStatus === 'falta' || m.bookingStatus === 'cancelada_tarde';
  for (const p of pkgs) {
    const suma = sums.find((s) => s.packageId === p.id)?.total ?? 0;
    if (suma !== p.balance) out.push(`3: el saldo de ${corto(p.id)} (${p.balance}) no es la suma de sus movimientos (${suma})`);
    if (p.classes === null) {
      if (p.balance !== 0) out.push(`3: el Ilimitado ${corto(p.id)} suma ${p.balance}`);
    } else {
      const gastadas = bks.filter((b) => b.packageId === p.id && [...HOLDING, 'cancelada_tarde'].includes(b.status)).length;
      const extra = extrasMov.filter((m) => m.packageId === p.id && cuentaExtra(m)).reduce((t, m) => t + m.delta, 0);
      if (p.balance !== p.classes - gastadas + extra) out.push(`3: el saldo de ${corto(p.id)} es ${p.balance} y debería ser ${p.classes} - ${gastadas} + ${extra}`);
      if (p.balance < 0) out.push(`3: el saldo de ${corto(p.id)} es negativo`);
    }
  }

  for (const f of filaFechas(pkgs, today, await fechasEnFila(db, studentId, pkgs, today))) {
    const p = pkgs.find((x) => x.id === f.id);
    if (p && (p.startsOn !== f.startsOn || p.expiresOn !== f.expiresOn)) out.push(`4: la fila no está acomodada: ${corto(p.id)} va del ${p.startsOn} al ${p.expiresOn} y debería ir del ${f.startsOn} al ${f.expiresOn}`);
  }
  for (const p of pkgs.filter((x) => enFila(x, today))) {
    const adelante = pkgs.find((x) => x.id === p.followsId);
    if (!adelante) continue;
    if (adelante.expiresOn < today) out.push(`4: ${corto(p.id)} sigue esperando detrás de un paquete vencido`);
    if (adelante.classes !== null && adelante.balance <= 0 && adelante.startsOn <= today) out.push(`4: ${corto(p.id)} sigue esperando detrás de un paquete sin clases que ya empezó`);
  }
  // 8 (3a, I17): `anularPaqueteTx` re-enlaza a quien esperaba al anulado; nadie debe seguir esperándolo.
  for (const p of pkgs.filter((x) => !x.anulado && x.followsId !== null)) {
    if (pkgs.find((x) => x.id === p.followsId)?.anulado) out.push(`8: ${corto(p.id)} espera en fila a un paquete anulado`);
  }

  for (const p of pkgs) {
    const row = rows.find((r) => r.id === p.id);
    if (!row) continue;
    const base = addDays(p.startsOn, row.validityDays + p.pauses.reduce((n, x) => n + spanDays(x.from, x.to), 0));
    const ultima = bks.filter((b) => b.packageId === p.id && HOLDING.includes(b.status)).reduce((m, b) => (b.date > m ? b.date : m), '');
    if (p.expiresOn < base) out.push(`5: ${corto(p.id)} vence el ${p.expiresOn}, antes de su inicio más su vigencia y sus pausas (${base})`);
    if (p.expiresOn > addDays(base, rules.pausaDiasMax) && p.expiresOn > ultima) out.push(`5: ${corto(p.id)} vence el ${p.expiresOn}, mucho después de lo que le toca (${base})`);
  }

  const pausas = await db.select().from(freezeRequest).where(eq(freezeRequest.studentId, studentId));
  for (const p of pkgs) {
    const usadas = pausas.filter((r) => r.packageId === p.id && (r.status === 'aceptada' || r.status === 'quitada'));
    if (usadas.length > 1) out.push(`6: ${corto(p.id)} tiene ${usadas.length} pausas usadas`);
    const dias = usadas.filter((r) => r.status === 'aceptada').reduce((n, r) => n + spanDays(r.fromDate, r.toDate), 0);
    if (dias > rules.pausaDiasMax) out.push(`6: ${corto(p.id)} lleva ${dias} días de pausa`);
  }

  const ofertas = await db
    .select({ date: classSession.localDate, clase: classSession.status })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now)));
  for (const o of ofertas) if (o.clase !== 'programada') out.push(`7: lugar apartado el ${o.date} en una clase cancelada`);

  return out;
}
