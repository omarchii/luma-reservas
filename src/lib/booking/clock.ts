import { and, eq, gt, gte, inArray, isNull, lt, lte, not, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, freezeRequest, paymentHold, reformer, student, studentNotification, studentPackage, systemState, waitlistEntry } from '@/db/schema';
import { VERSION_DATOS } from '@/lib/avisos/datos';
import { cerrarLugarTx } from '@/lib/compra/lugar';
import { ESPERA_LUGAR_MS } from '@/lib/compra/lugar-puro';
import { avisarExtras } from '@/lib/equipo/avisos-coach';
import { reconstruirWebSiToca, revisarReconstruccion } from '@/lib/publish/reconstruir';
import { readState, writeState } from '@/lib/system-state';
import { balanceOf, claseDelAviso, classLabel, inBookingTx, loadPackages, lockClass, lockStudent, notifyStudent, reformerNumber, takenReformers } from './core';
import { revisarMetas } from './attendance';
import { cupoSql } from './cupo';
import { bookingWindow, haySiguiente, type PackageView } from './decide';
import { diasAbiertos } from './dias-abiertos';
import { acomodarFila } from './fila';
import { notices } from './notices';
import { expireDueOffers, ofrecerLugaresLibres } from './offers';
import { horasPara } from './horario-version';
import { getBookingRules, type BookingRules } from './rules';
import { addDays, studioDate, studioInstant } from './time';

const MIN = 60_000;
/**
 * Hasta cuántos días adelante existen las clases: los que ven las alumnas (`abreDias`) más una semana de margen para el
 * equipo (abrir días antes, reservar por una alumna, armar la semana). Plan de la 2b, decisión 6; antes eran 14 fijos.
 */
export function horizonteDias(rules: Pick<BookingRules, 'abreDias'>): number {
  return rules.abreDias + 7;
}
/** Los estados de una fila de espera que siguen abiertos. */
const OPEN_ENTRY = ['esperando', 'ofrecida'];

/**
 * Corre `fn` para cada clase, cada una en lo suyo: si una falla, se anota y siguen las demás
 * (el siguiente paso del reloj la vuelve a intentar). Devuelve la suma.
 */
async function eachClass(step: string, classIds: string[], fn: (classId: string) => Promise<number>): Promise<number> {
  let n = 0;
  for (const id of classIds) {
    try {
      n += await fn(id);
    } catch (err) {
      console.error(`[reloj] falló "${step}" en la clase ${id}`, err);
    }
  }
  return n;
}

/**
 * 1. Crea las clases de `desde` a `hasta` (por omisión, de hoy a hoy + `horizonteDias`), cada fecha con las horas que le
 * tocan (`horasPara`: la versión del horario de su día y su turno). Es para fechas aún no creadas (el reloj solo pide las
 * posteriores a `reservas.clases_hasta`) o para una carga recién hecha (`armarHorizonte`): ahí los índices únicos (renglón
 * del horario y fecha; una sola clase en pie por hora) hacen que repetirla no duplique. En una fecha ya creada no es
 * seguro: después de guardar un horario, una clase cancelada por el horario, o la que quedó sin renglón al borrar su
 * versión, ya no la cuida el índice del renglón, y repetirla podría crear otra (o volver a poner una hora cancelada a
 * mano). No crea horas que ya pasaron ni fechas antes de hoy.
 */
export async function generateSessions(db: DbOrTx, now: Date, opts: { desde?: string; hasta?: string } = {}): Promise<number> {
  const today = studioDate(now);
  const desde = opts.desde !== undefined && opts.desde > today ? opts.desde : today;
  const hasta = opts.hasta ?? addDays(today, horizonteDias(await getBookingRules(db)));
  const rows: (typeof classSession.$inferInsert)[] = [];
  for (const [date, horas] of await horasPara(db, desde, hasta)) {
    for (const h of horas) {
      const startsAt = studioInstant(date, h.startTime);
      if (startsAt.getTime() > now.getTime()) rows.push({ slotId: h.slotId, localDate: date, startsAt, durationMinutes: h.durationMinutes, coachId: h.coachId });
    }
  }
  if (rows.length === 0) return 0;
  const made = await db.insert(classSession).values(rows).onConflictDoNothing().returning({ id: classSession.id });
  return made.length;
}

