import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from '@/db';
import { TOPE_NOMINA_CENTS, nominaRegla } from '@/db/schema';
import { HORA } from '@/lib/booking/class-move';
import { addDays, isRealDate, studioDate, timeLabel } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { DIAS, diaDeMes } from '@/lib/fechas-es';
import { capitalizar, joinEs, plural } from '@/lib/text';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, cuentaCon, leerBase, leerDatos, rangoDe, type Base } from './leer';
import { antesDelTope, claveDe, diaCerrado, periodoEn } from './periodos';
import { anotar, pesos } from './textos';
import type { PeriodoN, Regla } from './tipos';

/*
 * Escribir las reglas de bono (spec 4c §5.1 a §5.3). Una regla no se edita: se termina y se empieza otra. Los días cerrados
 * de sus coaches no cambian nunca; con «todas», manda la que más lleva cerrado.
 */

export type ReglaNueva = Omit<Regla, 'id' | 'orden' | 'hasta'>;

/* Los mismos casos que `nomina_regla_datos_check`: cada condición trae solo sus datos. */
const dia = z.string().refine(isRealDate);
const cuantas = z.int32().min(1);
const comun = { cents: z.int().min(1).max(TOPE_NOMINA_CENTS), coachIds: z.array(z.guid()), desde: dia };
const sinDatos = { n: z.null(), por: z.null(), dias: z.tuple([]), horas: z.tuple([]) };
const reglaSchema = z.discriminatedUnion('condicion', [
  z.object({ ...comun, ...sinDatos, condicion: z.enum(['vinieron', 'por_alumna']), n: cuantas }),
  z.object({ ...comun, ...sinDatos, condicion: z.enum(['se_lleno', 'cubrio']) }),
  z.object({ ...comun, ...sinDatos, condicion: z.literal('dia_hora'), dias: z.array(z.int().min(0).max(6)), horas: z.array(z.string().regex(HORA)) }).refine((r) => r.dias.length + r.horas.length > 0),
  z.object({ ...comun, ...sinDatos, condicion: z.literal('n_clases'), n: cuantas, por: z.enum(['semana', 'quincena']), desde: dia.nullable() }),
]);
const sinRepetir = <T extends string | number>(xs: readonly T[]): T[] => [...new Set(xs)].sort((a, b) => (a < b ? -1 : 1));
/** Las listas, sin repetidos y en orden: así dos reglas iguales se ven iguales. */
function revisada(r: ReglaNueva, now: Date): ReglaNueva {
  const leida = reglaSchema.safeParse(r);
  if (!leida.success || (leida.data.desde !== null && !antesDelTope(leida.data.desde, studioDate(now)))) throw new NominaError('DATOS');
  const x = leida.data;
  return { ...x, dias: sinRepetir(x.dias), horas: sinRepetir(x.horas), coachIds: sinRepetir(x.coachIds) };
}
/** Lo que paga y a quién, sin sus días. */
const queDa = (r: ReglaNueva) => JSON.stringify([r.condicion, r.n, r.por, sinRepetir(r.dias), sinRepetir(r.horas), r.cents, sinRepetir(r.coachIds)]);
const exigeId = (id: string): void => {
  if (!isUuid(id)) throw new NominaError('DATOS');
};

/** Para cualquiera de sus coaches, estén o no en el equipo. */
function cerradoPara(base: Base, r: Pick<Regla, 'coachIds'>): (dia: string) => boolean {
  const cierres = cierresDe(base);
  // Sin empezar no hay nada cerrado. Si hay cierres y no se pudo leer el inicio, no se sabe qué días son: no se guarda.
  if (cierres.size === 0) return () => false;
  const cal = calendarioDe(base);
  const ids = r.coachIds.length > 0 ? r.coachIds : base.coaches.map((c) => c.id);
  return (d) => ids.some((id) => diaCerrado(cal, id, cierres, d));
}
/** El periodo de ese día de cada una; con «todas», también el de las que lleguen después. */
function periodosEn(base: Base, r: Pick<Regla, 'coachIds'>, d: string): PeriodoN[] {
  const cal = calendarioDe(base);
  return (r.coachIds.length > 0 ? r.coachIds : [null, ...base.coaches.map((c) => c.id)]).flatMap((id) => periodoEn(cal, id, d) ?? []);
}
/** Desde qué día puede contar. «N clases o más» sin día, o con uno de antes del inicio, desde el inicio; '' si no se ha empezado. */
function empiezaEl({ cal }: Base, r: Pick<Regla, 'condicion' | 'desde'>): string {
  const inicio = r.condicion === 'n_clases' ? (cal?.inicio ?? '') : '';
  return r.desde !== null && r.desde > inicio ? r.desde : inicio;
}

