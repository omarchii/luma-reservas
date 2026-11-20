/**
 * La lista que ve quien elige contraseña (diseño 01-entrar, "Elegir contraseña"). Solo lleva lo que también
 * pide el servidor (Better Auth, minPasswordLength): 8 caracteres o más. El largo máximo (128) se avisa al guardar.
 * El diseño traía además "Al menos una letra y un número"; queda fuera hasta que las dueñas decidan esa regla.
 */
export function passwordRules(value: string) {
  const length = value.length >= 8;
  return { length, ok: length };
}
