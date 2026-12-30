import { randomUUID } from 'node:crypto';
import { asc, eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession, nominaFrecuencia, nominaTarifa, setting, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { moverInicio } from '@/lib/nomina/ajustes';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { decidir, diferencias, regresarLote } from '@/lib/nomina/diferencias';
import { cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import { ponerTarifa, quitarTarifa, sugerirTarifa, verTarifa } from '@/lib/nomina/tarifas';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { EMPIEZA, cerrarDePrueba, clase, empezado, otraCoach, quienCobra, sueldo, tarifa } from './helpers/nomina';

/* Escribir tarifas (spec 4c §4.1; prueba 7 de §12 y lecturas 25, 30, 34 y 37 de §16). El 1 de enero de 2027 es viernes. */

const Q = (desde: string, hasta: string): PeriodoN => ({ desde, hasta, cada: 'quincena', corto: false });
const ENE1 = Q('2027-01-01', '2027-01-15');
const ENE2 = Q('2027-01-16', '2027-01-31');
const EL5 = at('2027-01-05', '10:00');
const EL20 = at('2027-01-20', '22:00');
const quien = { por: 'Ana', porId: 'prueba', createdAt: EL5 };

let db: Db;
let st: Studio;
let gaby: string;
let e: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
  e = await quienCobra(db);
});

const falla = (codigo: string) => expect.objectContaining({ codigo });
const tarifas = async () => (await db.select().from(nominaTarifa).orderBy(asc(nominaTarifa.orden))).map((t) => [t.cents, t.desde, t.hasta]);
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(asc(auditLog.createdAt))).map((a) => [a.action, a.entityId, a.summary]);
const suya = async (p: PeriodoN, coachId = gaby) => (await cuentaDePeriodo(db, await leerBase(db), p, EL20)).coaches.find((c) => c.coachId === coachId)!;
/** Cada clase de su periodo: el día y su tarifa; «falta» si dice «Sin tarifa». */
const porClase = async (p: PeriodoN) => (await suya(p)).renglones.flatMap((r) => (r.tipo === 'clase' ? [[r.clase.dia.slice(8), r.sinTarifa ? 'falta' : r.tarifaCents]] : []));
const poner = (cents: number | null, desde: string, now = EL20, coachId = gaby) => ponerTarifa(db, e, { coachId, cents, desde }, now);
const ver = (cents: number | null, desde: string, now = EL20) => verTarifa(db, e, { coachId: gaby, cents, desde }, now);
const sale = (now = EL20, x: { coachId?: string; inicio?: string } = {}) => sugerirTarifa(db, e, { coachId: gaby, ...x }, now);
const lasDifs = async () => (await diferencias(db, await leerBase(db), EL20)).map((d) => [d.nombre, d.cents, d.sinTarifa]);

describe('el permiso', () => {
  it('sin «editar» no se guarda nada; sin «ver» no se lee nada', async () => {
    await empezado(db);
    const id = await tarifa(db, gaby, 20000);
    const [soloVe, nada] = [await quienCobra(db, 'ver', 'Vero'), await quienCobra(db, 'nada', 'Nada')];
    for (const x of [soloVe, nada]) {
      await expect(ponerTarifa(db, x, { coachId: gaby, cents: 25000, desde: '2027-01-16' }, EL20)).rejects.toThrow(UserFacingError);
      await expect(quitarTarifa(db, x, id, EL20)).rejects.toThrow(UserFacingError);
    }
    await expect(sugerirTarifa(db, nada, { coachId: gaby }, EL20)).rejects.toThrow(UserFacingError);
    await expect(verTarifa(db, nada, { coachId: gaby, cents: 25000, desde: '2027-01-16' }, EL20)).rejects.toThrow(UserFacingError);
    expect(await sugerirTarifa(db, soloVe, { coachId: gaby }, EL20)).toBe('2027-01-20');
    expect(await verTarifa(db, soloVe, { coachId: gaby, cents: 25000, desde: '2027-01-16' }, EL20)).toEqual({ clases: 0, hasta: null });
    expect([await tarifas(), await bitacora()]).toEqual([[[20000, EMPIEZA, null]], []]);
  });
});

