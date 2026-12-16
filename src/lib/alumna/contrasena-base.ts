import { randomUUID } from 'node:crypto';
import { and, eq, gt, isNull, like, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student, studentAccount, studentSession, studentVerification } from '@/db/schema';

/*
 * El pase de la contraseña (spec, §2 y §3): solo un código correcto lo da (al entrar con código o el de Tu cuenta), dura
 * 15 minutos, es de UNA sesión y se gasta al usarse. Vive en student_verification (la de Better Auth) con su propio
 * identificador. Este módulo no importa Better Auth: lo usa alumna-auth.ts sin ciclo.
 */

export const PASE_MINUTOS = 15;
const PREFIJO = 'contrasena:';
export const paseId = (sessionId: string) => `${PREFIJO}${sessionId}`;

/** Deja el pase de esta sesión: quita el que hubiera y pone uno nuevo de 15 minutos. */
export async function crearPase(db: DbOrTx, sessionId: string, studentId: string, now = new Date()) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
  await db.insert(studentVerification).values({
    id: randomUUID(),
    identifier: paseId(sessionId),
    value: studentId,
    expiresAt: new Date(now.getTime() + PASE_MINUTOS * 60_000),
  });
}

/** ¿Hay un pase vivo de esta sesión y de esta alumna? No lo gasta. */
export async function hayPase(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentVerification.id })
    .from(studentVerification)
    .where(and(eq(studentVerification.identifier, paseId(sessionId)), eq(studentVerification.value, studentId), gt(studentVerification.expiresAt, sql`now()`)));
  return rows.length > 0;
}

/** Gasta el pase. Dentro de la transacción de guardarContrasena: con dos guardados a la vez, solo uno lo encuentra. */
export async function gastarPase(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .delete(studentVerification)
    .where(and(eq(studentVerification.identifier, paseId(sessionId)), eq(studentVerification.value, studentId), gt(studentVerification.expiresAt, sql`now()`)))
    .returning({ id: studentVerification.id });
  return rows.length > 0;
}

export async function descartarPase(db: DbOrTx, sessionId: string) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
}

/** Todos los pases de la alumna: al cambiar la contraseña se cierran sus otras sesiones, y con ellas se van sus pases. */
export async function borrarPasesDe(db: DbOrTx, studentId: string) {
  await db.delete(studentVerification).where(and(like(studentVerification.identifier, `${PREFIJO}%`), eq(studentVerification.value, studentId)));
}

/*
 * La sesión que entró con su contraseña (caso 15, ELECCIONES-ACCESO, 2026-12-16): para cambiar el correo en Mis datos pide
 * antes un código al correo de hoy. Es una fila de student_verification atada a ESA sesión, que pone el hook de
 * `/sign-in/email` en alumna-auth.ts (antes de que la cookie salga: sin la fila no hay sesión) y quita un código bien
 * escrito en esa sesión (el de Mis datos o el de Tu cuenta). Entrar con código o con Google no la pone: ahí ya se probó el
 * correo. Vale lo que la sesión (90 días que se renuevan): no vence, porque Better Auth borra de esa tabla lo vencido; las
 * de sesiones que ya no existen se van al entrar otra vez con contraseña.
 */
const SIN_CODIGO = 'sin-codigo:';
export const sinCodigoId = (sessionId: string) => `${SIN_CODIGO}${sessionId}`;
const NO_VENCE = new Date('9999-12-31T00:00:00Z');

/** La pone el hook de `/sign-in/email`. Antes quita las de las sesiones de la alumna que ya no existen. */
export async function marcarSinCodigo(db: DbOrTx, sessionId: string, studentId: string) {
  await db.delete(studentVerification).where(
    and(
      like(studentVerification.identifier, `${SIN_CODIGO}%`),
      eq(studentVerification.value, studentId),
      sql`not exists (select 1 from ${studentSession} where ${studentVerification.identifier} = ${SIN_CODIGO} || ${studentSession.id})`,
    ),
  );
  await db.insert(studentVerification).values({ id: randomUUID(), identifier: sinCodigoId(sessionId), value: studentId, expiresAt: NO_VENCE });
}

/** ¿Esta sesión entró con contraseña y aún no probó un código? Sin mirar `expires_at`: la marca no vence. */
export async function faltaCodigo(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentVerification.id })
    .from(studentVerification)
    .where(and(eq(studentVerification.identifier, sinCodigoId(sessionId)), eq(studentVerification.value, studentId)));
  return rows.length > 0;
}

/** Un código bien escrito en esta sesión: desde ahora cambia el correo como hoy. */
export async function quitarSinCodigo(db: DbOrTx, sessionId: string) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, sinCodigoId(sessionId)));
}

/** ¿Tiene contraseña? (fila `credential` de Better Auth). */
export async function tieneContrasena(db: DbOrTx, studentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentAccount.id })
    .from(studentAccount)
    .where(and(eq(studentAccount.userId, studentId), eq(studentAccount.providerId, 'credential')));
  return rows.length > 0;
}

/** Lo mismo, por correo: lo usa el correo del código para decir «crear» o «cambiar». */
export async function tieneContrasenaPorCorreo(db: DbOrTx, email: string): Promise<boolean> {
  const rows = await db
    .select({ id: studentAccount.id })
    .from(studentAccount)
    .innerJoin(student, eq(student.id, studentAccount.userId))
    .where(and(eq(student.email, email.trim().toLowerCase()), eq(studentAccount.providerId, 'credential')));
  return rows.length > 0;
}

/**
 * Tras entrar o terminar un paso: ¿qué hoja de contraseña le toca? (Decidido en el plan 3.) Solo con pase vivo, que solo
 * deja entrar con código. Con alta pendiente, ninguna (Decidido 3) y el pase se descarta. Si ya tiene, «cambiar» cada vez;
 * si no, «crear» una sola vez en todos sus aparatos (Decidido 1).
 */
export async function contrasenaQueSigue(
  db: DbOrTx,
  q: { alumnaId: string; sessionId: string; enAlta: boolean },
  now = new Date(),
): Promise<'crear' | 'cambiar' | null> {
  if (!(await hayPase(db, q.sessionId, q.alumnaId))) return null;
  if (q.enAlta) {
    await descartarPase(db, q.sessionId);
    return null;
  }
  if (await tieneContrasena(db, q.alumnaId)) return 'cambiar';
  // `is null` en la misma sentencia: con dos pestañas a la vez, solo una enseña la hoja.
  const marcada = await db
    .update(student)
    .set({ passwordOfferedAt: now })
    .where(and(eq(student.id, q.alumnaId), isNull(student.passwordOfferedAt)))
    .returning({ id: student.id });
  if (marcada.length) return 'crear';
  await descartarPase(db, q.sessionId);
  return null;
}
