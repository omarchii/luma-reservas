'use server';

import { headers } from 'next/headers';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { SESSION_CLOSED, runAlumnaAction } from '@/lib/alumna/action';
import { alumnaSessionId } from '@/lib/alumna/session';
import { removePushDevice, savePushDevice } from '@/lib/avisos/aparatos';
import { markAllRead, markRead } from '@/lib/avisos/bandeja';
import type { NoticePrefs } from '@/lib/avisos/canales';
import { savePrefs } from '@/lib/avisos/preferencias';
import { pushPublicKey } from '@/lib/avisos/vapid';
import { UserFacingError, isPgCode } from '@/lib/errors';

/** Guarda este aparato para los avisos de la app (lo que da PushSubscription.toJSON()), con la sesión de la petición. */
export async function saveDeviceAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      const sessionId = await alumnaSessionId();
      if (!sessionId) throw new UserFacingError(SESSION_CLOSED);
      const userAgent = (await headers()).get('user-agent') ?? '';
      try {
        await savePushDevice(db, { studentId: alumna.id, sessionId, raw, userAgent, now: new Date() });
      } catch (err) {
        // La sesión se borró entre leerla y guardar (cerró sesión en otra pestaña): la llave foránea lo dice.
        if (isPgCode(err, '23503')) throw new UserFacingError(SESSION_CLOSED);
        throw err;
      }
      return undefined;
    },
    // Si la base falla, su error trae la dirección del aparato y sus llaves: al registro solo va el tipo.
    { sensitive: true },
  );
}

/** Quita este aparato: ya no hay permiso, o lo apagó. */
export async function removeDeviceAction(endpoint: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      if (typeof endpoint === 'string' && endpoint.length <= 2048) await removePushDevice(db, alumna.id, endpoint);
      return undefined;
    },
    // Igual que al guardarlo: el error de la base traería la dirección del aparato.
    { sensitive: true },
  );
}

/** «Elegir qué me avisan» (2f): uno o varios interruptores. Devuelve cómo quedaron todos. */
export async function savePrefsAction(raw: unknown): Promise<ActionResult<NoticePrefs>> {
  return runAlumnaAction((alumna) => savePrefs(db, alumna.id, raw, new Date()));
}

/** Tocar un aviso en Tus avisos. */
export async function markNoticeReadAction(id: unknown): Promise<ActionResult> {
  return runAlumnaAction(async (alumna) => {
    if (typeof id === 'string') await markRead(db, alumna.id, id, new Date());
    return undefined;
  });
}

/** Al abrir Tus avisos: todo visto. Devuelve cuántos cambió. */
export async function markAllNoticesReadAction(): Promise<ActionResult<number>> {
  return runAlumnaAction((alumna) => markAllRead(db, alumna.id, new Date()));
}

/** La llave pública para suscribir este aparato. null: el servidor no manda avisos de la app. No guarda nada. */
export async function pushKeyAction(): Promise<string | null> {
  return pushPublicKey();
}
