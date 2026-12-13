import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { auditLog, studentNotification, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { diaParaEquipo } from '@/lib/equipo/dia';
import { candadoAviso, yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

/*
 * Tarea 9 del Inicio con Postgres real: «Ya se enteró» tocado por dos personas a la vez deja un solo renglón. Y el SQL de
 * «Lo último» (el `exists` y el `not exists` por `(created_at, id)`), que en las demás pruebas solo corre en PGlite.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-12-09', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

/** El mismo candado que toma `yaSeEntero`. */
const holdAviso = (avisoId: string) => (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${candadoAviso(avisoId)}))`);

/** Una clase cancelada con el aviso de una alumna en «no le llegó». Cada caso, su propia hora. */
let hour = 17;
async function avisoSinLlegar() {
  const cls = await makeClass(ctx.db, studio, '2026-12-09', `${hour++}:00`);
  const [s] = await fillClass(ctx.db, cls, at('2026-12-08', '10:00'));
  await cancelClass(ctx.db, SISTEMA, { classId: cls }, at('2026-12-09', '09:00'));
  await ctx.db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, s.studentId));
  const [{ id }] = await ctx.db.select({ id: studentNotification.id }).from(studentNotification)
    .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'clase_cancelada')));
  return id;
}

describe('«Ya se enteró», con Postgres real', () => {
  it('dos personas a la vez: una escribe, la otra no hace nada, y en la bitácora queda un solo renglón', async () => {
    const avisoId = await avisoSinLlegar();
    const a = await makeEquipo(ctx.db, 'recepcion');
    const b = await makeEquipo(ctx.db, 'duena');
    // Las dos se forman detrás del candado del aviso (otra conexión lo tiene) y salen juntas al soltarlo.
    const r = await overlap(holdAviso(avisoId), [() => yaSeEntero(ctx.db, a, { avisoId }, NOW), () => yaSeEntero(ctx.newDb(), b, { avisoId }, NOW)]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.hecho : x.reason)).sort()).toEqual([false, true]);
    const renglones = await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)));
    expect(renglones).toHaveLength(1);
  });

  it('sin encimarlas a la fuerza (`Promise.all`), también un solo renglón', async () => {
    const avisoId = await avisoSinLlegar();
    const a = await makeEquipo(ctx.db, 'recepcion');
    const b = await makeEquipo(ctx.db, 'duena');
    const r = await Promise.all([yaSeEntero(ctx.db, a, { avisoId }, NOW), yaSeEntero(ctx.newDb(), b, { avisoId }, NOW)]);
    expect(r.map((x) => x.hecho).sort()).toEqual([false, true]);
    expect(await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)))).toHaveLength(1);
  });

  it('con dos tipos de aviso en la misma clase (se movió y luego cambió de coach), dos a la vez: un solo renglón', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-12-10', '08:00');
    const [s] = await fillClass(ctx.db, cls, at('2026-12-08', '10:00'));
    await moveClass(ctx.db, SISTEMA, { classId: cls, time: '09:00' }, at('2026-12-08', '12:00'));
    const [ross] = await ctx.db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(ctx.db, SISTEMA, { classId: cls, coachId: ross.id }, at('2026-12-09', '07:00'));
    await ctx.db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, s.studentId));
    // El último es el del cambio de coach: es el que pide «Ya se enteró».
    const [{ id: avisoId }] = await ctx.db.select({ id: studentNotification.id }).from(studentNotification)
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'coach_cambiada')));
    const a = await makeEquipo(ctx.db, 'recepcion');
    const b = await makeEquipo(ctx.db, 'duena');
    const r = await overlap(holdAviso(avisoId), [() => yaSeEntero(ctx.db, a, { avisoId }, NOW), () => yaSeEntero(ctx.newDb(), b, { avisoId }, NOW)]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.hecho : x.reason)).sort()).toEqual([false, true]);
    expect(await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)))).toHaveLength(1);
  });
});

describe('«Lo último», con Postgres real', () => {
  it('sale lo que reservó y canceló la alumna; la reserva que nace de un cambio de clase no sale como «reservó»', async () => {
    // Todo a las 10:3x, después de las marcas de bitácora de arriba (a las 10:00): los cuatro renglones son de ella.
    // Las de la bitácora se escriben con el reloj de la base: se ponen a las 10:00 para que no dependan de cuándo corre.
    await ctx.db.update(auditLog).set({ createdAt: NOW });
    const id = await makeStudent(ctx.db, 'Ximena');
    await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, at('2026-12-01', '07:00'));
    const seis = await book(ctx.db, alumna(id), { studentId: id, classId: await makeClass(ctx.db, studio, '2026-12-11', '18:00') }, at('2026-12-09', '10:30'));
    const ocho = await book(ctx.db, alumna(id), { studentId: id, classId: await makeClass(ctx.db, studio, '2026-12-11', '08:00') }, at('2026-12-09', '10:31'));
    await moveBooking(ctx.db, alumna(id), { studentId: id, bookingId: ocho.bookingId, toClassId: await makeClass(ctx.db, studio, '2026-12-11', '09:00') }, at('2026-12-09', '10:32'));
    await cancelBooking(ctx.db, alumna(id), { studentId: id, bookingId: seis.bookingId }, at('2026-12-09', '10:33'));
    const r = await leerUltimo(ctx.db, await makeEquipo(ctx.db, 'duena'), at('2026-12-09', '10:40'));
    // La de las 9:00 nació del cambio: no sale como «reservó». La de las 8:00 sí la reservó ella, y el cambio no la
    // vuelve «canceló».
    expect(r.filter((x) => x.quien === 'Ximena').map((x) => x.texto)).toEqual([
      'canceló a tiempo la de las 6:00 PM',
      'reservó la clase de las 8:00 AM',
      'reservó la clase de las 6:00 PM',
    ]);
  });
});

describe('una clase cancelada, con Postgres real', () => {
  it('dice cuántas alumnas tenía: las que se cancelaron con ella, no la que canceló antes', async () => {
    // Otro día, para no cruzarse con las clases de arriba; al final, para no salir en «Lo último».
    const cls = await makeClass(ctx.db, studio, '2026-12-12', '08:00');
    const [primera] = await fillClass(ctx.db, cls, at('2026-12-10', '10:00'));
    await cancelBooking(ctx.db, alumna(primera.studentId), { studentId: primera.studentId, bookingId: primera.bookingId }, at('2026-12-11', '10:00'));
    await cancelClass(ctx.db, SISTEMA, { classId: cls }, at('2026-12-11', '12:00'));
    const [c] = await diaParaEquipo(ctx.db, await makeEquipo(ctx.db, 'coach', { coachId: studio.coachId }), '2026-12-12', at('2026-12-11', '13:00'));
    expect(c).toMatchObject({ status: 'cancelada', ocupados: 4 });
  });
});
