import { asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, booking, classSession, setting, student } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, getBookingRules } from '@/lib/booking/rules';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as politicas from '@/lib/equipo/politicas';
import { BAJAR_VALE_HOY, FALTA_DESDE, type LecturaPoliticas, type ReglaAjuste } from '@/lib/equipo/politicas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna (la misma red de `equipo-politicas.test.ts`). */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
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
const leerPoliticas = red(politicas.leerPoliticas);
const cambiarRegla = red(politicas.cambiarRegla);
const vistaPreviaRegla = red(politicas.vistaPreviaRegla);
afterEach(() => {
  for (const m of mensajes.splice(0)) expect(m).not.toMatch(A_LA_ALUMNA);
});

type Numero = Extract<ReglaAjuste, { tipo: 'numero' }>;
let db: Db;
let g: Equipo;
// Martes 8 de diciembre de 2026, 10:00 de Cancún. El cambio, desde el sábado 12.
const NOW = at('2026-12-08', '10:00');
const HOY = '2026-12-08';
const DIA = '2026-12-12';
beforeEach(async () => {
  db = await createTestDb();
  g = await makeEquipo(db, 'duena');
});

const cancelar = (l: LecturaPoliticas) => l.grupos.flatMap((x) => x.reglas).find((r) => r.clave === 'cancelarHoras') as Numero;
const leer = async (now = NOW) => cancelar(await leerPoliticas(db, g, now));
const bitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.entity, 'politica')).orderBy(asc(auditLog.createdAt))).map((a) => a.summary);
const version = async () => (await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0].version;

