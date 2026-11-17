'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { markAllRead, markRead } from '@/lib/notifications/service';
import { safeNext } from '@/lib/safe-next';
import { requireMember } from '@/lib/session';

/** Marca el aviso como leído y lleva a lo que avisa. Solo se lleva a páginas del panel. */
export async function openNotificationAction(id: string) {
  const member = await requireMember();
  const href = typeof id === 'string' ? await markRead(db, member.id, id) : null;
  revalidatePath('/panel', 'layout');
  redirect(href ? safeNext(href) : '/panel/avisos');
}

export async function markAllReadAction() {
  const member = await requireMember();
  await markAllRead(db, member.id);
  revalidatePath('/panel', 'layout');
}
