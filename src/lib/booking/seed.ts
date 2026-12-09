import { count, isNull, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, reformer, scheduleSlot, scheduleVersion, teamMember } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { seedBookingRules } from './rules';
import { SEED_PACKAGE_TYPES, SEED_REFORMERS, SEED_SCHEDULE } from './seed-data';
import { DESDE_SIEMPRE, turnoDe } from './turno';

/**
 * Pone los datos de arranque de reservas, solo donde faltan. Se puede correr muchas veces:
 * - reformers y tipos de paquete: agrega los que no están (por número y por clave) y no toca los demás;
 * - horario: solo se carga si no hay ninguna versión del horario. Cada hora va en la versión «desde siempre» de su día y su
 *   turno, como dejó la migración 0023 las que ya existían. Una vez que el estudio lo edite, no se toca;
 * - reglas: solo si no hay.
 * Devuelve cuánto agregó de cada cosa.
 *
 * Es una carga de arranque, no una forma de sincronizar: si el estudio borra todas las versiones del horario,
 * o borra un reformer o un tipo de paquete (en vez de apagarlo), al volver a correrla regresan los de arranque.
 */
export async function seedBooking(db: Db): Promise<{ rules: boolean; reformers: number; types: number; slots: number }> {
  return db.transaction(async (tx) => {
    // Dos cargas a la vez se ponen en fila (si no, las dos verían el horario vacío).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:reservas.cargar'))`);

    // El horario se arma primero: si falta una coach, no se carga nada.
    const [{ n }] = await tx.select({ n: count() }).from(scheduleVersion);
    const horas: { weekday: number; startTime: string; coachId: string }[] = [];
    if (n === 0) {
      const team = await tx.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(isNull(teamMember.removedAt));
      const byName = new Map(team.map((t) => [t.name, t.id]));
      for (const [startTime, coaches] of Object.entries(SEED_SCHEDULE)) {
        coaches.forEach((name, weekday) => {
          // Esa hora, ese día, no hay clase.
          if (name === null) return;
          const coachId = byName.get(name);
          if (!coachId) {
            throw new UserFacingError(`No encontré a "${name}" en el equipo. Revisa que su ficha exista con ese nombre; en una base nueva, corre primero pnpm db:seed.`);
          }
          horas.push({ weekday, startTime, coachId });
        });
      }
    }

    const rules = await seedBookingRules(tx);
    const reformers = await tx.insert(reformer).values(SEED_REFORMERS).onConflictDoNothing({ target: reformer.number }).returning({ id: reformer.id });
    const types = await tx.insert(packageType).values(SEED_PACKAGE_TYPES).onConflictDoNothing({ target: packageType.key }).returning({ id: packageType.id });
    let slots = 0;
    if (horas.length > 0) {
      const llave = (weekday: number, startTime: string) => `${weekday}|${turnoDe(startTime)}`;
      const pares = new Map(horas.map((h) => [llave(h.weekday, h.startTime), { weekday: h.weekday, turno: turnoDe(h.startTime), desde: DESDE_SIEMPRE }]));
      const versiones = await tx
        .insert(scheduleVersion)
        .values([...pares.values()])
        .returning({ id: scheduleVersion.id, weekday: scheduleVersion.weekday, turno: scheduleVersion.turno });
      const idDe = new Map(versiones.map((v) => [`${v.weekday}|${v.turno}`, v.id]));
      const filas = await tx
        .insert(scheduleSlot)
        .values(horas.map((h) => ({ ...h, versionId: idDe.get(llave(h.weekday, h.startTime))! })))
        .returning({ id: scheduleSlot.id });
      slots = filas.length;
    }
    return { rules, reformers: reformers.length, types: types.length, slots };
  });
}
