import { and, asc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, freezeRequest, packageAdjustment, reformer, saleLine, studentPackage, waitlistEntry } from '@/db/schema';
import { lugarEnFila } from '@/lib/alumna/espera';
import { SIN_MARCA, addMovement, inBookingTx, loadPackages, lockClasses, lockStudentRow, usedThatDay, type ClassRow, type StudioActor } from '@/lib/booking/core';
import { coversDate, filaFechas, pickPackage, type PackageView } from '@/lib/booking/decide';
import { fechasEnFila } from '@/lib/booking/fila';
import { candadoCelularMuestra } from '@/lib/booking/muestra';
import { NOTA_VENTA_ANULADA } from '@/lib/booking/notas';
import { expireDueOffers, offerFreePlaces, settleDueOffers } from '@/lib/booking/offers';
import type { CopiaPaquete } from '@/lib/booking/packages';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate } from '@/lib/booking/time';
import { bloquearPagos, bloquearVentas, candadoCaja } from '@/lib/dinero/candados';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { leerDineroDeVenta, type DineroLeido } from './dinero-venta';
import { CajaError, type CodigoCaja } from './errores';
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
    // Cada lista se pregunta sola, sin descontar sus otras listas ni sus ofertas en pie (D10): con una clase en el otro
    // paquete y dos listas, se queda en las dos. Al ofrecer sí se descuentan (`couldTake`).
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

export type VentaBloqueada = { dinero: DineroLeido; paquete: PaqueteRow; reservado: LoReservado; clases: Map<string, ClassRow>; rules: BookingRules };
/** Lo leído antes de bloquear ya no alcanza: aparecieron clases que no se bloquearon. */
class OtraVuelta extends Error {}
const clasesDe = (r: LoReservado) => [...new Set([...r.reservas, ...r.esperas].map((x) => x.classId))].sort();

/**
 * Corre `hacer` con la venta y todo lo suyo bloqueado, en el orden único (spec del dinero §9; D15): caja compartida, las
 * clases de sus reservas y de su lista por id, las alumnas por id (la suya y, al pasarla, la otra), el celular de la
 * muestra si toca, la venta y sus pagos. El folio lo toma `hacer` al final. Lee antes, bloquea y vuelve a leer: si salieron
 * clases que no bloqueó, da una vuelta más; si otra vez, `CAMBIO`. A la alumna no se le pide su cuenta activa: el paquete
 * es suyo aunque esté dada de baja.
 * **No revisa** permisos, ni lo que vio la pantalla (`vio`), ni el uso (`usoDePaquete`), ni si ya está anulada
 * (`paquete.voidedAt`): eso lo hace quien llama (el permiso, antes; lo demás, dentro de `hacer`).
 */
export async function enVentaBloqueada<T>(
  db: Db,
  input: { saleId: string; otraAlumna?: string; celularDe?: string },
  now: Date,
  hacer: (tx: Tx, v: VentaBloqueada) => Promise<T>,
): Promise<T> {
  for (let vuelta = 1; ; vuelta++) {
    const antes = await paqueteDeVenta(db, input.saleId);
    if (!antes) throw new UserFacingError(NO_VENTA);
    const ids = clasesDe(await leerLoReservado(db, antes, now));
    // Las ofertas que ya pasaron de su hora se vencen antes, en su propia transacción (como `cancelBooking`).
    for (const id of ids) await settleDueOffers(db, id, now);
    try {
      return await inBookingTx(db, async (tx) => {
        await candadoCaja(tx, 'compartido');
        const rules = await getBookingRules(tx);
        const clases = await lockClasses(tx, ids);
        for (const cls of clases.values()) await expireDueOffers(tx, cls, rules, now);
        for (const id of [...new Set([antes.studentId, ...(input.otraAlumna ? [input.otraAlumna] : [])])].sort()) await lockStudentRow(tx, id);
        if (input.celularDe) await candadoCelularMuestra(tx, input.celularDe);
        await bloquearVentas(tx, [input.saleId]);
        const previo = await leerDineroDeVenta(tx, input.saleId);
        if (!previo) throw new UserFacingError(NO_VENTA);
        await bloquearPagos(tx, previo.pagos.map((p) => p.id));
        const paquete = await paqueteDeVenta(tx, input.saleId);
        if (!paquete) throw new UserFacingError(NO_VENTA);
        const reservado = await leerLoReservado(tx, paquete, now);
        if (clasesDe(reservado).some((id) => !clases.has(id))) throw new OtraVuelta();
        return hacer(tx, { dinero: previo, paquete, reservado, clases, rules });
      });
    } catch (err) {
      if (!(err instanceof OtraVuelta)) throw err;
      if (vuelta >= 2) throw new CajaError('CAMBIO');
    }
  }
}

export type LoQuitado = { studentId: string; reservas: ReservaDeVenta[]; esperas: EsperaDeVenta[] };
/**
 * Al anular, o al pasar la venta a otra alumna (D10): cancela sus reservas de ese paquete (la clase regresa al paquete, que
 * se anula después en la misma transacción) y la saca de su lista. Nunca es «tarde»: la cancela el estudio, no ella. No
 * ofrece los lugares todavía: eso va con el paquete ya anulado (`soltarLugaresTx`). También cancela una reserva a futuro que
 * ya marcaron como que llegó: quien llama la frena antes con `usoDePaquete` (cuenta como usada, D9).
 */
