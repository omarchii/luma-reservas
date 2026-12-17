import * as z from 'zod';

/*
 * La revisión del correo en la pantalla, antes de pedir un código: Entrar, Crea tu cuenta y Mis datos › cambiar el correo
 * usan la misma regla y el mismo texto. Es la misma de Better Auth (`z.email()` de zod, la que revisa el correo al pedir el
 * código y al crear la cuenta): lo que ella rechazaría con INVALID_EMAIL se para aquí con CORREO_INCOMPLETO, y no cae en
 * el error del servidor (spec §5.1).
 */

const CORREO = z.email();

export const CORREO_INCOMPLETO = 'A ese correo le falta algo. ¿Lo revisas?';

/** ¿Es un correo que Better Auth acepta? Recibe el correo ya limpio (sin espacios, en minúsculas). */
export function correoCompleto(valor: string): boolean {
  return CORREO.safeParse(valor).success;
}
