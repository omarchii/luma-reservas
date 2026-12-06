import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { CancelChangedError, cancelBooking } from '@/lib/booking/cancel';
import { moveBooking } from '@/lib/booking/move';
import { UserFacingError } from '@/lib/errors';
import { isStudentId } from '@/lib/validation';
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

const NO_ALUMNA = 'No encontramos a esa alumna.';

/**
 * Los servicios le hablan a la alumna («No te quedan clases…»); al equipo se le habla de ella. Se cambia solo el texto
 * y el error sigue siendo del mismo tipo (`NoCreditError` sigue diciendo a la pantalla que ofrezca paquetes).
 */
const PARA_EQUIPO: [RegExp, string][] = [
  [/^No encontramos tu cuenta\.$/, NO_ALUMNA],
  [/^Ya tienes lugar en esta clase\.$/, 'Ya tiene lugar en esta clase.'],
  [/^No te quedan clases para este día\.$/, 'No le quedan clases para este día.'],
  [/^Elige una clase distinta a la que ya tienes\.$/, 'Elige una clase distinta a la que ya tiene.'],
  [/^(Faltan menos de .+) para tu clase, así que ya no se puede cambiar\.$/, '$1 para su clase, así que ya no se puede cambiar.'],
  [/^Ese día ya tienes tu clase del Ilimitado\.$/, 'Ese día ya tiene su clase del Ilimitado.'],
  [/^Ese día ya tienes tus (\d+) clases del Ilimitado\.$/, 'Ese día ya tiene sus $1 clases del Ilimitado.'],
  [/^Esa clase queda fuera de tu paquete(.*)$/, 'Esa clase queda fuera de su paquete$1'],
  [/^Esa clase queda fuera de tus paquetes(.*)$/, 'Esa clase queda fuera de sus paquetes$1'],
];
const TARDE = 'Ya es tarde: si la cancelas, la clase sí se usa de su paquete.';

/** El texto que ve el equipo para un error de los servicios de reservas (los demás no hablan de «tú»). */
export function paraEquipo(message: string): string {
  for (const [re, to] of PARA_EQUIPO) if (re.test(message)) return message.replace(re, to);
  return message;
}

async function porElEquipo<T>(studentId: string, fn: () => Promise<T>): Promise<T> {
  // `student.id` es texto de Better Auth, no uuid: un id con otra forma no llega a la base.
  if (!isStudentId(studentId)) throw new UserFacingError(NO_ALUMNA);
  try {
    return await fn();
  } catch (err) {
    if (err instanceof CancelChangedError) err.message = TARDE;
    else if (err instanceof UserFacingError) err.message = paraEquipo(err.message);
    throw err;
  }
}

export async function reservarPorAlumna(db: Db, e: Equipo, input: { studentId: string; classId: string; reformerId?: string }, now: Date) {
  const actor = puede(e);
  return porElEquipo(input.studentId, () => book(db, actor, input, now));
}

export async function cambiarPorAlumna(db: Db, e: Equipo, input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }, now: Date) {
  const actor = puede(e);
  return porElEquipo(input.studentId, () => moveBooking(db, actor, input, now));
}

/** El equipo dice en `expected` lo que le enseñó la pantalla: si fue «a tiempo» y ya es tarde, no cancela (`CancelChangedError`). */
export async function cancelarPorAlumna(db: Db, e: Equipo, input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }, now: Date) {
  const actor = puede(e);
  return porElEquipo(input.studentId, () => cancelBooking(db, actor, input, now));
}
