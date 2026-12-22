import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { packageType, payment, receipt, refund, sale, saleLine, studentPackage } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { corregirEnTx } from '@/lib/caja/corregir';
import { leerDineroDeVenta } from '@/lib/caja/dinero-venta';
import { vioDeVenta } from '@/lib/caja/reservas';
import type { FormaCaja } from '@/lib/caja/tipos';
import { APARTADO_CORREO_MIN, mandarRecibosPendientes, ESPERAS_CORREO_MIN, type ArmarCorreoRecibo } from '@/lib/compra/correo-recibo';
import { recibosDeAlumna, reciboDeAlumna, tieneRecibosEnLinea } from '@/lib/compra/recibos';
import { cancelarReciboTx, emitirReciboDevolucionTx, reciboVigente } from '@/lib/dinero/recibo';
import { AlreadySentError, resendDriver, type EmailMessage } from '@/lib/email/drivers';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { pagoEnLineaPagadoDePrueba, reembolsoPasarelaDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
let db: Db;
let ana: string;
let bea: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bea = await makeStudent(db, 'Bea');
});

/** Venta en línea pagada y entregada, con su recibo, por el camino real: el aviso `cobro.pagado` confirmado. */
async function pagadaEnLinea(studentId: string, cuando = NOW, base: Db = db) {
  const c = await compraDePrueba(base, { studentId, typeKey: '12', now: cuando });
  expect(await pagarCompraDePrueba(base, c, cuando)).toMatchObject({ result: 'aplicado' });
  return c;
}
/** Rehace la venta en línea `vieja` como lo deja Rehacer (3c): una venta de caja nueva para `studentId`, la vieja `rehecha` y su recibo `sustituido`. */
async function rehacerPara(vieja: string, studentId: string) {
  const nueva = await ventaDeCajaDePrueba(db, { studentId, typeKey: '12', conRecibo: true, now: min(10) });
  await db.transaction(async (tx) => {
    await tx
      .update(sale)
      .set({ status: 'anulada', voidedAt: min(10), voidedBy: 'gerencia', voidKind: 'rehecha', voidNote: 'Prueba', replacedBy: nueva.saleId })
      .where(eq(sale.id, vieja));
    await tx
      .update(receipt)
      .set({ status: 'sustituido', replacedBy: nueva.recibo!.receiptId })
      .where(and(eq(receipt.saleId, vieja), eq(receipt.kind, 'pago'), eq(receipt.status, 'vigente')));
  });
  return nueva;
}
/** Corrige cómo se pagó una venta de caja (3c): el recibo de antes queda `sustituido` por otro de la misma venta. */
async function corregirA(saleId: string, method: FormaCaja, cuando: Date) {
  const recepcion = await makeEquipo(db, 'recepcion');
  const d = (await leerDineroDeVenta(db, saleId))!;
  await inBookingTx(db, (tx) => corregirEnTx(tx, recepcion, { saleId, correctionId: randomUUID(), pagos: [{ method, amountCents: d.venta.totalCents }], vio: vioDeVenta(d, { reservas: [], esperas: [] }) }, cuando));
  return (await reciboVigente(db, { saleId }))!.folio;
}

/** Un reembolso a la tarjeta ya `hecho`, con su «D-». */
async function devolucionHecha(c: { saleId: string; paymentId: string }, montoCents: number, referencia: string) {
  const id = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents, referencia, now: min(5) });
  await db.transaction(async (tx) => {
    await tx.update(refund).set({ status: 'hecho', doneAt: min(6) }).where(eq(refund.id, id));
    await emitirReciboDevolucionTx(tx, id, min(6));
  });
  return id;
}

/**
 * Una venta en línea `pagada` en $0 (todo de descuento) con un recibo de pago, puesto a mano: el 3a ya no emite recibo de
 * una venta de $0; esto prueba el respaldo por si eso cambia. La foto se copia de un recibo de verdad (`copiaDe`).
 */
