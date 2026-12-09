/**
 * La lista que ve quien elige contraseña (diseño 01-entrar, "Elegir contraseña"). Solo lleva lo que también
 * pide el servidor (Better Auth, minPasswordLength): 8 caracteres o más. El largo máximo (128) se avisa al guardar.
 * El diseño traía además "Al menos una letra y un número"; queda fuera hasta que las dueñas decidan esa regla.
 */
export function passwordRules(value: string) {
  const length = value.length >= 8;
  return { length, ok: length };
}

/** La regla, tal como se lee bajo el campo de la contraseña nueva (Poner contraseña y Mi cuenta). */
export const PASSWORD_RULE = 'Al menos 8 letras, números o signos';
/** Lo que se dice bajo el campo cuando la contraseña nueva no cumple (Poner contraseña y Mi cuenta). */
export const PASSWORD_MISSING_RULE = 'Escribe al menos 8 letras, números o signos.';
export const PASSWORD_TOO_LONG = 'Es demasiado larga: usa máximo 128 letras, números o signos.';
export const PASSWORD_MAX_LENGTH = 128;

/** Cuenta › Cambiar tu contraseña: lo que se dice bajo cada campo (duda 20; el de la de hoy mal, `p5-v2.js:102`). */
export const CONTRASENA_DE_HOY_FALTA = 'Escribe tu contraseña de hoy.';
export const CONTRASENA_DE_HOY_MAL = 'La contraseña de hoy no es esa. Revísala y vuelve a intentar.';
export const CONTRASENA_OTRA_VEZ_FALTA = 'Escribe la nueva otra vez.';
export const CONTRASENA_NO_COINCIDE = 'No es igual a la nueva. Revísala.';

export type CambioDeContrasena = { deHoy: string; nueva: string; otraVez: string };

/**
 * Cuenta › Cambiar tu contraseña (los tres campos del dibujo): lo que falta, campo por campo, sin preguntarle al
 * servidor. La tercera se revisa solo cuando la nueva ya sirve: un error a la vez en ese par.
 */
export function revisarCambioDeContrasena({ deHoy, nueva, otraVez }: CambioDeContrasena): Partial<Record<keyof CambioDeContrasena, string>> {
  const e: Partial<Record<keyof CambioDeContrasena, string>> = {};
  if (!deHoy) e.deHoy = CONTRASENA_DE_HOY_FALTA;
  if (!passwordRules(nueva).ok) e.nueva = PASSWORD_MISSING_RULE;
  else if (nueva.length > PASSWORD_MAX_LENGTH) e.nueva = PASSWORD_TOO_LONG;
  else if (!otraVez) e.otraVez = CONTRASENA_OTRA_VEZ_FALTA;
  else if (otraVez !== nueva) e.otraVez = CONTRASENA_NO_COINCIDE;
  return e;
}
