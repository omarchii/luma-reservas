import { randomUUID } from 'node:crypto';
import { eq, isNotNull } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { classSession, nominaBono, nominaCierre, nominaCorreccion, nominaDiferencia, teamMember } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { cambiarFrecuencia, empezar, inicioSugerido, moverInicio, ponerAjuste, verAjuste, verCambio } from '@/lib/nomina/ajustes';
import { ponerBono } from '@/lib/nomina/bonos';
import { type AlCerrar, cerrarPeriodo } from '@/lib/nomina/cerrar';
import { decidirClase } from '@/lib/nomina/clases';
import { ponerCorreccion, quitarCorreccion, verCorreccion } from '@/lib/nomina/correcciones';
import { decidir, diferencias, noPagarla, regresarLote } from '@/lib/nomina/diferencias';
import type { CodigoNomina } from '@/lib/nomina/errores';
import { cuentaDePeriodo, leerBase, periodoCerrado, periodosAbiertos } from '@/lib/nomina/leer';
import { corregirPagada, faltaPagar, marcarPagada, marcarTodas, quitarPagada } from '@/lib/nomina/pago';
import { type ReglaNueva, ponerRegla, terminarRegla } from '@/lib/nomina/reglas-guardar';
import { escribirSueldoDePeriodo, ponerSueldo } from '@/lib/nomina/sueldos';
import { ponerTarifa, quitarTarifa, sugerirTarifa, verTarifa } from '@/lib/nomina/tarifas';
import type { Cada, PeriodoN, Regla } from '@/lib/nomina/tipos';
import { at, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { clase, otraCoach, quienCobra } from './helpers/nomina';
import { lasDe } from './helpers/nomina-cerrado';

/*
 * Historias de un estudio para romper el pago a coaches (spec 4c §3 a §8, §16 y §17). Cada una encadena las funciones de
 * verdad, de «Empezar» a «Pagada», y sus cantidades salen de la spec, hechas a mano: el porqué va en la primera línea.
 * Enero de 2027: el 1 es viernes; lunes 4, 11, 18 y 25; sábados 2, 9, 16, 23 y 30.
 */

const Q = (desde: string, hasta: string, corto = false): PeriodoN => ({ desde, hasta, cada: 'quincena', corto });
const S = (desde: string, hasta: string, corto = false): PeriodoN => ({ desde, hasta, cada: 'semana', corto });
const ENE1 = Q('2027-01-01', '2027-01-15');
const ENE2 = Q('2027-01-16', '2027-01-31');
const FEB1 = Q('2027-02-01', '2027-02-15');
const el = (dia: string, hora = '10:00') => at(dia, hora);
const EL2 = el('2027-01-02');
const codigo = (c: CodigoNomina) => ({ name: 'NominaError', codigo: c });

let db: Db;
let st: Studio;
let e: Equipo;
let gaby: string;
beforeEach(async () => {
  db = await createTestDb();
  st = await makeStudio(db);
  gaby = st.coachId;
  e = await quienCobra(db);
});
const { vinieron, laDio } = lasDe(() => db);

const empieza = (cada: Cada = 'quincena', inicio = '2027-01-01', now = EL2) => empezar(db, e, { inicio, cada }, now);
const tarifa = (coachId: string, cents: number | null, desde = '2027-01-01', now = EL2) => ponerTarifa(db, e, { coachId, cents, desde }, now);
const regla = (condicion: Regla['condicion'], cents: number, x: Partial<ReglaNueva> = {}, now = EL2) =>
  ponerRegla(db, e, { condicion, cents, n: null, por: null, dias: [], horas: [], coachIds: [], desde: '2027-01-01', ...x }, now);
const bono = (coachId: string, periodo: PeriodoN, cents: number, now: Date, id = randomUUID()) => ponerBono(db, e, { id, coachId, periodo, cents, motivo: 'Apoyo' }, now);
const sale = (coachId: string, dia: string, hora: string) => db.update(teamMember).set({ removedAt: at(dia, hora), updatedAt: at(dia, hora) }).where(eq(teamMember.id, coachId));
const vuelve = (coachId: string, dia: string, hora: string) => db.update(teamMember).set({ removedAt: null, updatedAt: at(dia, hora) }).where(eq(teamMember.id, coachId));

const cuenta = async (p: PeriodoN) => cuentaDePeriodo(db, await leerBase(db), p, el(p.hasta, '23:00'));
const de = async (coachId: string, p: PeriodoN) => (await cuenta(p)).coaches.find((c) => c.coachId === coachId);
const total = async (coachId: string, p: PeriodoN) => (await de(coachId, p))?.totalCents ?? null;
const frenosDe = async (coachId: string, p: PeriodoN) => (await de(coachId, p))?.frenos.map((f) => f.tipo) ?? null;
/** Cierra con lo que se ve en ese momento. */
const cerrar = async (p: PeriodoN, now: Date, id = randomUUID()): Promise<AlCerrar> => {
  const { coaches } = await cuenta(p);
  return cerrarPeriodo(db, e, { id, periodo: p, vio: Object.fromEntries(coaches.map((c) => [c.coachId, c.totalCents])) }, now);
};
const cerrado = async (p: PeriodoN, now: Date): Promise<{ cierreId: string; totalCents: number }> => {
  const r = await cerrar(p, now);
  if (r.estado !== 'cerrado') throw new Error(`No se cerró: ${JSON.stringify(r)}`);
  return r;
};
const frenado = async (p: PeriodoN, now: Date) => {
  const r = await cerrar(p, now);
  return r.estado === 'frenado' ? r.frenos : r;
};
/** La foto: cuánto quedó de cada coach. */
const foto = async (cierreId: string) => Object.fromEntries((await periodoCerrado(db, e, cierreId)).coaches.map((c) => [c.nombre, c.totalCents]));
const suFila = async (cierreId: string, nombre: string) => (await periodoCerrado(db, e, cierreId)).coaches.find((c) => c.nombre === nombre)!.cierreCoachId;
const difs = async () => diferencias(db, await leerBase(db), el('2027-03-01'));
/** Lo que falta por decidir: coach, primer día del periodo cerrado y cuánto, por nombre. */
const porDecidir = async () => (await difs()).map((d): [string, string, number] => [d.nombre, d.periodo.desde, d.cents]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
const decide = async (que: 'paso' | 'asi', coachId: string, now: Date, lote = randomUUID()): Promise<string> => {
  const d = (await difs()).find((x) => x.coachId === coachId);
  if (!d) throw new Error('No hay diferencia de esa coach');
  const visto = { lote, cierreId: d.cierreId, coachId, vio: Object.fromEntries(d.causas.map((c) => [c.clave, c.cents])), vioCorrecciones: d.correcciones };
  await decidir(db, e, que === 'paso' ? { ...visto, que, pasaA: d.pasaA } : { ...visto, que }, now);
  return lote;
};
/** La corrección a mano, con lo que se ve en ese momento de la diferencia y de las correcciones de ese periodo. */
const corrige = async (cierreId: string, coachId: string, cents: number, motivo: string, now: Date, id = randomUUID()): Promise<string> => {
  const { diferencia, correcciones, entraA } = await verCorreccion(db, e, { cierreId, coachId, cents }, now);
  const vio = Object.fromEntries((diferencia?.causas ?? []).map((c) => [c.clave, c.cents]));
  await ponerCorreccion(db, e, { id, cierreId, coachId, cents, motivo, entraA, vio, vioCorrecciones: correcciones }, now);
  return id;
};
const noPaga = async (cierreId: string, coachId: string, claseId: string, now: Date, lote = randomUUID()): Promise<string> => {
  const d = (await difs()).find((x) => x.coachId === coachId && x.cierreId === cierreId);
  await noPagarla(db, e, { lote, cierreId, coachId, claseId, motivo: 'No abrió el estudio', vioCorrecciones: d?.correcciones ?? [] }, now);
  return lote;
};
/** El cambio de periodo desde el siguiente, con el día que la pantalla dijo. */
const cambia = async (coachId: string | null, cada: Cada | 'la_de_todas', now: Date) => {
  const { desde } = await verCambio(db, e, { coachId, cada }, now);
  return cambiarFrecuencia(db, e, { coachId, cada, desde: 'siguiente', vioDesde: desde }, now);
};
const cierres = () => db.select().from(nominaCierre);
const cancelar = (claseId: string, cuando: Date) => db.update(classSession).set({ status: 'cancelada', cancelledAt: cuando, cancelOrigen: 'clase' }).where(eq(classSession.id, claseId));
const reabrir = (claseId: string, cerradaAt: Date) => db.update(classSession).set({ status: 'programada', cancelledAt: null, closedAt: cerradaAt, cupo: 5 }).where(eq(classSession.id, claseId));

describe('de «Empezar» a «Pagada»', () => {
  it('el ejemplo de la spec con las funciones de verdad, y el pago repartido', async () => {
    // §5.5: 300 + 390 + 270 + 0 + 330 + 200 + 100 = $1,590. §7: el reparto suma exactamente el total.
    await empieza();
    const renata = await otraCoach(db, 'Renata');
    await tarifa(gaby, 25000);
    await tarifa(gaby, 27000, '2027-01-09');
    await tarifa(renata, 30000);
    await regla('vinieron', 5000, { n: 4 });
    await regla('vinieron', 8000, { n: 5 });
    await regla('dia_hora', 4000, { dias: [5] });
    await regla('cubrio', 6000);
    await regla('n_clases', 20000, { n: 4, por: 'quincena' });
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 4 });
    await clase(db, st, '2027-01-09', '08:00', { vinieron: 5 });
    await clase(db, st, '2027-01-12', '09:00');
    await clase(db, st, '2027-01-12', '10:00', { queda: 'cancelada' });
    await clase(db, st, '2027-01-13', '18:00', { titularId: renata, vinieron: 3 });
    await bono(gaby, ENE1, 10000, el('2027-01-14'));
    expect(await de(gaby, ENE1)).toMatchObject({ totalCents: 159000, clasesCents: 106000, reglasCents: 43000, bonosCents: 10000, clases: 4, suplencias: 1 });

    const { cierreId, totalCents } = await cerrado(ENE1, el('2027-01-16', '00:05'));
    expect(totalCents).toBe(159000);
    expect(await foto(cierreId)).toEqual({ Gaby: 159000 });
    const cierreCoachId = await suFila(cierreId, 'Gaby');
    const pago = (efectivo: number) => ({ envio: randomUUID(), cierreCoachId, fecha: '2027-01-16', nota: null, como: { reparto: [{ forma: 'transferencia' as const, cents: 100000 }, { forma: 'efectivo' as const, cents: efectivo }] as [{ forma: 'transferencia'; cents: number }, { forma: 'efectivo'; cents: number }] } });
    await expect(marcarPagada(db, e, pago(59001), el('2027-01-16'))).rejects.toMatchObject(codigo('NO_SUMA'));
    await marcarPagada(db, e, pago(59000), el('2027-01-16'));
    expect(await faltaPagar(db, e)).toEqual([]);
  });

  it('se empezó sin tarifas: el cierre se frena, la tarifa sale desde el primer día sin cerrar y la de quien tiene sueldo, desde hoy', async () => {
    // §4.1 y §4.2: «Empezar» no pide tarifas y «Sin tarifa» frena; a quien no tiene nada, el primer día sin cerrar; con sueldo y sin tarifa, sin monto (§16.25).
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    await ponerSueldo(db, e, { coachId: mora, cada: 'quincena', cents: 400000, desde: '2027-01-01' }, EL2);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 3 });
    await clase(db, st, '2027-01-12', '08:00', { vinieron: 2 });
    await clase(db, st, '2027-01-06', '08:00', { coachId: mora, vinieron: 3 });
    const el16 = el('2027-01-16');
    expect(await frenado(ENE1, el16)).toEqual([{ tipo: 'sin_tarifa', coachId: gaby }]);
    expect(await sugerirTarifa(db, e, { coachId: gaby }, el16)).toBe('2027-01-01');
    expect(await sugerirTarifa(db, e, { coachId: mora }, el16)).toBe('2027-01-16');
    await tarifa(gaby, 25000, '2027-01-01', el16);
    const { cierreId, totalCents } = await cerrado(ENE1, el16);
    expect(totalCents).toBe(450000);
    expect(await foto(cierreId)).toEqual({ Gaby: 50000, Mora: 400000 });
  });

  it('febrero: la quincena acaba el 28, y a la medianoche de Cancún ya se cierra', async () => {
    // §4.2 y §7.1: del 16 al último día del mes; el último día no ha terminado hasta las 12:00 AM. §5.4: el bono de después queda en el último día.
    expect(inicioSugerido('quincena', '2027-02-20')).toBe('2027-02-16');
    const el20 = el('2027-02-20');
    await empieza('quincena', '2027-02-16', el20);
    await tarifa(gaby, 25000, '2027-02-16', el20);
    await regla('dia_hora', 4000, { dias: [5], desde: '2027-02-16' }, el20);
    await clase(db, st, '2027-02-27', '08:00', { vinieron: 2 });
    await clase(db, st, '2027-02-28', '20:00', { vinieron: 1 });
    const FEB2 = Q('2027-02-16', '2027-02-28');
    await bono(gaby, FEB2, 10000, at('2027-02-28', '23:59'));
    expect(await frenado(FEB2, at('2027-02-28', '23:59'))).toEqual([{ tipo: 'no_termina', hasta: '2027-02-28' }]);
    await bono(gaby, FEB2, 5000, at('2027-03-01', '00:01'));
    expect((await db.select().from(nominaBono)).map((b) => b.dia)).toEqual(['2027-02-28', '2027-02-28']);
    // 250 + 40 del sábado, 250 del domingo y los dos bonos.
    expect((await cerrado(FEB2, at('2027-03-01', '00:02'))).totalCents).toBe(69000);
    expect((await periodosAbiertos(db, e, at('2027-03-01', '00:03'))).map((x) => x.periodo)).toEqual([Q('2027-03-01', '2027-03-15')]);
  });

  it('una semana que cruza de año, con sueldo por semana y el bono por dos clases', async () => {
    // §4.2: de lunes a domingo, del 28 de diciembre al 3 de enero. 1,500 de sueldo + 2 clases de 200 + 100 del bono.
    const el29 = el('2026-12-29');
    await empieza('semana', '2026-12-28', el29);
    await ponerSueldo(db, e, { coachId: gaby, cada: 'semana', cents: 150000, desde: '2026-12-28' }, el29);
    await tarifa(gaby, 20000, '2026-12-28', el29);
    await regla('n_clases', 10000, { n: 2, por: 'semana', desde: '2026-12-28' }, el29);
    await clase(db, st, '2026-12-30', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-02', '08:00', { vinieron: 1 });
    const SEM = S('2026-12-28', '2027-01-03');
    expect(await frenado(SEM, at('2027-01-03', '23:59'))).toEqual([{ tipo: 'no_termina', hasta: '2027-01-03' }]);
    expect((await cerrado(SEM, at('2027-01-04', '00:00'))).totalCents).toBe(200000);
  });

  it('dobles toques en todo el camino: un cierre, un bono, una diferencia pasada, una corrección y un pago', async () => {
    // §5.4, §7 y §8: el mismo envío guarda una sola vez y sale como guardado.
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    await tarifa(gaby, 25000);
    await tarifa(mora, 30000);
    const c5 = await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    const envio = randomUUID();
    const el16 = el('2027-01-16');
    expect([await cerrar(ENE1, el16, envio), await cerrar(ENE1, el16, envio)]).toEqual(Array(2).fill({ estado: 'cerrado', cierreId: envio, totalCents: 25000 }));
    const idBono = randomUUID();
    await bono(gaby, ENE2, 10000, el('2027-01-17'), idBono);
    await bono(gaby, ENE2, 10000, el('2027-01-17'), idBono);
    await laDio(c5, mora);
    const lote = await decide('paso', mora, el('2027-01-18'));
    const [d] = await db.select().from(nominaDiferencia).where(eq(nominaDiferencia.lote, lote));
    await decidir(db, e, { lote, cierreId: envio, coachId: mora, que: 'paso', pasaA: ENE2, vio: { [d.clave]: 30000 }, vioCorrecciones: [] }, el('2027-01-18'));
    const correccion = { id: randomUUID(), cierreId: envio, coachId: gaby, cents: -5000, motivo: 'Se le pagó de más', entraA: ENE2, vio: { [d.clave]: -25000 }, vioCorrecciones: [] };
    await ponerCorreccion(db, e, correccion, el('2027-01-18'));
    await ponerCorreccion(db, e, correccion, el('2027-01-18'));
    const pago = { envio: randomUUID(), cierreCoachId: await suFila(envio, 'Gaby'), fecha: '2027-01-16', como: null, nota: null };
    await marcarPagada(db, e, pago, el16);
    await marcarPagada(db, e, pago, el16);
    expect([(await cierres()).length, (await db.select().from(nominaBono)).length, (await db.select().from(nominaDiferencia)).length, (await db.select().from(nominaCorreccion)).length]).toEqual([1, 1, 1, 1]);
    // Gaby: el bono menos la corrección; lo de la clase que ya no es suya sigue por decidir. Mora: la clase, a su tarifa.
    expect([await total(gaby, ENE2), await total(mora, ENE2), await porDecidir()]).toEqual([5000, 30000, [['Gaby', '2027-01-01', -25000]]]);
  });
});