async function enLineaEnCero(studentId: string, copiaDe: string) {
  const t = await tipoDe(db, '12');
  const [{ snapshot }] = await db.select({ snapshot: receipt.snapshot }).from(receipt).where(eq(receipt.id, copiaDe));
  const saleId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(sale).values({
      id: saleId,
      studentId,
      buyerName: null,
      channel: 'en_linea',
      status: 'pagada',
      listTotalCents: t.priceCents,
      discountCents: t.priceCents,
      totalCents: 0,
      cortesia: false,
      expiresAt: min(30),
      createdBy: null,
      createdAt: NOW,
      paidAt: NOW,
      migrated: false,
      termsVersion: 'prueba',
    });
    await tx.insert(saleLine).values({
      saleId,
      position: 1,
      kind: 'paquete',
      packageTypeId: t.id,
      name: t.name,
      classes: t.classes,
      validityDays: t.validityDays,
      isTrial: false,
      listPriceCents: t.priceCents,
      discountCents: t.priceCents,
      totalCents: 0,
      cortesia: false,
    });
    await tx.insert(receipt).values({ kind: 'pago', prefix: 'L-', number: 9_000, saleId, refundId: null, issuedAt: NOW, snapshot, status: 'vigente', replacedBy: null });
  });
  return saleId;
}
const armar: ArmarCorreoRecibo = ({ snapshot, liga, correo }) => ({ to: correo, subject: snapshot.folio, text: liga, html: liga });

