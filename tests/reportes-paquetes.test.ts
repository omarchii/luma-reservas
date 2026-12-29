// tests/reportes-paquetes.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { acuityImportPackage, creditMovement, packageType, sale, setting, student, studentPackage } from '@/db/schema';
import { NOMBRE_BORRADA } from '@/lib/alumna-borrada';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { ACUITY_DESCUENTA_AL_RESERVAR } from '@/lib/acuity/paquetes';
import { armarPlan, correosDeLosDatos } from '@/lib/acuity/plan';
import { borrarAlumna, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { inBookingTx, lockStudentRow } from '@/lib/booking/core';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { addDays } from '@/lib/booking/time';
import { entregarVentaTx } from '@/lib/dinero/entrega';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { ajustarPaquete, devolverClase } from '@/lib/equipo/saldo';
import { leerPaquetesR, primerasVentas, proporcion, renovaciones, reportePaquetes, resultadoDeMuestra, type PaqueteR } from '@/lib/reportes/paquetes';
import { periodoDe, type Seleccion } from '@/lib/reportes/periodo';
import { ESCENA, EXPORTADO_EL, datosDeEscena, escenaAcuity } from './helpers/acuity';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { rehacerDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));

/*
 * Renovación y de muestra a paquete (spec de reportes, §7.2 y §7.3; pruebas 6, 7 y 8 de §11). El reloj de la prueba se
 * mueve con cada paso y la base lo sigue, como en `reportes-fin-de-paquete`. Los paquetes duran 30 días: uno del 5 de
 * enero vence el 4 de febrero, y su plazo de 30 días llega al 6 de marzo.
 */

const pq = (id: string, dado: string, fin: string | null, o: Partial<PaqueteR> = {}): PaqueteR => ({
  id, studentId: 'a', name: id, expiresOn: fin ?? '2099-01-01', fin, dado, deAcuity: false, muestra: false, suelta: false, cortesia: false, ...o,
});
const res = (ps: PaqueteR[], hoy: string, dias = 30) => renovaciones(ps, hoy, dias).map((r) => `${r.paquete.id} ${r.resultado} ${r.renovadoPor ?? '-'}`).sort();

describe('renovaciones, la cuenta', () => {
  it('el día 30 renovó y el 31 no; sin otro, a tiempo hasta el día 30', () => {
    const p = pq('p', '2027-01-05', '2027-02-04');
    expect(res([p, pq('q', '2027-03-06', null)], '2027-03-20')).toEqual(['p renovo q']);
    expect(res([p, pq('q', '2027-03-07', null)], '2027-03-20')).toEqual(['p no_renovo -']);
    expect(res([p], '2027-03-06')).toEqual(['p a_tiempo -']);
    expect(res([p], '2027-03-07')).toEqual(['p no_renovo -']);
    // Con otro plazo, otro día.
    expect(res([p], '2027-02-12', 7)).toEqual(['p no_renovo -']);
  });
  it('el que sigue llegó tarde: no renovó, y no queda a tiempo', () => {
    expect(res([pq('p', '2027-01-05', '2027-02-04'), pq('q', '2027-02-20', null)], '2027-02-20', 7)).toEqual(['p no_renovo -']);
  });
  it('en el mismo día manda el que se acaba antes y luego el id, en cualquier orden de filas', () => {
    const [b, a, c] = [pq('b', '2027-01-05', '2027-02-04'), pq('a', '2027-01-05', '2027-02-10'), pq('c', '2027-01-05', '2027-02-10')];
    for (const ps of [[b, a, c], [c, a, b], [a, c, b]]) expect(res(ps, '2027-02-20')).toEqual(['a renovo c', 'b renovo a', 'c a_tiempo -']);
  });
  it('primero los de Acuity por cuándo se acaban, aunque uno de LÜMA se diera y se acabara antes; el vivo, por su vencimiento', () => {
    const ps = [
      pq('luma', '2026-11-15', '2027-01-10'),
      pq('larga', '2026-12-01', null, { deAcuity: true, expiresOn: '2027-02-10' }),
      pq('corta', '2026-12-20', '2027-01-20', { deAcuity: true }),
    ];
    expect(res(ps, '2027-01-25')).toEqual(['corta renovo larga', 'luma a_tiempo -']);
    expect(res(ps.map((p) => (p.id === 'larga' ? { ...p, fin: '2027-02-10' } : p)), '2027-02-12')).toEqual(['corta renovo larga', 'larga renovo luma', 'luma no_renovo -']);
  });
  it('entre los de Acuity manda su fin de verdad, no su vencimiento', () => {
    // El de febrero se terminó en enero, antes de que venciera el otro.
    const ps = [
      pq('usado', '2026-12-01', '2027-01-10', { deAcuity: true, expiresOn: '2027-02-10' }),
      pq('vencido', '2026-12-05', '2027-01-20', { deAcuity: true, expiresOn: '2027-01-20' }),
    ];
    expect(res(ps, '2027-01-25')).toEqual(['usado renovo vencido', 'vencido a_tiempo -']);
  });
  it('dos alumnas no se mezclan', () => {
    expect(res([pq('p', '2027-01-05', '2027-02-04'), pq('q', '2027-02-05', null, { studentId: 'b' })], '2027-02-10')).toEqual(['p a_tiempo -']);
  });
});

