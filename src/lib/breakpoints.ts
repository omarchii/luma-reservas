/**
 * La frontera entre el armazón del celular y el de computadora: desde 1024 px (64rem, `lg` de Tailwind)
 * hay menú lateral; por debajo, la barra de abajo. Todo `matchMedia` que decide entre los dos usa esto.
 * En rem, como Tailwind: la media query usa la letra del navegador, no la que se elige en Cuenta.
 */
export const DESKTOP_MQ = '(width >= 64rem)';

/**
 * Desde 600 px (37.5rem, `ventana:` en Tailwind) las hojas del panel dejan de subir de abajo y son ventana al centro
 * (D-64 y D-66: la tableta, de 600 a 1023, como la computadora). El armazón sigue cambiando en 1024 (`DESKTOP_MQ`).
 */
export const VENTANA_MQ = '(width >= 37.5rem)';

/**
 * Desde 720 px (45rem) Textos legales del panel pone las secciones y el editor lado a lado; más angosto, una página por
 * paso, como en celular (bloque 14, parte D, D10; p14-d.js:162).
 */
export const TEXTOS_DOS_COLUMNAS_MQ = '(width >= 45rem)';

/** «Reducir movimiento» del sistema. */
export const REDUCED_MOTION_MQ = '(prefers-reduced-motion: reduce)';

/** ¿La ventana tiene ancho de computadora ahora? Solo en el navegador. */
export const isDesktop = () => window.matchMedia(DESKTOP_MQ).matches;

/** ¿La persona pidió menos movimiento? Solo en el navegador. */
export const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION_MQ).matches;

/** ¿La hoja sale como ventana al centro (600 px o más)? Solo en el navegador. */
export const isVentana = () => window.matchMedia(VENTANA_MQ).matches;