describe('el día que sale puesto', () => {
  it('quien no tiene nada: el primer día sin cerrar; quien ya tiene tarifa, hoy, también si es de $0', async () => {
    await empezado(db);
    expect(await sale()).toBe('2027-01-01');
    await cerrarDePrueba(db, ENE1);
    expect(await sale()).toBe('2027-01-16');
    // El día es el de Cancún: a las 10 de la noche en UTC ya es el 21.
    await tarifa(db, gaby, 0, '2027-01-18');
    expect(await sale()).toBe('2027-01-20');
  });

  it('decisión 1: quien ya tiene sueldo, hoy, aunque nunca haya tenido tarifa; lo de antes va en su sueldo', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    for (const dia of ['2027-01-16', '2027-01-19', '2027-01-20', '2027-01-21']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    expect(await sale()).toBe('2027-01-20');
    await poner(25000, await sale());
    expect(await porClase(ENE2)).toEqual([['16', null], ['19', null], ['20', 25000], ['21', 25000]]);
    expect(await suya(ENE2)).toMatchObject({ sueldoCents: 300000, clasesCents: 50000, frenos: [] });
  });

  it('mientras falta el sueldo de la frecuencia nueva, también hoy', async () => {
    await empezado(db);
    await sueldo(db, gaby, 300000);
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'semana', desde: '2027-01-16' });
    expect((await suya({ desde: '2027-01-18', hasta: '2027-01-24', cada: 'semana', corto: false })).frenos).toEqual([{ tipo: 'falta_sueldo', coachId: gaby }]);
    expect(await sale()).toBe('2027-01-20');
  });

  it('una tarifa solo para días cerrados no cuenta como tener', async () => {
    await empezado(db);
    await cerrarDePrueba(db, ENE1);
    await poner(25000, '2027-01-04');
    expect(await sale()).toBe('2027-01-16');
  });

  it('a media quincena sin nada: el primer día en que se quedó sin tarifa ni sueldo', async () => {
    await empezado(db);
    await tarifa(db, gaby, 20000);
    await tarifa(db, gaby, null, '2027-01-10');
    expect(await sale()).toBe('2027-01-10');
    // Con sueldo la primera quincena, los días de esa ya los cubre.
    await sueldo(db, gaby, 300000);
    await sueldo(db, gaby, null, { desde: '2027-01-16' });
    expect(await sale()).toBe('2027-01-16');
  });

  it('con una tarifa por empezar, hoy sigue sin tener: sale el primer día abierto', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000, '2027-01-25');
    expect(await sale()).toBe('2027-01-01');
  });

  it('con «Sin sueldo» y uno de la otra frecuencia ya empezado, falta su sueldo: ni «Sin tarifa», ni una desde antes de hoy', async () => {
    await empezado(db);
    await sueldo(db, gaby, null);
    await clase(db, st, '2027-01-18', '08:00', { vinieron: 1 });
    expect([await sale(), (await suya(ENE2)).frenos.map((f) => f.tipo)]).toEqual(['2027-01-01', ['sin_tarifa']]);
    await sueldo(db, gaby, 150000, { cada: 'semana', desde: '2027-01-11' });
    expect([await sale(), (await suya(ENE2)).frenos.map((f) => f.tipo)]).toEqual(['2027-01-20', ['falta_sueldo']]);
  });

  it('antes de empezar: el inicio de la pantalla; con tarifa o sueldo ya escritos, hoy; sin ese dato, hoy', async () => {
    expect(await sale(EL20, { inicio: '2027-01-16' })).toBe('2027-01-16');
    expect(await sale(EL20, { inicio: '2027-02-01' })).toBe('2027-02-01');
    expect(await sale()).toBe('2027-01-20');
    await expect(sale(EL20, { inicio: '2027-02-30' })).rejects.toEqual(falla('DATOS'));
    await sueldo(db, gaby, 300000);
    expect(await sale(EL20, { inicio: '2027-01-16' })).toBe('2027-01-20');
    expect(await sale(EL20, { inicio: '2027-02-01' })).toBe('2027-02-01');
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, beto, 25000, '2027-01-16');
    expect(await sale(EL20, { coachId: beto, inicio: '2027-01-16' })).toBe('2027-01-20');
  });

  it('con el inicio por llegar, hoy; una coach que no está, no existe', async () => {
    await empezado(db, { inicio: '2027-02-01' });
    expect(await sale()).toBe('2027-01-20');
    await expect(sale(EL20, { coachId: randomUUID() })).rejects.toEqual(falla('NO_EXISTE'));
  });
});

