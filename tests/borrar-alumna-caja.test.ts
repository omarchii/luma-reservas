import { randomUUID } from 'node:crypto';
import { and, eq, like, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, packageType, receipt, receiptEmail, saleLine, student, studentPackage } from '@/db/schema';
import { borrarAlumna, buscarRestos, loQueQuedo, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { MUESTRA_YA_USADA, muestraOtraCuenta, muestraTomada } from '@/lib/booking/muestra';
import { MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { anularVenta } from '@/lib/caja/anular';
import { cambiarVenta, revisarCambio } from '@/lib/caja/cambiar';
import { corregirPago } from '@/lib/caja/corregir';
import { ventaAbierta } from '@/lib/caja/dia';
import { mandarRecibo } from '@/lib/caja/recibo';
import type { FormaCaja } from '@/lib/caja/tipos';
import type { Equipo } from '@/lib/equipo/acceso';
import { anotarEnListaPorAlumna } from '@/lib/equipo/reservas';
import { at, fillClass, idDeAlumna, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { AHORA, ELLA, rastros } from './helpers/borrar-alumna';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

/*
 * Borrar a una alumna con lo que guarda la Caja (3c): el correo al que se mandó su recibo, su nombre en la compra que otra le
 * pasó (o que ella pasó) y en la bitácora; y su marca de la clase muestra al cambiar una venta.
 */

let db: Db;
let studio: Studio;
let e: Equipo;
const ANTES = at('2026-12-18', '10:00');
beforeEach(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba-larga-y-al-azar');
  db = await createTestDb();
  studio = await makeStudio(db);
  e = await makeEquipo(db, 'duena');
  const [t] = await db.select().from(packageType).where(eq(packageType.key, '3'));
  await db.insert(packageType).values({ ...t, id: undefined, key: 'suelta', name: 'Clase suelta', classes: 1, priceCents: 10000, recommended: false });
});
afterEach(() => vi.unstubAllEnvs());

const crear = async (d: { email?: string; phone?: string | null } = {}) => {
  const id = idDeAlumna();
  await db.insert(student).values({ id, ...ELLA, ...d });
  return id;
};
/** Otra alumna, con su apellido: comparte uno con ella, para ver que el suyo no se toca. */
const otra = async (name: string, lastName = 'Zarzuela') => {
  const id = await makeStudent(db, name);
  await db.update(student).set({ lastName }).where(eq(student.id, id));
  return id;
};
const borrar = async (correo = ELLA.email) => {
  const p = (await planBorrarAlumna(db, correo, AHORA, { renuncia: true }))!;
  await borrarAlumna(db, { correo, codigo: p.codigo, renuncia: true }, AHORA);
  return p;
};
const vender = (studentId: string, typeKey = '12', cortesia = false) => ventaDeCajaDePrueba(db, { studentId, typeKey, cortesia, conRecibo: !cortesia, now: ANTES });
const vio = async (saleId: string) => (await ventaAbierta(db, e, saleId, ANTES)).vio;
/** Lo que manda la pantalla al cambiar. */
const cambio = async (saleId: string, studentId: string, typeKey: string, pagos: [FormaCaja, number][] = []) => {
  const [t] = await db.select().from(packageType).where(eq(packageType.key, typeKey));
  const [l] = await db.select().from(saleLine).where(eq(saleLine.saleId, saleId));
  return {
    saleId, ventaId: randomUUID(), studentId, typeKey, pagos: pagos.map(([method, amountCents]) => ({ method, amountCents })), precioVisto: l.packageTypeId === t.id ? l.totalCents : t.priceCents,
    vioPaquete: { clases: t.classes, vigenciaDias: t.validityDays }, vio: await vio(saleId),
  };
};
const cambiar = async (...x: Parameters<typeof cambio>) => cambiarVenta(db, e, await cambio(...x), ANTES);
const motivo = async (packageId: string) => (await db.select().from(studentPackage).where(eq(studentPackage.id, packageId)))[0].voidReason;
const bitacora = async (studentId: string) => (await db.select().from(auditLog).where(and(eq(auditLog.entityId, studentId), like(auditLog.action, 'caja.%')))).map((a) => a.summary);
const sinRastro = async () => {
  expect(await rastros(db, ['xiomar', 'quiroz', '7654321'])).toEqual(['receipt: quiroz', 'receipt: xiomar']);
};

describe('el correo al que se mandó su recibo', () => {
  const mandar = (saleId: string, correo: string) => mandarRecibo(db, e, { saleId, correo, envioId: randomUUID() }, ANTES, { enviar: async () => ({}) });
  it('se borra, también si era otro correo; queda que se mandó, y su candado vuelve', async () => {
    const id = await crear();
    const v = await vender(id);
    await mandar(v.saleId, ELLA.email);
    await mandar(v.saleId, 'mama.de.xiomara@ejemplo.mx');
    const bea = await otra('Bea');
    const suya = await vender(bea);
    await mandar(suya.saleId, 'bea@ejemplo.mx');
    expect(await loQueQuedo(db, id)).toContain('2 correos a los que se mandó su recibo.');

    await borrar();
    const filas = await db.select().from(receiptEmail).orderBy(receiptEmail.toEmail);
    expect(filas.map((f) => [f.toEmail, f.sentAt?.toISOString(), f.sentBy])).toEqual([
      ['[borrado]', ANTES.toISOString(), e.id], ['[borrado]', ANTES.toISOString(), e.id], ['bea@ejemplo.mx', ANTES.toISOString(), e.id],
    ]);
    await sinRastro();
    expect(await loQueQuedo(db, id)).toEqual([]);
    await expect(db.execute(sql`update receipt_email set to_email = 'otro@ejemplo.mx'`)).rejects.toThrow();
  });
});

describe('una compra que pasó de una alumna a otra', () => {
  it('si se borra quien la recibió: su nombre sale del paquete, la bitácora y todo lo de quien se la pasó, y lo de ella se queda', async () => {
    const id = await crear();
    const bea = await otra('Bea');
    const v = await vender(bea);
    await cambiar(v.saleId, id, '12');
    expect(await motivo(v.packageId)).toBe('Se pasó a Xiomara Zarzuela Quiroz');
    // Se cambió el nombre después: en lo guardado sigue el de ese día.
    await db.update(student).set({ name: 'Mara' }).where(eq(student.id, id));

    expect((await borrar()).seBorra.notas).toBe(0);
    expect(await motivo(v.packageId)).toBe('Se pasó a Alumna borrada');
    expect(await bitacora(bea)).toEqual([expect.stringMatching(/^Pasó la compra de Bea Zarzuela a Alumna borrada \(\S+, ahora \S+\)$/)]);
    expect(await bitacora(id)).toEqual([expect.stringMatching(/^Le dio a Alumna borrada la compra de Bea Zarzuela: 12 clases \(\S+, ahora \S+\)$/)]);
    await sinRastro();
    expect((await buscarRestos(db, { correo: ELLA.email, telefono: ELLA.phone, nombre: 'Xiomara Zarzuela Quiroz' })).map((x) => x.tabla)).toEqual(['receipt']);
    expect((await db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'`)).rows).toEqual([]);
  });

  it('si se borra quien la pasó: a quién se la pasó no es dato suyo y se queda; su nombre sale de lo de la otra', async () => {
    const id = await crear();
    const bea = await otra('Bea');
    const v = await vender(id);
    await cambiar(v.saleId, bea, '12');
    expect((await borrar()).seBorra.notas).toBe(0);
    expect(await motivo(v.packageId)).toBe('Se pasó a Bea Zarzuela');
    expect(await bitacora(id)).toEqual([expect.stringMatching(/^Pasó la compra de Alumna borrada a Bea Zarzuela \(/)]);
    expect(await bitacora(bea)).toEqual([expect.stringMatching(/^Le dio a Bea Zarzuela la compra de Alumna borrada: 12 clases \(/)]);
    await sinRastro();
  });

  it('solo se toca el renglón de esa compra: la que se pasó a otra con su mismo nombre de pila se queda; también en una cortesía, sin recibo', async () => {
    const id = await crear();
    const [bea, otraXio] = [await otra('Bea'), await otra('Xiomara', 'Pech')];
    const [v1, v2] = [await vender(bea, '12', true), await vender(bea)];
    await cambiar(v1.saleId, id, '12');
    await cambiar(v2.saleId, otraXio, '12');
    await borrar();
    expect([await motivo(v1.packageId), await motivo(v2.packageId)]).toEqual(['Se pasó a Alumna borrada', 'Se pasó a Xiomara Pech']);
    expect((await bitacora(bea)).sort()).toEqual(['Pasó la compra de Bea Zarzuela a Alumna borrada', expect.stringMatching(/^Pasó la compra de Bea Zarzuela a Xiomara Pech \(/)]);
  });

  it('de una cortesía, que no tiene folio: la que se pasó a otra con su mismo apellido se queda; y si cambió de nombre y es la única, también se quita', async () => {
    const id = await crear();
    const [bea, carla, dani] = [await otra('Bea'), await otra('Carla'), await otra('Dani')];
    const [v1, v2, v3] = [await vender(bea, '12', true), await vender(bea, '12', true), await vender(dani, '12', true)];
    await cambiar(v1.saleId, id, '12');
    await cambiar(v2.saleId, carla, '12');
    await db.update(student).set({ name: 'Mara', lastName: 'Pech' }).where(eq(student.id, id));
    await cambiar(v3.saleId, id, '12');
    await db.update(student).set({ name: ELLA.name, lastName: ELLA.lastName }).where(eq(student.id, id));
    await borrar();
    expect((await bitacora(bea)).sort()).toEqual(['Pasó la compra de Bea Zarzuela a Alumna borrada', 'Pasó la compra de Bea Zarzuela a Carla Zarzuela']);
    expect(await bitacora(dani)).toEqual(['Pasó la compra de Dani Zarzuela a Alumna borrada']);
    expect([await motivo(v1.packageId), await motivo(v2.packageId), await motivo(v3.packageId)]).toEqual(['Se pasó a Alumna borrada', 'Se pasó a Carla Zarzuela', 'Se pasó a Alumna borrada']);
  });

  it('cambiar solo su paquete: lo que escribió la app se queda; lo escrito a mano al anular, no, aunque empiece igual', async () => {
    const id = await crear();
    const v = await vender(id, '3');
    const [doce] = await db.select().from(packageType).where(eq(packageType.key, '12'));
    const [l] = await db.select().from(saleLine).where(eq(saleLine.saleId, v.saleId));
    const nueva = await cambiar(v.saleId, id, '12', [['efectivo', doce.priceCents - l.totalCents]]);
    const suelta = await vender(await otra('Bea'), '3');
    await cambiar(suelta.saleId, id, '3');
    await anularVenta(db, e, { saleId: nueva.saleId, nota: 'Se pasó a otro estudio porque está enferma', regreso: { formas: [{ method: 'efectivo', amountCents: doce.priceCents }] }, vio: await vio(nueva.saleId) }, ANTES);
    // La nota de la venta, la del reembolso y la del paquete.
    expect((await borrar()).seBorra.notas).toBe(3);
    expect(await motivo(v.packageId)).toBe('Se cambió por 12 clases');
    expect((await db.select().from(studentPackage).where(eq(studentPackage.studentId, id))).map((p) => p.voidReason).sort()).toEqual(['Se cambió por 12 clases', '[borrado]', null].sort());
    expect(await rastros(db, ['enferma'])).toEqual([]);
    await sinRastro();
  });
});

describe('la bitácora de Caja', () => {
  it('corregir, anular, regresarle su dinero y anotarla en una lista: sin su nombre', async () => {
    const id = await crear();
    const v = await vender(id);
    await corregirPago(db, e, { saleId: v.saleId, correctionId: randomUUID(), pagos: [{ method: 'terminal', amountCents: v.totalCents }], vio: await vio(v.saleId) }, ANTES);
    const llena = await makeClass(db, studio, '2026-12-23', '08:00');
    await fillClass(db, llena, ANTES);
    await anotarEnListaPorAlumna(db, e, { studentId: id, classId: llena }, ANTES);
    await anularVenta(db, e, { saleId: v.saleId, nota: 'Ya no quiso', regreso: { formas: [{ method: 'terminal', amountCents: v.totalCents }] }, vio: await vio(v.saleId) }, ANTES);
    await db.update(student).set({ name: 'Mara' }).where(eq(student.id, id));
    await borrar();
    expect((await bitacora(id)).sort()).toEqual([
      expect.stringMatching(/^Anuló \S+ de Alumna borrada$/), expect.stringMatching(/^Corrigió cómo se pagó \S+, ahora \S+ · \S+ con tarjeta$/), expect.stringMatching(/^Le devolvió su dinero a Alumna borrada \(\S+\) · \S+ con tarjeta$/),
    ]);
    expect((await db.select().from(auditLog).where(eq(auditLog.action, 'reserva.lista'))).map((a) => a.summary)).toEqual([expect.stringMatching(/^Anotó a Alumna borrada en la lista de la clase del /)]);
    await sinRastro();
  });
});

describe('quien ya tomó la clase muestra y se borró', () => {
  const NUEVA = { email: 'otra.xiomara@ejemplo.mx', phone: '+52 998 000 0001' };
  /** La tomó, se borró y volvió con esos datos. */
  const volvio = async (d: { email?: string; phone?: string | null }) => {
    const antes = await crear();
    await vender(antes, 'muestra');
    await borrar();
    return crear(d);
  };
  const dice = (p: Promise<unknown>) => p.then(() => 'se pudo', (err: Error) => err.message);

  it.each([
    ['con el mismo correo', { phone: NUEVA.phone }, MUESTRA_UNA_VEZ],
    ['con el mismo celular', { email: NUEVA.email }, muestraOtraCuenta('Alumna borrada')],
  ])('%s: ni se cambia su paquete por la muestra ni se le pasa la de otra, y se dice antes de cobrar', async (_, d, esperado) => {
    const id = await volvio(d);
    const suya = await vender(id, 'suelta');
    const [m] = await db.select().from(packageType).where(eq(packageType.key, 'muestra'));
    const porMuestra = await cambio(suya.saleId, id, 'muestra', [['efectivo', m.priceCents - 10000]]);
    expect(await dice(revisarCambio(db, e, porMuestra, ANTES))).toBe(esperado);
    expect(await dice(cambiarVenta(db, e, porMuestra, ANTES))).toBe(esperado);
    const deBea = await vender(await otra('Bea'), 'muestra');
    const pasarla = await cambio(deBea.saleId, id, 'muestra');
    expect(await dice(revisarCambio(db, e, pasarla, ANTES))).toBe(esperado);
    expect(await dice(cambiarVenta(db, e, pasarla, ANTES))).toBe(esperado);
    expect((await db.select().from(receipt).where(eq(receipt.status, 'vigente'))).length).toBe(3);
  });

  it('a quien no puede ver a las alumnas no se le dice de quién es', async () => {
    const id = await volvio({ email: NUEVA.email });
    const suya = await vender(id, 'suelta');
    const sinVer = { ...e, permissions: new Set([...e.permissions].filter((p) => p !== 'alumnas.ver')) };
    expect(await dice(revisarCambio(db, sinVer, await cambio(suya.saleId, id, 'muestra'), ANTES))).toBe(MUESTRA_YA_USADA);
  });

  it('la muestra de la venta que se cambia no cuenta; la marca sí, aunque se descuente ese paquete', async () => {
    const id = await crear();
    const v = await vender(id, 'muestra');
    expect([await muestraTomada(db, id), await muestraTomada(db, id, v.packageId)]).toEqual([true, false]);
    await borrar();
    const vuelve = await crear();
    const suya = await vender(vuelve, 'suelta');
    expect(await muestraTomada(db, vuelve, suya.packageId)).toBe(true);
  });
});
