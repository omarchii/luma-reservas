'use server';

import { headers } from 'next/headers';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';
import { SESSION_CLOSED, runAlumnaAction } from '@/lib/alumna/action';
import { ejemploDeAviso } from '@/lib/alumna/ejemplo-aviso';
import { alumnaSessionId } from '@/lib/alumna/session';
import { removePushDevice, savePushDevice } from '@/lib/avisos/aparatos';
import { abrirBandeja, markAllRead, markRead, marcarVistos, unreadCount, type BandejaVista } from '@/lib/avisos/bandeja';
import type { NoticePrefs } from '@/lib/avisos/canales';
import { savePrefs } from '@/lib/avisos/preferencias';
import { pushPublicKey } from '@/lib/avisos/vapid';
import { getBookingRules } from '@/lib/booking/rules';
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

/**
 * La bandeja (campana, Tus avisos, página de computadora). `marcar`: la está viendo; quedan vistos los nuevos que se
 * enseñan, y la respuesta los trae todavía como nuevos (así salen en «Nuevos»).
 */
export async function abrirAvisosAction(opts: unknown): Promise<ActionResult<BandejaVista>> {
  const marcar = typeof opts === 'object' && opts !== null && (opts as { marcar?: unknown }).marcar === true;
  return runAlumnaAction(async (alumna) => {
    const now = new Date();
    const vista = await abrirBandeja(db, alumna.id, now);
    if (marcar) await marcarVistos(db, alumna.id, vista, now);
    return vista;
  });
}

/** El número de la campana, al cambiar de página o al volver a la app. */
export async function avisosNuevosAction(): Promise<ActionResult<number>> {
  return runAlumnaAction((alumna) => unreadCount(db, alumna.id));
}

/** La llave pública para suscribir este aparato. null: el servidor no manda avisos de la app. No guarda nada. */
export async function pushKeyAction(): Promise<string | null> {
  return pushPublicKey();
}

/**
 * Lo que pinta «¿Te recordamos tus clases?» al abrir desde el inicio (C10): las horas del recordatorio, el aviso de ejemplo y
 * el ícono elegido en Ajustes. Solo se pide cuando la hoja va a salir (no en cada carga del armazón).
 */
export async function avisosAlAbrirAction(): Promise<ActionResult<{ horas: number; ejemplo: string; icono: string }>> {
  return runAlumnaAction(async () => {
    const now = new Date();
    const [rules, ejemplo, icono] = await Promise.all([getBookingRules(db), ejemploDeAviso(db, now), iconoParaServir(db)]);
    return { horas: rules.recordatorioHoras, ejemplo, icono: archivosIcono(icono).apple };
  });
}
