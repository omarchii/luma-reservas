'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { markAllRead, markRead, notificationHref } from '@/lib/notifications/service';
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
