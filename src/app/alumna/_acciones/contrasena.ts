'use server';

import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { alumnaAuth, limitesDeLaAlumna } from '@/lib/alumna-auth';
import { SESSION_CLOSED, runAlumnaAction } from '@/lib/alumna/action';
import {
  confirmarCodigoContrasena,
  guardarContrasena,
  pedirCodigoContrasena,
  revisarContrasenaNueva,
  revisarCorreoNuevo,
  type ContrasenaDeps,
  type EstadoCorreoNuevo,
} from '@/lib/alumna/contrasena';
import { revisarFiltradaDeLaApp } from '@/lib/alumna/contrasena-filtrada';
import { NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { errorSummary } from '@/lib/alumna/safe-log';
import { alumnaSessionId } from '@/lib/alumna/session';
import { UserFacingError } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';

function deps(): ContrasenaDeps {
  const l = limitesDeLaAlumna();
  return { auth: alumnaAuth, db, limites: l.contrasena, codigos: l.codigos, revisar: revisarFiltradaDeLaApp() };
}

/** Las dos de Crea tu cuenta corren sin sesión (aún no la tiene). Nada de lo que reciben va al registro. */
async function sinSesion<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof UserFacingError) return { ok: false, message: err.message, field: err.field };
    console.error('[alumna] falló una acción de la contraseña:', errorSummary(err));
    return { ok: false, message: GENERIC_ERROR };
  }
}

export async function revisarCorreoNuevoAction(raw: unknown): Promise<ActionResult<EstadoCorreoNuevo>> {
  return sinSesion(async () => revisarCorreoNuevo(deps(), { raw, headers: await headers() }));
}

export async function revisarContrasenaNuevaAction(raw: unknown): Promise<ActionResult<'ok'>> {
  return sinSesion(async () => revisarContrasenaNueva(deps(), { raw, headers: await headers() }));
}

/**
 * Con sesión; también durante el alta (Crea tu cuenta y Decidido 5): allowIncomplete. Sin sesión (se cerró en otro
 * aparato, por ejemplo al cambiar ahí la contraseña) no se escribe nada y dice «No pudimos guardarla…»: la pantalla no
 * lo distingue (spec, §5.7.1).
 */
export async function guardarContrasenaAction(raw: unknown): Promise<ActionResult<{ creada: boolean }>> {
  const r = await runAlumnaAction(
    async (alumna) => {
      const sessionId = await alumnaSessionId();
      if (!sessionId) throw new UserFacingError(NO_SE_GUARDO, PASE);
      return guardarContrasena(deps(), { alumnaId: alumna.id, sessionId, enAlta: alumna.firstTime !== null || !alumna.profileComplete, raw });
    },
    { sensitive: true, allowIncomplete: true, allowTextosPendientes: true },
  );
  return !r.ok && r.message === SESSION_CLOSED ? { ok: false, message: NO_SE_GUARDO } : r;
}

export async function pedirCodigoContrasenaAction(): Promise<ActionResult<undefined>> {
  return runAlumnaAction(
    async (alumna) => {
      await pedirCodigoContrasena(deps(), { alumna, headers: await headers() });
      return undefined;
    },
    { sensitive: true },
  );
}

export async function confirmarCodigoContrasenaAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAlumnaAction(
    async (alumna) => {
      const sessionId = await alumnaSessionId();
      if (!sessionId) throw new UserFacingError(NO_SE_GUARDO);
      await confirmarCodigoContrasena(deps(), { alumna, sessionId, raw });
      return undefined;
    },
    { sensitive: true },
  );
}
