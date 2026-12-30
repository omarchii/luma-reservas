import { randomUUID } from 'node:crypto';
import type { PGlite } from '@electric-sql/pglite';
import { eq, isNotNull, like } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import {
  auditLog, booking, classSession, nominaBono, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaCorreccion, nominaFrecuencia, nominaRegla, nominaSueldoPeriodo, nominaTarifa, setting,
  teamMember,
} from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarFrecuencia } from '@/lib/nomina/ajustes';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { type AlCerrar, cerrarPeriodo } from '@/lib/nomina/cerrar';
import { diferencias } from '@/lib/nomina/diferencias';
import { cuentaDePeriodo, leerBase, periodoCerrado, periodosAbiertos } from '@/lib/nomina/leer';
import { ponerSueldo, quitarSueldo, sinSueldoDesde } from '@/lib/nomina/sueldos';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { EMPIEZA, bono, cerrarDePrueba, clase, empezado, escribirVisto, otraCoach, quienCobra, regla, sinCandado, sueldo, tarifa } from './helpers/nomina';

/* Cerrar un periodo (spec 4c §7; pruebas 10 y 11 de §12). Dos personas a la vez, en `tests/pg`. */

const Q = (desde: string, hasta: string, corto = false): PeriodoN => ({ desde, hasta, cada: 'quincena', corto });
const S = (desde: string, hasta: string, corto = false): PeriodoN => ({ desde, hasta, cada: 'semana', corto });
const ENE1 = Q('2027-01-01', '2027-01-15');
const ENE2 = Q('2027-01-16', '2027-01-31');
const FEB1 = Q('2027-02-01', '2027-02-15');
const EL16 = at('2027-01-16', '10:00');
const FEB = at('2027-02-16', '10:00');
const quien = { por: 'Ana', porId: 'prueba', createdAt: EL16 };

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

const cuentaDe = async (p: PeriodoN, now = EL16) => cuentaDePeriodo(db, await leerBase(db), p, now);
/** Lo que se está viendo: el total de cada coach. */
const vioDe = async (p: PeriodoN) => Object.fromEntries((await cuentaDe(p)).coaches.map((c) => [c.coachId, c.totalCents]));
const cerrar = async (p: PeriodoN, x: { id?: string; vio?: Record<string, number>; now?: Date; e?: Equipo } = {}) =>
  cerrarPeriodo(db, x.e ?? e, { id: x.id ?? randomUUID(), periodo: p, vio: x.vio ?? (await vioDe(p)) }, x.now ?? EL16);
const cierres = () => db.select().from(nominaCierre).orderBy(nominaCierre.desde, nominaCierre.hasta, nominaCierre.cada);
const bitacora = () => db.select().from(auditLog).where(like(auditLog.action, 'nomina.%'));
const idDe = (r: AlCerrar) => {
  if (r.estado !== 'cerrado') throw new Error(`No se cerró: ${JSON.stringify(r)}`);
  return r.cierreId;
};
const frenan = (r: AlCerrar) => (r.estado === 'frenado' ? r.frenos : r);
/** Nada escrito: ni la foto ni la bitácora. */
const nada = async () => expect([await cierres(), await db.select().from(nominaCierreCoach), await db.select().from(nominaCierreRenglon), await bitacora()]).toEqual([[], [], [], []]);

