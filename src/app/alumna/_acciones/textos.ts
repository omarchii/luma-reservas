'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { aceptarTextos, textosPendientes, type Pendientes } from '@/lib/alumna/textos-pendientes';

/** La pantalla `/textos` (bloque 6, textos6): lo que cambió de fondo y aún no acepta. Corre aunque tenga textos pendientes. */
export async function textosPendientesAction(): Promise<ActionResult<Pendientes>> {
  return runAlumnaAction((a) => textosPendientes(db, a.id), { allowTextosPendientes: true });
}

/** «Acepto» o «Acepto los dos»: la versión que leyó y qué documentos vio (`aceptarTextos` revisa la forma). */
export async function aceptarTextosAction(input: { version: string; documentos: ('terminos' | 'privacidad')[] }): Promise<ActionResult<{ aceptados: ('terminos' | 'privacidad')[] }>> {
  return runAlumnaAction((a) => aceptarTextos(db, a.id, input, new Date()), { allowTextosPendientes: true });
}
