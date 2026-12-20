/**
 * La curva de todos los efectos del panel y de la alumna (--e-glide en globals.css; --e-ui la nombra, `ease-ui` en
 * Tailwind). En clases y CSS se usa el token; aquí, para lo que se anima desde código: Motion (`ease: CURVA_UI`)
 * y `el.animate` (`easing: CURVA_UI_CSS`). No se escribe otra curva a mano (la del dibujo, --cv, no se usa).
 * Excepción: la barra de abajo va con --e-barra (globals.css, crítica 1 de la alumna).
 */
export const CURVA_UI = [0.16, 1, 0.3, 1] as const;
export const CURVA_UI_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';
