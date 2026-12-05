import { and, asc, eq, gt, inArray, lte } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, studentPackage } from '@/db/schema';
import { HOLDING, addMovement, loadPackages, usedThatDay, type BookingActor } from './core';
import { enFila, filaFechas, ordenRegla1, pickPackage, type PackageView } from './decide';
import type { BookingRules } from './rules';
import { studioDate } from './time';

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
 * Al dar un paquete: el de la fila al que va a esperar, o null si empieza ya. Es el último en el orden de la regla 1
 * (el que vence más tarde; si empatan, el más nuevo, revisión del 2026-12-05) entre los vigentes que tienen clases (o son
 * Ilimitado) y los que ya esperan en fila (aunque hayan reservado todas sus clases).
 */
export function ultimoDeLaFila(pkgs: PackageView[], today: string): PackageView | null {
  const candidatos = pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0 || enFila(p, today)));
  const orden = ordenRegla1(pkgs);
  candidatos.sort((a, b) => orden(b, a));
  return candidatos[0] ?? null;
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

/** Los paquetes de adelante de `q` en su fila: al que espera, al que espera ese, y así (por `followsId`). */
function idsAdelante(pkgs: PackageView[], q: PackageView): Set<string> {
  const out = new Set<string>();
  for (let id = q.followsId; id && !out.has(id); id = pkgs.find((p) => p.id === id)?.followsId ?? null) out.add(id);
  return out;
}

/**
 * Las reservas en pie que todavía no empiezan de los paquetes de la alumna que esperan en fila: las que la pausa puede
 * pasar al de adelante (`pasarAlDeAdelante`). `resolveFreeze` bloquea sus clases antes que a la alumna.
 */
export async function reservasEnFila(db: DbOrTx, studentId: string, now: Date): Promise<{ id: string; classId: string }[]> {
  const today = studioDate(now);
  const waiting = (await loadPackages(db, studentId)).filter((p) => enFila(p, today));
  if (waiting.length === 0) return [];
  return db
    .select({ id: booking.id, classId: booking.classId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.studentId, studentId),
        inArray(
          booking.packageId,
          waiting.map((p) => p.id),
        ),
        eq(booking.status, 'reservada'),
        gt(classSession.startsAt, now),
      ),
    );
}

/**
 * La pausa mueve la fila (tarea 29, decidido por el usuario el 2026-12-04: «si se mueve una se mueve la otra»). Al
 * aceptarse la pausa de `packageId` su vencimiento ya se recorrió; cada paquete que espera en fila detrás (directo o más
 * atrás, por `followsId`) se recorre con él. Una clase reservada con uno de la fila que ahora cae dentro del vencimiento
 * nuevo del de adelante pasa a un paquete de adelante en su fila si alguno la puede tomar (`pickPackage` solo entre
 * esos: con clases, si le quedan; Ilimitado, si ese día no tiene ya la suya): el de la fila +1 (`pausa`), el de
 * adelante −1 (`reserva`) y la reserva cambia de paquete. Si ninguno puede, se queda y su paquete empieza ese día (la
 * fila lo jala, regla 1). Así cada reserva queda con el paquete con el que la habría tomado si la pausa hubiera llegado
 * antes; si la que pasa le gasta su última clase al de adelante, el de la fila empieza hoy (regla 1).
 * Va de adelante hacia atrás, acomodando la fila antes de cada nivel, y cada nivel en el orden de las clases. Termina
 * con la fila acomodada. Con las clases de esas reservas (`reservasEnFila`) y la alumna ya bloqueadas: la reserva se
 * escribe solo si sigue en pie y con el paquete de la fila. Devuelve cuántas pasó.
 */
export async function pasarAlDeAdelante(
  tx: Tx,
  actor: BookingActor,
  studentId: string,
  packageId: string,
  rules: Pick<BookingRules, 'ilimitadoPorDia' | 'ilimitadoTardeGastaDia'>,
  now: Date,
): Promise<number> {
  const today = studioDate(now);
  let moved = 0;
  const pendientes = [packageId];
  const vistos = new Set(pendientes);
  while (pendientes.length > 0) {
    const leaderId = pendientes.shift() as string;
    await acomodarFila(tx, studentId, today);
    const pkgs = await loadPackages(tx, studentId);
    const leader = pkgs.find((p) => p.id === leaderId);
    if (!leader) continue;
    const detras = pkgs.filter((q) => q.followsId === leaderId && !vistos.has(q.id)).sort((x, y) => x.startsOn.localeCompare(y.startsOn) || x.id.localeCompare(y.id));
    for (const q of detras) {
      vistos.add(q.id);
      pendientes.push(q.id);
      // Uno que ya empezó (al de adelante se le acabaron las clases) cubre sus clases: no se mueve nada.
      if (!enFila(q, today)) continue;
      const adelante = idsAdelante(pkgs, q);
      const rows = await tx
        .select({ id: booking.id, date: classSession.localDate })
        .from(booking)
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .where(and(eq(booking.packageId, q.id), eq(booking.status, 'reservada'), gt(classSession.startsAt, now), lte(classSession.localDate, leader.expiresOn)))
        .orderBy(asc(classSession.startsAt), asc(booking.id));
      for (const b of rows) {
        // El tope del Ilimitado cuenta todos sus paquetes ese día, menos esta misma reserva.
        const p = pickPackage(pkgs, b.date, await usedThatDay(tx, studentId, b.date, rules, b.id), rules, adelante);
        if (!p) continue;
        const [done] = await tx
          .update(booking)
          .set({ packageId: p.id, updatedAt: now })
          .where(and(eq(booking.id, b.id), eq(booking.status, 'reservada'), eq(booking.packageId, q.id)))
          .returning({ id: booking.id });
        if (!done) continue;
        await addMovement(tx, actor, { pkg: q, studentId, delta: 1, reason: 'pausa', bookingId: b.id });
        await addMovement(tx, actor, { pkg: p, studentId, delta: -1, reason: 'reserva', bookingId: b.id });
        if (p.classes !== null) p.balance -= 1;
        if (q.classes !== null) q.balance += 1;
        moved++;
      }
    }
  }
  await acomodarFila(tx, studentId, today);
  return moved;
}
