/**
 * La lista que ve quien elige contraseña (diseño 01-entrar, "Elegir contraseña"): 8 o más caracteres
 * (lo mismo que pide Better Auth con minPasswordLength) y al menos una letra y un número.
 */
export function passwordRules(value: string) {
  const length = value.length >= 8;
  const mix = /\p{L}/u.test(value) && /\d/.test(value);
  return { length, mix, ok: length && mix };
}
