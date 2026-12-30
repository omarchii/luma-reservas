// tests/reportes-alumnas.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { acuityImportPackage, acuityImportRun, creditMovement, packageType, sale, setting, student, studentPackage } from '@/db/schema';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { inBookingTx, loadPackages, lockStudentRow } from '@/lib/booking/core';
import { pickPackage } from '@/lib/booking/decide';
import { grantPackage } from '@/lib/booking/packages';
import { addDays } from '@/lib/booking/time';
import { entregarVentaTx } from '@/lib/dinero/entrega';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { alumnasActivas, cuentasFiltros, datosDeFiltros, evaluarAlumnas } from '@/lib/equipo/filtros-datos';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { ajustarPaquete } from '@/lib/equipo/saldo';
import { noHaVuelto } from '@/lib/equipo/senas';
import { reporteAlumnas } from '@/lib/reportes/alumnas';
import { notasAlumnas } from '@/lib/reportes/columnas';
import { leerPaquetesR } from '@/lib/reportes/paquetes';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { rehacerDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

/*
 * Los tres grupos de Alumnas (spec de reportes, §6; pruebas 2, 7 y 8 de §11). Los paquetes duran 30 días: uno del 5 de
 * enero vence el 4 de febrero, y el 6 de marzo se cumplen 30 días de que se acabó.
 */

it('la nota «Vencen pronto» del Excel, con 1 día en singular (usuario, 2026-12-29)', () => {
  const nota = (venceAvisoDias: number) => (new Map(notasAlumnas({ ...DEFAULT_BOOKING_RULES, venceAvisoDias }, at('2027-03-12', '11:20'))) as Map<string, unknown>).get('Vencen pronto');
  expect(nota(1)).toBe('Lo que les queda vence en 1 día o menos.');
  expect(nota(5)).toBe('Lo que les queda vence en 5 días o menos.');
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

  it('con varios vivos nombra el que toca (ni el agotado ni, en «Sin venir», el que no ha empezado) y dice lo que le queda de ese, no la suma', async () => {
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
    // 6 de uno de 8 y otro de 8 sin empezar: del que usa le quedan 6, no 14.
    const dos = await quien('Dos de ocho');
    await db.insert(packageType).values({ key: 'ocho', name: '8 clases', priceCents: 145000, classes: 8, validityDays: 60, sortOrder: 9 });
    const enUso = await vender(dos, 'ocho', '2027-01-11');
    await ajustarPaquete(db, gerencia, { studentId: dos, packageId: enUso.packageId, quedan: 6, motivo: 'correccion' }, a('2027-01-11', '13:00'));
    await vender(dos, 'ocho', '2027-01-11');
    // Usa un Ilimitado, pero el último que vence es el Pase de la fila: se dice lo del Pase.
    const nora = await quien('Nora');
    await vender(nora, 'ilimitado', '2027-01-14'); // Vence el 13 de febrero.
    await vender(nora, 'pase', '2027-01-15'); // En fila: del 14 al 15 de febrero.
    // Vence hoy: todavía puede venir.
    const hoy = await quien('Hoy');
    await vender(hoy, '3', '2027-01-12');

    const r = await reporte('2027-02-11');
    expect(r.sinVenir.map((x) => [x.nombre, x.desde, x.paquete, x.leQuedan])).toEqual([
      ['Zoila Prueba', '2027-01-06', '20 clases', 20],
      ['Dos de ocho Prueba', '2027-01-11', '8 clases', 6],
      ['Abel Prueba', '2027-01-12', '20 clases', 20],
      ['Hoy Prueba', '2027-01-12', '3 clases', 3],
    ]);
    expect(r.vencenPronto.map((x) => [x.nombre, x.desde, x.paquete, x.leQuedan])).toEqual([
      ['Hoy Prueba', '2027-02-11', '3 clases', 3],
      ['Nora Prueba', '2027-02-15', 'Pase', 2],
      ['Mía Prueba', '2027-02-16', 'Pase', 2],
    ]);
    expect(r.noHanVuelto).toEqual([]);
  });

  it('si dos vencen el mismo día, nombra siempre el mismo, vengan como vengan de la base: el que se usaría hoy y, en «Vencen pronto», el último en usarse', async () => {
    await db.insert(packageType).values([
      { key: 'largo', name: '20 clases', priceCents: 300000, classes: 20, validityDays: 60, sortOrder: 6 },
      { key: 'otro', name: '16 clases', priceCents: 250000, classes: 16, validityDays: 50, sortOrder: 7 },
    ]);
    const dar = async (studentId: string, typeKey: string, startsOn: string) => grantPackage(db, SISTEMA, { studentId, typeKey, startsOn }, a('2027-01-04'));
    // Todos vencen el 6 de marzo, y cada pareja se guarda en los dos órdenes. Con dos de clases, primero el que empezó antes;
    // con un Ilimitado, primero el Ilimitado.
    const largo = ['largo', '2027-01-05'] as const;
    const otro = ['otro', '2027-01-15'] as const;
    const ilimitado = ['ilimitado', '2027-02-04'] as const;
    for (const [nombre, ...suyos] of [['Ana', largo, otro], ['Bea', otro, largo], ['Carla', ilimitado, otro], ['Dora', otro, ilimitado]] as const) {
      const id = await quien(nombre);
      for (const [tipo, desde] of suyos) await dar(id, tipo, desde);
    }
    expect(new Set((await db.select().from(studentPackage)).map((p) => p.expiresOn))).toEqual(new Set(['2027-03-06']));

    const r = await reporte('2027-03-03');
    expect(r.sinVenir.map((x) => [x.nombre, x.desde, x.paquete, x.leQuedan])).toEqual([
      ['Ana Prueba', '2027-01-05', '20 clases', 20],
      ['Bea Prueba', '2027-01-05', '20 clases', 20],
      ['Carla Prueba', '2027-01-15', 'Ilimitado', null],
      ['Dora Prueba', '2027-01-15', 'Ilimitado', null],
    ]);
    // Es el mismo con el que se le reservaría hoy.
    for (const x of r.sinVenir) expect(pickPackage(await loadPackages(db, x.studentId), '2027-03-03', {}, DEFAULT_BOOKING_RULES)?.name).toBe(x.paquete);
    expect(r.vencenPronto.map((x) => [x.nombre, x.desde, x.paquete, x.leQuedan])).toEqual(
      ['Ana', 'Bea', 'Carla', 'Dora'].map((n) => [`${n} Prueba`, '2027-03-06', '16 clases', 16]),
    );
  });

  it('«No han vuelto»: de la más reciente a la más vieja, igual aquí y en Alumnas, con su último paquete', async () => {
    const vieja = await quien('Vieja', '+52 998 000 0003');
    const reciente = await quien('Reciente');
    const empate = await quien('Empate'); // Se le acabó el mismo día que a Reciente: va antes, por nombre.
    const cortesia = await quien('Cortesía');
    const sueltas = await quien('Sueltas');
    const porVenir = await quien('Por venir');
    const volvio = await quien('Volvió');
    const inactiva = await quien('Inactiva');
    await vender(vieja, '3', '2027-01-03');
    await vender(cortesia, '12', '2027-01-04', true);
    for (const id of [reciente, empate, volvio, inactiva]) await vender(id, '3', '2027-01-05');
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
      { studentId: empate, nombre: 'Empate Prueba', telefono: null, desde: '2027-02-04', paquete: '3 clases', leQuedan: 0 },
      { studentId: reciente, nombre: 'Reciente Prueba', telefono: null, desde: '2027-02-04', paquete: '3 clases', leQuedan: 0 },
      { studentId: cortesia, nombre: 'Cortesía Prueba', telefono: null, desde: '2027-02-03', paquete: '12 clases', leQuedan: 0 },
      { studentId: vieja, nombre: 'Vieja Prueba', telefono: '+52 998 000 0003', desde: '2027-02-02', paquete: '3 clases', leQuedan: 0 },
    ]);
    expect(r.sinVenir).toEqual([]);
    // El filtro de Alumnas (su cuenta, su lista y sus señas) da las mismas; y una sola, lo mismo que con todas.
    const now = a('2027-03-06');
    const ellas = [empate, reciente, cortesia, vieja];
    const lista = await listaAlumnas(db, gerencia, { filtro: 'no_han_vuelto', q: '' }, now);
    const { no_han_vuelto, ...cuentas } = lista.cuentas;
    expect(no_han_vuelto).toBe(4);
    // El Inicio no lo lee ni lo enseña; lo demás, igual.
    expect(await cuentasFiltros(db, gerencia, now)).toEqual(cuentas);
    expect((await leerNumeros(db, gerencia, now)).cuentas).toEqual(cuentas);
    expect(lista.alumnas.map((x) => x.id)).toEqual(ellas);
    expect(lista.alumnas.map((x) => x.sena)).toEqual(ellas.map(() => ({ tipo: 'sin_clases' })));
    // Al buscar, el mismo orden.
    expect((await listaAlumnas(db, gerencia, { filtro: 'no_han_vuelto', q: 'cie' }, now)).alumnas.map((x) => x.id)).toEqual([reciente]);
    expect((await listaAlumnas(db, gerencia, { filtro: 'no_han_vuelto', q: 'prueba.mx' }, now)).alumnas.map((x) => x.id)).toEqual(ellas);
    // Desde qué día y por ese día, solo dentro de ese filtro; los demás, por nombre.
    expect(lista.alumnas.map((x) => x.desde)).toEqual(['2027-02-04', '2027-02-04', '2027-02-03', '2027-02-02']);
    for (const filtro of ['todas', 'sin_clases'] as const) {
      const otra = (await listaAlumnas(db, gerencia, { filtro, q: '' }, now)).alumnas;
      expect(otra.length).toBeGreaterThan(4);
      expect(otra.map((x) => x.name)).toEqual(otra.map((x) => x.name).sort((x, y) => x.localeCompare(y, 'es')));
      expect(otra.every((x) => x.desde === null)).toBe(true);
    }
    const activas = await alumnasActivas(db);
    const todas = await evaluarAlumnas(db, activas, now);
    expect(activas).toHaveLength(7);
    for (const x of activas) expect((await evaluarAlumnas(db, [x], now)).get(x.id)).toEqual(todas.get(x.id));
    // Sin leer cuándo se le acabó (la ficha y el Inicio), la seña y los demás filtros no cambian.
    const sinLeer = await evaluarAlumnas(db, activas, now, undefined, { sinAcabados: true });
    for (const x of activas) {
      const suya = todas.get(x.id)!;
      expect(sinLeer.get(x.id)).toEqual({ ...suya, datos: { ...suya.datos, seLeAcabo: null }, filtros: suya.filtros.filter((f) => f !== 'no_han_vuelto') });
    }
    // A las 11 de la noche del 5 en Cancún (en la base ya es el 6) todavía van 29 días de las del 4.
    expect((await reporte('2027-03-05', '23:00')).noHanVuelto.map((x) => x.studentId)).toEqual([cortesia, vieja]);
  });

  it('una suelta después de su paquete mueve la fecha: cuenta desde que se le acabó la suelta', async () => {
    const ana = await quien('Ana');
    await vender(ana, '3', '2027-01-05'); // Vence el 4 de febrero.
    await vender(ana, 'suelta', '2027-02-10'); // Vence el 12 de marzo.
    expect((await reporte('2027-03-06')).noHanVuelto).toEqual([]);
    expect((await reporte('2027-04-10')).noHanVuelto).toEqual([]); // 29 días
    expect((await reporte('2027-04-11')).noHanVuelto).toMatchObject([{ studentId: ana, desde: '2027-03-12', paquete: 'Clase suelta' }]);
    expect((await listaAlumnas(db, gerencia, { filtro: 'todas', q: '' }, at('2027-04-11', '12:00'))).cuentas).toMatchObject({ no_han_vuelto: 1 });
  });

  it('una venta ya hecha se juzga por lo que se vendió, aunque después cambien las clases de su tipo', async () => {
    await db.insert(packageType).values({ key: 'dos', name: '2 clases', priceCents: 40000, classes: 2, validityDays: 30, sortOrder: 6 });
    const suelta = await quien('Suelta');
    const paquete = await quien('Paquete');
    await vender(suelta, 'suelta', '2027-01-05');
    await vender(paquete, 'dos', '2027-01-05');
    await db.update(packageType).set({ classes: 2 }).where(eq(packageType.key, 'suelta'));
    await db.update(packageType).set({ classes: 1 }).where(eq(packageType.key, 'dos'));
    // La suelta sigue siendo suelta (sola no entra) y el de 2 sigue siendo paquete.
    expect((await reporte('2027-03-06')).noHanVuelto).toMatchObject([{ studentId: paquete, desde: '2027-02-04', paquete: '2 clases' }]);
    expect((await listaAlumnas(db, gerencia, { filtro: 'no_han_vuelto', q: '' }, a('2027-03-06'))).alumnas.map((x) => x.id)).toEqual([paquete]);
  });

  it('los datos de los filtros leen solo a quien ya no tiene clases: da lo mismo que leerlos de todas, cada día', async () => {
    await db.insert(packageType).values({ key: 'dos', name: '2 clases', priceCents: 40000, classes: 2, validityDays: 30, sortOrder: 6 });
    const dia = '2027-01-05';
    const con = async (nombre: string, ...tipos: string[]) => {
      const id = await quien(nombre);
      const ventas = [];
      for (const t of tipos) ventas.push(await vender(id, t, dia));
      return { id, ventas };
    };
    await quien('Sin nada');
    await con('Vencido', '3');
    await vender(await quien('Cortesía'), '3', dia, true);
    await con('Solo suelta', 'suelta');
    await con('Solo muestra', 'muestra');
    await con('Muestra y suelta', 'muestra', 'suelta');
    await con('En fila', '3', '3');
    await con('Ilimitado', 'ilimitado');
    const luego = await con('Suelta después', '3');
    const pausa = await con('En pausa', '3');
    const anulado = await con('Anulado', '3');
    const uno = await con('Uno anulado y uno no', '3', '3');
    const agotado = await con('Agotado', 'dos');
    const tarde = await con('Canceló tarde la de mañana', 'dos');
    const reserva = await con('Con reserva', 'dos');
    const suspendida = await con('Su clase se canceló', 'dos');
    const ajustar = (x: { id: string; ventas: { packageId: string }[] }, quedan: number) =>
      ajustarPaquete(db, gerencia, { studentId: x.id, packageId: x.ventas[0].packageId, quedan, motivo: 'correccion' }, a('2027-01-06'));
    await ajustar(agotado, 0);
    for (const x of [tarde, reserva, suspendida]) await ajustar(x, 1);
    for (const { packageId } of [anulado.ventas[0], uno.ventas[1]]) await db.transaction((tx) => anularPaqueteTx(tx, SISTEMA, { packageId, motivo: 'Prueba' }, a('2027-01-07')));
    const p = await requestFreeze(db, alumna(pausa.id), { studentId: pausa.id, packageId: pausa.ventas[0].packageId, fromDate: '2027-01-12', toDate: '2027-01-21', reason: 'viaje' }, a('2027-01-08'));
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, a('2027-01-09'));
    await vender(luego.id, 'suelta', '2027-02-10');
    // La última clase de su paquete, en cada caso: una por venir, otra que canceló tarde la víspera y otra que el estudio canceló (la recupera).
    await reservar(reserva.id, '2027-02-02', '2027-01-28');
    const temprano = await makeClass(db, studio, '2027-01-21', '04:00');
    const suya = await book(db, SISTEMA, { studentId: tarde.id, classId: temprano }, a('2027-01-19'));
    expect(await cancelBooking(db, alumna(tarde.id), { studentId: tarde.id, bookingId: suya.bookingId, expected: 'tarde' }, a('2027-01-20', '23:00'))).toEqual({ kind: 'tarde' });
    const cancelada = await makeClass(db, studio, '2027-01-25', '08:00');
    await book(db, SISTEMA, { studentId: suspendida.id, classId: cancelada }, a('2027-01-20'));
    expect(await cancelClass(db, SISTEMA, { classId: cancelada }, a('2027-01-21', '08:00'))).toMatchObject({ returned: 1 });
    // Una venta rehecha, y un paquete de 2 traído de Acuity con una clase restante: es lo que `leerAcabados` no mira.
    const rehecha = await con('Rehecha', '3');
    await db.transaction((tx) => anularPaqueteTx(tx, SISTEMA, { packageId: rehecha.ventas[0].packageId, motivo: 'Rehecha' }, a('2027-01-22')));
    const { saleId: nueva } = await rehacerDePrueba(db, { saleId: rehecha.ventas[0].saleId, typeKey: '3', now: a('2027-01-22') });
    await inBookingTx(db, async (tx) => {
      await lockStudentRow(tx, rehecha.id);
      await entregarVentaTx(tx, { saleId: nueva, modo: 'caja', actor: SISTEMA }, a('2027-01-22'));
    });
    expect((await db.select().from(sale).where(eq(sale.id, rehecha.ventas[0].saleId)))[0].replacedBy).toBe(nueva);
    const acuity = await quien('De Acuity');
    const traido = await grantPackage(db, SISTEMA, { studentId: acuity, typeKey: 'dos', startsOn: '2027-01-02' }, a('2027-01-22'));
    await db.update(studentPackage).set({ classes: 1 }).where(eq(studentPackage.id, traido));
    const [corrida] = await db.insert(acuityImportRun).values({ planHash: 'prueba', corte: '2027-01-22', appliedAt: at('2027-01-22', '12:00'), conteos: {} }).returning();
    await db.insert(acuityImportPackage).values({ runId: corrida.id, packageId: traido, code: 'PRUEBA', product: '2 clases', bookingsFromCut: 0, expectedBalance: 1 });

    const activas = await alumnasActivas(db);
    const seLesAcabo = new Map<string, Set<string>>();
    for (let d = '2027-01-10'; d <= '2027-04-20'; d = addDays(d, 1)) {
      const now = a(d, '23:30');
      const todos = await leerPaquetesR(db, d);
      const datos = await datosDeFiltros(db, activas, now);
      for (const x of activas) {
        const { seLeAcabo } = datos.get(x.id)!;
        expect(seLeAcabo, `${x.name}, el ${d}`).toEqual(noHaVuelto(todos.filter((y) => y.studentId === x.id)));
        if (seLeAcabo) seLesAcabo.set(x.name, (seLesAcabo.get(x.name) ?? new Set()).add(seLeAcabo.fin));
      }
    }
    expect(Object.fromEntries([...seLesAcabo].map(([n, f]) => [n, [...f]]))).toEqual({
      Agotado: ['2027-01-06'],
      'Canceló tarde la de mañana': ['2027-01-21'],
      'Cortesía': ['2027-02-04'],
      'En fila': ['2027-03-07'],
      'En pausa': ['2027-02-14'],
      'De Acuity': ['2027-02-01'],
      Rehecha: ['2027-02-21'],
      Ilimitado: ['2027-02-04'],
      'Su clase se canceló': ['2027-02-04'],
      'Suelta después': ['2027-03-12'],
      'Uno anulado y uno no': ['2027-02-04'],
      Vencido: ['2027-02-04'],
    });
  });

  it('con el plazo de las reglas', async () => {
    const ana = await quien('Ana');
    await vender(ana, '3', '2027-01-05');
    expect((await reporte('2027-02-20')).noHanVuelto).toEqual([]);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, renuevaDias: 10 } });
    expect(await reporte('2027-02-20')).toMatchObject({ noHanVuelto: [{ studentId: ana, desde: '2027-02-04' }], dias: { renuevaDias: 10 } });
  });

  it('sin «Ver las alumnas» se niega antes de leer nada', async () => {
    const sin = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    const nadie = new Proxy({}, { get: () => { throw new Error('leyó la base'); } }) as Db;
    await expect(reporteAlumnas(nadie, sin, a('2027-02-10'))).rejects.toThrow(SIN_PERMISO);
  });

  it('solo lee, y con la base vacía no hay nadie', async () => {
    expect(await reporte('2027-01-03')).toEqual({ sinVenir: [], noHanVuelto: [], vencenPronto: [], dias: { venceAvisoDias: 5, sinVenirDias: 30, renuevaDias: 30 } });
    await vender(await quien('Ana'), '3', '2027-01-05');
    const foto = async () => JSON.stringify([await db.select().from(studentPackage), await db.select().from(creditMovement), await db.select().from(student)]);
    const antes = await foto();
    await reporte('2027-03-10');
    expect(await foto()).toBe(antes);
  });
});
