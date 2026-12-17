import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, cashMovement, creditMovement, packageType, payment, receipt, sale, saleLine, student, studentPackage } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import * as ventas from '@/lib/equipo/ventas';
import { PAGOS_NO_SUMAN, PAGOS_REPETIDOS, PRECIO_CAMBIO, VENTA_REPETIDA, pagoSchema, sinElCobro } from '@/lib/equipo/ventas';
import { createTestDb } from './helpers/db';
import { ConLoGuardadoError } from '@/lib/errors';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { grantPackage } from '@/lib/booking/packages';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

const NOW = at('2026-11-23', '10:00');

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
// Red general (como en `equipo-reservas.test.ts`): todo mensaje que sale de vender se revisa, salvo «No tienes permiso…».
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const venderPaquete = red(ventas.venderPaquete);
const darDeAltaConPaquete = red(ventas.darDeAltaConPaquete);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(0));
/** Todo en una sola forma de pago, por el precio que enseñó la pantalla. */
const en = (method: 'efectivo' | 'tarjeta' | 'transferencia', cents: number) => ({ cortesia: false as const, precioVisto: cents, pagos: [{ method, amountCents: cents }] });
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.update(student).set({ lastName: 'Pérez' }).where(eq(student.id, ana));
});

describe('vender un paquete', () => {
  it('Recepción vende 12 clases en efectivo: el paquete, su venta pagada con su renglón y su pago, el cobro de caja, el recibo, la hora del servicio y la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ventaId = randomUUID();
    const r = await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW);
    expect(r).toMatchObject({ ventaId, studentId: ana, totalCents: 210000, cortesia: false, pagos: [{ method: 'efectivo', amountCents: 210000 }], name: '12 clases', classes: 12 });
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, r.packageId));
    // Lo que da una venta de caja nueva es `venta` (decisión 6 del plan del 3a); las copiadas del 2 conservan `recepcion`.
    expect(p).toMatchObject({ origin: 'venta', createdBy: recepcion.id });
    expect(await db.select().from(sale)).toMatchObject([
      { id: ventaId, studentId: ana, channel: 'caja', status: 'pagada', listTotalCents: 210000, discountCents: 0, totalCents: 210000, cortesia: false, createdBy: recepcion.id, createdAt: NOW, paidAt: NOW, expiresAt: null },
    ]);
    expect(await db.select().from(saleLine)).toMatchObject([
      { saleId: ventaId, position: 1, kind: 'paquete', packageId: r.packageId, name: '12 clases', classes: 12, validityDays: 30, isTrial: false, listPriceCents: 210000, discountCents: 0, totalCents: 210000, cortesia: false, deliveryIssue: null },
    ]);
    const pagos = await db.select().from(payment);
    expect(pagos).toMatchObject([{ saleId: ventaId, method: 'efectivo', amountCents: 210000, status: 'pagado', provider: null, registeredBy: recepcion.id, createdAt: NOW, paidAt: NOW }]);
    expect(await db.select().from(cashMovement)).toMatchObject([{ kind: 'cobro', method: 'efectivo', amountCents: 210000, paymentId: pagos[0].id, saleId: ventaId, cutId: null, createdBy: recepcion.id }]);
    expect(await db.select().from(receipt)).toMatchObject([{ kind: 'pago', saleId: ventaId, prefix: 'L-', number: 1, status: 'vigente' }]);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'alumna.vender', entity: 'alumna', entityId: ana, summary: 'Le vendió 12 clases a Ana Pérez · $2,100 en efectivo' });
    // «Lo último» del Inicio lo enseña sin el cobro (el dinero no entra en el Inicio).
    expect(sinElCobro(a.summary)).toBe('Le vendió 12 clases a Ana Pérez');
  });
  it('sinElCobro: el pago mixto se va entero; una cortesía y un nombre con « · » no se cortan', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await db.update(packageType).set({ name: 'Muestra · verano' }).where(eq(packageType.key, 'muestra'));
    const pagos = { cortesia: false as const, precioVisto: 15000, pagos: [{ method: 'efectivo' as const, amountCents: 5000 }, { method: 'tarjeta' as const, amountCents: 10000 }] };
    await venderPaquete(db, gerencia, { studentId: ana, ventaId: randomUUID(), typeKey: 'muestra', vio: await vioDe(db, 'muestra'), pago: pagos }, NOW);
    const bea = await makeStudent(db, 'Bea');
    await venderPaquete(db, gerencia, { studentId: bea, ventaId: randomUUID(), typeKey: 'muestra', vio: await vioDe(db, 'muestra'), pago: { cortesia: true } }, NOW);
    const textos = (await db.select().from(auditLog)).map((x) => x.summary).sort();
    expect(textos).toEqual(['Le dio Muestra · verano de cortesía a Bea', 'Le vendió Muestra · verano a Ana Pérez · $150: $50 en efectivo y $100 con tarjeta']);
    expect(textos.map(sinElCobro)).toEqual(['Le dio Muestra · verano de cortesía a Bea', 'Le vendió Muestra · verano a Ana Pérez']);
  });
  it('pago mixto: efectivo y tarjeta, una línea por forma', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const pago = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'tarjeta' as const, amountCents: 110000 }] };
    const r = await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago }, NOW);
    expect(r.totalCents).toBe(210000);
    expect((await db.select().from(payment)).map((x) => [x.method, x.amountCents]).sort()).toEqual([['efectivo', 100000], ['terminal', 110000]]);
    expect((await db.select().from(cashMovement)).map((m) => [m.kind, m.method, m.amountCents]).sort()).toEqual([['cobro', 'efectivo', 100000], ['cobro', 'terminal', 110000]]);
    expect((await db.select().from(auditLog))[0].summary).toBe('Le vendió 12 clases a Ana Pérez · $2,100: $1,000 en efectivo y $1,100 con tarjeta');
  });
  it('si los pagos no suman el precio o repiten forma, no guarda nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const corto = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'tarjeta' as const, amountCents: 100000 }] };
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: corto }, NOW)).rejects.toThrow(PAGOS_NO_SUMAN);
    const repetido = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'efectivo' as const, amountCents: 110000 }] };
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: repetido }, NOW)).rejects.toThrow(PAGOS_REPETIDOS);
    expect(pagoSchema.safeParse(repetido).success).toBe(false);
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect(await db.select().from(sale)).toEqual([]);
  });
  it('si el precio cambió mientras se cobraba, no guarda nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('tarjeta', 200000) }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await db.select().from(studentPackage)).toEqual([]);
  });
  it('cortesía: solo con su permiso, a $0, sin pagos y con el precio de lista', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: { cortesia: true } }, NOW)).rejects.toThrow(SIN_PERMISO);
    const gerencia = await makeEquipo(db, 'duena');
    const r = await venderPaquete(db, gerencia, { studentId: ana, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: { cortesia: true } }, NOW);
    expect(r).toMatchObject({ totalCents: 0, cortesia: true, pagos: [] });
    expect(await db.select().from(sale)).toMatchObject([{ status: 'pagada', totalCents: 0, listTotalCents: 60000, discountCents: 60000, cortesia: true }]);
    expect(await db.select().from(saleLine)).toMatchObject([{ cortesia: true, listPriceCents: 60000, discountCents: 60000, totalCents: 0 }]);
    expect(await db.select().from(payment)).toEqual([]);
    expect(await db.select().from(cashMovement)).toEqual([]);
    expect(await db.select().from(receipt)).toEqual([]); // la cortesía no lleva recibo (spec del dinero, §10)
    expect((await db.select().from(auditLog))[0].summary).toBe('Le dio 3 clases de cortesía a Ana Pérez');
  });
  it('el doble envío con el mismo `ventaId`: una sola venta y un solo paquete', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const input = { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) };
    const [x, y] = await Promise.all([venderPaquete(db, recepcion, input, NOW), venderPaquete(db, recepcion, input, NOW)]);
    expect(y).toEqual(x);
    const z = await venderPaquete(db, recepcion, input, NOW);
    expect(z).toEqual(x);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await db.select().from(sale)).toHaveLength(1);
    expect(await db.select().from(payment)).toHaveLength(1);
  });
  it('«tarjeta» de la pantalla se guarda como terminal; el mismo envío con tarjeta devuelve la misma venta, con «tarjeta»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const input = { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('tarjeta', 210000) };
    const primera = await venderPaquete(db, recepcion, input, NOW);
    expect((await db.select().from(payment)).map((p) => p.method)).toEqual(['terminal']);
    expect(await venderPaquete(db, recepcion, input, NOW)).toEqual(primera);
    expect(primera.pagos).toEqual([{ method: 'tarjeta', amountCents: 210000 }]);
    expect(await db.select().from(payment)).toHaveLength(1);
  });
  it('los mismos pagos en otro orden son el mismo envío: devuelve la misma venta, igual', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ventaId = randomUUID();
    const efectivo = { method: 'efectivo' as const, amountCents: 100000 };
    const tarjeta = { method: 'tarjeta' as const, amountCents: 110000 };
    const x = await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false, precioVisto: 210000, pagos: [tarjeta, efectivo] } }, NOW);
    const y = await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false, precioVisto: 210000, pagos: [efectivo, tarjeta] } }, NOW);
    expect(y).toEqual(x);
    expect(await db.select().from(sale)).toHaveLength(1);
    expect(await db.select().from(payment)).toHaveLength(2);
  });
  it('el mismo `ventaId` con la cortesía cambiada: VENTA_REPETIDA, en los dos sentidos', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    const regalo = randomUUID();
    await venderPaquete(db, gerencia, { studentId: ana, ventaId: regalo, typeKey: '3', vio: await vioDe(db, '3'), pago: { cortesia: true } }, NOW);
    await expect(venderPaquete(db, gerencia, { studentId: ana, ventaId: regalo, typeKey: '3', vio: await vioDe(db, '3'), pago: en('efectivo', 60000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    const pagada = randomUUID();
    await venderPaquete(db, gerencia, { studentId: ana, ventaId: pagada, typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW);
    await expect(venderPaquete(db, gerencia, { studentId: ana, ventaId: pagada, typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: true } }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    expect(await db.select().from(sale)).toHaveLength(2);
    expect(await db.select().from(studentPackage)).toHaveLength(2);
  });
  it('sin pasar por el esquema: montos con centavos partidos, negativos o en cero no se guardan aunque sumen el precio', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const conPagos = async (pagos: { method: 'efectivo' | 'tarjeta' | 'transferencia'; amountCents: number }[]) =>
      venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false, precioVisto: 210000, pagos } }, NOW);
    await expect(conPagos([{ method: 'efectivo', amountCents: 100000.5 }, { method: 'tarjeta', amountCents: 109999.5 }])).rejects.toThrow(PAGOS_NO_SUMAN);
    await expect(conPagos([{ method: 'efectivo', amountCents: 220000 }, { method: 'tarjeta', amountCents: -10000 }])).rejects.toThrow(PAGOS_NO_SUMAN);
    await expect(conPagos([{ method: 'efectivo', amountCents: 210000 }, { method: 'tarjeta', amountCents: 0 }])).rejects.toThrow(PAGOS_NO_SUMAN);
    await expect(conPagos([])).rejects.toThrow(PAGOS_REPETIDOS);
    expect(await db.select().from(studentPackage)).toEqual([]);
    expect(await db.select().from(sale)).toEqual([]);
    expect(await db.select().from(payment)).toEqual([]);
  });
  it('el mismo `ventaId` con otro paquete, otros pagos u otra alumna: VENTA_REPETIDA, sin enseñar la que ya existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ventaId = randomUUID();
    await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW);
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '3', vio: await vioDe(db, '3'), pago: en('efectivo', 60000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    const mixto = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 10000 }, { method: 'tarjeta' as const, amountCents: 200000 }] };
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: mixto }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('tarjeta', 210000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    const bea = await makeStudent(db, 'Bea');
    await expect(venderPaquete(db, recepcion, { studentId: bea, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    expect(await db.select().from(sale)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
  });
  it('caso 15 del dinero: la misma alumna con otra forma de pago dice con qué forma quedó, sin vender otra ni cambiarla; otra alumna, nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ventaId = randomUUID();
    await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW);
    const otraForma = await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('tarjeta', 210000) }, NOW).catch((e: unknown) => e);
    expect(otraForma).toBeInstanceOf(ConLoGuardadoError);
    expect(otraForma).toMatchObject({ message: VENTA_REPETIDA, actual: { cortesia: false, totalCents: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] } });
    // Otro paquete u otra alumna: sin nada de la venta.
    const otroPaquete = await venderPaquete(db, recepcion, { studentId: ana, ventaId, typeKey: '3', vio: await vioDe(db, '3'), pago: en('efectivo', 60000) }, NOW).catch((e: unknown) => e);
    expect(otroPaquete).toMatchObject({ message: VENTA_REPETIDA });
    expect(otroPaquete).not.toBeInstanceOf(ConLoGuardadoError);
    const bea = await makeStudent(db, 'Bea');
    const deOtra = await venderPaquete(db, recepcion, { studentId: bea, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: en('tarjeta', 210000) }, NOW).catch((e: unknown) => e);
    expect(deOtra).toMatchObject({ message: VENTA_REPETIDA });
    expect(deOtra).not.toBeInstanceOf(ConLoGuardadoError);
    // Una sola venta, con su forma de antes.
    expect(await db.select().from(sale)).toHaveLength(1);
    expect((await db.select().from(payment)).map((p) => p.method)).toEqual(['efectivo']);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    // Repartida en dos pagos, o cortesía: también.
    const dos = randomUUID();
    const mixto = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 100000 }, { method: 'transferencia' as const, amountCents: 110000 }] };
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: dos, typeKey: '12', vio: await vioDe(db, '12'), pago: mixto }, NOW);
    expect(await venderPaquete(db, recepcion, { studentId: ana, ventaId: dos, typeKey: '12', vio: await vioDe(db, '12'), pago: en('tarjeta', 210000) }, NOW).catch((e: unknown) => e)).toMatchObject({
      actual: { pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'transferencia', amountCents: 110000 }] },
    });
  });
  it('sin «Vender un paquete» no vende; un paquete oculto no se vende; la clase muestra, una vez', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(venderPaquete(db, coach, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW)).rejects.toThrow(SIN_PERMISO);
    const recepcion = await makeEquipo(db, 'recepcion');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: en('efectivo', 60000) }, NOW)).rejects.toThrow('Ese paquete ya no se vende.');
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: 'muestra', vio: await vioDe(db, 'muestra'), pago: en('efectivo', 15000) }, NOW);
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: 'muestra', vio: await vioDe(db, 'muestra'), pago: en('efectivo', 15000) }, NOW)).rejects.toThrow('La clase muestra es una sola vez.');
    // La venta que no se hizo no deja venta, ni cobro, ni recibo, ni gasta folio.
    expect(await db.select().from(sale)).toHaveLength(1);
    expect(await db.select().from(cashMovement)).toHaveLength(1);
    await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) }, NOW);
    expect((await db.select().from(receipt)).map((x) => x.number).sort()).toEqual([1, 2]);
  });
  it('con uno vigente, el nuevo espera en fila', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: en('transferencia', 60000) }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, r.packageId));
    expect(p.followsId).not.toBeNull();
  });
});

