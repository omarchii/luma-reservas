import { count, isNull, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, reformer, scheduleSlot, teamMember } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { seedBookingRules } from './rules';
import { SEED_PACKAGE_TYPES, SEED_REFORMERS, SEED_SCHEDULE } from './seed-data';

/**
 * Pone los datos de arranque de reservas, solo donde faltan. Se puede correr muchas veces:
 * - reformers y tipos de paquete: agrega los que no están (por número y por clave) y no toca los demás;
 * - horario: solo se carga si no hay ninguna hora; una vez que el estudio lo edite, no se toca;
 * - reglas: solo si no hay.
 * Devuelve cuánto agregó de cada cosa.
 *
 * Es una carga de arranque, no una forma de sincronizar: si el estudio borra todas las horas del horario,
 * o borra un reformer o un tipo de paquete (en vez de apagarlo), al volver a correrla regresan los de arranque.
 */
export async function seedBooking(db: Db): Promise<{ rules: boolean; reformers: number; types: number; slots: number }> {
  return db.transaction(async (tx) => {
    // Dos cargas a la vez se ponen en fila (si no, las dos verían el horario vacío).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:reservas.cargar'))`);

    // El horario se arma primero: si falta una coach, no se carga nada.
    const [{ n }] = await tx.select({ n: count() }).from(scheduleSlot);
    const slotRows: (typeof scheduleSlot.$inferInsert)[] = [];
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
          slotRows.push({ weekday, startTime, coachId });
        });
      }
    }

    const rules = await seedBookingRules(tx);
    const reformers = await tx.insert(reformer).values(SEED_REFORMERS).onConflictDoNothing({ target: reformer.number }).returning({ id: reformer.id });
    const types = await tx.insert(packageType).values(SEED_PACKAGE_TYPES).onConflictDoNothing({ target: packageType.key }).returning({ id: packageType.id });
    const slots = slotRows.length > 0 ? await tx.insert(scheduleSlot).values(slotRows).returning({ id: scheduleSlot.id }) : [];
    return { rules, reformers: reformers.length, types: types.length, slots: slots.length };
  });
}
