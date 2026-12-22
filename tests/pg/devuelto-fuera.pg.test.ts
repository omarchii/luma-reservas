import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { gatewayEvent, moneyReview, receipt, refund, sale } from '@/db/schema';
import { anotarDevueltoFuera } from '@/lib/dinero/devuelto-fuera';
import { aRevisarTx, yaLoRevise } from '@/lib/dinero/revisar';
import type { Equipo } from '@/lib/equipo/acceso';
import { ConflictError } from '@/lib/errors';
import { cobroEs } from '../helpers/avisos';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { compraDePrueba } from '../helpers/compra';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/*
 * Anotar un pago de más ya devuelto por fuera, a la vez y de verdad en Postgres (spec 3 §9): dos personas, el doble toque, el
 * pago y su aviso, contra «Ya lo revisé», y una reversión que entra mientras espera los candados. Nunca dos devoluciones por el
 * mismo dinero, y sin interbloqueos.
 */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let gerencia: Equipo;
let otra: Equipo;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  otra = await makeEquipo(ctx.db, 'duena');
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());
const { conCambioEnMedio, overlap } = overlapTools(() => ctx);
const T0 = at('2026-11-23', '10:00');
const NOW = at('2026-11-23', '11:00');
const TOTAL = 210_000;

/** Un pago de más con sus dos cosas (el pago y el aviso de su devolución) y una pasarela que dice `devueltoCents`. */
async function preparar(nombre: string, devueltoCents: number) {
  const ana = await makeStudent(ctx.db, nombre);
  const v = await compraDePrueba(ctx.db, { studentId: ana, now: T0, status: 'cancelada' });
  await pagoEnLineaPagadoDePrueba(ctx.db, { paymentId: v.paymentId, excess: true, now: T0 });
  const avisoId = await avisoGuardadoDePrueba(ctx.db, { tipo: 'reembolso.externo', result: 'no_cuadra', processedAt: T0, paymentId: v.paymentId });
  await ctx.db.transaction(async (tx) => {
    await aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: v.paymentId, saleId: v.saleId });
    await aRevisarTx(tx, { kind: 'aviso_no_cuadra', gatewayEventId: avisoId });
  });
  const [delPago] = await ctx.db.select().from(moneyReview).where(eq(moneyReview.paymentId, v.paymentId));
  const [delAviso] = await ctx.db.select().from(moneyReview).where(eq(moneyReview.gatewayEventId, avisoId));
  const pasarela = nuevoConductorFalso();
  const dice = (cents: number) =>
    cobroEs({ estado: 'pagado', referencia: v.referencia, montoCents: TOTAL, devolucion: { devueltoCents: cents, pendiente: false, partes: cents ? [{ id: `dev_${v.paymentId}`, montoCents: cents, creadaEn: null }] : [] } });
  pasarela.consultarCobro.mockResolvedValue(dice(devueltoCents));
  const anotar = (e: Equipo, id: string) => () => anotarDevueltoFuera(ctx.newDb(), e, { id }, NOW, pasarela);
  return {
    ana, saleId: v.saleId, avisoId, delPago: delPago.id, delAviso: delAviso.id, anotar, pasarela, dice,
    reembolsos: async () => (await ctx.db.select().from(refund).where(eq(refund.paymentId, v.paymentId))).map((r) => r.amountCents),
    comprobantes: async () => (await ctx.db.select({ n: receipt.number }).from(receipt).where(eq(receipt.saleId, v.saleId))).length,
    abiertas: async () => {
      const filas = [...(await ctx.db.select().from(moneyReview).where(eq(moneyReview.id, delPago.id))), ...(await ctx.db.select().from(moneyReview).where(eq(moneyReview.id, delAviso.id)))];
      return filas.filter((f) => f.reviewedAt === null).length;
    },
  };
}
const valor = (r: PromiseSettledResult<unknown>) => (r.status === 'fulfilled' ? r.value : r.reason);
const holdAviso = (id: string) => (tx: Tx) => tx.select({ id: gatewayEvent.id }).from(gatewayEvent).where(eq(gatewayEvent.id, id)).for('update');

