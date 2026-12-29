import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { nominaCierre, nominaCierreCoach, nominaCierreRenglon, nominaClase, nominaCorreccion, nominaDiferencia } from '@/db/schema';
import { lockClasses } from '@/lib/booking/core';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { Equipo } from '@/lib/equipo/acceso';
import { claseEnTexto } from '@/lib/equipo/lista';
import { diaConNumero } from '@/lib/fechas-es';
import { joinEs, plural } from '@/lib/text';
import { isUuid } from '@/lib/validation';
import { puedeNomina } from './acceso';
import { calcularClase } from './calcular';
import { enNomina } from './candado';
import { type Decidido, type Falta, faltaDe, losMismos, seEnsena } from './comparar';
import { NominaError } from './errores';
import { calendarioDe, cierresDe, coachesCon, datosDeCoach, leerBase, leerClases, nombresDe, rangoDe, type Base } from './leer';
import { claveDe, diaCerrado, periodosHasta, primerAbierto } from './periodos';
import { bonoDePeriodo } from './reglas';
import { anotar, delAl, pesos, textoCorto } from './textos';
import type { Ajustes, ClaseN, PeriodoN, Regla, Renglon } from './tipos';
import { sueldoDe, tarifaDe } from './vigente';

/*
 * Lo que cambia después de cerrar (spec 4c §8.1). La foto no se mueve: se vuelve a calcular el periodo con las listas y las
 * coaches de hoy, se compara clase por clase, y lo que falta se pasa al periodo abierto o se deja así. Todo sale de una sola
 * lectura del primer al último día cerrado: ninguna consulta por periodo, coach o clase.
 */

export type Causa = Falta & {
  /** Lo que lee la coach, y lo que se guarda: nunca nombra a otra coach ni a una alumna. */
  causa: string;
  /** El día de la clase; null en un bono de periodo. */
  dia: string | null;
  /** Solo para Gerencia, y no se guarda: quién la tiene ahora o de quién era. */
  deQuienEs: string | null;
  puedeNoPagarse: boolean;
};
export type Diferencia = {
  cierreId: string; periodo: PeriodoN; coachId: string; nombre: string; cents: number; sinTarifa: boolean; causas: Causa[]; pasaA: PeriodoN;
  hayCorreccion: boolean;
  /** Los ids de sus correcciones a mano de ese periodo cerrado: se mandan de regreso al decidir. */
  correcciones: string[];
};
/**
 * Lo que se veía de una coach en un periodo cerrado, para no arreglar lo mismo dos veces (spec §8.2). `vio`: cuánto decía cada
 * causa por decidir, o {} si no había diferencia. `vioCorrecciones`: los ids de sus correcciones de ese periodo.
 */
export type Visto = { vio: Record<string, number>; vioCorrecciones: string[] };
type Una = { cierreId: string; coachId: string };

type DeClase = Extract<Renglon, { tipo: 'clase' }>;
type Fila = Decidido & { detalle: { causa: string; dia: string | null } };

const N_CLASES = 'n_clases';
const DE_CLASE = 'clase:';
const suma = (xs: readonly { cents: number }[]) => xs.reduce((n, x) => n + x.cents, 0);

// ---------- lo que lee la coach

type Cual = { dia: string; hora?: string };
const cual = (c: Cual) => `La clase del ${diaConNumero(c.dia)}${c.hora ? `, ${timeLabel(c.hora)}` : ''}`;
const yaNoEsTuya = (c: Cual) => `${cual(c)} ya no está a tu nombre`;
const quedoTuya = (c: Cual) => `${cual(c)} quedó a tu nombre`;

