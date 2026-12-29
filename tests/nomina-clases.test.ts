import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { and, eq, isNull, like, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { auditLog, booking, classSession, nominaClase, setting } from '@/db/schema';
import { markAttendance } from '@/lib/booking/attendance';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { changeClassCoach } from '@/lib/booking/class-move';
import { reabrir } from '@/lib/booking/reabrir';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { decidirClase, quitarSuplencia, regresarClase, volverSuplencia } from '@/lib/nomina/clases';
import type { CodigoNomina } from '@/lib/nomina/errores';
import { cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { SISTEMA, at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { cerrarDePrueba, clase, empezado, otraCoach, quienCobra, regla, seVio, sueldo, tarifa } from './helpers/nomina';

/* Lo que Gerencia decide de una clase (spec 4c §3 y §4.4; pruebas 4, 5 y 6 de §12, lo que escribe). */

const ENE1: PeriodoN = { desde: '2027-01-01', hasta: '2027-01-15', cada: 'quincena', corto: false };
const MARTES = '2027-01-05';
const EL6 = at('2027-01-06', '10:00');
const EL20 = at('2027-01-20', '10:00');

let db: Db;
let st: Studio;
let e: Equipo;
let gaby: string;
let beto: string;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
  beto = await otraCoach(db, 'Beto');
  e = await quienCobra(db);
  await empezado(db);
  await tarifa(db, gaby, 25000);
  await tarifa(db, beto, 30000);
});
const codigo = (c: CodigoNomina) => ({ name: 'NominaError', codigo: c });
const filas = (claseId?: string) => db.select().from(nominaClase).where(claseId ? eq(nominaClase.claseId, claseId) : undefined).orderBy(nominaClase.createdAt);
const vivas = async (tipo: 'pago' | 'suplencia') => (await db.select().from(nominaClase).where(and(isNull(nominaClase.anuladaAt), eq(nominaClase.tipo, tipo)))).map((f) => f.claseId).sort();
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(auditLog.createdAt)).map((r) => [r.action, r.entityId, r.summary]);
/** El renglón de esa clase en la cuenta de la quincena. */
const renglon = async (claseId: string) => {
  const c = await cuentaDePeriodo(db, await leerBase(db), ENE1, EL20);
  const r = c.coaches.flatMap((x) => x.renglones).find((x) => x.tipo === 'clase' && x.clase.id === claseId);
  if (r?.tipo !== 'clase') throw new Error('No sale');
  return { cents: r.cents, cuenta: r.cuenta, suplencia: r.suplencia };
};
/** El id de la decisión de pago que se ve en esa clase. */
const decisionDe = async (claseId: string): Promise<string | null> => (await filas(claseId)).find((f) => f.tipo === 'pago' && f.anuladaAt === null)?.id ?? null;
/** Con la decisión que hay, salvo que se diga otra. */
const decidir = async (claseId: string, x: { pagar?: boolean; motivo?: string; coachId?: string; estado?: 'vacia' | 'cancelada'; decisionId?: string | null } = {}, now = EL6, quien = e) => {
  const { pagar = false, motivo = 'No abrió', coachId = gaby, estado = 'vacia', decisionId = await decisionDe(claseId) } = x;
  await decidirClase(db, quien, { claseId, pagar, motivo, vio: { coachId, estado, decisionId } }, now);
};
const regresar = async (claseId: string, now: Date, quien = e) => regresarClase(db, quien, { claseId, vio: await decisionDe(claseId) }, now);
const suplencia = (hora: string, x: Parameters<typeof clase>[4] = {}) => clase(db, st, MARTES, hora, { coachId: beto, titularId: gaby, vinieron: 1, ...x });

