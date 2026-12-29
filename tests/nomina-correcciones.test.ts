import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaCorreccion, nominaDiferencia, nominaFrecuencia, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { ponerCorreccion, quitarCorreccion, verCorreccion } from '@/lib/nomina/correcciones';
import { abiertoDe, decidir, regresarLote } from '@/lib/nomina/diferencias';
import type { CodigoNomina } from '@/lib/nomina/errores';
import { cuentaDePeriodo, leerBase, periodoCerrado } from '@/lib/nomina/leer';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { clase, empezado, otraCoach, quienCobra, tarifa } from './helpers/nomina';
import { EL16, EL20, ENE1, ENE2, FEB, FEB1, lasDe } from './helpers/nomina-cerrado';

/* La corrección a mano de un periodo cerrado (spec 4c §8.2). */

let db: Db;
let st: Studio;
let e: Equipo;
let gaby: string;
let beto: string;
let suya: string;
let cierreId: string;
const { difs, laDio, seVe, cerrar } = lasDe(() => db);
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
  beto = await otraCoach(db, 'Beto');
  e = await quienCobra(db);
  await empezado(db);
  await tarifa(db, gaby, 25000);
  await tarifa(db, beto, 30000);
  suya = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
  cierreId = await cerrar(e, ENE1, EL16);
});
const codigo = (c: CodigoNomina) => ({ name: 'NominaError', codigo: c });
const filas = () => db.select().from(nominaCorreccion);
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%corre%')).orderBy(auditLog.createdAt)).map((r) => [r.action, r.summary]);
const pon = async (x: Partial<Parameters<typeof ponerCorreccion>[2]> = {}, now = EL20, quien = e): Promise<string> => {
  const coachId = x.coachId ?? gaby;
  const entraA = abiertoDe(await leerBase(db), coachId, now).periodo;
  const i = { id: randomUUID(), cierreId, coachId, cents: 2000, motivo: 'La tarifa decía $230', entraA, ...x };
  await ponerCorreccion(db, quien, { ...(await seVe(i.cierreId, i.coachId)), ...i }, now);
  return i.id;
};
const deCoach = async (coachId: string, p: PeriodoN) => (await cuentaDePeriodo(db, await leerBase(db), p, EL20)).coaches.find((c) => c.coachId === coachId);

