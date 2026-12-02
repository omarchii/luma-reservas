/**
 * La foto fija de la app de la alumna (public/reservas), a partir de las de la web. Se corre a mano cuando cambie:
 *   pnpm exec tsx scripts/fotos-alumna.ts <carpeta de la web>
 * - estudio-arcos.webp: la columna del estudio en el horario sin cuenta de computadora (`pubPc` en el diseño).
 * - fundadoras.webp: la foto del boleto de Reserva hecha.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const FOTOS = [
  ['public/images/studio/studio-arcos.webp', 'estudio-arcos.webp', 900],
  // El boleto de Reserva hecha (`fundadoras.webp` del diseño: dos amigas brindando en el estudio).
  ['public/images/estudio/fundadoras-estudio-pilates.webp', 'fundadoras.webp', 900],
] as const;

async function main() {
  const web = process.argv[2];
  if (!web) throw new Error('Falta la carpeta de la web: pnpm exec tsx scripts/fotos-alumna.ts ../web');
  const out = resolve('public/reservas');
  mkdirSync(out, { recursive: true });
  for (const [from, to, width] of FOTOS) {
    const info = await sharp(resolve(web, from)).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(resolve(out, to));
    console.log(`${to}: ${info.width}×${info.height} px, ${Math.round(info.size / 1024)} KB`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
