/**
 * La letra Young Serif (peso 400, latino) de la pantalla «Sin conexión», copiada de @fontsource/young-serif a
 * public/reservas/fuentes/young-serif-400.woff2. El service worker la guarda junto con la página para que el
 * título se vea en Young Serif sin red. Licencia: SIL Open Font License 1.1 (Young Serif, de Bastien Sozeau),
 * distribuida por Fontsource (https://fontsource.org/fonts/young-serif). Se corre a mano al actualizar el paquete:
 *   pnpm exec tsx scripts/fuente-sin-conexion.ts
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const from = resolve('node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2');
if (!existsSync(from)) {
  console.error(`No se encontró la letra (${from}). Corre pnpm install y vuelve a intentar.`);
  process.exit(1);
}
const out = resolve('public/reservas/fuentes');
mkdirSync(out, { recursive: true });
copyFileSync(from, resolve(out, 'young-serif-400.woff2'));
console.log('public/reservas/fuentes/young-serif-400.woff2 listo');
