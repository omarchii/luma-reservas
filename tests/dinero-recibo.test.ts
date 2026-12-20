import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { folioCounter, packageType, receipt, refund, setting, student } from '@/db/schema';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { siguienteFolioTx } from '@/lib/dinero/folios';
import { cancelarReciboTx, emitirReciboDevolucionTx, emitirReciboPagoTx, leerRecibo, reciboVigente } from '@/lib/dinero/recibo';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY } from '@/lib/dinero/reglas';
import { fullAddress } from '@/lib/settings/address';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { pagoEnLineaPagadoDePrueba, ventaAbiertaDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-11-23', '10:00');
const DIRECCION = fullAddress(SEED_SETTINGS.direccion);
const MIXTA = [
  { method: 'efectivo' as const, amountCents: 100000 },
  { method: 'terminal' as const, amountCents: 110000 },
];
const sinTarjeta = { marca: null, ultimos4: null, cartera: null, meses: null };

let db: Db;
let ana: string;
let gerencia: string;

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'López' }).where(eq(student.id, ana));
  gerencia = (await makeEquipo(db, 'duena')).id;
});

const guardarReglas = (value: Record<string, unknown>) => db.insert(setting).values({ key: REGLAS_DINERO_KEY, value });
const fila = async (id: string) => (await db.select().from(receipt).where(eq(receipt.id, id)))[0];
const folio = (kind: 'pago' | 'devolucion', reglas = DEFAULT_REGLAS_DINERO) => db.transaction((tx) => siguienteFolioTx(tx, kind, reglas));
const emitir = (saleId: string, now = NOW) => db.transaction((tx) => emitirReciboPagoTx(tx, saleId, now));
const devolverEnCaja = async (saleId: string, amountCents: number, cuando = NOW) =>
  (
    await db
      .insert(refund)
      .values({
        saleId, saleLineId: null, paymentId: null, method: 'efectivo', amountCents, status: 'hecho', provider: null, providerRef: null,
        classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: 'Se lo devolvimos en caja', createdBy: gerencia, createdAt: cuando, doneAt: cuando,
      })
      .returning({ id: refund.id })
  )[0].id;

describe('folios (spec §10; carrera 16)', () => {
  it('cada tipo con su prefijo y su cuenta, desde el 1 y sin huecos', async () => {
    const r = await db.transaction(async (tx) => [
      await siguienteFolioTx(tx, 'pago', DEFAULT_REGLAS_DINERO),
      await siguienteFolioTx(tx, 'pago', DEFAULT_REGLAS_DINERO),
      await siguienteFolioTx(tx, 'devolucion', DEFAULT_REGLAS_DINERO),
    ]);
    expect(r).toEqual([
      { prefix: 'L-', number: 1, folio: 'L-0001' },
      { prefix: 'L-', number: 2, folio: 'L-0002' },
      { prefix: 'D-', number: 1, folio: 'D-0001' },
    ]);
    const contadores = await db.select({ kind: folioCounter.kind, n: folioCounter.nextNumber }).from(folioCounter).orderBy(folioCounter.kind);
    expect(contadores).toEqual([{ kind: 'devolucion', n: 2 }, { kind: 'pago', n: 3 }]);
  });

  it('si la transacción se deshace, su número no se gasta', async () => {
    await expect(
      db.transaction(async (tx) => {
        await siguienteFolioTx(tx, 'pago', DEFAULT_REGLAS_DINERO);
        throw new Error('se cayó');
      }),
    ).rejects.toThrow('se cayó');
    expect((await folio('pago')).folio).toBe('L-0001');
  });

  it('el prefijo es el del ajuste de ese momento; el número sigue', async () => {
    await folio('pago');
    const otras = { ...DEFAULT_REGLAS_DINERO, recibo: { ...DEFAULT_REGLAS_DINERO.recibo, prefijoPagos: 'LU-' } };
    expect(await folio('pago', otras)).toEqual({ prefix: 'LU-', number: 2, folio: 'LU-0002' });
  });
});

