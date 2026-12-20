'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { marcarCortesiasVistas } from '@/lib/alumna/cortesia';

/**
 * Ya vio su regalo (G1): «¡Gracias!», o bajar la hoja deslizando. Siempre por la alumna de la sesión: de los ids que
 * llegan solo cuentan sus cortesías. Sin `refresh()`: la hoja se cierra sola; si la marca falla, la vuelve a ver la
 * próxima vez que abra (mejor eso que perderla).
 */
export async function cortesiaVistaAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await marcarCortesiasVistas(db, alumna.id, raw, new Date());
    return undefined;
  });
}
