import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { student } from '@/db/schema';

/** El contacto de emergencia de una alumna de prueba: vive en `student` desde la 0028 (primera crítica de la alumna). */
export const ponContacto = (db: DbOrTx, studentId: string, emergencyName: string, emergencyPhone: string) =>
  db.update(student).set({ emergencyName, emergencyPhone }).where(eq(student.id, studentId));