/**
 * El reloj corre cada minuto, pero las clases solo se crean cuando entra un día nuevo al horizonte (hoy + `horizonteDias`:
 * subir `abreDias` lo alarga y crea las que faltan). Solo fechas que aún no había creado (`reservas.clases_hasta`, decisión
 * 6): las ya creadas cambian solo por lo que hace el equipo y por guardar el horario, así una clase ajustada a mano con una
 * versión vieja no se duplica cuando entra una nueva. Bajar `abreDias` no borra nada: lo creado se queda y no se crea nada
 * hasta que el horizonte pase de lo ya creado.
 */
export async function generateSessionsIfDue(db: Db, now: Date): Promise<number> {
  // En una transacción con el candado del horario (el mismo que toma `guardarHorario`, tarea 12, antes que nada): así el
  // reloj nunca crea fechas nuevas con una versión que un guardado está a punto de borrar, ni lee `clases_hasta` a medias.
  // Con `inBookingTx` (revisión del plan, P1-M3): si choca con otra transacción, se repite en vez de perder la vuelta.
  // Casi siempre no falta nada: se revisa sin candado y sin abrir la transacción; dentro se vuelve a revisar.
  const hasta = addDays(studioDate(now), horizonteDias(await getBookingRules(db)));
  const yaHasta = await readState<string>(db, 'reservas.clases_hasta');
  if (yaHasta !== null && yaHasta >= hasta) return 0;
  return inBookingTx(db, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    const today = studioDate(now);
    const until = addDays(today, horizonteDias(await getBookingRules(tx)));
    const antes = await readState<string>(tx, 'reservas.clases_hasta');
    if (antes !== null && antes >= until) return 0;
    const siguiente = antes !== null ? addDays(antes, 1) : today;
    const made = await generateSessions(tx, now, { desde: siguiente > today ? siguiente : today, hasta: until });
    await writeState(tx, 'reservas.clases_hasta', until);
    return made;
  });
}

/**
 * Arma todo el horizonte desde hoy (hoy + `horizonteDias`), aunque el reloj ya lo hubiera pasado, y deja
 * `reservas.clases_hasta` en lo armado (nunca lo baja). Para cargar el horario (`reservas:cargar` con un horario recién
 * cargado, `e2e-prepare`): toda fecha con clases del horario debe quedar en o antes de `clases_hasta`; si no, guardar el
 * horario no ajusta esas clases (las cree sin armar) y el reloj, al llegar a ellas, podría crear dobles.
 */
export async function armarHorizonte(db: Db, now: Date): Promise<number> {
  return inBookingTx(db, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    const until = addDays(studioDate(now), horizonteDias(await getBookingRules(tx)));
    const made = await generateSessions(tx, now, { hasta: until });
    const antes = await readState<string>(tx, 'reservas.clases_hasta');
    if (antes === null || antes < until) await writeState(tx, 'reservas.clases_hasta', until);
    return made;
  });
}

/**
 * 2. Vence las ofertas de la lista de espera cuyo tiempo pasó, avisa y ofrece el lugar a la siguiente.
 * Va clase por clase, con la clase bloqueada, por el mismo camino que al tocarla (`expireDueOffers`).
 * Las clases que ya empezaron no se tocan aquí: la oferta nunca pasa del inicio, y al empezar la fila
 * se cierra sin avisar (paso 3).
 */
export async function expireOffers(db: Db, now: Date): Promise<number> {
  const due = await db
    .selectDistinct({ classId: waitlistEntry.classId })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(eq(waitlistEntry.status, 'ofrecida'), lte(waitlistEntry.offerExpiresAt, now), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)));
  return eachClass(
    'ofertas',
    due.map((d) => d.classId),
    (classId) =>
      inBookingTx(db, async (tx) => {
        const rules = await getBookingRules(tx);
        return expireDueOffers(tx, await lockClass(tx, classId), rules, now);
      }),
  );
}

