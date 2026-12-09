import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { DbOrTx } from '@/db';
import { archivosIcono, iconoParaServir } from '@/lib/ajustes/icono';

const TIPO = { pestana: 'image/svg+xml', favicon: 'image/x-icon', apple: 'image/png' } as const;
export type IconoDeLaPagina = keyof typeof TIPO;

/**
 * Los íconos que Next enlaza en todas las páginas (src/app/icon.svg, favicon.ico y apple-icon.png, los del panel): por la
 * dirección de la alumna, src/proxy.ts los trae a src/app/alumna (icono-pestana, icono-favicon e icono-apple) y salen los
 * de la opción elegida en Ajustes › Ícono. Si la base no responde, la de inicio (iconoParaServir).
 * no-cache: el navegador pregunta cada vez; al cambiar la opción, la pestaña y el iPhone toman la nueva.
 */
export async function respuestaIcono(db: DbOrTx, cual: IconoDeLaPagina): Promise<Response> {
  const archivo = await readFile(path.join(process.cwd(), 'public', archivosIcono(await iconoParaServir(db))[cual]));
  return new Response(new Uint8Array(archivo), { headers: { 'Content-Type': TIPO[cual], 'Cache-Control': 'no-cache' } });
}