describe('subir «Cancela sin perder su clase» desde una fecha', () => {
  it('queda programada: hasta ese día vale lo de hoy; la lectura trae lo que viene; la bitácora dice desde cuándo', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, aviso: { tipo: 'cambia', alumnas: 0 }, regla: { valor: 6, conFecha: true, programado: { valor: 24, desde: DIA } } });
    expect(r.enTextos.map((t) => t.dice)).toEqual(['hasta 6 horas antes', 'menos de 6 horas']);
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 24, valeDesde: { cancelarHoras: { dia: DIA, antes: 6 } } });
    expect(await leer()).toMatchObject({ valor: 6, programado: { valor: 24, desde: DIA } });
    // El día del cambio ya vale, sin que nada corra a medianoche.
    expect(await leer(at(DIA, '00:00'))).toMatchObject({ valor: 24, programado: null });
    expect(await bitacora()).toEqual(['Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 12 dic']);
  });

  it('las demás reglas no llevan fecha: valen al guardar', async () => {
    const l = await leerPoliticas(db, g, NOW);
    const numeros = l.grupos.flatMap((x) => x.reglas).filter((r): r is Numero => r.tipo === 'numero');
    expect(numeros.filter((r) => r.conFecha).map((r) => r.clave)).toEqual(['cancelarHoras']);
    expect(numeros.every((r) => r.programado === null)).toBe(true);
    const pausa = numeros.find((r) => r.clave === 'pausaDiasMax')!;
    await expect(cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: pausa.marca, desde: DIA }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'desde' });
    expect(await cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: pausa.marca }, NOW)).toMatchObject({ cambio: true, aviso: null });
  });

  it('desde hoy vale ya; sin día, o con un día fuera de rango, no se guarda', async () => {
    const m = (await leer()).marca;
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m }, NOW)).rejects.toMatchObject({ message: FALTA_DESDE, field: 'desde' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2026-12-07' }, NOW)).rejects.toMatchObject({ message: 'Elige un día de hoy al 8 mar.', field: 'desde' });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2027-03-09' }, NOW)).rejects.toThrow('Elige un día de hoy al 8 mar.');
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2026-02-30' }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'desde' });
    expect((await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: m, desde: '2027-03-08' }, NOW)).regla).toMatchObject({ programado: { desde: '2027-03-08' } });
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: HOY }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, regla: { valor: 24, programado: null } });
    expect((await getBookingRules(db)).valeDesde).toEqual({});
  });

  it('bajarla vale ya y quita lo que venía; con un día que no es hoy, no', async () => {
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const m = (await leer()).marca;
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 4, marca: m, desde: DIA }, NOW)).rejects.toMatchObject({ message: BAJAR_VALE_HOY, field: 'desde' });
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 4, marca: m }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, aviso: { tipo: 'cambia', alumnas: 0 }, regla: { valor: 4, programado: null } });
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 4, valeDesde: {} });
    // La bitácora dice también que el cambio que venía ya no viene.
    expect(await bitacora()).toEqual([
      'Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 12 dic',
      'Cambió «Cancela sin perder su clase»: de 6 a 4 horas; quitó el cambio a 24 horas del 12 dic',
    ]);
  });

  it('«Quitar el cambio» es mandar lo de hoy sin día; mandar lo mismo que ya viene no escribe', async () => {
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const v = await version();
    // Lo mismo que ya viene, aunque con una marca vieja: ya está así.
    expect(await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: 'vieja', desde: DIA }, NOW)).toMatchObject({ cambio: false, aviso: null });
    expect(await version()).toBe(v);
    // Otro día lo reemplaza; luego se quita.
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: '2026-12-15' }, NOW);
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: (await leer()).marca }, NOW);
    expect(r).toMatchObject({ cambio: true, antes: 6, regla: { valor: 6, programado: null }, enTextos: [] });
    expect(await getBookingRules(db)).toMatchObject({ cancelarHoras: 6, valeDesde: {} });
    expect(await bitacora()).toEqual([
      'Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 12 dic',
      'Cambió «Cancela sin perder su clase»: de 6 a 24 horas, desde el 15 dic',
      'Quitó el cambio de «Cancela sin perder su clase» del 15 dic: sigue en 6 horas',
    ]);
  });

  it('la marca: quien vio la regla antes de que se programara choca y recibe lo de ahora, antes que «Elige desde cuándo vale.»', async () => {
    const vio = (await leer()).marca;
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: vio, desde: DIA }, NOW);
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 12, marca: vio, desde: '2026-12-10' }, NOW)).rejects.toMatchObject({
      code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { clave: 'cancelarHoras', valor: 6, programado: { valor: 24, desde: DIA } },
    });
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 12, marca: vio }, NOW)).rejects.toMatchObject({ code: 'conflict' });
    // Quitar el cambio con la marca de antes también choca: no es lo que hay.
    await expect(cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: vio }, NOW)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('Recepción lee lo que viene; no ve la vista previa', async () => {
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const r = await makeEquipo(db, 'recepcion');
    expect(cancelar(await leerPoliticas(db, r, NOW))).toMatchObject({ valor: 6, programado: { valor: 24, desde: DIA } });
    await expect(vistaPreviaRegla(db, r, { clave: 'cancelarHoras', valor: 24, desde: DIA }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('la vista previa de «¿Desde cuándo vale?»', () => {
  it('cuenta las reservas de pie que pierden tiempo y de cuántas alumnas; bajar no le quita a nadie', async () => {
    const studio = await makeStudio(db);
    const alumnaCon = async (nombre: string, usaLaApp: boolean) => {
      const id = await makeStudent(db, nombre);
      if (usaLaApp) await db.update(student).set({ termsAcceptedAt: NOW }).where(eq(student.id, id));
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      return id;
    };
    const ana = await alumnaCon('Ana', true);
    const bea = await alumnaCon('Bea', true);
    const cami = await alumnaCon('Cami', false);
    const seis = await makeClass(db, studio, DIA, '06:00'); // su límite con 6 horas cae justo a las 00:00 del cambio: pierde
    const cinco = await makeClass(db, studio, DIA, '05:00'); // el suyo, el 11 a las 23:00: no pierde
    const antes = await makeClass(db, studio, '2026-12-10', '18:00'); // antes del cambio
    const despues = await makeClass(db, studio, '2026-12-13', '09:00');
    const movida = await makeClass(db, studio, '2026-12-13', '08:00'); // el estudio la mueve después: sin costo hasta que empieza
    for (const [id, cls] of [[ana, seis], [bea, seis], [ana, despues], [cami, cinco], [bea, antes], [bea, movida]]) {
      await book(db, alumna(id), { studentId: id, classId: cls }, NOW);
    }
    await db.update(classSession).set({ movedAt: at(HOY, '11:00') }).where(eq(classSession.id, movida));
    // Una reserva que la alumna ya canceló y una clase que el estudio canceló: no pierden nada, no cuentan.
    const yaCancelada = await makeClass(db, studio, '2026-12-14', '09:00');
    const { bookingId: deBea } = await book(db, alumna(bea), { studentId: bea, classId: yaCancelada }, NOW);
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, deBea));
    const delEstudio = await makeClass(db, studio, '2026-12-13', '10:00');
    await book(db, alumna(cami), { studentId: cami, classId: delEstudio }, NOW);
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, delEstudio));
    const vista = (valor: number, desde?: string) => vistaPreviaRegla(db, g, { clave: 'cancelarHoras', valor, ...(desde ? { desde } : {}) }, NOW);
    expect(await vista(24, DIA)).toEqual({ reservas: 3, alumnas: 2, avisarA: 2, desdeMin: HOY, desdeMax: '2027-03-08' });
    // Desde hoy vale ya: todas las que empiezan desde las 16:00 de hoy.
    expect(await vista(24)).toMatchObject({ reservas: 5, alumnas: 3 });
    expect(await vista(4, DIA)).toMatchObject({ reservas: 0, alumnas: 0, avisarA: 2 });
    await expect(vista(24, '2027-03-09')).rejects.toThrow('Elige un día de hoy al 8 mar.');
    await expect(vistaPreviaRegla(db, g, { clave: 'pausaDiasMax', valor: 20 }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'clave' });
    // Con un cambio ya programado (24 desde el 12), pierde tiempo contra lo que vale hoy (6), no contra lo que viene.
    await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    expect(await vista(30, DIA)).toEqual({ reservas: 3, alumnas: 2, avisarA: 2, desdeMin: HOY, desdeMax: '2027-03-08' });
  });
});
