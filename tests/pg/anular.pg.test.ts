import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking } from '@/db/schema';
import { ANULAR_CON_RESERVAS, anularPaqueteTx } from '@/lib/booking/anular';
import { book } from '@/lib/booking/book';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const motivo = (r: PromiseSettledResult<unknown>) => (reason(r) as Error | null)?.message;

describe('anular mientras ella reserva con ese paquete (spec del dinero, §9, carrera 14)', () => {
  it('gana la primera, en los dos órdenes: si reservó, ya no se anula; si se anuló, no reserva', async () => {
    for (const [primero, date] of [['anular', '2026-11-25'], ['reservar', '2026-11-26']] as const) {
      const sofia = await makeStudent(ctx.db, `Carrera ${primero}`);
      const pkg = await grantPackage(ctx.db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
      const cls = await makeClass(ctx.db, studio, date, '08:00');
      const anular = () =>
        inBookingTx(ctx.newDb(), async (tx) => {
          await lockStudentRow(tx, sofia);
          return anularPaqueteTx(tx, SISTEMA, { packageId: pkg, motivo: 'Carrera' }, NOW);
        });
      const reservar = () => book(ctx.newDb(), alumna(sofia), { studentId: sofia, classId: cls }, NOW);
      const r = await overlap<unknown>(holdStudent(sofia), primero === 'anular' ? [anular, reservar] : [reservar, anular], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      const reservas = await ctx.db.select().from(booking).where(eq(booking.studentId, sofia));
      if (primero === 'anular') expect(reservas).toEqual([]);
      else {
        expect(motivo(r[1])).toBe(ANULAR_CON_RESERVAS);
        expect(reservas.map((b) => b.packageId)).toEqual([pkg]);
      }
      expect(await invariantesReservas(ctx.db, sofia, NOW)).toEqual([]);
    }
  });
});
