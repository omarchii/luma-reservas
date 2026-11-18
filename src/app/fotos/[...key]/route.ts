import { readFile } from 'node:fs/promises';
import { diskPhotoPath } from '@/lib/photos/storage';

export const runtime = 'nodejs';

const notFound = () => new Response('No encontrado', { status: 404 });

/** En producción las fotos viven en R2 y esta ruta no se usa. */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  if (process.env.PHOTO_STORAGE === 'r2') return notFound();
  const { key } = await params;
  // Solo nombres que crea el servidor y siempre dentro de la carpeta de fotos (nada de "../").
  const file = diskPhotoPath(key);
  if (!file) return notFound();
  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return notFound();
  }
}