describe('semana y quincena mezcladas', () => {
  it('cada bono por número de clases a su frecuencia, y lo de una coach se cierra en su orden', async () => {
    // §5.1: «Dio N clases o más» solo a las coaches con ese periodo. §7.2: primero el periodo anterior con algo.
    await empieza();
    const itzel = await otraCoach(db, 'Itzel');
    await cambiarFrecuencia(db, e, { coachId: itzel, cada: 'semana', desde: 'inicio' }, EL2);
    await tarifa(gaby, 25000);
    await tarifa(itzel, 20000);
    await regla('n_clases', 10000, { n: 2, por: 'semana' });
    await regla('n_clases', 30000, { n: 3, por: 'quincena' });
    for (const dia of ['2027-01-02', '2027-01-05', '2027-01-07', '2027-01-12']) await clase(db, st, dia, '08:00', { coachId: itzel, vinieron: 1 });
    for (const dia of ['2027-01-04', '2027-01-06', '2027-01-08']) await clase(db, st, dia, '09:00', { vinieron: 1 });
    const [S1, S2, S3] = [S('2027-01-01', '2027-01-03', true), S('2027-01-04', '2027-01-10'), S('2027-01-11', '2027-01-17')];
    expect(await frenado(S2, el('2027-01-11'))).toEqual([{ tipo: 'anterior_abierto', periodo: S1 }]);
    expect((await cerrado(S1, el('2027-01-11'))).totalCents).toBe(20000);
    // Dos clases en la semana: 400 + 100. Las tres de Gaby en esa semana no le dan el bono de la semana.
    expect(await foto((await cerrado(S2, el('2027-01-11'))).cierreId)).toEqual({ Itzel: 50000 });
    // Tres clases en la quincena: 750 + 300.
    expect(await foto((await cerrado(ENE1, el('2027-01-16'))).cierreId)).toEqual({ Gaby: 105000 });
    expect(await foto((await cerrado(S3, el('2027-01-18'))).cierreId)).toEqual({ Itzel: 20000 });
  });

  it('de quincena a semana con sueldo: el corto pide los dos pasos, y la semana completa ya no', async () => {
    // §4.2: el corto del sábado 16 al domingo 17. §4.3: primero el sueldo nuevo y después cuánto toca en el corto, solo cuando ya empezó.
    await empieza();
    await ponerSueldo(db, e, { coachId: gaby, cada: 'quincena', cents: 400000, desde: '2027-01-01' }, EL2);
    const el10 = el('2027-01-10');
    expect((await verCambio(db, e, { coachId: null, cada: 'semana' }, el10)).porEscribir.map((c) => c.nombre)).toEqual(['Gaby']);
    expect(await cambia(null, 'semana', el10)).toEqual({ desde: '2027-01-16' });
    const CORTO = S('2027-01-16', '2027-01-17', true);
    expect(await frenosDe(gaby, CORTO)).toEqual(['falta_sueldo']);
    await ponerSueldo(db, e, { coachId: gaby, cada: 'semana', cents: 180000 }, el('2027-01-12'));
    await expect(escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: CORTO, cents: 50000, motivo: null }, el('2027-01-15'))).rejects.toMatchObject(codigo('NO_HA_EMPEZADO'));
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(400000);
    expect(await frenado(CORTO, el('2027-01-18'))).toEqual([{ tipo: 'falta_cuanto', coachId: gaby }]);
    await escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: CORTO, cents: 50000, motivo: null }, el('2027-01-18'));
    expect((await cerrado(CORTO, el('2027-01-18'))).totalCents).toBe(50000);
    expect((await cerrado(S('2027-01-18', '2027-01-24'), el('2027-01-25'))).totalCents).toBe(180000);
  });

  it('el bono por dos clases en la semana cuenta solo los días del corto', async () => {
    // §5.3: en un periodo corto cuenta solo sus días. Sábado 16 y domingo 17: 250 × 2 + 100; la semana siguiente, una clase y sin bono.
    await empieza();
    await tarifa(gaby, 25000);
    const el10 = el('2027-01-10');
    await cambia(null, 'semana', el10);
    await regla('n_clases', 10000, { n: 2, por: 'semana', desde: '2027-01-16' }, el10);
    for (const dia of ['2027-01-16', '2027-01-17', '2027-01-19']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    // La quincena del 1 al 15, en la que nadie tuvo nada, se cierra con el corto, en $0 (§7).
    expect((await cerrado(S('2027-01-16', '2027-01-17', true), el('2027-01-18'))).totalCents).toBe(60000);
    expect((await cierres()).map((c) => [c.desde, c.totalCents]).sort()).toEqual([['2027-01-01', 0], ['2027-01-16', 60000]]);
    expect((await cerrado(S('2027-01-18', '2027-01-24'), el('2027-01-25'))).totalCents).toBe(25000);
  });

  it('un cierre fuera de orden: frena con los de antes que tienen algo, y los que quedaron en blanco se cierran con él', async () => {
    // §7: no deja cerrar con un periodo anterior abierto con algo; los de antes en que nadie tuvo nada, de la frecuencia que sea, se cierran con este en $0.
    await empieza();
    const itzel = await otraCoach(db, 'Itzel');
    await cambiarFrecuencia(db, e, { coachId: itzel, cada: 'semana', desde: 'inicio' }, EL2);
    await tarifa(gaby, 25000);
    await tarifa(itzel, 20000);
    await cambia(null, 'semana', el('2027-01-10'));
    await clase(db, st, '2027-01-05', '08:00', { coachId: itzel, vinieron: 1 });
    await clase(db, st, '2027-01-12', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-19', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-19', '09:00', { coachId: itzel, vinieron: 1 });
    const el25 = el('2027-01-25');
    const [S2, S4] = [S('2027-01-04', '2027-01-10'), S('2027-01-18', '2027-01-24')];
    expect(await frenado(S4, el25)).toEqual([{ tipo: 'anterior_abierto', periodo: ENE1 }, { tipo: 'anterior_abierto', periodo: S2 }]);
    expect((await cerrado(S2, el25)).totalCents).toBe(20000);
    expect((await cerrado(ENE1, el25)).totalCents).toBe(25000);
    expect((await cerrado(S4, el25)).totalCents).toBe(45000);
    // Con la semana de Itzel, su corto del 1 al 3; con la de todas, la semana del 11 al 17 de Itzel y el corto del 16 al 17 de las demás.
    const todos = await cierres();
    expect(todos.map((c) => `${c.desde} ${c.hasta} ${c.totalCents}`).sort()).toEqual([
      '2027-01-01 2027-01-03 0', '2027-01-01 2027-01-15 25000', '2027-01-04 2027-01-10 20000', '2027-01-11 2027-01-17 0', '2027-01-16 2027-01-17 0', '2027-01-18 2027-01-24 45000',
    ]);
    expect(todos.filter((c) => c.juntoCon !== null).length).toBe(3);
    expect((await periodosAbiertos(db, e, el25)).map((x) => x.periodo)).toEqual([S('2027-01-25', '2027-01-31')]);
  });

  it('la suplente de una semana que se cerró en blanco: su diferencia sale en ese cierre, con el bono de la semana', async () => {
    // §8.1: una clase que no estaba en la foto usa su tarifa de ese día, y cada bono de periodo se cuenta aparte: 200 + 100 de «una clase o más».
    await empieza();
    const itzel = await otraCoach(db, 'Itzel');
    await cambiarFrecuencia(db, e, { coachId: itzel, cada: 'semana', desde: 'inicio' }, EL2);
    await tarifa(gaby, 25000);
    await tarifa(itzel, 20000);
    await regla('n_clases', 10000, { n: 1, por: 'semana' });
    const c6 = await clase(db, st, '2027-01-06', '09:00', { vinieron: 2 });
    await clase(db, st, '2027-01-12', '09:00', { coachId: itzel, vinieron: 2 });
    expect(await foto((await cerrado(S('2027-01-11', '2027-01-17'), el('2027-01-18'))).cierreId)).toEqual({ Itzel: 30000 });
    expect((await cierres()).length).toBe(3);
    // La del miércoles 6 la dio Itzel. La quincena de Gaby sigue abierta: ahí no hay diferencia, la clase sale y ya.
    await laDio(c6, itzel);
    expect(await porDecidir()).toEqual([['Itzel', '2027-01-04', 30000]]);
    expect(await total(gaby, ENE1)).toBe(0);
    await decide('paso', itzel, el('2027-01-19'));
    const S4 = S('2027-01-18', '2027-01-24');
    expect(await total(itzel, S4)).toBe(30000);
    expect((await cerrado(S4, el('2027-01-25'))).totalCents).toBe(30000);
    expect(await porDecidir()).toEqual([]);
  });

  it('una clase va de la semana cerrada de una a la quincena abierta de otra, y regresa cuando la quincena ya cerró', async () => {
    // §8.1: solo cuenta en el periodo que a ella le tocaba ese día; si ya se había pasado, al corregir de regreso sale al revés.
    await empieza();
    const itzel = await otraCoach(db, 'Itzel');
    await cambiarFrecuencia(db, e, { coachId: itzel, cada: 'semana', desde: 'inicio' }, EL2);
    await tarifa(gaby, 25000);
    await tarifa(itzel, 20000);
    const c6 = await clase(db, st, '2027-01-06', '09:00', { coachId: itzel, vinieron: 2 });
    expect((await cerrado(S('2027-01-04', '2027-01-10'), el('2027-01-11'))).totalCents).toBe(20000);
    await laDio(c6, gaby);
    expect(await porDecidir()).toEqual([['Itzel', '2027-01-04', -20000]]);
    expect(await total(gaby, ENE1)).toBe(25000);
    await decide('paso', itzel, el('2027-01-12'));
    const S3 = S('2027-01-11', '2027-01-17');
    expect(await frenado(S3, el('2027-01-18'))).toEqual([{ tipo: 'en_contra', coachId: itzel, faltanCents: 20000 }]);
    await clase(db, st, '2027-01-14', '09:00', { coachId: itzel, vinieron: 1 });
    expect((await cerrado(S3, el('2027-01-18'))).totalCents).toBe(0);
    expect((await cerrado(ENE1, el('2027-01-18'))).totalCents).toBe(25000);
    // Sí era de Itzel. A Gaby le sobra la suya; a Itzel se le regresa lo que se le quitó.
    await laDio(c6, itzel);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -25000], ['Itzel', '2027-01-04', 20000]]);
    expect((await difs()).map((d) => [d.nombre, d.pasaA])).toEqual(expect.arrayContaining([['Gaby', ENE2], ['Itzel', S('2027-01-18', '2027-01-24')]]));
  });

  it('la que regresa de semana a quincena a media quincena: su corto y la quincena de las demás se enciman, y una clase cambia de una a otra', async () => {
    // §4.2: regresarla es otro cambio, con su corto (del 18 al 31). §6: con los dos periodos cerrados, dos diferencias; los lugares, los de la foto.
    await empieza();
    const itzel = await otraCoach(db, 'Itzel');
    await cambiarFrecuencia(db, e, { coachId: itzel, cada: 'semana', desde: 'inicio' }, EL2);
    await tarifa(gaby, 25000);
    await tarifa(itzel, 20000);
    await regla('se_lleno', 10000);
    expect(await cambia(itzel, 'la_de_todas', el('2027-01-12'))).toEqual({ desde: '2027-01-18' });
    const c20 = await clase(db, st, '2027-01-20', '09:00', { vinieron: 5 });
    await clase(db, st, '2027-01-22', '09:00', { coachId: itzel, vinieron: 1 });
    const el1 = el('2027-02-01');
    expect(await foto((await cerrado(ENE2, el1)).cierreId)).toEqual({ Gaby: 35000 });
    expect(await foto((await cerrado(Q('2027-01-18', '2027-01-31', true), el1)).cierreId)).toEqual({ Itzel: 20000 });
    await laDio(c20, itzel);
    // A Gaby: −250 −100 de «se llenó». A Itzel, en su corto: 200 + 100, con los 5 lugares de la foto de Gaby.
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-16', -35000], ['Itzel', '2027-01-18', 30000]]);
    expect((await difs()).map((d) => d.pasaA)).toEqual([FEB1, FEB1]);
  });

  it('las mismas fechas, dos periodos: el corto de quincena del 25 al 31 y la semana del 25 al 31', async () => {
    // §4.2: con las mismas fechas y otra frecuencia no es el mismo periodo. Cada regla de «N clases» le toca solo a quien va con esa frecuencia.
    const el5 = el('2027-01-05');
    await empieza('semana', '2027-01-04', el5);
    const itzel = await otraCoach(db, 'Itzel');
    await cambiarFrecuencia(db, e, { coachId: itzel, cada: 'semana', desde: 'inicio' }, el5);
    await tarifa(gaby, 25000, '2027-01-04', el5);
    await tarifa(itzel, 20000, '2027-01-04', el5);
    await regla('n_clases', 10000, { n: 1, por: 'semana', desde: '2027-01-04' }, el5);
    const el20 = el('2027-01-20');
    expect(await cambia(null, 'quincena', el20)).toEqual({ desde: '2027-01-25' });
    await regla('n_clases', 30000, { n: 1, por: 'quincena', desde: '2027-01-25' }, el20);
    const c26 = await clase(db, st, '2027-01-26', '09:00', { vinieron: 2 });
    await clase(db, st, '2027-01-27', '09:00', { coachId: itzel, vinieron: 2 });
    const el1 = el('2027-02-01');
    expect(await foto((await cerrado(Q('2027-01-25', '2027-01-31', true), el1)).cierreId)).toEqual({ Gaby: 55000 });
    expect(await foto((await cerrado(S('2027-01-25', '2027-01-31'), el1)).cierreId)).toEqual({ Itzel: 30000 });
    await laDio(c26, itzel);
    // Gaby pierde la clase y su bono de la quincena; Itzel gana la clase, y su bono de la semana ya lo tenía.
    expect((await difs()).map((d) => [d.nombre, d.periodo.cada, d.cents]).sort()).toEqual([['Gaby', 'quincena', -55000], ['Itzel', 'semana', 20000]]);
  });
});

