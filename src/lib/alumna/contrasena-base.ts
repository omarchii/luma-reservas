import { randomUUID } from 'node:crypto';
import { and, eq, gt, gte, inArray, isNull, like, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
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

/**
 * Deja el pase de esta sesión: quita el que hubiera y pone uno nuevo de 15 minutos. La marca de «Ya entraste» de la sesión
 * se va con el pase de antes (el código de Tu cuenta no la hace salir).
 */
export async function crearPase(db: DbOrTx, sessionId: string, studentId: string, now = new Date()) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
  await quitarYaEntraste(db, sessionId);
  await db.insert(studentVerification).values({
    id: randomUUID(),
    identifier: paseId(sessionId),
    value: studentId,
    expiresAt: new Date(now.getTime() + PASE_MINUTOS * 60_000),
  });
}

/** El pase vivo de esta sesión y de esta alumna (su fila y cuándo vence), o null. No lo gasta. */
async function paseVivo(db: DbOrTx, sessionId: string, studentId: string) {
  const [row] = await db
    .select({ id: studentVerification.id, expiresAt: studentVerification.expiresAt })
    .from(studentVerification)
    .where(and(eq(studentVerification.identifier, paseId(sessionId)), eq(studentVerification.value, studentId), gt(studentVerification.expiresAt, sql`now()`)));
  return row ?? null;
}

/** ¿Hay un pase vivo de esta sesión y de esta alumna? No lo gasta. */
export async function hayPase(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  return (await paseVivo(db, sessionId, studentId)) !== null;
}

/** Gasta el pase. Dentro de la transacción de guardarContrasena: con dos guardados a la vez, solo uno lo encuentra. */
export async function gastarPase(db: DbOrTx, sessionId: string, studentId: string): Promise<boolean> {
  const rows = await db
    .delete(studentVerification)
    .where(and(eq(studentVerification.identifier, paseId(sessionId)), eq(studentVerification.value, studentId), gt(studentVerification.expiresAt, sql`now()`)))
    .returning({ id: studentVerification.id });
  if (rows.length) await quitarYaEntraste(db, sessionId);
  return rows.length > 0;
}

export async function descartarPase(db: DbOrTx, sessionId: string) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
  await quitarYaEntraste(db, sessionId);
}

/**
 * Todos los pases de la alumna: al cambiar la contraseña se cierran sus otras sesiones, y con ellas se van sus pases (y las
 * marcas de «Ya entraste» que iban con ellos).
 */
export async function borrarPasesDe(db: DbOrTx, studentId: string) {
  const idos = await db
    .delete(studentVerification)
    .where(and(like(studentVerification.identifier, `${PREFIJO}%`), eq(studentVerification.value, studentId)))
    .returning({ id: studentVerification.id });
  if (idos.length)
    await db.delete(studentVerification).where(and(like(studentVerification.identifier, `${YA_ENTRASTE}%`), inArray(studentVerification.value, idos.map((p) => p.id))));
}

/*
 * «Ya entraste» (plan acceso-fondo-ya-entraste, opción A, aprobado el 2026-12-16): tras el código de Entrar, la app va a
 * donde iba y el armazón abre ahí la hoja de la contraseña. La marca es una fila de student_verification atada a ESA sesión
 * (`ya-entraste:<sesión>`), con `value` = el id de la fila del pase y su mismo vencimiento: sin ese pase vivo (guardó,
 * venció, lo gastó otra pestaña o Tu cuenta dio otro) no sale nada. No da permiso de nada (guardar sigue pidiendo el pase):
 * solo dice «enseña la hoja». No lleva correo, código ni contraseña. La pone `contrasenaQueSigue`; la quitan la ✕, el
 * guardado y todo lo que quita su pase. Su prefijo no choca con `contrasena:` ni con `sin-codigo:`.
 *
 * Con «crear», `password_offered_at` se llena cuando el armazón de verdad la enseña (spec §3 y §5.2), no al entrar: si la
 * alumna se fue a otra página y el pase venció sin que saliera, la siguiente entrada con código se la ofrece. Al enseñarla,
 * la marca guarda ese mismo instante en su `updated_at`: así la sesión que la enseñó la sigue enseñando al recargar (Decidido
 * 5 del fondo) y otra sesión que entró a la vez ya no (sale una sola vez en todos sus aparatos, Decidido 1).
 */
