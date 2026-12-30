import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { eq, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { booking, classSession, nominaClase, nominaCorreccion, nominaDiferencia, nominaFrecuencia, nominaPago, nominaSueldoPeriodo, nominaTarifa, nominaRegla, setting, teamMember } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { abrirClase } from '@/lib/booking/clase-extra';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach } from '@/lib/booking/class-move';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { guardarHorario, leerHorario } from '@/lib/equipo/horario';
import { DEFAULT_REGLAS_NOMINA, REGLAS_NOMINA_KEY, getReglasNomina, reglasNominaDe } from '@/lib/nomina/ajustes-guardados';
import {
  abiertosHasta, anterioresAbiertos, calendarioDe, coachesCon, cuentaCon, cuentaDePeriodo, datosDeCoach, frenosDePeriodo, leerBase, leerClases, leerDatos, periodoCerrado, periodosAbiertos, rangoDe,
} from '@/lib/nomina/leer';
import { periodoEn } from '@/lib/nomina/periodos';
import type { Freno, PeriodoN, Renglon } from '@/lib/nomina/tipos';
import { memoryStorage } from '@/lib/photos/storage';
import { isSettingKey } from '@/lib/settings/schemas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { LUNES, claseEn, de, semanaDePrueba } from './helpers/horario';
import { EMPIEZA, bono, cerrarDePrueba, clase, empezado, otraCoach, quienCobra, regla, sueldo, tarifa } from './helpers/nomina';

/* La lectura del pago a coaches (spec 4c §4.4, §7 y §11; pruebas 4 a 6 y 11 de §12). */

const Q = (desde: string, hasta: string): PeriodoN => ({ desde, hasta, cada: 'quincena', corto: false });
const ENE1 = Q('2027-01-01', '2027-01-15');
const ENE2 = Q('2027-01-16', '2027-01-31');
const FEB1 = Q('2027-02-01', '2027-02-15');
/** Con la primera quincena de enero ya terminada. */
const EL16 = at('2027-01-16', '10:00');
const quien = { por: 'Ana', porId: 'prueba', createdAt: EL16 };

let db: Db;
let st: Studio;
let gaby: string;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
});
const enero = () => leerClases(db, { desde: '2027-01-01', hasta: '2027-01-31' });
const cuentaDe = async (p: PeriodoN, now = EL16) => cuentaDePeriodo(db, await leerBase(db), p, now);
const frenosDe = async (p: PeriodoN, now = EL16) => { const base = await leerBase(db); return frenosDePeriodo(db, base, await cuentaDePeriodo(db, base, p, now), now); };
const decidir = async (claseId: string, coachId: string, x: { tipo: 'suplencia' } | { tipo: 'pago'; estado: 'vacia' | 'cancelada'; pagar: boolean; motivo: string }) =>
  (await db.insert(nominaClase).values({ claseId, coachId, ...x, ...quien }).returning({ id: nominaClase.id }))[0].id;
const deClase = (rs: Renglon[]) => rs.flatMap((r) => (r.tipo === 'clase' ? [r] : []));

describe('los ajustes guardados', () => {
  it('sin fila, los de arranque; no son de «Datos del estudio»', async () => {
    expect(await getReglasNomina(db)).toEqual({ inicio: null, contarFaltas: false, pagarVacias: true });
    expect(isSettingKey(REGLAS_NOMINA_KEY)).toBe(false);
  });
  it('campo por campo: el que no pasa toma su arranque y los demás se quedan', async () => {
    const aviso = vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.insert(setting).values({ key: REGLAS_NOMINA_KEY, value: { inicio: '2027-01-10', contarFaltas: true } });
    expect(await getReglasNomina(db)).toEqual({ inicio: '2027-01-10', contarFaltas: true, pagarVacias: true });
    expect(aviso).not.toHaveBeenCalled();
    expect(reglasNominaDe({ inicio: '2027-02-30', contarFaltas: true, pagarVacias: false })).toEqual({ inicio: null, contarFaltas: true, pagarVacias: false });
    expect(reglasNominaDe({ inicio: '2027-01-10', pagarVacias: 'no' })).toEqual({ inicio: '2027-01-10', contarFaltas: false, pagarVacias: true });
    for (const v of [null, 'x', []]) expect(reglasNominaDe(v)).toEqual(DEFAULT_REGLAS_NOMINA);
    expect(aviso).toHaveBeenCalledTimes(5);
    aviso.mockRestore();
  });
});

