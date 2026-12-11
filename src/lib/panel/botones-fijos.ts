/** Los 28 que la hoja deja abajo (`pb-7`): los botones fijos los llevan consigo. */
const ABAJO = 28;
/** Cuánto de lo que se ve pueden tapar. */
const TOPE = 0.45;

/**
 * Los botones de una hoja (`CuerpoHojaD33`) se quedan fijos abajo solo si la hoja no cabe entera. Devuelve cuánto tapan, o 0
 * si no se fijan: cabe, o con poco alto (el teclado abierto, la letra muy grande) taparían casi la mitad de lo que se ve y es
 * mejor llegar a ellos desplazando, como siempre.
 */
export function altoFijo({ contenido, visible, botones }: { contenido: number; visible: number; botones: number }): number {
  if (botones <= 0 || contenido <= visible + 1) return 0;
  const alto = botones + ABAJO;
  return alto > visible * TOPE ? 0 : alto;
}
