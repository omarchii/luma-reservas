import 'server-only';
import { headers } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { isAPIError } from 'better-auth/api';
import { cache } from 'react';
import { db } from '@/db';
import { alumnaAuth } from '@/lib/alumna-auth';
import { ALUMNA_PATH_HEADER } from '@/lib/alumna/host';
import { errorSummary } from '@/lib/alumna/safe-log';
import { loadAlumna, type Alumna } from '@/lib/alumna/student';
import { rutaAEntrar, rutaATextos } from '@/lib/alumna/textos-ruta';

export type { Alumna };

/** Lo que se relanza si la base falla al leer la sesión: sin la consulta ni sus valores (el token de su sesión). */
export class AlumnaSessionError extends Error {
  constructor() {
    super('No se pudo leer la sesión de la alumna');
    this.name = 'AlumnaSessionError';
  }
}

/** La alumna de la sesión, leída de la base en cada petición. Sin sesión o con la cuenta desactivada, null. */
export const getAlumna = cache(async (): Promise<Alumna | null> => (await getAlumnaYSesion())?.alumna ?? null);

/**
 * Lo mismo, con el id de la sesión, en la misma lectura (el armazón lo usa para la hoja de «Ya entraste» sin leer la sesión
 * dos veces). null sin sesión o con la cuenta desactivada.
 */
export const getAlumnaYSesion = cache(async (): Promise<{ alumna: Alumna; sessionId: string } | null> => {
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  // Renovar la sesión (90 días más) escribe la base y la cookie. Una página del servidor no puede escribir la cookie
  // (nextCookies se traga el error): la base quedaría renovada y la cookie se vencería. Ahí no se renueva; lo hace
  // el navegador al abrir la app (RefreshAlumnaSession) o una acción de servidor, que sí escribe cookies.
  // El dibujo que sigue a una acción es la misma petición y también trae `next-action`, aunque ahí ya no se escriben
  // cookies. No importa: toda acción de la alumna lee antes su sesión (runAlumnaAction) y la renueva si toca; el
  // token es el mismo, así que en ese dibujo la sesión ya está al día y Better Auth no vuelve a renovarla.
  const inAction = h.has('next-action');
  try {
    const s = await alumnaAuth.api.getSession({ headers: h, ...(inAction ? {} : { query: { disableRefresh: true } }) });
    const alumna = s ? await loadAlumna(db, s.user.id) : null;
    return s && alumna ? { alumna, sessionId: s.session.id } : null;
  } catch (err) {
    // Un error de Next (redirect, notFound, la marca de página dinámica) sigue su camino.
    unstable_rethrow(err);
    // 401: la sesión se borró entre leerla y renovarla (salió en otra pestaña). Ya no hay nadie; no es una falla.
    if (isAPIError(err) && err.statusCode === 401) return null;
    console.error('[alumna] no se pudo leer la sesión:', errorSummary(err));
    throw new AlumnaSessionError();
  }
});

/**
 * Para las pantallas que piden cuenta. Sin sesión, o si le falta un paso de la primera vez, va a Entrar, que abre ese paso
 * y al terminar la regresa a donde iba (F7 de la revisión 5a: la liga del correo a Mis clases vuelve a Mis clases).
 * Con Términos o Privacidad cambiados de fondo y sin aceptar, va a aceptarlos (bloque 6).
 */
export async function requireAlumna(): Promise<Alumna> {
  const alumna = await getAlumna();
  if (!alumna || alumna.firstTime) redirect(rutaAEntrar((await headers()).get(ALUMNA_PATH_HEADER)));
  // Cambiaron los Términos o la Privacidad: primero los acepta, y de ahí de regreso a donde iba (como el armazón: las
  // páginas y el armazón corren a la vez, y si gana la página no se pierde a dónde iba).
  if (alumna.textosPendientes) redirect(rutaATextos((await headers()).get(ALUMNA_PATH_HEADER)));
  return alumna;
}

/**
 * El id de la sesión de esta petición, sin renovarla. Lo usa el aparato de avisos (push_subscription): va ligado a la
 * sesión y se borra con ella al cerrar sesión (lectura 5 del plan del 2e). null si no hay sesión.
 */
export async function alumnaSessionId(): Promise<string | null> {
  const h = await headers();
  try {
    const s = await alumnaAuth.api.getSession({ headers: h, query: { disableRefresh: true } });
    return s?.session.id ?? null;
  } catch (err) {
    unstable_rethrow(err);
    if (isAPIError(err) && err.statusCode === 401) return null;
    console.error('[alumna] no se pudo leer la sesión:', errorSummary(err));
    throw new AlumnaSessionError();
  }
}