describe('la foto', () => {
  it('igual que la cuenta, renglón por renglón y en su orden, con las reglas que valían, los ajustes, quién y cuándo', async () => {
    await empezado(db, { contarFaltas: true });
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, gaby, 25000);
    await tarifa(db, gaby, 26050, '2027-01-10');
    await tarifa(db, beto, 30000);
    await sueldo(db, beto, 100000);
    const [cuatro, mes] = [await regla(db, 'vinieron', 5000, { n: 4 }), await regla(db, 'n_clases', 7000, { n: 2, por: 'quincena', desde: null })];
    const terminada = await regla(db, 'cubrio', 3000, { hasta: '2027-01-08' });
    await regla(db, 'cubrio', 9000, { desde: '2027-01-16' });
    await regla(db, 'cubrio', 8000, { desde: '2026-12-01', hasta: '2026-12-31' });
    const primera = await clase(db, st, '2027-01-05', '08:00', { vinieron: 3, sinMarcar: 1, faltaron: 1 });
    const vacia = await clase(db, st, '2027-01-12', '08:00');
    const cancelada = await clase(db, st, '2027-01-13', '08:00', { queda: 'cancelada' });
    await clase(db, st, '2027-01-07', '19:00', { coachId: beto, titularId: gaby, vinieron: 2 });
    await clase(db, st, '2027-01-16', '08:00', { vinieron: 4 });
    await db.insert(nominaClase).values([
      { claseId: vacia, coachId: gaby, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'No abrió', ...quien },
      { claseId: cancelada, coachId: gaby, tipo: 'pago', estado: 'cancelada', pagar: true, motivo: 'Ya venía', ...quien },
    ]);
    const suBono = await bono(db, gaby, '2027-01-15', 1050, 'Apoyo con «el inventario»');
    await otraCoach(db, 'Sin nada');
    const viva = await cuentaDe(ENE1);
    const gabys = viva.coaches.find((c) => c.coachId === gaby)!;
    // Con lo suyo de cada tipo, para que comparar diga algo.
    expect(gabys.renglones.map((r) => [r.clave, r.cents])).toEqual([[`clase:${primera}`, 30000], [`clase:${vacia}`, 0], [`clase:${cancelada}`, 26050], [`bono:${suBono}`, 1050]]);
    expect(viva.coaches.map((c) => [c.nombre, c.totalCents])).toEqual([['Beto', 133000], ['Gaby', 57100], ['Sin nada', 0]]);

    const id = randomUUID();
    expect(await cerrar(ENE1, { id })).toEqual({ estado: 'cerrado', cierreId: id, totalCents: 190100 });
    const foto = await periodoCerrado(db, e, id);
    const { coaches, ...delPeriodo } = foto;
    expect(delPeriodo).toEqual({ cierreId: id, periodo: ENE1, por: 'Ana', cuando: EL16.toISOString(), totalCents: 190100, ajustes: { contarFaltas: true, pagarVacias: true }, reglas: viva.reglas });
    expect(foto.reglas.map((r) => r.id)).toEqual([cuatro, mes, terminada]);
    // Quien no tuvo nada no entra; los demás, enteros.
    expect(coaches.map(({ cierreCoachId, pago, ...c }) => [typeof cierreCoachId, pago, c])).toEqual(viva.coaches.slice(0, 2).map(({ frenos, sueldoVisto, ...c }) => ['string', null, (expect([frenos, sueldoVisto === null]).toEqual([[], c.coachId === gaby]), c)]));
    // Cada clase queda ligada a su renglón: por ahí la encuentran las diferencias.
    const ligadas = await db.select({ clave: nominaCierreRenglon.clave, claseId: nominaCierreRenglon.claseId }).from(nominaCierreRenglon).where(isNotNull(nominaCierreRenglon.claseId));
    expect(ligadas).toHaveLength(4);
    for (const r of ligadas) expect(r.clave).toBe(`clase:${r.claseId}`);
    const [fila] = await cierres();
    expect(fila).toMatchObject({ porId: e.id, juntoCon: null, corto: false });
    expect((await periodosAbiertos(db, e, EL16)).map((x) => x.periodo)).toEqual([ENE2]);
  });

  it('el ejemplo de la spec §5.5: $1,590, y así queda en la foto, renglón por renglón', async () => {
    await empezado(db);
    const [cami, renata] = [await otraCoach(db, 'Cami'), await otraCoach(db, 'Renata')];
    await tarifa(db, cami, 25000);
    await tarifa(db, cami, 27000, '2027-01-09');
    await regla(db, 'vinieron', 5000, { n: 4 });
    await regla(db, 'vinieron', 8000, { n: 5 });
    await regla(db, 'dia_hora', 4000, { dias: [5] });
    await regla(db, 'cubrio', 6000);
    await regla(db, 'n_clases', 20000, { n: 4, por: 'quincena', desde: null });
    const suya = (dia: string, hora: string, x: Parameters<typeof clase>[4] = {}) => clase(db, st, dia, hora, { coachId: cami, ...x });
    const [mar5, sab9, vacia, cancelada, cubrio] = [
      await suya('2027-01-05', '08:00', { vinieron: 4 }), await suya('2027-01-09', '08:00', { vinieron: 5 }), await suya('2027-01-12', '09:00'), await suya('2027-01-12', '10:00', { queda: 'cancelada' }),
      await suya('2027-01-13', '18:00', { titularId: renata, vinieron: 3 }),
    ];
    const suBono = await bono(db, cami, '2027-01-14', 10000, 'porque sí');

    const id = randomUUID();
    expect(await cerrar(ENE1, { id, vio: { [cami]: 159000, [gaby]: 0, [renata]: 0 } })).toEqual({ estado: 'cerrado', cierreId: id, totalCents: 159000 });
    const { totalCents, coaches } = await periodoCerrado(db, e, id);
    expect([totalCents, coaches.map((c) => c.nombre)]).toEqual([159000, ['Cami']]);
    const [c] = coaches;
    expect(c).toMatchObject({ sueldoCents: 0, clasesCents: 106000, reglasCents: 43000, bonosCents: 10000, ajustesCents: 0, totalCents: 159000, clases: 4, suplencias: 1 });
    expect(c.renglones.map((r) => [r.clave, r.cents, ...(r.tipo === 'clase' ? [r.pagaTarifa ? r.tarifaCents : 0, r.bonos.map((b) => b.cents)] : [])])).toEqual([
      [`clase:${mar5}`, 30000, 25000, [5000]], [`clase:${sab9}`, 39000, 27000, [8000, 4000]], [`clase:${vacia}`, 27000, 27000, []], [`clase:${cancelada}`, 0, 0, []], [`clase:${cubrio}`, 33000, 27000, [6000]],
      ['n_clases', 20000], [`bono:${suBono}`, 10000],
    ]);
    expect(c.renglones.find((r) => r.clave === `clase:${cubrio}`)).toMatchObject({ cubrioA: 'Renata' });
    // En la base, las columnas suman lo mismo que los renglones.
    const guardado = await db.select({ cents: nominaCierreRenglon.cents }).from(nominaCierreRenglon);
    expect([guardado.length, guardado.reduce((n, r) => n + r.cents, 0), (await cierres())[0].totalCents]).toEqual([7, 159000, 159000]);
  });

  it('no la mueve cambiar una tarifa, una regla, un ajuste, el nombre, una lista o la coach; y la base no la deja tocar', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await tarifa(db, gaby, 25000);
    await regla(db, 'vinieron', 5000, { n: 2 });
    const suya = await clase(db, st, '2027-01-05', '08:00', { vinieron: 2 });
    const id = idDe(await cerrar(ENE1));
    const foto = await periodoCerrado(db, e, id);
    expect(foto.totalCents).toBe(30000);
    await db.update(nominaTarifa).set({ cents: 1 });
    await db.update(nominaRegla).set({ cents: 1 });
    await db.update(setting).set({ value: { inicio: EMPIEZA, contarFaltas: true, pagarVacias: false } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    await db.update(teamMember).set({ name: 'Zoe' }).where(eq(teamMember.id, gaby));
    await db.update(booking).set({ status: 'falta' });
    await db.update(classSession).set({ coachId: beto }).where(eq(classSession.id, suya));
    expect(await periodoCerrado(db, e, id)).toEqual(foto);
    const noCambia = expect.objectContaining({ cause: expect.objectContaining({ message: expect.stringContaining('Un periodo cerrado no cambia') }) });
    for (const t of [nominaCierreRenglon, nominaCierreCoach, nominaCierre]) await expect(db.delete(t)).rejects.toEqual(noCambia);
    await expect(db.update(nominaCierre).set({ por: 'Otra' })).rejects.toEqual(noCambia);
    await expect(db.update(nominaCierreCoach).set({ nombre: 'Otra' })).rejects.toEqual(noCambia);
    await expect(db.update(nominaCierreRenglon).set({ lugar: 9 })).rejects.toEqual(noCambia);
  });

  it('entra quien ya salió del equipo, con sus clases', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await db.update(teamMember).set({ removedAt: at('2027-01-10', '10:00') }).where(eq(teamMember.id, gaby));
    const foto = await periodoCerrado(db, e, idDe(await cerrar(ENE1)));
    expect(foto.coaches.map((c) => [c.nombre, c.totalCents])).toEqual([['Gaby', 25000]]);
  });

  it('sin nadie con algo, cierra en $0 y sin coaches', async () => {
    await empezado(db);
    const id = idDe(await cerrar(ENE1));
    expect(await periodoCerrado(db, e, id)).toMatchObject({ totalCents: 0, coaches: [] });
  });

  it('con una clase cancelada, que nunca tiene hora de cierre, se cierra', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    const c = await clase(db, st, '2027-01-14', '08:00', { queda: 'cancelada' });
    expect((await db.select({ c: classSession.closedAt }).from(classSession).where(eq(classSession.id, c)))[0].c).toBeNull();
    const foto = await periodoCerrado(db, e, idDe(await cerrar(ENE1)));
    expect(foto.coaches[0].renglones).toMatchObject([{ clave: `clase:${c}`, cents: 0, clase: { estado: 'cancelada' } }]);
  });

  it('un periodo corto queda como corto, lo diga o no quien lo manda', async () => {
    await empezado(db, { inicio: '2027-01-10' });
    await bono(db, gaby, '2027-01-12');
    idDe(await cerrar(Q('2027-01-10', '2027-01-15')));
    expect((await cierres())[0]).toMatchObject({ desde: '2027-01-10', hasta: '2027-01-15', corto: true });
  });
});

