import { CORREOS_NO_SALEN, HOY_NO_SALEN, SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

/** Lo que devuelve el cliente de Better Auth cuando algo falla. Sin `status`, no hubo respuesta (sin internet). */
export type AuthError = { status?: number; code?: string; message?: string };

/**
 * La nota de cuenta en pausa, con «Escribir por WhatsApp». El texto corto del dibujo del acceso (1797334543-26db), que el
 * usuario eligió el 2026-12-15 para toda la app (reemplaza al largo del 2026-12-01). Al unir con `reservas-critica-texto`,
 * que trae «…lo vemos contigo.», gana este.
 */
export const ACCOUNT_PAUSED = 'Tu cuenta está en pausa. Escríbenos y lo vemos.';

/** Sin respuesta del servidor. Solo para la alumna: el panel del equipo usa NETWORK_ERROR. */
export const ALUMNA_NETWORK_ERROR = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';

export const GOOGLE_FAILED = 'No pudimos entrar con Google. Intenta de nuevo o usa tu correo.';

/** Debajo de «Escribe tu código» y del código para cambiar el correo: dónde buscarlo si no llega. */
export const CODE_NOT_ARRIVED = '¿No te llega? Búscalo en Spam o en Promociones.';

/** Mis datos › cambiar el correo: el nuevo es el mismo de hoy. Aquí (y no en email-change.ts, que lee la base) para que la hoja lo use. */
export const SAME_EMAIL = 'Ese ya es tu correo.';

/** Al confirmar el correo nuevo, otra cuenta ya lo tiene. La hoja lo reconoce por este texto y pone «Escríbenos» junto. */
export const EMAIL_TAKEN = 'Ese correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.';

/** El código con el que el servidor avisa que la cuenta está en pausa (ALUMNA_AUTH_ERRORS.inactive). */
export const ACCOUNT_PAUSED_CODE = 'CUENTA_DESACTIVADA';

/**
 * Los códigos no están saliendo, donde el paso ya pone sus errores («Reenviar», Cambiar correo). Tu cuenta › Contraseña lo
 * reconoce por este texto y le suma «Escribir por WhatsApp» (acceso, página 3; `1798119952-cc4f`).
 */
export const NO_SALEN_MAS_TARDE = `${HOY_NO_SALEN} Inténtalo más tarde.`;

/** Los dos topes de códigos por correo: el de 15 minutos y el del día (`topes-correo.ts`). */
export const DEMASIADOS_CODIGOS = 'DEMASIADOS_CODIGOS';
export const CODIGOS_DEL_DIA = 'CODIGOS_DEL_DIA';
/** Cómo empieza el del día; lo demás, con la hora, lo escribe el servidor (`errorDeTope`). El paso del código lo reconoce así. */
export const YA_VARIOS_HOY = 'Ya te mandamos varios códigos hoy.';
export const esTopeDelDia = (mensaje: string) => mensaje.startsWith(YA_VARIOS_HOY);

const BY_CODE: Record<string, string> = {
  // El texto que eligió el usuario el 2026-12-01.
  INVALID_OTP: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
  OTP_EXPIRED: 'Ese código ya venció. Pide uno nuevo y listo.',
  // Al cuarto intento el código deja de servir (src/lib/alumna-auth.ts).
  TOO_MANY_ATTEMPTS: 'Ese código ya no sirve. Pide uno nuevo.',
  [ACCOUNT_PAUSED_CODE]: ACCOUNT_PAUSED,
  [CORREOS_NO_SALEN]: NO_SALEN_MAS_TARDE,
  [DEMASIADOS_CODIGOS]: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
};

/** Qué aviso sale al regresar de Google a Entrar con `?error=…`. */
export type GoogleError = 'pausa' | 'fallo' | null;

/**
 * Better Auth regresa de Google a nuestro errorCallbackURL con `?error=<código>`. Una cuenta en pausa llega con el
 * código propio (ALUMNA_AUTH_ERRORS.inactive, que lanza la red de seguridad de src/lib/alumna-auth.ts); cualquier
 * otro código (unable_to_create_user, access_denied, invalid_code…) es un fallo de Google. Solo con Google encendido.
 */
export function googleReturn(error: string | string[] | undefined, googleOn: boolean): GoogleError {
  const code = Array.isArray(error) ? error[0] : error;
  // Sin Google encendido nadie regresa de Google: una dirección con ?error=… escrita a mano no dice nada.
  if (!code || !googleOn) return null;
  return code === ACCOUNT_PAUSED_CODE ? 'pausa' : 'fallo';
}

/** Un error de entrar, en palabras para la alumna. */
export function authMessage(error: AuthError): string {
  if (error.code === CODIGOS_DEL_DIA) return error.message && esTopeDelDia(error.message) ? error.message : YA_VARIOS_HOY;
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code];
  if (error.status === 429) return TOO_MANY_ATTEMPTS;
  return error.status ? SERVER_ERROR : ALUMNA_NETWORK_ERROR;
}
