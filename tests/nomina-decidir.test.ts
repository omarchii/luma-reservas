import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, nominaClase, nominaDiferencia, nominaFrecuencia, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { quitarSuplencia, regresarClase, volverSuplencia } from '@/lib/nomina/clases';
import { ponerCorreccion } from '@/lib/nomina/correcciones';
import { type Diferencia, decidir, noPagarla, regresarLote, yaDecididas } from '@/lib/nomina/diferencias';
import type { CodigoNomina } from '@/lib/nomina/errores';
import { cuentaDePeriodo, leerBase, periodoCerrado } from '@/lib/nomina/leer';
import type { PeriodoN, Renglon } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { cerrarDePrueba, clase, empezado, otraCoach, quienCobra, regla, seVio, sueldo, tarifa } from './helpers/nomina';
import { EL16, EL20, ENE1, ENE2, FEB, FEB1, S, lasDe } from './helpers/nomina-cerrado';

/* Lo que se decide de una diferencia (spec 4c §8.1; prueba 12 de §12, y 22 de §16). Dos personas a la vez, en `tests/pg`. */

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
const { difs, resumen, vinieron, laDio, seVe, cerrar } = lasDe(() => db);
const codigo = (c: CodigoNomina) => ({ name: 'NominaError', codigo: c });
const filas = () => db.select().from(nominaDiferencia).orderBy(nominaDiferencia.createdAt, nominaDiferencia.clave);
const bitacora = async () => (await db.select().from(auditLog).where(like(auditLog.action, 'nomina.%')).orderBy(auditLog.createdAt)).map((r) => [r.action, r.summary]);
const una = async (coachId: string): Promise<Diferencia> => {
  const d = (await difs()).find((x) => x.coachId === coachId);
  if (!d) throw new Error('No sale');
  return d;
};
const vioDe = (d: Diferencia) => Object.fromEntries(d.causas.map((c) => [c.clave, c.cents]));
/** Decide lo que se ve de esa coach. Devuelve el lote. */
const decide = async (que: 'paso' | 'asi', coachId = gaby, now = EL20): Promise<string> => {
  const d = await una(coachId);
  const lote = randomUUID();
  await decidir(db, e, { lote, cierreId: d.cierreId, coachId, que, pasaA: d.pasaA, vio: vioDe(d), vioCorrecciones: d.correcciones }, now);
  return lote;
};
const noPagar = async (claseId: string, coachId = beto, x: { lote?: string; motivo?: string; cierreId?: string; vioCorrecciones?: string[]; e?: Equipo } = {}): Promise<string> => {
  const lote = x.lote ?? randomUUID();
  const cierreId = x.cierreId ?? (await una(coachId)).cierreId;
  await noPagarla(db, x.e ?? e, { lote, cierreId, coachId, claseId, motivo: x.motivo ?? 'No abrió', vioCorrecciones: x.vioCorrecciones ?? (await seVe(cierreId, coachId)).vioCorrecciones }, EL20);
  return lote;
};
const deCoach = async (coachId: string, p: PeriodoN) => (await cuentaDePeriodo(db, await leerBase(db), p, EL20)).coaches.find((c) => c.coachId === coachId);
/** Lo que entró de periodos cerrados a un periodo abierto: tipo, cuánto, qué lee la coach y el motivo. */
const entro = async (coachId: string, p = ENE2) =>
  ((await deCoach(coachId, p))?.renglones ?? []).flatMap((r) => (r.tipo === 'diferencia' || r.tipo === 'no_pagada' ? [[r.tipo, r.cents, r.causa, r.motivo]] : []));

/**
 * Foto + pasado = lo que vale hoy, clase por clase y bono por bono. «Hoy» sale de volver a hacer la cuenta del periodo, que
 * no usa nada de `diferencias.ts`: sirve mientras las tarifas y las reglas no hayan cambiado desde el cierre.
 */