describe('proporción, muestra y cadena de ventas', () => {
  it('sin porcentaje mientras haya alguna a tiempo, ni sin ninguna', () => {
    expect(proporcion(['renovo', 'renovo', 'renovo', 'no_renovo', 'no_renovo'])).toEqual({ si: 3, aTiempo: 0, no: 2, de: 5, pct: 60 });
    expect(proporcion(['renovo', 'a_tiempo', 'no_renovo'])).toEqual({ si: 1, aTiempo: 1, no: 1, de: 3, pct: null });
    expect(proporcion(['compro', 'no_compro', 'no_compro'])).toEqual({ si: 1, aTiempo: 0, no: 2, de: 3, pct: 33 });
    expect(proporcion(['renovo', 'renovo', 'no_renovo']).pct).toBe(67);
    expect(proporcion([])).toEqual({ si: 0, aTiempo: 0, no: 0, de: 0, pct: null });
  });
  it('muestra: comprar antes de tomarla y el día 30 valen; el 31 no; la suelta sí, la cortesía no', () => {
    const m = (ps: PaqueteR[], hoy = '2027-03-20') => resultadoDeMuestra('2027-02-01', ps, hoy, 30);
    expect(m([pq('p', '2027-01-20', null)])).toBe('compro');
    expect(m([pq('p', '2027-03-03', null)])).toBe('compro');
    expect(m([pq('p', '2027-03-04', null)])).toBe('no_compro');
    expect(m([pq('p', '2027-02-02', null, { suelta: true })])).toBe('compro');
    expect(m([pq('p', '2027-02-02', null, { cortesia: true }), pq('m', '2027-01-30', null, { muestra: true })])).toBe('no_compro');
    expect(m([], '2027-03-03')).toBe('a_tiempo');
    expect(m([], '2027-03-04')).toBe('no_compro');
  });
  it('la primera venta de la cadena, por larga que sea', () => {
    const v = (id: string, replacedBy: string, dia: string) => ({ id, replacedBy, createdAt: at(dia, '10:00') });
    const primeras = primerasVentas([v('b', 'c', '2027-04-02'), v('a', 'b', '2027-03-01'), v('x', 'y', '2027-01-01')]);
    expect(primeras).toEqual(new Map([['c', at('2027-03-01', '10:00')], ['b', at('2027-03-01', '10:00')], ['y', at('2027-01-01', '10:00')]]));
  });
});

