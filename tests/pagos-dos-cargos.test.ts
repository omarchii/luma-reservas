import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gatewayEvent, moneyReview, payment, receipt, sale, studentPackage } from '@/db/schema';
import { consultarPago } from '@/lib/compra/consultar';
import { recibirAviso, reaplicarAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import { avisoDeConekta, estadoDeOrden } from '@/lib/pagos/conekta-traduce';
import { TOPE_POR_VUELTA, runPagosTick } from '@/lib/pagos/reloj';
import { NOTAS_AVISO, NOTA_VARIOS_CARGOS } from '@/lib/pagos/notas-aviso';
import { porRevisar } from '@/lib/dinero/revisar';
import { tarjetaDe } from '@/lib/panel/por-revisar/frases';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaAbiertaDePrueba } from './helpers/dinero';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * Dos cargos cobrados en la misma orden de Conekta. Con 3D Secure, Conekta deja hacer un segundo cargo con el primero pendiente
 * (medido dos veces en su entorno de prueba, 2026-12-28 y 29); que nunca cobre los dos no está escrito. Lo comprado se entrega una vez y
 * el cobro de más queda en «Por revisar», lo vea quien lo vea: el aviso de la orden, el del cargo o la consulta.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return { ...real, conductorDe: vi.fn(() => h.conductor) };
});

const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '11:00');
const enHoras = (n: number) => new Date(LUEGO.getTime() + n * 60 * 60_000);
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
const cargo = (c: Cobro, id: string | null, status = 'paid') => ({
  ...(id ? { id } : {}), object: 'charge', status, amount: c.totalCents, currency: 'MXN', order_id: 'ord_1', paid_at: status === 'paid' ? NOW.getTime() / 1000 : null,
});
const orden = (c: Cobro, cargos: unknown[], o: Record<string, unknown> = {}) => ({
  id: 'ord_1', object: 'order', livemode: false, amount: c.totalCents, currency: 'MXN', payment_status: 'paid', metadata: { pago_id: c.paymentId },
  charges: { object: 'list', has_more: false, data: cargos }, ...o,
});
const contesta = (o: unknown) => pasarela.consultarCobro.mockResolvedValue(estadoDeOrden(o));
/** Un aviso de Conekta traducido por su conductor de verdad. */
const manda = (id: string, type: string, object: unknown, now = LUEGO) =>
  recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(avisoDeConekta({ id, type, livemode: false, data: { object } })), encabezados: new Headers() }, now);

const cosas = () =>
  db
    .select({ kind: moneyReview.kind, note: gatewayEvent.note, paymentId: gatewayEvent.paymentId })
    .from(moneyReview)
    .innerJoin(gatewayEvent, eq(gatewayEvent.id, moneyReview.gatewayEventId));
/** Pagada y entregada una sola vez. */
async function entregadaUnaVez(c: Cobro) {
  expect(await db.select().from(studentPackage)).toHaveLength(1);
  expect(await db.select().from(receipt)).toHaveLength(1);
  expect(await db.select({ status: payment.status, excess: payment.excess }).from(payment)).toEqual([{ status: 'pagado', excess: false }]);
  expect(await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId))).toEqual([{ status: 'pagada' }]);
}
const unaPorRevisar = async (c: Cobro) => expect(await cosas()).toEqual([{ kind: 'aviso_no_cuadra', note: expect.stringContaining(NOTA_VARIOS_CARGOS), paymentId: c.paymentId }]);
const revisada = () => db.update(moneyReview).set({ reviewedBy: 'gerencia', reviewedAt: LUEGO, reviewNote: 'Ya se devolvió.' });

