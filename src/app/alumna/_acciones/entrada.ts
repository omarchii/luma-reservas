'use server';

import { db } from '@/db';
import { contrasenaQueSigue } from '@/lib/alumna/contrasena-base';
import type { FirstTimeStep } from '@/lib/alumna/first-time';
import { splitName } from '@/lib/alumna/profile';
import { errorSummary } from '@/lib/alumna/safe-log';
import { alumnaSessionId, getAlumna } from '@/lib/alumna/session';

export type EntryState = {
  step: FirstTimeStep | null;
  email: string;
  name: string;
  lastName: string;
  /** El que ya tiene su cuenta: Tus datos sale con él puesto. */
  phone: string | null;
  terminosAceptados: boolean;
} | null;

/**
 * Después de entrar o de terminar un paso: ¿qué paso de la primera vez le falta? `step` es null si ya terminó.
 * Sin sesión, null. Con Google el nombre llega completo en `name`: se reparte para que lo corrija en Tus datos.
 */
export async function entryStateAction(): Promise<EntryState> {
  const alumna = await getAlumna();
  if (!alumna) return null;
  const names = alumna.lastName ? { name: alumna.name, lastName: alumna.lastName } : splitName(alumna.name);
  // ¿Le toca la hoja de la contraseña? Solo con el pase que deja entrar con código (Decidido en el plan 3). Si le toca, deja
  // la marca de «Ya entraste» y la hoja la abre el armazón de la app, en la página a la que iba (plan del fondo, opción A).
  // Si la base falla aquí, sigue a donde iba sin la hoja: no se pierde la entrada por la hoja (T17-3).
  const sessionId = await alumnaSessionId();
  if (sessionId) {
    await contrasenaQueSigue(db, { alumnaId: alumna.id, sessionId, enAlta: alumna.firstTime !== null }).catch((err: unknown) => {
      console.error('[alumna] no se pudo ver la hoja de la contraseña:', errorSummary(err));
    });
  }
  return { step: alumna.firstTime, email: alumna.email, ...names, phone: alumna.phone, terminosAceptados: alumna.terminosAceptados };
}