describe('las clases', () => {
  it('cómo quedó cada una, con las funciones de verdad: quien canceló no cuenta y la sin marcar sí vino', async () => {
    const [sofia, vale, luz, mar, isa] = await Promise.all(['Sofía', 'Vale', 'Luz', 'Mar', 'Isa'].map((n) => makeStudent(db, n)));
    const antes = at('2027-01-04', '08:00');
    for (const studentId of [sofia, vale, luz, mar, isa]) await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, antes);
    const ocho = await makeClass(db, st, '2027-01-05', '08:00');
    const reserva = async (studentId: string, classId = ocho) => (await book(db, alumna(studentId), { studentId, classId }, antes)).bookingId;
    const [r1, , r3, r4, r5] = [await reserva(sofia), await reserva(vale), await reserva(luz), await reserva(mar), await reserva(isa)];
    await cancelBooking(db, alumna(isa), { studentId: isa, bookingId: r5 }, antes);
    const nueve = await makeClass(db, st, '2027-01-05', '09:00');
    const solaEnLas9 = await reserva(sofia, nueve);
    const actor = { kind: 'equipo' as const, id: (await quienCobra(db)).id };
    await markAttendance(db, actor, { bookingId: r1, mark: 'llego' }, at('2027-01-05', '08:10'));
    await markAttendance(db, actor, { bookingId: r3, mark: 'falta' }, at('2027-01-05', '08:10'));
    await cancelBooking(db, alumna(mar), { studentId: mar, bookingId: r4, expected: 'tarde' }, at('2027-01-05', '07:30'));
    expect((await db.select().from(booking).where(inArray(booking.id, [r4, r5]))).map((b) => b.status).sort()).toEqual(['cancelada', 'cancelada_tarde']);
    await markAttendance(db, actor, { bookingId: solaEnLas9, mark: 'falta' }, at('2027-01-05', '09:10'));
    const [diez, once, doce] = [await makeClass(db, st, '2027-01-05', '10:00'), await makeClass(db, st, '2027-01-05', '11:00'), await makeClass(db, st, '2027-01-05', '12:00')];
    // Sin cerrar todavía, ninguna tiene números.
    expect((await enero()).map((c) => [c.hora, c.estado, c.vinieron, c.faltaron, c.aproximado])).toEqual(['08:00', '09:00', '10:00', '11:00', '12:00'].map((h) => [h, 'por_dar', 0, 0, false]));
    await cancelClass(db, SISTEMA, { classId: once }, at('2027-01-05', '10:00'));
    await closeFinishedClasses(db, at('2027-01-05', '11:00'));
    // Una que no se dio, cancelada ya cerrada, conserva `closed_at`: es cancelada.
    await cancelClass(db, SISTEMA, { classId: diez }, at('2027-01-05', '12:00'));
    const r = await enero();
    expect(r.map((c) => [c.id, c.estado, c.vinieron, c.faltaron, c.sinMarcar])).toEqual([
      [ocho, 'dada', 2, 1, 1], [nueve, 'vacia', 0, 1, 0], [diez, 'cancelada', 0, 0, 0], [once, 'cancelada', 0, 0, 0], [doce, 'por_dar', 0, 0, 0],
    ]);
    expect(r[0]).toEqual({ id: ocho, dia: '2027-01-05', hora: '08:00', coachId: gaby, titularId: gaby, estado: 'dada', vinieron: 2, faltaron: 1, sinMarcar: 1, lugares: 5, aproximado: false, decision: null, noSuplencia: false });
    const cerradas = await db.select({ id: classSession.id, c: classSession.closedAt }).from(classSession).where(eq(classSession.status, 'cancelada'));
    expect(new Map(cerradas.map((x) => [x.id, x.c !== null]))).toEqual(new Map([[diez, true], [once, false]]));
  });

  it('los lugares: los guardados al cerrarla; sin guardar, los de hoy y dice que son aproximados', async () => {
    const [a, b, c] = [await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 }), await clase(db, st, '2027-01-05', '09:00', { vinieron: 1 }), await clase(db, st, '2027-01-05', '10:00', { queda: 'cancelada' })];
    await db.update(classSession).set({ cupo: 7 }).where(eq(classSession.id, a));
    await db.update(classSession).set({ cupo: null }).where(eq(classSession.id, b));
    expect((await enero()).map((x) => [x.id, x.lugares, x.aproximado])).toEqual([[a, 7, false], [b, 5, true], [c, 5, false]]);
    await db.update(classSession).set({ cupoAproximado: true }).where(eq(classSession.id, a));
    expect((await enero())[0]).toMatchObject({ lugares: 7, aproximado: true });
  });

  it('la que quitó un horario nuevo no sale; una cancelada sin origen, sí. Solo los días del rango', async () => {
    const [porHorario, sinOrigen] = [await clase(db, st, '2027-01-05', '08:00', { queda: 'cancelada' }), await clase(db, st, '2027-01-05', '09:00', { queda: 'cancelada' })];
    await db.update(classSession).set({ cancelOrigen: 'horario' }).where(eq(classSession.id, porHorario));
    await db.update(classSession).set({ cancelOrigen: null }).where(eq(classSession.id, sinOrigen));
    // A las 11:30 PM de Cancún ya es otro día en UTC.
    const tarde = await clase(db, st, '2027-01-31', '23:30', { vinieron: 1 });
    await clase(db, st, '2027-02-01', '08:00', { vinieron: 1 });
    await clase(db, st, '2026-12-31', '23:30', { vinieron: 1 });
    expect((await enero()).map((c) => [c.id, c.dia, c.hora])).toEqual([[sinOrigen, '2027-01-05', '09:00'], [tarde, '2027-01-31', '23:30']]);
  });

  it('una decisión vale para la clase como estaba; anulada, no llega', async () => {
    const vacia = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1 });
    const cancelada = await clase(db, st, '2027-01-05', '09:00', { queda: 'cancelada' });
    const una = await decidir(vacia, gaby, { tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'No abrió' });
    const otra = await decidir(cancelada, gaby, { tipo: 'pago', estado: 'cancelada', pagar: true, motivo: 'Ya venía' });
    expect((await enero()).map((c) => c.decision)).toEqual([{ id: una, pagar: false, motivo: 'No abrió', por: 'Ana' }, { id: otra, pagar: true, motivo: 'Ya venía', por: 'Ana' }]);
    // Sí vino: ya no está vacía. Y si se corrige de regreso, la decisión no revive.
    const [{ id }] = await db.select({ id: booking.id }).from(booking).where(eq(booking.classId, vacia));
    const actor = { kind: 'equipo' as const, id: (await quienCobra(db)).id };
    await markAttendance(db, actor, { bookingId: id, mark: 'llego' }, EL16);
    expect((await enero())[0]).toMatchObject({ estado: 'dada', decision: null });
    await markAttendance(db, actor, { bookingId: id, mark: 'falta' }, EL16);
    expect((await enero())[0]).toMatchObject({ estado: 'vacia', decision: null });
    // Si se leyó a medio cambio y no es de su coach o de como quedó, tampoco cuenta.
    const beto = await otraCoach(db, 'Beto');
    for (const [claseId, coachId, estado] of [[vacia, gaby, 'cancelada'], [await clase(db, st, '2027-01-05', '10:00'), beto, 'vacia']] as const) await decidir(claseId, coachId, { tipo: 'pago', estado, pagar: true, motivo: 'x' });
    expect((await enero()).filter((c) => c.estado === 'vacia').map((c) => c.decision)).toEqual([null, null]);
  });
});