const YA_ENTRASTE = 'ya-entraste:';
export const yaEntrasteId = (sessionId: string) => `${YA_ENTRASTE}${sessionId}`;

async function marcarYaEntraste(db: DbOrTx, sessionId: string, pase: { id: string; expiresAt: Date }) {
  await quitarYaEntraste(db, sessionId);
  await db.insert(studentVerification).values({ id: randomUUID(), identifier: yaEntrasteId(sessionId), value: pase.id, expiresAt: pase.expiresAt });
}

export async function quitarYaEntraste(db: DbOrTx, sessionId: string) {
  await db.delete(studentVerification).where(eq(studentVerification.identifier, yaEntrasteId(sessionId)));
}

/**
 * El armazón: ¿abre aquí la hoja de «Ya entraste»? `crear` si aún no tiene contraseña, `cambiar` si ya tiene; null sin
 * marca de esta sesión, o sin su pase vivo y de esta alumna, o si otra sesión ya enseñó «crear». Con «crear», la marca como
 * ofrecida en ese momento (`ensenarCrear`).
 *
 * El armazón escribe al enseñar la hoja (una lectura de página que llena `passwordOfferedAt`). Es seguro: tras el código,
 * Entrar llega a la página con una navegación completa (`window.location.assign`, no una precarga), así que la primera vez
 * que el armazón corre en esa sesión es con la página a la vista. Una precarga de `<Link>` no llega antes: las rutas
 * dinámicas solo se precargan hasta el primer `loading.js`, y sin él (casi todas las de la app) nada del armazón; las que sí
 * lo tienen (Mis datos, Tu salud) se precargan desde una página que ya corrió el armazón, y ahí repite lo mismo con la
 * misma marca, sin volver a escribir.
 */
export async function hojaYaEntraste(db: DbOrTx, q: { sessionId: string; alumnaId: string }): Promise<'crear' | 'cambiar' | null> {
  const pase = alias(studentVerification, 'pase');
  const [row] = await db
    .select({
      marca: studentVerification.id,
      tiene: sql<boolean>`exists (select 1 from ${studentAccount} where ${studentAccount.userId} = ${q.alumnaId} and ${studentAccount.providerId} = 'credential')`,
    })
    .from(studentVerification)
    .innerJoin(pase, eq(pase.id, studentVerification.value))
    .where(
      and(
        eq(studentVerification.identifier, yaEntrasteId(q.sessionId)),
        gt(studentVerification.expiresAt, sql`now()`),
        eq(pase.identifier, paseId(q.sessionId)),
        eq(pase.value, q.alumnaId),
        gt(pase.expiresAt, sql`now()`),
      ),
    );
  if (!row) return null;
  if (row.tiene) return 'cambiar';
  if (await ensenarCrear(db, q.alumnaId, row.marca)) return 'crear';
  // Otro aparato ya la enseñó: esta sesión pierde su marca, para no volver a preguntar (ni abrir una transacción) en cada
  // carga mientras dure el pase (15 minutos).
  await quitarYaEntraste(db, q.sessionId);
  return null;
}

/** ¿Fue esta marca la que la ofreció? (guarda el mismo instante que `passwordOfferedAt`). */
async function laOfrecioEsta(db: DbOrTx, marcaId: string, ofrecida: Date): Promise<boolean> {
  const [m] = await db.select({ en: studentVerification.updatedAt }).from(studentVerification).where(eq(studentVerification.id, marcaId));
  return m?.en.getTime() === ofrecida.getTime();
}

