import { eq } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { TOPE_NOMINA_CENTS, nominaSueldo, nominaSueldoPeriodo } from '@/db/schema';
import { addDays, isRealDate, studioDate } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { diaDeMes } from '@/lib/fechas-es';
import { joinEs } from '@/lib/text';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { enNomina } from './candado';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, coachesCon, datosDeCoach, leerBase, nombresDe, yaCerrado, type Base } from './leer';
import { antesDelTope, claveDe, periodoEn, periodosHasta, porDesde } from './periodos';
import { anotar, delAl, pesos, textoCorto } from './textos';
import type { BaseSueldo, Cada, LoEscrito, PeriodoN, Sueldo, SueldoEscrito, SueldoVisto } from './tipos';
import { elQueVale, loMismoEscrito, mismaBase, sueldoDe, sueldoVisto } from './vigente';

/*
 * Escribir sueldos (spec 4c §4.1 y §4.3): el que sigue para adelante, «Sin sueldo desde…» y lo que toca en un solo periodo.
 * No se editan: se agrega otro, y se quita el que no haya entrado en un cierre.
 */

/** Cualquier ficha: a la que ya salió también se le paga lo que dio. */
export function nombreDe(base: Base, coachId: string): string {
  const nombre = nombresDe(base).get(coachId);
  if (nombre === undefined) throw new NominaError('NO_EXISTE');
  return nombre;
}
export const quienEs = (e: Equipo, now: Date) => ({ por: e.name, porId: e.id, createdAt: now });
/** Un día que manda la pantalla, sin un año mal escrito: se revisa antes del candado. */
const esDia = (dia: string, now: Date) => isRealDate(dia) && antesDelTope(dia, studioDate(now));
export const cantidad = (cents: number, desde: number) => Number.isInteger(cents) && cents >= desde && cents <= TOPE_NOMINA_CENTS;

type Nuevo = Pick<Sueldo, 'cada' | 'cents'>;
/** Si puede mandar en los mismos periodos: «Sin sueldo» vale para las dos frecuencias. */
const compiten = (a: Pick<Sueldo, 'cada'>, b: Pick<Sueldo, 'cada'>) => a.cada === null || b.cada === null || a.cada === b.cada;

/**
 * En el primer periodo de todos se guarda sin día, y así se mueve con el inicio. Menos si el inicio se movió más allá de otro
 * ya escrito: ese sí tiene día y le ganaría al nuevo.
 */
function diaParaGuardar(base: Base, suyos: readonly Sueldo[], nuevo: Nuevo, dia: string): string | null {
  const { inicio } = calendarioDe(base);
  return dia === inicio && !suyos.some((s) => s.desde !== null && s.desde <= inicio && compiten(s, nuevo)) ? null : dia;
}

/** Los periodos hasta que ya nada se mueve: el que sigue al del último cambio, del último sueldo o de hoy, por si caen a medio periodo. */
function periodosDe(base: Base, coachId: string, hoy: string): PeriodoN[] {
  const cal = calendarioDe(base);
  const ultimo = [...cal.frecuencias, ...datosDeCoach(base, coachId).sueldos].reduce((h, x) => (x.desde !== null && x.desde > h ? x.desde : h), hoy < cal.inicio ? cal.inicio : hoy);
  return periodosHasta(cal, coachId, addDays(periodoEn(cal, coachId, ultimo)!.hasta, 1));
}
/** El primer periodo abierto de esa frecuencia con «Falta su sueldo», también uno por venir de un cambio pendiente. */
function primeroQueFalta(base: Base, coachId: string, cada: Cada, hoy: string): PeriodoN | null {
  const d = datosDeCoach(base, coachId);
  const cerrado = yaCerrado(base, [coachId]);
  const ps = periodosDe(base, coachId, hoy);
  return ps.find((p, i) => p.cada === cada && !cerrado(p.desde) && sueldoDe(ps.slice(0, i + 1), d).tipo === 'falta') ?? null;
}
/** El periodo que empieza ese día, si sigue abierto. */
function empiezaEl(base: Base, coachId: string, dia: string): PeriodoN {
  const p = periodoEn(calendarioDe(base), coachId, dia);
  if (yaCerrado(base, [coachId])(dia)) throw new NominaError('PERIODO_CERRADO');
  if (p?.desde !== dia) throw new NominaError('NO_ES_INICIO');
  return p;
}

/** `base` con uno más, como quedaría al guardarlo: es el último que se escribió. */
const conOtro = (base: Base, coachId: string, nuevo: Nuevo, dia: string, now: Date): Base => ({
  ...base,
  sueldos: [...base.sueldos, { id: '', orden: Infinity, coachId, ...nuevo, desde: diaParaGuardar(base, base.sueldos.filter((s) => s.coachId === coachId), nuevo, dia), dia: studioDate(now) }],
});

