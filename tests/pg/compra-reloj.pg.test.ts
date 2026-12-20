import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking, paymentHold, studentPackage } from '@/db/schema';
import { runBookingTick } from '@/lib/booking/clock';
import { at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';

/*
 * Spec 3b, §17, caso 14, de verdad en Postgres: el pago llega a la vez que la red del reloj de reservas (`apartados`, N2)
 * suelta el lugar. Gane quien gane: si suelta primero, el lugar queda `vencido` y la entrega reserva porque pagó antes de
 * su hora (§6.2); si paga primero, reserva con el lugar `apartado` y la red ya no lo encuentra.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);

describe('la red del reloj contra el pago (caso 14)', () => {
  it('caso 14: pagó a las 9:59 y el reloj suelta su lugar a la vez: en los dos órdenes, reserva y paquete', async () => {
    for (const orden of [0, 1]) {
      const ana = await makeStudent(ctx.db, `Ana ${orden}`);
      const clase = await makeClass(ctx.db, studio, '2026-11-24', orden ? '09:00' : '08:00');
      // Nace a min(-10): su lugar vence a NOW (los 10 de `compraDePrueba`) y la venta a min(20).
      const c = await compraDePrueba(ctx.db, { studentId: ana, classId: clase, reformerId: studio.reformers[1].id, now: min(-10) });
      // El cobro confirmado (revisión, hallazgo 5): con `confirmado: null`, `cobroPagadoTx` lanza y la carrera no se prueba.
      const pagar = () => pagarCompraDePrueba(ctx.newDb(), c, new Date(NOW.getTime() - 1_000), min(3));
      const soltar = () => runBookingTick(ctx.newDb(), min(3));
      const pasos: (() => Promise<unknown>)[] = orden ? [soltar, pagar] : [pagar, soltar];
      const r = await overlap(holdClass(clase), pasos, { inOrder: true });
      expect(r.map(reason)).toEqual([null, null]);
      expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
      expect(await ctx.db.select().from(booking).where(eq(booking.studentId, ana))).toHaveLength(1); // pagó antes de su hora
      // El lugar se cerró una sola vez: usado (pagó primero) o vencido por la red (soltó primero).
      const [h] = await ctx.db.select({ status: paymentHold.status }).from(paymentHold).where(eq(paymentHold.id, c.holdId!));
      expect(['usado', 'vencido']).toContain(h.status);
    }
  });
});