/** Revisa la nueva contra lo que hay y devuelve el `desde` que se guarda. */
function desdeParaGuardar(base: Base, r: ReglaNueva): string | null {
  const instructoras = new Set(base.coaches.flatMap((c) => (c.instructora ? [c.id] : [])));
  if (!r.coachIds.every((id) => instructoras.has(id))) throw new NominaError('NO_EXISTE');
  const cerrado = cerradoPara(base, r);
  const desde = r.desde ?? base.cal?.inicio;
  if (desde === undefined) return null;
  if (cerrado(desde)) throw new NominaError('DIA_CERRADO');
  if (r.condicion !== 'n_clases') return desde;
  if (!periodosEn(base, r, desde).some((p) => p.cada === r.por && p.desde === desde)) throw new NominaError('NO_ES_INICIO');
  // En el primero de todos va sin día, como el sueldo: se mueve con el inicio.
  return desde === calendarioDe(base).inicio ? null : desde;
}
/** Si queda en `hasta`, o si nunca llegó a valer y se borra. */
function alTerminar(base: Base, r: Regla, hasta: string): 'termina' | 'borra' {
  if (cerradoPara(base, r)(addDays(hasta, 1))) throw new NominaError('DIA_CERRADO');
  if (r.condicion === 'n_clases') calendarioDe(base);
  if (hasta < empiezaEl(base, r)) return 'borra';
  if (r.condicion === 'n_clases') {
    // Al terminar un periodo, sin cortarle a ninguna uno de los que sí cuentan: ese se quedaría sin bono.
    const suyos = periodosEn(base, r, hasta);
    if (!suyos.some((p) => p.hasta === hasta) || suyos.some((p) => p.cada === r.por && p.hasta !== hasta)) throw new NominaError('NO_ES_INICIO');
  }
  return 'termina';
}

const NOMBRE: Record<Regla['condicion'], (r: ReglaNueva) => string> = {
  vinieron: (r) => `Vinieron ${r.n} o más`,
  por_alumna: (r) => `Cada alumna desde la ${r.n}.ª`,
  se_lleno: () => 'La clase se llenó',
  dia_hora: (r) => capitalizar([joinEs(r.dias.map((d) => DIAS[d])), joinEs(r.horas.map(timeLabel))].filter(Boolean).join(', ')),
  cubrio: () => 'Cubrió a otra coach',
  n_clases: (r) => `${plural(r.n!, 'clase', 'clases')} o más en la ${r.por}`,
};
/** «Vinieron 4 o más»: $50 por clase, para todas las coaches, desde el 16 de enero. */
function como(base: Base, r: ReglaNueva): string {
  const cada = r.condicion === 'por_alumna' ? 'alumna' : (r.por ?? 'clase');
  const quienes = r.coachIds.length === 0 ? 'todas las coaches' : joinEs(base.coaches.flatMap((c) => (r.coachIds.includes(c.id) ? [c.nombre] : [])));
  return `«${NOMBRE[r.condicion](r)}»: ${pesos(r.cents)} por ${cada}, para ${quienes}, desde el ${r.desde === null ? 'primer periodo' : diaDeMes(r.desde)}`;
}

async function agregar(tx: Tx, e: Equipo, base: Base, r: ReglaNueva, now: Date): Promise<{ id: string; r: ReglaNueva }> {
  const nueva = { ...r, desde: desdeParaGuardar(base, r) };
  // Dos toques: otra igual no pagaría nada más, y al terminar una seguiría la otra.
  if (base.reglas.some((x) => x.hasta === null && x.desde === nueva.desde && queDa(x) === queDa(nueva))) throw new NominaError('SIN_CAMBIOS');
  const [{ id }] = await tx.insert(nominaRegla).values({ ...nueva, porQuien: e.name, porId: e.id, createdAt: now }).returning({ id: nominaRegla.id });
  return { id, r: nueva };
}
const laRegla = (base: Base, id: string): Regla => {
  const r = base.reglas.find((x) => x.id === id);
  if (!r) throw new NominaError('NO_EXISTE');
  return r;
};

export async function ponerRegla(db: Db, e: Equipo, r: ReglaNueva, now: Date): Promise<{ id: string }> {
  puedeNomina(e, 'editar');
  const pedida = revisada(r, now);
  return enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const { id, r: nueva } = await agregar(tx, e, base, pedida, now);
    await anotar(tx, e, 'nomina.regla', id, `Puso la regla ${como(base, nueva)}`);
    return { id };
  });
}

