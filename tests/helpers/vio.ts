import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { packageType } from '@/db/schema';

/**
 * Lo que una hoja de venta enseña de un paquete (`vio`, obligatorio desde el plan de Ajustes C4): sus clases y su
 * vigencia de hoy. Si no existe (las pruebas de «Ese paquete ya no se vende.»), uno cualquiera: la venta se frena antes.
 */
export async function vioDe(db: DbOrTx, typeKey: string): Promise<{ clases: number | null; vigenciaDias: number }> {
  const [t] = await db.select({ clases: packageType.classes, vigenciaDias: packageType.validityDays }).from(packageType).where(eq(packageType.key, typeKey));
  return t ?? { clases: 1, vigenciaDias: 30 };
}
