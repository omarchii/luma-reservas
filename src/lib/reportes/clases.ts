import { and, count, countDistinct, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db } from '@/db';
import { booking, classSession, student, teamMember } from '@/db/schema';
import { coachShortName } from '@/lib/booking/coach-name';
import { cupoSql } from '@/lib/booking/cupo';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { conTope } from './lecturas';
import { mesDe, primeraClaseCerrada, seCompara, type Periodo, type Rango } from './periodo';

/*
 * Clases: ocupación y faltas (spec de reportes, §5). Entran las `programada` que ya se cerraron, también las vacías. Por
 * hora, por coach y el total salen de la misma lectura (`leerClases`), así que siempre cuadran.
 */

export type Cuenta = { clases: number; lugares: number; vinieron: number; faltaron: number; cancelaronTarde: number; sinMarcar: number };
/** Una clase con sus números. `dia` y `hora` son los de Cancún, ya movida si se movió. `aproximado`: su cupo no se guardó al cerrarla. */
export type ClaseContada = Cuenta & { id: string; dia: string; hora: string; coachId: string; aproximado: boolean };
/** «76 % · 38 de 50»: siempre los dos números; sin de qué dividir, `pct` es null. */
export type Parte = { n: number; de: number; pct: number | null };
type PorHora = Cuenta & { diaSemana: number; hora: string };
/** `nombre`: el corto del panel; `nombreCompleto`: el de su ficha, para el Excel (§10.1). */
type PorCoach = Cuenta & { coachId: string; nombre: string; nombreCompleto: string; horas: PorHora[] };
export type ReporteClases = {
  total: Cuenta;
  /** El total del periodo con el que se compara; null si no se compara (`seCompara`). */
  anterior: Cuenta | null;
  canceladasPorEstudio: number;
  /** Cuántas clases del periodo tienen su cupo aproximado. */
  aproximadas: number;
  /** `diaSemana`: 0 = lunes … 6 = domingo. Una hora sin clases no sale. `coaches`: el nombre corto de cada una que la dio, por nombre; dos que se llaman igual salen dos veces. */
  porHora: (PorHora & { coaches: string[] })[];
  /** Por nombre, no por ocupación. */
  porCoach: PorCoach[];
  /** `studentId` solo con `alumnas.ver`; si no, null. */
  quienRepite: { studentId: string | null; nombre: string; faltas: number; tarde: number }[];
};

/** Desde cuántas clases con falta o cancelación tardía sale en «Quién repite» (lectura 3). */
const REPITE_DESDE = 2;

// Se multiplica antes de dividir: 23 / 40 * 100 da 57.49999….
const parte = (n: number, de: number): Parte => ({ n, de, pct: de === 0 ? null : Math.round((n * 100) / de) });
export const ocupacion = (c: Cuenta): Parte => parte(c.vinieron, c.lugares);
export const reservado = (c: Cuenta): Parte => parte(c.vinieron + c.faltaron, c.lugares);
export const faltasDeCien = (c: Cuenta): Parte => parte(c.faltaron, c.vinieron + c.faltaron);

function sumar(cuentas: Cuenta[]): Cuenta {
  const t: Cuenta = { clases: 0, lugares: 0, vinieron: 0, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0 };
  for (const c of cuentas) for (const k of Object.keys(t) as (keyof Cuenta)[]) t[k] += c[k];
  return t;
}

function porHora(clases: ClaseContada[]): PorHora[] {
  return [...Map.groupBy(clases, (c) => `${weekdayOf(c.dia)} ${c.hora}`)]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, suyas]) => ({ ...sumar(suyas), diaSemana: weekdayOf(suyas[0].dia), hora: suyas[0].hora }));
}

