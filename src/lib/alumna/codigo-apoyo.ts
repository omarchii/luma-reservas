/*
 * El renglón de apoyo de «Escribe tu código» (primera crítica de la alumna, C1; aprobado: «toma el lugar del renglón con el
 * correo»): a quién se mandó; a los 15 segundos, que lo busque en Spam, en el mismo lugar; al pedir otro, que lo busque ahí.
 */

export const SPAM_A_LOS = 15;
export const NO_LLEGA = '¿No llega? Búscalo en Spam.';
export const OTRO_MANDADO = 'Te mandamos otro. Búscalo en Spam.';

export function apoyoDelCodigo(o: { otroMandado: boolean; segundos: number }): 'correo' | 'spam' | 'otro' {
  if (o.otroMandado) return 'otro';
  return o.segundos >= SPAM_A_LOS ? 'spam' : 'correo';
}
