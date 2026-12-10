import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { NO_ALUMNA } from '@/lib/equipo/alumna-datos';
import { paquetesParaVender, type ParaVender } from '@/lib/equipo/para-vender';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-12-09', '10:00');
const NADA = { vender: false, cortesia: false, alta: false };
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db); // muestra ($150), 12 ($2,100, la recomendada), 3 e Ilimitado, en ese orden
  ana = await makeStudent(db, 'Ana');
});
const llaves = (r: ParaVender) => r.paquetes.map((p) => p.key);
/** Su apellido y su celular escrito tal cual (como `alumnaCon` de `tests/equipo-muestra-celular.test.ts`). */
const conCelular = (id: string, lastName: string, phone: string) => db.update(student).set({ lastName, phone }).where(eq(student.id, id));

describe('los paquetes que se pueden vender, sin abrir la ficha (plan de Alumnas, tarea 1)', () => {
  it('sin «Vender» ni «Cortesía»: la lista vacía y sin error, con alumna o sin ella', async () => {
    const coach = await makeEquipo(db, 'coach');
    expect(await paquetesParaVender(db, coach, ana)).toEqual({ paquetes: [], puede: NADA });
    expect(await paquetesParaVender(db, coach, null)).toEqual({ paquetes: [], puede: NADA });
    // «Llegó sin reserva» con quien solo da de alta: tampoco es error (la hoja pone su vacío).
    const soloAlta = await makeEquipo(db, 'recepcion', { permissions: ['alumnas.ver', 'alumnas.alta'] });
    expect(await paquetesParaVender(db, soloAlta, null)).toEqual({ paquetes: [], puede: { ...NADA, alta: true } });
  });

  it('con «Vender»: los que se venden, en su orden y con su forma completa; los ocultos no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await paquetesParaVender(db, recepcion, ana);
    expect(r.puede).toEqual({ vender: true, cortesia: false, alta: true });
    expect(llaves(r)).toEqual(['muestra', '12', '3', 'ilimitado']);
    expect(r.paquetes[1]).toEqual({
      key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null,
    });
    expect(r.paquetes[3]).toMatchObject({ key: 'ilimitado', classes: null, priceCents: 340000, recommended: false });
    await db.update(packageType).set({ visible: false }).where(eq(packageType.key, '3'));
    await db.update(packageType).set({ sortOrder: 0 }).where(eq(packageType.key, 'ilimitado'));
    expect(llaves(await paquetesParaVender(db, recepcion, ana))).toEqual(['ilimitado', 'muestra', '12']);
  });

  it('solo con «Cortesía» también se listan', async () => {
    const r = await paquetesParaVender(db, await makeEquipo(db, 'recepcion', { permissions: ['paquetes.cortesia'] }), null);
    expect(r.puede).toEqual({ vender: false, cortesia: true, alta: false });
    expect(llaves(r)).toEqual(['muestra', '12', '3', 'ilimitado']);
  });

  it('la muestra que ya tomó ella sale apagada, sin otra cuenta; los demás no cambian', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const r = await paquetesParaVender(db, await makeEquipo(db, 'duena'), ana);
    expect(r.paquetes.map((p) => [p.key, p.yaLaTomo, p.conOtraCuenta])).toEqual([
      ['muestra', true, null], ['12', false, null], ['3', false, null], ['ilimitado', false, null],
    ]);
  });

  it('la que tomó otra cuenta con su mismo celular (en otro formato): apagada y, solo con «Ver las alumnas», con el nombre de esa cuenta', async () => {
    await conCelular(ana, 'López', '+52 998 214 5530');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const bea = await makeStudent(db, 'Bea');
    await conCelular(bea, 'Ruiz', '529982145530');
    const r = await paquetesParaVender(db, await makeEquipo(db, 'duena'), bea);
    expect(r.paquetes[0]).toMatchObject({ key: 'muestra', yaLaTomo: true, conOtraCuenta: 'Ana López' });
    expect(r.paquetes.slice(1).every((p) => !p.yaLaTomo && p.conOtraCuenta === null)).toBe(true);
    // La acción no pide «Ver las alumnas» (D-T1): quien solo vende la ve apagada, sin el nombre de otra alumna (revisión aparte, M4).
    const soloVende = await makeEquipo(db, 'recepcion', { permissions: ['paquetes.vender'] });
    expect((await paquetesParaVender(db, soloVende, bea)).paquetes[0]).toMatchObject({ key: 'muestra', yaLaTomo: true, conOtraCuenta: null });
  });

  it('sin alumna (la alumna nueva): nada sale apagado; el celular lo revisa el servidor al vender (`muestraOtraCuenta`)', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const r = await paquetesParaVender(db, await makeEquipo(db, 'duena'), null);
    expect(r.puede).toEqual({ vender: true, cortesia: true, alta: true });
    expect(r.paquetes.every((p) => !p.yaLaTomo && p.conOtraCuenta === null)).toBe(true);
  });

  it('un id que no es de una alumna activa: «No encontramos a esa alumna.», también sin permisos de venta', async () => {
    const duena = await makeEquipo(db, 'duena');
    for (const malo of ['noexiste', 'a b', '']) await expect(paquetesParaVender(db, duena, malo)).rejects.toThrow(NO_ALUMNA);
    await expect(paquetesParaVender(db, await makeEquipo(db, 'coach'), 'noexiste')).rejects.toThrow(NO_ALUMNA);
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await expect(paquetesParaVender(db, duena, ana)).rejects.toThrow(NO_ALUMNA);
  });

  it('«alta» sigue al permiso «Dar de alta a una alumna»', async () => {
    const sinAlta = await makeEquipo(db, 'recepcion', { permissions: ['paquetes.vender'] });
    const conAlta = await makeEquipo(db, 'recepcion', { permissions: ['paquetes.vender', 'alumnas.alta'] });
    expect((await paquetesParaVender(db, sinAlta, null)).puede).toEqual({ vender: true, cortesia: false, alta: false });
    expect((await paquetesParaVender(db, conAlta, null)).puede).toEqual({ vender: true, cortesia: false, alta: true });
  });
});
