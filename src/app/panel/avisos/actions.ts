'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { toActionError, type ActionResult } from '@/lib/action-result';
import { listNotifications, markAllRead, markRead, notificationHref } from '@/lib/notifications/service';
import { avisosDe, hayNuevos, type AvisoFila } from '@/lib/panel/avisos-fila';
import { getPhotoStorage } from '@/lib/photos/storage';
import { safeNext } from '@/lib/safe-next';
import { requirePanelSession } from '@/lib/session';

/**
 * Marca el aviso como leído y lleva a lo que avisa. Solo se lleva a páginas del panel.
 * En "Ver como" se abren los avisos de la persona vista sin marcarlos: ahí no se guarda nada.
 */
export async function openNotificationAction(id: string) {
  const { real, viewed, viewAsEnded } = await requirePanelSession();
  let href: string | null = null;
  if (typeof id === 'string') {
    // Si "Ver como" terminó solo, la pantalla puede seguir siendo la de la otra persona: tampoco se marca.
    if (viewed) href = await notificationHref(db, viewed.id, id);
    else if (viewAsEnded) href = await notificationHref(db, real.id, id);
    else href = await markRead(db, real.id, id);
  }
  if (!viewed && !viewAsEnded) revalidatePath('/panel', 'layout');
  redirect(href ? safeNext(href) : '/panel/avisos');
}

export async function markAllReadAction() {
  const { real, viewed, viewAsEnded } = await requirePanelSession();
  if (viewed || viewAsEnded) return; // "Ver como": el botón no se muestra y aquí tampoco se guarda
  await markAllRead(db, real.id);
  revalidatePath('/panel', 'layout');
}

/** Lo que enseña el desplegable de la campana (computadora): los mismos avisos que la pantalla. Solo lee. */
export async function avisosDeLaCampanaAction(): Promise<ActionResult<{ avisos: AvisoFila[]; puedeMarcar: boolean }>> {
  const { real, viewed, viewAsEnded } = await requirePanelSession();
  const member = viewed ?? real; // en "Ver como", los de la persona vista, solo para mirar (como la pantalla)
  try {
    const storage = getPhotoStorage();
    const avisos = avisosDe(await listNotifications(db, member.id, 50), new Date(), (k) => storage.url(k));
    return { ok: true, data: { avisos, puedeMarcar: !viewed && !viewAsEnded && hayNuevos(avisos) } };
  } catch (err) {
    return toActionError(err);
  }
}