const cuadra = async (cierreId: string, p = ENE1) => {
  const foto = (await periodoCerrado(db, e, cierreId)).coaches;
  const hoy = (await cuentaDePeriodo(db, await leerBase(db), p, EL20)).coaches;
  const suyo = (rs: readonly Renglon[] = []) => rs.filter((r) => r.tipo === 'clase' || r.tipo === 'n_clases').map((r): [string, number] => [r.clave, r.cents]);
  const sumado = new Map<string, number>();
  const pon = (coachId: string, clave: string, cents: number) => sumado.set(`${coachId} ${clave}`, (sumado.get(`${coachId} ${clave}`) ?? 0) + cents);
  for (const c of foto) for (const [clave, cents] of suyo(c.renglones)) pon(c.coachId, clave, cents);
  for (const f of await filas()) if (f.que === 'paso' && f.cierreId === cierreId) pon(f.coachId, f.clave, f.cents);
  const deHoy = new Map(hoy.flatMap((c) => suyo(c.renglones).map(([clave, cents]): [string, number] => [`${c.coachId} ${clave}`, cents])));
  const sinCeros = (m: Map<string, number>) => [...m].filter(([, n]) => n !== 0).sort();
  expect(sinCeros(sumado)).toEqual(sinCeros(deHoy));
};

