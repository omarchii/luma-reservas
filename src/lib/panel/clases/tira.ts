/*
 * Dónde se queda la tira de los días en celular (`dias6`, p6-linea.js:371-378; p6-linea.css:11-13). Puro: las medidas las
 * toma `dias-celular.tsx`.
 */

/** Cuántos días caben enteros a lo ancho (la base de cada uno es 1/6.4 del renglón). */
const CABEN = 6;

/**
 * Qué se ve antes de que la página reviva, cuando la tira aún no se puede mover: el día elegido en su lugar con el anterior
 * asomado (`desde`, uno antes) o, si es de los últimos, los que llenan el renglón pegados al final, como queda una tira
 * que ya no da para más. Así al cargar no brinca desde el primer día.
 */
export function comoLlega(cuantos: number, elegido: number): { desde: number; alFinal: boolean } {
  const alFinal = cuantos - elegido <= CABEN;
  return { desde: Math.max(0, alFinal ? cuantos - CABEN - 2 : elegido - 1), alFinal };
}

/**
 * Cuántos días se ve recorrer la tira al abrir Clases y con «Volver a hoy» (crítica 1, 2026-12-15): una semana, poco más de
 * lo que cabe a lo ancho, para que el renglón entero cambie y se lea que se recorre hasta el elegido.
 */
export const RECORRE = 7;

/**
 * Desde qué día arranca la tira cuando se ve recorrerla hasta el elegido (crítica 1, 2026-12-15): `RECORRE` días antes del
 * que queda a la orilla al llegar (el elegido o, si es de los últimos, el primero entero con la tira pegada al final) o, si se
 * viene de más adelante (`deAdelante`), `RECORRE` días después. Ese día va a la orilla con el anterior asomado, como
 * cualquier elegido; si no hay tantos días, desde la orilla de la tira.
 */
export function dondeArranca(cuantos: number, elegido: number, deAdelante = false): number {
  const queda = cuantos - elegido <= CABEN ? Math.max(0, cuantos - CABEN) : elegido;
  return deAdelante ? Math.min(cuantos - 1, queda + RECORRE) : Math.max(0, queda - RECORRE);
}

/**
 * A dónde se lleva la tira para ver el elegido, con el anterior asomado; `null` si ya se ve entero y con algo del anterior a
 * la vista (la tira se queda donde la dejó el dedo). `relleno`: el aire de la orilla, donde se detiene cada día.
 */
export function aDondeVa(m: { izquierda: number; ancho: number; movida: number; cabe: number; relleno: number }): number | null {
  const destino = Math.max(0, m.izquierda - m.relleno);
  const seVe = m.izquierda - m.movida >= m.relleno - 2 && m.izquierda + m.ancho <= m.movida + m.cabe;
  return seVe ? null : destino;
}

/** A qué día lleva una tecla desde el `i`; `null`: esa tecla no mueve. No da la vuelta: del último no se regresa al primero. */
export function aQueDia(tecla: string, i: number, ultimo: number): number | null {
  if (tecla === 'ArrowRight') return Math.min(i + 1, ultimo);
  if (tecla === 'ArrowLeft') return Math.max(i - 1, 0);
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return ultimo;
  return null;
}
