// El ícono del iPhone (apple-touch-icon) de la app de las alumnas. Next pone /apple-icon.png (src/app/apple-icon.png,
// el del panel) en todas las páginas; por la dirección de la alumna, src/proxy.ts lo trae aquí y sale el elegido en
// Ajustes › Ícono. La carpeta no se llama «apple-icon.png» para que Next no la tome por su archivo de metadatos.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '@/db';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';

export const dynamic = 'force-dynamic';

export async function GET() {
  const png = await readFile(path.join(process.cwd(), 'public', archivosIcono(await iconoParaServir(db)).apple));
  // no-cache: el iPhone lo pide al agregar la app a la pantalla de inicio; que tome el elegido de ese momento.
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' } });
}