describe('pasarla', () => {
  it('de punta a punta: cada causa entra una sola vez al periodo abierto de su coach, y la foto y el otro periodo no se mueven', async () => {
    await regla(db, 'n_clases', 7000, { n: 1, por: 'quincena', desde: null });
    await regla(db, 'cubrio', 4000);
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    const cierreId = await cerrar(e, ENE1, EL16);
    const foto = await periodoCerrado(db, e, cierreId);
    await laDio(c, beto);
    const [deBeto, deGaby] = [await decide('paso', beto), await decide('paso', gaby)];
    expect(await difs()).toEqual([]);
    await cuadra(cierreId);
    expect(await entro(gaby)).toEqual([['diferencia', -25000, 'La clase del lunes 4, 9:00 AM ya no está a tu nombre', null], ['diferencia', -7000, 'Ya no llegas a 1 clase', null]]);
    expect((await entro(beto)).map((r) => r[1])).toEqual([34000, 7000]);
    expect([(await deCoach(gaby, ENE2))!.totalCents, (await deCoach(gaby, ENE2))!.ajustesCents, (await deCoach(beto, ENE2))!.totalCents]).toEqual([-32000, -32000, 41000]);
    expect((await deCoach(beto, ENE2))!.renglones.every((r) => r.tipo === 'diferencia' && r.de.desde === '2027-01-01')).toBe(true);
    expect(await entro(beto, FEB1)).toEqual([]);
    expect(await periodoCerrado(db, e, cierreId)).toEqual(foto);
    const guardado = (await filas()).map((f) => [f.lote === deBeto, f.lote === deGaby, f.clave, f.que, f.dia, f.detalle.dia, f.por]);
    expect(new Set(guardado)).toEqual(new Set([[true, false], [false, true]].flatMap((de) => [[...de, `clase:${c}`, 'paso', '2027-01-20', '2027-01-04', 'Ana'], [...de, 'n_clases', 'paso', '2027-01-20', null, 'Ana']])));
    expect((await bitacora()).slice(1)).toEqual([
      ['nomina.pasar_diferencia', 'Pasó al periodo del 16 al 31 de enero la diferencia de Beto del 1 al 15 de enero, $410: «La clase del lunes 4, 9:00 AM quedó a tu nombre» y «Llegas a 1 clase»'],
      ['nomina.pasar_diferencia', 'Pasó al periodo del 16 al 31 de enero la diferencia de Gaby del 1 al 15 de enero, −$320: «La clase del lunes 4, 9:00 AM ya no está a tu nombre» y «Ya no llegas a 1 clase»'],
    ]);
  });

  it('lo que se guarda y lee la coach no nombra a otra coach ni a una alumna', async () => {
    const [c, vacia] = [await clase(db, st, '2027-01-04', '09:00', { vinieron: 1, faltaron: 1 }), await clase(db, st, '2027-01-05', '09:00')];
    await cerrar(e, ENE1, EL16);
    await laDio(vacia, beto);
    await noPagar(vacia);
    await laDio(c, beto);
    await decide('paso', beto);
    await decide('paso', gaby);
    await laDio(c, gaby);
    await decide('asi', beto);
    await decide('paso', gaby);
    const escrito = JSON.stringify([(await filas()).map((f) => f.detalle), (await deCoach(beto, ENE2))!.renglones, (await deCoach(gaby, ENE2))!.renglones]);
    expect(escrito).toContain('La clase del lunes 4, 9:00 AM');
    expect(escrito).not.toMatch(/Gaby|Beto|Alumna|deQuienEs/);
  });

  it('corregida de regreso después de pasarla: sale al revés, con su texto, las veces que haga falta', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    const cierreId = await cerrar(e, ENE1, EL16);
    for (const [quien, causa, cents] of [[beto, 'ya no está', -25000], [gaby, 'quedó', 25000], [beto, 'ya no está', -25000], [gaby, 'quedó', 25000]] as const) {
      await laDio(c, quien);
      const d = await una(gaby);
      expect([d.cents, d.causas[0].causa]).toEqual([cents, `La clase del lunes 4, 9:00 AM ${causa} a tu nombre`]);
      await decide('paso', gaby);
      await decide('paso', beto);
      expect(await difs()).toEqual([]);
      await cuadra(cierreId);
    }
    expect([(await deCoach(gaby, ENE2))!.totalCents, (await deCoach(beto, ENE2))!.totalCents]).toEqual([0, 0]);
  });

  it('la lista de una clase que se le pasó cambia después: solo lo que falta', async () => {
    await regla(db, 'por_alumna', 1000, { n: 1 });
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1, faltaron: 2 });
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await decide('paso', beto);
    await decide('paso', gaby);
    await vinieron(c, 3);
    expect((await una(beto)).causas).toMatchObject([{ cents: 2000, causa: 'La clase del lunes 4, 9:00 AM ahora vale más' }]);
    await decide('paso', beto);
    await laDio(c, gaby);
    expect(await resumen()).toEqual([['Beto', -33000, [`clase:${c}`, -33000]], ['Gaby', 28000, [`clase:${c}`, 28000]]]);
    await decide('paso', beto);
    await decide('paso', gaby);
    await cuadra(cierreId);
  });

  it('entra al periodo abierto más antiguo de esa coach: con su último día si ya terminó, aunque ya no esté en el equipo', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await db.update(teamMember).set({ removedAt: EL16 }).where(eq(teamMember.id, beto));
    await decide('paso', beto, at('2027-02-10', '10:00'));
    expect((await filas()).map((f) => f.dia)).toEqual(['2027-01-31']);
    expect((await entro(beto)).map((r) => r[1])).toEqual([30000]);
    expect(await entro(beto, FEB1)).toEqual([]);
  });

  it('cada quien en su frecuencia: a la de la semana, a su semana abierta', async () => {
    await db.insert(nominaFrecuencia).values({ coachId: beto, cada: 'semana', por: 'Ana', porId: 'prueba', createdAt: EL16 });
    const c = await clase(db, st, '2027-01-02', '09:00', { vinieron: 1 });
    await cerrarDePrueba(db, ENE1);
    await cerrarDePrueba(db, { ...S('2027-01-01', '2027-01-03'), corto: true });
    await laDio(c, beto);
    await decide('paso', beto);
    expect((await entro(beto, S('2027-01-04', '2027-01-10'))).map((r) => r[1])).toEqual([30000]);
  });

  it('lo pasado queda en la foto del periodo que lo recibió, y ahí no vuelve a salir', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await decide('paso', beto);
    const segundo = await cerrar(e, ENE2, FEB);
    expect((await periodoCerrado(db, e, segundo)).coaches.map((x) => [x.nombre, x.totalCents])).toEqual([['Beto', 30000]]);
    expect(await resumen()).toEqual([['Gaby', -25000, [`clase:${c}`, -25000]]]);
    await decide('paso', gaby, FEB);
    expect([await entro(beto, FEB1), (await entro(gaby, FEB1)).map((r) => r[1])]).toEqual([[], [-25000]]);
  });
});