describe('la suplencia (prueba 6), con las funciones de verdad', () => {
  const L21 = '2026-12-21';
  const FIN = at('2026-12-22', '08:00');
  const DIC = Q('2026-12-16', '2026-12-31');

  it('cambio desde Clases, de regreso a su coach, por horario nuevo, clase extra, seña quitada y de antes de la migración', async () => {
    db = await createTestDb();
    const s = await semanaDePrueba(db);
    const gerencia = await makeEquipo(db, 'duena');
    await empezado(db, { inicio: '2026-12-01' });
    for (const c of [s.jose, s.andy, s.ross]) await tarifa(db, c, 25000, '2026-12-01');
    const ver = async (hora: string) => {
      const c = await cuentaDePeriodo(db, await leerBase(db), DIC, FIN);
      const r = c.coaches.flatMap((x) => deClase(x.renglones)).find((x) => x.clase.dia === L21 && x.clase.hora === hora)!;
      return [r.clase.coachId, r.suplencia, r.cubrioA];
    };
    const seis = (await claseEn(db, L21, '18:00')).id;
    expect(await ver('18:00')).toEqual([s.jose, false, null]);
    await changeClassCoach(db, SISTEMA, { classId: seis, coachId: s.ross }, LUNES);
    expect(await ver('18:00')).toEqual([s.ross, true, 'José']);
    // Con la seña quitada no es suplencia; al cambiar otra vez de coach, vuelve a contar.
    await decidir(seis, s.ross, { tipo: 'suplencia' });
    expect(await ver('18:00')).toEqual([s.ross, false, null]);
    await changeClassCoach(db, SISTEMA, { classId: seis, coachId: s.andy }, LUNES);
    expect(await ver('18:00')).toEqual([s.andy, true, 'José']);
    await changeClassCoach(db, SISTEMA, { classId: seis, coachId: s.jose }, LUNES);
    expect(await ver('18:00')).toEqual([s.jose, false, null]);
    // José se queda con la de las 6; el horario nuevo le da las otras dos a Andy, y la de las 8 la quita.
    await changeClassCoach(db, SISTEMA, { classId: seis, coachId: s.ross }, LUNES);
    const { turnos } = await leerHorario(db, gerencia, LUNES, { storage: memoryStorage() });
    const { marca } = turnos.find((t) => t.weekday === 0 && t.turno === 'tarde')!;
    const r = await guardarHorario(db, gerencia, { weekday: 0, turno: 'tarde', desde: L21, horas: de(s.andy, ['19:00']), marca }, LUNES);
    expect(r.cambios).toMatchObject({ coach: 1, cancelar: 1 });
    expect(await ver('18:00')).toEqual([s.ross, true, 'José']);
    expect(await ver('19:00')).toEqual([s.andy, false, null]);
    expect((await claseEn(db, L21, '20:00')).cancelOrigen).toBe('horario');
    await expect(ver('20:00')).rejects.toThrow();
    await abrirClase(db, SISTEMA, { date: L21, time: '21:00', coachId: s.ross }, LUNES);
    expect(await ver('21:00')).toEqual([s.ross, false, null]);
    await db.update(classSession).set({ coachTitularId: null }).where(eq(classSession.id, seis));
    expect(await ver('18:00')).toEqual([s.ross, false, null]);
    // A quien ya salió del equipo también se la cubrió alguien.
    await db.update(classSession).set({ coachTitularId: s.ida }).where(eq(classSession.id, seis));
    expect(await ver('18:00')).toEqual([s.ross, true, 'Ida']);
  });
});