/** Qué cambió desde lo que ya se le pagó: lo de la foto y lo que se le pasó. */
function causaDeClase(c: Cual, x: { cents: number; hoy: ClaseN | undefined; foto: ClaseN | undefined; pasadas: readonly Fila[] }): string {
  const veces = (texto: string) => x.pasadas.filter((p) => p.detalle.causa === texto).length;
  const eraSuya = (x.foto ? 1 : 0) + veces(quedoTuya(c)) - veces(yaNoEsTuya(c)) > 0;
  if (!x.hoy && x.cents < 0) return yaNoEsTuya(c);
  if (x.hoy && !eraSuya && x.cents >= 0) return quedoTuya(c);
  const conLista = (y: ClaseN | undefined) => y?.estado === 'dada' || y?.estado === 'vacia';
  if (conLista(x.foto) && conLista(x.hoy)) return cual(c).replace('La clase', 'Lista corregida');
  // Lo demás (la seña que se quitó después de pasarla, un regreso a medias) no se explica de más.
  return `${cual(c)} ahora vale ${x.cents < 0 ? 'menos' : 'más'}`;
}
function causaDeN(cents: number, van: number, gana: Regla | undefined, suyas: readonly Regla[]): string {
  const n = cents > 0 ? gana?.n : suyas.map((r) => r.n!).filter((m) => m > van).sort((a, b) => a - b)[0];
  if (!n) return 'Cambió tu bono por número de clases';
  return `${cents > 0 ? 'Llegas' : 'Ya no llegas'} a ${plural(n, 'clase', 'clases')}`;
}

// ---------- la lectura

/** Las correcciones a mano, de quién es cada una; con `solo`, las de una coach en un periodo cerrado. */
export async function leerCorrecciones(db: DbOrTx, solo?: Una): Promise<(Una & { id: string })[]> {
  const x = nominaCorreccion;
  return db.select({ id: x.id, cierreId: x.cierreId, coachId: x.coachId }).from(x).where(solo && and(eq(x.cierreId, solo.cierreId), eq(x.coachId, solo.coachId))).orderBy(x.createdAt, x.id);
}

async function leerCerrados(db: DbOrTx, base: Base, solo?: Una) {
  const cierres = base.cierres.filter((c) => !solo || c.id === solo.cierreId);
  if (cierres.length === 0) return null;
  const rango = rangoDe(cierres.map((c) => c.periodo));
  const clases = await leerClases(db, rango);
  // También los de otra frecuencia que tocan esos días: los lugares pueden estar en la foto de la otra coach.
  const c = nominaCierre;
  const enRango = and(lte(c.desde, rango.hasta), gte(c.hasta, rango.desde));
  const como = await db.select({ id: c.id, reglas: c.reglas, contarFaltas: c.contarFaltas, pagarVacias: c.pagarVacias }).from(c).where(enRango);
  const r = nominaCierreRenglon;
  const renglones = await db
    .select({ cierreId: nominaCierreCoach.cierreId, coachId: nominaCierreCoach.coachId, datos: r.datos })
    .from(r)
    .innerJoin(nominaCierreCoach, eq(nominaCierreCoach.id, r.cierreCoachId))
    .innerJoin(c, eq(c.id, nominaCierreCoach.cierreId))
    .where(and(enRango, or(isNotNull(r.claseId), eq(r.clave, N_CLASES))))
    .orderBy(c.desde, c.hasta, c.cada, r.lugar);
  const d = nominaDiferencia;
  const decididas = await db
    .select({ cierreId: d.cierreId, coachId: d.coachId, clave: d.clave, que: d.que, cents: d.cents, detalle: d.detalle })
    .from(d)
    .where(solo && and(eq(d.cierreId, solo.cierreId), eq(d.coachId, solo.coachId)));
  const corregidas = await leerCorrecciones(db, solo);
  const fotosDeClase = renglones.flatMap(({ coachId, datos }) => (datos.tipo === 'clase' ? [{ coachId, clase: datos.clase }] : []));
  return {
    cierres,
    como: new Map(como.map(({ id, reglas, ...ajustes }): [string, { reglas: Regla[]; ajustes: Ajustes }] => [id, { reglas, ajustes }])),
    claseDe: new Map(clases.map((k) => [k.id, k])), clases: Map.groupBy(clases, (k) => k.coachId), fotosDeClase: Map.groupBy(fotosDeClase, (f) => f.clase.id),
    renglones: Map.groupBy(renglones, deUna), decididas: Map.groupBy(decididas, deUna), corregidas: Map.groupBy(corregidas, deUna),
  };
}
type Leido = NonNullable<Awaited<ReturnType<typeof leerCerrados>>>;
const deUna = (x: Una) => `${x.cierreId}|${x.coachId}`;