describe('lo que lo frena', () => {
  it('sin empezar', async () => {
    expect(await cerrar(ENE1, { vio: {} })).toEqual({ estado: 'frenado', frenos: [{ tipo: 'sin_empezar' }] });
    await nada();
  });

  it('no ha terminado su último día: cambia a la medianoche de Cancún', async () => {
    await empezado(db);
    expect(await cerrar(ENE1, { now: at('2027-01-15', '23:59') })).toEqual({ estado: 'frenado', frenos: [{ tipo: 'no_termina', hasta: '2027-01-15' }] });
    await nada();
    expect(await cerrar(ENE1, { now: at('2027-01-16', '00:00') })).toMatchObject({ estado: 'cerrado' });
  });

  it('una clase que el reloj no ha cerrado, sola y con una cancelada', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-14', '08:00', { queda: 'cancelada' });
    const c = await clase(db, st, '2027-01-15', '19:00', { queda: 'por_dar' });
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'clase_sin_cerrar', clases: 1 }]);
    await nada();
    await db.update(classSession).set({ closedAt: at('2027-01-15', '19:50'), cupo: 5 }).where(eq(classSession.id, c));
    expect(await cerrar(ENE1)).toMatchObject({ estado: 'cerrado' });
  });

  it('sin tarifa', async () => {
    await empezado(db);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'sin_tarifa', coachId: gaby }]);
    await nada();
    await tarifa(db, gaby, 25000);
    expect(await cerrar(ENE1)).toMatchObject({ estado: 'cerrado', totalCents: 25000 });
  });

  it('su sueldo es de otra frecuencia, también si ya salió del equipo y no tiene ningún renglón', async () => {
    await empezado(db);
    await sueldo(db, gaby, 50000, { cada: 'semana', desde: null });
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'falta_sueldo', coachId: gaby }]);
    await db.update(teamMember).set({ removedAt: EL16 }).where(eq(teamMember.id, gaby));
    expect((await cuentaDe(ENE1)).coaches[0].renglones).toEqual([]);
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'falta_sueldo', coachId: gaby }]);
    await nada();
  });

  it('falta cuánto toca en un periodo incompleto; escrito, se cierra con eso', async () => {
    // En el primer periodo de todos no se pide: aquí, el segundo.
    await empezado(db, { inicio: '2026-12-16' });
    await sueldo(db, gaby, 90000, { desde: EMPIEZA, createdAt: at('2027-01-08', '10:00') });
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'falta_cuanto', coachId: gaby }]);
    await nada();
    await db.insert(nominaSueldoPeriodo).values({ coachId: gaby, desde: ENE1.desde, hasta: ENE1.hasta, cada: 'quincena', cents: 40000, deCents: 90000, fuera: '', ...quien });
    expect(await cerrar(ENE1)).toMatchObject({ estado: 'cerrado', totalCents: 40000 });
  });

  it('una cantidad escrita sobre otro sueldo: no se cierra ni con el total que se veía; confirmada, se cierra con ella', async () => {
    await empezado(db);
    await sueldo(db, gaby, 600000);
    await escribirVisto(db, e, { coachId: gaby, periodo: ENE1, cents: 400000, motivo: 'Faltó unos días' }, EL16);
    const vio = await vioDe(ENE1);
    expect(vio).toEqual({ [gaby]: 400000 });
    await sueldo(db, gaby, 60000);
    for (const x of [{ vio }, {}]) {
      expect(frenan(await cerrar(ENE1, x))).toMatchObject([{ tipo: 'falta_cuanto', coachId: gaby, porConfirmar: { escrito: { cents: 400000, motivo: 'Faltó unos días', deCents: 600000, fuera: '' }, ahora: { deCents: 60000, fuera: '' } } }]);
    }
    // El de después tampoco se cierra dejándolo atrás.
    expect(frenan(await cerrar(ENE2, { now: FEB }))).toEqual([{ tipo: 'anterior_abierto', periodo: ENE1 }]);
    expect(await cierres()).toEqual([]);
    await escribirVisto(db, e, { coachId: gaby, periodo: ENE1, cents: 400000, motivo: 'Faltó unos días' }, EL16);
    const foto = await periodoCerrado(db, e, idDe(await cerrar(ENE1)));
    expect(foto.coaches.map((c) => [c.totalCents, c.renglones])).toEqual([[400000, [{ tipo: 'sueldo', clave: 'sueldo', cents: 400000, motivo: 'Faltó unos días', incompleto: false }]]]);
  });

  it('«Sin sueldo» con uno de la otra frecuencia que empieza dentro: no se cierra en $0 sin decirlo', async () => {
    await empezado(db);
    await sueldo(db, gaby, null);
    const id = await sueldo(db, gaby, 150000, { cada: 'semana', desde: '2027-01-15' });
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 150000, cada: 'semana', desde: '2027-01-15' } }]);
    await nada();
  });

  it('por semana, «Sin sueldo» desde el 4 y $1,500 desde el 11, y se cambia a quincena desde el inicio: no se cierra en $0', async () => {
    await empezado(db, { cada: 'semana' });
    const EL5 = at('2027-01-05', '10:00');
    await sinSueldoDesde(db, e, { coachId: gaby, desde: '2027-01-04' }, EL5);
    const { id } = await ponerSueldo(db, e, { coachId: gaby, cada: 'semana', cents: 150000, desde: '2027-01-11' }, EL5);
    await cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, EL5);
    expect(frenan(await cerrar(ENE1))).toEqual([{ tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 150000, cada: 'semana', desde: '2027-01-11' } }]);
    expect(await cierres()).toEqual([]);
    // Quitado ese, ya no lleva sueldo y se cierra.
    await quitarSueldo(db, e, id, EL16);
    expect(await cerrar(ENE1)).toMatchObject({ estado: 'cerrado', totalCents: 0 });
  });

  it('sin sueldo, lo escrito a mano ni frena ni entra a la foto, y nada de después lo revive', async () => {
    await empezado(db);
    const EL5 = at('2027-01-05', '10:00');
    const { id } = await ponerSueldo(db, e, { coachId: gaby, cada: 'quincena', cents: 300000, desde: ENE1.desde }, EL5);
    await escribirVisto(db, e, { coachId: gaby, periodo: ENE1, cents: 280000, motivo: 'Faltó un día' }, EL5);
    await quitarSueldo(db, e, id, EL16);
    await bono(db, gaby, '2027-01-05', 10000);
    const cierreId = idDe(await cerrar(ENE1));
    const foto = async () => (await periodoCerrado(db, e, cierreId)).coaches.map((c) => [c.totalCents, c.sueldoCents, c.renglones.map((r) => r.tipo)]);
    expect(await foto()).toEqual([[10000, 0, ['bono']]]);
    // Ni ponerle sueldo en ese periodo, que ya no se puede, ni en el que sigue.
    await expect(ponerSueldo(db, e, { coachId: gaby, cada: 'quincena', cents: 300000, desde: ENE1.desde }, EL16)).rejects.toMatchObject({ codigo: 'PERIODO_CERRADO' });
    await ponerSueldo(db, e, { coachId: gaby, cada: 'quincena', cents: 300000, desde: ENE2.desde }, EL16);
    expect((await cuentaDe(ENE2)).coaches[0]).toMatchObject({ totalCents: 300000, frenos: [] });
    expect(await foto()).toEqual([[10000, 0, ['bono']]]);
    expect(await diferencias(db, await leerBase(db), EL16)).toEqual([]);
    expect(await db.select().from(nominaSueldoPeriodo)).toHaveLength(1);
  });

  it('con «Falta su sueldo», sus clases se pagan una vez, con su tarifa; sin tarifa, no dice «Sin tarifa»', async () => {
    await empezado(db);
    const id = await sueldo(db, gaby, 300000, { desde: '2027-01-11' });
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 2 });
    const falta = { tipo: 'falta_sueldo', coachId: gaby, sueldo: { id, cents: 300000, cada: 'quincena', desde: '2027-01-11' } };
    expect((await cuentaDe(ENE1)).coaches[0]).toMatchObject({ totalCents: 0, clases: 1, frenos: [falta] });
    await tarifa(db, gaby, 25000);
    expect((await cuentaDe(ENE1)).coaches[0]).toMatchObject({ totalCents: 25000, sueldoCents: 0, clasesCents: 25000, renglones: [{ tipo: 'clase', cents: 25000 }], frenos: [falta] });
    expect(frenan(await cerrar(ENE1))).toEqual([falta]);
  });

  it('una coach en contra, aunque el total del periodo sea a favor; en $0 justo, se cierra', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    const cierreId = await cerrarDePrueba(db, ENE1);
    await bono(db, beto, '2027-01-20', 500000);
    await bono(db, gaby, '2027-01-20', 10000);
    await db.insert(nominaCorreccion).values({ id: randomUUID(), cierreId, coachId: gaby, dia: '2027-01-20', cents: -10001, motivo: 'De más', ...quien });
    expect(await cerrar(ENE2, { now: FEB })).toEqual({ estado: 'frenado', frenos: [{ tipo: 'en_contra', coachId: gaby, faltanCents: 1 }] });
    expect(await cierres()).toHaveLength(1);
    await db.update(nominaCorreccion).set({ cents: -10000 });
    const foto = await periodoCerrado(db, e, idDe(await cerrar(ENE2, { now: FEB })));
    // Suma $0 y aun así tuvo algo: queda en la foto.
    expect(foto.coaches.map((c) => [c.nombre, c.totalCents, c.ajustesCents])).toEqual([['Beto', 500000, 0], ['Gaby', 0, -10000]]);
  });

  it('uno anterior con algo, aunque sume $0: primero ese, y no se cierra junto', async () => {
    await empezado(db);
    const antes = await cerrarDePrueba(db, ENE1);
    await bono(db, gaby, '2027-01-20', 25000);
    await db.insert(nominaCorreccion).values({ id: randomUUID(), cierreId: antes, coachId: gaby, dia: '2027-01-20', cents: -25000, motivo: 'De más', ...quien });
    expect((await cuentaDe(ENE2)).totalCents).toBe(0);
    await bono(db, gaby, '2027-02-05');
    expect(frenan(await cerrar(FEB1, { now: FEB }))).toEqual([{ tipo: 'anterior_abierto', periodo: ENE2 }]);
    expect(await cierres()).toHaveLength(1);
    expect(await cerrar(ENE2, { now: FEB })).toMatchObject({ estado: 'cerrado', totalCents: 0 });
    expect(await cerrar(FEB1, { now: FEB })).toMatchObject({ estado: 'cerrado', totalCents: 10000 });
  });

  it('varios a la vez salen todos, y frenar va antes que decir que cambió', async () => {
    await empezado(db);
    const beto = await otraCoach(db, 'Beto');
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-20', '08:00', { queda: 'por_dar' });
    await sueldo(db, beto, 50000, { cada: 'semana', desde: null });
    const frenos = [
      { tipo: 'anterior_abierto', periodo: ENE1 }, { tipo: 'falta_sueldo', coachId: beto }, { tipo: 'sin_tarifa', coachId: gaby },
    ];
    expect(frenan(await cerrar(ENE2, { now: FEB, vio: { [gaby]: 999 } }))).toEqual([{ tipo: 'clase_sin_cerrar', clases: 1 }, ...frenos]);
    expect(frenan(await cerrar(ENE2, { vio: {} }))).toEqual([{ tipo: 'no_termina', hasta: '2027-01-31' }, ...frenos]);
    await nada();
  });
});