describe('la cuenta de un periodo', () => {
  it('cada coach con lo suyo, por nombre, y el total; de cada periodo, solo sus días', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, gaby, 25000);
    await tarifa(db, beto, 30000);
    await sueldo(db, beto, 100000);
    const r = await regla(db, 'vinieron', 5000, { n: 4 });
    await regla(db, 'cubrio', 1, { desde: '2027-01-16' });
    await regla(db, 'cubrio', 2, { desde: '2026-12-01', hasta: '2026-12-31' });
    await clase(db, st, '2027-01-15', '08:00', { vinieron: 4 });
    await clase(db, st, '2027-01-16', '08:00', { vinieron: 4 });
    await clase(db, st, '2027-01-07', '08:00', { coachId: beto, vinieron: 1 });
    await bono(db, gaby, '2027-01-01', 1000);
    await bono(db, gaby, '2027-01-16', 2000);
    const c = await cuentaDe(ENE1);
    expect(c.coaches.map((x) => [x.nombre, x.sueldoCents, x.clasesCents, x.reglasCents, x.bonosCents, x.totalCents])).toEqual([['Beto', 100000, 30000, 0, 0, 130000], ['Gaby', 0, 25000, 5000, 1000, 31000]]);
    expect(c).toMatchObject({ periodo: ENE1, totalCents: 161000, ajustes: { contarFaltas: false, pagarVacias: true } });
    expect(c.reglas.map((x) => x.id)).toEqual([r]);
    expect((await cuentaDe(ENE2)).coaches.map((x) => x.totalCents)).toEqual([100000, 32000]);
  });

  it('sale quien ya salió del equipo si tiene algo, o si le falta algo; una fundadora, solo con clases', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    const [conClases, , falta, socia] = [await otraCoach(db, 'Con clases'), await otraCoach(db, 'Sin nada'), await otraCoach(db, 'Falta'), await otraCoach(db, 'Socia', { kind: 'fundadora' })];
    await otraCoach(db, 'Otra socia', { kind: 'fundadora' });
    await clase(db, st, '2027-01-05', '08:00', { coachId: conClases, vinieron: 1 });
    await clase(db, st, '2027-01-05', '09:00', { coachId: socia, vinieron: 1 });
    // Tuvo sueldo por semana y ahora le toca por quincena: falta el nuevo, y no tiene ningún renglón.
    await sueldo(db, falta, 50000, { cada: 'semana', desde: null });
    await db.update(teamMember).set({ removedAt: at('2027-01-10', '10:00') }).where(eq(teamMember.kind, 'instructora'));
    await db.update(teamMember).set({ removedAt: null }).where(eq(teamMember.id, gaby));
    const c = await cuentaDe(ENE1);
    expect(c.coaches.map((x) => [x.nombre, x.renglones.length, x.frenos.map((f) => f.tipo)])).toEqual([['Con clases', 1, ['sin_tarifa']], ['Falta', 0, ['falta_sueldo']], ['Gaby', 0, []], ['Socia', 1, ['sin_tarifa']]]);
    expect((await cuentaDe(ENE2)).coaches.map((x) => x.nombre)).toEqual(['Gaby']);
  });

  it('una coach con otra frecuencia no sale en el periodo de las demás; unas fechas que no son de nadie, vacías', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await db.insert(nominaFrecuencia).values({ coachId: beto, cada: 'semana', ...quien });
    await clase(db, st, '2027-01-05', '08:00', { coachId: beto, vinieron: 1 });
    const base = await leerBase(db);
    const suya = periodoEn(calendarioDe(base), beto, '2027-01-05')!;
    expect(suya).toEqual({ desde: '2027-01-04', hasta: '2027-01-10', cada: 'semana', corto: false });
    expect((await cuentaDe(ENE1)).coaches.map((c) => c.nombre)).toEqual(['Gaby']);
    expect((await cuentaDe(suya)).coaches.map((c) => [c.nombre, c.renglones.length])).toEqual([['Beto', 1]]);
    expect(coachesCon(base, suya)).toEqual([beto]);
    // La semana no es una quincena aunque se pida así, y `corto` lo dice el calendario, no quien pregunta.
    for (const p of [{ ...suya, cada: 'quincena' as const }, { ...ENE1, hasta: '2027-01-14' }, Q('2026-12-16', '2026-12-31')]) expect([coachesCon(base, p), (await cuentaDe(p)).coaches]).toEqual([[], []]);
    expect((await cuentaDe({ ...ENE1, corto: true })).periodo).toEqual(ENE1);
  });

  it('lo de periodos cerrados: la corrección, lo que se pasó y, si su decisión sigue viva, la que no se paga', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    const cierreId = await cerrarDePrueba(db, ENE1);
    const vacia = await clase(db, st, '2027-01-05', '08:00');
    const decisionId = await decidir(vacia, gaby, { tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'No abrió' });
    const correccion = randomUUID();
    await db.insert(nominaCorreccion).values({ id: correccion, cierreId, coachId: gaby, dia: '2027-01-16', cents: 3000, motivo: 'Faltó', ...quien });
    const dif = { lote: randomUUID(), cierreId, coachId: gaby, ...quien, createdAt: at('2027-01-17', '10:00') };
    const [paso, , noPagada] = await db.insert(nominaDiferencia).values([
      { ...dif, clave: 'clase:x', que: 'paso', cents: -1000, dia: '2027-01-31', detalle: { causa: 'Ya no está a tu nombre', dia: '2027-01-05' } },
      { ...dif, clave: 'clase:y', que: 'asi', cents: 700, detalle: { causa: 'Se dejó así', dia: '2027-01-05' } },
      { ...dif, clave: `clase:${vacia}`, que: 'no_pagada', cents: 0, dia: '2027-01-16', decisionId, detalle: { causa: 'La clase del martes 5', dia: '2027-01-05' } },
    ]).returning({ id: nominaDiferencia.id });
    const ver = async () => (await cuentaDe(ENE2)).coaches[0];
    const c = await ver();
    expect(new Set(c.renglones.slice(1))).toEqual(new Set([
      { tipo: 'diferencia', clave: `diferencia:${paso.id}`, cents: -1000, de: ENE1, causa: 'Ya no está a tu nombre', motivo: null },
      { tipo: 'no_pagada', clave: `diferencia:${noPagada.id}`, cents: 0, de: ENE1, causa: 'La clase del martes 5', motivo: 'No abrió' },
    ]));
    expect(c.renglones[0]).toEqual({ tipo: 'correccion', clave: `correccion:${correccion}`, cents: 3000, de: ENE1, motivo: 'Faltó' });
    expect([c.ajustesCents, c.totalCents]).toEqual([2000, 2000]);
    // En otro periodo no salen.
    expect((await cuentaDe(FEB1)).coaches[0].renglones).toEqual([]);
    await db.update(nominaClase).set({ anuladaAt: EL16 }).where(eq(nominaClase.id, decisionId));
    expect((await ver()).renglones.map((r) => r.tipo)).toEqual(['correccion', 'diferencia']);
  });

  it('el sueldo escrito el mismo día de Cancún, y la salida y el regreso', async () => {
    await empezado(db, { inicio: '2026-12-16' });
    await sueldo(db, gaby, 100000, { desde: EMPIEZA, createdAt: at('2027-01-01', '23:30') });
    expect((await cuentaDe(ENE1)).coaches[0]).toMatchObject({ sueldoCents: 100000, frenos: [] });
    await db.update(teamMember).set({ removedAt: at('2027-01-05', '23:30'), updatedAt: at('2027-01-05', '23:30') }).where(eq(teamMember.id, gaby));
    expect((await cuentaDe(ENE1)).coaches[0].frenos).toEqual([{ tipo: 'falta_cuanto', coachId: gaby }]);
    await db.update(teamMember).set({ removedAt: null, updatedAt: at('2027-01-20', '10:00') }).where(eq(teamMember.id, gaby));
    expect((await leerBase(db)).salidas).toEqual([{ coachId: gaby, salio: '2027-01-05', volvio: '2027-01-20' }]);
    await db.insert(nominaSueldoPeriodo).values({ coachId: gaby, desde: '2027-01-01', hasta: '2027-01-15', cada: 'quincena', cents: 40000, deCents: 100000, fuera: '2027-01-05..2027-01-15', ...quien });
    expect((await cuentaDe(ENE1)).coaches[0]).toMatchObject({ sueldoCents: 40000, frenos: [] });
  });

  it('con otros ajustes y los mismos datos, da lo mismo que cambiarlos y volver a leer', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await regla(db, 'vinieron', 5000, { n: 3 });
    await clase(db, st, '2027-01-05', '08:00');
    await clase(db, st, '2027-01-06', '08:00', { vinieron: 2, faltaron: 1 });
    const base = await leerBase(db);
    const abiertos = abiertosHasta(base, EL16);
    expect(abiertos).toEqual([ENE1, ENE2]);
    const datos = await leerDatos(db, rangoDe(abiertos));
    const otra = { ...base, reglasNomina: { ...base.reglasNomina, contarFaltas: true, pagarVacias: false } };
    expect([cuentaCon(base, ENE1, datos).totalCents, cuentaCon(otra, ENE1, datos).totalCents]).toEqual([50000, 30000]);
    await db.update(setting).set({ value: otra.reglasNomina }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    expect(await cuentaDe(ENE1)).toEqual(cuentaCon(otra, ENE1, datos));
    expect(datosDeCoach(base, gaby)).toMatchObject({ coachId: gaby, nombre: 'Gaby', clases: [], tarifas: [{ cents: 25000 }] });
  });
});