describe('recibosDeAlumna y reciboDeAlumna (spec 3b, §8)', () => {
  it('solo los suyos, con el estado de su paquete', async () => {
    const v = await pagadaEnLinea(ana);
    await pagadaEnLinea(bea);
    expect(await recibosDeAlumna(db, ana, min(5))).toEqual([
      expect.objectContaining({ saleId: v.saleId, estado: 'vigente', quedanClases: 12, devueltoCents: 0, folio: expect.any(String) }),
    ]);
  });
  it('una compra cerrada con el cobro en el aire sale «confirmando», sin folio y hasta arriba aunque haya una más nueva', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_x' } });
    await db.update(payment).set({ status: 'vencido', gatewayState: 'en_proceso', checkedAt: min(10) }).where(eq(payment.id, c.paymentId));
    const nueva = await pagadaEnLinea(ana, min(5));
    expect((await recibosDeAlumna(db, ana, min(30))).map((r) => [r.saleId, r.estado, r.folio])).toEqual([
      [c.saleId, 'confirmando', null],
      [nueva.saleId, 'vigente', expect.any(String)],
    ]);
  });
  it('una compra cerrada con un pago anterior en el aire y el último ya cancelado sale «confirmando», como su pantalla (Fable, F1)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_p1' } });
    await db.update(payment).set({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: min(10) }).where(eq(payment.id, c.paymentId));
    const [p1] = await db.select().from(payment).where(eq(payment.id, c.paymentId));
    await db.insert(payment).values({ ...p1, id: randomUUID(), providerRef: 'ch_p2', gatewayState: null, createdAt: min(1), closedAt: min(2) });
    expect((await recibosDeAlumna(db, ana, min(30))).map((r) => [r.saleId, r.estado])).toEqual([[c.saleId, 'confirmando']]);
  });
  // T11 (R3): en computadora cada renglón dice si se compró «en línea» o «en el estudio».
  it('cada renglón dice por qué canal se compró: en línea o en el estudio (caja)', async () => {
    const enLinea = await pagadaEnLinea(ana);
    const caja = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: min(1) });
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_z' } });
    await db.update(payment).set({ status: 'vencido', gatewayState: 'en_proceso', checkedAt: min(10) }).where(eq(payment.id, c.paymentId));
    const canales = new Map((await recibosDeAlumna(db, ana, min(5))).map((r) => [r.saleId, r.canal]));
    expect(canales).toEqual(new Map([[enLinea.saleId, 'en_linea'], [caja.saleId, 'estudio'], [c.saleId, 'en_linea']]));
  });
  // T11: «Pagado» del dibujo es el estado `sin_entregar`: pagó (tiene recibo) y su paquete no se entregó (`delivery_issue`).
  it('pagada en línea y sin entregar (la muestra de quien ya tomó una): `sin_entregar`, con folio y sin clases', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, min(-60));
    const c = await compraDePrueba(db, { studentId: ana, typeKey: 'muestra', now: NOW });
    expect(await pagarCompraDePrueba(db, c, NOW)).toMatchObject({ result: 'aplicado' });
    expect((await recibosDeAlumna(db, ana, min(5))).find((r) => r.saleId === c.saleId)).toMatchObject({
      estado: 'sin_entregar', canal: 'en_linea', folio: expect.any(String), quedanClases: null,
    });
  });
  // T12 (R15 del plan; DIBUJO-r): la compra A se canceló al empezar la B, la B se pagó y el pago de A se cobró después. La
  // marca la escribe `cobroPagadoTx` de la rama del panel (A sigue cancelada, su pago `pagado` con `excess`); aquí se siembra.
  async function canceladaCobradaDeMas(cuando = NOW) {
    const a = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: cuando, status: 'cancelada', pendiente: { referencia: `ch_a_${cuando.getTime()}` } });
    const b = await pagadaEnLinea(ana, new Date(cuando.getTime() + 60_000));
    await pagoEnLineaPagadoDePrueba(db, { paymentId: a.paymentId, excess: true, now: new Date(cuando.getTime() + 20 * 60_000) });
    return { a, b };
  }
  it('la compra cancelada cuyo pago sí se cobró: «cobrado de más», sin folio, en su fecha y debajo de la que sí se pagó', async () => {
    const { a, b } = await canceladaCobradaDeMas();
    const lista = await recibosDeAlumna(db, ana, min(30));
    expect(lista.map((r) => [r.saleId, r.estado])).toEqual([[b.saleId, 'vigente'], [a.saleId, 'cobrado_de_mas']]);
    expect(lista[1]).toEqual({
      saleId: a.saleId, folio: null, fecha: '2026-11-23', paquete: '12 clases', totalCents: 210_000, estado: 'cobrado_de_mas', quedanClases: null, devueltoCents: 0, deMasCents: 210_000, canal: 'en_linea',
    });
    expect(lista[0]).toMatchObject({ deMasCents: 0 });
  });
  it('el renglón «cobrado de más» no se va a las 25 horas (no es un «confirmando»)', async () => {
    const { a } = await canceladaCobradaDeMas();
    expect((await recibosDeAlumna(db, ana, min(3 * 24 * 60))).find((r) => r.saleId === a.saleId)).toMatchObject({ estado: 'cobrado_de_mas' });
  });
  it('con una compra confirmándose, esa va hasta arriba y la cobrada de más en su fecha', async () => {
    const { a, b } = await canceladaCobradaDeMas();
    const c = await compraDePrueba(db, { studentId: ana, now: min(-60), status: 'vencida', pendiente: { referencia: 'ch_conf' } });
    await db.update(payment).set({ status: 'vencido', gatewayState: 'en_proceso', checkedAt: min(10) }).where(eq(payment.id, c.paymentId));
    expect((await recibosDeAlumna(db, ana, min(30))).map((r) => [r.saleId, r.estado])).toEqual([
      [c.saleId, 'confirmando'],
      [b.saleId, 'vigente'],
      [a.saleId, 'cobrado_de_mas'],
    ]);
  });
  it('una compra cerrada sin nada en el aire no sale (no tiene recibo ni se está confirmando)', async () => {
    await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_y' } });
    expect(await recibosDeAlumna(db, ana, min(30))).toEqual([]);
  });
  it('el recibo de otra alumna no existe para ella; el suyo trae su foto', async () => {
    const v = await pagadaEnLinea(bea);
    expect(await reciboDeAlumna(db, ana, v.saleId)).toBeNull();
    expect(await reciboDeAlumna(db, bea, v.saleId)).toMatchObject({
      estado: 'vigente',
      snapshot: expect.objectContaining({ folio: expect.any(String) }),
      sustituidoPor: null,
      devoluciones: [],
    });
  });
  it('solo las devoluciones con su «D-» vigente: una revertida no sale como hecha', async () => {
    const v = await pagadaEnLinea(ana);
    await devolucionHecha(v, 1_000, 're_hecha');
    const revertida = await devolucionHecha(v, 2_000, 're_revertida');
    // Como lo deja `reembolso.revertido` (aplicar.ts): el reembolso `fallido` y su «D-» cancelado.
    await db.transaction(async (tx) => {
      await tx.update(refund).set({ status: 'fallido' }).where(eq(refund.id, revertida));
      await cancelarReciboTx(tx, (await reciboVigente(tx, { refundId: revertida }))!.receiptId);
    });
    const r = await reciboDeAlumna(db, ana, v.saleId);
    expect(r?.devoluciones.map((d) => [d.tipo, d.totalCents])).toEqual([['devolucion', 1_000]]);
    expect((await recibosDeAlumna(db, ana, min(10)))[0]).toMatchObject({ saleId: v.saleId, devueltoCents: 1_000 });
  });
  describe('el estado del paquete: anulado, terminado y vencido', () => {
    const LEJOS = min(60 * 24 * 90); // pasados los 30 días de vigencia: ya venció
    async function conPaquete(typeKey: string, cambios: Partial<typeof studentPackage.$inferInsert>) {
      const c = await compraDePrueba(db, { studentId: ana, typeKey, now: NOW });
      expect(await pagarCompraDePrueba(db, c, NOW)).toMatchObject({ result: 'aplicado' });
      const [l] = await db.select({ packageId: saleLine.packageId }).from(saleLine).where(eq(saleLine.saleId, c.saleId));
      await db.update(studentPackage).set(cambios).where(eq(studentPackage.id, l.packageId!));
      return c;
    }
    it('vencido con clases sin usar: «vencido», con las que le quedaban', async () => {
      await conPaquete('12', { expiresOn: '2026-11-24' });
      expect((await recibosDeAlumna(db, ana, LEJOS))[0]).toMatchObject({ estado: 'vencido', quedanClases: 12 });
    });
    it('el Ilimitado vencido: «vencido», sin clases que contar', async () => {
      await conPaquete('ilimitado', { expiresOn: '2026-11-24' });
      expect((await recibosDeAlumna(db, ana, LEJOS))[0]).toMatchObject({ estado: 'vencido', quedanClases: null });
    });
    it('anulado con 0 clases y vencido: «anulado» gana a «terminado» y a «vencido»', async () => {
      await conPaquete('12', { expiresOn: '2026-11-24', classes: 0, voidedAt: NOW, voidedBy: 'gerencia', voidReason: 'Prueba' });
      expect((await recibosDeAlumna(db, ana, LEJOS))[0]).toMatchObject({ estado: 'anulado', quedanClases: null });
    });
  });
  it('la hora de cada devolución es la de `refund.done_at` (de donde sale el día de su foto), no la de emisión del comprobante', async () => {
    const v = await pagadaEnLinea(ana);
    const id = await reembolsoPasarelaDePrueba(db, { saleId: v.saleId, paymentId: v.paymentId, montoCents: 1_000, referencia: 're_hora', now: min(5) });
    const hecha = min(6);
    await db.transaction(async (tx) => {
      await tx.update(refund).set({ status: 'hecho', doneAt: hecha }).where(eq(refund.id, id));
      await emitirReciboDevolucionTx(tx, id, min(9)); // el comprobante se emite después: su hora no es la de la devolución
    });
    const r = await reciboDeAlumna(db, ana, v.saleId);
    expect(r?.devolucionesEmitido).toEqual([hecha]);
  });
  it('una venta anulada con su recibo cancelado: `cancelado`, con la foto guardada (la pantalla solo dice «Este recibo se canceló.»)', async () => {
    const v = await pagadaEnLinea(ana);
    await db.transaction(async (tx) => {
      await tx.update(sale).set({ status: 'anulada', voidedAt: min(10), voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, v.saleId));
      await cancelarReciboTx(tx, (await reciboVigente(tx, { saleId: v.saleId }))!.receiptId);
    });
    expect(await reciboDeAlumna(db, ana, v.saleId)).toMatchObject({ estado: 'cancelado', sustituidoPor: null, snapshot: expect.objectContaining({ folio: expect.any(String) }) });
    expect((await recibosDeAlumna(db, ana, min(20))).map((r) => [r.saleId, r.estado])).toEqual([[v.saleId, 'anulado']]);
  });
  it('rehecho para ella misma: el viejo dice cuál lo reemplazó y en la lista solo sale la nueva', async () => {
    const v = await pagadaEnLinea(ana);
    const nueva = await rehacerPara(v.saleId, ana);
    expect(await reciboDeAlumna(db, ana, v.saleId)).toMatchObject({
      estado: 'cancelado',
      sustituidoPor: nueva.saleId,
      snapshot: expect.objectContaining({ folio: expect.any(String) }),
    });
    expect((await recibosDeAlumna(db, ana, min(20))).map((r) => r.saleId)).toEqual([nueva.saleId]);
  });
  // T5, paso 1: el recibo dice «Vigencia · 30 días» con la copia del paquete en su renglón de la venta (la que entrega
  // `entregarVentaTx`), nunca con la fecha de hoy; y su hora, la de emisión.
  it('el recibo trae la vigencia en días de la copia del paquete en su renglón y la hora en que se emitió', async () => {
    const v = await pagadaEnLinea(ana);
    const [linea] = await db.select({ dias: saleLine.validityDays, tipo: saleLine.packageTypeId }).from(saleLine).where(eq(saleLine.saleId, v.saleId));
    const [rec] = await db.select({ issuedAt: receipt.issuedAt }).from(receipt).where(and(eq(receipt.saleId, v.saleId), eq(receipt.kind, 'pago')));
    // El catálogo cambia después: el recibo sigue diciendo lo que se vendió.
    await db.update(packageType).set({ validityDays: linea.dias + 7 }).where(eq(packageType.id, linea.tipo));
    expect(await reciboDeAlumna(db, ana, v.saleId)).toMatchObject({ vigenciaDias: linea.dias, clases: 12, emitido: rec.issuedAt, reemplazaA: null });
  });
  it('el recibo nuevo de una venta rehecha para ella misma dice a cuál reemplaza; el viejo no', async () => {
    const v = await pagadaEnLinea(ana);
    const viejo = (await reciboDeAlumna(db, ana, v.saleId))!.snapshot!.folio;
    const nueva = await rehacerPara(v.saleId, ana);
    expect(await reciboDeAlumna(db, ana, nueva.saleId)).toMatchObject({ estado: 'vigente', reemplazaA: viejo });
    expect(await reciboDeAlumna(db, ana, v.saleId)).toMatchObject({ reemplazaA: null });
  });
  it('corregida otro día: la lista dice el día de la venta, como su recibo, con el folio nuevo', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: at('2026-11-20', '19:00') });
    const folio = await corregirA(v.saleId, 'terminal', NOW);
    expect(await recibosDeAlumna(db, ana, min(5))).toEqual([expect.objectContaining({ saleId: v.saleId, fecha: '2026-11-20', folio, estado: 'vigente' })]);
    expect(await reciboDeAlumna(db, ana, v.saleId)).toMatchObject({ estado: 'vigente', emitido: at('2026-11-20', '19:00'), reemplazaA: v.recibo!.folio, snapshot: { fecha: '2026-11-20', folio } });
  });
  it('corregida a la misma hora exacta en que se vendió: su recibo es el último folio, no el que se canceló', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    for (const forma of ['terminal', 'transferencia', 'efectivo'] as const) {
      const folio = await corregirA(v.saleId, forma, NOW);
      expect(await reciboDeAlumna(db, ana, v.saleId)).toMatchObject({ estado: 'vigente', snapshot: { folio } });
    }
  });
  it('corregida y luego rehecha para otra alumna: a ella le sale anulada con su último folio', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    await corregirA(v.saleId, 'terminal', min(1));
    const ultimo = await corregirA(v.saleId, 'transferencia', min(2));
    await rehacerPara(v.saleId, bea);
    expect(await recibosDeAlumna(db, ana, min(20))).toEqual([expect.objectContaining({ saleId: v.saleId, estado: 'anulado', folio: ultimo })]);
  });
  it('en línea: la lista dice el mismo día que su recibo, también si el aviso del cobro llegó ya al otro día', async () => {
    const normal = await pagadaEnLinea(bea);
    expect((await recibosDeAlumna(db, bea, min(5)))[0].fecha).toBe((await reciboDeAlumna(db, bea, normal.saleId))!.snapshot!.fecha);
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: at('2026-11-30', '23:45') });
    await pagarCompraDePrueba(db, c, at('2026-11-30', '23:50'), at('2026-12-01', '00:10'));
    expect((await reciboDeAlumna(db, ana, c.saleId))!.snapshot!.fecha).toBe('2026-11-30');
    expect((await recibosDeAlumna(db, ana, at('2026-12-01', '00:11')))[0].fecha).toBe('2026-11-30');
  });
  it('rehecho para otra alumna: a ella el viejo le sale cancelado y sin datos, y en la lista anulado', async () => {
    const v = await pagadaEnLinea(ana);
    const nueva = await rehacerPara(v.saleId, bea);
    expect(await reciboDeAlumna(db, ana, v.saleId)).toEqual({ saleId: v.saleId, estado: 'cancelado', snapshot: null, sustituidoPor: null, devoluciones: [], devolucionesEmitido: [], emitido: expect.any(Date), vigenciaDias: null, clases: null, reemplazaA: null });
    expect((await recibosDeAlumna(db, ana, min(20))).map((r) => [r.saleId, r.estado, r.quedanClases])).toEqual([[v.saleId, 'anulado', null]]);
    // La venta nueva es de la otra alumna: a ella le sale y a la primera no.
    expect(await reciboDeAlumna(db, ana, nueva.saleId)).toBeNull();
    expect((await recibosDeAlumna(db, bea, min(20))).map((r) => r.saleId)).toEqual([nueva.saleId]);
  });
  it('las cortesías y las ventas de $0 no salen en la lista ni mandan correo', async () => {
    const deBea = await pagadaEnLinea(bea);
    const [r] = await db.select({ id: receipt.id }).from(receipt).where(eq(receipt.saleId, deBea.saleId));
    // El de Bea ya salió: aquí solo cuenta el de $0.
    await db.update(receipt).set({ emailedAt: NOW, emailAttempts: 1 }).where(eq(receipt.id, r.id));
    await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', cortesia: true, now: NOW });
    await enLineaEnCero(ana, r.id);
    expect(await recibosDeAlumna(db, ana, min(5))).toEqual([]);
    const enviar = vi.fn(async () => {});
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
    expect(enviar).not.toHaveBeenCalled();
  });
});

