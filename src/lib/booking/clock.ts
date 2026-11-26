import { and, eq, gt, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { booking, classSession, scheduleSlot, studentPackage, systemState, waitlistEntry } from '@/db/schema';
import { readState, writeState } from '@/lib/system-state';
import { balanceOf, classLabel, inBookingTx, lockClass, notifyStudent, reformerNumber } from './core';
import { milestonesReached } from './decide';
import { notices } from './notices';
import { expireDueOffers } from './offers';
import { getBookingRules } from './rules';
import { addDays, studioDate, studioInstant, weekdayOf } from './time';

const MIN = 60_000;
/** Hasta cuántos días adelante existen las clases. Reservar abre 7 días antes; el resto es margen para el equipo. */
export const SESSIONS_AHEAD_DAYS = 14;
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
 * 1. Crea las clases de hoy a 14 días desde el horario semanal. Lo que ya existe no se toca:
 * una clase movida o cancelada sigue como la dejó el equipo. No crea horas que ya pasaron.
 */
export async function generateSessions(db: Db, now: Date, days = SESSIONS_AHEAD_DAYS): Promise<number> {
  const slots = await db.select().from(scheduleSlot).where(eq(scheduleSlot.active, true));
  const today = studioDate(now);
  const rows: (typeof classSession.$inferInsert)[] = [];
  for (let i = 0; i <= days; i++) {
    const date = addDays(today, i);
    for (const s of slots) {
      if (s.weekday !== weekdayOf(date)) continue;
      const startsAt = studioInstant(date, s.startTime);
      if (startsAt.getTime() > now.getTime()) rows.push({ slotId: s.id, localDate: date, startsAt, durationMinutes: s.durationMinutes, coachId: s.coachId });
    }
  }
  if (rows.length === 0) return 0;
  // Los índices únicos (renglón y fecha; una sola clase en pie por hora) hacen que repetirla no duplique.
  const made = await db.insert(classSession).values(rows).onConflictDoNothing().returning({ id: classSession.id });
  return made.length;
}

/** El reloj corre cada minuto, pero las clases solo se crean cuando entra un día nuevo a la ventana. */
export async function generateSessionsIfDue(db: Db, now: Date): Promise<number> {
  const until = addDays(studioDate(now), SESSIONS_AHEAD_DAYS);
  if ((await readState<string>(db, 'reservas.clases_hasta')) === until) return 0;
  const made = await generateSessions(db, now);
  await writeState(db, 'reservas.clases_hasta', until);
  return made;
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
 * 4. Al terminar una clase, sus reservas en pie cuentan como tomadas (regla 9) y se revisan las metas (regla 12).
 * La clase queda marcada (`closedAt`): no se vuelve a cerrar. El pase de lista de la 2B podrá cambiar una tomada a falta.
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
        const taken = await tx
          .update(booking)
          .set({ status: 'tomada', updatedAt: now })
          .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')))
          .returning({ studentId: booking.studentId });
        const metas = [...rules.metas].sort((a, b) => a - b);
        for (const t of taken) {
          const [{ total }] = await tx
            .select({ total: sql<number>`count(*)::int` })
            .from(booking)
            .where(and(eq(booking.studentId, t.studentId), eq(booking.status, 'tomada')));
          for (const m of milestonesReached(total - 1, total, metas)) {
            await notifyStudent(tx, t.studentId, notices.meta(m, metas.find((x) => x > m) ?? null));
          }
        }
        await tx.update(classSession).set({ closedAt: now }).where(eq(classSession.id, cls.id));
        return 1;
      }),
  );
}

/**
 * 5a. El recordatorio de la clase, N horas antes. No sale si reservó con menos anticipación que eso (regla 13).
 * La bandeja no repite el mismo aviso (`recordatorio:<reserva>`), así que correrlo otra vez no duplica.
 */
export async function sendReminders(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  const ahead = rules.recordatorioHoras * 60 * MIN;
  const today = studioDate(now);
  const rows = await db
    .select({ b: booking, c: classSession })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now), lte(classSession.startsAt, new Date(now.getTime() + ahead))));
  let n = 0;
  for (const { b, c } of rows) {
    if (b.createdAt.getTime() > c.startsAt.getTime() - ahead) continue;
    if (await notifyStudent(db, b.studentId, notices.recordatorio(b.id, await classLabel(db, c), await reformerNumber(db, b.reformerId), c.localDate, today))) n++;
  }
  return n;
}

/** 5b. «Tu paquete vence», N días antes, si le quedan clases (regla 13). Uno por paquete y fecha de vencimiento. */
export async function sendExpiryNotices(db: Db, now: Date): Promise<number> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const pkgs = await db
    .select({ id: studentPackage.id, studentId: studentPackage.studentId, classes: studentPackage.classes, expiresOn: studentPackage.expiresOn })
    .from(studentPackage)
    .where(and(gte(studentPackage.expiresOn, today), lte(studentPackage.expiresOn, addDays(today, rules.venceAvisoDias))));
  let n = 0;
  for (const p of pkgs) {
    const left = p.classes === null ? null : await balanceOf(db, p.id);
    if (left !== null && left <= 0) continue;
    if (await notifyStudent(db, p.studentId, notices.paqueteVence(p.id, p.expiresOn, left, p.classes))) n++;
  }
  return n;
}

/** Un paso del reloj. Cada tarea va por su cuenta: si una falla, se anota y siguen las demás (queda en −1). */
export async function runBookingTick(db: Db, now: Date): Promise<Record<string, number>> {
  const steps: [string, () => Promise<number>][] = [
    ['clases', () => generateSessionsIfDue(db, now)],
    ['ofertas', () => expireOffers(db, now)],
    ['filas', () => closeWaitlists(db, now)],
    ['terminadas', () => closeFinishedClasses(db, now)],
    ['recordatorios', () => sendReminders(db, now)],
    ['vencimientos', () => sendExpiryNotices(db, now)],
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

/**
 * En el servidor: al arrancar y cada minuto. Nunca lanza: un fallo solo se anota.
 * Si un paso todavía no termina cuando toca el siguiente, este proceso se lo salta.
 */
export function startBookingClock(getDb: () => Db) {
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
  tick();
  const t = setInterval(tick, MIN);
  t.unref?.();
}
