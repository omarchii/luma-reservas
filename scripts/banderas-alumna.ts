/**
 * Las banderas de la lada (public/reservas/banderas/<país>.svg), copiadas de country-flag-icons. Se usan las
 * cuadradas (1x1) si el paquete las trae, porque se recortan en círculo; si no, las de 3x2. Se corre a mano
 * cuando se actualice el paquete:
 *   pnpm exec tsx scripts/banderas-alumna.ts
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getCountries } from 'libphonenumber-js/min';

const base = resolve('node_modules/country-flag-icons');
const from = existsSync(resolve(base, '1x1')) ? resolve(base, '1x1') : resolve(base, '3x2');
if (!existsSync(from)) {
  console.error(`No se encontró la carpeta de banderas (${from}). Corre pnpm install y vuelve a intentar.`);
  process.exit(1);
}
const out = resolve('public/reservas/banderas');
mkdirSync(out, { recursive: true });

let copied = 0;
const missing: string[] = [];
for (const code of getCountries()) {
  const file = resolve(from, `${code}.svg`);
  if (!existsSync(file)) {
    missing.push(code);
    continue;
  }
  copyFileSync(file, resolve(out, `${code}.svg`));
  copied++;
}
console.log(`${copied} banderas en public/reservas/banderas (de ${from.endsWith('1x1') ? '1x1' : '3x2'})`);
if (missing.length) console.log(`Sin bandera (su círculo queda vacío): ${missing.join(', ')}`);
