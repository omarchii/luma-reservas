import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export const DUENA = 'tests/e2e/.auth/duena.json';
export const COACH = 'tests/e2e/.auth/coach.json';
/** Cuenta propia de cuenta.spec.ts: cambia su contraseña y cierra sus sesiones. */
export const CUENTA = 'tests/e2e/.auth/cuenta.json';
/** Recepción (plantilla `recepcion`), la misma que crea el plan de Hoy y Clases (B2). La crea scripts/e2e-prepare.ts. */
export const RECEPCION = 'tests/e2e/.auth/recepcion.json';
/** «Horario»: horario.editar sin alumnas.ver. Solo con CAPTURAS_AJUSTES=1 y CAPTURAS_SACAR=1 (scripts/e2e-datos-sacar.ts). */
export const HORARIO = 'tests/e2e/.auth/horario.json';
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

/**
 * Espera a que la pantalla ya no esté en su «Cargando» con forma (`Forma`, `loading.tsx`). `ready` no basta ahí: la marca vive
 * en el armazón, que llega con los huesos puestos. Va aparte porque hay pruebas que miran justo el «Cargando».
 */
export async function sinHuesos(page: Page) {
  await expect(page.locator('main [data-hueso]')).toHaveCount(0);
}

/** Recarga la pantalla y espera a que esté lista. */
export async function reload(page: Page) {
  await page.reload();
  await ready(page);
}

/** Un deslizamiento de izquierda a derecha desde la orilla, con eventos de toque (Playwright no trae «deslizar»). */
export async function deslizarParaRegresar(page: Page) {
  await page.evaluate(async () => {
    const blanco = document.elementFromPoint(6, 300) ?? document.body;
    const toque = (x: number) => new Touch({ identifier: 1, target: blanco, clientX: x, clientY: 300 });
    const evento = (tipo: string, init: TouchEventInit) => blanco.dispatchEvent(new TouchEvent(tipo, { bubbles: true, cancelable: true, ...init }));
    const inicio = toque(6);
    evento('touchstart', { touches: [inicio], targetTouches: [inicio], changedTouches: [inicio] });
    const fin = toque(140);
    evento('touchmove', { touches: [fin], targetTouches: [fin], changedTouches: [fin] });
    evento('touchend', { touches: [], targetTouches: [], changedTouches: [fin] });
    // El gesto espera 120 ms antes de regresar.
    await new Promise((r) => setTimeout(r, 400));
  });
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
