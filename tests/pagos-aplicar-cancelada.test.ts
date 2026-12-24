import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, moneyReview, payment, sale, saleLine, studentPackage } from '@/db/schema';
import type * as Reservar from '@/lib/compra/reservar';
import { avisarCompraTx } from '@/lib/compra/reservar';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba, type CompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';

/*
 * Spec 3 §7 (respuesta del usuario del 2026-12-20, A1; plan de la compra en el panel, T1): el pago tardío de una compra
 * que se canceló porque la alumna empezó otra, cuando esa otra (o una posterior) ya se pagó, es pago de más: `excess`,
 * la venta sigue `cancelada`, nada se entrega ni se reserva y nace «Por revisar» `pago_de_mas`. Sin otra pagada, como
 * siempre: se entrega.
 */
vi.mock('@/lib/compra/reservar', async (importOriginal) => {
  const real = await importOriginal<typeof Reservar>();
  return { ...real, avisarCompraTx: vi.fn(real.avisarCompraTx) };
});

const T0 = at('2026-11-23', '10:00');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  vi.mocked(avisarCompraTx).mockClear();
});

type Compra = CompraDePrueba & { paymentId: string };

/**
 * La compra que `crearTx` cancela al empezar otra a la hora `canceladaEn` (spec 3b §3): venta `cancelada` con
 * `closed_at = canceladaEn` y su pago `vencido` sin confirmar (`marcaAlVencer`), como lo deja `empezar.ts`.
 */
async function cancelada(studentId: string, creada: Date, canceladaEn: Date): Promise<Compra> {
  const c = await compraDePrueba(db, { studentId, now: creada });
  await db.update(payment).set({ status: 'vencido', closedAt: canceladaEn, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
  await db.update(sale).set({ status: 'cancelada', closedAt: canceladaEn }).where(eq(sale.id, c.saleId));
  return c;
}
/**
 * La compra que el reloj de pagos venció a la hora `vencidaEn` (`reloj.ts`): venta `vencida` con `closed_at = vencidaEn`
 * (el CHECK `sale_closed_check` lo exige) y su pago `vencido` sin confirmar.
 */
async function vencida(studentId: string, creada: Date, vencidaEn: Date): Promise<Compra> {
  const c = await compraDePrueba(db, { studentId, now: creada });
  await db.update(payment).set({ status: 'vencido', closedAt: vencidaEn, gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
  await db.update(sale).set({ status: 'vencida', closedAt: vencidaEn }).where(eq(sale.id, c.saleId));
  return c;
}
/** La compra nueva que la canceló, creada con el mismo `now` (`crearTx`). */
const abierta = (studentId: string, creada: Date): Promise<Compra> => compraDePrueba(db, { studentId, now: creada });
const pagar = (c: Compra, en: Date) => pagarCompraDePrueba(db, c, en, en);

const ventaDe = async (id: string) => (await db.select().from(sale).where(eq(sale.id, id)))[0];
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const paquetesDe = (studentId: string) => db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, studentId));
/** El paquete que entregó el renglón de la compra (`sale_line.package_id`), o null. */
const entregadoDe = async (c: Compra) => (await db.select({ packageId: saleLine.packageId }).from(saleLine).where(eq(saleLine.id, c.saleLineId)))[0]?.packageId ?? null;
const revisiones = () => db.select().from(moneyReview).where(eq(moneyReview.kind, 'pago_de_mas'));
const bitacora = (saleId: string) => db.select({ action: auditLog.action }).from(auditLog).where(and(eq(auditLog.entity, 'venta'), eq(auditLog.entityId, saleId)));

async function esPagoDeMas(a: Compra, como: 'cancelada' | 'vencida' = 'cancelada') {
  expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'pagado', excess: true });
  expect(await ventaDe(a.saleId)).toMatchObject({ status: como, paidAt: null });
  const rs = await revisiones();
  expect(rs).toHaveLength(1);
  expect(rs[0]).toMatchObject({ paymentId: a.paymentId, saleId: a.saleId, causeId: a.paymentId });
  expect((await bitacora(a.saleId)).map((b) => b.action)).toEqual(['venta.pago_de_mas']);
  expect(await entregadoDe(a)).toBeNull();
  expect(await db.select().from(booking)).toHaveLength(0);
  expect(vi.mocked(avisarCompraTx).mock.calls.filter(([, x]) => x.saleId === a.saleId)).toHaveLength(0);
}
async function seEntrego(a: Compra) {
  expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'pagado', excess: false });
  expect(await ventaDe(a.saleId)).toMatchObject({ status: 'pagada' });
  const entregado = await entregadoDe(a);
  expect(entregado).not.toBeNull();
  expect((await paquetesDe(ana)).map((p) => p.id)).toContain(entregado);
  expect(await revisiones()).toHaveLength(0);
}