describe('dos cargos cobrados en la misma orden', () => {
  it('los ve la consulta: se entrega una vez y queda en «Por revisar»', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_1'), cargo(c, 'chr_2')]));
    expect(await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: true });
    await entregadaUnaVez(c);
    await unaPorRevisar(c);
  });

  it('los ve el aviso de la orden pagada; los avisos de los dos cargos no lo repiten', async () => {
    const c = await abierta();
    const dos = [cargo(c, 'chr_1'), cargo(c, 'chr_2')];
    contesta(orden(c, dos));
    expect(await manda('evt_1', 'order.paid', orden(c, dos))).toEqual({ status: 200 });
    for (const x of dos) expect(await manda(`evt_${x.id}`, 'charge.paid', x)).toEqual({ status: 200 });
    await entregadaUnaVez(c);
    await unaPorRevisar(c);
  });

  it('el segundo cobra después: su `charge.paid` lo deja en «Por revisar» sin entregar otra vez', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_1', 'pending_payment'), cargo(c, 'chr_2')]));
    await manda('evt_1', 'order.paid', orden(c, [cargo(c, 'chr_2')]));
    expect(await cosas()).toEqual([]);
    contesta(orden(c, [cargo(c, 'chr_1'), cargo(c, 'chr_2')]));
    await manda('evt_2', 'charge.paid', cargo(c, 'chr_1'));
    await entregadaUnaVez(c);
    await unaPorRevisar(c);
  });

  it('el segundo cobra después y Conekta repite `order.paid`: igual', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_2')]));
    await manda('evt_1', 'order.paid', orden(c, [cargo(c, 'chr_2')]));
    const dos = [cargo(c, 'chr_1'), cargo(c, 'chr_2')];
    contesta(orden(c, dos));
    await manda('evt_2', 'order.paid', orden(c, dos));
    await entregadaUnaVez(c);
    await unaPorRevisar(c);
  });

  it('la consulta aún no refleja el segundo, pero su aviso ya dice que cobró', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_1', 'pending_payment'), cargo(c, 'chr_2')]));
    await manda('evt_1', 'order.paid', orden(c, [cargo(c, 'chr_2')]));
    await manda('evt_2', 'charge.paid', cargo(c, 'chr_1'));
    await unaPorRevisar(c);
  });

  it('el `charge.paid` del segundo llega antes de que se aplique la orden: se avisa una vez y la orden se entrega', async () => {
    const c = await abierta();
    const dos = [cargo(c, 'chr_1'), cargo(c, 'chr_2')];
    contesta(orden(c, dos));
    await manda('evt_2', 'charge.paid', dos[1]);
    await unaPorRevisar(c);
    await manda('evt_1', 'order.paid', orden(c, dos));
    await entregadaUnaVez(c);
    await unaPorRevisar(c);
  });

  it('ya revisado, otro aviso de lo mismo no lo vuelve a abrir', async () => {
    const c = await abierta();
    const dos = [cargo(c, 'chr_1'), cargo(c, 'chr_2')];
    contesta(orden(c, dos));
    await manda('evt_1', 'order.paid', orden(c, dos));
    await revisada();
    await manda('evt_2', 'charge.paid', dos[1]);
    expect(await cosas()).toHaveLength(1);
  });

  it('un tercer cargo, con los dos primeros ya revisados, se vuelve a avisar', async () => {
    const c = await abierta();
    const dos = [cargo(c, 'chr_1'), cargo(c, 'chr_2')];
    contesta(orden(c, dos));
    await manda('evt_1', 'order.paid', orden(c, dos));
    await revisada();
    const tercero = cargo(c, 'chr_3');
    contesta(orden(c, [...dos, tercero]));
    await manda('evt_3', 'charge.paid', tercero);
    await manda('evt_4', 'charge.paid', dos[0]);
    expect((await cosas()).map((x) => x.note).sort()).toEqual([`${NOTA_VARIOS_CARGOS}chr_1, chr_2, chr_3.`, `${NOTA_VARIOS_CARGOS}chr_1, chr_2.`]);
    await entregadaUnaVez(c);
  });

  it('sin `id` en los cargos cobrados, cuenta cada uno', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, null), cargo(c, null)]));
    await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela });
    await unaPorRevisar(c);
  });

  // Los textos aprobados para «cualquier otra causa» (DIBUJO-s §6.10), los vea el aviso de la orden o el del cargo.
  it.each(['order.paid', 'charge.paid'])('la tarjeta que deja un %s lleva los textos ya aprobados', async (type) => {
    const c = await abierta();
    const dos = [cargo(c, 'chr_1'), cargo(c, 'chr_2')];
    contesta(orden(c, dos));
    await manda('evt_1', type, type === 'order.paid' ? orden(c, dos) : dos[1]);
    const [cosa] = await porRevisar(db, { permissions: new Set(['caja.ingresos']) } as unknown as Parameters<typeof porRevisar>[1]);
    expect(tarjetaDe(cosa, LUEGO)).toMatchObject({
      que: 'Llegó un aviso de la compra de Ana que no cuadra.',
      estado: { icono: 'circle-help', frase: 'No se anotó en su venta. Revísalo en Conekta.' },
      montoCents: c.totalCents,
      ventaId: c.saleId,
    });
  });

  it('su renglón de la bitácora no trae texto nuevo', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_1'), cargo(c, 'chr_2')]));
    await consultarPago(db, c.paymentId, LUEGO, { conductor: pasarela });
    const [r] = await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'pasarela.aviso_no_cuadra'));
    expect(r.summary).toBe('Llegó un aviso de la pasarela que no cuadra');
  });
});

