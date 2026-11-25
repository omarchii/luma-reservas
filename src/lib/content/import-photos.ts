import { and, eq, isNull } from 'drizzle-orm';
import type { Db } from '@/db';
import { gallerySlot, teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { gallerySlotOf, isHomeGallery, placeName } from '@/lib/gallery/slots';
import { storePhoto } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { addPlaceToPublished, refreshStartupPublication } from '@/lib/publish/startup';
import { SEED_GALLERY, SEED_TEAM } from './seed-data';

/** Otra persona cambió la ficha o el espacio mientras se subía la foto: se deshace y se salta. */
class Skip extends Error {}

/**
 * Pone las fotos que hoy usa la web, solo la primera vez: en fichas recién cargadas (versión 1, sin foto)
 * y en espacios de la galería sin foto. Nunca deshace una foto que la dueña quitó a propósito.
 * `readImage` recibe la ruta dentro de `web/public/images/`. Devuelve lo que hizo, una línea por foto.
 */
export async function importWebPhotos(db: Db, storage: PhotoStorage, readImage: (file: string) => Promise<Buffer>): Promise<string[]> {
  const done: string[] = [];

  const fichas = await db
    .select()
    .from(teamMember)
    .where(and(isNull(teamMember.photoId), eq(teamMember.version, 1)));
  for (const m of fichas) {
    const seed = SEED_TEAM.find((t) => t.name === m.name);
    if (!seed) continue;
    const data = await readImage(seed.photoFile);
    try {
      await db.transaction(async (tx) => {
        const p = await storePhoto(tx, storage, data, 'equipo', 'center', null);
        const updated = await tx
          .update(teamMember)
          .set({ photoId: p.id, version: m.version + 1, updatedAt: new Date() })
          .where(and(eq(teamMember.id, m.id), eq(teamMember.version, m.version), isNull(teamMember.photoId)))
          .returning({ id: teamMember.id });
        if (updated.length === 0) throw new Skip();
        await logAudit(tx, { actorId: null, action: 'contenido.importar_foto', entity: 'equipo', entityId: m.id, summary: `Trajo la foto de ${m.name} desde la web` });
      });
      done.push(`Foto de ${m.name} lista.`);
    } catch (error) {
      if (!(error instanceof Skip)) throw error;
    }
  }

  for (const g of SEED_GALLERY) {
    const def = gallerySlotOf(g.slot)!;
    const [existing] = await db.select().from(gallerySlot).where(eq(gallerySlot.slot, g.slot));
    if (existing?.photoId) continue;
    const data = await readImage(g.photoFile);
    try {
      await db.transaction(async (tx) => {
        const [current] = await tx.select().from(gallerySlot).where(eq(gallerySlot.slot, g.slot)).for('update');
        if (current?.photoId) throw new Skip();
        const p = await storePhoto(tx, storage, data, def.purpose, 'center', null);
        if (current) {
          // El espacio existe pero se quedó sin foto: se le pone la de la web sin tocar su descripción.
          await tx.update(gallerySlot).set({ photoId: p.id, version: current.version + 1, updatedAt: new Date() }).where(eq(gallerySlot.slot, g.slot));
        } else {
          const inserted = await tx
            .insert(gallerySlot)
            .values({ slot: g.slot, photoId: p.id, alt: g.alt })
            .onConflictDoNothing({ target: gallerySlot.slot })
            .returning({ slot: gallerySlot.slot });
          if (inserted.length === 0) throw new Skip();
        }
        // La página ya muestra esta foto en ese lugar: entra a lo publicado, para que no salga como cambio por publicar.
        if (!isHomeGallery(g.slot)) await addPlaceToPublished(tx, g.slot);
        await logAudit(tx, {
          actorId: null,
          action: 'contenido.importar_foto',
          entity: 'galeria',
          entityId: String(g.slot),
          summary: `Trajo la foto ${placeName(g.slot)} desde la web`,
        });
      });
      done.push(`Foto ${placeName(g.slot)} lista.`);
    } catch (error) {
      if (!(error instanceof Skip)) throw error;
    }
  }
  // Las fotos vienen de la web: si nadie ha publicado todavía, no cuentan como cambios.
  if (done.length > 0) await refreshStartupPublication(db);
  return done;
}
