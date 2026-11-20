import './_env';
import { randomUUID } from 'node:crypto';
import { storageFromEnv } from '../src/lib/photos/storage';

/** Sube un archivo pequeño a R2, lo lee desde R2_PUBLIC_URL y con get(), y lo borra. No toca la base. */
async function main() {
  if (process.env.PHOTO_STORAGE !== 'r2') throw new Error('Corre con PHOTO_STORAGE=r2 y las variables R2_* de producción.');
  const storage = storageFromEnv();
  const key = `prueba-${randomUUID()}.txt`;
  const body = Buffer.from(`prueba de LÜMA ${new Date().toISOString()}`);
  await storage.put(key, body, 'text/plain');
  console.log('Subido:', key);
  try {
    const res = await fetch(storage.url(key));
    if (!res.ok || (await res.text()) !== body.toString()) throw new Error(`No se pudo leer desde ${storage.url(key)} (${res.status})`);
    console.log('Se lee bien desde', storage.url(key));
    // Acomodar lee la original con get(): se prueba también, y que un archivo que no existe dé null.
    if ((await storage.get(key))?.toString() !== body.toString()) throw new Error(`No se pudo leer ${key} con get()`);
    if ((await storage.get(`no-existe-${randomUUID()}.txt`)) !== null) throw new Error('get() de un archivo que no existe no dio null');
    console.log('get() funciona.');
  } finally {
    try {
      await storage.delete(key);
      console.log('Borrado.');
    } catch (e) {
      console.error(`No se pudo borrar ${key} de R2; bórralo a mano:`, e instanceof Error ? e.message : e);
    }
  }
  console.log('R2 funciona.');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