describe('lo que sigue igual', () => {
  it.each([
    ['uno solo', ['paid']],
    ['uno rechazado antes', ['declined', 'paid']],
    ['uno pendiente, el reto que se cerró', ['pending_payment', 'paid']],
  ])('una orden con un solo cargo cobrado (%s): nada en «Por revisar»', async (_, estados) => {
    const c = await abierta();
    const cargos = estados.map((s, i) => cargo(c, `chr_${i}`, s));
    contesta(orden(c, cargos));
    await manda('evt_0', 'charge.paid', cargos.at(-1)); // antes que el de la orden
    await manda('evt_1', 'order.paid', orden(c, cargos));
    await manda('evt_2', 'charge.paid', cargos.at(-1)); // y después
    await entregadaUnaVez(c);
    expect(await cosas()).toEqual([]);
  });

  it('un `charge.paid` de una orden que no es nuestra: se ignora sin preguntar', async () => {
    await manda('evt_9', 'charge.paid', { id: 'chr_9', object: 'charge', status: 'paid', amount: 100, currency: 'MXN', order_id: 'ord_ajena' });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await db.select({ result: gatewayEvent.result }).from(gatewayEvent)).toEqual([{ result: 'ignorado' }]);
    expect(await cosas()).toEqual([]);
  });

  it('la compra ya entregada y Conekta falla por su `charge.paid`: se espera sin tarjeta y, al volver, se cierra sola', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_1')]));
    await manda('evt_1', 'order.paid', orden(c, [cargo(c, 'chr_1')]));
    pasarela.consultarCobro.mockRejectedValue(new Error('Conekta respondió 500'));
    expect(await manda('evt_2', 'charge.paid', cargo(c, 'chr_1'))).toEqual({ status: 500 });
    const [g] = await db.select({ id: gatewayEvent.id }).from(gatewayEvent).where(eq(gatewayEvent.eventId, 'evt_2'));
    await reaplicarAviso(db, g.id, enHoras(23));
    expect(await cosas()).toEqual([]);
    contesta(orden(c, [cargo(c, 'chr_1')]));
    await reaplicarAviso(db, g.id, enHoras(23));
    expect(await cosas()).toEqual([]);
    expect((await db.select({ result: gatewayEvent.result }).from(gatewayEvent).where(eq(gatewayEvent.id, g.id)))[0].result).toBe('ignorado');
  });

  it('muchos `charge.paid` en espera no tapan en el reloj al aviso que entrega', async () => {
    const c = await abierta();
    const raw = (id: string, type: string, object: unknown) => JSON.parse(JSON.stringify(avisoDeConekta({ id, type, livemode: false, data: { object } })));
    await db.insert(gatewayEvent).values([
      ...Array.from({ length: TOPE_POR_VUELTA }, (_, i) => ({ provider: 'simulado' as const, eventId: `evt_c${i}`, type: 'otro' as const, raw: raw(`evt_c${i}`, 'charge.paid', cargo(c, 'chr_1')), receivedAt: NOW })),
      { provider: 'simulado' as const, eventId: 'evt_o', type: 'cobro.pagado' as const, raw: raw('evt_o', 'order.paid', orden(c, [cargo(c, 'chr_1')])), receivedAt: new Date(NOW.getTime() + 60_000) },
    ]);
    // Solo la pregunta de la orden, que trae nuestro id, contesta.
    pasarela.consultarCobro.mockImplementation(async (q) => {
      if (!q.pagoId) throw new Error('Conekta respondió 500');
      return estadoDeOrden(orden(c, [cargo(c, 'chr_1')]));
    });
    await runPagosTick(db, new Date(NOW.getTime() + 10 * 60_000));
    const [g] = await db.select({ result: gatewayEvent.result }).from(gatewayEvent).where(eq(gatewayEvent.eventId, 'evt_o'));
    expect(g.result).toBe('aplicado');
    await entregadaUnaVez(c);
  });

  it('pasadas 24 horas sin que Conekta conteste, no se calla: «Por revisar»', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValue(new Error('Conekta respondió 500'));
    await manda('evt_2', 'charge.paid', cargo(c, 'chr_1'));
    const [g] = await db.select({ id: gatewayEvent.id }).from(gatewayEvent);
    await reaplicarAviso(db, g.id, enHoras(25));
    expect((await cosas()).map((x) => x.kind)).toEqual(['aviso_error']);
  });

  it('la consulta no trae ningún cargo cobrado: se espera, y pasadas 24 horas va a «Por revisar»', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_1', 'pending_payment')], { payment_status: 'pending_payment' }));
    expect(await manda('evt_2', 'charge.paid', cargo(c, 'chr_1'))).toEqual({ status: 500 });
    expect(await cosas()).toEqual([]);
    const [g] = await db.select({ id: gatewayEvent.id }).from(gatewayEvent);
    await reaplicarAviso(db, g.id, enHoras(25));
    expect(await cosas()).toEqual([{ kind: 'aviso_no_cuadra', note: NOTAS_AVISO.noConfirma, paymentId: c.paymentId }]);
  });

  it('si Conekta no contesta por un `charge.paid`: 500, y el reloj lo vuelve a aplicar', async () => {
    const c = await abierta();
    contesta(orden(c, [cargo(c, 'chr_2')]));
    await manda('evt_1', 'order.paid', orden(c, [cargo(c, 'chr_2')]));
    pasarela.consultarCobro.mockRejectedValue(new Error('sin red'));
    expect(await manda('evt_2', 'charge.paid', cargo(c, 'chr_1'))).toEqual({ status: 500 });
    contesta(orden(c, [cargo(c, 'chr_1'), cargo(c, 'chr_2')]));
    const [g] = await db.select({ id: gatewayEvent.id }).from(gatewayEvent).where(eq(gatewayEvent.eventId, 'evt_2'));
    await reaplicarAviso(db, g.id, LUEGO);
    await unaPorRevisar(c);
  });
});
