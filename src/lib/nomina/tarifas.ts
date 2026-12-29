import { and, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaDiferencia, nominaTarifa } from '@/db/schema';
import { addDays, isRealDate, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { diaDeMes } from '@/lib/fechas-es';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { calcularClase } from './calcular';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, datosDeCoach, leerBase, leerClases, yaCerrado, type Base } from './leer';
import { antesDelTope, claveDe, diaCercano, periodosHasta, porDesde, primerAbierto } from './periodos';
import { cantidad, nombreDe, quienEs } from './sueldos';
import { anotar, delAl, pesos } from './textos';
import type { Ajustes, ClaseN, Tarifa } from './tipos';
import { sueldoDe, tarifaDe } from './vigente';

/*
 * Escribir tarifas (spec 4c §4.1). No se editan: se agrega otra con su día. En un día cerrado solo entra la que paga una clase
 * que se le anotó después a quien no tenía ni tarifa ni sueldo, y termina con esos días.
 */

type Pedida = { coachId: string; cents: number | null; desde: string };

const suTarifa = (tarifas: readonly Tarifa[], dia: string) => tarifaDe(tarifas, dia)?.cents ?? null;
/** Si ese día, hasta `ultimo`, tiene tarifa (también de $0), o su periodo lleva sueldo o le falta el nuevo. */
function loQueTiene(base: Base, coachId: string, ultimo: string): (dia: string) => boolean {
  const d = datosDeCoach(base, coachId);
  const ps = periodosHasta(calendarioDe(base), coachId, ultimo);
  const conSueldo = new Map<number, boolean>();
  return (dia) => {
    if (suTarifa(d.tarifas, dia) !== null) return true;
    const i = ps.findIndex((p) => p.desde <= dia && dia <= p.hasta);
    if (i === -1) return false;
    if (!conSueldo.has(i)) conSueldo.set(i, sueldoDe(ps.slice(0, i + 1), d).tipo !== 'sin');
    return conSueldo.get(i)!;
  };
}

/** El día que sale puesto. `inicio`: el puesto en la pantalla, si todavía no se empieza. */
export async function sugerirTarifa(db: Db, e: Equipo, i: { coachId: string; inicio?: string }, now: Date): Promise<string> {
  puedeNomina(e, 'ver');
  const hoy = studioDate(now);
  if (i.inicio !== undefined && !(isRealDate(i.inicio) && diaCercano(i.inicio, hoy))) throw new NominaError('DATOS');
  const base = await leerBase(db);
  nombreDe(base, i.coachId);
  if (base.cal || base.cierres.length > 0) {
    const abierto = primerAbierto(calendarioDe(base), i.coachId, cierresDe(base)).desde;
    return primerDia(loQueTiene(base, i.coachId, hoy), abierto, hoy) ?? hoy;
  }
  // Sin empezar todavía no hay frecuencia: cualquier sueldo escrito cuenta, porque llevaría ese o le faltaría el suyo.
  const inicio = i.inicio ?? hoy;
  const { tarifas, sueldos } = datosDeCoach(base, i.coachId);
  const conSueldo = ([...sueldos].sort(porDesde).at(-1)?.cents ?? null) !== null;
  return primerDia((dia) => suTarifa(tarifas, dia) !== null || conSueldo, inicio, hoy) ?? (inicio > hoy && suTarifa(tarifas, hoy) === null ? inicio : hoy);
}
/** Si hoy no tiene, el primero sin nada, de `desde` a hoy; null si lo que sale es hoy. */
function primerDia(tiene: (dia: string) => boolean, desde: string, hoy: string): string | null {
  if (tiene(hoy)) return null;
  for (let dia = desde; dia <= hoy; dia = addDays(dia, 1)) if (!tiene(dia)) return dia;
  return null;
}

