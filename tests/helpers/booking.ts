import { randomInt } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, packageType, reformer, scheduleSlot, scheduleVersion, student, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { studioInstant } from '@/lib/booking/time';
import { DESDE_SIEMPRE, turnoDe } from '@/lib/booking/turno';

export const SISTEMA = { kind: 'sistema' } as const;
export const alumna = (id: string) => ({ kind: 'alumna', id }) as const;
/** Un instante en hora de Cancún: at('2026-11-23', '10:00'). */
export const at = studioInstant;

export type Studio = { coachId: string; reformers: { id: string; number: number }[] };

/** Un estudio de prueba: una coach, 5 reformers y cuatro tipos de paquete ('muestra', '12', '3', 'ilimitado'), todos de 30 días. */
export async function makeStudio(db: Db): Promise<Studio> {
  const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
  const reformers = await db
    .insert(reformer)
    .values([1, 2, 3, 4, 5].map((number) => ({ number })))
    .returning({ id: reformer.id, number: reformer.number });
  await db.insert(packageType).values([
    { key: 'muestra', name: 'Clase muestra', priceCents: 15000, classes: 1, validityDays: 30, isTrial: true, sortOrder: 1 },
    { key: '12', name: '12 clases', priceCents: 210000, classes: 12, validityDays: 30, recommended: true, sortOrder: 2 },
    { key: '3', name: '3 clases', priceCents: 60000, classes: 3, validityDays: 30, sortOrder: 3 },
    { key: 'ilimitado', name: 'Ilimitado', priceCents: 340000, classes: null, validityDays: 30, sortOrder: 4 },
  ]);
  return { coachId: coach.id, reformers: reformers.sort((a, b) => a.number - b.number) };
}

const LETRAS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** Un id como los que crea Better Auth de la alumna (`generateId`: 32 letras y números), que no es uuid. */
export const idDeAlumna = () => Array.from({ length: 32 }, () => LETRAS[randomInt(LETRAS.length)]).join('');

export async function makeStudent(db: Db, name = 'Sofía'): Promise<string> {
  const id = idDeAlumna();
  await db.insert(student).values({ id, name, email: `${id}@prueba.mx` });
  return id;
}

/** Una clase de 50 minutos en esa fecha y hora de Cancún. */
export async function makeClass(db: Db, studio: Studio, date: string, time: string): Promise<string> {
  const [row] = await db.insert(classSession).values({ localDate: date, startsAt: studioInstant(date, time), durationMinutes: 50, coachId: studio.coachId }).returning({ id: classSession.id });
  return row.id;
}

/**
 * Horas del horario de siempre, cada una en la versión de su día y su turno que vale desde `desde` («desde siempre» si no
 * se dice). La versión se crea si falta. Devuelve los ids de las horas en el orden en que llegaron.
 */
export async function makeSlots(
  db: Db,
  horas: { weekday: number; startTime: string; coachId: string; durationMinutes?: number; active?: boolean; desde?: string }[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const { desde = DESDE_SIEMPRE, ...h } of horas) {
    const turno = turnoDe(h.startTime);
    await db.insert(scheduleVersion).values({ weekday: h.weekday, turno, desde }).onConflictDoNothing();
    const [v] = await db
      .select({ id: scheduleVersion.id })
      .from(scheduleVersion)
      .where(and(eq(scheduleVersion.weekday, h.weekday), eq(scheduleVersion.turno, turno), eq(scheduleVersion.desde, desde)));
    const [s] = await db.insert(scheduleSlot).values({ ...h, versionId: v.id }).returning({ id: scheduleSlot.id });
    ids.push(s.id);
  }
  return ids;
}

export type Filled = { studentId: string; bookingId: string; reformerId: string; reformerNumber: number };

/** Llena la clase con 5 alumnas nuevas, cada una con su paquete de 12. Van en el orden en que reservaron. */
export async function fillClass(db: Db, classId: string, now: Date): Promise<Filled[]> {
  const out: Filled[] = [];
  for (let i = 1; i <= 5; i++) {
    const studentId = await makeStudent(db, `Llena ${i}`);
    await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, now);
    const r = await book(db, alumna(studentId), { studentId, classId }, now);
    out.push({ studentId, bookingId: r.bookingId, reformerId: r.reformerId, reformerNumber: r.reformerNumber });
  }
  return out;
}
