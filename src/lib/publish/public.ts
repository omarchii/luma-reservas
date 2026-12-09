import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import { studioDate } from '@/lib/booking/time';
import { isHomeGallery } from '@/lib/gallery/slots';
import { SMALL_PLACE } from '@/lib/photos/process';
import type { PhotoStorage } from '@/lib/photos/storage';
import { lastDone } from './service';
import type { TeamKind } from '@/lib/team/schemas';
import type { SettingKey } from '@/lib/settings/schemas';
import type { SITE_FORMAT, SitePhoto, SiteSnapshot } from './site';
import { clasesDeLaWeb, enLaPagina, paquetesDeLaWeb, textosDeLaWeb, type ClaseWeb, type PaqueteWeb, type TextosWeb } from './al-momento';

/** Lo que sí sale en la web. Todo grupo de ajustes va en una de las dos listas (lo exige una prueba). */
export const PUBLIC_SETTING_KEYS = ['contacto', 'direccion', 'horario', 'redes', 'reservas'] as const satisfies readonly SettingKey[];
export const PRIVATE_SETTING_KEYS = [] as const satisfies readonly SettingKey[];
type PublicKey = (typeof PUBLIC_SETTING_KEYS)[number];

/** `foco`: en las fotos que van enteras, qué parte queda a la vista (en %). `smallWidth`: el ancho de su versión chica. */
export type PublicPhoto = { small: string; large: string; width: number; height: number; smallWidth?: number; foco?: { x: number; y: number } };
/**
 * Lo que lee la web en cada build. Sumar un campo que la web de antes ignora (como `fotos`, `clases`, `paquetes` y
 * `textos`; la revisión de la web, `sistema-check.mjs`, solo mira los que conoce) no la rompe; cambiar o quitar uno exige
 * subir SITE_FORMAT y avisar a la web.
 */
export type PublicSite = {
  formato: typeof SITE_FORMAT;
  publicacion: { numero: number; fecha: string };
  estudio: Pick<SiteSnapshot['estudio'], PublicKey>;
  equipo: { name: string; role: string; certification: string; bio: string; kind: TeamKind; photo: PublicPhoto | null }[];
  /** Siempre las 3 de la galería de Inicio. */
  galeria: { slot: number; alt: string; photo: PublicPhoto | null }[];
  /** Los demás lugares con foto. Sin foto, la web pone la suya. */
  fotos: { slot: number; alt: string; photo: PublicPhoto | null }[];
  /** Al momento, fuera de la foto: el horario de siempre de los próximos 7 días (como en la app de la alumna). */
  clases: ClaseWeb[];
  /** Al momento, fuera de la foto: los paquetes a la venta. */
  paquetes: PaqueteWeb[];
  /** Al momento, fuera de la foto: Términos y Privacidad (sin el permiso de salud). */
  textos: TextosWeb;
};

/**
 * La copia de la publicación `numero` (si está publicando o lista) o, sin número, la última lista; con `clases`,
 * `paquetes` y `textos` leídos al momento (`now`: para saber qué horario viene desde hoy en Cancún).
 * Las fotos salen con dirección completa: en local el almacén da "/fotos/…" y se le antepone `origin`.
 * Si falla una de las tres lecturas al momento, falla todo (500) y con él el build, también el de «Publicar»: a propósito,
 * mejor que la web se quede como estaba a que salga a medias.
 */
export async function publicSiteFor(
  db: DbOrTx,
  storage: Pick<PhotoStorage, 'url'>,
  origin: string,
  numero: number | null,
  now: Date = new Date(),
): Promise<PublicSite | null> {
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
    ? { small: abs(p.smallKey), large: abs(p.largeKey), width: p.width, height: p.height, ...(p.focus && { smallWidth: Math.round(p.width * Math.min(1, SMALL_PLACE / Math.max(p.width, p.height))), foco: p.focus }) }
    : null);
  const slots = (home: boolean) => s.galeria.filter((g) => isHomeGallery(g.slot) === home).map((g) => ({ slot: g.slot, alt: g.alt, photo: photo(g.photo) }));
  return {
    formato: s.formato,
    publicacion: { numero: row.numero, fecha: (row.finishedAt ?? row.startedAt).toISOString() },
    estudio: Object.fromEntries(PUBLIC_SETTING_KEYS.map((k) => [k, s.estudio[k]])) as PublicSite['estudio'],
    // La ficha, de la foto; si sale o no, al momento (esconder o quitar a alguien pide reconstruir la web).
    equipo: (await enLaPagina(db, s.equipo)).map((m) => ({ name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photo: photo(m.photo) })),
    galeria: slots(true),
    fotos: slots(false),
    clases: await clasesDeLaWeb(db, studioDate(now), s.equipo),
    paquetes: await paquetesDeLaWeb(db),
    textos: await textosDeLaWeb(db),
  };
}
