import { and, eq, gt, inArray, isNull, ne, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, paymentHold, reformer, student, studentNotification, studentPackage, teamMember, waitlistEntry } from '@/db/schema';
import type { ClaseDelAviso, DatosAviso } from '@/lib/avisos/datos';
import { kickDelivery } from '@/lib/avisos/empujon';
import { CONCURRENT_CHANGE, UserFacingError, isConcurrencyFailure, isUniqueViolation } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { coachShortName } from './coach-name';
import { HOLDING, USES_DAY, pickPackage, suggestReformer, usesDay, type PackageView } from './decide';
import type { ClassLabel, Notice } from './notices';
import type { BookingRules } from './rules';
import { dayLabelShort, studioTime, timeLabel } from './time';

export { HOLDING, USES_DAY };

/** Quién hace la operación: la alumna, alguien del equipo (2B) o el sistema (el reloj y los scripts). */
export type BookingActor = { kind: 'alumna'; id: string } | { kind: 'equipo'; id: string } | { kind: 'sistema' };
export const actorId = (a: BookingActor): string | null => (a.kind === 'sistema' ? null : a.id);
/** Lo que solo hace el estudio (2B) o el sistema, nunca una alumna: cancelar una clase, resolver una pausa. */
export type StudioActor = Exclude<BookingActor, { kind: 'alumna' }>;

/**
 * Una alumna nunca hace lo del estudio. El tipo ya lo impide; esto cubre a quien llegue con un valor sin tipo
 * (por ejemplo, desde una acción de servidor). Como en `assertActsFor`, para ella es como si eso no existiera.
 */
export function assertStudio(actor: StudioActor, message: string): void {
  if ((actor as BookingActor).kind === 'alumna') throw new UserFacingError(message);
}

/**
 * La alumna solo actúa por sí misma; el equipo y el sistema, por cualquiera.
 * El texto no dice nada de más: para ella es como si eso no existiera.
 */
export function assertActsFor(actor: BookingActor, studentId: string, message = 'No encontramos lo que buscas.'): void {
  if (actor.kind === 'alumna' && actor.id !== studentId) throw new UserFacingError(message);
}

/** El reformer que quería ya no está libre: la pantalla le pide elegir otro. */
export class PlaceTakenError extends UserFacingError {
  constructor() {
    super('Alguien acaba de tomar ese lugar. Elige otro.');
    this.name = 'PlaceTakenError';
  }
}

/** No queda ningún lugar: la pantalla ofrece la lista de espera. */
export class ClassFullError extends UserFacingError {
  constructor() {
    super('Esta clase está llena.');
    this.name = 'ClassFullError';
  }
}

/** No tiene una clase disponible para esa fecha: la pantalla ofrece «Ver paquetes». */
export class NoCreditError extends UserFacingError {
  constructor(message = 'No te quedan clases para este día.') {
    super(message);
    this.name = 'NoCreditError';
  }
}

export type ClassRow = typeof classSession.$inferSelect;
/**
 * Al cancelar una reserva se quita la marca de la lista con su hora y quién la puso (las tres van juntas): una
 * cancelada no se pasa por lista, y si vuelve a quedar en pie no debe llegar al cierre con una falta vieja.
 */
export const SIN_MARCA = { attendance: null, attendanceAt: null, attendanceBy: null } as const;
export type BookingRow = typeof booking.$inferSelect;

/** El índice único que impide dos reservas en el mismo reformer de una clase. */
export const PLACE_CONSTRAINT = 'booking_class_reformer_idx';

/** El nombre de la restricción que rompió un error de Postgres, también si viene envuelto en `cause` (Drizzle, PGlite, pg). */
export function pgConstraint(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    const c = (e as { constraint?: unknown }).constraint;
    if (typeof c === 'string') return c;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

const ATTEMPTS = 3;
const pause = () => new Promise((r) => setTimeout(r, 10 + Math.random() * 40));

/**
 * Una operación de reservas: una transacción que se repite (hasta 3 veces, con una pausa corta al azar)
 * si Postgres la corta por un cruce con otra. Si sigue chocando, sale un error amable.
 * Con `placeTaken`, un choque con el índice del reformer sale como «lugar tomado»; los demás choques salen tal cual.
 */
export async function inBookingTx<T>(db: Pick<Db, 'transaction'>, fn: (tx: Tx) => Promise<T>, opts: { placeTaken?: boolean } = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.transaction(fn);
    } catch (err) {
      if (isConcurrencyFailure(err)) {
        if (attempt >= ATTEMPTS) throw new UserFacingError(CONCURRENT_CHANGE);
        await pause();
        continue;
      }
      if (opts.placeTaken && isUniqueViolation(err) && pgConstraint(err) === PLACE_CONSTRAINT) throw new PlaceTakenError();
      throw err;
    }
  }
}

