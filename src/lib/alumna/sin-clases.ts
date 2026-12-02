import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';

/** Su último paquete (el que vence al último), para el aviso de «sin clases». */
export type LastPackage = { name: string; classes: number | null; /** Las que usó. */ used: number; expired: boolean };

export async function lastPackage(db: DbOrTx, studentId: string, now: Date): Promise<LastPackage | null> {
  const pkgs = await loadPackages(db, studentId);
  if (pkgs.length === 0) return null;
  const [p] = [...pkgs].sort((a, b) => b.expiresOn.localeCompare(a.expiresOn));
  const [row] = await db.select({ name: studentPackage.name }).from(studentPackage).where(eq(studentPackage.id, p.id));
  // Vencido como en el saldo: `expiresOn < hoy` (el día que vence todavía cuenta).
  return { name: row.name, classes: p.classes, used: p.classes === null ? 0 : Math.max(0, p.classes - p.balance), expired: p.expiresOn < studioDate(now) };
}

const TAIL = ' Cuando quieras compras más y apartas tu lugar.';

/** El texto del aviso en celular («Tu paquete de 8 clases se terminó. Cuando quieras…»). */
export function noClassesLead(last: LastPackage | null): string {
  if (!last) return `Todavía no tienes clases.${TAIL}`;
  if (last.classes === null) return `Tu Ilimitado se terminó.${TAIL}`;
  const sobran = last.used < last.classes;
  if (last.classes === 1) return `${sobran ? 'Tu clase venció.' : 'Ya tomaste tu clase.'}${TAIL}`;
  return `Tu paquete de ${last.classes} clases ${sobran ? 'venció' : 'se terminó'}.${TAIL}`;
}

/** Las palomitas del aviso en computadora («8 de 8 clases tomadas»), o null para enseñar el aro en cero. */
export function palomitas(last: LastPackage | null): { total: number; tomadas: number } | null {
  if (!last || last.classes === null || last.classes < 2 || last.classes > 16) return null;
  return { total: last.classes, tomadas: last.used };
}