describe('los anteriores en blanco', () => {
  it('se cierran con este, en $0, ligados a él, con sus reglas y los ajustes; y un solo renglón en la bitácora', async () => {
    await empezado(db, { pagarVacias: false });
    const beto = await otraCoach(db, 'Beto');
    // Beto fue por semana hasta el 17 y desde el 18 va por quincena: lo suyo de antes es de otra frecuencia.
    await db.insert(nominaFrecuencia).values([{ coachId: beto, cada: 'semana', ...quien }, { coachId: beto, cada: 'la_de_todas', desde: '2027-01-18', ...quien }]);
    const [siempre, deEnero] = [await regla(db, 'cubrio', 5000), await regla(db, 'vinieron', 100, { n: 1, hasta: '2027-01-15' })];
    await bono(db, gaby, '2027-02-05', 161000);
    const id = randomUUID();
    expect(await cerrar(FEB1, { id, now: FEB })).toEqual({ estado: 'cerrado', cierreId: id, totalCents: 161000 });
    const filas = await cierres();
    expect(filas.map(({ desde, hasta, cada, corto, juntoCon, totalCents }) => [desde, hasta, cada, corto, juntoCon, totalCents])).toEqual([
      ['2027-01-01', '2027-01-03', 'semana', true, id, 0], ['2027-01-01', '2027-01-15', 'quincena', false, id, 0], ['2027-01-04', '2027-01-10', 'semana', false, id, 0],
      ['2027-01-11', '2027-01-17', 'semana', false, id, 0], ['2027-01-16', '2027-01-31', 'quincena', false, id, 0], ['2027-01-18', '2027-01-31', 'quincena', true, id, 0],
      ['2027-02-01', '2027-02-15', 'quincena', false, null, 161000],
    ]);
    for (const f of filas) expect(f).toMatchObject({ contarFaltas: false, pagarVacias: false, por: 'Ana', porId: e.id, createdAt: FEB });
    expect(filas.map((f) => f.reglas.map((r) => r.id))).toEqual([[siempre, deEnero], [siempre, deEnero], [siempre, deEnero], [siempre, deEnero], [siempre], [siempre], [siempre]]);
    expect((await db.select().from(nominaCierreCoach)).map((c) => [c.cierreId, c.coachId])).toEqual([[id, gaby]]);
    expect((await periodosAbiertos(db, e, FEB)).map((x) => x.periodo.desde)).toEqual(['2027-02-16']);
    const [renglon, ...mas] = await bitacora();
    expect(mas).toEqual([]);
    expect(renglon).toMatchObject({ action: 'nomina.cerrar', entity: 'nomina', entityId: id, actorId: e.id });
    expect(renglon.summary).toBe(
      'Cerró el pago a coaches de la quincena del 1 al 15 de febrero: $1,610. También, en $0: la semana del 1 al 3 de enero, la quincena del 1 al 15 de enero, la semana del 4 al 10 de enero, la semana del 11 al 17 de enero, la quincena del 16 al 31 de enero y la quincena del 18 al 31 de enero',
    );
    // Quien intente cerrar uno de esos ve quién lo cerró.
    expect(await cerrar(ENE1, { now: FEB, vio: {} })).toMatchObject({ estado: 'ya_cerrado', por: 'Ana', totalCents: 0 });
  });

  it('uno con algo frena también si otro está en blanco, y entonces no se cierra ninguno', async () => {
    await empezado(db);
    await bono(db, gaby, '2027-01-20');
    expect(frenan(await cerrar(FEB1, { now: FEB }))).toEqual([{ tipo: 'anterior_abierto', periodo: ENE2 }]);
    await nada();
    // La primera de enero, en blanco, se va con la segunda.
    const id = idDe(await cerrar(ENE2, { now: FEB }));
    expect((await cierres()).map((c) => [c.desde, c.juntoCon])).toEqual([[ENE1.desde, id], [ENE2.desde, null]]);
  });

  it('sin ninguno, la bitácora dice solo este', async () => {
    await empezado(db);
    await bono(db, gaby, '2027-01-05', 12345);
    await cerrar(ENE1);
    expect((await bitacora()).map((b) => b.summary)).toEqual(['Cerró el pago a coaches de la quincena del 1 al 15 de enero: $123.45']);
  });

  it('si algo falla al final, no queda nada a medias', async () => {
    await empezado(db);
    await bono(db, gaby, '2027-01-20');
    // Sin cuenta en la base, la bitácora no lo acepta: es lo último que se escribe.
    await expect(cerrar(ENE2, { now: FEB, e: { ...e, id: 'nadie' } as Equipo })).rejects.toThrow();
    await nada();
  });
});

