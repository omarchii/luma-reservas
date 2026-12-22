import { and, asc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, packageAdjustment, packageType, student, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { CancelChangedError, cancelBooking, cancelBookingTx } from '@/lib/booking/cancel';
import { moveBooking } from '@/lib/booking/move';
import { logAudit } from '@/lib/audit';
import { classLabel, inBookingTx, loadPackagesMany, notifyStudent, usedThatDayMany, type ClassRow } from '@/lib/booking/core';
import { enFila, paquetesVigentes, pickPackage, porQueNoSirve, ventaLeSirve, type PorQueNoSirve } from '@/lib/booking/decide';
import { fechasEnFila } from '@/lib/booking/fila';
import { notices } from '@/lib/booking/notices';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { cuandoEsLaClase } from '@/lib/caja/avisos';
import { UserFacingError } from '@/lib/errors';
import { capitalizar } from '@/lib/text';
import { isStudentId, isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, puede as puedeCon, type Equipo } from './acceso';
import { CANCELAR_REGRESAR, ILIMITADO, MOTIVO_TEXTO, devolverEnTx, type DiasVencido, type MotivoDevolver } from './saldo';

/**
 * «Reservar por una alumna» (`reservas.alumnas`). El equipo reserva, cambia y cancela con las mismas reglas que la
 * alumna (tope, saldo, Ilimitado, fila, horas para cancelar), salvo una: también reserva o la cambia a una clase de un día
 * que ella todavía no ve (regla 6 del usuario, 2026-12-07). Los servicios de `booking/` son los mismos y el movimiento queda
 * a nombre de quien lo hizo (`actorKind: 'equipo'`). Solo en las clases que ve (`acceso().ver`): una coach con este permiso
 * y sin «Ver todas las clases» reserva, cambia y cancela solo en las suyas.
 */
const puede = (e: Equipo) => puedeCon(e, 'reservas.alumnas');

/**
 * Que vea esa clase (revisión final): si no, «No encontramos esa clase.» y no se toca nada. Lo de «ya empezó» o «el
 * estudio la canceló» lo dicen los servicios de reservas con su texto, como a la alumna. Una clase que no existe pasa:
 * también la rechaza el servicio con el suyo. Lectura sin candado, como las de `clases.ts`: los servicios bloquean.
 */
async function laVe(db: DbOrTx, e: Equipo, classId: string, now: Date) {
  const [c] = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  if (c && !acceso(e, c, now, await getBookingRules(db)).ver) throw new UserFacingError(NO_ENCONTRADA);
}

/** La clase de una reserva de esa alumna, si existe (si no, o si es de otra alumna, lo dice el servicio). */
async function claseDeLaReserva(db: DbOrTx, studentId: string, bookingId: string) {
  const [b] = isUuid(bookingId) ? await db.select({ classId: booking.classId }).from(booking).where(and(eq(booking.id, bookingId), eq(booking.studentId, studentId))) : [];
  return b?.classId ?? null;
}

// Sin acentos ni mayúsculas, sin la extensión `unaccent` (no está en la base y sumarla sería otra migración).
// Con mayúsculas: con la configuración «C» de la base, `lower()` no baja «Á» (2.ª revisión).
const CON = 'áéíóúüñàèìòùÁÉÍÓÚÜÑÀÈÌÒÙ';
const SIN = 'aeiouunaeiouaeiouunaeiou';
export const plano = (v: SQL) => sql`translate(lower(${v}), ${CON}, ${SIN})`;
export const planoJs = (v: string) => [...v.toLowerCase()].map((ch) => (CON.includes(ch) ? SIN[CON.indexOf(ch)] : ch)).join('');

/**
 * Los dígitos con que se busca por teléfono, o '' si el texto no parece teléfono. El teléfono se guarda con espacios y
 * lada («+52 998 111 5530»): se comparan solo sus dígitos. Con una letra o una «@» es un nombre o un correo
 * («ana2024@…»), y sus dígitos no deben traer a quien los tenga en el teléfono.
 */
export const digitosDeTelefono = (q: string) => (/[\p{L}@]/u.test(q) ? '' : q.replace(/\D/g, ''));

const LIMITE = 20;

/**
 * Lo que le queda para una clase de cierto día. `otroDia`: ese día no, pero tiene un paquete que le sirve otro (en pausa,
 * vence antes, el Ilimitado ya usado). `ventaNoSirve`: hay paquetes a la venta y ninguno le serviría para ese día
 * (`ventaLeSirve`; caso 2 de la revisión del dinero, 2026-12-12): «Vender un paquete» no se ofrece. La muestra no cuenta
 * (es una vez por persona). En su lugar, el renglón bajo su nombre dice por qué no entra con `motivo` (`porQueNoSirve`;
 * `textoFilaSinClases`; caso 11, dibujo aprobado el 2026-12-12; crítica 1, 2026-12-15): solo con `ventaNoSirve`, y null si no es ninguno de los tres del dibujo. El servidor también la
 * rechaza antes de vender (`recibirAlumna`) con el mismo «No le quedan clases para este día.».
 */
export type Quedan =
  | { tipo: 'clases'; paquete: string; quedan: number }
  | { tipo: 'ilimitado' }
  | { tipo: 'sin-clases'; otroDia: boolean; ventaNoSirve: boolean; motivo: PorQueNoSirve | null };
/** El correo y el teléfono, en null para quien no tiene «Ver las alumnas» (Alumnas, 2026-12-09). */
export type AlumnaHallada = Pick<typeof student.$inferSelect, 'id' | 'name' | 'lastName'> & { email: string | null; phone: string | null; quedan?: Quedan };

/**
 * Alumnas activas cuyo nombre, apellido o correo contiene el texto (sin acentos ni mayúsculas), o cuyo teléfono trae
 * los dígitos del texto (si trae 3 o más y ni letras ni «@»). Hasta 20. Su id, nombre y apellido; su correo y su teléfono,
 * solo a quien tiene «Ver las alumnas» (el usuario, 2026-12-09): a los demás van en null, y se busca igual por ellos. Nada
 * de salud ni de su cuenta. Con `fecha` (la de la clase en que se le va a reservar), cuántas clases le quedan a cada una
 * para ese día.
 */
export async function buscarAlumnas(db: DbOrTx, e: Equipo, q: string, fecha?: string, now = new Date()): Promise<AlumnaHallada[]> {
  puede(e);
  const t = planoJs(q.trim());
  if (t.length < 2) return [];
  // `%`, `_` y `\` se buscan tal cual (en Postgres `\` es el escape de `like` por omisión).
  const like = `%${t.replace(/[%_\\]/g, '\\$&')}%`;
  const porTexto = sql`${plano(sql`${student.name} || ' ' || ${student.lastName} || ' ' || ${student.email}`)} like ${like}`;
  const digitos = digitosDeTelefono(q);
  const porTelefono = digitos.length >= 3 ? sql`regexp_replace(coalesce(${student.phone}, ''), '[^0-9]', '', 'g') like ${`%${digitos}%`}` : null;
  // Sin el permiso ni se leen de la base.
  const veAlumnas = e.permissions.has('alumnas.ver');
  const nada = sql<null>`null`;
  const halladas = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: veAlumnas ? student.email : nada, phone: veAlumnas ? student.phone : nada })
    .from(student)
    .where(and(eq(student.active, true), porTelefono ? or(porTexto, porTelefono) : porTexto))
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id))
    .limit(LIMITE);
  if (!fecha) return halladas;
  const quedan = await loQueLesQueda(
    db,
    halladas.map((a) => a.id),
    fecha,
    now,
  );
  return halladas.map((a) => ({ ...a, quedan: quedan.get(a.id)! }));
}

