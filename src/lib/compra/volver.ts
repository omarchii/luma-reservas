/*
 * «Vuelve de pagar» (spec 3b §4: la compra abierta sin respuesta de la pasarela da «Confirmando» si vuelve de pagar). La
 * pasarela regresa a la alumna a `direccionDeCompra` (src/lib/pagos/reloj.ts), que ya trae `?volvio=1`: Conekta manda a
 * `success_url`/`failure_url` tal cual se le dieron (src/lib/pagos/conekta.ts) y el simulado regresa a la misma dirección,
 * sin agregar nada (src/app/dev/pasarela/[ref]/botones.tsx). Si Conekta suma parámetros suyos a esa dirección, y cómo, no
 * está escrito (research/tecnica/conekta-seccion-12.md no lo dice; va al mensaje para Conekta y a la prueba Q4a de la
 * 3b-2): por eso la lectura de `volvio` aguanta lo que venga además, con URLSearchParams.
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
