'use server';

import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { runAlumnaAction } from '@/lib/alumna/action';
import { saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';
import { saveProfile, updateProfile } from '@/lib/alumna/profile';

/** Tus datos: guarda sus datos y, la primera vez, que aceptó Términos y Privacidad (sin la casilla no guarda nada). */
export async function saveProfileAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveProfile(db, alumna.id, raw, new Date());
      return undefined;
    },
    // Nombre, celular y nacimiento: si la base falla, su error (con esos valores) no va al registro.
    { allowIncomplete: true, sensitive: true },
  );
}

/** Mis datos › «Cambiar». Sus datos no llegan al registro del servidor si la base falla. */
export async function updateProfileAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await updateProfile(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}

/** Mis datos › «Tu contacto de emergencia» › «Guardar» (primera crítica, PC5). Nombre y celular no llegan al registro del servidor si la base falla. */
export async function saveEmergencyContactAction(raw: unknown): Promise<ActionResult> {
  return runAlumnaAction(
    async (alumna) => {
      await saveEmergencyContact(db, alumna.id, raw, new Date());
      return undefined;
    },
    { sensitive: true },
  );
}