describe('con ventas de verdad', () => {
  let db: Db;
  let studio: Studio;
  let ana: string;
  let gerencia: Equipo;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-02', '08:00') });
    db = await createTestDb();
    studio = await makeStudio(db);
    await db.insert(packageType).values({ key: 'suelta', name: 'Clase suelta', priceCents: 25000, classes: 1, validityDays: 30, sortOrder: 5 });
    ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ lastName: 'Prueba', phone: '+52 998 000 0001' }).where(eq(student.id, ana));
    gerencia = await makeEquipo(db, 'duena');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const a = (dia: string, hora = '12:00') => {
    const t = at(dia, hora);
    vi.setSystemTime(t);
    return t;
  };
  const vender = (typeKey: string, dia: string, o: { hora?: string; cortesia?: boolean; de?: string } = {}) =>
    ventaDeCajaDePrueba(db, { studentId: o.de ?? ana, typeKey, cortesia: o.cortesia, now: a(dia, o.hora) });
  const anular = (studentId: string, packageId: string, now: Date) =>
    inBookingTx(db, async (tx) => {
      await lockStudentRow(tx, studentId);
      await anularPaqueteTx(tx, { kind: 'equipo', id: gerencia.id }, { packageId, motivo: 'Se rehízo' }, now);
    });
  /** Como Rehacer: anula el paquete viejo, hace la venta nueva y la entrega. */
  const rehacer = async (v: { saleId: string; packageId: string }, typeKey: string, dia: string) => {
    const now = a(dia);
    await anular(ana, v.packageId, now);
    const { saleId } = await rehacerDePrueba(db, { saleId: v.saleId, typeKey, now });
    await inBookingTx(db, async (tx) => {
      await lockStudentRow(tx, ana);
      await entregarVentaTx(tx, { saleId, modo: 'caja', actor: SISTEMA }, now);
    });
    const [p] = await db.select({ id: studentPackage.id }).from(studentPackage).orderBy(studentPackage.createdAt).then((ps) => ps.slice(-1));
    return { saleId, packageId: p.id };
  };
  const reservar = async (dia: string, el = addDays(dia, -1), de = ana, hora = '08:00') => {
    const classId = await makeClass(db, studio, dia, hora);
    return book(db, SISTEMA, { studentId: de, classId }, a(el, '07:00'));
  };
  const toma = async (dia: string, o: { falta?: boolean; de?: string } = {}) => {
    const r = await reservar(dia, undefined, o.de);
    if (o.falta) await markAttendance(db, { kind: 'equipo', id: gerencia.id }, { bookingId: r.bookingId, mark: 'falta' }, a(dia, '08:30'));
    await closeFinishedClasses(db, a(dia, '10:00'));
    return r;
  };
  const quedan = (packageId: string, n: number, dia: string, hora?: string, de = ana) =>
    ajustarPaquete(db, gerencia, { studentId: de, packageId, quedan: n, motivo: 'correccion' }, a(dia, hora));
  const mes = (dia: string): Seleccion => ({ tipo: 'mes', dia });
  const reporte = (hoy: string, s: Seleccion = mes(hoy), e: Equipo = gerencia, hora?: string) => reportePaquetes(db, e, periodoDe(s, hoy)!, a(hoy, hora));
  /** Cada renglón del periodo, en corto. */
  const corto = async (hoy: string, s?: Seleccion) => (await reporte(hoy, s)).renglones.map((r) => `${r.fin} ${r.paquete}: ${r.resultado} ${r.renovadoPor ?? '-'}`);

  it('compró antes del fin; dos en fila, cada uno renueva a uno; lista de a tiempo con su celular', async () => {
    const p1 = await vender('3', '2027-01-05');
    const p2 = await vender('12', '2027-01-05', { hora: '13:00' });
    expect(await corto('2027-02-10')).toEqual(['2027-02-04 3 clases: renovo 12 clases']);
    // El de la fila empezó el 5 de febrero y vence el 7 de marzo.
    const r = await reporte('2027-03-20');
    expect(r.renglones).toEqual([
      { studentId: ana, nombre: 'Ana Prueba', telefono: '+52 998 000 0001', activa: true, packageId: p2.packageId, paquete: '12 clases', fin: '2027-03-07', resultado: 'a_tiempo', renovadoPor: null },
    ]);
    expect(r.aTiempoHoy).toEqual(r.renglones);
    expect(r.renovacion).toEqual({ si: 0, aTiempo: 1, no: 0, de: 1, pct: null });
    expect((await reporte('2027-03-20', mes('2027-02-01'))).renglones[0]).toMatchObject({ packageId: p1.packageId, resultado: 'renovo' });
  });

  it('el día 30 y el 31, a la hora de Cancún', async () => {
    await vender('3', '2027-01-05');
    await vender('12', '2027-03-06', { hora: '23:30' }); // En la base ya es el 7.
    expect(await corto('2027-03-20', mes('2027-02-01'))).toEqual(['2027-02-04 3 clases: renovo 12 clases']);
    const bea = await makeStudent(db, 'Bea');
    await vender('3', '2027-01-05', { de: bea });
    await vender('12', '2027-03-07', { hora: '00:05', de: bea });
    const r = await reporte('2027-03-20', mes('2027-02-01'));
    expect(r.renglones.map((x) => [x.nombre, x.resultado])).toEqual([['Ana Prueba', 'renovo'], ['Bea', 'no_renovo']]);
    expect(r.renovacion).toEqual({ si: 1, aTiempo: 0, no: 1, de: 2, pct: 50 });
    expect(r.aTiempoHoy).toEqual([]);
  });

  it('una cortesía en medio ni renueva ni pide renovación', async () => {
    await vender('3', '2027-01-05');
    await vender('12', '2027-02-10', { cortesia: true });
    expect(await corto('2027-02-20')).toEqual(['2027-02-04 3 clases: a_tiempo -']);
    await vender('3', '2027-03-01');
    expect(await corto('2027-03-20', mes('2027-02-01'))).toEqual(['2027-02-04 3 clases: renovo 3 clases']);
    // La cortesía venció el 12 de marzo: no sale.
    expect(await corto('2027-03-20')).toEqual([]);
  });

  it('una venta anulada con su paquete no renueva', async () => {
    await vender('3', '2027-01-05');
    const v = await vender('12', '2027-02-10');
    await anular(ana, v.packageId, a('2027-02-11'));
    expect(await corto('2027-02-20')).toEqual(['2027-02-04 3 clases: a_tiempo -']);
  });

  it('una venta rehecha dos veces, ya pasado el plazo, conserva su fecha', async () => {
    await vender('3', '2027-01-05');
    const v = await vender('3', '2027-03-01');
    const v2 = await rehacer(v, '3', '2027-03-20');
    const v3 = await rehacer(v2, '3', '2027-04-02');
    expect((await leerPaquetesR(db, '2027-04-02')).find((p) => p.id === v3.packageId)).toMatchObject({ dado: '2027-03-01' });
    expect(await corto('2027-04-02', mes('2027-02-01'))).toEqual(['2027-02-04 3 clases: renovo 3 clases']);
  });

  it('una venta rehecha a otra alumna cuenta desde la primera, para la que se quedó con el paquete', async () => {
    const bea = await makeStudent(db, 'Bea');
    await vender('3', '2027-01-05');
    const mal = await vender('12', '2027-03-01', { de: bea });
    const now = a('2027-03-20');
    await anular(bea, mal.packageId, now);
    const bien = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', now });
    await db.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: 'gerencia', voidKind: 'rehecha', voidNote: 'Era de Ana', replacedBy: bien.saleId }).where(eq(sale.id, mal.saleId));
    const r = await reporte('2027-03-20', mes('2027-02-01'));
    expect(r.renglones).toMatchObject([{ studentId: ana, resultado: 'renovo', renovadoPor: '12 clases' }]);
  });

  it('un paquete vencido y revivido después de renovar sigue renovado por el mismo', async () => {
    const p1 = await vender('3', '2027-01-05');
    const falto = await toma('2027-01-10', { falta: true });
    const p2 = await vender('12', '2027-02-20');
    await devolverClase(db, gerencia, { studentId: ana, bookingId: falto.bookingId, motivo: 'error_nuestro', dias: 7 }, a('2027-03-10'));
    expect((await reporte('2027-03-10', mes('2027-02-01'))).renglones).toEqual([]);
    const r = await reporte('2027-04-01', mes('2027-03-01'));
    expect(r.renglones.map((x) => [x.packageId, x.resultado, x.renovadoPor])).toEqual([
      [p2.packageId, 'a_tiempo', null],
      [p1.packageId, 'renovo', '12 clases'],
    ]);
  });

  it('la suelta renueva aunque se use antes de que se acabe el paquete, y no pide renovación', async () => {
    // Con su última clase apartada para el 12, compra una suelta y la toma el 9.
    const p = await vender('3', '2027-01-05');
    await quedan(p.packageId, 1, '2027-01-05', '13:00');
    await reservar('2027-01-12', '2027-01-06');
    const suelta = await vender('suelta', '2027-01-07');
    await toma('2027-01-09');
    await closeFinishedClasses(db, a('2027-01-12', '10:00'));
    const leidos = await leerPaquetesR(db, '2027-01-12');
    expect(leidos.find((x) => x.id === suelta.packageId)).toMatchObject({ suelta: true, fin: '2027-01-09' });
    expect(leidos.find((x) => x.id === p.packageId)).toMatchObject({ suelta: false, fin: '2027-01-12' });
    expect(await corto('2027-01-20')).toEqual(['2027-01-12 3 clases: renovo Clase suelta']);
  });

  it('la suelta se conoce por lo que se vendió, aunque su tipo cambie después; sin venta, por su tipo', async () => {
    const v = await vender('suelta', '2027-01-05');
    await db.update(packageType).set({ classes: 2 }).where(eq(packageType.key, 'suelta'));
    const de = async (id: string) => (await leerPaquetesR(db, '2027-01-06')).find((p) => p.id === id)!;
    expect(await de(v.packageId)).toMatchObject({ suelta: true, cortesia: false, muestra: false, dado: '2027-01-05' });
    const [t] = await db.select().from(packageType).where(eq(packageType.key, '3'));
    const [sinVenta] = await db.insert(studentPackage).values({ studentId: ana, typeId: t.id, name: '3 clases', classes: 1, startsOn: '2027-01-05', expiresOn: '2027-02-04', validityDays: 30, origin: 'script' }).returning();
    expect(await de(sinVenta.id)).toMatchObject({ suelta: false });
    const m = await vender('muestra', '2027-01-06');
    expect(await de(m.packageId)).toMatchObject({ muestra: true, suelta: false });
  });

  it('canceló tarde la clase de mañana, que era la última: hoy no sale en nada; mañana, sí', async () => {
    const p = await vender('3', '2027-01-25');
    await quedan(p.packageId, 1, '2027-01-26');
    const r = await reservar('2027-02-10', '2027-02-08', ana, '05:00');
    expect(await cancelBooking(db, alumna(ana), { studentId: ana, bookingId: r.bookingId, expected: 'tarde' }, a('2027-02-09', '23:30'))).toEqual({ kind: 'tarde' });
    const hoy = await reporte('2027-02-09', mes('2027-02-09'), gerencia, '23:40');
    expect([hoy.renglones, hoy.aTiempoHoy, hoy.renovacion.de]).toEqual([[], [], 0]);
    expect((await reporte('2027-02-10')).aTiempoHoy).toMatchObject([{ fin: '2027-02-10', resultado: 'a_tiempo' }]);
  });

  it('cambio de mes: lo que se acabó el 31 a las 11 de la noche es de enero', async () => {
    const p = await vender('3', '2027-01-10');
    await quedan(p.packageId, 0, '2027-01-31', '23:30');
    expect(await corto('2027-02-05', mes('2027-01-01'))).toEqual(['2027-01-31 3 clases: a_tiempo -']);
    expect(await corto('2027-02-05')).toEqual([]);
    // «A tiempo» es de hoy, no del periodo.
    expect((await reporte('2027-02-05')).aTiempoHoy).toHaveLength(1);
  });

  it('comparación y último mes completo: solo desde que hubo clases', async () => {
    await vender('3', '2027-01-05');
    // Sin ninguna clase cerrada no hay mes ni comparación.
    expect(await reporte('2027-03-20')).toMatchObject({ ultimoMes: null, anterior: null, muestraAnterior: null, primeraClase: null });
    await vender('12', '2027-03-20');
    await toma('2027-03-21');
    // El último mes completo, febrero, es de antes de la primera clase (21 de marzo).
    expect(await reporte('2027-04-10')).toMatchObject({ ultimoMes: null, primeraClase: '2027-03-21' });
    // Marzo ya es un mes completo, pero abril no se compara con él ni él con febrero: empezó antes de la primera clase.
    expect((await reporte('2027-05-10')).ultimoMes).toMatchObject({ mes: { desde: '2027-03-01', hasta: '2027-03-31' }, anterior: null });
    expect(await reporte('2027-05-10', mes('2027-04-01'))).toMatchObject({ anterior: null, muestraAnterior: null });
    const mayo = await reporte('2027-05-10');
    expect([mayo.anterior, mayo.muestraAnterior]).toEqual([expect.objectContaining({ de: 0 }), expect.objectContaining({ de: 0 })]);
  });

  it('el último mes completo lleva su porcentaje y el del mes anterior', async () => {
    const bea = await makeStudent(db, 'Bea');
    await vender('3', '2027-01-02');
    await toma('2027-01-04');
    await vender('3', '2027-01-20', { de: bea }); // Vence el 19 de febrero.
    await vender('12', '2027-02-01', { hora: '13:00' }); // Vence el 3 de marzo; el de Ana, el 1 de febrero.
    const r = await reporte('2027-04-01');
    expect(r.ultimoMes).toEqual({ mes: { desde: '2027-02-01', hasta: '2027-02-28' }, renovacion: { si: 1, aTiempo: 0, no: 1, de: 2, pct: 50 }, anterior: null });
    const abril = await reporte('2027-05-01');
    expect(abril.ultimoMes).toMatchObject({ mes: { desde: '2027-03-01', hasta: '2027-03-31' }, renovacion: { si: 0, no: 1, de: 1, pct: 0 }, anterior: { si: 1, no: 1, pct: 50 } });
  });

  it('cada número lleva lo de su periodo: el que se ve y el anterior, en renovación y en muestra', async () => {
    const [bea, caro, dora, eli, fer] = [await makeStudent(db, 'Bea'), await makeStudent(db, 'Caro'), await makeStudent(db, 'Dora'), await makeStudent(db, 'Eli'), await makeStudent(db, 'Fer')];
    // Acaban en febrero las tres; renuevan Ana y Bea.
    await vender('3', '2027-01-05');
    await vender('3', '2027-01-06', { de: bea });
    await vender('3', '2027-01-07', { de: caro });
    await toma('2027-01-08', { de: caro }); // La primera clase: una de paquete, no una muestra.
    // La muestra de febrero compró una suelta, que no pide renovación.
    await vender('muestra', '2027-02-01', { de: dora });
    await toma('2027-02-03', { de: dora });
    await vender('suelta', '2027-02-10', { de: dora });
    // Acaban en marzo la segunda de Ana (el 12) y la de Bea (el 22); solo Bea renueva.
    await vender('3', '2027-02-10');
    await vender('3', '2027-02-20', { de: bea });
    // Las dos muestras de marzo no compraron.
    await vender('muestra', '2027-03-01', { de: eli });
    await toma('2027-03-02', { de: eli });
    await vender('muestra', '2027-03-01', { de: fer });
    await toma('2027-03-03', { de: fer });
    await vender('12', '2027-03-25', { de: bea });

    const r = await reporte('2027-04-20', mes('2027-03-01'));
    expect(r.renovacion).toEqual({ si: 1, aTiempo: 0, no: 1, de: 2, pct: 50 });
    expect(r.anterior).toEqual({ si: 2, aTiempo: 0, no: 1, de: 3, pct: 67 });
    expect(r.muestra).toEqual({ si: 0, aTiempo: 0, no: 2, de: 2, pct: 0 });
    expect(r.muestraAnterior).toEqual({ si: 1, aTiempo: 0, no: 0, de: 1, pct: 100 });
    // Una clase tomada con un paquete que no es muestra no entra en «de muestra a paquete».
    expect((await reporte('2027-04-20', mes('2027-01-01'))).renglonesMuestra).toEqual([]);
  });

  it('cada plazo con su regla: `renuevaDias` en la renovación y el último mes, `nuevaDias` en la muestra', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, renuevaDias: 10, nuevaDias: 20 } });
    const [bea, caro] = [await makeStudent(db, 'Bea'), await makeStudent(db, 'Caro')];
    await vender('3', '2027-01-05');
    await toma('2027-01-08');
    await vender('muestra', '2027-02-08', { de: bea });
    await toma('2027-02-10', { de: bea });
    await vender('muestra', '2027-02-01', { de: caro });
    await toma('2027-02-03', { de: caro });
    // Se acabó el 4 de febrero: el 14 es el día 10 y el 15, el 11.
    expect(await reporte('2027-02-14')).toMatchObject({ aTiempoHoy: [{}], renuevaDias: 10 });
    expect((await reporte('2027-02-15')).aTiempoHoy).toEqual([]);
    const r = await reporte('2027-02-27', mes('2027-02-01')); // 23 días de Ana, 17 de la muestra de Bea, 24 de la de Caro.
    expect(r.renglones.map((x) => x.resultado)).toEqual(['no_renovo']);
    expect(r.renglonesMuestra.map((x) => `${x.nombre} ${x.resultado}`)).toEqual(['Bea a_tiempo', 'Caro no_compro']);
    // Con 10 días, febrero queda completo el 11 de marzo; con 20 o 30 seguiría siendo enero.
    expect((await reporte('2027-03-10')).ultimoMes).toMatchObject({ mes: { desde: '2027-01-01' } });
    expect((await reporte('2027-03-11')).ultimoMes).toMatchObject({ mes: { desde: '2027-02-01' }, renovacion: { si: 0, no: 1, pct: 0 } });
  });

  it('un mes que termina el mismo día de la primera clase ya cuenta como mes', async () => {
    await vender('3', '2027-01-29');
    await toma('2027-01-31');
    expect((await reporte('2027-03-02')).ultimoMes).toBeNull(); // Todavía es diciembre.
    expect((await reporte('2027-03-03')).ultimoMes).toMatchObject({ mes: { desde: '2027-01-01', hasta: '2027-01-31' }, anterior: null });
  });

  it('las que se acabaron el mismo día van por nombre, con sus acentos', async () => {
    // Los ids van al revés que los nombres: sin el nombre saldrían Zoe, Berta, Ángela.
    for (const [id, name] of [['a1', 'Zoe'], ['b2', 'Berta'], ['c3', 'Ángela']]) {
      await db.insert(student).values({ id, name, email: `${id}@prueba.mx` });
      await vender('3', '2027-01-05', { de: id });
    }
    expect((await reporte('2027-02-10')).renglones.map((x) => x.nombre)).toEqual(['Ángela', 'Berta', 'Zoe']);
  });

  it('de muestra a paquete: antes de tomarla, suelta, cortesía, a tiempo; la anulada y la que faltó no entran', async () => {
    const quien = async (nombre: string) => makeStudent(db, nombre);
    const [antes, suelta, cortesia, nada, anulada, falto] = [await quien('Antes'), await quien('Suelta'), await quien('Cortesía'), await quien('Nada'), await quien('Anulada'), await quien('Faltó')];
    const muestra = async (de: string, compra: string, clase: string, o: { falta?: boolean } = {}) => {
      const v = await vender('muestra', compra, { de });
      await toma(clase, { de, ...o });
      return v;
    };
    await vender('muestra', '2027-02-01', { de: antes });
    await vender('3', '2027-02-02', { de: antes });
    await toma('2027-02-03', { de: antes });
    await muestra(suelta, '2027-02-02', '2027-02-04');
    await vender('suelta', '2027-02-10', { de: suelta });
    await muestra(cortesia, '2027-02-03', '2027-02-05');
    await vender('12', '2027-02-10', { de: cortesia, cortesia: true });
    await muestra(nada, '2027-02-04', '2027-02-28');
    const v = await muestra(anulada, '2027-02-05', '2027-02-08');
    await anular(anulada, v.packageId, a('2027-02-09'));
    await muestra(falto, '2027-02-08', '2027-02-11', { falta: true });

    const febrero = await reporte('2027-03-10', mes('2027-02-01'));
    expect(febrero.renglonesMuestra.map((x) => `${x.dia} ${x.nombre} ${x.resultado}`)).toEqual([
      '2027-02-28 Nada a_tiempo', '2027-02-05 Cortesía no_compro', '2027-02-04 Suelta compro', '2027-02-03 Antes compro',
    ]);
    expect(febrero.muestra).toEqual({ si: 2, aTiempo: 1, no: 1, de: 4, pct: null });
    expect((await reporte('2027-03-31', mes('2027-02-01'))).muestra).toEqual({ si: 2, aTiempo: 0, no: 2, de: 4, pct: 50 });
    expect((await reporte('2027-03-10')).muestra.de).toBe(0);
    // Ni la muestra ni la suelta piden renovación.
    expect(febrero.renglones).toEqual([]);
  });

  it('una cuenta desactivada cuenta igual y sale solo con su nombre', async () => {
    await vender('muestra', '2027-01-05');
    await toma('2027-01-07');
    await vender('3', '2027-01-08');
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    const r = await reporte('2027-02-10');
    expect(r.aTiempoHoy).toMatchObject([{ nombre: 'Ana Prueba', telefono: null, activa: false, fin: '2027-02-07' }]);
    expect(r.renovacion.de).toBe(1);
    expect((await reporte('2027-02-10', mes('2027-01-01'))).renglonesMuestra).toMatchObject([{ nombre: 'Ana Prueba', telefono: null, activa: false }]);
  });

  it('una alumna borrada no enseña ni su nombre', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba-larga-y-al-azar');
    await vender('muestra', '2027-01-05');
    await toma('2027-01-07');
    await vender('3', '2027-01-08');
    const [{ email }] = await db.select({ email: student.email }).from(student).where(eq(student.id, ana));
    const now = a('2027-02-10');
    const plan = await planBorrarAlumna(db, email, now, { renuncia: true });
    expect(await borrarAlumna(db, { correo: email, codigo: plan!.codigo, renuncia: true }, now)).not.toBeNull();
    const r = await reporte('2027-02-10', { tipo: 'fechas', desde: '2027-01-01', hasta: '2027-02-10' });
    expect(r.renglonesMuestra).toMatchObject([{ nombre: NOMBRE_BORRADA, telefono: null, activa: false }]);
    expect(r.renglones).toMatchObject([{ nombre: NOMBRE_BORRADA, telefono: null, activa: false }]);
    expect(JSON.stringify(r)).not.toMatch(/Ana|Prueba|998/);
  });

  it('sin «Ver las alumnas» se niega antes de leer nada', async () => {
    const sin = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    const nadie = new Proxy({}, { get: () => { throw new Error('leyó la base'); } }) as Db;
    await expect(reportePaquetes(nadie, sin, periodoDe(mes('2027-02-01'), '2027-02-10')!, a('2027-02-10'))).rejects.toThrow(SIN_PERMISO);
  });

  it('solo lee, y con la base vacía todo va en ceros', async () => {
    const vacio = { si: 0, aTiempo: 0, no: 0, de: 0, pct: null };
    expect(await reporte('2027-01-03')).toEqual({ renovacion: vacio, anterior: null, renglones: [], aTiempoHoy: [], muestra: vacio, muestraAnterior: null, renglonesMuestra: [], ultimoMes: null, primeraClase: null, renuevaDias: 30 });
    await vender('3', '2027-01-05');
    const foto = async () => JSON.stringify([await db.select().from(studentPackage), await db.select().from(creditMovement), await db.select().from(sale), await db.select().from(student)]);
    const antes = await foto();
    await reporte('2027-02-10');
    expect(await foto()).toBe(antes);
  });
});