describe('cobro.pagado de una compra cancelada (T1)', () => {
  it('1 · cancelada por la B, y la B pagada: pago de más, nada se entrega', async () => {
    const a = await cancelada(ana, T0, min(5));
    const b = await abierta(ana, min(5));
    expect(await pagar(b, min(7))).toMatchObject({ result: 'aplicado' });
    vi.mocked(avisarCompraTx).mockClear();

    expect(await pagar(a, min(9))).toMatchObject({ result: 'aplicado', paymentId: a.paymentId });
    await esPagoDeMas(a);
    expect(await paquetesDe(ana)).toEqual([{ id: await entregadoDe(b) }]);
  });

  it('2 · la cadena A → B → C con la C pagada: el tardío de A es pago de más', async () => {
    const a = await cancelada(ana, T0, min(5));
    const b = await cancelada(ana, min(5), min(10));
    const c = await abierta(ana, min(10));
    await pagar(c, min(12));

    expect(await pagar(a, min(14))).toMatchObject({ result: 'aplicado' });
    await esPagoDeMas(a);
    expect(await ventaDe(b.saleId)).toMatchObject({ status: 'cancelada' });
    expect(await paquetesDe(ana)).toEqual([{ id: await entregadoDe(c) }]);
  });

  it.each(['abierta', 'vencida'] as const)('3 · cancelada por la B y la B %s, sin pagar: se entrega como hoy', async (como) => {
    const a = await cancelada(ana, T0, min(5));
    const b = await abierta(ana, min(5));
    if (como === 'vencida') await db.update(sale).set({ status: 'vencida', closedAt: min(35) }).where(eq(sale.id, b.saleId));

    expect(await pagar(a, min(40))).toMatchObject({ result: 'aplicado' });
    await seEntrego(a);
    expect(await ventaDe(b.saleId)).toMatchObject({ status: como });
  });

  it('4 · una compra suya pagada, creada antes que las dos horas de A (su creación y su cierre), no cuenta: se entrega', async () => {
    const vieja = await abierta(ana, min(-60 * 24 * 30));
    await pagar(vieja, min(-60 * 24 * 30 + 2));
    const a = await cancelada(ana, T0, min(5));
    await abierta(ana, min(5));

    expect(await pagar(a, min(9))).toMatchObject({ result: 'aplicado' });
    await seEntrego(a);
    expect(await paquetesDe(ana)).toHaveLength(2);
  });

  it('5 · la compra pagada de otra alumna no cuenta: se entrega', async () => {
    const bea = await makeStudent(db, 'Bea');
    const a = await cancelada(ana, T0, min(5));
    await abierta(ana, min(5));
    const deBea = await abierta(bea, min(6));
    await pagar(deBea, min(7));

    expect(await pagar(a, min(9))).toMatchObject({ result: 'aplicado' });
    await seEntrego(a);
  });

  it('6 · el mismo aviso dos veces: el segundo sale ignorado, sin otro Por revisar', async () => {
    const a = await cancelada(ana, T0, min(5));
    const b = await abierta(ana, min(5));
    await pagar(b, min(7));
    await pagar(a, min(9));

    expect(await pagar(a, min(10))).toMatchObject({ result: 'ignorado', paymentId: a.paymentId });
    await esPagoDeMas(a);
  });
});

