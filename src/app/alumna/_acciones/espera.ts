'use server';

import { refresh } from 'next/cache';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { anotarseResultado, salirDeLista, tomarLugar, type AnotarseResult, type SalirResult, type TomarResult } from '@/lib/alumna/espera';

/*
 * La lista de espera desde la app (2e-espera). Siempre por la alumna de la sesión: del navegador solo llegan la clase
 * o la fila. Cada una vuelve a pintar la página y el armazón (el saldo del menú) cuando algo cambió (lectura 16);
 * con error, no. `refresh` no lanza: la acción sigue y devuelve su resultado en la misma respuesta.
 */

/**
 * «Anotarme en la lista de espera» y «Anotarme otra vez». Con `hay_lugar` la clase ya tiene lugar y no se anotó: la
 * pantalla la lleva a Elegir lugar (lectura 25).
 */
export async function anotarmeAction(raw: unknown): Promise<ActionResult<AnotarseResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await anotarseResultado(db, alumna.id, raw, new Date());
    // En los dos casos: anotada, la fila es nueva; con `hay_lugar`, la clase se ve distinta (Elegir lugar).
    refresh();
    return r;
  });
}

/** «Salir de la lista» y «No lo quiero». Con `ya_tomado`, la pantalla dice `YA_TOMADO` (lectura 7). */
export async function salirDeListaAction(raw: unknown): Promise<ActionResult<SalirResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await salirDeLista(db, alumna.id, raw, new Date());
    refresh();
    return r;
  });
}

/** «Tomar mi lugar». Con `hecha`, la pantalla lleva a `/clase/<id>/hecha`; con `sin_clase` y `fuera_de_uso`, su final; con `tiempo`, se vuelve a pintar. */
export async function tomarLugarAction(raw: unknown): Promise<ActionResult<TomarResult>> {
  return runAlumnaAction(async (alumna) => {
    const r = await tomarLugar(db, alumna.id, raw, new Date());
    // La fila cambió en todos los casos (y con `hecha`, el saldo): el lugar pasó a ella o a la siguiente, o ella volvió a esperar.
    refresh();
    return r;
  });
}