/** Las causas de una coach en un periodo cerrado: cada clase y cada bono de periodo, aparte. `ps`: sus periodos hasta ese. */
function causasDe(leido: Leido, base: Base, ps: readonly PeriodoN[], una: Una): Causa[] {
  const { coachId } = una;
  const periodo = ps.at(-1)!;
  const { reglas, ajustes } = leido.como.get(una.cierreId)!;
  const datos = datosDeCoach(base, coachId);
  const nombres = nombresDe(base);
  const suyos = (leido.renglones.get(deUna(una)) ?? []).map((r) => r.datos);
  const foto = new Map(suyos.flatMap((r) => (r.tipo === 'clase' ? [[r.clave, r]] : [])));
  const decididas: Fila[] = leido.decididas.get(deUna(una)) ?? [];
  const conSueldo = sueldoDe(ps, datos).tipo !== 'sin';

  const hoy = new Map<string, DeClase>();
  for (const c of leido.clases.get(coachId) ?? []) {
    if (c.dia < periodo.desde || c.dia > periodo.hasta) continue;
    const f = foto.get(`${DE_CLASE}${c.id}`);
    // En la foto mandan su tarifa (también vacía), su seña y, si quedó como en ella, su decisión; fuera, lo de hoy (spec §8.1).
    const suya = f ? { decision: f.clase.estado === c.estado ? f.clase.decision : null, noSuplencia: f.clase.noSuplencia } : {};
    const { lugares, aproximado } = f?.clase ?? leido.fotosDeClase.get(c.id)?.[0].clase ?? c;
    const r = calcularClase({ ...c, ...suya, lugares, aproximado }, {
      tarifaCents: f ? f.tarifaCents : (tarifaDe(datos.tarifas, c.dia)?.cents ?? null), conSueldo: f !== undefined || conSueldo, reglas, ajustes, nombreTitular: null,
    });
    hoy.set(r.clave, r);
  }

  const orden = (clave: string) => {
    const c = leido.claseDe.get(clave.slice(DE_CLASE.length));
    return c ? `${c.dia} ${c.hora} ${c.id}` : clave;
  };
  const claves = [...new Set([...foto.keys(), ...hoy.keys(), ...decididas.map((x) => x.clave)])].filter((k) => k !== N_CLASES).sort((a, b) => (orden(a) < orden(b) ? -1 : 1));
  const causas = claves.flatMap((clave): Causa[] => {
    const [f, h, id] = [foto.get(clave), hoy.get(clave), clave.slice(DE_CLASE.length)];
    const falta = faltaDe(clave, h?.cents ?? 0, f?.cents ?? 0, h !== undefined && h.sinTarifa && h.pagaTarifa, decididas);
    if (!falta) return [];
    const suyas = decididas.filter((x) => x.clave === clave);
    const ahora = leido.claseDe.get(id);
    const c: Cual = ahora ?? f?.clase ?? { dia: suyas.find((x) => x.detalle.dia !== null)?.detalle.dia ?? periodo.desde };
    const deAntes = leido.fotosDeClase.get(id)?.find((x) => x.coachId !== coachId)?.coachId ?? ahora?.titularId;
    const otra = h ? (f ? null : deAntes) : ahora?.coachId;
    return [{
      ...falta, causa: causaDeClase(c, { cents: falta.cents, hoy: h?.clase, foto: f?.clase, pasadas: suyas.filter((x) => x.que === 'paso') }), dia: c.dia,
      deQuienEs: otra && otra !== coachId ? (nombres.get(otra) ?? null) : null,
      // Con algo de ella ya pasado o dejado así, no: lo que falta ya no es la clase entera.
      puedeNoPagarse: h !== undefined && !f && h.clase.estado === 'vacia' && h.cuenta && falta.cents === h.cents,
    }];
  });

  const van = [...hoy.values()].filter((r) => r.cuenta).length;
  const bono = bonoDePeriodo(reglas, coachId, periodo, van);
  const n = faltaDe(N_CLASES, bono?.cents ?? 0, suyos.find((r) => r.tipo === 'n_clases')?.cents ?? 0, false, decididas);
  if (!n) return causas;
  const suyas = reglas.filter((r) => r.condicion === 'n_clases' && bonoDePeriodo([r], coachId, periodo, r.n!) !== null);
  return [...causas, { ...n, causa: causaDeN(n.cents, van, reglas.find((r) => r.id === bono?.reglaId), suyas), dia: null, deQuienEs: null, puedeNoPagarse: false }];
}

