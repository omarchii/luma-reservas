import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { alumnaAuth } from '@/lib/alumna-auth';
import { loadAlumna, type Alumna } from '@/lib/alumna/student';

export type { Alumna };

/** La alumna de la sesión, leída de la base en cada petición. Sin sesión o con la cuenta desactivada, null. */
export const getAlumna = cache(async (): Promise<Alumna | null> => {
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  const s = await alumnaAuth.api.getSession({ headers: h });
  return s ? loadAlumna(db, s.user.id) : null;
});

/** Para las pantallas que piden cuenta. Sin sesión, o si le falta un paso de la primera vez, va a Entrar, que abre ese paso. */
export async function requireAlumna(): Promise<Alumna> {
  const alumna = await getAlumna();
  if (!alumna || alumna.firstTime) redirect('/entrar');
  return alumna;
}
