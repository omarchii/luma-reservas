import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { moneyReview, packageType, payment, paymentAttempt, sale, student, studentPackage } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { candadoCelularMuestra } from '@/lib/booking/muestra';
import { consultarPago } from '@/lib/compra/consultar';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { avisoDe, cobroEs } from '../helpers/avisos';
import { pagoPendienteDePrueba, ventaAbiertaDePrueba } from '../helpers/dinero';
import { nuevoConductorFalso } from '../helpers/pagos-falso';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

/* Dos avisos de la misma venta a la vez, de verdad en Postgres (spec del dinero, §18: carreras 4 y 22; B2). */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { lockWaiters, overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');
const holdVenta = (saleId: string) => (tx: Tx) => tx.select({ id: sale.id }).from(sale).where(eq(sale.id, saleId)).for('update');

type Pago = { id: string; ref: string; monto: number };
/** El aviso de un pago, en su propia conexión; `cobro.pagado` ya confirmado (la confirmación es de E3). */
const aviso = (p: Pago, tipo: 'cobro.pagado' | 'cobro.vencido' = 'cobro.pagado') => () =>
  inBookingTx(ctx.newDb(), (tx) =>
    aplicarAvisoTx(
      tx,
      {
        proveedor: 'simulado',
        aviso: avisoDe({ tipo, referencia: p.ref, pagoId: p.id, montoCents: tipo === 'cobro.pagado' ? p.monto : null }),
        confirmado: tipo === 'cobro.pagado' ? cobroEs({ estado: 'pagado', referencia: p.ref, montoCents: p.monto }) : null,
      },
      NOW,
    ),
  );

describe('carrera 22 (B2): el primer intento y el reintento de una venta se pagan a la vez', () => {
  it.each([false, true])('uno entrega y el otro es pago de más (en orden: %s)', async (inOrder) => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: `ch_a_${inOrder}` } });
    await ctx.db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, v.paymentId!));
    const b = await pagoPendienteDePrueba(ctx.db, { saleId: v.saleId, amountCents: v.totalCents, referencia: `ch_b_${inOrder}`, now: NOW });
    // Las dos leen la venta abierta y se detienen al bloquear a la alumna: deciden con lo que vuelven a leer.
    const r = await overlap(
      holdStudent(ana),
      [aviso({ id: v.paymentId!, ref: `ch_a_${inOrder}`, monto: v.totalCents }), aviso({ id: b, ref: `ch_b_${inOrder}`, monto: v.totalCents })],
      { inOrder },
    );
    expect(r.map(reason)).toEqual([null, null]);
    const pagos = await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId));
    expect(pagos.map((p) => p.status)).toEqual(['pagado', 'pagado']);
    expect(pagos.filter((p) => p.excess)).toHaveLength(1);
    expect((await ctx.db.select().from(sale).where(eq(sale.id, v.saleId)))[0].status).toBe('pagada');
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
    expect(await ctx.db.select({ kind: moneyReview.kind }).from(moneyReview).where(eq(moneyReview.saleId, v.saleId))).toEqual([{ kind: 'pago_de_mas' }]);
  });
});

describe('carrera 4: el pagado y el vencido del mismo pago a la vez', () => {
  it.each(['pagado primero', 'vencido primero'] as const)('el pago queda pagado y se entrega una vez (%s)', async (orden) => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const ref = `ch_4_${orden === 'pagado primero' ? 'p' : 'v'}`;
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: ref } });
    const p = { id: v.paymentId!, ref, monto: v.totalCents };
    const ops = orden === 'pagado primero' ? [aviso(p), aviso(p, 'cobro.vencido')] : [aviso(p, 'cobro.vencido'), aviso(p)];
    const r = await overlap(holdVenta(v.saleId), ops, { inOrder: true });
    expect(r.map(reason)).toEqual([null, null]);
    expect((await ctx.db.select().from(payment).where(eq(payment.id, p.id)))[0].status).toBe('pagado');
    expect((await ctx.db.select().from(sale).where(eq(sale.id, v.saleId)))[0].status).toBe('pagada');
    expect(await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
  });
});

describe('el aviso de una muestra toma el celular antes que la venta (spec 3b §7; revisión del dinero, 5)', () => {
  it('con el celular tomado, espera sin haber bloqueado la venta; al soltarlo, entrega la muestra', async () => {
    const ana = await makeStudent(ctx.db, 'Ana Muestra');
    await ctx.db.update(student).set({ phone: '+52 998 111 5570' }).where(eq(student.id, ana));
    const ref = 'ch_cel';
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: 'muestra', minutos: 30, now: NOW, pendiente: { referencia: ref } });
    // Otra conexión con el celular tomado (la caja del 3b-1 que cancela una compra abierta lo tendría así).
    let soltar!: () => void;
    const puerta = new Promise<void>((r) => (soltar = r));
    let tomado!: () => void;
    const listo = new Promise<void>((r) => (tomado = r));
    const conCelular = ctx.newDb().transaction(async (tx) => {
      await candadoCelularMuestra(tx, ana);
      tomado();
      await puerta;
    });
    await listo;
    const r = aviso({ id: v.paymentId!, ref, monto: v.totalCents })();
    try {
      await lockWaiters(1);
      // La venta sigue libre. Sin `candadoMuestraDeVentaTx` en `cobroPagadoTx`, el aviso la tendría bloqueada mientras
      // espera el celular (dentro de la entrega) y esto fallaría con 55P03.
      await ctx.newDb().transaction(async (tx) => {
        expect(await tx.select({ id: sale.id }).from(sale).where(eq(sale.id, v.saleId)).for('update', { noWait: true })).toEqual([{ id: v.saleId }]);
      });
    } finally {
      soltar();
      await conCelular;
    }
    await r;
    expect((await ctx.db.select().from(sale).where(eq(sale.id, v.saleId)))[0].status).toBe('pagada');
    // `student_package` no guarda si es muestra: lo dice su tipo (D2 la revisa por `isTrial`).
    expect(
      await ctx.db.select({ isTrial: packageType.isTrial }).from(studentPackage).innerJoin(packageType, eq(packageType.id, studentPackage.typeId)).where(eq(studentPackage.studentId, ana)),
    ).toEqual([{ isTrial: true }]);
  });
});

