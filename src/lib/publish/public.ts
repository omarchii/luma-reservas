import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import { isHomeGallery } from '@/lib/gallery/slots';
import type { PhotoStorage } from '@/lib/photos/storage';
import { lastDone } from './service';
import type { TeamKind } from '@/lib/team/schemas';
import type { SettingKey } from '@/lib/settings/schemas';
import type { SITE_FORMAT, SitePhoto, SiteSnapshot } from './site';

/** Lo que sí sale en la web. Todo grupo de ajustes va en una de las dos listas (lo exige una prueba). */
export const PUBLIC_SETTING_KEYS = ['contacto', 'direccion', 'horario', 'redes', 'reservas'] as const satisfies readonly SettingKey[];
export const PRIVATE_SETTING_KEYS = [] as const satisfies readonly SettingKey[];
type PublicKey = (typeof PUBLIC_SETTING_KEYS)[number];

/** `cel`: la foto como va en el celular, en los lugares donde ahí tiene otra forma. La web que no lo conoce lo ignora. */
export type PublicPhoto = { small: string; large: string; width: number; height: number; cel?: { src: string; width: number; height: number } };
/** Lo que lee la web en cada build. Cambiar su forma exige subir SITE_FORMAT y avisar a la web. */
export type PublicSite = {
  formato: typeof SITE_FORMAT;
  publicacion: { numero: number; fecha: string };
  estudio: Pick<SiteSnapshot['estudio'], PublicKey>;
  equipo: { name: string; role: string; certification: string; bio: string; kind: TeamKind; photo: PublicPhoto | null }[];
  /** Siempre las 3 de la galería de Inicio. */
  galeria: { slot: number; alt: string; photo: PublicPhoto | null }[];
  /** Los demás lugares con foto. Sin foto, la web pone la suya. */
  fotos: { slot: number; alt: string; photo: PublicPhoto | null }[];
};

/**
 * La copia de la publicación `numero` (si está publicando o lista) o, sin número, la última lista.
 * Las fotos salen con dirección completa: en local el almacén da "/fotos/…" y se le antepone `origin`.
 */
export async function publicSiteFor(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, origin: string, numero: number | null): Promise<PublicSite | null> {
  const done = await lastDone(db);
  let row = done;
  if (numero !== null) {
    // Solo la que está publicando o la última lista; una lista vieja, una fallida o una inexistente no salen.
    const [found] = await db.select().from(publication).where(eq(publication.numero, numero));
    row = found && (found.status === 'publicando' || (found.status === 'lista' && found.numero === done?.numero)) ? found : undefined;
  }
  if (!row) return null;
  const s = row.snapshot as SiteSnapshot;
  const abs = (key: string) => new URL(storage.url(key), origin).toString();
  const photo = (p: SitePhoto | null): PublicPhoto | null => (p
    ? { small: abs(p.smallKey), large: abs(p.largeKey), width: p.width, height: p.height, ...(p.mobile && { cel: { src: abs(p.mobile.key), width: p.mobile.width, height: p.mobile.height } }) }
    : null);
  const slots = (home: boolean) => s.galeria.filter((g) => isHomeGallery(g.slot) === home).map((g) => ({ slot: g.slot, alt: g.alt, photo: photo(g.photo) }));
  return {
    formato: s.formato,
    publicacion: { numero: row.numero, fecha: (row.finishedAt ?? row.startedAt).toISOString() },
    estudio: Object.fromEntries(PUBLIC_SETTING_KEYS.map((k) => [k, s.estudio[k]])) as PublicSite['estudio'],
    equipo: s.equipo.map((m) => ({ name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photo: photo(m.photo) })),
    galeria: slots(true),
    fotos: slots(false),
  };
}
