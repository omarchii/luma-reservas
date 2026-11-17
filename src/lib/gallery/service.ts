import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { gallerySlot } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { limitedText } from '@/lib/content/schemas';
import { SEED_GALLERY } from '@/lib/content/seed-data';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoShape } from '@/lib/photos/process';
import { assertPhotoExists, photoViews, type PhotoPurpose, type PhotoView } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';

export const GALLERY_SLOTS = [
  { slot: 1, shape: 'retrato', purpose: 'galeria_vertical', label: 'Foto grande de la izquierda' },
  { slot: 2, shape: 'cuadrada', purpose: 'galeria_cuadrada', label: 'Foto de arriba a la derecha' },
  { slot: 3, shape: 'cuadrada', purpose: 'galeria_cuadrada', label: 'Foto de abajo a la derecha' },
] as const satisfies readonly { slot: number; shape: PhotoShape; purpose: PhotoPurpose; label: string }[];

export type GallerySlotView = {
  slot: number;
  label: string;
  shape: PhotoShape;
  purpose: PhotoPurpose;
  photo: PhotoView | null;
  photoId: string | null;
  alt: string;
  version: number | null;
};

const slotInput = z.object({
  // z.guid y en minúsculas, como en el equipo: cualquier uuid que Postgres acepte, y la misma foto
  // escrita en mayúsculas no cuenta como cambio.
  photoId: z.guid({ error: 'Elige una foto.' }).transform((v) => v.toLowerCase()),
  alt: limitedText('alt', { label: 'La descripción' }),
});

export async function listGallery(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>): Promise<GallerySlotView[]> {
  const rows = await db.select().from(gallerySlot);
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  return GALLERY_SLOTS.map((s) => {
    const row = rows.find((r) => r.slot === s.slot);
    return {
      ...s,
      photoId: row?.photoId ?? null,
      photo: row?.photoId ? (photos.get(row.photoId) ?? null) : null,
      // Sin fila todavía, el texto que hoy tiene la web, para que la dueña lo vea prellenado.
      alt: row?.alt ?? SEED_GALLERY.find((g) => g.slot === s.slot)?.alt ?? '',
      version: row?.version ?? null,
    };
  });
}

type SlotRow = typeof gallerySlot.$inferSelect;
type SlotInput = z.output<typeof slotInput>;

function changedLabels(current: SlotRow | null | undefined, input: SlotInput): string[] {
  return [input.photoId !== (current?.photoId ?? null) && 'la foto', input.alt !== (current?.alt ?? '') && 'la descripción'].filter((v): v is string => !!v);
}

export type GallerySlotSaved = { version: number; missingAlt: boolean; value: { photoId: string; alt: string } };

export async function saveGallerySlot(db: Db, actor: Actor, slot: number, raw: unknown, opts: { expectedVersion: number | null; force?: boolean }): Promise<GallerySlotSaved> {
  assertCan(actor, 'galeria.editar');
  const def = GALLERY_SLOTS.find((s) => s.slot === slot);
  if (!def) throw new UserFacingError('Revisa los datos.');
  const input = parseInput(slotInput, raw);
  const missingAlt = input.alt === '';

  return db.transaction(async (tx) => {
    // A propósito no se puede dejar un espacio vacío: la web siempre muestra las 3 fotos, así que solo se cambia.
    let [current] = await tx.select().from(gallerySlot).where(eq(gallerySlot.slot, slot)).for('update');
    // Si lo enviado es igual a lo guardado no hay nada que hacer, aunque la pestaña tenga una versión vieja.
    if (current && changedLabels(current, input).length === 0) return { version: current.version, missingAlt, value: input };
    if (!opts.force && (current?.version ?? null) !== opts.expectedVersion) throw new ConflictError();
    if (input.photoId !== current?.photoId) await assertPhotoExists(tx, input.photoId, def.purpose);

    let version = 1;
    if (!current) {
      // Si otra persona creó el espacio en este momento: sin `force` es un conflicto; con `force` se actualiza.
      const [inserted] = await tx
        .insert(gallerySlot)
        .values({ slot, ...input, version, updatedBy: actor.id })
        .onConflictDoNothing({ target: gallerySlot.slot })
        .returning();
      if (!inserted) {
        if (!opts.force) throw new ConflictError();
        [current] = await tx.select().from(gallerySlot).where(eq(gallerySlot.slot, slot)).for('update');
        if (!current) throw new ConflictError();
      }
    }
    const changes = changedLabels(current, input);
    if (current) {
      // Solo se llega aquí sin cambios por el camino de `force`, si otra persona guardó lo mismo al mismo tiempo.
      if (changes.length === 0) return { version: current.version, missingAlt, value: input };
      version = current.version + 1;
      await tx.update(gallerySlot).set({ ...input, version, updatedBy: actor.id, updatedAt: new Date() }).where(eq(gallerySlot.slot, slot));
    }
    await logAudit(tx, {
      actorId: actor.id,
      action: 'galeria.guardar',
      entity: 'galeria',
      entityId: String(slot),
      summary: `Cambió ${joinEs(changes)} de la galería (${def.label.toLowerCase()})`,
    });
    // Lo guardado ya limpio (sin espacios de más, la foto en minúsculas), para que la pantalla muestre eso.
    return { version, missingAlt, value: input };
  });
}
