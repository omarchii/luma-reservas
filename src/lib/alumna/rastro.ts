/**
 * De dónde venía la alumna (J1 y D-56, 2026-12-08): la ✕ de una página hija regresa a la pantalla de la app de donde
 * venía; si no la hay (llegó por liga, correo o aviso, o recargó), a su madre. Aquí, la regla sin React, para probarla
 * sola: una pila con las pantallas de esta visita, al paso del historial del navegador.
 */

/** Cómo se llegó a la pantalla nueva: una liga (`push`), una que reemplaza (`replace`) o atrás/adelante (`pop`). */
export type Como = 'push' | 'replace' | 'pop';

/** La pantalla, sin `?` ni `#`: el horario con otro día sigue siendo el horario. */
export const pantalla = (ruta: string) => ruta.split(/[?#]/)[0] || '/';
const misma = (a: string, b: string) => pantalla(a) === pantalla(b);

/**
 * La pila después de llegar a `ruta`. Atrás a la de abajo la quita; un `pop` que no es a la de abajo (adelante, o atrás
 * hacia algo de antes de recargar) no se sabe qué deja detrás, así que la pila vuelve a empezar: la ✕ irá a la madre.
 */
export function avanzar(pila: readonly string[], ruta: string, como: Como): string[] {
  const n = pila.length;
  if (!n) return [ruta];
  if (como === 'pop') return n >= 2 && misma(pila[n - 2], ruta) ? [...pila.slice(0, -2), ruta] : [ruta];
  if (como === 'replace' || misma(pila[n - 1], ruta)) return [...pila.slice(0, -1), ruta];
  return [...pila, ruta];
}

/** La pantalla anterior de la app, si la pila es de la pantalla que se ve (`actual`). */
export function anterior(pila: readonly string[], actual: string | null): string | null {
  const n = pila.length;
  if (n < 2 || !actual || !misma(pila[n - 1], actual)) return null;
  return pila[n - 2];
}

const NOMBRES: Record<string, string> = {
  '/': 'Reservar',
  '/mis-clases': 'Mis clases',
  '/mis-clases/camino': 'Tu camino',
  '/mis-clases/camino/lista': 'Todas mis clases',
  '/congelar': 'Congelar',
  '/paquetes': 'Paquetes',
  '/avisos': 'Tus avisos',
  '/cuenta': 'Cuenta',
  '/cuenta/datos': 'Mis datos',
  '/cuenta/salud': 'Tu salud',
  '/cuenta/politicas': 'Términos y privacidad',
  '/cuenta/escribenos': 'Escríbenos',
  '/cuenta/avisos': 'Qué te avisamos',
};

/** El nombre de la pantalla para el lector de pantalla, o `null` si no tiene uno fijo (una clase, cambiar de clase). */
export const nombreDe = (ruta: string): string | null => NOMBRES[pantalla(ruta).replace(/(.)\/$/, '$1')] ?? null;

/** A dónde va la ✕ y cómo se llama (A14: el nombre sale del mismo lugar que el destino). */
export function regreso(previa: string | null, madre: { href: string; nombre: string }) {
  if (!previa) return { href: madre.href, etiqueta: `Regresar a ${madre.nombre}`, atras: false };
  const nombre = nombreDe(previa);
  return { href: previa, etiqueta: nombre ? `Regresar a ${nombre}` : 'Regresar', atras: true };
}
