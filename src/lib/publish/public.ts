import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import type { PhotoStorage } from '@/lib/photos/storage';
import { lastDone } from './service';
import { SITE_FORMAT, type SitePhoto, type SiteSnapshot } from './site';

export type PublicPhoto = { small: string; large: string; width: number; height: number };
/** Lo que lee la web en cada build. Cambiar su forma exige subir SITE_FORMAT y avisar a la web. */
export type PublicSite = {
  formato: typeof SITE_FORMAT;
  publicacion: { numero: number; fecha: string };
  estudio: SiteSnapshot['estudio'];
  equipo: { name: string; role: string; certification: string; bio: string; kind: string; photo: PublicPhoto | null }[];
  galeria: { slot: number; alt: string; photo: PublicPhoto | null }[];
};

/**
 * La copia de la publicación `numero` (si está publicando o lista) o, sin número, la última lista.
 * Las fotos salen con dirección completa: en local el almacén da "/fotos/…" y se le antepone `origin`.
 */
export async function publicSiteFor(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, origin: string, numero: number | null): Promise<PublicSite | null> {
  const row =
    numero === null
      ? await lastDone(db)
      : (await db.select().from(publication).where(and(eq(publication.numero, numero), inArray(publication.status, ['publicando', 'lista']))))[0];
  if (!row) return null;
  const s = row.snapshot as SiteSnapshot;
  const abs = (key: string) => new URL(storage.url(key), origin).toString();
  const photo = (p: SitePhoto | null): PublicPhoto | null => (p ? { small: abs(p.smallKey), large: abs(p.largeKey), width: p.width, height: p.height } : null);
  return {
    formato: SITE_FORMAT,
    publicacion: { numero: row.numero, fecha: (row.finishedAt ?? row.startedAt).toISOString() },
    estudio: s.estudio,
    equipo: s.equipo.map((m) => ({ name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photo: photo(m.photo) })),
    galeria: s.galeria.map((g) => ({ slot: g.slot, alt: g.alt, photo: photo(g.photo) })),
  };
}
