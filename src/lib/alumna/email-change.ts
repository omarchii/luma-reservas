import { isAPIError } from 'better-auth/api';
import { z } from 'zod';
import type { Db } from '@/db';
import { ALUMNA_AUTH_ERRORS, codesPerIp, type AlumnaAuth } from '@/lib/alumna-auth';
import { EMAIL_TAKEN, SAME_EMAIL, authMessage } from '@/lib/alumna/auth-messages';
import { CODE_WINDOW_MS, createCodeLimiter } from '@/lib/alumna/code-limit';
import { errorSummary } from '@/lib/alumna/safe-log';
import { clientIpFrom } from '@/lib/client-ip';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { createRateLimiter } from '@/lib/rate-limit';
import { parseInput } from '@/lib/validation';

/*
 * Mis datos › Cambiar correo. Se manda un código al correo nuevo y, con él, la cuenta cambia de correo; hasta
 * confirmarlo sigue entrando con el de antes (spec, sección 2). Usa el plugin de códigos de Better Auth desde el
 * servidor: sus rutas siguen apagadas por fuera (src/lib/alumna-auth.ts, lectura 4 del plan del 2f-cuenta).
 */

const BAD_EMAIL = 'Revisa el correo, parece que le falta algo.';
export { EMAIL_TAKEN, SAME_EMAIL } from './auth-messages';

const newEmail = z.string({ error: 'Revisa los datos.' }).trim().toLowerCase().max(254, BAD_EMAIL).pipe(z.email(BAD_EMAIL));
const requestSchema = z.object({ newEmail }, { error: 'Revisa los datos.' });
const confirmSchema = z.object(
  { newEmail, otp: z.string({ error: 'Revisa los datos.' }).trim().regex(/^\d{6}$/, 'Escribe los 6 números del código.') },
  { error: 'Revisa los datos.' },
);

/** Cuántos códigos para cambiar el correo puede pedir una misma alumna en la ventana, sin importar a qué correo. */
export const CODES_PER_STUDENT = 5;

export type EmailChangeLimiter = { allow(studentId: string, newEmail: string, ip: string, now?: number): boolean };

/**
 * Cuántos códigos para cambiar el correo cada 15 minutos: 5 por alumna (así nadie con cuenta manda correos de LÜMA
 * a muchos correos ajenos), y además 5 por correo nuevo y 20 por IP, como entrar. Primero la alumna: si ya no puede,
 * no gasta el cupo de la IP ni el del correo. `perIp` es el de la IP (20 si no se dice).
 */
export function createEmailChangeLimiter(opts: { perIp?: number } = {}): EmailChangeLimiter {
  const byStudent = createRateLimiter(CODES_PER_STUDENT, CODE_WINDOW_MS);
  const codes = createCodeLimiter({ perIp: opts.perIp });
  return { allow: (studentId, to, ip, now = Date.now()) => byStudent(studentId, now) && codes.allow(to, ip, now) };
}

/**
 * El de la app. Con el código fijo de las pruebas (`codesPerIp`, como entrar) la IP sube a 200: todas las pruebas de
 * navegador entran desde la misma IP y no comparten el tope de 20. En producción, 20.
 */
export const emailChangeLimiter: EmailChangeLimiter = createEmailChangeLimiter({ perIp: codesPerIp() });

type Who = { id: string; email: string; name: string };
type Input = { who: Who; raw: unknown; headers: Headers };

/** Un error de Better Auth en palabras para la alumna, junto al campo que toca. Lo que no conoce, sigue su camino. */
function toUserError(err: unknown): never {
  if (isAPIError(err)) {
    const code = typeof err.body?.code === 'string' ? err.body.code : undefined;
    if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED' || code === 'TOO_MANY_ATTEMPTS') throw new UserFacingError(authMessage({ code }), 'otp');
    if (code === 'EMAIL_ALREADY_IN_USE' || err.body?.message === 'Email already in use') throw new UserFacingError(EMAIL_TAKEN, 'newEmail');
    // Confirmó en otra pestaña el mismo correo (caso 12 de Fable): ya es el suyo. Better Auth lo dice sin código.
    if (err.body?.message === 'Email is the same') throw new UserFacingError(SAME_EMAIL, 'otp');
  }
  // Dos confirmaron el mismo correo a la vez: las dos pasaron la revisión de Better Auth y la segunda chocó con el
  // unique de student.email. Es lo mismo que «ya tiene cuenta» (y el error, que trae el correo, no va al registro).
  if (isUniqueViolation(err)) throw new UserFacingError(EMAIL_TAKEN, 'newEmail');
  throw err;
}

/**
 * Manda el código al correo nuevo. Si ese correo ya tiene cuenta, Better Auth no lo manda y responde igual
 * (no revela que existe).
 */
export async function requestEmailChange(auth: AlumnaAuth, limiter: EmailChangeLimiter, input: Input): Promise<void> {
  const { newEmail: to } = parseInput(requestSchema, input.raw);
  if (to === input.who.email.toLowerCase()) throw new UserFacingError(SAME_EMAIL, 'newEmail');
  if (!limiter.allow(input.who.id, to, clientIpFrom(input.headers))) throw new UserFacingError(authMessage({ code: ALUMNA_AUTH_ERRORS.tooManyCodes }), 'newEmail');
  try {
    await auth.api.requestEmailChangeEmailOTP({ body: { newEmail: to }, headers: input.headers });
  } catch (err) {
    toUserError(err);
  }
}

/** Con el código, la cuenta cambia de correo (y su cookie se renueva con él). Después se le avisa al de antes. */
export async function confirmEmailChange(auth: AlumnaAuth, db: Db, input: Input): Promise<{ email: string }> {
  const { newEmail: to, otp } = parseInput(confirmSchema, input.raw);
  try {
    await auth.api.changeEmailEmailOTP({ body: { newEmail: to, otp }, headers: input.headers });
  } catch (err) {
    toUserError(err);
  }
  await tellOldEmail(db, input.who);
  return { email: to };
}

/** «Cambió tu correo de LÜMA», al de antes, por si no fue ella. Si no sale, el cambio ya quedó: solo se anota el tipo de error. */
async function tellOldEmail(db: Db, who: Who): Promise<void> {
  try {
    const footer = await loadEmailFooter(db);
    await sendEmail({ to: who.email, ...emailChangedEmail({ name: who.name, donde: 'app', footer, assetsBase: emailAssetsBase() }) });
  } catch (err) {
    console.error('[correo] no salió el aviso de correo cambiado de una alumna', errorSummary(err));
  }
}
