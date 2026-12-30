import { and, asc, count, eq, gte, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import {
  booking, classSession, nominaBono, nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaCorreccion, nominaDiferencia, nominaFrecuencia, nominaPago, nominaRegla,
  nominaSalida, nominaSueldo, nominaSueldoPeriodo, nominaTarifa, teamMember,
} from '@/db/schema';
import { cupoSql } from '@/lib/booking/cupo';
import { studioDate, studioTime } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { getReglasNomina, type ReglasNomina } from './ajustes-guardados';
import { calcularCoach, type DatosCoach } from './calcular';
import { NominaError } from './errores';
import { claveDe, diaCerrado, periodosHasta, type Cierres } from './periodos';
import type { Ajustes, Calendario, ClaseN, CuentaCoach, CuentaPeriodo, Decision, Freno, PeriodoN, Regla, Renglon, Salida, Sueldo, SueldoEscrito, Tarifa } from './tipos';

/*
 * La lectura del pago a coaches (spec 4c §11). Las tablas de lo que se escribe a mano son chicas y se leen enteras
 * (`leerBase`); lo de cada día, de todo el rango de una vez (`leerDatos`): el número de consultas no depende de cuántas
 * coaches, clases o periodos haya. Una consulta tras otra, porque también corre dentro de una transacción. Nada de aquí
 * toma candados.
 */

/** Todo menos las clases: son tablas chicas y se leen enteras. `cal` null: sin empezar. */
export type Base = {
  reglasNomina: ReglasNomina; cal: Calendario | null; tarifas: Tarifa[]; sueldos: Sueldo[]; escritos: SueldoEscrito[]; salidas: Salida[]; reglas: Regla[];
  /** Todas las fichas, por nombre, también las que ya salieron: a ellas se las cubrió, o dieron clases. */
  coaches: { id: string; nombre: string; enEquipo: boolean; instructora: boolean }[];
  cierres: { id: string; periodo: PeriodoN }[];
};
/** Los días, sin hora: `desde` y `hasta` entran los dos. */
type Rango = { desde: string; hasta: string };
type DeCerrados = DatosCoach['deCerrados'][number];
/** Lo que cae en unos días, de todas las coaches. `deCerrados`: correcciones, diferencias que se pasaron y clases que no se pagan. */
export type Datos = { clases: ClaseN[]; bonos: (DatosCoach['bonos'][number] & { coachId: string })[]; deCerrados: { coachId: string; dia: string; renglon: DeCerrados }[] };

export const porNombre = (a: { nombre: string; id: string }, b: { nombre: string; id: string }) => a.nombre.localeCompare(b.nombre, 'es') || a.id.localeCompare(b.id);
const porFecha = (a: PeriodoN, b: PeriodoN) => (claveDe(a) < claveDe(b) ? -1 : 1);

export async function leerBase(db: DbOrTx): Promise<Base> {
  const reglasNomina = await getReglasNomina(db);
  const f = nominaFrecuencia;
  const frecuencias = await db.select({ id: f.id, orden: f.orden, coachId: f.coachId, cada: f.cada, desde: f.desde }).from(f).orderBy(f.orden);
  const t = nominaTarifa;
  const tarifas = await db.select({ id: t.id, orden: t.orden, coachId: t.coachId, cents: t.cents, desde: t.desde, hasta: t.hasta }).from(t).orderBy(t.orden);
  const s = nominaSueldo;
  const sueldos = await db.select({ id: s.id, orden: s.orden, coachId: s.coachId, cada: s.cada, cents: s.cents, desde: s.desde, createdAt: s.createdAt }).from(s).orderBy(s.orden);
  const w = nominaSueldoPeriodo;
  const escritos = await db.select({ id: w.id, coachId: w.coachId, desde: w.desde, hasta: w.hasta, cada: w.cada, cents: w.cents, motivo: w.motivo, deCents: w.deCents, fuera: w.fuera }).from(w).orderBy(w.desde);
  const salidas = await db.select().from(nominaSalida).orderBy(nominaSalida.salioAt);
  const r = nominaRegla;
  const reglas = await db
    .select({ id: r.id, orden: r.orden, condicion: r.condicion, n: r.n, por: r.por, dias: r.dias, horas: r.horas, cents: r.cents, coachIds: r.coachIds, desde: r.desde, hasta: r.hasta })
    .from(r)
    .orderBy(r.orden);
  const fichas = await db.select({ id: teamMember.id, nombre: teamMember.name, kind: teamMember.kind, removedAt: teamMember.removedAt }).from(teamMember);
  const c = nominaCierre;
  const cierres = await db.select({ id: c.id, desde: c.desde, hasta: c.hasta, cada: c.cada, corto: c.corto }).from(c).orderBy(c.desde, c.hasta, c.cada);
  return {
    reglasNomina,
    cal: reglasNomina.inicio === null ? null : { inicio: reglasNomina.inicio, frecuencias },
    tarifas,
    sueldos: sueldos.map(({ createdAt, ...x }) => ({ ...x, dia: studioDate(createdAt) })),
    escritos,
    salidas: salidas.map((x) => ({ coachId: x.coachId, salio: studioDate(x.salioAt), volvio: x.volvioAt && studioDate(x.volvioAt) })),
    reglas,
    coaches: fichas.map((x) => ({ id: x.id, nombre: x.nombre, enEquipo: x.removedAt === null, instructora: x.kind === 'instructora' })).sort(porNombre),
    cierres: cierres.map(({ id, ...periodo }) => ({ id, periodo })),
  };
}

const enRango = (r: Rango) => and(gte(classSession.localDate, r.desde), lte(classSession.localDate, r.hasta));
const reservasEn = (status: 'tomada' | 'falta') => count(sql`case when ${booking.status} = ${status} then 1 end`);

/**
 * Las clases de esos días como están hoy, menos las que quitó un horario nuevo (spec §4.4). La misma cuenta que Reportes
 * (`reportes/clases.ts`): «vinieron» trae a las sin marcar, y quien canceló, a tiempo o tarde, no cuenta.
 */
export async function leerClases(db: DbOrTx, r: Rango): Promise<ClaseN[]> {
  const cerrada = sql<boolean>`(${classSession.status} = 'programada' and ${classSession.closedAt} is not null)`;
  const filas = await db
    .select({
      id: classSession.id, dia: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId, titularId: classSession.coachTitularId, status: classSession.status, cerrada,
      lugares: sql<number>`coalesce(${classSession.cupo}, ${cupoSql(classSession.id)})`.mapWith(Number),
      // Solo de las que ya se cerraron: de una por dar o cancelada no hay cupo que guardar.
      aproximado: sql<boolean>`(${cerrada} and (${classSession.cupo} is null or ${classSession.cupoAproximado}))`,
      vinieron: reservasEn('tomada'), faltaron: reservasEn('falta'), sinMarcar: count(sql`case when ${booking.status} = 'tomada' and ${booking.attendance} is null then 1 end`),
    })
    .from(classSession)
    .leftJoin(booking, eq(booking.classId, classSession.id))
    // Una sin origen es de antes de guardarlo: cuenta como cancelada a mano.
    .where(and(enRango(r), or(eq(classSession.status, 'programada'), isNull(classSession.cancelOrigen), ne(classSession.cancelOrigen, 'horario'))))
    .groupBy(classSession.id)
    .orderBy(classSession.startsAt, classSession.id);
  const n = nominaClase;
  const decididas = await db
    .select({ id: n.id, claseId: n.claseId, coachId: n.coachId, tipo: n.tipo, estado: n.estado, pagar: n.pagar, motivo: n.motivo, por: n.por })
    .from(n)
    .innerJoin(classSession, eq(classSession.id, n.claseId))
    .where(and(isNull(n.anuladaAt), enRango(r)));
  const deClase = Map.groupBy(decididas, (d) => d.claseId);
  return filas.map(({ startsAt, status, cerrada, ...c }) => {
    const estado = status === 'cancelada' ? 'cancelada' : !cerrada ? 'por_dar' : c.vinieron > 0 ? 'dada' : 'vacia';
    // Vale para la clase como estaba. La base anula la que ya no; aquí se compara por si cambió entre las dos lecturas.
    const suyas = (deClase.get(c.id) ?? []).filter((d) => d.coachId === c.coachId);
    const pago = suyas.find((d) => d.tipo === 'pago' && d.estado === estado);
    const decision: Decision | null = pago ? { id: pago.id, pagar: pago.pagar!, motivo: pago.motivo!, por: pago.por } : null;
    return { ...c, hora: studioTime(startsAt), estado, decision, noSuplencia: suyas.some((d) => d.tipo === 'suplencia') };
  });
}

/** Las clases, los bonos a mano y lo que viene de periodos cerrados, de todo el rango de una vez. */
export async function leerDatos(db: DbOrTx, r: Rango): Promise<Datos> {
  const clases = await leerClases(db, r);
  const b = nominaBono;
  const bonos = await db
    .select({ id: b.id, coachId: b.coachId, dia: b.dia, cents: b.cents, motivo: b.motivo })
    .from(b)
    .where(and(gte(b.dia, r.desde), lte(b.dia, r.hasta)))
    .orderBy(b.dia, b.createdAt, b.id);
  const de = { desde: nominaCierre.desde, hasta: nominaCierre.hasta, cada: nominaCierre.cada, corto: nominaCierre.corto };
  const x = nominaCorreccion;
  const correcciones = await db
    .select({ id: x.id, coachId: x.coachId, dia: x.dia, cents: x.cents, motivo: x.motivo, de })
    .from(x)
    .innerJoin(nominaCierre, eq(nominaCierre.id, x.cierreId))
    .where(and(gte(x.dia, r.desde), lte(x.dia, r.hasta)))
    .orderBy(x.createdAt, x.id);
  const d = nominaDiferencia;
  const diferencias = await db
    .select({ id: d.id, coachId: d.coachId, dia: sql<string>`${d.dia}`, que: d.que, cents: d.cents, detalle: d.detalle, motivo: nominaClase.motivo, de })
    .from(d)
    .innerJoin(nominaCierre, eq(nominaCierre.id, d.cierreId))
    .leftJoin(nominaClase, eq(nominaClase.id, d.decisionId))
    // «No pagarla» solo se ve mientras su decisión siga viva (spec §11).
    .where(and(gte(d.dia, r.desde), lte(d.dia, r.hasta), or(eq(d.que, 'paso'), and(eq(d.que, 'no_pagada'), isNull(nominaClase.anuladaAt)))))
    // Lo de un mismo envío, por el día de su clase; al final, el bono por número de clases, que no tiene.
    .orderBy(d.createdAt, d.lote, sql`${d.detalle} ->> 'dia'`, d.clave, d.id);
  return {
    clases,
    bonos,
    deCerrados: [
      ...correcciones.map(({ id, coachId, dia, ...c }) => ({ coachId, dia, renglon: { tipo: 'correccion' as const, clave: `correccion:${id}`, ...c } })),
      ...diferencias.map((c) => ({
        coachId: c.coachId, dia: c.dia,
        renglon: { tipo: c.que === 'no_pagada' ? ('no_pagada' as const) : ('diferencia' as const), clave: `diferencia:${c.id}`, cents: c.cents, de: c.de, causa: c.detalle.causa, motivo: c.motivo },
      })),
    ],
  };
}

/** El calendario, o `SIN_EMPEZAR`. Para lo que solo se puede ya empezado. */
export function calendarioDe(base: Base): Calendario {
  if (!base.cal) throw new NominaError('SIN_EMPEZAR');
  return base.cal;
}
export const cierresDe = (base: Base): Cierres => new Set(base.cierres.map((c) => claveDe(c.periodo)));
/**
 * Los días cerrados de cualquiera de esas coaches, estén o no en el equipo; `[]`, de todas, como en una regla. Sin cierres no
 * hay ninguno; con cierres y sin poder leer el inicio, no se sabe cuáles son: no se guarda.
 */
export function yaCerrado(base: Base, coachIds: readonly string[]): (dia: string) => boolean {
  const cierres = cierresDe(base);
  if (cierres.size === 0) return () => false;
  const cal = calendarioDe(base);
  const ids = coachIds.length > 0 ? coachIds : base.coaches.map((c) => c.id);
  return (dia) => ids.some((id) => diaCerrado(cal, id, cierres, dia));
}
export const nombresDe = (base: Base): ReadonlyMap<string, string> => new Map(base.coaches.map((c) => [c.id, c.nombre]));

const ajustesDe = ({ reglasNomina: { contarFaltas, pagarVacias } }: Base): Ajustes => ({ contarFaltas, pagarVacias });

/** Lo escrito para una coach, todavía sin sus clases, sus bonos ni lo de periodos cerrados. */
export function datosDeCoach(base: Base, coachId: string): DatosCoach {
  const suyo = <T extends { coachId: string }>(xs: readonly T[]) => xs.filter((x) => x.coachId === coachId);
  return {
    coachId, nombre: base.coaches.find((c) => c.id === coachId)?.nombre ?? '', tarifas: suyo(base.tarifas), sueldos: suyo(base.sueldos), escritos: suyo(base.escritos), salidas: suyo(base.salidas),
    reglas: base.reglas, ajustes: ajustesDe(base), clases: [], bonos: [], deCerrados: [],
  };
}

/** Los periodos de cada coach hasta un día, y de quién es cada uno. Se arma una vez por lectura: recorrerlos cuesta. */
function agendaDe(base: Base, dia: string) {
  const cal = base.cal;
  const suyos = new Map(cal ? base.coaches.map((c) => [c.id, periodosHasta(cal, c.id, dia)]) : []);
  const de = new Map<string, { periodo: PeriodoN; coaches: { id: string; ps: PeriodoN[] }[] }>();
  for (const [id, todos] of suyos) {
    todos.forEach((periodo, i) => {
      const clave = claveDe(periodo);
      if (!de.has(clave)) de.set(clave, { periodo, coaches: [] });
      de.get(clave)!.coaches.push({ id, ps: todos.slice(0, i + 1) });
    });
  }
  return { suyos, de };
}
type Agenda = ReturnType<typeof agendaDe>;

/** Las coaches que tienen exactamente ese periodo, estén o no en el equipo. Vacío: ese periodo no existe. */
export const coachesCon = (base: Base, p: PeriodoN): string[] => (agendaDe(base, p.desde).de.get(claveDe(p))?.coaches ?? []).map((c) => c.id);

/** La cuenta de un periodo con lo ya leído. Para ver «y si»: con otra `base` (otros ajustes, otra tarifa), los mismos `datos`. */
export function cuentaCon(base: Base, p: PeriodoN, datos: Datos, agenda: Agenda = agendaDe(base, p.desde)): CuentaPeriodo {
  const suyo = agenda.de.get(claveDe(p));
  const periodo = suyo?.periodo ?? p;
  const reglas = base.reglas.filter((r) => (r.desde === null || r.desde <= periodo.hasta) && (r.hasta === null || r.hasta >= periodo.desde));
  const nombres = nombresDe(base);
  const porCoach = <T extends { coachId: string; dia: string }>(xs: readonly T[]) => Map.groupBy(xs.filter((x) => x.dia >= periodo.desde && x.dia <= periodo.hasta), (x) => x.coachId);
  const [clases, bonos, deCerrados] = [porCoach(datos.clases), porCoach(datos.bonos), porCoach(datos.deCerrados)];
  const seVe = new Set(base.coaches.flatMap((c) => (c.enEquipo && c.instructora ? [c.id] : [])));
  const coaches = (suyo?.coaches ?? [])
    .map(({ id, ps }) =>
      calcularCoach(ps, { ...datosDeCoach(base, id), reglas, clases: clases.get(id) ?? [], bonos: bonos.get(id) ?? [], deCerrados: (deCerrados.get(id) ?? []).map((x) => x.renglon) }, nombres))
    // Con un freno también: a quien ya salió y le falta su sueldo se le cerraría en $0.
    .filter((c) => tieneAlgo(c) || seVe.has(c.coachId));
  return { periodo, coaches, totalCents: coaches.reduce((n, c) => n + c.totalCents, 0), ajustes: ajustesDe(base), reglas };
}
const tieneAlgo = (c: CuentaCoach) => c.renglones.length > 0 || c.frenos.length > 0;

/**
 * Un periodo como va hoy, de las coaches que tienen exactamente ese: las instructoras del equipo y quien tenga algún renglón
 * o freno. `now` no se lee: que una clase ya pasó lo dice que el reloj la haya cerrado.
 */
export const cuentaDePeriodo: (db: DbOrTx, base: Base, p: PeriodoN, now: Date) => Promise<CuentaPeriodo> = async (db, base, p) => cuentaCon(base, p, await leerDatos(db, p));

/**
 * Los periodos sin cerrar de antes de `p` que tienen sus coaches. Frenan los que tienen algo; los que no, se cierran con él, y
 * por eso cuentan también los de antes de las coaches de esos: así lo cerrado de cada una siempre va seguido.
 */
function deAntes(agenda: Agenda, cierres: Cierres, p: PeriodoN, conAlgo: (q: PeriodoN) => boolean): { conAlgo: PeriodoN[]; enBlanco: PeriodoN[] } {
  const vistos = new Set<string>();
  const out = { conAlgo: [] as PeriodoN[], enBlanco: [] as PeriodoN[] };
  const porRevisar = [p];
  for (const q of porRevisar) {
    for (const { id } of agenda.de.get(claveDe(q))?.coaches ?? []) {
      for (const a of agenda.suyos.get(id)!) {
        const clave = claveDe(a);
        if (a.desde >= q.desde) break;
        if (cierres.has(clave) || vistos.has(clave)) continue;
        vistos.add(clave);
        if (conAlgo(a)) out.conAlgo.push(a);
        else {
          out.enBlanco.push(a);
          porRevisar.push(a);
        }
      }
    }
  }
  return { conAlgo: out.conAlgo.sort(porFecha), enBlanco: out.enBlanco.sort(porFecha) };
}
/** De la primera a la última fecha de unos periodos (al menos uno), para leerlos de una vez con `leerDatos`. */
export const rangoDe = (ps: readonly PeriodoN[]): Rango => ({ desde: ps.reduce((d, p) => (p.desde < d ? p.desde : d), ps[0].desde), hasta: ps.reduce((h, p) => (p.hasta > h ? p.hasta : h), ps[0].hasta) });

/** Lo que `cerrarPeriodo` necesita de los de antes: `conAlgo` frena y `enBlanco` se cierra junto, en $0. Del más viejo al más nuevo. */
export async function anterioresAbiertos(db: DbOrTx, base: Base, p: PeriodoN): Promise<{ conAlgo: PeriodoN[]; enBlanco: PeriodoN[] }> {
  const agenda = agendaDe(base, p.desde);
  const cierres = cierresDe(base);
  // Sin leer nada, los que podrían ser: casi siempre no hay ninguno.
  const quiza = deAntes(agenda, cierres, p, () => false).enBlanco;
  if (quiza.length === 0) return { conAlgo: [], enBlanco: [] };
  const datos = await leerDatos(db, rangoDe(quiza));
  return deAntes(agenda, cierres, p, (q) => cuentaCon(base, q, datos, agenda).coaches.some(tieneAlgo));
}

/** Los cinco motivos de la spec §7, en su orden. */
function frenosCon({ periodo, coaches }: CuentaPeriodo, anteriores: readonly PeriodoN[], now: Date): Freno[] {
  const frenos: Freno[] = [];
  // Sin terminar, las que faltan por dar no son «sin cerrar»: con decir que no termina basta.
  if (studioDate(now) <= periodo.hasta) frenos.push({ tipo: 'no_termina', hasta: periodo.hasta });
  else {
    const clases = coaches.flatMap((c) => c.renglones).filter((r) => r.tipo === 'clase' && r.clase.estado === 'por_dar').length;
    if (clases > 0) frenos.push({ tipo: 'clase_sin_cerrar', clases });
  }
  return [...frenos, ...anteriores.map((p) => ({ tipo: 'anterior_abierto' as const, periodo: p })), ...coaches.flatMap((c) => c.frenos)];
}
export async function frenosDePeriodo(tx: DbOrTx, base: Base, cuenta: CuentaPeriodo, now: Date): Promise<Freno[]> {
  if (!base.cal) return [{ tipo: 'sin_empezar' }];
  return frenosCon(cuenta, (await anterioresAbiertos(tx, base, cuenta.periodo)).conAlgo, now);
}

/** Los periodos de todas las coaches que ya empezaron y no se han cerrado, del más viejo al más nuevo. */
export function abiertosHasta(base: Base, now: Date, agenda: Agenda = agendaDe(base, studioDate(now))): PeriodoN[] {
  const cierres = cierresDe(base);
  return [...agenda.de.values()].map((x) => x.periodo).filter((p) => p.desde <= studioDate(now) && !cierres.has(claveDe(p))).sort(porFecha);
}
/** Los abiertos con su cuenta y lo que falta para cerrarlos. Sin empezar, ninguno. */
export async function periodosAbiertos(db: Db, e: Equipo, now: Date): Promise<{ periodo: PeriodoN; cuenta: CuentaPeriodo; frenos: Freno[] }[]> {
  puedeNomina(e, 'ver');
  const base = await leerBase(db);
  const agenda = agendaDe(base, studioDate(now));
  const cierres = cierresDe(base);
  const abiertos = abiertosHasta(base, now, agenda);
  if (abiertos.length === 0) return [];
  const datos = await leerDatos(db, rangoDe(abiertos));
  const cuentas = new Map(abiertos.map((p) => [claveDe(p), cuentaCon(base, p, datos, agenda)]));
  return [...cuentas.values()]
    .map((cuenta) => ({ periodo: cuenta.periodo, cuenta }))
    // Uno que ya nadie del equipo lleva, y en el que nadie tuvo nada, no se enseña.
    .filter((x) => x.cuenta.coaches.length > 0)
    .map((x) => ({ ...x, frenos: frenosCon(x.cuenta, deAntes(agenda, cierres, x.periodo, (q) => cuentas.get(claveDe(q))!.coaches.some(tieneAlgo)).conAlgo, now) }));
}

export type PeriodoCerrado = {
  cierreId: string; periodo: PeriodoN; por: string; cuando: string; totalCents: number; ajustes: Ajustes; reglas: Regla[];
  coaches: (Omit<CuentaCoach, 'frenos' | 'sueldoVisto'> & {
    cierreCoachId: string;
    pago: { envio: string; fecha: string; transferenciaCents: number | null; efectivoCents: number | null; otroCents: number | null; nota: string | null; por: string; corregidaPor: string | null } | null;
  })[];
};
/** Un periodo cerrado, tal como quedó en su foto, con lo que se anotó de cada pago. */
export async function periodoCerrado(db: Db, e: Equipo, cierreId: string): Promise<PeriodoCerrado> {
  puedeNomina(e, 'ver');
  const [c] = isUuid(cierreId) ? await db.select().from(nominaCierre).where(eq(nominaCierre.id, cierreId)) : [];
  if (!c) throw new NominaError('NO_EXISTE');
  const filas = await db.select().from(nominaCierreCoach).leftJoin(nominaPago, eq(nominaPago.cierreCoachId, nominaCierreCoach.id)).where(eq(nominaCierreCoach.cierreId, cierreId));
  const renglones = await db
    .select({ cierreCoachId: nominaCierreRenglon.cierreCoachId, datos: nominaCierreRenglon.datos })
    .from(nominaCierreRenglon)
    .innerJoin(nominaCierreCoach, eq(nominaCierreCoach.id, nominaCierreRenglon.cierreCoachId))
    .where(eq(nominaCierreCoach.cierreId, cierreId))
    .orderBy(asc(nominaCierreRenglon.lugar));
  const deCoach = Map.groupBy(renglones, (r) => r.cierreCoachId);
  return {
    cierreId, periodo: { desde: c.desde, hasta: c.hasta, cada: c.cada, corto: c.corto }, por: c.por, cuando: c.createdAt.toISOString(), totalCents: c.totalCents,
    ajustes: { contarFaltas: c.contarFaltas, pagarVacias: c.pagarVacias }, reglas: c.reglas,
    coaches: filas
      .map(({ nomina_cierre_coach: x, nomina_pago: p }) => ({
        cierreCoachId: x.id, coachId: x.coachId, nombre: x.nombre, totalCents: x.totalCents, clases: x.clases, suplencias: x.suplencias,
        sueldoCents: x.sueldoCents, clasesCents: x.clasesCents, reglasCents: x.reglasCents, bonosCents: x.bonosCents, ajustesCents: x.ajustesCents,
        renglones: (deCoach.get(x.id) ?? []).map((r): Renglon => r.datos),
        pago: p && { envio: p.envio, fecha: p.fecha, transferenciaCents: p.transferenciaCents, efectivoCents: p.efectivoCents, otroCents: p.otroCents, nota: p.nota, por: p.por, corregidaPor: p.corregidaPor },
      }))
      .sort((a, b) => porNombre({ nombre: a.nombre, id: a.coachId }, { nombre: b.nombre, id: b.coachId })),
  };
}
