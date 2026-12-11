/*
 * Textos legales (spec del panel, sección 9). Puro: lo usa el navegador. Lo crea C5 con la dirección que usan Políticas y
 * Paquetes; C6 suma aquí lo demás de su pantalla.
 */
export const TEXTOS_HREF = '/panel/ajustes/textos';

/** Desde Políticas y Paquetes: «Los Términos dicen "6 horas"» lleva aquí, a esa sección (spec 9, renglón 688). */
export function hrefEnTextos(e: { documento: 'terminos' | 'privacidad'; seccion: string }): string {
  return `${TEXTOS_HREF}/${e.documento}?parte=${encodeURIComponent(e.seccion)}`;
}