// Los bloqueos son FOR NO KEY UPDATE, no FOR UPDATE: cada insert con llave foránea toma FOR KEY SHARE
// sobre la fila a la que apunta, y eso choca con FOR UPDATE pero no con NO KEY UPDATE. Así, avisar a otra
// alumna (insertar en su bandeja) mientras ella tiene su propia operación abierta no deja a las dos esperándose.

/** Bloquea la clase hasta que termine la transacción. Toda operación sobre una clase empieza aquí. */
export async function lockClass(tx: Tx, classId: string): Promise<ClassRow> {
  const [row] = isUuid(classId) ? await tx.select().from(classSession).where(eq(classSession.id, classId)).for('no key update') : [];
  if (!row) throw new UserFacingError('Esa clase ya no está en el horario.');
  return row;
}

/** Bloquea varias clases, siempre en el mismo orden, para que dos operaciones no se esperen entre sí. */
export async function lockClasses(tx: Tx, classIds: string[]): Promise<Map<string, ClassRow>> {
  const out = new Map<string, ClassRow>();
  for (const id of [...new Set(classIds)].sort()) out.set(id, await lockClass(tx, id));
  return out;
}

/**
 * Bloquea la fila de la alumna sin pedir su cuenta activa (`lockStudent` sí la pide): lo usan las operaciones del estudio
 * o del reloj que tocan a varias alumnas (cancelar una clase, pasar lista, las metas), donde una dada de baja no debe
 * hacerlas fallar. Va después de las clases, en el orden de siempre.
 */
export async function lockStudentRow(tx: Tx, studentId: string) {
  await tx.select({ id: student.id }).from(student).where(eq(student.id, studentId)).for('no key update');
}

/** Bloquea a la alumna: así dos operaciones suyas a la vez no gastan la misma clase. Va después de las clases. */
export async function lockStudent(tx: Tx, studentId: string) {
  const [row] = await tx.select({ id: student.id, active: student.active }).from(student).where(eq(student.id, studentId)).for('no key update');
  if (!row || !row.active) throw new UserFacingError('No encontramos tu cuenta.');
  return row;
}

/**
 * Los paquetes de varias alumnas a la vez (la lista del panel), con su saldo y sus pausas aceptadas. Tres consultas.
 * Sin los anulados (3a, spec del dinero §3.9 y §17: un anulado no cuenta como vigente en ningún lado). Con `conAnulados`,
 * los trae marcados (`anulado`): solo para lo que enseña lo que ya pasó (Tus movimientos, la ficha) y las invariantes.
 */
export async function loadPackagesMany(db: DbOrTx, studentIds: string[], opts: { conAnulados?: boolean } = {}): Promise<Map<string, PackageView[]>> {
  const out = new Map<string, PackageView[]>(studentIds.map((id) => [id, []]));
  if (studentIds.length === 0) return out;
  const pkgs = await db
    .select({
      studentId: studentPackage.studentId,
      id: studentPackage.id,
      name: studentPackage.name,
      classes: studentPackage.classes,
      startsOn: studentPackage.startsOn,
      expiresOn: studentPackage.expiresOn,
      followsId: studentPackage.followsId,
      validityDays: studentPackage.validityDays,
      createdAt: studentPackage.createdAt,
      voidedAt: studentPackage.voidedAt,
    })
    .from(studentPackage)
    .where(and(inArray(studentPackage.studentId, studentIds), opts.conAnulados ? undefined : isNull(studentPackage.voidedAt)));
  if (pkgs.length === 0) return out;
  const sums = await db
    .select({ packageId: creditMovement.packageId, total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(inArray(creditMovement.studentId, studentIds))
    .groupBy(creditMovement.packageId);
  const pauses = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate })
    .from(freezeRequest)
    .where(and(inArray(freezeRequest.studentId, studentIds), eq(freezeRequest.status, 'aceptada')));
  const balance = new Map(sums.map((s) => [s.packageId, s.total]));
  for (const { studentId, createdAt, voidedAt, ...p } of pkgs) {
    out.get(studentId)!.push({
      ...p,
      grantedAt: createdAt.getTime(),
      balance: balance.get(p.id) ?? 0,
      pauses: pauses.filter((x) => x.packageId === p.id).map(({ from, to }) => ({ from, to })),
      // Solo con la opción: sin ella, la forma es la de siempre (hay pruebas que la comparan con `toEqual`).
      ...(opts.conAnulados ? { anulado: voidedAt !== null } : {}),
    });
  }
  return out;
}