describe('errores que se corrigen tarde', () => {
  it('se empezó por semana por error: se cambia a quincena desde el inicio y luego se mueve el inicio al día 1', async () => {
    // §4.2: sin ningún cierre se cambia sin más; el sueldo del primer periodo se mueve con el inicio y lo escrito para un periodo vale solo si sigue habiendo uno con esas fechas.
    const el5 = el('2027-01-05');
    await empieza('semana', '2027-01-04', el5);
    await ponerSueldo(db, e, { coachId: gaby, cada: 'semana', cents: 150000, desde: '2027-01-04' }, el5);
    await bono(gaby, S('2027-01-04', '2027-01-10'), 10000, el('2027-01-06'));
    const el8 = el('2027-01-08');
    await cambiarFrecuencia(db, e, { coachId: null, cada: 'quincena', desde: 'inicio' }, el8);
    const CORTO = Q('2027-01-04', '2027-01-15', true);
    expect(await frenosDe(gaby, CORTO)).toEqual(['falta_sueldo']);
    await ponerSueldo(db, e, { coachId: gaby, cada: 'quincena', cents: 400000 }, el8);
    expect(await frenosDe(gaby, CORTO)).toEqual(['falta_cuanto']);
    await escribirSueldoDePeriodo(db, e, { coachId: gaby, periodo: CORTO, cents: 320000, motivo: null }, el8);
    expect(await total(gaby, CORTO)).toBe(330000);
    await moverInicio(db, e, { inicio: '2027-01-01', vio: '2027-01-04' }, el('2027-01-09'));
    // Ya es la quincena entera: su sueldo completo y el bono, que cae en el periodo que tiene su día.
    expect([await total(gaby, ENE1), await frenosDe(gaby, ENE1)]).toEqual([410000, []]);
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(410000);
  });

  it('el inicio se mueve para atrás y deja clases sin tarifa: se escribe otra desde el día 1 y la del día 7 sigue valiendo', async () => {
    // §4.2 y §16.30: la tarifa no se mueve con el inicio. §4.1: lo ya escrito para después sigue valiendo desde su día, y se dice.
    const el8 = el('2027-01-08');
    await empieza('quincena', '2027-01-07', el8);
    await tarifa(gaby, 25000, '2027-01-07', el8);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-08', '08:00', { vinieron: 1 });
    expect(await total(gaby, Q('2027-01-07', '2027-01-15', true))).toBe(25000);
    const el9 = el('2027-01-09', '12:00');
    await moverInicio(db, e, { inicio: '2027-01-01', vio: '2027-01-07' }, el9);
    expect([await total(gaby, ENE1), await frenosDe(gaby, ENE1)]).toEqual([25000, ['sin_tarifa']]);
    expect(await ponerTarifa(db, e, { coachId: gaby, cents: 24000, desde: '2027-01-01' }, el9)).toMatchObject({ despues: ['2027-01-07'] });
    expect([await total(gaby, ENE1), await frenosDe(gaby, ENE1)]).toEqual([49000, []]);
  });

  it('el sueldo que se olvidó: se escribe con la quincena ya empezada, y lo de la quincena cerrada va como corrección', async () => {
    // §4.1: el sueldo solo empieza en un periodo abierto. §4.3.2: puesto con el periodo ya empezado, se escribe cuánto toca. §8.2: la corrección entra al abierto.
    await empieza();
    const paz = await otraCoach(db, 'Paz');
    await tarifa(gaby, 25000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    const { cierreId } = await cerrado(ENE1, el('2027-01-16'));
    const el20 = el('2027-01-20');
    await expect(ponerSueldo(db, e, { coachId: paz, cada: 'quincena', cents: 300000, desde: '2027-01-01' }, el20)).rejects.toMatchObject(codigo('PERIODO_CERRADO'));
    await ponerSueldo(db, e, { coachId: paz, cada: 'quincena', cents: 300000, desde: '2027-01-16' }, el20);
    expect(await frenosDe(paz, ENE2)).toEqual(['falta_cuanto']);
    await escribirSueldoDePeriodo(db, e, { coachId: paz, periodo: ENE2, cents: 300000, motivo: null }, el20);
    await corrige(cierreId, paz, 300000, 'Sueldo que faltó', el20);
    expect(await foto((await cerrado(ENE2, el('2027-02-01'))).cierreId)).toEqual({ Paz: 600000 });
    // La siguiente ya es completa, sin pedir nada.
    expect([await total(paz, FEB1), await frenosDe(paz, FEB1)]).toEqual([300000, []]);
  });

  it('una corrección que deja en contra: se baja a lo que cabe, se cierra en $0, no hay nada que marcar y lo que faltó se escribe después', async () => {
    // §7.5 y §8.2: en contra se guarda y lo que frena es el cierre; el sistema no recuerda lo que falta. «Pagada»: un total de $0 no se marca.
    await empieza();
    await tarifa(gaby, 52000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-07', '08:00', { vinieron: 1 });
    const el16 = el('2027-01-16');
    const { cierreId, totalCents } = await cerrado(ENE1, el16);
    expect(totalCents).toBe(104000);
    await marcarPagada(db, e, { envio: randomUUID(), cierreCoachId: await suFila(cierreId, 'Gaby'), fecha: '2027-01-16', como: { forma: 'transferencia' }, nota: null }, el16);
    // La tarifa era de $250: sobran 270 por clase, 540.
    await tarifa(gaby, 25000, '2027-01-16', el('2027-01-17'));
    await clase(db, st, '2027-01-19', '08:00', { vinieron: 1 });
    const el20 = el('2027-01-20');
    expect(await verCorreccion(db, e, { cierreId, coachId: gaby, cents: -54000 }, el20)).toMatchObject({ entraA: ENE2, antesCents: 25000, quedaCents: -29000, diferencia: null, correcciones: [] });
    const primera = await corrige(cierreId, gaby, -54000, 'Tarifa mal escrita', el20);
    const el1 = el('2027-02-01');
    expect(await frenado(ENE2, el1)).toEqual([{ tipo: 'en_contra', coachId: gaby, faltanCents: 29000 }]);
    await quitarCorreccion(db, e, primera, el1);
    await corrige(cierreId, gaby, -25000, 'Tarifa mal escrita, primera parte', el1);
    const ene2 = await cerrado(ENE2, el1);
    expect([ene2.totalCents, await foto(ene2.cierreId)]).toEqual([0, { Gaby: 0 }]);
    await expect(marcarPagada(db, e, { envio: randomUUID(), cierreCoachId: await suFila(ene2.cierreId, 'Gaby'), fecha: '2027-02-01', como: null, nota: null }, el1)).rejects.toMatchObject(codigo('TOTAL_CERO'));
    expect(await faltaPagar(db, e)).toEqual([]);
    await clase(db, st, '2027-02-02', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-02-04', '08:00', { vinieron: 1 });
    await corrige(cierreId, gaby, -29000, 'Tarifa mal escrita, lo que faltaba', el('2027-02-05'));
    expect(await total(gaby, FEB1)).toBe(21000);
  });

  it('la suplencia que no era: se corrige tras el cierre, deja a una en contra y su diferencia espera al periodo siguiente', async () => {
    // §8.1: dos diferencias, una por coach; no frena el cierre siguiente. §7.5: la que deja en contra se regresa a «Por decidir».
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    await tarifa(gaby, 25000);
    await tarifa(mora, 30000);
    await regla('cubrio', 6000);
    await regla('vinieron', 5000, { n: 4 });
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 2 });
    const c12 = await clase(db, st, '2027-01-12', '09:00', { coachId: mora, titularId: gaby, vinieron: 4 });
    expect(await foto((await cerrado(ENE1, el('2027-01-16'))).cierreId)).toEqual({ Gaby: 25000, Mora: 41000 });
    await clase(db, st, '2027-01-19', '08:00', { coachId: mora, vinieron: 2 });
    // La dio Gaby: 250 + 50, sin «cubrió». A Mora le sobran 300 + 60 + 50.
    await laDio(c12, gaby);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', 30000], ['Mora', '2027-01-01', -41000]]);
    const el20 = el('2027-01-20');
    await decide('paso', gaby, el20);
    const lote = await decide('paso', mora, el20);
    const el1 = el('2027-02-01');
    expect(await frenado(ENE2, el1)).toEqual([{ tipo: 'en_contra', coachId: mora, faltanCents: 11000 }]);
    await regresarLote(db, e, lote, el1);
    expect(await foto((await cerrado(ENE2, el1)).cierreId)).toEqual({ Gaby: 30000, Mora: 30000 });
    expect((await difs()).map((d) => [d.nombre, d.cents, d.pasaA])).toEqual([['Mora', -41000, FEB1]]);
    await clase(db, st, '2027-02-02', '08:00', { coachId: mora, vinieron: 2 });
    await clase(db, st, '2027-02-04', '08:00', { coachId: mora, vinieron: 2 });
    await decide('paso', mora, el('2027-02-05'));
    // Tres clases suyas en total, a 300: 410 + 300 + 190.
    expect(await foto((await cerrado(FEB1, el('2027-02-16'))).cierreId)).toEqual({ Mora: 19000 });
    expect(await porDecidir()).toEqual([]);
  });

  it('la suplente de fuera con ficha nueva: su tarifa para los días cerrados, y la de siempre aparte', async () => {
    // §8.1: sin tarifa no se pasa hasta escribirla. §4.1: la de días cerrados termina con el último de esos días y no sigue a los abiertos. §16.34: ya usada, no se quita.
    await empieza();
    await tarifa(gaby, 25000);
    await regla('cubrio', 6000);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 2 });
    const c12 = await clase(db, st, '2027-01-12', '08:00', { vinieron: 2 });
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(50000);
    await clase(db, st, '2027-01-19', '08:00', { vinieron: 2 });
    const el20 = el('2027-01-20');
    const nuria = await otraCoach(db, 'Nuria');
    await laDio(c12, nuria);
    expect((await difs()).map((d) => [d.nombre, d.cents, d.sinTarifa])).toEqual([['Gaby', -25000, false], ['Nuria', 6000, true]]);
    await expect(decide('paso', nuria, el20)).rejects.toMatchObject(codigo('SIN_TARIFA'));
    expect(await verTarifa(db, e, { coachId: nuria, cents: 30000, desde: '2027-01-12' }, el20)).toEqual({ clases: 1, hasta: '2027-01-15' });
    const { id: deCerrados } = await ponerTarifa(db, e, { coachId: nuria, cents: 30000, desde: '2027-01-12' }, el20);
    expect((await difs()).map((d) => [d.nombre, d.cents, d.sinTarifa])).toEqual([['Gaby', -25000, false], ['Nuria', 36000, false]]);
    await decide('paso', nuria, el20);
    await decide('paso', gaby, el20);
    // Nuria da otra clase el 25: la tarifa de los días cerrados no la paga.
    await clase(db, st, '2027-01-25', '08:00', { coachId: nuria, vinieron: 2 });
    const el26 = el('2027-01-26');
    expect(await frenosDe(nuria, ENE2)).toEqual(['sin_tarifa']);
    expect(await sugerirTarifa(db, e, { coachId: nuria }, el26)).toBe('2027-01-16');
    await tarifa(nuria, 30000, '2027-01-16', el26);
    await expect(quitarTarifa(db, e, deCerrados, el26)).rejects.toMatchObject(codigo('TARIFA_USADA'));
    expect(await foto((await cerrado(ENE2, el('2027-02-01'))).cierreId)).toEqual({ Gaby: 0, Nuria: 66000 });
  });

  it('ida y vuelta tres veces, dejada así para una y pasada para la otra: nadie cobra la clase dos veces', async () => {
    // §8.1: lo dejado así tapa esa clase hasta esa cantidad y, corregida de regreso, no sale nada; lo pasado sale al revés.
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    await tarifa(gaby, 25000);
    await tarifa(mora, 30000);
    const c = await clase(db, st, '2027-01-12', '09:00', { vinieron: 2 });
    await cerrado(ENE1, el('2027-01-16'));
    const el20 = el('2027-01-20');
    await laDio(c, mora);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -25000], ['Mora', '2027-01-01', 30000]]);
    await decide('asi', gaby, el20);
    await decide('paso', mora, el20);
    expect(await porDecidir()).toEqual([]);
    await laDio(c, gaby);
    expect(await porDecidir()).toEqual([['Mora', '2027-01-01', -30000]]);
    await decide('paso', mora, el20);
    await laDio(c, mora);
    expect(await porDecidir()).toEqual([['Mora', '2027-01-01', 30000]]);
    await decide('paso', mora, el20);
    expect(await porDecidir()).toEqual([]);
    expect([(await de(mora, ENE2))?.ajustesCents, (await de(gaby, ENE2))?.ajustesCents]).toEqual([30000, 0]);
  });

  it('una clase del periodo cerrado que en realidad no se dio: se cancela después, se deja así, y vuelta a abrir no sale nada', async () => {
    // §8.1: se compara el contenido; cada clase y cada bono de periodo, aparte. −(250 + 50) de la clase y −200 de «dos clases o más».
    await empieza();
    await tarifa(gaby, 25000);
    await regla('vinieron', 5000, { n: 4 });
    await regla('n_clases', 20000, { n: 2, por: 'quincena' });
    const c5 = await clase(db, st, '2027-01-05', '08:00', { vinieron: 4 });
    await clase(db, st, '2027-01-07', '08:00', { vinieron: 1 });
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(75000);
    const el20 = el('2027-01-20');
    await cancelar(c5, el20);
    expect((await difs()).map((d) => [d.nombre, d.cents, d.causas.map((x) => x.cents)])).toEqual([['Gaby', -50000, [-30000, -20000]]]);
    await decide('asi', gaby, el20);
    expect(await porDecidir()).toEqual([]);
    await reabrir(c5, at('2027-01-05', '08:50'));
    expect(await porDecidir()).toEqual([]);
    expect(await total(gaby, ENE2)).toBe(0);
  });
});

