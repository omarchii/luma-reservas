import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { photo } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Actor } from '@/lib/permissions/service';
import { isUuid } from '@/lib/validation';
import { BAD_CROP, processPhoto, type Crop, type PhotoShape } from './process';
import type { PhotoStorage } from './storage';

/** Para qué se sube una foto: define su forma y quién puede subirla. */
export const PHOTO_PURPOSES = {
  equipo: { shape: 'retrato', anyOf: ['equipo.editar', 'perfil.proponer'] },
  galeria_vertical: { shape: 'retrato', anyOf: ['galeria.editar'] },
  galeria_cuadrada: { shape: 'cuadrada', anyOf: ['galeria.editar'] },
} as const satisfies Record<string, { shape: PhotoShape; anyOf: readonly PermissionKey[] }>;
export type PhotoPurpose = keyof typeof PHOTO_PURPOSES;

const cropSchema = z.object({ x: z.number().finite(), y: z.number().finite(), width: z.number().finite().positive(), height: z.number().finite().positive() });

export type PhotoView = { id: string; small: string; large: string; width: number; height: number };

/** Procesa y guarda una foto, sin revisar permisos (lo usan uploadPhoto y los scripts de carga). La forma sale de `purpose`. */
export async function storePhoto(db: DbOrTx, storage: PhotoStorage, data: Buffer, purpose: PhotoPurpose, crop: Crop | 'center', actorId: string | null): Promise<PhotoView> {
  const out = await processPhoto(data, PHOTO_PURPOSES[purpose].shape, crop);
  const id = randomUUID();
  const smallKey = `${id}-sm.webp`;
  const largeKey = `${id}-lg.webp`;
  await storage.put(largeKey, out.large, 'image/webp');
  await storage.put(smallKey, out.small, 'image/webp');
  await db.insert(photo).values({ id, smallKey, largeKey, width: out.width, height: out.height, purpose, createdBy: actorId });
  return { id, small: storage.url(smallKey), large: storage.url(largeKey), width: out.width, height: out.height };
}

export async function uploadPhoto(db: DbOrTx, actor: Actor, storage: PhotoStorage, input: { data: Buffer; purpose: string; crop: unknown }) {
  if (!Object.hasOwn(PHOTO_PURPOSES, input.purpose)) throw new UserFacingError('Revisa los datos.');
  const purposeKey = input.purpose as PhotoPurpose;
  const purpose = PHOTO_PURPOSES[purposeKey];
  if (!purpose.anyOf.some((k) => actor.permissions.has(k))) {
    throw new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a una dueña.');
  }
  let crop: Crop | 'center';
  if (input.crop === 'center') crop = 'center';
  else {
    const parsed = cropSchema.safeParse(input.crop);
    if (!parsed.success) throw new UserFacingError(BAD_CROP);
    crop = parsed.data;
  }
  const view = await storePhoto(db, storage, input.data, purposeKey, crop, actor.id);
  return { id: view.id, url: view.small, large: view.large };
}

/** Direcciones de varias fotos a la vez. */
export async function photoViews(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, ids: (string | null | undefined)[]): Promise<Map<string, PhotoView>> {
  const wanted = [...new Set(ids.filter((v): v is string => !!v && isUuid(v)))];
  if (wanted.length === 0) return new Map();
  const rows = await db.select().from(photo).where(inArray(photo.id, wanted));
  return new Map(rows.map((r) => [r.id, { id: r.id, small: storage.url(r.smallKey), large: storage.url(r.largeKey), width: r.width, height: r.height }]));
}

const PHOTO_GONE = 'Esa foto ya no está. Súbela de nuevo.';
const PHOTO_WRONG_PLACE = 'Esa foto no es para este espacio. Súbela de nuevo desde aquí.';

/** Revisa que la foto exista y, si se pide, que se haya subido para ese uso (forma y espacio correctos). */
export async function assertPhotoExists(db: DbOrTx, id: string | null, expectedPurpose?: PhotoPurpose) {
  if (!id) return;
  if (!isUuid(id)) throw new UserFacingError(PHOTO_GONE, 'photoId');
  const rows = await db.select({ id: photo.id, purpose: photo.purpose }).from(photo).where(inArray(photo.id, [id]));
  if (rows.length === 0) throw new UserFacingError(PHOTO_GONE, 'photoId');
  if (expectedPurpose && rows[0].purpose !== expectedPurpose) throw new UserFacingError(PHOTO_WRONG_PLACE, 'photoId');
}
