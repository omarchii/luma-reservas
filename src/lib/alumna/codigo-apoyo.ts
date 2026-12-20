/*
 * El renglón de apoyo de «Escribe tu código» (primera crítica de la alumna, C1; aprobado: «toma el lugar del renglón con el
 * correo»): a quién se mandó; a los 15 segundos, que lo busque en Spam, en el mismo lugar; al pedir otro, que lo busque ahí.
 * Lo de Spam espera mientras ella escribe (hay algún número en las casillas) o mientras dice «Entrando…» (pedido del
 * usuario, 2026-12-16): en ese rato sigue el correo. Si borra todo y no está entrando, sale. Una vez que salió (`yaSalio`),
 * se queda aunque luego escriba o diga «Entrando…»: ya no regresa al correo (pedido del usuario, 2026-12-16). Al pedir
 * otro código, la marca se reinicia: el código nuevo empieza su propio ciclo.
 */

export const SPAM_A_LOS = 15;
export const NO_LLEGA = '¿No llega? Búscalo en Spam.';
export const OTRO_MANDADO = 'Te mandamos otro. Búscalo en Spam.';

export function apoyoDelCodigo(o: {
  otroMandado: boolean;
  segundos: number;
  conNumeros: boolean;
  entrando: boolean;
  yaSalio: boolean;
}): 'correo' | 'spam' | 'otro' {
  if (o.otroMandado) return 'otro';
  if (o.yaSalio) return 'spam';
  if (o.conNumeros || o.entrando) return 'correo';
  return o.segundos >= SPAM_A_LOS ? 'spam' : 'correo';
}
