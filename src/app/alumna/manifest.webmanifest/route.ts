// El manifiesto de la app instalable. Solo por la dirección de la alumna: src/proxy.ts lo trae aquí desde
// /manifest.webmanifest. Por la del panel, esa dirección da el del panel (src/app/manifest.ts).
// Lleva el ícono elegido en Ajustes › Ícono: se lee en cada petición. Con la base caída da 503 sin caché (lo explica
// respuestaManifiesto).
import { db } from '@/db';
import { respuestaManifiesto } from '@/lib/alumna/manifiesto';

export const dynamic = 'force-dynamic';

export function GET() {
  return respuestaManifiesto(db);
}
