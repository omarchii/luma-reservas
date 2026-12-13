import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { packageType } from '@/db/schema';

/**
 * Lo que una hoja de venta enseña de un paquete (`vio`, obligatorio desde el plan de Ajustes C4): sus clases y su
 * vigencia de hoy. Si el paquete no existe, lanza: una prueba no debe vender en silencio algo que no preparó. Las de «Ese paquete ya no se vende.» pasan un `vio` literal.
 */
export async function vioDe(db: DbOrTx, typeKey: string): Promise<{ clases: number | null; vigenciaDias: number }> {
  const [t] = await db.select({ clases: packageType.classes, vigenciaDias: packageType.validityDays }).from(packageType).where(eq(packageType.key, typeKey));
  if (!t) throw new Error(`vioDe: no existe el paquete «${typeKey}»`);
  return t;
}
