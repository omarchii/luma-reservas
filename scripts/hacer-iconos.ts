/**
 * Íconos a partir del dibujo elegido («La diéresis en tierra», ícono B). Se corre a mano cuando cambie:
 *   pnpm exec tsx scripts/hacer-iconos.ts
 * - icon.svg y favicon.ico (pestaña del panel, 16 a 48 px): la Ü gruesa, en tierra, que se lee en chico.
 * - apple-icon.png (180 px, el del panel): la Ü del logo en tierra, a sangre, porque iOS redondea las esquinas.
 * - public/reservas/: los de la app de las alumnas en las cuatro opciones de Ajustes › Ícono (src/lib/ajustes/icono.ts):
 *   icono-192, icono-512, icono-maskable-512 e icono-apple (180), con «-marfil», «-arena» o «-carbon» al final; tierra,
 *   sin nada (sus nombres de siempre: quien ya instaló la app los tiene guardados).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const TIERRA = '#9c5449';
const MARFIL = '#fffdf8';
/** Fondo y Ü de cada opción (dibujo del bloque 3, p13; fuente\p3-linea.css). */
const OPCIONES = {
  tierra: { fondo: TIERRA, u: MARFIL },
  marfil: { fondo: '#f9f3e8', u: '#9c5449' },
  arena: { fondo: '#d6ccb6', u: '#2c2c2c' },
  carbon: { fondo: '#2c2c2c', u: '#f9f3e8' },
} as const;

const svg = (radius: number, inside: string, fondo: string = TIERRA) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${fondo}"/>${inside}</svg>\n`;

const thick = `<path d="M160 226v80a96 96 0 0 0 192 0v-80" fill="none" stroke="${MARFIL}" stroke-width="54" stroke-linecap="round"/><circle cx="198" cy="118" r="35" fill="${MARFIL}"/><circle cx="314" cy="118" r="35" fill="${MARFIL}"/>`;
// El trazo de la Ü del logo, centrado con 116 de margen (ver scripts/icono-u.txt).
const trazo = readFileSync(new URL('./icono-u.txt', import.meta.url), 'utf8').trim();
const letter = (color: string = MARFIL) => `<g fill="${color}">${trazo}</g>`;

const app = (name: string) => new URL(`../src/app/${name}`, import.meta.url);
const reservas = (name: string) => new URL(`../public/reservas/${name}`, import.meta.url);

/** ICO con una imagen PNG por tamaño. */
function ico(images: { size: number; png: Buffer }[]) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size, o);
    head.writeUInt8(size, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(png.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

async function main() {
  const tab = svg(112, thick);
  writeFileSync(app('icon.svg'), tab);
  const sizes = [16, 32, 48];
  writeFileSync(app('favicon.ico'), ico(await Promise.all(sizes.map(async (size) => ({ size, png: await sharp(Buffer.from(tab), { density: 300 }).resize(size, size).png().toBuffer() })))));
  writeFileSync(app('apple-icon.png'), await sharp(Buffer.from(svg(0, letter())), { density: 150 }).resize(180, 180).png().toBuffer());

  // La app de las alumnas (src/app/alumna/manifest.webmanifest y su apple-icon): la Ü del logo, a sangre.
  mkdirSync(reservas(''), { recursive: true });
  for (const [nombre, { fondo, u }] of Object.entries(OPCIONES)) {
    const fin = nombre === 'tierra' ? '' : `-${nombre}`;
    const full = Buffer.from(svg(0, letter(u), fondo));
    for (const size of [192, 512]) {
      writeFileSync(reservas(`icono-${size}${fin}.png`), await sharp(full, { density: 300 }).resize(size, size).png().toBuffer());
    }
    // «maskable»: Android la recorta en círculo o en gota, así que la Ü va más chica (al 75 %) y al centro.
    const masked = Buffer.from(svg(0, `<g transform="translate(64 64) scale(0.75)">${letter(u)}</g>`, fondo));
    writeFileSync(reservas(`icono-maskable-512${fin}.png`), await sharp(masked, { density: 300 }).resize(512, 512).png().toBuffer());
    // El del iPhone (apple-touch-icon), como el del panel: 180 px.
    writeFileSync(reservas(`icono-apple${fin}.png`), await sharp(full, { density: 150 }).resize(180, 180).png().toBuffer());
  }
}
void main();
