import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { freezeRequest } from '@/db/schema';
import { requestFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { contestarPausa } from '@/lib/equipo/pausas';
import { SISTEMA, alumna, at, makeStudent, makeStudio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/*
 * Tarea 13 con Postgres real: dos personas del equipo contestan la misma solicitud a la vez. La primera que pasa la
 * contesta; la otra ya no la encuentra en revisión y no cambia nada.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

describe('pausas para el equipo, con Postgres real', () => {
  it('dos contestan a la vez, en los dos órdenes: la primera gana y la segunda ya no la encuentra en revisión', async () => {
    const recepcion = await makeEquipo(ctx.db, 'recepcion');
    const gerencia = await makeEquipo(ctx.db, 'duena');
    for (const primero of ['aceptar', 'no'] as const) {
      const id = await makeStudent(ctx.db, `Pausa ${primero}`);
      const packageId = await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const { requestId } = await requestFreeze(ctx.db, alumna(id), { studentId: id, packageId, fromDate: '2026-12-05', toDate: '2026-12-06', reason: 'viaje' }, NOW);
      const aceptar = () => contestarPausa(ctx.newDb(), recepcion, { requestId, accept: true }, NOW);
      const no = () => contestarPausa(ctx.newDb(), gerencia, { requestId, accept: false, note: 'Escríbenos.' }, NOW);
      const r = await overlap<unknown>(holdStudent(id), primero === 'aceptar' ? [aceptar, no] : [no, aceptar], { inOrder: true });
      expect(r.map((v) => v.status), primero).toEqual(['fulfilled', 'rejected']);
      expect((reason(r[1]) as Error).message, primero).toBe('Esa solicitud ya no está en revisión.');
      const [req] = await ctx.db.select().from(freezeRequest).where(eq(freezeRequest.id, requestId));
      expect(req, primero).toMatchObject(
        primero === 'aceptar'
          ? { status: 'aceptada', decidedBy: recepcion.id, teamNote: null }
          : { status: 'no_aceptada', decidedBy: gerencia.id, teamNote: 'Escríbenos.' },
      );
    }
  });
});
