import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { booking, nominaCierreCoach, nominaClase, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import type { Equipo } from '@/lib/equipo/acceso';
import { ponerBono, quitarBono } from '@/lib/nomina/bonos';
import { cerrarPeriodo } from '@/lib/nomina/cerrar';
import { decidirClase, regresarClase } from '@/lib/nomina/clases';
import { ponerCorreccion, quitarCorreccion } from '@/lib/nomina/correcciones';
import { diferencias, noPagarla, regresarLote } from '@/lib/nomina/diferencias';
import { cuentaDePeriodo, leerBase } from '@/lib/nomina/leer';
import { corregirPagada, marcarPagada, quitarPagada } from '@/lib/nomina/pago';
import { quitarSueldoDePeriodo } from '@/lib/nomina/sueldos';
import type { PeriodoN } from '@/lib/nomina/tipos';
import { SISTEMA, at, idDeAlumna, type Studio } from './booking';
import { ELLA } from './borrar-alumna';
import { clase, empezado, escribirVisto, otraCoach, quienCobra, sueldo, tarifa } from './nomina';

/** El pago a coaches con el nombre de una alumna en cada lugar donde se escribe a mano, por los servicios de verdad. */

export const ENE1: PeriodoN = { desde: '2027-01-01', hasta: '2027-01-15', cada: 'quincena', corto: false };
export const ENE2: PeriodoN = { ...ENE1, desde: '2027-01-16', hasta: '2027-01-31' };
const EL10 = at('2027-01-10', '12:00');
const EL20 = at('2027-01-20', '10:00');
/** Cuando pide que la borren: con los dos periodos cerrados. */
export const FEB2 = at('2027-02-02', '10:00');

export async function ella(db: Db): Promise<string> {
  const id = idDeAlumna();
  await db.insert(student).values({ id, ...ELLA });
  return id;
}
/** Una clase vacía en la que ella reservó y no llegó. */
export async function claseSuya(db: Db, st: Studio, studentId: string, dia: string, hora: string, x: Parameters<typeof clase>[4] = {}): Promise<string> {
  const packageId = await grantPackage(db, SISTEMA, { studentId, typeKey: '12' }, at('2027-01-01', '07:00'));
  const classId = await clase(db, st, dia, hora, x);
  await db.insert(booking).values({ studentId, packageId, classId, reformerId: st.reformers[0].id, status: 'falta', attendance: 'falta', attendanceAt: at(dia, '23:00') });
  return classId;
}
export const cerrar = async (db: Db, e: Equipo, p: PeriodoN, now: Date): Promise<string> => {
  const { coaches } = await cuentaDePeriodo(db, await leerBase(db), p, now);
  const r = await cerrarPeriodo(db, e, { id: randomUUID(), periodo: p, vio: Object.fromEntries(coaches.map((c) => [c.coachId, c.totalCents])) }, now);
  if (r.estado !== 'cerrado') throw new Error(`No se cerró: ${JSON.stringify(r)}`);
  return r.cierreId;
};
const viva = async (db: Db, claseId: string) =>
  (await db.select({ id: nominaClase.id }).from(nominaClase).where(and(eq(nominaClase.claseId, claseId), eq(nominaClase.tipo, 'pago'), isNull(nominaClase.anuladaAt))))[0]?.id ?? null;
export const decide = async (db: Db, e: Equipo, claseId: string, coachId: string, motivo: string, pagar = false, now = EL10) =>
  decidirClase(db, e, { claseId, pagar, motivo, vio: { coachId, estado: 'vacia', decisionId: await viva(db, claseId) } }, now);
export async function noPagar(db: Db, e: Equipo, x: { cierreId: string; coachId: string; claseId: string; motivo: string }, now = EL20): Promise<string> {
  const lote = randomUUID();
  const [d] = await diferencias(db, await leerBase(db), now, x);
  await noPagarla(db, e, { ...x, lote, vioCorrecciones: d.correcciones }, now);
  return lote;
}

/** Enero cerrado de verdad, las dos quincenas. `nombre`: cómo la nombran. */
export async function escenaNomina(db: Db, st: Studio, nombre = ELLA.name) {
  const id = await ella(db);
  const e = await quienCobra(db, 'editar', 'Ana');
  const gaby = st.coachId;
  const luz = await otraCoach(db, 'Luz');
  await empezado(db);
  await tarifa(db, gaby, 25000);
  await sueldo(db, luz, 300000, { createdAt: at('2026-12-20', '10:00') });
  await clase(db, st, '2027-01-04', '08:00', { vinieron: 2 });
  const vacia = await claseSuya(db, st, id, '2027-01-05', '08:00');

  await decide(db, e, vacia, gaby, `${nombre} avisó, le deben $250`, true);
  await decide(db, e, vacia, gaby, `${nombre} no avisó el 5 de enero`);
  const otra = await claseSuya(db, st, id, '2027-01-06', '08:00');
  await decide(db, e, otra, gaby, `Solo venía ${nombre}`);
  await regresarClase(db, e, { claseId: otra, vio: await viva(db, otra) }, EL10);
  await ponerBono(db, e, { id: randomUUID(), coachId: gaby, periodo: ENE1, cents: 50000, motivo: `Atendió a ${nombre} 2 veces, $250 cada una` }, EL10);
  const sobra = randomUUID();
  await ponerBono(db, e, { id: sobra, coachId: gaby, periodo: ENE1, cents: 100, motivo: `De más, por ${nombre}` }, EL10);
  await quitarBono(db, e, sobra, EL10);
  await escribirVisto(db, e, { coachId: luz, periodo: ENE1, cents: 280000, motivo: `Faltó el 7; ${nombre} se quedó sola` }, EL10);
  await escribirVisto(db, e, { coachId: luz, periodo: ENE1, cents: 290000, motivo: `Faltó medio día; ${nombre} se quedó sola` }, EL10);

  const primero = await cerrar(db, e, ENE1, EL20);
  const suFoto = async (cierreId: string, coachId: string) =>
    (await db.select({ id: nominaCierreCoach.id }).from(nominaCierreCoach).where(and(eq(nominaCierreCoach.cierreId, cierreId), eq(nominaCierreCoach.coachId, coachId))))[0].id;
  const cierreCoachId = await suFoto(primero, luz);
  const [uno, dos, tres] = [randomUUID(), randomUUID(), randomUUID()];
  await marcarPagada(db, e, { envio: uno, cierreCoachId, fecha: '2027-01-16', como: { forma: 'efectivo' }, nota: `Se lo dio ${nombre}` }, EL20);
  await corregirPagada(db, e, { envio: dos, vio: uno, cierreCoachId, fecha: '2027-01-17', como: null, nota: `Se lo dio ${nombre} el 17` }, EL20);
  await quitarPagada(db, e, { cierreCoachId, vio: dos }, EL20);
  await marcarPagada(db, e, { envio: tres, cierreCoachId, fecha: '2027-01-18', como: null, nota: `Lo recogió ${nombre} el 18/01/2027` }, EL20);

  const corrige = async (motivo: string) => {
    const correccion = randomUUID();
    const vioCorrecciones = (await db.execute(sql`select id from nomina_correccion where cierre_id = ${primero} and coach_id = ${gaby}`)).rows.map((x) => (x as { id: string }).id);
    await ponerCorreccion(db, e, { id: correccion, cierreId: primero, coachId: gaby, cents: 2000, motivo, entraA: ENE2, vio: {}, vioCorrecciones }, EL20);
    return correccion;
  };
  await corrige(`Le faltaron $20 por ${nombre}`);
  await quitarCorreccion(db, e, await corrige(`Otra por ${nombre}`), EL20);
  // Dos clases que aparecen después de cerrar: una se queda sin pagar y la otra se regresa.
  const tarde = await claseSuya(db, st, id, '2027-01-08', '09:00');
  await noPagar(db, e, { cierreId: primero, coachId: gaby, claseId: tarde, motivo: `${nombre} canceló a las 8:50` });
  const segundo = await cerrar(db, e, ENE2, at('2027-02-01', '10:00'));
  const ultima = await claseSuya(db, st, id, '2027-01-09', '09:00');
  await regresarLote(db, e, await noPagar(db, e, { cierreId: primero, coachId: gaby, claseId: ultima, motivo: `${nombre} no llegó a las 9:00` }), EL20);
  // Lo de un periodo abierto también se quita de la bitácora.
  const FEB1: PeriodoN = { ...ENE1, desde: '2027-02-01', hasta: '2027-02-15' };
  await escribirVisto(db, e, { coachId: luz, periodo: FEB1, cents: 100, motivo: `Prueba de ${nombre}` }, FEB2);
  const { rows } = await db.execute(sql`select id from nomina_sueldo_periodo where desde = '2027-02-01'`);
  await quitarSueldoDePeriodo(db, e, (rows[0] as { id: string }).id, FEB2);
  return { id, e, gaby, luz, primero, segundo, vacia, tarde };
}

/** Todo lo del pago a coaches y su bitácora, renglón por renglón. */
export async function todoLoDelPago(db: DbOrTx): Promise<Record<string, string[]>> {
  const { rows } = await db.execute(sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_name like 'nomina%' order by 1`);
  const out: Record<string, string[]> = {};
  for (const { t } of rows as { t: string }[]) out[t] = (await db.execute(sql`select row_to_json(x)::text as j from ${sql.identifier(t)} x order by 1`)).rows.map((r) => (r as { j: string }).j);
  out.bitacora = (await db.execute(sql`select row_to_json(x)::text as j from audit_log x where action like 'nomina.%' order by created_at, id`)).rows.map((r) => (r as { j: string }).j);
  return out;
}
