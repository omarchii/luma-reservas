import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { photo } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { GALLERY_SLOTS, placeOfPurpose, type PlacePurpose } from '@/lib/gallery/slots';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Actor } from '@/lib/permissions/service';
import { isUuid } from '@/lib/validation';
import { BAD_CROP, LARGE_WIDE, PHOTO_SHAPES, imageSize, processOriginal, processPhoto, scaleCrop, type Crop, type PhotoShape, type PhotoSpec } from './process';
import type { PhotoStorage } from './storage';

/**
 * Para qué se sube una foto: define su forma y quién puede subirla.
 * `anyOf: null` = cualquier cuenta activa, sin permiso especial (la foto de Mi cuenta, que solo se pone en la propia).
 * `keepOriginal: false` = no se guarda la original (esa foto no se acomoda después).
 */
const BASE_PURPOSES = {
  equipo: { shape: 'retrato', anyOf: ['equipo.editar', 'perfil.proponer'] },
  galeria_vertical: { shape: 'retrato', anyOf: ['galeria.editar'] },
  galeria_cuadrada: { shape: 'cuadrada', anyOf: ['galeria.editar'] },
  cuenta: { shape: 'cuadrada', anyOf: null, keepOriginal: false },
} as const satisfies Record<string, Purpose & { shape: PhotoShape }>;
type Purpose = { anyOf: readonly PermissionKey[] | null; keepOriginal?: false };
export type PhotoPurpose = keyof typeof BASE_PURPOSES | PlacePurpose;

/** Los de arriba y uno por cada lugar con foto de la página. Los de galería de antes ya no se suben: solo se reconocen. */
export const PHOTO_PURPOSES: Record<PhotoPurpose, Purpose> = {
  ...BASE_PURPOSES,
  ...(Object.fromEntries(GALLERY_SLOTS.map((s) => [s.purpose, { anyOf: ['galeria.editar'] }])) as unknown as Record<PlacePurpose, Purpose>),
};

/** La forma de cada uso: la de su lugar en la página, o la fija del equipo y de Mi cuenta. */
export function photoSpec(purpose: PhotoPurpose): PhotoSpec {
  const place = placeOfPurpose(purpose);
  if (place) return { aspect: place.aspect, mobile: place.mobile, minWidth: place.minWidth, ...(place.wide && { large: LARGE_WIDE }) };
  return PHOTO_SHAPES[BASE_PURPOSES[purpose as keyof typeof BASE_PURPOSES].shape];
}

/**
 * Quién puede acomodar (volver a recortar) una foto ya subida: solo quien edita el equipo o la galería.
 * Más estricto que subir: una coach con solo `perfil.proponer` sube su foto, pero no acomoda ninguna.
 */
function recropPermission(purpose: PhotoPurpose): PermissionKey | null {
  if (purpose === 'equipo') return 'equipo.editar';
  // Sin original no hay nada que acomodar: en Mi cuenta se sube otra.
  return purpose === 'cuenta' ? null : 'galeria.editar';
}

const cropSchema = z.object({ x: z.number().finite(), y: z.number().finite(), width: z.number().finite().positive(), height: z.number().finite().positive() });

/**
 * `original`: la foto entera (sin recortar) que el recortador carga para acomodarla. null en las fotos
 * de antes de 0010: esas se acomodan sobre `large`. No se publica en la web.
 * `crop`: el recorte de la foto en píxeles de `original` (null si no hay original o es de antes de 0011).
 */
export type PhotoView = { id: string; small: string; large: string; original: string | null; crop: Crop | null; width: number; height: number; mobile: MobileView | null };
/** Cómo se ve en el celular; null = la misma foto. `crop` en píxeles de `original`; `auto`: se ajustó sola. */
export type MobileView = { url: string; crop: Crop | null; auto: boolean };
type MobileRow = NonNullable<(typeof photo.$inferSelect)['mobile']>;
const mobileView = (m: MobileRow | null, storage: Pick<PhotoStorage, 'url'>): MobileView | null => (m ? { url: storage.url(m.key), crop: m.crop, auto: m.auto } : null);

const PHOTO_GONE = 'Esa foto ya no está. Súbela de nuevo.';
const NO_PERMISSION = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';

/**
 * Procesa y guarda una foto, sin revisar permisos (lo usan uploadPhoto y los scripts de carga). La forma sale de `purpose`.
 * Con `keepOriginal` (por defecto sí) guarda también la original, para poder acomodarla después.
 */