describe('una clase vacía (prueba 4)', () => {
  it('no pagarla y pagarla, con el ajuste en los dos lados', async () => {
    const id = await clase(db, st, MARTES, '08:00', { faltaron: 1 });
    await regla(db, 'dia_hora', 1000, { horas: ['08:00'] });
    expect(await renglon(id)).toMatchObject({ cents: 26000, cuenta: true });
    await decidir(id, { motivo: ' No abrió ' });
    expect(await renglon(id)).toMatchObject({ cents: 0, cuenta: false });
    expect(await filas()).toMatchObject([{ claseId: id, coachId: gaby, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'No abrió', anuladaAt: null, por: 'Ana', porId: e.id, createdAt: EL6 }]);
    expect(await bitacora()).toEqual([['nomina.decidir_clase', id, 'Decidió no pagarle a Gaby la clase del 5 ene a las 8:00 AM, en la que no vino nadie: «No abrió»']]);
    await db.update(setting).set({ value: { inicio: '2027-01-01', contarFaltas: true, pagarVacias: false } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    await decidir(id, { pagar: true, motivo: 'Vino a abrir' });
    expect(await renglon(id)).toMatchObject({ cents: 26000, cuenta: true });
  });

  it('decidir otra vez reemplaza la viva y dice lo que decía antes; lo mismo otra vez no hace nada', async () => {
    const id = await clase(db, st, MARTES, '08:00');
    const luis = await quienCobra(db, 'editar', 'Luis');
    await decidir(id);
    await decidir(id, {}, EL20, luis);
    expect(await filas()).toMatchObject([{ por: 'Ana', createdAt: EL6 }]);
    await decidir(id, { motivo: 'Avisó tarde' }, EL20, luis);
    await decidir(id, { motivo: 'Avisó tarde', pagar: true }, EL20, luis);
    expect(await filas()).toMatchObject([{ pagar: true, motivo: 'Avisó tarde', anuladaAt: null, por: 'Luis', porId: luis.id, createdAt: EL20 }]);
    expect((await bitacora()).map((r) => r[2])).toEqual([
      'Decidió no pagarle a Gaby la clase del 5 ene a las 8:00 AM, en la que no vino nadie: «No abrió»',
      'Decidió no pagarle a Gaby la clase del 5 ene a las 8:00 AM, en la que no vino nadie: «Avisó tarde» (antes, no pagarla: «No abrió»)',
      'Decidió pagarle a Gaby la clase del 5 ene a las 8:00 AM, en la que no vino nadie: «Avisó tarde» (antes, no pagarla: «Avisó tarde»)',
    ]);
  });

  it('dos a la vez con lo mismo: una sola', async () => {
    const id = await clase(db, st, MARTES, '08:00');
    await Promise.all([decidir(id), decidir(id)]);
    expect([await filas(), await bitacora()].map((x) => x.length)).toEqual([1, 1]);
  });

  it('si llega alguien al corregir la lista, se anula y no revive; hay que decidir otra vez, y la anulada se queda', async () => {
    const id = await clase(db, st, MARTES, '08:00', { faltaron: 1 });
    await decidir(id);
    const [{ bookingId }] = await db.select({ bookingId: booking.id }).from(booking).where(eq(booking.classId, id));
    const actor = { kind: 'equipo' as const, id: e.id };
    await markAttendance(db, actor, { bookingId, mark: 'llego' }, EL6);
    expect(await renglon(id)).toMatchObject({ cents: 25000 });
    await expect(decidir(id)).rejects.toMatchObject(codigo('CAMBIO'));
    await markAttendance(db, actor, { bookingId, mark: 'falta' }, EL6);
    expect(await renglon(id)).toMatchObject({ cents: 25000 });
    // Ya no hay ninguna viva que regresar.
    await regresar(id, EL6);
    expect(await bitacora()).toHaveLength(1);
    await decidir(id, { motivo: 'Ahora sí' }, EL20);
    expect(await renglon(id)).toMatchObject({ cents: 0 });
    expect((await filas()).map((f) => [f.motivo, f.anuladaAt === null])).toEqual([['No abrió', false], ['Ahora sí', true]]);
    await regresar(id, EL20);
    expect((await filas()).map((f) => f.motivo)).toEqual(['No abrió']);
  });

  it('solo cuando el reloj ya la cerró, y solo si no vino nadie', async () => {
    const porDar = await clase(db, st, MARTES, '08:00', { queda: 'por_dar' });
    await expect(decidir(porDar)).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
    await expect(decidir(porDar, { estado: 'cancelada' })).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(decidir(await clase(db, st, MARTES, '09:00', { vinieron: 1, sinMarcar: 1 }))).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await filas()).toEqual([]);
  });

  it('si ya no es de la coach que se veía, avisa; la nueva empieza sin decisión', async () => {
    const id = await clase(db, st, MARTES, '08:00');
    await decidir(id);
    await db.update(classSession).set({ coachId: beto }).where(eq(classSession.id, id));
    await expect(decidir(id)).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await renglon(id)).toMatchObject({ cents: 30000 });
    await decidir(id, { coachId: beto });
    expect((await filas()).map((f) => [f.coachId, f.anuladaAt === null])).toEqual(expect.arrayContaining([[gaby, false], [beto, true]]));
  });

  it('con sueldo y sin tarifa también se decide: de eso dependen sus bonos', async () => {
    const caro = await otraCoach(db, 'Caro');
    await sueldo(db, caro, 500000);
    const id = await clase(db, st, MARTES, '08:00', { coachId: caro });
    await decidir(id, { coachId: caro });
    expect(await renglon(id)).toMatchObject({ cents: 0, cuenta: false });
  });
});