const elSueldo = (s: Nuevo) => `${pesos(s.cents!)} por ${s.cada}`;
/** Lo que valía en ese periodo, esté o no en el equipo; antes de empezar, lo último escrito. */
function comoEstaba(base: Base, coachId: string, dia: string | null): string {
  const d = datosDeCoach(base, coachId);
  if (dia === null) {
    const ultimo = [...d.sueldos].sort(porDesde).at(-1);
    return ultimo?.cents ? elSueldo(ultimo) : 'sin sueldo';
  }
  const ps = periodosHasta(calendarioDe(base), coachId, dia);
  const s = sueldoDe(ps, { ...d, salidas: [] });
  return s.tipo === 'sin' ? 'sin sueldo' : s.tipo === 'falta' ? 'faltaba escribirlo' : elSueldo({ cada: ps.at(-1)!.cada, cents: s.deCents });
}

/** Guarda la fila con su renglón. `dia`: el primero de su periodo, o null antes de empezar. `yDespues`: lo que se le agrega al renglón. */
async function agregar(tx: Tx, e: Equipo, base: Base, coachId: string, nuevo: Nuevo, dia: string | null, now: Date, yDespues = ''): Promise<string> {
  const suyos = base.sueldos.filter((s) => s.coachId === coachId);
  const inicio = base.cal?.inicio ?? null;
  const desde = dia === null ? null : diaParaGuardar(base, suyos, nuevo, dia);
  // Dos toques: otro igual, desde el mismo periodo, no cambia nada, y al quitar uno seguiría el otro.
  const manda = suyos.filter((s) => (s.desde ?? inicio) === dia && compiten(s, nuevo)).sort(porDesde).at(-1);
  if (manda?.cents === nuevo.cents && manda.cada === nuevo.cada) throw new NominaError('SIN_CAMBIOS');
  const [{ id }] = await tx.insert(nominaSueldo).values({ coachId, ...nuevo, desde, ...quienEs(e, now) }).returning({ id: nominaSueldo.id });
  const nombre = nombreDe(base, coachId);
  const que = nuevo.cents === null ? `Dejó a ${nombre} sin sueldo` : `Le puso a ${nombre} un sueldo de ${elSueldo(nuevo)}`;
  await anotar(tx, e, 'nomina.sueldo', id, `${que} desde el ${dia === null || dia === inicio ? 'primer periodo' : diaDeMes(dia)}; antes, ${comoEstaba(base, coachId, dia)}${yDespues}`);
  return id;
}

/** Sin `desde`: el primer periodo de esa frecuencia que lo pide. Si falta el sueldo, se acepta ese, o uno anterior si con eso deja de faltar. */
export async function ponerSueldo(db: Db, e: Equipo, i: { coachId: string; cada: Cada; cents: number; desde?: string }, now: Date): Promise<{ id: string }> {
  puedeNomina(e, 'editar');
  if (!cantidad(i.cents, 1) || (i.cada !== 'semana' && i.cada !== 'quincena') || (i.desde !== undefined && !esDia(i.desde, now))) throw new NominaError('DATOS');
  return enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    nombreDe(base, i.coachId);
    let dia: string | null = null;
    // Antes de empezar no hay periodos: vale desde el primero.
    if (base.cal || base.cierres.length > 0 || i.desde !== undefined) {
      const falta = primeroQueFalta(base, i.coachId, i.cada, studioDate(now));
      const p = i.desde === undefined ? falta : empiezaEl(base, i.coachId, i.desde);
      if (p?.cada !== i.cada) throw new NominaError('NO_ES_INICIO');
      if (falta) {
        // Uno desde un periodo posterior nunca le quita la falta.
        const con = conOtro(base, i.coachId, { cada: i.cada, cents: i.cents }, p.desde, now);
        if (sueldoDe(periodosHasta(calendarioDe(base), i.coachId, falta.desde), datosDeCoach(con, i.coachId)).tipo === 'falta') throw new NominaError('NO_ES_INICIO');
      }
      dia = p.desde;
    }
    return { id: await agregar(tx, e, base, i.coachId, { cada: i.cada, cents: i.cents }, dia, now) };
  });
}