describe('cambió mientras se veía', () => {
  let beto: string;
  beforeEach(async () => {
    await empezado(db);
    beto = await otraCoach(db, 'Beto');
    await bono(db, gaby, '2027-01-05', 25000);
    await bono(db, beto, '2027-01-05', 30000);
  });

  it('no se cierra: enseña solo a quien cambió, antes y ahora, y ahí mismo se cierra con el total nuevo, que se vuelve a comprobar', async () => {
    const vio = await vioDe(ENE1);
    await bono(db, gaby, '2027-01-06', 1000);
    const r = await cerrar(ENE1, { vio });
    expect(r).toEqual({ estado: 'cambio', totalCents: 56000, coaches: [{ coachId: gaby, nombre: 'Gaby', antes: 25000, ahora: 26000 }] });
    await nada();
    const nuevo = { ...vio, [gaby]: 26000 };
    await bono(db, beto, '2027-01-06', 5);
    expect(await cerrar(ENE1, { vio: nuevo })).toEqual({ estado: 'cambio', totalCents: 56005, coaches: [{ coachId: beto, nombre: 'Beto', antes: 30000, ahora: 30005 }] });
    expect(await cerrar(ENE1, { vio: { ...nuevo, [beto]: 30005 } })).toMatchObject({ estado: 'cerrado', totalCents: 56005 });
  });

  it('dos cambios que se compensan también, con el mismo total', async () => {
    const vio = await vioDe(ENE1);
    await bono(db, gaby, '2027-01-06', 1000);
    await db.update(nominaBono).set({ cents: 29000 }).where(eq(nominaBono.coachId, beto));
    expect(await cerrar(ENE1, { vio })).toEqual({
      estado: 'cambio', totalCents: 55000, coaches: [{ coachId: beto, nombre: 'Beto', antes: 30000, ahora: 29000 }, { coachId: gaby, nombre: 'Gaby', antes: 25000, ahora: 26000 }],
    });
    await nada();
  });

  it('una coach que aparece, aunque sea en $0, y una que ya no está', async () => {
    await db.update(teamMember).set({ removedAt: EL16 }).where(eq(teamMember.id, beto));
    const vio = await vioDe(ENE1);
    expect(vio).toEqual({ [gaby]: 25000, [beto]: 30000 });
    await db.delete(nominaBono).where(eq(nominaBono.coachId, beto));
    const cami = await otraCoach(db, 'Cami');
    expect(await cerrar(ENE1, { vio })).toEqual({
      estado: 'cambio', totalCents: 25000, coaches: [{ coachId: beto, nombre: 'Beto', antes: 30000, ahora: null }, { coachId: cami, nombre: 'Cami', antes: null, ahora: 0 }],
    });
    await nada();
  });

  it('sin decir nada de lo que se veía, todas cambiaron', async () => {
    expect(await cerrar(ENE1, { vio: {} })).toMatchObject({ estado: 'cambio', totalCents: 55000, coaches: [{ antes: null, ahora: 30000 }, { antes: null, ahora: 25000 }] });
  });
});