describe('una cancelada (prueba 5)', () => {
  it('pagarla suma solo la tarifa; vuelta a abrir y a cancelar, la decisión no revive', async () => {
    const id = await clase(db, st, MARTES, '08:00', { queda: 'cancelada' });
    await regla(db, 'dia_hora', 1000, { horas: ['08:00'] });
    expect(await renglon(id)).toMatchObject({ cents: 0, cuenta: false });
    await decidir(id, { pagar: true, motivo: 'Ya venía', estado: 'cancelada' });
    expect(await renglon(id)).toMatchObject({ cents: 25000, cuenta: false });
    expect((await bitacora())[0][2]).toBe('Decidió pagarle a Gaby la clase del 5 ene a las 8:00 AM, cancelada: «Ya venía»');
    for (const status of ['programada', 'cancelada'] as const) await db.update(classSession).set({ status, cancelledAt: status === 'cancelada' ? EL6 : null }).where(eq(classSession.id, id));
    expect(await renglon(id)).toMatchObject({ cents: 0 });
    await decidir(id, { pagar: true, motivo: 'Ya venía', estado: 'cancelada' });
    expect(await renglon(id)).toMatchObject({ cents: 25000 });
    expect(await filas()).toHaveLength(2);
  });

  it('al cerrar un día, entero o solo la mañana, sus clases quedan en $0: ni tarifa, ni bonos, ni cuentan', async () => {
    const [entero, manana, tarde] = [
      await clase(db, st, '2027-01-07', '08:00', { queda: 'por_dar', vinieron: 2, sinMarcar: 2 }), await clase(db, st, '2027-01-08', '08:00', { queda: 'por_dar' }), await clase(db, st, '2027-01-08', '18:00', { vinieron: 1 }),
    ];
    await regla(db, 'dia_hora', 1000, { dias: [3, 4] });
    await regla(db, 'n_clases', 70000, { n: 2, por: 'quincena', desde: null });
    await closeDay(db, SISTEMA, { date: '2027-01-07' }, EL6);
    await closeDay(db, SISTEMA, { date: '2027-01-08', parte: 'manana', classIds: [manana] }, EL6);
    const origen = async (id: string) => (await db.select().from(classSession).where(eq(classSession.id, id)))[0].cancelOrigen;
    expect([await origen(entero), await origen(manana)]).toEqual(['dia', 'manana']);
    for (const id of [entero, manana]) expect(await renglon(id)).toMatchObject({ cents: 0, cuenta: false });
    const suya = (await cuentaDePeriodo(db, await leerBase(db), ENE1, EL20)).coaches.find((c) => c.coachId === gaby)!;
    expect([suya.totalCents, suya.clases, suya.renglones.map((r) => r.clave)]).toEqual([26000, 1, [entero, manana, tarde].map((id) => `clase:${id}`)]);
    // Como cualquier cancelada, se puede decidir pagar su tarifa.
    await decidir(entero, { pagar: true, motivo: 'Ya venía', estado: 'cancelada' }, EL20);
    expect(await renglon(entero)).toMatchObject({ cents: 25000, cuenta: false });
  });

  it('solo cuando ya pasó su hora: por venir todavía se puede volver a abrir', async () => {
    const id = await clase(db, st, '2027-01-07', '18:00', { queda: 'por_dar' });
    await cancelClass(db, SISTEMA, { classId: id }, EL6);
    const x = { pagar: true, motivo: 'Ya venía', estado: 'cancelada' as const };
    for (const hora of ['17:59', '18:00', '18:49']) await expect(decidir(id, x, at('2027-01-07', hora))).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
    expect(await filas()).toEqual([]);
    await decidir(id, x, at('2027-01-07', '18:50'));
    expect(await vivas('pago')).toEqual([id]);
    // Con la decisión puesta, ya no hay forma de volver a abrirla.
    await db.update(classSession).set({ cancelOrigen: 'dia' }).where(eq(classSession.id, id));
    await expect(reabrir(db, SISTEMA, { date: '2027-01-07', parte: 'dia' }, at('2027-01-07', '18:50'))).rejects.toThrow('Ese día no tiene clases cerradas que volver a abrir.');
  });

  it('sin tarifa ese día, con sueldo o sin él, no hay nada que decidir; con una de $0, sí', async () => {
    const caro = await otraCoach(db, 'Caro');
    const id = await clase(db, st, MARTES, '08:00', { queda: 'cancelada', coachId: caro });
    const x = { pagar: true, coachId: caro, estado: 'cancelada' as const };
    await expect(decidir(id, x)).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
    await sueldo(db, caro, 500000);
    await tarifa(db, caro, 20000, '2027-01-06');
    await expect(decidir(id, x)).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
    await tarifa(db, caro, 0, MARTES);
    await decidir(id, x);
    expect(await vivas('pago')).toEqual([id]);
  });

  it('la que quitó un horario nuevo no se decide; cancelada mientras se veía vacía, avisa', async () => {
    const horario = await clase(db, st, MARTES, '08:00', { queda: 'cancelada' });
    await db.update(classSession).set({ cancelOrigen: 'horario' }).where(eq(classSession.id, horario));
    await expect(decidir(horario, { estado: 'cancelada' })).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
    await expect(decidir(await clase(db, st, MARTES, '09:00', { queda: 'cancelada' }))).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await filas()).toEqual([]);
  });
});

