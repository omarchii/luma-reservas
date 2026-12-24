import { randomUUID } from 'node:crypto';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '@/db';
import { student, studentAccount, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS, type AlumnaAuth } from '@/lib/alumna-auth';
import { NO_SALEN_MAS_TARDE, authMessage } from '@/lib/alumna/auth-messages';
import type { CodeLimiter } from '@/lib/alumna/code-limit';
import { borrarPasesDe, crearPase, gastarPase, quitarSinCodigo } from '@/lib/alumna/contrasena-base';
import type { RevisarFiltrada } from '@/lib/alumna/contrasena-filtrada';
import type { ContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { FILTRADA, MUY_CORTA, NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { CORREO_INCOMPLETO, correoCompleto } from '@/lib/alumna/correo-valido';
import { errorSummary } from '@/lib/alumna/safe-log';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { clientIpFrom } from '@/lib/client-ip';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { passwordChangedEmail, passwordCreatedEmail } from '@/lib/email/templates';
import { UserFacingError } from '@/lib/errors';
import { fechaLarga } from '@/lib/fechas-es';
import { PASSWORD_MAX_LENGTH, passwordRules } from '@/lib/password-rules';
import { capitalizar } from '@/lib/text';
import { codigosNoSalen, puedePedirCodigo } from '@/lib/topes-correo';

/*
 * La contraseña de la alumna (spec 2026-12-15). Todo lo que la pone o la cambia pasa por guardarContrasena, que exige el
 * pase de esta sesión (contrasena-base.ts). Molde de email-change.ts: recibe auth, base, límites y cabeceras; los errores
 * para la pantalla son UserFacingError con su campo. Nunca se anota la contraseña, el hash, el código ni el correo.
 */

export type ContrasenaDeps = { auth: AlumnaAuth; db: Db; limites: ContrasenaLimites; codigos: CodeLimiter; revisar: RevisarFiltrada };
export type EstadoCorreoNuevo = 'libre' | 'tiene-cuenta' | 'en-pausa' | 'demasiadas' | 'no-salen';
type QuienAlumna = { id: string; email: string };

const correoSchema = z.object({ email: z.string().trim().toLowerCase().max(254) });
// El tope de 128 se revisa aparte, con su texto; este solo evita cuerpos enormes.
const contrasenaSchema = z.object({ password: z.string().max(1024) });
const codigoSchema = z.object({ otp: z.string().regex(/^\d{6}$/) });

/**
 * Lo que llega a una acción sin la forma que manda la pantalla (otro tipo, de más largo: alguien la llamó a mano) dice el
 * texto que la app ya tiene para ese campo, con el campo, y nunca el de zod (en inglés).
 */
function leer<T extends z.ZodType>(schema: T, raw: unknown, texto: string, campo?: string): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) throw new UserFacingError(texto, campo);
  return r.data;
}

/**
 * La contraseña que llegó a la acción. Lo que no es un texto, o pasa de 1,024, solo lo manda quien llama la acción a mano
 * (el campo es texto y tiene maxLength): «No pudimos guardarla…» sin campo, como lo de más de 128 (Decidido 11), y nunca
 * el texto de zod.
 */
const leerContrasena = (raw: unknown): string => leer(contrasenaSchema, raw, NO_SE_GUARDO).password;

function revisarLargo(password: string) {
  if (!passwordRules(password).ok) throw new UserFacingError(MUY_CORTA, 'password');
  // El campo no deja escribir más (maxLength); si llega, «No pudimos guardarla…» (Decidido 11).
  if (password.length > PASSWORD_MAX_LENGTH) throw new UserFacingError(NO_SE_GUARDO);
}

/** «Martes 15 de diciembre, 7:12 PM», con la hora de Cancún (la ficha «Cuándo» de los correos). */
export function cuandoDeAhora(now = new Date()): string {
  return `${capitalizar(fechaLarga(studioDate(now)))}, ${timeLabel(studioTime(now))}`;
}