describe('el recibo de un pago (spec §10)', () => {
  it('una venta de caja pagada: folio L-, la copia de lo que dijo y el recibo vigente', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', pagos: MIXTA, por: gerencia, now: NOW });
    const r = await emitir(v.saleId);
    expect(r?.folio).toBe('L-0001');
    const row = await fila(r!.receiptId);
    expect(row).toMatchObject({ kind: 'pago', prefix: 'L-', number: 1, saleId: v.saleId, refundId: null, status: 'vigente', replacedBy: null });
    expect(row.issuedAt.getTime()).toBe(NOW.getTime());
    expect(leerRecibo(row.snapshot)).toEqual({
      v: 1,
      tipo: 'pago',
      folio: 'L-0001',
      fecha: '2026-11-23',
      estudio: { nombre: 'LÜMA Pilates', direccion: DIRECCION, razonSocial: null, rfc: null },
      cliente: 'Ana López',
      renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: false }],
      pagos: [
        { forma: 'efectivo', montoCents: 100000, ...sinTarjeta },
        { forma: 'terminal', montoCents: 110000, ...sinTarjeta },
      ],
      iva: { modo: 'incluido', tasa: 16, baseCents: 181034, ivaCents: 28966 },
      totalCents: 210000,
    });
    expect(await reciboVigente(db, { saleId: v.saleId })).toEqual({ receiptId: r!.receiptId, folio: 'L-0001' });
  });

  it('la fecha es el día de Cancún del cobro, no el de la emisión: cobrado a las 23:50 y emitido a las 00:10 (regla 6; revisión del dinero, 4)', async () => {
    const noche = at('2026-11-22', '23:50');
    const madrugada = at('2026-11-23', '00:10');
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', now: noche });
    const r = await emitir(v.saleId, madrugada);
    const row = await fila(r!.receiptId);
    expect(leerRecibo(row.snapshot).fecha).toBe('2026-11-22');
    expect(row.issuedAt.getTime()).toBe(madrugada.getTime());
  });

  it('el IVA, la razón social y el RFC salen del ajuste del momento; la dirección, de la guardada', async () => {
    await guardarReglas({ iva: { modo: 'desglosado', tasa: 16 }, recibo: { razonSocial: 'Lüma Pilates S. de R.L.', rfc: 'lpi201231ab1' } });
    await db.insert(setting).values({ key: 'direccion', value: { direccion: 'Calle 1, Local 2', cp: '77500', ciudad: 'Cancún', estado: 'Quintana Roo', enlaceMapa: 'https://maps.app.goo.gl/abc' } });
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', now: NOW });
    const s = leerRecibo((await fila((await emitir(v.saleId))!.receiptId)).snapshot);
    expect(s.estudio).toEqual({ nombre: 'LÜMA Pilates', direccion: 'Calle 1, Local 2, CP 77500, Cancún, Quintana Roo', razonSocial: 'Lüma Pilates S. de R.L.', rfc: 'LPI201231AB1' });
    expect(s.iva).toEqual({ modo: 'desglosado', tasa: 16, baseCents: 51724, ivaCents: 8276 });
  });

  it('sin mostrar el IVA, la base y el IVA van vacíos', async () => {
    await guardarReglas({ iva: { modo: 'no_mostrar', tasa: 16 } });
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', now: NOW });
    expect(leerRecibo((await fila((await emitir(v.saleId))!.receiptId)).snapshot).iva).toEqual({ modo: 'no_mostrar', tasa: 16, baseCents: null, ivaCents: null });
  });

  it('una cortesía no lleva recibo ni gasta folio', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', cortesia: true, now: NOW });
    expect(await emitir(v.saleId)).toBeNull();
    expect(await db.select().from(receipt)).toEqual([]);
    expect((await folio('pago')).number).toBe(1);
  });

  it('una venta que no está pagada no lleva recibo, y una ya con recibo no lleva otro (errores del programa); ninguno gasta folio', async () => {
    const abierta = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW });
    await expect(emitir(abierta.saleId)).rejects.toThrow(/no está pagada/);
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    expect(v.recibo?.folio).toBe('L-0001');
    await expect(emitir(v.saleId)).rejects.toThrow(/ya tiene su recibo/);
    expect((await folio('pago')).number).toBe(2);
  });

  it('lo que dijo el recibo no cambia aunque después cambien el precio, el nombre del paquete o los ajustes', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', pagos: MIXTA, now: NOW });
    const r = await emitir(v.saleId);
    const antes = leerRecibo((await fila(r!.receiptId)).snapshot);
    await db.update(packageType).set({ priceCents: 999900, name: 'Otro nombre' }).where(eq(packageType.key, '12'));
    await guardarReglas({ iva: { modo: 'no_mostrar', tasa: 8 }, recibo: { nombre: 'Otro estudio' } });
    expect(leerRecibo((await fila(r!.receiptId)).snapshot)).toEqual(antes);
  });

  it('en línea: marca, últimos 4, cartera y meses (nunca el número); el pago de más no sale en el recibo', async () => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: 'ref-1' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, detail: { marca: 'visa', ultimos4: '4242', cartera: 'apple_pay', meses: 3, numero: '4242424242424242' }, now: NOW });
    const r = await emitir(v.saleId);
    const s = leerRecibo((await fila(r!.receiptId)).snapshot);
    expect(s.pagos).toEqual([{ forma: 'en_linea', montoCents: 210000, marca: 'visa', ultimos4: '4242', cartera: 'apple_pay', meses: 3 }]);
    expect(JSON.stringify(s)).not.toContain('4242424242424242');
  });
});

