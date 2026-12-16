'use server';

import { headers } from 'next/headers';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { alumnaAuth, limitesDeLaAlumna } from '@/lib/alumna-auth';
import { runAlumnaAction } from '@/lib/alumna/action';
import { confirmEmailChange, confirmarCodigoDeHoy, emailChangeLimiter, pedirCodigoDeHoy, requestEmailChange } from '@/lib/alumna/email-change';
import { alumnaSessionId } from '@/lib/alumna/session';
import { UserFacingError } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';

/** La sesión de esta petición. Sin ella no se hace nada (se cerró en otro aparato mientras tanto). */
async function sesion(): Promise<string> {
  const sessionId = await alumnaSessionId();
  if (!sessionId) throw new UserFacingError(GENERIC_ERROR);
  return sessionId;
}

function deps() {
  const l = limitesDeLaAlumna();
  return { auth: alumnaAuth, db, limites: l.contrasena, codigos: l.codigos };
}

/** Mis datos › Cambiar correo: manda el código al correo nuevo. Hasta confirmarlo sigue entrando con el de antes. */
export async function requestEmailChangeAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await requestEmailChange(alumnaAuth, db, emailChangeLimiter, { who: alumna, sessionId: await sesion(), raw, headers: await headers() });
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
  return confirmEmailChange(alumnaAuth, db, { who: alumna, sessionId: await sesion(), raw, headers: await headers() });
}

/** Mis datos › «Cambiar» el correo con la sesión que entró con contraseña (caso 15): el código al correo de hoy. */
export async function pedirCodigoDeHoyAction(): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await pedirCodigoDeHoy(deps(), { alumna, headers: await headers() });
      return undefined;
    },
    { sensitive: true },
  );
}

/** Mis datos › «Primero, tu código.»: con el código bien, esta sesión ya cambia el correo como hoy. */
export async function confirmarCodigoDeHoyAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await confirmarCodigoDeHoy(deps(), { alumna, sessionId: await sesion(), raw });
      return undefined;
    },
    { sensitive: true },
  );
}
