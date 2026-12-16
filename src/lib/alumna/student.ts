import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { firstTimeStep, type FirstTimeStep } from '@/lib/alumna/first-time';
import { isProfileComplete } from '@/lib/alumna/profile';
import { hayTextosPendientes } from '@/lib/alumna/textos-pendientes';

export type Alumna = {
  id: string;
  /** Su nombre de pila. Vacío mientras no complete sus datos. */
  name: string;
  lastName: string;
  email: string;
  phone: string | null;
  /** "1995-03-14" */
  birthDate: string | null;
  /** Su contacto de emergencia (Mis datos); vacíos si no lo ha dado. */
  emergencyName: string;
  emergencyPhone: string;
  /** Día de Cancún en que completó sus datos. */
  memberSince: string | null;
  /** Cuándo se le pidió lo de salud; vacío si aún no. */
  healthAskedAt: Date | null;
  profileComplete: boolean;
  /** Ya aceptó Términos y Privacidad. Si no, «¿Cómo te llamas?» le enseña la casilla (D-62). */
  terminosAceptados: boolean;
  /** El paso de la primera vez que le falta (Tus datos, Conócete…); null si ya terminó. */
  firstTime: FirstTimeStep | null;
  /**
   * Términos o Privacidad cambiaron de fondo y aún no los acepta (bloque 6): la app solo le enseña `/textos`. Nunca
   * mientras le falte un paso de la primera vez.
   */
  textosPendientes: boolean;
};

/**
 * La alumna, leída de la base. Sin fila o con la cuenta desactivada no es nadie: Better Auth deja viva la
 * sesión de una cuenta desactivada, así que se revisa aquí en cada petición.
 */
export async function loadAlumna(db: DbOrTx, id: string): Promise<Alumna | null> {
  const [row] = await db.select().from(student).where(eq(student.id, id));
  if (!row || !row.active) return null;
  const profileComplete = isProfileComplete(row);
  const firstTime = firstTimeStep({ profileComplete, healthAskedAt: row.healthAskedAt });
  return {
    id: row.id,
    name: row.name,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    birthDate: row.birthDate,
    emergencyName: row.emergencyName,
    emergencyPhone: row.emergencyPhone,
    memberSince: row.memberSince,
    healthAskedAt: row.healthAskedAt,
    profileComplete,
    terminosAceptados: row.termsAcceptedAt !== null,
    firstTime,
    // Solo cuando ya terminó la primera vez (revisión del caso 6 de Fable de la 2b): si cambiaron mientras llenaba sus
    // datos, primero termina Conócete (sus acciones no se frenan) y luego la app le pide aceptarlos.
    textosPendientes: firstTime === null && row.termsAcceptedAt !== null && (await hayTextosPendientes(db, row.termsVersion)),
  };
}
