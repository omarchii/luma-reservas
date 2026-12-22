import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { moneyReview, payment, sale, saleLine, studentPackage } from '@/db/schema';
import { empezarCompra, type PedidoCompra } from '@/lib/compra/empezar';
import { compraParaAlumna } from '@/lib/compra/leer';
import { recibosDeAlumna } from '@/lib/compra/recibos';
import { cobroEs } from '../helpers/avisos';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba, tipoDe } from '../helpers/compra';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools } from './overlap';

/*
 * Spec 3 §7 (respuesta del usuario A1, 2026-12-20; plan de la compra en el panel, T1, y arreglo 10 de su revisión), de
 * verdad en Postgres: el aviso tardío de la compra A (cancelada al empezar la B) y el de la B llegan a la vez. Los dos
 * caminos toman el candado de la misma alumna (`lockStudentRow`) y una venta en línea solo pasa a `pagada` en
 * `cobroPagadoTx`: decide el orden en que pasan ese candado. B primero: A es pago de más (un paquete, un «Por revisar»).
 * A primero: se entregan las dos (lo de hoy; el orden contrario queda anotado, sin cubrir). Nunca las dos ven a la otra
 * «sin pagar» con B ya pagada.
 * Y lo que ve la alumna después (unión U4): la marca la escribe `cobroPagadoTx` (rama del panel) y la leen `compraParaAlumna`
 * y `recibosDeAlumna` (rama de la alumna, que la sembraba a mano). Aquí se cruzan sin sembrar nada, con sus montos.
 */
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  // Inventada aquí: la llave del simulado nunca va en un archivo de configuración del repo.
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => {
  vi.unstubAllEnvs();
  await ctx?.stop();
});
const { overlap } = overlapTools(() => ctx);
const T0 = at('2026-11-23', '10:00');
const min = (n: number) => new Date(T0.getTime() + n * 60_000);
const seg = (n: number) => new Date(T0.getTime() + n * 1_000);

async function preparar(nombre: string, como: 'cancelada' | 'vencida' = 'cancelada') {
  const ana = await makeStudent(ctx.db, nombre);
  // A: la que `crearTx` canceló al empezar la B, con el mismo `now` (min 5), o la que el reloj venció a esa hora (M5,
  // `closed_at` también); su pago vencido sin confirmar.
  const a = await compraDePrueba(ctx.db, { studentId: ana, now: T0 });
  await ctx.db.update(payment).set({ status: 'vencido', closedAt: min(5), gatewayState: 'sin_respuesta' }).where(eq(payment.id, a.paymentId));
  await ctx.db.update(sale).set({ status: como, closedAt: min(5) }).where(eq(sale.id, a.saleId));
  // B: la nueva, abierta con su pago pendiente.
  const b = await compraDePrueba(ctx.db, { studentId: ana, now: min(5) });
  return {
    ana,
    a,
    b,
    pagarA: () => pagarCompraDePrueba(ctx.newDb(), a, min(8), min(8)),
    pagarB: () => pagarCompraDePrueba(ctx.newDb(), b, min(7), min(8)),
  };
}

const paquetes = async (studentId: string) => (await ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, studentId))).length;
const revisionDe = (saleId: string) => ctx.db.select({ kind: moneyReview.kind, paymentId: moneyReview.paymentId }).from(moneyReview).where(eq(moneyReview.saleId, saleId));
const ventaDe = async (id: string) => (await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, id)))[0];
const pagoDe = async (id: string) => (await ctx.db.select({ status: payment.status, excess: payment.excess }).from(payment).where(eq(payment.id, id)))[0];
const entregado = async (saleLineId: string) => (await ctx.db.select({ p: saleLine.packageId }).from(saleLine).where(eq(saleLine.id, saleLineId)))[0]?.p ?? null;