type Frena = { sueldo: Pick<Sueldo, 'id' | 'cada' | 'cents' | 'desde'>; periodo: PeriodoN };
/** Qué pasa con los sueldos ya escritos para después de ese día: desde cuándo vale cada uno, y cuáles dejan un periodo en falta. */
function despuesDe(base: Base, coachId: string, desde: string, hoy: string): { siguen: { dia: string; sueldo: Sueldo }[]; frenan: Frena[] } {
  const d = datosDeCoach(base, coachId);
  const siguen: { dia: string; sueldo: Sueldo }[] = [];
  const frenan: Frena[] = [];
  periodosDe(base, coachId, hoy).forEach((p, i, ps) => {
    if (p.desde < desde) return;
    const v = elQueVale(ps, i, d);
    if (v.tipo === 'vale' && siguen.at(-1)?.sueldo !== v.sueldo) siguen.push({ dia: p.desde, sueldo: v.sueldo });
    if (v.tipo !== 'falta' || !v.sueldo) return;
    const { id, cada, cents, desde: suDia } = v.sueldo;
    if (!frenan.some((x) => x.sueldo.id === id)) frenan.push({ sueldo: { id, cada, cents, desde: suDia }, periodo: p });
  });
  return { siguen, frenan };
}

/**
 * Lo escrito a mano para un periodo no se borra, ni aquí ni al quitar un sueldo: mientras no lleva sueldo no se usa (§4.3).
 * `despues`: el primer día de cada periodo en que empieza a valer otro ya escrito. `frenan`: los que no valen y dejan un periodo
 * en «Falta su sueldo», con el primero de esos.
 */
export async function sinSueldoDesde(db: Db, e: Equipo, i: { coachId: string; desde: string }, now: Date): Promise<{ id: string; despues: string[]; frenan: Frena[] }> {
  puedeNomina(e, 'editar');
  if (!esDia(i.desde, now)) throw new NominaError('DATOS');
  return enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    nombreDe(base, i.coachId);
    empiezaEl(base, i.coachId, i.desde);
    const nuevo = { cada: null, cents: null };
    const { siguen, frenan } = despuesDe(conOtro(base, i.coachId, nuevo, i.desde, now), i.coachId, i.desde, studioDate(now));
    const frases = [
      ...(siguen.length > 0 ? [`. Después sigue ${joinEs(siguen.map(({ dia, sueldo }) => `el de ${elSueldo(sueldo)} desde el ${diaDeMes(dia)}`))}`] : []),
      ...frenan.map(({ sueldo, periodo }) => `. Falta su sueldo ${delAl(periodo)}, por el de ${elSueldo(sueldo)} desde el ${diaDeMes(sueldo.desde!)}`),
    ];
    const id = await agregar(tx, e, base, i.coachId, nuevo, i.desde, now, frases.join(''));
    return { id, despues: siguen.map((x) => x.dia), frenan };
  });
}

/** Solo si no ha entrado en ningún cierre. Uno que ya no está cuenta como quitado. `now` no se lee: eso lo dicen los cierres. */
export const quitarSueldo: (db: Db, e: Equipo, id: string, now: Date) => Promise<void> = async (db, e, id) => {
  puedeNomina(e, 'editar');
  if (!isUuid(id)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const s = base.sueldos.find((x) => x.id === id);
    if (!s) return;
    // Sin día, va antes que todos: con el primer periodo cerrado ya no se quita.
    if (yaCerrado(base, [s.coachId])(s.desde ?? '')) throw new NominaError('PERIODO_CERRADO');
    await tx.delete(nominaSueldo).where(eq(nominaSueldo.id, id));
    const nombre = nombreDe(base, s.coachId);
    await anotar(tx, e, 'nomina.sueldo_quitar', id, `Quitó el ${s.cents === null ? `«Sin sueldo» de ${nombre}` : `sueldo de ${nombre} de ${elSueldo(s)}`} desde el ${s.desde === null ? 'primer periodo' : diaDeMes(s.desde)}`);
  });
};

const loEscrito = (x: LoEscrito) => `${pesos(x.cents)}${x.motivo ? ` («${x.motivo}»)` : ''}`;
const quitado = (base: Base, x: SueldoEscrito) => `Quitó lo escrito para ${nombreDe(base, x.coachId)} ${delAl(x)}, ${loEscrito(x)}`;

/** «$3,000 por quincena, con los días fuera del equipo del 10 al 15 de enero». */
const laBase = (cada: Cada, b: BaseSueldo) => {
  const tramos = b.fuera === '' ? [] : b.fuera.split(',').map((t) => delAl({ desde: t.slice(0, 10), hasta: t.slice(-10) }));
  return `${elSueldo({ cada, cents: b.deCents })}${tramos.length > 0 ? `, con los días fuera del equipo ${joinEs(tramos)}` : ''}`;
};

/**
 * El sueldo de un solo periodo que ya empezó: cuánto toca en uno incompleto, sin motivo, o el cambio en uno completo, con él.
 * Escribirlo otra vez reemplaza su fila; la misma cantidad, cuando está por confirmar, la confirma sobre lo de hoy. `vio`: lo
 * que se veía (`sueldoVisto`): su sueldo, los días fuera, si iba completo y lo escrito, o null. Si ya no es eso, `CAMBIO` con lo de ahora en `datos`.
 */