describe('ya estaba cerrado', () => {
  beforeEach(async () => {
    await empezado(db);
    await bono(db, gaby, '2027-01-05', 25000);
  });

  it('el mismo envío dos veces contesta cerrado con lo guardado, y no escribe nada', async () => {
    const [id, vio] = [randomUUID(), await vioDe(ENE1)];
    const primera = await cerrar(ENE1, { id, vio });
    // Aunque lo de hoy ya sea otro, y aunque el id venga en mayúsculas.
    await db.update(nominaBono).set({ cents: 1 });
    expect(await cerrar(ENE1, { id, vio, now: FEB })).toEqual(primera);
    expect(await cerrar(ENE1, { id: id.toUpperCase(), vio })).toEqual({ estado: 'cerrado', cierreId: id, totalCents: 25000 });
    expect([(await cierres()).length, (await bitacora()).length]).toEqual([1, 1]);
  });

  it('a quien llega después le dice quién, a qué hora y con cuánto, y el total que veía', async () => {
    const vio = await vioDe(ENE1);
    const id = idDe(await cerrar(ENE1, { vio }));
    const ximena = await quienCobra(db, 'editar', 'Ximena');
    const otra = { estado: 'ya_cerrado', cierreId: id, por: 'Ana', cuando: EL16.toISOString(), totalCents: 25000 };
    expect(await cerrar(ENE1, { e: ximena, vio, now: FEB })).toEqual({ ...otra, vioCents: 25000 });
    expect(await cerrar(ENE1, { e: ximena, vio: { [gaby]: 20000, [randomUUID()]: -1 }, now: FEB })).toEqual({ ...otra, vioCents: 19999 });
    // `corto` no es parte de cuál periodo es.
    expect(await cerrar({ ...ENE1, corto: true }, { vio })).toMatchObject({ estado: 'ya_cerrado' });
    expect([(await cierres()).length, (await bitacora()).length]).toEqual([1, 1]);
  });

  it('el mismo envío con otro periodo: cambió, y no se escribe nada', async () => {
    const id = idDe(await cerrar(ENE1));
    await expect(cerrar(ENE2, { id, now: FEB })).rejects.toMatchObject({ codigo: 'CAMBIO' });
    // También el id de uno que se cerró en blanco.
    const suyo = idDe(await cerrar(FEB1, { now: FEB }));
    const [enBlanco] = await db.select().from(nominaCierre).where(eq(nominaCierre.juntoCon, suyo));
    await expect(cerrar(Q('2027-02-16', '2027-02-28'), { id: enBlanco.id, now: at('2027-03-01', '10:00') })).rejects.toMatchObject({ codigo: 'CAMBIO' });
    // Si ese otro ya está cerrado, dice que ya lo estaba.
    expect(await cerrar(ENE2, { id, now: FEB, vio: {} })).toMatchObject({ estado: 'ya_cerrado', cierreId: enBlanco.id });
    expect(await cierres()).toHaveLength(3);
  });
});

