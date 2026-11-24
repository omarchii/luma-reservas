import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { MAX_STORED_BYTES } from './limits';

export { MAX_STORED_BYTES };

/** Antes de leer: si el almacén dice que pesa más que el tope, no se lee. */
export function assertReadable(size: number | undefined, key: string) {
  if (size !== undefined && size > MAX_STORED_BYTES) throw new Error(`La foto ${key} pesa ${size} bytes: más que el tope de ${MAX_STORED_BYTES}.`);
}

export interface PhotoStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Lee un archivo guardado. null si no está. */
  get(key: string): Promise<Buffer | null>;
  /** Borra un archivo. Si ya no existe, no pasa nada. */
  delete(key: string): Promise<void>;
  url(key: string): string;
}

/** Carpeta de fotos en disco. La misma que lee la ruta /fotos/[...key]. */
export function photoDir(env: Record<string, string | undefined> = process.env) {
  // La carpeta es de datos, no de código: que el build no la rastree.
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.PHOTO_DIR || '.fotos');
}

/**
 * Nombre exacto que crea storePhoto: `<uuid en minúsculas>-sm.webp`, `-lg.webp`, `-cel.webp` (la del celular) u
 * `-or.webp` (la original, que el recortador del panel carga para acomodar la foto; ya va sin datos de la cámara).
 */
const DISK_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-(sm|lg|or|cel)\.webp$/;

/**
 * Ruta en disco de una foto pedida por /fotos/[...key], o null si el nombre no es uno que el servidor
 * crea o la ruta se saldría de la carpeta de fotos.
 */
export function diskPhotoPath(key: readonly string[], dir = photoDir()): string | null {
  if (key.length !== 1 || !DISK_NAME.test(key[0])) return null;
  const root = path.resolve(/*turbopackIgnore: true*/ dir);
  const file = path.resolve(/*turbopackIgnore: true*/ root, key[0]);
  return path.dirname(file) === root ? file : null;
}

/** Disco local: para desarrollo y pruebas en navegador. Se sirve desde /fotos/<key>. */
export function diskStorage(dir = photoDir()): PhotoStorage {
  return {
    async put(key, body) {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, key), body);
    },
    async get(key) {
      try {
        const file = path.join(dir, key);
        assertReadable((await stat(file)).size, key);
        return await readFile(file);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw err;
      }
    },
    async delete(key) {
      await rm(path.join(dir, key), { force: true });
    },
    url: (key) => `/fotos/${key}`,
  };
}

/** En memoria: para pruebas automáticas. */
export function memoryStorage(): PhotoStorage & { files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>();
  return {
    files,
    async put(key, body) {
      files.set(key, body);
    },
    async get(key) {
      return files.get(key) ?? null;
    },
    async delete(key) {
      files.delete(key);
    },
    url: (key) => `memoria://${key}`,
  };
}

/** Cloudflare R2 (compatible con S3). La cuenta y el bucket reales se conectan en 1C. */
export function r2Storage(cfg: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicUrl: string }): PhotoStorage {
  let client: import('@aws-sdk/client-s3').S3Client | undefined;
  async function getClient() {
    const { S3Client } = await import('@aws-sdk/client-s3');
    client ??= new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      // Las versiones recientes del SDK calculan sumas que R2 a veces rechaza: solo se mandan cuando hacen falta.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    return client;
  }
  return {
    async put(key, body, contentType) {
      const { PutObjectCommand } = await import('@aws-sdk/client-s3');
      const c = await getClient();
      // El nombre de cada archivo es único (uuid) y nunca cambia: se puede guardar en caché para siempre.
      await c.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
    },
    async get(key) {
      const { GetObjectCommand, NoSuchKey } = await import('@aws-sdk/client-s3');
      const c = await getClient();
      try {
        const res = await c.send(new GetObjectCommand({ Bucket: cfg.bucket, Key: key, Range: `bytes=0-${MAX_STORED_BYTES}` }));
        if (!res.Body) return null;
        // El Range hace que R2 nunca mande más de tope + 1 bytes: si llega ese byte de más, la foto pasa el tope.
        const bytes = await res.Body.transformToByteArray();
        assertReadable(bytes.byteLength, key);
        return Buffer.from(bytes);
      } catch (err) {
        if (err instanceof NoSuchKey || (err as { name?: string }).name === 'NoSuchKey') return null;
        throw err;
      }
    },
    async delete(key) {
      const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
      const c = await getClient();
      await c.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
    },
    url: (key) => `${cfg.publicUrl.replace(/\/$/, '')}/${key}`,
  };
}

export function storageFromEnv(env: Record<string, string | undefined> = process.env): PhotoStorage {
  if (env.PHOTO_STORAGE && env.PHOTO_STORAGE !== 'local' && env.PHOTO_STORAGE !== 'r2') {
    throw new Error(`PHOTO_STORAGE no válido: "${env.PHOTO_STORAGE}". Usa "local" o "r2".`);
  }
  if (env.PHOTO_STORAGE === 'r2') {
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = env;
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
      throw new Error('Faltan variables de R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL)');
    }
    return r2Storage({ accountId: R2_ACCOUNT_ID, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, bucket: R2_BUCKET, publicUrl: R2_PUBLIC_URL });
  }
  if (env.NODE_ENV === 'production') {
    if (!env.PHOTO_STORAGE) throw new Error('Falta PHOTO_STORAGE en producción');
    // En producción el disco del servidor suele borrarse en cada despliegue: las fotos se perderían.
    if (env.PHOTO_ALLOW_LOCAL_IN_PRODUCTION !== '1') {
      throw new Error('PHOTO_STORAGE=local no se permite en producción: usa PHOTO_STORAGE=r2, o pon PHOTO_ALLOW_LOCAL_IN_PRODUCTION=1 si la carpeta de fotos es un volumen que no se borra.');
    }
  }
  return diskStorage(photoDir(env));
}

const globalForStorage = globalThis as unknown as { __lumaPhotos?: PhotoStorage };
export function getPhotoStorage(): PhotoStorage {
  return (globalForStorage.__lumaPhotos ??= storageFromEnv());
}
