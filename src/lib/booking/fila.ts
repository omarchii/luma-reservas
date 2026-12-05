import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { HOLDING, loadPackages } from './core';
import { enFila, filaFechas, haySiguiente, type PackageView } from './decide';

// Viven en `decide.ts` (puras) para que la simulación de la lista de espera (`pickPackageAfterHolds`) las use sin importar la base.
export { enFila, filaFechas };

/**
 * Cambiar de clase (regla 5, cambiada el 2026-12-04): cómo quedan sus paquetes al soltar la reserva vieja, antes de
 * tomar la nueva. A su paquete de clases le regresa una (al Ilimitado no le cambia nada) y la fila se vuelve a calcular
 * sin esa fecha, como `cancelBooking` + `acomodarFila`. Pura: la usa `loadCambio` para saber qué fechas sirven;
 * `moveBooking` hace lo mismo con escrituras de verdad. `bookedDates` es `fechasEnFila` (todavía con la vieja).
 */
export function paquetesAlSoltar(pkgs: PackageView[], old: { packageId: string; date: string }, today: string, bookedDates: Record<string, string[]>): PackageView[] {
  const out = pkgs.map((p) => (p.id === old.packageId && p.classes !== null ? { ...p, balance: p.balance + 1 } : { ...p }));
  const booked: Record<string, string[]> = { ...bookedDates };
  const suyas = booked[old.packageId];
  const i = suyas ? suyas.indexOf(old.date) : -1;
  if (suyas && i >= 0) booked[old.packageId] = [...suyas.slice(0, i), ...suyas.slice(i + 1)];
  for (const f of filaFechas(out, today, booked)) {
    const p = out.find((x) => x.id === f.id);
    if (!p) continue;
    p.startsOn = f.startsOn;
    p.expiresOn = f.expiresOn;
  }
  return out;
}

/*
 * Regla 1, los paquetes en fila (decidido por el usuario el 2026-12-04). Un paquete que espera guarda fechas
 * provisionales; `acomodarFila` las vuelve a calcular cada vez que algo del de adelante cambia. Una vez que empezó,
 * ya no se mueve.
 */

/**
 * Al dar un paquete: el de la fila al que va a esperar, o null si empieza ya. Es el vigente que vence más tarde
 * entre los que tienen clases (o son Ilimitado) y los que ya esperan en fila (aunque hayan reservado todas sus clases).
 */
export function ultimoDeLaFila(pkgs: PackageView[], today: string): PackageView | null {
  const candidatos = pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0 || enFila(p, today)));
  candidatos.sort((a, b) => b.expiresOn.localeCompare(a.expiresOn) || b.id.localeCompare(a.id));
  return candidatos[0] ?? null;
}

/**
 * ¿Tiene detrás de este paquete otro que todavía le sirve (`haySiguiente`)? Con uno así no salen «Tu paquete vence» ni
 * «Te quedan pocas clases» (regla 1).
 */
export async function tieneSiguiente(db: DbOrTx, studentId: string, packageId: string, today: string): Promise<boolean> {
  return haySiguiente(await loadPackages(db, studentId), packageId, today);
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