/** Paso 1 de Crea tu cuenta. Revela si el correo tiene cuenta, a propósito (spec, §5.3), con su límite. */
export async function revisarCorreoNuevo(deps: ContrasenaDeps, input: { raw: unknown; headers: Headers }): Promise<EstadoCorreoNuevo> {
  const { email } = leer(correoSchema, input.raw, CORREO_INCOMPLETO, 'email');
  if (!correoCompleto(email)) throw new UserFacingError(CORREO_INCOMPLETO, 'email');
  // Crear la cuenta manda un código: si hoy no salen, se dice aquí, antes de mirar la cuenta.
  if (await codigosNoSalen(deps.db)) return 'no-salen';
  if (!deps.limites.correoNuevo(email, clientIpFrom(input.headers))) return 'demasiadas';
  const [row] = await deps.db.select({ active: student.active }).from(student).where(eq(student.email, email));
  if (!row) return 'libre';
  return row.active ? 'tiene-cuenta' : 'en-pausa';
}

/** Paso 2: largo y si es muy conocida. No escribe nada ni sabe de qué correo es. */
export async function revisarContrasenaNueva(deps: ContrasenaDeps, input: { raw: unknown; headers: Headers }): Promise<'ok'> {
  const password = leerContrasena(input.raw);
  revisarLargo(password);
  // Con el límite agotado no se pregunta afuera y se sigue: guardarContrasena revisa otra vez (Decidido en el plan 5).
  if (!deps.limites.contrasenaNueva(clientIpFrom(input.headers))) return 'ok';
  if ((await deps.revisar(password)) === 'filtrada') throw new UserFacingError(FILTRADA, 'password');
  return 'ok';
}

/**
 * El único camino que pone o cambia una contraseña (spec, §5.7). Sin pase vivo de ESTA sesión no escribe nada (error
 * con campo PASE: la pantalla actúa, Decidido 7). Crear no toca sesiones; cambiar cierra las demás de la alumna.
 */
export async function guardarContrasena(
  deps: ContrasenaDeps,
  input: { alumnaId: string; sessionId: string; enAlta: boolean; raw: unknown },
): Promise<{ creada: boolean }> {
  if (!deps.limites.guardar(input.alumnaId)) throw new UserFacingError(NO_SE_GUARDO);
  const password = leerContrasena(input.raw);
  revisarLargo(password);
  // Antes de abrir la transacción: una espera de afuera no deja candados puestos.
  const revision = await deps.revisar(password);
  if (revision === 'filtrada') throw new UserFacingError(FILTRADA, 'password');
  if (revision === 'sin-respuesta') console.warn('[contraseña] no se pudo revisar si es conocida; se guardó sin revisar (Decidido 2)');
  const hash = await (await deps.auth.$context).password.hash(password);

  const r = await deps.db.transaction(async (tx) => {
    // Primero la fila de la alumna con candado: dos guardados de sesiones distintas van uno tras otro, y el segundo ve lo
    // que dejó el primero (su fila `credential`: es un cambio, no otra contraseña; y las sesiones que cerró). Entrar con
    // contraseña también espera este candado al crear su sesión (la llave de student_session a student).
    const [s] = await tx
      .select({ active: student.active, email: student.email, name: student.name })
      .from(student)
      .where(eq(student.id, input.alumnaId))
      .for('update');
    // Otro cambio pudo cerrar esta sesión mientras esperaba el candado: sin sesión no se escribe (spec, §5.7.1).
    const [viva] = await tx.select({ id: studentSession.id }).from(studentSession).where(eq(studentSession.id, input.sessionId));
    if (!viva) throw new UserFacingError(NO_SE_GUARDO);
    if (!(await gastarPase(tx, input.sessionId, input.alumnaId))) throw new UserFacingError(NO_SE_GUARDO, PASE);
    if (!s?.active) throw new UserFacingError(NO_SE_GUARDO);
    const [cuenta] = await tx
      .select({ id: studentAccount.id })
      .from(studentAccount)
      .where(and(eq(studentAccount.userId, input.alumnaId), eq(studentAccount.providerId, 'credential')));
    if (cuenta) {
      await tx.update(studentAccount).set({ password: hash, updatedAt: new Date() }).where(eq(studentAccount.id, cuenta.id));
      // Sin cookie cache en la sesión de la alumna: borrar las filas saca a los otros aparatos en su siguiente pedido.
      await tx.delete(studentSession).where(and(eq(studentSession.userId, input.alumnaId), ne(studentSession.id, input.sessionId)));
      // Y sus pases: un pase no vive más que su sesión (el de esta ya se gastó).
      await borrarPasesDe(tx, input.alumnaId);
      return { creada: false, email: s.email, name: s.name };
    }
    // Las horas con el reloj de la app, como la sesión (`contrasenaEscritaEnLaSesion` las compara).
    const ahora = new Date();
    await tx.insert(studentAccount).values({ id: randomUUID(), accountId: input.alumnaId, providerId: 'credential', userId: input.alumnaId, password: hash, createdAt: ahora, updatedAt: ahora });
    return { creada: true, email: s.email, name: s.name };
  });

  deps.limites.fallos.clear(r.email);
  // «Creaste…» no sale en el alta (Decidido 9); «Cambiaste…» sale siempre.
  if (!(r.creada && input.enAlta)) await avisarPorCorreo(deps.db, r);
  return { creada: r.creada };
}

