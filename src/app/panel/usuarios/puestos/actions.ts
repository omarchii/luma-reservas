'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import { runAction, type ActionResult } from '@/lib/action-result';
import { entrada, marca, texto } from '@/lib/equipo/sesion';
import { crearPuesto, guardarPuesto, quitarPuesto, type PuestoCreado, type PuestoGuardado, type Quitado } from '@/lib/puestos/cambiar';

/*
 * Los puestos de Permisos (plan de Ajustes, A5), con «Manejar las cuentas del equipo» y `runAction`, como Usuarios:
 * la cuenta real, nunca en «Ver como». Lo que llega del navegador no es de fiar: un tipo raro es «Revisa los datos.» y
 * no llega al servicio; las reglas del nombre (24 letras, repetido) las dice el servicio, con su texto y su campo.
 */

/** La clave de un puesto: la de uno de los tres o «p_» y 10 letras. La tabla dice si existe; esto frena lo absurdo. */
const clave = texto.min(1).max(40);
/** El servicio dice «hasta 24 letras» en el campo; esto solo frena lo enorme. */
const nombre = texto.max(200);
const permisos = z.array(texto.max(60)).max(100);

const crearSchema = z.object({ nombre, permisos });
const guardarSchema = z.object({ clave, nombre: nombre.optional(), permisos, marca });
const quitarSchema = z.object({ clave });

/** Los puestos salen en Permisos, en «Su puesto», en Agregar persona y (su nombre) en el armazón: todo bajo /panel. */
function refresh() {
  revalidatePath('/panel', 'layout');
}

export async function crearPuestoAction(input: { nombre: string; permisos: string[] }): Promise<ActionResult<PuestoCreado>> {
  const r = await runAction((actor) => crearPuesto(db, actor, entrada(crearSchema, input)));
  if (r.ok) refresh();
  return r;
}

/** Con la marca de lo que vio la página: si no es la de ahora, `code: 'conflict'` y lo de ahora en `actual`. */
export async function guardarPuestoAction(input: { clave: string; nombre?: string; permisos: string[]; marca: string }): Promise<ActionResult<PuestoGuardado>> {
  const r = await runAction((actor) => guardarPuesto(db, actor, entrada(guardarSchema, input)));
  if (r.ok) refresh();
  return r;
}

/** `{ tipo: 'tieneGente' }` no es error: la página cambia a la hoja «Redes todavía tiene a N personas». */
export async function quitarPuestoAction(input: { clave: string }): Promise<ActionResult<Quitado>> {
  const r = await runAction((actor) => quitarPuesto(db, actor, entrada(quitarSchema, input)));
  if (r.ok && r.data.tipo === 'quitado') refresh();
  return r;
}