describe('anotar lo devuelto, a la vez', () => {
  it('doble toque con todo devuelto: una devolución; el segundo dice lo mismo', async () => {
    const p = await preparar('Ana', TOTAL);
    const r = await overlap(holdStudent(p.ana), [p.anotar(gerencia, p.delPago), p.anotar(gerencia, p.delPago)]);
    expect(r.map(valor)).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'anotado', anotadoCents: TOTAL, faltaCents: 0 }),
      expect.objectContaining({ tipo: 'anotado', anotadoCents: 0, faltaCents: 0 }),
    ]));
    expect(await p.reembolsos()).toEqual([TOTAL]);
    expect(await p.comprobantes()).toBe(1);
    expect(await p.abiertas()).toBe(0);
  });

  it('dos personas, una desde el pago y otra desde su aviso: una devolución; la otra, conflicto', async () => {
    const p = await preparar('Bea', TOTAL);
    const r = await overlap(holdStudent(p.ana), [p.anotar(gerencia, p.delPago), p.anotar(otra, p.delAviso)]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.map(reason).filter(Boolean)).toEqual([expect.any(ConflictError)]);
    expect(await p.reembolsos()).toEqual([TOTAL]);
    expect(await p.comprobantes()).toBe(1);
    expect(await p.abiertas()).toBe(0);
  });

  it('dos personas con una parte devuelta: se anota una vez y sigue abierta', async () => {
    const p = await preparar('Cata', 50_000);
    const r = await overlap(holdStudent(p.ana), [p.anotar(gerencia, p.delPago), p.anotar(otra, p.delAviso)]);
    expect(r.map(valor)).toEqual(expect.arrayContaining([
      expect.objectContaining({ anotadoCents: 50_000, faltaCents: 160_000 }),
      expect.objectContaining({ anotadoCents: 0, devueltoCents: 50_000, faltaCents: 160_000 }),
    ]));
    expect(await p.reembolsos()).toEqual([50_000]);
    expect(await p.abiertas()).toBe(2);
  });

  it('contra «Ya lo revisé» del aviso, en los dos órdenes: sin interbloqueo y a lo más una devolución', async () => {
    const primero = await preparar('Dana', TOTAL);
    const cerrar = (id: string) => () => yaLoRevise(ctx.newDb(), otra, { id, nota: 'Ya quedó' }, NOW);
    const a = await overlap<unknown>(holdAviso(primero.avisoId), [cerrar(primero.delAviso), primero.anotar(gerencia, primero.delAviso)], { inOrder: true });
    expect(a[0].status).toBe('fulfilled');
    expect(reason(a[1])).toBeInstanceOf(ConflictError);
    expect(await primero.reembolsos()).toEqual([]);

    const segundo = await preparar('Eva', TOTAL);
    const b = await overlap<unknown>(holdAviso(segundo.avisoId), [segundo.anotar(gerencia, segundo.delAviso), cerrar(segundo.delAviso)], { inOrder: true });
    expect(valor(b[0])).toMatchObject({ tipo: 'anotado', anotadoCents: TOTAL });
    expect(reason(b[1])).toBeInstanceOf(ConflictError);
    expect(await segundo.reembolsos()).toEqual([TOTAL]);
    expect((await ctx.db.select({ s: sale.status }).from(sale).where(eq(sale.id, segundo.saleId)))[0].s).toBe('cancelada');
  });

  it('se revierte cuando la pasarela ya contestó y se esperan los candados: vuelve a preguntar y no anota la respuesta vieja', async () => {
    const p = await preparar('Fer', TOTAL);
    p.pasarela.consultarCobro.mockResolvedValueOnce(p.dice(TOTAL)).mockResolvedValue(p.dice(0));
    // El aviso de la reversión queda sin pago ni reembolso (aún no hay uno nuestro) y su hora no cuenta.
    const llega = () => avisoGuardadoDePrueba(ctx.newDb(), { tipo: 'reembolso.revertido', result: 'no_cuadra', processedAt: T0, receivedAt: T0 });
    const [r] = await conCambioEnMedio(holdStudent(p.ana), [p.anotar(gerencia, p.delPago)], llega, []);
    expect(valor(r)).toEqual({ tipo: 'sin_devolver' });
    expect(p.pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(await p.reembolsos()).toEqual([]);
    expect(await p.comprobantes()).toBe(0);
    expect(await p.abiertas()).toBe(2);
  });
});
