'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { cambiarCobroEnLinea, guardarMinutosApartado, leerCobroEnLinea, type CambioCobro } from '@/lib/compra/ajuste-cobro';
import { FORMAS_EN_LINEA } from '@/lib/dinero/reglas';
import { entrada, runEquipoAction, runEquipoRead } from '@/lib/equipo/sesion';
import { PASO_MINUTOS } from '@/lib/panel/ajustes/cobro-en-linea';

/*
 * «Cobro en línea» en Ajustes › Políticas (H9). Solo traducen: sesión → `Equipo` → servicio → ActionResult. Archivo propio
 * para no tocar `ajustes/actions.ts`. Los errores ya llegan con la frase del dibujo (`ajuste-cobro.ts`); el campo dice cuál
 * fue. Sin `export type`: un archivo 'use server' solo exporta funciones async.
 */

const cambioSchema = z.union([
  z.strictObject({ activo: z.boolean() }),
  z.strictObject({ formas: z.array(z.enum(FORMAS_EN_LINEA)).max(FORMAS_EN_LINEA.length) }),
  // Los minutos, de 5 en 5 (DIBUJO-s.md §6.6), como las hojas.
  z.strictObject({ minutosCobro: z.number().int().multipleOf(PASO_MINUTOS) }),
]);
const minutosSchema = z.strictObject({ minutos: z.number().int().multipleOf(PASO_MINUTOS) });

/** Después de guardar, el panel se vuelve a leer (como `refrescar` de `ajustes/actions.ts`). */
const refrescar = <T,>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

/** Lo guardado, lo que ofrece Conekta hoy y por qué no se podría encender. */
export async function cobroEnLineaAction() {
  return runEquipoRead(async (e) => leerCobroEnLinea(db, e), 'cobroEnLineaAction');
}
/** Encender, apagar, las formas o el tiempo para pagar: uno a la vez. */
export async function cambiarCobroEnLineaAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => cambiarCobroEnLinea(db, e, entrada(cambioSchema, input) as CambioCobro, new Date()), 'cambiarCobroEnLineaAction'));
}
/** El tiempo del lugar apartado (5 a 20, nunca más que el pago). */
export async function guardarMinutosApartadoAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => guardarMinutosApartado(db, e, entrada(minutosSchema, input).minutos, new Date()), 'guardarMinutosApartadoAction'));
}
