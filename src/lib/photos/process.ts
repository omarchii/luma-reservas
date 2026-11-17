import sharp, { type Metadata } from 'sharp';
import { UserFacingError } from '@/lib/errors';

export const PHOTO_SHAPES = {
  retrato: { aspect: 3 / 4 },
  cuadrada: { aspect: 1 },
} as const;
export type PhotoShape = keyof typeof PHOTO_SHAPES;

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MIN_SHORT_SIDE = 600;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const FORMATS = new Set(['jpeg', 'png', 'webp']);
const LARGE = 2048;
const SMALL = 960;

export type Crop = { x: number; y: number; width: number; height: number };

const NOT_A_PHOTO = 'Ese archivo no es una foto que podamos abrir. Usa una foto JPG, PNG o WebP.';
export const BAD_CROP = 'No pudimos leer cómo acomodaste la foto. Vuelve a acomodar la foto.';

/** Redondea el recorte, lo mete dentro de la foto y revisa que tenga la forma pedida (±3 %). */
export function normalizeCrop(crop: Crop, width: number, height: number, aspect: number): Crop {
  const x = Math.max(0, Math.round(crop.x));
  const y = Math.max(0, Math.round(crop.y));
  const w = Math.min(Math.round(crop.width), width - x);
  const h = Math.min(Math.round(crop.height), height - y);
  if (w <= 0 || h <= 0) throw new UserFacingError(BAD_CROP);
  if (Math.abs(w / h - aspect) / aspect > 0.03) throw new UserFacingError('El recorte no tiene la forma correcta. Vuelve a acomodar la foto.');
  return { x, y, width: w, height: h };
}

/** El recorte más grande posible al centro, con la forma pedida. */
export function centerCrop(width: number, height: number, aspect: number): Crop {
  if (width / height > aspect) {
    const w = Math.round(height * aspect);
    return { x: Math.round((width - w) / 2), y: 0, width: w, height };
  }
  const h = Math.round(width / aspect);
  return { x: 0, y: Math.round((height - h) / 2), width, height: h };
}

export async function processPhoto(input: Buffer, shape: PhotoShape, crop: Crop | 'center') {
  if (input.length > MAX_UPLOAD_BYTES) {
    throw new UserFacingError('La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.');
  }
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new UserFacingError(NOT_A_PHOTO);
  }
  if (!meta.format || !FORMATS.has(meta.format)) throw new UserFacingError(NOT_A_PHOTO);

  // Primero se endereza según la cámara: el recorte se hizo sobre la foto como se ve en pantalla.
  const upright = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  const aspect = PHOTO_SHAPES[shape].aspect;
  const c = crop === 'center' ? centerCrop(width, height, aspect) : normalizeCrop(crop, width, height, aspect);
  if (Math.min(c.width, c.height) < MIN_SHORT_SIDE) {
    throw new UserFacingError('La foto quedó muy chica y se vería borrosa. Usa una foto más grande o acércala menos con el zoom.');
  }

  const cropped = sharp(upright.data).extract({ left: c.x, top: c.y, width: c.width, height: c.height });
  // sharp no copia los datos de la cámara (ubicación, modelo) si no se le pide: la foto sale limpia.
  const large = await cropped.clone().resize(LARGE, LARGE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const small = await cropped.clone().resize(SMALL, SMALL, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  return { large: large.data, small, width: large.info.width, height: large.info.height };
}
