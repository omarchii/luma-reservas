import { asc, desc, eq } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { gallerySlot, photo, publication } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { gallerySlotOf, placeName } from '@/lib/gallery/slots';
import { centerCrop, type Crop } from '@/lib/photos/frame';
import { imageSize } from '@/lib/photos/process';
import { storePhoto } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { buildPublicSite, type SiteSnapshot } from '@/lib/publish/site';
import { SEED_GALLERY } from './seed-data';

/** Otra persona cambió la foto mientras se hacía: se deshace y se salta. */
class Skip extends Error {}

/** Si lo publicado en ese lugar era la foto `from`, pasa a la de ahora: es la misma, entera. */
async function replacePublished(tx: DbOrTx, slot: number, from: string) {
  const [done] = await tx.select().from(publication).where(eq(publication.status, 'lista')).orderBy(desc(publication.numero)).limit(1).for('update');
  const snapshot = done?.snapshot as SiteSnapshot | undefined;
  if (!snapshot?.galeria?.some((g) => g.slot === slot && g.photo?.id === from)) return;
  const now = (await buildPublicSite(tx)).galeria.find((g) => g.slot === slot)!;
  await tx
    .update(publication)
    .set({ snapshot: { ...snapshot, galeria: snapshot.galeria.map((g) => (g.slot === slot ? { ...g, photo: now.photo } : g)) } })
    .where(eq(publication.numero, done.numero));
}

/**
 * Una sola vez: cambia las fotos recortadas de los lugares de la página (las de antes de 0015) por la foto entera, desde su
 * original o, si no la guardó y es la que venía con la web, desde la web (`readImage`, como importWebPhotos).
 * Lo que se veía en el marco se respeta si sigue teniendo su forma; si no, va al centro. Lo publicado se pone al día solo
 * donde ya estaba esa foto. Devuelve lo que hizo, una línea por foto.
 */
export async function makeWholePhotos(db: Db, storage: PhotoStorage, readImage: (file: string) => Promise<Buffer>): Promise<string[]> {
  const out: string[] = [];
  const rows = await db
    .select({ slot: gallerySlot.slot, version: gallerySlot.version, photo })
    .from(gallerySlot)
    .innerJoin(photo, eq(photo.id, gallerySlot.photoId))
    .orderBy(asc(gallerySlot.slot));
  for (const row of rows) {
    const def = gallerySlotOf(row.slot);
    if (!def || row.photo.focus) continue;
    const seed = SEED_GALLERY.find((g) => g.slot === row.slot);
    const own = row.photo.originalKey ? await storage.get(row.photo.originalKey) : null;
    if (!own && (row.photo.createdBy || !seed)) {
      out.push(`${placeName(row.slot)}: se queda como está (no guardó su original).`);
      continue;
    }
    const data = own ?? (await readImage(seed!.photoFile));
    const size = await imageSize(data);
    const c = own ? row.photo.crop : null;
    const fits = c && Math.abs(c.width / c.height - def.aspect) / def.aspect <= 0.03;
    const crop: Crop = fits ? c : centerCrop(size.width, size.height, def.aspect);
    try {
      await db.transaction(async (tx) => {
        const [current] = await tx.select().from(gallerySlot).where(eq(gallerySlot.slot, row.slot)).for('update');
        if (current?.photoId !== row.photo.id) throw new Skip();
        const p = await storePhoto(tx, storage, data, def.purpose, crop, row.photo.createdBy);
        await tx.update(gallerySlot).set({ photoId: p.id, version: current.version + 1, updatedAt: new Date() }).where(eq(gallerySlot.slot, row.slot));
        await replacePublished(tx, row.slot, row.photo.id);
        await logAudit(tx, { actorId: null, action: 'contenido.foto_entera', entity: 'galeria', entityId: String(row.slot), summary: `Puso entera la foto ${placeName(row.slot)}` });
      });
      out.push(`${placeName(row.slot)}: entera, desde ${own ? 'su original' : 'la web'}.`);
    } catch (error) {
      if (!(error instanceof Skip)) throw error;
    }
  }
  return out;
}
