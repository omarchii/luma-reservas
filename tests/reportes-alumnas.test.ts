// tests/reportes-alumnas.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { creditMovement, packageType, setting, student, studentPackage } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { grantPackage } from '@/lib/booking/packages';
import { addDays } from '@/lib/booking/time';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { cuentasFiltros } from '@/lib/equipo/filtros-datos';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { ajustarPaquete } from '@/lib/equipo/saldo';
import { noHaVuelto, reporteAlumnas } from '@/lib/reportes/alumnas';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

/*
 * Los tres grupos de Alumnas (spec de reportes, §6; pruebas 2, 7 y 8 de §11). Los paquetes duran 30 días: uno del 5 de
 * enero vence el 4 de febrero, y el 6 de marzo se cumplen 30 días de que se acabó.
 */

const pq = (id: string, fin: string | null, o: { muestra?: boolean; suelta?: boolean } = {}) => ({ id, name: id, fin, muestra: false, suelta: false, ...o });

describe('noHaVuelto', () => {
  const HOY = '2027-03-06';
  it('entra el día 30, no el 29', () => {
    expect(noHaVuelto([pq('p', '2027-02-04')], HOY, 30)).toEqual({ paquete: 'p', fin: '2027-02-04' });
    expect(noHaVuelto([pq('p', '2027-02-05')], HOY, 30)).toBeNull();
    expect(noHaVuelto([pq('p', '2027-02-05')], HOY, 7)).not.toBeNull();
  });
  it('con alguno que no se ha acabado, aunque sea la muestra, no', () => {
    expect(noHaVuelto([pq('p', '2027-01-04'), pq('q', null)], HOY, 30)).toBeNull();
    expect(noHaVuelto([pq('p', '2027-01-04'), pq('m', null, { muestra: true })], HOY, 30)).toBeNull();
  });
  it('sin paquetes, o solo con muestra y sueltas, no', () => {
    expect(noHaVuelto([], HOY, 30)).toBeNull();
    expect(noHaVuelto([pq('m', '2027-01-04', { muestra: true }), pq('s', '2027-01-10', { suelta: true })], HOY, 30)).toBeNull();
  });
  it('si dos se acabaron el mismo día, el de id mayor, en cualquier orden de filas', () => {
    const [x, y] = [pq('a', '2027-01-04'), pq('b', '2027-01-04')];
    expect([noHaVuelto([x, y], HOY, 30)?.paquete, noHaVuelto([y, x], HOY, 30)?.paquete]).toEqual(['b', 'b']);
  });
  it('manda el último que se acabó: la suelta mueve la fecha y la muestra no', () => {
    const p = pq('p', '2027-01-04');
    expect(noHaVuelto([pq('s', '2027-01-20', { suelta: true }), p], HOY, 30)).toEqual({ paquete: 's', fin: '2027-01-20' });
    expect(noHaVuelto([p, pq('s', '2027-03-01', { suelta: true })], HOY, 30)).toBeNull();
    expect(noHaVuelto([p, pq('m', '2027-03-01', { muestra: true })], HOY, 30)).toEqual({ paquete: 'p', fin: '2027-01-04' });
  });
});