describe('caso 43: la consulta y el aviso del mismo rechazo cuentan 1, en cualquier orden (F1, Fable 1)', () => {
  async function rechazada(nombre: string) {
    const ana = await makeStudent(ctx.db, nombre);
    const ref = `ch_43_${nombre}`;
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: ref } });
    const p = { id: v.paymentId!, ref };
    const conductor = nuevoConductorFalso();
    conductor.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: ref, codigoFallo: 'fondos', intento: 'cargo_1' }));
    const consulta = () => consultarPago(ctx.newDb(), p.id, NOW, { conductor });
    const aviso = () =>
      inBookingTx(ctx.newDb(), (tx) =>
        aplicarAvisoTx(tx, { proveedor: 'simulado', aviso: avisoDe({ tipo: 'cobro.rechazado', referencia: ref, pagoId: p.id, codigoFallo: 'fondos', intento: 'cargo_1' }), confirmado: null }, NOW),
      );
    const cuantos = async () => (await ctx.db.select({ id: paymentAttempt.id }).from(paymentAttempt).where(eq(paymentAttempt.studentId, ana))).length;
    return { ana, p, consulta, aviso, cuantos };
  }

  it.each(['consulta primero', 'aviso primero'] as const)('uno detrás del otro: %s', async (orden) => {
    const r = await rechazada(orden === 'consulta primero' ? 'Cami' : 'Ross');
    if (orden === 'consulta primero') {
      await r.consulta();
      await r.aviso();
    } else {
      await r.aviso();
      await r.consulta();
    }
    expect(await r.cuantos()).toBe(1);
    expect((await ctx.db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, r.p.id)))[0]).toEqual({ status: 'pendiente', gatewayState: 'rechazado' });
  });

  it.each([
    ['consulta primero', true],
    ['aviso primero', false],
  ] as const)('a la vez, detenidas en la alumna: %s', async (_, consultaPrimero) => {
    const r = await rechazada(consultaPrimero ? 'Andy' : 'José');
    const ops = consultaPrimero ? [r.consulta, r.aviso] : [r.aviso, r.consulta];
    const res = await overlap(holdStudent(r.ana), ops as (() => Promise<unknown>)[], { inOrder: true });
    expect(res.map(reason)).toEqual([null, null]);
    expect(await r.cuantos()).toBe(1);
  });
});

describe('caso 43: la consulta con dos cargos rechazados y el aviso del segundo, a la vez, cuentan 2 (F1, segunda vuelta, hallazgo 3)', () => {
  it.each([
    ['consulta primero', true],
    ['aviso primero', false],
  ] as const)('detenidas en la alumna: %s', async (_, consultaPrimero) => {
    const ana = await makeStudent(ctx.db, consultaPrimero ? 'Paula' : 'Sofía');
    const ref = `ch_43b_${consultaPrimero ? 'c' : 'a'}`;
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: ref } });
    const pagoId = v.paymentId!;
    const conductor = nuevoConductorFalso();
    conductor.consultarCobro.mockResolvedValue(
      cobroEs({ estado: 'pendiente', referencia: ref, codigoFallo: 'fondos', intento: 'cargo_2', rechazos: [{ intento: 'cargo_1', codigoFallo: 'banco' }, { intento: 'cargo_2', codigoFallo: 'fondos' }] }),
    );
    const consulta = () => consultarPago(ctx.newDb(), pagoId, NOW, { conductor });
    const avisoDelSegundo = () =>
      inBookingTx(ctx.newDb(), (tx) =>
        aplicarAvisoTx(tx, { proveedor: 'simulado', aviso: avisoDe({ tipo: 'cobro.rechazado', referencia: ref, pagoId, codigoFallo: 'fondos', intento: 'cargo_2' }), confirmado: null }, NOW),
      );
    const ops = consultaPrimero ? [consulta, avisoDelSegundo] : [avisoDelSegundo, consulta];
    const res = await overlap(holdStudent(ana), ops as (() => Promise<unknown>)[], { inOrder: true });
    expect(res.map(reason)).toEqual([null, null]);
    const filas = await ctx.db.select({ attemptRef: paymentAttempt.attemptRef }).from(paymentAttempt).where(eq(paymentAttempt.studentId, ana));
    expect(filas.map((f) => f.attemptRef).sort()).toEqual(['cargo_1', 'cargo_2']);
  });
});