describe('lo que frena el cierre (§7)', () => {
  const tipos = (fs: Freno[]) => fs.map((f) => f.tipo);

  it('sin empezar: no hay periodos ni cuentas', async () => {
    expect(await periodosAbiertos(db, await quienCobra(db, 'ver'), EL16)).toEqual([]);
    expect((await cuentaDe(ENE1)).coaches).toEqual([]);
    expect(await frenosDe(ENE1)).toEqual([{ tipo: 'sin_empezar' }]);
    const base = await leerBase(db);
    expect(() => calendarioDe(base)).toThrow(expect.objectContaining({ codigo: 'SIN_EMPEZAR' }));
  });

  it('el último día no ha terminado; al otro día, las que el reloj no ha cerrado, y una cancelada no se pide', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-14', '08:00', { queda: 'cancelada' });
    await clase(db, st, '2027-01-15', '19:00', { queda: 'por_dar', vinieron: 1 });
    expect(await frenosDe(ENE1, at('2027-01-15', '23:59'))).toEqual([{ tipo: 'no_termina', hasta: '2027-01-15' }]);
    expect(await frenosDe(ENE1, at('2027-01-16', '00:00'))).toEqual([{ tipo: 'clase_sin_cerrar', clases: 1 }]);
    await closeFinishedClasses(db, at('2027-01-16', '00:01'));
    expect(await frenosDe(ENE1)).toEqual([]);
  });

  it('sin tarifa, sin cuánto toca, sin su sueldo y en contra', async () => {
    await empezado(db);
    const [a, b, c] = [await otraCoach(db, 'Ana'), await otraCoach(db, 'Beto'), await otraCoach(db, 'Cami')];
    const cierreId = await cerrarDePrueba(db, ENE1);
    await clase(db, st, '2027-01-20', '08:00', { coachId: a, queda: 'cancelada' });
    await sueldo(db, b, 50000, { desde: '2027-01-16', createdAt: at('2027-01-18', '10:00') });
    await sueldo(db, c, 50000, { cada: 'semana', desde: '2027-01-16' });
    await db.insert(nominaCorreccion).values({ id: randomUUID(), cierreId, coachId: gaby, dia: '2027-01-20', cents: -700, motivo: 'De más', ...quien });
    expect(await frenosDe(ENE2, at('2027-02-01', '10:00'))).toEqual([
      { tipo: 'sin_tarifa', coachId: a }, { tipo: 'falta_cuanto', coachId: b }, { tipo: 'falta_sueldo', coachId: c }, { tipo: 'en_contra', coachId: gaby, faltanCents: 700 },
    ]);
    expect(tipos(await frenosDe(ENE2))).toEqual(['no_termina', 'sin_tarifa', 'falta_cuanto', 'falta_sueldo', 'en_contra']);
  });

  it('uno de antes con algo, aunque sume $0, frena; en blanco, no, y se cierra junto', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-20', '08:00', { vinieron: 1 });
    const now = at('2027-02-16', '10:00');
    const base = await leerBase(db);
    expect(await frenosDe(ENE2, now)).toEqual([]);
    expect(await anterioresAbiertos(db, base, ENE2)).toEqual({ conAlgo: [], enBlanco: [ENE1] });
    // Febrero espera a la segunda de enero; la primera, en blanco, no frena.
    expect(await frenosDe(FEB1, now)).toEqual([{ tipo: 'anterior_abierto', periodo: ENE2 }]);
    // Una cancelada suma $0 y aun así es algo.
    await clase(db, st, '2027-01-05', '08:00', { queda: 'cancelada' });
    expect(await frenosDe(FEB1, now)).toEqual([{ tipo: 'anterior_abierto', periodo: ENE1 }, { tipo: 'anterior_abierto', periodo: ENE2 }]);
    await cerrarDePrueba(db, ENE1);
    await cerrarDePrueba(db, ENE2);
    expect(await frenosDe(FEB1, now)).toEqual([]);
    expect(await anterioresAbiertos(db, await leerBase(db), FEB1)).toEqual({ conAlgo: [], enBlanco: [] });
  });

  it('también lo de otra frecuencia, y lo de antes de uno que se cerraría en blanco', async () => {
    // Gaby va por quincena. Beto fue por semana hasta el 17 y desde el 18 va por quincena, con un corto. Cami, siempre por semana.
    await empezado(db);
    const [beto, cami] = [await otraCoach(db, 'Beto'), await otraCoach(db, 'Cami')];
    await db.insert(nominaFrecuencia).values([
      { coachId: beto, cada: 'semana', ...quien }, { coachId: beto, cada: 'la_de_todas', desde: '2027-01-18', ...quien }, { coachId: cami, cada: 'semana', ...quien },
    ]);
    const now = at('2027-02-16', '10:00');
    const S = (desde: string, hasta: string, corto = false): PeriodoN => ({ desde, hasta, cada: 'semana', corto });
    const semanas = [S('2027-01-01', '2027-01-03', true), S('2027-01-04', '2027-01-10'), S('2027-01-11', '2027-01-17')];
    const suCorto: PeriodoN = { desde: '2027-01-18', hasta: '2027-01-31', cada: 'quincena', corto: true };
    expect(await anterioresAbiertos(db, await leerBase(db), FEB1)).toEqual({ conAlgo: [], enBlanco: [semanas[0], ENE1, semanas[1], semanas[2], ENE2, suCorto] });
    // De Cami, que no tiene la quincena: su semana es también la de Beto, así que frena la quincena de Beto.
    await tarifa(db, cami, 25000);
    await clase(db, st, '2027-01-05', '08:00', { coachId: cami, vinieron: 1 });
    expect(await frenosDe(FEB1, now)).toEqual([{ tipo: 'anterior_abierto', periodo: semanas[1] }]);
    expect(await frenosDe(ENE2, now)).toEqual([]);
    await cerrarDePrueba(db, semanas[1]);
    // Una coach que ya salió del equipo cuenta igual.
    await bono(db, beto, '2027-01-02');
    await db.update(teamMember).set({ removedAt: at('2027-01-19', '10:00') }).where(eq(teamMember.id, beto));
    expect(await frenosDe(FEB1, now)).toEqual([{ tipo: 'anterior_abierto', periodo: semanas[0] }]);
  });
});

