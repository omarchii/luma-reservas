'use server';

import { db } from '@/db';
import { contrasenaQueSigue } from '@/lib/alumna/contrasena-base';
import type { FirstTimeStep } from '@/lib/alumna/first-time';
import { splitName } from '@/lib/alumna/profile';
import { alumnaSessionId, getAlumna } from '@/lib/alumna/session';

export type EntryState = {
  step: FirstTimeStep | null;
  email: string;
  name: string;
  lastName: string;
  terminosAceptados: boolean;
  /** La hoja de la contraseña que sigue tras entrar con código (Decidido en el plan 3), o ninguna. */
  contrasena: 'crear' | 'cambiar' | null;
} | null;

/**
 * Después de entrar o de terminar un paso: ¿qué paso de la primera vez le falta? `step` es null si ya terminó.
 * Sin sesión, null. Con Google el nombre llega completo en `name`: se reparte para que lo corrija en Tus datos.
 */
export async function entryStateAction(): Promise<EntryState> {
  const alumna = await getAlumna();
  if (!alumna) return null;
  const names = alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name);
  // ¿Le toca la hoja de la contraseña? Solo con el pase que deja entrar con código (Decidido en el plan 3).
  const sessionId = await alumnaSessionId();
  const contrasena = sessionId ? await contrasenaQueSigue(db, { alumnaId: alumna.id, sessionId, enAlta: alumna.firstTime !== null }) : null;
  return { step: alumna.firstTime, email: alumna.email, ...names, terminosAceptados: alumna.terminosAceptados, contrasena };
}