describe('lo que no se acepta', () => {
  it('sin permiso', async () => {
    await empezado(db);
    for (const que of ['nada', 'ver'] as const) await expect(cerrar(ENE1, { e: await quienCobra(db, que) })).rejects.toThrow('No tienes permiso');
    await nada();
  });

  it('un periodo que no es de nadie', async () => {
    await empezado(db);
    for (const p of [S('2027-01-04', '2027-01-10'), Q('2027-01-01', '2027-01-14'), Q('2026-12-16', '2026-12-31'), Q('2027-01-15', '2027-01-01')]) await expect(cerrar(p, { vio: {} })).rejects.toMatchObject({ codigo: 'NO_EXISTE' });
    await nada();
  });

  it('más de dos años adelante se contesta antes de tomar el candado; a dos justos, o antes del inicio, el periodo no es de nadie', async () => {
    await empezado(db);
    const con = (d: Db, desde: string) => cerrarPeriodo(d, e, { id: randomUUID(), periodo: Q(desde, desde), vio: {} }, EL16);
    for (const desde of ['2029-01-17', '9999-01-01']) await expect(con(sinCandado, desde), desde).rejects.toMatchObject({ codigo: 'DATOS' });
    for (const desde of ['0202-01-01', '2025-01-15', '2029-01-16']) await expect(con(db, desde), desde).rejects.toMatchObject({ codigo: 'NO_EXISTE' });
    await nada();
  });

  it('uno que quedó abierto más de dos años sí se cierra: si no, frenaría a los que siguen', async () => {
    await empezado(db, { inicio: '2025-01-01' });
    await tarifa(db, gaby, 25000, '2025-01-01');
    await clase(db, st, '2025-01-05', '08:00', { vinieron: 1 });
    const now = at('2027-01-05', '10:00');
    expect(await cerrar(Q('2025-01-01', '2025-01-15'), { now })).toMatchObject({ estado: 'cerrado', totalCents: 25000 });
    expect(await cerrar(Q('2026-12-16', '2026-12-31'), { now })).toMatchObject({ estado: 'cerrado', totalCents: 0 });
  });

  it('datos mal formados, sin error crudo', async () => {
    await empezado(db);
    await bono(db, gaby, '2027-01-05', 100);
    const bien = { id: randomUUID(), periodo: ENE1, vio: { [gaby]: 100 } as unknown };
    const vios = [
      null, undefined, [], [100], 'x', { x: 1 }, { ...{ [gaby]: 100 }, constructor: 0 }, { [gaby]: 100.5 }, { [gaby]: NaN }, { [gaby]: Infinity }, { [gaby]: 2 ** 53 }, { [gaby]: '100' }, { [gaby]: null },
      // Con forma de coach, pero de nadie.
      { [gaby]: 100, [randomUUID()]: 0 },
    ];
    const malos = [
      ...vios.map((vio) => ({ ...bien, vio })),
      ...['', 'x', null, undefined, 7, `${randomUUID()}x`].map((id) => ({ ...bien, id })),
      ...[null, { ...ENE1, desde: '2027-02-30' }, { ...ENE1, hasta: 'x' }, { ...ENE1, desde: null }, { ...ENE1, cada: 'mes' }].map((periodo) => ({ ...bien, periodo })),
      null,
    ];
    for (const i of malos) await expect(cerrarPeriodo(db, e, i as never, EL16), JSON.stringify(i)).rejects.toMatchObject({ codigo: 'DATOS' });
    await nada();
    expect(await cerrarPeriodo(db, e, bien as never, EL16)).toMatchObject({ estado: 'cerrado' });
  });
});