export async function escribirSueldoDePeriodo(db: Db, e: Equipo, i: { coachId: string; periodo: PeriodoN; cents: number; motivo: string | null; vio: Omit<SueldoVisto, 'escrito'> & { escrito: LoEscrito | null } }, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  const motivo = textoCorto(i.motivo) || null;
  if (!cantidad(i.cents, 0) || !esDia(i.periodo.desde, now)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const cal = calendarioDe(base);
    if (!coachesCon(base, i.periodo).includes(i.coachId)) throw new NominaError('NO_EXISTE');
    const ps = periodosHasta(cal, i.coachId, i.periodo.desde);
    const { desde, hasta, cada } = ps.at(-1)!;
    if (cierresDe(base).has(claveDe({ desde, hasta, cada }))) throw new NominaError('PERIODO_CERRADO');
    if (desde > studioDate(now)) throw new NominaError('NO_HA_EMPEZADO');
    const s = sueldoDe(ps, datosDeCoach(base, i.coachId));
    if (s.tipo === 'falta') throw new NominaError('FALTA_SUELDO');
    if (s.tipo === 'sin') throw new NominaError('NO_LLEVA_SUELDO');
    const hoy: BaseSueldo = { deCents: s.deCents, fuera: s.fuera };
    const ahora = sueldoVisto(s)!;
    if (!mismaBase(i.vio, hoy) || i.vio.incompleto !== ahora.incompleto) throw new NominaError('CAMBIO', ahora);
    // Dos toques: ya vale justo eso, y lo que se veía es lo de antes del primero.
    if (s.escrito && loMismoEscrito(s.escrito, { cents: i.cents, motivo })) return;
    if (!loMismoEscrito(i.vio.escrito, ahora.escrito)) throw new NominaError('CAMBIO', ahora);
    if (s.tipo === 'completo') {
      if (motivo === null) throw new NominaError('FALTA_MOTIVO');
      // Solo «cuánto toca» puede ser $0: en uno completo, no tener sueldo es «Sin sueldo desde…».
      if (i.cents === 0) throw new NominaError('DATOS');
    } else if (motivo !== null) throw new NominaError('CAMBIO', ahora);
    const w = nominaSueldoPeriodo;
    const fila = { cents: i.cents, motivo, ...hoy, ...quienEs(e, now) };
    const [{ id }] = await tx.insert(w).values({ coachId: i.coachId, desde, hasta, cada, ...fila }).onConflictDoUpdate({ target: [w.coachId, w.desde, w.hasta, w.cada], set: fila }).returning({ id: w.id });
    const nombre = nombreDe(base, i.coachId);
    if (s.porConfirmar?.cents === i.cents) {
      const con = motivo === null ? '' : `: «${motivo}»`;
      await anotar(tx, e, 'nomina.sueldo_periodo', id, `Confirmó ${pesos(i.cents)} para ${nombre} ${delAl({ desde, hasta })}, de su sueldo de ${laBase(cada, hoy)}${con}; antes, ${loEscrito(s.porConfirmar)}, de ${laBase(cada, s.porConfirmar)}`);
      return;
    }
    const frase = motivo === null
      ? `Escribió cuánto le toca a ${nombre} ${delAl({ desde, hasta })}, de su sueldo de ${elSueldo({ cada, cents: s.deCents })}: ${pesos(i.cents)}`
      : `Cambió el sueldo de ${nombre} ${delAl({ desde, hasta })} a ${pesos(i.cents)}: «${motivo}»`;
    await anotar(tx, e, 'nomina.sueldo_periodo', id, `${frase}; antes, ${ahora.escrito ? loEscrito(ahora.escrito) : motivo === null ? 'sin escribir' : pesos(s.deCents)}`);
  });
}

/**
 * El completo regresa a su sueldo; el incompleto se vuelve a pedir. Uno que ya no está cuenta como quitado. `vio`: la cantidad y
 * el motivo que se veían; escribir encima conserva la fila, así que el id solo no basta. `now` no se lee.
 */
export const quitarSueldoDePeriodo: (db: Db, e: Equipo, i: { id: string; vio: LoEscrito }, now: Date) => Promise<void> = async (db, e, { id, vio }) => {
  puedeNomina(e, 'editar');
  if (!isUuid(id)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const base = await leerBase(tx);
    const x = base.escritos.find((y) => y.id === id);
    if (!x) return;
    if (yaCerrado(base, [x.coachId])(x.desde)) throw new NominaError('PERIODO_CERRADO');
    if (!loMismoEscrito(vio, x)) throw new NominaError('CAMBIO', { escrito: { id, cents: x.cents, motivo: x.motivo } });
    await tx.delete(nominaSueldoPeriodo).where(eq(nominaSueldoPeriodo.id, id));
    await anotar(tx, e, 'nomina.sueldo_periodo_quitar', id, quitado(base, x));
  });
};
