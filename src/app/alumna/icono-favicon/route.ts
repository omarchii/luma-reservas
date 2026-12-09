// La pestaña de la app de las alumnas (ICO, para los navegadores que no leen el SVG). Next pone /favicon.ico
// (src/app/favicon.ico, el del panel) en todas las páginas; por la dirección de la alumna, src/proxy.ts lo trae aquí y
// sale el de la opción elegida en Ajustes › Ícono. La carpeta no se llama «favicon.ico» para que Next no la tome por suya.
import { db } from '@/db';
import { respuestaIcono } from '@/lib/alumna/icono-archivo';

export const dynamic = 'force-dynamic';

export async function GET() {
  return respuestaIcono(db, 'favicon');
}
