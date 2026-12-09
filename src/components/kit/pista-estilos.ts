/**
 * Clases de la pista (D-49), compartidas por Pista (radios) y por los filtros con enlaces (Avisos).
 * Sin 'use client': las importan piezas de servidor.
 * Pista blanca con línea fina, relleno 4, radio 999 (p5-v2.css:167, 301); en celular a todo lo ancho (:172).
 *
 * Con la letra grande se aprieta sola, sin deslizarse ni partirse (spec, «No parte en dos renglones»; DESIGN_RULES §11):
 * primero baja el aire de cada opción de 8 a 4 px y, si aún no cabe, baja la letra lo justo (piso, 13 px). Todo con CSS:
 * - El aire: la palabra se sale 4 px de cada lado del suyo (`PISTA_PALABRA`), así que la opción puede medir palabra + 8.
 *   Lo que sobra se reparte parejo entre todas: donde ya cabía, cada una mide lo mismo que con 8 de aire.
 * - En computadora la pista mide lo que sus palabras con 18 de aire. Ese aire de más lo pide `after` (no se ve): cuenta al
 *   medir la pista (ahí 100 % vale 0) y no al acomodarla (ahí se resta), y lo toman las opciones mientras haya lugar.
 * - La letra: `--n` opciones y `--k`, lo que miden sus palabras en em (`medidasDePista`), contra el ancho de la pista (100cqi).
 *   En computadora la pista no es contenedor (mediría 0): cuenta el de afuera, salvo si va a todo lo ancho
 *   (`PISTA_A_LO_ANCHO`).
 */
export const PISTA =
  "flex w-full max-w-full flex-nowrap gap-0.5 rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--line)] [container-type:inline-size] lg:inline-flex lg:w-auto lg:[container-type:normal] lg:after:ml-[max(-0.125rem,calc(var(--n,1)*(2.25rem_-_8px)_-_0.125rem_-_100%))] lg:after:content-['']";
/** La pista a todo lo ancho también en computadora (Cuenta, `pista5()`, p5-v2.css:174-176): ella misma es la medida de su letra. */
export const PISTA_A_LO_ANCHO = 'lg:flex lg:w-full lg:[container-type:inline-size]';
/** Cada opción: 44 de alto, 8 a los lados en celular y 18 en computadora, la palabra al centro y en un renglón, 15/500; al apretar se hunde a .94 (p5-v2.css:168, 173, 275, 277, 299; p1-linea.css:48). */
export const PISTA_OPCION =
  'relative inline-flex min-h-11 flex-[1_1_auto] items-center justify-center rounded-full px-2 text-center text-[length:clamp(13px,calc((100cqi_-_(var(--n,1)_-_1)*0.125rem_-_var(--n,1)*8px)/var(--k,1)),0.9375rem)] font-medium whitespace-nowrap outline-none transition-[scale,color] duration-[160ms] ease-ui focus-visible:ring-2 focus-visible:ring-(--em) active:scale-[.94] aria-disabled:cursor-not-allowed aria-busy:cursor-progress motion-reduce:transition-none motion-reduce:active:scale-100';
/** La palabra: puede tomar hasta dejar 4 px de aire a cada lado (0.5rem es el `px-2` de la opción). */
export const PISTA_PALABRA = 'relative -mx-[calc(0.5rem_-_4px)]';
export const PISTA_OPCION_ON = 'text-ink';
/** Las demás, en letra secundaria; al pasar el ratón, carbón (p5-v2.css:168, 170). */
export const PISTA_OPCION_OFF = 'text-muted-ink hover:text-ink';
/** La pastilla arena de la elegida, detrás de la palabra (p5-v2.css:302). */
export const PISTA_ELEGIDA = 'absolute inset-0 rounded-full bg-arena';
/** La elegida cuando la opción es un enlace (sin brinquito: lo pinta el servidor). */
export const PISTA_ELEGIDA_LIGA = 'bg-arena text-ink';

/** Lo que mide cada letra de Outfit 500, en em, redondeado hacia arriba (los acentos y la ñ miden lo mismo que su letra). */
const LETRAS: [letras: string, em: number][] = [
  [' ', 0.2], ['ijl', 0.245], ['I', 0.27], ['t', 0.38], ['f', 0.405], ['rs', 0.43], ['z', 0.455], ['cJ', 0.495], ['kuvxy', 0.52], ['e', 0.535],
  ['FLS', 0.57], ['hno', 0.565], ['abdgpq', 0.58], ['BEPRTZ', 0.63], ['CKUVXY', 0.7], ['AHN', 0.72], ['DGw', 0.775], ['OQ', 0.82], ['M', 0.845], ['m', 0.865], ['W', 0.985],
];
const EM = new Map(LETRAS.flatMap(([letras, em]) => [...letras].map((l) => [l, em] as const)));

/**
 * `--n` (cuántas opciones) y `--k` (lo que miden juntas sus palabras, en em) para `PISTA_OPCION`. Con 4 % de más: hay
 * navegadores que redondean cada letra a un pixel entero.
 */
export function medidasDePista(palabras: readonly string[]) {
  const letras = [...palabras.join('').normalize('NFD').replace(/\p{M}/gu, '')];
  const em = letras.reduce((suma, l) => suma + (EM.get(l) ?? 0.66), 0);
  return { '--n': palabras.length, '--k': Math.round(em * 104) / 100 };
}