/** Los paquetes de la alumna con su saldo (la suma de sus movimientos) y sus pausas aceptadas; sin anulados, salvo `conAnulados`. */
export async function loadPackages(db: DbOrTx, studentId: string, opts: { conAnulados?: boolean } = {}): Promise<PackageView[]> {
  return (await loadPackagesMany(db, [studentId], opts)).get(studentId)!;
}

/** El saldo de un paquete: la suma de sus movimientos. */
export async function balanceOf(db: DbOrTx, packageId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
    .from(creditMovement)
    .where(eq(creditMovement.packageId, packageId));
  return row.total;
}

/**
 * El mismo saldo que `balanceOf` (la suma de los movimientos del paquete), como subconsulta, para leerlo o filtrar por él
 * dentro de otra consulta. `packageId` es la columna (o el valor) del paquete de la consulta de afuera.
 */
export function balanceSql(packageId: SQLWrapper): SQL<number> {
  return sql<number>`(select coalesce(sum(${creditMovement.delta}), 0)::int from ${creditMovement} where ${creditMovement.packageId} = ${packageId})`;
}

/**
 * Cuántas clases lleva ese día cada paquete de la alumna (para el Ilimitado). La cancelada tarde cuenta solo con el
 * ajuste `ilimitadoTardeGastaDia` encendido (H9). `exceptBookingId` deja fuera una reserva.
 */
export async function usedThatDay(
  db: DbOrTx,
  studentId: string,
  localDate: string,
  rules: Pick<BookingRules, 'ilimitadoTardeGastaDia'>,
  exceptBookingId?: string,
): Promise<Record<string, number>> {
  return usedThatDayMany(db, [studentId], localDate, rules, exceptBookingId);
}

