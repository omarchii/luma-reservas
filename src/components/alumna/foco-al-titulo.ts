/**
 * Al cerrar una hoja que nadie abrió con un toque, o si lo que la abrió ya no se ve, el foco va al título de la página: el primero
 * que está puesto en este ancho (Paquetes trae uno para computadora, escondido en celular, y otro solo para el lector).
 */
export function alTitulo(): HTMLElement | true {
  const titulo = [...document.querySelectorAll<HTMLElement>('main h1, main h2')].find((h) => h.getClientRects().length > 0);
  if (!titulo) return true;
  if (!titulo.hasAttribute('tabindex')) titulo.setAttribute('tabindex', '-1');
  return titulo;
}