describe('reporteAlumnas', () => {
  let db: Db;
  let studio: Studio;
  let gerencia: Equipo;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-02', '08:00') });
    db = await createTestDb();
    studio = await makeStudio(db);
    await db.insert(packageType).values({ key: 'suelta', name: 'Clase suelta', priceCents: 25000, classes: 1, validityDays: 30, sortOrder: 5 });
    gerencia = await makeEquipo(db, 'duena');
  });
  afterEach(() => vi.useRealTimers());

  const a = (dia: string, hora = '12:00') => {
    const t = at(dia, hora);
    vi.setSystemTime(t);
    return t;
  };
  const quien = async (name: string, phone: string | null = null) => {
    const id = await makeStudent(db, name);
    await db.update(student).set({ lastName: 'Prueba', phone }).where(eq(student.id, id));
    return id;
  };
  const vender = (studentId: string, typeKey: string, dia: string, cortesia = false) => ventaDeCajaDePrueba(db, { studentId, typeKey, cortesia, now: a(dia) });
  const reservar = async (studentId: string, dia: string, el = addDays(dia, -1)) =>
    book(db, SISTEMA, { studentId, classId: await makeClass(db, studio, dia, '08:00') }, a(el, '07:00'));
  const toma = async (studentId: string, dia: string) => {
    await reservar(studentId, dia);
    await closeFinishedClasses(db, a(dia, '10:00'));
  };
  const reporte = (dia: string, hora?: string) => reporteAlumnas(db, gerencia, a(dia, hora));

  it('«Sin venir» y «Vencen pronto» dan lo mismo aquí, en Alumnas y en el Inicio', async () => {
    // Un paquete que dura 60 días, para llegar a 30 sin venir con clases.
    await db.insert(packageType).values({ key: 'largo', name: '20 clases', priceCents: 300000, classes: 20, validityDays: 60, sortOrder: 6 });
    const lejos = await quien('Lejos', '+52 998 000 0001');
    const cerca = await quien('Cerca', '+52 998 000 0002');
    const sinfin = await quien('Sinfín');
    const las2 = await quien('Las dos');
    const inactiva = await quien('Inactiva');
    await vender(lejos, 'largo', '2027-01-05');
    await toma(lejos, '2027-01-10');
    await vender(las2, 'largo', '2026-12-16'); // Vence el 14 de febrero.
    await vender(cerca, '3', '2027-01-15'); // Vence el 14 de febrero.
    await vender(cerca, 'suelta', '2027-01-16'); // En fila hasta el 17 de marzo: todavía no vence pronto.
    await vender(sinfin, 'ilimitado', '2027-01-14'); // Vence el 13 de febrero.
    await vender(inactiva, 'largo', '2026-12-16');
    await db.update(student).set({ active: false }).where(eq(student.id, inactiva));

    const now = a('2027-02-11');
    const r = await reporteAlumnas(db, gerencia, now);
    expect(r.sinVenir).toEqual([
      { studentId: las2, nombre: 'Las dos Prueba', telefono: null, desde: '2026-12-16', paquete: '20 clases', leQuedan: 20 },
      { studentId: lejos, nombre: 'Lejos Prueba', telefono: '+52 998 000 0001', desde: '2027-01-10', paquete: '20 clases', leQuedan: 19 },
    ]);
    expect(r.vencenPronto).toEqual([
      { studentId: sinfin, nombre: 'Sinfín Prueba', telefono: null, desde: '2027-02-13', paquete: 'Ilimitado', leQuedan: null },
      { studentId: las2, nombre: 'Las dos Prueba', telefono: null, desde: '2027-02-14', paquete: '20 clases', leQuedan: 20 },
    ]);
    const cuentas = await cuentasFiltros(db, gerencia, now);
    expect([r.sinVenir.length, r.vencenPronto.length]).toEqual([cuentas.sin_venir, cuentas.vencen_pronto]);
    expect((await leerNumeros(db, gerencia, now)).cuentas).toEqual(cuentas);
    for (const [filtro, filas] of [['sin_venir', r.sinVenir], ['vencen_pronto', r.vencenPronto]] as const) {
      expect((await listaAlumnas(db, gerencia, { filtro, q: '' }, now)).alumnas.map((x) => x.id).sort()).toEqual(filas.map((x) => x.studentId).sort());
    }
    expect(r.noHanVuelto).toEqual([]);
  });

  it('con varios vivos nombra el que toca: ni el agotado ni, en «Sin venir», el que no ha empezado', async () => {
    await db.insert(packageType).values([
      { key: 'largo', name: '20 clases', priceCents: 300000, classes: 20, validityDays: 60, sortOrder: 6 },
      { key: 'otro', name: '16 clases', priceCents: 250000, classes: 16, validityDays: 60, sortOrder: 7 },
      { key: 'pase', name: 'Pase', priceCents: 10000, classes: 2, validityDays: 1, sortOrder: 8 },
    ]);
    const agotar = (studentId: string, packageId: string, dia: string) => ajustarPaquete(db, gerencia, { studentId, packageId, quedan: 0, motivo: 'correccion' }, a(dia, '13:00'));
    // «Sin venir»: el agotado vence antes que el que usa, y el que no empieza (sin fila, con su fecha) vence antes que los dos.
    const zoila = await quien('Zoila');
    await agotar(zoila, (await vender(zoila, 'otro', '2027-01-05')).packageId, '2027-01-05');
    await vender(zoila, 'largo', '2027-01-06');
    await grantPackage(db, SISTEMA, { studentId: zoila, typeKey: 'pase', startsOn: '2027-02-20' }, a('2027-01-07'));
    // Va primero por nombre, pero lleva menos días sin venir.
    const abel = await quien('Abel');
    await vender(abel, 'largo', '2027-01-12');
    // «Vencen pronto»: el agotado vence mucho después; el que manda es el de la fila, que es su último día.
    const mia = await quien('Mía');
    await agotar(mia, (await vender(mia, 'largo', '2027-01-14')).packageId, '2027-01-14');
    await vender(mia, '3', '2027-01-15'); // Vence el 14 de febrero.
    await vender(mia, 'pase', '2027-01-16'); // En fila: del 15 al 16 de febrero.
    // Vence hoy: todavía puede venir.
    const hoy = await quien('Hoy');
    await vender(hoy, '3', '2027-01-12');

    const r = await reporte('2027-02-11');
    expect(r.sinVenir.map((x) => [x.nombre, x.desde, x.paquete, x.leQuedan])).toEqual([
      ['Zoila Prueba', '2027-01-06', '20 clases', 22],
      ['Abel Prueba', '2027-01-12', '20 clases', 20],
      ['Hoy Prueba', '2027-01-12', '3 clases', 3],
    ]);
    expect(r.vencenPronto.map((x) => [x.nombre, x.desde, x.paquete, x.leQuedan])).toEqual([
      ['Hoy Prueba', '2027-02-11', '3 clases', 3],
      ['Mía Prueba', '2027-02-16', 'Pase', 5],
    ]);
    expect(r.noHanVuelto).toEqual([]);
  });

  it('«No han vuelto»: de la más reciente a la más vieja, con su último paquete', async () => {
    const vieja = await quien('Vieja', '+52 998 000 0003');
    const reciente = await quien('Reciente');
    const cortesia = await quien('Cortesía');
    const sueltas = await quien('Sueltas');
    const porVenir = await quien('Por venir');
    const volvio = await quien('Volvió');
    const inactiva = await quien('Inactiva');
    await vender(vieja, '3', '2027-01-03');
    await vender(cortesia, '12', '2027-01-04', true);
    for (const id of [reciente, volvio, inactiva]) await vender(id, '3', '2027-01-05');
    await vender(sueltas, 'muestra', '2027-01-05');
    await vender(sueltas, 'suelta', '2027-01-05');
    await vender(volvio, '12', '2027-02-20');
    // Su paquete ya venció, pero tiene una reserva que sigue en `reservada`: su clase no se ha cerrado.
    const p = await vender(porVenir, '3', '2027-01-05');
    await reservar(porVenir, '2027-02-01', '2027-01-30');
    await db.update(student).set({ active: false }).where(eq(student.id, inactiva));
    expect((await db.select().from(studentPackage).where(eq(studentPackage.id, p.packageId)))[0].expiresOn).toBe('2027-02-04');

    const r = await reporte('2027-03-06');
    expect(r.noHanVuelto).toEqual([
      { studentId: reciente, nombre: 'Reciente Prueba', telefono: null, desde: '2027-02-04', paquete: '3 clases', leQuedan: 0 },
      { studentId: cortesia, nombre: 'Cortesía Prueba', telefono: null, desde: '2027-02-03', paquete: '12 clases', leQuedan: 0 },
      { studentId: vieja, nombre: 'Vieja Prueba', telefono: '+52 998 000 0003', desde: '2027-02-02', paquete: '3 clases', leQuedan: 0 },
    ]);
    expect(r.sinVenir).toEqual([]);
    // A las 11 de la noche del 5 en Cancún (en la base ya es el 6) todavía van 29 días de las del 4.
    expect((await reporte('2027-03-05', '23:00')).noHanVuelto.map((x) => x.studentId)).toEqual([cortesia, vieja]);
  });

  it('con el plazo de las reglas', async () => {
    const ana = await quien('Ana');
    await vender(ana, '3', '2027-01-05');
    expect((await reporte('2027-02-20')).noHanVuelto).toEqual([]);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, renuevaDias: 10 } });
    expect((await reporte('2027-02-20')).noHanVuelto).toMatchObject([{ studentId: ana, desde: '2027-02-04' }]);
  });

  it('sin «Ver las alumnas» se niega antes de leer nada', async () => {
    const sin = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    const nadie = new Proxy({}, { get: () => { throw new Error('leyó la base'); } }) as Db;
    await expect(reporteAlumnas(nadie, sin, a('2027-02-10'))).rejects.toThrow(SIN_PERMISO);
  });

  it('solo lee, y con la base vacía no hay nadie', async () => {
    expect(await reporte('2027-01-03')).toEqual({ sinVenir: [], noHanVuelto: [], vencenPronto: [] });
    await vender(await quien('Ana'), '3', '2027-01-05');
    const foto = async () => JSON.stringify([await db.select().from(studentPackage), await db.select().from(creditMovement), await db.select().from(student)]);
    const antes = await foto();
    await reporte('2027-03-10');
    expect(await foto()).toBe(antes);
  });
});
