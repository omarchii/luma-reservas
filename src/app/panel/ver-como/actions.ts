'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { toActionError, type ActionResult } from '@/lib/action-result';
import { VER_COMO, logAudit } from '@/lib/audit';
import { aEntrarSinSesion, getPanelSession, requirePanelSession, viewAsSecret } from '@/lib/session';
import { VIEW_AS_COOKIE, VIEW_AS_COOKIE_SECONDS, assertWritable, resolveViewAs, signViewAs } from '@/lib/view-as';

/** Empieza "Ver como". Solo quien maneja cuentas, con otra persona activa. Al salir bien, el cliente lleva a Inicio. */
export async function startViewAsAction(userId: string): Promise<ActionResult<void>> {
  const session = await requirePanelSession();
  const { real, sessionId } = session;
  // Desde "Ver como" (o uno que terminó solo) no se empieza otro: primero hay que volver a la cuenta propia.
  try {
    assertWritable(session);
  } catch (err) {
    return toActionError(err);
  }
  const target = typeof userId === 'string' ? await resolveViewAs(db, real, userId) : null;
  if (!target) return { ok: false, message: 'No se puede ver el panel como esta persona.' };
  // Primero la bitácora: si no se puede anotar, no empieza.
  await logAudit(db, { actorId: real.id, action: VER_COMO.empieza, entity: 'user', entityId: target.id, summary: `Empezó a ver el panel como ${target.name}` });
  (await cookies()).set(VIEW_AS_COOKIE, signViewAs(await viewAsSecret(), sessionId, target.id), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: VIEW_AS_COOKIE_SECONDS,
  });
  return { ok: true, data: undefined };
}

/** Termina "Ver como" y regresa a la ficha de la persona que se estaba viendo. Borra la cookie aunque la sesión ya no valga. */
export async function stopViewAsAction() {
  const s = await getPanelSession();
  (await cookies()).delete(VIEW_AS_COOKIE);
  if (!s) return aEntrarSinSesion();
  if (!s.viewed) {
    // Terminó solo (venció, la persona se desactivó o se quitó el permiso): se anota sin depender de ella.
    if (s.viewAsEnded) {
      await logAudit(db, { actorId: s.real.id, action: VER_COMO.termina, entity: 'user', entityId: s.real.id, summary: 'Volvió a su cuenta (el modo Ver como ya había terminado)' });
    }
    redirect('/panel');
  }
  await logAudit(db, { actorId: s.real.id, action: VER_COMO.termina, entity: 'user', entityId: s.viewed.id, summary: `Dejó de ver el panel como ${s.viewed.name}` });
  redirect(`/panel/usuarios/${encodeURIComponent(s.viewed.id)}`);
}
