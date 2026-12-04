import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { HOLDING, loadPackages } from './core';
import { enFila, pausedDays, type PackageView } from './decide';
import { addDays } from './time';

export { enFila };

/*
 * Regla 1, los paquetes en fila (decidido por el usuario el 2026-12-04). Un paquete que espera guarda fechas
 * provisionales; `acomodarFila` las vuelve a calcular cada vez que algo del de adelante cambia. Una vez que empezó,
 * ya no se mueve.
 */

/**
 * Las fechas de cada paquete que espera en fila y no ha empezado, en el orden de la fila (primero el de adelante).
 * Pura. `bookedDates` son las fechas de sus clases reservadas (en pie) por paquete.
 * - Empieza el día siguiente al vencimiento del de adelante; o, si al de adelante (con clases) ya no le quedan,
 *   el día que empezó ese o hoy, lo que sea más tarde.
 * - Si su primera clase reservada cae antes, empieza ese día (una pausa del de adelante lo alcanzó). Nunca antes de hoy.
 * - Vence a su inicio más su vigencia (y los días de una pausa suya, que en fila no puede tener), pero nunca antes de
 *   su última clase reservada.
 * Uno que espera a un paquete que no está en la lista no se toca.
 */
export function filaFechas(pkgs: PackageView[], today: string, bookedDates: Record<string, string[]>): { id: string; startsOn: string; expiresOn: string }[] {
  const byId = new Map(pkgs.map((p) => [p.id, { ...p }]));
  const out: { id: string; startsOn: string; expiresOn: string }[] = [];
  const done = new Set<string>();
  const visit = (id: string, path: Set<string>): void => {
    const p = byId.get(id);
    if (!p || done.has(id) || path.has(id)) return;
    done.add(id);
    if (!p.followsId || !enFila(p, today)) return;
    const leader = byId.get(p.followsId);
    if (!leader) return;
    visit(leader.id, new Set([...path, id]));
    const agotado = leader.classes !== null && leader.balance <= 0;
    let start = agotado ? (leader.startsOn > today ? leader.startsOn : today) : addDays(leader.expiresOn, 1);
    const dates = [...(bookedDates[p.id] ?? [])].sort();
    if (dates.length > 0 && dates[0] < start) start = dates[0];
    if (start < today) start = today;
    let expires = addDays(start, p.validityDays + pausedDays(p));
    const last = dates.at(-1);
    if (last && last > expires) expires = last;
    p.startsOn = start;
    p.expiresOn = expires;
    out.push({ id: p.id, startsOn: start, expiresOn: expires });
  };
  for (const p of pkgs) visit(p.id, new Set());
  return out;
}

/**
 * Al dar un paquete: el de la fila al que va a esperar, o null si empieza ya. Es el vigente que vence más tarde
 * entre los que tienen clases (o son Ilimitado) y los que ya esperan en fila (aunque hayan reservado todas sus clases).
 */
export function ultimoDeLaFila(pkgs: PackageView[], today: string): PackageView | null {
  const candidatos = pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0 || enFila(p, today)));
  candidatos.sort((a, b) => b.expiresOn.localeCompare(a.expiresOn) || b.id.localeCompare(a.id));
  return candidatos[0] ?? null;
}

/** ¿Algún paquete espera a este? Con uno en fila no salen «Tu paquete vence» ni «Te quedan pocas clases» (regla 1). */
export async function tieneSiguiente(db: DbOrTx, packageId: string): Promise<boolean> {
  const [row] = await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.followsId, packageId)).limit(1);
  return !!row;
}

/**
 * Las fechas de las clases reservadas (en pie) de cada paquete de la alumna que espera en fila. Las usan
 * `acomodarFila` y las ofertas de la lista de espera (`couldTake`, para `pickPackageAfterHolds`).
 */
export async function fechasEnFila(db: DbOrTx, studentId: string, pkgs: PackageView[], today: string): Promise<Record<string, string[]>> {
  const waiting = pkgs.filter((p) => enFila(p, today));
  if (waiting.length === 0) return {};
  const rows = await db
    .select({ packageId: booking.packageId, date: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.studentId, studentId),
        inArray(
          booking.packageId,
          waiting.map((p) => p.id),
        ),
        inArray(booking.status, HOLDING),
      ),
    );
  const booked: Record<string, string[]> = {};
  for (const r of rows) (booked[r.packageId] ??= []).push(r.date);
  return booked;
}

/**
 * Vuelve a calcular y guarda las fechas de los paquetes de la alumna que esperan en fila (`filaFechas`).
 * Con la alumna ya bloqueada (`lockStudent`), dentro de la misma transacción que cambió lo del de adelante.
 * Idempotente: sin cambios, no escribe. Devuelve cuántos paquetes movió.
 */
export async function acomodarFila(tx: Tx, studentId: string, today: string): Promise<number> {
  const pkgs = await loadPackages(tx, studentId);
  const waiting = pkgs.filter((p) => enFila(p, today));
  if (waiting.length === 0) return 0;
  const booked = await fechasEnFila(tx, studentId, pkgs, today);
  let moved = 0;
  for (const f of filaFechas(pkgs, today, booked)) {
    const before = waiting.find((p) => p.id === f.id);
    if (!before || (before.startsOn === f.startsOn && before.expiresOn === f.expiresOn)) continue;
    await tx
      .update(studentPackage)
      .set({ startsOn: f.startsOn, expiresOn: f.expiresOn })
      .where(and(eq(studentPackage.id, f.id), eq(studentPackage.studentId, studentId)));
    moved++;
  }
  return moved;
}
