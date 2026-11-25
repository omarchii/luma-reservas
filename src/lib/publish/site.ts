import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { gallerySlot, photo, teamMember } from '@/db/schema';
import { SEED_GALLERY, SEED_SETTINGS } from '@/lib/content/seed-data';
import { GALLERY_SLOTS } from '@/lib/gallery/service';
import { SETTING_KEYS, SETTING_SCHEMAS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { readAllSettings } from '@/lib/settings/service';
import type { TeamKind } from '@/lib/team/schemas';

/** Versión del formato de la copia y de la puerta pública. Si cambia, la web tiene que entender el nuevo. */
export const SITE_FORMAT = 1;

/** La foto se guarda por su clave en el almacén, no por su dirección: la dirección depende de dónde corre el sistema. */
export type SitePhoto = { id: string; smallKey: string; largeKey: string; width: number; height: number; mobile?: { key: string; width: number; height: number } };
export type SiteMember = { id: string; name: string; role: string; certification: string; bio: string; kind: TeamKind; photo: SitePhoto | null };
export type SiteGallerySlot = { slot: number; alt: string; photo: SitePhoto | null };
export type SiteSnapshot = {
  formato: typeof SITE_FORMAT;
  estudio: { [K in SettingKey]: SettingValue<K> };
  equipo: SiteMember[];
  galeria: SiteGallerySlot[];
};

export function toSitePhoto(p: typeof photo.$inferSelect): SitePhoto {
  const base = { id: p.id, smallKey: p.smallKey, largeKey: p.largeKey, width: p.width, height: p.height };
  return p.mobile ? { ...base, mobile: { key: p.mobile.key, width: p.mobile.width, height: p.mobile.height } } : base;
}

/**
 * Todo lo que sale en la página, tal como está guardado ahora. Solo lo público: nada de cuentas,
 * permisos, solicitudes ni fichas ocultas. Lo usan la copia de cada publicación, la comparación y Mi perfil.
 */
export async function buildPublicSite(db: DbOrTx): Promise<SiteSnapshot> {
  const settings = await readAllSettings(db);
  // Un grupo sin fila (no debería pasar después de sembrar) sale con lo que hoy muestra la web.
  const estudio = Object.fromEntries(
    SETTING_KEYS.map((k) => [k, settings[k]?.value ?? SETTING_SCHEMAS[k].parse(SEED_SETTINGS[k])]),
  ) as SiteSnapshot['estudio'];

  // Ni las ocultas ni las quitadas del equipo.
  const members = await db.select().from(teamMember).where(and(eq(teamMember.visible, true), isNull(teamMember.removedAt))).orderBy(asc(teamMember.sortOrder), asc(teamMember.name));
  const slots = await db.select().from(gallerySlot);
  const ids = [...members.map((m) => m.photoId), ...slots.map((s) => s.photoId)].filter((v): v is string => !!v);
  const rows = ids.length ? await db.select().from(photo).where(inArray(photo.id, [...new Set(ids)])) : [];
  const photos = new Map(rows.map((p) => [p.id, toSitePhoto(p)]));
  const photoOf = (id: string | null) => (id ? (photos.get(id) ?? null) : null);

  return {
    formato: SITE_FORMAT,
    estudio,
    equipo: members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      certification: m.certification,
      bio: m.bio,
      kind: m.kind as TeamKind,
      photo: photoOf(m.photoId),
    })),
    galeria: GALLERY_SLOTS.map((s) => {
      const row = slots.find((r) => r.slot === s.slot);
      return {
        slot: s.slot,
        // Igual que listGallery: sin fila todavía, el texto que hoy tiene la web.
        alt: row?.alt ?? SEED_GALLERY.find((g) => g.slot === s.slot)?.alt ?? '',
        photo: photoOf(row?.photoId ?? null),
      };
    }),
  };
}
