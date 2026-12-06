/**
 * El ícono chico del aviso en la barra de Android (badge): la Ü sola, transparente, de un color (diseño 2f, I14; F_SIL.u).
 * Android pinta de un solo color todo lo que no es transparente; iPhone y computadora no lo usan. Se corre a mano cuando cambie:
 *   pnpm avisos:badge
 */
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
<path d="M30 40v22a18 18 0 0 0 36 0V40" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round"/>
<circle cx="34" cy="20" r="7" fill="#fff"/><circle cx="62" cy="20" r="7" fill="#fff"/></svg>`;

// En una función, como scripts/hacer-iconos.ts: tsx lo corre como CommonJS, sin `await` de primer nivel.
async function main() {
  // Con el `URL` directo, como scripts/hacer-iconos.ts (`pathname` dejaría `%20` si la carpeta tiene espacios).
  writeFileSync(new URL('../public/reservas/aviso-badge.png', import.meta.url), await sharp(Buffer.from(svg)).png().toBuffer());
  console.log('public/reservas/aviso-badge.png');
}
void main();