/** Cuántas clases le quedan a cada una para una clase de ese día, sin buscarlas (las de «Hace poco», la que ya se eligió). */
export async function quedanAlumnas(db: DbOrTx, e: Equipo, ids: string[], fecha: string, now = new Date()): Promise<Record<string, Quedan>> {
  puede(e);
  if (ids.length === 0) return {};
  const activas = await db
    .select({ id: student.id })
    .from(student)
    .where(and(inArray(student.id, ids), eq(student.active, true)));
  return Object.fromEntries(
    await loQueLesQueda(
      db,
      activas.map((a) => a.id),
      fecha,
      now,
    ),
  );
}

/**
 * El paquete con que el servidor reservaría ese día (`pickPackage`, la misma regla que `availablePackage` al reservar) y lo
 * que le queda a ese, no la suma de todos. Las mismas consultas para una que para veinte.
 */
async function loQueLesQueda(db: DbOrTx, ids: string[], fecha: string, now: Date): Promise<Map<string, Quedan>> {
  if (ids.length === 0) return new Map();
  const rules = await getBookingRules(db);
  const paquetes = await loadPackagesMany(db, ids);
  const usadas = await usedThatDayMany(db, ids, fecha, rules);
  const hoy = studioDate(now);
  const elegido = new Map(ids.map((id) => [id, pickPackage(paquetes.get(id)!, fecha, usadas, rules)]));
  // Los paquetes que se venden, sin la muestra: con ellos se mira si una venta le serviría ese día (solo a quien no tiene).
  const aLaVenta = [...elegido.values()].some((p) => !p)
    ? await db
        .select({ classes: packageType.classes, validityDays: packageType.validityDays, isTrial: packageType.isTrial })
        .from(packageType)
        .where(and(eq(packageType.visible, true), eq(packageType.isTrial, false)))
    : [];
  return new Map(
    await Promise.all(
      ids.map(async (id): Promise<[string, Quedan]> => {
        const suyos = paquetes.get(id)!;
        const p = elegido.get(id);
        if (!p) {
          const otroDia = paquetesVigentes(suyos, hoy).some((x) => x.classes === null || x.balance > 0);
          // Sin paquetes a la venta no se descarta nada: «No hay paquetes a la venta» lo dice la hoja que vende.
          const reservadasEnFila = aLaVenta.length > 0 && suyos.some((x) => enFila(x, hoy)) ? await fechasEnFila(db, id, suyos, hoy) : {};
          const ventaNoSirve = aLaVenta.length > 0 && !aLaVenta.some((t) => ventaLeSirve(suyos, t, fecha, hoy, usadas, rules, reservadasEnFila));
          return [id, { tipo: 'sin-clases', otroDia, ventaNoSirve, motivo: ventaNoSirve ? porQueNoSirve(suyos, fecha, hoy, rules) : null }];
        }
        return [id, p.classes === null ? { tipo: 'ilimitado' } : { tipo: 'clases', paquete: p.name ?? '', quedan: p.balance }];
      }),
    ),
  );
}

