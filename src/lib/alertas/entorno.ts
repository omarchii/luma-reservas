import { checkEmail } from '@/lib/email-check';

/** A quién le llegan los avisos de errores, o null si no hay. Un valor que no es un solo correo no deja arrancar. */
export function correoDeAlertas(env: Record<string, string | undefined> = process.env): string | null {
  const correo = env.ALERTAS_CORREO?.trim();
  if (!correo) return null;
  if (checkEmail(correo) || /[,;<>"]/.test(correo)) throw new Error('ALERTAS_CORREO debe ser un solo correo, sin nombre ni comas: por ejemplo avisos@correo.com');
  return correo;
}