/** La de antes termina la víspera de la nueva, o se borra si nunca llegó a valer. La nueva va sin último día. */
export async function cambiarRegla(db: Db, e: Equipo, i: { id: string; nueva: ReglaNueva }, now: Date): Promise<{ id: string }> {
  puedeNomina(e, 'editar');
  exigeId(i.id);
  const pedida = revisada(i.nueva, now);
  return enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const r = laRegla(base, i.id);
    const { id, r: nueva } = await agregar(tx, e, base, pedida, now);
    const [antes, desde] = [empiezaEl(base, r), empiezaEl(base, nueva)];
    if (r.hasta === null && desde >= antes && queDa(r) === queDa(nueva)) throw new NominaError('SIN_CAMBIOS');
    let que: string;
    const vispera = desde === '' ? '' : addDays(desde, -1);
    if (r.hasta !== null && r.hasta <= vispera) que = `que ya terminaba el ${diaDeMes(r.hasta)}`;
    else if (desde === '' || alTerminar(base, r, vispera) === 'borra') {
      await tx.delete(nominaRegla).where(eq(nominaRegla.id, r.id));
      que = 'que se borró';
    } else {
      await tx.update(nominaRegla).set({ hasta: vispera }).where(eq(nominaRegla.id, r.id));
      que = `que termina el ${diaDeMes(vispera)}${r.hasta === null ? '' : ` y no el ${diaDeMes(r.hasta)}`}`;
    }
    await anotar(tx, e, 'nomina.regla_cambiar', id, `Cambió la regla ${como(base, r)}, ${que}, por ${como(base, nueva)}`);
    return { id };
  });
}

/** `hasta` null la deja otra vez sin fin: es el «Deshacer». `vioHasta`: el que tenía en la pantalla. Antes de su primer día, la borra. */
export const terminarRegla: (db: Db, e: Equipo, i: { id: string; hasta: string | null; vioHasta: string | null }, now: Date) => Promise<void> = async (db, e, i, now) => {
  puedeNomina(e, 'editar');
  exigeId(i.id);
  if (i.hasta !== null && (!dia.safeParse(i.hasta).success || !antesDelTope(i.hasta, studioDate(now)))) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const r = laRegla(base, i.id);
    if (r.hasta !== i.vioHasta) throw new NominaError('CAMBIO', { hasta: r.hasta });
    if (r.hasta === i.hasta) throw new NominaError('SIN_CAMBIOS');
    // Una que terminó dentro de lo cerrado no se alarga: volvería a valer en días que ya se pagaron.
    if (r.hasta !== null && cerradoPara(base, r)(addDays(r.hasta, 1))) throw new NominaError('DIA_CERRADO');
    if (i.hasta !== null && alTerminar(base, r, i.hasta) === 'borra') return borrar(tx, e, base, r);
    await tx.update(nominaRegla).set({ hasta: i.hasta }).where(eq(nominaRegla.id, r.id));
    const antes = r.hasta === null ? 'sin último día' : `terminaba el ${diaDeMes(r.hasta)}`;
    await anotar(tx, e, 'nomina.regla_terminar', r.id, `La regla ${como(base, r)}, ${i.hasta === null ? 'ya no tiene último día' : `termina el ${diaDeMes(i.hasta)}`}; antes, ${antes}`);
  });
};

async function borrar(tx: Tx, e: Equipo, base: Base, r: Regla): Promise<void> {
  await tx.delete(nominaRegla).where(eq(nominaRegla.id, r.id));
  await anotar(tx, e, 'nomina.regla_borrar', r.id, `Borró la regla ${como(base, r)}${r.hasta === null ? '' : ` hasta el ${diaDeMes(r.hasta)}`}`);
}
/** Solo si no ha entrado en ningún cierre. Una que ya no está cuenta como borrada. `now` no se lee: eso lo dicen los cierres. */
export const borrarRegla: (db: Db, e: Equipo, id: string, now: Date) => Promise<void> = async (db, e, id) => {
  puedeNomina(e, 'editar');
  exigeId(id);
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const r = base.reglas.find((x) => x.id === id);
    if (!r) return;
    if (cerradoPara(base, r)(empiezaEl(base, r))) throw new NominaError('DIA_CERRADO');
    await borrar(tx, e, base, r);
  });
};

/** Para «en este periodo ya no cuenta»: cuántas clases lleva cada una en su periodo de hoy, y quién ya la había ganado. */
export async function quienLaLleva(db: Db, e: Equipo, r: Pick<Regla, 'n' | 'por' | 'coachIds'>, now: Date): Promise<{ coachId: string; nombre: string; van: number; ganada: boolean }[]> {
  puedeNomina(e, 'ver');
  const { n, por } = r;
  if (!cuantas.safeParse(n).success || por === null) throw new NominaError('DATOS');
  const base = await leerBase(db);
  const { cal } = base;
  if (!cal) return [];
  const suyos = base.coaches.flatMap(({ id }) => {
    const p = r.coachIds.length === 0 || r.coachIds.includes(id) ? periodoEn(cal, id, studioDate(now)) : null;
    return p?.cada === por ? [{ id, p }] : [];
  });
  if (suyos.length === 0) return [];
  const periodos = new Map(suyos.map(({ p }) => [claveDe(p), p]));
  const datos = await leerDatos(db, rangoDe([...periodos.values()]));
  const cuentas = new Map([...periodos].map(([clave, p]) => [clave, cuentaCon(base, p, datos)]));
  return suyos.flatMap(({ id, p }) => {
    const c = cuentas.get(claveDe(p))!.coaches.find((x) => x.coachId === id);
    return c ? [{ coachId: id, nombre: c.nombre, van: c.clases, ganada: c.clases >= n! }] : [];
  });
}