export async function cancelarLoReservadoTx(tx: Tx, actor: StudioActor, v: VentaBloqueada, now: Date): Promise<LoQuitado> {
  for (const r of v.reservado.reservas) {
    const [b] = await tx
      .update(booking)
      .set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA })
      .where(and(eq(booking.id, r.bookingId), eq(booking.status, 'reservada'), eq(booking.packageId, v.paquete.id)))
      .returning({ id: booking.id });
    if (!b) throw new Error(`cancelarLoReservadoTx: la reserva ${r.bookingId} cambió con la clase bloqueada.`);
    await addMovement(tx, actor, { pkg: v.paquete, studentId: v.paquete.studentId, delta: 1, reason: 'clase_cancelada', bookingId: r.bookingId, note: NOTA_VENTA_ANULADA });
  }
  if (v.reservado.esperas.length > 0) {
    await tx.update(waitlistEntry).set({ status: 'retirada', updatedAt: now }).where(inArray(waitlistEntry.id, v.reservado.esperas.map((e) => e.entryId)));
  }
  return { studentId: v.paquete.studentId, reservas: v.reservado.reservas, esperas: v.reservado.esperas };
}

/** Los lugares que quedaron libres (sus reservas y el que tenía apartado en una lista) van a quien espera, como en `cancelBooking`. Clases en su orden. */
export async function soltarLugaresTx(tx: Tx, v: VentaBloqueada, q: LoQuitado, now: Date): Promise<void> {
  const libres = new Set([...q.reservas.map((r) => r.classId), ...q.esperas.filter((e) => e.ofrecida).map((e) => e.classId)]);
  for (const [id, cls] of v.clases) if (libres.has(id)) await offerFreePlaces(tx, cls, v.rules, now);
}

/**
 * Da el paquete nuevo en el lugar del viejo (D12). Si el viejo ya empezó, empieza hoy; si no, el mismo día que él y
 * esperando al mismo de adelante. Quien esperaba al viejo espera al nuevo (por eso va antes de `anularPaqueteTx`, que si no
 * lo pasaría al de adelante). Vence a sus días o a su última clase reservada; lo demás lo recalcula `acomodarFila` al
 * anular el viejo. La muestra nunca hace fila: empieza hoy y a quien esperaba lo acomoda `anularPaqueteTx`.
 */
export async function darEnSuLugarTx(tx: Tx, actor: StudioActor, input: { viejo: PaqueteRow; copia: CopiaPaquete; reservado: LoReservado }, now: Date): Promise<{ id: string }> {
  const { viejo, copia } = input;
  const hoy = studioDate(now);
  const enFila = !copia.isTrial && viejo.startsOn > hoy;
  const startsOn = enFila ? viejo.startsOn : hoy;
  const vence = addDays(startsOn, copia.validityDays);
  const ultima = input.reservado.reservas.map((r) => r.localDate).sort().at(-1);
  const [pkg] = await tx
    .insert(studentPackage)
    .values({
      studentId: viejo.studentId, typeId: copia.typeId, name: copia.name, classes: copia.classes, startsOn,
      expiresOn: ultima && ultima > vence ? ultima : vence, validityDays: copia.validityDays,
      followsId: copia.isTrial ? null : viejo.followsId, origin: 'venta', createdBy: actor.kind === 'equipo' ? actor.id : null,
    })
    .returning({ id: studentPackage.id, classes: studentPackage.classes });
  await addMovement(tx, actor, { pkg, studentId: viejo.studentId, delta: copia.classes ?? 0, reason: 'alta' });
  if (!copia.isTrial) {
    await tx.update(studentPackage).set({ followsId: pkg.id }).where(and(eq(studentPackage.studentId, viejo.studentId), eq(studentPackage.followsId, viejo.id), isNull(studentPackage.voidedAt)));
  }
  return { id: pkg.id };
}

/**
 * Las reservas cambian de paquete sin que ella pierda ni gane clases: +1 en el viejo y −1 en el nuevo, por cada una. La
 * lista de espera no se toca: no guarda paquete. Si el nuevo trae menos clases que las reservadas, `MENOS_QUE_RESERVADAS`
 * (D10): quedaría con saldo negativo.
 */
export async function pasarLoReservadoTx(
  tx: Tx,
  actor: StudioActor,
  input: { reservado: LoReservado; viejo: PaqueteRow; nuevo: { id: string; classes: number | null } },
  now: Date,
): Promise<void> {
  if (input.nuevo.classes !== null && input.nuevo.classes < input.reservado.reservas.length) throw new CajaError('MENOS_QUE_RESERVADAS');
  for (const r of input.reservado.reservas) {
    const [b] = await tx
      .update(booking)
      .set({ packageId: input.nuevo.id, updatedAt: now })
      .where(and(eq(booking.id, r.bookingId), eq(booking.status, 'reservada'), eq(booking.packageId, input.viejo.id)))
      .returning({ id: booking.id });
    if (!b) throw new Error(`pasarLoReservadoTx: la reserva ${r.bookingId} cambió con la clase bloqueada.`);
    const mov = { studentId: input.viejo.studentId, reason: 'cambio_paquete' as const, bookingId: r.bookingId };
    await addMovement(tx, actor, { ...mov, pkg: input.viejo, delta: 1 });
    await addMovement(tx, actor, { ...mov, pkg: input.nuevo, delta: -1 });
  }
}