/*
 * Tu cuenta (revisión de T5, B4): la entrada «Pagos y recibos» con «Cobrar en línea» apagado sale si tiene algún renglón en
 * línea. `tieneRecibosEnLinea` dice lo mismo que la lista entera, sin armarla en el caso de siempre.
 */
describe('tieneRecibosEnLinea (la misma regla que la lista)', () => {
  /** Lo que dice, y que es lo mismo que la lista. */
  async function tiene(studentId: string, now: Date): Promise<boolean> {
    const si = await tieneRecibosEnLinea(db, studentId, now);
    expect(si, 'igual que la lista').toBe((await recibosDeAlumna(db, studentId, now)).some((r) => r.canal === 'en_linea'));
    return si;
  }
  it('sin compras, o solo de caja, o una cortesía: no', async () => {
    expect(await tiene(ana, NOW)).toBe(false);
    await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', cortesia: true, now: NOW });
    expect(await tiene(ana, min(5))).toBe(false);
  });
  it('una compra en línea con recibo: sí; la de otra alumna no cuenta', async () => {
    await pagadaEnLinea(bea);
    expect(await tiene(ana, min(5))).toBe(false);
    await pagadaEnLinea(ana);
    expect(await tiene(ana, min(5))).toBe(true);
  });
  it('rehecha en caja para ella misma: no (sale la nueva, de caja); rehecha para otra alumna: sí (le sale anulada)', async () => {
    const v = await pagadaEnLinea(ana);
    await rehacerPara(v.saleId, ana);
    expect(await tiene(ana, min(20))).toBe(false);
    const w = await pagadaEnLinea(bea);
    await rehacerPara(w.saleId, ana);
    expect(await tiene(bea, min(20))).toBe(true);
  });
  it('confirmándose: sí mientras dura; a las 25 horas, no', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_t' } });
    await db.update(payment).set({ status: 'vencido', gatewayState: 'en_proceso', checkedAt: min(10) }).where(eq(payment.id, c.paymentId));
    expect(await tiene(ana, min(30))).toBe(true);
    expect(await tiene(ana, min(25 * 60))).toBe(true); // el borde exacto: la lista lo incluye (`>` estricto), así que esto también
    expect(await tiene(ana, min(25 * 60 + 1))).toBe(false);
    expect(await tiene(ana, min(26 * 60))).toBe(false);
  });
  it('cerrada sin nada en el aire: no', async () => {
    await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_n' } });
    expect(await tiene(ana, min(30))).toBe(false);
  });
  it('cancelada y cobrada de más, sin otra compra: sí, también días después', async () => {
    const a = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: NOW, status: 'cancelada', pendiente: { referencia: 'ch_dm' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: a.paymentId, excess: true, now: min(20) });
    expect(await tiene(ana, min(30))).toBe(true);
    expect(await tiene(ana, min(3 * 24 * 60))).toBe(true);
  });
});