/** La cuenta, sin la base. `nombres`: el de la ficha de cada coach. */
export function armarClases(clases: ClaseContada[], nombres: ReadonlyMap<string, string>): Pick<ReporteClases, 'total' | 'aproximadas' | 'porHora' | 'porCoach'> {
  const porCoach = [...Map.groupBy(clases, (c) => c.coachId)]
    .map(([coachId, suyas]) => {
      const nombreCompleto = nombres.get(coachId) ?? '';
      return { ...sumar(suyas), coachId, nombre: coachShortName(nombreCompleto), nombreCompleto, horas: porHora(suyas) };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.coachId.localeCompare(b.coachId));
  const laDieron = (h: PorHora) => porCoach.filter((c) => c.horas.some((x) => x.diaSemana === h.diaSemana && x.hora === h.hora)).map((c) => c.nombre);
  return {
    total: sumar(clases),
    aproximadas: clases.filter((c) => c.aproximado).length,
    porHora: porHora(clases).map((h) => ({ ...h, coaches: laDieron(h) })),
    porCoach,
  };
}

const enRango = (r: Rango) => and(gte(classSession.localDate, r.desde), lte(classSession.localDate, r.hasta));
/** Las que cuentan: cerradas y en pie. Una cancelada el mismo día, después de cerrarse, conserva `closed_at` y no entra. */
const dadas = (r: Rango) => and(enRango(r), eq(classSession.status, 'programada'), isNotNull(classSession.closedAt));

const reservasEn = (status: 'tomada' | 'falta' | 'cancelada_tarde') => count(sql`case when ${booking.status} = ${status} then 1 end`);

async function leerClases(db: Db, r: Rango): Promise<ClaseContada[]> {
  const filas = await db
    .select({
      id: classSession.id,
      dia: classSession.localDate,
      startsAt: classSession.startsAt,
      coachId: classSession.coachId,
      // Sin cupo la cerró una versión anterior: la misma cuenta, al leer (§3).
      lugares: sql<number>`coalesce(${classSession.cupo}, ${cupoSql(classSession.id)})`.mapWith(Number),
      aproximado: sql<boolean>`(${classSession.cupo} is null or ${classSession.cupoAproximado})`,
      vinieron: reservasEn('tomada'),
      faltaron: reservasEn('falta'),
      cancelaronTarde: reservasEn('cancelada_tarde'),
      sinMarcar: count(sql`case when ${booking.status} = 'tomada' and ${booking.attendance} is null then 1 end`),
    })
    .from(classSession)
    .leftJoin(booking, eq(booking.classId, classSession.id))
    .where(dadas(r))
    .groupBy(classSession.id);
  return filas.map(({ startsAt, ...c }) => ({ ...c, clases: 1, hora: studioTime(startsAt) }));
}

/** Las que canceló el estudio y cuya hora ya pasó, menos las horas vacías que quitó un horario nuevo. Sin origen (las de antes) sí cuentan. */
async function leerCanceladas(db: Db, r: Rango, now: Date): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(classSession)
    .where(
      and(
        enRango(r),
        eq(classSession.status, 'cancelada'),
        lte(classSession.startsAt, now),
        or(isNull(classSession.cancelOrigen), ne(classSession.cancelOrigen, 'horario')),
      ),
    );
  return n;
}

/**
 * Cuenta clases, no reservas: quien cancela tarde, vuelve a reservar la misma y no llega, falló una vez y sale como falta. Si
 * al final vino, esa clase no cuenta.
 */
async function leerQuienRepite(db: Db, r: Rango) {
  const clases = countDistinct(booking.classId);
  const conFalta = countDistinct(sql`case when ${booking.status} = 'falta' then ${booking.classId} end`);
  const otra = alias(booking, 'otra');
  const vino = db.select({ id: otra.id }).from(otra).where(and(eq(otra.classId, booking.classId), eq(otra.studentId, booking.studentId), eq(otra.status, 'tomada')));
  const filas = await db
    .select({ studentId: student.id, name: student.name, lastName: student.lastName, faltas: conFalta, tarde: sql<number>`${clases} - ${conFalta}`.mapWith(Number) })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(student, eq(student.id, booking.studentId))
    .where(and(dadas(r), eq(student.active, true), inArray(booking.status, ['falta', 'cancelada_tarde']), notExists(vino)))
    .groupBy(student.id)
    .having(gte(clases, REPITE_DESDE));
  return filas.sort(
    (a, b) =>
      b.faltas + b.tarde - (a.faltas + a.tarde) ||
      a.name.localeCompare(b.name, 'es') ||
      a.lastName.localeCompare(b.lastName, 'es') ||
      a.studentId.localeCompare(b.studentId),
  );
}

/**
 * El día 1 de cada mes con clases dadas, sin el de hoy, del más reciente al más viejo: los que ofrece la hoja del periodo.
 * Clases y Paquetes ofrecen los mismos; cada parte pide su permiso.
 */
export async function reporteMeses(db: Db, e: Equipo, parte: 'clases' | 'paquetes', now: Date): Promise<string[]> {
  puede(e, parte === 'clases' ? 'clases.ver_todas' : 'alumnas.ver');
  const mes = sql<string>`to_char(${classSession.localDate}, 'YYYY-MM')`;
  const filas = await db
    .select({ mes })
    .from(classSession)
    .where(dadas({ desde: '0001-01-01', hasta: addDays(mesDe(studioDate(now)).desde, -1) }))
    .groupBy(mes)
    .orderBy(desc(mes));
  return filas.map((f) => `${f.mes}-01`);
}

/** Pide el pool (`Db`), no una transacción: lee en paralelo, con el tope de `conTope`. */
export async function reporteClases(db: Db, e: Equipo, p: Periodo, now: Date): Promise<ReporteClases> {
  puede(e, 'clases.ver_todas');
  const conFicha = e.permissions.has('alumnas.ver');
  const turno = conTope();
  const [clases, antes, primera, canceladasPorEstudio, repiten, coaches] = await Promise.all([
    turno(() => leerClases(db, p)),
    turno(() => leerClases(db, p.anterior)),
    turno(() => primeraClaseCerrada(db)),
    turno(() => leerCanceladas(db, p, now)),
    turno(() => leerQuienRepite(db, p)),
    turno(() => db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember)),
  ]);
  return {
    ...armarClases(clases, new Map(coaches.map((c) => [c.id, c.name]))),
    anterior: seCompara(p, primera) ? sumar(antes) : null,
    canceladasPorEstudio,
    quienRepite: repiten.map((x) => ({ studentId: conFicha ? x.studentId : null, nombre: `${x.name} ${x.lastName}`.trim(), faltas: x.faltas, tarde: x.tarde })),
  };
}