describe('regresar una decisión', () => {
  it('la borra, y lo que decía queda en la bitácora; otra vez no hace nada', async () => {
    const [id, otra] = [await clase(db, st, MARTES, '08:00'), await suplencia('09:00', { vinieron: 0 })];
    await decidir(id);
    await decidir(otra, { coachId: beto });
    await quitarSuplencia(db, e, seVio(beto, otra), EL6);
    await regresar(id, EL6);
    await regresar(id, EL6);
    await regresar(otra, EL6);
    expect(await renglon(id)).toMatchObject({ cents: 25000 });
    expect((await filas()).map((f) => [f.claseId, f.tipo])).toEqual([[otra, 'suplencia']]);
    expect((await bitacora()).slice(3)).toEqual([
      ['nomina.regresar_clase', id, 'Regresó la clase del 5 ene a las 8:00 AM, de Gaby, a como estaba (antes, no pagarla: «No abrió»)'],
      ['nomina.regresar_clase', otra, 'Regresó la clase del 5 ene a las 9:00 AM, de Beto, a como estaba (antes, no pagarla: «No abrió»)'],
    ]);
  });
});

describe('la seña de suplencia (prueba 6)', () => {
  it('se quita en varias a la vez y se vuelve a contar; el bono de «cubrió» va y viene', async () => {
    const [a, b, c] = [await suplencia('08:00'), await suplencia('09:00'), await suplencia('10:00')];
    await regla(db, 'cubrio', 5000);
    await quitarSuplencia(db, e, seVio(beto, b, a, b), EL6);
    expect([await renglon(a), await renglon(b), await renglon(c)].map((r) => [r.cents, r.suplencia])).toEqual([[30000, false], [30000, false], [35000, true]]);
    expect(await vivas('suplencia')).toEqual([a, b].sort());
    expect((await filas())[0]).toMatchObject({ coachId: beto, estado: null, pagar: null, motivo: null, por: 'Ana', porId: e.id, createdAt: EL6 });
    // Las que ya la tenían quitada no se escriben otra vez.
    await quitarSuplencia(db, e, seVio(beto, a, b), EL6);
    await quitarSuplencia(db, e, seVio(beto, a, c), EL6);
    expect(await vivas('suplencia')).toEqual([a, b, c].sort());
    await volverSuplencia(db, e, seVio(beto, c, a), EL6);
    await volverSuplencia(db, e, seVio(beto, c, a), EL6);
    expect(await vivas('suplencia')).toEqual([b]);
    expect(await renglon(a)).toMatchObject({ cents: 35000, suplencia: true });
    expect(await bitacora()).toEqual([
      ['nomina.quitar_suplencia', null, 'Quitó la seña de suplencia a 2 clases: la del 5 ene a las 8:00 AM (Beto cubrió a Gaby) y la del 5 ene a las 9:00 AM (Beto cubrió a Gaby)'],
      ['nomina.quitar_suplencia', c, 'Quitó la seña de suplencia a la clase del 5 ene a las 10:00 AM (Beto cubrió a Gaby)'],
      ['nomina.volver_suplencia', null, 'Volvió a contar como suplencia 2 clases: la del 5 ene a las 8:00 AM (Beto cubrió a Gaby) y la del 5 ene a las 10:00 AM (Beto cubrió a Gaby)'],
    ]);
  });

  it('todas o ninguna: si una ya no es suplencia, o no se sabe de quién era, no se quita ninguna', async () => {
    const buena = await suplencia('08:00');
    const deRegreso = await suplencia('09:00');
    await db.update(classSession).set({ coachId: gaby }).where(eq(classSession.id, deRegreso));
    const deAntes = await suplencia('10:00', { titularId: null });
    for (const [mala, quien] of [[deRegreso, gaby], [deAntes, beto]]) await expect(quitarSuplencia(db, e, [...seVio(beto, buena), ...seVio(quien, mala)], EL6)).rejects.toMatchObject({ ...codigo('CAMBIO'), datos: [mala] });
    const horario = await suplencia('11:00', { queda: 'cancelada', vinieron: 0 });
    await db.update(classSession).set({ cancelOrigen: 'horario' }).where(eq(classSession.id, horario));
    await expect(quitarSuplencia(db, e, seVio(beto, buena, horario), EL6)).rejects.toMatchObject(codigo('CAMBIO'));
    for (const mala of [randomUUID(), 'x']) await expect(quitarSuplencia(db, e, seVio(beto, buena, mala), EL6)).rejects.toBeInstanceOf(UserFacingError);
    await expect(quitarSuplencia(db, e, [], EL6)).rejects.toMatchObject(codigo('DATOS'));
    await expect(volverSuplencia(db, e, [], EL6)).rejects.toMatchObject(codigo('DATOS'));
    expect([await filas(), await bitacora()]).toEqual([[], []]);
  });

  it('si mientras se veía la lista pasó a otra coach que también cubre, avisa cuál fue y no escribe ninguna', async () => {
    const [a, b, c] = [await suplencia('08:00'), await suplencia('09:00'), await suplencia('10:00')];
    await regla(db, 'cubrio', 5000);
    const caro = await otraCoach(db, 'Caro');
    await tarifa(db, caro, 40000);
    const pasaACaro = (id: string) => db.update(classSession).set({ coachId: caro }).where(eq(classSession.id, id));
    await pasaACaro(b);
    await expect(quitarSuplencia(db, e, seVio(beto, a, b), EL6)).rejects.toMatchObject({ ...codigo('CAMBIO'), datos: [b] });
    expect([await filas(), (await bitacora()).length]).toEqual([[], 0]);
    expect(await renglon(b)).toMatchObject({ cents: 45000, suplencia: true });
    // Con la que la tiene hoy, sí; y ya quitada, quien la siga viendo con la de antes también se entera.
    await quitarSuplencia(db, e, [...seVio(beto, a, c), ...seVio(caro, b)], EL6);
    expect(await renglon(b)).toMatchObject({ cents: 40000, suplencia: false });
    for (const f of [quitarSuplencia, volverSuplencia]) await expect(f(db, e, seVio(beto, a, b), EL6)).rejects.toMatchObject({ ...codigo('CAMBIO'), datos: [b] });
    // La misma clase dos veces, con dos coaches: una de las dos ya no es.
    await expect(volverSuplencia(db, e, [...seVio(caro, b), ...seVio(beto, b)], EL6)).rejects.toMatchObject({ ...codigo('CAMBIO'), datos: [b] });
    // Quitada, pasa a otra: la seña se anula, y volver a contarla con la de antes avisa en vez de dar por hecho que ya cuenta.
    await pasaACaro(c);
    await expect(volverSuplencia(db, e, seVio(beto, a, c), EL6)).rejects.toMatchObject({ ...codigo('CAMBIO'), datos: [c] });
    expect(await vivas('suplencia')).toEqual([a, b].sort());
    expect((await bitacora()).length).toBe(1);
  });

  it('también en una clase por venir; con otra coach se anula y vuelve a contar, y se puede quitar otra vez', async () => {
    const id = await clase(db, st, '2027-01-12', '08:00', { coachId: beto, titularId: gaby, queda: 'por_dar' });
    await quitarSuplencia(db, e, seVio(beto, id), EL6);
    const caro = await otraCoach(db, 'Caro');
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: caro }, EL6);
    expect(await vivas('suplencia')).toEqual([]);
    await volverSuplencia(db, e, seVio(caro, id), EL6);
    await quitarSuplencia(db, e, seVio(caro, id), EL6);
    expect((await filas()).map((f) => [f.coachId, f.anuladaAt === null])).toEqual(expect.arrayContaining([[beto, false], [caro, true]]));
    // De regreso con Gaby deja de serlo, y la anulada no estorba.
    await changeClassCoach(db, SISTEMA, { classId: id, coachId: gaby }, EL6);
    await expect(quitarSuplencia(db, e, seVio(gaby, id), EL6)).rejects.toMatchObject(codigo('CAMBIO'));
  });

  it('de una suplencia vacía, la decisión de pago y la seña van cada una por su lado', async () => {
    const id = await suplencia('08:00', { vinieron: 0 });
    await quitarSuplencia(db, e, seVio(beto, id), EL6);
    await decidir(id, { coachId: beto });
    await volverSuplencia(db, e, seVio(beto, id), EL6);
    expect([await vivas('pago'), await vivas('suplencia')]).toEqual([[id], []]);
  });
});