describe('clases vacías, canceladas y los dos ajustes', () => {
  it('cancelada, pagada por decisión, vuelta a abrir y dada, y cancelada otra vez: la decisión no revive y el bono por tres clases va y viene', async () => {
    // §4.4: la cancelada que se paga da solo la tarifa y no cuenta para «N clases»; una decisión anulada no revive.
    await empieza();
    await tarifa(gaby, 25000);
    await regla('vinieron', 3000, { n: 2 });
    await regla('n_clases', 20000, { n: 3, por: 'quincena' });
    await clase(db, st, '2027-01-05', '09:00', { vinieron: 2 });
    await clase(db, st, '2027-01-07', '09:00', { vinieron: 2 });
    const c12 = await clase(db, st, '2027-01-12', '09:00', { vinieron: 2, queda: 'cancelada' });
    expect(await total(gaby, ENE1)).toBe(56000);
    const pagarla = () => decidirClase(db, e, { claseId: c12, pagar: true, motivo: 'Se canceló ya con la coach en el estudio', vio: { coachId: gaby, estado: 'cancelada', decisionId: null } }, el('2027-01-12'));
    await pagarla();
    // 280 × 2 + 250 de la cancelada; con dos clases que cuentan no llega al bono.
    expect(await total(gaby, ENE1)).toBe(81000);
    await reabrir(c12, at('2027-01-12', '09:50'));
    await vinieron(c12, 2);
    // Ya se dio: 280 × 3 + 200.
    expect(await total(gaby, ENE1)).toBe(104000);
    await cancelar(c12, el('2027-01-13'));
    expect(await total(gaby, ENE1)).toBe(56000);
    await pagarla();
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(81000);
  });

  it('«pagar vacías» se apaga a media quincena: la clase ya decidida se sigue pagando, y lo cerrado se compara con el ajuste de su foto', async () => {
    // §7: los ajustes valen para todo lo que no esté cerrado; §4.4: la decisión de Gerencia manda sobre el ajuste; §8.1: las diferencias, con los ajustes de la foto.
    await empieza();
    await tarifa(gaby, 25000);
    await regla('vinieron', 2000, { n: 1 });
    const c5 = await clase(db, st, '2027-01-05', '09:00', { faltaron: 1 });
    const c7 = await clase(db, st, '2027-01-07', '09:00', { vinieron: 1 });
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(52000);
    await clase(db, st, '2027-01-19', '09:00');
    const c21 = await clase(db, st, '2027-01-21', '09:00');
    await clase(db, st, '2027-01-23', '09:00', { vinieron: 3 });
    await decidirClase(db, e, { claseId: c21, pagar: true, motivo: 'Abrió y esperó', vio: { coachId: gaby, estado: 'vacia', decisionId: null } }, el('2027-01-22'));
    const el25 = el('2027-01-25');
    expect(await verAjuste(db, e, { pagarVacias: false }, el25)).toEqual([{ periodo: ENE2, hoyCents: 77000, quedariaCents: 52000 }]);
    await ponerAjuste(db, e, { ajuste: 'pagarVacias', valor: false, vio: true }, el25);
    expect(await total(gaby, ENE2)).toBe(52000);
    // En la quincena cerrada, la del 7 queda sin nadie: con el ajuste de su foto se sigue pagando, y solo pierde el bono.
    await vinieron(c7, 0);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -2000]]);
    // Y a la del 5 sí vino una: gana el bono. Las dos se compensan y no sale nada.
    await vinieron(c5, 1);
    expect(await porDecidir()).toEqual([]);
  });

  it('el ajuste cambia con una quincena terminada sin cerrar: también la cambia, se dice antes, y «Deshacer» ya no toca lo cerrado', async () => {
    // §7: valen para todo lo que no esté cerrado, también para clases ya dadas; antes de cambiar se enseña cada periodo sin cerrar con sus dos totales.
    await empieza();
    await tarifa(gaby, 25000);
    await clase(db, st, '2027-01-05', '09:00');
    await clase(db, st, '2027-01-19', '09:00');
    const el20 = el('2027-01-20');
    expect(await verAjuste(db, e, { pagarVacias: false }, el20)).toEqual([{ periodo: ENE1, hoyCents: 25000, quedariaCents: 0 }, { periodo: ENE2, hoyCents: 25000, quedariaCents: 0 }]);
    await ponerAjuste(db, e, { ajuste: 'pagarVacias', valor: false, vio: true }, el20);
    const { cierreId, totalCents } = await cerrado(ENE1, el20);
    expect(totalCents).toBe(0);
    await ponerAjuste(db, e, { ajuste: 'pagarVacias', valor: true, vio: false }, el('2027-01-21'));
    expect([await total(gaby, ENE2), await foto(cierreId), await porDecidir()]).toEqual([25000, { Gaby: 0 }, []]);
  });

  it('«contar faltas» prendido al cerrar y apagado después: lo cerrado sigue con el suyo, y sin nadie sigue siendo vacía', async () => {
    // §5.1: con el ajuste, las faltas cuentan: 3 + 2 llenan los 5 lugares: 250 + 100 + 50 + 20 × 2. §4.4: vacía no depende de contar faltas.
    await empieza();
    await ponerAjuste(db, e, { ajuste: 'contarFaltas', valor: true, vio: false }, EL2);
    await tarifa(gaby, 25000);
    await regla('se_lleno', 10000);
    await regla('vinieron', 5000, { n: 4 });
    await regla('por_alumna', 2000, { n: 4 });
    const c5 = await clase(db, st, '2027-01-05', '09:00', { vinieron: 3, faltaron: 2 });
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(44000);
    await ponerAjuste(db, e, { ajuste: 'contarFaltas', valor: false, vio: true }, el('2027-01-17'));
    await clase(db, st, '2027-01-19', '09:00', { vinieron: 3, faltaron: 2 });
    expect(await total(gaby, ENE2)).toBe(25000);
    // Una falta que sí vino, o tres que no: con las faltas contando siguen siendo 5.
    await vinieron(c5, 4);
    expect(await porDecidir()).toEqual([]);
    await vinieron(c5, 1);
    expect(await porDecidir()).toEqual([]);
    // Nadie vino: vacía y pagada, sin los bonos por alumnas.
    await vinieron(c5, 0);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -19000]]);
  });

  it('«No pagarla» en una vacía anotada después: se va también el bono por número de clases que dependía de ella', async () => {
    // §8.1: la clase queda en $0, sin bonos, y no cuenta para «N clases o más»; regresada, la diferencia vuelve a salir.
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    await tarifa(gaby, 25000);
    await tarifa(mora, 30000);
    await regla('n_clases', 20000, { n: 2, por: 'quincena' });
    await clase(db, st, '2027-01-05', '09:00', { coachId: mora, vinieron: 2 });
    await clase(db, st, '2027-01-07', '09:00', { vinieron: 2 });
    const c12 = await clase(db, st, '2027-01-12', '09:00');
    const { cierreId } = await cerrado(ENE1, el('2027-01-16'));
    expect(await foto(cierreId)).toEqual({ Gaby: 70000, Mora: 30000 });
    const el20 = el('2027-01-20');
    await laDio(c12, mora);
    expect((await difs()).map((d) => [d.nombre, d.cents, d.causas.map((x) => [x.cents, x.puedeNoPagarse])])).toEqual([
      ['Gaby', -45000, [[-25000, false], [-20000, false]]],
      ['Mora', 50000, [[30000, true], [20000, false]]],
    ]);
    const lote = await noPaga(cierreId, mora, c12, el20);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -45000]]);
    expect((await de(mora, ENE2))?.renglones.map((r) => [r.tipo, r.cents])).toEqual([['no_pagada', 0]]);
    await regresarLote(db, e, lote, el20);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -45000], ['Mora', '2027-01-01', 50000]]);
  });

  it('«No pagarla» y después la clase resulta de una tercera: la decisión se anula, la segunda ya no la ve y la tercera la tiene por decidir', async () => {
    // §4.4: si cambia de coach la decisión se anula. §11: anulada, ese renglón de $0 ya no sale en lo abierto.
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    const paz = await otraCoach(db, 'Paz');
    await tarifa(gaby, 25000);
    await tarifa(mora, 30000);
    await tarifa(paz, 28000);
    const c12 = await clase(db, st, '2027-01-12', '09:00');
    const { cierreId } = await cerrado(ENE1, el('2027-01-16'));
    const el20 = el('2027-01-20');
    await laDio(c12, mora);
    await noPaga(cierreId, mora, c12, el20);
    await laDio(c12, paz);
    expect((await difs()).map((d) => [d.nombre, d.cents, d.causas.map((x) => x.puedeNoPagarse)])).toEqual([['Gaby', -25000, [false]], ['Paz', 28000, [true]]]);
    expect((await de(mora, ENE2))?.renglones).toEqual([]);
  });
});