const NO_ALUMNA = 'No encontramos a esa alumna.';

/**
 * Los servicios le hablan a la alumna («No te quedan clases…»); al equipo se le habla de ella. Se cambia solo el texto
 * y el error sigue siendo del mismo tipo (`NoCreditError` sigue diciendo a la pantalla que ofrezca paquetes).
 */
/** Al equipo, si la reserva ya está marcada como que llegó (`YA_LLEGASTE` de `cancelBookingTx`; decisión del 2026-12-08). */
export const YA_LLEGO = 'Ya está marcada como que llegó: esa clase ya no se puede cancelar.';
/** Al equipo, al cambiarla de clase ya marcada como que llegó, sin que el estudio moviera esa clase (`YA_LLEGASTE_CAMBIAR`). */
export const YA_LLEGO_CAMBIAR = 'Ya está marcada como que llegó: esa clase ya no se puede cambiar.';
const PARA_EQUIPO: [RegExp, string][] = [
  [/^Ya te marcaron como que llegaste: esta clase ya no se puede cancelar\.$/, YA_LLEGO],
  [/^Ya te marcaron como que llegaste: esta clase ya no se puede cambiar\.$/, YA_LLEGO_CAMBIAR],
  [/^No encontramos tu cuenta\.$/, NO_ALUMNA],
  [/^Ya tienes lugar en esta clase\.$/, 'Ya tiene lugar en esta clase.'],
  [/^Ya estás en la lista de esta clase\.$/, 'Ya está en la lista de esta clase.'],
  [/^Para anotarte necesitas tener una clase disponible para ese día\.$/, 'Para anotarla necesita tener una clase disponible para ese día.'],
  [/^No te quedan clases para este día\.$/, 'No le quedan clases para este día.'],
  [/^Elige una clase distinta a la que ya tienes\.$/, 'Elige una clase distinta a la que ya tiene.'],
  [/^(Faltan menos de .+) para tu clase, así que ya no se puede cambiar\.$/, '$1 para su clase, así que ya no se puede cambiar.'],
  [/^Ese día ya tienes tu clase del Ilimitado\.$/, 'Ese día ya tiene su clase del Ilimitado.'],
  [/^Ese día ya tienes tus (\d+) clases del Ilimitado\.$/, 'Ese día ya tiene sus $1 clases del Ilimitado.'],
  [/^Esa clase queda fuera de tu paquete(.*)$/, 'Esa clase queda fuera de su paquete$1'],
  [/^Esa clase queda fuera de tus paquetes(.*)$/, 'Esa clase queda fuera de sus paquetes$1'],
];
const TARDE = 'Ya es tarde: si la cancelas, la clase sí se usa de su paquete.';

