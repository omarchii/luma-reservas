import { isAPIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db';
import { studentVerification } from '@/db/schema';
import { CODE_MINUTES, codesPerIp, type AlumnaAuth } from '@/lib/alumna-auth';
import { EMAIL_TAKEN, NO_SALEN_MAS_TARDE, SAME_EMAIL, authMessage } from '@/lib/alumna/auth-messages';
import { olvidarCodigo } from '@/lib/alumna/codigo-guardado';
import { errorDeTope } from '@/lib/alumna/codigos-tope';
import { CODE_WINDOW_MS, createCodeLimiter } from '@/lib/alumna/code-limit';
import type { ContrasenaDeps } from '@/lib/alumna/contrasena';
import { faltaCodigo, quitarSinCodigo } from '@/lib/alumna/contrasena-base';
import { errorSummary } from '@/lib/alumna/safe-log';
import { clientIpFrom } from '@/lib/client-ip';
import { sendEmail } from '@/lib/email';
import { ESPERANDO, mandarAcceso, turnoDeCodigo } from '@/lib/email/acceso';
import { emailAssetsBase } from '@/lib/email/assets';
import { claseDeFalla } from '@/lib/email/fallas';
import { loadEmailFooter } from '@/lib/email/footer';
import { codigoCorreoDeHoyEmail, emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { GENERIC_ERROR, SERVER_ERROR } from '@/lib/messages';
import { createRateLimiter } from '@/lib/rate-limit';
import { apartarCodigoDeHoy, codigosNoSalen, topeDeCambioDeCorreo, topeDeCodigo } from '@/lib/topes-correo';
import { parseInput } from '@/lib/validation';

/*
 * Mis datos › Cambiar correo. Se manda un código al correo nuevo y, con él, la cuenta cambia de correo; hasta
 * confirmarlo sigue entrando con el de antes (spec, sección 2). Usa el plugin de códigos de Better Auth desde el
 * servidor: sus rutas siguen apagadas por fuera (src/lib/alumna-auth.ts, lectura 4 del plan del 2f-cuenta).
 *
 * Caso 15 (ELECCIONES-ACCESO, 2026-12-16): si la sesión entró con contraseña y aún no probó un código, antes va un código
 * al correo de hoy (`pedirCodigoDeHoy` y `confirmarCodigoDeHoy`). Sin él, pedir y confirmar el cambio no hacen nada y dicen
 * el error genérico: no basta con que la pantalla esconda el paso.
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
/** `sessionId`: la sesión de esta petición (la de `headers`), para saber si ya probó un código (caso 15). */
type Input = { who: Who; sessionId: string; raw: unknown; headers: Headers };

/**
 * Falta el código al correo de hoy (caso 15). El texto es el genérico de siempre; el código (`falta_codigo`) es para la hoja:
 * una pestaña abierta antes de entrar con contraseña en otra cree que no hace falta y, con él, va a «Primero, tu código.».
 */
export const FALTA_CODIGO = 'falta_codigo' as const;
export class FaltaCodigoError extends UserFacingError {
  readonly code = FALTA_CODIGO;
  constructor(campo: 'newEmail' | 'otp') {
    super(GENERIC_ERROR, campo);
  }
}

/** La sesión entró con contraseña y no ha probado un código: no se cambia el correo (caso 15). */
async function exigirCodigoDeHoy(db: Db, input: Input, campo: 'newEmail' | 'otp') {
  if (await faltaCodigo(db, input.sessionId, input.who.id)) throw new FaltaCodigoError(campo);
}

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
export async function requestEmailChange(auth: AlumnaAuth, db: Db, limiter: EmailChangeLimiter, input: Input): Promise<void> {
  const { newEmail: to } = parseInput(requestSchema, input.raw);
  if (to === input.who.email.toLowerCase()) throw new UserFacingError(SAME_EMAIL, 'newEmail');
  // Antes del límite: sin el código de hoy no gasta el cupo de la alumna ni el del correo nuevo.
  await exigirCodigoDeHoy(db, input, 'newEmail');
  if (await codigosNoSalen(db)) throw new UserFacingError(NO_SALEN_MAS_TARDE, 'newEmail');
  const ip = clientIpFrom(input.headers);
  const cabe = limiter.allow(input.who.id, to, ip);
  const tope = await topeDeCambioDeCorreo(db, input.who.id, to, { cabe, ip });
  if (tope) throw new UserFacingError(authMessage(errorDeTope(tope)), 'newEmail');
  try {
    await auth.api.requestEmailChangeEmailOTP({ body: { newEmail: to }, headers: input.headers });
  } catch (err) {
    toUserError(err);
  }
}

/** Con el código, la cuenta cambia de correo (y su cookie se renueva con él). Después se le avisa al de antes. */
export async function confirmEmailChange(auth: AlumnaAuth, db: Db, input: Input): Promise<{ email: string }> {
  const { newEmail: to, otp } = parseInput(confirmSchema, input.raw);
  await exigirCodigoDeHoy(db, input, 'otp');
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

/* ───────────── Caso 15: el código al correo de hoy, cuando la sesión entró con contraseña ───────────── */

type DepsDeHoy = Pick<ContrasenaDeps, 'auth' | 'db' | 'limites' | 'codigos'>;
type QuienDeHoy = { id: string; email: string };
/** El código es del tipo `email-verification` del plugin (ninguna otra cosa de la app lo usa; su ruta está cerrada por HTTP). */
const deHoyId = (email: string) => `email-verification-otp-${email}`;
const codigoSchema = z.object({ otp: z.string().regex(/^\d{6}$/) });

/**
 * Mis datos › «Cambiar» el correo con la sesión que entró con contraseña: el código va al correo de hoy («Confirma que eres
 * tú»). Cuenta en los mismos topes que el código de Tu cuenta: 5 por alumna, los de `createCodeLimiter` (5 por correo, 20
 * por IP) y los de la base (`topes-correo.ts`). Si el correo no sale, lo dice (la hoja abre con «Algo falló de nuestro lado…», `j-cod`, o con
 * «Hoy los correos no están saliendo…» si ya se sabe que no salen).
 * Regresa `false` sin mandar nada ni gastar los topes si a esta sesión ya no le falta el código (lo probó en otra pestaña):
 * la hoja va directo a «Tu correo nuevo».
 */
export async function pedirCodigoDeHoy(deps: DepsDeHoy, input: { alumna: QuienDeHoy; sessionId: string; headers: Headers }): Promise<boolean> {
  if (!(await faltaCodigo(deps.db, input.sessionId, input.alumna.id))) return false;
  if (await codigosNoSalen(deps.db)) throw new UserFacingError(NO_SALEN_MAS_TARDE);
  const email = input.alumna.email.toLowerCase();
  const ip = clientIpFrom(input.headers);
  const cabe = deps.limites.pedirCodigo(input.alumna.id) && deps.codigos.allow(input.alumna.email, ip);
  const tope = await topeDeCodigo(deps.db, email, { cabe, ip });
  if (tope) throw new UserFacingError(authMessage(errorDeTope(tope)));
  const footer = await loadEmailFooter(deps.db);
  const hoy = await apartarCodigoDeHoy(deps.db, 'email-verification', email);
  if (hoy.lleno !== null) {
    console.error(`[correo] no se mandó el código al correo de hoy de una alumna: se llenó el tope de hoy (${hoy.lleno})`);
    throw await noSalio(deps.db);
  }
  // Vale solo el más nuevo (al confirmar se borran todos) y el correo del anterior ya no se reintenta. Si el nuevo no sale, se borra solo ese y el
  // que ya le llegó sigue sirviendo.
  const turno = turnoDeCodigo('email-verification', email);
  try {
    const code = await deps.auth.api.createVerificationOTP({ body: { email, type: 'email-verification' } });
    const olvidar = async () => olvidarCodigo(deps.db, (await deps.auth.$context).secretConfig, deHoyId(email), code);
    try {
      const msg = codigoCorreoDeHoyEmail({ code, minutes: CODE_MINUTES, footer, assetsBase: emailAssetsBase() });
      await mandarAcceso(deps.db, { to: input.alumna.email, ...msg }, { ...ESPERANDO, sigue: turno.sigue, siNoSalio: () => Promise.all([hoy.devolver(), olvidar()]) });
    } catch (err) {
      // Solo el tipo de error: su mensaje puede traer el correo.
      console.error('[correo] no salió el código al correo de hoy de una alumna', errorSummary(err));
      throw await noSalio(deps.db, err);
    }
  } finally {
    turno.termina();
  }
  return true;
}

/** El código no salió. Por el cupo o la cuenta no sale ninguno, y puede que eso todavía no se haya guardado (`sendEmail` no espera). */
async function noSalio(db: Db, err?: unknown) {
  const clase = claseDeFalla(err);
  const ninguno = clase === 'cupo' || clase === 'cuenta' || (await codigosNoSalen(db));
  return new UserFacingError(ninguno ? NO_SALEN_MAS_TARDE : SERVER_ERROR);
}

/** El código bien: desde ahora, en esta sesión, el correo se cambia como hoy. 3 intentos por código y 10 por alumna. */
export async function confirmarCodigoDeHoy(deps: DepsDeHoy, input: { alumna: QuienDeHoy; sessionId: string; raw: unknown }): Promise<void> {
  if (!deps.limites.confirmar(input.alumna.id)) throw new UserFacingError(authMessage({ code: 'TOO_MANY_ATTEMPTS' }), 'otp');
  const r = codigoSchema.safeParse(input.raw);
  if (!r.success) throw new UserFacingError(authMessage({ code: 'INVALID_OTP' }), 'otp');
  const email = input.alumna.email.toLowerCase();
  try {
    await deps.auth.api.checkVerificationOTP({ body: { email, type: 'email-verification', otp: r.data.otp } });
  } catch (err) {
    const code = isAPIError(err) ? err.body?.code : undefined;
    if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED' || code === 'TOO_MANY_ATTEMPTS') throw new UserFacingError(authMessage({ code }), 'otp');
    throw err;
  }
  // checkVerificationOTP deja el código vivo («restore»): se borra aquí, ya usado.
  await deps.db.delete(studentVerification).where(eq(studentVerification.identifier, deHoyId(email)));
  await quitarSinCodigo(deps.db, input.sessionId);
}