describe('el aviso tardío de la compra cancelada contra el de la que la canceló (T1)', () => {
  it('B pasa el candado de la alumna primero: A es pago de más, un solo paquete', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Ana');
    const r = await overlap(holdStudent(ana), [pagarB, pagarA], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : null))).toEqual(['aplicado', 'aplicado']);

    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    expect(await ventaDe(a.saleId)).toEqual({ status: 'cancelada' });
    expect(await pagoDe(a.paymentId)).toEqual({ status: 'pagado', excess: true });
    expect(await entregado(a.saleLineId)).toBeNull();
    expect(await paquetes(ana)).toBe(1);
    expect(await revisionDe(a.saleId)).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    expect(await revisionDe(b.saleId)).toEqual([]);
  });

  it('A pasa el candado primero, con la B sin pagar: se entregan las dos (lo de hoy, anotado)', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Bea');
    const r = await overlap(holdStudent(ana), [pagarA, pagarB], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : x.reason))).toEqual(['aplicado', 'aplicado']);

    expect(await ventaDe(a.saleId)).toEqual({ status: 'pagada' });
    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    expect(await pagoDe(a.paymentId)).toEqual({ status: 'pagado', excess: false });
    expect(await pagoDe(b.paymentId)).toEqual({ status: 'pagado', excess: false });
    expect(await paquetes(ana)).toBe(2);
    expect(await revisionDe(a.saleId)).toEqual([]);
    expect(await revisionDe(b.saleId)).toEqual([]);
  });

  it('las dos a la vez, sin orden: o un paquete con su «Por revisar» o dos sin él, nunca otra cosa', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Cata');
    const r = await overlap(holdStudent(ana), [pagarA, pagarB]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const n = await paquetes(ana);
    const revisiones = await revisionDe(a.saleId);
    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    if ((await ventaDe(a.saleId))?.status === 'cancelada') {
      expect(n).toBe(1);
      expect(revisiones).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    } else {
      expect(await ventaDe(a.saleId)).toEqual({ status: 'pagada' });
      expect(n).toBe(2);
      expect(revisiones).toEqual([]);
    }
  });
});

describe('el aviso tardío de la compra vencida contra el de la compra nueva (T1, M5)', () => {
  it('la nueva pasa el candado de la alumna primero: la vencida es pago de más, un solo paquete', async () => {
    const { ana, a, b, pagarA, pagarB } = await preparar('Dana', 'vencida');
    const r = await overlap(holdStudent(ana), [pagarB, pagarA], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : x.reason))).toEqual(['aplicado', 'aplicado']);

    expect(await ventaDe(b.saleId)).toEqual({ status: 'pagada' });
    expect(await ventaDe(a.saleId)).toEqual({ status: 'vencida' });
    expect(await pagoDe(a.paymentId)).toEqual({ status: 'pagado', excess: true });
    expect(await entregado(a.saleLineId)).toBeNull();
    expect(await paquetes(ana)).toBe(1);
    expect(await revisionDe(a.saleId)).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    expect(await revisionDe(b.saleId)).toEqual([]);
  });
});

/** Lo que la alumna ve de una compra suya: su estado y sus montos. */
const loQueVe = async (studentId: string, saleId: string, now: Date) => {
  const c = await compraParaAlumna(ctx.db, studentId, saleId, now);
  return c && { estado: c.vista.estado, devolver: c.vista.devolverCents, devuelto: c.vista.devueltoCents, total: c.totalCents, paquete: c.paquete.name };
};