/** El texto que ve el equipo para un error de los servicios de reservas (los demás no hablan de «tú»). */
export function paraEquipo(message: string): string {
  for (const [re, to] of PARA_EQUIPO) if (re.test(message)) return message.replace(re, to);
  return message;
}

/*
 * Lo que hace el equipo por una alumna va a la bitácora («Lo último»; casos de Fable del panel, 2), en la transacción del
 * servicio y con las clases bloqueadas: si no se puede escribir, no se guarda nada (como `clases.ts`). En tercera persona,
 * con quién lo hizo (`actorId`), qué alumna (nombre y apellido) y qué clase. Nada de salud.
 */

/** «mié 25 nov · 8:00 AM»: la clase en un renglón de la bitácora. */
export const cuando = (c: Pick<ClassRow, 'localDate' | 'startsAt'>) => `${dayLabelShort(c.localDate).toLowerCase()} · ${timeLabel(studioTime(c.startsAt))}`;

/** Nombre y apellido de la alumna, para la bitácora. */
export async function nombreDe(tx: Tx, studentId: string) {
  const [s] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, studentId));
  return `${s?.name ?? ''} ${s?.lastName ?? ''}`.trim() || 'una alumna';
}

/** Con las clases ya bloqueadas se vuelve a ver que las siga viendo (pudo cambiar la coach entre la lectura y el candado). */
async function sigueViendo(tx: Tx, e: Equipo, now: Date, clases: ClassRow[], reglas?: BookingRules) {
  const rules = reglas ?? (await getBookingRules(tx));
  for (const c of clases) if (!acceso(e, c, now, rules).ver) throw new UserFacingError(NO_ENCONTRADA);
}

const anotar = (tx: Tx, e: Equipo, action: string, entityId: string, summary: string) => logAudit(tx, { actorId: e.id, action, entity: 'reserva', entityId, summary });

async function porElEquipo<T>(studentId: string, fn: () => Promise<T>): Promise<T> {
  // `student.id` es texto de Better Auth, no uuid: un id con otra forma no llega a la base.
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  try {
    return await fn();
  } catch (err) {
    if (err instanceof CancelChangedError) err.message = TARDE;
    else if (err instanceof UserFacingError) err.message = paraEquipo(err.message);
    throw err;
  }
}

export async function reservarPorAlumna(db: Db, e: Equipo, input: { studentId: string; classId: string; reformerId?: string }, now: Date) {
  const actor = puede(e);
  return porElEquipo(input.studentId, async () => {
    await laVe(db, e, input.classId, now);
    return book(db, actor, input, now, async (tx, { cls, bookingId }) => {
      await sigueViendo(tx, e, now, [cls]);
      await anotar(tx, e, 'reserva.reservar', bookingId, `Reservó a ${await nombreDe(tx, input.studentId)} en la clase del ${cuando(cls)}`);
    });
  });
}

/**
 * La anota en la lista de espera de una clase llena, desde Caja (dibujo a-llena, a-anotada): lo mismo que pide la app cuando
 * se anota ella (`joinWaitlist`), más que quien la anota vea esa clase. Le avisa y dice en qué lugar quedó.
 */
