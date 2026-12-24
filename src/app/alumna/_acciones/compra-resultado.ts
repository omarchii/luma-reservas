'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { tomarLugar, type TomarResult } from '@/lib/alumna/espera';
import { reservar, type ReservarResult } from '@/lib/alumna/reservar';

/*
 * Lo que se hace con su clase desde el resultado de la compra (`/compra/<id>`, T4). Lo mismo que `reservarAction` y
 * `tomarLugarAction`, con la misma sesión y las mismas reglas, pero sin `refresh()`: la compra ya reservada se pinta como
 * Reserva hecha, y saldría aquí un momento antes de irse a `/clase/<id>/hecha` con carga completa. Cuando no se va, la
 * pantalla pide releer (`releer`, resultado-clase.tsx).
 */

/** «Reservar la de las 10:00 AM». */
export async function reservarDeCompraAccion(raw: unknown): Promise<ActionResult<ReservarResult>> {
  return runAlumnaAction((alumna) => reservar(db, alumna.id, raw, new Date()));
}

/** «Tomar mi lugar». */
export async function tomarLugarDeCompraAccion(raw: unknown): Promise<ActionResult<TomarResult>> {
  return runAlumnaAction((alumna) => tomarLugar(db, alumna.id, raw, new Date()));
}
