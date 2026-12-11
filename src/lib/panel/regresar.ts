/** La pila de rutas de esta pestaña (sessionStorage): con ella la ✕ sabe si hay pantalla anterior (D-56). */
export const PILA_KEY = 'luma_pila';
export const PILA_MAX = 30;

export function leerPila(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) && v.every((s) => typeof s === 'string') ? (v as string[]).slice(-PILA_MAX) : [];
  } catch {
    return [];
  }
}

export function iniciarPila(pathname: string): string[] {
  return [pathname];
}

/** Ir a otra pantalla la apila; si es la anterior (regresaste), la saca. */
export function apilar(pila: readonly string[], pathname: string): string[] {
  const n = pila.length;
  if (pila[n - 1] === pathname) return [...pila];
  if (n >= 2 && pila[n - 2] === pathname) return pila.slice(0, -1);
  return [...pila, pathname].slice(-PILA_MAX);
}

/**
 * Una pantalla tomó el lugar de otra (`router.replace`): cambia la de arriba, no suma, como en el historial del navegador.
 * Si la anterior ya es esa, quedan las dos en una: para no dejar dos iguales seguidas en el navegador, `useTerminarEn`.
 */
export function reemplazar(pila: readonly string[], pathname: string): string[] {
  const debajo = pila.slice(0, -1);
  return debajo[debajo.length - 1] === pathname ? debajo : [...debajo, pathname];
}

/** ¿La pantalla de donde se vino es esta ruta? */
export function esLaAnterior(pila: readonly string[], pathname: string): boolean {
  return pila[pila.length - 2] === pathname;
}

export function hayAnterior(pila: readonly string[]): boolean {
  return pila.length > 1;
}

/**
 * ¿La pila empieza de cero en esta pantalla? Solo el primer montaje del documento hereda la pila guardada, y solo si
 * llegó recargando o con Atrás/Adelante; un enlace, la dirección escrita, el prerender o un tipo desconocido empiezan
 * de cero, y también los montajes siguientes del armazón (volver a entrar tras cerrar sesión). Dentro de un montaje,
 * cambiar de pantalla apila.
 */
export function empiezaDeCero({ primeraDelMontaje, primeraDelDocumento, tipo }: { primeraDelMontaje: boolean; primeraDelDocumento: boolean; tipo: string | undefined }): boolean {
  if (!primeraDelMontaje) return false;
  if (!primeraDelDocumento) return true;
  return tipo !== 'reload' && tipo !== 'back_forward';
}
