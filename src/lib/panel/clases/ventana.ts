import 'server-only';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { armadoHasta, horarioDeAtencion } from '@/lib/booking/clase-extra';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, weekdayOf } from '@/lib/booking/time';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';

/** Cuántos días atrás se recorren en celular (decisiones 9 y 19; D-55: eran 7). Lo más viejo, semana por semana en computadora. */
export const DIAS_ATRAS = 30;

/**
 * Los días que Clases enseña y cómo está cada uno (spec 6.2): de `desde` a `armadoHasta` en celular; las alumnas ven de
 * hoy a `vistaHasta` y, además, `abiertosAntes`. `descansa`: los días de la semana (0 lunes … 6 domingo) sin horario de
 * atención (Estudio › Horario), para «El domingo el estudio descansa.»; vacío si los siete salen sin horario (el ajuste falta
 * o no se entiende): no se sabe cuáles.
 */
export type VentanaDeDias = {
  hoy: string;
  desde: string;
  vistaHasta: string;
  abiertosAntes: string[];
  armadoHasta: string;
  descansa: number[];
  /** Los días de descanso que las alumnas aún no ven y que sí tienen clase (una agregada), hasta `armadoHasta`: «Abrir ya» también los abre, y los nombra. */
  descansosConClase: string[];
  /** Cuántos minutos antes de una clase abre su lista (`listaAbreMinutos`, Ajustes › Políticas): a esa hora se vuelve a leer la pantalla. */
  listaAbreMinutos: number;
};

export async function ventanaDeDias(db: DbOrTx, e: Equipo, now: Date): Promise<VentanaDeDias> {
  if (!e.permissions.has('clases.ver_todas') && !e.permissions.has('clases.ver_propias')) throw new UserFacingError(SIN_PERMISO);
  const hoy = studioDate(now);
  const rules = await getBookingRules(db);
  const vistaHasta = addDays(hoy, rules.abreDias);
  const abiertos = await diasAbiertos(db, hoy);
  // Lo que el reloj ya creó (`reservas.clases_hasta`); sin nada armado (o atrasado), la cuenta de la spec: hoy + abreDias + 7.
  const hasta = await armadoHasta(db);
  const atencion = await horarioDeAtencion(db);
  const sinHorario = atencion.flatMap((turnos, i) => (turnos.length === 0 ? [i] : []));
  const descansa = sinHorario.length === atencion.length ? [] : sinHorario;
  const armado = hasta !== null && hasta >= vistaHasta ? hasta : addDays(hoy, rules.abreDias + 7);
  const descansos: string[] = [];
  for (let f = addDays(vistaHasta, 1); f <= armado; f = addDays(f, 1)) if (descansa.includes(weekdayOf(f))) descansos.push(f);
  const conClase =
    descansos.length === 0
      ? []
      : await db
          .selectDistinct({ fecha: classSession.localDate })
          .from(classSession)
          .where(and(inArray(classSession.localDate, descansos), eq(classSession.status, 'programada')))
          .orderBy(asc(classSession.localDate));
  return {
    hoy,
    desde: addDays(hoy, -DIAS_ATRAS),
    vistaHasta,
    abiertosAntes: [...abiertos].filter((d) => d > vistaHasta).sort(),
    armadoHasta: armado,
    descansa,
    descansosConClase: conClase.map((c) => c.fecha),
    listaAbreMinutos: rules.listaAbreMinutos,
  };
}