/**
 * «Crea tu contraseña» se va a enseñar con esta marca: si aún no se le ofreció, se marca como ofrecida ahora y la marca
 * guarda el mismo instante; si ya, sale solo si fue esta marca la que la ofreció (recargar). Ya ofrecida, solo se compara,
 * sin tomar la fila (`ofrecida` ya no cambia: solo se llena una vez). Si no, en una transacción con la fila de la alumna
 * tomada: dos pestañas o dos aparatos a la vez no la ofrecen dos veces.
 */
async function ensenarCrear(db: DbOrTx, alumnaId: string, marcaId: string): Promise<boolean> {
  const [antes] = await db.select({ ofrecida: student.passwordOfferedAt }).from(student).where(eq(student.id, alumnaId));
  if (!antes) return false;
  if (antes.ofrecida) return laOfrecioEsta(db, marcaId, antes.ofrecida);
  return db.transaction(async (tx) => {
    // `no key update`, como `lockStudentRow`: el UPDATE no toca la llave, y así no detiene el FOR KEY SHARE de las llaves
    // foráneas a `student` (la copia del 3a, `INSERT INTO sale`, a media migración): con `update` cabía un abrazo (40P01).
    const [yo] = await tx.select({ ofrecida: student.passwordOfferedAt }).from(student).where(eq(student.id, alumnaId)).for('no key update');
    if (!yo) return false;
    if (yo.ofrecida) return laOfrecioEsta(tx, marcaId, yo.ofrecida);
    const ahora = new Date();
    await tx.update(student).set({ passwordOfferedAt: ahora }).where(eq(student.id, alumnaId));
    await tx.update(studentVerification).set({ updatedAt: ahora }).where(eq(studentVerification.id, marcaId));
    return true;
  });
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

/**
 * ¿Su contraseña se escribió en esta sesión (creada o cambiada después de que la sesión nació)? Para el reintento del
 * guardado tras el código de «Crea tu cuenta» (`guardarTrasElCodigo`, T17-5): una contraseña que ya tenía de antes no cuenta
 * como la que se acaba de guardar. Sin esa sesión, no. Las dos horas son del servidor de la app (`guardarContrasena` y Better
 * Auth ponen `new Date()`), no del reloj de la base.
 */
export async function contrasenaEscritaEnLaSesion(db: DbOrTx, q: { alumnaId: string; sessionId: string }): Promise<boolean> {
  const rows = await db
    .select({ id: studentAccount.id })
    .from(studentAccount)
    .innerJoin(studentSession, and(eq(studentSession.id, q.sessionId), eq(studentSession.userId, q.alumnaId)))
    .where(and(eq(studentAccount.userId, q.alumnaId), eq(studentAccount.providerId, 'credential'), gte(studentAccount.updatedAt, studentSession.createdAt)));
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
 * si no, «crear» mientras no se le haya ofrecido (Decidido 1). Con hoja, deja la marca de «Ya entraste»: la abre el
 * armazón de la app, en la página a la que iba, y es él quien la marca como ofrecida al enseñarla (`hojaYaEntraste`).
 */
export async function contrasenaQueSigue(db: DbOrTx, q: { alumnaId: string; sessionId: string; enAlta: boolean }): Promise<'crear' | 'cambiar' | null> {
  const pase = await paseVivo(db, q.sessionId, q.alumnaId);
  if (!pase) return null;
  if (q.enAlta) {
    await descartarPase(db, q.sessionId);
    return null;
  }
  if (await tieneContrasena(db, q.alumnaId)) {
    await marcarYaEntraste(db, q.sessionId, pase);
    return 'cambiar';
  }
  // Aún no se le ofrece: la marca. «Ofrecida» se llena al enseñarla (si dos aparatos entran a la vez, la enseña el primero).
  const [sinOfrecer] = await db
    .select({ id: student.id })
    .from(student)
    .where(and(eq(student.id, q.alumnaId), isNull(student.passwordOfferedAt)));
  if (sinOfrecer) {
    await marcarYaEntraste(db, q.sessionId, pase);
    return 'crear';
  }
  await descartarPase(db, q.sessionId);
  return null;
}