export async function storePhoto(
  db: DbOrTx,
  storage: PhotoStorage,
  data: Buffer,
  purpose: PhotoPurpose,
  crop: Crop | 'center',
  actorId: string | null,
  opts: { keepOriginal?: boolean; mobileCrop?: Crop } = {},
): Promise<PhotoView> {
  const out = await processPhoto(data, photoSpec(purpose), crop, opts.mobileCrop ?? 'auto');
  // Después de processPhoto: el archivo ya se revisó (formato, peso y píxeles).
  const original = opts.keepOriginal === false ? null : await processOriginal(data);
  // El recorte se midió sobre el archivo subido; la original guardada puede venir reducida a 4096 px.
  let savedCrop: Crop | null = null;
  let savedMobileCrop: Crop | null = null;
  if (original) {
    const size = await imageSize(original);
    savedCrop = scaleCrop(out.crop, out.source, size);
    if (out.mobile) savedMobileCrop = scaleCrop(out.mobile.crop, out.source, size);
  }
  const id = randomUUID();
  const smallKey = `${id}-sm.webp`;
  const largeKey = `${id}-lg.webp`;
  // Su propio uuid al azar: la original no se adivina cambiando `-lg` por `-or` en la url publicada.
  const originalKey = original ? `${randomUUID()}-or.webp` : null;
  const mobile: MobileRow | null = out.mobile ? { key: `${id}-cel.webp`, width: out.mobile.width, height: out.mobile.height, crop: savedMobileCrop, auto: out.mobile.auto } : null;
  const written: string[] = [];
  try {
    await storage.put(largeKey, out.large, 'image/webp');
    written.push(largeKey);
    await storage.put(smallKey, out.small, 'image/webp');
    written.push(smallKey);
    if (mobile && out.mobile) {
      await storage.put(mobile.key, out.mobile.data, 'image/webp');
      written.push(mobile.key);
    }
    if (original && originalKey) {
      await storage.put(originalKey, original, 'image/webp');
      written.push(originalKey);
    }
    await db.insert(photo).values({ id, smallKey, largeKey, originalKey, crop: savedCrop, mobile, width: out.width, height: out.height, purpose, createdBy: actorId });
  } catch (err) {
    // Sin fila, la limpieza no encontraría estos archivos: se borran aquí.
    await Promise.allSettled(written.map((k) => storage.delete(k)));
    throw err;
  }
  return { id, small: storage.url(smallKey), large: storage.url(largeKey), original: originalKey ? storage.url(originalKey) : null, crop: savedCrop, width: out.width, height: out.height, mobile: mobileView(mobile, storage) };
}

export async function uploadPhoto(db: DbOrTx, actor: Actor, storage: PhotoStorage, input: { data: Buffer; purpose: string; crop: unknown; mobileCrop?: unknown }) {
  if (!Object.hasOwn(PHOTO_PURPOSES, input.purpose)) throw new UserFacingError('Revisa los datos.');
  const purposeKey = input.purpose as PhotoPurpose;
  const purpose = PHOTO_PURPOSES[purposeKey];
  if (purpose.anyOf !== null && !purpose.anyOf.some((k) => actor.permissions.has(k))) {
    throw new UserFacingError(NO_PERMISSION);
  }
  let crop: Crop | 'center';
  if (input.crop === 'center') crop = 'center';
  else {
    const parsed = cropSchema.safeParse(input.crop);
    if (!parsed.success) throw new UserFacingError(BAD_CROP);
    crop = parsed.data;
  }
  const mobileCrop = parseMobileCrop(input.mobileCrop);
  const view = await storePhoto(db, storage, input.data, purposeKey, crop, actor.id, { keepOriginal: purpose.keepOriginal !== false, mobileCrop });
  return { id: view.id, url: view.small, large: view.large, original: view.original, crop: view.crop, mobile: view.mobile };
}

/** Sin recorte del celular (lo normal), se ajusta solo. */
function parseMobileCrop(raw: unknown): Crop | undefined {
  if (raw === undefined || raw === null) return undefined;
  const parsed = cropSchema.safeParse(raw);
  if (!parsed.success) throw new UserFacingError(BAD_CROP);
  return parsed.data;
}

/**
 * "Acomodar": otro recorte de una foto ya subida. Crea una foto nueva (la de antes sigue igual hasta que
 * se deje de usar) que comparte la original, así se puede volver a acomodar desde lo mismo.
 * El recorte se mide sobre la original guardada (la que carga el recortador, `PhotoView.original`), o
 * sobre la versión grande si la foto es de antes de 0010 y no tiene original: ahí solo se puede acercar.
 */
