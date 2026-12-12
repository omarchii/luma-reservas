import { asc, eq } from 'drizzle-orm';
import { cache } from 'react';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { coachesQueYaNoDan } from '@/lib/booking/reabrir';
import { studioDate, studioTime } from '@/lib/booking/time';
import { puedeVerClases } from '@/lib/panel/clases/dia';
import type { Equipo } from '../acceso';
import { diaParaEquipo, type ClaseEquipo } from '../dia';
import { cierreDeHoy, type Cierre } from './cierre';

/**
 * Lo que varias piezas del Inicio leen igual se lee una sola vez por petición. `cache` de React da el mismo `Map` en
 * toda la petición (cada pieza en su `Suspense` incluida); fuera de una petición (las pruebas) da uno nuevo cada vez,
 * así que no guarda nada. «Intentar de nuevo» es otra petición: vuelve a leer.
 *
 * La llave no lleva `now`, a propósito (si lo llevara se perdería el ahorro): lo guardado (`terminada`, `acceso`) sale
 * del `now` de la primera pieza que lo pide. Por eso la página calcula `now` una sola vez y lo pasa a todas las piezas
 * (tarea 10). En una petición hay una sola persona, también con «Ver como».
 */
const cajas = cache(() => new Map<string, Promise<unknown>>());

export function unaVez<T>(clave: string, leer: () => Promise<T>): Promise<T> {
  const m = cajas();
  if (!m.has(clave)) m.set(clave, leer());
  return m.get(clave) as Promise<T>;
}

/** Las clases de hoy que esta persona puede ver, sin marcas. */
export function clasesDeHoy(db: DbOrTx, e: Equipo, now: Date): Promise<ClaseEquipo[]> {
  const hoy = studioDate(now);
  return unaVez(`dia:${e.id}:${hoy}`, () => diaParaEquipo(db, e, hoy, now, { sinMarcas: true }));
}

/** «Las clases de hoy»: las que ve esta persona y lo que está cerrado hoy, como se le dice a ella (2B). */
export type ClasesDeHoy = { clases: ClaseEquipo[]; cierre: Cierre | null };

/**
 * Lo que está cerrado hoy para esta persona (`cierreDeHoy`). Se mira con todas las clases del día: a la coach le llegan solo las
 * suyas, y para saber si el día entero está cerrado (la mañana y la tarde, cada una por su lado) hacen falta las demás (regla 4
 * del 2B). De esas se lee solo lo que pide la regla (hora, duración, si sigue en pie, cómo se canceló y si su coach ya no da
 * clases): no salen de aquí; solo sale lo cerrado y, si se cerró el día con una ya empezada, desde qué hora. Quien no ve clases
 * (ni todas ni las suyas) no tiene la sección: no se consulta nada (`inicioSeccionAction('clases')` no revisa permisos).
 */
export function cierreDeHoyPara(db: DbOrTx, e: Equipo, now: Date): Promise<Cierre | null> {
  if (!puedeVerClases(e.permissions)) return Promise.resolve(null);
  const hoy = studioDate(now);
  return unaVez(`cierre:${e.id}:${hoy}`, async () => {
    const suyas = await clasesDeHoy(db, e, now);
    return cierreDeHoy(e.permissions.has('clases.ver_todas') ? suyas : await todasParaElCierre(db, hoy), suyas, now);
  });
}

async function todasParaElCierre(db: DbOrTx, hoy: string) {
  const rows = await db
    .select({ startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, status: classSession.status, cancelOrigen: classSession.cancelOrigen, coachId: classSession.coachId })
    .from(classSession)
    .where(eq(classSession.localDate, hoy))
    .orderBy(asc(classSession.startsAt));
  const yaNoDan = await coachesQueYaNoDan(db, rows.filter((c) => c.status === 'cancelada').map((c) => c.coachId));
  return rows.map((c) => ({
    time: studioTime(c.startsAt),
    startsAt: c.startsAt,
    durationMinutes: c.durationMinutes,
    status: c.status as ClaseEquipo['status'],
    cancelada: c.status === 'cancelada' ? { origen: c.cancelOrigen ?? 'clase', por: null, ...(yaNoDan.has(c.coachId) ? { sinCoach: true } : {}) } : null,
  }));
}

/** Lo que lee «Las clases de hoy» (la página y «Intentar de nuevo»). */
export async function leerClasesDeHoy(db: DbOrTx, e: Equipo, now: Date): Promise<ClasesDeHoy> {
  const [clases, cierre] = await Promise.all([clasesDeHoy(db, e, now), cierreDeHoyPara(db, e, now)]);
  return { clases, cierre };
}
