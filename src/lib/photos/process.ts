import sharp, { type Metadata } from 'sharp';
import { UserFacingError } from '@/lib/errors';
import { centerCrop, fitFrame, type Crop } from './frame';
import { MAX_UPLOAD_BYTES, NOT_A_PHOTO } from './limits';

export { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from './limits';
export { centerCrop, type Crop } from './frame';

export const PHOTO_SHAPES = {
  retrato: { aspect: 3 / 4 },
  cuadrada: { aspect: 1 },
} as const;
export type PhotoShape = keyof typeof PHOTO_SHAPES;
/**
 * La forma de una foto y lo que hay que sacar de ella. `whole`: no se recorta; se guarda entera y la página la acomoda
 * en su marco (ver fitFrame).
 */
export type PhotoSpec = { aspect: number; whole?: boolean; minWidth?: number; large?: number; small?: number };

export const MIN_SHORT_SIDE = 600;
const FORMATS = new Set(['jpeg', 'png', 'webp']);
const LARGE = 2048;
/** Tope de píxeles al abrir una foto (60 MP): evita que un archivo pequeño se infle en memoria. */
export const MAX_INPUT_PIXELS = 60_000_000;
const SHARP_OPTS = { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' } as const;
const SMALL = 960;
/** Versión grande de las fotos a todo lo ancho: en una pantalla de 1440 a 2560 px no se ve estirada. */
export const LARGE_WIDE = 2560;
/** Versión chica de las fotos de la página: van enteras, así que llenar un marco pide más foto de la que se ve. */
export const SMALL_PLACE = 1280;

// Un servidor chico: sharp usa un solo hilo por foto y no guarda fotos en su caché.
sharp.concurrency(1);
sharp.cache(false);

/** Una sola foto a la vez en este proceso: dos subidas juntas esperan su turno en vez de llenar la memoria. */
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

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

/**
 * Pasa un recorte medido en una foto de `from` a la misma foto en otro tamaño (`to`), por ejemplo a la
 * original guardada, que se reduce a 4096 px. Se redondea y se queda dentro de la foto.
 */
export function scaleCrop(crop: Crop, from: { width: number; height: number }, to: { width: number; height: number }): Crop {
  if (from.width === to.width && from.height === to.height) return crop;
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  const x = Math.min(to.width - 1, Math.max(0, Math.round(crop.x * sx)));
  const y = Math.min(to.height - 1, Math.max(0, Math.round(crop.y * sy)));
  return { x, y, width: Math.max(1, Math.min(to.width - x, Math.round(crop.width * sx))), height: Math.max(1, Math.min(to.height - y, Math.round(crop.height * sy))) };
}

export function processPhoto(input: Buffer, spec: PhotoShape | PhotoSpec, crop: Crop | 'center') {
  return oneAtATime(() => processPhotoNow(input, typeof spec === 'string' ? PHOTO_SHAPES[spec] : spec, crop));
}

async function processPhotoNow(input: Buffer, spec: PhotoSpec, crop: Crop | 'center') {
  if (input.length > MAX_UPLOAD_BYTES) {
    throw new UserFacingError('La foto pesa más de 15 MB. Mándatela a ti misma por WhatsApp y descárgala de ahí; así pesa menos.');
  }
  let meta: Metadata;
  try {
    // metadata() solo lee el encabezado (no decodifica). Con limitInputPixels fallaría antes de poder
    // dar el aviso de foto demasiado grande, así que el tope se revisa abajo y se aplica al decodificar.
    meta = await sharp(input, { failOn: 'error', limitInputPixels: false }).metadata();
  } catch {
    throw new UserFacingError(NOT_A_PHOTO);
  }
  if (!meta.format || !FORMATS.has(meta.format)) throw new UserFacingError(NOT_A_PHOTO);
  if (meta.width * meta.height > MAX_INPUT_PIXELS) {
    throw new UserFacingError('La foto es demasiado grande para abrirla. Usa una foto más chica, por ejemplo una captura de pantalla de la foto.');
  }

  // Medidas ya enderezadas según la cámara: el recorte se hizo sobre la foto como se ve en pantalla.
  const { width, height } = meta.autoOrient;
  const { aspect } = spec;
  const c = crop === 'center' ? centerCrop(width, height, aspect) : normalizeCrop(crop, width, height, aspect);
  // Se mide el recorte, no la foto: acercarla de más también la deja borrosa.
  if (Math.min(c.width, c.height) < (spec.minWidth ? Math.min(MIN_SHORT_SIDE, spec.minWidth) : MIN_SHORT_SIDE) || c.width < (spec.minWidth ?? 0)) {
    throw new UserFacingError('La foto quedó muy chica y se vería borrosa. Usa una foto más grande o acércala menos con el zoom.');
  }
  const fit = spec.whole ? fitFrame(c, { width, height }, aspect) : null;
  const r = fit?.region ?? c;

  // Un solo paso por versión (enderezar, recortar, achicar, WebP): la foto se codifica una sola vez.
  // sharp no copia los datos de la cámara (ubicación, modelo) si no se le pide: la foto sale limpia.
  const version = (w: number, h: number, quality: number) =>
    sharp(input, SHARP_OPTS)
      .rotate()
      .extract({ left: r.x, top: r.y, width: r.width, height: r.height })
      .resize(w, h, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });
  try {
    // Una después de otra: así solo hay una foto decodificada en memoria a la vez.
    const max = spec.large ?? LARGE;
    const large = await version(max, max, 82);
    const sm = spec.small ?? SMALL;
    const small = await version(sm, sm, 80);
    // `crop` y `source`: lo que se vio en el marco y las medidas (enderezadas) de la foto que se subió.
    return { large: large.data, small: small.data, width: large.info.width, height: large.info.height, crop: c, source: { width, height }, focus: fit?.focus ?? null };
  } catch (err) {
    console.error('[fotos] no se pudo procesar la foto', err);
    throw new UserFacingError(NOT_A_PHOTO);
  }
}

/** Medidas de una foto que ya hicimos nosotros (solo lee el encabezado). */
export async function imageSize(input: Buffer): Promise<{ width: number; height: number }> {
  const meta = await sharp(input).metadata();
  return { width: meta.width, height: meta.height };
}

const ORIGINAL = 4096;

/**
 * La original que se guarda para volver a recortar: enderezada, sin datos de la cámara (ubicación, modelo),
 * WebP, hasta 4096 px de lado. Va después de processPhoto, que ya revisó que el archivo se pueda abrir.
 */
export function processOriginal(input: Buffer): Promise<Buffer> {
  return oneAtATime(async () => {
    try {
      // Sin withMetadata(): sharp no copia EXIF, GPS ni la orientación (ya se aplicó con rotate()).
      return await sharp(input, SHARP_OPTS)
        .rotate()
        .resize(ORIGINAL, ORIGINAL, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();
    } catch (err) {
      console.error('[fotos] no se pudo guardar la original', err);
      throw new UserFacingError(NOT_A_PHOTO);
    }
  });
}

/**
 * La foto de una coach para los correos (primera crítica del panel, F8): JPG cuadrado de `lado` px, recortado desde
 * arriba para que quede la cara, sobre arena si trae transparencia. Outlook de escritorio no abre WebP.
 */
export function jpgCuadradoArriba(input: Buffer, lado: number): Promise<Buffer> {
  return oneAtATime(() =>
    sharp(input, SHARP_OPTS).resize(lado, lado, { fit: 'cover', position: 'top' }).flatten({ background: '#e3dbc9' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer(),
  );
}