/**
 * Lo que falta por decidir, por coach y periodo cerrado que a ella le tocaba. `solo`: el de una coach. `now` no se lee: lo de
 * hoy lo dice la base.
 */
export const diferencias: (db: DbOrTx, base: Base, now: Date, solo?: Una) => Promise<Diferencia[]> = async (db, base, _now, solo) => {
  const cal = base.cal;
  const leido = cal && (await leerCerrados(db, base, solo));
  if (!cal || !leido) return [];
  const cierres = cierresDe(base);
  const { hasta } = rangoDe(leido.cierres.map((c) => c.periodo));
  const lugar = new Map(leido.cierres.map((c, i) => [claveDe(c.periodo), i]));
  return base.coaches
    .filter((c) => !solo || c.id === solo.coachId)
    .flatMap(({ id: coachId, nombre }) => {
      const ps = periodosHasta(cal, coachId, hasta);
      return ps.flatMap((periodo, i) => {
        const de = lugar.get(claveDe(periodo));
        if (de === undefined) return [];
        const una = { cierreId: leido.cierres[de].id, coachId };
        const causas = causasDe(leido, base, ps.slice(0, i + 1), una);
        if (!seEnsena(causas)) return [];
        const correcciones = (leido.corregidas.get(deUna(una)) ?? []).map((c) => c.id);
        const d: Diferencia = {
          ...una, periodo, nombre, cents: suma(causas), sinTarifa: causas.some((c) => c.sinTarifa), causas, pasaA: primerAbierto(cal, coachId, cierres),
          hayCorreccion: correcciones.length > 0, correcciones,
        };
        return [{ de, d }];
      });
    })
    .sort((a, b) => a.de - b.de)
    .map((x) => x.d);
};

// ---------- lo que se decide

/** El periodo de ese cierre, si es del calendario de esa coach. */
export function cerradoDe(base: Base, { cierreId, coachId }: Una): PeriodoN {
  calendarioDe(base);
  const periodo = base.cierres.find((c) => c.id === cierreId)?.periodo;
  if (!periodo) throw new NominaError('NO_EXISTE');
  if (!coachesCon(base, periodo).includes(coachId)) throw new NominaError('DATOS');
  return periodo;
}
/** El abierto más antiguo de esa coach, que recibe lo de los cerrados, y el día con que entra: hoy, o el último si ya terminó. */
export function abiertoDe(base: Base, coachId: string, now: Date): { periodo: PeriodoN; dia: string } {
  const periodo = primerAbierto(calendarioDe(base), coachId, cierresDe(base));
  const hoy = studioDate(now);
  return { periodo, dia: hoy > periodo.hasta ? periodo.hasta : hoy };
}
const susCausas = (xs: readonly string[]) => joinEs(xs.map((x) => `«${x}»`));

/** Ese envío ya se guardó igual: un doble toque no hace nada. Si trae otra cosa, `CAMBIO`. */
async function yaGuardado(tx: DbOrTx, i: Una & { lote: string }, que: Decidido['que'], clave?: string): Promise<boolean> {
  const filas = await tx.select().from(nominaDiferencia).where(eq(nominaDiferencia.lote, i.lote));
  if (filas.length === 0) return false;
  if (filas.every((x) => x.cierreId === i.cierreId && x.coachId === i.coachId && x.que === que && (!clave || x.clave === clave))) return true;
  throw new NominaError('CAMBIO');
}

export const esObjeto = (v: unknown) => typeof v === 'object' && v !== null;
export const mismasCausas = (vio: Visto['vio'], causas: readonly Causa[]) => causas.length === Object.keys(vio).length && causas.every((c) => vio[c.clave] === c.cents);

