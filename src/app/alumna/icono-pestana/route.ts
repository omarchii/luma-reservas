// La pestaña de la app de las alumnas (SVG). Next pone /icon.svg (src/app/icon.svg, el del panel) en todas las páginas;
// por la dirección de la alumna, src/proxy.ts lo trae aquí y sale el de la opción elegida en Ajustes › Ícono: la Ü
// gruesa, o la L engrosada, que se leen en 16 px. La carpeta no se llama «icon.svg» para que Next no la tome por suya.
import { db } from '@/db';
import { respuestaIcono } from '@/lib/alumna/icono-archivo';

export const dynamic = 'force-dynamic';

export async function GET() {
  return respuestaIcono(db, 'pestana');
}