describe('con lo importado de Acuity', () => {
  let db: Db;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: ESCENA.ahora });
    db = await createTestDb();
  });
  afterEach(() => vi.useRealTimers());

  it('dos vivos a la vez: el que se acaba antes queda renovado por el otro; el de 8 con una restante no es suelta, y la suelta sí', async () => {
    await escenaAcuity(db);
    const { corte, ahora } = ESCENA;
    const base = datosDeEscena();
    const de = { correo: 'nueva@ejemplo.mx', nombreDeQuien: 'Nora Nueva', producto: '8 clases', tipos: ['Reformer grupal'] };
    const datos = {
      ...base,
      clientas: base.clientas.filter((c) => ['nueva@ejemplo.mx', 'suelta@ejemplo.mx'].includes(c.correo)),
      // La que dura más se compró primero: no manda la compra, sino cuándo se acaban.
      paquetes: [
        { ...de, codigo: 'LARGA', restantes: 5, venceEl: '2027-01-31', compradoEl: '2026-12-01', fila: 2 },
        { ...de, codigo: 'CORTA', restantes: 1, venceEl: '2027-01-20', compradoEl: '2026-12-20', fila: 3 },
      ],
      // Una cita pagada sin código: el importador la trae como clase suelta, sin venta.
      reservas: base.reservas.filter((r) => r.idAcuity === 'A-5'),
    };
    const foto = await fotoDeLaBase(db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), ahora);
    const plan = armarPlan(datos, foto, { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR });
    await aplicarPlan(db, datos, { corte, exportHora: EXPORTADO_EL, planHash: plan.hash, planSeco: plan }, ahora);
    const traidos = await db.select({ code: acuityImportPackage.code, id: acuityImportPackage.packageId, classes: studentPackage.classes }).from(acuityImportPackage).innerJoin(studentPackage, eq(studentPackage.id, acuityImportPackage.packageId));
    const id = (code: string) => traidos.find((t) => t.code === code)!.id;
    expect(traidos.find((t) => t.code === 'CORTA')!.classes).toBe(1);

    const leidos = await leerPaquetesR(db, '2027-01-25');
    expect(leidos.find((p) => p.id === id('CORTA'))).toMatchObject({ deAcuity: true, suelta: false, dado: '2026-12-20', fin: '2027-01-20' });
    expect(leidos.find((p) => p.id === id('LARGA'))).toMatchObject({ deAcuity: true, suelta: false, dado: '2026-12-01', fin: null });

    expect(leidos.find((p) => p.id === id('suelta:A-5'))).toMatchObject({ deAcuity: true, suelta: true, muestra: false, cortesia: false });

    const [nora] = await db.select({ id: student.id }).from(student).where(eq(student.email, 'nueva@ejemplo.mx'));
    const gerencia = await makeEquipo(db, 'duena');
    const enero = async (dia: string) => {
      vi.setSystemTime(at(dia, '12:00'));
      const r = await reportePaquetes(db, gerencia, periodoDe({ tipo: 'mes', dia: '2027-01-01' }, dia)!, at(dia, '12:00'));
      return r.renglones.filter((x) => x.studentId === nora.id).map((x) => [x.packageId, x.resultado]);
    };
    expect(await enero('2027-01-25')).toEqual([[id('CORTA'), 'renovo']]);
    expect(await enero('2027-02-05')).toEqual([[id('LARGA'), 'a_tiempo'], [id('CORTA'), 'renovo']]);
    vi.setSystemTime(at('2027-02-10', '12:00'));
    await ventaDeCajaDePrueba(db, { studentId: nora.id, typeKey: '8', now: at('2027-02-10', '12:00') });
    expect(await enero('2027-02-12')).toEqual([[id('LARGA'), 'renovo'], [id('CORTA'), 'renovo']]);
  });
});
