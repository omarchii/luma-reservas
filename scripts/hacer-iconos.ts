/**
 * Íconos del panel a partir del dibujo elegido («La diéresis en tierra», ícono B). Se corre a mano cuando cambie:
 *   pnpm tsx scripts/hacer-iconos.ts
 * - icon.svg y favicon.ico (pestaña, 16 a 48 px): la Ü gruesa, que se lee en chico.
 * - apple-icon.png (180 px): la Ü del logo, a sangre, porque iOS redondea las esquinas.
 * - public/reservas/icono-192.png, icono-512.png e icono-maskable-512.png: los del manifiesto de la app de las alumnas.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const TIERRA = '#9c5449';
const MARFIL = '#fffdf8';
const svg = (radius: number, inside: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${TIERRA}"/>${inside}</svg>\n`;

const thick = `<path d="M160 226v80a96 96 0 0 0 192 0v-80" fill="none" stroke="${MARFIL}" stroke-width="54" stroke-linecap="round"/><circle cx="198" cy="118" r="35" fill="${MARFIL}"/><circle cx="314" cy="118" r="35" fill="${MARFIL}"/>`;
// El trazo de la Ü del logo, centrado con 116 de margen (ver scripts/icono-u.txt).
const letter = `<g fill="${MARFIL}">${readFileSync(new URL('./icono-u.txt', import.meta.url), 'utf8').trim()}</g>`;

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
  writeFileSync(app('apple-icon.png'), await sharp(Buffer.from(svg(0, letter)), { density: 150 }).resize(180, 180).png().toBuffer());

  // La app de las alumnas (src/app/alumna/manifest.webmanifest): la Ü del logo, a sangre.
  mkdirSync(reservas(''), { recursive: true });
  const full = Buffer.from(svg(0, letter));
  for (const size of [192, 512]) {
    writeFileSync(reservas(`icono-${size}.png`), await sharp(full, { density: 300 }).resize(size, size).png().toBuffer());
  }
  // «maskable»: Android la recorta en círculo o en gota, así que la Ü va más chica (al 75 %) y al centro.
  const masked = Buffer.from(svg(0, `<g transform="translate(64 64) scale(0.75)">${letter}</g>`));
  writeFileSync(reservas('icono-maskable-512.png'), await sharp(masked, { density: 300 }).resize(512, 512).png().toBuffer());
}
void main();
