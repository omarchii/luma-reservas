/*
 * Lo que queda en las seis casillas del código (`ACodeInput`): funciones puras, sin la pantalla.
 */

export const LARGO_CODIGO = 6;

/** Solo los números, hasta seis: deja pegar «482 916» o el renglón entero del correo. */
export const soloCodigo = (texto: string) => texto.replace(/\D/g, '').slice(0, LARGO_CODIGO);

/**
 * Tras un código equivocado, lo que se teclee, pegue o borre empieza de nuevo desde la primera casilla (2026-12-11): queda
 * solo lo que entró, sin los números de antes. `seleccion` es la del campo justo antes del cambio; sin ella (el autollenado
 * del teléfono cambia el campo entero y no avisa), lo escrito ya es el código nuevo, o lo que se sumó al final del de antes.
 */
export function empezarDeNuevo(antes: string, escrito: string, seleccion: readonly [number, number] | null): string {
  if (!seleccion) return soloCodigo(escrito.length > antes.length && escrito.startsWith(antes) ? escrito.slice(antes.length) : escrito);
  const [inicio, fin] = seleccion;
  // Lo que había después de la selección sigue al final de lo escrito: en medio está lo nuevo (nada, si se borró).
  return soloCodigo(escrito.slice(inicio, Math.max(inicio, escrito.length - (antes.length - fin))));
}
