import { and, asc, eq, isNotNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { addDays, daysBetween, isRealDate, weekdayOf } from '@/lib/booking/time';

/*
 * El periodo de los reportes (spec 4b §4): semana de lunes a domingo, mes o dos fechas, y con cuál se compara. Todo son
 * días de Cancún ("2027-03-01"); `hoy` lo da quien llama (`studioDate(now)`).
 */

export type Seleccion = { tipo: 'semana' | 'mes'; dia: string } | { tipo: 'fechas'; desde: string; hasta: string };
export type Rango = { desde: string; hasta: string };
/** `hasta` nunca pasa de hoy; `fin` es el último día del periodo completo. En curso: `fin` es hoy o después (hoy va a medias). */
export type Periodo = Rango & { tipo: Seleccion['tipo']; fin: string; enCurso: boolean; anterior: Rango };

export const PERIODO_DIAS_MAX = 366;

const lunesDe = (dia: string) => addDays(dia, -weekdayOf(dia));

/** El mes entero de un día. */
function mesDe(dia: string): Rango {
  const desde = `${dia.slice(0, 8)}01`;
  // 31 días después del 1 siempre cae en el mes que sigue.
  return { desde, hasta: addDays(`${addDays(desde, 31).slice(0, 8)}01`, -1) };
}

const mesAntes = (mes: Rango) => mesDe(addDays(mes.desde, -1));

/** El periodo completo que se escogió, o null si sus fechas no se entienden. */
function completoDe(s: Seleccion): Rango | null {
  if (s.tipo === 'fechas') {
    if (!isRealDate(s.desde) || !isRealDate(s.hasta) || s.desde > s.hasta) return null;
    return daysBetween(s.desde, s.hasta) + 1 > PERIODO_DIAS_MAX ? null : { desde: s.desde, hasta: s.hasta };
  }
  if ((s.tipo !== 'semana' && s.tipo !== 'mes') || !isRealDate(s.dia)) return null;
  if (s.tipo === 'mes') return mesDe(s.dia);
  const lunes = lunesDe(s.dia);
  return { desde: lunes, hasta: addDays(lunes, 6) };
}

/** El anterior completo: la semana o el mes de antes; con dos fechas, los mismos días justo antes. */
function anteriorCompleto(tipo: Seleccion['tipo'], { desde, hasta }: Rango): Rango {
  if (tipo === 'mes') return mesAntes({ desde, hasta });
  return { desde: addDays(desde, -daysBetween(desde, hasta) - 1), hasta: addDays(desde, -1) };
}

/** Con cuál se compara. En curso (`hasta` es hoy), los mismos primeros días del anterior, sin pasar de su último día. */
function anteriorDe(tipo: Seleccion['tipo'], completo: Rango, hasta: string, enCurso: boolean): Rango {
  const antes = anteriorCompleto(tipo, completo);
  if (!enCurso) return antes;
  const mismoDia = addDays(antes.desde, daysBetween(completo.desde, hasta));
  return { desde: antes.desde, hasta: mismoDia < antes.hasta ? mismoDia : antes.hasta };
}

/** null: fecha que no existe, al revés, de más de 366 días o que empieza después de hoy. */
export function periodoDe(s: Seleccion, hoy: string): Periodo | null {
  const completo = completoDe(s);
  if (!completo || completo.desde > hoy) return null;
  const { desde, hasta: fin } = completo;
  const enCurso = fin >= hoy;
  const hasta = enCurso ? hoy : fin;
  const anterior = anteriorDe(s.tipo, completo, hasta, enCurso);
  // El año 0 no existe para Postgres: una dirección escrita a mano no debe tumbar la consulta.
  if (anterior.desde < '0001-01-01') return null;
  return { tipo: s.tipo, desde, hasta, fin, enCurso, anterior };
}

/** Sin comparación si el anterior empieza antes de la primera clase cerrada, o si no hay ninguna. */
export function seCompara(p: Periodo, primeraCerrada: string | null): boolean {
  return primeraCerrada !== null && p.anterior.desde >= primeraCerrada;
}

/** El día de la primera clase que se dio y se cerró; null si no hay ninguna. */
export async function primeraClaseCerrada(db: DbOrTx): Promise<string | null> {
  const [fila] = await db
    .select({ dia: classSession.localDate })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), isNotNull(classSession.closedAt)))
    .orderBy(asc(classSession.localDate))
    .limit(1);
  return fila?.dia ?? null;
}

/** El mes más reciente cuyo último día quedó a más de `renuevaDias` días de hoy (4b §7.2): con 30, enero desde el 3 de marzo. */
export function ultimoMesCompleto(hoy: string, renuevaDias: number): Rango {
  let mes = mesAntes(mesDe(hoy));
  while (daysBetween(mes.hasta, hoy) <= renuevaDias) mes = mesAntes(mes);
  return mes;
}
