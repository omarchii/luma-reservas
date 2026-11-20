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