describe('otra persona decidió mientras la veía', () => {
  let id: string;
  let luis: Equipo;
  beforeEach(async () => {
    id = await clase(db, st, MARTES, '08:00');
    luis = await quienCobra(db, 'editar', 'Luis');
  });
  const queda = async () => (await filas()).map((f) => [f.pagar, f.motivo, f.por]);

  it('no la vio decidida: no se guarda encima', async () => {
    await decidir(id, { pagar: true, motivo: 'Vino a abrir' }, EL6, luis);
    await expect(decidir(id, { decisionId: null })).rejects.toMatchObject(codigo('CAMBIO'));
    expect([await queda(), (await bitacora()).length]).toEqual([[[true, 'Vino a abrir', 'Luis']], 1]);
  });

  it('la cambió, o la quitó: ni se decide encima ni se regresa la nueva', async () => {
    await decidir(id);
    const vista = await decisionDe(id);
    await decidir(id, { motivo: 'Avisó tarde' }, EL6, luis);
    await expect(decidir(id, { pagar: true, motivo: 'Vino', decisionId: vista })).rejects.toMatchObject(codigo('CAMBIO'));
    for (const vio of [vista, null]) await expect(regresarClase(db, e, { claseId: id, vio }, EL6)).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await queda()).toEqual([[false, 'Avisó tarde', 'Luis']]);
    const nueva = await decisionDe(id);
    await regresar(id, EL6, luis);
    await expect(decidir(id, { pagar: true, motivo: 'Vino', decisionId: nueva })).rejects.toMatchObject(codigo('CAMBIO'));
    // Regresar una que ya no está queda como se pedía.
    await regresarClase(db, e, { claseId: id, vio: nueva }, EL6);
    expect([await queda(), (await bitacora()).length]).toEqual([[], 3]);
  });

  it('un doble toque, con lo que se veía antes del primero, no falla ni escribe', async () => {
    for (const x of [{}, { pagar: true, motivo: 'Vino a abrir' }]) {
      const decisionId = await decisionDe(id);
      for (let i = 0; i < 2; i++) await decidir(id, { ...x, decisionId });
    }
    expect([await queda(), (await bitacora()).length]).toEqual([[[true, 'Vino a abrir', 'Ana']], 2]);
  });
});