/** Pasarla al periodo abierto o dejarla así, con una fila por causa. `pasaA`: a cuál se dijo que pasaba; si ya se cerró, `CAMBIO`. */
export async function decidir(db: Db, e: Equipo, i: Visto & { lote: string; cierreId: string; coachId: string } & ({ que: 'paso'; pasaA: PeriodoN } | { que: 'asi' }), now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  if (!isUuid(i.lote) || (i.que === 'paso' ? !esObjeto(i.pasaA) : i.que !== 'asi') || !esObjeto(i.vio) || !Array.isArray(i.vioCorrecciones)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    if (await yaGuardado(tx, i, i.que)) return;
    const base = await leerBase(tx);
    const periodo = cerradoDe(base, i);
    const [d] = await diferencias(tx, base, now, i);
    if (!d || !mismasCausas(i.vio, d.causas) || !losMismos(i.vioCorrecciones, d.correcciones)) throw new NominaError('CAMBIO');
    const pasa = i.que === 'paso';
    if (pasa && d.sinTarifa) throw new NominaError('SIN_TARIFA');
    const abierto = abiertoDe(base, i.coachId, now);
    if (i.que === 'paso' && claveDe(i.pasaA) !== claveDe(abierto.periodo)) throw new NominaError('CAMBIO');
    await tx.insert(nominaDiferencia).values(
      d.causas.map((c) => ({
        lote: i.lote, cierreId: i.cierreId, coachId: i.coachId, clave: c.clave, que: i.que, cents: c.cents, sinTarifa: c.sinTarifa, dia: pasa ? abierto.dia : null,
        detalle: { causa: c.causa, dia: c.dia }, por: e.name, porId: e.id, createdAt: now,
      })),
    );
    const cual = `la diferencia de ${d.nombre} ${delAl(periodo)}, ${pesos(d.cents)}${d.sinTarifa ? ' y una clase sin tarifa' : ''}: ${susCausas(d.causas.map((c) => c.causa))}`;
    await anotar(tx, e, pasa ? 'nomina.pasar_diferencia' : 'nomina.dejar_diferencia', i.lote, pasa ? `Pasó al periodo ${delAl(abierto.periodo)} ${cual}` : `Dejó así ${cual}`);
  }, { instante: true });
}

/**
 * «No pagarla»: solo una clase vacía de esa coach que no está en su foto y sigue por decidir. La decisión vive en
 * `nomina_clase`, y de ahí sale la cuenta; la fila de $0 solo dice en qué periodo la ve la coach. Lo demás de ella sigue igual.
 * También recibe las correcciones que se veían: una de menos por esa clase, y además no pagarla, se la quitaría dos veces.
 */
export async function noPagarla(db: Db, e: Equipo, i: { lote: string; cierreId: string; coachId: string; claseId: string; motivo: string } & Pick<Visto, 'vioCorrecciones'>, now: Date): Promise<void> {
  puedeNomina(e, 'editar');
  const motivo = textoCorto(i.motivo);
  if (motivo === '') throw new NominaError('FALTA_MOTIVO');
  if (!isUuid(i.lote) || !Array.isArray(i.vioCorrecciones)) throw new NominaError('DATOS');
  const clave = `${DE_CLASE}${i.claseId}`;
  await enNomina(db, async (tx) => {
    if (await yaGuardado(tx, i, 'no_pagada', clave)) return;
    // Primero la clase: pasar lista también la bloquea, y su lista se lee después.
    const [cls] = (await lockClasses(tx, [i.claseId])).values();
    const base = await leerBase(tx);
    const periodo = cerradoDe(base, i);
    const enFoto = await tx
      .select({ id: nominaCierreRenglon.id })
      .from(nominaCierreRenglon)
      .innerJoin(nominaCierreCoach, eq(nominaCierreCoach.id, nominaCierreRenglon.cierreCoachId))
      .where(and(eq(nominaCierreRenglon.claseId, cls.id), eq(nominaCierreCoach.coachId, i.coachId)));
    if (enFoto.length > 0) throw new NominaError('YA_EN_LA_FOTO');
    const [d] = await diferencias(tx, base, now, i);
    if (!d?.causas.some((c) => c.clave === clave && c.puedeNoPagarse) || !losMismos(i.vioCorrecciones, d.correcciones)) throw new NominaError('CAMBIO');
    const quien = { por: e.name, porId: e.id, createdAt: now };
    const n = nominaClase;
    await tx.delete(n).where(and(eq(n.claseId, cls.id), eq(n.tipo, 'pago'), isNull(n.anuladaAt)));
    const [{ id: decisionId }] = await tx.insert(n).values({ claseId: cls.id, coachId: i.coachId, tipo: 'pago', estado: 'vacia', pagar: false, motivo, ...quien }).returning({ id: n.id });
    const { dia } = abiertoDe(base, i.coachId, now);
    const causa = cual({ dia: cls.localDate, hora: studioTime(cls.startsAt) });
    await tx.insert(nominaDiferencia).values({ lote: i.lote, cierreId: i.cierreId, coachId: i.coachId, clave, que: 'no_pagada', cents: 0, dia, decisionId, detalle: { causa, dia: cls.localDate }, ...quien });
    await anotar(tx, e, 'nomina.no_pagarla', i.lote, `Decidió no pagarle a ${d.nombre} ${claseEnTexto(cls)}, en la que no vino nadie, del periodo cerrado ${delAl(periodo)}: «${motivo}»`);
  });
}

