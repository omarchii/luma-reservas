import { and, asc, eq, gt, inArray, lte, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, freezeRequest, packageAdjustment, reformer, saleLine, studentPackage, waitlistEntry } from '@/db/schema';
import { lugarEnFila } from '@/lib/alumna/espera';
import { loadPackages, usedThatDay } from '@/lib/booking/core';
import { coversDate, filaFechas, pickPackage, type PackageView } from '@/lib/booking/decide';
import { fechasEnFila } from '@/lib/booking/fila';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { isUuid } from '@/lib/validation';
import type { DineroLeido } from './dinero-venta';
import type { CodigoCaja } from './errores';
import type { VioVenta } from './tipos';

export const NO_VENTA = 'No encontramos esa venta.';
export type PaqueteRow = typeof studentPackage.$inferSelect;
export type ReservaDeVenta = { bookingId: string; classId: string; studentId: string; startsAt: Date; localDate: string; coachId: string; lugar: number }; // lugar = su reformer
export type EsperaDeVenta = { entryId: string; classId: string; studentId: string; ofrecida: boolean; startsAt: Date; localDate: string; coachId: string; lugar: number }; // lugar = su turno en la lista
export type LoReservado = { reservas: ReservaDeVenta[]; esperas: EsperaDeVenta[] };

/** El paquete que dio una venta de caja (trae un renglón, el 1), o null. */
export async function paqueteDeVenta(db: DbOrTx, saleId: string): Promise<PaqueteRow | null> {
  if (!isUuid(saleId)) return null;
  const [r] = await db.select({ p: studentPackage }).from(saleLine).innerJoin(studentPackage, eq(studentPackage.id, saleLine.packageId)).where(and(eq(saleLine.saleId, saleId), eq(saleLine.position, 1)));
  return r?.p ?? null;
}

/**
 * Sus paquetes como quedan si este se anula: la cuenta de `anularPaqueteTx` sin escribir. Quien lo esperaba pasa a esperar al
 * de adelante de este; sin nadie adelante, empieza hoy y vence a sus días o a su última clase en pie. `fechas`: `fechasEnFila`.
 */
export function paquetesSin(pkgs: PackageView[], id: string, hoy: string, fechas: Record<string, string[]>): PackageView[] {
  const este = pkgs.find((x) => x.id === id);
  const quedan = pkgs
    .filter((x) => x.id !== id)
    .map((x) => {
      if (!este || x.followsId !== id) return { ...x };
      if (este.followsId !== null || x.startsOn <= hoy) return { ...x, followsId: este.followsId };
      const vence = addDays(hoy, x.validityDays);
      const ultima = [...(fechas[x.id] ?? [])].sort().at(-1);
      return { ...x, followsId: null, startsOn: hoy, expiresOn: ultima && ultima > vence ? ultima : vence };
    });
  for (const f of filaFechas(quedan, hoy, fechas)) Object.assign(quedan.find((x) => x.id === f.id)!, { startsOn: f.startsOn, expiresOn: f.expiresOn });
  return quedan;
}

/**
 * Lo que tiene en pie con ese paquete: sus reservas a futuro y los lugares en lista de espera de los días que cubre y que, sin
 * él, ya no podría tomar con ningún otro (D10). `waitlist_entry` no guarda con qué paquete se anotó: la pregunta es la misma de
 * `joinWaitlist` (`pickPackage` para el día de la clase), con la fila como queda después. Un paquete ya anulado no tiene nada.
 * Sin candado.
 */
export async function leerLoReservado(db: DbOrTx, p: Pick<PaqueteRow, 'id' | 'studentId' | 'voidedAt'>, now: Date): Promise<LoReservado> {
  if (p.voidedAt) return { reservas: [], esperas: [] };
  const clase = { classId: classSession.id, startsAt: classSession.startsAt, localDate: classSession.localDate, coachId: classSession.coachId };
  const reservas = await db
    .select({ bookingId: booking.id, studentId: booking.studentId, lugar: reformer.number, ...clase })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.packageId, p.id), eq(booking.status, 'reservada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt), asc(booking.id));
  const enLista = await db
    .select({ entryId: waitlistEntry.id, studentId: waitlistEntry.studentId, status: waitlistEntry.status, position: waitlistEntry.position, ...clase })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.studentId, p.studentId), inArray(waitlistEntry.status, ['esperando', 'ofrecida']), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt), asc(waitlistEntry.id));
  if (enLista.length === 0) return { reservas, esperas: [] };
  const rules = await getBookingRules(db);
  const hoy = studioDate(now);
  const pkgs = await loadPackages(db, p.studentId);
  const este = pkgs.find((x) => x.id === p.id);
  const quedan = paquetesSin(pkgs, p.id, hoy, await fechasEnFila(db, p.studentId, pkgs, hoy));
  const esperas: EsperaDeVenta[] = [];
  for (const { status, position, ...e } of enLista) {
    if (!este || !coversDate(este, e.localDate)) continue; // no se anotó con este
    if (pickPackage(quedan, e.localDate, await usedThatDay(db, p.studentId, e.localDate, rules), rules)) continue;
    esperas.push({ ...e, ofrecida: status === 'ofrecida', lugar: await lugarEnFila(db, e.classId, position) });
  }
  return { reservas, esperas };
}