describe('coaches que salen y vuelven', () => {
  it('sale a media quincena, da una clase de fuera y regresa: cuánto toca en las dos quincenas, y la tercera completa', async () => {
    // §4.3.3 y 4: salió durante el periodo y regresa después de uno sin sueldo; desde el periodo que sigue a su salida ya no lleva sueldo. §4.1: sin ninguno, «Sin tarifa».
    await empieza();
    const paz = await otraCoach(db, 'Paz');
    await ponerSueldo(db, e, { coachId: paz, cada: 'quincena', cents: 300000, desde: '2027-01-01' }, EL2);
    await sale(paz, '2027-01-10', '14:00');
    const el16 = el('2027-01-16');
    expect(await frenado(ENE1, el16)).toEqual([{ tipo: 'falta_cuanto', coachId: paz }]);
    await escribirSueldoDePeriodo(db, e, { coachId: paz, periodo: ENE1, cents: 200000, motivo: null }, el16);
    expect(await foto((await cerrado(ENE1, el16)).cierreId)).toEqual({ Paz: 200000 });
    // Ya fuera del equipo, cubre una clase el 20: sin sueldo ese periodo y sin tarifa.
    await clase(db, st, '2027-01-20', '09:00', { coachId: paz, titularId: gaby, vinieron: 2 });
    const el25 = el('2027-01-25');
    expect([await total(paz, ENE2), await frenosDe(paz, ENE2)]).toEqual([0, ['sin_tarifa']]);
    expect(await sugerirTarifa(db, e, { coachId: paz }, el25)).toBe('2027-01-16');
    await tarifa(paz, 28000, '2027-01-16', el25);
    await vuelve(paz, '2027-01-28', '09:00');
    const el1 = el('2027-02-01');
    expect(await frenado(ENE2, el1)).toEqual([{ tipo: 'falta_cuanto', coachId: paz }]);
    await escribirSueldoDePeriodo(db, e, { coachId: paz, periodo: ENE2, cents: 60000, motivo: null }, el1);
    expect(await foto((await cerrado(ENE2, el1)).cierreId)).toEqual({ Paz: 88000 });
    await clase(db, st, '2027-02-03', '09:00', { coachId: paz, vinieron: 1 });
    expect(await foto((await cerrado(FEB1, el('2027-02-16'))).cierreId)).toEqual({ Paz: 328000 });
  });

  it('salió antes de empezar, con su sueldo ya escrito, y vuelve a media quincena', async () => {
    // §4.3: fuera del equipo no lleva sueldo; al volver durante el periodo se escribe cuánto toca, y la siguiente quincena ya es completa.
    const paz = await otraCoach(db, 'Paz');
    await sale(paz, '2026-12-20', '10:00');
    await empieza();
    await ponerSueldo(db, e, { coachId: paz, cada: 'quincena', cents: 300000, desde: '2027-01-01' }, EL2);
    expect(await de(paz, ENE1)).toBeUndefined();
    await vuelve(paz, '2027-01-12', '09:00');
    expect(await frenosDe(paz, ENE1)).toEqual(['falta_cuanto']);
    await escribirSueldoDePeriodo(db, e, { coachId: paz, periodo: ENE1, cents: 100000, motivo: null }, el('2027-01-12'));
    expect((await cerrado(ENE1, el('2027-01-16'))).totalCents).toBe(100000);
    expect([await total(paz, ENE2), await frenosDe(paz, ENE2)]).toEqual([300000, []]);
  });

  it('a la medianoche: quitada y devuelta el mismo día no cuenta; el sueldo escrito a las 11:59 PM del primer día es completo y a las 12:00 AM ya pide cuánto toca', async () => {
    // §16.32: el mismo día no hubo ningún día fuera. §16.33: escrito el mismo primer día cuenta completo; desde el segundo, se pide cuánto toca.
    await empieza();
    const [rocio, paz, lia] = [await otraCoach(db, 'Rocío'), await otraCoach(db, 'Paz'), await otraCoach(db, 'Lía')];
    await ponerSueldo(db, e, { coachId: rocio, cada: 'quincena', cents: 200000, desde: '2027-01-01' }, EL2);
    await sale(rocio, '2027-01-15', '23:30');
    await vuelve(rocio, '2027-01-15', '23:50');
    expect(await foto((await cerrado(ENE1, at('2027-01-16', '00:05'))).cierreId)).toEqual({ Rocío: 200000 });
    await ponerSueldo(db, e, { coachId: paz, cada: 'quincena', cents: 300000, desde: '2027-01-16' }, at('2027-01-16', '23:59'));
    await ponerSueldo(db, e, { coachId: lia, cada: 'quincena', cents: 300000, desde: '2027-01-16' }, at('2027-01-17', '00:00'));
    expect([await total(paz, ENE2), await frenosDe(paz, ENE2)]).toEqual([300000, []]);
    expect([await total(lia, ENE2), await frenosDe(lia, ENE2)]).toEqual([0, ['falta_cuanto']]);
  });

  it('se fue para siempre con dos quincenas sin pagar: sigue en lo que falta pagar, y una diferencia a su favor entra a una quincena en la que ya no está', async () => {
    // §7: lo cerrado se le debe aunque ya no esté. §8.2: la diferencia entra a su periodo abierto más viejo. §4.3: fuera todo el periodo no lleva sueldo ni lo pide.
    await empieza();
    const paz = await otraCoach(db, 'Paz');
    await tarifa(gaby, 25000);
    await tarifa(paz, 28000);
    await ponerSueldo(db, e, { coachId: paz, cada: 'quincena', cents: 300000, desde: '2027-01-01' }, EL2);
    const deQuien = await clase(db, st, '2027-01-05', '09:00', { vinieron: 2 });
    await clase(db, st, '2027-01-06', '09:00', { coachId: paz, vinieron: 1 });
    const el16 = el('2027-01-16');
    const ene1 = (await cerrado(ENE1, el16)).cierreId;
    expect(await foto(ene1)).toEqual({ Gaby: 25000, Paz: 328000 });
    await sale(paz, '2027-01-20', '14:00');
    const el1 = el('2027-02-01');
    expect(await frenado(ENE2, el1)).toEqual([{ tipo: 'falta_cuanto', coachId: paz }]);
    await escribirSueldoDePeriodo(db, e, { coachId: paz, periodo: ENE2, cents: 80000, motivo: null }, el1);
    const ene2 = (await cerrado(ENE2, el1)).cierreId;
    expect(await foto(ene2)).toEqual({ Paz: 80000 });
    const debe = async () => (await faltaPagar(db, e)).map((x) => [x.periodo.desde, ...x.coaches.map((c) => `${c.nombre} ${c.totalCents}`)]);
    expect(await debe()).toEqual([['2027-01-01', 'Gaby 25000', 'Paz 328000'], ['2027-01-16', 'Paz 80000']]);
    // El 3 de febrero se corrige: la clase del 5 de enero la dio Paz. 25,000 menos a Gaby y 28,000 más a Paz, con la tarifa de cada una.
    await clase(db, st, '2027-02-02', '09:00', { vinieron: 1 });
    await clase(db, st, '2027-02-04', '09:00', { vinieron: 1 });
    await laDio(deQuien, paz);
    expect(await porDecidir()).toEqual([['Gaby', '2027-01-01', -25000], ['Paz', '2027-01-01', 28000]]);
    expect((await difs()).map((d) => d.pasaA)).toEqual([FEB1, FEB1]);
    const el5 = el('2027-02-05');
    await decide('paso', gaby, el5);
    await decide('paso', paz, el5);
    expect([await total(paz, FEB1), await frenosDe(paz, FEB1)]).toEqual([28000, []]);
    const feb1 = (await cerrado(FEB1, el('2027-02-16'))).cierreId;
    expect(await foto(feb1)).toEqual({ Gaby: 25000, Paz: 28000 });
    for (const cierreId of [ene1, ene2, feb1]) await marcarPagada(db, e, { envio: randomUUID(), cierreCoachId: await suFila(cierreId, 'Paz'), fecha: '2027-02-16', como: { forma: 'transferencia' }, nota: null }, el('2027-02-16'));
    expect(await debe()).toEqual([['2027-01-01', 'Gaby 25000'], ['2027-02-01', 'Gaby 25000']]);
  });

  it('la dueña cubre una clase: frena el cierre hasta que se le escribe tarifa de $0, cierra en $0 y no sale en lo que falta pagar', async () => {
    // §4.1: sin tarifa ese día frena el cierre. §14: a la dueña que no cobra se le escribe tarifa de $0. §7: lo de $0 no se paga.
    await empieza();
    const vera = await otraCoach(db, 'Vera', { kind: 'fundadora', role: 'Fundadora' });
    await tarifa(gaby, 25000);
    await clase(db, st, '2027-01-07', '09:00', { coachId: vera, titularId: gaby, vinieron: 3 });
    await clase(db, st, '2027-01-08', '09:00', { vinieron: 2 });
    const el16 = el('2027-01-16');
    expect(await frenado(ENE1, el16)).toEqual([{ tipo: 'sin_tarifa', coachId: vera }]);
    await tarifa(vera, 0, '2027-01-01', el16);
    expect([await total(vera, ENE1), await frenosDe(vera, ENE1)]).toEqual([0, []]);
    const { cierreId, totalCents } = await cerrado(ENE1, el16);
    expect(totalCents).toBe(25000);
    expect(await foto(cierreId)).toEqual({ Gaby: 25000, Vera: 0 });
    expect((await faltaPagar(db, e)).map((x) => x.coaches.map((c) => [c.nombre, c.totalCents]))).toEqual([[['Gaby', 25000]]]);
    await expect(marcarPagada(db, e, { envio: randomUUID(), cierreCoachId: await suFila(cierreId, 'Vera'), fecha: '2027-01-16', como: null, nota: null }, el16)).rejects.toMatchObject(codigo('TOTAL_CERO'));
    // En la quincena siguiente, sin clases, la dueña ya no aparece.
    expect(await de(vera, ENE2)).toBeUndefined();
  });
});

