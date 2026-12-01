import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { alumnaAuth } from '@/lib/alumna-auth';
import { errorSummary } from '@/lib/alumna/safe-log';
import { loadAlumna, type Alumna } from '@/lib/alumna/student';

export type { Alumna };

/** Lo que se relanza si la base falla al leer la sesión: sin la consulta ni sus valores (el token de su sesión). */
export class AlumnaSessionError extends Error {
  constructor() {
    super('No se pudo leer la sesión de la alumna');
    this.name = 'AlumnaSessionError';
  }
}

/** La alumna de la sesión, leída de la base en cada petición. Sin sesión o con la cuenta desactivada, null. */
export const getAlumna = cache(async (): Promise<Alumna | null> => {
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  // Renovar la sesión (90 días más) escribe la base y la cookie. Una página del servidor no puede escribir la cookie
  // (nextCookies se traga el error): la base quedaría renovada y la cookie se vencería. Ahí no se renueva; lo hace
  // el navegador al abrir la app (RefreshAlumnaSession) o una acción de servidor, que sí escribe cookies.
  const inAction = h.has('next-action');
  try {
    const s = await alumnaAuth.api.getSession({ headers: h, ...(inAction ? {} : { query: { disableRefresh: true } }) });
    return s ? await loadAlumna(db, s.user.id) : null;
  } catch (err) {
    console.error('[alumna] no se pudo leer la sesión:', errorSummary(err));
    throw new AlumnaSessionError();
  }
});

/** Para las pantallas que piden cuenta. Sin sesión, o si le falta un paso de la primera vez, va a Entrar, que abre ese paso. */
export async function requireAlumna(): Promise<Alumna> {
  const alumna = await getAlumna();
  if (!alumna || alumna.firstTime) redirect('/entrar');
  return alumna;
}
