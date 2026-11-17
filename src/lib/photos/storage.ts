import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface PhotoStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  url(key: string): string;
}

/** Carpeta de fotos en disco. La misma que lee la ruta /fotos/[...key]. */
export function photoDir(env: Record<string, string | undefined> = process.env) {
  return path.resolve(process.cwd(), env.PHOTO_DIR || '.fotos');
}

/** Disco local: para desarrollo y pruebas en navegador. Se sirve desde /fotos/<key>. */
export function diskStorage(dir = photoDir()): PhotoStorage {
  return {
    async put(key, body) {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, key), body);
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
    url: (key) => `memoria://${key}`,
  };
}

/** Cloudflare R2 (compatible con S3). La cuenta y el bucket reales se conectan en 1C. */
export function r2Storage(cfg: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicUrl: string }): PhotoStorage {
  let client: import('@aws-sdk/client-s3').S3Client | undefined;
  return {
    async put(key, body, contentType) {
      const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
      client ??= new S3Client({
        region: 'auto',
        endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      });
      // El nombre de cada archivo es único (uuid) y nunca cambia: se puede guardar en caché para siempre.
      await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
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
  if (!env.PHOTO_STORAGE && env.NODE_ENV === 'production') throw new Error('Falta PHOTO_STORAGE en producción');
  return diskStorage(photoDir(env));
}

const globalForStorage = globalThis as unknown as { __lumaPhotos?: PhotoStorage };
export function getPhotoStorage(): PhotoStorage {
  return (globalForStorage.__lumaPhotos ??= storageFromEnv());
}