/**
 * 2b. Los lugares libres de una clase con lista de espera que nadie ofreció (decidido por el usuario el 2026-12-05,
 * casos de Fable del 2e-espera, DUDAS 2 y 3): un reformer que vuelve a estar en uso, o a quien se saltaron porque no
 * podía y ya puede. Por turnos se aparta; para todas se avisa a quien no se le había avisado (`ofrecerLugaresLibres`).
 * Primero mira sin bloquear si la clase tiene lugar; solo entonces la bloquea. Devuelve cuántas ofertas hizo.
 */
export async function offerFreePlacesTick(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  // Solo lo que ve la alumna: su día (con los abiertos antes) o la clase abierta sola. Adentro, `ofrecerLugaresLibres` lo
  // vuelve a ver con la clase bloqueada.
  const abiertos = await diasAbiertos(db, studioDate(now));
  const waiting = (
    await db
      .selectDistinct({ classId: waitlistEntry.classId, startsAt: classSession.startsAt, abiertaSolaAt: classSession.abiertaSolaAt })
      .from(waitlistEntry)
      .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
      .where(and(eq(waitlistEntry.status, 'esperando'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
  ).filter((w) => bookingWindow(w.startsAt, now, rules, abiertos, w.abiertaSolaAt !== null) === 'abierta');
  if (waiting.length === 0) return 0;
  // Una sola lectura de lo ocupado para todas (con las ofertas en pie, como `freeReformers`).
  const enUso = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  const ocupados = await takenReformers(
    db,
    waiting.map((w) => w.classId),
  );
  const conLugar = waiting.filter((w) => enUso.some((r) => !ocupados.get(w.classId)!.has(r.id))).map((w) => w.classId);
  return eachClass('lugares', conLugar, (classId) =>
    inBookingTx(db, async (tx) => {
      const rules = await getBookingRules(tx);
      const cls = await lockClass(tx, classId);
      await expireDueOffers(tx, cls, rules, now);
      return ofrecerLugaresLibres(tx, cls, rules, now);
    }),
  );
}

/** 3. Al empezar una clase, su lista de espera se cierra sin avisar. Con la clase bloqueada. */
export async function closeWaitlists(db: Db, now: Date): Promise<number> {
  const started = await db
    .selectDistinct({ classId: waitlistEntry.classId })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .where(and(inArray(waitlistEntry.status, OPEN_ENTRY), lte(classSession.startsAt, now)));
  return eachClass(
    'filas',
    started.map((s) => s.classId),
    (classId) =>
      inBookingTx(db, async (tx) => {
        const cls = await lockClass(tx, classId);
        // Entre la lectura y el bloqueo el equipo pudo mover la clase más tarde.
        if (cls.startsAt.getTime() > now.getTime()) return 0;
        const rows = await tx
          .update(waitlistEntry)
          .set({ status: 'vencida', updatedAt: now })
          .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, OPEN_ENTRY)))
          .returning({ id: waitlistEntry.id });
        return rows.length;
      }),
  );
}

/**
 * 4. Al terminar una clase, sus reservas en pie cuentan como tomadas (regla 9), salvo las que la coach marcó como falta
 * al pasar lista, y se revisan las metas (regla 12). La clase queda marcada (`closedAt`): no se vuelve a cerrar.
 * Después, una corrección de la lista cambia el estado (`markAttendance`).
 */
export async function closeFinishedClasses(db: Db, now: Date): Promise<number> {
  const open = await db
    .select({ id: classSession.id, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), isNull(classSession.closedAt), lte(classSession.startsAt, now)));
  const ended = (c: { startsAt: Date; durationMinutes: number }) => c.startsAt.getTime() + c.durationMinutes * MIN <= now.getTime();
  return eachClass(
    'terminadas',
    open.filter(ended).map((c) => c.id),
    (classId) =>
      inBookingTx(db, async (tx) => {
        const rules = await getBookingRules(tx);
        const cls = await lockClass(tx, classId);
        if (cls.closedAt || cls.status !== 'programada' || !ended(cls)) return 0;
        // Lo que la coach marcó como falta queda falta (panel); lo demás en pie cuenta como tomada (regla 9).
        await tx
          .update(booking)
          .set({ status: 'falta', updatedAt: now })
          .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada'), eq(booking.attendance, 'falta')));
        const taken = await tx
          .update(booking)
          .set({ status: 'tomada', updatedAt: now })
          .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')))
          .returning({ studentId: booking.studentId });
        // Por id, como `cancelClass`: dos transacciones que bloquean a varias alumnas las toman en el mismo orden.
        for (const studentId of [...new Set(taken.map((t) => t.studentId))].sort()) await revisarMetas(tx, studentId, rules);
        // El cupo, ya con las reservas en `tomada` o `falta`: quien tuvo un reformer que hoy está fuera de uso cuenta (4b §3).
        await tx.update(classSession).set({ closedAt: now, cupo: cupoSql(classSession.id) }).where(eq(classSession.id, cls.id));
        return 1;
      }),
  );
}

