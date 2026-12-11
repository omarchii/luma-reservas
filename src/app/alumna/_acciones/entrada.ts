'use server';

import type { FirstTimeStep } from '@/lib/alumna/first-time';
import { splitName } from '@/lib/alumna/profile';
import { getAlumna } from '@/lib/alumna/session';

export type EntryState = { step: FirstTimeStep | null; email: string; name: string; lastName: string; terminosAceptados: boolean } | null;

/**
 * Después de entrar o de terminar un paso: ¿qué paso de la primera vez le falta? `step` es null si ya terminó.
 * Sin sesión, null. Con Google el nombre llega completo en `name`: se reparte para que lo corrija en Tus datos.
 */
export async function entryStateAction(): Promise<EntryState> {
  const alumna = await getAlumna();
  if (!alumna) return null;
  const names = alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name);
  return { step: alumna.firstTime, email: alumna.email, ...names, terminosAceptados: alumna.terminosAceptados };
}
