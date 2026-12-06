/*
 * La revisión del correo en la pantalla, antes de pedir un código: Entrar y Mis datos › cambiar el correo usan la
 * misma regla y el mismo texto. El servidor revisa otra vez con la suya.
 */

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CORREO_INCOMPLETO = 'A ese correo le falta algo. ¿Lo revisas?';

/** ¿Tiene algo antes y después de la arroba, y un punto después? Recibe el correo ya limpio (sin espacios, en minúsculas). */
export function correoCompleto(valor: string): boolean {
  return CORREO.test(valor);
}