/** Ya está en la bandeja de la alumna el aviso con esa clave. Las claves son las de `notices.ts`. */
const alreadyNotified = (studentId: SQL | AnyColumn, dedupeKey: SQL) =>
  sql`exists (select 1 from ${studentNotification} where ${studentNotification.studentId} = ${studentId} and ${studentNotification.dedupeKey} = ${dedupeKey})`;

/**
 * Las reservas a las que les toca su recordatorio y todavía no lo tienen. No entra la que se hizo con menos
 * anticipación que el recordatorio (regla 13). Así cada paso del reloj solo trabaja lo nuevo. Con `bookingId`, solo esa.
 */
export async function dueReminders(db: DbOrTx, now: Date, rules: Pick<BookingRules, 'recordatorioHoras'>, bookingId?: string) {
  const ahead = rules.recordatorioHoras * 60 * MIN;
  return db
    .select({ b: booking, c: classSession })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        bookingId ? eq(booking.id, bookingId) : undefined,
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        gt(classSession.startsAt, now),
        lte(classSession.startsAt, new Date(now.getTime() + ahead)),
        lte(booking.createdAt, sql`${classSession.startsAt} - make_interval(hours => ${rules.recordatorioHoras})`),
        // Misma clave que `notices.recordatorio`.
        not(alreadyNotified(booking.studentId, sql`'recordatorio:' || ${booking.id}::text`)),
      ),
    );
}

/**
 * 5a. El recordatorio de la clase, N horas antes (regla 13).
 * La bandeja no repite el mismo aviso (`recordatorio:<reserva>`), así que correrlo otra vez no duplica.
 * Cada uno se arma y se guarda en su transacción, con la clase bloqueada y releída (casos de Fable del panel, 9): si el
 * estudio la mueve a la vez, o el recordatorio ya sale con la hora nueva (o ya no toca), o se guarda antes que «Tu clase
 * cambió de hora». Los dos se fechan con la hora real de la base al escribirse (`horaReal`): así su orden es el del
 * candado y la regla que esconde el recordatorio de antes de mover la clase (`vigencia.ts`) no se equivoca.
 */
export async function sendReminders(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  let n = 0;
  for (const { b, c } of await dueReminders(db, now, rules)) {
    const puesto = await inBookingTx(db, async (tx) => {
      await lockClass(tx, c.id);
      const [vigente] = await dueReminders(tx, now, rules, b.id);
      if (!vigente) return false;
      const numero = await reformerNumber(tx, vigente.b.reformerId);
      const aviso = notices.recordatorio(b.id, await classLabel(tx, vigente.c), numero, vigente.c.localDate, today);
      const clase = await claseDelAviso(tx, vigente.c);
      return notifyStudent(tx, b.studentId, aviso, { horaReal: true, datos: { v: VERSION_DATOS, tipo: 'recordatorio', clase, reformer: numero } });
    });
    if (puesto) n++;
  }
  return n;
}

/**
 * Los paquetes que vencen dentro de N días y todavía no tienen su aviso para esa fecha, sin otro detrás que todavía le
 * sirva (regla 1, `haySiguiente`).
 */
