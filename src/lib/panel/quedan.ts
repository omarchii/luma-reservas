import type { Quedan } from '@/lib/equipo/reservas';

/*
 * Cuántas clases le quedan, al reservar por una alumna (p1-linea.js:285 y 297). El número es el del paquete con que el servidor
 * reservaría ese día (`loQueLesQueda`, `src/lib/equipo/reservas.ts`), no la suma de todos.
 */

/** Bajo su nombre, en la lista y ya elegida: «12 clases · le quedan 9». */
export function textoQuedan(q: Quedan): string {
  if (q.tipo === 'ilimitado') return 'Ilimitado';
  // «para este día»: tiene paquete, pero ese día no le sirve (como «A Regina no le quedan clases para este día»).
  if (q.tipo === 'sin-clases') return q.otroDia ? 'Sin clases para este día' : 'Sin clases';
  return `${q.paquete} · ${q.quedan === 1 ? 'le queda 1' : `le quedan ${q.quedan}`}`;
}

/** Junto al botón de reservar. Con el Ilimitado no se dice (no cuenta clases); sin clases tampoco (lo dice el paso que sigue). */
export function textoUsa(q: Quedan): string | null {
  if (q.tipo !== 'clases') return null;
  const n = q.quedan - 1;
  return `Usa 1 clase de su paquete; ${n === 1 ? 'le quedará 1' : `le quedarán ${n}`}.`;
}

const llave = (a: { name: string; lastName: string }) =>
  `${a.name} ${a.lastName}`
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
/** Las que se llaman igual que otra de la lista: llevan también su correo, para distinguirlas. */
export function seLlamanIgual(alumnas: readonly { id: string; name: string; lastName: string }[]): Set<string> {
  const veces = new Map<string, number>();
  for (const a of alumnas) veces.set(llave(a), (veces.get(llave(a)) ?? 0) + 1);
  return new Set(alumnas.filter((a) => veces.get(llave(a))! > 1).map((a) => a.id));
}
