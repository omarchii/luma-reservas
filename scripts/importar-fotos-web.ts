import './_env';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq, isNull } from 'drizzle-orm';

/**
 * Sube las fotos que hoy usa la web a las fichas del equipo y a la galería que todavía no tienen foto.
 * Uso: pnpm fotos:importar ../web
 */
async function main() {
  const webDir = process.argv[2];
  if (!webDir) throw new Error('Falta la carpeta de la web. Ejemplo: pnpm fotos:importar ../web');
  const images = path.resolve(webDir, 'public', 'images');

  const { closeDb, db } = await import('../src/db');
  const { gallerySlot, teamMember } = await import('../src/db/schema');
  const { SEED_GALLERY, SEED_TEAM } = await import('../src/lib/content/seed-data');
  const { storePhoto } = await import('../src/lib/photos/service');
  const { getPhotoStorage } = await import('../src/lib/photos/storage');
  const { GALLERY_SLOTS } = await import('../src/lib/gallery/service');
  const storage = getPhotoStorage();

  try {
    const sinFoto = await db.select().from(teamMember).where(isNull(teamMember.photoId));
    for (const m of sinFoto) {
      const seed = SEED_TEAM.find((t) => t.name === m.name);
      if (!seed) continue;
      const p = await storePhoto(db, storage, await readFile(path.join(images, seed.photoFile)), 'equipo', 'center', null);
      await db.update(teamMember).set({ photoId: p.id, version: m.version + 1, updatedAt: new Date() }).where(eq(teamMember.id, m.id));
      console.log(`Foto de ${m.name} lista.`);
    }

    const slots = await db.select().from(gallerySlot);
    for (const g of SEED_GALLERY) {
      const current = slots.find((s) => s.slot === g.slot);
      if (current?.photoId) continue;
      const { purpose } = GALLERY_SLOTS.find((s) => s.slot === g.slot)!;
      const p = await storePhoto(db, storage, await readFile(path.join(images, g.photoFile)), purpose, 'center', null);
      if (current) {
        // El espacio existe pero se quedó sin foto: se le pone la de la web sin tocar su descripción.
        await db.update(gallerySlot).set({ photoId: p.id, version: current.version + 1, updatedAt: new Date() }).where(eq(gallerySlot.slot, g.slot));
      } else {
        await db.insert(gallerySlot).values({ slot: g.slot, photoId: p.id, alt: g.alt });
      }
      console.log(`Foto ${g.slot} de la galería lista.`);
    }
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
