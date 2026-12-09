import { and, desc, eq, lt } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication, user } from '@/db/schema';
import { shownName } from '@/lib/audit';
import { diffSite } from './diff';
import type { SiteSnapshot } from './site';

/** ¿Se puede comparar? Las copias de las pruebas viejas (`{}`) no traen equipo ni galería y `diffSite` se rompería. */
const esCopia = (s: unknown): s is SiteSnapshot => !!s && Array.isArray((s as SiteSnapshot).equipo) && Array.isArray((s as SiteSnapshot).galeria);

/**
 * «· N cambios» de cada publicación (dibujo, p5-linea.js:211-216), contado al leer y sin columna nueva: su copia contra la
 * de la publicación lista anterior. `filas`, de la más nueva a la más vieja; `base`, la copia lista de antes de la más vieja.
 * Una que falló cuenta lo que intentó publicar y no mueve la base. El arranque, o sin copia que comparar, da null
 * (la pantalla no pone número). Cuenta también lo que cambió Soporte: es lo que de verdad salió.
 */
export function contarCambios(filas: { numero: number; status: string; snapshot: unknown; startup: boolean }[], base: unknown): Map<number, number | null> {
  const out = new Map<number, number | null>();
  let antes = base;
  for (const f of [...filas].reverse()) {
    out.set(f.numero, f.startup || !esCopia(antes) || !esCopia(f.snapshot) ? null : diffSite(antes, f.snapshot).length);
    if (f.status === 'lista') antes = f.snapshot;
  }
  return out;
}

export async function listPublications(db: DbOrTx, limit: number) {
  const rows = await db
    .select({
      numero: publication.numero,
      status: publication.status,
      startedAt: publication.startedAt,
      finishedAt: publication.finishedAt,
      byName: shownName,
      requestedBy: publication.requestedBy,
      snapshot: publication.snapshot,
    })
    .from(publication)
    .leftJoin(user, eq(user.id, publication.requestedBy))
    .orderBy(desc(publication.numero))
    .limit(limit);
  // El arranque no lo pidió nadie. Una publicación de Soporte sí, pero su nombre no se muestra.
  const filas = rows.map(({ requestedBy, ...r }) => ({ ...r, byName: r.byName ?? null, startup: requestedBy === null }));
  // La más vieja de la lista se compara con la lista de antes de ella (una consulta más; son pocas copias y solo al abrir Publicar).
  const vieja = filas.at(-1)?.numero;
  const [antes] =
    vieja === undefined
      ? []
      : await db
          .select({ snapshot: publication.snapshot })
          .from(publication)
          .where(and(eq(publication.status, 'lista'), lt(publication.numero, vieja)))
          .orderBy(desc(publication.numero))
          .limit(1);
  const cambios = contarCambios(filas, antes?.snapshot ?? null);
  // La copia no sale de aquí: es grande y la pantalla solo necesita el número.
  return filas.map(({ numero, status, startedAt, finishedAt, byName, startup }) => ({ numero, status, startedAt, finishedAt, byName, startup, cambios: cambios.get(numero) ?? null }));
}
