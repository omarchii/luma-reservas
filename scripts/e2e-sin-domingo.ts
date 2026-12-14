import { readFileSync, writeFileSync } from 'node:fs';
import { and, eq, ne } from 'drizzle-orm';
import type { Db } from '../src/db';
import { booking, classSession } from '../src/db/schema';
import { addDays, studioDate, studioInstant, weekdayOf } from '../src/lib/booking/time';

/**
 * Sin la clase del domingo (bloque 14, parte B; decidido por el usuario el 2026-12-13): quita la clase propia de las 23:47
 * que scripts/e2e-prepare.ts pone el domingo de la ventana (con sus reservas, hechas directo a la tabla) y saca ese día de
 * horario.json si ya no le queda otra clase. Así la tira de la alumna trae 7 botones y no 8, y corren las ramas «sin tira,
 * con el rango en la cabecera» (conTiraLarga() de tests/e2e/alumna-helpers.ts). Solo con E2E_SIN_DOMINGO=1, en su grupo de
 * la CI («alumnas sin la clase del domingo»): los demás grupos no cambian. Devuelve cuántos días con clase quedan en la tira.
 */
export async function quitarClaseDelDomingo(db: Db, ahora: Date, fixtures: string, abreDias: number): Promise<number> {
  const hoy = studioDate(ahora);
  // El mismo domingo que e2e-prepare.ts: el que viene, nunca hoy.
  const domingo = addDays(hoy, weekdayOf(hoy) === 6 ? 7 : 6 - weekdayOf(hoy));
  const [dom] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(eq(classSession.localDate, domingo), eq(classSession.startsAt, studioInstant(domingo, '23:47'))));
  if (!dom) throw new Error(`E2E_SIN_DOMINGO: no encontré la clase de las 23:47 del ${domingo}`);
  await db.delete(booking).where(eq(booking.classId, dom.id));
  await db.delete(classSession).where(eq(classSession.id, dom.id));
  const [otra] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(and(eq(classSession.localDate, domingo), eq(classSession.status, 'programada'), ne(classSession.id, dom.id)))
    .limit(1);
  const ruta = `${fixtures}/horario.json`;
  const horario = JSON.parse(readFileSync(ruta, 'utf8')) as { diasConClase: string[]; diasSinLugar: string[] };
  if (!otra) {
    horario.diasConClase = horario.diasConClase.filter((d) => d !== domingo);
    horario.diasSinLugar = horario.diasSinLugar.filter((d) => d !== domingo);
    writeFileSync(ruta, JSON.stringify(horario, null, 2));
  }
  const hasta = addDays(hoy, abreDias);
  return horario.diasConClase.filter((d) => d >= hoy && d <= hasta).length;
}
