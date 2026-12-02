import { SERVER_ERROR, TOO_MANY_ATTEMPTS } from '@/lib/messages';

/** Lo que devuelve el cliente de Better Auth cuando algo falla. Sin `status`, no hubo respuesta (sin internet). */
export type AuthError = { status?: number; code?: string };

export const ACCOUNT_PAUSED = 'Tu cuenta está en pausa, así que por ahora no puedes entrar. Escríbenos y lo vemos juntas.';

/** Sin respuesta del servidor. Solo para la alumna: el panel del equipo usa NETWORK_ERROR. */
export const ALUMNA_NETWORK_ERROR = 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.';

export const GOOGLE_FAILED = 'No pudimos entrar con Google. Intenta de nuevo o usa tu correo.';

/** Debajo de «Escribe tu código» y del código para cambiar el correo: dónde buscarlo si no llega. */
export const CODE_NOT_ARRIVED = '¿No te llega? Búscalo en Spam o en Promociones.';

const BY_CODE: Record<string, string> = {
  // El texto que eligió el usuario el 2026-12-01.
  INVALID_OTP: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
  OTP_EXPIRED: 'Ese código ya venció. Pide uno nuevo y listo.',
  // Al cuarto intento el código deja de servir (src/lib/alumna-auth.ts).
  TOO_MANY_ATTEMPTS: 'Ese código ya no sirve. Pide uno nuevo.',
  CUENTA_DESACTIVADA: ACCOUNT_PAUSED,
  DEMASIADOS_CODIGOS: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
};

/** Un error de entrar, en palabras para la alumna. */
export function authMessage(error: AuthError): string {
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code];
  if (error.status === 429) return TOO_MANY_ATTEMPTS;
  return error.status ? SERVER_ERROR : ALUMNA_NETWORK_ERROR;
}