describe('dejarla así', () => {
  it('no mueve dinero y tapa solo esa clase, hasta esa cantidad', async () => {
    await regla(db, 'por_alumna', 1000, { n: 2 });
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1, faltaron: 3 });
    const otra = await clase(db, st, '2027-01-05', '09:00', { vinieron: 1, faltaron: 1 });
    await cerrar(e, ENE1, EL16);
    await vinieron(c, 2);
    await decide('asi');
    expect([await difs(), (await deCoach(gaby, ENE2))!.renglones]).toEqual([[], []]);
    // Otra clase sale sola; la misma, solo lo que se pasa.
    await vinieron(otra, 2);
    expect(await resumen()).toEqual([['Gaby', 1000, [`clase:${otra}`, 1000]]]);
    await vinieron(c, 4);
    expect(await resumen()).toEqual([['Gaby', 3000, [`clase:${c}`, 2000], [`clase:${otra}`, 1000]]]);
    await vinieron(c, 1);
    await vinieron(otra, 1);
    expect(await difs()).toEqual([]);
    await laDio(c, beto);
    expect((await una(gaby)).causas.map((x) => x.cents)).toEqual([-25000]);
  });

  it('corregida de regreso después de dejarla así: no se le debe nada', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await decide('asi', gaby);
    expect((await resumen()).map(([n]) => n)).toEqual(['Beto']);
    await decide('asi', beto);
    await laDio(c, gaby);
    expect(await difs()).toEqual([]);
    await laDio(c, beto);
    expect(await difs()).toEqual([]);
  });

  it('sin tarifa: no se puede pasar; dejada así, se calla hasta que se le escribe una', async () => {
    const ceci = await otraCoach(db, 'Ceci');
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, ceci);
    await expect(decide('paso', ceci)).rejects.toMatchObject(codigo('SIN_TARIFA'));
    expect(await filas()).toEqual([]);
    const lote = await decide('asi', ceci);
    expect((await filas()).map((f) => [f.cents, f.sinTarifa, f.dia])).toEqual([[0, true, null]]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.dejar_diferencia', 'Dejó así la diferencia de Ceci del 1 al 15 de enero, $0 y una clase sin tarifa: «La clase del lunes 4, 9:00 AM quedó a tu nombre»']);
    expect((await resumen()).map(([n]) => n)).toEqual(['Gaby']);
    await regresarLote(db, e, lote, EL20);
    expect((await una(ceci)).sinTarifa).toBe(true);
    await decide('asi', ceci);
    await tarifa(db, ceci, 20000, '2027-01-01', { hasta: '2027-01-15' });
    expect((await una(ceci)).cents).toBe(20000);
    await decide('paso', ceci);
    expect((await entro(ceci)).map((r) => r[1])).toEqual([20000]);
  });
});

