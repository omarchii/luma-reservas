import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageSale, student, studentPackage } from '@/db/schema';
import { hasTakenClass } from '@/lib/alumna/precios';
import { MUESTRA_YA_USADA, MuestraOtraCuentaError, muestraOtraCuenta } from '@/lib/booking/muestra';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import { fichaAlumna } from '@/lib/equipo/ficha';
import * as ventas from '@/lib/equipo/ventas';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
// Red general (como en `equipo-ventas.test.ts`): todo mensaje que sale de vender se revisa, salvo «No tienes permiso…».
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

const NOW = at('2026-12-08', '10:00');
let db: Db;
let g: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db); // muestra ($150), 12, 3 e Ilimitado
  g = await makeEquipo(db, 'duena'); // vende, da cortesías y da de alta
});

/** Una alumna con su celular escrito tal cual en la base (el formato puede variar; sin celular, null o vacío). */
const alumnaCon = async (name: string, lastName: string, phone: string | null) => {
  const id = await makeStudent(db, name);
  await db.update(student).set({ lastName, phone }).where(eq(student.id, id));
  return id;
};
const darMuestra = (studentId: string, cortesia = false) =>
  venderPaquete(
    db, g,
    { studentId, ventaId: randomUUID(), typeKey: 'muestra', pago: cortesia ? { cortesia: true } : { cortesia: false, precioVisto: 15000, pagos: [{ method: 'efectivo', amountCents: 15000 }] } },
    NOW,
  );
const OTRA_CUENTA = muestraOtraCuenta('Ana López');
const ANA_CEL = '+52 998 214 5530';

describe('la clase muestra, una vez por persona (también por celular)', () => {
  it('el mismo celular en otro formato no la vuelve a dar, ni vendida ni de cortesía, y no deja nada; otro paquete sí', async () => {
    expect(OTRA_CUENTA).toBe('Ya tomó la clase muestra con otra cuenta (mismo celular): Ana López.');
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    await expect(darMuestra(bea)).rejects.toThrow(OTRA_CUENTA);
    await expect(darMuestra(bea, true)).rejects.toThrow(OTRA_CUENTA);
    // Fuera del panel (el sistema; el cobro en línea del 3), el error no trae el nombre de la otra cuenta.
    await expect(grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'muestra' }, NOW)).rejects.toThrow(MUESTRA_YA_USADA);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, bea))).toEqual([]);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    await expect(
      venderPaquete(db, g, { studentId: bea, ventaId: randomUUID(), typeKey: '3', pago: { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 60000 }] } }, NOW),
    ).resolves.toMatchObject({ name: '3 clases' });
  });

  it('otro celular no bloquea; sin celular no bloquea ni la bloquean; el mismo celular con otro paquete tampoco', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    await expect(darMuestra(await alumnaCon('Cata', 'Gil', '+52 998 214 5531'))).resolves.toMatchObject({ name: 'Clase muestra' });
    await darMuestra(await alumnaCon('Dani', 'Paz', null));
    await expect(darMuestra(await alumnaCon('Eli', 'Sol', null))).resolves.toMatchObject({ name: 'Clase muestra' });
    await expect(darMuestra(await alumnaCon('Fer', 'Luz', ''))).resolves.toMatchObject({ name: 'Clase muestra' });
    // Gil compró 12 clases (no la muestra) con el mismo celular que Hugo: a Hugo sí se le da.
    const gil = await alumnaCon('Gil', 'Mar', '+52 998 000 1111');
    await grantPackage(db, SISTEMA, { studentId: gil, typeKey: '12' }, NOW);
    await expect(darMuestra(await alumnaCon('Hugo', 'Mar', '+52 998 000 1111'))).resolves.toMatchObject({ name: 'Clase muestra' });
  });

  it('la dada de baja que la tomó también cuenta', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(darMuestra(await alumnaCon('Bea', 'Ruiz', ANA_CEL), true)).rejects.toThrow(OTRA_CUENTA);
  });

  it('la alta con la muestra y el celular de quien ya la tomó no deja nada (ni la alumna nueva)', async () => {
    await darMuestra(await alumnaCon('Ana', 'López', ANA_CEL));
    const datos = datosSchema.parse({ name: 'Bea', lastName: 'Ruiz', phone: '+52 (998) 214-5530', email: 'bea@prueba.mx' });
    await expect(darDeAltaConPaquete(db, g, { datos, paquete: { ventaId: randomUUID(), typeKey: 'muestra', pago: { cortesia: true } } }, NOW)).rejects.toThrow(OTRA_CUENTA);
    expect(await db.select().from(student).where(eq(student.email, 'bea@prueba.mx'))).toEqual([]);
  });

  it('la ficha lo enseña antes de vender: la muestra apagada y con el nombre de la otra cuenta', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    const cata = await alumnaCon('Cata', 'Gil', '+52 998 214 5531');
    const lista = async (id: string) => (await fichaAlumna(db, g, id, NOW)).paquetesParaVender;
    const deLaMuestra = async (id: string) => (await lista(id)).find((p) => p.isTrial)!;
    expect(await deLaMuestra(bea)).toMatchObject({ yaLaTomo: false, conOtraCuenta: null });
    await darMuestra(ana);
    expect(await deLaMuestra(ana)).toMatchObject({ yaLaTomo: true, conOtraCuenta: null });
    expect(await deLaMuestra(bea)).toMatchObject({ yaLaTomo: true, conOtraCuenta: 'Ana López' });
    expect(await deLaMuestra(cata)).toMatchObject({ yaLaTomo: false, conOtraCuenta: null });
    expect((await lista(bea)).filter((p) => !p.isTrial).map((p) => [p.key, p.yaLaTomo, p.conOtraCuenta])).toEqual([['12', false, null], ['3', false, null], ['ilimitado', false, null]]);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await deLaMuestra(bea)).toMatchObject({ yaLaTomo: true, conOtraCuenta: 'Ana López' });
  });

  it('el error es de su propia clase: trae la otra cuenta para quien la necesite, pero su texto no nombra a nadie', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    await darMuestra(ana);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    const err = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'muestra' }, NOW).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MuestraOtraCuentaError);
    expect((err as MuestraOtraCuentaError).otra).toEqual({ id: ana, nombre: 'Ana López' });
    expect((err as Error).message).toBe(MUESTRA_YA_USADA);
    expect((err as Error).message).not.toMatch(/Ana|López/);
    // Al equipo, en cambio, sí le dice quién: la venta lo cambia por el texto de siempre, ya sin la clase propia.
    const delPanel = await darMuestra(bea).catch((e: unknown) => e);
    expect(delPanel).not.toBeInstanceOf(MuestraOtraCuentaError);
    expect((delPanel as Error).message).toBe(OTRA_CUENTA);
  });

  it('la app no le ofrece «¿Primera vez?» si su celular ya la tomó con otra cuenta (sin el nombre de esa cuenta)', async () => {
    const ana = await alumnaCon('Ana', 'López', ANA_CEL);
    const bea = await alumnaCon('Bea', 'Ruiz', '529982145530');
    const cata = await alumnaCon('Cata', 'Gil', null);
    expect(await hasTakenClass(db, bea)).toBe(false);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    expect(await hasTakenClass(db, bea)).toBe(true);
    expect(await hasTakenClass(db, cata)).toBe(false);
  });
});
