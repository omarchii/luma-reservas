import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveBooking } from '@/lib/booking/move';
import { UserFacingError } from '@/lib/errors';
import { SIN_PERMISO, type Equipo } from './acceso';

/**
 * «Reservar por una alumna» (`reservas.alumnas`). El equipo reserva, cambia y cancela con las mismas reglas que la
 * alumna (tope, saldo, Ilimitado, fila, horas para cancelar): los servicios de `booking/` son los mismos y el
 * movimiento queda a nombre de quien lo hizo (`actorKind: 'equipo'`).
 */
const puede = (e: Equipo) => {
  if (!e.permissions.has('reservas.alumnas')) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
};

// Sin acentos ni mayúsculas, sin la extensión `unaccent` (no está en la base y sumarla sería otra migración).
// Con mayúsculas: con la configuración «C» de la base, `lower()` no baja «Á» (2.ª revisión).
const CON = 'áéíóúüñàèìòùÁÉÍÓÚÜÑÀÈÌÒÙ';
const SIN = 'aeiouunaeiouaeiouunaeiou';
const plano = (v: SQL) => sql`translate(lower(${v}), ${CON}, ${SIN})`;
const planoJs = (v: string) => [...v.toLowerCase()].map((ch) => (CON.includes(ch) ? SIN[CON.indexOf(ch)] : ch)).join('');

const LIMITE = 20;

/**
 * Alumnas activas cuyo nombre, apellido o correo contiene el texto (sin acentos ni mayúsculas). Hasta 20. Solo nombre,
 * apellido, correo y teléfono: nada de salud ni de su cuenta.
 */
export async function buscarAlumnas(db: DbOrTx, e: Equipo, q: string) {
  puede(e);
  const t = planoJs(q.trim());
  if (t.length < 2) return [];
  // `%`, `_` y `\` se buscan tal cual (en Postgres `\` es el escape de `like` por omisión).
  const like = `%${t.replace(/[%_\\]/g, '\\$&')}%`;
  return db
    .select({ id: student.id, name: student.name, lastName: student.lastName, email: student.email, phone: student.phone })
    .from(student)
    .where(
      and(
        eq(student.active, true),
        sql`${plano(sql`${student.name} || ' ' || ${student.lastName} || ' ' || ${student.email}`)} like ${like}`,
      ),
    )
    .orderBy(asc(student.name), asc(student.lastName), asc(student.id))
    .limit(LIMITE);
}

export const reservarPorAlumna = async (db: Db, e: Equipo, input: { studentId: string; classId: string; reformerId?: string }, now: Date) =>
  book(db, puede(e), input, now);

export const cambiarPorAlumna = async (db: Db, e: Equipo, input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }, now: Date) =>
  moveBooking(db, puede(e), input, now);

/** El equipo dice en `expected` lo que le enseñó la pantalla: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`). */
export const cancelarPorAlumna = async (db: Db, e: Equipo, input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }, now: Date) =>
  cancelBooking(db, puede(e), input, now);