describe('los periodos abiertos', () => {
  it('uno en blanco de en medio lo comparten dos: lo de antes de la otra también frena', async () => {
    // Cami: por semana en enero, por quincena la primera de febrero y otra vez por semana desde el 16.
    await empezado(db);
    const cami = await otraCoach(db, 'Cami');
    await db.insert(nominaFrecuencia).values([
      { coachId: cami, cada: 'semana', ...quien }, { coachId: cami, cada: 'quincena', desde: '2027-02-01', ...quien }, { coachId: cami, cada: 'semana', desde: '2027-02-16', ...quien },
    ]);
    await cerrarDePrueba(db, ENE1);
    await cerrarDePrueba(db, ENE2);
    await bono(db, cami, '2027-01-05');
    const now = at('2027-03-01', '10:00');
    const FEB2 = Q('2027-02-16', '2027-02-28');
    const suya: PeriodoN = { desde: '2027-01-04', hasta: '2027-01-10', cada: 'semana', corto: false };
    expect(coachesCon(await leerBase(db), FEB2)).toEqual([gaby]);
    expect(await frenosDe(FEB2, now)).toEqual([{ tipo: 'anterior_abierto', periodo: suya }]);
    const abiertos = await periodosAbiertos(db, await quienCobra(db, 'ver'), now);
    expect(abiertos.find((x) => x.periodo.desde === FEB2.desde && x.periodo.cada === 'quincena')!.frenos).toEqual([{ tipo: 'anterior_abierto', periodo: suya }]);
  });

  it('pide permiso', async () => {
    await expect(periodosAbiertos(db, await quienCobra(db, 'nada'), EL16)).rejects.toThrow('No tienes permiso');
    await expect(periodoCerrado(db, await quienCobra(db, 'nada'), randomUUID())).rejects.toThrow('No tienes permiso');
  });

  it('del más viejo al de hoy, cada uno como su cuenta y sus frenos; antes del inicio, ninguno', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await db.insert(nominaFrecuencia).values({ coachId: beto, cada: 'semana', ...quien });
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-13', '08:00', { coachId: beto, vinieron: 1 });
    await clase(db, st, '2027-01-20', '08:00', { queda: 'por_dar' });
    const e = await quienCobra(db, 'ver');
    const abiertos = await periodosAbiertos(db, e, EL16);
    expect(abiertos.map((x) => [x.periodo.desde, x.periodo.cada, x.cuenta.totalCents, x.frenos.map((f) => f.tipo)])).toEqual([
      ['2027-01-01', 'semana', 0, []], ['2027-01-01', 'quincena', 25000, []], ['2027-01-04', 'semana', 0, []], ['2027-01-11', 'semana', 0, ['no_termina', 'sin_tarifa']], ['2027-01-16', 'quincena', 0, ['no_termina', 'anterior_abierto']],
    ]);
    const base = await leerBase(db);
    for (const x of abiertos) {
      expect(await cuentaDePeriodo(db, base, x.periodo, EL16)).toEqual(x.cuenta);
      expect(await frenosDePeriodo(db, base, x.cuenta, EL16)).toEqual(x.frenos);
    }
    expect(await periodosAbiertos(db, e, at('2026-12-31', '23:59'))).toEqual([]);
  });

  it('una coach creada hoy no abre los que ya se cerraron; los de quien ya nadie lleva y sin nada no salen', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await db.insert(nominaFrecuencia).values({ coachId: beto, cada: 'semana', ...quien });
    await cerrarDePrueba(db, ENE1);
    await db.update(teamMember).set({ removedAt: EL16 }).where(eq(teamMember.id, beto));
    await otraCoach(db, 'Nueva');
    const e = await quienCobra(db, 'ver');
    const ver = async () => (await periodosAbiertos(db, e, EL16)).map((x) => [x.periodo.desde, x.periodo.cada, x.cuenta.coaches.map((c) => c.nombre)]);
    expect(await ver()).toEqual([['2027-01-16', 'quincena', ['Gaby', 'Nueva']]]);
    await bono(db, beto, '2027-01-06');
    expect(await ver()).toEqual([['2027-01-04', 'semana', ['Beto']], ['2027-01-16', 'quincena', ['Gaby', 'Nueva']]]);
  });

  it('las mismas consultas con una coach y una clase que con muchas, y sin candados', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    const e = await quienCobra(db, 'ver');
    const now = at('2027-03-20', '10:00');
    const contar = async () => {
      const consultas: string[] = [];
      const contada = drizzle({ client: (db as unknown as { $client: PGlite }).$client, schema, logger: { logQuery: (q) => void consultas.push(q) } }) as unknown as Db;
      const n = (await periodosAbiertos(contada, e, now)).length;
      return { n, consultas };
    };
    const pocas = await contar();
    for (let i = 0; i < 6; i++) {
      const c = await otraCoach(db, `Coach ${i}`);
      await tarifa(db, c, 25000);
      if (i % 2) await db.insert(nominaFrecuencia).values({ coachId: c, cada: 'semana', ...quien });
      for (const dia of ['2027-01-07', '2027-01-21', '2027-02-10']) await clase(db, st, dia, `${10 + i}:00`, { coachId: c, vinieron: 2 });
    }
    const muchas = await contar();
    expect([pocas.n, muchas.n]).toEqual([6, 18]);
    expect(muchas.consultas).toHaveLength(pocas.consultas.length);
    expect(pocas.consultas.length).toBeLessThan(20);
    expect(muchas.consultas.filter((q) => / for (no key )?(update|share|key share)/.test(q))).toEqual([]);
    const modos = await db.transaction(async (tx) => {
      const base = await leerBase(tx);
      await frenosDePeriodo(tx, base, await cuentaDePeriodo(tx, base, ENE2, now), now);
      return (await tx.execute(sql`select distinct mode from pg_locks where relation is not null and granted`)).rows;
    });
    expect(modos).toEqual([{ mode: 'AccessShareLock' }]);
  });
});