describe('cómo lo escribe', () => {
  it('en una sola transacción, con el candado de primera instrucción y todo en un mismo instante; las mismas consultas con una coach que con muchas', async () => {
    await empezado(db);
    await tarifa(db, gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-20', '08:00', { vinieron: 1 });
    const consultas: string[] = [];
    const contada = drizzle({ client: (db as unknown as { $client: PGlite }).$client, schema, logger: { logQuery: (q) => void consultas.push(q) } }) as unknown as Db;
    const contar = async (p: PeriodoN) => {
      const vio = await vioDe(p);
      consultas.length = 0;
      expect(await cerrarPeriodo(contada, e, { id: randomUUID(), periodo: p, vio }, FEB)).toMatchObject({ estado: 'cerrado' });
      return [...consultas];
    };
    const pocas = await contar(ENE1);
    expect(pocas[0]).toContain('repeatable read');
    expect(pocas[1]).toContain('lock table nomina_cierre');
    expect(pocas.filter((q) => /savepoint/i.test(q))).toEqual([]);
    for (let i = 0; i < 5; i++) {
      const c = await otraCoach(db, `Coach ${i}`);
      await tarifa(db, c, 25000);
      for (const hora of ['10', '11']) await clase(db, st, `2027-01-${20 + i}`, `${hora}:00`, { coachId: c, vinieron: 2 });
    }
    expect(await contar(ENE2)).toHaveLength(pocas.length);
  });
});
