/**
 * El zoom de CSS que le toca a un elemento (el marco de la alumna en monitor grande, crítica 1, PC3). `getBoundingClientRect`
 * ya lo trae; lo de `getComputedStyle`, una constante o `measureText` se multiplica por él para compararlos. 1 si el navegador
 * no da `currentCSSZoom` (Chrome 128+, Firefox 126+).
 */
export function zoomDe(el: Element): number {
  return (el as Element & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
}