export async function anotarEnListaPorAlumna(db: Db, e: Equipo, input: { studentId: string; classId: string }, now: Date): Promise<{ entryId: string; lugar: number }> {
  const actor = puede(e);
  return porElEquipo(input.studentId, async () => {
    await laVe(db, e, input.classId, now);
    let lugar = 0;
    const { entryId } = await joinWaitlist(db, actor, input, now, async (tx, { cls, entryId }) => {
      await sigueViendo(tx, e, now, [cls]);
      // La clase está bloqueada: nadie entra ni sale de su lista mientras se cuenta, y ella es la última.
      const [n] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(waitlistEntry)
        .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
      lugar = n.n;
      const { coach } = await classLabel(tx, cls);
      await notifyStudent(tx, input.studentId, notices.esperaAnotada(entryId, cls.id, capitalizar(cuandoEsLaClase(cls)), coach, lugar));
      await anotar(tx, e, 'reserva.lista', entryId, `Anotó a ${await nombreDe(tx, input.studentId)} en la lista de la clase del ${cuando(cls)}`);
    });
    return { entryId, lugar };
  });
}

/** Tiene que ver las dos: la clase de la reserva y la clase a la que la cambia. */
export async function cambiarPorAlumna(db: Db, e: Equipo, input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }, now: Date) {
  const actor = puede(e);
  return porElEquipo(input.studentId, async () => {
    const desde = await claseDeLaReserva(db, input.studentId, input.bookingId);
    if (desde) await laVe(db, e, desde, now);
    await laVe(db, e, input.toClassId, now);
    return moveBooking(db, actor, input, now, async (tx, { from, to, bookingId }) => {
      await sigueViendo(tx, e, now, [from, to]);
      await anotar(tx, e, 'reserva.cambiar', bookingId, `Cambió la reserva de ${await nombreDe(tx, input.studentId)} del ${cuando(from)} a la del ${cuando(to)}`);
    });
  });
}

/** El equipo dice en `expected` lo que le enseñó la pantalla: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`). */
export async function cancelarPorAlumna(db: Db, e: Equipo, input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }, now: Date) {
  const actor = puede(e);
  return porElEquipo(input.studentId, async () => {
    const desde = await claseDeLaReserva(db, input.studentId, input.bookingId);
    if (desde) await laVe(db, e, desde, now);
    return cancelBooking(db, actor, input, now, async (tx, { cls, bookingId, kind }) => {
      await sigueViendo(tx, e, now, [cls]);
      const como = kind === 'a_tiempo' ? 'a tiempo' : 'tarde';
      await anotar(tx, e, 'reserva.cancelar', bookingId, `Canceló ${como} la reserva de ${await nombreDe(tx, input.studentId)} del ${cuando(cls)}`);
    });
  });
}

/** Al equipo, cuando la reserva ya estaba cancelada tarde (por ella o por otra persona) y sin devolución (revisión de calidad de la tarea 9, M4). */
export const YA_CANCELADA_TARDE = 'Esa reserva ya se canceló tarde y la clase no se le regresó. Para regresársela, usa «Devolver una clase» en su ficha.';
/** Se agrega a un error de la devolución: la cancelación tampoco se guardó (revisión de calidad de la tarea 9, M3). */
export const NO_SE_CANCELO = 'No se canceló su reserva.';
const YA_CANCELADA = 'Esta reserva ya está cancelada.';

