// El manifiesto de la app instalable. Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde
// /manifest.webmanifest. Por la del panel, esa dirección da el del panel (src/app/manifest.ts).
// Lleva el ícono elegido en Ajustes › Ícono: se lee en cada petición. Una hora de caché basta: Chrome revisa el
// manifiesto de una app instalada a lo más una vez al día.
import { db } from '@/db';
import { iconoParaServir } from '@/lib/ajustes/icono';
import { manifiestoAlumna } from '@/lib/alumna/manifiesto';

export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response(JSON.stringify(manifiestoAlumna(await iconoParaServir(db))), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
