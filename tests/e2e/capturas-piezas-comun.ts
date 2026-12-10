import type { Page, TestInfo } from '@playwright/test';
import { CLAVE_CAMPANA } from '../../src/lib/panel/campanita';
import { MENU_COOKIE } from '../../src/lib/panel/menu-cookie';
import { fotoFija } from './capturas-comun';

// Lo común de las capturas de las piezas del panel (plan de Hoy y Clases, parte A): cada pieza en su página del
// muestrario (/panel/muestrario/<pieza>), a 390 en el teléfono y a 1024, 1280 y 1440 en la computadora. No entran en
// `pnpm red` (su filtro es capturas-panel): son para ponerlas junto al dibujo.
const SALIDA = process.env.CAP_SALIDA ?? 'fidelidad/piezas';
export const ALTO = { 390: 844, 1024: 768, 1280: 800, 1440: 900 } as const;
export type Ancho = keyof typeof ALTO;

/** Los anchos que le tocan a este proyecto: el teléfono, 390; la computadora, los tres de escritorio. */
export function anchosDe(info: TestInfo): Ancho[] {
  if (info.project.name === 'telefono') return [390];
  if (info.project.name === 'computadora') return [1024, 1280, 1440];
  return [];
}

/** Cada paso, a cada ancho del proyecto: el paso deja la pieza lista y aquí se toma la foto. */
export async function recorrerPiezas(page: Page, info: TestInfo, pasos: [string, () => Promise<void>][]) {
  // El menú de computadora, abierto (a 1024 es cuando menos lugar queda), y la campana ya mecida: así no sale a medias.
  await page.context().clearCookies({ name: MENU_COOKIE });
  await page.addInitScript((clave) => sessionStorage.setItem(clave, '1'), CLAVE_CAMPANA);
  for (const ancho of anchosDe(info)) {
    await page.setViewportSize({ width: ancho, height: ALTO[ancho] });
    for (const [nombre, abrir] of pasos) {
      await abrir();
      await fotoFija(page, `${SALIDA}/${ancho}/${nombre}.png`, { fullPage: true });
    }
  }
}