describe('con el periodo cerrado', () => {
  it('ni decidir ni regresar; el mismo envío que ya se guardó no falla', async () => {
    const [decidida, sinDecidir] = [await clase(db, st, MARTES, '08:00'), await clase(db, st, MARTES, '09:00')];
    await decidir(decidida);
    await cerrarDePrueba(db, ENE1);
    await decidir(decidida, {}, EL20);
    await expect(decidir(decidida, { pagar: true }, EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await expect(decidir(sinDecidir, {}, EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await expect(regresar(decidida, EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    expect(await vivas('pago')).toEqual([decidida]);
    // Tampoco una que se le anotó después: «No pagarla» ahí es otra cosa.
    const nueva = await clase(db, st, MARTES, '10:00');
    await expect(decidir(nueva, {}, EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
  });

  it('la seña, solo en una clase que no está en la foto de esa coach, y todas o ninguna', async () => {
    const [enFoto, quitada, deGaby] = [await suplencia('08:00'), await suplencia('09:00'), await clase(db, st, MARTES, '10:00', { vinieron: 1 })];
    await quitarSuplencia(db, e, seVio(beto, quitada), EL6);
    await cerrarDePrueba(db, ENE1);
    // La dio Beto y nadie lo anotó: está en la foto, pero de Gaby.
    await db.update(classSession).set({ coachId: beto }).where(eq(classSession.id, deGaby));
    await expect(quitarSuplencia(db, e, seVio(beto, deGaby, enFoto), EL20)).rejects.toMatchObject({ ...codigo('YA_EN_LA_FOTO'), datos: [enFoto] });
    await expect(volverSuplencia(db, e, seVio(beto, quitada), EL20)).rejects.toMatchObject({ ...codigo('YA_EN_LA_FOTO'), datos: [quitada] });
    expect(await vivas('suplencia')).toEqual([quitada]);
    await quitarSuplencia(db, e, seVio(beto, deGaby), EL20);
    expect(await vivas('suplencia')).toEqual([deGaby, quitada].sort());
    await volverSuplencia(db, e, seVio(beto, deGaby), EL20);
    expect(await vivas('suplencia')).toEqual([quitada]);
  });

  it('la seña en una del periodo abierto se quita aunque el anterior esté cerrado', async () => {
    await cerrarDePrueba(db, ENE1);
    const id = await clase(db, st, '2027-01-18', '08:00', { coachId: beto, titularId: gaby, vinieron: 1 });
    await quitarSuplencia(db, e, seVio(beto, id), EL20);
    expect(await vivas('suplencia')).toEqual([id]);
  });
});

it('una clase de antes de empezar no entra en ningún periodo: no hay nada que decidir', async () => {
  const id = await clase(db, st, '2026-12-30', '08:00', { coachId: beto, titularId: gaby });
  await tarifa(db, beto, 100, '2026-12-01');
  for (const cerrado of [false, true]) {
    if (cerrado) await cerrarDePrueba(db, ENE1);
    await expect(decidir(id, { coachId: beto })).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
    await expect(quitarSuplencia(db, e, seVio(beto, id), EL6)).rejects.toMatchObject(codigo('NADA_QUE_DECIDIR'));
  }
});

it('sin empezar, sin permiso o con datos malos, nada', async () => {
  const id = await suplencia('08:00', { vinieron: 0 });
  for (const que of ['nada', 'ver'] as const) {
    const x = await quienCobra(db, que);
    await expect(decidir(id, { coachId: beto }, EL6, x)).rejects.toBeInstanceOf(UserFacingError);
    for (const f of [() => regresar(id, EL6, x), () => quitarSuplencia(db, x, seVio(beto, id), EL6), () => volverSuplencia(db, x, seVio(beto, id), EL6)]) await expect(f()).rejects.toBeInstanceOf(UserFacingError);
  }
  for (const motivo of ['', ' \u200B ']) await expect(decidir(id, { coachId: beto, motivo })).rejects.toMatchObject(codigo('FALTA_MOTIVO'));
  await expect(decidir(id, { coachId: beto, motivo: 'a'.repeat(141) })).rejects.toMatchObject(codigo('DATOS'));
  await expect(decidir(id, { coachId: beto, pagar: 'no' as unknown as boolean })).rejects.toMatchObject(codigo('DATOS'));
  await expect(decidir(randomUUID())).rejects.toBeInstanceOf(UserFacingError);
  await db.delete(setting).where(eq(setting.key, REGLAS_NOMINA_KEY));
  await expect(decidir(id, { coachId: beto })).rejects.toMatchObject(codigo('SIN_EMPEZAR'));
  await expect(quitarSuplencia(db, e, seVio(beto, id), EL6)).rejects.toMatchObject(codigo('SIN_EMPEZAR'));
  expect([await filas(), await bitacora()]).toEqual([[], []]);
});

it('los candados: primero el del pago y después las clases, siempre en el mismo orden; la clase se lee ya bloqueada', async () => {
  const ids = [await suplencia('08:00', { vinieron: 0 }), await suplencia('09:00', { vinieron: 0 }), await suplencia('10:00', { vinieron: 0 })];
  const alReves = [...ids].sort().reverse();
  let consultas: { q: string; p: unknown[] }[] = [];
  let laDecision: string | null = null;
  const vista = drizzle({ client: (db as unknown as { $client: PGlite }).$client, schema, logger: { logQuery: (q, p) => void consultas.push({ q, p }) } }) as unknown as Db;
  const casos = [
    () => quitarSuplencia(vista, e, seVio(beto, ...alReves), EL6), () => volverSuplencia(vista, e, seVio(beto, ...alReves), EL6),
    () => decidirClase(vista, e, { claseId: ids[0], pagar: false, motivo: 'x', vio: { coachId: beto, estado: 'vacia', decisionId: null } }, EL6), async () => regresarClase(vista, e, { claseId: ids[0], vio: laDecision }, EL6),
  ];
  for (const [i, f] of casos.entries()) {
    laDecision = await decisionDe(ids[0]);
    consultas = [];
    await f();
    const bloqueos = consultas.flatMap(({ q, p }, n) => (/for no key update/.test(q) ? [{ n, id: p[0] }] : []));
    expect(consultas.filter(({ q }) => !/^(begin|commit)/i.test(q))[0].q).toMatch(/^lock table nomina_cierre/);
    expect(bloqueos.map((b) => b.id)).toEqual(i < 2 ? [...ids].sort() : [ids[0]]);
    // Nada de sus reservas ni de lo ya decidido se lee antes del último bloqueo, y nada se escribe antes.
    const antes = consultas.slice(0, bloqueos.at(-1)!.n).map((c) => c.q).join('\n');
    expect(antes).not.toMatch(/"booking"|"nomina_clase"|^(insert|update|delete)/im);
    expect(consultas.some(({ q }) => /isolation level repeatable read/i.test(q))).toBe(false);
  }
  expect((await db.execute(sql`select count(*)::int as n from nomina_clase`)).rows).toEqual([{ n: 0 }]);
});
