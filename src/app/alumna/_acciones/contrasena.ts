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
import { contrasenaEscritaEnLaSesion, quitarYaEntraste } from '@/lib/alumna/contrasena-base';
import { revisarFiltradaDeLaApp } from '@/lib/alumna/contrasena-filtrada';
import { NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { errorSummary } from '@/lib/alumna/safe-log';
import { alumnaSessionId, getAlumna } from '@/lib/alumna/session';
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

/**
 * Tras el código de «Crea tu cuenta», cuando el reintento del guardado dice que el pase ya no está tras un primero sin
 * respuesta (`guardarTrasElCodigo`): ¿la alumna de esta sesión ya tiene contraseña, escrita en esta misma sesión? Una que
 * ya tenía de antes no cuenta (T17-5). Solo lee, con la sesión (nunca con un correo que mande el navegador), y solo
 * contesta sí o no. Sin sesión o si la base falla, no (lo anota sin detalle).
 */
export async function yaTieneContrasenaAction(): Promise<boolean> {
  const alumna = await getAlumna();
  if (!alumna) return false;
  try {
    const sessionId = await alumnaSessionId();
    return !!sessionId && (await contrasenaEscritaEnLaSesion(db, { alumnaId: alumna.id, sessionId }));
  } catch (err) {
    console.error('[alumna] no se pudo leer si tiene contraseña:', errorSummary(err));
    return false;
  }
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

/**
 * La hoja de «Ya entraste» se cerró (la ✕) o guardó: quita la marca de ESTA sesión para que recargar ya no la enseñe
 * (con «Tu contraseña nueva» el pase sigue vivo). Solo la de su propia sesión; sin sesión, nada. Si falla, la hoja ya se
 * cerró y saldría otra vez al recargar mientras dure el pase.
 */
export async function cerrarYaEntrasteAction(): Promise<ActionResult<undefined>> {
  return runAlumnaAction(
    async () => {
      const sessionId = await alumnaSessionId();
      if (sessionId) await quitarYaEntraste(db, sessionId);
      return undefined;
    },
    { sensitive: true },
  );
}
