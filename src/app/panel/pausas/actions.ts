'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import { FREEZE_STATUSES, type FreezeStatus } from '@/lib/booking/freeze-list';
import { contarPausas, contestarPausa, leerPausa, listarPausas } from '@/lib/equipo/pausas';
import { entrada, id, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';

/* Acciones del panel para las pausas (sin páginas todavía): se ven en «Te esperan» del Inicio (bloque 4). */

const estadosSchema = z.array(z.enum(FREEZE_STATUSES)).max(FREEZE_STATUSES.length).optional();
const pausaSchema = z.object({ requestId: id });
// El tope de la nota (280, solo al decir «No») lo mide el servicio; aquí solo se frena lo que no es texto o es enorme.
const contestarSchema = z.object({
  requestId: id,
  accept: z.boolean(),
  note: texto.max(4000).nullable().optional().transform((v) => v ?? undefined),
});

export async function pausasAction(status?: FreezeStatus[]) {
  return runEquipoRead(async (e) => listarPausas(db, e, new Date(), entrada(estadosSchema, status)));
}
/** La que se abre en «Te esperan», y nada más: las demás no viajan. null: ya no espera respuesta. */
export async function pausaAction(input: { requestId: string }) {
  return runEquipoRead(async (e) => leerPausa(db, e, entrada(pausaSchema, input).requestId, new Date()));
}
export async function contarPausasAction() {
  return runEquipoRead((e) => contarPausas(db, e));
}
export async function contestarPausaAction(input: { requestId: string; accept: boolean; note?: string }) {
  const r = await runEquipoAction(async (e) => contestarPausa(db, e, entrada(contestarSchema, input), new Date()));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
