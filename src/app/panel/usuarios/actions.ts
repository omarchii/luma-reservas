'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import { bool, obj, str, strOrNull } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { requestEmailChange } from '@/lib/accounts/email-change';
import { createMember, linkTeamMember, resendInvite, setMemberActive, updateMember, volverAInvitar, type MemberInput } from '@/lib/accounts/service';
import { auth } from '@/lib/auth';
import { ESPERANDO, mandarAcceso } from '@/lib/email/acceso';
import { sendInvite } from '@/lib/invite';
import { entrada, marca, texto } from '@/lib/equipo/sesion';
import { cambiarPuesto, regresarAPuesto, restaurarPermisos, type PermisosDe, type Regreso } from '@/lib/permissions/puesto';
import { setUserPermission } from '@/lib/permissions/service';

function refresh(id?: string) {
  revalidatePath('/panel', 'layout'); // el armazón (menú, saludo) depende de los permisos
  revalidatePath('/panel/usuarios');
  if (id) revalidatePath(`/panel/usuarios/${id}`);
}

/** Agregar persona. El puesto se revisa contra la tabla y sus permisos salen del servidor (duda 7). */
export async function createMemberAction(input: MemberInput): Promise<ActionResult<{ id: string; inviteSent: boolean }>> {
  const r = await runAction((actor) => createMember(db, actor, obj(input) as MemberInput, { sendInvite }));
  if (r.ok) refresh();
  return r;
}

/** «Su nombre y su correo»: aquí solo el nombre (el correo va por `changeEmailAction`; el puesto, por «Su puesto»). */
export async function updateMemberAction(id: string, input: { name: string }): Promise<ActionResult<void>> {
  const r = await runAction(async (actor) => {
    const i = obj(input);
    await updateMember(db, actor, str(id), { name: i.name as string });
  });
  if (r.ok) refresh(id);
  return r;
}

export async function setPermissionAction(id: string, key: string, enabled: boolean): Promise<ActionResult<void>> {
  const r = await runAction(async (actor) => {
    await setUserPermission(db, actor, str(id), str(key), bool(enabled));
  });
  if (r.ok) refresh(id);
  return r;
}

/** El id de una persona del equipo (texto de Better Auth). */
const idPersona = texto.min(1).max(100);
/** La clave de un puesto: la tabla dice si existe (`puestoParaDar`); esto frena lo que no es texto o es absurdo. */
const clavePuesto = texto.min(1).max(40);
const restaurarSchema = z.object({ permisos: z.array(texto.max(60)).max(100), marca });

/** «Regresar a lo de su puesto», de una vez. Devuelve lo que tenía (`antes`) y la marca de lo que quedó, para «Deshacer». */
export async function regresarAPuestoAction(id: string): Promise<ActionResult<Regreso>> {
  const r = await runAction((actor) => regresarAPuesto(db, actor, { userId: entrada(idPersona, id) }));
  if (r.ok) refresh(id);
  return r;
}

/** Su «Deshacer»: la regresa a `permisos` si nadie le movió nada (marca); si sí, `code: 'conflict'` con lo de ahora. */
export async function restaurarPermisosAction(id: string, input: { permisos: string[]; marca: string }): Promise<ActionResult<PermisosDe>> {
  const r = await runAction((actor) => restaurarPermisos(db, actor, { userId: entrada(idPersona, id), ...entrada(restaurarSchema, input) }));
  if (r.ok) refresh(id);
  return r;
}

/** «Su puesto»: le cambia el puesto y sus permisos pasan a ser los de ese puesto, de una vez. Sin «Deshacer».
 * `visto`: el que tenía en la pantalla; si ya es otro, `code: 'conflict'` y no cambia nada. */
export async function cambiarPuestoAction(id: string, puesto: string, visto: string | null): Promise<ActionResult<Regreso>> {
  const r = await runAction((actor) => cambiarPuesto(db, actor, { userId: entrada(idPersona, id), puesto: entrada(clavePuesto, puesto), visto: entrada(clavePuesto.nullable(), visto) }));
  if (r.ok) refresh(id);
  return r;
}

export async function setActiveAction(id: string, active: boolean): Promise<ActionResult<void>> {
  const r = await runAction((actor) => setMemberActive(db, actor, str(id), bool(active)));
  if (r.ok) refresh(id);
  return r;
}

export async function resendInviteAction(id: string): Promise<ActionResult<void>> {
  return runAction((actor) => resendInvite(db, actor, str(id), { sendInvite }));
}

/** «Volver a invitarla» (duda 3). Se refresca siempre: si el correo no sale, la cuenta ya quedó activa. */
export async function volverAInvitarAction(id: string): Promise<ActionResult<void>> {
  const r = await runAction((actor) => volverAInvitar(db, actor, entrada(idPersona, id), { sendInvite }));
  refresh();
  return r;
}

export async function changeEmailAction(id: string, email: string): Promise<ActionResult<'invitacion' | 'por_confirmar'>> {
  const r = await runAction((actor) => requestEmailChange(db, actor, str(id), { email }, { auth, send: (msg) => mandarAcceso(db, msg, ESPERANDO), sendInvite }));
  if (r.ok) refresh(id);
  return r;
}

export async function linkTeamMemberAction(id: string, teamMemberId: string | null): Promise<ActionResult<void>> {
  const r = await runAction((actor) => linkTeamMember(db, actor, str(id), strOrNull(teamMemberId)));
  if (r.ok) {
    refresh(id);
    revalidatePath('/panel/equipo', 'layout'); // "Ligada a la cuenta de…" en la ficha del equipo
  }
  return r;
}
