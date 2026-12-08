import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { auditLog, studentNotification } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

/* Tarea 9 del Inicio con Postgres real: «Ya se enteró» tocado por dos personas a la vez deja un solo renglón. */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-12-09', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

/** El mismo candado que toma `yaSeEntero` (`no-se-entero.ts`): si cambia allá, cambia aquí. */
const holdAviso = (avisoId: string) => (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`luma:aviso.enterada:${avisoId}`}))`);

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
});
