/**
 * Los px que tapa el teclado del celular (0 sin él, con la barra del navegador o con la pantalla ampliada). El teclado se
 * encima a la página y no la achica (iPhone y Chrome de Android): solo lo dice `visualViewport`; donde no existe, 0.
 */
export function pxDelTeclado(w: Pick<Window, 'innerHeight' | 'visualViewport'> = window) {
  const v = w.visualViewport;
  if (!v || v.scale > 1.01) return 0;
  const px = Math.round(w.innerHeight - v.height);
  return px > 120 ? px : 0;
}