describe('poner una tarifa', () => {
  it('a media quincena: el día de antes, el mismo y el siguiente, a la hora de Cancún; dice cuántas ya dadas cambian', async () => {
    await empezado(db);
    await tarifa(db, gaby, 20000);
    // La del 17 a las 8:10 PM ya es 18 en UTC.
    for (const [dia, hora] of [['2027-01-17', '20:10'], ['2027-01-18', '08:00'], ['2027-01-19', '08:00']]) await clase(db, st, dia, hora, { vinieron: 1 });
    await clase(db, st, '2027-01-25', '08:00', { queda: 'por_dar' });
    await clase(db, st, '2027-01-20', '20:00', { queda: 'por_dar' });
    await clase(db, st, '2027-01-19', '09:00', { queda: 'cancelada' });
    await clase(db, st, '2027-01-19', '18:00', { coachId: await otraCoach(db, 'Beto'), vinieron: 1 });
    expect(await ver(25000, '2027-01-18')).toEqual({ clases: 2, hasta: null });
    const { id, despues } = await poner(25000, '2027-01-18');
    expect(despues).toEqual([]);
    expect(await porClase(ENE2)).toEqual([['17', 20000], ['18', 25000], ['19', 25000], ['19', 25000], ['20', 25000], ['25', 25000]]);
    expect((await suya(ENE2)).clasesCents).toBe(70000);
    expect((await db.select().from(nominaTarifa).where(eq(nominaTarifa.id, id)))[0]).toMatchObject({ coachId: gaby, por: 'Ana', porId: e.id, createdAt: EL20 });
    expect(await bitacora()).toEqual([['nomina.tarifa', id, 'Le puso a Gaby una tarifa de $250 por clase desde el 18 de enero; antes, $200']]);
    // Ya puesta, no cambia nada más; una de después, solo desde su día.
    expect(await ver(25000, '2027-01-18')).toEqual({ clases: 0, hasta: null });
    expect(await ver(30000, '2027-01-21')).toEqual({ clases: 0, hasta: null });
  });

  it('las vacías cuentan solo si se pagan, y las que ya cambian por otra de después, no', async () => {
    await empezado(db, { pagarVacias: false });
    await clase(db, st, '2027-01-05', '08:00');
    await clase(db, st, '2027-01-06', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-12', '08:00', { vinieron: 1 });
    await tarifa(db, gaby, 30000, '2027-01-10');
    expect(await ver(25000, '2027-01-01')).toEqual({ clases: 1, hasta: null });
    // «Sin tarifa» y $0 no son lo mismo.
    expect(await ver(0, '2027-01-01')).toEqual({ clases: 1, hasta: null });
    expect(await ver(null, '2027-01-01')).toEqual({ clases: 0, hasta: null });
  });

  it('«Sin tarifa desde…», y $0, que no es lo mismo', async () => {
    await empezado(db);
    await tarifa(db, gaby, 20000);
    for (const dia of ['2027-01-16', '2027-01-18', '2027-01-20']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    const { id } = await poner(null, '2027-01-18');
    expect(await porClase(ENE2)).toEqual([['16', 20000], ['18', 'falta'], ['20', 'falta']]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.tarifa', id, 'Dejó a Gaby sin tarifa desde el 18 de enero; antes, $200']);
    const cero = await poner(0, '2027-01-20');
    expect(await porClase(ENE2)).toEqual([['16', 20000], ['18', 'falta'], ['20', 0]]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.tarifa', cero.id, 'Le puso a Gaby una tarifa de $0 por clase desde el 20 de enero; antes, sin tarifa']);
  });

  it('otra ya escrita para después sigue valiendo y se dice; la que no cambia nada, no se dice', async () => {
    await empezado(db);
    await tarifa(db, gaby, 20000);
    await tarifa(db, gaby, 28000, '2027-02-01');
    await tarifa(db, gaby, 30000, '2027-02-01');
    await tarifa(db, gaby, null, '2027-02-10');
    expect((await poner(null, '2027-01-18')).despues).toEqual(['2027-02-01']);
    expect((await poner(25000, '2027-01-20')).despues).toEqual(['2027-02-01', '2027-02-10']);
    expect((await poner(30000, '2027-01-25')).despues).toEqual(['2027-02-10']);
    expect((await poner(31000, '2027-02-01')).despues).toEqual(['2027-02-10']);
    await clase(db, st, '2027-02-01', '08:00', { vinieron: 1 });
    expect(await porClase(Q('2027-02-01', '2027-02-15'))).toEqual([['01', 31000]]);
  });

  it('dos toques: la misma desde el mismo día no se guarda otra vez; otra cantidad sí, y vale la última', async () => {
    await empezado(db);
    await poner(25000, '2027-01-18');
    await expect(poner(25000, '2027-01-18')).rejects.toEqual(falla('SIN_CAMBIOS'));
    await poner(26000, '2027-01-18');
    await poner(25000, '2027-01-18');
    expect((await tarifas()).map((t) => t[0])).toEqual([25000, 26000, 25000]);
    expect(await bitacora()).toHaveLength(3);
  });

  it('datos que no son, y una coach que no está; la que ya salió del equipo sí, para pagarle lo que dio', async () => {
    await empezado(db);
    for (const [cents, desde] of [[-1, '2027-01-18'], [9_999_901, '2027-01-18'], [250.5, '2027-01-18'], [Number.NaN, '2027-01-18'], [25000, '2027-02-30'], [25000, '']] as const) {
      await expect(poner(cents, desde)).rejects.toEqual(falla('DATOS'));
      await expect(ver(cents, desde)).rejects.toEqual(falla('DATOS'));
    }
    await expect(poner(25000, '2027-01-18', EL20, randomUUID())).rejects.toEqual(falla('NO_EXISTE'));
    expect(await tarifas()).toEqual([]);
    await db.update(teamMember).set({ removedAt: EL5 }).where(eq(teamMember.id, gaby));
    await poner(9_999_900, '2027-01-18');
    expect(await tarifas()).toEqual([[9_999_900, '2027-01-18', null]]);
  });

  it('un año mal escrito se rechaza antes del candado: hasta dos años después de hoy, y el inicio también dos antes', async () => {
    const sinBase = {} as Db;
    for (const desde of ['2029-01-21', '9999-01-01']) {
      await expect(ponerTarifa(sinBase, e, { coachId: gaby, cents: 25000, desde }, EL20)).rejects.toEqual(falla('DATOS'));
      await expect(verTarifa(sinBase, e, { coachId: gaby, cents: 25000, desde }, EL20)).rejects.toEqual(falla('DATOS'));
    }
    for (const inicio of ['2029-01-21', '2025-01-19', '0202-01-01']) await expect(sugerirTarifa(sinBase, e, { coachId: gaby, inicio }, EL20)).rejects.toEqual(falla('DATOS'));
    expect([await sale(EL20, { inicio: '2029-01-20' }), await sale(EL20, { inicio: '2025-01-20' })]).toEqual(['2029-01-20', '2025-01-20']);
    await empezado(db);
    await poner(25000, '2029-01-20');
    await poner(20000, '2024-12-01');
    expect((await tarifas()).map((t) => t[1])).toEqual(['2029-01-20', '2024-12-01']);
  });

  it('antes de empezar se puede; todavía no hay clases que cambien', async () => {
    await clase(db, st, '2027-01-18', '08:00', { vinieron: 1 });
    expect(await ver(25000, '2027-01-16')).toEqual({ clases: 0, hasta: null });
    await poner(25000, '2027-01-16');
    await empezado(db);
    expect(await porClase(ENE2)).toEqual([['18', 25000]]);
  });

  it('decisión 2: al mover el inicio, la tarifa se queda en su día', async () => {
    await empezado(db, { inicio: '2027-01-16' });
    await poner(25000, '2027-01-16');
    for (const dia of ['2027-01-15', '2027-01-16']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    // Con una de antes del inicio no cuenta ninguna clase de más.
    expect(await ver(30000, '2027-01-10')).toEqual({ clases: 0, hasta: null });
    await moverInicio(db, e, { inicio: '2027-01-01', vio: '2027-01-16' }, EL20);
    expect([await porClase(ENE1), await porClase(ENE2)]).toEqual([[['15', 'falta']], [['16', 25000]]]);
    await sueldo(db, gaby, 300000);
    expect(await porClase(ENE1)).toEqual([['15', null]]);
    await poner(24000, '2027-01-01');
    expect([await porClase(ENE1), await porClase(ENE2)]).toEqual([[['15', 24000]], [['16', 25000]]]);
  });
});

describe('en días cerrados', () => {
  it('si ese día ya tenía tarifa o sueldo, no; tampoco «Sin tarifa»', async () => {
    await empezado(db);
    const [beto, cami] = [await otraCoach(db, 'Beto'), await otraCoach(db, 'Cami')];
    await tarifa(db, gaby, 0);
    await sueldo(db, beto, 300000);
    await cerrarDePrueba(db, ENE1);
    for (const [coachId, cents] of [[gaby, 25000], [beto, 25000], [cami, null]] as const) {
      await expect(poner(cents, '2027-01-15', EL20, coachId)).rejects.toEqual(falla('DIA_CERRADO'));
      await expect(verTarifa(db, e, { coachId, cents, desde: '2027-01-15' }, EL20)).rejects.toEqual(falla('DIA_CERRADO'));
    }
    // El primer día abierto, sí.
    await poner(null, '2027-01-16');
    expect((await tarifas()).at(-1)).toEqual([null, '2027-01-16', null]);
  });

  it('sin nada ese día: hasta el último cerrado, paga la clase que se le anotó después y no sigue a los abiertos', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, beto, 20000);
    const suClase = await clase(db, st, '2027-01-12', '08:00', { coachId: beto, vinieron: 1 });
    await clase(db, st, '2027-01-18', '08:00', { vinieron: 1 });
    await cerrarDePrueba(db, ENE1);
    expect(await ver(25000, '2027-01-04')).toEqual({ clases: 0, hasta: '2027-01-15' });
    await laDioGaby(suClase);
    expect(await lasDifs()).toEqual([['Beto', -20000, false], ['Gaby', 0, true]]);
    expect(await ver(25000, '2027-01-04')).toEqual({ clases: 1, hasta: '2027-01-15' });
    expect(await ver(25000, '2027-01-13')).toEqual({ clases: 0, hasta: '2027-01-15' });
    // Aunque ya haya otra para después, no se dice: esta no llega hasta allá.
    await tarifa(db, gaby, 30000, '2027-02-01');
    const { id, despues } = await poner(25000, '2027-01-04');
    expect(despues).toEqual([]);
    expect((await tarifas()).at(-1)).toEqual([25000, '2027-01-04', '2027-01-15']);
    expect((await bitacora()).at(-1)).toEqual(['nomina.tarifa', id, 'Le puso a Gaby una tarifa de $250 por clase para días ya cerrados, del 4 al 15 de enero; antes, sin tarifa']);
    expect(await lasDifs()).toEqual([['Beto', -20000, false], ['Gaby', 25000, false]]);
    expect(await porClase(ENE2)).toEqual([['18', 'falta']]);
    // Ya tiene: otra encima, no.
    await expect(poner(26000, '2027-01-10')).rejects.toEqual(falla('DIA_CERRADO'));
    await poner(26000, '2027-01-02');
    expect((await tarifas()).at(-1)).toEqual([26000, '2027-01-02', '2027-01-03']);
  });

  it('una clase de su foto no cambia; una vacía anotada después, solo si ese cierre las pagaba', async () => {
    await empezado(db, { pagarVacias: false });
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, beto, 20000);
    // La de Gaby quedó en su foto sin tarifa: `cerrarDePrueba` no la frena.
    await clase(db, st, '2027-01-11', '08:00', { vinieron: 1 });
    const vacia = await clase(db, st, '2027-01-12', '08:00', { coachId: beto });
    await cerrarDePrueba(db, ENE1);
    await laDioGaby(vacia);
    await db.update(setting).set({ value: { inicio: EMPIEZA, contarFaltas: false, pagarVacias: true } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    expect(await ver(25000, '2027-01-01')).toEqual({ clases: 0, hasta: '2027-01-15' });
    const enero2 = await clase(db, st, '2027-01-19', '08:00', { coachId: beto });
    await cerrarDePrueba(db, ENE2);
    await laDioGaby(enero2);
    expect(await ver(25000, '2027-01-01')).toEqual({ clases: 1, hasta: '2027-01-31' });
  });

  it('termina antes de un día cerrado que ya tenía tarifa o sueldo', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, gaby, 20000, '2027-01-08');
    await sueldo(db, beto, 300000, { desde: '2027-01-16' });
    await cerrarDePrueba(db, ENE1);
    await cerrarDePrueba(db, ENE2);
    expect(await ver(25000, '2027-01-04')).toEqual({ clases: 0, hasta: '2027-01-07' });
    await poner(25000, '2027-01-04', EL20, beto);
    expect((await tarifas()).at(-1)).toEqual([25000, '2027-01-04', '2027-01-15']);
  });

  it('cada quien con lo suyo: lo cerrado de las de quincena no le toca a quien va por semana', async () => {
    await empezado(db);
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'semana' });
    await cerrarDePrueba(db, ENE1);
    await poner(25000, '2027-01-05');
    expect(await tarifas()).toEqual([[25000, '2027-01-05', null]]);
  });

  it('con algún cierre, no empieza antes del inicio', async () => {
    await empezado(db);
    await db.insert(nominaFrecuencia).values({ ...quien, coachId: gaby, cada: 'semana' });
    await poner(20000, '2026-12-20');
    await cerrarDePrueba(db, ENE1);
    for (const coachId of [gaby, await otraCoach(db, 'Beto')]) await expect(poner(25000, '2026-12-31', EL20, coachId)).rejects.toEqual(falla('DIA_CERRADO'));
  });
});