describe('no pagarla', () => {
  const vaciaDe = async (dia = '2027-01-05', hora = '08:00') => clase(db, st, dia, hora, { faltaron: 1 });

  it('la clase queda en $0, sin bonos ni contar, y su coach la ve con el motivo; lo demás de ella sigue por decidir', async () => {
    await regla(db, 'cubrio', 4000);
    await regla(db, 'n_clases', 7000, { n: 2, por: 'quincena', desde: null });
    await regla(db, 'vinieron', 1000, { n: 2 });
    const suya = await clase(db, st, '2027-01-06', '08:00', { coachId: beto, vinieron: 1, faltaron: 1 });
    const c = await vaciaDe();
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await vinieron(suya, 2);
    expect((await una(beto)).causas.map((x) => [x.clave, x.cents, x.puedeNoPagarse])).toEqual([[`clase:${c}`, 34000, true], [`clase:${suya}`, 1000, false], ['n_clases', 7000, false]]);
    const lote = await noPagar(c);
    expect((await una(beto)).causas.map((x) => [x.clave, x.cents])).toEqual([[`clase:${suya}`, 1000]]);
    expect((await db.select().from(nominaClase)).map((d) => [d.claseId, d.coachId, d.tipo, d.estado, d.pagar, d.motivo, d.por])).toEqual([[c, beto, 'pago', 'vacia', false, 'No abrió', 'Ana']]);
    expect(await entro(beto)).toEqual([['no_pagada', 0, 'La clase del martes 5, 8:00 AM', 'No abrió']]);
    expect((await deCoach(beto, ENE2))!.totalCents).toBe(0);
    expect(await yaDecididas(db, e, cierreId)).toEqual([
      { lote, coachId: beto, que: 'no_pagada', cents: 0, causas: ['La clase del martes 5, 8:00 AM'], por: 'Ana', cuando: EL20.toISOString(), motivo: 'No abrió', seRegresa: true },
    ]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.no_pagarla', 'Decidió no pagarle a Beto la clase del 5 ene a las 8:00 AM, en la que no vino nadie, del periodo cerrado del 1 al 15 de enero: «No abrió»']);
    await decide('paso', beto);
    await decide('paso', gaby);
    await cuadra(cierreId);
    expect((await deCoach(beto, ENE2))!.totalCents).toBe(1000);
  });

  it('se regresa antes y después de cerrar el periodo que la recibió: vuelve a salir, y esa foto no cambia', async () => {
    const c = await vaciaDe();
    await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await decide('asi', gaby);
    const [sin, con] = [[], [['Beto', 30000, [`clase:${c}`, 30000]]]];
    const primero = await noPagar(c);
    expect(await resumen()).toEqual(sin);
    // La de un periodo cerrado se regresa con su lote, no desde la clase.
    const [{ id: vio }] = await db.select().from(nominaClase);
    await expect(regresarClase(db, e, { claseId: c, vio }, EL20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await regresarLote(db, e, primero, EL20);
    expect([await resumen(), await entro(beto), await db.select().from(nominaClase)]).toEqual([con, [], []]);
    expect((await bitacora()).at(-1)).toEqual(['nomina.regresar_diferencia', 'Regresó a «Por decidir» la diferencia de Beto del 1 al 15 de enero, $0: «La clase del martes 5, 8:00 AM». Ana había decidido no pagarla («No abrió»)']);
    const segundo = await noPagar(c);
    const ene2 = await cerrar(e, ENE2, FEB);
    const foto = await periodoCerrado(db, e, ene2);
    expect(foto.coaches.flatMap((x) => x.renglones.map((r) => [x.nombre, r.tipo, r.cents]))).toEqual([['Beto', 'no_pagada', 0]]);
    await regresarLote(db, e, segundo, FEB);
    expect([await resumen(), await periodoCerrado(db, e, ene2)]).toEqual([con, foto]);
    await decide('paso', beto, FEB);
    expect((await entro(beto, FEB1)).map((r) => r[1])).toEqual([30000]);
  });

  it('si después cambia su lista, la decisión se anula: ya no sale en lo abierto ni en lo decidido, y la diferencia vuelve; de regreso, también', async () => {
    const c = await vaciaDe();
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await decide('asi', gaby);
    await noPagar(c);
    await vinieron(c, 1);
    expect([await entro(beto), (await yaDecididas(db, e, cierreId)).map((x) => x.que)]).toEqual([[], ['asi']]);
    expect((await una(beto)).causas).toMatchObject([{ cents: 30000, puedeNoPagarse: false }]);
    await vinieron(c, 0);
    expect((await una(beto)).causas).toMatchObject([{ cents: 30000, puedeNoPagarse: true }]);
    await noPagar(c, beto, { motivo: 'Otra vez' });
    expect([await difs(), (await entro(beto)).map((r) => r[3])]).toEqual([[], ['Otra vez']]);
  });

  it('dos clases a la vez, una dejada así y otra por decidir', async () => {
    const [a, b] = [await vaciaDe('2027-01-05'), await vaciaDe('2027-01-06')];
    await cerrar(e, ENE1, EL16);
    await laDio(a, beto);
    await decide('asi', beto);
    await laDio(b, beto);
    expect((await una(beto)).causas.map((x) => [x.clave, x.cents])).toEqual([[`clase:${b}`, 30000]]);
    await expect(noPagar(a)).rejects.toMatchObject(codigo('CAMBIO'));
    await noPagar(b);
    expect((await resumen()).map(([n]) => n)).toEqual(['Gaby']);
  });

  it('se niega si está en su foto, si vino alguien, si es de otra, si ya se decidió o sin motivo', async () => {
    const [suya, c, conGente, deOtra] = [await clase(db, st, '2027-01-04', '08:00', { coachId: beto }), await vaciaDe(), await clase(db, st, '2027-01-06', '08:00', { vinieron: 1 }), await vaciaDe('2027-01-07')];
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await laDio(conGente, beto);
    const no = (claseId: string, x: Parameters<typeof noPagar>[2] = {}) => noPagar(claseId, beto, { cierreId, ...x });
    await expect(no(suya)).rejects.toMatchObject(codigo('YA_EN_LA_FOTO'));
    await expect(no(conGente)).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(no(deOtra)).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(no(c, { motivo: '  ' })).rejects.toMatchObject(codigo('FALTA_MOTIVO'));
    await expect(no(c, { motivo: 'a'.repeat(141) })).rejects.toMatchObject(codigo('DATOS'));
    await expect(no(c, { cierreId: randomUUID() })).rejects.toMatchObject(codigo('NO_EXISTE'));
    await expect(no(c, { e: await quienCobra(db, 'ver') })).rejects.toBeInstanceOf(UserFacingError);
    expect([await filas(), await db.select().from(nominaClase)]).toEqual([[], []]);
    await decide('paso', beto);
    await expect(no(c)).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await db.select().from(nominaClase)).toEqual([]);
  });

  it('ni una de su foto que se le fue y volvió vacía, ni una a la que ya se le pasó algo', async () => {
    await regla(db, 'cubrio', 4000);
    const [suya, c] = [await vaciaDe('2027-01-04'), await vaciaDe()];
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(suya, beto);
    await laDio(c, beto);
    await decide('paso', gaby);
    await decide('paso', beto);
    await laDio(suya, gaby);
    await quitarSuplencia(db, e, seVio(beto, c), EL20);
    expect((await difs()).flatMap((d) => d.causas.map((x) => [d.nombre, x.clave, x.cents, x.puedeNoPagarse]))).toEqual([
      ['Beto', `clase:${suya}`, -34000, false], ['Beto', `clase:${c}`, -4000, false], ['Gaby', `clase:${suya}`, 25000, false],
    ]);
    await expect(noPagar(c)).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(noPagar(suya, gaby)).rejects.toMatchObject(codigo('YA_EN_LA_FOTO'));
    await decide('paso', beto);
    await decide('paso', gaby);
    await cuadra(cierreId);
  });

  it('sin tarifa también se puede, y un doble toque guarda una sola', async () => {
    const ceci = await otraCoach(db, 'Ceci');
    const c = await vaciaDe();
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, ceci);
    expect((await una(ceci)).causas).toMatchObject([{ sinTarifa: true, puedeNoPagarse: true }]);
    const lote = await noPagar(c, ceci);
    await noPagar(c, ceci, { lote, cierreId });
    expect([(await filas()).length, (await resumen()).map(([n]) => n), (await bitacora()).filter(([a]) => a === 'nomina.no_pagarla').length]).toEqual([1, ['Gaby'], 1]);
    await expect(noPagar(randomUUID(), ceci, { lote, cierreId })).rejects.toMatchObject(codigo('CAMBIO'));
  });

  it('otra persona le puso una corrección por esa clase mientras la veía: no se guarda, que no se le quite dos veces', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00');
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    const id = randomUUID();
    await ponerCorreccion(db, e, { id, cierreId, coachId: beto, cents: -30000, motivo: 'No abrió', entraA: ENE2, ...(await seVe(cierreId, beto)) }, EL20);
    await expect(noPagar(c, beto, { vioCorrecciones: [] })).rejects.toMatchObject(codigo('CAMBIO'));
    expect([await filas(), await db.select().from(nominaClase)]).toEqual([[], []]);
    const lote = await noPagar(c, beto, { vioCorrecciones: [id] });
    await noPagar(c, beto, { lote, cierreId, vioCorrecciones: [] });
    expect(await filas()).toHaveLength(1);
    await expect(noPagar(c, beto, { cierreId, vioCorrecciones: 'x' as unknown as string[] })).rejects.toMatchObject(codigo('DATOS'));
  });
});