describe('ponerla', () => {
  it('entra al periodo abierto con su motivo, sumando o restando; la foto no cambia', async () => {
    const foto = await periodoCerrado(db, e, cierreId);
    const id = await pon({ motivo: '  La tarifa decía $230 ' });
    await pon({ cents: -50 });
    const g = (await deCoach(gaby, ENE2))!;
    expect(g.renglones).toContainEqual({ tipo: 'correccion', clave: `correccion:${id}`, cents: 2000, de: ENE1, motivo: 'La tarifa decía $230' });
    expect([g.renglones.length, g.ajustesCents, g.totalCents, await deCoach(gaby, FEB1)]).toMatchObject([2, 1950, 1950, { totalCents: 0 }]);
    expect(await periodoCerrado(db, e, cierreId)).toEqual(foto);
    expect(await difs()).toEqual([]);
    expect((await filas()).map((f) => [f.dia, f.por])).toEqual([['2027-01-20', 'Ana'], ['2027-01-20', 'Ana']]);
    expect((await bitacora()).map((r) => r[1])).toEqual([
      'Le puso a Gaby una corrección de $20 del 1 al 15 de enero, en el periodo del 16 al 31 de enero: «La tarifa decía $230»',
      'Le puso a Gaby una corrección de −$0.50 del 1 al 15 de enero, en el periodo del 16 al 31 de enero: «La tarifa decía $230»',
    ]);
  });

  it('al abierto más antiguo: con su último día si ya terminó, y también a quien ya no está en el equipo', async () => {
    await db.update(teamMember).set({ removedAt: EL16 }).where(eq(teamMember.id, gaby));
    await pon({}, at('2027-02-10', '10:00'));
    expect((await filas()).map((f) => f.dia)).toEqual(['2027-01-31']);
    expect((await deCoach(gaby, ENE2))!.totalCents).toBe(2000);
  });

  it('un doble toque guarda una sola, también si ese periodo ya se cerró; con otra cosa, cambió', async () => {
    const id = await pon();
    await pon({ id });
    await cerrar(e, ENE2, FEB);
    await pon({ id }, FEB);
    expect([(await filas()).length, (await bitacora()).length]).toEqual([1, 1]);
    for (const x of [{ cents: 2001 }, { motivo: 'Otro' }, { coachId: beto }]) await expect(pon({ id, ...x })).rejects.toMatchObject(codigo('CAMBIO'));
  });

  it('se dijo que entraba a un periodo, y mientras se cerró: no entra a otro sin decirlo', async () => {
    const { entraA } = await verCorreccion(db, e, { cierreId, coachId: gaby, cents: 2000 }, EL20);
    expect(entraA).toEqual(ENE2);
    await cerrar(e, ENE2, FEB);
    for (const otro of [entraA, { ...FEB1, cada: 'semana' as const }, { ...FEB1, hasta: '2027-02-07' }]) await expect(pon({ entraA: otro }, FEB)).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(pon({ entraA: undefined }, FEB)).rejects.toMatchObject(codigo('DATOS'));
    expect([await filas(), await bitacora()]).toEqual([[], []]);
    const id = await pon({ entraA: FEB1 }, FEB);
    // El mismo envío, con lo que se veía antes: ya está guardado.
    await pon({ id, entraA }, FEB);
    expect([(await filas()).map((f) => f.dia), (await bitacora()).length]).toEqual([['2027-02-01'], 1]);
  });

  it('en contra se puede guardar, y lo que frena es el cierre', async () => {
    await pon({ cents: -2000 });
    const { coaches } = await cuentaDePeriodo(db, await leerBase(db), ENE2, FEB);
    const r = await cerrarPeriodo(db, e, { id: randomUUID(), periodo: ENE2, vio: Object.fromEntries(coaches.map((c) => [c.coachId, c.totalCents])) }, FEB);
    expect(r).toEqual({ estado: 'frenado', frenos: [{ tipo: 'en_contra', coachId: gaby, faltanCents: 2000 }] });
  });

  it('se rechaza sin permiso, sin motivo, en $0, con centavos partidos, de más, y de un periodo que no existe o no es suyo', async () => {
    const ceci = await otraCoach(db, 'Ceci');
    await db.insert(nominaFrecuencia).values({ coachId: ceci, cada: 'semana', por: 'Ana', porId: 'prueba', createdAt: EL16 });
    await expect(pon({}, EL20, await quienCobra(db, 'ver'))).rejects.toBeInstanceOf(UserFacingError);
    for (const [x, que] of [
      [{ motivo: ' ' }, 'FALTA_MOTIVO'], [{ motivo: 'a'.repeat(141) }, 'DATOS'], [{ cents: 0 }, 'DATOS'], [{ cents: 10.5 }, 'DATOS'], [{ cents: 10_000_000 }, 'DATOS'], [{ cents: -10_000_000 }, 'DATOS'],
      [{ id: 'x' }, 'DATOS'], [{ cierreId: randomUUID() }, 'NO_EXISTE'], [{ coachId: ceci }, 'DATOS'],
    ] as const) await expect(pon(x)).rejects.toMatchObject(codigo(que));
    expect(await filas()).toEqual([]);
  });
});

