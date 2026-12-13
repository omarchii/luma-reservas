/*
 * Lo que queda en las seis casillas del código (`ACodeInput`): funciones puras, sin la pantalla.
 */

export const LARGO_CODIGO = 6;

/** Solo los números, hasta seis: deja pegar «482 916» o el renglón entero del correo. */
export const soloCodigo = (texto: string) => texto.replace(/\D/g, '').slice(0, LARGO_CODIGO);

/**
 * Tras un código equivocado, lo que se teclee, pegue o borre empieza de nuevo desde la primera casilla (2026-12-11): queda
 * solo lo que entró, sin los números de antes. `seleccion` es la del campo justo antes del cambio, y solo cuenta si cuadra
 * con lo escrito: el autollenado del teléfono cambia el campo entero sin avisar, y la que se anotó puede ser de antes.
 */
export function empezarDeNuevo(antes: string, escrito: string, seleccion: readonly [number, number] | null): string {
  if (seleccion) {
    const [inicio, fin] = seleccion;
    // Con solo el cursor, si queda menos es que borró.
    if (inicio === fin && escrito.length < antes.length) return '';
    // Lo que había después de la selección sigue al final de lo escrito: en medio está lo nuevo (nada, si se borró).
    const hasta = escrito.length - (antes.length - fin);
    const cambio = hasta > inicio || fin > inicio;
    if (cambio && hasta >= inicio && escrito.startsWith(antes.slice(0, inicio)) && escrito.endsWith(antes.slice(fin))) return soloCodigo(escrito.slice(inicio, hasta));
  }
  return sinSeleccion(antes, escrito);
}

/** Lo que entró, sin saber qué estaba seleccionado: se compara lo escrito con lo de antes. */
function sinSeleccion(antes: string, escrito: string): string {
  const mas = escrito.length - antes.length;
  for (let i = 0; i <= antes.length; i++) {
    // Se sumó algo en `i` y lo de antes sigue entero alrededor: queda lo que se sumó.
    if (mas > 0 && escrito.startsWith(antes.slice(0, i)) && escrito.endsWith(antes.slice(i))) return soloCodigo(escrito.slice(i, i + mas));
    // Falta solo el número de `i`: lo borró.
    if (mas === -1 && escrito === antes.slice(0, i) + antes.slice(i + 1)) return '';
  }
  // El campo entero cambió: lo escrito ya es lo nuevo.
  return soloCodigo(escrito);
}