describe('regresarla a «Por decidir»', () => {
  it('la pasada, mientras siga abierto lo que la recibió; la dejada así, siempre', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    const antes = await difs();
    const [paso, asi] = [await decide('paso', beto), await decide('asi', gaby)];
    await regresarLote(db, e, paso, EL20);
    await regresarLote(db, e, asi, EL20);
    expect([await difs(), await entro(beto), await filas()]).toEqual([antes, [], []]);
    expect((await bitacora()).slice(-2).map((r) => r[1])).toEqual([
      'Regresó a «Por decidir» la diferencia de Beto del 1 al 15 de enero, $300: «La clase del lunes 4, 9:00 AM quedó a tu nombre». Ana la había pasado',
      'Regresó a «Por decidir» la diferencia de Gaby del 1 al 15 de enero, −$250: «La clase del lunes 4, 9:00 AM ya no está a tu nombre». Ana la había dejado así',
    ]);
    // Otra vez, nada.
    await regresarLote(db, e, paso, EL20);
    expect((await bitacora()).filter(([a]) => a === 'nomina.regresar_diferencia')).toHaveLength(2);
    const [paso2, asi2] = [await decide('paso', beto), await decide('asi', gaby)];
    const deLotes = async () => new Map((await yaDecididas(db, e, cierreId)).map((x) => [x.lote, [x.que, x.cents, x.seRegresa]]));
    expect(await deLotes()).toEqual(new Map([[paso2, ['paso', 30000, true]], [asi2, ['asi', -25000, true]]]));
    await cerrar(e, ENE2, FEB);
    expect(await deLotes()).toEqual(new Map([[paso2, ['paso', 30000, false]], [asi2, ['asi', -25000, true]]]));
    await expect(regresarLote(db, e, paso2, FEB)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    expect(await filas()).toHaveLength(2);
    await regresarLote(db, e, asi2, FEB);
    expect(await resumen()).toEqual([['Gaby', -25000, [`clase:${c}`, -25000]]]);
  });
});

