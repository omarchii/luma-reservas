import type { PGlite } from '@electric-sql/pglite';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { classSession, nominaClase, nominaCorreccion, nominaFrecuencia, nominaRegla, setting, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { REGLAS_NOMINA_KEY } from '@/lib/nomina/ajustes-guardados';
import { quitarSuplencia } from '@/lib/nomina/clases';
import { diferencias } from '@/lib/nomina/diferencias';
import { leerBase } from '@/lib/nomina/leer';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { cerrarDePrueba, clase, empezado, otraCoach, quienCobra, regla, seVio, sueldo, tarifa } from './helpers/nomina';
import { ENE1, ENE2, EL16, S, lasDe } from './helpers/nomina-cerrado';

/* Lo que encuentra el sistema en un periodo ya cerrado (spec 4c §8.1; prueba 12 de §12, y 21, 22 y 36 de §16). Decidirlo, en `nomina-decidir`. */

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
});
const { difs, resumen, vinieron, laDio } = lasDe(() => db);

describe('una lista corregida', () => {
  it('a favor y en contra, con la clase que la causa; sin cambio de dinero, nada', async () => {
    await regla(db, 'por_alumna', 1000, { n: 3 });
    const sube = await clase(db, st, '2027-01-04', '09:00', { vinieron: 2, faltaron: 2 });
    const baja = await clase(db, st, '2027-01-05', '18:00', { coachId: beto, vinieron: 4 });
    const igual = await clase(db, st, '2027-01-06', '08:00', { vinieron: 1, faltaron: 1 });
    await tarifa(db, beto, 30000);
    const cierreId = await cerrarDePrueba(db, ENE1);
    expect(await difs()).toEqual([]);
    await vinieron(igual, 2);
    expect(await difs()).toEqual([]);
    await vinieron(sube, 4);
    await vinieron(baja, 3);
    expect(await difs()).toEqual([
      {
        cierreId, periodo: ENE1, coachId: beto, nombre: 'Beto', cents: -1000, sinTarifa: false, hayCorreccion: false, correcciones: [], pasaA: ENE2,
        causas: [{ clave: `clase:${baja}`, cents: -1000, sinTarifa: false, causa: 'Lista corregida del martes 5, 6:00 PM', dia: '2027-01-05', deQuienEs: null, puedeNoPagarse: false }],
      },
      {
        cierreId, periodo: ENE1, coachId: gaby, nombre: 'Gaby', cents: 2000, sinTarifa: false, hayCorreccion: false, correcciones: [], pasaA: ENE2,
        causas: [{ clave: `clase:${sube}`, cents: 2000, sinTarifa: false, causa: 'Lista corregida del lunes 4, 9:00 AM', dia: '2027-01-04', deQuienEs: null, puedeNoPagarse: false }],
      },
    ]);
  });

  it('con las reglas, los ajustes, la tarifa y los lugares de la foto, aunque hoy sean otros', async () => {
    await regla(db, 'se_lleno', 5000);
    await regla(db, 'n_clases', 6000, { n: 3, por: 'quincena', desde: null });
    const llena = await clase(db, st, '2027-01-05', '08:00', { vinieron: st.reformers.length });
    const casi = await clase(db, st, '2027-01-06', '08:00', { vinieron: st.reformers.length - 1 });
    const vacia = await clase(db, st, '2027-01-07', '08:00', { faltaron: 1 });
    await cerrarDePrueba(db, ENE1);
    // Un reformer menos, otra tarifa para esos días, otra regla, y los dos ajustes al revés.
    await db.update(classSession).set({ cupo: st.reformers.length - 1 });
    await tarifa(db, gaby, 90000);
    await db.update(nominaRegla).set({ cents: 100, hasta: '2027-01-02' });
    await regla(db, 'vinieron', 7000, { n: 1 });
    await db.update(setting).set({ value: { inicio: '2027-01-01', contarFaltas: true, pagarVacias: false } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    expect(await difs()).toEqual([]);
    await vinieron(llena, st.reformers.length - 1);
    expect(await resumen()).toEqual([['Gaby', -5000, [`clase:${llena}`, -5000]]]);
    await vinieron(llena, 0);
    await vinieron(casi, 0);
    await vinieron(vacia, 1);
    // Vacías, se siguen pagando como en la foto, con su tarifa; y la otra ya se pagaba.
    expect(await resumen()).toEqual([['Gaby', -5000, [`clase:${llena}`, -5000]]]);
  });

  it('la tarifa vacía de la foto también manda: con sueldo cerró sin ella, y una de después no la paga', async () => {
    await sueldo(db, beto, 100000);
    await regla(db, 'vinieron', 5000, { n: 2 });
    const c = await clase(db, st, '2027-01-05', '08:00', { coachId: beto, vinieron: 1, faltaron: 1 });
    await cerrarDePrueba(db, ENE1);
    await tarifa(db, beto, 30000);
    await vinieron(c, 2);
    expect(await resumen()).toEqual([['Beto', 5000, [`clase:${c}`, 5000]]]);
  });

  it('una vacía ya decidida en la foto: cambiarla y regresarla no saca nada; si alguien vino, se paga', async () => {
    const c = await clase(db, st, '2027-01-05', '08:00', { faltaron: 1 });
    const quien = { por: 'Ana', porId: 'prueba', createdAt: EL16 };
    await db.insert(nominaClase).values({ claseId: c, coachId: gaby, tipo: 'pago', estado: 'vacia', pagar: false, motivo: 'No abrió', ...quien });
    await cerrarDePrueba(db, ENE1);
    await vinieron(c, 1);
    expect(await resumen()).toEqual([['Gaby', 25000, [`clase:${c}`, 25000]]]);
    expect((await db.select().from(nominaClase))[0].anuladaAt).not.toBeNull();
    await vinieron(c, 0);
    expect(await difs()).toEqual([]);
  });
});

describe('una cancelada que se pagó', () => {
  it('con la decisión de la foto mientras siga cancelada; si ya no, esa decisión no cuenta', async () => {
    await db.update(setting).set({ value: { inicio: '2027-01-01', contarFaltas: false, pagarVacias: false } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    const c = await clase(db, st, '2027-01-05', '08:00', { queda: 'cancelada' });
    await db.insert(nominaClase).values({ claseId: c, coachId: gaby, tipo: 'pago', estado: 'cancelada', pagar: true, motivo: 'Ya venía', por: 'Ana', porId: 'prueba', createdAt: EL16 });
    await cerrarDePrueba(db, ENE1);
    await db.delete(nominaClase);
    expect(await difs()).toEqual([]);
    await db.update(classSession).set({ status: 'programada', cancelledAt: null, cancelOrigen: null, closedAt: EL16 }).where(eq(classSession.id, c));
    expect((await difs()).map((d) => [d.cents, d.causas[0].causa])).toEqual([[-25000, 'La clase del martes 5, 8:00 AM ahora vale menos']]);
  });
});

describe('corregir quién la dio', () => {
  it('dos diferencias, una por coach: de quién es, solo para Gerencia; y el bono por número de clases, aparte', async () => {
    await tarifa(db, beto, 30000);
    await regla(db, 'cubrio', 4000);
    await regla(db, 'n_clases', 7000, { n: 2, por: 'quincena', desde: null });
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await clase(db, st, '2027-01-05', '09:00', { vinieron: 1 });
    await clase(db, st, '2027-01-06', '09:00', { coachId: beto, vinieron: 1 });
    await cerrarDePrueba(db, ENE1);
    await laDio(c, beto);
    const [b, g] = await difs();
    expect([b.nombre, b.cents, b.causas]).toEqual(['Beto', 41000, [
      { clave: `clase:${c}`, cents: 34000, sinTarifa: false, causa: 'La clase del lunes 4, 9:00 AM quedó a tu nombre', dia: '2027-01-04', deQuienEs: 'Gaby', puedeNoPagarse: false },
      { clave: 'n_clases', cents: 7000, sinTarifa: false, causa: 'Llegas a 2 clases', dia: null, deQuienEs: null, puedeNoPagarse: false },
    ]]);
    expect([g.nombre, g.cents, g.causas]).toEqual(['Gaby', -32000, [
      { clave: `clase:${c}`, cents: -25000, sinTarifa: false, causa: 'La clase del lunes 4, 9:00 AM ya no está a tu nombre', dia: '2027-01-04', deQuienEs: 'Beto', puedeNoPagarse: false },
      { clave: 'n_clases', cents: -7000, sinTarifa: false, causa: 'Ya no llegas a 2 clases', dia: null, deQuienEs: null, puedeNoPagarse: false },
    ]]);
    await laDio(c, gaby);
    expect(await difs()).toEqual([]);
  });

  it('a quien la gana, los lugares de la foto de la otra; su tarifa, la de ese día', async () => {
    await regla(db, 'se_lleno', 5000);
    await tarifa(db, beto, 30000);
    await tarifa(db, beto, 33000, '2027-01-10');
    const c = await clase(db, st, '2027-01-09', '08:00', { vinieron: 4 });
    const d = await clase(db, st, '2027-01-10', '08:00', { vinieron: st.reformers.length });
    await cerrarDePrueba(db, ENE1);
    await db.update(classSession).set({ cupo: 4 });
    await laDio(c, beto);
    await laDio(d, beto);
    expect((await resumen())[0]).toEqual(['Beto', 68000, [`clase:${c}`, 30000], [`clase:${d}`, 38000]]);
  });

  it('sin tarifa ese día: sale aunque dé $0; con sueldo, no; con su tarifa de esos días, vale', async () => {
    const c = await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await cerrarDePrueba(db, ENE1);
    await laDio(c, beto);
    const [b, g] = await difs();
    expect([b.sinTarifa, b.cents, b.causas]).toMatchObject([true, 0, [{ clave: `clase:${c}`, cents: 0, sinTarifa: true, causa: 'La clase del martes 5, 8:00 AM quedó a tu nombre' }]]);
    expect([g.nombre, g.sinTarifa, g.cents]).toEqual(['Gaby', false, -25000]);
    // Una de después no dice cuánto valía ese día.
    await tarifa(db, beto, 40000, '2027-01-16');
    expect((await difs())[0].sinTarifa).toBe(true);
    await tarifa(db, beto, 30000, '2027-01-01', { hasta: '2027-01-15' });
    expect((await resumen())[0]).toEqual(['Beto', 30000, [`clase:${c}`, 30000]]);
    const ceci = await otraCoach(db, 'Ceci');
    await sueldo(db, ceci, 100000);
    await laDio(c, ceci);
    expect((await resumen()).map(([n]) => n)).toEqual(['Gaby']);
  });

  it('una vacía con «no se paga» en la foto vale $0: no sale, ni sin tarifa', async () => {
    await db.update(setting).set({ value: { inicio: '2027-01-01', contarFaltas: false, pagarVacias: false } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    const c = await clase(db, st, '2027-01-05', '08:00');
    await cerrarDePrueba(db, ENE1);
    await db.update(setting).set({ value: { inicio: '2027-01-01', contarFaltas: false, pagarVacias: true } }).where(eq(setting.key, REGLAS_NOMINA_KEY));
    await laDio(c, beto);
    expect(await difs()).toEqual([]);
    await tarifa(db, beto, 30000);
    expect(await difs()).toEqual([]);
  });

  it('dos que se compensan: solas no salen; con una sin tarifa o una vacía, sí', async () => {
    const [suya, otra] = [await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 }), await clase(db, st, '2027-01-05', '09:00', { coachId: beto, vinieron: 1, faltaron: 1 })];
    await sueldo(db, beto, 100000);
    await cerrarDePrueba(db, ENE1);
    await laDio(suya, beto);
    await laDio(otra, gaby);
    // Beto lleva sueldo; Gaby perdió una de $250 y ganó otra.
    expect(await difs()).toEqual([]);
    await vinieron(otra, 0);
    const [g] = await difs();
    expect([g.cents, g.causas.map((c) => [c.clave, c.cents, c.puedeNoPagarse])]).toEqual([0, [[`clase:${suya}`, -25000, false], [`clase:${otra}`, 25000, true]]]);
  });

  it('dos que se compensan y otra sin tarifa: sale con las tres', async () => {
    await regla(db, 'por_alumna', 1000, { n: 1 });
    const mala = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await tarifa(db, beto, 1000, '2027-01-05');
    const [sube, baja] = [await clase(db, st, '2027-01-05', '09:00', { coachId: beto, vinieron: 1, faltaron: 1 }), await clase(db, st, '2027-01-06', '09:00', { coachId: beto, vinieron: 3 })];
    await cerrarDePrueba(db, ENE1);
    await vinieron(sube, 2);
    await vinieron(baja, 2);
    expect(await difs()).toEqual([]);
    await laDio(mala, beto);
    const b = (await difs())[0];
    expect([b.nombre, b.sinTarifa, b.causas.map((c) => [c.clave, c.cents, c.sinTarifa])]).toEqual(['Beto', true, [[`clase:${mala}`, 1000, true], [`clase:${sube}`, 1000, false], [`clase:${baja}`, -1000, false]]]);
  });

  it('solo en el periodo que a ella le tocaba ese día: si sigue abierto, no hay diferencia', async () => {
    await db.insert(nominaFrecuencia).values({ coachId: beto, cada: 'semana', por: 'Ana', porId: 'prueba', createdAt: EL16 });
    await tarifa(db, beto, 30000);
    const [c, d] = [await clase(db, st, '2027-01-02', '08:00', { vinieron: 1 }), await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 })];
    await cerrarDePrueba(db, ENE1);
    const primera = await cerrarDePrueba(db, { ...S('2027-01-01', '2027-01-03'), corto: true });
    await laDio(c, beto);
    await laDio(d, beto);
    const r = await difs();
    expect(r.map((x) => [x.nombre, x.cierreId === primera, x.cents, x.pasaA.desde])).toEqual([['Beto', true, 30000, '2027-01-04'], ['Gaby', false, -50000, '2027-01-16']]);
  });

  it('a quien ya no está en el equipo, y a una que no salía en la foto porque no tuvo nada', async () => {
    await tarifa(db, beto, 30000);
    const c = await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await db.update(teamMember).set({ removedAt: at('2027-01-08', '10:00') }).where(eq(teamMember.id, beto));
    await cerrarDePrueba(db, ENE1);
    await laDio(c, beto);
    expect(await resumen()).toEqual([['Beto', 30000, [`clase:${c}`, 30000]], ['Gaby', -25000, [`clase:${c}`, -25000]]]);
  });

  it('la seña de suplencia quitada: en la foto manda la de la foto; fuera, la de hoy', async () => {
    await regla(db, 'cubrio', 4000);
    await tarifa(db, beto, 30000);
    const [a, b] = [await clase(db, st, '2027-01-04', '09:00', { coachId: beto, titularId: gaby, vinieron: 1 }), await clase(db, st, '2027-01-05', '09:00', { vinieron: 1 })];
    await quitarSuplencia(db, e, seVio(beto, a), EL16);
    await cerrarDePrueba(db, ENE1);
    // Sin la viva, la de la foto sigue mandando.
    await db.delete(nominaClase);
    expect(await difs()).toEqual([]);
    await laDio(b, beto);
    expect((await resumen())[0]).toEqual(['Beto', 34000, [`clase:${b}`, 34000]]);
    await quitarSuplencia(db, e, seVio(beto, b), EL16);
    expect((await resumen())[0]).toEqual(['Beto', 30000, [`clase:${b}`, 30000]]);
  });
});

describe('la búsqueda', () => {
  it('sin empezar o sin nada cerrado, ninguna; con una corrección en ese periodo, lo dice', async () => {
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    expect(await difs()).toEqual([]);
    const base = await leerBase(db);
    expect(await diferencias(db, { ...base, cal: null }, EL16)).toEqual([]);
    const c = await clase(db, st, '2027-01-06', '08:00', { vinieron: 1 });
    const cierreId = await cerrarDePrueba(db, ENE1);
    await laDio(c, beto);
    await db.insert(nominaCorreccion).values({ id: crypto.randomUUID(), cierreId, coachId: gaby, dia: '2027-01-16', cents: 3000, motivo: 'Faltó', por: 'Ana', porId: 'prueba', createdAt: EL16 });
    expect((await difs()).map((d) => [d.nombre, d.hayCorreccion])).toEqual([['Beto', false], ['Gaby', true]]);
  });

  it('las mismas consultas con un periodo que con muchos, sin candados; y la de una coach, igual que en la lista completa', async () => {
    await regla(db, 'se_lleno', 5000);
    const primera = await clase(db, st, '2027-01-05', '08:00', { vinieron: 4 });
    await cerrarDePrueba(db, ENE1);
    await laDio(primera, beto);
    const contar = async (solo?: { cierreId: string; coachId: string }) => {
      const base = await leerBase(db);
      const consultas: string[] = [];
      const contada = drizzle({ client: (db as unknown as { $client: PGlite }).$client, schema, logger: { logQuery: (q) => void consultas.push(q) } }) as unknown as Db;
      return { hay: await diferencias(contada, base, EL16, solo), consultas };
    };
    const pocas = await contar();
    for (let i = 0; i < 5; i++) {
      const c = await otraCoach(db, `Coach ${i}`);
      await tarifa(db, c, 20000);
      if (i % 2) await db.insert(nominaFrecuencia).values({ coachId: c, cada: 'semana', por: 'Ana', porId: 'prueba', createdAt: EL16 });
      for (const dia of ['2027-01-19', '2027-02-10']) await laDio(await clase(db, st, dia, `${10 + i}:00`, { vinieron: 2 }), i % 3 ? gaby : c);
    }
    const semanas = [S('2027-01-18', '2027-01-24'), S('2027-02-08', '2027-02-14')];
    for (const p of [ENE2, { ...ENE2, desde: '2027-02-01', hasta: '2027-02-15' }]) await cerrarDePrueba(db, p);
    const enero = (await db.select().from(classSession)).filter((c) => c.localDate > '2027-01-15' && c.coachId === gaby);
    const ultima = (await db.select().from(teamMember)).find((c) => c.name === 'Coach 1')!.id;
    for (const p of semanas) await cerrarDePrueba(db, p);
    for (const c of enero) await laDio(c.id, ultima);
    // Con el cupo de hoy se verían llenas: los lugares salen de la foto de la otra coach, aunque sea de otra frecuencia.
    await db.update(classSession).set({ cupo: 2 });
    const muchas = await contar();
    expect(pocas.hay).toHaveLength(2);
    expect(muchas.hay.length).toBeGreaterThan(5);
    expect(muchas.consultas).toHaveLength(pocas.consultas.length);
    expect(pocas.consultas.length).toBeLessThanOrEqual(6);
    expect(muchas.consultas.filter((q) => / for (no key )?(update|share|key share)/.test(q))).toEqual([]);
    for (const d of muchas.hay) expect((await contar({ cierreId: d.cierreId, coachId: d.coachId })).hay).toEqual([d]);
    const modos = await db.transaction(async (tx) => {
      await diferencias(tx, await leerBase(tx), EL16);
      return (await tx.execute(sql`select distinct mode from pg_locks where relation is not null and granted`)).rows;
    });
    expect(modos).toEqual([{ mode: 'AccessShareLock' }]);
  });
});