export async function dueExpiryNotices(db: Db, now: Date, rules: Pick<BookingRules, 'venceAvisoDias'>) {
  const today = studioDate(now);
  const rows = await db
    .select({ id: studentPackage.id, studentId: studentPackage.studentId, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn })
    .from(studentPackage)
    .where(
      and(
        // Un anulado no vence: no recibe «Tu paquete vence» (3a).
        isNull(studentPackage.voidedAt),
        gte(studentPackage.expiresOn, today),
        lte(studentPackage.expiresOn, addDays(today, rules.venceAvisoDias)),
        // Misma clave que `notices.paqueteVence`.
        not(alreadyNotified(studentPackage.studentId, sql`'vence:' || ${studentPackage.id}::text || ':' || to_char(${studentPackage.expiresOn}, 'YYYY-MM-DD')`)),
      ),
    );
  // Con otro detrás que todavía le sirve no sale «Tu paquete vence» (regla 1). Los paquetes de cada alumna, una vez.
  const porAlumna = new Map<string, PackageView[]>();
  const out: typeof rows = [];
  for (const r of rows) {
    let pkgs = porAlumna.get(r.studentId);
    if (!pkgs) porAlumna.set(r.studentId, (pkgs = await loadPackages(db, r.studentId)));
    if (!haySiguiente(pkgs, r.id, today)) out.push(r);
  }
  return out;
}

/** 5b. «Tu paquete vence», N días antes, si le quedan clases (regla 13). Uno por paquete y fecha de vencimiento. */
export async function sendExpiryNotices(db: Db, now: Date): Promise<number> {
  const pkgs = await dueExpiryNotices(db, now, await getBookingRules(db));
  let n = 0;
  for (const p of pkgs) {
    const left = p.classes === null ? null : await balanceOf(db, p.id);
    if (left !== null && left <= 0) continue;
    if (await notifyStudent(db, p.studentId, notices.paqueteVence(p.id, p.expiresOn, left, p.classes))) n++;
  }
  return n;
}

/** Cuántos días atrás busca el reloj pausas que terminaron: si estuvo parado, al volver no se le pasa ninguna. */
const PAUSAS_ATRAS_DIAS = 7;

/**
 * 5c. Las pausas aceptadas que ya terminaron (regla 1, decidido por el usuario el 2026-12-04): al descongelarse,
 * el paquete que espera en fila detrás se acomoda. Idempotente: correrlo otra vez no escribe nada.
 * Cada alumna en su propia transacción y bloqueada; si una falla, se anota y siguen las demás.
 */
export async function acomodarTrasPausas(db: Db, now: Date): Promise<number> {
  const today = studioDate(now);
  // Solo alumnas activas: con una dada de baja `lockStudent` falla y el reloj anotaría un error en cada vuelta (revisión, menor 2).
  const rows = await db
    .selectDistinct({ studentId: freezeRequest.studentId })
    .from(freezeRequest)
    .innerJoin(student, eq(student.id, freezeRequest.studentId))
    .where(
      and(
        eq(freezeRequest.status, 'aceptada'),
        eq(student.active, true),
        gte(freezeRequest.toDate, addDays(today, -PAUSAS_ATRAS_DIAS)),
        lt(freezeRequest.toDate, today),
      ),
    );
  let n = 0;
  for (const { studentId } of rows) {
    try {
      n += await inBookingTx(db, async (tx) => {
        await lockStudent(tx, studentId);
        return acomodarFila(tx, studentId, today);
      });
    } catch (err) {
      console.error('[reloj] falló "pausas" con una alumna', err);
    }
  }
  return n;
}

/**
 * `apartados` (spec 3b, §5.6): la red de seguridad. Un lugar apartado que sigue así `ESPERA_LUGAR_MS` después de su hora
 * vence y se ofrece aunque el reloj de pagos esté caído: nadie tiene un lugar detenido más de 13 minutos. Clase por clase y
 * con la clase bloqueada. Si después llega el pago, la entrega lo ve vencido y pagado a tiempo, e intenta reservar (§6.2).
 */
