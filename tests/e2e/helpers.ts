import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { SAVED_FOR_PUBLISH } from '../../src/lib/messages';

export const DUENA = 'tests/e2e/.auth/duena.json';
export const COACH = 'tests/e2e/.auth/coach.json';
/** Cuenta propia de cuenta.spec.ts: cambia su contraseña y cierra sus sesiones. */
export const CUENTA = 'tests/e2e/.auth/cuenta.json';
/** Las crea scripts/e2e-prepare.ts. */
export const VERTICAL = 'tests/e2e/fixtures/foto-vertical.jpg';
export const HORIZONTAL = 'tests/e2e/fixtures/foto-horizontal.jpg';
/** Una foto guardada en el disco de pruebas (versión chica). */
export const PHOTO_SRC = /^\/fotos\/[0-9a-f-]{36}-sm\.webp$/;

/** Elige la foto en el selector, la mueve un poco en la hoja "Acomodar la foto" y la sube. */
export async function uploadPhoto(scope: Page | Locator, file: string) {
  await scope.locator('input[type=file]').setInputFiles(file);
  // La hoja se abre encima de la pantalla, fuera de `scope`.
  const page = 'goto' in scope ? scope : scope.page();
  const sheet = page.getByRole('dialog', { name: 'Acomodar la foto' });
  const panel = sheet.getByRole('group', { name: /^Acomodar la foto/ });
  await expect(panel).toBeVisible();
  await panel.getByLabel('Acercar la foto').fill('1.5');
  await panel.getByRole('button', { name: 'Mover abajo' }).click();
  await sheet.getByRole('button', { name: 'Usar así' }).click();
}

/** Espera a que React tome la página (lo marca HydrationMarker en el panel). Antes, lo escrito se pierde. */
export async function ready(page: Page) {
  await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
}

/** Abre una pantalla del panel lista para usarse. */
export async function visit(page: Page, path: string) {
  await page.goto(path);
  await ready(page);
}

/** Recarga la pantalla y espera a que esté lista. */
export async function reload(page: Page) {
  await page.reload();
  await ready(page);
}

/** Medidas reales (en píxeles) de una foto servida por el panel. */
async function naturalSize(page: Page, url: string) {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, url);
}

/**
 * Revisa la forma de la versión chica (la que muestra el panel) y de la grande: proporción `aspect`
 * (ancho / alto, ±1 px), la chica con su lado largo de 960 px y la grande más grande, hasta 2048 px.
 * Las fotos de prueba son lo bastante grandes para que el recorte pase de 960 px.
 */
export async function expectPhotoShape(page: Page, smallUrl: string | null, aspect: number) {
  expect(smallUrl).toMatch(PHOTO_SRC);
  const small = await naturalSize(page, smallUrl!);
  const large = await naturalSize(page, smallUrl!.replace(/-sm\.webp$/, '-lg.webp'));
  for (const v of [small, large]) expect(Math.abs(v.width - v.height * aspect), JSON.stringify(v)).toBeLessThanOrEqual(1);
  expect(Math.max(small.width, small.height)).toBe(960);
  expect(Math.max(large.width, large.height)).toBeGreaterThan(960);
  expect(Math.max(large.width, large.height)).toBeLessThanOrEqual(2048);
}

/** Si algún espacio de la galería tiene foto sin descripción, la describe y guarda (así la publicación no lleva fotos decorativas). */
export async function ensureGalleryDescribed(page: Page) {
  await visit(page, '/panel/galeria');
  // El acomodo de la web es el selector: cada foto abre su editor.
  const total = await page.getByRole('button', { name: /^Foto \d+,/ }).count();
  expect(total, 'no se encontraron espacios de foto en Galería').toBeGreaterThan(0);
  let changed = false;
  for (let n = 1; n <= total; n++) {
    await page.getByRole('button', { name: new RegExp(`^Foto ${n},`) }).click();
    const slot = page.getByRole('region', { name: new RegExp(`^Foto ${n} `) });
    await expect(slot).toBeVisible();
    if ((await slot.getByText('Sin descripción, la foto se toma como decorativa.').count()) === 0) continue;
    await slot.getByLabel('Descripción', { exact: true }).fill('Reformers frente a la ventana del estudio');
    changed = true;
  }
  if (!changed) return;
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText(SAVED_FOR_PUBLISH, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0);
}

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

/** Revisa con axe la pantalla tal como está (WCAG 2.2 AA). La usan accesibilidad.spec.ts y la historia de las solicitudes. */
export async function revisarAccesibilidad(page: Page) {
  // Se revisa la pantalla ya quieta: a media entrada (fundidos) los colores aún no son los finales.
  await page.evaluate(async () => {
    // Las que se repiten sin fin (cargas, latidos) no terminan nunca: solo se esperan las de entrada.
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    // Solo las fotos ya pedidas: una diferida fuera de la vista no se decodifica hasta que se ve.
    const images = [...document.images].filter((img) => img.loading !== 'lazy' || img.complete);
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  });
  const r = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes.map((n) => n.target.join(' ') + ' ' + JSON.stringify(n.any[0]?.data ?? '')).join(' | ')})`)).toEqual([]);
}