export async function recropPhoto(db: DbOrTx, actor: Actor, storage: PhotoStorage, input: { photoId: string; crop: unknown; mobileCrop?: unknown; purpose?: string }) {
  if (typeof input.photoId !== 'string' || !isUuid(input.photoId)) throw new UserFacingError(PHOTO_GONE);
  const [row] = await db.select().from(photo).where(eq(photo.id, input.photoId));
  if (!row) throw new UserFacingError(PHOTO_GONE);
  let purpose = row.purpose as PhotoPurpose;
  if (!Object.hasOwn(PHOTO_PURPOSES, purpose)) throw new UserFacingError(PHOTO_GONE);
  const need = recropPermission(purpose);
  if (!need || !actor.permissions.has(need)) throw new UserFacingError(NO_PERMISSION);
  // Una foto de la galería de antes se acomoda con la forma del lugar donde está.
  if (input.purpose !== undefined && need === 'galeria.editar' && placeOfPurpose(input.purpose)) purpose = input.purpose as PlacePurpose;
  const parsed = cropSchema.safeParse(input.crop);
  if (!parsed.success) throw new UserFacingError(BAD_CROP);

  const source = await storage.get(row.originalKey ?? row.largeKey);
  if (!source) throw new UserFacingError(PHOTO_GONE);
  const out = await processPhoto(source, photoSpec(purpose), parsed.data, parseMobileCrop(input.mobileCrop) ?? 'auto');
  // El recorte ya está en píxeles de la original. Sin original se recortó la grande de la foto de antes,
  // que no es la de la foto nueva: esa abre centrada la próxima vez.
  const savedCrop = row.originalKey ? out.crop : null;
  const id = randomUUID();
  const smallKey = `${id}-sm.webp`;
  const largeKey = `${id}-lg.webp`;
  const mobile: MobileRow | null = out.mobile
    ? { key: `${id}-cel.webp`, width: out.mobile.width, height: out.mobile.height, crop: row.originalKey ? out.mobile.crop : null, auto: out.mobile.auto }
    : null;
  try {
    await storage.put(largeKey, out.large, 'image/webp');
    await storage.put(smallKey, out.small, 'image/webp');
    if (mobile && out.mobile) await storage.put(mobile.key, out.mobile.data, 'image/webp');
    await db.transaction(async (tx) => {
      // Con la foto de origen bloqueada, la limpieza no puede borrarla (ni su original) mientras se
      // conecta la nueva; si ya la borró, la original pudo irse con ella y no se crea la foto.
      const [still] = await tx.select({ id: photo.id }).from(photo).where(eq(photo.id, row.id)).for('share');
      if (!still) throw new UserFacingError(PHOTO_GONE);
      await tx.insert(photo).values({ id, smallKey, largeKey, originalKey: row.originalKey, crop: savedCrop, mobile, width: out.width, height: out.height, purpose, createdBy: actor.id });
    });
  } catch (err) {
    // La fila no se creó: los archivos nuevos quedarían sueltos y la limpieza no los encontraría.
    await Promise.allSettled([storage.delete(largeKey), storage.delete(smallKey), ...(mobile ? [storage.delete(mobile.key)] : [])]);
    throw err;
  }
  return { id, url: storage.url(smallKey), large: storage.url(largeKey), original: row.originalKey ? storage.url(row.originalKey) : null, crop: savedCrop, mobile: mobileView(mobile, storage) };
}

/** Direcciones de varias fotos a la vez. */
export async function photoViews(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, ids: (string | null | undefined)[]): Promise<Map<string, PhotoView>> {
  const wanted = [...new Set(ids.filter((v): v is string => !!v && isUuid(v)))];
  if (wanted.length === 0) return new Map();
  const rows = await db.select().from(photo).where(inArray(photo.id, wanted));
  return new Map(
    rows.map((r) => [
      r.id,
      { id: r.id, small: storage.url(r.smallKey), large: storage.url(r.largeKey), original: r.originalKey ? storage.url(r.originalKey) : null, crop: r.crop ?? null, width: r.width, height: r.height, mobile: mobileView(r.mobile, storage) },
    ]),
  );
}

const PHOTO_WRONG_PLACE = 'Esa foto no es para este espacio. Súbela de nuevo desde aquí.';

/** Revisa que la foto exista y, si se pide, que se haya subido para ese uso (forma y espacio correctos). */
export async function assertPhotoExists(db: DbOrTx, id: string | null, expected?: PhotoPurpose | readonly PhotoPurpose[]) {
  if (!id) return;
  if (!isUuid(id)) throw new UserFacingError(PHOTO_GONE, 'photoId');
  const rows = await db.select({ id: photo.id, purpose: photo.purpose }).from(photo).where(inArray(photo.id, [id]));
  if (rows.length === 0) throw new UserFacingError(PHOTO_GONE, 'photoId');
  if (expected && !([expected].flat() as string[]).includes(rows[0].purpose)) throw new UserFacingError(PHOTO_WRONG_PLACE, 'photoId');
}