describe('antes de guardarla', () => {
  it('a qué periodo entra, cuánto le toca hoy y cuánto quedaría, y la diferencia por decidir de ese periodo', async () => {
    const ver = (cents: number, quien = e) => verCorreccion(db, quien, { cierreId, coachId: gaby, cents }, EL20);
    expect(await ver(-3000, await quienCobra(db, 'ver'))).toEqual({ entraA: ENE2, antesCents: 0, quedaCents: -3000, diferencia: null, correcciones: [] });
    await clase(db, st, '2027-01-18', '09:00', { vinieron: 1 });
    await laDio(suya, beto);
    const { diferencia, ...x } = await ver(-3000);
    expect(x).toEqual({ entraA: ENE2, antesCents: 25000, quedaCents: 22000, correcciones: [] });
    expect(diferencia).toEqual((await difs()).find((d) => d.coachId === gaby));
    expect(diferencia!.cents).toBe(-25000);
    expect([await filas(), await bitacora()]).toEqual([[], []]);
    await expect(ver(0)).rejects.toMatchObject(codigo('DATOS'));
    await expect(ver(100, await quienCobra(db, 'nada'))).rejects.toBeInstanceOf(UserFacingError);
  });

  it('a quien no tiene nada en el periodo abierto ni está en el equipo: de $0 a lo que se le ponga', async () => {
    await db.update(teamMember).set({ removedAt: EL16 }).where(eq(teamMember.id, gaby));
    expect(await verCorreccion(db, e, { cierreId, coachId: gaby, cents: 500 }, EL20)).toMatchObject({ antesCents: 0, quedaCents: 500 });
  });

  it('con una corrección, la diferencia de ese periodo lo dice y no la toma en cuenta', async () => {
    const id = await pon({ cents: -24000 });
    await laDio(suya, beto);
    const g = (await difs()).find((d) => d.coachId === gaby)!;
    expect([g.hayCorreccion, g.correcciones, g.cents]).toEqual([true, [id], -25000]);
    await decidir(db, e, { lote: randomUUID(), cierreId, coachId: gaby, que: 'asi', vio: { [`clase:${suya}`]: -25000 }, vioCorrecciones: [id] }, EL20);
    expect((await deCoach(gaby, ENE2))!.totalCents).toBe(-24000);
  });
});