describe('un periodo cerrado', () => {
  it('sale de la foto: cambiar el nombre, una tarifa, una regla, un ajuste, una lista o la coach no lo mueve', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, gaby, 25000);
    await tarifa(db, beto, 30000);
    await regla(db, 'vinieron', 5000, { n: 2 });
    await regla(db, 'n_clases', 7000, { n: 1, por: 'quincena', desde: null });
    const suya = await clase(db, st, '2027-01-05', '08:00', { vinieron: 2 });
    await clase(db, st, '2027-01-06', '08:00', { coachId: beto, titularId: gaby });
    await bono(db, gaby, '2027-01-10');
    await otraCoach(db, 'Sin nada');
    const viva = await cuentaDe(ENE1);
    const id = await cerrarDePrueba(db, ENE1, { por: 'Ximena', cuando: EL16 });
    const e = await quienCobra(db, 'ver');
    const foto = await periodoCerrado(db, e, id);
    // Renglón por renglón, lo mismo que antes de cerrar; quien no tuvo nada no entra.
    expect(viva.coaches.map((c) => c.nombre)).toEqual(['Beto', 'Gaby', 'Sin nada']);
    const conAlgo = viva.coaches.filter((c) => c.renglones.length > 0);
    expect(foto).toEqual({
      ...viva, cierreId: id, por: 'Ximena', cuando: EL16.toISOString(),
      coaches: conAlgo.map((c) => ({ coachId: c.coachId, nombre: c.nombre, renglones: c.renglones, sueldoCents: c.sueldoCents, clasesCents: c.clasesCents, reglasCents: c.reglasCents, bonosCents: c.bonosCents, ajustesCents: c.ajustesCents, totalCents: c.totalCents, clases: c.clases, suplencias: c.suplencias, cierreCoachId: expect.any(String), pago: null })),
    });
    expect(foto.coaches[0]).toMatchObject({ nombre: 'Beto', suplencias: 1 });

    await db.update(teamMember).set({ name: 'Zoe', removedAt: EL16 }).where(eq(teamMember.id, beto));
    await db.update(nominaTarifa).set({ cents: 1 });
    await db.update(nominaRegla).set({ cents: 1 });
    await db.update(setting).set({ value: { inicio: EMPIEZA, contarFaltas: true, pagarVacias: false } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    await db.update(booking).set({ status: 'falta' });
    await db.update(classSession).set({ coachId: beto }).where(eq(classSession.id, suya));
    expect(await periodoCerrado(db, e, id)).toEqual(foto);
    // Y ya no sale entre los abiertos.
    expect((await periodosAbiertos(db, e, EL16)).map((x) => x.periodo)).toEqual([ENE2]);
  });

  it('trae cómo se pagó, y solo de quien está pagada', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await bono(db, gaby, '2027-01-10', 159000);
    await bono(db, beto, '2027-01-10', 100);
    const id = await cerrarDePrueba(db, ENE1);
    const e = await quienCobra(db, 'ver');
    const { cierreCoachId } = (await periodoCerrado(db, e, id)).coaches[1];
    const envio = randomUUID();
    await db.insert(nominaPago).values({ cierreCoachId, totalCents: 159000, fecha: '2027-01-16', transferenciaCents: 100000, efectivoCents: 59000, nota: 'Va completo', envio, ...quien });
    expect((await periodoCerrado(db, e, id)).coaches.map((c) => c.pago)).toEqual([
      null, { envio, fecha: '2027-01-16', transferenciaCents: 100000, efectivoCents: 59000, otroCents: null, nota: 'Va completo', por: 'Ana', corregidaPor: null },
    ]);
  });

  it('uno que no existe', async () => {
    const e = await quienCobra(db, 'ver');
    for (const id of [randomUUID(), 'x']) await expect(periodoCerrado(db, e, id)).rejects.toMatchObject({ codigo: 'NO_EXISTE' });
  });
});
