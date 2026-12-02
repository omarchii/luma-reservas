'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { saveHealth, skipHealth, withdrawHealth } from '@/lib/alumna/health';

/** Conócete › Guardar. `sensitive`: si falla, lo escrito no llega al registro del servidor. */
export async function saveHealthAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveHealth(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}

/** «Ahora no, se lo digo a mi coach»: no se le vuelve a pedir. */
export async function skipHealthAction(): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await skipHealth(db, alumna.id, new Date());
    return undefined;
  });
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
