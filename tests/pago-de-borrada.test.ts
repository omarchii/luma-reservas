import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, moneyReview, payment, paymentHold, receipt, sale, saleLine, student, studentNotification, studentPackage } from '@/db/schema';
import { esCorreoDeBorrada, NOMBRE_BORRADA } from '@/lib/alumna-borrada';
import { borrarAlumna, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { mandarRecibosPendientes } from '@/lib/compra/correo-recibo';
import { CUENTA_BORRADA } from '@/lib/dinero/entrega';
import { leerRecibo } from '@/lib/dinero/recibo';
import { porRevisar, yaLoRevise, yaRevisadas } from '@/lib/dinero/revisar';
import type { EmailMessage } from '@/lib/email/drivers';
import { aplicarAvisoTx, NOTAS_AVISO } from '@/lib/pagos/aplicar';
import { avisoDe, cobroEs } from './helpers/avisos';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { AHORA, ELLA, rastros } from './helpers/borrar-alumna';
import { compraDePrueba, pagarCompraDePrueba, type CompraDePrueba, type CompraDePruebaInput } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/*
 * El pago tardío de una alumna que ya se borró (spec 3 §7, «Entrega»; decidido por el usuario, 2026-12-22): el dinero entra
 * como cualquiera, no se entrega nada y queda en «Por revisar». Una cuenta solo desactivada no es una borrada.
 */

let db: Db;
let studio: Studio;
let ella: string;
beforeEach(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba');
  vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
  db = await createTestDb();
  studio = await makeStudio(db);
  ella = await makeStudent(db, ELLA.name);
  await db.update(student).set(ELLA).where(eq(student.id, ella));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const COMPRO = at('2026-12-18', '09:00');
const VENCIO = at('2026-12-18', '09:30');
const TARDE = at('2026-12-23', '12:00');
const luego = (min: number) => new Date(TARDE.getTime() + min * 60_000);

type Vencida = CompraDePrueba & { paymentId: string };
/** Una compra suya que se dejó vencer, con el cobro cancelado y confirmado: no detiene el borrado. */
async function vencida(o: Partial<CompraDePruebaInput> = {}, method: 'en_linea' | 'spei' = 'en_linea'): Promise<Vencida> {
  const c = (await compraDePrueba(db, { studentId: ella, now: COMPRO, status: 'vencida', ...o })) as Vencida;
  await db.update(payment).set({ status: 'vencido', closedAt: VENCIO }).where(eq(payment.id, c.paymentId));
  // El medio de un pago no cambia después: el de SPEI se siembra sin pasar por su candado.
  if (method === 'spei') await sinCandadosDelPago(() => db.update(payment).set({ method }).where(eq(payment.id, c.paymentId)));
  return c;
}
async function sinCandadosDelPago(hacer: () => Promise<unknown>) {
  await db.execute('alter table payment disable trigger user');
  await hacer();
  await db.execute('alter table payment enable trigger user');
}
async function borrar(now = AHORA) {
  const p = (await planBorrarAlumna(db, ELLA.email, now, { renuncia: true }))!;
  expect(p.detiene).toEqual([]);
  await borrarAlumna(db, { correo: ELLA.email, codigo: p.codigo, renuncia: true }, now);
}

const ventaDe = async (id: string) => (await db.select().from(sale).where(eq(sale.id, id)))[0];
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const renglonDe = async (id: string) => (await db.select().from(saleLine).where(eq(saleLine.id, id)))[0];
const reciboDe = async (saleId: string) => (await db.select().from(receipt).where(eq(receipt.saleId, saleId)))[0];
const revisiones = () => db.select({ kind: moneyReview.kind, saleId: moneyReview.saleId, saleLineId: moneyReview.saleLineId, paymentId: moneyReview.paymentId }).from(moneyReview);
const paquetes = () => db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ella));
const avisos = () => db.select({ kind: studentNotification.kind }).from(studentNotification).where(eq(studentNotification.studentId, ella));
const rastrosFueraDelRecibo = async () => (await rastros(db)).filter((r) => !r.startsWith('receipt: '));

/** El dinero entró y no se entregó nada: lo que tiene que quedar siempre. */
async function quedaPorRevisar(c: Vencida) {
  expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado', excess: false });
  expect((await ventaDe(c.saleId)).status).toBe('pagada');
  expect(await renglonDe(c.saleLineId)).toMatchObject({ packageId: null, deliveryIssue: CUENTA_BORRADA });
  expect(await revisiones()).toEqual([{ kind: 'sin_entregar', saleId: c.saleId, saleLineId: c.saleLineId, paymentId: null }]);
  expect(await avisos()).toEqual([]);
}

/** Manda los recibos pendientes y dice a quién salieron. */
async function mandar(now: Date, o: { tope?: number; enviar?: (m: EmailMessage) => Promise<unknown> } = {}) {
  const a: string[] = [];
  const r = await mandarRecibosPendientes(db, now, {
    armar: (x) => ({ to: x.correo, subject: '', html: '', text: '' }),
    enviar: async (m) => {
      a.push(m.to);
      await o.enviar?.(m);
    },
    tope: o.tope,
  });
  return { a, ...r };
}

