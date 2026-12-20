import { db } from '@/db';
import { fotoCoachParaCorreo } from '@/lib/email/foto-coach';
import { getPhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';

export const runtime = 'nodejs';

const notFound = () => new Response('No encontrado', { status: 404 });

/**
 * /correo/coach/<id>.jpg: la foto de la coach en los correos (primera crítica del panel, F8). Pública y sin sesión,
 * como los logos de /correo/: la abre el buzón de la alumna. Una foto nueva es otro id, así que la dirección no cambia de
 * contenido y se guarda un año.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ foto: string }> }) {
  const { foto } = await params;
  const id = foto.endsWith('.jpg') ? foto.slice(0, -'.jpg'.length) : '';
  if (!isUuid(id)) return notFound();
  try {
    const jpg = await fotoCoachParaCorreo(db, getPhotoStorage(), id);
    if (!jpg) return notFound();
    return new Response(new Uint8Array(jpg), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('[correo] no se pudo armar la foto de la coach', err);
    return new Response('No disponible', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