describe('la misma clase no se arregla dos veces', () => {
  // Tres clases de $250 cerradas, y una ya no es suya: tiene que quedar en $500.
  let luz: Equipo;
  let visto: Awaited<ReturnType<typeof seVe>>;
  beforeEach(async () => {
    luz = await quienCobra(db, 'editar', 'Luz');
    for (const dia of ['2027-01-18', '2027-01-19', '2027-01-20']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    await laDio(suya, beto);
    visto = await seVe(cierreId, gaby);
  });
  const total = async () => (await deCoach(gaby, ENE2))!.totalCents;
  const pasar = (vio = visto, lote = randomUUID()) => decidir(db, e, { lote, cierreId, coachId: gaby, que: 'paso', pasaA: ENE2, ...vio }, EL20);
  const corregir = (vio = visto, quien = luz) => pon({ cents: -25000, motivo: 'La dio otra', ...vio }, EL20, quien);

  it('Luz corrige mientras Ana veía la diferencia: no se pasa', async () => {
    const id = await corregir();
    await expect(pasar()).rejects.toMatchObject(codigo('CAMBIO'));
    expect([await total(), await db.select().from(nominaDiferencia)]).toEqual([50000, []]);
    // Ya con la corrección a la vista, Ana sí decide: la deja así.
    await decidir(db, e, { lote: randomUUID(), cierreId, coachId: gaby, que: 'asi', ...visto, vioCorrecciones: [id] }, EL20);
    expect([await total(), (await difs()).filter((d) => d.coachId === gaby)]).toEqual([50000, []]);
  });

  it('Ana la pasa, o la deja así, mientras Luz escribía la corrección: no se guarda', async () => {
    const lote = randomUUID();
    await pasar(visto, lote);
    await expect(corregir()).rejects.toMatchObject(codigo('CAMBIO'));
    await regresarLote(db, e, lote, EL20);
    await decidir(db, e, { lote, cierreId, coachId: gaby, que: 'asi', ...visto }, EL20);
    await expect(corregir()).rejects.toMatchObject(codigo('CAMBIO'));
    expect([await filas(), await total()]).toEqual([[], 75000]);
    await corregir({ vio: {}, vioCorrecciones: [] });
    expect(await total()).toBe(50000);
  });

  it('dos correcciones de dos personas: entra una', async () => {
    const id = await corregir();
    await expect(corregir(visto, e)).rejects.toMatchObject(codigo('CAMBIO'));
    expect([(await filas()).map((f) => f.id), await total()]).toEqual([[id], 50000]);
    await corregir({ ...visto, vioCorrecciones: [id] }, e);
    expect(await total()).toBe(25000);
  });

  it('la diferencia salió, o cambió, mientras la escribía; o quitaron la corrección que se veía', async () => {
    for (const vio of [{}, { [`clase:${suya}`]: -20000 }, { ...visto.vio, n_clases: 0 }]) await expect(corregir({ ...visto, vio })).rejects.toMatchObject(codigo('CAMBIO'));
    const id = await corregir();
    await quitarCorreccion(db, luz, id, EL20);
    for (const guarda of [corregir, pasar]) await expect(guarda({ ...visto, vioCorrecciones: [id] })).rejects.toMatchObject(codigo('CAMBIO'));
    expect([await filas(), await total()]).toEqual([[], 75000]);
  });

  it('el mismo envío repetido no hace nada, aunque lo que se veía ya no sea lo mismo', async () => {
    const [id, lote] = [await corregir(), randomUUID()];
    await pon({ id, cents: -25000, motivo: 'La dio otra', ...visto }, EL20, luz);
    const ahora = { ...visto, vioCorrecciones: [id] };
    await pasar(ahora, lote);
    await corregir({ vio: {}, vioCorrecciones: [id] });
    await pasar(ahora, lote);
    expect([(await filas()).length, (await db.select().from(nominaDiferencia)).length]).toEqual([2, 1]);
  });

  it('las de otra coach no estorban', async () => {
    await pon({ coachId: beto, cents: 500 });
    await pasar();
    expect(await total()).toBe(50000);
  });

  it('sin decir qué se veía, no se guarda', async () => {
    for (const x of [{ vio: null }, { vio: undefined }, { vioCorrecciones: undefined }, { vioCorrecciones: 'x' }]) {
      const vio = { ...visto, ...x } as unknown as typeof visto;
      for (const guarda of [corregir, pasar]) await expect(guarda(vio)).rejects.toMatchObject(codigo('DATOS'));
    }
    expect(await filas()).toEqual([]);
  });

  it('antes de guardarla salen las que ya hay, haya diferencia o no', async () => {
    const id = await corregir();
    const ver = () => verCorreccion(db, e, { cierreId, coachId: gaby, cents: 100 }, EL20);
    expect(await ver()).toMatchObject({ correcciones: [id], diferencia: { correcciones: [id] } });
    await laDio(suya, gaby);
    expect(await ver()).toMatchObject({ correcciones: [id], diferencia: null });
  });
});

describe('quitarla', () => {
  it('mientras siga abierto lo que la recibió; dos veces, una', async () => {
    const [id, otra] = [await pon(), await pon({ cents: 700, motivo: 'Faltó' })];
    await expect(quitarCorreccion(db, await quienCobra(db, 'ver'), id, EL20)).rejects.toBeInstanceOf(UserFacingError);
    await quitarCorreccion(db, e, id, EL20);
    await quitarCorreccion(db, e, id, EL20);
    expect([(await deCoach(gaby, ENE2))!.totalCents, (await filas()).map((f) => f.id)]).toEqual([700, [otra]]);
    expect((await bitacora()).slice(2)).toEqual([['nomina.quitar_correccion', 'Le quitó a Gaby la corrección de $20 del 1 al 15 de enero: «La tarifa decía $230»']]);
    await cerrar(e, ENE2, FEB);
    await expect(quitarCorreccion(db, e, otra, FEB)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await expect(quitarCorreccion(db, e, 'x', FEB)).rejects.toMatchObject(codigo('DATOS'));
    expect(await filas()).toHaveLength(1);
  });
});