/** Lo mismo de varias alumnas en una consulta: por paquete, y cada paquete es de una sola. */
export async function usedThatDayMany(
  db: DbOrTx,
  studentIds: string[],
  localDate: string,
  rules: Pick<BookingRules, 'ilimitadoTardeGastaDia'>,
  exceptBookingId?: string,
): Promise<Record<string, number>> {
  const rows = await db
    .select({ packageId: booking.packageId, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(inArray(booking.studentId, studentIds), eq(classSession.localDate, localDate), inArray(booking.status, usesDay(rules)), exceptBookingId ? ne(booking.id, exceptBookingId) : undefined))
    .groupBy(booking.packageId);
  return Object.fromEntries(rows.map((r) => [r.packageId, r.n]));
}

/** El paquete con el que la alumna puede tomar una clase de esa fecha (reglas 1 y 2), o null si no tiene. */
export async function availablePackage(
  db: DbOrTx,
  studentId: string,
  localDate: string,
  rules: Pick<BookingRules, 'ilimitadoPorDia' | 'ilimitadoTardeGastaDia'>,
): Promise<PackageView | null> {
  return pickPackage(await loadPackages(db, studentId), localDate, await usedThatDay(db, studentId, localDate, rules), rules);
}

/**
 * Los reformers ocupados de cada clase: los de sus reservas en pie, los apartados por una oferta y los lugares apartados
 * mientras alguien paga en línea (abajo).
 * Es la cuenta de lugares que usan reservar (`freeReformers`), el horario y Elegir lugar (2c). El salón del panel
 * (`equipo/dia.ts`) y los lugares al mover (`equipo/para-mover.ts`) llevan la suya.
 * Con `now`, una oferta vencida ya no aparta (para lo que solo lee y no puede vencerla); sin `now`, cuenta toda oferta
 * en pie (las operaciones vencen antes las suyas con `expireDueOffers`). Una oferta sin hora de vencimiento sigue
 * apartando también con `now`, porque `expireDueOffers` nunca la vence.
 * Con `soloReservas`, solo los de sus reservas en pie, sin las ofertas: sacar un reformer de uso lo usa para que una
 * reserva le gane el lugar a una oferta de la lista de espera (plan de la 2b, tarea 14; decidido por el usuario el
 * 2026-12-07). Nadie más lo pide: para reservar, una oferta sí aparta.
 * Los lugares apartados mientras alguien paga en línea (`payment_hold`, spec 3b §5.5) cuentan por su estado, no por su
 * hora: mientras sigan `apartado` nadie más los toma, aunque su tiempo haya pasado (puede haber un pago en camino; los
 * cierran los relojes o `revisarCompra`). Con `soloReservas` no cuentan: una reserva les gana el lugar, como a una oferta.
 *
 * Caso pasajero, a propósito: con `now`, el horario deja de contar una oferta recién vencida y enseña ese lugar libre.
 * Pero si en esa clase hay alguien «esperando», `book` vence la oferta y le pasa el lugar a la siguiente de la fila
 * (`offerFreePlaces`), así que contesta `ClassFullError`. Dura hasta que pasa el reloj (cada minuto); en pantalla lo
 * cubre la lectura 10 del plan del 2c.
 */
export async function takenReformers(
  db: DbOrTx,
  classIds: string[],
  opts: { now?: Date; soloReservas?: boolean } = {},
): Promise<Map<string, Set<string>>> {
  const out = new Map(classIds.map((id) => [id, new Set<string>()]));
  if (classIds.length === 0) return out;
  const booked = await db
    .select({ classId: booking.classId, reformerId: booking.reformerId })
    .from(booking)
    .where(and(inArray(booking.classId, classIds), inArray(booking.status, HOLDING)));
  const held = opts.soloReservas
    ? []
    : await db
        .select({ classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
        .from(waitlistEntry)
        .where(and(inArray(waitlistEntry.classId, classIds), eq(waitlistEntry.status, 'ofrecida'), opts.now ? or(isNull(waitlistEntry.offerExpiresAt), gt(waitlistEntry.offerExpiresAt, opts.now)) : undefined));
  const pagando = opts.soloReservas
    ? []
    : await db
        .select({ classId: paymentHold.classId, reformerId: paymentHold.reformerId })
        .from(paymentHold)
        .where(and(inArray(paymentHold.classId, classIds), eq(paymentHold.status, 'apartado')));
  for (const r of [...booked, ...held, ...pagando]) if (r.reformerId) out.get(r.classId)?.add(r.reformerId);
  return out;
}

/** Los reformers en uso que nadie tiene en esa clase: ni reservados, ni apartados por una oferta, ni apartados mientras alguien paga. En orden. */
export async function freeReformers(db: DbOrTx, classId: string): Promise<{ id: string; number: number }[]> {
  const all = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(reformer.number);
  const taken = (await takenReformers(db, [classId])).get(classId)!;
  return all.filter((r) => !taken.has(r.id));
}

/** El número de un reformer. */
export async function reformerNumber(db: DbOrTx, reformerId: string): Promise<number> {
  const [row] = await db.select({ number: reformer.number }).from(reformer).where(eq(reformer.id, reformerId));
  return row.number;
}

/** Cuántas veces ha usado la alumna cada reformer (por número). */
export async function reformerUse(db: DbOrTx, studentId: string): Promise<Record<number, number>> {
  const rows = await db
    .select({ number: reformer.number, n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, ['reservada', 'tomada'])))
    .groupBy(reformer.number);
  return Object.fromEntries(rows.map((r) => [r.number, r.n]));
}

/**
 * El reformer para una reserva nueva: el que pidió, si sigue libre, o el sugerido (regla 11).
 * Lanza ClassFullError si no queda ninguno y PlaceTakenError si el que pidió ya no está.
 */
export async function chooseReformer(tx: Tx, classId: string, studentId: string, wantedId?: string): Promise<{ id: string; number: number }> {
  const free = await freeReformers(tx, classId);
  if (free.length === 0) throw new ClassFullError();
  if (wantedId) {
    const wanted = free.find((r) => r.id === wantedId);
    if (!wanted) throw new PlaceTakenError();
    return wanted;
  }
  const inUse = await tx.select({ number: reformer.number }).from(reformer).where(eq(reformer.inUse, true));
  const n = suggestReformer(
    free.map((r) => r.number),
    await reformerUse(tx, studentId),
    inUse.map((r) => r.number),
  );
  return free.find((r) => r.number === n) ?? free[0];
}

export type MovementReason = 'alta' | 'reserva' | 'cancelacion' | 'cancelacion_tarde' | 'cambio' | 'pausa' | 'clase_cancelada' | 'devolucion' | 'ajuste' | 'anulacion' | 'cambio_paquete';

/** Anota un movimiento de clases. En el Ilimitado el movimiento queda en 0: no cuenta clases, pero deja el rastro. */
export async function addMovement(
  tx: Tx,
  actor: BookingActor,
  m: { pkg: { id: string; classes: number | null }; studentId: string; delta: number; reason: MovementReason; bookingId?: string; note?: string },
) {
  await tx.insert(creditMovement).values({
    packageId: m.pkg.id,
    studentId: m.studentId,
    delta: m.pkg.classes === null ? 0 : m.delta,
    reason: m.reason,
    bookingId: m.bookingId ?? null,
    actorKind: actor.kind,
    actorId: actorId(actor),
    note: m.note ?? null,
  });
}

/** El paquete de una reserva, con lo que piden los movimientos. */
export async function packageOf(db: DbOrTx, packageId: string): Promise<{ id: string; classes: number | null; expiresOn: string }> {
  const [row] = await db.select({ id: studentPackage.id, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, packageId));
  return row;
}

/**
 * Deja un aviso en la bandeja de la alumna, en la misma transacción que lo causa.
 * Si ya estaba, no lo repite. Devuelve true si lo puso.
 * Con `horaReal`, `created_at` es la hora de la base al escribirlo (`clock_timestamp()`) y no la del inicio de la
 * transacción: el recordatorio y «Tu clase cambió de hora» se escriben con la clase bloqueada, y así su orden es el del
 * candado (casos de Fable del panel, 9).
 * `datos`: lo que su correo necesita (`src/lib/avisos/datos.ts`); solo los cuatro avisos que van por correo.
 */
export async function notifyStudent(tx: DbOrTx, studentId: string, n: Notice, opts: { horaReal?: boolean; datos?: DatosAviso } = {}): Promise<boolean> {
  const rows = await tx
    .insert(studentNotification)
    .values({ studentId, ...n, datos: opts.datos ?? null, ...(opts.horaReal ? { createdAt: sql`clock_timestamp()` } : {}) })
    .onConflictDoNothing({ target: [studentNotification.studentId, studentNotification.dedupeKey] })
    .returning({ id: studentNotification.id });
  if (rows.length === 0) return false;
  // Puede ir dentro de una transacción todavía abierta: el empujón espera unos segundos, y si no alcanzó a verla,
  // la toma la vuelta del minuto.
  kickDelivery();
  return true;
}

/** Cómo se nombra una clase en un aviso. */
export async function classLabel(db: DbOrTx, cls: Pick<ClassRow, 'localDate' | 'startsAt' | 'coachId'>): Promise<ClassLabel> {
  const [coach] = await db.select({ name: teamMember.name }).from(teamMember).where(eq(teamMember.id, cls.coachId));
  const time = timeLabel(studioTime(cls.startsAt));
  return { when: `${dayLabelShort(cls.localDate)} · ${time}`, time, coach: coach ? coachShortName(coach.name) : 'tu coach' };
}

/**
 * La clase como la guarda un aviso para su correo (`datos`; spec de la crítica del panel, §11.3): cuándo empieza y su
 * coach, con el nombre que ve la alumna y el id de su foto (la sirve en JPG /correo/coach/<id>.jpg).
 */
export async function claseDelAviso(db: DbOrTx, cls: Pick<ClassRow, 'startsAt' | 'coachId'>): Promise<ClaseDelAviso> {
  const [coach] = await db.select({ name: teamMember.name, photoId: teamMember.photoId }).from(teamMember).where(eq(teamMember.id, cls.coachId));
  return { inicio: cls.startsAt.toISOString(), coach: { nombre: coach ? coachShortName(coach.name) : 'tu coach', fotoId: coach?.photoId ?? null } };
}

/** De qué clase es una reserva de la alumna. Lectura sin bloqueo, solo para saber qué clase bloquear. */
export async function classOfBooking(db: DbOrTx, bookingId: string, studentId: string): Promise<string> {
  const [row] = isUuid(bookingId)
    ? await db
        .select({ classId: booking.classId })
        .from(booking)
        .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId)))
    : [];
  if (!row) throw new UserFacingError('No encontramos esa reserva.');
  return row.classId;
}

/**
 * La reserva de la alumna, bloqueada y todavía en pie. Con la clase ya bloqueada.
 * Si ya la canceló (por ejemplo, tocó dos veces) o la clase ya pasó por el reloj, se lo dice; una reserva ajena
 * sigue sin existir para ella.
 */
export async function lockOwnBooking(tx: Tx, bookingId: string, studentId: string): Promise<BookingRow> {
  const [row] = await tx
    .select()
    .from(booking)
    .where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId)))
    .for('no key update');
  if (row && (row.status === 'cancelada' || row.status === 'cancelada_tarde')) throw new UserFacingError('Esta reserva ya está cancelada.');
  if (row && (row.status === 'tomada' || row.status === 'falta')) throw new UserFacingError('Esta clase ya empezó.');
  if (!row || row.status !== 'reservada') throw new UserFacingError('No encontramos esa reserva.');
  return row;
}