/** De regreso a «Por decidir», todo lo de ese envío. Lo pasado, solo con el periodo que lo recibió abierto. `now` no se lee: eso lo dicen los cierres. */
export const regresarLote: (db: Db, e: Equipo, lote: string, now: Date) => Promise<void> = async (db, e, lote) => {
  puedeNomina(e, 'editar');
  if (!isUuid(lote)) throw new NominaError('DATOS');
  await enNomina(db, async (tx) => {
    const filas = await tx.select().from(nominaDiferencia).where(eq(nominaDiferencia.lote, lote)).orderBy(nominaDiferencia.clave);
    // Ya se había regresado.
    if (filas.length === 0) return;
    const base = await leerBase(tx);
    const { que, coachId, dia, por } = filas[0];
    if (que === 'paso' && diaCerrado(calendarioDe(base), coachId, cierresDe(base), dia!)) throw new NominaError('PERIODO_CERRADO');
    const decisiones = filas.flatMap((f) => f.decisionId ?? []);
    let motivo = '';
    if (decisiones.length > 0) {
      const suyas = await tx.select().from(nominaClase).where(inArray(nominaClase.id, decisiones));
      await lockClasses(tx, suyas.map((d) => d.claseId));
      motivo = ` («${suyas[0].motivo}»)`;
    }
    await tx.delete(nominaDiferencia).where(eq(nominaDiferencia.lote, lote));
    if (decisiones.length > 0) await tx.delete(nominaClase).where(inArray(nominaClase.id, decisiones));
    const antes = { paso: 'la había pasado', asi: 'la había dejado así', no_pagada: 'había decidido no pagarla' }[que];
    await anotar(tx, e, 'nomina.regresar_diferencia', lote,
      `Regresó a «Por decidir» la diferencia de ${nombresDe(base).get(coachId)} ${delAl(cerradoDe(base, filas[0]))}, ${pesos(suma(filas))}: ${susCausas(filas.map((f) => f.detalle.causa))}. ${por} ${antes}${motivo}`);
  });
};

/** Lo ya decidido de un periodo cerrado, lo último primero. Un «No pagarla» que la base anuló ya no está: su diferencia volvió a salir. */
export async function yaDecididas(db: Db, e: Equipo, cierreId: string): Promise<{ lote: string; coachId: string; que: Decidido['que']; cents: number; causas: string[]; por: string; cuando: string; motivo: string | null; seRegresa: boolean }[]> {
  puedeNomina(e, 'ver');
  const base = await leerBase(db);
  if (!base.cierres.some((c) => c.id === cierreId)) throw new NominaError('NO_EXISTE');
  const d = nominaDiferencia;
  const filas = await db
    .select({ d, motivo: nominaClase.motivo })
    .from(d)
    .leftJoin(nominaClase, eq(nominaClase.id, d.decisionId))
    .where(and(eq(d.cierreId, cierreId), isNull(nominaClase.anuladaAt)))
    .orderBy(desc(d.createdAt), d.lote, d.clave);
  return [...Map.groupBy(filas, (f) => f.d.lote).values()].map((suyas) => {
    const [{ d: x, motivo }] = suyas;
    return {
      lote: x.lote, coachId: x.coachId, que: x.que, cents: suma(suyas.map((f) => f.d)), causas: suyas.map((f) => f.d.detalle.causa), por: x.por, cuando: x.createdAt.toISOString(), motivo,
      seRegresa: x.que !== 'paso' || !diaCerrado(calendarioDe(base), x.coachId, cierresDe(base), x.dia!),
    };
  });
}
