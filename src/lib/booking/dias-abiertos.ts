import { and, eq, gte, isNotNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, diaAbierto } from '@/db/schema';
import type { BookingRules } from './rules';
import { addDays } from './time';

export { veLaAlumna } from './decide';

/**
 * Las fechas que el equipo abrió antes (`dia_abierto`, D-35) de `desde` en adelante. Quien reserva la lee dentro de su
 * transacción y después de bloquear la clase: «Deshacer» de la semana bloquea las clases de esos días antes de cerrarlos,
 * así que o ve el día abierto con la reserva hecha, o cerrado sin ella.
 */
export async function diasAbiertos(db: DbOrTx, desde: string): Promise<Set<string>> {
  const rows = await db.select({ fecha: diaAbierto.localDate }).from(diaAbierto).where(gte(diaAbierto.localDate, desde));
  return new Set(rows.map((r) => r.fecha));
}

/** Los días que ve la alumna, en orden: de hoy a hoy + `abreDias`, y después los abiertos antes que pasan de ahí. */
export function diasQueVe(today: string, rules: Pick<BookingRules, 'abreDias'>, abiertos: ReadonlySet<string>): string[] {
  const ventana = Array.from({ length: rules.abreDias + 1 }, (_, i) => addDays(today, i));
  const hasta = ventana.at(-1)!;
  return [...ventana, ...[...abiertos].filter((d) => d > hasta).sort()];
}

/**
 * Los días que la alumna ve antes de su día, de `desde` en adelante: los que abrió el equipo (`diasAbiertos`) y los que traen
 * una clase abierta sola en pie (F1, `abierta_sola_at`). Solo para listar días de la alumna (cambiar de clase, Mis clases):
 * nunca para decidir si una clase se reserva, que es de cada clase (`claseVisible`). De un día con una clase sola, solo se
 * ve esa clase.
 */
export async function diasQueVeAntes(db: DbOrTx, desde: string): Promise<Set<string>> {
  const solas = await db
    .selectDistinct({ fecha: classSession.localDate })
    .from(classSession)
    .where(and(gte(classSession.localDate, desde), isNotNull(classSession.abiertaSolaAt), eq(classSession.status, 'programada')));
  return new Set([...(await diasAbiertos(db, desde)), ...solas.map((r) => r.fecha)]);
}
