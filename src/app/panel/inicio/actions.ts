'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import type { Equipo } from '@/lib/equipo/acceso';
import { leerCelebrar } from '@/lib/equipo/inicio/celebrar';
import { leerClasesDeHoy } from '@/lib/equipo/inicio/hoy';
import { enterada, leerNoSeEntero, yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { leerNumeros } from '@/lib/equipo/inicio/numeros';
import { leerSemanaCoach } from '@/lib/equipo/inicio/semana';
import { leerTeEsperan } from '@/lib/equipo/inicio/te-esperan';
import { leerUltimo } from '@/lib/equipo/inicio/ultimo';
import { entrada, id, runEquipoAction, runEquipoRead } from '@/lib/equipo/sesion';

/*
 * Acciones del Inicio. Leer usa a la persona que se ve («Ver como» incluido); «Ya se enteró» y «Ya lo vi» usan la cuenta
 * real y no escriben en «Ver como» (`runEquipoAction`). Devuelven `ActionResult` con su mensaje y no lanzan: en
 * producción un error lanzado llega al navegador sin su texto. Sin `export type`: un archivo 'use server' solo exporta
 * funciones async.
 */

const avisoSchema = z.object({ avisoId: id });
// Los avisos de una tarjeta: uno por cada vez que cambió esa clase. El tope solo corta lo que no es de fiar.
const avisosSchema = z.object({ avisoIds: z.array(id).min(1).max(100) });
// «seguimiento» lee lo mismo que «numeros», pero se dibuja con su propia vista (segunda revisión, N5).
const seccionSchema = z.enum(['te-esperan', 'celebrar', 'clases', 'seguimiento', 'numeros', 'ultimo', 'semana']);

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  // 'layout': el número de la campana sale de `countUnread` en `src/app/panel/layout.tsx`; con solo la página no baja.
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function yaSeEnteroAction(input: { avisoId: string }) {
  return refrescar(await runEquipoAction(async (e) => yaSeEntero(db, e, entrada(avisoSchema, input), new Date()), 'yaSeEnteroAction'));
}

export async function enteradaAction(input: { avisoIds: string[] }) {
  return refrescar(await runEquipoAction(async (e) => enterada(db, e, entrada(avisosSchema, input), new Date()), 'enteradaAction'));
}

export async function noSeEnteroAction(input: { avisoId: string }) {
  return runEquipoRead(async (e) => leerNoSeEntero(db, e, entrada(avisoSchema, input), new Date()), 'noSeEnteroAction');
}

const leerSeccion = (e: Equipo, seccion: z.output<typeof seccionSchema>, now: Date) => {
  switch (seccion) {
    case 'te-esperan':
      return leerTeEsperan(db, e, now);
    case 'celebrar':
      return leerCelebrar(db, e, now);
    case 'clases':
      return leerClasesDeHoy(db, e, now);
    case 'seguimiento':
    case 'numeros':
      return leerNumeros(db, e, now);
    case 'ultimo':
      return leerUltimo(db, e, now);
    case 'semana':
      return leerSemanaCoach(db, e, now);
  }
};

/** «Intentar de nuevo» de una sección: vuelve a pedir solo la suya. Con la hora del servidor con que se leyó (`ahora`), para que la vista no mire la del aparato. */
export async function inicioSeccionAction(seccion: string) {
  return runEquipoRead(async (e) => {
    const ahora = new Date();
    return { datos: await leerSeccion(e, entrada(seccionSchema, seccion), ahora), ahora };
  }, 'inicioSeccionAction');
}
