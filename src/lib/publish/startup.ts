import { count, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import { buildPublicSite } from './site';

/**
 * Si todavía no hay ninguna publicación, crea la de arranque (número 1, lista) con lo que hay guardado.
 * Se corre al sembrar: lo sembrado es lo que hoy muestra la web, así que no cuenta como cambio.
 */
export async function ensureStartupPublication(db: DbOrTx): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(publication);
  if (n > 0) return false;
  await db.insert(publication).values({ status: 'lista', snapshot: await buildPublicSite(db), finishedAt: new Date() });
  return true;
}

/**
 * Mientras la única publicación sea la de arranque, la pone al día con lo guardado.
 * Lo usan el script que trae las fotos de la web y la preparación de las pruebas en navegador.
 */
export async function refreshStartupPublication(db: DbOrTx): Promise<boolean> {
  const rows = await db.select({ numero: publication.numero, requestedBy: publication.requestedBy, status: publication.status }).from(publication).limit(2);
  if (rows.length !== 1 || rows[0].requestedBy !== null || rows[0].status !== 'lista') return false;
  await db.update(publication).set({ snapshot: await buildPublicSite(db) }).where(eq(publication.numero, rows[0].numero));
  return true;
}