describe('reglas y pagos al final del periodo', () => {
  it('la regla del sábado se quita el último día: lo cerrado no cambia, su último día cuenta y se deshace', async () => {
    // §5.3: quitarla es ponerle último día, nunca antes del último día cerrado; los días abiertos ya dados sí cambian.
    await empieza();
    await tarifa(gaby, 25000);
    const { id } = await regla('dia_hora', 4000, { dias: [5] });
    for (const dia of ['2027-01-09', '2027-01-23', '2027-01-30', '2027-02-06']) await clase(db, st, dia, '08:00', { vinieron: 1 });
    const { cierreId } = await cerrado(ENE1, el('2027-01-16'));
    const el30 = at('2027-01-30', '21:00');
    await expect(terminarRegla(db, e, { id, hasta: '2027-01-14', vioHasta: null }, el30)).rejects.toMatchObject(codigo('DIA_CERRADO'));
    await terminarRegla(db, e, { id, hasta: '2027-01-15', vioHasta: null }, el30);
    expect(await total(gaby, ENE2)).toBe(50000);
    await terminarRegla(db, e, { id, hasta: null, vioHasta: '2027-01-15' }, el30);
    expect(await total(gaby, ENE2)).toBe(58000);
    await terminarRegla(db, e, { id, hasta: '2027-01-29', vioHasta: null }, el30);
    expect(await total(gaby, ENE2)).toBe(54000);
    await terminarRegla(db, e, { id, hasta: '2027-01-30', vioHasta: '2027-01-29' }, el30);
    expect([await total(gaby, ENE2), await total(gaby, FEB1), await foto(cierreId), await porDecidir()]).toEqual([58000, 25000, { Gaby: 29000 }, []]);
  });

  it('«Pagada»: marcar todas sin la de $0, corregir a repartido, quitar y volver a marcar con una fecha de antes', async () => {
    // §7: entran las que faltan y tienen más de $0; corregir no quita la seña; quitar borra todo; la fecha, nunca futura y hacia atrás cualquiera.
    await empieza();
    const mora = await otraCoach(db, 'Mora');
    const paz = await otraCoach(db, 'Paz');
    for (const [id, cents] of [[gaby, 25000], [mora, 30000], [paz, 28000]] as const) await tarifa(id, cents);
    await clase(db, st, '2027-01-05', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-07', '08:00', { vinieron: 1 });
    await clase(db, st, '2027-01-06', '08:00', { coachId: mora, vinieron: 1 });
    await clase(db, st, '2027-01-08', '08:00', { coachId: paz, queda: 'cancelada' });
    const el16 = el('2027-01-16');
    const { cierreId } = await cerrado(ENE1, el16);
    expect(await foto(cierreId)).toEqual({ Gaby: 50000, Mora: 30000, Paz: 0 });
    const [deGaby, deMora, dePaz] = [await suFila(cierreId, 'Gaby'), await suFila(cierreId, 'Mora'), await suFila(cierreId, 'Paz')];
    expect((await faltaPagar(db, e)).map((x) => x.coaches.map((c) => [c.nombre, c.totalCents]))).toEqual([[['Gaby', 50000], ['Mora', 30000]]]);
    const todas = (coaches: { cierreCoachId: string; forma: 'efectivo' | null }[], envio = randomUUID()) => marcarTodas(db, e, { envio, cierreId, fecha: '2027-01-16', coaches }, el16);
    await expect(todas([{ cierreCoachId: deGaby, forma: 'efectivo' }, { cierreCoachId: deMora, forma: null }, { cierreCoachId: dePaz, forma: null }])).rejects.toMatchObject(codigo('CAMBIO'));
    const primero = randomUUID();
    await todas([{ cierreCoachId: deGaby, forma: 'efectivo' }, { cierreCoachId: deMora, forma: null }], primero);
    const reparto = { envio: randomUUID(), cierreCoachId: deGaby, vio: primero, fecha: '2027-01-16', nota: 'Mitad y mitad', como: { reparto: [{ forma: 'transferencia' as const, cents: 30000 }, { forma: 'efectivo' as const, cents: 20000 }] as [{ forma: 'transferencia'; cents: number }, { forma: 'efectivo'; cents: number }] } };
    await corregirPagada(db, e, reparto, el16);
    // Otra persona corrige con lo que veía antes: no se guarda.
    await expect(corregirPagada(db, e, { ...reparto, envio: randomUUID(), nota: 'Todo en efectivo', como: { forma: 'efectivo' } }, el16)).rejects.toMatchObject(codigo('CAMBIO'));
    await quitarPagada(db, e, { cierreCoachId: deMora, vio: primero }, el16);
    expect((await faltaPagar(db, e)).map((x) => x.coaches.map((c) => c.nombre))).toEqual([['Mora']]);
    const otra = { envio: randomUUID(), cierreCoachId: deMora, como: null, nota: null };
    await expect(marcarPagada(db, e, { ...otra, fecha: '2027-01-17' }, at('2027-01-16', '23:30'))).rejects.toMatchObject(codigo('FECHA_FUTURA'));
    await marcarPagada(db, e, { ...otra, fecha: '2027-01-10' }, el16);
    const pagos = Object.fromEntries((await periodoCerrado(db, e, cierreId)).coaches.map((c) => [c.nombre, c.pago && [c.pago.fecha, c.pago.transferenciaCents, c.pago.efectivoCents, c.pago.nota]]));
    expect(pagos).toEqual({ Gaby: ['2027-01-16', 30000, 20000, 'Mitad y mitad'], Mora: ['2027-01-10', null, null, null], Paz: null });
    expect(await db.select({ id: nominaCierre.id }).from(nominaCierre).where(isNotNull(nominaCierre.juntoCon))).toEqual([]);
  });
});