async function apartadosOlvidados(db: Db, now: Date): Promise<number> {
  const limite = new Date(now.getTime() - ESPERA_LUGAR_MS);
  const viejos = and(eq(paymentHold.status, 'apartado'), lt(paymentHold.expiresAt, limite));
  const clases = await db.selectDistinct({ classId: paymentHold.classId }).from(paymentHold).where(viejos);
  let cerrados = 0;
  for (const { classId } of clases) {
    try {
      cerrados += await inBookingTx(db, async (tx) => {
        await lockClass(tx, classId);
        const ids = await tx.select({ id: paymentHold.id }).from(paymentHold).where(and(eq(paymentHold.classId, classId), viejos));
        let n = 0;
        for (const { id } of ids) if (await cerrarLugarTx(tx, id, { status: 'vencido', reason: 'tiempo', ofrecer: true }, now)) n++;
        return n;
      });
    } catch (err) {
      console.error('[reloj] no se pudo cerrar un lugar apartado', err);
    }
  }
  return cerrados;
}

/** Un paso del reloj. Cada tarea va por su cuenta: si una falla, se anota y siguen las demás (queda en −1). */
export async function runBookingTick(db: Db, now: Date): Promise<Record<string, number>> {
  const steps: [string, () => Promise<number>][] = [
    ['clases', () => generateSessionsIfDue(db, now)],
    ['extras', () => avisarExtras(db, now)],
    ['apartados', () => apartadosOlvidados(db, now)],
    ['ofertas', () => expireOffers(db, now)],
    ['lugares', () => offerFreePlacesTick(db, now)],
    ['filas', () => closeWaitlists(db, now)],
    ['terminadas', () => closeFinishedClasses(db, now)],
    ['recordatorios', () => sendReminders(db, now)],
    ['vencimientos', () => sendExpiryNotices(db, now)],
    ['pausas', () => acomodarTrasPausas(db, now)],
    // El día que un cambio del horario entra a los próximos 7 días, la web lo enseña; y lo que no salió al guardar, se
    // vuelve a pedir. Antes, se revisa cómo terminó la última corrida pedida: si falló, «web» la vuelve a pedir en este
    // mismo paso (caso 7 de Fable).
    ['revisar_web', () => revisarReconstruccion(db, now)],
    ['web', () => reconstruirWebSiToca(db, now)],
  ];
  const out: Record<string, number> = {};
  for (const [name, step] of steps) {
    try {
      out[name] = await step();
    } catch (err) {
      console.error(`[reloj] falló "${name}"`, err);
      out[name] = -1;
    }
  }
  return out;
}

/**
 * Toma el paso de este minuto solo si el anterior fue hace 50 segundos o más, en una sola sentencia:
 * si dos procesos lo intentan a la vez, solo a uno le devuelve la fila (igual que `claimMaintenance`).
 */
export async function claimBookingTick(db: Db, now: Date): Promise<boolean> {
  const value = now.toISOString();
  const before = new Date(now.getTime() - 50_000).toISOString();
  const rows = await db
    .insert(systemState)
    .values({ key: 'reservas.reloj', value })
    .onConflictDoUpdate({
      target: systemState.key,
      set: { value, updatedAt: sql`now()` },
      setWhere: sql`(${systemState.value} #>> '{}')::timestamptz <= ${before}::timestamptz`,
    })
    .returning({ key: systemState.key });
  return rows.length > 0;
}

// El reloj del proceso vive en globalThis (como `__lumaDb` en src/db): si `register` corre otra vez, no arranca un segundo.
const globalForClock = globalThis as unknown as { __lumaBookingClock?: ReturnType<typeof setInterval> };

/**
 * En el servidor: al arrancar y cada minuto. Nunca lanza: un fallo solo se anota.
 * Si un paso todavía no termina cuando toca el siguiente, este proceso se lo salta.
 * Una sola vez por proceso: devuelve false si ya estaba corriendo.
 */
export function startBookingClock(getDb: () => Db): boolean {
  if (globalForClock.__lumaBookingClock) return false;
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    void Promise.resolve()
      .then(async () => {
        const db = getDb();
        const now = new Date();
        if (await claimBookingTick(db, now)) await runBookingTick(db, now);
      })
      .catch((err) => console.error('[reloj] falló', err))
      .finally(() => {
        running = false;
      });
  };
  const t = setInterval(tick, MIN);
  t.unref?.();
  globalForClock.__lumaBookingClock = t;
  tick();
  return true;
}

/** Detiene el reloj del proceso (para las pruebas). */
export function stopBookingClock() {
  clearInterval(globalForClock.__lumaBookingClock);
  globalForClock.__lumaBookingClock = undefined;
}