describe('la seña de suplencia, después de pasarla', () => {
  it('al quitarla sale al revés lo justo, el bono de «cubrió»; al volver a ponerla, nada; y foto y pasado siguen cuadrando', async () => {
    await regla(db, 'cubrio', 4000);
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    await decide('paso', gaby);
    await decide('paso', beto);
    await quitarSuplencia(db, e, seVio(beto, c), EL20);
    expect((await difs()).map((d) => [d.nombre, d.causas.map((x) => [x.clave, x.cents, x.causa])])).toEqual([['Beto', [[`clase:${c}`, -4000, 'La clase del lunes 4, 9:00 AM ahora vale menos']]]]);
    await volverSuplencia(db, e, seVio(beto, c), EL20);
    expect(await difs()).toEqual([]);
    await quitarSuplencia(db, e, seVio(beto, c), EL20);
    await decide('paso', beto);
    expect([await difs(), (await deCoach(beto, ENE2))!.totalCents]).toEqual([[], 30000]);
    await cuadra(cierreId);
  });

  it('también con el periodo que la recibió ya cerrado, donde la diferencia ya no se puede regresar: entra al siguiente', async () => {
    await regla(db, 'cubrio', 4000);
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    const [lote] = [await decide('paso', beto), await decide('asi', gaby)];
    await cerrar(e, ENE2, FEB);
    await expect(regresarLote(db, e, lote, FEB)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await quitarSuplencia(db, e, seVio(beto, c), FEB);
    await decide('paso', beto, FEB);
    expect([await difs(), (await entro(beto, FEB1)).map((r) => r[1])]).toEqual([[], [-4000]]);
  });
});

describe('lo que se rechaza', () => {
  it('cambió mientras se veía: otra cantidad, otra causa, ya decidida o ninguna', async () => {
    await regla(db, 'por_alumna', 1000, { n: 2 });
    const [a, b] = [await clase(db, st, '2027-01-04', '09:00', { vinieron: 1, faltaron: 2 }), await clase(db, st, '2027-01-05', '09:00', { vinieron: 3 })];
    const cierreId = await cerrar(e, ENE1, EL16);
    const pide = (vio: Record<string, number>, x: { pasaA?: PeriodoN } = {}) => decidir(db, e, { lote: randomUUID(), cierreId, coachId: gaby, que: 'paso', pasaA: ENE2, vio, vioCorrecciones: [], ...x }, EL20);
    await expect(pide({})).rejects.toMatchObject(codigo('CAMBIO'));
    await vinieron(a, 2);
    await expect(pide({ [`clase:${a}`]: 2000 })).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(pide({ [`clase:${b}`]: 1000 })).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(pide({ [`clase:${a}`]: 1000, [`clase:${b}`]: 0 })).rejects.toMatchObject(codigo('CAMBIO'));
    const visto = vioDe(await una(gaby));
    // Mientras, otra lista: la suma cambia, y luego la suma es la misma con otra causa.
    await vinieron(b, 2);
    await expect(pide(visto)).rejects.toMatchObject(codigo('CAMBIO'));
    await vinieron(b, 3);
    await pide(visto);
    await expect(pide(visto)).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await filas()).toHaveLength(1);
  });

  it('se dijo que pasaba a un periodo, y mientras se cerró: no entra a otro sin decirlo; dejarla así no pasa a ninguno', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    const d = await una(gaby);
    expect(d.pasaA).toEqual(ENE2);
    await cerrar(e, ENE2, FEB);
    const i = { lote: randomUUID(), cierreId, coachId: gaby, vio: vioDe(d), vioCorrecciones: [] };
    for (const pasaA of [ENE2, { ...FEB1, cada: 'semana' as const }, { ...FEB1, hasta: '2027-02-07' }]) await expect(decidir(db, e, { ...i, que: 'paso', pasaA }, FEB)).rejects.toMatchObject(codigo('CAMBIO'));
    expect(await filas()).toEqual([]);
    await decidir(db, e, { ...i, que: 'paso', pasaA: FEB1 }, FEB);
    // El mismo envío, con lo que se veía antes: ya está guardado.
    await decidir(db, e, { ...i, que: 'paso', pasaA: ENE2 }, FEB);
    expect((await filas()).map((f) => f.dia)).toEqual(['2027-02-01']);
    await regresarLote(db, e, i.lote, FEB);
    await decidir(db, e, { ...i, que: 'asi' }, FEB);
    expect((await filas()).map((f) => [f.que, f.dia])).toEqual([['asi', null]]);
  });

  it('el mismo envío otra vez no hace nada; con otra cosa, cambió', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    const d = await una(gaby);
    const i = { lote: randomUUID(), cierreId: d.cierreId, coachId: gaby, que: 'paso' as const, pasaA: d.pasaA, vio: vioDe(d), vioCorrecciones: [] };
    await decidir(db, e, i, EL20);
    await decidir(db, e, i, EL20);
    expect([(await filas()).length, (await bitacora()).filter(([a]) => a === 'nomina.pasar_diferencia').length]).toEqual([1, 1]);
    await expect(decidir(db, e, { ...i, que: 'asi' }, EL20)).rejects.toMatchObject(codigo('CAMBIO'));
    await expect(decidir(db, e, { ...i, coachId: beto }, EL20)).rejects.toMatchObject(codigo('CAMBIO'));
  });

  it('sin permiso, sin empezar, un cierre que no existe o que no es del calendario de esa coach, y datos malos', async () => {
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    const cierreId = await cerrar(e, ENE1, EL16);
    await laDio(c, beto);
    const i = { lote: randomUUID(), cierreId, coachId: gaby, que: 'paso' as const, pasaA: ENE2, vio: vioDe(await una(gaby)), vioCorrecciones: [] };
    const [ve, nada] = [await quienCobra(db, 'ver'), await quienCobra(db, 'nada')];
    await expect(decidir(db, ve, i, EL20)).rejects.toBeInstanceOf(UserFacingError);
    await expect(regresarLote(db, ve, i.lote, EL20)).rejects.toBeInstanceOf(UserFacingError);
    await expect(yaDecididas(db, nada, cierreId)).rejects.toBeInstanceOf(UserFacingError);
    expect(await yaDecididas(db, ve, cierreId)).toEqual([]);
    const ceci = await otraCoach(db, 'Ceci');
    await db.insert(nominaFrecuencia).values({ coachId: ceci, cada: 'semana', por: 'Ana', porId: 'prueba', createdAt: EL16 });
    for (const [x, que] of [
      [{ cierreId: randomUUID() }, 'NO_EXISTE'], [{ coachId: ceci }, 'DATOS'], [{ coachId: randomUUID() }, 'DATOS'], [{ lote: 'x' }, 'DATOS'],
      [{ que: 'no_pagada' as 'paso' }, 'DATOS'], [{ vio: null as unknown as Record<string, number> }, 'DATOS'], [{ pasaA: undefined as unknown as PeriodoN }, 'DATOS'],
    ] as const) await expect(decidir(db, e, { ...i, ...x }, EL20)).rejects.toMatchObject(codigo(que));
    await expect(yaDecididas(db, e, randomUUID())).rejects.toMatchObject(codigo('NO_EXISTE'));
    await expect(regresarLote(db, e, 'x', EL20)).rejects.toMatchObject(codigo('DATOS'));
    expect(await filas()).toEqual([]);
  });

  it('con sueldo y sin tarifa, una clase que gana sale solo por sus bonos', async () => {
    const ceci = await otraCoach(db, 'Ceci');
    await sueldo(db, ceci, 100000);
    await regla(db, 'cubrio', 4000);
    const c = await clase(db, st, '2027-01-04', '09:00', { vinieron: 1 });
    await cerrar(e, ENE1, EL16);
    await laDio(c, ceci);
    await decide('paso', ceci);
    expect((await entro(ceci)).map((r) => r[1])).toEqual([4000]);
  });
});
