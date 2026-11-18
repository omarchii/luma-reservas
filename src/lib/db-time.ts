import { sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';

/**
 * La hora de Postgres. Plazos y marcas usan solo este reloj, no el del servidor de la app.
 * Se pide en milisegundos (float8): con `db.execute`, PGlite entrega `now()` como texto
 * ("2026-11-18 18:44:34.965+00") y node-postgres como Date; el número llega igual en los dos.
 */
export async function dbNow(db: DbOrTx): Promise<Date> {
  const r = await db.execute(sql`select (extract(epoch from now()) * 1000)::float8 as ms`);
  return new Date(Number((r.rows[0] as { ms: number | string }).ms));
}
