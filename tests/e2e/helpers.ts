import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import type { DatosDelInicio } from '../../scripts/e2e-inicio';

export const DUENA = 'tests/e2e/.auth/duena.json';
export const COACH = 'tests/e2e/.auth/coach.json';
/** Cuenta propia de cuenta.spec.ts: cambia su contraseña y cierra sus sesiones. */
export const CUENTA = 'tests/e2e/.auth/cuenta.json';
/** Las del Inicio (scripts/e2e-inicio.ts): una coach con datos propios (COACH se queda con sus dos avisos) y Recepción. */
export const COACH_INICIO = 'tests/e2e/.auth/coach-inicio.json';
export const RECEPCION = 'tests/e2e/.auth/recepcion.json';
/** Con CAPTURAS solo (pnpm red) no están ni sus cuentas ni sus datos; con CAPTURAS_INICIO, sí (como en e2e-prepare.ts). */
export const INICIO_DATOS = !process.env.CAPTURAS || !!process.env.CAPTURAS_INICIO;
/** Lo que dejó sembrado: las clases (id, día y hora) y las alumnas. Se lee al correr, no al cargar el archivo. */
export const datosDelInicio = (): DatosDelInicio => JSON.parse(readFileSync('tests/e2e/fixtures/inicio.json', 'utf8'));
/** Las crea scripts/e2e-prepare.ts. */
export const VERTICAL = 'tests/e2e/fixtures/foto-vertical.jpg';
export const HORIZONTAL = 'tests/e2e/fixtures/foto-horizontal.jpg';
/** La forma de HORIZONTAL y VERTICAL, y el lado largo de la versión chica de una foto de la página (va entera). */
export const ANCHA = 4 / 3;
export const ALTA = 3 / 4;
export const CHICA = 1280;
/** Una foto guardada en el disco de pruebas (versión chica). */
export const PHOTO_SRC = /^\/fotos\/[0-9a-f-]{36}-sm\.webp$/;

/**
 * Elige la foto en el selector, la mueve un poco en el recortador y la sube. El recortador sale en una hoja «Acomodar la
 * foto» o, en la columna de Galería (computadora), en la misma pantalla: se busca por su grupo, que es el mismo.
 */
export async function uploadPhoto(scope: Page | Locator, file: string) {
  await scope.locator('input[type=file]').setInputFiles(file);
  const page = 'goto' in scope ? scope : scope.page();
  const panel = page.getByRole('group', { name: /^Acomodar la foto/ });
  await expect(panel).toBeVisible();
  await panel.getByLabel('Acercar la foto').fill('1.5');
  await panel.getByRole('button', { name: 'Mover abajo' }).click();
  await page.getByRole('button', { name: 'Usar así' }).click();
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

/** El Inicio ya con lo del día (o su error): mientras lee, el saludo también está, sobre «Cargando tu día…». */
export async function inicioListo(page: Page) {
  await expect(page.getByRole('heading', { level: 1, name: /^Buen(os días|as tardes|as noches), / })).toBeVisible();
  await expect(page.getByText('Cargando tu día…')).toHaveCount(0);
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
 * (ancho / alto, ±1 px), la chica con su lado largo de `smallSide` px y la grande más grande, hasta 2048 px.
 * Las fotos de prueba son lo bastante grandes para que el recorte pase de 960 px.
 */
export async function expectPhotoShape(page: Page, smallUrl: string | null, aspect: number, smallSide = 960) {
  expect(smallUrl).toMatch(PHOTO_SRC);
  const small = await naturalSize(page, smallUrl!);
  const large = await naturalSize(page, smallUrl!.replace(/-sm\.webp$/, '-lg.webp'));
  for (const v of [small, large]) expect(Math.abs(v.width - v.height * aspect), JSON.stringify(v)).toBeLessThanOrEqual(1);
  expect(Math.max(small.width, small.height)).toBe(smallSide);
  expect(Math.max(large.width, large.height)).toBeGreaterThan(smallSide);
  expect(Math.max(large.width, large.height)).toBeLessThanOrEqual(2560);
}

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

/**
 * Revisa con axe la pantalla tal como está (WCAG 2.2 AA). La usan accesibilidad.spec.ts y la historia de las solicitudes.
 * Con `include` (un selector CSS) revisa solo esa pieza.
 */
export async function revisarAccesibilidad(page: Page, include?: string) {
  // Se revisa la pantalla ya quieta: a media entrada (fundidos) los colores aún no son los finales.
  await page.evaluate(async () => {
    // Las que se repiten sin fin (cargas, latidos) no terminan nunca: solo se esperan las de entrada.
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    // Solo las fotos ya pedidas: una diferida fuera de la vista no se decodifica hasta que se ve.
    const images = [...document.images].filter((img) => img.loading !== 'lazy' || img.complete);
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));
  });
  // Con la máquina cargada puede empezar otra entrada después: se vuelve a mirar. Un problema de verdad sigue ahí.
  await expect(async () => {
    const axe = new AxeBuilder({ page }).withTags(AXE_TAGS);
    const r = await (include ? axe.include(include) : axe).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} (${v.nodes.map((n) => n.target.join(' ') + ' ' + JSON.stringify(n.any[0]?.data ?? '')).join(' | ')})`)).toEqual([]);
  }).toPass({ timeout: 15_000 });
}
