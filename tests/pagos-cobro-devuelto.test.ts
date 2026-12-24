import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, gatewayEvent, moneyReview, payment, receipt, sale, studentPackage } from '@/db/schema';
import { consultarPago, consultarVencido } from '@/lib/compra/consultar';
import { recibirAviso, reaplicarAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { estadoDeOrden } from '@/lib/pagos/conekta-traduce';
import { NOTAS_AVISO } from '@/lib/pagos/notas-aviso';
import { avisoDe, cobroEs } from './helpers/avisos';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { pagoPendienteDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * Un cobro que ya se devolvió (todo o una parte) o con contracargo, y que aquí seguía sin pagar: se perdió el aviso del cobro,
 * el estudio lo devolvió desde el panel de Conekta y la consulta (o un aviso atrasado) llega después. La orden sigue diciendo
 * que se cobró, pero ese dinero ya no está: no se entrega nada y queda en «Por revisar» (q4a-lista-dia-de-llaves.md, §E).
 */
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return { ...real, conductorDe: vi.fn(() => h.conductor) };
});

const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '11:00');
let db: Db;
let ana: string;
let pasarela: ConductorFalso;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

type Cobro = { saleId: string; paymentId: string; totalCents: number };
async function abierta(): Promise<Cobro> {
  const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: 'ord_1' } });
  return { saleId: v.saleId, paymentId: v.paymentId!, totalCents: v.totalCents };
}
/** La orden de Conekta de ese cobro, pagada, con lo que se le cambie. */
const orden = (c: Cobro, o: Record<string, unknown> = {}, cargo: Record<string, unknown> = {}) => ({
  id: 'ord_1', object: 'order', livemode: false, amount: c.totalCents, currency: 'MXN', payment_status: 'paid', metadata: { pago_id: c.paymentId },
  charges: { object: 'list', has_more: false, data: [{ id: 'chr_1', object: 'charge', status: 'paid', amount: c.totalCents, currency: 'MXN', paid_at: NOW.getTime() / 1000, ...cargo }] },
  ...o,
});
const contesta = (o: unknown) => pasarela.consultarCobro.mockResolvedValue(estadoDeOrden(o));
const porRevisar = () => db.select({ kind: moneyReview.kind, eventId: moneyReview.gatewayEventId }).from(moneyReview);

/** Nada entregado, nada pagado, y una sola cosa en «Por revisar» con el aviso y su pago. */
async function sinEntregar(c: Cobro, status: 'pendiente' | 'vencido' = 'pendiente') {
  expect(await db.select().from(studentPackage)).toEqual([]);
  expect(await db.select().from(booking)).toEqual([]);
  expect(await db.select().from(receipt)).toEqual([]);
  expect(await db.select({ status: payment.status, paidAt: payment.paidAt }).from(payment).where(eq(payment.id, c.paymentId))).toEqual([{ status, paidAt: null }]);
  expect((await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].status).not.toBe('pagada');
  const [aviso] = await db.select().from(gatewayEvent);
  expect(aviso).toMatchObject({ result: 'no_cuadra', note: NOTAS_AVISO.yaSalio, paymentId: c.paymentId });
  expect(await porRevisar()).toEqual([{ kind: 'aviso_no_cuadra', eventId: aviso.id }]);
}

const YA_SALIO = [
  ['devuelta entera', { payment_status: 'refunded' }, {}],
  ['devuelta en parte', { payment_status: 'partially_refunded' }, {}],
  ['con contracargo', { payment_status: 'charged_back' }, {}],
  ['pagada, con dinero devuelto', { amount_refunded: 5000 }, {}],
  ['pagada, con una devolución en su cargo', {}, { refunds: { object: 'list', has_more: false, data: [{ id: 'ref_1', amount: -5000 }] } }],
  ['pagada, con la lista de devoluciones cortada', {}, { refunds: { object: 'list', has_more: true, data: [] } }],
  ['pagada, con su cargo reclamado', {}, { chargeback: { status: 'under_review' } }],
] as const;

