'use server';

import { refresh } from 'next/cache';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { cambiarClase, type CambiarClaseResult } from '@/lib/alumna/cambiar-clase';
import { entendidoPausa, pedirPausa, quitarPausa, retirarPausa } from '@/lib/alumna/congelar';
import type { LiftResult } from '@/lib/booking/freeze';
import { markGoalSeen } from '@/lib/alumna/metas';
import { cambiarLugar, cancelar, type CambiarLugarResult, type CancelarResult } from '@/lib/alumna/tu-clase';

/*
 * Las acciones de Mis clases, Tu camino y congelar. Siempre por la alumna de la sesión (runAlumnaAction):
 * ninguna recibe el id de la alumna. Toda acción que cambia lo que se ve en Mis clases o en el armazón (el saldo del
 * menú de computadora) llama `refresh()`, que vuelve a pedir la pantalla y el armazón (lectura 20).
 */

/** Cancelar (con lo que le preguntó la ventana). */
export async function cancelarAction(raw: unknown): Promise<ActionResult<CancelarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await cancelar(db, alumna.id, raw, new Date());
    if (r.kind !== 'ya_es_tarde') refresh();
    return r;
  });
}

/** Cambiar de lugar en la misma clase. */
export async function cambiarLugarAction(raw: unknown): Promise<ActionResult<CambiarLugarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await cambiarLugar(db, alumna.id, raw, new Date());
    if (r.kind === 'hecho') refresh();
    return r;
  });
}

/** Cambiar a otra clase. */
export async function cambiarClaseAction(raw: unknown): Promise<ActionResult<CambiarClaseResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await cambiarClase(db, alumna.id, raw, new Date());
    if (r.kind === 'hecho') refresh();
    return r;
  });
}

/**
 * «Enviar solicitud» de pausa. `sensitive`: el texto de «Otro» puede traer algo de salud (lectura 16) y un error de
 * la base trae en su mensaje los valores de la consulta; así al registro solo va el tipo de error (revisión C1).
 */
export async function pedirPausaAction(raw: unknown): Promise<ActionResult<{ requestId: string; days: number; newExpiry: string }>> {
  return runAlumnaAction(
    async (alumna) => {
      const r = await pedirPausa(db, alumna.id, raw, new Date());
      refresh();
      return r;
    },
    { sensitive: true },
  );
}

/** «Retirar solicitud». */
export async function retirarPausaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await retirarPausa(db, alumna.id, raw, new Date());
    refresh();
    return undefined;
  });
}

/**
 * «Quitar la pausa», con la fecha que le dijo la ventana (`expectedExpiry`). Devuelve el vencimiento nuevo («Listo:
 * quitaste la pausa. Tu paquete vence el 3 de enero.») o, si la fecha cambió, `fecha_cambio` con la nueva: no se quitó
 * nada y la ventana sigue abierta (`quitarFechaCambio`), así que no hay nada que volver a pedir.
 */
export async function quitarPausaAction(raw: unknown): Promise<ActionResult<LiftResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await quitarPausa(db, alumna.id, raw, new Date());
    if (r.ok) refresh();
    return r;
  });
}

/** «Entendido» en «No se pudo». */
export async function entendidoPausaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await entendidoPausa(db, alumna.id, raw, new Date());
    refresh();
    return undefined;
  });
}

/** «Seguir» en la meta lograda, o cerrar su ventana de cualquier forma (tarea 15). Sin `refresh()`: la ventana se cierra sola. */
export async function metaVistaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await markGoalSeen(db, alumna.id, raw);
    return undefined;
  });
}
