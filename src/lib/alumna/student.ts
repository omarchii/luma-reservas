import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';
import { firstTimeStep, type FirstTimeStep } from '@/lib/alumna/first-time';
import { isProfileComplete } from '@/lib/alumna/profile';

export type Alumna = {
  id: string;
  /** Su nombre de pila. Vacío mientras no complete sus datos. */
  name: string;
  lastName: string;
  email: string;
  phone: string | null;
  /** "1995-03-14" */
  birthDate: string | null;
  /** Día de Cancún en que completó sus datos. */
  memberSince: string | null;
  /** Cuándo se le pidió lo de salud; vacío si aún no. */
  healthAskedAt: Date | null;
  profileComplete: boolean;
  /** El paso de la primera vez que le falta (Tus datos, Conócete…); null si ya terminó. */
  firstTime: FirstTimeStep | null;
};

/**
 * La alumna, leída de la base. Sin fila o con la cuenta desactivada no es nadie: Better Auth deja viva la
 * sesión de una cuenta desactivada, así que se revisa aquí en cada petición.
 */
export async function loadAlumna(db: DbOrTx, id: string): Promise<Alumna | null> {
  const [row] = await db.select().from(student).where(eq(student.id, id));
  if (!row || !row.active) return null;
  return {
    id: row.id,
    name: row.name,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    birthDate: row.birthDate,
    memberSince: row.memberSince,
    healthAskedAt: row.healthAskedAt,
    profileComplete: isProfileComplete(row),
    firstTime: firstTimeStep({ profileComplete: isProfileComplete(row), healthAskedAt: row.healthAskedAt }),
  };
}
