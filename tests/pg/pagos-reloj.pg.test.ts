import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { gatewayEvent, moneyReview, payment, sale, studentPackage } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { aRevisarTx, yaLoRevise } from '@/lib/dinero/revisar';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import { reaplicarAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { runPagosTick } from '@/lib/pagos/reloj';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { avisoDe, cobroEs } from '../helpers/avisos';
import { avisoGuardadoDePrueba, ventaAbiertaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/* El reloj contra el aviso y contra «Ya lo revisé», de verdad en Postgres (spec del dinero, §18: carrera 3; §9). */
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => ({ ...(await importOriginal<typeof Conductores>()), conductorDe: vi.fn(() => h.conductor) }));

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');
const holdVenta = (saleId: string) => (tx: Tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, saleId)).for('update');
const holdAviso = (id: string) => (tx: Tx) => tx.select({ id: gatewayEvent.id }).from(gatewayEvent).where(eq(gatewayEvent.id, id)).for('update');

describe('carrera 3: el aviso de pago y el reloj que vence la venta, a la vez', () => {
  it.each(['aviso primero', 'reloj primero'] as const)('la venta queda pagada y se entrega una vez (%s)', async (orden) => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const ref = `ch_c3_${orden === 'aviso primero' ? 'a' : 'r'}`;
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: new Date(NOW.getTime() - 30 * 60_000), pendiente: { referencia: ref } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: ref })); // el reloj todavía no lo ve pagado
    h.conductor = pasarela;
    const aviso = async (): Promise<unknown> =>
      inBookingTx(ctx.newDb(), (tx) =>
        aplicarAvisoTx(
          tx,
          {
            proveedor: 'simulado',
            aviso: avisoDe({ tipo: 'cobro.pagado', referencia: ref, pagoId: v.paymentId, montoCents: v.totalCents }),
            confirmado: cobroEs({ estado: 'pagado', referencia: ref, montoCents: v.totalCents }),
          },
          NOW,
        ),
      );
    const reloj = async (): Promise<unknown> => runPagosTick(ctx.newDb(), NOW);
    const r = await overlap<unknown>(holdVenta(v.saleId), orden === 'aviso primero' ? [aviso, reloj] : [reloj, aviso], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect((await ctx.db.select().from(payment).where(eq(payment.id, v.paymentId!)))[0].status).toBe('pagado');
    expect((await ctx.db.select().from(sale).where(eq(sale.id, v.saleId)))[0].status).toBe('pagada');
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
  });
});

describe('«Ya lo revisé» y el reloj sobre el mismo aviso en error, a la vez', () => {
  it.each(['revisión primero', 'reloj primero'] as const)('sin interbloqueo; cerrado, ya no se aplica (%s)', async (orden) => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const gerencia = await makeEquipo(ctx.db, 'duena');
    const ref = `ch_rev_${orden === 'revisión primero' ? 'a' : 'r'}`;
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 600, now: NOW, pendiente: { referencia: ref } });
    const aviso = avisoDe({ tipo: 'cobro.fallido', referencia: ref, pagoId: v.paymentId, codigoFallo: 'banco' });
    const ev = await avisoGuardadoDePrueba(ctx.db, { tipo: 'cobro.fallido', eventoId: aviso.eventoId, raw: JSON.parse(JSON.stringify(aviso)), result: 'error', attempts: 1, nextTryAt: NOW, receivedAt: NOW });
    await ctx.db.transaction((tx) => aRevisarTx(tx, { kind: 'aviso_error', gatewayEventId: ev }));
    const [cosa] = await ctx.db.select().from(moneyReview).where(eq(moneyReview.gatewayEventId, ev));
    h.conductor = nuevoConductorFalso();
    const revisar = async (): Promise<unknown> => yaLoRevise(ctx.newDb(), gerencia, { id: cosa.id, nota: 'Se resolvió a mano' }, NOW);
    const reloj = async (): Promise<unknown> => reaplicarAviso(ctx.newDb(), ev, NOW);
    // Los dos toman primero la fila del aviso (spec §9): uno espera al otro, sin cruzarse.
    const r = await overlap<unknown>(holdAviso(ev), orden === 'revisión primero' ? [revisar, reloj] : [reloj, revisar], { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    const [g] = await ctx.db.select().from(gatewayEvent).where(eq(gatewayEvent.id, ev));
    const [p] = await ctx.db.select().from(payment).where(eq(payment.id, v.paymentId!));
    expect((await ctx.db.select().from(moneyReview).where(eq(moneyReview.id, cosa.id)))[0].reviewedAt).toEqual(NOW);
    if (orden === 'revisión primero') {
      expect(g).toMatchObject({ processedAt: NOW, result: 'error' });
      expect(p.status).toBe('pendiente');
    } else {
      expect(g).toMatchObject({ processedAt: NOW, result: 'aplicado' });
      expect(p.status).toBe('fallido');
    }
  });
});