describe('el pago tardío de una alumna borrada', () => {
  it('con tarjeta: el pago y la venta quedan pagados con su recibo, no se entrega nada y sale en «Por revisar», sin nada de ella', async () => {
    const c = await vencida();
    await borrar();
    expect(await pagarCompraDePrueba(db, c, TARDE)).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    await quedaPorRevisar(c);
    expect(await paquetes()).toEqual([]);
    expect(leerRecibo((await reciboDe(c.saleId)).snapshot).cliente).toBe(NOMBRE_BORRADA);
    const frases = await db.select({ s: auditLog.summary }).from(auditLog).where(and(eq(auditLog.action, 'venta.pago_en_linea'), eq(auditLog.entityId, c.saleId)));
    expect(frases).toEqual([{ s: 'Alumna borrada pagó 12 clases en línea · $2,100 · sin entregar: queda por revisar' }]);
    // Ni en el recibo: se emitió después de borrarla.
    expect(await rastros(db)).toEqual([]);
  });

  it('por SPEI, igual', async () => {
    const c = await vencida({}, 'spei');
    await borrar();
    const r = await inBookingTx(db, (tx) =>
      aplicarAvisoTx(
        tx,
        {
          proveedor: 'simulado',
          aviso: avisoDe({ tipo: 'spei.recibido', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents }),
          confirmado: cobroEs({ estado: 'pagado', referencia: c.referencia, montoCents: c.totalCents, cobradoEn: TARDE, detalle: null }),
        },
        TARDE,
      ),
    );
    expect(r).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    await quedaPorRevisar(c);
    expect(await paquetes()).toEqual([]);
  });

  it.each([
    ['sin haberla tomado', false],
    ['aunque ya la hubiera tomado', true],
  ])('de una clase muestra, %s: no se entrega por estar borrada, sin decir si ya la había tomado', async (_, yaLaTomo) => {
    if (yaLaTomo) await grantPackage(db, SISTEMA, { studentId: ella, typeKey: 'muestra' }, COMPRO);
    const antes = await paquetes();
    const c = await vencida({ typeKey: 'muestra' });
    await borrar();
    await pagarCompraDePrueba(db, c, TARDE);
    await quedaPorRevisar(c);
    expect(await paquetes()).toEqual(antes);
  });

  it('no reserva la clase que pedía, aunque haya pagado a tiempo y siga habiendo lugar', async () => {
    const classId = await makeClass(db, studio, '2026-12-26', '08:00');
    const c = await vencida({ classId, reformerId: studio.reformers[0].id, lugar: { status: 'vencido', closeReason: 'tiempo' } });
    const [lugar] = await db.select().from(paymentHold).where(eq(paymentHold.saleId, c.saleId));
    await borrar();
    // Cobrado antes de que se le venciera el lugar; el aviso llegó días después.
    await pagarCompraDePrueba(db, c, COMPRO, TARDE);
    await quedaPorRevisar(c);
    expect(await db.select().from(booking)).toEqual([]);
    expect(await db.select().from(paymentHold).where(eq(paymentHold.saleId, c.saleId))).toEqual([lugar]);
  });

  it('el mismo aviso dos veces no duplica nada', async () => {
    const c = await vencida();
    await borrar();
    await pagarCompraDePrueba(db, c, TARDE);
    expect(await pagarCompraDePrueba(db, c, TARDE, luego(5))).toEqual({ result: 'ignorado', note: NOTAS_AVISO.yaPagado, paymentId: c.paymentId });
    await quedaPorRevisar(c);
    expect(await db.select().from(receipt)).toHaveLength(1);
  });

  it('si otra compra suya ya se había pagado, sigue siendo un pago de más', async () => {
    const c = await vencida();
    const otra = (await compraDePrueba(db, { studentId: ella, now: at('2026-12-18', '10:00') })) as Vencida;
    await pagarCompraDePrueba(db, otra, at('2026-12-18', '10:05'));
    await borrar();
    await pagarCompraDePrueba(db, c, TARDE);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado', excess: true });
    expect((await ventaDe(c.saleId)).status).toBe('vencida');
    expect(await revisiones()).toEqual([{ kind: 'pago_de_mas', saleId: c.saleId, saleLineId: null, paymentId: c.paymentId }]);
    expect(await avisos()).toEqual([]);
  });

  it('lo que no cuadra sigue sin cuadrar y no cambia nada', async () => {
    const c = await vencida();
    await borrar();
    expect(await pagarCompraDePrueba(db, { ...c, totalCents: c.totalCents - 100 }, TARDE)).toEqual({ result: 'no_cuadra', note: NOTAS_AVISO.monto, paymentId: c.paymentId });
    expect((await pagoDe(c.paymentId)).status).toBe('vencido');
    expect((await ventaDe(c.saleId)).status).toBe('vencida');
    expect(await renglonDe(c.saleLineId)).toMatchObject({ packageId: null, deliveryIssue: null });
  });

  it('se cierra con «Ya lo revisé», y volver a borrarla no truena ni la encuentra', async () => {
    const c = await vencida();
    await borrar();
    await pagarCompraDePrueba(db, c, TARDE);
    const duena = await makeEquipo(db, 'duena');
    const [cosa] = await porRevisar(db, duena);
    expect(cosa).toMatchObject({
      kind: 'sin_entregar',
      venta: { status: 'pagada', alumna: { id: ella, nombre: NOMBRE_BORRADA }, porDevolverCents: 0, conRecibo: true },
      renglon: { nombre: '12 clases', problema: CUENTA_BORRADA, montoCents: c.totalCents, muestra: false },
      sePuedeAnotarDevuelto: false,
    });
    await yaLoRevise(db, duena, { id: cosa.id, nota: 'Se devolvió en Conekta' }, luego(60));
    expect(await porRevisar(db, duena)).toEqual([]);
    expect(await yaRevisadas(db, duena, { limite: 10 })).toHaveLength(1);
    expect(await planBorrarAlumna(db, ELLA.email, luego(90))).toBeNull();
    expect(await borrarAlumna(db, { correo: ELLA.email, codigo: 'x' }, luego(90))).toBeNull();
    expect(await rastrosFueraDelRecibo()).toEqual([]);
  });

  it('una cuenta desactivada que no es de una borrada queda como siempre: su paquete, sin avisos y con su recibo por correo', async () => {
    const c = await vencida();
    await db.update(student).set({ active: false }).where(eq(student.id, ella));
    await pagarCompraDePrueba(db, c, TARDE);
    expect((await renglonDe(c.saleLineId)).packageId).not.toBeNull();
    expect(await paquetes()).toHaveLength(1);
    expect(await revisiones()).toEqual([]);
    expect(await avisos()).toEqual([]);
    expect(await mandar(luego(1))).toEqual({ a: [ELLA.email], mandados: 1, fallidos: 0 });
  });
});