/** `neto`: clases sumadas menos quitadas en sus ajustes y devoluciones; 0 si se deshicieron (F7: «Le sumaron 2 clases…»). */
export type UsoDePaquete = { usadas: number; conAjustes: boolean; neto: number };
/**
 * Lo que impide cambiar o anular (D9): cuántas clases salieron de ese paquete (tomadas, faltas, canceladas tarde) y si
 * tiene ajustes o devoluciones, también los deshechos. Una reserva cuya clase ya empezó, o que la lista ya marcó como que
 * llegó, cuenta como usada: es la regla de `cancelBooking` («esta clase ya no se puede cancelar»).
 */
export async function usoDePaquete(db: DbOrTx, packageId: string, now: Date): Promise<UsoDePaquete> {
  const [u] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.packageId, packageId),
        or(inArray(booking.status, ['tomada', 'falta', 'cancelada_tarde']), and(eq(booking.status, 'reservada'), or(lte(classSession.startsAt, now), eq(booking.attendance, 'llego')))),
      ),
    );
  // El ajuste no se borra al deshacerlo: queda con su `undone_at`, y ya no cuenta para el neto.
  const as = await db.select({ delta: packageAdjustment.classesDelta, deshecho: packageAdjustment.undoneAt }).from(packageAdjustment).where(eq(packageAdjustment.packageId, packageId));
  return { usadas: u.n, conAjustes: as.length > 0, neto: as.reduce((s, x) => s + (x.deshecho ? 0 : x.delta), 0) };
}
export const porQueNoElUso = (u: UsoDePaquete): Extract<CodigoCaja, 'YA_USADO' | 'CON_AJUSTES'> | null => (u.usadas > 0 ? 'YA_USADO' : u.conAjustes ? 'CON_AJUSTES' : null);

/** La pausa que pidió para ese paquete y nadie ha contestado (a lo más una: `freeze_one_open_idx`), o null. */
export async function pausaPorContestar(db: DbOrTx, packageId: string): Promise<string | null> {
  const [r] = await db.select({ id: freezeRequest.id }).from(freezeRequest).where(and(eq(freezeRequest.packageId, packageId), eq(freezeRequest.status, 'en_revision'))).limit(1);
  return r?.id ?? null;
}
/**
 * Lo que no deja cambiar ni pasar una venta, aunque sí anularla (D12): su paquete ya venció (renacería con toda su vigencia), o
 * tiene una pausa aceptada que no ha terminado (una que ella quitó ya no es `aceptada` o ya acabó, `freeze.ts:226`) o una que
 * pidió y nadie ha contestado (al anular el paquete viejo quedaría rechazada sola, `anular.ts:61-64`). Con la alumna bloqueada
 * al cambiar: pedir y contestar una pausa también la bloquean.
 */
export async function porQueNoSeCambia(db: DbOrTx, p: Pick<PackageView, 'id' | 'expiresOn' | 'pauses'>, hoy: string): Promise<Extract<CodigoCaja, 'VENCIDO' | 'EN_PAUSA'> | null> {
  if (p.expiresOn < hoy) return 'VENCIDO';
  return p.pauses.some((x) => x.to >= hoy) || (await pausaPorContestar(db, p.id)) ? 'EN_PAUSA' : null;
}

const ordenados = (ids: string[]) => [...ids].sort();
/** Lo que la pantalla guarda y manda de regreso (D14). */
export function vioDeVenta(d: DineroLeido, r: LoReservado): VioVenta {
  return {
    pagos: ordenados(d.pagos.filter((p) => p.status === 'pagado').map((p) => p.id)),
    reservas: ordenados(r.reservas.map((x) => x.bookingId)),
    esperas: ordenados(r.esperas.map((x) => x.entryId)),
  };
}
const iguales = (a: string[], b: string[]) => a.length === b.length && ordenados(a).every((x, i) => x === ordenados(b)[i]);
export const mismosPagos = (a: VioVenta, b: VioVenta) => iguales(a.pagos, b.pagos);
export const mismoVio = (a: VioVenta, b: VioVenta) => mismosPagos(a, b) && iguales(a.reservas, b.reservas) && iguales(a.esperas, b.esperas);