describe('alumna nueva con paquete', () => {
  it('alta y venta juntas; si la venta falla, tampoco queda la alumna; el doble envío no crea otra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const datos = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' });
    await expect(darDeAltaConPaquete(db, recepcion, { datos, paquete: { ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 1) } }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    const paquete = { ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) };
    const r = await darDeAltaConPaquete(db, recepcion, { datos, paquete }, NOW);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.studentId, r.studentId))).toHaveLength(1);
    // La misma venta otra vez: devuelve la de antes, no dice «Ese correo ya es de otra alumna.».
    expect((await darDeAltaConPaquete(db, recepcion, { datos, paquete }, NOW)).studentId).toBe(r.studentId);
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toHaveLength(1);
    expect(await db.select().from(sale)).toHaveLength(1);
    // El mismo `ventaId` con otro correo u otro paquete no devuelve la venta de Lucía.
    const otra = datosSchema.parse({ name: 'Marta', lastName: 'Ruiz', phone: '9981115539', email: 'marta@correo.mx' });
    await expect(darDeAltaConPaquete(db, recepcion, { datos: otra, paquete }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    await expect(darDeAltaConPaquete(db, recepcion, { datos, paquete: { ...paquete, typeKey: '3', vio: await vioDe(db, '3'), pago: en('efectivo', 60000) } }, NOW)).rejects.toThrow(VENTA_REPETIDA);
    expect(await db.select().from(student).where(eq(student.email, 'marta@correo.mx'))).toEqual([]);
    expect(await db.select().from(sale)).toHaveLength(1);
  });
  it('sin «Vender un paquete» (o «Cortesía») no devuelve la venta ya hecha aunque el envío sea el mismo', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const datos = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' });
    const paquete = { ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: en('efectivo', 210000) };
    await darDeAltaConPaquete(db, recepcion, { datos, paquete }, NOW);
    const soloAlta = await makeEquipo(db, 'recepcion', { permissions: ['alumnas.ver', 'alumnas.alta'] });
    await expect(darDeAltaConPaquete(db, soloAlta, { datos, paquete }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(darDeAltaConPaquete(db, recepcion, { datos, paquete: { ...paquete, pago: { cortesia: true } } }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});