async function avisarPorCorreo(db: Db, r: { creada: boolean; email: string; name: string }) {
  try {
    const footer = await loadEmailFooter(db);
    const base = { name: r.name, cuando: cuandoDeAhora(), footer, assetsBase: emailAssetsBase() };
    await sendEmail({ to: r.email, ...(r.creada ? passwordCreatedEmail(base) : passwordChangedEmail(base)) });
  } catch (err) {
    // Lo guardado se queda; solo el tipo de error (el mensaje puede traer el correo).
    console.error('[correo] no salió el aviso de la contraseña de una alumna', errorSummary(err));
  }
}

const muchosCodigos = () => new UserFacingError(authMessage({ code: ALUMNA_AUTH_ERRORS.tooManyCodes }));

/** Tu cuenta: manda «el código para tu contraseña» (tipo forget-password del plugin) a su correo. */
export async function pedirCodigoContrasena(deps: ContrasenaDeps, input: { alumna: QuienAlumna; headers: Headers }): Promise<void> {
  if (await codigosNoSalen(deps.db)) throw new UserFacingError(NO_SALEN_MAS_TARDE);
  if (!deps.limites.pedirCodigo(input.alumna.id)) throw muchosCodigos();
  if (!deps.codigos.allow(input.alumna.email, clientIpFrom(input.headers))) throw muchosCodigos();
  if (!(await puedePedirCodigo(deps.db, input.alumna.email))) throw muchosCodigos();
  // Desde el servidor: la ruta está cerrada por HTTP (disabledPaths) y esta llamada no pasa el límite de Better Auth.
  await deps.auth.api.requestPasswordResetEmailOTP({ body: { email: input.alumna.email }, headers: input.headers });
}

/** Tu cuenta: el código bien deja el pase de esta sesión. 3 intentos por código (plugin) y 10 por alumna. */
export async function confirmarCodigoContrasena(deps: ContrasenaDeps, input: { alumna: QuienAlumna; sessionId: string; raw: unknown }): Promise<void> {
  if (!deps.limites.confirmar(input.alumna.id)) throw new UserFacingError(authMessage({ code: 'TOO_MANY_ATTEMPTS' }), 'otp');
  const { otp } = leer(codigoSchema, input.raw, authMessage({ code: 'INVALID_OTP' }), 'otp');
  const email = input.alumna.email.toLowerCase();
  try {
    await deps.auth.api.checkVerificationOTP({ body: { email, type: 'forget-password', otp } });
  } catch (err) {
    const code = (err as { body?: { code?: unknown } }).body?.code;
    if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED' || code === 'TOO_MANY_ATTEMPTS') throw new UserFacingError(authMessage({ code }), 'otp');
    throw err;
  }
  // checkVerificationOTP deja el código vivo («restore»): se borra aquí, ya usado.
  await deps.db.delete(studentVerification).where(eq(studentVerification.identifier, `forget-password-otp-${email}`));
  await crearPase(deps.db, input.sessionId, input.alumna.id);
  // Ya probó un código en esta sesión: cambiar el correo en Mis datos sigue como hoy (caso 15, contrasena-base.ts).
  await quitarSinCodigo(deps.db, input.sessionId);
}
