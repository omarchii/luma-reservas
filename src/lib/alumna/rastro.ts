import { MAIN_NAV } from '@/lib/alumna/menu';

/**
 * De dónde venía la alumna (J1 y D-56, 2026-12-08): la ✕ de una página hija regresa a la pantalla de la app de donde
 * venía; si no la hay (llegó por liga, correo o aviso, o recargó), a su madre. Aquí, la regla sin React, para probarla
 * sola: el historial de esta visita, una entrada por cada una del navegador, al paso de `pushState`, `replaceState` y
 * `popstate`.
 */

/**
 * `pila`: las entradas de la más vieja a la que se ve. `adelante`: las que quedaron adelante al ir atrás, la más cercana
 * al final, para que adelante las devuelva (punto 2 de la revisión del 2026-12-08).
 */
export type Rastro = { pila: readonly string[]; adelante: readonly string[] };

/** La pantalla, sin `?` ni `#`: el horario con otro día sigue siendo el horario. */
export const pantalla = (ruta: string) => ruta.split(/[?#]/)[0] || '/';
const misma = (a: string, b: string) => pantalla(a) === pantalla(b);
const sinAncla = (ruta: string) => ruta.split('#')[0];

/** Una visita nueva (primera carga, recarga, o una vuelta que no se sabe de dónde viene): sin nada detrás. */
export const empezar = (ruta: string): Rastro => ({ pila: [ruta], adelante: [] });

/**
 * Una liga (`push`) o un reemplazo (`replace`). Una liga borra lo de adelante, como el navegador. Cada liga es una
 * entrada, aunque sea a la misma pantalla (otra pestaña de Términos, otro día del horario): la ✕ las salta todas
 * (`anterior`). Un reemplazo cambia la de arriba y no deja nada detrás (Tu salud en computadora pasa a Mis datos); con la
 * misma dirección no cambia nada (Next lo hace al pintar cada pantalla).
 */
export function mover(r: Rastro, ruta: string, como: 'push' | 'replace'): Rastro {
  const n = r.pila.length;
  if (como === 'push') return { pila: [...r.pila, ruta], adelante: [] };
  if (n && r.pila[n - 1] === ruta) return r;
  return { pila: [...r.pila.slice(0, -1), ruta], adelante: r.adelante };
}

/**
 * Atrás o adelante del navegador (`popstate`), que llega a `ruta`. `salto`, si se sabe: lo pidió la ✕ con
 * `history.go(-n)`. Si no, se busca un paso atrás y luego uno adelante; un ancla nueva del navegador (`#`, en la misma
 * dirección) es una entrada más. Si nada coincide (un salto de varios desde el menú del navegador, o hacia algo de antes
 * de recargar), no se sabe qué queda detrás y la visita empieza de nuevo: la ✕ irá a la madre.
 */
export function alPop(r: Rastro, ruta: string, salto = 0): Rastro {
  const { pila, adelante } = r;
  const n = pila.length;
  const m = adelante.length;
  const atras = (k: number): Rastro => ({ pila: pila.slice(0, n - k), adelante: [...adelante, ...pila.slice(n - k).reverse()] });
  const alFrente = (k: number): Rastro => ({ pila: [...pila, ...adelante.slice(m - k).reverse()], adelante: adelante.slice(0, m - k) });
  const llega = (x: Rastro) => x.pila[x.pila.length - 1] === ruta;
  if (salto < 0 && -salto < n && llega(atras(-salto))) return atras(-salto);
  if (salto > 0 && salto <= m && llega(alFrente(salto))) return alFrente(salto);
  if (n >= 2 && pila[n - 2] === ruta) return atras(1);
  if (m && adelante[m - 1] === ruta) return alFrente(1);
  if (n && pila[n - 1] !== ruta && sinAncla(pila[n - 1]) === sinAncla(ruta)) return mover(r, ruta, 'push');
  return empezar(ruta);
}

/**
 * La pantalla anterior de la app y cuántos pasos atrás está, si la pila es de la pantalla que se ve (`actual`): salta
 * las entradas de la misma pantalla (las pestañas de Términos, si alguna apiló) para regresar de un toque.
 */
export function anterior(pila: readonly string[], actual: string | null): { ruta: string; pasos: number } | null {
  const n = pila.length;
  if (!n || !actual || !misma(pila[n - 1], actual)) return null;
  for (let i = n - 2; i >= 0; i--) if (!misma(pila[i], actual)) return { ruta: pila[i], pasos: n - 1 - i };
  return null;
}

/** Los nombres de las pantallas: las cuatro secciones, como en el menú; las demás, como su título. */
const NOMBRES: Record<string, string> = {
  ...Object.fromEntries(MAIN_NAV.map((item) => [item.href, item.label])),
  '/mis-clases/camino': 'Tu camino',
  '/mis-clases/camino/lista': 'Todas mis clases',
  '/congelar': 'Congelar',
  '/avisos': 'Tus avisos',
  '/cuenta/datos': 'Mis datos',
  '/cuenta/salud': 'Tu salud',
  '/cuenta/politicas': 'Términos y privacidad',
  '/cuenta/escribenos': 'Escríbenos',
  '/cuenta/avisos': 'Qué te avisamos',
};

/** El nombre de la pantalla para el lector de pantalla, o `null` si no tiene uno fijo (una clase, cambiar de clase). */
export const nombreDe = (ruta: string): string | null => NOMBRES[pantalla(ruta).replace(/(.)\/$/, '$1')] ?? null;

/**
 * A dónde va la ✕ y cómo se llama (A14: el nombre sale del mismo lugar que el destino). `pasos`: cuántos atrás con
 * `history.go`; 0, a la madre.
 */
export function regreso(previa: { ruta: string; pasos: number } | null, madre: { href: string; nombre: string }) {
  if (!previa) return { href: madre.href, etiqueta: `Regresar a ${madre.nombre}`, pasos: 0 };
  const nombre = nombreDe(previa.ruta);
  return { href: previa.ruta, etiqueta: nombre ? `Regresar a ${nombre}` : 'Regresar', pasos: previa.pasos };
}