describe('mandarRecibosPendientes (spec 3b, §8)', () => {
  it('lo manda una vez, a su correo, con su liga y su clave', async () => {
    const v = await pagadaEnLinea(ana);
    const enviar = vi.fn(async () => {});
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar })).toEqual({ mandados: 1, fallidos: 0 });
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ to: `${ana}@prueba.mx`, text: expect.stringContaining(`/cuenta/pagos/${v.saleId}`), idempotencyKey: expect.stringMatching(/^recibo:/) }),
    );
    expect(await mandarRecibosPendientes(db, min(2), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
  });
  // Revisión de T7: el día de la foto es el del cobro (`paid_at`) y el aviso puede llegar al día siguiente: la hora que llega
  // a la pieza es la del cobro, no la del aviso (si no, diría «1 dic, 12:10 AM» con fecha del 30 nov).
  it('un cobro de las 23:50 avisado a las 00:10: la hora que llega es la del cobro; y dice si se entregó', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: at('2026-11-30', '23:45') });
    expect(await pagarCompraDePrueba(db, c, at('2026-11-30', '23:50'), at('2026-12-01', '00:10'))).toMatchObject({ result: 'aplicado' });
    const r = await reciboDeAlumna(db, ana, c.saleId);
    expect(r?.snapshot?.fecha).toBe('2026-11-30');
    expect(r?.emitido).toEqual(at('2026-11-30', '23:50'));
    const visto = vi.fn(armar);
    expect(await mandarRecibosPendientes(db, at('2026-12-01', '00:11'), { armar: visto, enviar: vi.fn(async () => {}) })).toEqual({ mandados: 1, fallidos: 0 });
    expect(visto).toHaveBeenCalledWith(expect.objectContaining({ emitido: at('2026-11-30', '23:50'), entregado: true, clases: 12, vigenciaDias: 30 }));
  });
  it('sin entregar (la muestra de quien ya tomó una): el correo llega con `entregado: false`', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, min(-60));
    const c = await compraDePrueba(db, { studentId: ana, typeKey: 'muestra', now: NOW });
    expect(await pagarCompraDePrueba(db, c, NOW)).toMatchObject({ result: 'aplicado' });
    const visto = vi.fn(armar);
    await mandarRecibosPendientes(db, min(1), { armar: visto, enviar: vi.fn(async () => {}) });
    expect(visto).toHaveBeenCalledWith(expect.objectContaining({ entregado: false }));
  });
  it('las ventas de caja no mandan correo', async () => {
    // Con su recibo: la venta de caja sí lo tiene, y aun así no sale por correo.
    await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar: vi.fn() })).toEqual({ mandados: 0, fallidos: 0 });
  });
  it('si falla, se reintenta a los 30 min, a las 3 h y a las 12 h; después ya no (caso 31)', async () => {
    await pagadaEnLinea(ana);
    const enviar = vi.fn(async () => {
      throw new Error('caído');
    });
    const callar = vi.spyOn(console, 'error').mockImplementation(() => {});
    let t = min(1);
    expect(await mandarRecibosPendientes(db, t, { armar, enviar })).toEqual({ mandados: 0, fallidos: 1 });
    for (const espera of ESPERAS_CORREO_MIN) {
      t = new Date(t.getTime() + espera * 60_000);
      expect(await mandarRecibosPendientes(db, new Date(t.getTime() - 1), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
      expect(await mandarRecibosPendientes(db, t, { armar, enviar })).toEqual({ mandados: 0, fallidos: 1 });
    }
    expect(await mandarRecibosPendientes(db, new Date(t.getTime() + 86_400_000), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
    expect(enviar).toHaveBeenCalledTimes(4);
    callar.mockRestore();
  });
  it('el correo sale con la transacción cerrada; si la vuelta muere a medio envío, el recibo vuelve solo al acabar su apartado', async () => {
    await pagadaEnLinea(ana);
    const colgado = vi.fn<(m: EmailMessage) => Promise<void>>(() => new Promise(() => {}));
    void mandarRecibosPendientes(db, min(1), { armar, enviar: colgado });
    await vi.waitFor(() => expect(colgado).toHaveBeenCalledTimes(1));
    // Con PGlite, una transacción abierta trabaría estas consultas: la base sigue libre mientras se manda.
    const [r] = await db.select({ intentos: receipt.emailAttempts, siguiente: receipt.emailNextTryAt, mandado: receipt.emailedAt }).from(receipt);
    expect(r).toEqual({ intentos: 1, siguiente: min(1 + APARTADO_CORREO_MIN), mandado: null });
    const enviar = vi.fn(async () => {});
    // Apartado: otra vuelta no lo toma antes de tiempo.
    expect(await mandarRecibosPendientes(db, min(APARTADO_CORREO_MIN), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
    expect(await mandarRecibosPendientes(db, min(1 + APARTADO_CORREO_MIN), { armar, enviar })).toEqual({ mandados: 1, fallidos: 0 });
    // La misma clave: si el primero sí salió, Resend no lo repite.
    expect(enviar).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: colgado.mock.calls[0][0].idempotencyKey }));
  });
  it('al fallar, el registro lleva el código HTTP de Resend, sin el cuerpo ni el correo de la alumna', async () => {
    await pagadaEnLinea(ana);
    const callar = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Con el driver de verdad y un `fetch` falso: si cambia el texto del error de `resendDriver`, esta prueba falla.
    const fetchFalso = vi.fn(async () => new Response(JSON.stringify({ statusCode: 422, name: 'validation_error', message: `${ana}@prueba.mx no es válido` }), { status: 422 }));
    const driver = resendDriver('re_prueba', 'LUMA <recibos@ejemplo.test>', fetchFalso as unknown as typeof fetch);
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar: (m) => driver.send(m) })).toEqual({ mandados: 0, fallidos: 1 });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const registro = callar.mock.calls.map((a) => a.join(' ')).join('\n');
    expect(registro).toContain('HTTP 422');
    expect(registro).not.toContain('prueba.mx');
    expect(registro).not.toContain('válido');
    callar.mockRestore();
  });
  it('el apartado y las horas que se anotan van con la hora de la vuelta: un envío que tarda no deja atrás al recibo siguiente', async () => {
    const a = await pagadaEnLinea(ana, NOW);
    const b = await pagadaEnLinea(bea, min(1));
    const filaDe = async (saleId: string) =>
      (await db.select({ siguiente: receipt.emailNextTryAt, mandado: receipt.emailedAt }).from(receipt).where(and(eq(receipt.saleId, saleId), eq(receipt.kind, 'pago'))))[0];
    const callar = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      let apartadoDeB: Date | null = null;
      const enviar = vi.fn(async (m: EmailMessage) => {
        if (m.to === `${ana}@prueba.mx`) {
          vi.setSystemTime(Date.now() + 4 * 60_000 + 30_000); // el primero tarda 4 min y medio
          return;
        }
        apartadoDeB = (await filaDe(b.saleId)).siguiente;
        throw new Error('caído');
      });
      expect(await mandarRecibosPendientes(db, min(2), { armar, enviar })).toEqual({ mandados: 1, fallidos: 1 });
      // Minutos enteros: 4 min y medio cuentan 4.
      expect(await filaDe(a.saleId)).toEqual({ siguiente: null, mandado: min(6) });
      expect(apartadoDeB).toEqual(min(6 + APARTADO_CORREO_MIN));
      expect(await filaDe(b.saleId)).toEqual({ siguiente: min(6 + ESPERAS_CORREO_MIN[0]), mandado: null });
    } finally {
      vi.useRealTimers();
      callar.mockRestore();
    }
  });
  it('«ya se mandó» del proveedor cuenta como mandado', async () => {
    await pagadaEnLinea(ana);
    const enviar = vi.fn(async () => {
      throw new AlreadySentError();
    });
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar })).toEqual({ mandados: 1, fallidos: 0 });
    expect(await mandarRecibosPendientes(db, min(2), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
  });
});