describe('el comprobante de una devolución (spec §10)', () => {
  it('un reembolso hecho en caja: folio D-, de qué recibo sale, su forma, los renglones de la venta y el IVA de lo devuelto', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', pagos: MIXTA, conRecibo: true, now: NOW });
    const refundId = await devolverEnCaja(v.saleId, 60000);
    const d = await db.transaction((tx) => emitirReciboDevolucionTx(tx, refundId, NOW));
    expect(d.folio).toBe('D-0001');
    expect(await fila(d.receiptId)).toMatchObject({ kind: 'devolucion', prefix: 'D-', number: 1, saleId: v.saleId, refundId, status: 'vigente' });
    expect(leerRecibo((await fila(d.receiptId)).snapshot)).toEqual({
      v: 1,
      tipo: 'devolucion',
      folio: 'D-0001',
      fecha: '2026-11-23',
      estudio: { nombre: 'LÜMA Pilates', direccion: DIRECCION, razonSocial: null, rfc: null },
      cliente: 'Ana López',
      renglones: [{ nombre: '12 clases', listaCents: 210000, descuentoCents: 0, totalCents: 210000, cortesia: false }],
      pagos: [{ forma: 'efectivo', montoCents: 60000, ...sinTarjeta }],
      iva: { modo: 'incluido', tasa: 16, baseCents: 51724, ivaCents: 8276 },
      totalCents: 60000,
      devuelveDe: 'L-0001',
    });
    expect(await reciboVigente(db, { refundId })).toEqual({ receiptId: d.receiptId, folio: 'D-0001' });
  });

  it('a la tarjeta, solo cuando queda hecho, con la marca y los últimos 4 del pago; sin recibo de pago, `devuelveDe` va vacío', async () => {
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '3', minutos: 30, now: NOW, pendiente: { referencia: 'ref-1' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: v.paymentId!, detail: { marca: 'mastercard', ultimos4: '5100' }, now: NOW });
    const [r] = await db
      .insert(refund)
      .values({
        saleId: v.saleId, saleLineId: null, paymentId: v.paymentId, method: 'pasarela', amountCents: 60000, status: 'pendiente', provider: 'simulado',
        providerRef: null, classesEffect: 'dejar', classesRemoved: 0, retryOf: null, note: 'Se lo devolvemos a su tarjeta', createdBy: gerencia, createdAt: NOW,
      })
      .returning({ id: refund.id });
    await expect(db.transaction((tx) => emitirReciboDevolucionTx(tx, r.id, NOW))).rejects.toThrow(/no está hecho/);
    await db.update(refund).set({ status: 'hecho', providerRef: 're-1', doneAt: NOW }).where(eq(refund.id, r.id));
    const d = await db.transaction((tx) => emitirReciboDevolucionTx(tx, r.id, NOW));
    const s = leerRecibo((await fila(d.receiptId)).snapshot);
    expect(s.pagos).toEqual([{ forma: 'pasarela', montoCents: 60000, marca: 'mastercard', ultimos4: '5100', cartera: null, meses: null }]);
    expect(s.tipo === 'devolucion' && s.devuelveDe).toBeNull();
    await expect(db.transaction((tx) => emitirReciboDevolucionTx(tx, r.id, NOW))).rejects.toThrow(/ya tiene su comprobante/);
  });

  it('el «D-» lleva el día de Cancún en que se devolvió, aunque se emita pasada la medianoche (revisión del dinero, 4)', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    const refundId = await devolverEnCaja(v.saleId, 60000, at('2026-11-23', '23:50'));
    const madrugada = at('2026-11-24', '00:10');
    const d = await db.transaction((tx) => emitirReciboDevolucionTx(tx, refundId, madrugada));
    const row = await fila(d.receiptId);
    expect(leerRecibo(row.snapshot).fecha).toBe('2026-11-23');
    expect(row.issuedAt.getTime()).toBe(madrugada.getTime());
  });
});

describe('cancelar un recibo (spec §10, «Correcciones»)', () => {
  it('vigente → cancelado; otra vez no hace nada; ya no es el vigente de su venta', async () => {
    const v = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    await db.transaction((tx) => cancelarReciboTx(tx, v.recibo!.receiptId));
    await db.transaction((tx) => cancelarReciboTx(tx, v.recibo!.receiptId));
    expect((await fila(v.recibo!.receiptId)).status).toBe('cancelado');
    expect(await reciboVigente(db, { saleId: v.saleId })).toBeNull();
  });

  it('uno sustituido no se cancela (se cancela el que lo sustituye); uno que no existe es un error del programa', async () => {
    const a = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    const b = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: 'muestra', conRecibo: true, now: NOW });
    await db.update(receipt).set({ status: 'sustituido', replacedBy: b.recibo!.receiptId }).where(eq(receipt.id, a.recibo!.receiptId));
    await expect(db.transaction((tx) => cancelarReciboTx(tx, a.recibo!.receiptId))).rejects.toThrow(/ya se sustituyó/);
    await expect(db.transaction((tx) => cancelarReciboTx(tx, '00000000-0000-4000-8000-000000000000'))).rejects.toThrow(/No existe el recibo/);
  });
});
