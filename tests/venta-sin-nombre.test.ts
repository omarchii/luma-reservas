import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, cashMovement, creditMovement, folioCounter, payment, receipt, sale, student, studentPackage } from '@/db/schema';
import { corregirDatos } from '@/lib/equipo/alumna-datos';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { venderPaquete } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import { leerRecibo } from '@/lib/dinero/recibo';
import { at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

/*
 * Venderle a quien entró con su código y no terminó «Tus datos» (`student.name` y `last_name` vacíos): el recibo dice a
 * quién se le cobró, así que sin nombre no se cobra y no queda nada escrito (opción A, usuario, 2026-12-24).
 */

const NOW = at('2026-11-23', '10:00');
const EFECTIVO = { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] };
let db: Db;
let studio: Studio;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

const paquete = async (pago: typeof EFECTIVO | { cortesia: true } = EFECTIVO) => ({ ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago });
const guardado = async () => ({
  ventas: (await db.select().from(sale)).length,
  paquetes: (await db.select().from(studentPackage)).length,
  pagos: (await db.select().from(payment)).map((p) => p.amountCents),
  caja: (await db.select().from(cashMovement)).map((m) => m.amountCents),
  recibos: (await db.select().from(receipt)).map((r) => `${r.prefix}${r.number}`),
});
const TEXTO = 'Falta su nombre. Escríbelo en «Corregir sus datos» y vuelve a cobrar.';
const COMPLETA = { ventas: 1, paquetes: 1, pagos: [210000], caja: [210000], recibos: ['L-1'] };

/** El número que sigue de cada folio: nacen en 1 con la migración. */
const folios = async () => Object.fromEntries((await db.select().from(folioCounter)).map((f) => [f.kind, f.nextNumber]));
/** Rechazada con su aviso (un error de negocio, que la hoja enseña) y sin nada escrito: ni folio, ni clases, ni bitácora. */
async function sinCobrar(venta: Promise<unknown>) {
  const err = await venta.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(UserFacingError);
  expect((err as Error).message).toBe(TEXTO);
  expect(await guardado()).toEqual({ ventas: 0, paquetes: 0, pagos: [], caja: [], recibos: [] });
  expect(await folios()).toEqual({ pago: 1, devolucion: 1 });
  for (const t of [creditMovement, booking, auditLog]) expect(await db.select().from(t)).toEqual([]);
}

describe('vender a quien no terminó «Tus datos»', () => {
  it.each([['vacío', ''], ['de solo espacios', '   ']])('con el nombre %s no se cobra: el aviso, y nada guardado', async (_, name) => {
    const studentId = await makeStudent(db, name);
    await sinCobrar(venderPaquete(db, await makeEquipo(db, 'recepcion'), { studentId, ...(await paquete()) }, NOW));
  });

  it('con apellido pero sin nombre tampoco se cobra (así puede llegar de Acuity)', async () => {
    const studentId = await makeStudent(db, '');
    await db.update(student).set({ lastName: 'López' }).where(eq(student.id, studentId));
    await sinCobrar(venderPaquete(db, await makeEquipo(db, 'recepcion'), { studentId, ...(await paquete()) }, NOW));
  });

  it('en «Llegó sin reserva» (vender y reservar) tampoco: ni venta ni lugar', async () => {
    const studentId = await makeStudent(db, '');
    const classId = await makeClass(db, studio, '2026-11-23', '18:00');
    const reformerId = studio.reformers[0].id;
    await sinCobrar(recibirAlumna(db, await makeEquipo(db, 'recepcion'), { alumna: { studentId }, classId, reformerId, llegada: true, paquete: await paquete() }, NOW));
  });

  it('si solo falta el apellido, se cobra como siempre', async () => {
    const studentId = await makeStudent(db, 'Ana');
    await venderPaquete(db, await makeEquipo(db, 'recepcion'), { studentId, ...(await paquete()) }, NOW);
    expect(await guardado()).toEqual(COMPLETA);
    expect(leerRecibo((await db.select().from(receipt))[0].snapshot).cliente).toBe('Ana');
  });

  it('con el nombre ya puesto, el segundo intento de la misma venta cobra una sola vez, aunque llegue repetido', async () => {
    const studentId = await makeStudent(db, '');
    const recepcion = await makeEquipo(db, 'recepcion');
    const venta = { studentId, ...(await paquete()) };
    await sinCobrar(venderPaquete(db, recepcion, venta, NOW));
    await corregirDatos(db, recepcion, { studentId, name: 'Ana', lastName: 'López' }, NOW);
    const una = await venderPaquete(db, recepcion, venta, NOW);
    const otra = await venderPaquete(db, recepcion, venta, NOW);
    expect(otra).toMatchObject({ ventaId: una.ventaId, packageId: una.packageId });
    expect(await guardado()).toEqual(COMPLETA);
    expect(await folios()).toEqual({ pago: 2, devolucion: 1 });
  });

  it('una cortesía sigue igual: no lleva recibo ni gasta folio', async () => {
    const studentId = await makeStudent(db, '');
    await venderPaquete(db, await makeEquipo(db, 'duena'), { studentId, ...(await paquete({ cortesia: true })) }, NOW);
    expect(await guardado()).toEqual({ ventas: 1, paquetes: 1, pagos: [], caja: [], recibos: [] });
  });

  it('si Recepción le escribe antes su nombre y apellido, se vende y el recibo los lleva', async () => {
    const studentId = await makeStudent(db, '');
    const recepcion = await makeEquipo(db, 'recepcion');
    await corregirDatos(db, recepcion, { studentId, name: 'Ana', lastName: 'López' }, NOW);
    await venderPaquete(db, recepcion, { studentId, ...(await paquete()) }, NOW);
    expect(await guardado()).toEqual(COMPLETA);
    const [r] = await db.select().from(receipt).where(eq(receipt.kind, 'pago'));
    expect(leerRecibo(r.snapshot).cliente).toBe('Ana López');
    expect((await db.select().from(student).where(eq(student.id, studentId)))[0].phone).toBeNull();
  });
});
