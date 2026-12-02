'use server';

import { headers } from 'next/headers';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { alumnaAuth } from '@/lib/alumna-auth';
import { runAlumnaAction } from '@/lib/alumna/action';
import { confirmEmailChange, emailChangeLimiter, requestEmailChange } from '@/lib/alumna/email-change';

/** Mis datos › Cambiar correo: manda el código al correo nuevo. Hasta confirmarlo sigue entrando con el de antes. */
export async function requestEmailChangeAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await requestEmailChange(alumnaAuth, emailChangeLimiter, { who: alumna, raw, headers: await headers() });
      return undefined;
    },
    { sensitive: true },
  );
}

/** Mis datos › el código del correo nuevo: con él la cuenta cambia de correo y al de antes le avisamos. */
export async function confirmEmailChangeAction(raw: unknown): Promise<ActionResult<{ email: string }>> {
  return runAlumnaAction((alumna) => confirmEmailChangeWith(alumna, raw), { sensitive: true });
}

async function confirmEmailChangeWith(alumna: { id: string; email: string; name: string }, raw: unknown) {
  return confirmEmailChange(alumnaAuth, db, { who: alumna, raw, headers: await headers() });
}
