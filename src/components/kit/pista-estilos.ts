/**
 * Clases de la pista (D-49), compartidas por Pista (radios) y por los filtros con enlaces (Avisos).
 * Sin 'use client': las importan piezas de servidor.
 * Pista blanca con línea fina, relleno 4, radio 999 (p5-v2.css:167, 301); en celular a todo lo ancho (:172).
 * Sin desplazarse de lado (spec, «No parte en dos renglones»; DESIGN_RULES §11): si no cabe, la pantalla acorta las palabras.
 */
export const PISTA =
  'flex w-full max-w-full flex-nowrap gap-0.5 rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--line)] lg:inline-flex lg:w-auto';
/** Cada opción: 44 de alto, 8 a los lados en celular y 18 en computadora, la palabra al centro y en un renglón, 15/500; al apretar se hunde a .94 (p5-v2.css:168, 173, 275, 277, 299; p1-linea.css:48). */
export const PISTA_OPCION =
  'relative inline-flex min-h-11 flex-[1_1_auto] items-center justify-center rounded-full px-2 text-center text-[0.9375rem] font-medium whitespace-nowrap outline-none transition-[scale,color] duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.94] aria-disabled:cursor-not-allowed aria-busy:cursor-progress motion-reduce:transition-none motion-reduce:active:scale-100 lg:px-[1.125rem]';
export const PISTA_OPCION_ON = 'text-ink';
/** Las demás, en letra secundaria; al pasar el ratón, carbón (p5-v2.css:168, 170). */
export const PISTA_OPCION_OFF = 'text-muted-ink hover:text-ink';
/** La pastilla arena de la elegida, detrás de la palabra (p5-v2.css:302). */
export const PISTA_ELEGIDA = 'absolute inset-0 rounded-full bg-arena';
/** La elegida cuando la opción es un enlace (sin brinquito: lo pinta el servidor). */
export const PISTA_ELEGIDA_LIGA = 'bg-arena text-ink';
