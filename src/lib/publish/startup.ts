import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import { buildPublicSite } from './site';

/** Dos `db:seed` a la vez (dos despliegues seguidos) no deben crear dos publicaciones de arranque. Llamar al inicio de la transacción. */
async function lockStartup(db: DbOrTx) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('luma:publicacion.arranque'))`);
}

/**
 * Si todavía no hay ninguna publicación, crea la de arranque (lista, del sistema) con lo que hay guardado.
 * Lo sembrado es lo que hoy muestra la web, así que no cuenta como cambio.
 */
export async function ensureStartupPublication(db: DbOrTx): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockStartup(tx);
    const [any] = await tx.select({ numero: publication.numero }).from(publication).limit(1);
    if (any) return false;
    await tx.insert(publication).values({ status: 'lista', snapshot: await buildPublicSite(tx), finishedAt: new Date() });
    return true;
  });
}

/**
 * Mientras ninguna persona haya publicado con éxito, pone al día la publicación de arranque con lo guardado.
 * La usan el script que trae las fotos de la web y la preparación de las pruebas en navegador. Una publicación
 * de la dueña que falló no cuenta: la página sigue mostrando la de arranque.
 */
export async function refreshStartupPublication(db: DbOrTx): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockStartup(tx);
    // Una publicación de persona lista o en curso: no se reescribe la de arranque.
    const [byPerson] = await tx
      .select({ numero: publication.numero })
      .from(publication)
      .where(and(isNotNull(publication.requestedBy), inArray(publication.status, ['lista', 'publicando'])))
      .limit(1);
    if (byPerson) return false;
    const [startup] = await tx
      .select({ numero: publication.numero })
      .from(publication)
      .where(and(eq(publication.status, 'lista'), isNull(publication.requestedBy)))
      .orderBy(asc(publication.numero))
      .limit(1);
    if (!startup) return false;
    await tx.update(publication).set({ snapshot: await buildPublicSite(tx) }).where(eq(publication.numero, startup.numero));
    return true;
  });
}
