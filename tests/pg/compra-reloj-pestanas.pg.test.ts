import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tx } from '@/db';
import { payment, sale } from '@/db/schema';
import { reintentarCobro } from '@/lib/compra/empezar';
import { runPagosTick } from '@/lib/pagos/reloj';
import { cobroEs } from '../helpers/avisos';
import { makeStudent, makeStudio } from '../helpers/booking';
import { compraDePrueba } from '../helpers/compra';
import { intentoDePrueba } from '../helpers/dinero-filas';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

/*
 * R34, de verdad en Postgres: el reloj de pagos a la vez que dos pestañas con «Intentar otra vez». Gane quien gane, nunca hay
 * dos cobros vivos en la pasarela ni se abre uno antes de que muera el anterior.
 */

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
const reloj = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (original) => {
  const real = await original<typeof import('@/lib/pagos/conductores')>();
  return { ...real, conductorDe: (...a: Parameters<typeof real.conductorDe>) => (reloj.conductor as ReturnType<typeof real.conductorDe>) ?? real.conductorDe(...a) };
});

const MIN = 60_000;
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
beforeEach(() => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await ctx.closeExtras();
});
afterAll(async () => ctx?.stop());
const { overlap } = overlapTools(() => ctx);
const holdSale = (id: string) => (tx: Tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, id)).for('update');

/** Una pasarela con memoria: la misma clave da el mismo cobro, y apunta cada cobro que nace con otro todavía vivo. */
function pasarelaViva(inicial: { pagoId: string; referencia: string }) {
  const cobros = new Map([[inicial.pagoId, { referencia: inicial.referencia, vivo: true }]]);
  const encimados: string[] = [];
  const tarda = () => new Promise((r) => setTimeout(r, Math.random() * 20));
  const c = nuevoConductorFalso();
  c.crearCobro.mockImplementation(async (p) => {
    await tarda();
    if (!cobros.has(p.pagoId)) {
      if ([...cobros.values()].some((x) => x.vivo)) encimados.push(p.pagoId);
      cobros.set(p.pagoId, { referencia: `ch_${p.pagoId}`, vivo: true });
    }
    return { referencia: cobros.get(p.pagoId)!.referencia, pantalla: null } as never;
  });
  c.consultarCobro.mockImplementation((async (q: { referencia?: string; pagoId?: string }) => {
    const x = [...cobros].find(([id, v]) => v.referencia === q.referencia || id === q.pagoId)?.[1];
    const foto = x && cobroEs({ estado: x.vivo ? 'pendiente' : 'fallido', referencia: x.referencia });
    await tarda();
    return foto ?? cobroEs({ estado: 'no_existe' });
  }) as never);
  c.cancelarCobro.mockImplementation(async (referencia) => {
    await tarda();
    for (const x of cobros.values()) if (x.referencia === referencia) x.vivo = false;
    return true;
  });
  return { conductor: c, encimados, vivos: () => [...cobros].filter(([, x]) => x.vivo).map(([id]) => id) };
}
const pagosDe = (saleId: string) => ctx.db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(payment.createdAt);

describe('el reloj de pagos a la vez que dos pestañas (R34)', () => {
  it.each([1, 2, 3, 4, 5])('vence la compra mientras las dos intentan otra vez: ningún cobro queda vivo ni nace encima de otro (%i)', async (n) => {
    const ana = await makeStudent(ctx.db, `Ana ${n}`);
    const now = new Date();
    const referencia = `ch_vence_${n}`;
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now, pendiente: { referencia } });
    await ctx.db.update(payment).set({ failureCode: 'fondos', gatewayState: 'rechazado' }).where(eq(payment.id, c.paymentId));
    await intentoDePrueba(ctx.db, { paymentId: c.paymentId, studentId: ana, failureCode: 'fondos', createdAt: now });
    const p = pasarelaViva({ pagoId: c.paymentId, referencia });
    reloj.conductor = p.conductor;
    // Las pestañas, un segundo antes de que venza; el reloj, ya pasada la gracia.
    const antes = new Date(c.expiresAt.getTime() - 1000);
    const despues = new Date(c.expiresAt.getTime() + 3 * MIN);
    const toque = () => reintentarCobro(ctx.newDb(), ana, c.saleId, antes, { conductor: p.conductor });
    const r = await overlap<unknown>(holdSale(c.saleId), [toque, toque, () => runPagosTick(ctx.newDb(), despues)]);
    expect(r.filter((x) => x.status === 'rejected')).toEqual([]);
    // Si las pestañas ganaron, la compra sigue abierta con su pago nuevo: la vence la vuelta siguiente.
    await runPagosTick(ctx.newDb(), new Date(despues.getTime() + MIN));
    expect(p.encimados).toEqual([]);
    expect(p.vivos()).toEqual([]);
    expect((await ctx.db.select({ s: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].s).toBe('vencida');
    const pagos = await pagosDe(c.saleId);
    expect(pagos.length).toBeLessThanOrEqual(2);
    expect(pagos.map((x) => x.status)).not.toContain('pendiente');
  });

  it.each([1, 2, 3, 4, 5])('el anterior sin confirmar y el nuevo sin abrir: entre los tres abren uno solo, ya muerto el anterior (%i)', async (n) => {
    const ana = await makeStudent(ctx.db, `Bety ${n}`);
    const now = new Date();
    const referencia = `ch_aire_${n}`;
    const c = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 5 * MIN), pendiente: { referencia } });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: now, gatewayState: 'sin_respuesta', failureCode: 'fondos' }).where(eq(payment.id, c.paymentId));
    const [p2] = await ctx.db
      .insert(payment)
      .values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'simulado', excess: false, createdAt: new Date(now.getTime() - 4 * MIN) })
      .returning({ id: payment.id });
    const p = pasarelaViva({ pagoId: c.paymentId, referencia });
    reloj.conductor = p.conductor;
    const toque = () => reintentarCobro(ctx.newDb(), ana, c.saleId, now, { conductor: p.conductor });
    const r = await overlap<unknown>(holdSale(c.saleId), [toque, toque, () => runPagosTick(ctx.newDb(), now)]);
    expect(r.filter((x) => x.status === 'rejected')).toEqual([]);
    expect(p.encimados).toEqual([]);
    expect(p.vivos()).toEqual([p2.id]);
    expect((await pagosDe(c.saleId)).map((x) => [x.id, x.status, x.providerRef])).toEqual([
      [c.paymentId, 'vencido', referencia],
      [p2.id, 'pendiente', `ch_${p2.id}`],
    ]);
  });
});