describe('su recibo no se manda', () => {
  it('ni una vez, sin contar como falla, y no traba el de otra alumna que venía detrás', async () => {
    const c = await vencida();
    await borrar();
    await pagarCompraDePrueba(db, c, TARDE);
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ email: 'ana@ejemplo.mx' }).where(eq(student.id, ana));
    const suya = (await compraDePrueba(db, { studentId: ana, now: TARDE })) as Vencida;
    await pagarCompraDePrueba(db, suya, luego(1));
    const error = vi.spyOn(console, 'error');
    // De uno en uno: el de la borrada, más viejo, solo ocupa la primera vuelta.
    expect(await mandar(luego(2), { tope: 1 })).toEqual({ a: [], mandados: 0, fallidos: 0 });
    expect(await mandar(luego(3), { tope: 1 })).toEqual({ a: ['ana@ejemplo.mx'], mandados: 1, fallidos: 0 });
    for (const min of [40, 200, 800, 5000]) expect((await mandar(luego(min))).a).toEqual([]);
    expect(await reciboDe(c.saleId)).toMatchObject({ status: 'vigente', emailedAt: null, emailAttempts: 4, emailNextTryAt: null });
    expect(error).not.toHaveBeenCalled();
  });

  it('tampoco el que estaba pendiente cuando se borró', async () => {
    const c = (await compraDePrueba(db, { studentId: ella, now: COMPRO })) as Vencida;
    await pagarCompraDePrueba(db, c, COMPRO);
    await borrar();
    // Aunque el recibo siguiera en la fila: `borrarAlumna` ya lo quita, y esto es la segunda red.
    await db.update(receipt).set({ emailAttempts: 1, emailNextTryAt: AHORA }).where(eq(receipt.saleId, c.saleId));
    const error = vi.spyOn(console, 'error');
    for (const min of [1, 40, 800]) expect(await mandar(luego(min))).toEqual({ a: [], mandados: 0, fallidos: 0 });
    expect(error).not.toHaveBeenCalled();
  });

  it('si la borran entre leer su correo y mandarlo: sale esa vez, al correo que todavía era suyo; si falla, ya no se repite', async () => {
    const c = (await compraDePrueba(db, { studentId: ella, now: COMPRO })) as Vencida;
    await pagarCompraDePrueba(db, c, COMPRO);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await mandar(AHORA, {
      enviar: async () => {
        await borrar();
        throw new Error('se cortó');
      },
    });
    expect(r).toEqual({ a: [ELLA.email], mandados: 0, fallidos: 1 });
    expect(esCorreoDeBorrada((await db.select().from(student).where(eq(student.id, ella)))[0].email)).toBe(true);
    for (const min of [1, 40, 200, 800]) expect((await mandar(luego(min))).a).toEqual([]);
    expect(await rastrosFueraDelRecibo()).toEqual([]);
  });
});
