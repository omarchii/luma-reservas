'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { db } from '@/db';
import { obj } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { sendEmail } from '@/lib/email';
import { submitProfileChange, withdrawProfileChange } from '@/lib/team/requests';
import { loadProfileData, type ProfileData } from './profile-data';

// El layout de /panel lleva los avisos: se revalida entero. Se devuelve cómo quedó, ya limpio, para mostrarlo.
// Los correos a quienes revisan van con after(): salen después de responder y el proceso los espera antes de apagarse.
export async function submitProfileAction(input: unknown): Promise<ActionResult<{ replaced: boolean; profile: ProfileData | null }>> {
  const r = await runAction(async (actor) => {
    const { replaced } = await submitProfileChange(db, actor, obj(input), { send: sendEmail, defer: after });
    return { replaced, profile: await loadProfileData(db, actor) };
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function withdrawProfileAction(): Promise<ActionResult<{ profile: ProfileData | null }>> {
  const r = await runAction(async (actor) => {
    await withdrawProfileChange(db, actor);
    return { profile: await loadProfileData(db, actor) };
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
