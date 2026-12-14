'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { saveHealth, withdrawHealth } from '@/lib/alumna/health';

/** Conócete › Guardar (la única manera de terminar el alta: lo de salud ya no se salta) y Tu salud › Guardar. `sensitive`: si falla, lo escrito no llega al registro del servidor. */
export async function saveHealthAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveHealth(db, alumna.id, raw, new Date());
      return undefined;
    },
    // Conócete › Guardar es la que termina la primera vez: corre aunque le falte Conócete.
    { sensitive: true, allowConocete: true },
  );
}

/** Tu salud › «Borrar mis datos de salud». `sensitive`: si falla, nada de su salud llega al registro del servidor. */
export async function withdrawHealthAction(): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await withdrawHealth(db, alumna.id, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}
