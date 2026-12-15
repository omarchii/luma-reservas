import type { PorQueNoSirve } from '@/lib/booking/decide';
import type { Quedan } from '@/lib/equipo/reservas';
import { diaLargo } from '@/lib/panel/alumnas/venta';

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

/**
 * El renglón bajo su nombre en el paso «Sin clases para este día» (Reservar y «Llegó sin reserva»): si su paquete no le
 * sirve ese día, el motivo (`textoNoSirve`), que ya no va como renglón aparte para no repetir; si no, el de siempre
 * (`textoQuedan`). Crítica 1, 2026-12-15.
 */
export function textoFilaSinClases(q: Quedan): string {
  return q.tipo === 'sin-clases' && q.motivo ? textoNoSirve(q.motivo) : textoQuedan(q);
}

/**
 * Por qué no entra cuando la venta no le serviría (caso 11, dibujo aprobado el
 * 2026-12-12, `Q11` de alumnas-apartados-3): por qué no entra. El del Ilimitado con más de una clase por día no está en el
 * dibujo: dice cuántas, con la misma forma.
 */
export function textoNoSirve(m: PorQueNoSirve): string {
  switch (m.tipo) {
    case 'ilimitado':
      return m.porDia === 1 ? 'Su Ilimitado es de una clase por día, y este día ya tiene la suya.' : `Su Ilimitado es de ${m.porDia} clases por día, y este día ya tiene las suyas.`;
    case 'pausa':
      return 'Su paquete está en pausa; ella puede quitarla desde su app.';
    case 'empieza':
      return `Su paquete empieza el ${diaLargo(m.desde)}.`;
  }
}

/** Junto al botón de reservar. Con el Ilimitado no se dice (no cuenta clases); sin clases tampoco (lo dice el paso que sigue). */
export function textoUsa(q: Quedan): string | null {
  if (q.tipo !== 'clases') return null;
  if (q.quedan === 1) return 'Usa la última clase de este paquete.';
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

/** De qué día es lo que trajo la búsqueda (`null`: ya no vale, o no se buscó) y cuántas veces hubo que volver a pedirlo. */
export type Buscado = { fecha: string | null; vez: number };
export const deLaBusqueda = (fecha: string | null): Buscado => ({ fecha, vez: 0 });
/** Pudo cambiar: un intento que no salió (quizá se guardó y se cortó la respuesta) o el regreso a la lista de clases. */
export const porPedir = (b: Buscado): Buscado => ({ fecha: null, vez: b.vez + 1 });

/**
 * Lo que ya trae la búsqueda para ese día y, si hay que pedirlo, con qué clave (`useLectura`). Al cambiarla de clase no se
 * dice: no usa otra. También en el tropiezo sin clases: dice si la venta le serviría y, si no, por qué (caso 11 del dinero).
 */
export function loQueSeSabe({ quien, buscado, fecha, paso, cambiar }: { quien: { id: string; quedan?: Quedan } | null; buscado: Buscado; fecha: string; paso: string; cambiar: boolean }): { trae: Quedan | undefined; clave: string | null } {
  if (cambiar || !quien) return { trae: undefined, clave: null };
  const trae = buscado.fecha === fecha ? quien.quedan : undefined;
  return { trae, clave: !trae && (paso === 'clase' || paso === 'lugar' || paso === 'sin-clases') ? `${quien.id}|${fecha}|${buscado.vez}` : null };
}