const exige = (i: Pedida, now: Date): void => {
  if (!isRealDate(i.desde) || !antesDelTope(i.desde, studioDate(now)) || (i.cents !== null && !cantidad(i.cents, 0))) throw new NominaError('DATOS');
};
/** Revisa la pedida contra lo que hay. `hasta`: el último día cerrado seguido sin tarifa ni sueldo, o null si empieza en uno abierto. */
function revisar(base: Base, i: Pedida): string | null {
  nombreDe(base, i.coachId);
  if (base.cierres.length === 0) return null;
  const cal = calendarioDe(base);
  // Con algún cierre el inicio ya no se mueve, y antes de él no hay periodos.
  if (i.desde < cal.inicio) throw new NominaError('DIA_CERRADO');
  const cerrado = yaCerrado(base, [i.coachId]);
  if (!cerrado(i.desde)) return null;
  const tiene = loQueTiene(base, i.coachId, primerAbierto(cal, i.coachId, cierresDe(base)).desde);
  if (i.cents === null || tiene(i.desde)) throw new NominaError('DIA_CERRADO');
  let hasta = i.desde;
  for (let dia = addDays(hasta, 1); cerrado(dia) && !tiene(dia); dia = addDays(dia, 1)) hasta = dia;
  return hasta;
}

/** De las clases ya dadas de esos días, en cuántas la tarifa que se paga sería otra: una por dar todavía no paga nada. */
async function lasQueCambian(db: DbOrTx, base: Base, i: Pedida, hasta: string | null, now: Date): Promise<number> {
  if (!base.cal) return 0;
  const rango = { desde: i.desde < base.cal.inicio ? base.cal.inicio : i.desde, hasta: hasta ?? studioDate(now) };
  if (rango.desde > rango.hasta) return 0;
  const { tarifas, ajustes } = datosDeCoach(base, i.coachId);
  const con: Tarifa[] = [...tarifas, { id: '', orden: Number.MAX_SAFE_INTEGER, ...i, hasta }];
  const cambian = (await leerClases(db, rango)).filter((c) => c.coachId === i.coachId && suTarifa(tarifas, c.dia) !== suTarifa(con, c.dia));
  const cuantas = (suyas: readonly ClaseN[], ajustesEl: (dia: string) => Ajustes) =>
    suyas.filter((c) => calcularClase(c, { tarifaCents: null, conSueldo: false, reglas: [], ajustes: ajustesEl(c.dia), nombreTitular: null }).pagaTarifa).length;
  if (hasta === null || cambian.length === 0) return cuantas(cambian, () => ajustes);
  // Las de su foto se quedan con la tarifa de ese día, también vacía; las demás, con los ajustes de su cierre (spec §8.1).
  const r = nominaCierreRenglon;
  const suFoto = await db.select({ id: r.claseId }).from(r).innerJoin(nominaCierreCoach, eq(nominaCierreCoach.id, r.cierreCoachId)).where(and(eq(nominaCierreCoach.coachId, i.coachId), inArray(r.claseId, cambian.map((c) => c.id))));
  const c = nominaCierre;
  const cierres = await db.select({ desde: c.desde, hasta: c.hasta, cada: c.cada, contarFaltas: c.contarFaltas, pagarVacias: c.pagarVacias }).from(c).where(and(lte(c.desde, hasta), gte(c.hasta, i.desde)));
  const deCierre = new Map(cierres.map((x) => [claveDe(x), x]));
  const ps = periodosHasta(base.cal, i.coachId, hasta);
  return cuantas(cambian.filter((x) => !suFoto.some((f) => f.id === x.id)), (dia) => deCierre.get(claveDe(ps.find((p) => p.desde <= dia && dia <= p.hasta)!)) ?? ajustes);
}

/** Cuántas clases ya dadas cambian, y hasta qué día valdría si es para días cerrados. */
export async function verTarifa(db: Db, e: Equipo, i: Pedida, now: Date): Promise<{ clases: number; hasta: string | null }> {
  puedeNomina(e, 'ver');
  exige(i, now);
  const base = await leerBase(db);
  const hasta = revisar(base, i);
  return { clases: await lasQueCambian(db, base, i, hasta, now), hasta };
}