/*
 * M5 y M1 (respuestas del usuario del 2026-12-20): la compra que se dejó vencer, con otra en línea suya ya pagada y creada
 * desde que nació esta (`created_at` contra `created_at`), va igual que la cancelada. No contra su `closed_at`: ese lo pone
 * el reloj de pagos, y la nueva lleva la hora en que empezó su petición, que puede quedar unos segundos antes.
 */
describe('cobro.pagado de una compra vencida (T1, M5)', () => {
  it('7 · A vencida, luego la B pagada: el tardío de A es pago de más, nada se entrega', async () => {
    const a = await vencida(ana, T0, min(30));
    const b = await abierta(ana, min(40));
    await pagar(b, min(42));
    vi.mocked(avisarCompraTx).mockClear();

    expect(await pagar(a, min(45))).toMatchObject({ result: 'aplicado', paymentId: a.paymentId });
    await esPagoDeMas(a, 'vencida');
    expect(await paquetesDe(ana)).toEqual([{ id: await entregadoDe(b) }]);
  });

  it('8 · A vencida y la B con la misma hora de creación que A: cuenta (`>=`; el límite es su nacimiento, no su cierre)', async () => {
    const a = await vencida(ana, T0, min(30));
    const b = await abierta(ana, T0);
    await pagar(b, min(32));

    expect(await pagar(a, min(35))).toMatchObject({ result: 'aplicado' });
    await esPagoDeMas(a, 'vencida');
  });

  it('12 · la B creada unos segundos antes del `closed_at` de A (su petición empezó antes que la vuelta del reloj) y pagada: el tardío de A es pago de más (M1)', async () => {
    const vencidaEn = new Date(min(30).getTime() + 4_000);
    const a = await vencida(ana, T0, vencidaEn);
    const b = await abierta(ana, min(30));
    expect((await ventaDe(b.saleId)).createdAt.getTime()).toBeLessThan((await ventaDe(a.saleId)).closedAt!.getTime());
    await pagar(b, min(32));
    vi.mocked(avisarCompraTx).mockClear();

    expect(await pagar(a, min(35))).toMatchObject({ result: 'aplicado', paymentId: a.paymentId });
    await esPagoDeMas(a, 'vencida');
    expect(await paquetesDe(ana)).toEqual([{ id: await entregadoDe(b) }]);
  });

  it.each(['sin otra compra', 'con la B abierta sin pagar'] as const)('9 · A vencida, %s: se entrega como hoy', async (como) => {
    const a = await vencida(ana, T0, min(30));
    if (como !== 'sin otra compra') await abierta(ana, min(40));

    expect(await pagar(a, min(45))).toMatchObject({ result: 'aplicado' });
    await seEntrego(a);
    expect(await ventaDe(a.saleId)).toMatchObject({ status: 'pagada' });
  });

  it('10 · una compra suya pagada, creada antes de que naciera A, no cuenta: se entrega (dos paquetes)', async () => {
    const vieja = await abierta(ana, min(-10));
    await pagar(vieja, min(-8));
    const a = await vencida(ana, T0, min(30));

    expect(await pagar(a, min(45))).toMatchObject({ result: 'aplicado' });
    await seEntrego(a);
    expect(await paquetesDe(ana)).toHaveLength(2);
  });

  it('11 · la compra pagada de otra alumna no cuenta: se entrega', async () => {
    const bea = await makeStudent(db, 'Bea');
    const a = await vencida(ana, T0, min(30));
    const deBea = await abierta(bea, min(40));
    await pagar(deBea, min(42));

    expect(await pagar(a, min(45))).toMatchObject({ result: 'aplicado' });
    await seEntrego(a);
  });
});
