import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { ANCHOS, ESPERA_CEL, ESPERA_COMPU, OFERTA_CEL, OFERTA_COMPU, esComputadora, visit } from './alumna-helpers';

// Capturas de las pantallas del 2e-espera, para compararlas con el dibujo (Ph2sLS… v4, `node herramientas\ver.cjs e1`).
// Solo con CAPTURAS=1. Quedan en fidelidad/alumna/ (no va a git). En computadora, a 1280 de ancho, como el dibujo.
//
// Se corre sola (`... playwright test --project=alumna-preparar --project=alumna-telefono --project=alumna-computadora capturas-2e`).
// Solo mira: no se anota, no sale de la lista ni toma lugares. Al pasar a la semana se guarda la vista de la alumna
// (`saveScheduleViewAction`): cada prueba regresa a «Ver el día» al final, para que Elena y Olga abran por día en las
// pruebas de la tarea 13. Así puede ir antes o después de las demás.
test.skip(!process.env.CAPTURAS, 'Solo con CAPTURAS=1');
// El servidor de desarrollo compila cada pantalla la primera vez que se abre.
test.setTimeout(120_000);

type Caso = 'llena' | 'anotada' | 'tiempo' | 'libre' | 'oferta' | 'noLoQuiero';
/** Las clases que preparó `scripts/e2e-prepare.ts` para cada ancho. */
const casos = (ancho: 'cel' | 'compu') => (JSON.parse(readFileSync('tests/e2e/.auth/espera.json', 'utf8')) as Record<'cel' | 'compu', Record<Caso, string>>)[ancho];

async function foto(page: Page, nombre: string) {
  // El cursor a una orilla: si se queda sobre un botón, sale con su color de «al pasar el cursor».
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => undefined))));
  const ancho = esComputadora(page) ? 'computadora' : 'celular';
  await page.screenshot({ path: `fidelidad/alumna/${ancho}/2e-${nombre}.png` });
  // Y bajada hasta el final, como «-abajo» en el dibujo: la barra de abajo es fija y en una sola captura larga tapa.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `fidelidad/alumna/${ancho}/2e-${nombre}-abajo.png` });
  await page.evaluate(() => window.scrollTo(0, 0));
}

/** Abre por día el día de esa clase: recorre la tira de días hasta que la clase está en la lista. */
async function irAlDiaDe(page: Page, classId: string) {
  const porDia = page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true });
  if ((await porDia.getAttribute('aria-pressed')) !== 'true') await porDia.click();
  const dias = page.getByRole('group', { name: 'Días' }).getByRole('button');
  const clase = page.getByRole('main').locator(`a[href^="/clase/${classId}"]`).filter({ visible: true });
  for (let i = 0, n = await dias.count(); i < n; i++) {
    await dias.nth(i).click();
    // Hasta que la tira marca el día: antes, la lista todavía es la del día anterior.
    await expect(dias.nth(i)).toHaveAttribute('aria-pressed', 'true');
    if (await clase.count()) return;
  }
  throw new Error(`La clase ${classId} no está en la tira de días.`);
}

/** Regresa a «Ver el día» y espera a que la vista se guarde (la acción va sin esperar respuesta en la pantalla). */
async function volverAlDia(page: Page) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && r.request().headers()['next-action'] !== undefined),
    page.getByRole('button', { name: 'Ver el día' }).filter({ visible: true }).click(),
  ]);
}

/** Solo computadora: la celda de su lista con el cursor encima (`.ln.pc.fxt button.pcw-c:hover`). */
async function fotoAlPasar(page: Page, nombre: RegExp, archivo: string) {
  if (!esComputadora(page)) return;
  const celda = page.getByRole('main').getByRole('link', { name: nombre }).filter({ visible: true }).first();
  await celda.hover();
  await page.waitForTimeout(600);
  await page.getByRole('region', { name: 'Las clases de la semana' }).screenshot({ path: `fidelidad/alumna/computadora/2e-${archivo}.png` });
  await page.mouse.move(0, 0);
}

/** Por semana, en la página donde está esa clase. */
async function irALaSemanaDe(page: Page, classId: string) {
  await page.getByRole('button', { name: 'Ver la semana' }).filter({ visible: true }).click();
  await expect(page.getByRole('main').locator(`a[href^="/clase/${classId}"]`).filter({ visible: true })).toBeVisible();
}

for (const [proyecto, ancho] of ANCHOS) {
  test.describe(`el horario con la lista de espera (${ancho})`, () => {
    test('Elena: una clase llena donde está anotada y otras llenas', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? ESPERA_CEL : ESPERA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      const c = casos(ancho);
      await visit(page, '/');
      await irAlDiaDe(page, c.anotada);
      await expect(page.getByRole('link', { name: /estás en la lista de espera$/ }).filter({ visible: true })).toBeVisible();
      await foto(page, 'horario-dia-espera');
      await irALaSemanaDe(page, c.anotada);
      await foto(page, 'horario-semana-espera');
      await fotoAlPasar(page, /estás en la lista de espera$/, 'semana-en-lista-al-pasar');
      await volverAlDia(page);
      await page.close();
    });

    test('Olga: su lugar liberado', async ({ browser }, info) => {
      test.skip(info.project.name !== proyecto, 'Su cuenta es del otro ancho');
      const viewport = ancho === 'compu' ? { width: 1280, height: 900 } : info.project.use.viewport;
      const page = await browser.newPage({ storageState: ancho === 'cel' ? OFERTA_CEL : OFERTA_COMPU, viewport, userAgent: info.project.use.userAgent, baseURL: info.project.use.baseURL, isMobile: info.project.use.isMobile, hasTouch: info.project.use.hasTouch, deviceScaleFactor: info.project.use.deviceScaleFactor });
      const c = casos(ancho);
      await visit(page, '/');
      await irAlDiaDe(page, c.oferta);
      await expect(page.getByRole('link', { name: /tu lugar te espera$/ }).filter({ visible: true }).first()).toBeVisible();
      await foto(page, 'horario-dia-oferta');
      await irALaSemanaDe(page, c.oferta);
      await foto(page, 'horario-semana-oferta');
      await fotoAlPasar(page, /tu lugar te espera$/, 'semana-te-espera-al-pasar');
      await volverAlDia(page);
      await page.close();
    });
  });
}