/** «de $250 por clase desde el 16 de enero», o «para días ya cerrados, del 4 al 15 de enero». */
const como = (t: Pick<Tarifa, 'cents' | 'desde' | 'hasta'>) => `${pesos(t.cents!)} por clase ${t.hasta === null ? `desde el ${diaDeMes(t.desde)}` : `para días ya cerrados, ${delAl({ desde: t.desde, hasta: t.hasta })}`}`;

/** `cents` null: «Sin tarifa desde…». `despues`: los días en que ya hay otra escrita. Siguen valiendo desde ahí. */
export async function ponerTarifa(db: Db, e: Equipo, i: Pedida, now: Date): Promise<{ id: string; despues: string[] }> {
  puedeNomina(e, 'editar');
  exige(i, now);
  return enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const hasta = revisar(base, i);
    const { nombre, tarifas } = datosDeCoach(base, i.coachId);
    const sigue = tarifas.filter((t) => t.hasta === null).sort(porDesde);
    // Dos toques: otra igual desde el mismo día no cambia nada, y al quitar una seguiría la otra.
    if (hasta === null && sigue.filter((t) => t.desde === i.desde).at(-1)?.cents === i.cents) throw new NominaError('SIN_CAMBIOS');
    const { coachId, cents, desde } = i;
    const [{ id }] = await tx.insert(nominaTarifa).values({ coachId, cents, desde, hasta, ...quienEs(e, now) }).returning({ id: nominaTarifa.id });
    const antes = suTarifa(tarifas, desde);
    const que = cents === null ? `Dejó a ${nombre} sin tarifa desde el ${diaDeMes(desde)}` : `Le puso a ${nombre} una tarifa de ${como({ cents, desde, hasta })}`;
    await anotar(tx, e, 'nomina.tarifa', id, `${que}; antes, ${antes === null ? 'sin tarifa' : pesos(antes)}`);
    // La de días cerrados no llega hasta las de después. De cada día vale la última que se escribió.
    const porDia = Map.groupBy(hasta === null ? sigue.filter((t) => t.desde > desde) : [], (t) => t.desde);
    return { id, despues: [...porDia].flatMap(([dia, suyas]) => (suyas.at(-1)!.cents === cents ? [] : [dia])) };
  });
}

/** Solo si no ha entrado en ningún cierre; la de días cerrados, si ninguna diferencia que se pasó la usa. Una que ya no está cuenta como quitada. */
export const quitarTarifa: (db: Db, e: Equipo, id: string, now: Date) => Promise<void> = async (db, e, id) => {
  puedeNomina(e, 'editar');
  if (!isUuid(id)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const t = base.tarifas.find((x) => x.id === id);
    if (!t) return;
    if (t.hasta === null) {
      if (yaCerrado(base, [t.coachId])(t.desde)) throw new NominaError('DIA_CERRADO');
    } else {
      const d = nominaDiferencia;
      const dia = sql<string>`${d.detalle} ->> 'dia'`;
      const usan = await tx.select({ id: d.id }).from(d).where(and(eq(d.coachId, t.coachId), eq(d.que, 'paso'), gte(dia, t.desde), lte(dia, t.hasta))).limit(1);
      if (usan.length > 0) throw new NominaError('TARIFA_USADA');
    }
    await tx.delete(nominaTarifa).where(eq(nominaTarifa.id, id));
    const nombre = nombreDe(base, t.coachId);
    await anotar(tx, e, 'nomina.tarifa_quitar', id, t.cents === null ? `Quitó el «Sin tarifa» de ${nombre} desde el ${diaDeMes(t.desde)}` : `Quitó la tarifa de ${nombre} de ${como(t)}`);
  });
};