describe('lo que ve la alumna cuando su pago tardío queda de más (unión U4: panel y alumna)', () => {
  // La vencida la cierra el reloj 20 segundos después de que nace la B: cuenta desde su creación, no desde su cierre (M1).
  it.each([
    ['cancelada', min(5)],
    ['vencida', new Date(min(5).getTime() + 20_000)],
  ] as const)('la compra %s: «cobrada de más» con lo que se le devuelve; la otra, pagada; las dos en sus recibos', async (como, cierre) => {
    const ana = await makeStudent(ctx.db, `Eva ${como}`);
    // Montos distintos, para que un cruce entre las dos se note: A de $2,100 y B de $600.
    const a = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '12', now: T0 });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: cierre, gatewayState: 'sin_respuesta' }).where(eq(payment.id, a.paymentId));
    await ctx.db.update(sale).set({ status: como, closedAt: cierre }).where(eq(sale.id, a.saleId));
    const b = await compraDePrueba(ctx.db, { studentId: ana, typeKey: '3', now: min(5) });
    const pagadaB = { estado: 'pagada_sin_clase', devolver: null, devuelto: null, total: 60_000, paquete: '3 clases' };
    const reciboB = { saleId: b.saleId, folio: expect.any(String), fecha: '2026-11-23', paquete: '3 clases', totalCents: 60_000, estado: 'vigente', quedanClases: 3, devueltoCents: 0, deMasCents: 0, canal: 'en_linea' };

    expect(await pagarCompraDePrueba(ctx.db, b, min(7))).toMatchObject({ result: 'aplicado' });
    // Pagada la B y sin saberse de la A: esa se está confirmando, sin prometer ninguna devolución.
    expect(await loQueVe(ana, a.saleId, min(7))).toEqual({ estado: 'confirmando', devolver: null, devuelto: null, total: 210_000, paquete: '12 clases' });
    expect(await loQueVe(ana, b.saleId, min(7))).toEqual(pagadaB);

    expect(await pagarCompraDePrueba(ctx.db, a, min(8))).toMatchObject({ result: 'aplicado' });
    expect(await loQueVe(ana, a.saleId, min(9))).toEqual({ estado: 'cobrada_de_mas', devolver: 210_000, devuelto: null, total: 210_000, paquete: '12 clases' });
    expect(await loQueVe(ana, b.saleId, min(9))).toEqual(pagadaB);
    expect(await recibosDeAlumna(ctx.db, ana, min(9))).toEqual([
      reciboB,
      { saleId: a.saleId, folio: null, fecha: '2026-11-23', paquete: '12 clases', totalCents: 210_000, estado: 'cobrado_de_mas', quedanClases: null, devueltoCents: 0, deMasCents: 210_000, canal: 'en_linea' },
    ]);
    expect(await revisionDe(a.saleId)).toEqual([{ kind: 'pago_de_mas', paymentId: a.paymentId }]);
    expect(await paquetes(ana)).toBe(1);
  });
});

/*
 * La carrera de la cancelada (respuesta del usuario, 2026-12-21; en PGlite, `tests/compra-casos.test.ts`): cada venta guarda
 * la hora en que empezó su petición. Aquí cada aparato va por su conexión, las horas las deja `empezarCompra` y los dos
 * pagos se forman en el candado de la alumna.
 */