describe('un cobro que ya se devolvió o tiene contracargo no entrega el paquete', () => {
  it.each(YA_SALIO)('la consulta tardía de una orden %s: «Por revisar», sin entregar', async (_, o, cargo) => {
    const c = await abierta();
    contesta(orden(c, o, cargo));
    expect(await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: false });
    await sinEntregar(c);
  });

  it('el pago ya vencido, igual', async () => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
    await db.update(sale).set({ status: 'vencida', closedAt: NOW }).where(eq(sale.id, c.saleId));
    contesta(orden(c, { payment_status: 'refunded' }));
    expect(await consultarVencido(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: false });
    await sinEntregar(c, 'vencido');
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  it('preguntar otra vez no lo entrega ni lo repite en «Por revisar»', async () => {
    const c = await abierta();
    contesta(orden(c, { payment_status: 'refunded' }));
    for (let i = 0; i < 3; i++) await consultarPago(db, c.paymentId, new Date(LUEGO.getTime() + i * 60_000), { conductor: pasarela });
    await sinEntregar(c);
  });

  it('el aviso del cobro que llega atrasado: al confirmarlo ya está devuelto', async () => {
    const c = await abierta();
    contesta(orden(c, { payment_status: 'refunded' }));
    const aviso = avisoDe({ tipo: 'cobro.pagado', referencia: 'ord_1', pagoId: c.paymentId, montoCents: c.totalCents });
    expect(await recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(aviso), encabezados: new Headers() }, LUEGO)).toEqual({ status: 200 });
    await sinEntregar(c);
  });

  it('una consulta guardada que el reloj vuelve a aplicar: vuelve a preguntar y ya está devuelto', async () => {
    const c = await abierta();
    const lumaConsulta = avisoDe({ eventoId: `consulta:${c.paymentId}`, tipo: 'cobro.pagado', referencia: 'ord_1', pagoId: c.paymentId, montoCents: c.totalCents });
    const [g] = await db
      .insert(gatewayEvent)
      .values({ provider: 'simulado', eventId: lumaConsulta.eventoId, type: 'cobro.pagado', raw: { lumaConsulta }, receivedAt: NOW })
      .returning({ id: gatewayEvent.id });
    contesta(orden(c, { payment_status: 'charged_back' }));
    await reaplicarAviso(db, g.id, LUEGO);
    await sinEntregar(c);
  });
});

describe('la consulta contesta atrasada: la orden aún sale limpia, pero aquí ya se sabe que el dinero salió', () => {
  const manda = (a: Parameters<typeof avisoDe>[0]) =>
    recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(avisoDe(a)), encabezados: new Headers() }, LUEGO);
  const nadaEntregado = async (c: Cobro) => {
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect((await db.select().from(payment).where(eq(payment.id, c.paymentId)))[0].status).toBe('pendiente');
    const avisos = await db.select({ type: gatewayEvent.type, result: gatewayEvent.result, note: gatewayEvent.note }).from(gatewayEvent);
    expect(avisos).toContainEqual({ type: 'cobro.pagado', result: 'no_cuadra', note: NOTAS_AVISO.yaSalio });
  };

  it.each(['reembolso.externo', 'contracargo'] as const)('ya llegó su aviso de %s: el del cobro, después, no entrega', async (tipo) => {
    const c = await abierta();
    contesta(orden(c));
    await manda({ tipo, referencia: 'ord_1', pagoId: c.paymentId, montoCents: c.totalCents });
    await manda({ tipo: 'cobro.pagado', referencia: 'ord_1', pagoId: c.paymentId, montoCents: c.totalCents });
    await nadaEntregado(c);
  });

  it.each(['reembolso.externo', 'contracargo'] as const)('el aviso de %s entra mientras la pasarela contestaba', async (tipo) => {
    const c = await abierta();
    pasarela.consultarCobro.mockImplementation(async () => {
      await manda({ tipo, referencia: 'ord_1', pagoId: c.paymentId, montoCents: c.totalCents });
      return estadoDeOrden(orden(c));
    });
    expect(await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: false });
    await nadaEntregado(c);
  });

  it('una consulta ya la vio devuelta y el aviso del cobro llega con una respuesta vieja', async () => {
    const c = await abierta();
    contesta(orden(c, { payment_status: 'refunded' }));
    await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela });
    contesta(orden(c));
    await manda({ tipo: 'cobro.pagado', referencia: 'ord_1', pagoId: c.paymentId, montoCents: c.totalCents });
    await nadaEntregado(c);
  });

  it('la devolución de otro pago no cuenta', async () => {
    const c = await abierta();
    contesta(orden(c));
    await manda({ tipo: 'reembolso.externo', referencia: 'ord_ajena', montoCents: 5000 });
    expect(await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: true });
  });
});

describe('lo que sigue igual', () => {
  it.each([
    ['sin decir nada de devoluciones', {}, {}],
    ['con todo en cero o vacío', { amount_refunded: 0 }, { refunds: null, chargeback: null }],
    ['con las listas vacías', { amount_refunded: null }, { refunds: { object: 'list', has_more: false, data: [] }, chargeback: {} }],
  ] as const)('una orden pagada %s se entrega', async (_, o, cargo) => {
    const c = await abierta();
    contesta(orden(c, o, cargo));
    expect(await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: true });
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await porRevisar()).toEqual([]);
  });

  it('un pago de más ya devuelto se anota de más, como siempre: nada que entregar, y «Ya se devolvió» lo necesita pagado', async () => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const otro = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ord_2', now: NOW });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ord_2', montoCents: c.totalCents }));
    expect(await consultarPago(db, otro, NOW, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: true });
    contesta(orden(c, { payment_status: 'refunded' }));
    expect(await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: true });
    expect((await db.select().from(payment).where(eq(payment.id, c.paymentId)))[0]).toMatchObject({ status: 'pagado', excess: true });
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect((await porRevisar()).map((r) => r.kind)).toEqual(['pago_de_mas']);
  });
});
