import { AVISO_TARDA_MS } from './estado';

/*
 * «Vuelve de pagar» (spec 3b §4: la compra abierta sin respuesta de la pasarela da «Confirmando» si vuelve de pagar). La
 * pasarela regresa a la alumna a `direccionDeCompra` (src/lib/pagos/reloj.ts), que ya trae `?volvio=1`, dada como
 * `success_url`/`failure_url` (src/lib/pagos/conekta.ts); el simulado regresa a la misma dirección, sin agregar nada
 * (src/app/dev/pasarela/[ref]/botones.tsx). Qué hace Conekta con esa consulta **no se sabe** (research/tecnica/
 * conekta-seccion-12.md solo dice que los campos existen): si acepta un `success_url` con consulta, si la borra o si suma
 * parámetros suyos. Va al mensaje para Conekta y a la prueba Q4a de la 3b-2. Si la borra, solo se pierde «Confirmando» en
 * pantalla (no toca dinero); si suma los suyos, la lectura de `volvio` los aguanta, con URLSearchParams.
 *
 * La página cambia ese «1» por la hora del servidor (`?volvio=<ms>`), y escribe la misma al mandar un pago desde la pieza: así
 * recargar con el pago en camino dice «Confirmando» y no trae el formulario (spec 3b §17, caso 3), y dura 2 minutos desde
 * que pagó, no desde cada recarga. La marca solo cambia lo que se enseña mientras no se sabe: nunca da nada por pagado.
 */

/** El parámetro que marca la vuelta de la pasarela. */
export const PARAM_VOLVIO = 'volvio';

type Busqueda = string | URLSearchParams | Record<string, string | string[] | undefined>;

function parametros(busqueda: Busqueda): URLSearchParams {
  if (typeof busqueda === 'string') return new URLSearchParams(busqueda.startsWith('?') ? busqueda.slice(1) : busqueda);
  if (busqueda instanceof URLSearchParams) return busqueda;
  const p = new URLSearchParams();
  for (const [clave, valor] of Object.entries(busqueda)) for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) p.append(clave, v);
  return p;
}

/**
 * Si la dirección dice que vuelve de pagar: algún `volvio` igual a «1», con o sin otros parámetros (`?volvio=1&checkout_id=x`).
 * Acepta lo que da la página de Next (`searchParams`), un `URLSearchParams` o la consulta en texto. Si una pasarela pegara
 * los suyos con otro «?» (`?volvio=1?id=x`), lo de después del «?» no cuenta.
 */
export function vuelveDePagar(busqueda: Busqueda): boolean {
  return parametros(busqueda)
    .getAll(PARAM_VOLVIO)
    .some((v) => v.split('?')[0] === '1');
}

/**
 * Cuándo mandó su pago según la dirección (ms, hora del servidor). `vigente`: todavía dentro de los 2 minutos de «vuelve de
 * pagar». Pasados, ya no lo dice, pero la pantalla sabe que hubo un pago por el que quizá nadie ha preguntado.
 */
export type Volvio = { desde: number; vigente: boolean };

/**
 * Lee la marca: «1» (la pasarela) cuenta desde ahora; una hora, desde ella (de varias, la más reciente que ya pasó). Una hora
 * futura (un reloj que se movió) no es vigente, pero pudo ser un pago: se pregunta antes de dejar pagar. Otra cosa no cuenta: null.
 */
export function volvioDe(busqueda: Busqueda, ahoraMs: number): Volvio | null {
  if (vuelveDePagar(busqueda)) return { desde: ahoraMs, vigente: true };
  const horas = parametros(busqueda)
    .getAll(PARAM_VOLVIO)
    .map((v) => v.split('?')[0])
    .filter((v) => /^\d{13}$/.test(v))
    .map(Number);
  if (horas.length === 0) return null;
  const pasadas = horas.filter((ms) => ms <= ahoraMs);
  if (pasadas.length === 0) return { desde: ahoraMs, vigente: false };
  const desde = Math.max(...pasadas);
  return { desde, vigente: ahoraMs - desde < AVISO_TARDA_MS };
}

/** La dirección (ruta, consulta y ancla) con la marca en esa hora, o sin ella (null). Lo demás de la consulta se queda. */
export function conMarca(href: string, desde: number | null): string {
  const url = new URL(href);
  if (desde === null) url.searchParams.delete(PARAM_VOLVIO);
  else url.searchParams.set(PARAM_VOLVIO, String(desde));
  return url.pathname + url.search + url.hash;
}