/**
 * «Se le regresa» al cancelar tarde por una alumna (decisión 3 del usuario en la spec del panel; decisión 10 del plan de
 * la 2b). Pide «Reservar por una alumna» y «Devolver una clase». En una sola transacción cancela con la regla de siempre
 * (`cancelBookingTx`) y, si fue tarde, le devuelve esa clase con su motivo (`devolverEnTx`, como «Devolver una clase»; con
 * el paquete vencido, también como allí: pide «Devolver con el paquete vencido» y `dias`). Si algo falla, no pasa nada: ni
 * la cancelación, ni la devolución, ni el aviso, ni la bitácora.
 * Si al guardar ya no es tarde (el estudio movió la clase después de que reservó, o faltan más de las horas de cancelar),
 * se cancela a tiempo: la clase regresa sola y no hay devolución (`kind: 'a_tiempo'`). No aplica al Ilimitado.
 * El lugar pasa a la lista de espera como en cualquier cancelación. A la alumna le llega «El estudio canceló tu reserva»
 * con «La clase regresó a tu paquete.». En la bitácora, un solo renglón (`reserva.cancelar_regresar`), sin su nombre ni salud.
 * Sin «Deshacer»: el de «Devolver una clase» solo quitaría la devolución y la cancelación tarde se quedaría (ella perdería
 * la clase). Por eso el resultado no trae `adjustmentId` y `porQueNoSeDeshace` la rechaza (`SIN_DESHACER_REGRESO`).
 */
export async function cancelarTardeYRegresar(
  db: Db,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido },
  now: Date,
): Promise<{ kind: 'a_tiempo' } | { kind: 'tarde'; quedan: number; vence: string }> {
  const actor = puede(e);
  puedeCon(e, 'clases.devolver');
  return porElEquipo(input.studentId, async () => {
    const classId = await claseDeLaReserva(db, input.studentId, input.bookingId);
    if (!classId) throw new UserFacingError('No encontramos esa reserva.');
    await laVe(db, e, classId, now);
    await settleDueOffers(db, classId, now);
    try {
      return await inBookingTx(db, async (tx) => {
        // El Ilimitado no tiene clase que devolver: no se cancela nada (el tipo del paquete no cambia, se lee sin candado).
        const [p] = await tx
          .select({ classes: studentPackage.classes })
          .from(booking)
          .innerJoin(studentPackage, eq(studentPackage.id, booking.packageId))
          .where(eq(booking.id, input.bookingId));
        if (p?.classes === null) throw new UserFacingError(ILIMITADO);
        const rules = await getBookingRules(tx);
        const r = await cancelBookingTx(tx, actor, { studentId: input.studentId, bookingId: input.bookingId, classId }, now, rules, { regresa: true });
        await sigueViendo(tx, e, now, [r.cls], rules);
        const cual = `una reserva del ${cuando(r.cls)}`;
        if (r.kind === 'a_tiempo') {
          await anotar(tx, e, CANCELAR_REGRESAR, r.bookingId, `Canceló a tiempo ${cual} (ya no era tarde: la clase regresó sola)`);
          return { kind: 'a_tiempo' as const };
        }
        let d: Awaited<ReturnType<typeof devolverEnTx>>;
        try {
          d = await devolverEnTx(tx, e, input, now);
        } catch (err) {
          // Si la devolución no se puede, la cancelación tampoco se guarda: el texto lo dice (paquete vencido, días).
          if (err instanceof UserFacingError) err.message = `${err.message} ${NO_SE_CANCELO}`;
          throw err;
        }
        const dias = d.vencido ? ` con ${input.dias} días` : '';
        await anotar(tx, e, CANCELAR_REGRESAR, r.bookingId, `Canceló tarde ${cual} y regresó la clase a su paquete${dias} · ${MOTIVO_TEXTO[input.motivo]}`);
        // Sin «Deshacer» (revisión del plan, P2-M3): no se devuelve el id de la devolución, y `porQueNoSeDeshace` la rechaza.
        return { kind: 'tarde' as const, quedan: d.quedan, vence: d.vence };
      });
    } catch (err) {
      // Si ya estaba cancelada tarde (ella canceló desde su app un momento antes) y sin devolución, se le dice al equipo
      // cómo regresársela. Ya fuera de la transacción: se lee lo que quedó.
      if (err instanceof UserFacingError && err.message === YA_CANCELADA) {
        const [b] = await db.select({ status: booking.status }).from(booking).where(eq(booking.id, input.bookingId));
        const [dev] = await db
          .select({ id: packageAdjustment.id })
          .from(packageAdjustment)
          .where(and(eq(packageAdjustment.bookingId, input.bookingId), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
        if (b?.status === 'cancelada_tarde' && !dev) err.message = YA_CANCELADA_TARDE;
      }
      throw err;
    }
  });
}
