/**
 * Los íconos del panel y de la app de las alumnas (D-59, 2026-12-09). Se corre a mano cuando cambien:
 *   pnpm exec tsx scripts/hacer-iconos.ts
 * Mismos dibujos que el juego aprobado (luma-docs, research/diseno-ui-ux/iconos-luma-2026-12-09/arma-final.cjs).
 * - src/app (el panel, app.lumapilates.mx): la Ü en marfil sobre carbón.
 *   icon.svg y favicon.ico (pestaña, 16 a 48 px): la Ü gruesa, que se lee en chico, con esquinas.
 *   apple-icon.png (180 px): la Ü del logo, a sangre, porque iOS redondea las esquinas.
 * - public/reservas/: los de la app de las alumnas en las cinco opciones de Ajustes › Ícono (src/lib/ajustes/icono.ts):
 *   icono-192, icono-512, icono-maskable-512 e icono-apple (180), con el nombre de la opción al final; tierra, sin nada
 *   (sus nombres de siempre). Y la pestaña de cada una, pestana-<opción>.svg y .ico: la Ü gruesa, o la L más grande y
 *   engrosada. Por la dirección de la alumna, /icon.svg, /favicon.ico y /apple-icon.png salen de la opción elegida
 *   (src/lib/alumna/icono-archivo.ts).
 * La Ü del logo está en scripts/icono-u.txt (centrada con 116 de margen) y la L en scripts/icono-l.txt (el primer trazo
 * de logo-luma.svg del sitio, en coordenadas propias: aquí se centra).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { ICONOS_APP, archivosIcono, type IconoApp } from '../src/lib/ajustes/icono';

const MARFIL = '#f9f3e8';
const CARBON = '#2c2c2c';
const TIERRA = '#9c5449';
/** El marfil más claro de la Ü sobre tierra (la opción de siempre). */
const MARFIL_CLARO = '#fffdf8';

const leer = (nombre: string) => readFileSync(new URL(`./${nombre}`, import.meta.url), 'utf8').trim();
const trazoU = leer('icono-u.txt');
/** La Ü del logo, para el ícono de la app. */
const u = (c: string) => `<g fill="${c}">${trazoU}</g>`;
/** La Ü gruesa, para la pestaña. */
const gruesa = (c: string) =>
  `<path d="M160 226v80a96 96 0 0 0 192 0v-80" fill="none" stroke="${c}" stroke-width="54" stroke-linecap="round"/><circle cx="198" cy="118" r="35" fill="${c}"/><circle cx="314" cy="118" r="35" fill="${c}"/>`;

// La L del logo: su caja sale de los puntos del trazo (solo trae M, L, C y Z).
const trazoL = leer('icono-l.txt');
if (/[HhVvAaSsQqTtclm]/.test(trazoL)) throw new Error('La L trae órdenes que este cálculo no lee');
const n = trazoL.match(/-?\d*\.?\d+/g)!.map(Number);
const xs = n.filter((_, i) => i % 2 === 0);
const ys = n.filter((_, i) => i % 2 === 1);
const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
/** La L centrada con ese margen (138 en el ícono; 96 en la pestaña, donde además se engruesa 14). */
const ele = (c: string, margen: number, grosor = 0) => {
  const esc = (512 - 2 * margen) / Math.max(x1 - x0, y1 - y0);
  const trazo = grosor ? ` stroke="${c}" stroke-width="${(grosor / esc).toFixed(2)}" stroke-linejoin="round"` : '';
  return `<path fill="${c}"${trazo} transform="translate(${(256 - (esc * (x0 + x1)) / 2).toFixed(2)} ${(256 - (esc * (y0 + y1)) / 2).toFixed(2)}) scale(${esc.toFixed(4)})" d="${trazoL}"/>`;
};

/** Fondo, dibujo del ícono (grande) y de la pestaña (chico) de cada opción. */
const OPCIONES: Record<IconoApp, { fondo: string; grande: string; chico: string }> = {
  'marfil-carbon': { fondo: MARFIL, grande: u(CARBON), chico: gruesa(CARBON) },
  marfil: { fondo: MARFIL, grande: u(TIERRA), chico: gruesa(TIERRA) },
  tierra: { fondo: TIERRA, grande: u(MARFIL_CLARO), chico: gruesa(MARFIL_CLARO) },
  carbon: { fondo: CARBON, grande: u(MARFIL), chico: gruesa(MARFIL) },
  ele: { fondo: MARFIL, grande: ele(CARBON, 138), chico: ele(CARBON, 96, 14) },
};
/** La del panel. */
const PANEL: IconoApp = 'carbon';

const svg = (dentro: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${dentro}</svg>\n`;
const pestana = (o: (typeof OPCIONES)[IconoApp]) => svg(`<rect width="512" height="512" rx="112" fill="${o.fondo}"/>${o.chico}`);
const lleno = (o: (typeof OPCIONES)[IconoApp]) => Buffer.from(svg(`<rect width="512" height="512" fill="${o.fondo}"/>${o.grande}`));
// «maskable»: Android la recorta en círculo o en gota, así que el dibujo va más chico (al 75 %) y al centro.
const recortable = (o: (typeof OPCIONES)[IconoApp]) =>
  Buffer.from(svg(`<rect width="512" height="512" fill="${o.fondo}"/><g transform="translate(64 64) scale(0.75)">${o.grande}</g>`));

const png = (svgTexto: Buffer, lado: number, density = 300) => sharp(svgTexto, { density }).resize(lado, lado).png().toBuffer();

/** ICO con una imagen PNG por tamaño (16, 32 y 48). */
async function ico(svgTexto: string) {
  const images = await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await png(Buffer.from(svgTexto), size) })));
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png: p }, i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(size, o);
    head.writeUInt8(size, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(p.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += p.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
}

const publico = (dir: string) => new URL(`../public${dir}`, import.meta.url);
const app = (name: string) => new URL(`../src/app/${name}`, import.meta.url);

async function main() {
  mkdirSync(publico('/reservas/'), { recursive: true });
  for (const nombre of ICONOS_APP) {
    const o = OPCIONES[nombre];
    const a = archivosIcono(nombre);
    writeFileSync(publico(a.i192), await png(lleno(o), 192));
    writeFileSync(publico(a.i512), await png(lleno(o), 512));
    writeFileSync(publico(a.maskable), await png(recortable(o), 512));
    // El del iPhone (apple-touch-icon): 180 px.
    writeFileSync(publico(a.apple), await png(lleno(o), 180, 150));
    writeFileSync(publico(a.pestana), pestana(o));
    writeFileSync(publico(a.favicon), await ico(pestana(o)));
  }

  // El panel: los mismos archivos que la opción carbón.
  const p = archivosIcono(PANEL);
  writeFileSync(app('icon.svg'), readFileSync(publico(p.pestana)));
  writeFileSync(app('favicon.ico'), readFileSync(publico(p.favicon)));
  writeFileSync(app('apple-icon.png'), readFileSync(publico(p.apple)));
}
void main();
