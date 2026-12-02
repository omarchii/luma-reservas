'use server';

import { refresh } from 'next/cache';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { markNoClassesNotice, saveScheduleView } from '@/lib/alumna/preferencias';
import { reservar, type ReservarResult } from '@/lib/alumna/reservar';

/** Reservar el lugar que eligió. Siempre por la alumna de la sesión: del navegador solo llegan la clase y el reformer. */
export async function reservarAction(raw: unknown): Promise<ActionResult<ReservarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await reservar(db, alumna.id, raw, new Date());
    // El saldo del menú y de Tu cuenta vive en el armazón, que no se vuelve a pedir al cambiar de página.
    // `refresh` no lanza: la acción sigue y devuelve su resultado en la misma respuesta.
    if (r.kind === 'hecha') refresh();
    return r;
  });
}

/** Día o Semana: se recuerda en su cuenta. */
export async function saveScheduleViewAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await saveScheduleView(db, alumna.id, raw);
    return undefined;
  });
}

/** Ya le salió el aviso de «sin clases»: no se le vuelve a enseñar hasta que reciba otro paquete y se le acabe. */
export async function markNoClassesNoticeAction(): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    await markNoClassesNotice(db, alumna.id, new Date());
    return undefined;
  });
}
