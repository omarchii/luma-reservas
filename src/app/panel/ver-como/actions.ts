'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { logAudit } from '@/lib/audit';
import { getPanelSession, requirePanelSession, viewAsSecret } from '@/lib/session';
import { VIEW_AS_BLOCKED, VIEW_AS_COOKIE, VIEW_AS_SECONDS, resolveViewAs, signViewAs } from '@/lib/view-as';

/** Empieza "Ver como". Solo quien maneja cuentas, con otra persona activa. Al salir bien, el cliente lleva a Inicio. */
export async function startViewAsAction(userId: string): Promise<ActionResult<void>> {
  const { real, viewed, sessionId } = await requirePanelSession();
  // Desde "Ver como" no se empieza otro: primero hay que volver a la cuenta propia.
  if (viewed) return { ok: false, message: VIEW_AS_BLOCKED };
  const target = typeof userId === 'string' ? await resolveViewAs(db, real, userId) : null;
  if (!target) return { ok: false, message: 'No se puede ver el sistema como esta persona.' };
  (await cookies()).set(VIEW_AS_COOKIE, signViewAs(await viewAsSecret(), sessionId, target.id), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: VIEW_AS_SECONDS,
  });
  await logAudit(db, { actorId: real.id, action: 'cuenta.ver_como', entity: 'user', entityId: target.id, summary: `Empezó a ver el sistema como ${target.name}` });
  return { ok: true, data: undefined };
}

/** Termina "Ver como" y regresa a la ficha de la persona que se estaba viendo. Borra la cookie aunque la sesión ya no valga. */
export async function stopViewAsAction() {
  const s = await getPanelSession();
  (await cookies()).delete(VIEW_AS_COOKIE);
  if (!s) redirect('/entrar');
  if (!s.viewed) redirect('/panel');
  await logAudit(db, { actorId: s.real.id, action: 'cuenta.ver_como_fin', entity: 'user', entityId: s.viewed.id, summary: `Dejó de ver el sistema como ${s.viewed.name}` });
  redirect(`/panel/usuarios/${encodeURIComponent(s.viewed.id)}`);
}