describe('quitar una tarifa', () => {
  it('la que no entra en ningún cierre se quita y vuelve la de antes; una que ya no está cuenta como quitada', async () => {
    await empezado(db);
    await tarifa(db, gaby, 20000);
    await clase(db, st, '2027-01-18', '08:00', { vinieron: 1 });
    const { id } = await poner(25000, '2027-01-16');
    await cerrarDePrueba(db, ENE1);
    await quitarTarifa(db, e, id, EL20);
    await quitarTarifa(db, e, id, EL20);
    expect(await porClase(ENE2)).toEqual([['18', 20000]]);
    expect((await bitacora()).slice(1)).toEqual([['nomina.tarifa_quitar', id, 'Quitó la tarifa de Gaby de $250 por clase desde el 16 de enero']]);
    const sin = await poner(null, '2027-01-18');
    await quitarTarifa(db, e, sin.id, EL20);
    expect((await bitacora()).at(-1)![2]).toBe('Quitó el «Sin tarifa» de Gaby desde el 18 de enero');
    await expect(quitarTarifa(db, e, 'no', EL20)).rejects.toEqual(falla('DATOS'));
  });

  it('la que ya entró en un cierre, no, también si empezó antes del inicio', async () => {
    await empezado(db);
    const ids = [await tarifa(db, gaby, 20000, '2026-12-01'), await tarifa(db, gaby, 25000, '2027-01-15')];
    await cerrarDePrueba(db, ENE1);
    for (const id of ids) await expect(quitarTarifa(db, e, id, EL20)).rejects.toEqual(falla('DIA_CERRADO'));
    expect(await tarifas()).toHaveLength(2);
  });

  it('decisión 6: la de días cerrados se quita, salvo si una diferencia que se pasó usa una clase de esos días', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, beto, 20000);
    const suClase = await clase(db, st, '2027-01-12', '08:00', { coachId: beto, vinieron: 1 });
    const cierreId = await cerrarDePrueba(db, ENE1);
    const primera = await poner(24000, '2027-01-04');
    await quitarTarifa(db, e, primera.id, EL20);
    expect((await bitacora()).at(-1)![2]).toBe('Quitó la tarifa de Gaby de $240 por clase para días ya cerrados, del 4 al 15 de enero');

    await laDioGaby(suClase);
    const despues = await poner(27000, '2027-01-13');
    const usada = await poner(25000, '2027-01-10');
    const otra = await poner(26000, '2027-01-04');
    expect((await tarifas()).slice(1)).toEqual([[27000, '2027-01-13', '2027-01-15'], [25000, '2027-01-10', '2027-01-12'], [26000, '2027-01-04', '2027-01-09']]);
    const [lote, deBeto] = [randomUUID(), randomUUID()];
    await decidir(db, e, { lote: deBeto, cierreId, coachId: beto, que: 'paso', pasaA: ENE2, vio: { [`clase:${suClase}`]: -20000 }, vioCorrecciones: [] }, EL20);
    // Dejada así no la frena, ni la de otra coach.
    await decidir(db, e, { lote, cierreId, coachId: gaby, que: 'asi', vio: { [`clase:${suClase}`]: 25000 }, vioCorrecciones: [] }, EL20);
    await quitarTarifa(db, e, usada.id, EL20);
    await regresarLote(db, e, lote, EL20);
    const denuevo = await poner(25000, '2027-01-10');
    await decidir(db, e, { lote, cierreId, coachId: gaby, que: 'paso', pasaA: ENE2, vio: { [`clase:${suClase}`]: 25000 }, vioCorrecciones: [] }, EL20);
    await expect(quitarTarifa(db, e, denuevo.id, EL20)).rejects.toEqual(falla('TARIFA_USADA'));
    // Las de otros días cerrados, sí.
    await quitarTarifa(db, e, despues.id, EL20);
    await quitarTarifa(db, e, otra.id, EL20);
    await regresarLote(db, e, lote, EL20);
    await quitarTarifa(db, e, denuevo.id, EL20);
    expect(await tarifas()).toEqual([[20000, EMPIEZA, null]]);
    expect(await lasDifs()).toEqual([['Gaby', 0, true]]);
  });
});

/** Se corrige quién la dio, como lo hará N2. */
async function laDioGaby(claseId: string) {
  await db.update(classSession).set({ coachId: gaby }).where(eq(classSession.id, claseId));
}