describe('la compra cancelada con dos aparatos a la vez y sus horas invertidas (T1)', () => {
  function aparatos(studentId: string) {
    const pasarela = nuevoConductorFalso();
    // Los cobros siguen vivos allá, sin pagar; cada cancelación se confirma.
    pasarela.consultarCobro.mockImplementation(async ({ referencia }) => cobroEs({ estado: 'pendiente', referencia: referencia ?? null }));
    return {
      empezar: async (p: PedidoCompra, now: Date) =>
        expect(await empezarCompra(ctx.newDb(), studentId, p, now, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true }),
      /** Mientras la siguiente consulta a la pasarela no contesta, pasa `f` (el otro aparato). */
      mientrasPregunta: (f: () => Promise<void>) =>
        pasarela.consultarCobro.mockImplementationOnce(async ({ referencia }) => {
          await f();
          return cobroEs({ estado: 'pendiente', referencia: referencia ?? null });
        }),
    };
  }
  async function pedido(key: string): Promise<PedidoCompra> {
    const t = await tipoDe(ctx.db, key);
    return { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } };
  }
  const horasDe = async (id: string) => (await ctx.db.select({ status: sale.status, createdAt: sale.createdAt, closedAt: sale.closedAt }).from(sale).where(eq(sale.id, id)))[0];
  async function pagar(saleId: string, cuando: Date) {
    const [p] = await ctx.db.select().from(payment).where(eq(payment.saleId, saleId));
    return () => pagarCompraDePrueba(ctx.newDb(), { paymentId: p.id, referencia: p.providerRef, totalCents: p.amountCents }, cuando, seg(200));
  }
  /** Se paga la que ganó y luego llega el tardío de A (de 3 clases, $600): un solo paquete, el de la que ganó (Ilimitado, $3,400). */
  async function tardioDeMas(studentId: string, a: string, gana: string) {
    const r = await overlap(holdStudent(studentId), [await pagar(gana, seg(160)), await pagar(a, seg(190))], { inOrder: true });
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value.result : x.reason))).toEqual(['aplicado', 'aplicado']);

    const [p] = await ctx.db.select({ id: payment.id, status: payment.status, excess: payment.excess }).from(payment).where(eq(payment.saleId, a));
    expect(p).toMatchObject({ status: 'pagado', excess: true });
    expect(await ventaDe(a)).toEqual({ status: 'cancelada' });
    expect(await ventaDe(gana)).toEqual({ status: 'pagada' });
    expect(await revisionDe(a)).toEqual([{ kind: 'pago_de_mas', paymentId: p.id }]);
    expect(await revisionDe(gana)).toEqual([]);
    expect(await ctx.db.select({ classes: studentPackage.classes }).from(studentPackage).where(eq(studentPackage.studentId, studentId))).toEqual([{ classes: null }]);

    expect(await loQueVe(studentId, a, seg(210))).toEqual({ estado: 'cobrada_de_mas', devolver: 60_000, devuelto: null, total: 60_000, paquete: '3 clases' });
    expect(await loQueVe(studentId, gana, seg(210))).toEqual({ estado: 'pagada_sin_clase', devolver: null, devuelto: null, total: 340_000, paquete: 'Ilimitado' });
    const recibos = await recibosDeAlumna(ctx.db, studentId, seg(210));
    expect(recibos).toHaveLength(2); // la tercera compra, cancelada sin cobrarse, no sale
    expect(recibos.find((x) => x.saleId === a)).toMatchObject({ estado: 'cobrado_de_mas', folio: null, totalCents: 60_000, deMasCents: 60_000, devueltoCents: 0 });
    expect(recibos.find((x) => x.saleId === gana)).toMatchObject({ estado: 'vigente', folio: expect.any(String), totalCents: 340_000, deMasCents: 0, devueltoCents: 0 });
  }

  it('la C empezó antes que la B que canceló a la A, esperó, canceló a la B y se pagó: el tardío de A es pago de más', async () => {
    const ana = await makeStudent(ctx.db, 'Fer');
    const { empezar, mientrasPregunta } = aparatos(ana);
    const [a, b, c] = [await pedido('3'), await pedido('12'), await pedido('ilimitado')];
    await empezar(a, T0);
    mientrasPregunta(() => empezar(b, seg(103)));
    await empezar(c, seg(100));
    // La C nació con una hora anterior al cierre de la A: manda la creación de la A.
    expect(await horasDe(a.ventaId)).toEqual({ status: 'cancelada', createdAt: T0, closedAt: seg(103) });
    expect(await horasDe(c.ventaId)).toEqual({ status: 'abierta', createdAt: seg(100), closedAt: null });
    await tardioDeMas(ana, a.ventaId, c.ventaId);
  });

  it('la B empezó antes que la A, se guardó después y la canceló, y se pagó: el tardío de A es pago de más', async () => {
    const ana = await makeStudent(ctx.db, 'Gina');
    const { empezar, mientrasPregunta } = aparatos(ana);
    const [previa, a, b] = [await pedido('12'), await pedido('3'), await pedido('ilimitado')];
    await empezar(previa, T0); // la que hace que la B pregunte a la pasarela y espere
    mientrasPregunta(() => empezar(a, seg(103)));
    await empezar(b, seg(100));
    // La A quedó cerrada con una hora anterior a su propia creación: manda su cierre.
    expect(await horasDe(a.ventaId)).toEqual({ status: 'cancelada', createdAt: seg(103), closedAt: seg(100) });
    expect(await horasDe(b.ventaId)).toEqual({ status: 'abierta', createdAt: seg(100), closedAt: null });
    await tardioDeMas(ana, a.ventaId, b.ventaId);
  });
});
