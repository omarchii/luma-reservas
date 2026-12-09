// El ícono del iPhone (apple-touch-icon) de la app de las alumnas. Next pone /apple-icon.png (src/app/apple-icon.png,
// el del panel) en todas las páginas; por la dirección de la alumna, src/proxy.ts lo trae aquí y sale el elegido en
// Ajustes › Ícono. La carpeta no se llama «apple-icon.png» para que Next no la tome por su archivo de metadatos.
import { db } from '@/db';
import { respuestaIcono } from '@/lib/alumna/icono-archivo';

export const dynamic = 'force-dynamic';

export async function GET() {
  // no-cache: el iPhone lo pide al agregar la app a la pantalla de inicio; que tome el elegido de ese momento.
  return respuestaIcono(db, 'apple');
}
