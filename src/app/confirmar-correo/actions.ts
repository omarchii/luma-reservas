'use server';

import { db } from '@/db';
import { confirmEmailChange } from '@/lib/accounts/email-change';
import { str } from '@/lib/action-input';
import { toActionError, type ActionResult } from '@/lib/action-result';
import { auth } from '@/lib/auth';
import { sendEmail } from '@/lib/email';

/** Sin sesión: lo que prueba quién es es el enlace que llegó a su correo. */
export async function confirmEmailAction(token: string): Promise<ActionResult<{ email: string }>> {
  try {
    return { ok: true, data: await confirmEmailChange(db, auth, str(token), sendEmail) };
  } catch (err) {
    return toActionError(err);
  }
}
